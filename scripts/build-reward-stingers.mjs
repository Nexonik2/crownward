#!/usr/bin/env node
/**
 * Generate studio-grade, zero-buzz mono 22,050 Hz 16-bit PCM RIFF .wav
 * reward, fanfare, horn, and collapse stingers in public/audio/ using warm
 * chorus additive/FM DSP, filtered breath/stone noise, and subtle multi-tap
 * hall reverb.
 *
 * Keeps user-approved sfx_horn_wave.wav, sfx_overtime_horn.wav, and
 * sfx_fanfare_victory.wav untouched unless --all is passed.
 *
 * Peak-normalized to -1.5 dBFS (PEAK_TARGET = 0.84), DC-removed, silence-trimmed,
 * with clean fade-in (>= 4 ms) and configurable release fade-out (>= 24 ms).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'public', 'audio');
const REGEN_ALL = process.argv.includes('--all');
const ONLY_FILTER = process.argv.find((a) => a.startsWith('--only='))?.slice('--only='.length);

const SAMPLE_RATE = 22050;
const PEAK_TARGET = 0.84; // ~ -1.5 dBFS
const SILENCE_THRESH = 0.002;
const TRIM_PAD_MS = 4;
const FADE_IN_MS = 4;
const DEFAULT_FADE_OUT_MS = 32;

function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeBuf(durationSec) {
  return new Float64Array(Math.max(1, Math.round(durationSec * SAMPLE_RATE)));
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Simple 1-pole low-pass filter to remove dry digital edge and add acoustic warmth.
 */
function applyLowPass(buf, cutoffHz) {
  const rc = 1 / (2 * Math.PI * Math.max(80, cutoffHz));
  const dt = 1 / SAMPLE_RATE;
  const alpha = dt / (rc + dt);
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    y += alpha * (buf[i] - y);
    buf[i] = y;
  }
}

/**
 * Lightweight multi-tap hall reverb (in-place additive wet tail) for orchestral cohesion.
 */
function applyHallReverb(buf, wet = 0.22, damp = 0.42) {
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
}

/**
 * Warm orchestral French-horn / brass voice (band-limited additive with optional
 * 3-voice detuned unison chorus + subtle filtered breath attack transient).
 */
function addWarmBrass(buf, startSec, durSec, freq, amp, brightness = 1.0, opts = {}) {
  const s0 = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const len = Math.max(1, Math.round(durSec * SAMPLE_RATE));
  const nyquist = SAMPLE_RATE * 0.42;
  const chorusDetunes = opts.chorus ? [0.996, 1.0, 1.004] : [1.0];
  const pitchEndRatio = opts.pitchEndRatio ?? 1.0;
  const breathAmp = opts.breathAmp ?? 0.0;
  const rng = createRng(opts.seed ?? Math.round(freq * 13));
  const weights = [1.0, 0.54, 0.3, 0.16 * brightness, 0.08 * brightness, 0.04 * brightness];
  const phases = chorusDetunes.map(() => rng() * Math.PI * 2);
  let lpNoise = 0;
  let hpPrev = 0;

  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SAMPLE_RATE;
    const u = i / len;
    const atkSec = opts.atkSec ?? 0.032;
    const relStart = opts.relStart ?? 0.72;
    const atk = Math.sin(Math.min(1, t / atkSec) * Math.PI * 0.5);
    const rel = u > relStart ? Math.cos(((u - relStart) / (1 - relStart)) * Math.PI * 0.5) : 1;
    const env = atk * rel * Math.exp(-t * (opts.decayRate ?? 0.52));

    const scoop = 1 - (opts.scoopAmt ?? 0.014) * Math.exp(-t * 32);
    const sag = 1 + (pitchEndRatio - 1) * Math.pow(u, opts.sagCurve ?? 1.35);
    const vib =
      1 +
      (opts.vibAmt ?? 0.0028) *
        Math.sin(2 * Math.PI * (opts.vibHz ?? 5.1) * t) *
        Math.min(1, t / 0.16);
    const baseF = freq * scoop * sag * vib;
    const bloom = clamp((t - 0.01) / 0.06, 0.22, 1.0);

    let voiceSum = 0;
    for (let v = 0; v < chorusDetunes.length; v++) {
      phases[v] += (2 * Math.PI * baseF * chorusDetunes[v]) / SAMPLE_RATE;
      let sample = 0;
      for (let k = 0; k < weights.length; k++) {
        const h = k + 1;
        if (baseF * h >= nyquist) break;
        const hDecay = k === 0 ? 1 : Math.pow(bloom, k * 0.65) * Math.exp(-t * (0.28 * k));
        sample += weights[k] * hDecay * Math.sin(phases[v] * h);
      }
      voiceSum += sample;
    }
    voiceSum /= chorusDetunes.length;

    let breath = 0;
    if (breathAmp > 0) {
      const n = rng() * 2 - 1;
      lpNoise = lpNoise * 0.72 + n * 0.28;
      const bp = lpNoise - hpPrev * 0.65;
      hpPrev = lpNoise;
      breath = bp * Math.exp(-t * 28) * breathAmp;
    }

    buf[s0 + i] += (voiceSum * 0.54 + breath) * env * amp;
  }
}

/**
 * Low slapstick muted brass / trombone "womp" voice for cartoon defeat cadence.
 */
function addSlapstickBrass(buf, startSec, durSec, freq, amp, sagEndRatio = 0.96, seed = 91) {
  const s0 = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const len = Math.max(1, Math.round(durSec * SAMPLE_RATE));
  const rng = createRng(seed);
  const nyquist = SAMPLE_RATE * 0.36;
  // Muted trombone formant weights (warm woody middle, soft upper partials)
  const weights = [1.0, 0.72, 0.42, 0.2, 0.08];
  let phase = 0;
  let lp = 0;
  let lpTone = 0;

  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SAMPLE_RATE;
    const u = i / len;
    const atk = Math.sin(Math.min(1, t / 0.022) * Math.PI * 0.5);
    const relStart = 0.74;
    const rel = u > relStart ? Math.cos(((u - relStart) / (1 - relStart)) * Math.PI * 0.5) : 1;
    const env = atk * rel * Math.exp(-t * 0.68);

    // Expressive cartoon wah/pitch-bend sag
    const wah = 1 - 0.025 * Math.sin(Math.min(1, u * 1.4) * Math.PI);
    const slide = 1 + (sagEndRatio - 1) * Math.pow(u, 1.15);
    const vib = u > 0.32 ? 1 + 0.008 * Math.sin(2 * Math.PI * 5.6 * t) * Math.min(1, (u - 0.32) / 0.25) : 1;
    const f = freq * wah * slide * vib;
    phase += (2 * Math.PI * f) / SAMPLE_RATE;

    // Gentle mouth-mute vowel sweep (opens slightly then closes)
    const bright = 0.48 + 0.52 * Math.sin(Math.min(1, t / 0.14) * Math.PI * 0.5) * (1 - u * 0.45);
    let raw = 0;
    for (let k = 0; k < weights.length; k++) {
      const h = k + 1;
      if (f * h >= nyquist) break;
      raw += weights[k] * Math.pow(bright, k * 0.7) * Math.sin(phase * h);
    }

    // Soft breathy lip buzz at note onset
    const n = rng() * 2 - 1;
    lp = lp * 0.78 + n * 0.22;
    const puff = lp * Math.exp(-t * 36) * 0.12;

    // Dynamic warm low-pass smoothing
    const toneMix = 0.2 + 0.25 * bright;
    lpTone = lpTone * (1 - toneMix) + (raw * 0.5 + puff) * toneMix;
    buf[s0 + i] += lpTone * env * amp * 1.35;
  }
}

/**
 * Plucked harp / celesta string harmonic voice.
 */
function addHarpPluck(buf, startSec, durSec, freq, amp) {
  const s0 = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const len = Math.max(1, Math.round(durSec * SAMPLE_RATE));
  const nyquist = SAMPLE_RATE * 0.44;
  const partials = [1.0, 0.46, 0.22, 0.1, 0.045];

  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SAMPLE_RATE;
    const u = i / len;
    const atk = Math.min(1, t / 0.004);
    const rel = u > 0.78 ? Math.cos(((u - 0.78) / 0.22) * Math.PI * 0.5) : 1;
    let sample = 0;
    for (let k = 0; k < partials.length; k++) {
      const h = k + 1;
      const hf = freq * h;
      if (hf >= nyquist) break;
      const decay = Math.exp(-t * (2.5 + k * 2.0));
      sample += partials[k] * decay * Math.sin(2 * Math.PI * hf * t);
    }
    buf[s0 + i] += sample * atk * rel * amp * 0.62;
  }
}

/**
 * Crystalline chime / bell voice using warm FM + harmonic partials.
 */
function addCrystalBell(buf, startSec, durSec, freq, amp, sparkle = 1.0) {
  const s0 = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const len = Math.max(1, Math.round(durSec * SAMPLE_RATE));
  const nyquist = SAMPLE_RATE * 0.44;

  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SAMPLE_RATE;
    const u = i / len;
    const atk = Math.min(1, t / 0.0035);
    const rel = u > 0.76 ? Math.cos(((u - 0.76) / 0.24) * Math.PI * 0.5) : 1;

    const modIndex = 0.65 * sparkle * Math.exp(-t * 15);
    const mod = modIndex * Math.sin(2 * Math.PI * freq * 2.0 * t);

    let s =
      0.74 * Math.exp(-t * 3.0) * Math.sin(2 * Math.PI * freq * t + mod) +
      0.26 * Math.exp(-t * 5.4) * Math.sin(2 * Math.PI * freq * 2.0 * t);
    if (freq * 3.0 < nyquist) {
      s += 0.11 * sparkle * Math.exp(-t * 8.2) * Math.sin(2 * Math.PI * freq * 3.0 * t);
    }
    if (freq * 4.02 < nyquist) {
      s += 0.045 * sparkle * Math.exp(-t * 11.5) * Math.sin(2 * Math.PI * freq * 4.02 * t);
    }
    buf[s0 + i] += s * atk * rel * amp * 0.7;
  }
}

/**
 * Resonant orchestral war drum / timpani hit with leather transient.
 */
function addWarDrum(buf, startSec, durSec, startFreq, endFreq, amp, seed = 101) {
  const s0 = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const len = Math.max(1, Math.round(durSec * SAMPLE_RATE));
  const rng = createRng(seed);
  let phase = 0;
  let lp = 0;

  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SAMPLE_RATE;
    const u = i / len;
    const atk = Math.min(1, t / 0.004);
    const rel = u > 0.74 ? Math.cos(((u - 0.74) / 0.26) * Math.PI * 0.5) : 1;
    const freq = endFreq + (startFreq - endFreq) * Math.exp(-t * 28);
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;

    const body =
      (Math.sin(phase) + 0.34 * Math.sin(phase * 1.52) * Math.exp(-t * 11)) *
      Math.exp(-t * 5.8);

    const rawNoise = rng() * 2 - 1;
    lp = lp * 0.7 + rawNoise * 0.3;
    const slap = lp * Math.exp(-t * 40) * 0.32;

    buf[s0 + i] += (body + slap) * atk * rel * amp;
  }
}

/**
 * Crisp metallic coin clink / shimmer ping with smooth natural decay.
 */
function addCoinPing(buf, startSec, freq, amp, durSec = 0.38) {
  const s0 = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const len = Math.max(1, Math.round(durSec * SAMPLE_RATE));
  const nyquist = SAMPLE_RATE * 0.44;
  const ratios = [1.0, 1.57, 2.38, 3.11];
  const gains = [0.65, 0.32, 0.18, 0.08];

  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SAMPLE_RATE;
    const u = i / len;
    const atk = Math.min(1, t / 0.002);
    const rel = u > 0.7 ? Math.cos(((u - 0.7) / 0.3) * Math.PI * 0.5) : 1;
    let s = 0;
    for (let k = 0; k < ratios.length; k++) {
      const rf = freq * ratios[k];
      if (rf >= nyquist) break;
      s += gains[k] * Math.exp(-t * (9.5 + k * 6.0)) * Math.sin(2 * Math.PI * rf * t);
    }
    buf[s0 + i] += s * atk * rel * amp * 0.68;
  }
}

/**
 * Crisp metallic/wood latch click + thud for chest reveal.
 */
function addLatchSnap(buf, startSec, amp, seed = 404) {
  const durSec = 0.14;
  const s0 = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const len = Math.max(1, Math.round(durSec * SAMPLE_RATE));
  const rng = createRng(seed);
  let lp = 0;

  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SAMPLE_RATE;
    const atk = Math.min(1, t / 0.002);
    const click =
      (0.55 * Math.sin(2 * Math.PI * 1380 * t) + 0.38 * Math.sin(2 * Math.PI * 2240 * t)) *
      Math.exp(-t * 48);
    const thump = Math.sin(2 * Math.PI * 195 * t * Math.exp(-t * 14)) * Math.exp(-t * 28);
    const n = rng() * 2 - 1;
    lp = lp * 0.55 + n * 0.45;
    const wood = lp * Math.exp(-t * 36) * 0.25;
    buf[s0 + i] += (click + thump * 0.75 + wood) * atk * amp;
  }
}

/**
 * Warm masonry hammer tap for building upgrade base.
 */
function addHammerTap(buf, startSec, amp, seed = 707) {
  const durSec = 0.2;
  const s0 = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const len = Math.max(1, Math.round(durSec * SAMPLE_RATE));
  const rng = createRng(seed);
  let lp = 0;

  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SAMPLE_RATE;
    const atk = Math.min(1, t / 0.002);
    const ring =
      0.42 * Math.sin(2 * Math.PI * 840 * t) * Math.exp(-t * 16) +
      0.24 * Math.sin(2 * Math.PI * 1340 * t) * Math.exp(-t * 22);
    const impact = Math.sin(2 * Math.PI * 145 * t) * Math.exp(-t * 30) * 0.85;
    const n = rng() * 2 - 1;
    lp = lp * 0.65 + n * 0.35;
    const grit = lp * Math.exp(-t * 42) * 0.32;
    buf[s0 + i] += (ring + impact + grit) * atk * amp;
  }
}

/**
 * Low-passed rock/masonry crumble burst for heavy tower collapse.
 */
function addStoneBurst(buf, startSec, durSec, cutoffWeight, amp, seed = 808) {
  const s0 = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const len = Math.max(1, Math.round(durSec * SAMPLE_RATE));
  const rng = createRng(seed);
  let lp1 = 0;
  let lp2 = 0;

  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SAMPLE_RATE;
    const u = i / len;
    const atk = Math.min(1, t / 0.006);
    const rel = u > 0.65 ? Math.cos(((u - 0.65) / 0.35) * Math.PI * 0.5) : 1;
    const env = atk * rel * Math.exp(-t * 4.2);
    const raw = rng() * 2 - 1;
    lp1 = lp1 * cutoffWeight + raw * (1 - cutoffWeight);
    lp2 = lp2 * Math.min(0.96, cutoffWeight + 0.08) + lp1 * (1 - Math.min(0.96, cutoffWeight + 0.08));
    // Occasional boulder clack impulses inside the rubble stream
    const clack = Math.pow(rng(), 28) * (rng() < 0.5 ? -1 : 1) * 1.4;
    buf[s0 + i] += (lp2 * 1.55 + clack * 0.35) * env * amp;
  }
}

/**
 * Gentle soft-knee mastering limiter + DC removal + trim + fade + -1.5 dBFS normalize + WAV encode.
 */
function finalizeAndEncodeWav(rawBuf, opts = {}) {
  const n = rawBuf.length;
  const work = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    work[i] = Math.tanh(rawBuf[i] * (opts.drive ?? 0.95));
  }

  // DC offset removal
  let sum = 0;
  for (let i = 0; i < n; i++) sum += work[i];
  const mean = sum / n;
  for (let i = 0; i < n; i++) work[i] -= mean;

  // Peak normalize before silence check so quiet tails don't confuse threshold
  let rawPeak = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(work[i]);
    if (a > rawPeak) rawPeak = a;
  }
  if (rawPeak > 1e-6) {
    const scale = 1.0 / rawPeak;
    for (let i = 0; i < n; i++) work[i] *= scale;
  }

  // Trim leading / trailing silence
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

  const fadeIn = Math.min(Math.floor(len / 4), Math.round((FADE_IN_MS / 1000) * SAMPLE_RATE));
  const fadeOutMs = opts.fadeOutMs ?? DEFAULT_FADE_OUT_MS;
  const fadeOut = Math.min(Math.floor(len / 2.4), Math.round((fadeOutMs / 1000) * SAMPLE_RATE));
  for (let i = 0; i < fadeIn; i++) {
    out[i] *= i / Math.max(1, fadeIn);
  }
  for (let i = 0; i < fadeOut; i++) {
    const t = i / Math.max(1, fadeOut);
    out[len - 1 - i] *= Math.sin(t * Math.PI * 0.5);
  }

  // Final peak normalization to PEAK_TARGET (0.84, ~ -1.5 dBFS)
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

function validateWav(buf, name) {
  if (buf.length < 44) throw new Error(`${name}: WAV too short (${buf.length} bytes)`);
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error(`${name}: missing RIFF/WAVE header`);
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
  if (peak < 0.78 || peak > 0.88 || rms < 0.02) {
    throw new Error(`${name}: out-of-range levels peak=${peak.toFixed(4)} rms=${rms.toFixed(4)}`);
  }
  return { durationSec: frames / SAMPLE_RATE, peak, rms };
}

// --- Studio Stinger Generators ---

const STINGERS = [
  {
    file: 'sfx_fanfare_victory.wav',
    keepExisting: true,
    desc: 'Warm orchestral brass/chime major fanfare (user-approved)',
    build: () => {
      const b = makeBuf(1.18);
      addWarDrum(b, 0.0, 0.28, 128, 62, 0.45, 11);
      addWarmBrass(b, 0.0, 0.16, 392.0, 0.52, 0.95);
      addCrystalBell(b, 0.0, 0.34, 783.99, 0.26, 0.8);
      addWarmBrass(b, 0.11, 0.16, 493.88, 0.55, 0.98);
      addCrystalBell(b, 0.11, 0.34, 987.77, 0.28, 0.85);
      addWarmBrass(b, 0.22, 0.18, 587.33, 0.6, 1.0);
      addCrystalBell(b, 0.22, 0.4, 1174.66, 0.32, 0.9);
      addWarDrum(b, 0.35, 0.36, 132, 58, 0.52, 12);
      addWarmBrass(b, 0.35, 0.78, 392.0, 0.45, 0.88);
      addWarmBrass(b, 0.35, 0.78, 493.88, 0.4, 0.92);
      addWarmBrass(b, 0.35, 0.78, 587.33, 0.42, 0.96);
      addWarmBrass(b, 0.35, 0.8, 783.99, 0.58, 1.05);
      addCrystalBell(b, 0.35, 0.78, 1567.98, 0.34, 1.05);
      addHarpPluck(b, 0.42, 0.65, 1174.66, 0.22);
      addHarpPluck(b, 0.48, 0.62, 1567.98, 0.24);
      return b;
    },
  },
  {
    file: 'sfx_fanfare_defeat.wav',
    fadeOutMs: 110,
    desc: '3-note cartoon slapstick low brass womp-womp-wooooomp (+19% higher)',
    build: () => {
      const b = makeBuf(1.32);
      // Short-short-long descending chromatic sigh (Ab3 -> G3 -> Gb3 drooping -11%)
      addSlapstickBrass(b, 0.0, 0.2, 207.65, 0.72, 0.96, 91); // Ab3 short
      addSlapstickBrass(b, 0.22, 0.2, 196.0, 0.74, 0.95, 92); // G3 short
      addWarDrum(b, 0.44, 0.36, 122, 54, 0.32, 93); // soft muffled thud on note 3
      addSlapstickBrass(b, 0.44, 0.8, 185.0, 0.84, 0.89, 94); // Gb3 long sag
      applyLowPass(b, 1800);
      applyHallReverb(b, 0.18, 0.52);
      return b;
    },
  },
  {
    file: 'sfx_horn_wave.wav',
    keepExisting: true,
    desc: 'Brisk warm battle horn call (user-approved)',
    build: () => {
      const b = makeBuf(0.66);
      addWarDrum(b, 0.0, 0.24, 130, 64, 0.42, 21);
      addWarmBrass(b, 0.0, 0.18, 293.66, 0.58, 0.92);
      addWarmBrass(b, 0.14, 0.48, 440.0, 0.64, 1.0);
      addWarmBrass(b, 0.14, 0.48, 220.0, 0.36, 0.72);
      addCrystalBell(b, 0.16, 0.42, 880.0, 0.16, 0.7);
      return b;
    },
  },
  {
    file: 'sfx_horn_boss.wav',
    fadeOutMs: 120,
    desc: 'Warm cinematic unison war-horn + resonant timpani + hall reverb',
    build: () => {
      const b = makeBuf(1.38);
      // Resonant deep timpani entrance
      addWarDrum(b, 0.0, 0.42, 112, 42, 0.78, 31);
      addWarDrum(b, 0.2, 0.44, 108, 40, 0.72, 32);
      // Unison brass chorus with breathy attack transients (zero dry sine buzz)
      addWarmBrass(b, 0.16, 0.34, 146.83, 0.46, 0.76, {
        chorus: true,
        breathAmp: 0.22,
        atkSec: 0.055,
        seed: 131,
      }); // D3
      addWarmBrass(b, 0.34, 0.36, 220.0, 0.5, 0.82, {
        chorus: true,
        breathAmp: 0.2,
        atkSec: 0.05,
        seed: 132,
      }); // A3
      // Grand fifth/octave war-horn swell
      addWarDrum(b, 0.46, 0.56, 118, 44, 0.76, 33);
      addWarmBrass(b, 0.46, 0.82, 73.42, 0.42, 0.62, {
        chorus: true,
        breathAmp: 0.14,
        atkSec: 0.06,
        relStart: 0.62,
        seed: 133,
      }); // D2 sub-brass weight
      addWarmBrass(b, 0.46, 0.82, 146.83, 0.52, 0.78, {
        chorus: true,
        breathAmp: 0.22,
        atkSec: 0.052,
        relStart: 0.62,
        seed: 134,
      }); // D3
      addWarmBrass(b, 0.46, 0.82, 220.0, 0.46, 0.82, {
        chorus: true,
        breathAmp: 0.16,
        atkSec: 0.055,
        relStart: 0.62,
        seed: 135,
      }); // A3
      addWarmBrass(b, 0.48, 0.8, 293.66, 0.44, 0.84, {
        chorus: true,
        breathAmp: 0.12,
        atkSec: 0.065,
        relStart: 0.62,
        seed: 136,
      }); // D4
      applyLowPass(b, 1750);
      applyHallReverb(b, 0.28, 0.48);
      return b;
    },
  },
  {
    file: 'sfx_overtime_horn.wav',
    keepExisting: true,
    desc: 'Urgent brass/timpani frenzy stinger (user-approved)',
    build: () => {
      const b = makeBuf(0.74);
      addWarDrum(b, 0.0, 0.22, 145, 72, 0.55, 41);
      addWarDrum(b, 0.11, 0.22, 155, 78, 0.58, 42);
      addWarmBrass(b, 0.0, 0.13, 392.0, 0.52, 1.0);
      addWarmBrass(b, 0.11, 0.14, 493.88, 0.56, 1.02);
      addWarDrum(b, 0.22, 0.34, 160, 68, 0.62, 43);
      addWarmBrass(b, 0.22, 0.5, 587.33, 0.6, 1.08);
      addWarmBrass(b, 0.22, 0.5, 783.99, 0.52, 1.1);
      return b;
    },
  },
  {
    file: 'sfx_jingle_boon.wav',
    fadeOutMs: 65,
    desc: 'Warm crisp G-major 2-note harp + crystal bell flourish (replaces 8-bit chirp)',
    build: () => {
      const b = makeBuf(0.5);
      addHarpPluck(b, 0.0, 0.36, 783.99, 0.58); // G5
      addCrystalBell(b, 0.0, 0.38, 783.99, 0.26, 0.72);
      addHarpPluck(b, 0.075, 0.4, 987.77, 0.64); // B5
      addCrystalBell(b, 0.075, 0.42, 987.77, 0.32, 0.8);
      applyHallReverb(b, 0.18, 0.44);
      return b;
    },
  },
  {
    file: 'sfx_jingle_boon_rare.wav',
    fadeOutMs: 80,
    desc: 'Warm G-major 4-note ascending harp + crystal bell arpeggio',
    build: () => {
      const b = makeBuf(0.76);
      const notes = [783.99, 987.77, 1174.66, 1567.98]; // G5 B5 D6 G6
      notes.forEach((f, idx) => {
        const t = idx * 0.068;
        addHarpPluck(b, t, 0.48, f, 0.52);
        addCrystalBell(b, t + 0.008, 0.52, f, 0.28, 0.88);
      });
      applyHallReverb(b, 0.22, 0.42);
      return b;
    },
  },
  {
    file: 'sfx_jingle_boon_heroic.wav',
    fadeOutMs: 110,
    desc: 'Unified Heroic Reward stinger in G major (harp sweep + horn swell + celestial bell)',
    build: () => {
      const b = makeBuf(1.18);
      // Warm G-major horn swell base
      addWarmBrass(b, 0.04, 1.0, 196.0, 0.32, 0.7, { chorus: true, atkSec: 0.06, seed: 241 }); // G3
      addWarmBrass(b, 0.08, 0.96, 293.66, 0.28, 0.76, { chorus: true, atkSec: 0.06, seed: 242 }); // D4
      addWarmBrass(b, 0.28, 0.78, 392.0, 0.34, 0.82, { chorus: true, atkSec: 0.05, seed: 243 }); // G4
      // Lush G-major ascending harp sweep + celestial sparkle
      const arp = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66, 1567.98];
      arp.forEach((f, idx) => {
        const t = idx * 0.06;
        addHarpPluck(b, t, 0.62, f, 0.44);
        addCrystalBell(b, t + 0.01, 0.68, f, 0.3, 1.02);
      });
      addCrystalBell(b, 0.42, 0.72, 2349.32, 0.2, 1.15); // D7 gentle crown sparkle
      applyHallReverb(b, 0.26, 0.42);
      return b;
    },
  },
  {
    file: 'sfx_jingle_upgrade.wav',
    fadeOutMs: 75,
    desc: 'Warm masonry hammer tap + uplifting G-major 3-note chime (building base)',
    build: () => {
      const b = makeBuf(0.64);
      addHammerTap(b, 0.0, 0.54, 601);
      const notes = [392.0, 493.88, 587.33]; // G4 B4 D5
      notes.forEach((f, idx) => {
        const t = 0.065 + idx * 0.072;
        addHarpPluck(b, t, 0.42, f * 2, 0.34);
        addCrystalBell(b, t, 0.44, f, 0.46, 0.76);
      });
      addWarmBrass(b, 0.21, 0.38, 392.0, 0.24, 0.72, { chorus: true, atkSec: 0.035, seed: 611 });
      applyHallReverb(b, 0.2, 0.44);
      return b;
    },
  },
  {
    file: 'sfx_chest_relic.wav',
    fadeOutMs: 100,
    desc: 'Heavy chest latch + luminous G-major relic bell reveal',
    build: () => {
      const b = makeBuf(1.1);
      addLatchSnap(b, 0.0, 0.72, 505);
      addLatchSnap(b, 0.09, 0.56, 506);
      const chimes = [587.33, 783.99, 987.77, 1174.66, 1567.98];
      chimes.forEach((f, idx) => {
        const t = 0.16 + idx * 0.075;
        addCrystalBell(b, t, 0.7, f, 0.38, 1.0);
        addHarpPluck(b, t, 0.55, f * 0.5, 0.3);
      });
      addWarmBrass(b, 0.34, 0.66, 392.0, 0.28, 0.74, { chorus: true, atkSec: 0.05, seed: 511 });
      applyHallReverb(b, 0.24, 0.44);
      return b;
    },
  },
  {
    file: 'sfx_trade_coins.wav',
    fadeOutMs: 140,
    desc: 'Crisp pouch clink + bright coin shimmer with natural 0.84s metallic ring-out',
    build: () => {
      const b = makeBuf(0.86);
      addWarDrum(b, 0.0, 0.09, 180, 95, 0.28, 711);
      addCoinPing(b, 0.0, 2489.02, 0.56, 0.36);
      addCoinPing(b, 0.06, 3135.96, 0.6, 0.4);
      addCoinPing(b, 0.13, 3729.31, 0.62, 0.44);
      addCoinPing(b, 0.205, 4186.01, 0.52, 0.48);
      addCrystalBell(b, 0.16, 0.64, 1567.98, 0.24, 0.8); // natural tail ring-out
      applyHallReverb(b, 0.22, 0.46);
      return b;
    },
  },
  {
    file: 'sfx_mana_ready.wav',
    fadeOutMs: 65,
    desc: 'Gentle crystalline G-major bell ping (G5 -> D6)',
    build: () => {
      const b = makeBuf(0.48);
      addCrystalBell(b, 0.0, 0.4, 783.99, 0.54, 0.72); // G5
      addCrystalBell(b, 0.055, 0.42, 1174.66, 0.6, 0.8); // D6
      applyHallReverb(b, 0.16, 0.4);
      return b;
    },
  },
  {
    file: 'sfx_tower_collapse.wav',
    fadeOutMs: 120,
    desc: 'Heavy stone tower collapse (deep boom + crumbling boulders + rubble dust)',
    build: () => {
      const b = makeBuf(0.84);
      addWarDrum(b, 0.0, 0.46, 108, 34, 0.9, 801); // deep structural boom
      addStoneBurst(b, 0.0, 0.42, 0.76, 0.95, 802); // initial wall crack
      addStoneBurst(b, 0.13, 0.48, 0.82, 0.78, 803); // falling masonry slab
      addWarDrum(b, 0.24, 0.34, 88, 32, 0.56, 804); // secondary boulder slam
      addStoneBurst(b, 0.29, 0.5, 0.88, 0.55, 805); // settling rubble & dust
      applyLowPass(b, 1850);
      return b;
    },
  },
  {
    file: 'sfx_attack_arcane.wav',
    fadeOutMs: 65,
    desc: 'Mysterious crystalline arcane spell cast (zero air/snort noise)',
    build: () => {
      const b = makeBuf(0.44);
      // Warm subtle low body pulse at E3 (164.81 Hz)
      const bodyLen = Math.round(0.16 * SAMPLE_RATE);
      for (let i = 0; i < bodyLen && i < b.length; i++) {
        const t = i / SAMPLE_RATE;
        const u = i / bodyLen;
        const env = Math.sin(Math.min(1, u / 0.28) * Math.PI * 0.5) * Math.exp(-t * 14);
        b[i] += Math.sin(2 * Math.PI * 164.81 * t) * env * 0.16;
      }
      // Soft mystical upward shimmer-glide voices (E4->E5 and B4->B5, zero wind/noise)
      const glideLen = Math.round(0.22 * SAMPLE_RATE);
      const voices = [
        { f0: 329.63, f1: 659.25, amp: 0.24, detune: 0.997 },
        { f0: 329.63, f1: 659.25, amp: 0.2, detune: 1.003 },
        { f0: 493.88, f1: 987.77, amp: 0.16, detune: 1.0 },
      ];
      for (const v of voices) {
        let phase = 0;
        for (let i = 0; i < glideLen && i < b.length; i++) {
          const t = i / SAMPLE_RATE;
          const u = i / glideLen;
          const atk = Math.sin(Math.min(1, t / 0.024) * Math.PI * 0.5);
          const rel = u > 0.62 ? Math.cos(((u - 0.62) / 0.38) * Math.PI * 0.5) : 1;
          const vib = 1 + 0.008 * Math.sin(2 * Math.PI * 6.5 * t);
          const f = (v.f0 * Math.pow(v.f1 / v.f0, Math.pow(u, 0.82))) * v.detune * vib;
          phase += (2 * Math.PI * f) / SAMPLE_RATE;
          const fmMod = 0.26 * Math.exp(-t * 9) * Math.sin(phase * 2.0);
          b[i] += Math.sin(phase + fmMod) * atk * rel * v.amp;
        }
      }
      // Sparkling E-minor-add9 / Lydian arcane celesta cascade
      const notes = [
        { t: 0.015, f: 659.25, amp: 0.34, dur: 0.34 },
        { t: 0.043, f: 987.77, amp: 0.38, dur: 0.34 },
        { t: 0.071, f: 1479.98, amp: 0.42, dur: 0.34 },
        { t: 0.1, f: 1567.98, amp: 0.44, dur: 0.33 },
      ];
      for (const n of notes) {
        addCrystalBell(b, n.t, n.dur, n.f, n.amp, 0.95);
        addHarpPluck(b, n.t, Math.min(0.28, n.dur), n.f, n.amp * 0.42);
      }
      applyHallReverb(b, 0.24, 0.44);
      return b;
    },
  },
];

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const targets = ONLY_FILTER
    ? STINGERS.filter((s) => s.file.includes(ONLY_FILTER))
    : STINGERS;
  if (ONLY_FILTER && targets.length === 0) {
    throw new Error(`No stinger matches --only=${ONLY_FILTER}`);
  }
  console.log(
    `Processing ${targets.length}/${STINGERS.length} studio WAV stingers (REGEN_ALL=${REGEN_ALL}${ONLY_FILTER ? `, ONLY=${ONLY_FILTER}` : ''})...`
  );

  for (const stinger of targets) {
    const outPath = path.join(OUT_DIR, stinger.file);
    if (stinger.keepExisting && !REGEN_ALL) {
      try {
        const existing = await fs.readFile(outPath);
        const stats = validateWav(existing, stinger.file);
        console.log(
          `  [KEEP] ${stinger.file.padEnd(26)} ${(existing.length / 1024).toFixed(1).padStart(5)} KiB  ${stats.durationSec.toFixed(3)}s  peak=${stats.peak.toFixed(3)}  rms=${stats.rms.toFixed(3)}  (${stinger.desc})`
        );
        continue;
      } catch {
        // Fall through to regenerate if missing
      }
    }
    const raw = stinger.build();
    const wav = finalizeAndEncodeWav(raw, { fadeOutMs: stinger.fadeOutMs });
    const stats = validateWav(wav, stinger.file);
    await fs.writeFile(outPath, wav);
    console.log(
      `  [OK]   ${stinger.file.padEnd(26)} ${(wav.length / 1024).toFixed(1).padStart(5)} KiB  ${stats.durationSec.toFixed(3)}s  peak=${stats.peak.toFixed(3)}  rms=${stats.rms.toFixed(3)}  (${stinger.desc})`
    );
  }

  console.log('Done: all stingers validated at 22050 Hz 16-bit mono PCM (~ -1.5 dBFS).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
