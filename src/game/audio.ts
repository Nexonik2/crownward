import type { CommanderId, FactionId, RoyalKitId } from './saveSchema';

export type MusicMode = 'castle' | 'crownward' | 'orcs' | 'sylvan' | 'solar' | 'pyre' | 'combat';
export type ResolvedMusicMode = 'castle' | FactionId;

export type SfxSampleKey =
  | 'hit'
  | 'hit_heavy'
  | 'hit_slash'
  | 'hit_pierce'
  | 'hit_blunt'
  | 'hit_fire'
  | 'hit_arcane'
  | 'hit_armor'
  | 'hit_stone'
  | 'hit_wood'
  | 'shield_break'
  | 'heavy_slam'
  | 'attack_sword'
  | 'attack_heavy_slash'
  | 'attack_spear'
  | 'attack_blunt'
  | 'attack_arrow'
  | 'attack_crossbow'
  | 'attack_fire'
  | 'attack_arcane'
  | 'attack_bombard'
  | 'deploy_spell'
  | 'frost'
  | 'fireball'
  | 'heal'
  | 'crit'
  | 'spell_comet_incoming'
  | 'spell_arrow_rain'
  | 'spell_volley_whoosh'
  | 'spell_starfall'
  | 'spell_solar_flare'
  | 'spell_barrel_roll'
  | 'death_enemy'
  | 'death_boss'
  | 'ko_goblin'
  | 'ko_brute'
  | 'deploy_crownward'
  | 'deploy_orcs'
  | 'deploy_sylvan'
  | 'deploy_solar'
  | 'deploy_pyre'
  | 'deploy_building'
  | 'summon_armor'
  | 'summon_cloth'
  | 'card_place'
  | 'cache_mana'
  | 'cache_crate'
  | 'cache_drum'
  | 'ui_click'
  | 'ui_deny'
  | 'scroll_open'
  | 'jingle_boon'
  | 'jingle_upgrade'
  | 'sheep_baa'
  | 'chicken_cluck'
  | 'villager_poke'
  | 'villager_poke_f'
  | 'fanfare_victory'
  | 'fanfare_defeat'
  | 'horn_wave'
  | 'horn_boss'
  | 'overtime_horn'
  | 'jingle_boon_rare'
  | 'jingle_boon_heroic'
  | 'chest_relic'
  | 'trade_coins'
  | 'mana_ready'
  | 'tower_collapse';

export type SummonArchetype =
  | 'tank'
  | 'swarm'
  | 'ranged'
  | 'cavalry'
  | 'siege'
  | 'arcane'
  | 'healer';

export type AttackSoundType =
  | 'sword'
  | 'heavy_slash'
  | 'spear'
  | 'blunt'
  | 'heavy_slam'
  | 'bow'
  | 'crossbow'
  | 'javelin'
  | 'fire'
  | 'arcane'
  | 'heal_orb'
  | 'boulder';

export type DamageSoundType =
  | 'slash'
  | 'pierce'
  | 'blunt'
  | 'fire'
  | 'frost'
  | 'arcane'
  | 'explosive';

export type TargetMaterial =
  | 'flesh'
  | 'armor'
  | 'stone'
  | 'wood'
  | 'shield'
  | 'immune';

export type BoonRaritySfx = 'common' | 'uncommon' | 'rare' | 'epic' | 'heroic';

export type UiTapKind =
  | 'click'
  | 'tab'
  | 'modal_open'
  | 'modal_close'
  | 'deck_add'
  | 'deck_remove';

export type ArmoryEquipKind = 'weapon' | 'blessing' | 'commander' | 'monarch';

export interface PreparedMusicEntry {
  buffer: AudioBuffer;
  introStart?: number;
  loopStart: number;
  loopEnd: number;
  gain: number;
}

type SfxPriority = 'combat' | 'ui' | 'jingle';

interface SamplePlayOpts {
  rate?: number;
  jitterPct?: number;
  priority?: SfxPriority;
  delayMs?: number;
}

export interface AudioDebugEntry {
  key: string;
  label: string;
  kind: 'music' | 'sfx';
  dropInPath: string;
  loadedSample: boolean;
}

const ALL_MUSIC_MODES: ResolvedMusicMode[] = [
  'castle',
  'crownward',
  'orcs',
  'sylvan',
  'solar',
  'pyre',
];

const MUSIC_LABELS: Record<ResolvedMusicMode, string> = {
  castle: 'Castle Hub (Lute & Flute)',
  crownward: 'Humans — Royal Brass March',
  orcs: 'Orcs — Tribal War Drums',
  sylvan: 'Elves — Celtic Harp & Breeze',
  solar: 'Spartans — Frame-Drum Phalanx',
  pyre: 'Wizards — Arcane Pizzicato',
};

const MUSIC_STEP_MS: Record<ResolvedMusicMode, number> = {
  castle: 430,
  crownward: 230,
  orcs: 210,
  sylvan: 245,
  solar: 235,
  pyre: 220,
};

export const BOOT_CORE_SFX_KEYS: readonly SfxSampleKey[] = [
  'ui_click',
  'ui_deny',
  'scroll_open',
  'jingle_upgrade',
];

export const BUNDLED_MUSIC_FILES: Partial<Record<ResolvedMusicMode, string>> = {
  castle: './audio/music_castle.mp3',
  crownward: './audio/music_castle.mp3',
  sylvan: './audio/music_sylvan.mp3',
  solar: './audio/music_solar.mp3',
  orcs: './audio/music_orcs.mp3',
  pyre: './audio/music_pyre.mp3',
};

/**
 * Beat-locked loop points measured relative to `audioStart` (first sample >= 0.008, stride 64)
 * so cross-browser MP3 encoder-delay differences cancel out automatically.
 */
export const MUSIC_LOOP_POINTS: Record<
  ResolvedMusicMode,
  { startOffsetSec: number; endOffsetSec: number; fadeSec: number }
> = {
  castle: { startOffsetSec: 36.9158, endOffsetSec: 76.9158, fadeSec: 1.5 },
  crownward: { startOffsetSec: 36.9158, endOffsetSec: 76.9158, fadeSec: 1.5 },
  sylvan: { startOffsetSec: 32.9805, endOffsetSec: 90.2936, fadeSec: 1.5 },
  solar: { startOffsetSec: 43.4521, endOffsetSec: 91.4521, fadeSec: 1.5 },
  orcs: { startOffsetSec: 12.9042, endOffsetSec: 83.4923, fadeSec: 1.5 },
  pyre: { startOffsetSec: 15.7758, endOffsetSec: 95.7758, fadeSec: 1.5 },
};

export const BUNDLED_SFX_FILES: Partial<Record<SfxSampleKey, string>> = {
  hit: './audio/sfx_hit.wav',
  hit_heavy: './audio/sfx_hit_heavy.wav',
  hit_slash: './audio/sfx_hit_slash.wav',
  hit_pierce: './audio/sfx_hit_pierce.wav',
  hit_blunt: './audio/sfx_hit_blunt.wav',
  hit_fire: './audio/sfx_hit_fire.wav',
  hit_arcane: './audio/sfx_hit_arcane.wav',
  hit_armor: './audio/sfx_hit_armor.wav',
  hit_stone: './audio/sfx_hit_stone.wav',
  hit_wood: './audio/sfx_hit_wood.wav',
  shield_break: './audio/sfx_shield_break.wav',
  heavy_slam: './audio/sfx_heavy_slam.wav',
  attack_sword: './audio/sfx_attack_sword.wav',
  attack_heavy_slash: './audio/sfx_attack_heavy_slash.wav',
  attack_spear: './audio/sfx_attack_spear.wav',
  attack_blunt: './audio/sfx_attack_blunt.wav',
  attack_arrow: './audio/sfx_attack_arrow.wav',
  attack_crossbow: './audio/sfx_attack_crossbow.wav',
  attack_fire: './audio/sfx_attack_fire.wav',
  attack_arcane: './audio/sfx_attack_arcane.wav',
  attack_bombard: './audio/sfx_attack_bombard.wav',
  deploy_spell: './audio/sfx_deploy_spell.wav',
  frost: './audio/sfx_frost.wav',
  fireball: './audio/sfx_fireball.wav',
  heal: './audio/sfx_heal.wav',
  crit: './audio/sfx_crit.wav',
  spell_comet_incoming: './audio/sfx_spell_comet_incoming.wav',
  spell_arrow_rain: './audio/sfx_spell_arrow_rain.wav',
  spell_volley_whoosh: './audio/sfx_spell_volley_whoosh.wav',
  spell_starfall: './audio/sfx_spell_starfall.wav',
  spell_solar_flare: './audio/sfx_spell_solar_flare.wav',
  spell_barrel_roll: './audio/sfx_spell_barrel_roll.wav',
  death_enemy: './audio/sfx_death_enemy.wav',
  death_boss: './audio/sfx_death_boss.wav',
  ko_goblin: './audio/sfx_ko_goblin.wav',
  ko_brute: './audio/sfx_ko_brute.wav',
  deploy_crownward: './audio/sfx_deploy_crownward.wav',
  deploy_orcs: './audio/sfx_deploy_orcs.wav',
  deploy_sylvan: './audio/sfx_deploy_sylvan.wav',
  deploy_solar: './audio/sfx_deploy_solar.wav',
  deploy_pyre: './audio/sfx_deploy_pyre.wav',
  deploy_building: './audio/sfx_deploy_building.wav',
  summon_armor: './audio/sfx_summon_armor.wav',
  summon_cloth: './audio/sfx_summon_cloth.wav',
  card_place: './audio/sfx_card_place.wav',
  cache_mana: './audio/sfx_cache_mana.wav',
  cache_crate: './audio/sfx_cache_crate.wav',
  cache_drum: './audio/sfx_cache_drum.wav',
  ui_click: './audio/sfx_ui_click.wav',
  ui_deny: './audio/sfx_ui_deny.wav',
  scroll_open: './audio/sfx_scroll_open.wav',
  jingle_boon: './audio/sfx_jingle_boon.wav',
  jingle_upgrade: './audio/sfx_jingle_upgrade.wav',
  sheep_baa: './audio/sfx_sheep_baa.wav',
  chicken_cluck: './audio/sfx_chicken_cluck.wav',
  villager_poke: './audio/sfx_villager_poke.wav',
  villager_poke_f: './audio/sfx_villager_poke_f.wav',
  fanfare_victory: './audio/sfx_fanfare_victory.wav',
  fanfare_defeat: './audio/sfx_fanfare_defeat.wav',
  horn_wave: './audio/sfx_horn_wave.wav',
  horn_boss: './audio/sfx_horn_boss.wav',
  overtime_horn: './audio/sfx_overtime_horn.wav',
  jingle_boon_rare: './audio/sfx_jingle_boon_rare.wav',
  jingle_boon_heroic: './audio/sfx_jingle_boon_heroic.wav',
  chest_relic: './audio/sfx_chest_relic.wav',
  trade_coins: './audio/sfx_trade_coins.wav',
  mana_ready: './audio/sfx_mana_ready.wav',
  tower_collapse: './audio/sfx_tower_collapse.wav',
};

const SFX_CATALOG: ReadonlyArray<readonly [SfxSampleKey, string]> = [
  ['hit', 'Combat: Light Hit Impact'],
  ['hit_heavy', 'Combat: Heavy Hit Impact'],
  ['hit_slash', 'Impact: Blade Slash'],
  ['hit_pierce', 'Impact: Arrow / Spear Pierce'],
  ['hit_blunt', 'Impact: Blunt / Crush'],
  ['hit_fire', 'Impact: Fire / Ignite'],
  ['hit_arcane', 'Impact: Arcane / Frost'],
  ['hit_armor', 'Impact: Heavy Armor / Block Clang'],
  ['hit_stone', 'Impact: Masonry (Keep / Gate / Tower)'],
  ['hit_wood', 'Impact: Timber (Cache / Building)'],
  ['shield_break', 'Combat: Royal Shield Break'],
  ['heavy_slam', 'Combat: Heavy Slam / Bombard Impact'],
  ['attack_sword', 'Attack: Sword Slash'],
  ['attack_heavy_slash', 'Attack: Heavy Cleave'],
  ['attack_spear', 'Attack: Spear / Jab'],
  ['attack_blunt', 'Attack: Blunt Swing'],
  ['attack_arrow', 'Attack: Bow & Arrow'],
  ['attack_crossbow', 'Attack: Crossbow / Ballista Snap'],
  ['attack_fire', 'Attack: Fire Cast'],
  ['attack_arcane', 'Attack: Arcane Cast'],
  ['attack_bombard', 'Attack: Bombard Fire'],
  ['deploy_spell', 'Spell: Cast / Deploy Whoosh'],
  ['frost', 'Spell: Frost Nova Shimmer'],
  ['fireball', 'Spell: Fireball / Comet Boom'],
  ['heal', 'Spell: Heal Chime Chord'],
  ['crit', 'Spell: Hunter’s Mark Crit Ding'],
  ['spell_comet_incoming', 'Spell: Comet Strike Incoming'],
  ['spell_arrow_rain', 'Spell: Arrow Rain Impacts'],
  ['spell_volley_whoosh', 'Spell: Volley Release Whoosh'],
  ['spell_starfall', 'Spell: Starfall Celestial Bursts'],
  ['spell_solar_flare', 'Spell: Solar Flare Sunburst'],
  ['spell_barrel_roll', 'Spell: Barrel Roll Tumbling Cask'],
  ['death_enemy', 'Death: Enemy Slapstick KO'],
  ['death_boss', 'Death: Boss Giant KO'],
  ['ko_goblin', 'Death: Goblin / Swarm KO'],
  ['ko_brute', 'Death: Orc Brute KO'],
  ['deploy_crownward', 'Deploy: Humans (Steel Chime)'],
  ['deploy_orcs', 'Deploy: Orcs (War Drum)'],
  ['deploy_sylvan', 'Deploy: Elves (Leaf Harp)'],
  ['deploy_solar', 'Deploy: Spartans (Bronze Clang)'],
  ['deploy_pyre', 'Deploy: Wizards (Ember Spark)'],
  ['deploy_building', 'Deploy: Building Thud'],
  ['summon_armor', 'Summon Layer: Chainmail / Tank'],
  ['summon_cloth', 'Summon / Card: Slide Whoosh'],
  ['card_place', 'Summon / Card: Snap Placement'],
  ['cache_mana', 'Cache: Mana Crystal'],
  ['cache_crate', 'Cache: Supply Crate'],
  ['cache_drum', 'Cache: War Drum'],
  ['ui_click', 'UI: Tactile Button Tap'],
  ['ui_deny', 'UI: Deny / Invalid Action'],
  ['scroll_open', 'UI: Boon Draft Parchment Flip'],
  ['jingle_boon', 'Jingle: Common/Uncommon Boon & Card Upgrade'],
  ['jingle_upgrade', 'Jingle: Building Upgrade Base'],
  ['sheep_baa', 'Critter: Sheep Baa'],
  ['chicken_cluck', 'Critter: Chicken Cluck'],
  ['villager_poke', 'Critter: Villager Poke (Male)'],
  ['villager_poke_f', 'Critter: Villager Poke (Female)'],
  ['fanfare_victory', 'Wave: Victory Brass Fanfare'],
  ['fanfare_defeat', 'Wave: Defeat 3-Note Slapstick Brass'],
  ['horn_wave', 'Wave: Battle Horn Call'],
  ['horn_boss', 'Wave: Boss Unison War-Horn & Timpani'],
  ['overtime_horn', 'Wave: Overtime Frenzy Horn'],
  ['jingle_boon_rare', 'Jingle: Rare Boon / Unlock / Relic Base'],
  ['jingle_boon_heroic', 'Jingle: Unified Heroic Reward Fanfare'],
  ['chest_relic', 'Loot: Relic Chest Reveal'],
  ['trade_coins', 'Loot: Royal Trader & Plunder Coins'],
  ['mana_ready', 'HUD: Mana Full & Blessing Chime'],
  ['tower_collapse', 'Combat: Heavy Stone Tower Collapse'],
];

/**
 * Hybrid Web Audio music & SFX engine:
 * - Bundles genuine CC0 `.wav` SFX locally via `BUNDLED_SFX_FILES` (`./audio/sfx_*.wav`)
 *   with ±9% pitch jitter and rate-limiting, plus optional `BUNDLED_MUSIC_FILES`.
 * - Zero-404 Guard: unbundled keys immediately resolve `'missing'` without calling `fetch()`.
 * - Retains 6 distinct procedural faction music loops & procedural Web Audio SFX fallbacks
 *   when a buffer is not yet decoded or absent, keeping console noise at zero.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private ytEnabled = true;
  private userMusicMuted = false;
  private userSfxMuted = false;
  private userMusicVolume = 1.0;
  private userSfxVolume = 1.0;
  private lastNonZeroMusicVolume = 1.0;
  private lastNonZeroSfxVolume = 1.0;
  private studioMusicMuted = false;
  private paused = false;
  private backgrounded = false;

  private musicMode: ResolvedMusicMode = 'castle';
  private musicTimer: number | null = null;
  private musicStep = 0;
  private disposed = false;
  private pendingTimers = new Set<number>();
  private audioRngState = 0x6d2b79f5;

  private audioRand(): number {
    let x = this.audioRngState | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.audioRngState = x;
    return (x >>> 0) / 4294967296;
  }

  private readonly onVisibilityChangeBound = () => {
    if (typeof document !== 'undefined') {
      this.setBackgrounded(Boolean(document.hidden));
    }
  };
  private readonly onPageHideBound = () => {
    this.setBackgrounded(true);
  };
  private readonly onPageShowBound = () => {
    if (typeof document !== 'undefined') {
      this.setBackgrounded(Boolean(document.hidden));
    } else {
      this.setBackgrounded(false);
    }
  };
  private readonly onWindowBlurBound = () => {
    this.setBackgrounded(true);
  };
  private readonly onWindowFocusBound = () => {
    if (typeof document === 'undefined' || !document.hidden) {
      this.setBackgrounded(false);
    }
  };

  constructor() {
    if (
      typeof window !== 'undefined' &&
      typeof document !== 'undefined' &&
      typeof window.addEventListener === 'function' &&
      typeof document.addEventListener === 'function'
    ) {
      this.backgrounded = Boolean(document.hidden);
      document.addEventListener('visibilitychange', this.onVisibilityChangeBound);
      window.addEventListener('pagehide', this.onPageHideBound);
      window.addEventListener('pageshow', this.onPageShowBound);
      window.addEventListener('blur', this.onWindowBlurBound);
      window.addEventListener('focus', this.onWindowFocusBound);
    }
  }

  // Optional decoded sample cache (key -> PreparedMusicEntry/AudioBuffer or 'missing')
  private rawAudioBuffers = new Map<string, ArrayBuffer>();
  private pendingRawFetches = new Map<string, Promise<ArrayBuffer | null>>();
  private musicBuffers = new Map<ResolvedMusicMode, PreparedMusicEntry | 'missing'>();
  private sfxBuffers = new Map<SfxSampleKey, AudioBuffer | 'missing'>();
  private pendingMusicLoads = new Map<ResolvedMusicMode, Promise<PreparedMusicEntry | null>>();
  private pendingSfxLoads = new Map<SfxSampleKey, Promise<AudioBuffer | null>>();
  private bootPreloadPromise: Promise<void> | null = null;
  private idlePreloadPromise: Promise<void> | null = null;
  private idlePreloadGeneration = 0;
  private probePromise: Promise<AudioDebugEntry[]> | null = null;
  private activeMusicSrc: AudioBufferSourceNode | null = null;
  private activeMusicGain: GainNode | null = null;
  private activeMusicKey: ResolvedMusicMode | null = null;

  // Rate-limiting timestamps (ms) & voice cap so dense 2x waves stay crisp without clipping
  private static readonly MAX_COMBAT_VOICES = 10;
  private static readonly SFX_PRELOAD_CONCURRENCY = 1;
  private activeCombatVoices = 0;
  private familyTimestamps = new Map<string, number>();
  private lastArrowAt = 0;
  private lastHitAt = 0;
  private lastSwordAt = 0;
  private lastDeathAt = 0;
  private lastCoinAt = 0;
  private lastCritAt = 0;
  private lastHealAt = 0;
  private lastShieldAt = 0;
  private lastSlamAt = 0;
  private coinCombo = 0;
  private sfxPreloaded = false;
  private sfxPreloadGeneration = 0;

  private nowMs(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  private allowFamily(key: string, minGapMs: number): boolean {
    const now = this.nowMs();
    const last = this.familyTimestamps.get(key) ?? -Infinity;
    if (now - last < minGapMs) return false;
    this.familyTimestamps.set(key, now);
    return true;
  }

  private schedule(delayMs: number, fn: () => void): void {
    if (typeof window === 'undefined' || !this.canPlaySfx) return;
    if (delayMs <= 0) {
      fn();
      return;
    }
    if (typeof window.setTimeout === 'function') {
      const id = window.setTimeout(() => {
        this.pendingTimers.delete(id);
        if (this.canPlaySfx) fn();
      }, delayMs);
      this.pendingTimers.add(id);
    }
  }

  private get canPlayBase(): boolean {
    return !this.disposed && this.ytEnabled && !this.paused && !this.backgrounded;
  }

  private get canPlayMusic(): boolean {
    return this.canPlayBase && !this.userMusicMuted && !this.studioMusicMuted;
  }

  private get canPlaySfx(): boolean {
    return this.canPlayBase && !this.userSfxMuted;
  }

  private get isAllUserMuted(): boolean {
    return this.userMusicMuted && this.userSfxMuted;
  }

  private clearPendingTimers(): void {
    if (typeof window !== 'undefined' && typeof window.clearTimeout === 'function') {
      for (const id of this.pendingTimers) {
        window.clearTimeout(id);
      }
    }
    this.pendingTimers.clear();
  }

  public isBackgrounded(): boolean {
    return this.backgrounded;
  }

  public setBackgrounded(bg: boolean): void {
    if (this.backgrounded === bg && !bg) return;
    this.backgrounded = bg;
    if (bg) {
      this.stopSynthMusicLoop();
      this.stopSampleMusic();
      this.clearPendingTimers();
      this.syncContextState();
    } else {
      this.syncContextState();
      if (
        this.canPlayMusic &&
        this.ctx &&
        this.musicTimer === null &&
        this.activeMusicSrc === null
      ) {
        this.startMusicForMode(this.musicMode);
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.sfxPreloadGeneration++;
    this.idlePreloadGeneration++;
    this.idlePreloadPromise = null;
    this.pendingRawFetches.clear();
    this.sfxPreloaded = false;
    this.stopSynthMusicLoop();
    this.stopSampleMusic();
    this.clearPendingTimers();
    if (
      typeof window !== 'undefined' &&
      typeof document !== 'undefined' &&
      typeof window.removeEventListener === 'function' &&
      typeof document.removeEventListener === 'function'
    ) {
      document.removeEventListener('visibilitychange', this.onVisibilityChangeBound);
      window.removeEventListener('pagehide', this.onPageHideBound);
      window.removeEventListener('pageshow', this.onPageShowBound);
      window.removeEventListener('blur', this.onWindowBlurBound);
      window.removeEventListener('focus', this.onWindowFocusBound);
    }
    if (this.ctx) {
      try {
        void this.ctx.close().catch(() => {});
      } catch {
        // ignore
      }
      this.ctx = null;
      this.musicBus = null;
      this.sfxBus = null;
      this.noiseBuffer = null;
    }
  }

  private resolveMode(mode: MusicMode): ResolvedMusicMode {
    return mode === 'combat' ? 'crownward' : mode;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return null;
      const ctx = new Ctx();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;
      comp.connect(ctx.destination);

      const mBus = ctx.createGain();
      mBus.gain.value =
        this.userMusicMuted || this.studioMusicMuted ? 0 : 0.24 * this.userMusicVolume;
      mBus.connect(comp);

      const sBus = ctx.createGain();
      sBus.gain.value = this.userSfxMuted ? 0 : 0.72 * this.userSfxVolume;
      sBus.connect(comp);

      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = this.audioRand() * 2 - 1;
      }

      this.ctx = ctx;
      this.musicBus = mBus;
      this.sfxBus = sBus;
      this.noiseBuffer = buf;
    }

    if (this.ctx.state === 'suspended' && this.canPlayBase && !this.isAllUserMuted) {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.canPlayBase && !this.isAllUserMuted && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    if (!this.userSfxMuted) {
      if (
        this.sfxBuffers.get('jingle_upgrade') === undefined &&
        (this.rawAudioBuffers.has('sfx:jingle_upgrade') || this.bootPreloadPromise !== null)
      ) {
        void this.loadSfxSample('jingle_upgrade');
      }
      const sfxKeys = Object.keys(BUNDLED_SFX_FILES) as SfxSampleKey[];
      const allDecoded = sfxKeys.every((key) => this.sfxBuffers.get(key) !== undefined);
      if (allDecoded) {
        this.sfxPreloaded = true;
      } else {
        this.preloadBundledSfx();
      }
    }
    if (this.canPlayMusic) {
      this.startMusicForMode(this.musicMode);
    }
  }

  private async fetchRawAudio(url: string): Promise<ArrayBuffer | null> {
    if (typeof fetch !== 'function') return null;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') ?? '';
      if (contentType.includes('text/html')) return null; // SPA fallback guard
      return await res.arrayBuffer();
    } catch {
      return null;
    }
  }

  private fetchRawAudioCached(rawKey: string, url: string): Promise<ArrayBuffer | null> {
    const cached = this.rawAudioBuffers.get(rawKey);
    if (cached) return Promise.resolve(cached);
    const inflight = this.pendingRawFetches.get(rawKey);
    if (inflight) return inflight;
    const task = this.fetchRawAudio(url)
      .then((raw) => {
        if (raw && !this.disposed) {
          this.rawAudioBuffers.set(rawKey, raw);
        }
        return raw;
      })
      .finally(() => {
        this.pendingRawFetches.delete(rawKey);
      });
    this.pendingRawFetches.set(rawKey, task);
    return task;
  }

  private yieldAudioSlice(preferIdle = false): Promise<void> {
    return new Promise((resolve) => {
      if (
        preferIdle &&
        typeof window !== 'undefined' &&
        typeof window.requestIdleCallback === 'function'
      ) {
        window.requestIdleCallback(() => resolve(), { timeout: 120 });
      } else if (typeof requestAnimationFrame === 'function' && !preferIdle) {
        requestAnimationFrame(() => resolve());
      } else {
        setTimeout(resolve, preferIdle ? 32 : 16);
      }
    });
  }

  private createOfflineDecodeContext(): OfflineAudioContext | null {
    const OfflineCtx =
      typeof window !== 'undefined'
        ? window.OfflineAudioContext ||
          (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
            .webkitOfflineAudioContext
        : undefined;
    if (!OfflineCtx) return null;
    try {
      return new OfflineCtx(1, 1, 44100);
    } catch {
      return null;
    }
  }

  public preloadAudioForBoot(onProgress?: (ratio: number) => void): Promise<void> {
    if (this.bootPreloadPromise) return this.bootPreloadPromise;

    this.bootPreloadPromise = (async () => {
      if (this.disposed || typeof fetch !== 'function') {
        onProgress?.(1);
        return;
      }

      let bootSettled = false;
      const reportProgress = (ratio: number) => {
        if (!bootSettled && !this.disposed) {
          onProgress?.(ratio);
        }
      };
      const finishBoot = () => {
        if (!bootSettled) {
          bootSettled = true;
          if (!this.disposed) {
            onProgress?.(1);
          }
        }
      };

      const coreKeys = BOOT_CORE_SFX_KEYS;
      const coreWork = async () => {
        let fetchedCount = 0;
        const totalFetch = coreKeys.length;
        await Promise.all(
          coreKeys.map(async (key) => {
            const url = BUNDLED_SFX_FILES[key];
            if (url && !this.rawAudioBuffers.has(`sfx:${key}`) && !this.sfxBuffers.has(key)) {
              await this.fetchRawAudioCached(`sfx:${key}`, url);
            }
            fetchedCount++;
            reportProgress((fetchedCount / Math.max(1, totalFetch)) * 0.55);
          })
        );

        if (this.disposed || bootSettled) return;

        const offlineCtx = this.createOfflineDecodeContext();
        if (!offlineCtx) return;

        const decodeCandidates = coreKeys.filter(
          (k) => this.sfxBuffers.get(k) === undefined && this.rawAudioBuffers.has(`sfx:${k}`)
        );
        if (decodeCandidates.length === 0) return;

        let decodedCount = 0;
        let decodeFailures = 0;
        let decodeSuccesses = 0;
        for (const key of decodeCandidates) {
          if (this.disposed || bootSettled) return;
          const raw = this.rawAudioBuffers.get(`sfx:${key}`);
          if (!raw) continue;
          try {
            const decoded = await offlineCtx.decodeAudioData(raw.slice(0));
            if (!this.disposed && decoded) {
              this.sfxBuffers.set(key, decoded);
              this.rawAudioBuffers.delete(`sfx:${key}`);
              decodeSuccesses++;
            }
          } catch {
            decodeFailures++;
            // Strict browser blocked pre-gesture decode: keep in rawAudioBuffers without marking 'missing'
            if (decodeSuccesses === 0 && decodeFailures >= 2) {
              return;
            }
          }
          decodedCount++;
          reportProgress(0.55 + (decodedCount / decodeCandidates.length) * 0.45);
        }
      };

      let timeoutId: ReturnType<typeof setTimeout> | null = null;
      const timeoutPromise = new Promise<void>((resolve) => {
        timeoutId = setTimeout(() => {
          finishBoot();
          resolve();
        }, 1200);
      });

      await Promise.race([
        coreWork().then(() => {
          finishBoot();
        }),
        timeoutPromise,
      ]);
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
    })();

    return this.bootPreloadPromise;
  }

  public startPostBootIdlePreload(): Promise<void> {
    if (this.idlePreloadPromise) return this.idlePreloadPromise;
    if (this.disposed || typeof fetch !== 'function' || this.ctx !== null) {
      return Promise.resolve();
    }

    const gen = ++this.idlePreloadGeneration;
    this.idlePreloadPromise = (async () => {
      const sfxKeys = (Object.keys(BUNDLED_SFX_FILES) as SfxSampleKey[]).filter(
        (key) =>
          this.sfxBuffers.get(key) === undefined &&
          !this.rawAudioBuffers.has(`sfx:${key}`) &&
          !this.pendingSfxLoads.has(key)
      );

      let offlineCtx = this.createOfflineDecodeContext();
      let decodeFailures = 0;
      let decodeSuccesses = 0;

      for (const key of sfxKeys) {
        if (this.disposed || this.idlePreloadGeneration !== gen || this.ctx !== null) return;
        await this.yieldAudioSlice(true);
        if (this.disposed || this.idlePreloadGeneration !== gen || this.ctx !== null) return;

        if (
          this.sfxBuffers.get(key) !== undefined ||
          this.rawAudioBuffers.has(`sfx:${key}`) ||
          this.pendingSfxLoads.has(key)
        ) {
          continue;
        }
        const url = BUNDLED_SFX_FILES[key];
        if (!url) continue;

        const raw = await this.fetchRawAudioCached(`sfx:${key}`, url);
        if (!raw || this.disposed || this.idlePreloadGeneration !== gen || this.ctx !== null) {
          continue;
        }
        if (offlineCtx && this.sfxBuffers.get(key) === undefined) {
          try {
            const decoded = await offlineCtx.decodeAudioData(raw.slice(0));
            if (!this.disposed && decoded) {
              this.sfxBuffers.set(key, decoded);
              this.rawAudioBuffers.delete(`sfx:${key}`);
              decodeSuccesses++;
            }
          } catch {
            decodeFailures++;
            if (decodeSuccesses === 0 && decodeFailures >= 2) {
              offlineCtx = null;
            }
          }
        }
      }

      const castleUrl = BUNDLED_MUSIC_FILES.castle;
      if (
        castleUrl &&
        !this.disposed &&
        this.idlePreloadGeneration === gen &&
        this.ctx === null &&
        !this.musicBuffers.has('castle') &&
        !this.rawAudioBuffers.has('music:castle') &&
        !this.pendingMusicLoads.has('castle')
      ) {
        await this.yieldAudioSlice(true);
        if (this.disposed || this.idlePreloadGeneration !== gen || this.ctx !== null) return;
        const rawMusic = await this.fetchRawAudioCached('music:castle', castleUrl);
        if (
          rawMusic &&
          offlineCtx &&
          !this.disposed &&
          this.idlePreloadGeneration === gen &&
          this.ctx === null &&
          !this.musicBuffers.has('castle')
        ) {
          try {
            const decodedMusic = await offlineCtx.decodeAudioData(rawMusic.slice(0));
            if (!this.disposed && decodedMusic) {
              const entry = this.prepareSeamlessMusicEntry(decodedMusic, 'castle');
              this.musicBuffers.set('castle', entry);
              this.rawAudioBuffers.delete('music:castle');
            }
          } catch {
            // Keep bytes in rawAudioBuffers for post-gesture unlock
          }
        }
      }
    })().finally(() => {
      if (this.idlePreloadGeneration === gen) {
        this.idlePreloadPromise = null;
      }
    });

    return this.idlePreloadPromise;
  }

  private preloadBundledSfx(): void {
    if (this.sfxPreloaded || this.disposed || this.userSfxMuted) return;
    if (!this.ctx && !this.ensureContext()) return;
    const remaining = (Object.keys(BUNDLED_SFX_FILES) as SfxSampleKey[]).filter(
      (key) => this.sfxBuffers.get(key) === undefined
    );
    if (remaining.length === 0) {
      this.sfxPreloaded = true;
      return;
    }

    this.sfxPreloaded = true;
    const gen = ++this.sfxPreloadGeneration;

    // Immediately decode only UI feedback SFX from RAM so first clicks are crisp with 0 decode storm
    const uiPriorityKeys: readonly SfxSampleKey[] = ['ui_click', 'scroll_open', 'ui_deny'];
    const uiPrioritySet = new Set<SfxSampleKey>(uiPriorityKeys);
    for (const uiKey of uiPriorityKeys) {
      if (this.sfxBuffers.get(uiKey) === undefined && !this.pendingSfxLoads.has(uiKey)) {
        void this.loadSfxSample(uiKey);
      }
    }

    const queue = remaining.filter((key) => !uiPrioritySet.has(key));
    if (queue.length === 0) return;

    void (async () => {
      for (let i = 0; i < queue.length; i += SoundEngine.SFX_PRELOAD_CONCURRENCY) {
        if (this.disposed || this.userSfxMuted || this.sfxPreloadGeneration !== gen) {
          if (this.sfxPreloadGeneration === gen) {
            this.sfxPreloaded = false;
          }
          return;
        }
        await this.yieldAudioSlice(true);
        if (this.disposed || this.userSfxMuted || this.sfxPreloadGeneration !== gen) {
          if (this.sfxPreloadGeneration === gen) {
            this.sfxPreloaded = false;
          }
          return;
        }
        const key = queue[i];
        if (this.sfxBuffers.get(key) === undefined) {
          await this.loadSfxSample(key);
        }
      }
    })();
  }

  private clampVolume(v: number): number {
    if (typeof v !== 'number' || !Number.isFinite(v)) return 1.0;
    return Math.max(0, Math.min(1, v));
  }

  public setYtAudioEnabled(enabled: boolean): void {
    this.ytEnabled = enabled;
    if (!enabled) {
      this.stopSynthMusicLoop();
      this.stopSampleMusic();
      this.clearPendingTimers();
    }
    this.syncContextState();
    if (
      enabled &&
      this.canPlayMusic &&
      this.ctx &&
      this.musicTimer === null &&
      this.activeMusicSrc === null
    ) {
      this.startMusicForMode(this.musicMode);
    }
  }

  public setUserMusicVolume(v: number): void {
    const clamped = this.clampVolume(v);
    this.userMusicVolume = clamped;
    if (clamped > 0.001) {
      this.lastNonZeroMusicVolume = clamped;
    }
    this.userMusicMuted = clamped <= 0.001;
    if (this.musicBus) {
      this.musicBus.gain.value =
        this.userMusicMuted || this.studioMusicMuted ? 0 : 0.24 * this.userMusicVolume;
    }
    if (!this.canPlayMusic) {
      this.stopSynthMusicLoop();
      this.stopSampleMusic();
    }
    this.syncContextState();
    if (
      this.ctx &&
      this.canPlayMusic &&
      this.musicTimer === null &&
      this.activeMusicSrc === null
    ) {
      this.startMusicForMode(this.musicMode);
    }
  }

  public getUserMusicVolume(): number {
    return this.userMusicVolume;
  }

  public setUserSfxVolume(v: number): void {
    const clamped = this.clampVolume(v);
    this.userSfxVolume = clamped;
    if (clamped > 0.001) {
      this.lastNonZeroSfxVolume = clamped;
    }
    const muted = clamped <= 0.001;
    this.userSfxMuted = muted;
    if (this.sfxBus) {
      this.sfxBus.gain.value = muted ? 0 : 0.72 * this.userSfxVolume;
    }
    if (muted) {
      this.sfxPreloadGeneration++;
      const hasUnloaded = (Object.keys(BUNDLED_SFX_FILES) as SfxSampleKey[]).some(
        (key) => this.sfxBuffers.get(key) === undefined
      );
      if (hasUnloaded) {
        this.sfxPreloaded = false;
      }
      this.clearPendingTimers();
    }
    this.syncContextState();
    if (!muted && this.canPlayBase && this.ctx && !this.sfxPreloaded) {
      this.preloadBundledSfx();
    }
  }

  public getUserSfxVolume(): number {
    return this.userSfxVolume;
  }

  public setUserMusicMuted(muted: boolean): void {
    this.userMusicMuted = muted;
    if (muted) {
      this.userMusicVolume = 0;
    } else {
      this.userMusicVolume =
        this.lastNonZeroMusicVolume > 0.001 ? this.lastNonZeroMusicVolume : 0.8;
    }
    if (this.musicBus) {
      this.musicBus.gain.value =
        this.userMusicMuted || this.studioMusicMuted ? 0 : 0.24 * this.userMusicVolume;
    }
    if (!this.canPlayMusic) {
      this.stopSynthMusicLoop();
      this.stopSampleMusic();
    }
    this.syncContextState();
    if (
      this.ctx &&
      this.canPlayMusic &&
      this.musicTimer === null &&
      this.activeMusicSrc === null
    ) {
      this.startMusicForMode(this.musicMode);
    }
  }

  public isUserMusicMuted(): boolean {
    return this.userMusicMuted;
  }

  public setUserSfxMuted(muted: boolean): void {
    this.userSfxMuted = muted;
    if (muted) {
      this.userSfxVolume = 0;
    } else {
      this.userSfxVolume =
        this.lastNonZeroSfxVolume > 0.001 ? this.lastNonZeroSfxVolume : 0.8;
    }
    if (this.sfxBus) {
      this.sfxBus.gain.value = this.userSfxMuted ? 0 : 0.72 * this.userSfxVolume;
    }
    if (muted) {
      this.sfxPreloadGeneration++;
      const hasUnloaded = (Object.keys(BUNDLED_SFX_FILES) as SfxSampleKey[]).some(
        (key) => this.sfxBuffers.get(key) === undefined
      );
      if (hasUnloaded) {
        this.sfxPreloaded = false;
      }
      this.clearPendingTimers();
    }
    this.syncContextState();
    if (!muted && this.canPlayBase && this.ctx && !this.sfxPreloaded) {
      this.preloadBundledSfx();
    }
  }

  public isUserSfxMuted(): boolean {
    return this.userSfxMuted;
  }

  public setUserMuted(muted: boolean): void {
    this.userMusicMuted = muted;
    this.userSfxMuted = muted;
    if (muted) {
      this.userMusicVolume = 0;
      this.userSfxVolume = 0;
    } else {
      this.userMusicVolume =
        this.lastNonZeroMusicVolume > 0.001 ? this.lastNonZeroMusicVolume : 0.8;
      this.userSfxVolume =
        this.lastNonZeroSfxVolume > 0.001 ? this.lastNonZeroSfxVolume : 0.8;
    }
    if (this.musicBus) {
      this.musicBus.gain.value =
        this.userMusicMuted || this.studioMusicMuted ? 0 : 0.24 * this.userMusicVolume;
    }
    if (this.sfxBus) {
      this.sfxBus.gain.value = this.userSfxMuted ? 0 : 0.72 * this.userSfxVolume;
    }
    if (muted) {
      this.sfxPreloadGeneration++;
      const hasUnloaded = (Object.keys(BUNDLED_SFX_FILES) as SfxSampleKey[]).some(
        (key) => this.sfxBuffers.get(key) === undefined
      );
      if (hasUnloaded) {
        this.sfxPreloaded = false;
      }
      this.stopSynthMusicLoop();
      this.stopSampleMusic();
      this.clearPendingTimers();
    }
    this.syncContextState();
    if (!muted && this.canPlayBase && this.ctx) {
      if (!this.sfxPreloaded) {
        this.preloadBundledSfx();
      }
      if (this.canPlayMusic && this.musicTimer === null && this.activeMusicSrc === null) {
        this.startMusicForMode(this.musicMode);
      }
    }
  }

  public isUserMuted(): boolean {
    return this.userMusicMuted && this.userSfxMuted;
  }

  public isMusicMuted(): boolean {
    return this.userMusicMuted || this.studioMusicMuted;
  }

  public setMusicMuted(muted: boolean): void {
    this.studioMusicMuted = muted;
    if (this.musicBus) {
      this.musicBus.gain.value =
        this.userMusicMuted || this.studioMusicMuted ? 0 : 0.24 * this.userMusicVolume;
    }
    if (!this.canPlayMusic) {
      this.stopSynthMusicLoop();
      this.stopSampleMusic();
    } else if (this.ctx) {
      this.startMusicForMode(this.musicMode);
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.stopSynthMusicLoop();
      this.stopSampleMusic();
      this.clearPendingTimers();
    }
    this.syncContextState();
    if (
      !paused &&
      this.canPlayMusic &&
      this.ctx &&
      this.musicTimer === null &&
      this.activeMusicSrc === null
    ) {
      this.startMusicForMode(this.musicMode);
    }
  }

  public getMusicMode(): ResolvedMusicMode {
    return this.musicMode;
  }

  public setMusicMode(mode: MusicMode): void {
    const resolved = this.resolveMode(mode);
    if (this.musicMode === resolved && (this.musicTimer !== null || this.activeMusicSrc !== null)) {
      return;
    }
    this.musicMode = resolved;
    this.musicStep = 0;
    if (this.ctx && this.canPlayMusic) {
      this.startMusicForMode(resolved);
    }
  }

  private syncContextState(): void {
    if (!this.ctx) return;
    if (!this.canPlayBase || this.isAllUserMuted) {
      if (this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
    } else if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private async tryLoadBuffer(url: string, rawKey?: string): Promise<AudioBuffer | null> {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    try {
      if (rawKey) {
        const cachedRaw =
          this.rawAudioBuffers.get(rawKey) ??
          (this.pendingRawFetches.has(rawKey)
            ? await this.fetchRawAudioCached(rawKey, url)
            : undefined);
        if (cachedRaw) {
          try {
            const decoded = await ctx.decodeAudioData(cachedRaw.slice(0));
            this.rawAudioBuffers.delete(rawKey);
            return decoded;
          } catch {
            // Fall through to fresh fetch if cached raw failed
          }
        }
      }
      const raw = await this.fetchRawAudio(url);
      if (!raw) return null;
      return await ctx.decodeAudioData(raw);
    } catch {
      return null;
    }
  }

  private isStudioContext(): boolean {
    if (typeof window === 'undefined' || typeof window.location?.pathname !== 'string') {
      return false;
    }
    const normalizedPath = window.location.pathname.replace(/\/+$/, '');
    if (normalizedPath.endsWith('/studio')) {
      return true;
    }
    if (typeof window.location.search === 'string' && window.location.search.length > 0) {
      return new URLSearchParams(window.location.search).has('studio');
    }
    return false;
  }

  private evictOtherMusicBuffers(keepMode: ResolvedMusicMode): void {
    for (const [key, value] of this.musicBuffers.entries()) {
      if (key !== keepMode && value !== 'missing') {
        this.musicBuffers.delete(key);
      }
    }
  }

  /**
   * Zero-copy in-place music preparation:
   * - 64-sample strided silence scan for leading/trailing MP3 padding
   * - When `mode` matches `MUSIC_LOOP_POINTS` and bounds fit inside [start, end], leaves
   *   [start, loopEnd - fadeLen) untouched and applies a raised-cosine constant-RMS
   *   crossfade into [loopEnd - fadeLen, loopEnd) for sample-exact hardware loop wrap.
   * - Otherwise falls back to equal-power crossfade on [start, start + fadeLen).
   * - 16-sample strided RMS & peak leveling applied via the music GainNode
   */
  private prepareSeamlessMusicEntry(
    raw: AudioBuffer,
    mode?: ResolvedMusicMode
  ): PreparedMusicEntry {
    const chCount = raw.numberOfChannels;
    const totalLen = raw.length;
    const sr = raw.sampleRate;
    if (chCount <= 0 || totalLen < sr * 6) {
      return { buffer: raw, loopStart: 0, loopEnd: raw.duration, gain: 1.0 };
    }

    const threshold = 0.008;
    const SCAN_STRIDE = 64;
    let start = 0;
    let foundStart = false;
    outerStart: for (let i = 0; i < totalLen; i += SCAN_STRIDE) {
      for (let c = 0; c < chCount; c++) {
        if (Math.abs(raw.getChannelData(c)[i]) >= threshold) {
          start = i;
          foundStart = true;
          break outerStart;
        }
      }
    }
    if (!foundStart) {
      return { buffer: raw, loopStart: 0, loopEnd: raw.duration, gain: 1.0 };
    }

    let end = totalLen;
    outerEnd: for (let i = totalLen - 1; i > start; i -= SCAN_STRIDE) {
      for (let c = 0; c < chCount; c++) {
        if (Math.abs(raw.getChannelData(c)[i]) >= threshold) {
          end = Math.min(totalLen, i + 1);
          break outerEnd;
        }
      }
    }

    const trimmedLen = end - start;
    if (trimmedLen < sr * 6) {
      return { buffer: raw, loopStart: 0, loopEnd: raw.duration, gain: 1.0 };
    }

    const loopCfg = mode ? MUSIC_LOOP_POINTS[mode] : undefined;
    if (loopCfg) {
      const fadeLen = Math.max(1, Math.floor(sr * loopCfg.fadeSec));
      const loopStartIdx = start + Math.round(sr * loopCfg.startOffsetSec);
      const loopEndIdx = start + Math.round(sr * loopCfg.endOffsetSec);
      if (
        loopStartIdx >= start + fadeLen &&
        loopEndIdx <= end &&
        loopEndIdx - loopStartIdx >= sr * 10
      ) {
        let dot = 0;
        let sqA = 0;
        let sqB = 0;
        const CORR_STEP = 8;
        for (let c = 0; c < chCount; c++) {
          const data = raw.getChannelData(c);
          for (let i = 0; i < fadeLen; i += CORR_STEP) {
            const a = data[loopStartIdx - fadeLen + i];
            const b = data[loopEndIdx - fadeLen + i];
            dot += a * b;
            sqA += a * a;
            sqB += b * b;
          }
        }
        const denom = Math.sqrt(sqA * sqB);
        const rawCorr = denom > 1e-9 ? dot / denom : 0;
        const corr = Math.max(0, Math.min(0.95, rawCorr));

        for (let c = 0; c < chCount; c++) {
          const data = raw.getChannelData(c);
          for (let i = 0; i < fadeLen; i++) {
            const t = (i + 1) / (fadeLen + 1);
            const u = 0.5 * (1 - Math.cos(t * Math.PI));
            const wOut = 1 - u;
            const wIn = u;
            const norm =
              1 / Math.sqrt(Math.max(1e-6, wOut * wOut + wIn * wIn + 2 * wOut * wIn * corr));
            data[loopEndIdx - fadeLen + i] =
              (data[loopEndIdx - fadeLen + i] * wOut + data[loopStartIdx - fadeLen + i] * wIn) *
              norm;
          }
        }

        const RMS_STEP = 16;
        let sumSq = 0;
        let peak = 0;
        let sampleCount = 0;
        for (let c = 0; c < chCount; c++) {
          const data = raw.getChannelData(c);
          for (let i = start; i < loopEndIdx; i += RMS_STEP) {
            const sample = data[i];
            sumSq += sample * sample;
            const a = Math.abs(sample);
            if (a > peak) peak = a;
            sampleCount++;
          }
        }

        const rms = Math.sqrt(sumSq / Math.max(1, sampleCount));
        let gain = 1.0;
        if (rms >= 1e-5) {
          const targetRms = 0.17;
          gain = Math.max(0.55, Math.min(1.85, targetRms / rms));
          if (peak * gain > 0.94) {
            gain = 0.94 / peak;
          }
        }

        return {
          buffer: raw,
          introStart: start / sr,
          loopStart: loopStartIdx / sr,
          loopEnd: loopEndIdx / sr,
          gain,
        };
      }
    }

    const fadeLen = Math.max(1, Math.min(Math.floor(sr * 2.0), Math.floor(trimmedLen * 0.08)));
    const outLen = trimmedLen - fadeLen;
    const halfPi = Math.PI * 0.5;

    for (let c = 0; c < chCount; c++) {
      const data = raw.getChannelData(c);
      for (let i = 0; i < fadeLen; i++) {
        const t = i / fadeLen;
        data[start + i] =
          data[start + i] * Math.sin(t * halfPi) +
          data[start + outLen + i] * Math.cos(t * halfPi);
      }
    }

    const RMS_STEP = 16;
    let sumSq = 0;
    let peak = 0;
    let sampleCount = 0;
    for (let c = 0; c < chCount; c++) {
      const data = raw.getChannelData(c);
      for (let i = start; i < start + outLen; i += RMS_STEP) {
        const sample = data[i];
        sumSq += sample * sample;
        const a = Math.abs(sample);
        if (a > peak) peak = a;
        sampleCount++;
      }
    }

    const rms = Math.sqrt(sumSq / Math.max(1, sampleCount));
    let gain = 1.0;
    if (rms >= 1e-5) {
      const targetRms = 0.17;
      gain = Math.max(0.55, Math.min(1.85, targetRms / rms));
      if (peak * gain > 0.94) {
        gain = 0.94 / peak;
      }
    }

    return {
      buffer: raw,
      introStart: start / sr,
      loopStart: start / sr,
      loopEnd: (start + outLen) / sr,
      gain,
    };
  }

  private loadMusicSample(mode: ResolvedMusicMode): Promise<PreparedMusicEntry | null> {
    const cached = this.musicBuffers.get(mode);
    if (cached && cached !== 'missing') return Promise.resolve(cached);
    if (cached === 'missing') return Promise.resolve(null);

    if (mode === 'crownward') {
      const castleEntry = this.musicBuffers.get('castle');
      if (castleEntry && castleEntry !== 'missing') {
        if (!this.isStudioContext()) {
          this.evictOtherMusicBuffers('crownward');
        }
        this.musicBuffers.set('crownward', castleEntry);
        return Promise.resolve(castleEntry);
      }
    }

    const bundledUrl = BUNDLED_MUSIC_FILES[mode];
    if (!bundledUrl) {
      this.musicBuffers.set(mode, 'missing');
      return Promise.resolve(null);
    }

    if (!this.ctx && !this.ensureContext()) {
      return Promise.resolve(null);
    }

    const existing = this.pendingMusicLoads.get(mode);
    if (existing) return existing;

    const rawKey =
      mode === 'crownward' &&
      !this.rawAudioBuffers.has('music:crownward') &&
      this.rawAudioBuffers.has('music:castle')
        ? 'music:castle'
        : `music:${mode}`;

    const task = this.tryLoadBuffer(bundledUrl, rawKey)
      .then((buf) => {
        if (!buf) {
          this.musicBuffers.set(mode, 'missing');
          return null;
        }
        if (!this.isStudioContext() && this.musicMode !== mode) {
          return null;
        }
        const entry = this.prepareSeamlessMusicEntry(buf, mode);
        if (!this.isStudioContext()) {
          this.evictOtherMusicBuffers(mode);
        }
        this.musicBuffers.set(mode, entry);
        return entry;
      })
      .finally(() => {
        this.pendingMusicLoads.delete(mode);
      });

    this.pendingMusicLoads.set(mode, task);
    return task;
  }

  private loadSfxSample(key: SfxSampleKey): Promise<AudioBuffer | null> {
    const cached = this.sfxBuffers.get(key);
    if (cached && cached !== 'missing') return Promise.resolve(cached);
    if (cached === 'missing') return Promise.resolve(null);

    const bundledUrl = BUNDLED_SFX_FILES[key];
    if (!bundledUrl) {
      this.sfxBuffers.set(key, 'missing');
      return Promise.resolve(null);
    }

    if (!this.ctx && !this.ensureContext()) {
      return Promise.resolve(null);
    }

    const existing = this.pendingSfxLoads.get(key);
    if (existing) return existing;

    const task = this.tryLoadBuffer(bundledUrl, `sfx:${key}`)
      .then((buf) => {
        this.sfxBuffers.set(key, buf ?? 'missing');
        return buf;
      })
      .finally(() => {
        this.pendingSfxLoads.delete(key);
      });

    this.pendingSfxLoads.set(key, task);
    return task;
  }

  private startMusicForMode(mode: ResolvedMusicMode): void {
    if (!this.canPlayMusic) {
      this.stopSynthMusicLoop();
      this.stopSampleMusic();
      return;
    }
    const cached = this.musicBuffers.get(mode);
    if (cached && cached !== 'missing') {
      this.stopSynthMusicLoop();
      this.crossfadeToMusicBuffer(mode, cached);
      return;
    }

    // Start procedural fallback immediately so music never stalls
    this.stopSampleMusic();
    this.restartMusicLoop();

    if (cached === undefined) {
      void this.loadMusicSample(mode).then((entry) => {
        if (!entry) return;
        if (this.musicMode === mode && this.canPlayMusic) {
          this.stopSynthMusicLoop();
          this.crossfadeToMusicBuffer(mode, entry);
        }
      });
    }
  }

  private crossfadeToMusicBuffer(mode: ResolvedMusicMode, entry: PreparedMusicEntry): void {
    if (!this.ctx || !this.musicBus || !this.canPlayMusic) return;
    if (!this.isStudioContext() && this.musicMode !== mode) return;
    if (!this.isStudioContext()) {
      this.evictOtherMusicBuffers(mode);
    }
    if (this.activeMusicKey === mode && this.activeMusicSrc) return;
    const now = this.ctx.currentTime;

    if (this.activeMusicSrc && this.activeMusicGain) {
      const oldSrc = this.activeMusicSrc;
      const oldGain = this.activeMusicGain;
      oldGain.gain.cancelScheduledValues(now);
      oldGain.gain.setValueAtTime(oldGain.gain.value, now);
      oldGain.gain.linearRampToValueAtTime(0.0001, now + 0.8);
      window.setTimeout(() => {
        try {
          oldSrc.stop();
          oldSrc.disconnect();
        } catch {
          // ignore
        }
      }, 860);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = entry.buffer;
    src.loop = true;
    src.loopStart = entry.loopStart;
    src.loopEnd = entry.loopEnd;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(entry.gain, now + 0.8);
    src.connect(g);
    g.connect(this.musicBus);
    const startOffset = Math.max(
      0,
      Math.min(entry.buffer.duration - 0.01, entry.introStart ?? entry.loopStart)
    );
    src.start(now, startOffset);

    this.activeMusicSrc = src;
    this.activeMusicGain = g;
    this.activeMusicKey = mode;
  }

  private stopSampleMusic(): void {
    if (!this.activeMusicSrc) return;
    try {
      this.activeMusicSrc.stop();
      this.activeMusicSrc.disconnect();
    } catch {
      // ignore
    }
    this.activeMusicSrc = null;
    this.activeMusicGain = null;
    this.activeMusicKey = null;
  }

  private stopSynthMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private restartMusicLoop(): void {
    if (typeof window === 'undefined') return;
    this.stopSynthMusicLoop();
    const stepMs = MUSIC_STEP_MS[this.musicMode] ?? 240;
    this.musicTimer = window.setInterval(() => {
      if (!this.canPlayMusic || !this.ctx || this.ctx.state !== 'running') return;
      this.tickMusic();
    }, stepMs);
  }

  private tickMusic(): void {
    if (!this.canPlayMusic) return;
    const step = this.musicStep % 16;
    this.musicStep++;

    switch (this.musicMode) {
      case 'castle': {
        const bass = [146.83, 0, 0, 0, 130.81, 0, 0, 0, 116.54, 0, 0, 0, 130.81, 0, 146.83, 0];
        const lute = [
          293.66, 440.0, 349.23, 440.0, 261.63, 392.0, 329.63, 392.0,
          233.08, 349.23, 293.66, 349.23, 261.63, 392.0, 440.0, 329.63,
        ];
        const flute = [
          587.33, 0, 659.25, 587.33, 523.25, 0, 440.0, 0,
          466.16, 0, 523.25, 587.33, 523.25, 0, 440.0, 0,
        ];
        if (bass[step] > 0) this.busTone(this.musicBus, bass[step], 'sine', 0.48, 0.26, 0.015);
        this.busTone(this.musicBus, lute[step], 'triangle', 0.28, 0.15, 0.006);
        if (flute[step] > 0) this.busTone(this.musicBus, flute[step], 'sine', 0.42, 0.13, 0.04);
        break;
      }
      case 'crownward': {
        // Heroic D Dorian brass march
        const bass = [146.83, 0, 146.83, 0, 130.81, 0, 130.81, 0, 116.54, 0, 116.54, 0, 130.81, 146.83, 164.81, 0];
        const melody = [587.33, 0, 698.46, 659.25, 587.33, 523.25, 440.0, 0, 466.16, 0, 587.33, 523.25, 440.0, 523.25, 587.33, 0];
        const chord = [293.66, 0, 0, 0, 261.63, 0, 0, 0, 233.08, 0, 0, 0, 261.63, 0, 329.63, 0];
        if (step % 4 === 0 || step === 10) this.busTone(this.musicBus, 105, 'sine', 0.14, 0.34, 0.003, 46);
        if (step % 4 === 2) this.playNoiseBurst(this.musicBus, 0.08, 0.12, 1800, 'highpass');
        if (bass[step] > 0) this.busTone(this.musicBus, bass[step], 'sawtooth', 0.18, 0.11, 0.005);
        if (chord[step] > 0) this.busTone(this.musicBus, chord[step], 'triangle', 0.25, 0.14, 0.008);
        if (melody[step] > 0) this.busTone(this.musicBus, melody[step], 'triangle', 0.22, 0.2, 0.01);
        break;
      }
      case 'orcs': {
        // Punchy tribal Phrygian war drums + low horn chant
        const kick = step === 0 || step === 3 || step === 6 || step === 8 || step === 11 || step === 14;
        const tom = step === 2 || step === 7 || step === 10 || step === 15;
        const chant = [110, 0, 0, 116.54, 0, 0, 110, 0, 98, 0, 0, 110, 0, 116.54, 130.81, 0];
        if (kick) this.busTone(this.musicBus, 92, 'sine', 0.16, 0.38, 0.002, 38);
        if (tom) this.busTone(this.musicBus, 148, 'triangle', 0.12, 0.24, 0.002, 76);
        if (step % 4 === 2) this.playNoiseBurst(this.musicBus, 0.06, 0.11, 1300, 'bandpass');
        if (chant[step] > 0) {
          this.busTone(this.musicBus, chant[step], 'sawtooth', 0.22, 0.13, 0.008);
          this.busTone(this.musicBus, chant[step] * 1.5, 'triangle', 0.18, 0.09, 0.01);
        }
        break;
      }
      case 'sylvan': {
        // Breezy Celtic G major / Dorian harp & woodwind
        const harp = [
          392.0, 493.88, 587.33, 783.99, 329.63, 493.88, 659.25, 493.88,
          293.66, 440.0, 587.33, 739.99, 329.63, 493.88, 587.33, 493.88,
        ];
        const flute = [783.99, 0, 0, 739.99, 659.25, 0, 587.33, 0, 587.33, 0, 659.25, 739.99, 783.99, 0, 0, 0];
        if (step % 4 === 0) this.busTone(this.musicBus, 196.0, 'sine', 0.42, 0.2, 0.015);
        this.busTone(this.musicBus, harp[step], 'triangle', 0.22, 0.13, 0.005);
        if (flute[step] > 0) this.busTone(this.musicBus, flute[step], 'sine', 0.34, 0.14, 0.03);
        if (step === 6 || step === 14) this.playNoiseBurst(this.musicBus, 0.05, 0.06, 4200, 'highpass');
        break;
      }
      case 'solar': {
        // Proud Mediterranean frame-drum & sun-horn pulse (E harmonic/Phrygian dominant)
        const bass = [164.81, 0, 164.81, 0, 174.61, 0, 164.81, 0, 146.83, 0, 146.83, 0, 130.81, 0, 146.83, 164.81];
        const horn = [659.25, 0, 698.46, 0, 830.61, 0, 698.46, 659.25, 587.33, 0, 659.25, 0, 523.25, 0, 587.33, 0];
        if (step % 4 === 0 || step === 12) this.busTone(this.musicBus, 118, 'sine', 0.15, 0.32, 0.003, 52);
        if (step === 2 || step === 6 || step === 10 || step === 14 || step === 15) {
          this.playNoiseBurst(this.musicBus, 0.06, 0.11, 2200, 'highpass');
        }
        if (bass[step] > 0) this.busTone(this.musicBus, bass[step], 'triangle', 0.2, 0.17, 0.005);
        if (horn[step] > 0) this.busTone(this.musicBus, horn[step], 'sawtooth', 0.22, 0.11, 0.015);
        break;
      }
      case 'pyre': {
        // Mischievous arcane pizzicato + ember chimes (C minor)
        const pizz = [
          261.63, 311.13, 392.0, 311.13, 246.94, 293.66, 392.0, 293.66,
          207.65, 261.63, 311.13, 261.63, 196.0, 246.94, 293.66, 392.0,
        ];
        const chime = [1046.5, 0, 0, 932.33, 0, 0, 783.99, 0, 622.25, 0, 783.99, 0, 932.33, 0, 1046.5, 0];
        if (step % 4 === 0) this.busTone(this.musicBus, 130.81, 'sine', 0.18, 0.24, 0.004, 65);
        if (step % 2 === 1) this.playNoiseBurst(this.musicBus, 0.04, 0.05, 3600, 'highpass');
        this.busTone(this.musicBus, pizz[step], 'square', 0.09, 0.055, 0.003);
        if (chime[step] > 0) this.busTone(this.musicBus, chime[step], 'sine', 0.24, 0.1, 0.006);
        break;
      }
    }
  }

  private playSampleOrFallback(
    key: SfxSampleKey,
    volume: number,
    fallback: () => void,
    optsOrJitter: number | SamplePlayOpts = 0.09
  ): void {
    if (!this.canPlaySfx || !this.ctx) return;
    const opts: SamplePlayOpts =
      typeof optsOrJitter === 'number' ? { jitterPct: optsOrJitter } : optsOrJitter;
    const priority: SfxPriority = opts.priority ?? 'combat';
    const baseRate = opts.rate ?? 1;
    const jitterPct = opts.jitterPct ?? 0.09;
    const delayMs = opts.delayMs ?? 0;

    if (priority === 'combat' && this.activeCombatVoices >= SoundEngine.MAX_COMBAT_VOICES) {
      return;
    }

    const cached = this.sfxBuffers.get(key);
    if (cached && cached !== 'missing') {
      const ctx = this.ensureContext();
      if (!ctx || !this.sfxBus || ctx.state !== 'running') return;
      const src = ctx.createBufferSource();
      src.buffer = cached;
      src.playbackRate.value = Math.max(0.25, baseRate * (1 + (this.audioRand() * 2 - 1) * jitterPct));
      const gain = ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(this.sfxBus);

      let released = false;
      const isCombat = priority === 'combat';
      if (isCombat) this.activeCombatVoices++;
      src.onended = () => {
        if (isCombat && !released) {
          released = true;
          this.activeCombatVoices = Math.max(0, this.activeCombatVoices - 1);
        }
        try {
          src.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      };

      const startAt = ctx.currentTime + Math.max(0, delayMs) / 1000;
      src.start(startAt);
      return;
    }

    if (delayMs > 0) {
      this.schedule(delayMs, fallback);
    } else {
      fallback();
    }

    if (cached === undefined) {
      void this.loadSfxSample(key);
    }
  }

  public previewSfxSample(key: SfxSampleKey, volume = 0.78): void {
    this.playSampleOrFallback(
      key,
      volume,
      () => this.busTone(this.sfxBus, 520, 'triangle', 0.08, 0.14, 0.002, 720),
      { jitterPct: 0.02, priority: 'ui' }
    );
  }

  private busTone(
    bus: GainNode | null,
    freq: number,
    type: OscillatorType,
    duration: number,
    volume: number,
    attack = 0.004,
    endFreq?: number
  ): void {
    const allowed = bus === this.musicBus ? this.canPlayMusic : this.canPlaySfx;
    if (!allowed || !bus) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoiseBurst(
    bus: GainNode | null,
    duration: number,
    volume: number,
    filterFreq: number,
    filterType: BiquadFilterType = 'bandpass'
  ): void {
    const allowed = bus === this.musicBus ? this.canPlayMusic : this.canPlaySfx;
    if (!allowed || !bus || !this.noiseBuffer) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  // --- Debug / Studio Preview Catalog ---

  public getAudioDebugCatalog(): AudioDebugEntry[] {
    const music: AudioDebugEntry[] = ALL_MUSIC_MODES.map((m) => {
      const buf = this.musicBuffers.get(m);
      return {
        key: m,
        label: MUSIC_LABELS[m],
        kind: 'music',
        dropInPath: BUNDLED_MUSIC_FILES[m] ?? `./audio/music_${m}.mp3`,
        loadedSample: Boolean(buf && buf !== 'missing'),
      };
    });
    return [
      ...music,
      ...SFX_CATALOG.map(([key, label]) => {
        const buf = this.sfxBuffers.get(key);
        return {
          key,
          label,
          kind: 'sfx' as const,
          dropInPath: BUNDLED_SFX_FILES[key] ?? `./audio/sfx_${key}.wav`,
          loadedSample: Boolean(buf && buf !== 'missing'),
        };
      }),
    ];
  }

  public probeAudioSamples(): Promise<AudioDebugEntry[]> {
    if (this.probePromise) return this.probePromise;
    const tasks: Array<Promise<unknown>> = [
      ...ALL_MUSIC_MODES.map((mode) => this.loadMusicSample(mode)),
      ...(Object.keys(BUNDLED_SFX_FILES) as SfxSampleKey[]).map((key) =>
        this.loadSfxSample(key)
      ),
    ];
    this.probePromise = Promise.all(tasks)
      .then(() => this.getAudioDebugCatalog())
      .finally(() => {
        this.probePromise = null;
      });
    return this.probePromise;
  }

  // --- UI, Hand & Card Interaction SFX ---

  public playUiTap(kind: UiTapKind = 'click'): void {
    if (!this.allowFamily('ui_tap', 35)) return;
    const rateMap: Record<UiTapKind, number> = {
      click: 1.0,
      tab: 1.12,
      modal_open: 1.06,
      modal_close: 0.88,
      deck_add: 1.18,
      deck_remove: 0.9,
    };
    const volMap: Record<UiTapKind, number> = {
      click: 0.44,
      tab: 0.38,
      modal_open: 0.48,
      modal_close: 0.4,
      deck_add: 0.5,
      deck_remove: 0.42,
    };
    this.playSampleOrFallback(
      'ui_click',
      volMap[kind],
      () =>
        this.busTone(
          this.sfxBus,
          560 * rateMap[kind],
          'triangle',
          0.055,
          0.14,
          0.002,
          740 * rateMap[kind]
        ),
      { rate: rateMap[kind], jitterPct: 0.03, priority: 'ui' }
    );
  }

  public playClick(): void {
    this.playUiTap('click');
  }

  public playCritterPoke(kind: 'sheep' | 'chicken' | 'villager' | 'villager_female'): void {
    if (!this.canPlaySfx || !this.allowFamily(`critter_${kind}`, 90)) return;
    const keyMap: Record<'sheep' | 'chicken' | 'villager' | 'villager_female', SfxSampleKey> = {
      sheep: 'sheep_baa',
      chicken: 'chicken_cluck',
      villager: 'villager_poke',
      villager_female: 'villager_poke_f',
    };
    this.playSampleOrFallback(
      keyMap[kind],
      0.66,
      () => {
        if (kind === 'sheep') {
          this.busTone(this.sfxBus, 330, 'sawtooth', 0.14, 0.11, 0.006, 290);
          this.schedule(85, () => this.busTone(this.sfxBus, 310, 'sawtooth', 0.12, 0.09, 0.004, 270));
        } else if (kind === 'chicken') {
          this.busTone(this.sfxBus, 780, 'triangle', 0.055, 0.13, 0.002, 1080);
          this.schedule(65, () => this.busTone(this.sfxBus, 840, 'triangle', 0.065, 0.12, 0.002, 620));
        } else if (kind === 'villager_female') {
          this.busTone(this.sfxBus, 680, 'sine', 0.075, 0.13, 0.003, 960);
        } else {
          this.busTone(this.sfxBus, 520, 'sine', 0.075, 0.13, 0.003, 740);
        }
      },
      { rate: 1.0, jitterPct: 0.07, priority: 'ui' }
    );
  }

  public playCardPickup(): void {
    if (!this.allowFamily('card_pickup', 55)) return;
    this.playSampleOrFallback(
      'summon_cloth',
      0.36,
      () => this.busTone(this.sfxBus, 420, 'triangle', 0.06, 0.1, 0.002, 620),
      { rate: 1.16, jitterPct: 0.05, priority: 'ui' }
    );
  }

  public playCardCancel(): void {
    if (!this.allowFamily('card_cancel', 55)) return;
    this.playSampleOrFallback(
      'summon_cloth',
      0.26,
      () => this.busTone(this.sfxBus, 380, 'triangle', 0.06, 0.08, 0.002, 260),
      { rate: 0.84, jitterPct: 0.04, priority: 'ui' }
    );
  }

  public playDeny(): void {
    if (!this.allowFamily('ui_deny', 140)) return;
    this.playSampleOrFallback(
      'ui_deny',
      0.45,
      () => {
        this.busTone(this.sfxBus, 210, 'sawtooth', 0.08, 0.13, 0.002, 165);
        this.schedule(70, () => this.busTone(this.sfxBus, 175, 'sawtooth', 0.11, 0.12, 0.002, 130));
      },
      { rate: 1.0, jitterPct: 0.03, priority: 'ui' }
    );
  }

  public playManaFull(): void {
    if (!this.canPlaySfx || !this.allowFamily('mana_full', 4000)) return;
    this.playSampleOrFallback(
      'mana_ready',
      0.56,
      () => {
        this.busTone(this.sfxBus, 880, 'sine', 0.18, 0.11, 0.005);
        this.schedule(45, () => this.busTone(this.sfxBus, 1318.51, 'sine', 0.22, 0.1, 0.006));
      },
      { rate: 1.0, jitterPct: 0.015, priority: 'ui' }
    );
  }

  public playBuild(): void {
    if (!this.canPlaySfx) return;
    this.playSampleOrFallback(
      'jingle_boon',
      0.64,
      () => {
        this.busTone(this.sfxBus, 240, 'triangle', 0.09, 0.22, 0.003, 350);
        this.schedule(55, () => this.busTone(this.sfxBus, 440, 'triangle', 0.12, 0.2, 0.003, 560));
      },
      { rate: 1.06, jitterPct: 0.02, priority: 'ui' }
    );
  }

  // --- Progression, Boon & Armory Jingles ---

  public playBoonDraftOpen(isMiniboss = false, isBoss = false): void {
    if (!this.allowFamily('boon_open', 250)) return;
    this.playSampleOrFallback(
      'deploy_building',
      0.34,
      () => {
        this.busTone(this.sfxBus, 150, 'triangle', 0.11, 0.18, 0.003, 66);
      },
      { rate: 1.24, jitterPct: 0.02, priority: 'ui' }
    );
    this.playSampleOrFallback(
      'scroll_open',
      0.28,
      () => {},
      { rate: 1.02, jitterPct: 0.03, priority: 'ui', delayMs: 25 }
    );
    this.playSampleOrFallback(
      isBoss ? 'jingle_boon_rare' : 'jingle_boon',
      isBoss ? 0.62 : 0.54,
      () => {
        const notes = isBoss
          ? [392.0, 493.88, 587.33, 783.99]
          : isMiniboss
          ? [392.0, 493.88, 587.33, 659.25]
          : [440.0, 554.37, 659.25];
        notes.forEach((n, idx) => {
          this.schedule(idx * 55, () => {
            this.busTone(this.sfxBus, n, 'triangle', 0.22, 0.12, 0.008);
          });
        });
      },
      { rate: isMiniboss ? 1.06 : 0.98, jitterPct: 0.015, priority: 'jingle', delayMs: 55 }
    );
  }

  public playBoonPick(
    rarity: BoonRaritySfx,
    opts?: { unlockedAmbush?: boolean; isOverflowGrant?: boolean }
  ): void {
    if (opts?.isOverflowGrant) {
      this.playSampleOrFallback(
        'trade_coins',
        0.68,
        () => this.playCoinCollect(),
        { rate: 1.04, jitterPct: 0.02, priority: 'jingle' }
      );
      return;
    }

    if (opts?.unlockedAmbush || rarity === 'heroic') {
      this.playSampleOrFallback(
        'jingle_boon_heroic',
        opts?.unlockedAmbush ? 0.84 : 0.8,
        () => {
          [523.25, 659.25, 783.99, 1046.5].forEach((n, idx) => {
            this.schedule(idx * 55, () => this.busTone(this.sfxBus, n, 'triangle', 0.28, 0.1, 0.006));
          });
        },
        { rate: 1.0, jitterPct: 0.01, priority: 'jingle' }
      );
      return;
    }

    if (rarity === 'epic') {
      this.playSampleOrFallback(
        'jingle_boon_rare',
        0.8,
        () => {
          [523.25, 659.25, 783.99, 1046.5].forEach((n, idx) => {
            this.schedule(idx * 55, () => this.busTone(this.sfxBus, n, 'triangle', 0.26, 0.1, 0.006));
          });
        },
        { rate: 1.06, jitterPct: 0.015, priority: 'jingle' }
      );
      this.playSampleOrFallback(
        'mana_ready',
        0.44,
        () => {},
        { rate: 1.12, jitterPct: 0.015, priority: 'jingle', delayMs: 110 }
      );
      return;
    }

    if (rarity === 'rare') {
      this.playSampleOrFallback(
        'jingle_boon_rare',
        0.76,
        () => {
          [523.25, 659.25, 783.99].forEach((n, idx) => {
            this.schedule(idx * 55, () => this.busTone(this.sfxBus, n, 'triangle', 0.24, 0.09, 0.006));
          });
        },
        { rate: 1.0, jitterPct: 0.015, priority: 'jingle' }
      );
      return;
    }

    if (rarity === 'uncommon') {
      this.playSampleOrFallback(
        'jingle_boon',
        0.72,
        () => {
          this.schedule(0, () => this.busTone(this.sfxBus, 587.33, 'triangle', 0.18, 0.08, 0.005));
          this.schedule(65, () => this.busTone(this.sfxBus, 880.0, 'sine', 0.22, 0.08, 0.005));
        },
        { rate: 1.08, jitterPct: 0.015, priority: 'jingle' }
      );
      return;
    }

    this.playSampleOrFallback(
      'jingle_boon',
      0.68,
      () => {
        this.schedule(0, () => this.busTone(this.sfxBus, 523.25, 'triangle', 0.18, 0.08, 0.005));
        this.schedule(65, () => this.busTone(this.sfxBus, 783.99, 'sine', 0.22, 0.08, 0.005));
      },
      { rate: 0.96, jitterPct: 0.015, priority: 'jingle' }
    );
  }

  public playAscendedDiscovery(isNew: boolean): void {
    this.playSampleOrFallback(
      'jingle_boon_heroic',
      isNew ? 0.86 : 0.74,
      () => {
        const notes = isNew
          ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
          : [523.25, 783.99, 1046.5];
        notes.forEach((n, idx) => {
          this.schedule(idx * 55, () => {
            this.busTone(this.sfxBus, n, 'triangle', 0.34, 0.11, 0.006);
            if (idx === notes.length - 1) {
              this.busTone(this.sfxBus, n * 1.5, 'sine', 0.4, 0.08, 0.008);
            }
          });
        });
      },
      { rate: isNew ? 1.02 : 0.98, jitterPct: 0.01, priority: 'jingle' }
    );
  }

  public playBuildingUpgrade(newLevel: number, maxLevel = 5): void {
    // All tiers share the same 3x weightier hammer hits (~50% slower spacing)
    this.playSampleOrFallback(
      'hit_wood',
      0.78,
      () => this.playNoiseBurst(this.sfxBus, 0.08, 0.16, 820, 'bandpass'),
      { rate: 0.94, jitterPct: 0.025, priority: 'jingle' }
    );
    this.playSampleOrFallback(
      'hit_stone',
      0.74,
      () => this.playNoiseBurst(this.sfxBus, 0.1, 0.16, 480, 'lowpass'),
      { rate: 0.96, jitterPct: 0.025, priority: 'jingle', delayMs: 165 }
    );
    this.playSampleOrFallback(
      'hit_wood',
      0.76,
      () => this.playNoiseBurst(this.sfxBus, 0.08, 0.16, 860, 'bandpass'),
      { rate: 1.06, jitterPct: 0.025, priority: 'jingle', delayMs: 330 }
    );
    if (newLevel < maxLevel - 1) {
      // Lv.2–3: stop after the 3 hammer hits
      return;
    }

    if (newLevel >= maxLevel) {
      // Lv.5 MAX: single higher-pitched jingle after the 3 hits (no double-jingle mash)
      this.playSampleOrFallback(
        'jingle_boon_rare',
        0.8,
        () => this.playBuild(),
        { rate: 1.02, jitterPct: 0.01, priority: 'jingle', delayMs: 490 }
      );
    } else {
      // Lv.4: clean building upgrade jingle after the 3 hits
      this.playSampleOrFallback(
        'jingle_upgrade',
        0.78,
        () => {
          const triad = [392.0, 493.88, 587.33];
          triad.forEach((n, idx) => {
            this.schedule(idx * 60, () => {
              this.busTone(this.sfxBus, n, 'triangle', 0.24, 0.1, 0.006);
            });
          });
        },
        { rate: 1.0, jitterPct: 0.015, priority: 'jingle', delayMs: 490 }
      );
    }
  }

  public playCardUnlock(): void {
    this.playSampleOrFallback(
      'jingle_boon_rare',
      0.76,
      () => this.playBuild(),
      { rate: 1.0, jitterPct: 0.015, priority: 'jingle' }
    );
  }

  public playCardUpgrade(newLevel: number, faction?: FactionId): void {
    const isOrc = faction === 'orcs';
    if (faction === 'orcs') {
      this.playSampleOrFallback(
        'heavy_slam',
        0.62,
        () => this.playNoiseBurst(this.sfxBus, 0.1, 0.18, 420, 'lowpass'),
        { rate: 0.62, jitterPct: 0.025, priority: 'jingle' }
      );
      this.playSampleOrFallback(
        'attack_blunt',
        0.54,
        () => {},
        { rate: 0.64, jitterPct: 0.025, priority: 'jingle', delayMs: 26 }
      );
    } else if (faction === 'pyre') {
      this.playSampleOrFallback(
        'attack_arcane',
        0.56,
        () => this.busTone(this.sfxBus, 520, 'sine', 0.18, 0.12, 0.008, 780),
        { rate: 0.98, jitterPct: 0.02, priority: 'jingle' }
      );
      this.playSampleOrFallback(
        'deploy_pyre',
        0.42,
        () => {},
        { rate: 1.02, jitterPct: 0.02, priority: 'jingle', delayMs: 30 }
      );
    } else {
      this.playSampleOrFallback(
        'hit_armor',
        0.42,
        () => this.busTone(this.sfxBus, 680, 'triangle', 0.07, 0.14, 0.002, 540),
        { rate: 1.14, jitterPct: 0.02, priority: 'jingle' }
      );
      if (faction) {
        const factionAccentMap: Record<'crownward' | 'sylvan' | 'solar', SfxSampleKey> = {
          crownward: 'deploy_crownward',
          sylvan: 'deploy_sylvan',
          solar: 'deploy_solar',
        };
        this.playSampleOrFallback(
          factionAccentMap[faction],
          0.36,
          () => {},
          { rate: 1.04, jitterPct: 0.02, priority: 'jingle', delayMs: 25 }
        );
      }
    }
    if (newLevel >= 5) {
      // Lv.5 MAX: solo heroic jingle (clean 3-tier escalation with no overlap)
      this.playSampleOrFallback(
        'jingle_boon_heroic',
        0.78,
        () => this.playBuild(),
        { rate: isOrc ? 0.92 : 1.02, jitterPct: 0.01, priority: 'jingle', delayMs: 55 }
      );
    } else if (newLevel === 3) {
      this.playSampleOrFallback(
        'jingle_boon_rare',
        0.74,
        () => this.playBuild(),
        { rate: isOrc ? 0.91 : 1.0, jitterPct: 0.015, priority: 'jingle', delayMs: 55 }
      );
    } else {
      this.playSampleOrFallback(
        'jingle_boon',
        0.7,
        () => this.playBuild(),
        { rate: isOrc ? 0.93 : 1.04, jitterPct: 0.015, priority: 'jingle', delayMs: 55 }
      );
    }
  }

  public playArmoryEquip(kind: ArmoryEquipKind, faction: FactionId = 'crownward'): void {
    if (kind === 'weapon') {
      this.playSampleOrFallback(
        'attack_sword',
        0.56,
        () => this.busTone(this.sfxBus, 587.33, 'triangle', 0.12, 0.14, 0.003, 880),
        { rate: 1.06, jitterPct: 0.02, priority: 'ui' }
      );
      this.playSampleOrFallback(
        'hit_armor',
        0.48,
        () => {},
        { rate: 1.24, jitterPct: 0.02, priority: 'ui', delayMs: 45 }
      );
      return;
    }
    if (kind === 'blessing') {
      this.playSampleOrFallback(
        'mana_ready',
        0.68,
        () => this.busTone(this.sfxBus, 880, 'sine', 0.16, 0.13, 0.004, 1174.66),
        { rate: 1.08, jitterPct: 0.02, priority: 'ui' }
      );
      return;
    }
    if (kind === 'commander') {
      this.playSampleOrFallback(
        'summon_armor',
        0.68,
        () => this.playCardDeploy(faction, 'unit'),
        { rate: 0.98, jitterPct: 0.02, priority: 'ui' }
      );
      this.playSampleOrFallback(
        'hit_armor',
        0.52,
        () => {},
        { rate: 1.14, jitterPct: 0.02, priority: 'ui', delayMs: 40 }
      );
      const key = `deploy_${faction}` as SfxSampleKey;
      this.playSampleOrFallback(
        key,
        0.36,
        () => {},
        { rate: 1.0, jitterPct: 0.02, priority: 'ui', delayMs: 75 }
      );
      return;
    }
    // King / Queen appearance toggle
    this.playSampleOrFallback(
      'summon_cloth',
      0.52,
      () => {
        this.busTone(this.sfxBus, 587.33, 'triangle', 0.12, 0.14, 0.004);
        this.schedule(55, () => this.busTone(this.sfxBus, 880.0, 'sine', 0.18, 0.13, 0.005));
      },
      { rate: 0.94, jitterPct: 0.02, priority: 'ui' }
    );
    this.playSampleOrFallback(
      'mana_ready',
      0.52,
      () => {},
      { rate: 1.02, jitterPct: 0.015, priority: 'ui', delayMs: 55 }
    );
  }

  public playPlunderDrop(hasGem = false): void {
    const now = this.nowMs();
    if (now - this.lastCoinAt < 650) {
      this.coinCombo = Math.min(6, this.coinCombo + 1);
    } else {
      this.coinCombo = 0;
    }
    this.lastCoinAt = now;
    const rate = Math.pow(1.045, this.coinCombo);
    this.playSampleOrFallback(
      'trade_coins',
      0.64,
      () => this.playCoinCollect(),
      { rate, jitterPct: 0.02, priority: 'jingle' }
    );
    if (hasGem) {
      this.playSampleOrFallback(
        'mana_ready',
        0.54,
        () => {
          this.schedule(10, () => this.busTone(this.sfxBus, 1567.98, 'sine', 0.16, 0.14, 0.003));
          this.schedule(70, () => this.busTone(this.sfxBus, 2093.0, 'sine', 0.24, 0.13, 0.004));
        },
        { rate: 1.18, jitterPct: 0.02, priority: 'jingle', delayMs: 65 }
      );
    }
  }

  public playRelicDrop(): void {
    this.playSampleOrFallback(
      'chest_relic',
      0.84,
      () => {
        this.busTone(this.sfxBus, 587.33, 'triangle', 0.22, 0.14, 0.006);
        this.schedule(70, () => this.busTone(this.sfxBus, 783.99, 'sine', 0.26, 0.13, 0.006));
        this.schedule(140, () => this.busTone(this.sfxBus, 1174.66, 'sine', 0.34, 0.14, 0.006));
      },
      { rate: 1.0, jitterPct: 0.015, priority: 'jingle' }
    );
  }

  public playRelicUpgrade(level: number): void {
    this.playSampleOrFallback(
      'hit_armor',
      0.42,
      () => this.busTone(this.sfxBus, 680, 'triangle', 0.08, 0.14, 0.002, 520),
      { rate: 1.12, jitterPct: 0.02, priority: 'jingle' }
    );
    this.playSampleOrFallback(
      'jingle_boon_rare',
      0.74,
      () => this.playBuild(),
      { rate: 1.0, jitterPct: 0.015, priority: 'jingle', delayMs: 45 }
    );
    if (level >= 3) {
      this.playSampleOrFallback(
        'jingle_boon_heroic',
        0.64,
        () => {},
        { rate: 1.04, jitterPct: 0.01, priority: 'jingle', delayMs: 260 }
      );
    }
  }

  public playTradeSuccess(): void {
    this.playSampleOrFallback(
      'trade_coins',
      0.68,
      () => this.playCoinCollect(),
      { rate: 1.02, jitterPct: 0.03, priority: 'ui' }
    );
  }

  public playMilestoneUnlock(): void {
    this.playSampleOrFallback(
      'jingle_boon_heroic',
      0.84,
      () => this.playVictory(),
      { rate: 1.0, jitterPct: 0.01, priority: 'jingle' }
    );
  }

  public playAscendedAwaken(): void {
    this.playSampleOrFallback(
      'jingle_boon_heroic',
      0.86,
      () => this.playAscendedDiscovery(true),
      { rate: 1.02, jitterPct: 0.01, priority: 'jingle' }
    );
  }

  // --- Archetype-Layered Summons & Spells ---

  public playUnitSummon(faction: FactionId, archetype: SummonArchetype): void {
    this.playSampleOrFallback(
      'card_place',
      0.42,
      () => {},
      { rate: 1.0, jitterPct: 0.04, priority: 'ui' }
    );
    const factionKey = `deploy_${faction}` as SfxSampleKey;
    this.playSampleOrFallback(
      factionKey,
      0.66,
      () => this.playCardDeploy(faction, 'unit'),
      { jitterPct: 0.06, priority: 'ui' }
    );

    switch (archetype) {
      case 'tank':
        this.playSampleOrFallback(
          'summon_armor',
          0.48,
          () => this.playNoiseBurst(this.sfxBus, 0.08, 0.12, 2200, 'highpass'),
          { rate: 0.96, jitterPct: 0.05, priority: 'ui', delayMs: 28 }
        );
        break;
      case 'swarm':
        this.playSampleOrFallback(
          'summon_cloth',
          0.4,
          () => this.playNoiseBurst(this.sfxBus, 0.05, 0.09, 1800, 'bandpass'),
          { rate: 1.24, jitterPct: 0.06, priority: 'ui', delayMs: 24 }
        );
        this.playSampleOrFallback(
          'summon_cloth',
          0.28,
          () => {},
          { rate: 1.34, jitterPct: 0.07, priority: 'ui', delayMs: 65 }
        );
        break;
      case 'ranged':
        this.playSampleOrFallback(
          'attack_crossbow',
          0.34,
          () => this.busTone(this.sfxBus, 640, 'triangle', 0.06, 0.1, 0.002, 420),
          { rate: 1.14, jitterPct: 0.05, priority: 'ui', delayMs: 28 }
        );
        break;
      case 'cavalry':
        this.playSampleOrFallback(
          'hit_wood',
          0.38,
          () => this.busTone(this.sfxBus, 120, 'sine', 0.09, 0.24, 0.002, 52),
          { rate: 0.78, jitterPct: 0.04, priority: 'ui', delayMs: 24 }
        );
        this.playSampleOrFallback(
          'deploy_solar',
          0.34,
          () => {
            this.busTone(this.sfxBus, 126, 'sine', 0.09, 0.22, 0.002, 50);
            this.busTone(this.sfxBus, 392, 'triangle', 0.14, 0.1, 0.005);
          },
          { rate: 1.06, jitterPct: 0.04, priority: 'ui', delayMs: 86 }
        );
        break;
      case 'siege':
        this.playSampleOrFallback(
          'deploy_building',
          0.36,
          () => {
            this.busTone(this.sfxBus, 145, 'triangle', 0.12, 0.18, 0.002, 62);
            this.schedule(7, () => this.playNoiseBurst(this.sfxBus, 0.07, 0.1, 3200, 'bandpass'));
          },
          { rate: 0.82, jitterPct: 0.04, priority: 'ui', delayMs: 28 }
        );
        this.playSampleOrFallback(
          'hit_wood',
          0.34,
          () => {},
          { rate: 0.86, jitterPct: 0.05, priority: 'ui', delayMs: 35 }
        );
        break;
      case 'arcane':
        this.playSampleOrFallback(
          'attack_fire',
          0.34,
          () => this.busTone(this.sfxBus, 540, 'sine', 0.12, 0.1, 0.004, 880),
          { rate: 1.12, jitterPct: 0.05, priority: 'ui', delayMs: 28 }
        );
        this.playSampleOrFallback(
          'attack_arcane',
          0.3,
          () => this.busTone(this.sfxBus, 987.77, 'sine', 0.14, 0.08, 0.004),
          { rate: 1.14, jitterPct: 0.05, priority: 'ui', delayMs: 45 }
        );
        break;
      case 'healer':
        this.playSampleOrFallback(
          'heal',
          0.36,
          () => this.busTone(this.sfxBus, 659.25, 'sine', 0.16, 0.1, 0.006),
          { rate: 1.08, jitterPct: 0.03, priority: 'ui', delayMs: 28 }
        );
        break;
    }
  }

  public playBuildingSummon(faction: FactionId): void {
    this.playSampleOrFallback(
      'card_place',
      0.44,
      () => {},
      { rate: 0.94, jitterPct: 0.04, priority: 'ui' }
    );
    this.playSampleOrFallback(
      'deploy_building',
      0.72,
      () => {
        this.busTone(this.sfxBus, 145, 'triangle', 0.16, 0.28, 0.003, 58);
        this.playNoiseBurst(this.sfxBus, 0.12, 0.18, 520, 'lowpass');
      },
      { jitterPct: 0.05, priority: 'ui' }
    );
    switch (faction) {
      case 'crownward':
        this.playSampleOrFallback('heal', 0.3, () => {}, { rate: 1.1, priority: 'ui', delayMs: 35 });
        break;
      case 'orcs':
        this.playSampleOrFallback('deploy_orcs', 0.36, () => {}, { rate: 0.92, priority: 'ui', delayMs: 35 });
        break;
      case 'sylvan':
        this.playSampleOrFallback('deploy_sylvan', 0.38, () => {}, { rate: 1.04, priority: 'ui', delayMs: 35 });
        break;
      case 'solar':
        this.playSampleOrFallback('deploy_solar', 0.38, () => {}, { rate: 1.0, priority: 'ui', delayMs: 35 });
        break;
      case 'pyre':
        this.playSampleOrFallback('attack_arcane', 0.34, () => {}, { rate: 1.08, priority: 'ui', delayMs: 35 });
        break;
    }
  }

  public playSpawnerTick(faction: FactionId): void {
    if (!this.allowFamily(`spawner_${faction}`, 220)) return;
    const key = `deploy_${faction}` as SfxSampleKey;
    this.playSampleOrFallback(
      key,
      0.32,
      () => this.busTone(this.sfxBus, 240, 'triangle', 0.07, 0.08, 0.002, 160),
      { rate: 1.14, jitterPct: 0.07, priority: 'combat' }
    );
  }

  public playSpellWindup(cardId: string, speedScale = 1): void {
    const rateScale = Math.max(0.25, speedScale);
    switch (cardId) {
      case 'wiz_fireball':
        this.playSampleOrFallback(
          'spell_comet_incoming',
          0.74,
          () => this.busTone(this.sfxBus, 520, 'sine', 0.14, 0.1, 0.003, 180),
          { rate: rateScale, jitterPct: 0, priority: 'ui' }
        );
        break;
      case 'arrow_rain':
        this.playSampleOrFallback(
          'spell_volley_whoosh',
          0.66,
          () => this.playArrow(),
          { rate: rateScale, jitterPct: 0, priority: 'ui' }
        );
        break;
      case 'elf_volley':
        this.playSampleOrFallback(
          'spell_volley_whoosh',
          0.68,
          () => this.playArrow(),
          { rate: 1.12 * rateScale, jitterPct: 0, priority: 'ui' }
        );
        break;
      case 'barrel_roll':
        this.playSampleOrFallback(
          'spell_barrel_roll',
          0.72,
          () => this.busTone(this.sfxBus, 150, 'triangle', 0.1, 0.18, 0.002, 72),
          { rate: rateScale, jitterPct: 0, priority: 'ui' }
        );
        break;
      case 'frost_nova':
      case 'spartan_flare':
      default:
        break;
    }
  }

  public playSpellImpact(cardId: string): void {
    switch (cardId) {
      case 'wiz_fireball':
        this.playSampleOrFallback('fireball', 0.82, () => this.playFireball(), {
          priority: 'ui',
        });
        this.playSampleOrFallback('heavy_slam', 0.42, () => {}, {
          priority: 'ui',
          delayMs: 20,
        });
        break;
      case 'arrow_rain':
        this.playSampleOrFallback('spell_arrow_rain', 0.8, () => this.playArrow(), {
          priority: 'ui',
        });
        break;
      case 'elf_volley':
        this.playSampleOrFallback('spell_starfall', 0.82, () => this.playArrow(), {
          priority: 'ui',
        });
        break;
      case 'barrel_roll':
        this.playSampleOrFallback('heavy_slam', 0.76, () => this.playHeavySlam(), {
          priority: 'ui',
        });
        this.playSampleOrFallback('hit_wood', 0.46, () => {}, {
          priority: 'ui',
          delayMs: 18,
        });
        break;
      case 'frost_nova':
        this.playSampleOrFallback('frost', 0.78, () => this.playFrost(), {
          priority: 'ui',
        });
        this.playSampleOrFallback('hit_arcane', 0.36, () => {}, {
          rate: 1.22,
          priority: 'ui',
          delayMs: 35,
        });
        break;
      case 'spartan_flare':
        this.playSampleOrFallback('spell_solar_flare', 0.84, () => this.playHeavySlam(), {
          priority: 'ui',
        });
        break;
      default:
        this.playSampleOrFallback(
          'deploy_spell',
          0.72,
          () => {
            this.busTone(this.sfxBus, 420, 'sine', 0.18, 0.18, 0.005, 880);
            this.playNoiseBurst(this.sfxBus, 0.14, 0.11, 2200, 'bandpass');
          },
          { priority: 'ui' }
        );
        break;
    }
  }

  public playSpellCast(cardId: string): void {
    const STUDIO_SPELL_DELAY_MS: Record<string, number> = {
      arrow_rain: 170,
      elf_volley: 220,
      barrel_roll: 550,
      wiz_fireball: 1200,
      frost_nova: 0,
      spartan_flare: 0,
    };
    this.playSpellWindup(cardId, 1);
    const delayMs = STUDIO_SPELL_DELAY_MS[cardId] ?? 0;
    if (delayMs > 0) {
      this.schedule(delayMs, () => this.playSpellImpact(cardId));
    } else {
      this.playSpellImpact(cardId);
    }
  }

  public playCommanderSkill(commanderId: CommanderId, kitId?: RoyalKitId): void {
    switch (commanderId) {
      case 'monarch': {
        const kit = kitId ?? 'crossbow';
        if (kit === 'longbow') {
          this.playSampleOrFallback('spell_volley_whoosh', 0.62, () => this.playArrow(), {
            rate: 1.0,
            priority: 'ui',
          });
          this.playSampleOrFallback('spell_arrow_rain', 0.8, () => {}, {
            priority: 'ui',
            delayMs: 95,
          });
        } else if (kit === 'warstaff') {
          this.playSampleOrFallback('frost', 0.8, () => this.playFrost(), {
            priority: 'ui',
          });
          this.playSampleOrFallback('hit_arcane', 0.42, () => {}, {
            rate: 1.22,
            priority: 'ui',
            delayMs: 35,
          });
        } else {
          this.playSampleOrFallback('attack_crossbow', 0.72, () => this.playArrow(), {
            rate: 0.94,
            priority: 'ui',
          });
          this.playSampleOrFallback('heavy_slam', 0.64, () => this.playBombardImpact(), {
            priority: 'ui',
            delayMs: 85,
          });
        }
        break;
      }
      case 'aurelia':
        this.playSampleOrFallback('deploy_crownward', 0.76, () => this.playRally(), {
          priority: 'ui',
        });
        this.playSampleOrFallback('heal', 0.64, () => {}, {
          priority: 'ui',
          delayMs: 70,
        });
        break;
      case 'lyra':
        this.playSampleOrFallback('spell_volley_whoosh', 0.66, () => this.playArrow(), {
          rate: 1.14,
          priority: 'ui',
        });
        this.playSampleOrFallback('spell_starfall', 0.84, () => {}, {
          priority: 'ui',
          delayMs: 90,
        });
        break;
      case 'oakheart':
        this.playSampleOrFallback('deploy_sylvan', 0.76, () => this.playRally(), {
          priority: 'ui',
        });
        this.playSampleOrFallback('heal', 0.68, () => {}, {
          rate: 0.94,
          priority: 'ui',
          delayMs: 65,
        });
        break;
      case 'leos':
        this.playSampleOrFallback('deploy_solar', 0.76, () => this.playRally(), {
          priority: 'ui',
        });
        this.playSampleOrFallback('horn_wave', 0.62, () => {}, {
          rate: 1.18,
          priority: 'ui',
          delayMs: 65,
        });
        break;
      case 'solon':
        this.playSampleOrFallback('spell_solar_flare', 0.88, () => this.playBombardImpact(), {
          priority: 'ui',
        });
        this.playSampleOrFallback('hit_fire', 0.44, () => {}, {
          rate: 0.92,
          priority: 'ui',
          delayMs: 45,
        });
        break;
      case 'grimgut':
        this.playSampleOrFallback('horn_boss', 0.76, () => this.playRally(), {
          rate: 1.08,
          priority: 'ui',
        });
        this.playSampleOrFallback('deploy_orcs', 0.58, () => {}, {
          rate: 0.92,
          priority: 'ui',
          delayMs: 75,
        });
        break;
      case 'tinkerspark':
        this.playSampleOrFallback('spell_barrel_roll', 0.72, () => this.playBombardImpact(), {
          rate: 1.08,
          priority: 'ui',
        });
        this.playSampleOrFallback('heavy_slam', 0.72, () => {}, {
          priority: 'ui',
          delayMs: 110,
        });
        this.playSampleOrFallback('hit_wood', 0.48, () => {}, {
          priority: 'ui',
          delayMs: 128,
        });
        break;
      case 'ignis':
        this.playSampleOrFallback('spell_comet_incoming', 0.66, () => this.playBombardImpact(), {
          rate: 1.22,
          priority: 'ui',
        });
        this.playSampleOrFallback('fireball', 0.84, () => {}, {
          priority: 'ui',
          delayMs: 120,
        });
        this.playSampleOrFallback('heavy_slam', 0.48, () => {}, {
          priority: 'ui',
          delayMs: 150,
        });
        break;
      case 'vex':
        this.playSampleOrFallback('deploy_pyre', 0.68, () => this.playFrost(), {
          rate: 0.86,
          priority: 'ui',
        });
        this.playSampleOrFallback('frost', 0.64, () => {}, {
          rate: 0.82,
          priority: 'ui',
          delayMs: 40,
        });
        this.playSampleOrFallback('hit_arcane', 0.5, () => {}, {
          rate: 1.32,
          priority: 'ui',
          delayMs: 95,
        });
        break;
      default:
        this.playRally();
        break;
    }
  }

  // --- Typed Attacks & Material On-Hit Matrix ---

  public playUnitAttack(attackType: AttackSoundType, isPlayer = true): void {
    const gap =
      attackType === 'heavy_slam' || attackType === 'boulder'
        ? 110
        : attackType === 'heavy_slash' || attackType === 'fire'
        ? 85
        : attackType === 'bow' || attackType === 'crossbow' || attackType === 'javelin'
        ? 55
        : 75;
    if (!this.allowFamily(`atk_${attackType}`, gap)) return;

    const gainScale = isPlayer ? 1.0 : 0.84;
    const rateScale = isPlayer ? 1.0 : 0.94;

    const map: Record<AttackSoundType, [SfxSampleKey, number, number]> = {
      sword: ['attack_sword', 0.42, 1.0],
      heavy_slash: ['attack_heavy_slash', 0.56, 0.96],
      spear: ['attack_spear', 0.46, 1.06],
      blunt: ['attack_blunt', 0.5, 0.94],
      heavy_slam: ['heavy_slam', 0.72, 0.92],
      bow: ['attack_arrow', 0.44, 1.0],
      crossbow: ['attack_crossbow', 0.48, 1.12],
      javelin: ['attack_spear', 0.46, 1.24],
      fire: ['attack_fire', 0.48, 1.02],
      arcane: ['attack_arcane', 0.48, 1.04],
      heal_orb: ['heal', 0.34, 1.15],
      boulder: ['attack_bombard', 0.64, 0.9],
    };

    const [sampleKey, baseVol, baseRate] = map[attackType];
    this.playSampleOrFallback(
      sampleKey,
      baseVol * gainScale,
      () => {
        if (attackType === 'bow' || attackType === 'crossbow' || attackType === 'javelin') {
          this.busTone(this.sfxBus, 740 * rateScale, 'triangle', 0.065, 0.09 * gainScale, 0.002, 290);
        } else if (attackType === 'arcane' || attackType === 'fire' || attackType === 'heal_orb') {
          this.busTone(this.sfxBus, 540 * rateScale, 'sine', 0.12, 0.1 * gainScale, 0.004, 880);
        } else {
          this.busTone(this.sfxBus, 280 * rateScale, 'sawtooth', 0.08, 0.09 * gainScale, 0.002, 105);
        }
      },
      { rate: baseRate * rateScale, jitterPct: 0.08, priority: 'combat' }
    );
  }

  public playCombatHit(
    damageType: DamageSoundType,
    material: TargetMaterial,
    opts?: { heavy?: boolean; isAllyTarget?: boolean }
  ): void {
    const heavy = Boolean(opts?.heavy);
    const isAlly = Boolean(opts?.isAllyTarget);

    if (material === 'immune') {
      if (!this.allowFamily('hit_immune', 280)) return;
      this.playSampleOrFallback(
        'hit_armor',
        0.62,
        () => this.busTone(this.sfxBus, 1280, 'triangle', 0.1, 0.15, 0.002, 920),
        { rate: 1.38, jitterPct: 0.04, priority: 'combat' }
      );
      this.busTone(this.sfxBus, 1480, 'sine', 0.11, 0.09, 0.002, 1220);
      return;
    }

    if (material === 'shield') {
      if (!this.allowFamily('hit_shield', 110)) return;
      this.playSampleOrFallback(
        'hit_armor',
        0.56 * (isAlly ? 0.78 : 1),
        () => this.busTone(this.sfxBus, 980, 'triangle', 0.08, 0.14, 0.002, 640),
        { rate: 1.22 * (isAlly ? 0.94 : 1), jitterPct: 0.05, priority: 'combat' }
      );
      return;
    }

    if (material === 'stone') {
      if (!this.allowFamily(isAlly ? 'hit_stone_keep' : 'hit_stone', 65)) return;
      this.playSampleOrFallback(
        'hit_stone',
        isAlly ? 0.68 : heavy ? 0.64 : 0.48,
        () => this.busTone(this.sfxBus, isAlly ? 115 : 160, 'triangle', 0.09, 0.18, 0.002, 64),
        { rate: isAlly ? 0.8 : heavy ? 0.9 : 1.0, jitterPct: 0.07, priority: 'combat' }
      );
      return;
    }

    if (material === 'wood') {
      if (!this.allowFamily('hit_wood', 65)) return;
      this.playSampleOrFallback(
        'hit_wood',
        (heavy ? 0.58 : 0.44) * (isAlly ? 0.72 : 1),
        () => this.playNoiseBurst(this.sfxBus, 0.07, 0.13, 860, 'bandpass'),
        { rate: heavy ? 0.9 : 1.04, jitterPct: 0.08, priority: 'combat' }
      );
      return;
    }

    const gap = material === 'armor' ? 55 : 48;
    if (!this.allowFamily(`hit_${damageType}`, gap)) return;

    const allyVol = isAlly ? 0.62 : 1.0;
    const allyRate = isAlly ? 0.9 : 1.0;
    const keyMap: Record<DamageSoundType, [SfxSampleKey, number, number]> = {
      slash: ['hit_slash', 0.44, 1.0],
      pierce: ['hit_pierce', 0.4, 1.05],
      blunt: ['hit_blunt', 0.56, 0.95],
      fire: ['hit_fire', 0.5, 1.02],
      frost: ['hit_arcane', 0.46, 1.22],
      arcane: ['hit_arcane', 0.46, 1.0],
      explosive: ['heavy_slam', 0.64, 0.96],
    };

    const [sampleKey, baseVol, baseRate] = keyMap[damageType];
    this.playSampleOrFallback(
      sampleKey,
      Math.min(0.88, (heavy ? baseVol + 0.12 : baseVol) * allyVol),
      () => {
        const pitch = (heavy ? 185 : 270) * allyRate * (0.9 + this.audioRand() * 0.2);
        this.busTone(this.sfxBus, pitch, 'triangle', 0.065, heavy ? 0.16 : 0.11, 0.002, 85);
      },
      { rate: (heavy ? baseRate * 0.92 : baseRate) * allyRate, jitterPct: 0.08, priority: 'combat' }
    );

    if (material === 'armor') {
      this.playSampleOrFallback(
        'hit_armor',
        0.32 * allyVol,
        () => {},
        { rate: 1.08 * allyRate, jitterPct: 0.06, priority: 'combat', delayMs: 12 }
      );
    }
  }

  public playIgnite(): void {
    if (!this.allowFamily('ignite', 160)) return;
    this.playSampleOrFallback(
      'hit_fire',
      0.62,
      () => this.playNoiseBurst(this.sfxBus, 0.16, 0.18, 920, 'bandpass'),
      { rate: 1.12, jitterPct: 0.06, priority: 'combat' }
    );
  }

  public playShatter(): void {
    if (!this.allowFamily('shatter', 180)) return;
    this.playSampleOrFallback(
      'hit_armor',
      0.54,
      () => this.busTone(this.sfxBus, 440, 'triangle', 0.12, 0.14, 0.002, 160),
      { rate: 0.84, jitterPct: 0.05, priority: 'combat' }
    );
  }

  public playTowerDestroy(_hasGem = false): void {
    this.playSampleOrFallback(
      'tower_collapse',
      0.88,
      () => {
        this.playNoiseBurst(this.sfxBus, 0.36, 0.28, 360, 'lowpass');
        this.playHeavySlam();
      },
      { rate: 0.98, jitterPct: 0.03, priority: 'jingle' }
    );
    this.playSampleOrFallback(
      'hit_stone',
      0.48,
      () => {},
      { rate: 0.72, jitterPct: 0.03, priority: 'jingle', delayMs: 25 }
    );
  }

  public playOvertimeTick(secondsLeft: number): void {
    if (secondsLeft <= 0) {
      this.playSampleOrFallback(
        'overtime_horn',
        0.8,
        () => {
          this.busTone(this.sfxBus, 261.63, 'sawtooth', 0.22, 0.14, 0.01);
          this.schedule(75, () => this.busTone(this.sfxBus, 392.0, 'sawtooth', 0.3, 0.16, 0.01));
          this.schedule(150, () => this.busTone(this.sfxBus, 523.25, 'triangle', 0.38, 0.18, 0.01));
        },
        { rate: 1.0, jitterPct: 0.015, priority: 'jingle' }
      );
      return;
    }
    const tickRate = secondsLeft >= 3 ? 0.92 : secondsLeft === 2 ? 1.05 : 1.2;
    const drumRate = secondsLeft >= 3 ? 0.94 : secondsLeft === 2 ? 1.04 : 1.16;
    this.playSampleOrFallback(
      'hit_wood',
      0.56,
      () => this.playNoiseBurst(this.sfxBus, 0.06, 0.16, 720 * tickRate, 'bandpass'),
      { rate: tickRate, jitterPct: 0.015, priority: 'jingle' }
    );
    this.playSampleOrFallback(
      'deploy_orcs',
      0.3,
      () => this.busTone(this.sfxBus, 130 * drumRate, 'sine', 0.11, 0.14, 0.003, 62),
      { rate: drumRate, jitterPct: 0.015, priority: 'jingle' }
    );
  }

  public playCardDeploy(faction: FactionId, kind: 'unit' | 'spell' | 'building'): void {
    if (kind === 'building') {
      this.playSampleOrFallback('deploy_building', 0.85, () => {
        this.busTone(this.sfxBus, 145, 'triangle', 0.16, 0.28, 0.003, 58);
        this.playNoiseBurst(this.sfxBus, 0.12, 0.18, 520, 'lowpass');
        this.schedule(65, () => this.busTone(this.sfxBus, 330, 'triangle', 0.14, 0.18, 0.004, 495));
      });
      return;
    }
    if (kind === 'spell') {
      this.playSampleOrFallback('deploy_spell', 0.75, () => {
        this.busTone(this.sfxBus, 420, 'sine', 0.18, 0.18, 0.005, 880);
        this.playNoiseBurst(this.sfxBus, 0.14, 0.11, 2200, 'bandpass');
      });
      return;
    }

    const key = `deploy_${faction}` as SfxSampleKey;
    this.playSampleOrFallback(key, 0.75, () => {
      switch (faction) {
        case 'crownward':
          this.busTone(this.sfxBus, 587.33, 'triangle', 0.14, 0.18, 0.003, 880);
          this.schedule(48, () => this.busTone(this.sfxBus, 880, 'sine', 0.16, 0.14, 0.004));
          break;
        case 'orcs':
          this.busTone(this.sfxBus, 118, 'sine', 0.18, 0.3, 0.002, 48);
          this.playNoiseBurst(this.sfxBus, 0.08, 0.14, 850, 'bandpass');
          break;
        case 'sylvan':
          this.busTone(this.sfxBus, 523.25, 'sine', 0.12, 0.14, 0.004, 783.99);
          this.schedule(40, () => this.busTone(this.sfxBus, 1046.5, 'triangle', 0.14, 0.11, 0.003));
          break;
        case 'solar':
          this.busTone(this.sfxBus, 466.16, 'sawtooth', 0.14, 0.14, 0.003, 622.25);
          this.playNoiseBurst(this.sfxBus, 0.07, 0.11, 2600, 'highpass');
          break;
        case 'pyre':
          this.busTone(this.sfxBus, 380, 'triangle', 0.12, 0.16, 0.004, 920);
          this.playNoiseBurst(this.sfxBus, 0.1, 0.12, 1900, 'bandpass');
          break;
      }
    });
  }

  public playCrit(): void {
    const now = performance.now();
    if (now - this.lastCritAt < 75) return;
    this.lastCritAt = now;
    this.playSampleOrFallback('crit', 0.72, () => {
      this.busTone(this.sfxBus, 1174.66, 'triangle', 0.12, 0.16, 0.002, 1760);
      this.busTone(this.sfxBus, 1567.98, 'sine', 0.14, 0.12, 0.004, 2093);
    });
  }

  public playHeal(): void {
    const now = performance.now();
    if (now - this.lastHealAt < 140) return;
    this.lastHealAt = now;
    this.playSampleOrFallback('heal', 0.65, () => {
      this.busTone(this.sfxBus, 523.25, 'sine', 0.18, 0.13, 0.008);
      this.schedule(45, () => this.busTone(this.sfxBus, 659.25, 'sine', 0.18, 0.12, 0.008));
      this.schedule(90, () => this.busTone(this.sfxBus, 783.99, 'sine', 0.22, 0.11, 0.008));
    });
  }

  public playShieldBreak(): void {
    const now = performance.now();
    if (now - this.lastShieldAt < 120) return;
    this.lastShieldAt = now;
    this.playSampleOrFallback('shield_break', 0.78, () => {
      this.busTone(this.sfxBus, 920, 'triangle', 0.12, 0.16, 0.002, 280);
      this.playNoiseBurst(this.sfxBus, 0.11, 0.18, 2800, 'highpass');
    });
  }

  public playHeavySlam(): void {
    const now = performance.now();
    if (now - this.lastSlamAt < 120) return;
    this.lastSlamAt = now;
    this.playSampleOrFallback('heavy_slam', 0.85, () => {
      this.busTone(this.sfxBus, 110, 'sawtooth', 0.22, 0.24, 0.002, 34);
      this.playNoiseBurst(this.sfxBus, 0.18, 0.22, 420, 'lowpass');
    });
  }

  public playFireball(): void {
    this.playSampleOrFallback('fireball', 0.8, () => {
      this.busTone(this.sfxBus, 260, 'sawtooth', 0.24, 0.18, 0.004, 68);
      this.playNoiseBurst(this.sfxBus, 0.26, 0.24, 620, 'bandpass');
    });
  }

  public playCacheBreak(kind: 'mana' | 'crate' | 'drum'): void {
    const key = `cache_${kind}` as SfxSampleKey;
    this.playSampleOrFallback(key, 0.82, () => {
      if (kind === 'mana') {
        this.busTone(this.sfxBus, 783.99, 'sine', 0.18, 0.18, 0.003, 1567.98);
        this.schedule(55, () => this.busTone(this.sfxBus, 1174.66, 'triangle', 0.22, 0.16, 0.003));
      } else if (kind === 'crate') {
        this.playNoiseBurst(this.sfxBus, 0.12, 0.18, 950, 'bandpass');
        this.playCoinCollect();
        this.schedule(65, () => this.playCoinCollect());
      } else {
        this.busTone(this.sfxBus, 130.81, 'sine', 0.18, 0.28, 0.002, 62);
        this.schedule(60, () => this.playRally());
      }
    });
  }

  // --- Tower & Unit Attack SFX ---

  public playSword(isSoldier = false): void {
    const now = performance.now();
    if (isSoldier && now - this.lastSwordAt < 110) return;
    this.lastSwordAt = now;
    this.playSampleOrFallback('attack_sword', isSoldier ? 0.34 : 0.55, () => {
      const jitter = 0.92 + this.audioRand() * 0.16;
      this.busTone(this.sfxBus, 320 * jitter, 'sawtooth', 0.085, isSoldier ? 0.08 : 0.14, 0.002, 115);
      this.playNoiseBurst(this.sfxBus, 0.055, isSoldier ? 0.04 : 0.09, 2400, 'bandpass');
    });
  }

  public playArrow(): void {
    const now = performance.now();
    if (now - this.lastArrowAt < 45) return;
    this.lastArrowAt = now;
    this.playSampleOrFallback('attack_arrow', 0.48, () => {
      const jitter = 0.94 + this.audioRand() * 0.12;
      this.busTone(this.sfxBus, 740 * jitter, 'triangle', 0.075, 0.12, 0.002, 290);
      this.playNoiseBurst(this.sfxBus, 0.045, 0.06, 3200, 'highpass');
    });
  }

  public playArcane(): void {
    this.playSampleOrFallback('attack_arcane', 0.55, () => {
      this.busTone(this.sfxBus, 540, 'sine', 0.14, 0.14, 0.004, 880);
      this.busTone(this.sfxBus, 810, 'triangle', 0.12, 0.07, 0.004, 1180);
    });
  }

  public playBombardFire(): void {
    this.playSampleOrFallback('attack_bombard', 0.68, () => {
      this.busTone(this.sfxBus, 185, 'triangle', 0.14, 0.24, 0.003, 62);
      this.playNoiseBurst(this.sfxBus, 0.09, 0.14, 600, 'lowpass');
    });
  }

  public playBombardImpact(): void {
    this.playSampleOrFallback('heavy_slam', 0.72, () => {
      this.busTone(this.sfxBus, 115, 'sawtooth', 0.26, 0.24, 0.003, 36);
      this.playNoiseBurst(this.sfxBus, 0.24, 0.26, 480, 'lowpass');
    });
  }

  public playFrost(): void {
    this.playSampleOrFallback('frost', 0.55, () => {
      this.busTone(this.sfxBus, 980, 'sine', 0.16, 0.11, 0.004, 690);
      this.schedule(40, () => this.busTone(this.sfxBus, 1320, 'sine', 0.14, 0.08, 0.004, 990));
    });
  }

  // --- Enemy Hit / Defeat & Coin Collection SFX ---

  public playEnemyHit(heavy = false): void {
    const now = performance.now();
    if (now - this.lastHitAt < 48) return;
    this.lastHitAt = now;
    this.playSampleOrFallback(heavy ? 'hit_heavy' : 'hit', heavy ? 0.65 : 0.45, () => {
      const pitch = (heavy ? 185 : 270) * (0.9 + this.audioRand() * 0.22);
      this.busTone(this.sfxBus, pitch, 'triangle', 0.065, heavy ? 0.18 : 0.12, 0.002, 85);
    });
  }

  public playEnemyDeath(isBoss = false, unitKind?: string): void {
    if (isBoss) {
      this.playSampleOrFallback(
        'death_boss',
        0.86,
        () => {
          this.busTone(this.sfxBus, 140, 'sawtooth', 0.35, 0.26, 0.005, 42);
          this.playNoiseBurst(this.sfxBus, 0.32, 0.24, 700, 'lowpass');
          this.schedule(120, () => this.busTone(this.sfxBus, 523.25, 'triangle', 0.25, 0.18, 0.01));
        },
        { rate: 0.94, jitterPct: 0.03, priority: 'jingle' }
      );
      this.playSampleOrFallback(
        'heavy_slam',
        0.56,
        () => {},
        { rate: 0.88, jitterPct: 0.03, priority: 'combat', delayMs: 40 }
      );
      return;
    }
    const now = this.nowMs();
    if (now - this.lastDeathAt < 45) return;
    this.lastDeathAt = now;
    this.playSampleOrFallback(
      'death_enemy',
      0.46,
      () => {
        this.busTone(this.sfxBus, 240, 'triangle', 0.09, 0.14, 0.002, 95);
      },
      { jitterPct: 0.09, priority: 'combat' }
    );
    if (unitKind === 'orc' && this.allowFamily('ko_brute', 340)) {
      this.playSampleOrFallback(
        'ko_brute',
        0.5,
        () => {},
        { rate: 0.96, jitterPct: 0.07, priority: 'combat', delayMs: 18 }
      );
    } else if (
      (unitKind === 'goblin' || unitKind === 'sapper' || unitKind === 'archer') &&
      this.audioRand() < 0.45 &&
      this.allowFamily('ko_goblin', 260)
    ) {
      this.playSampleOrFallback(
        'ko_goblin',
        0.34,
        () => {},
        { rate: 1.18, jitterPct: 0.1, priority: 'combat', delayMs: 16 }
      );
    }
  }

  public playCoinCollect(): void {
    if (!this.canPlaySfx) return;
    const now = performance.now();
    if (now - this.lastCoinAt < 55) return;
    if (now - this.lastCoinAt < 600) {
      this.coinCombo = Math.min(6, this.coinCombo + 1);
    } else {
      this.coinCombo = 0;
    }
    this.lastCoinAt = now;
    const mult = Math.pow(1.06, this.coinCombo);
    this.playSampleOrFallback(
      'trade_coins',
      0.56,
      () => {
        this.busTone(this.sfxBus, 1174.66 * mult, 'sine', 0.075, 0.13, 0.002);
        this.schedule(42, () => this.busTone(this.sfxBus, 1567.98 * mult, 'sine', 0.12, 0.13, 0.002));
      },
      { rate: mult, jitterPct: 0.02, priority: 'jingle' }
    );
  }

  // --- Wave & Objective Events ---

  public playRally(): void {
    if (!this.canPlaySfx) return;
    this.playSampleOrFallback(
      'horn_wave',
      0.72,
      () => {
        this.busTone(this.sfxBus, 330, 'sawtooth', 0.18, 0.16, 0.01, 340);
        this.schedule(90, () => this.busTone(this.sfxBus, 440, 'sawtooth', 0.24, 0.17, 0.01, 450));
        this.schedule(180, () => this.busTone(this.sfxBus, 660, 'triangle', 0.32, 0.2, 0.01));
      },
      { rate: 1.12, jitterPct: 0.02, priority: 'jingle' }
    );
  }

  public playWaveStart(): void {
    if (!this.canPlaySfx) return;
    this.playSampleOrFallback(
      'horn_wave',
      0.76,
      () => {
        this.busTone(this.sfxBus, 220, 'sawtooth', 0.26, 0.18, 0.015, 230);
        this.schedule(140, () => this.busTone(this.sfxBus, 330, 'sawtooth', 0.34, 0.18, 0.015));
      },
      { rate: 1.0, jitterPct: 0.02, priority: 'jingle' }
    );
  }

  public playBossWaveStart(isBoss: boolean): void {
    if (!this.canPlaySfx) return;
    if (isBoss) {
      this.playSampleOrFallback(
        'heavy_slam',
        0.38,
        () => this.busTone(this.sfxBus, 92, 'sine', 0.3, 0.24, 0.004, 38),
        { rate: 0.68, jitterPct: 0.015, priority: 'jingle' }
      );
    }
    this.playSampleOrFallback(
      'horn_boss',
      isBoss ? 0.88 : 0.74,
      () => {
        // Low war-drum timpani hit
        this.busTone(this.sfxBus, 96, 'sine', 0.28, 0.34, 0.003, 38);
        this.playNoiseBurst(this.sfxBus, 0.14, 0.2, 480, 'lowpass');

        if (!isBoss) {
          this.schedule(90, () => {
            if (!this.canPlaySfx) return;
            this.busTone(this.sfxBus, 196.0, 'sawtooth', 0.22, 0.15, 0.012, 202);
            this.busTone(this.sfxBus, 293.66, 'triangle', 0.2, 0.12, 0.012);
          });
          this.schedule(240, () => {
            if (!this.canPlaySfx) return;
            this.busTone(this.sfxBus, 261.63, 'sawtooth', 0.3, 0.17, 0.012, 268);
            this.busTone(this.sfxBus, 392.0, 'triangle', 0.28, 0.13, 0.012);
          });
          return;
        }

        this.schedule(120, () => {
          if (!this.canPlaySfx) return;
          this.busTone(this.sfxBus, 88, 'sine', 0.32, 0.36, 0.003, 36);
          this.playNoiseBurst(this.sfxBus, 0.16, 0.22, 520, 'lowpass');
          this.busTone(this.sfxBus, 146.83, 'sawtooth', 0.22, 0.16, 0.01);
        });
        this.schedule(240, () => {
          if (!this.canPlaySfx) return;
          this.busTone(this.sfxBus, 220.0, 'sawtooth', 0.24, 0.16, 0.01);
          this.busTone(this.sfxBus, 293.66, 'triangle', 0.24, 0.15, 0.01);
        });
        this.schedule(390, () => {
          if (!this.canPlaySfx) return;
          this.busTone(this.sfxBus, 146.83, 'sawtooth', 0.5, 0.14, 0.014);
          this.busTone(this.sfxBus, 293.66, 'sawtooth', 0.52, 0.16, 0.014);
          this.busTone(this.sfxBus, 440.0, 'triangle', 0.52, 0.16, 0.014);
          this.busTone(this.sfxBus, 587.33, 'sawtooth', 0.54, 0.14, 0.014);
        });
      },
      { rate: isBoss ? 0.96 : 1.12, jitterPct: 0.015, priority: 'jingle' }
    );
  }

  public playHarvest(): void {
    if (!this.canPlaySfx) return;
    this.playSampleOrFallback(
      'trade_coins',
      0.62,
      () => {
        this.busTone(this.sfxBus, 523.25, 'triangle', 0.12, 0.16, 0.004);
        this.schedule(70, () => this.busTone(this.sfxBus, 659.25, 'triangle', 0.14, 0.16, 0.004));
        this.schedule(140, () => this.busTone(this.sfxBus, 783.99, 'triangle', 0.22, 0.18, 0.004));
      },
      { rate: 1.06, jitterPct: 0.02, priority: 'jingle' }
    );
  }

  public playVictory(): void {
    if (!this.canPlaySfx) return;
    this.playSampleOrFallback(
      'fanfare_victory',
      0.86,
      () => {
        const notes = [392, 493.88, 587.33, 783.99];
        notes.forEach((n, idx) => {
          this.schedule(idx * 100, () => this.busTone(this.sfxBus, n, 'triangle', 0.28, 0.2, 0.01));
        });
      },
      { rate: 1.0, jitterPct: 0.01, priority: 'jingle' }
    );
  }

  public playDefeat(): void {
    if (!this.canPlaySfx) return;
    this.playSampleOrFallback(
      'fanfare_defeat',
      0.76,
      () => {
        const notes = [349.23, 311.13, 277.18, 220];
        notes.forEach((n, idx) => {
          this.schedule(idx * 130, () => this.busTone(this.sfxBus, n, 'sawtooth', 0.3, 0.16, 0.01));
        });
      },
      { rate: 1.0, jitterPct: 0.01, priority: 'jingle' }
    );
  }
}

const SOUND_ENGINE_GLOBAL_KEY = '__CROWNWARD_SOUND_ENGINE__';
const soundGlobal = globalThis as unknown as Record<string, SoundEngine | undefined>;
soundGlobal[SOUND_ENGINE_GLOBAL_KEY]?.dispose();

export const soundEngine = new SoundEngine();
soundGlobal[SOUND_ENGINE_GLOBAL_KEY] = soundEngine;

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    soundEngine.dispose();
  });
}
