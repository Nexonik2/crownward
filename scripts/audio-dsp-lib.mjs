/**
 * Shared studio-grade DSP synthesis, mastering, and WAV validation library
 * for Crownward's procedural SFX generators (22,050 Hz, 16-bit mono PCM).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const SAMPLE_RATE = 22050;
export const PEAK_TARGET = 0.84; // ~ -1.5 dBFS
export const SILENCE_THRESH = 0.002;
export const TRIM_PAD_MS = 4;
export const FADE_IN_MS = 4;
export const DEFAULT_FADE_OUT_MS = 32;
export const OUT_DIR = path.resolve(__dirname, '..', 'public', 'audio');

/**
 * Parse `--only=<filter>` from CLI arguments.
 */
export function getOnlyFilter(argv = process.argv) {
  const arg = argv.find((a) => a.startsWith('--only='));
  if (!arg) return undefined;
  const val = arg.slice('--only='.length).trim();
  return val.length > 0 ? val : undefined;
}

/**
 * Deterministic Mulberry32 PRNG returning values in [0, 1).
 */
export function createRng(seed) {
  let a = (seed ?? 1) >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeBuf(durationSec) {
  return new Float64Array(Math.max(1, Math.round(durationSec * SAMPLE_RATE)));
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function mixInto(dst, src, offsetSec = 0, gain = 1) {
  const s0 = Math.round(offsetSec * SAMPLE_RATE);
  const startI = Math.max(0, -s0);
  const endI = Math.min(src.length, dst.length - s0);
  for (let i = startI; i < endI; i++) {
    dst[s0 + i] += src[i] * gain;
  }
}

/**
 * 1-pole low-pass filter (in-place).
 */
export function applyLowPass(buf, cutoffHz) {
  const fc = clamp(cutoffHz, 40, SAMPLE_RATE * 0.48);
  const rc = 1 / (2 * Math.PI * fc);
  const dt = 1 / SAMPLE_RATE;
  const alpha = dt / (rc + dt);
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    y += alpha * (buf[i] - y);
    buf[i] = y;
  }
  return buf;
}

function runBiquad(buf, kind, freqHz, q = 0.7071) {
  const fc = clamp(freqHz, 20, SAMPLE_RATE * 0.47);
  const safeQ = Math.max(0.1, q);
  const w0 = (2 * Math.PI * fc) / SAMPLE_RATE;
  const cosw0 = Math.cos(w0);
  const sinw0 = Math.sin(w0);
  const alpha = sinw0 / (2 * safeQ);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  if (kind === 'lpf') {
    b0 = (1 - cosw0) * 0.5;
    b1 = 1 - cosw0;
    b2 = (1 - cosw0) * 0.5;
  } else if (kind === 'hpf') {
    b0 = (1 + cosw0) * 0.5;
    b1 = -(1 + cosw0);
    b2 = (1 + cosw0) * 0.5;
  } else {
    // Constant 0 dB peak BPF
    b0 = alpha;
    b1 = 0;
    b2 = -alpha;
  }

  const a0 = 1 + alpha;
  const nb0 = b0 / a0;
  const nb1 = b1 / a0;
  const nb2 = b2 / a0;
  const na1 = (-2 * cosw0) / a0;
  const na2 = (1 - alpha) / a0;

  let z1 = 0;
  let z2 = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i];
    const y = nb0 * x + z1;
    z1 = nb1 * x - na1 * y + z2;
    z2 = nb2 * x - na2 * y;
    buf[i] = y;
  }
  return buf;
}

export function biquadLPF(buf, cutoffHz, q = 0.7071) {
  return runBiquad(buf, 'lpf', cutoffHz, q);
}

export function biquadHPF(buf, cutoffHz, q = 0.7071) {
  return runBiquad(buf, 'hpf', cutoffHz, q);
}

export function biquadBPF(buf, centerHz, q = 1.0) {
  return runBiquad(buf, 'bpf', centerHz, q);
}

/**
 * Add damped modal resonances (with optional `endFreq` pitch sweep for
 * slapstick drops, drums, wood knocks, and impact bends).
 */
export function addModalHit(buf, startSec, modes, gain = 1.0) {
  const s0 = Math.round(startSec * SAMPLE_RATE);
  if (s0 >= buf.length) return;
  const nyquist = SAMPLE_RATE * 0.47;

  for (const mode of modes) {
    const startFreq = mode.freq;
    const endFreq = mode.endFreq;
    const amp = (mode.amp ?? 0) * gain;
    const decay = Math.max(0.5, mode.decay ?? 10);
    if (amp === 0 || startFreq <= 0 || startFreq >= nyquist) continue;

    const sweepRate = Math.max(5, decay * 0.9);
    const maxSamples = Math.min(buf.length - Math.max(0, s0), Math.ceil((11.5 / decay) * SAMPLE_RATE));
    const startI = Math.max(0, -s0);
    let phase = 0;

    for (let i = startI; i < maxSamples; i++) {
      const idx = s0 + i;
      if (idx >= buf.length) break;
      const t = i / SAMPLE_RATE;
      const env = Math.exp(-t * decay);
      if (env < 1e-5 && t > 0.01) break;
      const atk = t < 0.0015 ? t / 0.0015 : 1;
      const f =
        endFreq !== undefined
          ? clamp(endFreq + (startFreq - endFreq) * Math.exp(-t * sweepRate), 20, nyquist)
          : startFreq;
      phase += (2 * Math.PI * f) / SAMPLE_RATE;
      buf[idx] += Math.sin(phase) * env * atk * amp;
    }
  }
}

/**
 * Karplus-Strong waveguide plucked string / bowstring synthesis.
 */
export function addKarplusStrong(buf, startSec, durSec, freq, amp, opts = {}) {
  const s0 = Math.round(startSec * SAMPLE_RATE);
  const len = Math.max(1, Math.round(durSec * SAMPLE_RATE));
  if (s0 >= buf.length || s0 + len <= 0) return;

  const damping = clamp(opts.damping ?? 0.35, 0.02, 0.95);
  const bright = clamp(opts.bright ?? 0.72, 0.05, 1.0);
  const pluckNoise = clamp(opts.pluckNoise ?? 1.0, 0.0, 1.0);
  const pitchSlide = clamp(opts.pitchSlide ?? 1.0, 0.25, 4.0);
  const rng = createRng(opts.seed ?? Math.round(freq * 37 + 17));

  const startFreq = clamp(freq, 40, SAMPLE_RATE * 0.42);
  const minFreq = Math.min(startFreq, startFreq * pitchSlide);
  const maxDelay = Math.max(4, Math.ceil(SAMPLE_RATE / minFreq) + 4);
  const ring = new Float64Array(maxDelay);

  const initDelay = Math.max(2, Math.round(SAMPLE_RATE / startFreq));
  let lpInit = 0;
  const initSmooth = 1 - bright * 0.78;
  for (let i = 0; i < initDelay; i++) {
    const noise = rng() * 2 - 1;
    lpInit = lpInit * initSmooth + noise * (1 - initSmooth);
    const tri = 1 - 4 * Math.abs((i / initDelay) - 0.5);
    ring[i] = lpInit * pluckNoise + tri * (1 - pluckNoise);
  }
  // Remove DC from excitation buffer
  let excMean = 0;
  for (let i = 0; i < initDelay; i++) excMean += ring[i];
  excMean /= initDelay;
  for (let i = 0; i < initDelay; i++) ring[i] -= excMean;

  // Fill remainder of ring if pitch slides downward
  for (let i = initDelay; i < maxDelay; i++) {
    ring[i] = ring[i % initDelay];
  }

  let writeIdx = 0;
  let prevSample = 0;
  const loopLoss = clamp(0.997 - damping * 0.0045, 0.94, 0.9985);

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx >= buf.length) break;
    const t = i / SAMPLE_RATE;
    const u = i / len;
    const curFreq = clamp(startFreq * (1 + (pitchSlide - 1) * u), 30, SAMPLE_RATE * 0.42);
    const delayF = clamp(SAMPLE_RATE / curFreq, 2, maxDelay - 2);

    const readPos = (writeIdx - delayF + maxDelay * 2) % maxDelay;
    const r0 = Math.floor(readPos);
    const r1 = (r0 + 1) % maxDelay;
    const frac = readPos - r0;
    const delayed = ring[r0] * (1 - frac) + ring[r1] * frac;

    const filtered = loopLoss * (delayed * (1 - damping * 0.5) + prevSample * (damping * 0.5));
    prevSample = filtered;
    ring[writeIdx] = filtered;
    writeIdx = (writeIdx + 1) % maxDelay;

    if (idx >= 0) {
      const atk = Math.min(1, t / 0.002);
      const rel = u > 0.78 ? Math.cos(((u - 0.78) / 0.22) * Math.PI * 0.5) : 1;
      buf[idx] += filtered * atk * rel * amp;
    }
  }
}

/**
 * Filtered white-noise burst with optional center/cutoff sweep (`freq` -> `endFreq`).
 */
export function addFilteredNoise(buf, startSec, durSec, amp, opts = {}) {
  const s0 = Math.round(startSec * SAMPLE_RATE);
  const len = Math.max(1, Math.round(durSec * SAMPLE_RATE));
  if (s0 >= buf.length || s0 + len <= 0) return;

  const kind = opts.kind ?? 'bpf';
  const startFreq = clamp(opts.freq ?? 1200, 30, SAMPLE_RATE * 0.46);
  const endFreq = clamp(opts.endFreq ?? startFreq, 30, SAMPLE_RATE * 0.46);
  const q = Math.max(0.2, opts.q ?? 1.2);
  const atkSec = Math.max(0.001, opts.atkSec ?? Math.min(0.015, durSec * 0.25));
  const decay = Math.max(0, opts.decay ?? 0);
  const rng = createRng(opts.seed ?? Math.round(startFreq * 19 + durSec * 1000));

  let z1 = 0;
  let z2 = 0;
  let nb0 = 1;
  let nb1 = 0;
  let nb2 = 0;
  let na1 = 0;
  let na2 = 0;

  const updateCoeffs = (f) => {
    const w0 = (2 * Math.PI * clamp(f, 30, SAMPLE_RATE * 0.46)) / SAMPLE_RATE;
    const cosw0 = Math.cos(w0);
    const sinw0 = Math.sin(w0);
    const alpha = sinw0 / (2 * q);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    if (kind === 'lpf') {
      b0 = (1 - cosw0) * 0.5;
      b1 = 1 - cosw0;
      b2 = (1 - cosw0) * 0.5;
    } else if (kind === 'hpf') {
      b0 = (1 + cosw0) * 0.5;
      b1 = -(1 + cosw0);
      b2 = (1 + cosw0) * 0.5;
    } else {
      b0 = alpha;
      b1 = 0;
      b2 = -alpha;
    }
    const a0 = 1 + alpha;
    nb0 = b0 / a0;
    nb1 = b1 / a0;
    nb2 = b2 / a0;
    na1 = (-2 * cosw0) / a0;
    na2 = (1 - alpha) / a0;
  };

  updateCoeffs(startFreq);
  const isSweep = Math.abs(endFreq - startFreq) > 0.5;

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx >= buf.length) break;
    const t = i / SAMPLE_RATE;
    const u = i / len;

    if (isSweep && (i & 3) === 0) {
      const f = startFreq * Math.pow(endFreq / startFreq, u);
      updateCoeffs(f);
    }

    const x = rng() * 2 - 1;
    const y = nb0 * x + z1;
    z1 = nb1 * x - na1 * y + z2;
    z2 = nb2 * x - na2 * y;

    if (idx >= 0) {
      const atk = Math.sin(Math.min(1, t / atkSec) * Math.PI * 0.5);
      const rel = u > 0.78 ? Math.cos(((u - 0.78) / 0.22) * Math.PI * 0.5) : 1;
      const decEnv = decay > 0 ? Math.exp(-t * decay) : 1;
      buf[idx] += y * atk * rel * decEnv * amp;
    }
  }
}

/**
 * Band-passed randomized micro-pop crackle texture (fire, fuse, sparks).
 */
export function addCrackleBurst(buf, startSec, durSec, amp, opts = {}) {
  const s0 = Math.round(startSec * SAMPLE_RATE);
  const len = Math.max(1, Math.round(durSec * SAMPLE_RATE));
  if (s0 >= buf.length || s0 + len <= 0) return;

  const densityHz = clamp(opts.densityHz ?? 180, 10, 4000);
  const centerHz = clamp(opts.centerHz ?? 2600, 150, SAMPLE_RATE * 0.45);
  const q = Math.max(0.3, opts.q ?? 1.6);
  const rng = createRng(opts.seed ?? Math.round(centerHz * 11 + densityHz));

  const tmp = new Float64Array(len);
  const prob = densityHz / SAMPLE_RATE;
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const u = i / len;
    const atk = Math.min(1, t / 0.006);
    const rel = u > 0.74 ? Math.cos(((u - 0.74) / 0.26) * Math.PI * 0.5) : 1;
    let imp = 0;
    if (rng() < prob) {
      const mag = 0.35 + 0.65 * Math.pow(rng(), 0.7);
      imp = (rng() < 0.5 ? -1 : 1) * mag * 2.8;
    }
    const bed = (rng() * 2 - 1) * 0.14;
    tmp[i] = (imp + bed) * atk * rel;
  }

  biquadBPF(tmp, centerHz, q);
  mixInto(buf, tmp, startSec, amp);
}

/**
 * Short early-reflection room reverb (taps <= 47ms) safe for tight <= 0.34s SFX.
 */
export function applyRoomReverb(buf, wet = 0.16, damp = 0.48) {
  const taps = [
    { ms: 11, gain: 0.36 },
    { ms: 19, gain: 0.28 },
    { ms: 29, gain: 0.2 },
    { ms: 41, gain: 0.14 },
    { ms: 47, gain: 0.1 },
  ];
  const n = buf.length;
  const dry = Float64Array.from(buf);
  const wetBuf = new Float64Array(n);

  for (const tap of taps) {
    const delay = Math.round((tap.ms / 1000) * SAMPLE_RATE);
    let lp = 0;
    for (let i = delay; i < n; i++) {
      const s = dry[i - delay];
      lp = lp * damp + s * (1 - damp);
      wetBuf[i] += lp * tap.gain;
    }
  }

  for (let i = 0; i < n; i++) {
    buf[i] = dry[i] * (1 - wet * 0.2) + wetBuf[i] * wet;
  }
  return buf;
}

/**
 * Multi-tap hall reverb (in-place additive wet tail).
 */
export function applyHallReverb(buf, wet = 0.22, damp = 0.42) {
  const taps = [
    { ms: 29, gain: 0.32 },
    { ms: 47, gain: 0.26 },
    { ms: 71, gain: 0.21 },
    { ms: 103, gain: 0.16 },
    { ms: 149, gain: 0.12 },
    { ms: 211, gain: 0.08 },
  ];
  const n = buf.length;
  const dry = Float64Array.from(buf);
  const wetBuf = new Float64Array(n);

  for (const tap of taps) {
    const delay = Math.round((tap.ms / 1000) * SAMPLE_RATE);
    let lp = 0;
    for (let i = delay; i < n; i++) {
      const s = dry[i - delay];
      lp = lp * damp + s * (1 - damp);
      wetBuf[i] += lp * tap.gain;
    }
  }

  for (let i = 0; i < n; i++) {
    buf[i] = dry[i] * (1 - wet * 0.28) + wetBuf[i] * wet;
  }
  return buf;
}

/**
 * Warm tanh soft saturation (in-place).
 */
export function softSaturate(buf, drive = 1.0) {
  const d = Math.max(0.05, drive);
  for (let i = 0; i < buf.length; i++) {
    buf[i] = Math.tanh(buf[i] * d);
  }
  return buf;
}

/**
 * Soft-limit, DC-remove, silence-trim (TRIM_PAD_MS), apply click-free fades,
 * peak-normalize to PEAK_TARGET (0.84 / -1.5 dBFS), and encode 16-bit mono PCM WAV.
 */
export function finalizeAndEncodeWav(rawBuf, opts = {}) {
  const n = rawBuf.length;
  const work = Float64Array.from(rawBuf);

  softSaturate(work, opts.drive ?? 0.95);

  // DC offset removal
  let sum = 0;
  for (let i = 0; i < n; i++) sum += work[i];
  const mean = sum / n;
  for (let i = 0; i < n; i++) work[i] -= mean;

  // Normalize before silence trim so quiet sounds trim consistently
  let rawPeak = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(work[i]);
    if (a > rawPeak) rawPeak = a;
  }
  if (rawPeak > 1e-6) {
    const scale = 1.0 / rawPeak;
    for (let i = 0; i < n; i++) work[i] *= scale;
  }

  // Trim leading / trailing silence while preserving TRIM_PAD_MS padding
  const padSamples = Math.round((TRIM_PAD_MS / 1000) * SAMPLE_RATE);
  let start = 0;
  while (start < n && Math.abs(work[start]) < SILENCE_THRESH) start++;
  let end = n - 1;
  while (end > start && Math.abs(work[end]) < SILENCE_THRESH) end--;
  if (start >= end) {
    start = 0;
    end = n - 1;
  }
  start = Math.max(0, start - padSamples);
  end = Math.min(n, end + 1 + padSamples);

  const out = work.slice(start, end);
  const len = out.length;

  const fadeInMs = Math.max(FADE_IN_MS, opts.fadeInMs ?? FADE_IN_MS);
  const fadeOutMs = opts.fadeOutMs ?? DEFAULT_FADE_OUT_MS;
  const fadeIn = Math.min(Math.floor(len / 4), Math.round((fadeInMs / 1000) * SAMPLE_RATE));
  const fadeOut = Math.min(Math.floor(len / 2.4), Math.round((fadeOutMs / 1000) * SAMPLE_RATE));

  for (let i = 0; i < fadeIn; i++) {
    out[i] *= i / Math.max(1, fadeIn);
  }
  for (let i = 0; i < fadeOut; i++) {
    const t = i / Math.max(1, fadeOut);
    out[len - 1 - i] *= Math.sin(t * Math.PI * 0.5);
  }

  // Final peak normalization to PEAK_TARGET (0.84)
  let peak = 0;
  for (let i = 0; i < len; i++) {
    const a = Math.abs(out[i]);
    if (a > peak) peak = a;
  }
  if (peak > 1e-6) {
    const gain = PEAK_TARGET / peak;
    for (let i = 0; i < len; i++) {
      out[i] = clamp(out[i] * gain, -1, 1);
    }
  }

  const dataLen = len * 2;
  const wav = Buffer.alloc(44 + dataLen);
  wav.write('RIFF', 0, 'ascii');
  wav.writeUInt32LE(36 + dataLen, 4);
  wav.write('WAVE', 8, 'ascii');
  wav.write('fmt ', 12, 'ascii');
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36, 'ascii');
  wav.writeUInt32LE(dataLen, 40);

  for (let i = 0; i < len; i++) {
    const s = clamp(out[i], -1, 1);
    wav.writeInt16LE(Math.round(s < 0 ? s * 32768 : s * 32767), 44 + i * 2);
  }

  return wav;
}

/**
 * Validate a RIFF/WAVE 22,050 Hz 16-bit mono PCM buffer and return metrics.
 */
export function validateWav(buf, name, opts = {}) {
  if (buf.length < 44) throw new Error(`${name}: WAV too short (${buf.length} bytes)`);
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error(`${name}: missing RIFF/WAVE header`);
  }
  if (buf.toString('ascii', 12, 16) !== 'fmt ' || buf.toString('ascii', 36, 40) !== 'data') {
    throw new Error(`${name}: unexpected WAV chunk layout`);
  }
  const audioFmt = buf.readUInt16LE(20);
  const channels = buf.readUInt16LE(22);
  const sampleRate = buf.readUInt32LE(24);
  const bits = buf.readUInt16LE(34);
  const dataLen = buf.readUInt32LE(40);
  if (audioFmt !== 1 || channels !== 1 || sampleRate !== SAMPLE_RATE || bits !== 16) {
    throw new Error(
      `${name}: invalid format fmt=${audioFmt} ch=${channels} sr=${sampleRate} bits=${bits}`
    );
  }
  const frames = Math.floor(dataLen / 2);
  if (frames === 0 || 44 + dataLen !== buf.length) {
    throw new Error(`${name}: bad data chunk size ${dataLen} vs file ${buf.length}`);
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
  const minPeak = opts.minPeak ?? 0.78;
  const maxPeak = opts.maxPeak ?? 0.9;
  const minRms = opts.minRms ?? 0.01;
  if (peak < minPeak || peak > maxPeak || rms < minRms) {
    throw new Error(`${name}: out-of-range levels peak=${peak.toFixed(4)} rms=${rms.toFixed(4)}`);
  }

  return {
    durationSec: frames / SAMPLE_RATE,
    peak,
    rms,
    bytes: buf.length,
  };
}

/**
 * Execute a track's SFX specs (respecting `--only=<filter>`), validate each
 * encoded WAV against format and size/duration constraints, and write to OUT_DIR.
 */
export async function runSfxBuild(trackName, specs) {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const only = getOnlyFilter();
  const targets = only ? specs.filter((s) => s.file.includes(only)) : specs;
  if (only && targets.length === 0) {
    throw new Error(`${trackName}: no spec matches --only=${only}`);
  }

  console.log(
    `[${trackName}] Building ${targets.length}/${specs.length} WAVs${only ? ` (--only=${only})` : ''}...`
  );

  for (const spec of targets) {
    const raw = spec.build();
    const wav = finalizeAndEncodeWav(raw, {
      drive: spec.drive,
      fadeInMs: spec.fadeInMs,
      fadeOutMs: spec.fadeOutMs,
    });
    const stats = validateWav(wav, spec.file);

    if (spec.maxDurationSec !== undefined && stats.durationSec > spec.maxDurationSec) {
      throw new Error(
        `${spec.file}: duration ${stats.durationSec.toFixed(3)}s exceeds maxDurationSec=${spec.maxDurationSec}`
      );
    }
    if (spec.minBytes !== undefined && stats.bytes < spec.minBytes) {
      throw new Error(
        `${spec.file}: size ${stats.bytes}B below minBytes=${spec.minBytes}`
      );
    }
    if (spec.maxBytes !== undefined && stats.bytes > spec.maxBytes) {
      throw new Error(
        `${spec.file}: size ${stats.bytes}B exceeds maxBytes=${spec.maxBytes}`
      );
    }

    await fs.writeFile(path.join(OUT_DIR, spec.file), wav);
    console.log(
      `  [OK] ${spec.file.padEnd(28)} ${(stats.bytes / 1024).toFixed(1).padStart(5)} KiB  ${stats.durationSec.toFixed(3)}s  peak=${stats.peak.toFixed(3)}  rms=${stats.rms.toFixed(3)}  (${spec.desc})`
    );
  }

  console.log(`[${trackName}] Done: ${targets.length} WAV(s) validated and written to public/audio/.`);
}
