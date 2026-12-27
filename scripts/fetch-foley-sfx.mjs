#!/usr/bin/env node
/**
 * Download 35 verified CC0 1.0 SFX clips (Kenney + OGA RPG Sound Pack) from
 * Mcamento8/open-game-sfx-index, decode .ogg/.wav offline via headless Chrome
 * Web Audio (OfflineAudioContext 1ch 22050 Hz), trim silence, cap duration,
 * apply fade-in/out, peak-normalize to 0.84 (~ -1.5 dBFS), encode mono
 * 16-bit PCM 22050 Hz RIFF WAV, and write to public/audio/sfx_<key>.wav.
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'public', 'audio');
const BASE_URL = 'https://raw.githubusercontent.com/Mcamento8/open-game-sfx-index/main/';
const CHROME_BIN = '/usr/bin/google-chrome';
const TARGET_SR = 22050;
const SILENCE_THRESH = 0.008;
const TRIM_PAD_MS = 4.0;
const FADE_IN_MS = 4.0;
const FADE_OUT_MS = 18.0;
const PEAK_TARGET = 0.84;

// [key, maxDurationSec, repoRelativePath]
const CLIPS = [
  ['hit', 0.55, 'audio/impact-sounds/impactPunch_medium_001.ogg'],
  ['hit_heavy', 0.55, 'audio/impact-sounds/impactPunch_heavy_002.ogg'],
  ['hit_slash', 0.55, 'audio/rpg-audio/knifeSlice.ogg'],
  ['hit_pierce', 0.55, 'audio/impact-sounds/impactWood_light_002.ogg'],
  ['hit_blunt', 0.55, 'audio/impact-sounds/impactPunch_heavy_004.ogg'],
  ['hit_fire', 0.55, 'audio/impact-sounds/impactSoft_heavy_001.ogg'],
  ['hit_arcane', 0.55, 'audio/interface-sounds/glass_004.ogg'],
  ['hit_armor', 0.55, 'audio/impact-sounds/impactPlate_heavy_001.ogg'],
  ['hit_stone', 0.55, 'audio/impact-sounds/impactMining_001.ogg'],
  ['hit_wood', 0.55, 'audio/impact-sounds/impactPlank_medium_002.ogg'],
  ['heavy_slam', 0.55, 'audio/impact-sounds/impactMining_004.ogg'],
  ['attack_blunt', 0.55, 'audio/rpg-audio/chop.ogg'],
  ['attack_crossbow', 0.55, 'audio/rpg-audio/metalLatch.ogg'],
  ['attack_bombard', 0.55, 'audio/impact-sounds/impactBell_heavy_000.ogg'],
  ['deploy_spell', 0.55, 'audio/interface-sounds/open_003.ogg'],
  ['frost', 0.55, 'audio/impact-sounds/impactGlass_heavy_001.ogg'],
  ['fireball', 0.55, 'audio/impact-sounds/impactSoft_heavy_004.ogg'],
  ['heal', 0.55, 'audio/interface-sounds/confirmation_002.ogg'],
  ['crit', 0.55, 'audio/impact-sounds/impactBell_heavy_003.ogg'],
  ['death_enemy', 0.55, 'audio/impact-sounds/impactSoft_medium_002.ogg'],
  ['death_boss', 1.25, 'audio/oga-rpg-pack/RPG Sound Pack/NPC/giant/giant2.wav'],
  ['deploy_orcs', 0.55, 'audio/impact-sounds/impactWood_heavy_002.ogg'],
  ['deploy_sylvan', 0.55, 'audio/interface-sounds/pluck_002.ogg'],
  ['deploy_pyre', 0.55, 'audio/interface-sounds/glass_001.ogg'],
  ['cache_drum', 0.55, 'audio/music-jingles/jingles_HIT01.ogg'],
  ['summon_cloth', 0.55, 'audio/casino-audio/card-slide-2.ogg'],
  ['ui_click', 0.35, 'audio/interface-sounds/click_003.ogg'],
  ['ui_deny', 0.55, 'audio/interface-sounds/error_005.ogg'],
  ['jingle_boon', 1.25, 'audio/interface-sounds/confirmation_003.ogg'],
  ['jingle_upgrade', 1.25, 'audio/music-jingles/jingles_PIZZI10.ogg'],
  ['coin_plunder', 0.70, 'audio/rpg-audio/handleCoins.ogg'],
  ['card_place', 0.55, 'audio/casino-audio/card-place-2.ogg'],
  ['scroll_open', 0.55, 'audio/rpg-audio/bookFlip2.ogg'],
  ['ko_goblin', 0.55, 'audio/oga-rpg-pack/RPG Sound Pack/NPC/beetle/bite-small.wav'],
  ['ko_brute', 0.55, 'audio/oga-rpg-pack/RPG Sound Pack/NPC/ogre/ogre1.wav'],
];

function encodeRawUrl(relPath) {
  return BASE_URL + relPath.split('/').map(encodeURIComponent).join('/');
}

async function fetchAllRaw() {
  const rawMap = new Map();
  const concurrency = 6;
  let idx = 0;

  async function worker() {
    while (idx < CLIPS.length) {
      const [key, maxDur, relPath] = CLIPS[idx++];
      const url = encodeRawUrl(relPath);
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Failed to fetch ${key} (${url}): HTTP ${res.status}`);
      }
      const arr = Buffer.from(await res.arrayBuffer());
      if (arr.length < 64) {
        throw new Error(`Downloaded buffer too small for ${key}: ${arr.length} bytes`);
      }
      rawMap.set(key, { key, maxDur, relPath, buf: arr });
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));
  return rawMap;
}

function validatePcm16MonoWav(buf, key) {
  if (buf.length < 44) throw new Error(`${key}: WAV too small (${buf.length} bytes)`);
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error(`${key}: missing RIFF/WAVE header`);
  }
  const audioFmt = buf.readUInt16LE(20);
  const channels = buf.readUInt16LE(22);
  const sampleRate = buf.readUInt32LE(24);
  const bits = buf.readUInt16LE(34);
  const dataLen = buf.readUInt32LE(40);
  if (audioFmt !== 1 || channels !== 1 || sampleRate !== TARGET_SR || bits !== 16) {
    throw new Error(
      `${key}: unexpected format fmt=${audioFmt} ch=${channels} sr=${sampleRate} bits=${bits}`
    );
  }
  const frames = Math.floor(dataLen / 2);
  if (frames === 0 || 44 + dataLen > buf.length) {
    throw new Error(`${key}: invalid data chunk len=${dataLen} file=${buf.length}`);
  }
  let peak = 0;
  let sqSum = 0;
  for (let i = 0; i < frames; i++) {
    const s = buf.readInt16LE(44 + i * 2) / 32768;
    const a = Math.abs(s);
    if (a > peak) peak = a;
    sqSum += s * s;
  }
  const rms = Math.sqrt(sqSum / frames);
  if (peak < 0.05 || rms < 0.001) {
    throw new Error(`${key}: suspiciously quiet peak=${peak.toFixed(4)} rms=${rms.toFixed(5)}`);
  }
  return { frames, durationSec: frames / TARGET_SR, peak, rms };
}

function buildDecoderHtml(manifest) {
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Crownward Foley Decoder</title></head>
<body>
<script>
const TARGET_SR = ${TARGET_SR};
const SILENCE_THRESH = ${SILENCE_THRESH};
const TRIM_PAD_MS = ${TRIM_PAD_MS};
const FADE_IN_MS = ${FADE_IN_MS};
const FADE_OUT_MS = ${FADE_OUT_MS};
const PEAK_TARGET = ${PEAK_TARGET};
const MANIFEST = ${JSON.stringify(manifest)};

function processAndEncodeWav(audioBuf, maxDur) {
  const nFrames = audioBuf.length;
  const nCh = audioBuf.numberOfChannels;
  const srcSr = audioBuf.sampleRate;
  const mono = new Float32Array(nFrames);
  for (let c = 0; c < nCh; c++) {
    const chData = audioBuf.getChannelData(c);
    for (let i = 0; i < nFrames; i++) mono[i] += chData[i] / nCh;
  }

  // Resample to TARGET_SR via linear interpolation (deterministic across Chromium builds)
  const targetLen = Math.max(1, Math.round(nFrames * TARGET_SR / srcSr));
  const resampled = new Float32Array(targetLen);
  if (srcSr === TARGET_SR) {
    resampled.set(mono);
  } else {
    const ratio = (nFrames - 1) / Math.max(1, targetLen - 1);
    for (let i = 0; i < targetLen; i++) {
      const pos = i * ratio;
      const i0 = Math.floor(pos);
      const i1 = Math.min(nFrames - 1, i0 + 1);
      const frac = pos - i0;
      resampled[i] = mono[i0] * (1 - frac) + mono[i1] * frac;
    }
  }

  // Remove DC offset
  let sum = 0;
  for (let i = 0; i < resampled.length; i++) sum += resampled[i];
  const mean = sum / resampled.length;
  for (let i = 0; i < resampled.length; i++) resampled[i] -= mean;

  // Trim leading/trailing silence
  const padSamples = Math.round((TRIM_PAD_MS / 1000) * TARGET_SR);
  let start = 0;
  while (start < resampled.length && Math.abs(resampled[start]) < SILENCE_THRESH) start++;
  let end = resampled.length - 1;
  while (end > start && Math.abs(resampled[end]) < SILENCE_THRESH) end--;
  if (start >= end) {
    start = 0;
    end = resampled.length - 1;
  }
  start = Math.max(0, start - padSamples);
  end = Math.min(resampled.length, end + 1 + padSamples);

  // Cap duration
  const maxSamples = Math.max(1, Math.round(maxDur * TARGET_SR));
  let len = Math.min(end - start, maxSamples);
  const out = resampled.slice(start, start + len);

  // Fade in / fade out
  const fadeIn = Math.min(Math.floor(len / 3), Math.round((FADE_IN_MS / 1000) * TARGET_SR));
  const fadeOut = Math.min(Math.floor(len / 2), Math.round((FADE_OUT_MS / 1000) * TARGET_SR));
  for (let i = 0; i < fadeIn; i++) out[i] *= i / Math.max(1, fadeIn);
  for (let i = 0; i < fadeOut; i++) out[len - 1 - i] *= i / Math.max(1, fadeOut);

  // Peak normalize
  let peak = 0;
  for (let i = 0; i < len; i++) {
    const a = Math.abs(out[i]);
    if (a > peak) peak = a;
  }
  if (peak > 1e-6) {
    const gain = PEAK_TARGET / peak;
    for (let i = 0; i < len; i++) {
      out[i] = Math.max(-1, Math.min(1, out[i] * gain));
    }
  }

  // Encode mono 16-bit PCM RIFF WAV
  const dataLen = len * 2;
  const wav = new ArrayBuffer(44 + dataLen);
  const view = new DataView(wav);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataLen, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, TARGET_SR, true);
  view.setUint32(28, TARGET_SR * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataLen, true);
  for (let i = 0; i < len; i++) {
    const s = Math.max(-1, Math.min(1, out[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 32768 : s * 32767, true);
  }
  return new Uint8Array(wav);
}

(async () => {
  try {
    const ctx = new OfflineAudioContext(1, 1, TARGET_SR);
    for (const item of MANIFEST) {
      const resp = await fetch('/raw/' + encodeURIComponent(item.key));
      if (!resp.ok) throw new Error('raw fetch failed for ' + item.key + ': ' + resp.status);
      const ab = await resp.arrayBuffer();
      const decoded = await ctx.decodeAudioData(ab);
      const wavBytes = processAndEncodeWav(decoded, item.maxDur);
      const put = await fetch('/out/' + encodeURIComponent(item.key), {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: wavBytes,
      });
      if (!put.ok) throw new Error('upload failed for ' + item.key + ': ' + put.status);
    }
    await fetch('/done', { method: 'POST', body: 'ok' });
  } catch (err) {
    await fetch('/error', { method: 'POST', body: String(err && err.stack ? err.stack : err) });
  }
})();
</script>
</body>
</html>`;
}

async function decodeWithHeadlessChrome(rawMap) {
  const manifest = CLIPS.map(([key, maxDur, relPath]) => ({ key, maxDur, relPath }));
  const html = buildDecoderHtml(manifest);
  const decodedMap = new Map();

  let resolveDone;
  let rejectDone;
  const donePromise = new Promise((res, rej) => {
    resolveDone = res;
    rejectDone = rej;
  });

  const server = http.createServer((req, res) => {
    const urlPath = (req.url ?? '/').split('?')[0];
    if (urlPath === '/' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }
    if (urlPath.startsWith('/raw/') && req.method === 'GET') {
      const key = decodeURIComponent(urlPath.slice('/raw/'.length));
      const item = rawMap.get(key);
      if (!item) {
        res.writeHead(404);
        res.end('missing');
        return;
      }
      const ext = item.relPath.endsWith('.ogg') ? 'audio/ogg' : 'audio/wav';
      res.writeHead(200, { 'Content-Type': ext });
      res.end(item.buf);
      return;
    }
    if (urlPath.startsWith('/out/') && req.method === 'POST') {
      const key = decodeURIComponent(urlPath.slice('/out/'.length));
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        decodedMap.set(key, Buffer.concat(chunks));
        res.writeHead(200);
        res.end('ok');
      });
      return;
    }
    if (urlPath === '/done' && req.method === 'POST') {
      res.writeHead(200);
      res.end('ok');
      resolveDone();
      return;
    }
    if (urlPath === '/error' && req.method === 'POST') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        res.writeHead(200);
        res.end('ok');
        rejectDone(new Error(`Browser decode error: ${Buffer.concat(chunks).toString('utf8')}`));
      });
      return;
    }
    res.writeHead(404);
    res.end('not found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const profileDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cw-foley-chrome-'));
  let chrome = null;
  let timer = null;

  try {
    chrome = spawn(
      CHROME_BIN,
      [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--mute-audio',
        '--autoplay-policy=no-user-gesture-required',
        `--user-data-dir=${profileDir}`,
        `http://127.0.0.1:${port}/`,
      ],
      { stdio: 'ignore' }
    );
    chrome.on('error', (err) => rejectDone(new Error(`Chrome spawn failed: ${err.message}`)));

    timer = setTimeout(() => {
      rejectDone(new Error('Headless Chrome audio decode timed out after 45s'));
    }, 45000);

    await donePromise;
  } finally {
    if (timer) clearTimeout(timer);
    if (chrome && !chrome.killed) {
      chrome.kill('SIGTERM');
      await new Promise((r) => {
        chrome.once('exit', r);
        setTimeout(() => {
          try { chrome.kill('SIGKILL'); } catch {}
          r();
        }, 2000);
      });
    }
    server.close();
    await fs.rm(profileDir, { recursive: true, force: true }).catch(() => {});
  }

  return decodedMap;
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  console.log(`Downloading ${CLIPS.length} CC0 1.0 raw clips...`);
  const rawMap = await fetchAllRaw();
  const totalRawKb = [...rawMap.values()].reduce((s, r) => s + r.buf.length, 0) / 1024;
  console.log(`Downloaded ${rawMap.size} clips (${totalRawKb.toFixed(1)} KiB raw). Decoding via headless Chrome...`);

  const decodedMap = await decodeWithHeadlessChrome(rawMap);
  if (decodedMap.size !== CLIPS.length) {
    throw new Error(`Expected ${CLIPS.length} decoded WAVs, got ${decodedMap.size}`);
  }

  let totalWritten = 0;
  for (const [key] of CLIPS) {
    const wavBuf = decodedMap.get(key);
    const stats = validatePcm16MonoWav(wavBuf, key);
    const outPath = path.join(OUT_DIR, `sfx_${key}.wav`);
    await fs.writeFile(outPath, wavBuf);
    totalWritten += wavBuf.length;
    console.log(
      `  [OK] sfx_${key}.wav  ${(wavBuf.length / 1024).toFixed(1).padStart(5)} KiB  ${stats.durationSec.toFixed(3)}s  peak=${stats.peak.toFixed(2)} rms=${stats.rms.toFixed(3)}`
    );
  }

  const allFiles = (await fs.readdir(OUT_DIR)).filter((f) => f.endsWith('.wav')).sort();
  let folderBytes = 0;
  for (const f of allFiles) {
    const st = await fs.stat(path.join(OUT_DIR, f));
    folderBytes += st.size;
  }
  console.log(
    `\nWrote ${CLIPS.length} clips (${(totalWritten / 1024).toFixed(1)} KiB). Total public/audio/: ${allFiles.length} .wav files, ${(folderBytes / 1024).toFixed(1)} KiB.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
