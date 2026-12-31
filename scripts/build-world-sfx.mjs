#!/usr/bin/env node
/**
 * Track 4 SFX Generator: World, Deploy, Slapstick KO, Cache & Core UI WAVs (19 files).
 * Outputs 22,050 Hz 16-bit mono PCM WAVs into public/audio/ via scripts/audio-dsp-lib.mjs.
 *
 * Usage:
 *   node scripts/build-world-sfx.mjs
 *   node scripts/build-world-sfx.mjs --only=ui_click
 */

import {
  SAMPLE_RATE,
  makeBuf,
  clamp,
  biquadLPF,
  addModalHit,
  addKarplusStrong,
  addFilteredNoise,
  addCrackleBurst,
  applyRoomReverb,
  applyHallReverb,
  runSfxBuild,
} from './audio-dsp-lib.mjs';

function addToneSweep(buf, startSec, durSec, startFreq, endFreq, amp, opts = {}) {
  const s0 = Math.round(startSec * SAMPLE_RATE);
  const len = Math.max(1, Math.round(durSec * SAMPLE_RATE));
  if (s0 >= buf.length || s0 + len <= 0) return;

  const atkSec = Math.max(0.001, opts.atkSec ?? 0.004);
  const decay = opts.decay ?? 0;
  const h2 = opts.h2 ?? 0;
  const h3 = opts.h3 ?? 0;
  const curve = opts.curve ?? 1.0;
  const nyquist = SAMPLE_RATE * 0.46;
  let phase = 0;

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx >= buf.length) break;
    const t = i / SAMPLE_RATE;
    const u = i / len;
    const f = clamp(
      startFreq * Math.pow(Math.max(20, endFreq) / Math.max(20, startFreq), Math.pow(u, curve)),
      20,
      nyquist
    );
    phase += (2 * Math.PI * f) / SAMPLE_RATE;
    if (idx < 0) continue;

    const atk = Math.min(1, t / atkSec);
    const rel = u > 0.72 ? Math.cos(((u - 0.72) / 0.28) * Math.PI * 0.5) : 1;
    const decEnv = decay > 0 ? Math.exp(-t * decay) : 1;
    let s = Math.sin(phase);
    if (h2 !== 0 && f * 2 < nyquist) s += h2 * Math.sin(phase * 2);
    if (h3 !== 0 && f * 3 < nyquist) s += h3 * Math.sin(phase * 3);
    buf[idx] += s * atk * rel * decEnv * amp;
  }
}

const WORLD_SPECS = [
  // =========================================================================
  // 9 Summons / Deploys
  // =========================================================================
  {
    file: 'sfx_deploy_crownward.wav',
    desc: 'Royal steel unsheathe + crisp brass-steel ring',
    fadeOutMs: 48,
    drive: 0.92,
    build: () => {
      const b = makeBuf(0.46);
      // Steel scabbard slide hiss (rising metallic friction sweep)
      addFilteredNoise(b, 0.0, 0.14, 0.52, {
        kind: 'bpf',
        freq: 2200,
        endFreq: 5800,
        q: 2.2,
        atkSec: 0.008,
        decay: 14,
        seed: 1001,
      });
      // Crisp guard lock click
      addModalHit(
        b,
        0.015,
        [
          { freq: 1480, amp: 0.24, decay: 38 },
          { freq: 3120, amp: 0.18, decay: 46 },
        ],
        0.8
      );
      // Resonant royal brass-steel ring (clean bright partials)
      addModalHit(
        b,
        0.052,
        [
          { freq: 880, amp: 0.34, decay: 9.5 },
          { freq: 1318.5, amp: 0.28, decay: 11.5 },
          { freq: 2140, amp: 0.22, decay: 15.0 },
          { freq: 3420, amp: 0.14, decay: 20.0 },
          { freq: 5180, amp: 0.06, decay: 28.0 },
        ],
        0.9
      );
      applyRoomReverb(b, 0.2, 0.42);
      return b;
    },
  },
  {
    file: 'sfx_deploy_orcs.wav',
    desc: 'Punchy war-drum skin thump + wooden rim knock',
    fadeOutMs: 45,
    drive: 1.05,
    build: () => {
      const b = makeBuf(0.38);
      // Deep taut war-drum skin thump
      addModalHit(
        b,
        0.0,
        [
          { freq: 162, endFreq: 68, amp: 0.85, decay: 11.5 },
          { freq: 248, endFreq: 108, amp: 0.38, decay: 16.0 },
          { freq: 365, amp: 0.16, decay: 24.0 },
        ],
        0.95
      );
      // Leather mallet slap
      addFilteredNoise(b, 0.0, 0.032, 0.46, {
        kind: 'bpf',
        freq: 920,
        endFreq: 480,
        q: 1.1,
        atkSec: 0.002,
        decay: 48,
        seed: 1021,
      });
      // Quick wooden rim knock (adds punchy Orcish grit)
      addModalHit(
        b,
        0.042,
        [
          { freq: 480, endFreq: 410, amp: 0.36, decay: 32 },
          { freq: 890, amp: 0.24, decay: 42 },
          { freq: 1520, amp: 0.12, decay: 55 },
        ],
        0.85
      );
      applyRoomReverb(b, 0.16, 0.5);
      return b;
    },
  },
  {
    file: 'sfx_deploy_sylvan.wav',
    desc: 'Leaf-breeze whoosh + warm Karplus-Strong harp pluck',
    fadeOutMs: 55,
    drive: 0.9,
    build: () => {
      const b = makeBuf(0.42);
      // Airy leaf-breeze rustle
      addFilteredNoise(b, 0.0, 0.18, 0.38, {
        kind: 'bpf',
        freq: 1700,
        endFreq: 3900,
        q: 1.3,
        atkSec: 0.018,
        decay: 12,
        seed: 1041,
      });
      // Warm Karplus-Strong Celtic harp interval (G4 -> D5)
      addKarplusStrong(b, 0.018, 0.34, 392.0, 0.62, {
        damping: 0.32,
        bright: 0.72,
        pluckNoise: 0.85,
        seed: 1042,
      });
      addKarplusStrong(b, 0.068, 0.33, 587.33, 0.58, {
        damping: 0.3,
        bright: 0.76,
        pluckNoise: 0.85,
        seed: 1043,
      });
      applyRoomReverb(b, 0.2, 0.4);
      return b;
    },
  },
  {
    file: 'sfx_deploy_solar.wav',
    desc: 'Spartan bronze shield-and-spear clack',
    fadeOutMs: 50,
    drive: 0.96,
    build: () => {
      const b = makeBuf(0.42);
      // Oak spear shaft butt-tap on shield rim
      addModalHit(
        b,
        0.0,
        [
          { freq: 340, endFreq: 260, amp: 0.44, decay: 28 },
          { freq: 720, amp: 0.3, decay: 36 },
        ],
        0.9
      );
      // Resonant forged Spartan bronze hoplon clang (metallic partial cluster)
      addModalHit(
        b,
        0.022,
        [
          { freq: 528, amp: 0.4, decay: 11.0 },
          { freq: 856, amp: 0.34, decay: 13.5 },
          { freq: 1390, amp: 0.24, decay: 17.0 },
          { freq: 2290, amp: 0.14, decay: 24.0 },
        ],
        0.9
      );
      addFilteredNoise(b, 0.02, 0.028, 0.36, {
        kind: 'hpf',
        freq: 2400,
        q: 0.9,
        atkSec: 0.001,
        decay: 52,
        seed: 1061,
      });
      applyRoomReverb(b, 0.18, 0.44);
      return b;
    },
  },
  {
    file: 'sfx_deploy_pyre.wav',
    desc: 'Ember spark + resonant arcane crystal chime (non-melodic)',
    fadeOutMs: 52,
    drive: 0.92,
    build: () => {
      const b = makeBuf(0.4);
      // Quick ember snap + airy flare
      addCrackleBurst(b, 0.0, 0.14, 0.45, {
        densityHz: 260,
        centerHz: 3100,
        q: 1.5,
        seed: 1081,
      });
      addFilteredNoise(b, 0.0, 0.11, 0.32, {
        kind: 'bpf',
        freq: 1400,
        endFreq: 2900,
        q: 1.4,
        atkSec: 0.006,
        decay: 18,
        seed: 1082,
      });
      // Non-melodic glassy arcane crystal resonance (single stacked inharmonic cluster)
      addModalHit(
        b,
        0.026,
        [
          { freq: 1120, amp: 0.3, decay: 12.5 },
          { freq: 1795, amp: 0.25, decay: 14.0 },
          { freq: 2890, amp: 0.2, decay: 16.5 },
          { freq: 4410, amp: 0.12, decay: 22.0 },
        ],
        0.88
      );
      applyRoomReverb(b, 0.22, 0.38);
      return b;
    },
  },
  {
    file: 'sfx_deploy_building.wav',
    desc: 'Heavy timber-and-masonry placement thud',
    fadeOutMs: 55,
    drive: 1.04,
    build: () => {
      const b = makeBuf(0.44);
      // Heavy foundation masonry thud
      addModalHit(
        b,
        0.0,
        [
          { freq: 118, endFreq: 46, amp: 0.9, decay: 11.0 },
          { freq: 188, endFreq: 78, amp: 0.46, decay: 15.0 },
          { freq: 310, amp: 0.24, decay: 24.0 },
        ],
        0.95
      );
      // Timber beam settle knock slightly offset
      addModalHit(
        b,
        0.048,
        [
          { freq: 265, endFreq: 195, amp: 0.44, decay: 22.0 },
          { freq: 540, amp: 0.26, decay: 28.0 },
          { freq: 920, amp: 0.14, decay: 38.0 },
        ],
        0.85
      );
      // Stone/earth dust crunch
      addFilteredNoise(b, 0.0, 0.18, 0.44, {
        kind: 'lpf',
        freq: 780,
        endFreq: 320,
        q: 0.85,
        atkSec: 0.003,
        decay: 18,
        seed: 1101,
      });
      applyRoomReverb(b, 0.18, 0.54);
      return b;
    },
  },
  {
    file: 'sfx_summon_armor.wav',
    desc: 'Layered chainmail/plate clink',
    fadeOutMs: 42,
    drive: 0.92,
    build: () => {
      const b = makeBuf(0.32);
      // 3 rapid overlapping steel-link & plate clinks
      const hits = [
        { t: 0.0, f1: 1680, f2: 2740, f3: 4120, g: 0.72 },
        { t: 0.046, f1: 1940, f2: 3180, f3: 4680, g: 0.88 },
        { t: 0.098, f1: 1520, f2: 2560, f3: 3890, g: 0.64 },
      ];
      for (const h of hits) {
        addModalHit(
          b,
          h.t,
          [
            { freq: h.f1, amp: 0.34, decay: 24 },
            { freq: h.f2, amp: 0.28, decay: 28 },
            { freq: h.f3, amp: 0.18, decay: 34 },
          ],
          h.g
        );
      }
      // Subtle leather strap settle
      addFilteredNoise(b, 0.01, 0.09, 0.28, {
        kind: 'bpf',
        freq: 2600,
        endFreq: 1800,
        q: 1.4,
        atkSec: 0.003,
        decay: 26,
        seed: 1121,
      });
      applyRoomReverb(b, 0.15, 0.44);
      return b;
    },
  },
  {
    file: 'sfx_summon_cloth.wav',
    desc: 'Crisp card/cloak fabric slide whoosh',
    fadeOutMs: 36,
    drive: 0.9,
    build: () => {
      const b = makeBuf(0.24);
      // Crisp sliding cloth/parchment whoosh
      addFilteredNoise(b, 0.0, 0.15, 0.68, {
        kind: 'bpf',
        freq: 1150,
        endFreq: 3400,
        q: 1.15,
        atkSec: 0.014,
        decay: 14,
        seed: 1141,
      });
      // Soft secondary air tail
      addFilteredNoise(b, 0.045, 0.12, 0.34, {
        kind: 'hpf',
        freq: 2200,
        q: 0.8,
        atkSec: 0.01,
        decay: 22,
        seed: 1142,
      });
      // Gentle fabric snap at peak
      addModalHit(
        b,
        0.05,
        [
          { freq: 420, endFreq: 260, amp: 0.16, decay: 36 },
          { freq: 980, amp: 0.1, decay: 44 },
        ],
        0.7
      );
      return b;
    },
  },
  {
    file: 'sfx_card_place.wav',
    desc: 'Tactile tabletop card snap',
    fadeOutMs: 28,
    drive: 0.95,
    build: () => {
      const b = makeBuf(0.18);
      // Cardstock flick transient
      addFilteredNoise(b, 0.0, 0.036, 0.56, {
        kind: 'bpf',
        freq: 2400,
        endFreq: 1400,
        q: 1.3,
        atkSec: 0.001,
        decay: 65,
        seed: 1161,
      });
      // Warm wooden tabletop thump
      addModalHit(
        b,
        0.008,
        [
          { freq: 235, endFreq: 125, amp: 0.72, decay: 32 },
          { freq: 520, amp: 0.34, decay: 44 },
          { freq: 1180, amp: 0.16, decay: 58 },
        ],
        0.9
      );
      return b;
    },
  },

  // =========================================================================
  // 4 E-Rated Cartoon Slapstick KOs
  // =========================================================================
  {
    file: 'sfx_death_enemy.wav',
    desc: 'Bouncy cartoon pop + comical pitch-drop whoop',
    fadeOutMs: 36,
    drive: 0.96,
    build: () => {
      const b = makeBuf(0.28);
      // Bouncy cartoon cork-pop
      addToneSweep(b, 0.0, 0.055, 290, 620, 0.48, { atkSec: 0.002, decay: 26, h2: 0.22 });
      // Comical descending slide-whistle / whoop
      addToneSweep(b, 0.032, 0.18, 560, 145, 0.54, {
        atkSec: 0.006,
        decay: 9.5,
        h2: 0.18,
        curve: 1.15,
      });
      // Soft dusty poof at tail
      addFilteredNoise(b, 0.04, 0.1, 0.28, {
        kind: 'bpf',
        freq: 980,
        endFreq: 420,
        q: 1.0,
        atkSec: 0.006,
        decay: 24,
        seed: 1201,
      });
      return b;
    },
  },
  {
    file: 'sfx_ko_goblin.wav',
    desc: 'High-pitched slapstick squeak-pop',
    fadeOutMs: 32,
    drive: 0.94,
    build: () => {
      const b = makeBuf(0.22);
      // Squeaky upward-downward cartoon spring/boing
      addToneSweep(b, 0.0, 0.05, 520, 1080, 0.44, { atkSec: 0.002, decay: 22, h2: 0.25 });
      addToneSweep(b, 0.042, 0.13, 1040, 310, 0.5, {
        atkSec: 0.003,
        decay: 14,
        h2: 0.16,
        curve: 1.25,
      });
      // Tiny bubbly pop
      addModalHit(
        b,
        0.035,
        [
          { freq: 860, endFreq: 1260, amp: 0.3, decay: 44 },
        ],
        0.8
      );
      return b;
    },
  },
  {
    file: 'sfx_ko_brute.wav',
    desc: 'Heavy comical timber-fall thud + low grunt-puff',
    fadeOutMs: 48,
    drive: 1.04,
    build: () => {
      const b = makeBuf(0.42);
      // Comical descending wooden groan/grunt-puff
      addToneSweep(b, 0.0, 0.16, 195, 78, 0.42, {
        atkSec: 0.01,
        decay: 11,
        h2: 0.42,
        h3: 0.18,
      });
      addFilteredNoise(b, 0.01, 0.12, 0.32, {
        kind: 'bpf',
        freq: 520,
        endFreq: 240,
        q: 1.4,
        atkSec: 0.008,
        decay: 18,
        seed: 1221,
      });
      // Heavy comedic floor thud + small bounce
      addModalHit(
        b,
        0.095,
        [
          { freq: 112, endFreq: 44, amp: 0.88, decay: 12 },
          { freq: 215, endFreq: 95, amp: 0.36, decay: 18 },
        ],
        0.95
      );
      addModalHit(
        b,
        0.22,
        [
          { freq: 98, endFreq: 52, amp: 0.34, decay: 22 },
        ],
        0.8
      );
      applyRoomReverb(b, 0.16, 0.52);
      return b;
    },
  },
  {
    file: 'sfx_death_boss.wav',
    desc: 'Dramatic multi-thud giant topple + dusty boom',
    fadeOutMs: 85,
    drive: 1.06,
    build: () => {
      const b = makeBuf(0.88);
      // Giant comical topple slide
      addToneSweep(b, 0.0, 0.32, 240, 54, 0.45, {
        atkSec: 0.015,
        decay: 6.5,
        h2: 0.35,
        h3: 0.14,
      });
      // Stagger thud 1 (knee)
      addModalHit(
        b,
        0.06,
        [
          { freq: 124, endFreq: 48, amp: 0.65, decay: 14 },
          { freq: 240, endFreq: 110, amp: 0.28, decay: 20 },
        ],
        0.9
      );
      // Massive primary giant belly-flop boom
      addModalHit(
        b,
        0.24,
        [
          { freq: 102, endFreq: 34, amp: 0.95, decay: 6.5 },
          { freq: 168, endFreq: 62, amp: 0.48, decay: 10.5 },
          { freq: 295, amp: 0.22, decay: 18.0 },
        ],
        1.0
      );
      addFilteredNoise(b, 0.23, 0.34, 0.56, {
        kind: 'lpf',
        freq: 680,
        endFreq: 210,
        q: 0.85,
        atkSec: 0.005,
        decay: 9.5,
        seed: 1241,
      });
      // Secondary comical bounce thump
      addModalHit(
        b,
        0.47,
        [
          { freq: 88, endFreq: 38, amp: 0.44, decay: 13.0 },
          { freq: 185, endFreq: 90, amp: 0.18, decay: 20.0 },
        ],
        0.85
      );
      applyHallReverb(b, 0.22, 0.52);
      return b;
    },
  },

  // =========================================================================
  // 3 Arena Caches
  // =========================================================================
  {
    file: 'sfx_cache_mana.wav',
    desc: 'Sparkling mana crystal shatter + bright chime',
    fadeOutMs: 65,
    drive: 0.92,
    build: () => {
      const b = makeBuf(0.54);
      // Crisp crystalline shatter burst
      addCrackleBurst(b, 0.0, 0.15, 0.52, {
        densityHz: 340,
        centerHz: 4600,
        q: 1.8,
        seed: 1301,
      });
      addFilteredNoise(b, 0.0, 0.07, 0.44, {
        kind: 'hpf',
        freq: 3200,
        q: 1.0,
        atkSec: 0.001,
        decay: 32,
        seed: 1302,
      });
      // Sparkling non-melodic crystal chime cluster + subtle bright octave shimmer
      addModalHit(
        b,
        0.012,
        [
          { freq: 1174.66, amp: 0.34, decay: 8.5 },
          { freq: 1760.0, amp: 0.28, decay: 10.0 },
          { freq: 2637.02, amp: 0.24, decay: 12.0 },
          { freq: 3915.0, amp: 0.16, decay: 15.5 },
          { freq: 5540.0, amp: 0.09, decay: 21.0 },
        ],
        0.92
      );
      addModalHit(
        b,
        0.068,
        [
          { freq: 2349.32, amp: 0.2, decay: 9.0 },
          { freq: 3520.0, amp: 0.14, decay: 11.5 },
        ],
        0.8
      );
      applyHallReverb(b, 0.22, 0.38);
      return b;
    },
  },
  {
    file: 'sfx_cache_crate.wav',
    desc: 'Splintering supply crate pop + coin clink',
    fadeOutMs: 48,
    drive: 0.98,
    build: () => {
      const b = makeBuf(0.38);
      // Hollow wood crate pop & plank splinter
      addModalHit(
        b,
        0.0,
        [
          { freq: 220, endFreq: 115, amp: 0.65, decay: 22 },
          { freq: 470, amp: 0.36, decay: 28 },
          { freq: 940, amp: 0.22, decay: 38 },
        ],
        0.9
      );
      addCrackleBurst(b, 0.0, 0.11, 0.5, {
        densityHz: 240,
        centerHz: 1950,
        q: 1.3,
        seed: 1321,
      });
      // Bright coin clink pair spilling out
      const coins = [
        { t: 0.055, f: 2489.0, g: 0.62 },
        { t: 0.115, f: 3136.0, g: 0.54 },
      ];
      for (const c of coins) {
        addModalHit(
          b,
          c.t,
          [
            { freq: c.f, amp: 0.36, decay: 13 },
            { freq: c.f * 1.57, amp: 0.2, decay: 19 },
            { freq: c.f * 2.38, amp: 0.11, decay: 26 },
          ],
          c.g
        );
      }
      applyRoomReverb(b, 0.18, 0.44);
      return b;
    },
  },
  {
    file: 'sfx_cache_drum.wav',
    desc: 'Resonant rallying war-drum burst',
    fadeOutMs: 65,
    drive: 1.04,
    build: () => {
      const b = makeBuf(0.56);
      // Wood splinter pop of the cache breaking
      addModalHit(
        b,
        0.0,
        [
          { freq: 380, endFreq: 240, amp: 0.36, decay: 28 },
          { freq: 860, amp: 0.22, decay: 38 },
        ],
        0.8
      );
      // Rallying double-tap + booming accented war-drum hit
      const strikes = [
        { t: 0.02, f0: 155, f1: 72, g: 0.58, dec: 12 },
        { t: 0.105, f0: 168, f1: 76, g: 0.68, dec: 11 },
        { t: 0.2, f0: 185, f1: 62, g: 0.96, dec: 7.2 },
      ];
      for (const s of strikes) {
        addModalHit(
          b,
          s.t,
          [
            { freq: s.f0, endFreq: s.f1, amp: 0.85, decay: s.dec },
            { freq: s.f0 * 1.52, endFreq: s.f1 * 1.55, amp: 0.34, decay: s.dec * 1.45 },
          ],
          s.g
        );
        addFilteredNoise(b, s.t, 0.028, 0.32 * s.g, {
          kind: 'bpf',
          freq: 980,
          q: 1.2,
          atkSec: 0.002,
          decay: 48,
          seed: Math.round(s.t * 1000 + 1341),
        });
      }
      applyHallReverb(b, 0.22, 0.46);
      return b;
    },
  },

  // =========================================================================
  // 3 Compact Core UI Taps (5120 - 9216 bytes each)
  // =========================================================================
  {
    file: 'sfx_ui_click.wav',
    desc: 'Crisp tactile wood-and-click button tap (~6.5 KiB)',
    minBytes: 5120,
    maxBytes: 9216,
    fadeOutMs: 24,
    drive: 0.95,
    build: () => {
      // Target ~0.15s audible window (~6.6 KiB) with crisp onset and soft wooden room tail
      const b = makeBuf(0.152);
      // Primary crisp wood-click transient
      addModalHit(
        b,
        0.0,
        [
          { freq: 1180, endFreq: 760, amp: 0.56, decay: 68 },
          { freq: 2360, amp: 0.38, decay: 76 },
          { freq: 440, endFreq: 250, amp: 0.62, decay: 44 },
        ],
        0.95
      );
      addFilteredNoise(b, 0.0, 0.014, 0.42, {
        kind: 'bpf',
        freq: 2100,
        q: 1.4,
        atkSec: 0.001,
        decay: 120,
        seed: 1401,
      });
      // Soft low-level wooden chamber tail so trimming preserves ~0.15s without muddying transient
      addModalHit(
        b,
        0.004,
        [
          { freq: 310, amp: 0.042, decay: 18 },
          { freq: 620, amp: 0.024, decay: 20 },
        ],
        0.95
      );
      return b;
    },
  },
  {
    file: 'sfx_ui_deny.wav',
    desc: 'Short warm two-tone buzz-bonk deny (~7.7 KiB)',
    minBytes: 5120,
    maxBytes: 9216,
    fadeOutMs: 24,
    drive: 0.96,
    build: () => {
      // Two warm woody muted bonk tones stepping downward (~0.175s -> ~7.7 KiB)
      const b = makeBuf(0.175);
      addToneSweep(b, 0.0, 0.068, 232, 194, 0.54, {
        atkSec: 0.003,
        decay: 18,
        h2: 0.42,
        h3: 0.16,
      });
      addToneSweep(b, 0.068, 0.105, 178, 134, 0.62, {
        atkSec: 0.003,
        decay: 17,
        h2: 0.44,
        h3: 0.18,
      });
      // Soft wood-block knock on each bonk for tactile warmth
      addModalHit(b, 0.0, [{ freq: 420, amp: 0.24, decay: 46 }], 0.85);
      addModalHit(b, 0.068, [{ freq: 340, amp: 0.26, decay: 42 }], 0.85);
      biquadLPF(b, 1650, 0.75);
      return b;
    },
  },
  {
    file: 'sfx_scroll_open.wav',
    desc: 'Short parchment flip rustle (~7.2 KiB)',
    minBytes: 5120,
    maxBytes: 9216,
    fadeOutMs: 24,
    drive: 0.9,
    build: () => {
      // Two-stage parchment page flip + crisp paper brush (~0.165s -> ~7.3 KiB)
      const b = makeBuf(0.165);
      addFilteredNoise(b, 0.0, 0.072, 0.56, {
        kind: 'bpf',
        freq: 1450,
        endFreq: 3100,
        q: 1.25,
        atkSec: 0.008,
        decay: 16,
        seed: 1441,
      });
      addFilteredNoise(b, 0.048, 0.115, 0.62, {
        kind: 'bpf',
        freq: 2200,
        endFreq: 3900,
        q: 1.15,
        atkSec: 0.008,
        decay: 13,
        seed: 1442,
      });
      // Subtle parchment crease snap
      addModalHit(
        b,
        0.042,
        [
          { freq: 640, endFreq: 420, amp: 0.16, decay: 42 },
          { freq: 1480, amp: 0.12, decay: 48 },
        ],
        0.75
      );
      return b;
    },
  },
];

await runSfxBuild('Track4:WorldSFX', WORLD_SPECS);
