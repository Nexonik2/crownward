export type MonarchGender = 'king' | 'queen';
export type RoyalKitId = 'crossbow' | 'longbow' | 'warstaff';
export type ExpeditionId =
  | 'elven_greatwood'
  | 'spartan_sun_gorge'
  | 'orc_war_marsh'
  | 'wizard_ember_spire';
export type FactionId = 'crownward' | 'sylvan' | 'solar' | 'orcs' | 'pyre';

export const ALL_FACTION_IDS: FactionId[] = [
  'crownward',
  'sylvan',
  'solar',
  'orcs',
  'pyre',
];

export const STARTER_FACTIONS: FactionId[] = ['crownward'];

export type CommanderId =
  | 'monarch'
  | 'aurelia'
  | 'lyra'
  | 'oakheart'
  | 'leos'
  | 'solon'
  | 'grimgut'
  | 'tinkerspark'
  | 'ignis'
  | 'vex';

export const ALL_COMMANDER_IDS: CommanderId[] = [
  'monarch',
  'aurelia',
  'lyra',
  'oakheart',
  'leos',
  'solon',
  'grimgut',
  'tinkerspark',
  'ignis',
  'vex',
];

export const STARTER_COMMANDERS: CommanderId[] = ['monarch'];

export type CastleBuildingId =
  | 'keep'
  | 'forge'
  | 'masons'
  | 'warCollege'
  | 'treasury'
  | 'spire';

export type CardId =
  // Humans (8)
  | 'guard'
  | 'squire_trio'
  | 'royal_cleric'
  | 'sun_knight'
  | 'arrow_rain'
  | 'frost_nova'
  | 'human_shrine'
  | 'human_arbalest'
  // Elves (8)
  | 'elf_sprites'
  | 'elf_archer'
  | 'elf_dancer'
  | 'elf_stag'
  | 'elf_treant'
  | 'elf_volley'
  | 'elf_watchtower'
  | 'elf_shadow_archer'
  // Spartans (8)
  | 'spartan_hoplites'
  | 'spartan_javelin'
  | 'spartan_captain'
  | 'spartan_chariot'
  | 'spartan_ballista'
  | 'spartan_flare'
  | 'spartan_turret'
  | 'spartan_oracle'
  // Orcs (8)
  | 'goblin_swarm'
  | 'crossbow'
  | 'sapper_duo'
  | 'orc_brute'
  | 'warlord'
  | 'barrel_roll'
  | 'orc_hut'
  | 'orc_bombardier'
  // Wizards (8)
  | 'wiz_sparks'
  | 'wiz_pyro'
  | 'wiz_prism'
  | 'wiz_golem'
  | 'wiz_phoenix'
  | 'wiz_fireball'
  | 'wiz_manawell'
  | 'wiz_arcanist';

export const ALL_CARD_IDS: CardId[] = [
  // Humans (8)
  'guard',
  'squire_trio',
  'royal_cleric',
  'sun_knight',
  'arrow_rain',
  'frost_nova',
  'human_shrine',
  'human_arbalest',
  // Elves (8)
  'elf_sprites',
  'elf_archer',
  'elf_dancer',
  'elf_stag',
  'elf_treant',
  'elf_volley',
  'elf_watchtower',
  'elf_shadow_archer',
  // Spartans (8)
  'spartan_hoplites',
  'spartan_javelin',
  'spartan_captain',
  'spartan_chariot',
  'spartan_ballista',
  'spartan_flare',
  'spartan_turret',
  'spartan_oracle',
  // Orcs (8)
  'goblin_swarm',
  'crossbow',
  'sapper_duo',
  'orc_brute',
  'warlord',
  'barrel_roll',
  'orc_hut',
  'orc_bombardier',
  // Wizards (8)
  'wiz_sparks',
  'wiz_pyro',
  'wiz_prism',
  'wiz_golem',
  'wiz_phoenix',
  'wiz_fireball',
  'wiz_manawell',
  'wiz_arcanist',
];

export const PRESTIGE_CARD_BY_FACTION: Record<FactionId, CardId> = {
  crownward: 'human_arbalest',
  sylvan: 'elf_shadow_archer',
  solar: 'spartan_oracle',
  orcs: 'orc_bombardier',
  pyre: 'wiz_arcanist',
};

export const MAX_DECK_SIZE = 8;

export function getRequiredDeckSize(unlockedCardCount: number): number {
  return Math.min(MAX_DECK_SIZE, Math.max(0, unlockedCardCount));
}

export const STARTER_CARDS: CardId[] = [
  'guard',
  'squire_trio',
  'royal_cleric',
  'arrow_rain',
  'frost_nova',
];

export const ALL_ASCENDED_PERK_IDS = [
  // 10 Pure Faction Ascended
  'asc_human_holy_aura',
  'asc_human_crown_judgment',
  'asc_elf_phantom_volley',
  'asc_elf_heartwood_snare',
  'asc_spartan_testudo_deflect',
  'asc_spartan_sun_phalanx',
  'asc_orc_unstoppable_stampede',
  'asc_orc_scrap_encore',
  'asc_wiz_arcane_echo',
  'asc_wiz_supernova_conflux',
  // 8 Mixed / Duo Ascended
  'asc_mix_dawnstar_wardens',
  'asc_mix_aegis_phalanx',
  'asc_mix_brimstone_warband',
  'asc_mix_sun_piercer',
  'asc_mix_volatile_vanguard',
  'asc_mix_spellblade_swarm',
  'asc_mix_siege_engineers',
  'asc_mix_titans_bastion',
] as const;

export type AscendedPerkId = (typeof ALL_ASCENDED_PERK_IDS)[number];

const VALID_ASCENDED_PERK_IDS = new Set<string>(ALL_ASCENDED_PERK_IDS);

export const ALL_RELIC_IDS = [
  'relic_dewdrop_vial',
  'relic_oak_heartwood',
  'relic_starleaf_quiver',
  'relic_sunforged_horn',
  'relic_bronze_aegis',
  'relic_solar_lens',
  'relic_marsh_powderhorn',
  'relic_iron_war_drum',
  'relic_goblin_satchel',
  'relic_ember_hourglass',
  'relic_arcane_conduit',
  'relic_phoenix_feather',
  'relic_crown_of_dawn',
] as const;

export const AWAKENABLE_CARD_IDS: CardId[] = [
  'sun_knight',
  'elf_archer',
  'spartan_captain',
  'orc_brute',
  'wiz_pyro',
];

const VALID_AWAKENABLE_CARD_IDS = new Set<CardId>(AWAKENABLE_CARD_IDS);

export type RelicId = (typeof ALL_RELIC_IDS)[number];

export const VALID_RELIC_IDS = new Set<string>(ALL_RELIC_IDS);

export function getMaxEquippedRelics(keepLevel: number): number {
  return keepLevel >= 4 ? 3 : 2;
}

export type ResourceKey = 'coins' | 'wood' | 'stone' | 'gems';

export interface Resources {
  coins: number;
  wood: number;
  stone: number;
  gems: number;
}

export interface SavedRunCheckpoint {
  expeditionId: ExpeditionId;
  waveNumber: number; // next wave to fight (1..100)
  startWave: number;
  keepHp: number;
  keepMaxHp: number;
  ownedPerks: Record<string, number>;
  harvested: Resources;
  bankedHarvested?: Resources; // Pass 4: cumulative loot already credited to save.resources
  phoenixFeatherUsed?: boolean; // Pass 4: once-per-run Phoenix Feather revive consumed
  cardMutations?: RunCardMutation[]; // Pass 9: Alchemist Lab mutations (at most 1 active mutation per cardId)
  activeCurses?: string[]; // Pass 9: Active Curse IDs (max 6, deduplicated VALID_CURSE_IDS)
  swiftClearManaBonus?: number; // Pass 9: Pending +0.5 Swift Clear starting mana carryover into waveNumber
  runScore: number;
  enemiesKilled: number;
}

export const VALID_CURSE_IDS = [
  'curse_swift_march',
  'curse_iron_hide',
  'curse_relentless_tide',
  'curse_siege_pressure',
  'curse_thorn_brambles',
  'curse_heavy_coffers',
  'curse_volatile_elites',
  'curse_vanguard_escort',
] as const;

export const VALID_ALCHEMIST_BUFF_IDS = [
  'u_mana_minus1',
  'u_plus1_spawn',
  'u_dmg_45',
  'u_hp_55',
  'u_ignite',
  'u_spd_35',
  'u_death_kb',
  's_mana_minus1',
  's_echo_60',
  's_rad45_dmg35',
  's_stun_18',
  'b_mana_minus1',
  'b_life_hp60',
  'b_pulse_45',
  'b_expire_guards',
] as const;

export const VALID_ALCHEMIST_DRAWBACK_IDS = [
  'd_u_hp_minus22',
  'd_u_spd_minus18',
  'd_u_mana_plus1',
  'd_u_atkspd_minus20',
  'd_u_open_dmg20',
  'd_s_delay_06',
  'd_s_rad_minus20',
  'd_s_keep_hp3',
  'd_b_hp_minus30',
  'd_b_mana_plus1',
  'd_b_backhalf_only',
] as const;

const VALID_CURSE_SET = new Set<string>(VALID_CURSE_IDS);
const VALID_ALCHEMIST_BUFF_SET = new Set<string>(VALID_ALCHEMIST_BUFF_IDS);
const VALID_ALCHEMIST_DRAWBACK_SET = new Set<string>(VALID_ALCHEMIST_DRAWBACK_IDS);

export interface RunCardMutation {
  cardId: CardId;
  buffId: string;
  drawbackId: string;
  waveApplied: number;
}

export interface SaveDataV1 {
  version: 1;
  monarchGender: MonarchGender;
  equippedKit: RoyalKitId;
  equippedCommander: CommanderId;
  equippedBlessings: string[];
  resources: Resources;
  castleLevels: Record<CastleBuildingId, number>;
  factionMasteryLevels: Record<FactionId, number>;
  ownedRelics: Record<string, number>;
  equippedRelics: string[];
  relicPityCounter: number;
  expeditionStars: Record<ExpeditionId, number>;
  expeditionBestWave: Record<ExpeditionId, number>;
  unlockedFactions: FactionId[];
  unlockedCommanders: CommanderId[];
  unlockedCards: CardId[];
  cardLevels: Record<CardId, number>;
  equippedDeck: CardId[];
  awakenedCards: CardId[];
  cardAspectChoice: Partial<Record<CardId, 'A' | 'B'>>;
  activeRun: SavedRunCheckpoint | null;
  stats: {
    runsCompleted: number;
    totalWavesCleared: number;
    totalEnemiesDefeated: number;
    gatesBroken: number;
    spellsCast: number;
    critsTriggered: number;
    bestRunScore: number;
    cumulativeExpeditionScore: number;
  };
  userAudioMuted: boolean; // legacy compatibility mirror: userMusicMuted && userSfxMuted
  userMusicMuted: boolean;
  userSfxMuted: boolean;
  musicVolume: number;
  sfxVolume: number;
  discoveredAscendedIds: string[];
  castleHintDismissed: boolean;
  tutorialCompleted: boolean;
}

export function getStarsForWave(bestWave: number): number {
  if (bestWave >= 100) return 3;
  if (bestWave >= 50) return 2;
  if (bestWave >= 20) return 1;
  return 0;
}

function createDefaultCardLevels(): Record<CardId, number> {
  const levels = {} as Record<CardId, number>;
  for (const id of ALL_CARD_IDS) {
    levels[id] = 1;
  }
  return levels;
}

export function createDefaultSave(): SaveDataV1 {
  return {
    version: 1,
    monarchGender: 'king',
    equippedKit: 'crossbow',
    equippedCommander: 'monarch',
    equippedBlessings: [],
    resources: {
      coins: 60,
      wood: 25,
      stone: 15,
      gems: 0,
    },
    castleLevels: {
      keep: 1,
      forge: 1,
      masons: 1,
      warCollege: 1,
      treasury: 1,
      spire: 1,
    },
    factionMasteryLevels: {
      crownward: 1,
      sylvan: 1,
      solar: 1,
      orcs: 1,
      pyre: 1,
    },
    ownedRelics: {},
    equippedRelics: [],
    relicPityCounter: 0,
    expeditionStars: {
      elven_greatwood: 0,
      spartan_sun_gorge: 0,
      orc_war_marsh: 0,
      wizard_ember_spire: 0,
    },
    expeditionBestWave: {
      elven_greatwood: 0,
      spartan_sun_gorge: 0,
      orc_war_marsh: 0,
      wizard_ember_spire: 0,
    },
    unlockedFactions: [...STARTER_FACTIONS],
    unlockedCommanders: [...STARTER_COMMANDERS],
    unlockedCards: [...STARTER_CARDS],
    cardLevels: createDefaultCardLevels(),
    equippedDeck: [...STARTER_CARDS],
    awakenedCards: [],
    cardAspectChoice: {},
    activeRun: null,
    stats: {
      runsCompleted: 0,
      totalWavesCleared: 0,
      totalEnemiesDefeated: 0,
      gatesBroken: 0,
      spellsCast: 0,
      critsTriggered: 0,
      bestRunScore: 0,
      cumulativeExpeditionScore: 0,
    },
    userAudioMuted: false,
    userMusicMuted: false,
    userSfxMuted: false,
    musicVolume: 1.0,
    sfxVolume: 1.0,
    discoveredAscendedIds: [],
    castleHintDismissed: false,
    tutorialCompleted: false,
  };
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(val)));
}

function clampVolume(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.min(1, val));
}

function isValidCardId(id: unknown): id is CardId {
  return typeof id === 'string' && (ALL_CARD_IDS as string[]).includes(id);
}

function isValidFactionId(id: unknown): id is FactionId {
  return typeof id === 'string' && (ALL_FACTION_IDS as string[]).includes(id);
}

function isValidCommanderId(id: unknown): id is CommanderId {
  return typeof id === 'string' && (ALL_COMMANDER_IDS as string[]).includes(id);
}

const LEGACY_EXPEDITION_ID_MAP: Record<string, ExpeditionId> = {
  timber_camp: 'elven_greatwood',
  granite_quarry: 'spartan_sun_gorge',
  sunken_mint: 'orc_war_marsh',
  crystal_spire: 'wizard_ember_spire',
};

const LEGACY_BLESSING_ID_MAP: Record<string, string> = {
  starting_gold: 'royal_purse',
  swift_boots: 'windstride_crest',
  bastion_ward: 'masonry_ward',
  gem_magnet: 'crown_tithe',
};

const VALID_BLESSING_IDS = new Set([
  'royal_purse',
  'windstride_crest',
  'masonry_ward',
  'crown_tithe',
]);

function isValidExpeditionId(id: unknown): id is ExpeditionId {
  return (
    id === 'elven_greatwood' ||
    id === 'spartan_sun_gorge' ||
    id === 'orc_war_marsh' ||
    id === 'wizard_ember_spire'
  );
}

function normalizeExpeditionId(id: unknown): ExpeditionId | null {
  if (isValidExpeditionId(id)) return id;
  if (typeof id === 'string' && id in LEGACY_EXPEDITION_ID_MAP) {
    return LEGACY_EXPEDITION_ID_MAP[id];
  }
  return null;
}

function migrateBlessings(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const mapped = LEGACY_BLESSING_ID_MAP[entry] ?? entry;
    if (!VALID_BLESSING_IDS.has(mapped) || seen.has(mapped)) continue;
    seen.add(mapped);
    out.push(mapped);
    if (out.length >= 3) break;
  }
  return out;
}

export function parseSavedRunCheckpoint(raw: unknown): SavedRunCheckpoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<SavedRunCheckpoint>;
  const expeditionId = normalizeExpeditionId(obj.expeditionId);
  if (!expeditionId) return null;
  if (
    typeof obj.waveNumber !== 'number' ||
    !Number.isFinite(obj.waveNumber) ||
    obj.waveNumber < 1
  ) {
    return null;
  }
  const waveNumber = Math.min(100, Math.floor(obj.waveNumber));
  const startWave = clampInt(obj.startWave, 1, 90, 1);
  const keepMaxHp = clampInt(obj.keepMaxHp, 100, 9999999, 1000);
  const keepHp = clampInt(obj.keepHp, 1, keepMaxHp, keepMaxHp);

  const ownedPerks: Record<string, number> = {};
  if (obj.ownedPerks && typeof obj.ownedPerks === 'object') {
    for (const [k, v] of Object.entries(obj.ownedPerks)) {
      if (typeof k === 'string' && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        ownedPerks[k] = clampInt(v, 1, 15, 1);
      }
    }
  }

  const h = (obj.harvested ?? {}) as Partial<Resources>;
  let bankedHarvested: Resources | undefined;
  if (obj.bankedHarvested && typeof obj.bankedHarvested === 'object') {
    const bh = obj.bankedHarvested as Partial<Resources>;
    bankedHarvested = {
      coins: clampInt(bh.coins, 0, 9999999, 0),
      wood: clampInt(bh.wood, 0, 9999999, 0),
      stone: clampInt(bh.stone, 0, 9999999, 0),
      gems: clampInt(bh.gems, 0, 9999999, 0),
    };
  }

  const checkpoint: SavedRunCheckpoint = {
    expeditionId,
    waveNumber,
    startWave,
    keepHp,
    keepMaxHp,
    ownedPerks,
    harvested: {
      coins: clampInt(h.coins, 0, 9999999, 0),
      wood: clampInt(h.wood, 0, 9999999, 0),
      stone: clampInt(h.stone, 0, 9999999, 0),
      gems: clampInt(h.gems, 0, 9999999, 0),
    },
    runScore: clampInt(obj.runScore, 0, 99999999, 0),
    enemiesKilled: clampInt(obj.enemiesKilled, 0, 9999999, 0),
  };
  if (bankedHarvested !== undefined) {
    checkpoint.bankedHarvested = bankedHarvested;
  }
  if (obj.phoenixFeatherUsed !== undefined) {
    checkpoint.phoenixFeatherUsed = Boolean(obj.phoenixFeatherUsed);
  }
  if (Array.isArray(obj.cardMutations)) {
    const byCard = new Map<CardId, RunCardMutation>();
    for (const entry of obj.cardMutations) {
      if (!entry || typeof entry !== 'object') continue;
      const m = entry as Partial<RunCardMutation>;
      if (
        !isValidCardId(m.cardId) ||
        typeof m.buffId !== 'string' ||
        !VALID_ALCHEMIST_BUFF_SET.has(m.buffId) ||
        typeof m.drawbackId !== 'string' ||
        !VALID_ALCHEMIST_DRAWBACK_SET.has(m.drawbackId)
      ) {
        continue;
      }
      const waveApplied = clampInt(m.waveApplied, 1, 100, 1);
      // Keep latest valid entry per cardId (re-assigning moves it to the end with updated order)
      if (byCard.has(m.cardId)) {
        byCard.delete(m.cardId);
      }
      byCard.set(m.cardId, {
        cardId: m.cardId,
        buffId: m.buffId,
        drawbackId: m.drawbackId,
        waveApplied,
      });
    }
    checkpoint.cardMutations = Array.from(byCard.values());
  }
  if (Array.isArray(obj.activeCurses)) {
    const seenCurses = new Set<string>();
    const activeCurses: string[] = [];
    for (const c of obj.activeCurses) {
      if (typeof c === 'string' && VALID_CURSE_SET.has(c) && !seenCurses.has(c)) {
        seenCurses.add(c);
        activeCurses.push(c);
        if (activeCurses.length >= 6) break;
      }
    }
    checkpoint.activeCurses = activeCurses;
  }
  if (typeof obj.swiftClearManaBonus === 'number' && Number.isFinite(obj.swiftClearManaBonus)) {
    checkpoint.swiftClearManaBonus = Math.max(0, Math.min(5, obj.swiftClearManaBonus));
  }
  return checkpoint;
}

/**
 * Safely parses and migrates legacy or partial save JSON without throwing.
 */
export function parseAndMigrateSave(raw: string | null | undefined): SaveDataV1 {
  const def = createDefaultSave();
  if (!raw || typeof raw !== 'string' || raw.trim().length === 0) {
    return def;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<SaveDataV1>;
    if (!parsed || typeof parsed !== 'object') return def;

    const monarchGender: MonarchGender =
      parsed.monarchGender === 'queen' ? 'queen' : 'king';
    const equippedKit: RoyalKitId =
      parsed.equippedKit === 'longbow' || parsed.equippedKit === 'warstaff'
        ? parsed.equippedKit
        : 'crossbow';

    const res = parsed.resources ?? ({} as Partial<Resources>);
    const levels = parsed.castleLevels ?? ({} as Partial<Record<CastleBuildingId, number>>);
    const stars = (parsed.expeditionStars ?? {}) as Record<string, unknown>;
    const bestWaves = (parsed.expeditionBestWave ?? {}) as Record<string, unknown>;
    const stats = parsed.stats ?? ({} as Partial<SaveDataV1['stats']>);

    const castleLevels: Record<CastleBuildingId, number> = {
      keep: clampInt(levels.keep, 1, 5, 1),
      forge: clampInt(levels.forge, 1, 5, 1),
      masons: clampInt(levels.masons, 1, 5, 1),
      warCollege: clampInt(levels.warCollege, 1, 5, 1),
      treasury: clampInt(levels.treasury, 1, 5, 1),
      spire: clampInt(levels.spire, 1, 5, 1),
    };

    const rawMastery = (parsed.factionMasteryLevels ?? {}) as Partial<Record<FactionId, unknown>>;
    const factionMasteryLevels = {} as Record<FactionId, number>;
    for (const fid of ALL_FACTION_IDS) {
      factionMasteryLevels[fid] = clampInt(rawMastery[fid], 1, 5, 1);
    }

    const ownedRelics: Record<string, number> = {};
    if (parsed.ownedRelics && typeof parsed.ownedRelics === 'object') {
      for (const [k, v] of Object.entries(parsed.ownedRelics)) {
        if (VALID_RELIC_IDS.has(k) && typeof v === 'number' && Number.isFinite(v)) {
          ownedRelics[k] = clampInt(v, 1, 3, 1);
        }
      }
    }

    const maxEquippedRelics = getMaxEquippedRelics(castleLevels.keep);
    const equippedRelics: string[] = [];
    if (Array.isArray(parsed.equippedRelics)) {
      const seenRelics = new Set<string>();
      for (const id of parsed.equippedRelics) {
        if (
          typeof id === 'string' &&
          VALID_RELIC_IDS.has(id) &&
          Object.prototype.hasOwnProperty.call(ownedRelics, id) &&
          !seenRelics.has(id)
        ) {
          seenRelics.add(id);
          equippedRelics.push(id);
          if (equippedRelics.length >= maxEquippedRelics) break;
        }
      }
    }

    const relicPityCounter = clampInt(parsed.relicPityCounter, 0, 999, 0);

    // Ensure equipped kit matches unlocked forge level
    let safeKit = equippedKit;
    if (safeKit === 'longbow' && castleLevels.forge < 2) safeKit = 'crossbow';
    if (safeKit === 'warstaff' && castleLevels.forge < 3) safeKit = 'crossbow';

    const equippedBlessings = migrateBlessings(parsed.equippedBlessings);

    // Migrate unlocked factions & commanders (always include starters)
    const factionSet = new Set<FactionId>(STARTER_FACTIONS);
    if (Array.isArray(parsed.unlockedFactions)) {
      for (const f of parsed.unlockedFactions) {
        if (isValidFactionId(f)) factionSet.add(f);
      }
    }
    const unlockedFactions = ALL_FACTION_IDS.filter((f) => factionSet.has(f));

    const cmdSet = new Set<CommanderId>(STARTER_COMMANDERS);
    if (Array.isArray(parsed.unlockedCommanders)) {
      for (const c of parsed.unlockedCommanders) {
        if (isValidCommanderId(c)) cmdSet.add(c);
      }
    }
    const unlockedCommanders = ALL_COMMANDER_IDS.filter((c) => cmdSet.has(c));

    const equippedCommander: CommanderId =
      isValidCommanderId(parsed.equippedCommander) && cmdSet.has(parsed.equippedCommander)
        ? parsed.equippedCommander
        : 'monarch';

    // Migrate unlocked cards (always include starters + Hall Lv.4+ Prestige units)
    const unlockedSet = new Set<CardId>(STARTER_CARDS);
    if (Array.isArray(parsed.unlockedCards)) {
      for (const id of parsed.unlockedCards) {
        if (isValidCardId(id)) unlockedSet.add(id);
      }
    }
    for (const fid of ALL_FACTION_IDS) {
      if (factionMasteryLevels[fid] >= 4) {
        unlockedSet.add(PRESTIGE_CARD_BY_FACTION[fid]);
      }
    }
    const unlockedCards = ALL_CARD_IDS.filter((id) => unlockedSet.has(id));

    // Migrate card levels
    const rawCardLevels = (parsed.cardLevels ?? {}) as Partial<Record<CardId, number>>;
    const cardLevels = createDefaultCardLevels();
    for (const id of ALL_CARD_IDS) {
      cardLevels[id] = clampInt(rawCardLevels[id], 1, 5, 1);
    }

    // Migrate equipped deck (valid subset of unlockedCards, 0..8 cards; auto-seed only if missing)
    let equippedDeck: CardId[] = [];
    if (Array.isArray(parsed.equippedDeck)) {
      const seen = new Set<CardId>();
      for (const id of parsed.equippedDeck) {
        if (isValidCardId(id) && unlockedSet.has(id) && !seen.has(id)) {
          seen.add(id);
          equippedDeck.push(id);
        }
      }
    } else {
      for (const id of unlockedCards) {
        if (!equippedDeck.includes(id)) equippedDeck.push(id);
        if (equippedDeck.length >= 6) break;
      }
    }
    equippedDeck = equippedDeck.slice(0, MAX_DECK_SIZE);

    const awakenedCards: CardId[] = [];
    if (Array.isArray(parsed.awakenedCards)) {
      const seenAwakened = new Set<CardId>();
      for (const id of parsed.awakenedCards) {
        if (
          isValidCardId(id) &&
          unlockedSet.has(id) &&
          VALID_AWAKENABLE_CARD_IDS.has(id) &&
          !seenAwakened.has(id)
        ) {
          seenAwakened.add(id);
          awakenedCards.push(id);
        }
      }
    }

    const cardAspectChoice: Partial<Record<CardId, 'A' | 'B'>> = {};
    if (parsed.cardAspectChoice && typeof parsed.cardAspectChoice === 'object') {
      for (const [k, v] of Object.entries(parsed.cardAspectChoice)) {
        if (isValidCardId(k) && (v === 'A' || v === 'B')) {
          cardAspectChoice[k] = v;
        }
      }
    }

    const expeditionBestWave: Record<ExpeditionId, number> = {
      elven_greatwood: Math.max(
        clampInt(bestWaves.elven_greatwood, 0, 100, 0),
        clampInt(bestWaves.timber_camp, 0, 100, 0)
      ),
      spartan_sun_gorge: Math.max(
        clampInt(bestWaves.spartan_sun_gorge, 0, 100, 0),
        clampInt(bestWaves.granite_quarry, 0, 100, 0)
      ),
      orc_war_marsh: Math.max(
        clampInt(bestWaves.orc_war_marsh, 0, 100, 0),
        clampInt(bestWaves.sunken_mint, 0, 100, 0)
      ),
      wizard_ember_spire: Math.max(
        clampInt(bestWaves.wizard_ember_spire, 0, 100, 0),
        clampInt(bestWaves.crystal_spire, 0, 100, 0)
      ),
    };

    const expeditionStars: Record<ExpeditionId, number> = {
      elven_greatwood: Math.max(
        clampInt(stars.elven_greatwood, 0, 3, 0),
        clampInt(stars.timber_camp, 0, 3, 0),
        getStarsForWave(expeditionBestWave.elven_greatwood)
      ),
      spartan_sun_gorge: Math.max(
        clampInt(stars.spartan_sun_gorge, 0, 3, 0),
        clampInt(stars.granite_quarry, 0, 3, 0),
        getStarsForWave(expeditionBestWave.spartan_sun_gorge)
      ),
      orc_war_marsh: Math.max(
        clampInt(stars.orc_war_marsh, 0, 3, 0),
        clampInt(stars.sunken_mint, 0, 3, 0),
        getStarsForWave(expeditionBestWave.orc_war_marsh)
      ),
      wizard_ember_spire: Math.max(
        clampInt(stars.wizard_ember_spire, 0, 3, 0),
        clampInt(stars.crystal_spire, 0, 3, 0),
        getStarsForWave(expeditionBestWave.wizard_ember_spire)
      ),
    };

    const legacyMuted = Boolean(parsed.userAudioMuted);
    const legacyMusicMuted =
      typeof parsed.userMusicMuted === 'boolean' ? parsed.userMusicMuted : legacyMuted;
    const legacySfxMuted =
      typeof parsed.userSfxMuted === 'boolean' ? parsed.userSfxMuted : legacyMuted;
    const musicVolume = clampVolume(parsed.musicVolume, legacyMusicMuted ? 0 : 1);
    const sfxVolume = clampVolume(parsed.sfxVolume, legacySfxMuted ? 0 : 1);
    const userMusicMuted = musicVolume <= 0.001;
    const userSfxMuted = sfxVolume <= 0.001;
    const userAudioMuted = userMusicMuted && userSfxMuted;

    const discoveredAscendedIds: string[] = [];
    if (Array.isArray(parsed.discoveredAscendedIds)) {
      const seenAsc = new Set<string>();
      for (const id of parsed.discoveredAscendedIds) {
        if (typeof id === 'string' && VALID_ASCENDED_PERK_IDS.has(id) && !seenAsc.has(id)) {
          seenAsc.add(id);
          discoveredAscendedIds.push(id);
        }
      }
    }
    const castleHintDismissed =
      typeof parsed.castleHintDismissed === 'boolean' ? parsed.castleHintDismissed : false;
    const parsedRuns = clampInt(stats.runsCompleted, 0, 999999, 0);
    const parsedWaves = clampInt(stats.totalWavesCleared, 0, 999999, 0);
    const tutorialCompleted =
      typeof parsed.tutorialCompleted === 'boolean'
        ? parsed.tutorialCompleted
        : parsedRuns > 0 || parsedWaves > 0;

    return {
      version: 1,
      monarchGender,
      equippedKit: safeKit,
      equippedCommander,
      equippedBlessings,
      resources: {
        coins: clampInt(res.coins, 0, 9999999, def.resources.coins),
        wood: clampInt(res.wood, 0, 9999999, def.resources.wood),
        stone: clampInt(res.stone, 0, 9999999, def.resources.stone),
        gems: clampInt(res.gems, 0, 9999999, def.resources.gems),
      },
      castleLevels,
      factionMasteryLevels,
      ownedRelics,
      equippedRelics,
      relicPityCounter,
      expeditionStars,
      expeditionBestWave,
      unlockedFactions,
      unlockedCommanders,
      unlockedCards,
      cardLevels,
      equippedDeck,
      awakenedCards,
      cardAspectChoice,
      activeRun: parseSavedRunCheckpoint(parsed.activeRun),
      stats: {
        runsCompleted: parsedRuns,
        totalWavesCleared: parsedWaves,
        totalEnemiesDefeated: clampInt(stats.totalEnemiesDefeated, 0, 99999999, 0),
        gatesBroken: clampInt(stats.gatesBroken, 0, 999999, 0),
        spellsCast: clampInt(stats.spellsCast, 0, 999999, 0),
        critsTriggered: clampInt(stats.critsTriggered, 0, 9999999, 0),
        bestRunScore: clampInt(stats.bestRunScore, 0, 99999999, 0),
        cumulativeExpeditionScore: clampInt(
          stats.cumulativeExpeditionScore,
          0,
          999999999,
          0
        ),
      },
      userAudioMuted,
      userMusicMuted,
      userSfxMuted,
      musicVolume,
      sfxVolume,
      discoveredAscendedIds,
      castleHintDismissed,
      tutorialCompleted,
    };
  } catch {
    return def;
  }
}

export function computeKingdomScore(save: SaveDataV1): number {
  const levelSum = Object.values(save.castleLevels).reduce((a, b) => a + b, 0);
  const castleBonus = Math.max(0, levelSum - 6) * 150;
  const starSum = Object.values(save.expeditionStars).reduce((a, b) => a + b, 0);
  const starBonus = starSum * 250;
  const unlockedBonus = Math.max(0, save.unlockedCards.length - STARTER_CARDS.length) * 120;
  const cardLevelSum = Object.values(save.cardLevels).reduce((a, b) => a + b, 0);
  const cardBonus = Math.max(0, cardLevelSum - ALL_CARD_IDS.length) * 80;
  return Math.max(
    0,
    Math.floor(save.stats.cumulativeExpeditionScore + castleBonus + starBonus + unlockedBonus + cardBonus)
  );
}
