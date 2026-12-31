#!/usr/bin/env node
/**
 * Generate Track 3 (20 Combat Attack & Material On-Hit WAVs) in public/audio/
 * using shared studio-grade DSP synthesis from scripts/audio-dsp-lib.mjs.
 *
 * Usage:
 *   node scripts/build-combat-sfx.mjs
 *   node scripts/build-combat-sfx.mjs --only=hit_wood
 */

import {
  makeBuf,
  mixInto,
  biquadLPF,
  biquadHPF,
  addModalHit,
  addKarplusStrong,
  addFilteredNoise,
  addCrackleBurst,
  applyRoomReverb,
  runSfxBuild,
} from './audio-dsp-lib.mjs';

const specs = [
  // =========================================================================
  // 8 Weapon Attacks
  // =========================================================================
  {
    file: 'sfx_attack_sword.wav',
    desc: 'Crisp steel blade swish',
    fadeOutMs: 24,
    drive: 0.92,
    build() {
      const buf = makeBuf(0.21);
      // Fast aerodynamic blade slice
      addFilteredNoise(buf, 0.0, 0.16, 0.72, {
        kind: 'bpf',
        freq: 1350,
        endFreq: 4100,
        q: 1.35,
        atkSec: 0.012,
        decay: 14,
        seed: 301,
      });
      // Trailing air eddy tail
      addFilteredNoise(buf, 0.045, 0.13, 0.36, {
        kind: 'bpf',
        freq: 3600,
        endFreq: 1400,
        q: 1.2,
        atkSec: 0.01,
        decay: 18,
        seed: 302,
      });
      // Crisp steel edge whisper (not a bell)
      addModalHit(
        buf,
        0.014,
        [
          { freq: 2420, amp: 0.14, decay: 36, endFreq: 1920 },
          { freq: 3780, amp: 0.09, decay: 44, endFreq: 3100 },
          { freq: 520, amp: 0.12, decay: 32, endFreq: 240 },
        ],
        1.0
      );
      biquadHPF(buf, 140, 0.707);
      applyRoomReverb(buf, 0.12, 0.52);
      return buf;
    },
  },

  {
    file: 'sfx_attack_heavy_slash.wav',
    desc: 'Deep weighty greatsword cleave swish',
    fadeOutMs: 32,
    drive: 0.96,
    build() {
      const buf = makeBuf(0.36);
      // Broad weighty blade wind displacement
      addFilteredNoise(buf, 0.0, 0.28, 0.78, {
        kind: 'bpf',
        freq: 260,
        endFreq: 1750,
        q: 1.05,
        atkSec: 0.024,
        decay: 7.5,
        seed: 311,
      });
      // Downsweep air shear
      addFilteredNoise(buf, 0.07, 0.24, 0.56, {
        kind: 'bpf',
        freq: 1950,
        endFreq: 420,
        q: 1.15,
        atkSec: 0.016,
        decay: 11,
        seed: 312,
      });
      // Heavy steel cleave sing + arm-weight core
      addModalHit(
        buf,
        0.02,
        [
          { freq: 165, amp: 0.34, decay: 16, endFreq: 72 },
          { freq: 1140, amp: 0.15, decay: 20, endFreq: 740 },
          { freq: 1920, amp: 0.11, decay: 25, endFreq: 1260 },
          { freq: 2880, amp: 0.07, decay: 30, endFreq: 2100 },
        ],
        1.0
      );
      biquadHPF(buf, 55, 0.707);
      applyRoomReverb(buf, 0.15, 0.48);
      return buf;
    },
  },

  {
    file: 'sfx_attack_spear.wav',
    desc: 'Sharp aerodynamic shaft thrust (clean at 1.06x & 1.24x)',
    fadeOutMs: 22,
    drive: 0.9,
    build() {
      const buf = makeBuf(0.17);
      // Focused mid-high aerodynamic zip (safe up to 1.24x javelin pitch)
      addFilteredNoise(buf, 0.0, 0.13, 0.75, {
        kind: 'bpf',
        freq: 780,
        endFreq: 2450,
        q: 1.4,
        atkSec: 0.008,
        decay: 18,
        seed: 321,
      });
      // Crisp thrust air-snap crest
      addFilteredNoise(buf, 0.018, 0.09, 0.48, {
        kind: 'bpf',
        freq: 2100,
        endFreq: 1050,
        q: 1.35,
        atkSec: 0.005,
        decay: 28,
        seed: 322,
      });
      // Ash-wood shaft flex & subtle steel point whistle
      addModalHit(
        buf,
        0.008,
        [
          { freq: 345, amp: 0.24, decay: 28, endFreq: 190 },
          { freq: 690, amp: 0.18, decay: 34, endFreq: 420 },
          { freq: 1880, amp: 0.08, decay: 44, endFreq: 1420 },
        ],
        1.0
      );
      biquadHPF(buf, 120, 0.707);
      // Gentle upper cap so 1.24x javelin playback stays crisp and never harsh
      biquadLPF(buf, 4100, 0.707);
      applyRoomReverb(buf, 0.1, 0.56);
      return buf;
    },
  },

  {
    file: 'sfx_attack_blunt.wav',
    desc: 'Heavy woody/iron club whoosh (<=0.34s, clean at 0.64x)',
    maxDurationSec: 0.34,
    fadeOutMs: 28,
    drive: 0.96,
    build() {
      const buf = makeBuf(0.28);
      // Deep woody club wind arc (mid-low focused so 0.64x stays punchy, not muddy)
      addFilteredNoise(buf, 0.0, 0.23, 0.82, {
        kind: 'bpf',
        freq: 270,
        endFreq: 840,
        q: 1.15,
        atkSec: 0.018,
        decay: 11,
        seed: 331,
      });
      // Secondary trailing air whip
      addFilteredNoise(buf, 0.04, 0.17, 0.45, {
        kind: 'bpf',
        freq: 1180,
        endFreq: 540,
        q: 1.25,
        atkSec: 0.01,
        decay: 16,
        seed: 332,
      });
      // Heavy wood-and-iron mass swing resonance
      addModalHit(
        buf,
        0.012,
        [
          { freq: 215, amp: 0.44, decay: 18, endFreq: 110 },
          { freq: 410, amp: 0.28, decay: 22, endFreq: 235 },
          { freq: 720, amp: 0.12, decay: 28, endFreq: 460 },
        ],
        1.0
      );
      biquadHPF(buf, 75, 0.707);
      applyRoomReverb(buf, 0.08, 0.6);
      return buf;
    },
  },

  {
    file: 'sfx_attack_arrow.wav',
    desc: 'Karplus-Strong bowstring twang + arrow fletching zip',
    fadeOutMs: 24,
    drive: 0.92,
    build() {
      const buf = makeBuf(0.26);
      // Taut yew bowstring twang
      addKarplusStrong(buf, 0.004, 0.22, 248, 0.56, {
        damping: 0.42,
        bright: 0.68,
        pluckNoise: 0.65,
        pitchSlide: 0.86,
        seed: 341,
      });
      // Wooden bow-limb flex
      addModalHit(
        buf,
        0.004,
        [
          { freq: 170, amp: 0.28, decay: 24, endFreq: 115 },
          { freq: 410, amp: 0.16, decay: 30, endFreq: 290 },
        ],
        1.0
      );
      // Feather fletching zip
      addFilteredNoise(buf, 0.012, 0.15, 0.64, {
        kind: 'bpf',
        freq: 2150,
        endFreq: 4150,
        q: 1.4,
        atkSec: 0.006,
        decay: 18,
        seed: 342,
      });
      addFilteredNoise(buf, 0.028, 0.09, 0.26, {
        kind: 'hpf',
        freq: 2500,
        endFreq: 1800,
        q: 0.9,
        atkSec: 0.005,
        decay: 26,
        seed: 343,
      });
      biquadHPF(buf, 90, 0.707);
      applyRoomReverb(buf, 0.11, 0.55);
      return buf;
    },
  },

  {
    file: 'sfx_attack_crossbow.wav',
    desc: 'Mechanical latch snap + taut bolt release',
    fadeOutMs: 22,
    drive: 0.94,
    build() {
      const buf = makeBuf(0.19);
      // Crisp iron trigger/nut latch snap
      addModalHit(
        buf,
        0.0,
        [
          { freq: 1420, amp: 0.34, decay: 58, endFreq: 980 },
          { freq: 2640, amp: 0.24, decay: 68 },
          { freq: 3720, amp: 0.14, decay: 78 },
        ],
        1.0
      );
      addFilteredNoise(buf, 0.0, 0.03, 0.42, {
        kind: 'bpf',
        freq: 2450,
        endFreq: 1600,
        q: 1.5,
        atkSec: 0.001,
        decay: 65,
        seed: 351,
      });
      // Short high-tension steel-prod string snap
      addKarplusStrong(buf, 0.015, 0.14, 338, 0.45, {
        damping: 0.46,
        bright: 0.76,
        pluckNoise: 0.74,
        pitchSlide: 0.9,
        seed: 352,
      });
      // Heavy quarrel zip
      addFilteredNoise(buf, 0.018, 0.11, 0.58, {
        kind: 'bpf',
        freq: 1780,
        endFreq: 3450,
        q: 1.45,
        atkSec: 0.005,
        decay: 24,
        seed: 353,
      });
      biquadHPF(buf, 110, 0.707);
      biquadLPF(buf, 4800, 0.707);
      applyRoomReverb(buf, 0.1, 0.56);
      return buf;
    },
  },

  {
    file: 'sfx_attack_fire.wav',
    desc: 'Whooshing flame bolt ignition + crackle',
    fadeOutMs: 28,
    drive: 0.98,
    build() {
      const buf = makeBuf(0.31);
      // Warm combustion pop
      addModalHit(
        buf,
        0.002,
        [
          { freq: 200, amp: 0.42, decay: 20, endFreq: 86 },
          { freq: 395, amp: 0.24, decay: 26, endFreq: 175 },
        ],
        1.0
      );
      // Swirling flame whoosh
      addFilteredNoise(buf, 0.0, 0.25, 0.72, {
        kind: 'bpf',
        freq: 420,
        endFreq: 1580,
        q: 1.0,
        atkSec: 0.012,
        decay: 9,
        seed: 361,
      });
      addFilteredNoise(buf, 0.03, 0.24, 0.48, {
        kind: 'bpf',
        freq: 1200,
        endFreq: 2300,
        q: 1.15,
        atkSec: 0.014,
        decay: 10,
        seed: 362,
      });
      // Lively fire crackle
      addCrackleBurst(buf, 0.015, 0.25, 0.48, {
        densityHz: 240,
        centerHz: 2750,
        q: 1.5,
        seed: 363,
      });
      biquadHPF(buf, 65, 0.707);
      applyRoomReverb(buf, 0.14, 0.5);
      return buf;
    },
  },

  {
    file: 'sfx_attack_bombard.wav',
    desc: 'Cartoon siege cannon/boulder thoomp',
    fadeOutMs: 36,
    drive: 1.05,
    build() {
      const buf = makeBuf(0.38);
      // Cartoon cannon barrel "thoomp" body
      addModalHit(
        buf,
        0.0,
        [
          { freq: 158, amp: 0.85, decay: 11, endFreq: 52 },
          { freq: 94, amp: 0.56, decay: 9, endFreq: 42 },
          { freq: 245, amp: 0.42, decay: 15, endFreq: 96 },
          { freq: 520, amp: 0.16, decay: 34, endFreq: 280 },
        ],
        1.0
      );
      // Muzzle blast puff
      addFilteredNoise(buf, 0.0, 0.24, 0.68, {
        kind: 'lpf',
        freq: 1450,
        endFreq: 260,
        q: 0.85,
        atkSec: 0.004,
        decay: 11,
        seed: 371,
      });
      // Timber carriage knock transient
      addFilteredNoise(buf, 0.004, 0.055, 0.36, {
        kind: 'bpf',
        freq: 860,
        endFreq: 480,
        q: 1.4,
        atkSec: 0.002,
        decay: 36,
        seed: 372,
      });
      biquadHPF(buf, 34, 0.707);
      applyRoomReverb(buf, 0.16, 0.52);
      return buf;
    },
  },

  // =========================================================================
  // 12 On-Hit Materials
  // =========================================================================
  {
    file: 'sfx_hit.wav',
    desc: 'Light punchy slapstick thud',
    fadeOutMs: 20,
    drive: 0.98,
    build() {
      const buf = makeBuf(0.13);
      // Bouncy cartoon thud
      addModalHit(
        buf,
        0.0,
        [
          { freq: 248, amp: 0.74, decay: 28, endFreq: 94 },
          { freq: 470, amp: 0.36, decay: 36, endFreq: 190 },
          { freq: 132, amp: 0.32, decay: 24, endFreq: 68 },
        ],
        1.0
      );
      // Crisp slap transient
      addFilteredNoise(buf, 0.0, 0.048, 0.48, {
        kind: 'bpf',
        freq: 1380,
        endFreq: 560,
        q: 1.1,
        atkSec: 0.001,
        decay: 38,
        seed: 401,
      });
      biquadHPF(buf, 50, 0.707);
      applyRoomReverb(buf, 0.08, 0.56);
      return buf;
    },
  },

  {
    file: 'sfx_hit_heavy.wav',
    desc: 'Heavy meaty impact thump',
    fadeOutMs: 26,
    drive: 1.04,
    build() {
      const buf = makeBuf(0.21);
      addModalHit(
        buf,
        0.0,
        [
          { freq: 170, amp: 0.86, decay: 16, endFreq: 56 },
          { freq: 315, amp: 0.48, decay: 22, endFreq: 115 },
          { freq: 545, amp: 0.24, decay: 28, endFreq: 215 },
        ],
        1.0
      );
      addFilteredNoise(buf, 0.0, 0.085, 0.56, {
        kind: 'lpf',
        freq: 1280,
        endFreq: 310,
        q: 0.9,
        atkSec: 0.002,
        decay: 22,
        seed: 411,
      });
      biquadHPF(buf, 38, 0.707);
      applyRoomReverb(buf, 0.11, 0.52);
      return buf;
    },
  },

  {
    file: 'sfx_hit_slash.wav',
    desc: 'Crisp steel-on-target slice transient',
    fadeOutMs: 22,
    drive: 0.96,
    build() {
      const buf = makeBuf(0.15);
      // Sharp blade-bite metallic transient
      addModalHit(
        buf,
        0.0,
        [
          { freq: 1660, amp: 0.28, decay: 44, endFreq: 940 },
          { freq: 2840, amp: 0.18, decay: 54, endFreq: 1720 },
          { freq: 215, amp: 0.48, decay: 28, endFreq: 96 },
        ],
        1.0
      );
      // Crisp slice air/flesh rip burst
      addFilteredNoise(buf, 0.0, 0.085, 0.68, {
        kind: 'bpf',
        freq: 2650,
        endFreq: 1120,
        q: 1.2,
        atkSec: 0.001,
        decay: 32,
        seed: 421,
      });
      biquadHPF(buf, 75, 0.707);
      applyRoomReverb(buf, 0.09, 0.55);
      return buf;
    },
  },

  {
    file: 'sfx_hit_pierce.wav',
    desc: 'Snappy arrow/spear stick thwack',
    fadeOutMs: 20,
    drive: 0.98,
    build() {
      const buf = makeBuf(0.13);
      // Tight point-stick thwack
      addModalHit(
        buf,
        0.0,
        [
          { freq: 385, amp: 0.58, decay: 36, endFreq: 132 },
          { freq: 790, amp: 0.34, decay: 44, endFreq: 325 },
          { freq: 1480, amp: 0.2, decay: 56 },
        ],
        1.0
      );
      addFilteredNoise(buf, 0.0, 0.045, 0.52, {
        kind: 'bpf',
        freq: 2180,
        endFreq: 900,
        q: 1.3,
        atkSec: 0.001,
        decay: 44,
        seed: 431,
      });
      // Brief arrow shaft quiver
      addKarplusStrong(buf, 0.008, 0.09, 325, 0.24, {
        damping: 0.62,
        bright: 0.55,
        pluckNoise: 0.5,
        seed: 432,
      });
      biquadHPF(buf, 70, 0.707);
      applyRoomReverb(buf, 0.08, 0.58);
      return buf;
    },
  },

  {
    file: 'sfx_hit_blunt.wav',
    desc: 'Dense crushing mallet thud',
    fadeOutMs: 26,
    drive: 1.06,
    build() {
      const buf = makeBuf(0.22);
      // Heavy mallet body crush
      addModalHit(
        buf,
        0.0,
        [
          { freq: 146, amp: 0.88, decay: 15, endFreq: 52 },
          { freq: 278, amp: 0.5, decay: 21, endFreq: 105 },
          { freq: 485, amp: 0.25, decay: 28, endFreq: 185 },
        ],
        1.0
      );
      addFilteredNoise(buf, 0.0, 0.095, 0.58, {
        kind: 'lpf',
        freq: 1120,
        endFreq: 260,
        q: 0.95,
        atkSec: 0.002,
        decay: 20,
        seed: 441,
      });
      biquadHPF(buf, 36, 0.707);
      applyRoomReverb(buf, 0.11, 0.52);
      return buf;
    },
  },

  {
    file: 'sfx_hit_fire.wav',
    desc: 'Searing flame pop + short ember crackle',
    fadeOutMs: 28,
    drive: 1.0,
    build() {
      const buf = makeBuf(0.26);
      // Flame ignition pop
      addModalHit(
        buf,
        0.0,
        [
          { freq: 228, amp: 0.52, decay: 24, endFreq: 88 },
          { freq: 465, amp: 0.28, decay: 30, endFreq: 205 },
        ],
        1.0
      );
      // Searing heat burst
      addFilteredNoise(buf, 0.0, 0.16, 0.64, {
        kind: 'bpf',
        freq: 1520,
        endFreq: 740,
        q: 1.1,
        atkSec: 0.003,
        decay: 15,
        seed: 451,
      });
      // Short ember crackle
      addCrackleBurst(buf, 0.014, 0.22, 0.54, {
        densityHz: 260,
        centerHz: 3050,
        q: 1.4,
        seed: 452,
      });
      biquadHPF(buf, 55, 0.707);
      applyRoomReverb(buf, 0.12, 0.5);
      return buf;
    },
  },

  {
    file: 'sfx_hit_arcane.wav',
    desc: 'Glassy crystalline arcane/frost impact',
    fadeOutMs: 32,
    drive: 0.92,
    build() {
      const buf = makeBuf(0.27);
      // Soft kinetic core
      addModalHit(
        buf,
        0.0,
        [
          { freq: 265, amp: 0.34, decay: 24, endFreq: 125 },
          // Inharmonic crystalline glass-prism modes (clean even at 1.22x frost rate)
          { freq: 985, amp: 0.32, decay: 16 },
          { freq: 1525, amp: 0.28, decay: 19 },
          { freq: 2180, amp: 0.22, decay: 23 },
          { freq: 2940, amp: 0.14, decay: 28 },
          { freq: 3580, amp: 0.09, decay: 34 },
        ],
        1.0
      );
      // Crystalline shimmer puff
      addFilteredNoise(buf, 0.0, 0.14, 0.42, {
        kind: 'bpf',
        freq: 2580,
        endFreq: 1420,
        q: 1.35,
        atkSec: 0.002,
        decay: 18,
        seed: 461,
      });
      biquadHPF(buf, 80, 0.707);
      applyRoomReverb(buf, 0.16, 0.45);
      return buf;
    },
  },

  {
    file: 'sfx_hit_armor.wav',
    desc: 'Short resonant steel plate clang (<=0.34s, dry/short-room)',
    maxDurationSec: 0.34,
    fadeOutMs: 26,
    drive: 0.96,
    build() {
      const buf = makeBuf(0.28);
      // Steel plate modal clang (fast dry/short-room decay)
      addModalHit(
        buf,
        0.0,
        [
          { freq: 245, amp: 0.36, decay: 26, endFreq: 142 },
          { freq: 525, amp: 0.44, decay: 18 },
          { freq: 848, amp: 0.36, decay: 20 },
          { freq: 1295, amp: 0.28, decay: 22 },
          { freq: 1875, amp: 0.2, decay: 25 },
          { freq: 2660, amp: 0.13, decay: 30 },
          { freq: 3320, amp: 0.08, decay: 36 },
        ],
        1.0
      );
      // Crisp metal-on-metal transient click
      addFilteredNoise(buf, 0.0, 0.032, 0.42, {
        kind: 'bpf',
        freq: 2350,
        endFreq: 1200,
        q: 1.4,
        atkSec: 0.001,
        decay: 48,
        seed: 471,
      });
      biquadHPF(buf, 85, 0.707);
      applyRoomReverb(buf, 0.09, 0.58);
      return buf;
    },
  },

  {
    file: 'sfx_hit_stone.wav',
    desc: 'Tight masonry rock crunch/knock (<=0.34s, dry/short-room)',
    maxDurationSec: 0.34,
    fadeOutMs: 24,
    drive: 1.0,
    build() {
      const buf = makeBuf(0.26);
      // Solid masonry block knock
      addModalHit(
        buf,
        0.0,
        [
          { freq: 188, amp: 0.66, decay: 22, endFreq: 96 },
          { freq: 358, amp: 0.44, decay: 26, endFreq: 212 },
          { freq: 625, amp: 0.26, decay: 32, endFreq: 390 },
          { freq: 985, amp: 0.14, decay: 38 },
        ],
        1.0
      );
      // Stone grit crunch
      addFilteredNoise(buf, 0.0, 0.11, 0.52, {
        kind: 'bpf',
        freq: 960,
        endFreq: 420,
        q: 1.15,
        atkSec: 0.002,
        decay: 24,
        seed: 481,
      });
      addCrackleBurst(buf, 0.004, 0.14, 0.42, {
        densityHz: 220,
        centerHz: 1550,
        q: 1.25,
        seed: 482,
      });
      biquadHPF(buf, 55, 0.707);
      applyRoomReverb(buf, 0.09, 0.58);
      return buf;
    },
  },

  {
    file: 'sfx_hit_wood.wav',
    desc: 'Tight oak plank knock/splinter (<=0.34s, dry/short-room)',
    maxDurationSec: 0.34,
    fadeOutMs: 22,
    drive: 0.98,
    build() {
      const buf = makeBuf(0.22);
      // Resonant dry oak plank knock
      addModalHit(
        buf,
        0.0,
        [
          { freq: 268, amp: 0.72, decay: 26, endFreq: 165 },
          { freq: 515, amp: 0.52, decay: 30, endFreq: 360 },
          { freq: 895, amp: 0.3, decay: 36 },
          { freq: 1380, amp: 0.16, decay: 44 },
        ],
        1.0
      );
      // Dry timber splinter snap
      addFilteredNoise(buf, 0.0, 0.048, 0.44, {
        kind: 'bpf',
        freq: 1740,
        endFreq: 950,
        q: 1.35,
        atkSec: 0.001,
        decay: 42,
        seed: 491,
      });
      addCrackleBurst(buf, 0.008, 0.09, 0.2, {
        densityHz: 190,
        centerHz: 2100,
        q: 1.4,
        seed: 492,
      });
      biquadHPF(buf, 70, 0.707);
      applyRoomReverb(buf, 0.07, 0.62);
      return buf;
    },
  },

  {
    file: 'sfx_shield_break.wav',
    desc: 'Resonant shattered dome/glassy-metal burst',
    fadeOutMs: 32,
    drive: 0.96,
    build() {
      const buf = makeBuf(0.38);
      // Dome collapse drop
      addModalHit(
        buf,
        0.0,
        [
          { freq: 760, amp: 0.48, decay: 15, endFreq: 185 },
          { freq: 455, amp: 0.42, decay: 16, endFreq: 112 },
        ],
        1.0
      );
      // Staggered glassy-metal shatter fragments
      addModalHit(
        buf,
        0.0,
        [
          { freq: 1190, amp: 0.32, decay: 16 },
          { freq: 1780, amp: 0.26, decay: 18 },
        ],
        1.0
      );
      addModalHit(
        buf,
        0.022,
        [
          { freq: 2480, amp: 0.22, decay: 20 },
          { freq: 3340, amp: 0.16, decay: 24 },
        ],
        1.0
      );
      addModalHit(
        buf,
        0.048,
        [
          { freq: 2890, amp: 0.15, decay: 22 },
          { freq: 4180, amp: 0.1, decay: 28 },
        ],
        1.0
      );
      // Shatter spray crackle + high burst
      addCrackleBurst(buf, 0.008, 0.26, 0.54, {
        densityHz: 320,
        centerHz: 3350,
        q: 1.4,
        seed: 501,
      });
      addFilteredNoise(buf, 0.0, 0.16, 0.44, {
        kind: 'hpf',
        freq: 1850,
        endFreq: 1200,
        q: 0.85,
        atkSec: 0.002,
        decay: 16,
        seed: 502,
      });
      biquadHPF(buf, 65, 0.707);
      applyRoomReverb(buf, 0.16, 0.46);
      return buf;
    },
  },

  {
    file: 'sfx_heavy_slam.wav',
    desc: 'Tight sub-thump shockwave slam (<=0.34s, dry/short-room)',
    maxDurationSec: 0.34,
    fadeOutMs: 28,
    drive: 1.08,
    build() {
      const buf = makeBuf(0.29);
      // Tight sub-thump shockwave core (retains punch even at 0.62x Orc upgrade rate)
      addModalHit(
        buf,
        0.0,
        [
          { freq: 146, amp: 0.92, decay: 15, endFreq: 46 },
          { freq: 284, amp: 0.54, decay: 18, endFreq: 88 },
          { freq: 540, amp: 0.26, decay: 24, endFreq: 175 },
        ],
        1.0
      );
      // Shockwave earth-crunch
      addFilteredNoise(buf, 0.0, 0.18, 0.66, {
        kind: 'lpf',
        freq: 1580,
        endFreq: 220,
        q: 0.9,
        atkSec: 0.002,
        decay: 16,
        seed: 511,
      });
      addFilteredNoise(buf, 0.0, 0.042, 0.38, {
        kind: 'bpf',
        freq: 960,
        endFreq: 480,
        q: 1.2,
        atkSec: 0.001,
        decay: 38,
        seed: 512,
      });
      biquadHPF(buf, 32, 0.707);
      applyRoomReverb(buf, 0.09, 0.58);
      return buf;
    },
  },
];

await runSfxBuild('Track 3: Combat Attacks & Material Hits', specs);
