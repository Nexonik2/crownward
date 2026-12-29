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
  // Humans (7)
  | 'guard'
  | 'squire_trio'
  | 'royal_cleric'
  | 'sun_knight'
  | 'arrow_rain'
  | 'frost_nova'
  | 'human_shrine'
  // Elves (7)
  | 'elf_sprites'
  | 'elf_archer'
  | 'elf_dancer'
  | 'elf_stag'
  | 'elf_treant'
  | 'elf_volley'
  | 'elf_watchtower'
  // Spartans (7)
  | 'spartan_hoplites'
  | 'spartan_javelin'
  | 'spartan_captain'
  | 'spartan_chariot'
  | 'spartan_ballista'
  | 'spartan_flare'
  | 'spartan_turret'
  // Orcs (7)
  | 'goblin_swarm'
  | 'crossbow'
  | 'sapper_duo'
  | 'orc_brute'
  | 'warlord'
  | 'barrel_roll'
  | 'orc_hut'
  // Wizards (7)
  | 'wiz_sparks'
  | 'wiz_pyro'
  | 'wiz_prism'
  | 'wiz_golem'
  | 'wiz_phoenix'
  | 'wiz_fireball'
  | 'wiz_manawell';

export const ALL_CARD_IDS: CardId[] = [
  // Humans (7)
  'guard',
  'squire_trio',
  'royal_cleric',
  'sun_knight',
  'arrow_rain',
  'frost_nova',
  'human_shrine',
  // Elves (7)
  'elf_sprites',
  'elf_archer',
  'elf_dancer',
  'elf_stag',
  'elf_treant',
  'elf_volley',
  'elf_watchtower',
  // Spartans (7)
  'spartan_hoplites',
  'spartan_javelin',
  'spartan_captain',
  'spartan_chariot',
  'spartan_ballista',
  'spartan_flare',
  'spartan_turret',
  // Orcs (7)
  'goblin_swarm',
  'crossbow',
  'sapper_duo',
  'orc_brute',
  'warlord',
  'barrel_roll',
  'orc_hut',
  // Wizards (7)
  'wiz_sparks',
  'wiz_pyro',
  'wiz_prism',
  'wiz_golem',
  'wiz_phoenix',
  'wiz_fireball',
  'wiz_manawell',
];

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
  runScore: number;
  enemiesKilled: number;
}

export interface SaveDataV1 {
  version: 1;
  monarchGender: MonarchGender;
  equippedKit: RoyalKitId;
  equippedCommander: CommanderId;
  equippedBlessings: string[];
  resources: Resources;
  castleLevels: Record<CastleBuildingId, number>;
  expeditionStars: Record<ExpeditionId, number>;
  expeditionBestWave: Record<ExpeditionId, number>;
  unlockedFactions: FactionId[];
  unlockedCommanders: CommanderId[];
  unlockedCards: CardId[];
  cardLevels: Record<CardId, number>;
  equippedDeck: CardId[];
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
    castleHintDismissed: false,
    tutorialCompleted: false,
  };
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(val)));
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

function parseSavedRunCheckpoint(raw: unknown): SavedRunCheckpoint | null {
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
  return {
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

    // Migrate unlocked cards (always include starters)
    const unlockedSet = new Set<CardId>(STARTER_CARDS);
    if (Array.isArray(parsed.unlockedCards)) {
      for (const id of parsed.unlockedCards) {
        if (isValidCardId(id)) unlockedSet.add(id);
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
    const userMusicMuted =
      typeof parsed.userMusicMuted === 'boolean' ? parsed.userMusicMuted : legacyMuted;
    const userSfxMuted =
      typeof parsed.userSfxMuted === 'boolean' ? parsed.userSfxMuted : legacyMuted;
    const userAudioMuted = userMusicMuted && userSfxMuted;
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
      expeditionStars,
      expeditionBestWave,
      unlockedFactions,
      unlockedCommanders,
      unlockedCards,
      cardLevels,
      equippedDeck,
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
