#!/usr/bin/env node
/**
 * Track 2 SFX Generator: 12 Spell, Arcane, Healing & Crit WAVs in public/audio/.
 *
 * Uses shared DSP primitives from ./audio-dsp-lib.mjs to produce crisp,
 * mobile-clear, 22,050 Hz 16-bit mono PCM WAVs peak-normalized to -1.5 dBFS.
 * Supports `--only=<filter>` via `runSfxBuild`.
 */

import {
  SAMPLE_RATE,
  makeBuf,
  createRng,
  clamp,
  mixInto,
  biquadLPF,
  biquadHPF,
  biquadBPF,
  addModalHit,
  addKarplusStrong,
  addFilteredNoise,
  addCrackleBurst,
  applyRoomReverb,
  applyHallReverb,
  runSfxBuild,
} from './audio-dsp-lib.mjs';

/**
 * Helper: Add a frequency-swept sinusoidal/harmonic contour with smooth attack & decay.
 */
function addSweptTone(buf, startSec, durSec, startFreq, endFreq, amp, opts = {}) {
  const s0 = Math.round(startSec * SAMPLE_RATE);
  const len = Math.max(1, Math.round(durSec * SAMPLE_RATE));
  if (s0 >= buf.length || s0 + len <= 0) return;

  const nyquist = SAMPLE_RATE * 0.46;
  const atkSec = Math.max(0.002, opts.atkSec ?? 0.012);
  const relStart = clamp(opts.relStart ?? 0.72, 0.05, 0.99);
  const expCurve = opts.expCurve ?? true;
  const harmonics = opts.harmonics ?? [1];
  const phases = harmonics.map(() => opts.phase ?? 0);

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx >= buf.length) break;
    const t = i / SAMPLE_RATE;
    const u = i / len;
    const fBase = expCurve
      ? startFreq * Math.pow(endFreq / Math.max(20, startFreq), u)
      : startFreq + (endFreq - startFreq) * u;

    const atk = Math.sin(Math.min(1, t / atkSec) * Math.PI * 0.5);
    const rel = u > relStart ? Math.cos(((u - relStart) / (1 - relStart)) * Math.PI * 0.5) : 1;
    const decayEnv = opts.decay ? Math.exp(-t * opts.decay) : 1;
    const env = atk * rel * decayEnv * amp;

    if (idx >= 0) {
      let sample = 0;
      for (let h = 0; h < harmonics.length; h++) {
        const mult = h + 1;
        const f = clamp(fBase * mult, 20, nyquist);
        phases[h] += (2 * Math.PI * f) / SAMPLE_RATE;
        sample += Math.sin(phases[h]) * harmonics[h];
      }
      buf[idx] += sample * env;
    }
  }
}

/**
 * 1. sfx_frost.wav — Crystalline frost shatter + icy high-frequency ring + cold wind puff.
 */
function buildFrost() {
  const buf = makeBuf(0.62);

  // Cold wind expansion puff (mid-high presence + crisp frosty air)
  addFilteredNoise(buf, 0.0, 0.34, 0.42, {
    kind: 'bpf',
    freq: 2700,
    endFreq: 920,
    q: 1.25,
    atkSec: 0.008,
    decay: 6.2,
    seed: 101,
  });
  addFilteredNoise(buf, 0.01, 0.28, 0.24, {
    kind: 'hpf',
    freq: 3600,
    endFreq: 1700,
    q: 0.85,
    atkSec: 0.005,
    decay: 8.5,
    seed: 102,
  });

  // Subtle freeze thump for weight on small speakers
  addModalHit(
    buf,
    0.0,
    [
      { freq: 165, endFreq: 74, amp: 0.44, decay: 18 },
      { freq: 310, endFreq: 148, amp: 0.26, decay: 22 },
    ],
    1.0
  );

  // Crystalline ice shatter shards (staggered inharmonic glass/crystal modes)
  const shards = [
    { t: 0.004, f1: 1680, f2: 2540, f3: 3780, g: 0.36 },
    { t: 0.022, f1: 1990, f2: 2960, f3: 4410, g: 0.32 },
    { t: 0.045, f1: 1510, f2: 2310, f3: 3420, g: 0.28 },
    { t: 0.072, f1: 2180, f2: 3290, f3: 4860, g: 0.24 },
    { t: 0.104, f1: 1820, f2: 2740, f3: 4120, g: 0.18 },
  ];
  for (const s of shards) {
    addModalHit(
      buf,
      s.t,
      [
        { freq: s.f1, amp: 0.55, decay: 17 },
        { freq: s.f2, amp: 0.42, decay: 21 },
        { freq: s.f3, amp: 0.28, decay: 26 },
      ],
      s.g
    );
  }

  // Fine ice-fracture crackle
  addCrackleBurst(buf, 0.008, 0.26, 0.34, {
    densityHz: 250,
    centerHz: 3900,
    q: 2.1,
    seed: 103,
  });

  // Icy high-frequency shimmering ring tail
  addModalHit(
    buf,
    0.014,
    [
      { freq: 1480, amp: 0.24, decay: 6.8 },
      { freq: 2217, amp: 0.20, decay: 7.4 },
      { freq: 2965, amp: 0.15, decay: 8.6 },
      { freq: 3950, amp: 0.10, decay: 10.5 },
    ],
    1.0
  );

  applyRoomReverb(buf, 0.2, 0.35);
  return buf;
}

/**
 * 2. sfx_fireball.wav — Punchy meteor impact sub-thump + roaring fire crackle burst.
 */
function buildFireball() {
  const buf = makeBuf(0.88);

  // Punchy meteor impact sub-thump + mid-chest knock
  addModalHit(
    buf,
    0.0,
    [
      { freq: 148, endFreq: 42, amp: 0.78, decay: 6.8 },
      { freq: 255, endFreq: 70, amp: 0.56, decay: 9.5 },
      { freq: 440, endFreq: 120, amp: 0.40, decay: 13 },
      { freq: 820, endFreq: 240, amp: 0.24, decay: 18 },
    ],
    1.0
  );

  // 600 Hz - 2.4 kHz impact punch crack for mobile clarity
  addFilteredNoise(buf, 0.0, 0.18, 0.72, {
    kind: 'bpf',
    freq: 1450,
    endFreq: 480,
    q: 0.95,
    atkSec: 0.003,
    decay: 9.5,
    seed: 201,
  });

  // Roaring fire eruption body
  addFilteredNoise(buf, 0.01, 0.78, 0.58, {
    kind: 'lpf',
    freq: 2100,
    endFreq: 440,
    q: 0.8,
    atkSec: 0.012,
    decay: 4.0,
    seed: 202,
  });
  addFilteredNoise(buf, 0.015, 0.7, 0.52, {
    kind: 'bpf',
    freq: 920,
    endFreq: 380,
    q: 1.05,
    atkSec: 0.016,
    decay: 4.3,
    seed: 203,
  });

  // Blazing fire crackle burst
  addCrackleBurst(buf, 0.02, 0.68, 0.58, {
    densityHz: 280,
    centerHz: 2450,
    q: 1.35,
    seed: 204,
  });
  addCrackleBurst(buf, 0.035, 0.56, 0.36, {
    densityHz: 170,
    centerHz: 1420,
    q: 1.2,
    seed: 205,
  });

  applyHallReverb(buf, 0.2, 0.48);
  return buf;
}

/**
 * 3. sfx_deploy_spell.wav — Clean parchment-to-spark arcane release swoosh.
 */
function buildDeploySpell() {
  const buf = makeBuf(0.42);

  // Tactile parchment flick transient
  addModalHit(
    buf,
    0.0,
    [
      { freq: 320, endFreq: 170, amp: 0.28, decay: 46 },
      { freq: 860, amp: 0.22, decay: 54 },
    ],
    1.0
  );
  addFilteredNoise(buf, 0.0, 0.11, 0.34, {
    kind: 'bpf',
    freq: 1200,
    endFreq: 2650,
    q: 1.5,
    atkSec: 0.004,
    decay: 18,
    seed: 301,
  });

  // Upward arcane release swoosh
  addFilteredNoise(buf, 0.025, 0.28, 0.46, {
    kind: 'bpf',
    freq: 780,
    endFreq: 3150,
    q: 1.8,
    atkSec: 0.028,
    decay: 6.5,
    seed: 302,
  });

  // Crisp non-melodic spark tail
  addModalHit(
    buf,
    0.075,
    [
      { freq: 1120, endFreq: 1340, amp: 0.22, decay: 15 },
      { freq: 1690, endFreq: 1960, amp: 0.18, decay: 18 },
      { freq: 2470, amp: 0.14, decay: 22 },
      { freq: 3310, amp: 0.1, decay: 26 },
    ],
    1.0
  );
  addCrackleBurst(buf, 0.06, 0.2, 0.26, {
    densityHz: 150,
    centerHz: 3350,
    q: 2.0,
    seed: 303,
  });

  applyRoomReverb(buf, 0.16, 0.4);
  return buf;
}

/**
 * 4. sfx_heal.wav — Warm radiant harmonic chime + gentle shimmer breath.
 */
function buildHeal() {
  const buf = makeBuf(0.68);

  // Warm radiant chime chord (staggered blooming major triad + octave shimmer)
  const chimeNotes = [
    { t: 0.0, freq: 523.25, amp: 0.42, decay: 4.8 },
    { t: 0.032, freq: 659.25, amp: 0.36, decay: 5.2 },
    { t: 0.064, freq: 783.99, amp: 0.34, decay: 5.5 },
    { t: 0.098, freq: 1046.5, amp: 0.28, decay: 6.2 },
    { t: 0.132, freq: 1318.51, amp: 0.18, decay: 7.4 },
  ];
  for (const n of chimeNotes) {
    addModalHit(
      buf,
      n.t,
      [
        { freq: n.freq, amp: n.amp, decay: n.decay },
        { freq: n.freq * 2, amp: n.amp * 0.26, decay: n.decay * 1.45 },
        { freq: n.freq * 3, amp: n.amp * 0.08, decay: n.decay * 2.1 },
      ],
      1.0
    );
  }

  // Gentle shimmer breath bed
  addFilteredNoise(buf, 0.01, 0.44, 0.2, {
    kind: 'bpf',
    freq: 1150,
    endFreq: 2450,
    q: 2.1,
    atkSec: 0.06,
    decay: 4.2,
    seed: 401,
  });
  addModalHit(
    buf,
    0.11,
    [
      { freq: 2093.0, amp: 0.09, decay: 9.2 },
      { freq: 2637.02, amp: 0.06, decay: 10.5 },
    ],
    1.0
  );

  applyHallReverb(buf, 0.24, 0.38);
  return buf;
}

/**
 * 5. sfx_crit.wav — Crisp incisive metallic/crystal precision ding (mobile clarity).
 */
function buildCrit() {
  const buf = makeBuf(0.42);

  // Sharp precision strike transient
  addFilteredNoise(buf, 0.0, 0.032, 0.38, {
    kind: 'hpf',
    freq: 2300,
    q: 1.0,
    atkSec: 0.002,
    decay: 45,
    seed: 501,
  });
  addModalHit(
    buf,
    0.0,
    [
      { freq: 980, endFreq: 720, amp: 0.36, decay: 55 },
      { freq: 1174.66, amp: 0.48, decay: 12 },
      { freq: 2349.32, amp: 0.36, decay: 15 },
      { freq: 3520.0, amp: 0.26, decay: 19 },
    ],
    1.0
  );

  // Second crisp crystal-metal glint 24ms later for unmistakable mobile snap
  addModalHit(
    buf,
    0.024,
    [
      { freq: 1760.0, amp: 0.56, decay: 9.5 },
      { freq: 2637.02, amp: 0.38, decay: 11.5 },
      { freq: 3951.07, amp: 0.26, decay: 14.5 },
      { freq: 5274.04, amp: 0.12, decay: 18 },
    ],
    1.0
  );

  applyRoomReverb(buf, 0.14, 0.32);
  return buf;
}

/**
 * 6. sfx_attack_arcane.wav — Non-melodic swirling arcane energy + crystalline spark
 *    (ZERO celesta arpeggio notes!).
 */
function buildAttackArcane() {
  const buf = makeBuf(0.44);

  // Cross-swept swirling energy bands (non-pitched, phasey plasma motion)
  addFilteredNoise(buf, 0.0, 0.34, 0.52, {
    kind: 'bpf',
    freq: 680,
    endFreq: 2850,
    q: 2.4,
    atkSec: 0.014,
    decay: 6.2,
    seed: 601,
  });
  addFilteredNoise(buf, 0.02, 0.32, 0.42, {
    kind: 'bpf',
    freq: 2500,
    endFreq: 960,
    q: 2.6,
    atkSec: 0.018,
    decay: 6.8,
    seed: 602,
  });

  // Inharmonic crystalline micro-resonances (strictly non-melodic, no chord/arpeggio)
  addModalHit(
    buf,
    0.008,
    [
      { freq: 940, endFreq: 815, amp: 0.28, decay: 17 },
      { freq: 1515, endFreq: 1365, amp: 0.24, decay: 20 },
      { freq: 2290, endFreq: 2070, amp: 0.20, decay: 23 },
      { freq: 3170, endFreq: 2890, amp: 0.15, decay: 26 },
    ],
    1.0
  );

  // Crystalline spark burst
  addCrackleBurst(buf, 0.012, 0.28, 0.40, {
    densityHz: 230,
    centerHz: 3150,
    q: 2.1,
    seed: 603,
  });

  // Tight energy snap at release
  addModalHit(
    buf,
    0.0,
    [{ freq: 420, endFreq: 210, amp: 0.28, decay: 28 }],
    1.0
  );

  applyRoomReverb(buf, 0.18, 0.38);
  return buf;
}

/**
 * 7. sfx_spell_comet_incoming.wav — Descending whistling fiery comet streak
 *    sized for ~1.20s flight (~1.05-1.20s).
 */
function buildSpellCometIncoming() {
  const buf = makeBuf(1.16);

  // Continuous descending whistling contour across the 1.14s sky dive
  addSweptTone(buf, 0.0, 1.14, 1980, 470, 0.28, {
    atkSec: 0.03,
    relStart: 0.94,
    expCurve: true,
    harmonics: [1.0, 0.36],
  });

  // Resonant whistling wind band tracking the descent
  addFilteredNoise(buf, 0.0, 1.14, 0.46, {
    kind: 'bpf',
    freq: 2150,
    endFreq: 560,
    q: 3.6,
    atkSec: 0.04,
    decay: 0,
    seed: 701,
  });

  // Fiery plasma trail roar + spark tail
  addFilteredNoise(buf, 0.0, 1.14, 0.62, {
    kind: 'bpf',
    freq: 1220,
    endFreq: 420,
    q: 1.05,
    atkSec: 0.05,
    decay: 0,
    seed: 702,
  });
  addCrackleBurst(buf, 0.015, 1.12, 0.52, {
    densityHz: 220,
    centerHz: 2550,
    q: 1.45,
    seed: 703,
  });

  // Apply approaching Doppler/distance swell across the whole streak so it builds toward impact
  for (let i = 0; i < buf.length; i++) {
    const u = i / buf.length;
    const swell = 0.24 + 0.76 * Math.pow(u, 1.45);
    const tail = u > 0.94 ? Math.cos(((u - 0.94) / 0.06) * Math.PI * 0.5) : 1;
    buf[i] *= swell * tail;
  }

  applyRoomReverb(buf, 0.14, 0.44);
  return buf;
}

/**
 * 8. sfx_spell_arrow_rain.wav — 7 irregularly spaced impactful ground thuds + feathered arrow impacts.
 */
function buildSpellArrowRain() {
  const buf = makeBuf(0.64);
  const rng = createRng(808);
  const hits = [0.008, 0.062, 0.104, 0.168, 0.218, 0.292, 0.368];

  for (let idx = 0; idx < hits.length; idx++) {
    const t = hits[idx];
    const pitchJitter = 0.88 + rng() * 0.26;
    const g = 0.82 + rng() * 0.24;

    // Brief fletching air zip right into ground hit
    if (t >= 0.014) {
      addFilteredNoise(buf, t - 0.014, 0.026, 0.2 * g, {
        kind: 'bpf',
        freq: 3300 * pitchJitter,
        endFreq: 1550 * pitchJitter,
        q: 1.9,
        atkSec: 0.004,
        decay: 26,
        seed: 810 + idx,
      });
    }

    // Impactful turf/shield thud + crisp wood/earth transient
    addModalHit(
      buf,
      t,
      [
        { freq: 215 * pitchJitter, endFreq: 82, amp: 0.44, decay: 26 },
        { freq: 520 * pitchJitter, endFreq: 195, amp: 0.34, decay: 32 },
        { freq: 980 * pitchJitter, endFreq: 420, amp: 0.22, decay: 40 },
      ],
      g
    );

    // Feathered shaft stick & stiff wooden twang
    addKarplusStrong(buf, t + 0.002, 0.085, 580 * pitchJitter, 0.42 * g, {
      damping: 0.54,
      bright: 0.72,
      pluckNoise: 0.85,
      seed: 820 + idx,
    });
    addFilteredNoise(buf, t, 0.028, 0.48 * g, {
      kind: 'bpf',
      freq: 1850 * pitchJitter,
      endFreq: 980 * pitchJitter,
      q: 1.4,
      atkSec: 0.001,
      decay: 44,
      seed: 830 + idx,
    });
  }

  applyRoomReverb(buf, 0.16, 0.45);
  return buf;
}

/**
 * 9. sfx_spell_volley_whoosh.wav — Crisp multi-arrow / starlight volley release whoosh (~0.28-0.35s).
 */
function buildSpellVolleyWhoosh() {
  const buf = makeBuf(0.34);

  // 4 staggered taut bowstring snaps
  const plucks = [
    { t: 0.0, f: 340, a: 0.34 },
    { t: 0.02, f: 405, a: 0.30 },
    { t: 0.044, f: 470, a: 0.28 },
    { t: 0.072, f: 535, a: 0.24 },
  ];
  for (let i = 0; i < plucks.length; i++) {
    addKarplusStrong(buf, plucks[i].t, 0.11, plucks[i].f, plucks[i].a, {
      damping: 0.48,
      bright: 0.78,
      pitchSlide: 0.72,
      seed: 900 + i,
    });
  }

  // Multi-arrow air-slice whoosh
  addFilteredNoise(buf, 0.008, 0.29, 0.56, {
    kind: 'bpf',
    freq: 1350,
    endFreq: 3500,
    q: 1.65,
    atkSec: 0.024,
    decay: 6.2,
    seed: 910,
  });
  addFilteredNoise(buf, 0.035, 0.26, 0.34, {
    kind: 'hpf',
    freq: 2700,
    endFreq: 1850,
    q: 0.9,
    atkSec: 0.018,
    decay: 7.4,
    seed: 911,
  });

  // Crisp feathered/starlight snap accents
  addModalHit(
    buf,
    0.022,
    [
      { freq: 1860, amp: 0.18, decay: 30 },
      { freq: 2720, amp: 0.14, decay: 34 },
    ],
    1.0
  );

  applyRoomReverb(buf, 0.12, 0.40);
  return buf;
}

/**
 * 10. sfx_spell_starfall.wav — Celestial whoosh + 7 firecracker-like starry bursts.
 */
function buildSpellStarfall() {
  const buf = makeBuf(0.74);
  const rng = createRng(1010);

  // Luminous celestial downward whoosh
  addFilteredNoise(buf, 0.0, 0.28, 0.42, {
    kind: 'bpf',
    freq: 3500,
    endFreq: 1120,
    q: 1.75,
    atkSec: 0.01,
    decay: 7.0,
    seed: 1001,
  });

  // 7 irregularly spaced firecracker-like starry bursts
  const bursts = [0.012, 0.072, 0.118, 0.186, 0.248, 0.324, 0.408];
  const starFreqs = [1568, 1976, 1760, 2349, 1661, 2093, 2489];

  for (let i = 0; i < bursts.length; i++) {
    const t = bursts[i];
    const g = 0.78 + rng() * 0.24;
    const f = starFreqs[i];

    // Firecracker pop punch + bright crystal star chime
    addModalHit(
      buf,
      t,
      [
        { freq: 340, endFreq: 92, amp: 0.44, decay: 24 },
        { freq: 780, endFreq: 240, amp: 0.28, decay: 30 },
        { freq: f, amp: 0.30, decay: 15 },
        { freq: f * 1.5, amp: 0.18, decay: 19 },
      ],
      g
    );

    // Sparkling firecracker fizz
    addCrackleBurst(buf, t + 0.004, 0.1, 0.36 * g, {
      densityHz: 330,
      centerHz: 3250,
      q: 1.75,
      seed: 1020 + i,
    });
  }

  applyHallReverb(buf, 0.2, 0.36);
  return buf;
}

/**
 * 11. sfx_spell_solar_flare.wav — ~55ms glowing swell into radiant sunburst boom + metallic bronze shimmer.
 */
function buildSpellSolarFlare() {
  const buf = makeBuf(0.78);

  // ~55ms glowing radiant swell leading straight into the sunburst boom
  addSweptTone(buf, 0.0, 0.056, 420, 880, 0.26, {
    atkSec: 0.018,
    relStart: 0.92,
    expCurve: true,
    harmonics: [1.0, 0.45],
  });
  addFilteredNoise(buf, 0.0, 0.06, 0.34, {
    kind: 'bpf',
    freq: 760,
    endFreq: 2950,
    q: 1.8,
    atkSec: 0.038,
    decay: 0,
    seed: 1101,
  });

  // Sunburst boom at t = 0.055s
  const boomT = 0.055;
  addModalHit(
    buf,
    boomT,
    [
      { freq: 162, endFreq: 44, amp: 0.94, decay: 6.2 },
      { freq: 295, endFreq: 78, amp: 0.54, decay: 9.2 },
      { freq: 525, endFreq: 142, amp: 0.34, decay: 12.5 },
    ],
    1.0
  );
  addFilteredNoise(buf, boomT, 0.36, 0.54, {
    kind: 'bpf',
    freq: 2150,
    endFreq: 600,
    q: 1.05,
    atkSec: 0.004,
    decay: 6.4,
    seed: 1102,
  });
  addCrackleBurst(buf, boomT + 0.005, 0.32, 0.36, {
    densityHz: 220,
    centerHz: 2450,
    q: 1.4,
    seed: 1103,
  });

  // Metallic Spartan bronze shimmer tail
  addModalHit(
    buf,
    boomT + 0.004,
    [
      { freq: 587.33, amp: 0.24, decay: 4.4 },
      { freq: 880.0, amp: 0.22, decay: 5.0 },
      { freq: 1244.5, amp: 0.18, decay: 5.8 },
      { freq: 1760.0, amp: 0.16, decay: 6.8 },
      { freq: 2489.0, amp: 0.12, decay: 8.2 },
      { freq: 3322.4, amp: 0.08, decay: 9.8 },
    ],
    1.0
  );

  applyHallReverb(buf, 0.22, 0.4);
  return buf;
}

/**
 * 12. sfx_spell_barrel_roll.wav — Weighty tumbling oak cask thuds + sizzling powder fuse (~0.52s).
 */
function buildSpellBarrelRoll() {
  const buf = makeBuf(0.53);

  // 4 weighty tumbling oak cask thuds across the 0.52s flight
  const thuds = [
    { t: 0.008, pitch: 1.06, g: 0.88 },
    { t: 0.142, pitch: 0.96, g: 0.94 },
    { t: 0.278, pitch: 1.02, g: 0.98 },
    { t: 0.408, pitch: 0.90, g: 1.05 },
  ];
  for (let i = 0; i < thuds.length; i++) {
    const { t, pitch, g } = thuds[i];
    addModalHit(
      buf,
      t,
      [
        { freq: 142 * pitch, endFreq: 70 * pitch, amp: 0.52, decay: 18 },
        { freq: 265 * pitch, endFreq: 140 * pitch, amp: 0.42, decay: 22 },
        { freq: 620 * pitch, endFreq: 340 * pitch, amp: 0.34, decay: 30 },
        { freq: 1120 * pitch, endFreq: 760 * pitch, amp: 0.22, decay: 44 },
      ],
      g
    );
    addFilteredNoise(buf, t, 0.065, 0.44 * g, {
      kind: 'bpf',
      freq: 860 * pitch,
      q: 1.35,
      atkSec: 0.003,
      decay: 24,
      seed: 1210 + i,
    });
  }

  // Continuous sizzling black-powder fuse
  addCrackleBurst(buf, 0.0, 0.51, 0.48, {
    densityHz: 350,
    centerHz: 2950,
    q: 1.6,
    seed: 1220,
  });
  addFilteredNoise(buf, 0.0, 0.5, 0.24, {
    kind: 'bpf',
    freq: 2800,
    q: 0.9,
    atkSec: 0.01,
    decay: 0.4,
    seed: 1221,
  });

  applyRoomReverb(buf, 0.14, 0.46);
  return buf;
}

const SPELL_SFX_SPECS = [
  {
    file: 'sfx_frost.wav',
    desc: 'Crystalline frost shatter + icy high ring + cold wind puff',
    fadeOutMs: 42,
    drive: 0.95,
    build: buildFrost,
  },
  {
    file: 'sfx_fireball.wav',
    desc: 'Meteor impact sub-thump + roaring fire crackle burst',
    fadeOutMs: 52,
    drive: 1.15,
    build: buildFireball,
  },
  {
    file: 'sfx_deploy_spell.wav',
    desc: 'Parchment-to-spark arcane release swoosh',
    fadeOutMs: 32,
    drive: 0.95,
    build: buildDeploySpell,
  },
  {
    file: 'sfx_heal.wav',
    desc: 'Warm radiant harmonic chime + gentle shimmer breath',
    fadeOutMs: 65,
    drive: 0.85,
    build: buildHeal,
  },
  {
    file: 'sfx_crit.wav',
    desc: 'Crisp incisive metallic/crystal precision ding',
    fadeOutMs: 36,
    drive: 0.92,
    build: buildCrit,
  },
  {
    file: 'sfx_attack_arcane.wav',
    desc: 'Non-melodic swirling arcane energy + crystalline spark',
    fadeOutMs: 34,
    drive: 0.95,
    build: buildAttackArcane,
  },
  {
    file: 'sfx_spell_comet_incoming.wav',
    desc: 'Descending whistling fiery comet streak (~1.15s)',
    fadeOutMs: 28,
    drive: 1.0,
    maxDurationSec: 1.2,
    build: buildSpellCometIncoming,
  },
  {
    file: 'sfx_spell_arrow_rain.wav',
    desc: '7 irregularly spaced ground thuds + feathered arrow impacts',
    fadeOutMs: 36,
    drive: 1.0,
    build: buildSpellArrowRain,
  },
  {
    file: 'sfx_spell_volley_whoosh.wav',
    desc: 'Crisp multi-arrow / starlight volley release whoosh',
    fadeOutMs: 24,
    drive: 0.95,
    maxDurationSec: 0.35,
    build: buildSpellVolleyWhoosh,
  },
  {
    file: 'sfx_spell_starfall.wav',
    desc: 'Celestial whoosh + 7 firecracker-like starry bursts',
    fadeOutMs: 42,
    drive: 0.98,
    build: buildSpellStarfall,
  },
  {
    file: 'sfx_spell_solar_flare.wav',
    desc: '55ms glowing swell into sunburst boom + bronze shimmer',
    fadeOutMs: 48,
    drive: 1.05,
    build: buildSpellSolarFlare,
  },
  {
    file: 'sfx_spell_barrel_roll.wav',
    desc: 'Weighty tumbling oak cask thuds + sizzling powder fuse',
    fadeOutMs: 20,
    drive: 1.02,
    maxDurationSec: 0.55,
    build: buildSpellBarrelRoll,
  },
];

await runSfxBuild('Track 2: Spell/Arcane/Heal/Crit', SPELL_SFX_SPECS);
