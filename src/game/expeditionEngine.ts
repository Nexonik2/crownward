import {
  advanceWalkState,
  AttackAnimStyle,
  BOSS_WALK_ANIM,
  clearTintedSheetCache,
  drawAnimatedAttackSprite,
  drawAnimatedWalkSprite,
  drawCompositeFlashMask,
  drawKOUnitSprite,
  ENEMY_WALK_ANIM,
  getOutlinedStaticSprite,
  getShieldBubbleStamp,
  getTeamRingStamp,
  isOutlinedSheetCached,
  OutlinedSheetPrewarmEntry,
  prewarmOutlinedSheet,
  prewarmOutlinedSheetsAsync,
  SOLDIER_WALK_ANIM,
  SpriteTintOverlay,
  WalkAnimState,
} from './animator';
import {
  AttackSoundType,
  DamageSoundType,
  soundEngine,
  SummonArchetype,
  TargetMaterial,
} from './audio';
import { collectArenaOutlineSpecs } from './arenaPrewarm';
import {
  ActiveArchetypeSynergy,
  ActiveSynergy,
  AlchemistModifierDef,
  ArchetypeId,
  ASCENDED_PERK_DEFS,
  BATTLE_KEEP_PLATFORM_ANCHORS,
  BIOME_ENEMY_PROFILES,
  BiomeProjectileStyle,
  CARD_DEFS,
  CHARGE_FULL_DIST_PX,
  clampDecreeRarity,
  COMMANDER_DEFS,
  computeArchetypeSynergies,
  computeDeckSynergies,
  computeTreePoints,
  CURSE_DEFS,
  CURSE_LOOT_BONUS_PER_STACK,
  CurseDef,
  ENEMY_DEFS,
  ENEMY_TOWER_DEFS,
  EnemyTowerProjectileStyle,
  EnemyType,
  EXPEDITIONS,
  ExpeditionDef,
  FACTION_BATTLE_KEEP_ANCHORS,
  generateLaneWave,
  GeneratedLaneWave,
  getAlchemistModifierById,
  getBattleKeepSpriteKey,
  getCardAspectChoice,
  getCardStatsAtLevel,
  getCastleBuildingSpriteKey,
  getCurseDefById,
  getEffectiveCardDisplay,
  getEnemyGateSpriteKey,
  getFilteredDrawbacksForBuff,
  getHexFiendSpawnPlan,
  getMaxDecreeRarityForKeepLevel,
  getOverflowGrantReward,
  getPerkDefById,
  getPerkDescAtLevel,
  getRelicDropChance,
  getRelicsForWorld,
  getWaveActInfo,
  getWaveTier,
  isCardAwakened,
  LaneSpawnCluster,
  MAX_ACTIVE_CURSES,
  MAX_PERK_LEVEL,
  mixHash,
  MOUNTED_GALLOP_MAX_BONUS,
  OVERFLOW_GRANT_PERKS,
  PERK_DEFS,
  PerkDef,
  PerkRarity,
  ProjectileStyle,
  PropDef,
  RARITY_LEVEL_GAIN,
  rollAlchemistOffersForCard,
  ROYAL_KITS,
  WaveActInfo,
  WORLD_ORDER,
} from './data';
import { drawMonarchWithWeapon, drawReadyCommanderSprite } from './monarchRenderer';
import type { GameIconId } from '../ui/GameIcon';
import {
  CardId,
  CommanderId,
  ExpeditionId,
  FactionId,
  getStarsForWave,
  Resources,
  RunCardMutation,
  SaveDataV1,
  SavedRunCheckpoint,
  STARTER_CARDS,
} from './saveSchema';
import { FACTION_TURRET_SPRITE_KEYS, spriteRegistry } from './sprites';

export { collectArenaOutlineSpecs, type ArenaOutlineSpec } from './arenaPrewarm';

export function getCardSummonArchetype(cardId: CardId): SummonArchetype {
  switch (cardId) {
    case 'guard':
    case 'orc_brute':
    case 'warlord':
    case 'elf_treant':
    case 'spartan_hoplites':
    case 'spartan_captain':
    case 'wiz_golem':
      return 'tank';
    case 'goblin_swarm':
    case 'squire_trio':
    case 'elf_sprites':
    case 'elf_dancer':
    case 'wiz_sparks':
      return 'swarm';
    case 'crossbow':
    case 'elf_archer':
    case 'spartan_javelin':
    case 'spartan_ballista':
    case 'human_arbalest':
    case 'elf_shadow_archer':
    case 'spartan_oracle':
      return 'ranged';
    case 'sun_knight':
    case 'elf_stag':
    case 'spartan_chariot':
      return 'cavalry';
    case 'sapper_duo':
    case 'orc_bombardier':
      return 'siege';
    case 'wiz_pyro':
    case 'wiz_prism':
    case 'wiz_phoenix':
    case 'wiz_arcanist':
      return 'arcane';
    case 'royal_cleric':
      return 'healer';
    default:
      return 'swarm';
  }
}

export function getUnitAttackSound(u: {
  team: Team;
  unitKind: EnemyType | 'guard';
  cardId?: CardId;
  isRanged: boolean;
  isHealer: boolean;
  isSapper: boolean;
  isBoss: boolean;
  faction: FactionId;
  biomeProjectileStyle?: BiomeProjectileStyle;
}): { attack: AttackSoundType; damage: DamageSoundType } {
  if (u.isHealer) return { attack: 'heal_orb', damage: 'arcane' };
  if (u.isSapper) return { attack: 'boulder', damage: 'explosive' };

  if (u.cardId === 'orc_bombardier') return { attack: 'boulder', damage: 'explosive' };
  if (u.cardId === 'spartan_oracle') return { attack: 'javelin', damage: 'arcane' };
  if (u.cardId === 'human_arbalest') return { attack: 'crossbow', damage: 'pierce' };
  if (u.cardId === 'elf_shadow_archer') return { attack: 'bow', damage: 'pierce' };
  if (u.cardId === 'wiz_arcanist') return { attack: 'arcane', damage: 'arcane' };

  if (u.isRanged) {
    if (u.team === 'enemy' && u.biomeProjectileStyle) {
      if (u.biomeProjectileStyle === 'ember_bolt') return { attack: 'fire', damage: 'fire' };
      if (u.biomeProjectileStyle === 'sunbolt') return { attack: 'javelin', damage: 'pierce' };
      if (u.biomeProjectileStyle === 'emerald_arrow') return { attack: 'bow', damage: 'pierce' };
      if (u.biomeProjectileStyle === 'enemy_bolt') return { attack: 'crossbow', damage: 'pierce' };
    }
    if (u.cardId === 'wiz_pyro' || u.cardId === 'wiz_phoenix') {
      return { attack: 'fire', damage: 'fire' };
    }
    if (u.cardId === 'wiz_prism') {
      return { attack: 'arcane', damage: 'arcane' };
    }
    if (u.cardId === 'spartan_javelin') {
      return { attack: 'javelin', damage: 'pierce' };
    }
    if (u.cardId === 'elf_archer') {
      return { attack: 'bow', damage: 'pierce' };
    }
    if (
      u.cardId === 'crossbow' ||
      u.cardId === 'spartan_ballista' ||
      (u.team === 'enemy' && u.unitKind === 'archer')
    ) {
      return { attack: 'crossbow', damage: 'pierce' };
    }
    return { attack: 'bow', damage: 'pierce' };
  }

  if (u.isBoss || u.cardId === 'elf_treant' || u.cardId === 'wiz_golem') {
    return { attack: 'heavy_slam', damage: 'blunt' };
  }
  if (
    u.cardId === 'sun_knight' ||
    u.cardId === 'spartan_captain' ||
    u.cardId === 'warlord'
  ) {
    return { attack: 'heavy_slash', damage: 'slash' };
  }
  if (
    u.cardId === 'spartan_hoplites' ||
    u.cardId === 'elf_stag' ||
    u.cardId === 'elf_sprites'
  ) {
    return { attack: 'spear', damage: 'pierce' };
  }
  if (
    u.cardId === 'orc_brute' ||
    u.cardId === 'spartan_chariot' ||
    u.cardId === 'wiz_sparks' ||
    (u.team === 'enemy' && u.unitKind === 'orc')
  ) {
    return { attack: 'blunt', damage: 'blunt' };
  }
  if (u.cardId === 'wiz_phoenix') {
    return { attack: 'fire', damage: 'fire' };
  }
  return { attack: 'sword', damage: 'slash' };
}

export type ExpeditionPhase =
  | 'wave'
  | 'wave_clear'
  | 'perk_draft'
  | 'lab_draft'
  | 'curse_draft'
  | 'victory'
  | 'defeat';

export interface AlchemistLabOfferState {
  step: 'pick_card' | 'pick_buff' | 'pick_drawback';
  selectedCardId: CardId | null;
  buffsByCard: Partial<Record<CardId, AlchemistModifierDef[]>>;
  drawbacksByCard: Partial<Record<CardId, AlchemistModifierDef[]>>;
  selectedBuffId: string | null;
  selectedDrawbackId: string | null;
}

export type Team = 'player' | 'enemy';

export const SPELL_TRAVEL_DELAYS: Record<string, number> = {
  arrow_rain: 0.30,
  elf_volley: 0.35,
  barrel_roll: 0.55,
  wiz_fireball: 1.20,
  frost_nova: 0.00,
  spartan_flare: 0.00,
};

export const SPELL_IMPACT_SFX_LEAD: Record<string, number> = {
  arrow_rain: 0.13, // impact SFX fires at t=0.17s right as first arrows land
  elf_volley: 0.13, // impact SFX fires at t=0.22s right as first star-bolts land
};

interface PendingSpellImpact {
  cardId: CardId;
  x: number;
  y: number;
  radius: number;
  damage: number;
  cardLv: number;
  powerMult: number;
  delay: number;
  totalDelay: number;
  impactSfxLead: number;
  impactSfxPlayed: boolean;
  isEcho: boolean;
  freezeDuration: number;
  slowDuration: number;
  slowFactor: number;
  lensLv: number;
}

export interface PerkChoiceWithImpact {
  perk: PerkDef;
  rolledRarity: PerkRarity;
  levelGain: number;
  currentLevel: number;
  nextLevel: number;
  levelDesc: string;
  impactLabel: string;
  synergyLevel: 'high' | 'active' | 'future';
  isAscended?: boolean;
  isNewDiscovery?: boolean;
  ascendedComboLabel?: string;
  secondaryFactionId?: FactionId;
}

export interface OwnedPerkEntry {
  id: string;
  level: number;
  maxLevel: number;
}

export interface BossChestBanner {
  waveNumber: number;
  resources: Resources;
  checkpointNewlyUnlocked: boolean;
  relicFoundId?: string | null;
}

export interface HandCardSnapshot {
  cardId: CardId;
  level: number;
  manaCost: number;
  affordable: boolean;
  spawnCount: number;
  spawnBoosted?: boolean;
  awakened?: boolean;
  aspect?: 'A' | 'B';
}

export interface ExpeditionHudSnapshot {
  expeditionId: ExpeditionId;
  expeditionName: string;
  layoutMode: BattleLayoutMode;
  phase: ExpeditionPhase;
  waveNumber: number;
  waveTitle: string;
  isMiniboss: boolean;
  isBoss: boolean;
  isHeadstartDraft: boolean;
  showDeployHint: boolean;
  waveBanner: {
    title: string;
    subtitle: string;
    kind: 'boss' | 'miniboss';
    remainingSec: number;
  } | null;
  bestWaveSoFar: number;
  starsEarned: number;
  mana: number;
  maxMana: number;
  manaRegenRate: number;
  frenzyActive: boolean;
  frenzyReason: string;
  keepHp: number;
  keepMaxHp: number;
  gateHp: number;
  gateMaxHp: number;
  skill1Name: string;
  skill1ShortLabel: string;
  skill1Desc: string;
  skill1Cd: number;
  skill1MaxCd: number;
  showSkillHint: boolean;
  commanderId: CommanderId;
  commanderIcon: GameIconId;
  commanderName: string;
  activeSynergies: ActiveSynergy[];
  activeArchetypes: ActiveArchetypeSynergy[];
  cardMutations: RunCardMutation[];
  activeCurses: string[];
  curseLootBonusPct: number;
  curseRelicBonusPct: number;
  waveAct: WaveActInfo;
  labOffer: AlchemistLabOfferState | null;
  curseChoices: CurseDef[];
  manaSurgeActive: boolean;
  swiftClearBonusNext: number;
  hand: HandCardSnapshot[];
  nextCard: HandCardSnapshot | null;
  selectedHandIndex: number | null;
  draggingHandIndex: number | null;
  slowMoActive: boolean;
  battleSpeed: 1 | 2;
  harvested: Resources;
  lastWaveHarvest: { resources: Resources; gateBreaker: boolean } | null;
  bossChest: BossChestBanner | null;
  perkChoices: PerkChoiceWithImpact[];
  ownedPerks: OwnedPerkEntry[];
  discoveredAscendedCount: number;
  runScore: number;
  enemiesKilled: number;
  isPaused: boolean;
  enemiesRemaining: number;
  enemiesToSpawn: number;
  waveTotalEnemies: number;
  waveProgress: number; // 0..1
  overtimeCountdown: number | null; // 3, 2, 1 when approaching 32s overtime frenzy
  waveClearedBanner: { waveNumber: number; gateBreaker: boolean } | null;
  ambushUnlocked: boolean;
  keepLevel: number;
  maxDecreeRarity: PerkRarity;
  gateImmune?: boolean;
  lockedLane: 0 | 1 | null;
  lanesOpenedBanner: { title: string; subtitle: string; remainingSec: number } | null;
  waveScaling: {
    hpScale: number;
    dmgScale: number;
    speedBonusPct: number;
    heavyArmorPct: number;
    towerCount: number;
    activeTowerCount: number;
    towerName: string;
    towerTrait: string;
    biomeTraitName: string;
    biomeTraitDesc: string;
    arenaMechanicName: string;
    arenaMechanicDesc: string;
    biomeEnemies: Array<{ role: EnemyType; name: string; walkSpriteKey: string }>;
  };
}

export interface ExpeditionResult {
  expeditionId: ExpeditionId;
  victory: boolean;
  cashedOut: boolean;
  wavesCleared: number;
  bestWaveReached: number;
  starsEarned: number;
  checkpointsUnlocked: number[];
  enemiesKilled: number;
  gatesBroken: number;
  spellsCast: number;
  critsTriggered: number;
  runScore: number;
  harvested: Resources;
  unbankedDelta: Resources;
  relicsFound: string[];
  relicPityCounter: number;
}

export interface ExpeditionCallbacks {
  onHudUpdate: (snap: ExpeditionHudSnapshot) => void;
  onWaveCheckpoint: (
    checkpoint: SavedRunCheckpoint,
    clearedWave: number,
    isBossWave: boolean,
    unbankedDelta?: Resources,
    relicPityCounter?: number
  ) => void;
  onRunComplete: (result: ExpeditionResult) => void;
  onRelicFound?: (
    relicId: string,
    level: number,
    isNew: boolean,
    nextPityCounter: number
  ) => void;
  onAscendedDiscovered?: (perkId: string) => void;
}

interface BattleUnit {
  id: number;
  team: Team;
  unitKind: EnemyType | 'guard';
  name?: string;
  cardId?: CardId;
  lane: 0 | 1;
  x: number;
  y: number;
  kbVx: number;
  kbVy: number;
  hp: number;
  maxHp: number;
  shieldHp: number;
  maxShieldHp: number;
  outOfCombatTimer: number;
  rampageStacks: number;
  rampageTimer: number;
  rampageHealCd: number;
  hasteTimer: number;
  flareHasteTimer: number;
  oracleHasteTimer: number;
  drumHasteTimer?: number;
  juggernautAuraTimer?: number;
  tauntAtkSlowTimer: number;
  blitzSurgeTimer: number;
  blitzFirstHitReady: boolean;
  mutationIgnite?: boolean;
  mutationDeathKb?: boolean;
  mutationOpenVulnTimer: number;
  meleeHitCounter: number;
  defeatedHandled?: boolean;
  isElite?: boolean;
  eliteTrait?: 'frenzied' | 'armored' | 'vanguard';
  isHexFiend?: boolean;
  isAwakened?: boolean;
  ascendedAspect?: 'A' | 'B';
  markStacks: number;
  elfFirstMarkUsed?: boolean;
  arcaneCharges: number;
  phalanxLinked: boolean;
  attackCounter: number;
  chargeReady: boolean;
  chargeDistPx: number;
  burnTimer: number;
  burnDps: number;
  shatterTimer: number;
  faction: FactionId;
  firstHitShield: boolean;
  armorPct: number;
  damage: number;
  speed: number;
  attackRange: number;
  sightRange: number;
  attackCooldown: number;
  mass: number;
  radius: number;
  drawSize: number;
  splashRadius: number;
  knockbackForce: number;
  gateDmgMult: number;
  stunOnHit: number;
  chargeStunDur: number;
  isRanged: boolean;
  isSapper: boolean;
  isBoss: boolean;
  isHealer: boolean;
  isCharger: boolean;
  isMounted: boolean;
  ignoresRiver: boolean;
  isPiercing: boolean;
  targetGateOnly: boolean;
  walkSpriteKey: string;
  attackSpriteKey: string;
  fallbackWalkKey: string;
  fallbackAttackKey: string;
  placeholderTint?: string;
  biomeProjectileStyle?: BiomeProjectileStyle;
  projectileBurnDpsPct?: number;
  projectileBurnDuration?: number;
  state: 'walk' | 'attack';
  attackCd: number;
  attackElapsed: number;
  attackDuration: number;
  attackHitDealt: boolean;
  targetUnitId: number | null;
  targetBuilding: boolean;
  targetTowerId: number | null;
  targetPlayerBuildingId: number | null;
  targetCacheId: number | null;
  targetKeg?: boolean;
  aliveSec: number;
  firstHitBonusReady: boolean;
  aegisNovaTriggered: boolean;
  aegisPulseTriggered: boolean;
  slowTimer: number;
  slowFactor: number;
  stunTimer: number;
  hitFlash: number;
  spawnAnimTimer: number;
  retargetCd: number;
  solarDmgBuffTimer: number;
  anim: WalkAnimState;
  facingLeft: boolean;
  gateAttackAngle?: number;
  mergeTier: 0 | 1 | 2;
  holyAuraUsed: boolean;
  volatileVanguardTriggered: boolean;
  wasMarkedCritDefeat: boolean;
  testudoDeflectCd: number;
  syncThrustCd: number;
  titanPulseCd: number;
}

interface KOUnit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  vRot: number;
  life: number;
  maxLife: number;
  spriteKey: string;
  fallbackKey: string;
  placeholderTint?: string;
  drawSize: number;
  facingLeft: boolean;
}

interface Projectile {
  team: Team;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  targetUnitId?: number;
  targetBuilding?: 'gate' | 'keep';
  targetTowerId?: number;
  targetKeg?: boolean;
  targetCacheId?: number;
  targetPlayerBuildingId?: number;
  attackerId?: number;
  mutationIgnite?: boolean;
  isPiercing?: boolean;
  pierceMult?: number;
  pierceCap?: number;
  isEmpoweredPyro?: boolean;
  isHeal?: boolean;
  isProc?: boolean;
  isPhantomProc?: boolean;
  kind: 'arrow' | 'arcane' | 'enemy_bolt' | 'turret_bolt';
  style?: ProjectileStyle;
  damageType?: DamageSoundType;
  progress: number;
  duration: number;
  damage: number;
  slowFactor: number;
  slowDuration: number;
  splashRadius: number;
  knockbackY?: number;
  knockbackForce?: number;
  attackerCardId?: CardId;
  attackerFaction?: FactionId;
  bonusMarks?: number;
  chainCount?: number;
  chainDmgMult?: number;
  bonusVsBurnMult?: number;
  appliesShatter?: boolean;
  gateDmgMult?: number;
  burnDps?: number;
  burnDuration?: number;
}

interface DropVfx {
  kind: 'meteor' | 'keg';
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  elapsed: number;
  duration: number;
  spin: number;
  scale: number;
  shadowRadius?: number;
  showShadow?: boolean;
}

interface FrostShardVfx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  size: number;
  life: number;
  maxLife: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  text?: string;
}

interface RingEffect {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
  isFrostSnowflake?: boolean;
}

interface StarburstEffect {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  rays: number;
  rotation: number;
}

interface VictoryHopUnit {
  x: number;
  y: number;
  drawSize: number;
  spriteKey: string;
  fallbackKey: string;
  facingLeft: boolean;
  life: number;
  maxLife: number;
  bouncePhase: number;
}

interface PendingSpawn {
  spawnAt: number;
  lane: 0 | 1;
  enemyType: EnemyType;
  warned: boolean;
  isElite?: boolean;
  eliteTrait?: 'frenzied' | 'armored' | 'vanguard';
  isHexFiend?: boolean;
  visitingBiomeId?: ExpeditionId;
}

interface LaneWarning {
  lane: 0 | 1;
  label: string;
  color: string;
  life: number;
  maxLife: number;
  priority?: number;
}

interface BannerZone {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  pulseTimer: number;
  kind?: 'banner' | 'ember';
  dps?: number;
  maxHpPctPerSec?: number;
  bossMaxHpPctPerSec?: number;
}

interface DeployedBuilding {
  id: number;
  cardId: CardId;
  faction: FactionId;
  kind: 'shrine' | 'spawner' | 'sniper' | 'splash' | 'manawell';
  lane: 0 | 1;
  x: number;
  y: number;
  radius: number;
  drawSize: number;
  hp: number;
  maxHp: number;
  duration: number;
  elapsed: number;
  pulseTimer: number;
  pulseInterval: number;
  pulseCount: number;
  damage: number;
  range: number;
  splashRadius: number;
  knockbackForce: number;
  level: number;
  hitFlash: number;
  spriteKey: string;
  fallbackSpriteKey: string;
  spawnGuardsOnExpire?: boolean;
}

type CacheKind = 'mana_crystal' | 'supply_crate' | 'war_drum';

interface LaneCache {
  id: number;
  kind: CacheKind;
  lane: 0 | 1;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
}

interface VolatileKeg {
  id: number;
  lane: 0 | 1;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  exploded: boolean;
}

interface EnemyGuardTower {
  id: number;
  lane: 0 | 1;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  damage: number;
  attackCooldown: number;
  attackCd: number;
  range: number;
  style: EnemyTowerProjectileStyle;
  spriteKey: string;
  name: string;
  isPiercing: boolean;
  pierceMult: number;
  splashRadius: number;
  burnDpsPct: number;
  burnDuration: number;
  hitFlash: number;
  muzzleFlash: number;
}

const LANE_X: [number, number] = [240, 600];
const RIVER_TOP = 596;
const RIVER_BOTTOM = 680;
const RIVER_CENTER_Y = 638;
const PLAY_MIN_X = 94;
const PLAY_MAX_X = 746;
const ENEMY_GATE_Y = 175;
const ENEMY_GATE_PORTAL_Y = 205;
const ENEMY_TOWER_Y = 355;
const ENEMY_TOWER_RADIUS = 28;
const KEEP_X = 420;
const KEEP_Y = 1148;
const COMMANDER_Y = 1085;
const DEPLOY_MIN_Y_NORMAL = 690;
const DEPLOY_MIN_Y_AMBUSH = 400;
const DEPLOY_MIN_Y_SPELL = 205;
export const DEPLOY_MAX_Y = 1246;
export const KEEP_FOOTPRINT = { minX: 336, maxX: 504, minY: 1056, maxY: 1192 } as const;

export function getBattleKeepDrawBox(scale = 1): {
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
} {
  const drawW = 224 * scale;
  const drawH = 224 * scale;
  return {
    drawX: KEEP_X - drawW / 2,
    drawY: KEEP_Y + 68 - drawH,
    drawW,
    drawH,
  };
}

export function getCommanderAnchorPos(
  keepLevel: number,
  scale = 1,
  commanderFaction?: FactionId
): { x: number; footY: number } {
  const clamped = Math.max(1, Math.min(5, Math.floor(keepLevel))) as 1 | 2 | 3 | 4 | 5;
  const { drawX, drawY, drawW, drawH } = getBattleKeepDrawBox(scale);
  const factionAnchor =
    commanderFaction && commanderFaction !== 'crownward'
      ? FACTION_BATTLE_KEEP_ANCHORS[commanderFaction]
      : undefined;
  const anchor = factionAnchor ?? BATTLE_KEEP_PLATFORM_ANCHORS[clamped];
  return {
    x: drawX + drawW * anchor.normX,
    footY: drawY + drawH * anchor.normFootY,
  };
}

function resolveUnitAttackStyle(u: BattleUnit): AttackAnimStyle {
  if (u.isHealer || u.faction === 'pyre' || u.cardId === 'spartan_oracle') {
    return 'caster';
  }
  if (u.cardId === 'orc_bombardier' || u.cardId === 'spartan_ballista') {
    return 'recoil';
  }
  if (
    u.cardId === 'spartan_chariot' ||
    u.isBoss ||
    u.cardId === 'elf_treant' ||
    u.cardId === 'wiz_golem' ||
    u.cardId === 'warlord'
  ) {
    return 'siege';
  }
  if (u.isRanged) {
    return 'ranged';
  }
  return 'melee';
}

export type BattleLayoutMode =
  | 'portrait'
  | 'landscape-dock'
  | 'compact-square'
  | 'desktop';

export function getBattleLayoutMode(
  viewportW: number,
  viewportH: number
): BattleLayoutMode {
  if (
    viewportH <= 540 &&
    viewportW >= 580 &&
    viewportW / Math.max(1, viewportH) >= 1.35
  ) {
    return 'landscape-dock';
  }
  if (viewportW < 560 && viewportH > 540) {
    return 'portrait';
  }
  if (viewportH <= 540) {
    return 'compact-square';
  }
  return 'desktop';
}

export function isCompactBattleViewport(
  viewportW: number,
  viewportH?: number
): boolean {
  return viewportW < 560 || (viewportH !== undefined && viewportH <= 540);
}

export function getRampageDmgPerStack(orcTier: number, isOrc = true): number {
  if (isOrc) {
    if (orcTier >= 6) return 0.16;
    if (orcTier >= 4) return 0.1;
    if (orcTier >= 2) return 0.04;
    return 0;
  }
  if (orcTier >= 6) return 0.08;
  if (orcTier >= 4) return 0.05;
  return 0;
}

export function getRampageSpeedPerStack(orcTier: number, isOrc = true): number {
  if (isOrc) {
    if (orcTier >= 6) return 0.34;
    if (orcTier >= 4) return 0.22;
    if (orcTier >= 2) return 0.1;
    return 0;
  }
  if (orcTier >= 6) return 0.17;
  if (orcTier >= 4) return 0.11;
  return 0;
}

export function computeMobileStructureVisualScale(
  viewportW: number,
  viewportH?: number
): number {
  return isCompactBattleViewport(viewportW, viewportH) ? 1.24 : 1.0;
}

export function computeMobileUnitVisualScale(
  viewportW: number,
  baseDrawSize: number,
  viewportH?: number
): number {
  if (!isCompactBattleViewport(viewportW, viewportH)) return 1.0;
  if (baseDrawSize >= 78) return 1.42;
  if (baseDrawSize >= 64) return 1.38;
  return 1.45;
}

export function isInsideKeepFootprint(x: number, y: number, pad = 0): boolean {
  return (
    x >= KEEP_FOOTPRINT.minX - pad &&
    x <= KEEP_FOOTPRINT.maxX + pad &&
    y >= KEEP_FOOTPRINT.minY - pad &&
    y <= KEEP_FOOTPRINT.maxY + pad
  );
}

export function computeUnitSpawnPositions(
  cx: number,
  cy: number,
  spawnCount: number,
  minY: number,
  maxY: number,
  keepPad = 0
): Array<{ x: number; y: number }> {
  const count = Math.max(1, Math.floor(spawnCount));
  const spread = count === 1 ? 0 : count >= 4 ? 28 : 26;
  const centerInsideKeep = isInsideKeepFootprint(cx, cy, keepPad);
  const positions: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i++) {
    const ang = count === 1 ? 0 : (i / count) * Math.PI * 2 + Math.PI * 0.25;
    let sx = Math.max(PLAY_MIN_X + 12, Math.min(PLAY_MAX_X - 12, cx + Math.cos(ang) * spread));
    let sy = Math.max(minY, Math.min(maxY, cy + Math.sin(ang) * spread * 0.65));
    if (!centerInsideKeep && isInsideKeepFootprint(sx, sy, keepPad)) {
      const leftD = Math.abs(sx - (KEEP_FOOTPRINT.minX - keepPad));
      const rightD = Math.abs(KEEP_FOOTPRINT.maxX + keepPad - sx);
      const topD = Math.abs(sy - (KEEP_FOOTPRINT.minY - keepPad));
      const botD = Math.abs(KEEP_FOOTPRINT.maxY + keepPad - sy);
      const minD = Math.min(leftD, rightD, topD, botD);
      if (minD === leftD) sx = KEEP_FOOTPRINT.minX - keepPad - 4;
      else if (minD === rightD) sx = KEEP_FOOTPRINT.maxX + keepPad + 4;
      else if (minD === topD) sy = KEEP_FOOTPRINT.minY - keepPad - 4;
      else sy = KEEP_FOOTPRINT.maxY + keepPad + 4;
      sx = Math.max(PLAY_MIN_X + 12, Math.min(PLAY_MAX_X - 12, sx));
      sy = Math.max(minY, Math.min(maxY, sy));
    }
    positions.push({ x: sx, y: sy });
  }
  return positions;
}

const BIOME_BACKDROP: Record<ExpeditionId, string> = {
  elven_greatwood: '#182417',
  spartan_sun_gorge: '#201f1d',
  orc_war_marsh: '#142622',
  wizard_ember_spire: '#131726',
};

const GATE_FRAMING_BY_WORLD: Record<ExpeditionId, { flankKey: string; baseKey: string }> = {
  elven_greatwood: { flankKey: 'prop_frame_pine', baseKey: 'prop_frame_shrub_rock' },
  spartan_sun_gorge: { flankKey: 'prop_frame_quarry_cliff', baseKey: 'prop_frame_quarry_rubble' },
  orc_war_marsh: { flankKey: 'prop_frame_ivy_ruin', baseKey: 'prop_frame_marsh_fern' },
  wizard_ember_spire: { flankKey: 'prop_frame_crystal_outcrop', baseKey: 'prop_frame_crystal_rubble' },
};

export class ExpeditionEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private def: ExpeditionDef;
  private expeditionId: ExpeditionId;
  private save: SaveDataV1;
  private callbacks: ExpeditionCallbacks;

  private readonly worldW = 840;
  private readonly worldH = 1340;
  private viewScale = 1;
  private viewOffsetX = 0;
  private viewOffsetY = 0;
  private viewportW = 840;
  private viewportH = 1340;
  private layoutMode: BattleLayoutMode = 'desktop';
  private engineInitialized = false;

  private phase: ExpeditionPhase = 'wave';
  private waveNumber = 1;
  private startWave = 1;
  private wavesClearedThisRun = 0;
  private currentWave!: GeneratedLaneWave;
  private waveElapsed = 0;
  private waveTotalEnemies = 0;
  private waveClearTransitionTimer = 0;
  private waveClearGateBreaker = false;
  private lastOvertimeTick = 0;
  private overtimeHornPlayed = false;
  private overtimeActive = false;
  private overtimeDropTimer = 0;
  private swiftClearManaBonus = 0;
  private wasManaFull = false;
  private pendingSpawns: PendingSpawn[] = [];
  private laneWarnings: LaneWarning[] = [];
  private isHeadstartDraft = false;
  private hasPlayedCardThisRun = false;
  private hasUsedSkillThisRun = false;
  private waveBanner: ExpeditionHudSnapshot['waveBanner'] = null;

  private gateHp = 350;
  private gateMaxHp = 350;
  private gateHitFlash = 0;
  private wasGateImmune = false;
  private gateImmuneAlertAt = -10;

  private keepHp = 1000;
  private keepMaxHp = 1000;
  private keepHitFlash = 0;

  private mana = 0;
  private hasStartedFirstWave = false;
  private readonly maxMana: number;
  private cardsPlayedForFrenzy = 0;
  private frenzySurgeTimer = 0;
  private cardsPlayedForDiscount = 0;
  private hornHasteTimer = 0;
  private spellfireNonWizBuffTimer = 0;
  private bannerZones: BannerZone[] = [];
  private commanderBeamVfx: Array<{
    x: number;
    topY: number;
    bottomY: number;
    width: number;
    color: string;
    coreColor: string;
    life: number;
    maxLife: number;
  }> = [];
  private commanderWaveVfx: Array<{
    startY: number;
    endY: number;
    color: string;
    accentColor: string;
    life: number;
    maxLife: number;
  }> = [];
  private canopyLeaves: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    rot: number;
    vRot: number;
    size: number;
    color: string;
    life: number;
    maxLife: number;
  }> = [];
  private buildings: DeployedBuilding[] = [];
  private caches: LaneCache[] = [];
  private volatileKeg: VolatileKeg | null = null;
  private enemyTowers: EnemyGuardTower[] = [];
  private lanesOpenedBanner: { title: string; subtitle: string; remainingSec: number } | null = null;

  // World-specific arena mechanic state
  private gladeTimer = 7.5;
  private gladeActiveTimer = 0;
  private gladeLane: 0 | 1 = 0;
  private gladeCycleCount = 0;
  private gladeMode: 'ally' | 'both' = 'ally';
  private gladeEnemyHealTickTimer = 0;

  private solarTimer = 11.0;
  private solarTelegraphTimer = 0;
  private solarStrikeTimer = 0;
  private solarLane: 0 | 1 = 0;
  private solarStruckUnitIds = new Set<number>();
  private solarBuffedUnitIds = new Set<number>();

  private leylineTimer = 8.0;
  private leylineSurgeTimer = 0;
  private leylineLane: 0 | 1 = 0;
  private leylineCycleCount = 0;
  private leylineMode: 'ally' | 'both' = 'ally';
  private leylinePlayerInside = false;
  private currentWavePlunder: Resources = { coins: 0, wood: 0, stone: 0, gems: 0 };
  private activeCommander: CommanderId = 'monarch';
  private gatesBrokenThisRun = 0;
  private spellsCastThisRun = 0;
  private spellsCastForWeaver = 0;
  private critsTriggeredThisRun = 0;
  private oakheartSpawnTimer = 12.0;
  private shieldWallTimer = 0;
  private timeWarpTimer = 0;
  private vexDiscountCd = 0;
  private vexDiscountReady = false;
  private chainDiscountReady = false;

  private deckQueue: CardId[] = [];
  private hand: CardId[] = [];
  private selectedHandIndex: number | null = null;
  private draggingHandIndex: number | null = null;
  private hoverWorldX = 420;
  private hoverWorldY = 860;
  private pointerInsideCanvas = false;

  private battleSpeed: 1 | 2 = 1;
  private timeScale = 1;
  private hitstopTimer = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;

  private monarchAtkCd = 0;
  private monarchAttackAnim = 0;
  private monarchFacingLeft = false;
  private keepRecoil = 0;
  private turretRecoil: [number, number] = [0, 0];
  private skill1Cd = 0;
  private skill1MaxCd = 7;
  private turretCds: [number, number] = [0.6, 0.9];

  private units: BattleUnit[] = [];
  private playerUnits: BattleUnit[] = [];
  private enemyUnits: BattleUnit[] = [];
  private unitById = new Map<number, BattleUnit>();
  private renderSortedUnits: BattleUnit[] = [];
  private phalanxUpdateTimer = 0;
  private readonly sepCols = 16;
  private readonly sepRows = 22;
  private sepBuckets: BattleUnit[][] = Array.from({ length: 16 * 22 }, () => []);
  private sepActiveBuckets: number[] = [];
  private terrainGradCache: {
    key: string;
    wingLeftGrad: CanvasGradient;
    wingRightGrad: CanvasGradient;
    leftEdgeFade: CanvasGradient;
    rightEdgeFade: CanvasGradient;
  } | null = null;
  private koUnits: KOUnit[] = [];
  private victoryHopUnits: VictoryHopUnit[] = [];
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private rings: RingEffect[] = [];
  private starbursts: StarburstEffect[] = [];
  private particlePool: Particle[] = [];
  private ringPool: RingEffect[] = [];
  private starburstPool: StarburstEffect[] = [];
  private readonly maxActiveParticles = 240;
  private readonly maxActiveRings = 48;
  private readonly maxActiveStarbursts = 48;
  private dropVfx: DropVfx[] = [];
  private frostShards: FrostShardVfx[] = [];
  private vfxRngState = 0x9e3779b9;

  private vfxRand(): number {
    let t = (this.vfxRngState += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private ownedPerks = new Map<string, number>();
  private discoveredAscendedSet = new Set<string>();
  private revealedNewAscendedIds = new Set<string>();
  private prevEligibleAscendedIds = new Set<string>();
  private pendingEchoSpells: Array<{
    delay: number;
    cardId: CardId;
    x: number;
    y: number;
    stats: ReturnType<typeof getCardStatsAtLevel>;
  }> = [];
  private pendingSpellImpacts: PendingSpellImpact[] = [];
  private supernovaConfluxCd = 0;
  private humanCardsPlayedForJudgment = 0;
  private spellsCastForBladeSwarm = 0;
  private swarmCardsPlayedForOverwhelm = 0;
  private spellsCastForArcaneEcho = 0;
  private siegeEngineersCd = 0;
  private mergeTimer = 0;
  private cardMutations: RunCardMutation[] = [];
  private cardMutationMap = new Map<CardId, RunCardMutation>();
  private activeCurses: string[] = [];
  private activeCurseSet = new Set<string>();
  private labOffer: AlchemistLabOfferState | null = null;
  private curseChoices: CurseDef[] = [];
  private kegRespawnTimer = 0;
  private kegRespawnUsed = false;
  private visitingPrewarmed = false;
  private perkChoices: Array<{ perk: PerkDef; rolledRarity: PerkRarity; levelGain: number }> = [];
  private bossChest: BossChestBanner | null = null;
  private lastWaveHarvest: { resources: Resources; gateBreaker: boolean } | null = null;
  private harvested: Resources = { coins: 0, wood: 0, stone: 0, gems: 0 };
  private bankedHarvested: Resources = { coins: 0, wood: 0, stone: 0, gems: 0 };
  private equippedRelicLevels = new Map<string, number>();
  private ownedRelicsSnapshot: Record<string, number> = {};
  private relicPityCounter = 0;
  private relicsFoundThisRun: string[] = [];
  private phoenixFeatherUsed = false;
  private relicKillCounter = 0;
  private runScore = 0;
  private enemiesKilled = 0;
  private checkpointsUnlocked = new Set<number>();
  private bestWaveSoFar = 0;

  private nextEntityId = 1;
  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private hudSyncTimer = 0;
  private cachedWaveScaling: ExpeditionHudSnapshot['waveScaling'] | null = null;
  private userPaused = false;
  private systemPaused = false;
  private destroyed = false;
  private resultEmitted = false;

  private readonly onResizeBound = () => this.resizeCanvas();
  private readonly onPointerDownBound = (e: PointerEvent) => this.handleCanvasPointerDown(e);
  private readonly onPointerMoveBound = (e: PointerEvent) => this.handleCanvasPointerMove(e);
  private readonly onPointerLeaveBound = () => {
    if (this.draggingHandIndex === null) {
      this.pointerInsideCanvas = false;
    }
  };
  private readonly onKeyDownBound = (e: KeyboardEvent) => this.handleKeyDown(e);

  constructor(
    canvas: HTMLCanvasElement,
    expeditionId: ExpeditionId,
    startWave: number,
    save: SaveDataV1,
    callbacks: ExpeditionCallbacks,
    resumeCheckpoint?: SavedRunCheckpoint | null
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize Expedition 2D context');
    this.ctx = ctx;
    this.expeditionId = expeditionId;
    this.def = EXPEDITIONS[expeditionId];
    this.save = save;
    this.callbacks = callbacks;
    this.discoveredAscendedSet = new Set<string>(save.discoveredAscendedIds ?? []);
    this.bestWaveSoFar = save.expeditionBestWave?.[expeditionId] ?? 0;

    const ownedRelics = save.ownedRelics ?? {};
    this.ownedRelicsSnapshot = { ...ownedRelics };
    for (const relicId of save.equippedRelics ?? []) {
      const lv = ownedRelics[relicId];
      if (typeof lv === 'number' && lv > 0) {
        this.equippedRelicLevels.set(relicId, Math.max(1, Math.min(3, Math.floor(lv))));
      }
    }
    this.relicPityCounter = Math.max(0, Math.floor(save.relicPityCounter ?? 0));

    // Base Keep HP & Monarch Skill cooldown
    const keepLv = save.castleLevels?.keep ?? 1;
    const keepMult = 1 + (keepLv === 5 ? 0.75 : keepLv === 4 ? 0.5 : (keepLv - 1) * 0.15);
    const blessings = save.equippedBlessings ?? [];
    const wardBonus = blessings.includes('masonry_ward') ? 1.2 : 1;
    const oakLv = this.getRelicLevel('relic_oak_heartwood');
    const oakHpMult = [1, 1.12, 1.2, 1.3][Math.min(3, oakLv)];
    this.keepMaxHp = Math.round(1150 * keepMult * wardBonus * oakHpMult);
    this.keepHp = this.keepMaxHp;

    const rawCmd = save.equippedCommander;
    this.activeCommander =
      rawCmd && COMMANDER_DEFS[rawCmd]?.implemented ? rawCmd : 'monarch';
    const cmdDef = COMMANDER_DEFS[this.activeCommander];
    const kit = ROYAL_KITS[save.equippedKit ?? 'crossbow'];
    const spireLv = save.castleLevels?.spire ?? 1;
    this.maxMana = 10 + (spireLv >= 5 ? 2 : spireLv >= 3 ? 1 : 0);
    const cdMult = spireLv >= 5 ? 0.7 : spireLv === 4 ? 0.78 : spireLv === 3 ? 0.85 : spireLv === 2 ? 0.92 : 1;
    const blessingCdMult = blessings.includes('windstride_crest') ? 0.85 : 1;
    const hourglassLv = this.getRelicLevel('relic_ember_hourglass');
    const hourglassCdMult = [1, 0.88, 0.8, 0.72][Math.min(3, hourglassLv)];
    const baseCd = this.activeCommander === 'monarch' ? kit.skillCooldown : cmdDef.activeCooldown;
    this.skill1MaxCd = Math.max(3.0, baseCd * cdMult * blessingCdMult * hourglassCdMult);

    this.initDeck();
    this.prewarmArenaSheets();

    if (resumeCheckpoint && resumeCheckpoint.expeditionId === expeditionId) {
      this.startWave = resumeCheckpoint.startWave;
      this.waveNumber = Math.max(1, Math.min(100, resumeCheckpoint.waveNumber));
      this.keepMaxHp = Math.max(this.keepMaxHp, resumeCheckpoint.keepMaxHp);
      this.keepHp = Math.min(this.keepMaxHp, Math.max(1, resumeCheckpoint.keepHp));
      this.harvested = { ...resumeCheckpoint.harvested };
      this.bankedHarvested = resumeCheckpoint.bankedHarvested
        ? { ...resumeCheckpoint.bankedHarvested }
        : { coins: 0, wood: 0, stone: 0, gems: 0 };
      this.phoenixFeatherUsed = Boolean(resumeCheckpoint.phoenixFeatherUsed);
      this.swiftClearManaBonus = Math.max(0, Math.min(5, resumeCheckpoint.swiftClearManaBonus ?? 0));
      if (Array.isArray(resumeCheckpoint.cardMutations)) {
        for (const m of resumeCheckpoint.cardMutations) {
          this.cardMutationMap.set(m.cardId, { ...m });
        }
        this.cardMutations = Array.from(this.cardMutationMap.values());
      }
      if (Array.isArray(resumeCheckpoint.activeCurses)) {
        for (const cid of resumeCheckpoint.activeCurses) {
          if (!this.activeCurseSet.has(cid) && this.activeCurses.length < MAX_ACTIVE_CURSES) {
            this.activeCurseSet.add(cid);
            this.activeCurses.push(cid);
          }
        }
      }
      this.runScore = resumeCheckpoint.runScore;
      this.enemiesKilled = resumeCheckpoint.enemiesKilled;
      for (const [k, v] of Object.entries(resumeCheckpoint.ownedPerks)) {
        if (v > 0) this.ownedPerks.set(k, v);
      }
      this.beginWave(this.waveNumber);
    } else {
      this.startWave = Math.max(1, Math.min(90, Math.floor(startWave)));
      this.waveNumber = this.startWave;
      if (this.startWave >= 10) {
        this.grantCheckpointBaselinePerks(this.startWave);
        this.isHeadstartDraft = true;
        this.bossChest = null;
        this.lastWaveHarvest = null;
        this.rollPerkChoices(false, true);
        this.phase = 'perk_draft';
        this.currentWave = generateLaneWave(this.expeditionId, this.waveNumber);
        this.gateMaxHp = this.currentWave.gateHp;
        this.gateHp = this.gateMaxHp;
        soundEngine.playBoonDraftOpen(false, true);
      } else {
        this.beginWave(this.waveNumber);
      }
    }

    this.resizeCanvas();
    window.addEventListener('resize', this.onResizeBound);
    window.visualViewport?.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
    this.canvas.addEventListener('pointermove', this.onPointerMoveBound);
    this.canvas.addEventListener('pointerleave', this.onPointerLeaveBound);

    soundEngine.setMusicMode(this.def.enemyFactionId);
    this.lastTime = performance.now();
    this.engineInitialized = true;
    this.pushHudSnapshot();
    this.loop(this.lastTime);
  }

  private initDeck(): void {
    const equippedDeck = this.save.equippedDeck ?? [];
    const rawDeck =
      equippedDeck.length >= 4
        ? equippedDeck.filter((id) => Boolean(CARD_DEFS[id]))
        : [...STARTER_CARDS];
    // Deterministic-ish shuffle for fresh start variety
    const pool = [...rawDeck];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    this.hand = pool.slice(0, 4);
    this.deckQueue = pool.slice(4);
    if (this.deckQueue.length === 0 && this.hand.length > 0) {
      this.deckQueue = [...this.hand];
    }
  }

  private grantCheckpointBaselinePerks(wave: number): void {
    const tier = Math.floor(wave / 10);
    if (tier <= 0) return;
    this.ownedPerks.set('vanguard_steel', Math.min(MAX_PERK_LEVEL, tier * 2));
    this.ownedPerks.set('iron_bastion', Math.min(MAX_PERK_LEVEL, tier * 2));
    this.ownedPerks.set('mana_spring', Math.min(MAX_PERK_LEVEL, tier));
    this.ownedPerks.set('keep_masonry', Math.min(MAX_PERK_LEVEL, tier));
    this.keepMaxHp = Math.round(this.keepMaxHp * (1 + 0.12 * tier));
    this.keepHp = this.keepMaxHp;
  }

  private getPerkLevel(id: string): number {
    return this.ownedPerks.get(id) ?? 0;
  }

  private isAmbushActive(): boolean {
    const threshold =
      PERK_DEFS.find((p) => p.id === 'ambush_deployment')?.activationThreshold ?? 10;
    return this.getPerkLevel('ambush_deployment') >= threshold;
  }

  private getDeployMinY(cardId: CardId): number {
    if (CARD_DEFS[cardId].kind === 'spell') return DEPLOY_MIN_Y_SPELL;
    const mut = this.cardMutationMap.get(cardId);
    if (mut?.drawbackId === 'd_b_backhalf_only') {
      return Math.round((DEPLOY_MIN_Y_NORMAL + DEPLOY_MAX_Y) * 0.5);
    }
    return this.isAmbushActive() ? DEPLOY_MIN_Y_AMBUSH : DEPLOY_MIN_Y_NORMAL;
  }

  private getEquippedDeckList(): CardId[] {
    const rawDeck = this.save.equippedDeck ?? [];
    return rawDeck.length >= 4
      ? rawDeck.filter((id) => Boolean(CARD_DEFS[id]))
      : [...STARTER_CARDS];
  }

  private getActiveArchetypes(): ActiveArchetypeSynergy[] {
    return computeArchetypeSynergies(this.getEquippedDeckList());
  }

  private isArchetypeActive(archetypeId: ArchetypeId): boolean {
    return this.getActiveArchetypes().some(
      (s) => s.archetypeId === archetypeId && s.active
    );
  }

  private hasCurse(curseId: string): boolean {
    return this.activeCurseSet.has(curseId);
  }

  private getCurseLootMultiplier(): number {
    return 1 + this.activeCurses.length * CURSE_LOOT_BONUS_PER_STACK;
  }

  public getCardMutation(cardId: CardId): RunCardMutation | undefined {
    return this.cardMutationMap.get(cardId);
  }

  public getWaveAct(): WaveActInfo {
    return getWaveActInfo(this.waveNumber);
  }

  private buildCheckpoint(nextWave: number): SavedRunCheckpoint {
    const cp: SavedRunCheckpoint = {
      expeditionId: this.expeditionId,
      waveNumber: Math.max(1, Math.min(100, nextWave)),
      startWave: this.startWave,
      keepHp: Math.max(1, Math.round(this.keepHp)),
      keepMaxHp: Math.max(100, Math.round(this.keepMaxHp)),
      ownedPerks: Object.fromEntries(this.ownedPerks.entries()),
      harvested: { ...this.harvested },
      bankedHarvested: { ...this.bankedHarvested },
      phoenixFeatherUsed: this.phoenixFeatherUsed,
      runScore: this.runScore,
      enemiesKilled: this.enemiesKilled,
    };
    if (this.cardMutations.length > 0) {
      cp.cardMutations = this.cardMutations.map((m) => ({ ...m }));
    }
    if (this.activeCurses.length > 0) {
      cp.activeCurses = [...this.activeCurses];
    }
    if (this.swiftClearManaBonus > 0) {
      cp.swiftClearManaBonus = this.swiftClearManaBonus;
    }
    return cp;
  }

  private getRelicLevel(relicId: string): number {
    return this.equippedRelicLevels.get(relicId) ?? 0;
  }

  private getSatchelMult(): number {
    const lv = this.getRelicLevel('relic_goblin_satchel');
    return [1, 1.12, 1.22, 1.35][Math.min(3, lv)];
  }

  private getCrownOfDawnMult(): number {
    const lv = this.getRelicLevel('relic_crown_of_dawn');
    return [1, 1.08, 1.14, 1.22][Math.min(3, lv)];
  }

  private healAlliedUnit(ally: BattleUnit, rawHealAmount: number): number {
    if (ally.hp <= 0 || rawHealAmount <= 0) return 0;
    const amt = rawHealAmount * this.getCrownOfDawnMult();
    const prev = ally.hp;
    ally.hp = Math.min(ally.maxHp, ally.hp + amt);
    return ally.hp - prev;
  }

  private grantAlliedShield(
    ally: BattleUnit,
    rawShieldAmount: number,
    opts?: { cap?: number }
  ): void {
    if (ally.hp <= 0 || rawShieldAmount <= 0) return;
    const scaled = Math.round(rawShieldAmount * this.getCrownOfDawnMult());
    if (scaled <= 0) return;
    const cap =
      opts?.cap !== undefined
        ? Math.max(ally.maxShieldHp, opts.cap)
        : Math.max(ally.maxShieldHp, scaled);
    ally.maxShieldHp = cap;
    ally.shieldHp = Math.min(cap, ally.shieldHp + scaled);
  }

  private consumeUnbankedDelta(): Resources {
    const delta: Resources = {
      coins: Math.max(0, this.harvested.coins - this.bankedHarvested.coins),
      wood: Math.max(0, this.harvested.wood - this.bankedHarvested.wood),
      stone: Math.max(0, this.harvested.stone - this.bankedHarvested.stone),
      gems: Math.max(0, this.harvested.gems - this.bankedHarvested.gems),
    };
    this.bankedHarvested = { ...this.harvested };
    return delta;
  }

  private getDeckFactionCardCounts(): Record<FactionId, number> {
    const counts: Record<FactionId, number> = {
      crownward: 0,
      sylvan: 0,
      solar: 0,
      orcs: 0,
      pyre: 0,
    };
    for (const id of this.save.equippedDeck ?? []) {
      const def = CARD_DEFS[id];
      if (def) counts[def.faction]++;
    }
    return counts;
  }

  private getFactionMasteryLevel(faction: FactionId): number {
    const lv = this.save.factionMasteryLevels?.[faction] ?? 1;
    return Math.max(1, Math.min(5, Math.floor(lv)));
  }

  private isFactionMasteryLv3Active(faction: FactionId): boolean {
    if (this.getFactionMasteryLevel(faction) < 3) return false;
    return this.getDeckFactionCardCounts()[faction] >= 2;
  }

  private getStartingMana(): number {
    const keepLv = this.save.castleLevels?.keep ?? 1;
    const bonus = (keepLv - 1) * 0.5;
    const purseBonus = (this.save.equippedBlessings ?? []).includes('royal_purse') ? 1.5 : 0;
    const hornLv = this.getRelicLevel('relic_sunforged_horn');
    const hornBonus = [0, 0.8, 1.4, 2.0][Math.min(3, hornLv)];
    return Math.min(this.maxMana, 3 + bonus + purseBonus + hornBonus);
  }

  private prewarmArenaSheets(): void {
    const specs = collectArenaOutlineSpecs(this.expeditionId, this.save);
    for (const spec of specs) {
      if (!isOutlinedSheetCached(spec.spriteKey, spec.team, spec.frameCount)) {
        prewarmOutlinedSheet(spec.spriteKey, spec.team, spec.frameCount);
      }
    }
  }

  private rebuildUnitCaches(): void {
    this.playerUnits.length = 0;
    this.enemyUnits.length = 0;
    this.unitById.clear();
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      this.unitById.set(u.id, u);
      if (u.hp > 0) {
        if (u.team === 'player') this.playerUnits.push(u);
        else this.enemyUnits.push(u);
      }
    }
  }

  private syncUnitCachesIfDirty(): void {
    if (this.unitById.size !== this.units.length) {
      this.rebuildUnitCaches();
    }
  }

  private registerUnitInCaches(u: BattleUnit): void {
    this.unitById.set(u.id, u);
    if (u.hp > 0) {
      if (u.team === 'player') this.playerUnits.push(u);
      else this.enemyUnits.push(u);
    }
  }

  private getUnitById(id: number | null | undefined): BattleUnit | undefined {
    if (id === null || id === undefined) return undefined;
    const cached = this.unitById.get(id);
    if (cached) return cached;
    for (let i = 0; i < this.units.length; i++) {
      if (this.units[i].id === id) return this.units[i];
    }
    return undefined;
  }

  private resetArenaMechanics(): void {
    const lockedLane = this.currentWave?.lockedLane ?? null;
    const defaultLane: 0 | 1 = lockedLane === 0 ? 1 : 0;
    const cycleMult = this.getWaveAct().arenaCycleMult;
    this.gladeTimer = 7.5 * cycleMult;
    this.gladeActiveTimer = 0;
    this.gladeLane = defaultLane;
    this.gladeCycleCount = 0;
    this.gladeMode = 'ally';
    this.gladeEnemyHealTickTimer = 0;

    this.solarTimer = 11.0 * cycleMult;
    this.solarTelegraphTimer = 0;
    this.solarStrikeTimer = 0;
    this.solarLane = defaultLane;
    this.solarStruckUnitIds.clear();
    this.solarBuffedUnitIds.clear();

    this.leylineTimer = 8.0 * cycleMult;
    this.leylineSurgeTimer = 0;
    this.leylineLane = defaultLane;
    this.leylineCycleCount = 0;
    this.leylineMode = 'ally';
    this.leylinePlayerInside = false;

    this.volatileKeg = null;
    this.kegRespawnTimer = 0;
    this.kegRespawnUsed = false;
  }

  private getManaRegenRate(): number {
    const springLv = this.getPerkLevel('mana_spring');
    const springMult = 1 + 0.07 * springLv;
    const commanderBonus = this.activeCommander === 'monarch' ? 1.1 : 1.0;
    const bossOrSurge = Boolean(this.currentWave?.isBoss || this.overtimeActive);
    let frenzyMult = bossOrSurge ? 1.5 : this.currentWave?.isMiniboss ? 1.22 : 1;
    if (this.timeWarpTimer > 0) frenzyMult = Math.max(frenzyMult, 2.0);
    if (this.frenzySurgeTimer > 0) {
      const surgeLv = this.getPerkLevel('frenzy_surge');
      const surgeBonus = [0, 0.25, 0.4, 0.55, 0.7, 0.85][Math.min(5, surgeLv)];
      frenzyMult += surgeBonus;
    }
    const leylineBonus = this.leylinePlayerInside ? 0.35 : 0;
    const conduitLv = this.getRelicLevel('relic_arcane_conduit');
    const conduitMult = [1, 1.1, 1.18, 1.28][Math.min(3, conduitLv)];
    return (0.62 * springMult * commanderBonus * frenzyMult + leylineBonus) * conduitMult;
  }

  private getActiveSynergies(): ActiveSynergy[] {
    const deck = this.getEquippedDeckList();
    const counts = this.getDeckFactionCardCounts();
    const masteryEmblem = (fid: FactionId): number =>
      this.getFactionMasteryLevel(fid) >= 5 && counts[fid] >= 3 ? 1 : 0;
    return computeDeckSynergies(deck, {
      crownward: this.getPerkLevel('crownward_emblem') + masteryEmblem('crownward'),
      orcs: this.getPerkLevel('orc_emblem') + masteryEmblem('orcs'),
      sylvan: this.getPerkLevel('elf_emblem') + masteryEmblem('sylvan'),
      solar: this.getPerkLevel('spartan_emblem') + masteryEmblem('solar'),
      pyre: this.getPerkLevel('wizard_emblem') + masteryEmblem('pyre'),
    });
  }

  private getSynergyTier(factionId: FactionId): 0 | 2 | 4 | 6 {
    return this.getActiveSynergies().find((s) => s.factionId === factionId)?.tier ?? 0;
  }

  public getEffectiveSpawnCount(cardId: CardId): number {
    const def = CARD_DEFS[cardId];
    if (!def) return 1;
    if (def.kind !== 'unit') return def.spawnCount;
    const base = getCardStatsAtLevel(cardId, this.save.cardLevels[cardId] ?? 1).spawnCount;
    const bonus = this.cardMutationMap.get(cardId)?.buffId === 'u_plus1_spawn' ? 1 : 0;
    return base + bonus;
  }

  private getEffectiveManaCost(cardId: CardId, handIdx?: number): number {
    let cost = CARD_DEFS[cardId].manaCost;
    const mut = this.cardMutationMap.get(cardId);
    if (mut) {
      if (
        mut.buffId === 'u_mana_minus1' ||
        mut.buffId === 's_mana_minus1' ||
        mut.buffId === 'b_mana_minus1'
      ) {
        cost = Math.max(1, cost - 1);
      }
      if (mut.drawbackId === 'd_u_mana_plus1' || mut.drawbackId === 'd_b_mana_plus1') {
        cost += 1;
      }
    }
    if (this.activeCommander === 'tinkerspark' && this.cardsPlayedForDiscount >= 3) {
      cost = Math.max(1, cost - 1);
    }
    if (this.chainDiscountReady) {
      cost = Math.max(1, cost - 1);
    }
    if (
      this.vexDiscountReady &&
      handIdx !== undefined &&
      handIdx === this.hand.length - 1
    ) {
      cost = Math.max(1, cost - 1);
    }
    return Math.max(1, cost);
  }

  private getFrenzyReason(): string {
    const surgeActive = this.frenzySurgeTimer > 0;
    const baseLabel =
      this.timeWarpTimer > 0
        ? 'Time Warp'
        : this.currentWave?.isBoss
        ? surgeActive
          ? 'Boss'
          : 'Boss Frenzy'
        : this.overtimeActive
        ? 'Mana Surge'
        : this.currentWave?.isMiniboss
        ? surgeActive
          ? 'Miniboss'
          : 'Miniboss Surge'
        : '';
    if (baseLabel && surgeActive) {
      return `${baseLabel} + Royal Frenzy`;
    }
    if (surgeActive) return 'Royal Frenzy';
    return baseLabel;
  }

  private getTreasuryMultiplier(): number {
    const tLv = this.save.castleLevels?.treasury ?? 1;
    const castleMult =
      tLv >= 5 ? 1.7 : tLv === 4 ? 1.48 : tLv === 3 ? 1.3 : tLv === 2 ? 1.15 : 1;
    const tithePerk = 1 + 0.09 * this.getPerkLevel('bountiful_tithe');
    const crownTithe = (this.save.equippedBlessings ?? []).includes('crown_tithe') ? 1.2 : 1;
    return castleMult * tithePerk * crownTithe;
  }

  private getWarCollegeMult(): number {
    const wcLv = this.save.castleLevels?.warCollege ?? 1;
    return 1 + (wcLv - 1) * 0.1;
  }

  private isEnemyGateImmune(): boolean {
    if (!this.currentWave?.isBoss && !this.currentWave?.isMiniboss) return false;
    const bossQueued = this.pendingSpawns.some((ps) => ps.enemyType === 'boss');
    this.syncUnitCachesIfDirty();
    let bossAlive = false;
    for (let i = 0; i < this.enemyUnits.length; i++) {
      const u = this.enemyUnits[i];
      if (u.isBoss && u.hp > 0) {
        bossAlive = true;
        break;
      }
    }
    return bossQueued || bossAlive;
  }

  private beginWave(waveNum: number): void {
    this.waveNumber = Math.max(1, Math.min(100, waveNum));
    this.currentWave = generateLaneWave(this.expeditionId, this.waveNumber);
    this.waveElapsed = 0;
    this.gateMaxHp = this.currentWave.gateHp;
    this.gateHp = this.gateMaxHp;
    this.gateHitFlash = 0;
    this.gateImmuneAlertAt = -10;
    this.units = [];
    this.playerUnits.length = 0;
    this.enemyUnits.length = 0;
    this.unitById.clear();
    this.renderSortedUnits.length = 0;
    this.phalanxUpdateTimer = 0;
    this.keepRecoil = 0;
    this.turretRecoil = [0, 0];
    this.victoryHopUnits = [];
    this.projectiles = [];
    this.koUnits = [];
    this.bannerZones = [];
    this.frenzySurgeTimer = 0;
    this.hornHasteTimer = 0;
    this.spellfireNonWizBuffTimer = 0;
    this.shieldWallTimer = 0;
    this.timeWarpTimer = 0;
    this.vexDiscountCd = 0;
    this.vexDiscountReady = false;
    this.chainDiscountReady = false;
    this.oakheartSpawnTimer = 12.0;
    this.cardsPlayedForFrenzy = 0;
    this.cardsPlayedForDiscount = 0;
    this.spellsCastForWeaver = 0;
    this.swarmCardsPlayedForOverwhelm = 0;
    this.spellsCastForArcaneEcho = 0;
    this.overtimeActive = false;
    this.overtimeDropTimer = 0;
    this.pendingEchoSpells = [];
    this.pendingSpellImpacts = [];
    this.supernovaConfluxCd = 0;
    this.humanCardsPlayedForJudgment = 0;
    this.spellsCastForBladeSwarm = 0;
    this.siegeEngineersCd = 0;
    this.mergeTimer = 0;
    this.dropVfx = [];
    this.frostShards = [];
    this.commanderBeamVfx = [];
    this.commanderWaveVfx = [];
    this.canopyLeaves = [];
    this.laneWarnings = [];
    this.pendingSpawns = [];
    this.caches = [];
    this.enemyTowers = [];
    this.currentWavePlunder = { coins: 0, wood: 0, stone: 0, gems: 0 };
    this.resetArenaMechanics();

    if (
      (this.expeditionId === 'elven_greatwood' && this.waveNumber === 3) ||
      (this.expeditionId === 'spartan_sun_gorge' && this.waveNumber === 2)
    ) {
      this.lanesOpenedBanner = {
        title: 'BOTH LANES OPEN!',
        subtitle: 'Enemies now advance down both lanes!',
        remainingSec: 2.6,
      };
    } else {
      this.lanesOpenedBanner = null;
    }

    const towerDef = ENEMY_TOWER_DEFS[this.expeditionId];
    this.cachedWaveScaling = null;
    const vanguardTowerMult = this.hasCurse('curse_vanguard_escort') ? 1.3 : 1.0;
    for (const lane of this.currentWave.towerLanes) {
      const tx = this.getLaneX(lane, ENEMY_TOWER_Y);
      const maxHp = Math.round(195 * towerDef.hpMult * this.currentWave.hpScale * vanguardTowerMult);
      const damage = Math.round(14 * towerDef.dmgMult * this.currentWave.dmgScale);
      const attackCooldown = Math.max(0.55, towerDef.attackCooldown / this.currentWave.speedScale);
      this.enemyTowers.push({
        id: this.nextEntityId++,
        lane,
        x: tx,
        y: ENEMY_TOWER_Y,
        radius: ENEMY_TOWER_RADIUS,
        hp: maxHp,
        maxHp,
        damage,
        attackCooldown,
        attackCd: 0.8,
        range: towerDef.range,
        style: towerDef.style,
        spriteKey: towerDef.spriteKey,
        name: towerDef.name,
        isPiercing: Boolean(towerDef.isPiercing),
        pierceMult: towerDef.pierceMult ?? 0.55,
        splashRadius: towerDef.splashRadius ?? 0,
        burnDpsPct: towerDef.burnDpsPct ?? 0,
        burnDuration: towerDef.burnDuration ?? 0,
        hitFlash: 0,
        muzzleFlash: 0,
      });
    }

    // Spawn 1 neutral in-lane destructible cache every 3rd non-boss wave (starting Wave 2)
    if (!this.currentWave.isBoss && !this.currentWave.isMiniboss && waveNum % 3 === 2) {
      const locked = this.currentWave.lockedLane;
      const cacheLane: 0 | 1 =
        locked !== null ? (locked === 0 ? 1 : 0) : Math.floor(waveNum / 3) % 2 === 0 ? 0 : 1;
      const kinds: CacheKind[] = ['mana_crystal', 'supply_crate', 'war_drum'];
      const kind = kinds[Math.floor(waveNum / 3) % kinds.length];
      const maxHp = Math.round(90 + waveNum * 12);
      this.caches.push({
        id: this.nextEntityId++,
        kind,
        lane: cacheLane,
        x: this.getLaneX(cacheLane, 488),
        y: 488,
        radius: 26,
        hp: maxHp,
        maxHp,
        hitFlash: 0,
      });
    }

    // Orc War-Marsh: 1 neutral destructible Volatile Goblin Keg on non-boss waves
    if (
      this.expeditionId === 'orc_war_marsh' &&
      !this.currentWave.isBoss &&
      !this.currentWave.isMiniboss
    ) {
      const kegLane: 0 | 1 =
        this.currentWave.lockedLane !== null
          ? this.currentWave.lockedLane === 0
            ? 1
            : 0
          : waveNum % 2 === 0
          ? 0
          : 1;
      const kegHp = Math.round(120 + this.waveNumber * 14);
      this.volatileKeg = {
        id: this.nextEntityId++,
        lane: kegLane,
        x: this.getLaneX(kegLane, 560),
        y: 560,
        radius: 26,
        hp: kegHp,
        maxHp: kegHp,
        hitFlash: 0,
        exploded: false,
      };
    }

    if (this.waveNumber >= 58 && !this.visitingPrewarmed) {
      this.visitingPrewarmed = true;
      this.prewarmVisitingBiomeEnemies();
    }

    const clusters = this.currentWave.clusters;
    for (let ci = 0; ci < clusters.length; ci++) {
      this.scheduleCluster(clusters[ci], ci);
    }
    this.pendingSpawns.sort((a, b) => a.spawnAt - b.spawnAt);

    // Act II+ (W21+): Tag 1-2 non-boss spawns as golden-aura Elites
    const actInfo = this.getWaveAct();
    if (actInfo.eliteCountRange[1] > 0) {
      const nonBoss = this.pendingSpawns.filter((ps) => ps.enemyType !== 'boss');
      if (nonBoss.length > 0) {
        const [minElites, maxElites] = actInfo.eliteCountRange;
        const desiredElites = Math.min(
          nonBoss.length,
          minElites + (mixHash(this.waveNumber, 17, 43) % (maxElites - minElites + 1))
        );
        const traits = ['frenzied', 'armored', 'vanguard'] as const;
        for (let ei = 0; ei < desiredElites; ei++) {
          const pickIdx =
            desiredElites === 1
              ? Math.floor(nonBoss.length * 0.5)
              : Math.min(nonBoss.length - 1, Math.floor(((ei + 1) * nonBoss.length) / (desiredElites + 1)));
          const targetSpawn = nonBoss[pickIdx];
          if (targetSpawn && !targetSpawn.isElite) {
            targetSpawn.isElite = true;
            targetSpawn.eliteTrait = traits[(this.waveNumber + ei) % traits.length];
          }
        }
      }
    }

    // Scaling Cursed Miniboss ("Hex Fiend") ambushes based on active Curse count
    if (this.activeCurses.length > 0) {
      const { firstChance, secondChance } = getHexFiendSpawnPlan(this.activeCurses.length);
      const locked = this.currentWave.lockedLane;
      const openLanes: (0 | 1)[] =
        locked === 0 ? [1] : locked === 1 ? [0] : [0, 1];
      const roll1 = (mixHash(this.waveNumber, this.activeCurses.length, 73) % 1000) / 1000;
      const firstLane: 0 | 1 =
        openLanes[mixHash(this.waveNumber, this.activeCurses.length, 79) % openLanes.length];
      let addedFiend = false;
      if (roll1 < firstChance) {
        this.pendingSpawns.push({
          spawnAt: 5.5,
          lane: firstLane,
          enemyType: 'boss',
          warned: false,
          isHexFiend: true,
        });
        addedFiend = true;
      }
      if (secondChance > 0) {
        const roll2 = (mixHash(this.waveNumber, this.activeCurses.length, 97) % 1000) / 1000;
        if (roll2 < secondChance) {
          const secondLane: 0 | 1 =
            openLanes.length > 1 ? (firstLane === 0 ? 1 : 0) : firstLane;
          this.pendingSpawns.push({
            spawnAt: 10.5,
            lane: secondLane,
            enemyType: 'boss',
            warned: false,
            isHexFiend: true,
          });
          addedFiend = true;
        }
      }
      if (addedFiend) {
        this.pendingSpawns.sort((a, b) => a.spawnAt - b.spawnAt);
      }
    }

    this.waveTotalEnemies = this.pendingSpawns.length;
    this.wasGateImmune = this.isEnemyGateImmune();
    this.lastOvertimeTick = 0;
    this.overtimeHornPlayed = false;
    this.wasManaFull = false;
    this.waveClearTransitionTimer = 0;

    const startingMana = this.getStartingMana();
    if (!this.hasStartedFirstWave) {
      this.mana = Math.min(this.maxMana, startingMana + this.swiftClearManaBonus);
      this.hasStartedFirstWave = true;
    } else {
      const surplus = Math.max(0, this.mana - startingMana);
      const nextMana = startingMana + surplus * 0.5 + this.swiftClearManaBonus;
      this.mana = Math.min(this.maxMana, Math.round(nextMana * 100) / 100);
    }
    this.swiftClearManaBonus = 0;
    this.selectedHandIndex = null;
    this.draggingHandIndex = null;
    this.phase = 'wave';
    this.waveBanner = null;
    if (this.currentWave.isBoss || this.currentWave.isMiniboss) {
      const isBoss = this.currentWave.isBoss;
      this.waveBanner = {
        title: isBoss ? `BOSS WAVE ${this.waveNumber}` : `MINIBOSS WAVE ${this.waveNumber}`,
        subtitle: this.currentWave.title,
        kind: isBoss ? 'boss' : 'miniboss',
        remainingSec: 2.6,
      };
      this.triggerShake(isBoss ? 0.35 : 0.2, isBoss ? 6 : 4);
      this.spawnRing(420, ENEMY_GATE_Y, isBoss ? 220 : 165, isBoss ? '#ff5a52' : '#ffb74d', 6);
      const warnLabel = isBoss ? '⚠ BOSS' : '⚠ MINIBOSS';
      const warnColor = isBoss ? '#ff5a52' : '#ffb74d';
      const warnPriority = isBoss ? 3 : 0;
      if (this.currentWave.lockedLane !== 0) {
        this.pushLaneWarning(0, warnLabel, warnColor, 2.2, warnPriority);
      }
      if (this.currentWave.lockedLane !== 1) {
        this.pushLaneWarning(1, warnLabel, warnColor, 2.2, warnPriority);
      }
      soundEngine.playBossWaveStart(isBoss);
    } else {
      soundEngine.playWaveStart();
    }
    this.pushHudSnapshot();
  }

  private prewarmVisitingBiomeEnemies(): void {
    const keys: string[] = [];
    const specs: OutlinedSheetPrewarmEntry[] = [];
    const seenKeys = new Set<string>();
    const roles: EnemyType[] = ['goblin', 'archer', 'sapper', 'orc', 'boss'];
    for (const biomeId of WORLD_ORDER) {
      if (biomeId === this.expeditionId) continue;
      const profile = BIOME_ENEMY_PROFILES[biomeId];
      if (!profile) continue;
      for (const role of roles) {
        const slot = profile.units[role];
        if (!slot) continue;
        for (const sk of [slot.walkSpriteKey, slot.attackSpriteKey]) {
          if (sk && !seenKeys.has(sk)) {
            seenKeys.add(sk);
            keys.push(sk);
            specs.push({ spriteKey: sk, team: 'enemy' });
          }
        }
      }
    }
    if (keys.length === 0) return;
    void spriteRegistry
      .preloadKeys(keys, undefined, { concurrency: 4, decode: false })
      .then(() => {
        if (!this.destroyed) {
          void prewarmOutlinedSheetsAsync(specs);
        }
      });
  }

  private scheduleCluster(c: LaneSpawnCluster, clusterIdx = 0): void {
    const extraUnits =
      this.hasCurse('curse_relentless_tide') && c.enemyType !== 'boss' ? 1 : 0;
    const totalCount = c.count + Math.min(2, extraUnits);
    const spawnSpeedMult = this.hasCurse('curse_vanguard_escort') ? 0.8 : 1.0;

    let visitingBiomeId: ExpeditionId | undefined;
    const actInfo = this.getWaveAct();
    if (
      actInfo.visitingSquadRatio > 0 &&
      c.enemyType !== 'boss' &&
      clusterIdx % 4 === 1
    ) {
      const others = WORLD_ORDER.filter((id) => id !== this.expeditionId);
      if (others.length > 0) {
        visitingBiomeId =
          others[mixHash(this.waveNumber, clusterIdx, 31) % others.length];
      }
    }

    for (let i = 0; i < totalCount; i++) {
      this.pendingSpawns.push({
        spawnAt: (c.delay + i * c.interval) * spawnSpeedMult,
        lane: c.lane,
        enemyType: c.enemyType,
        warned: false,
        visitingBiomeId,
      });
    }
  }

  private resizeCanvas(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewportW = Math.max(320, rect.width || window.innerWidth);
    this.viewportH = Math.max(320, rect.height || window.innerHeight);
    this.canvas.width = Math.round(this.viewportW * dpr);
    this.canvas.height = Math.round(this.viewportH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const nextMode = getBattleLayoutMode(this.viewportW, this.viewportH);
    const modeChanged = nextMode !== this.layoutMode;
    this.layoutMode = nextMode;

    if (nextMode === 'landscape-dock') {
      const leftDockW = Math.max(138, Math.min(178, this.viewportW * 0.19));
      const rightDockW = Math.max(192, Math.min(238, this.viewportW * 0.26));
      const availLeft = leftDockW + 6;
      const availRight = this.viewportW - rightDockW - 6;
      const availW = Math.max(200, availRight - availLeft);
      const topPad = 8;
      const botPad = 8;
      const worldMinY = 52;
      const worldSpanY = 1220;
      const worldVisibleW = 706;
      this.viewScale = Math.min(
        availW / worldVisibleW,
        Math.max(120, this.viewportH - topPad - botPad) / worldSpanY
      );
      const centerX = (availLeft + availRight) * 0.5;
      this.viewOffsetX = centerX - this.worldW * 0.5 * this.viewScale;
      this.viewOffsetY = topPad - worldMinY * this.viewScale;
    } else if (nextMode === 'compact-square') {
      const topPad = 38;
      const botPad = 114;
      const worldMinY = 60;
      const worldSpanY = 1258 - worldMinY;
      const worldVisibleW = 706;
      this.viewScale = Math.min(
        this.viewportW / worldVisibleW,
        Math.max(120, this.viewportH - topPad - botPad) / worldSpanY
      );
      this.viewOffsetX = (this.viewportW - this.worldW * this.viewScale) * 0.5;
      this.viewOffsetY = topPad - worldMinY * this.viewScale;
    } else if (nextMode === 'portrait') {
      const topPad = Math.max(46, Math.min(58, this.viewportH * 0.072));
      const botPad =
        this.viewportH <= 700
          ? 142
          : Math.max(150, Math.min(168, this.viewportH * 0.195));
      const worldMinY = 60;
      const worldSpanY = 1258 - worldMinY;
      const worldVisibleW = 706;
      this.viewScale = Math.min(
        this.viewportW / worldVisibleW,
        Math.max(120, this.viewportH - topPad - botPad) / worldSpanY
      );
      this.viewOffsetX = (this.viewportW - this.worldW * this.viewScale) * 0.5;
      this.viewOffsetY = topPad - worldMinY * this.viewScale;
    } else {
      const topPad = Math.max(54, Math.min(68, this.viewportH * 0.072));
      const botPad = Math.max(202, Math.min(224, this.viewportH * 0.24));
      const worldSpanY = 1272 - 45;
      this.viewScale = Math.min(
        this.viewportW / this.worldW,
        Math.max(120, this.viewportH - topPad - botPad) / worldSpanY
      );
      this.viewOffsetX = (this.viewportW - this.worldW * this.viewScale) * 0.5;
      this.viewOffsetY = topPad - 45 * this.viewScale;
    }
    this.terrainGradCache = null;
    if (modeChanged && this.engineInitialized && !this.destroyed) {
      this.pushHudSnapshot();
    }
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.viewOffsetX) / Math.max(0.001, this.viewScale),
      y: (sy - this.viewOffsetY) / Math.max(0.001, this.viewScale),
    };
  }

  // ===== Public Control API =====

  public getEnemiesToSpawn(): number {
    return this.phase === 'wave' ? this.pendingSpawns.length : 0;
  }

  public setUserPaused(paused: boolean): void {
    this.userPaused = paused;
    this.pushHudSnapshot();
  }

  public setSystemPaused(paused: boolean): void {
    this.systemPaused = paused;
    this.pushHudSnapshot();
  }

  public setBattleSpeed(speed: 1 | 2): void {
    soundEngine.playClick();
    this.battleSpeed = speed;
    this.pushHudSnapshot();
  }

  public selectHandCard(handIdx: number | null): void {
    if (this.phase !== 'wave') return;
    if (handIdx === null || handIdx < 0 || handIdx >= this.hand.length) {
      if (this.selectedHandIndex !== null) soundEngine.playCardCancel();
      this.selectedHandIndex = null;
      this.pushHudSnapshot();
      return;
    }
    const cardId = this.hand[handIdx];
    if (this.mana < this.getEffectiveManaCost(cardId, handIdx)) {
      soundEngine.playDeny();
      return;
    }
    if (this.selectedHandIndex === handIdx) {
      soundEngine.playCardCancel();
      this.selectedHandIndex = null;
    } else {
      soundEngine.playCardPickup();
      this.selectedHandIndex = handIdx;
    }
    this.pushHudSnapshot();
  }

  public beginCardDrag(handIdx: number, clientX: number, clientY: number): void {
    if (this.phase !== 'wave') return;
    if (handIdx < 0 || handIdx >= this.hand.length) return;
    if (this.mana < this.getEffectiveManaCost(this.hand[handIdx], handIdx)) {
      soundEngine.playDeny();
      return;
    }
    soundEngine.playCardPickup();
    this.draggingHandIndex = handIdx;
    this.selectedHandIndex = handIdx;
    const w = this.screenToWorld(clientX, clientY);
    this.hoverWorldX = w.x;
    this.hoverWorldY = w.y;
    this.pointerInsideCanvas = true;
    this.pushHudSnapshot();
  }

  public updateCardDrag(clientX: number, clientY: number): void {
    if (this.draggingHandIndex === null) return;
    const w = this.screenToWorld(clientX, clientY);
    this.hoverWorldX = w.x;
    this.hoverWorldY = w.y;
    this.pointerInsideCanvas = true;
  }

  public endCardDrag(clientX: number, clientY: number): void {
    const idx = this.draggingHandIndex;
    this.draggingHandIndex = null;
    this.selectedHandIndex = null;
    this.pointerInsideCanvas = false;
    if (idx === null || this.phase !== 'wave') {
      this.pushHudSnapshot();
      return;
    }
    const w = this.screenToWorld(clientX, clientY);
    const deployed = this.tryDeployCardAt(idx, w.x, w.y);
    if (!deployed) {
      if (w.y <= DEPLOY_MAX_Y + 40) {
        soundEngine.playDeny();
      } else {
        soundEngine.playCardCancel();
      }
    }
    this.pushHudSnapshot();
  }

  public cancelCardDrag(): void {
    if (this.draggingHandIndex !== null || this.selectedHandIndex !== null) {
      soundEngine.playCardCancel();
    }
    this.draggingHandIndex = null;
    this.selectedHandIndex = null;
    this.pointerInsideCanvas = false;
    this.pushHudSnapshot();
  }

  private handleCanvasPointerMove(e: PointerEvent): void {
    if (this.draggingHandIndex !== null || e.isPrimary === false) return;
    const w = this.screenToWorld(e.clientX, e.clientY);
    this.hoverWorldX = w.x;
    this.hoverWorldY = w.y;
    this.pointerInsideCanvas = true;
  }

  private handleCanvasPointerDown(e: PointerEvent): void {
    if (this.draggingHandIndex !== null || e.isPrimary === false) return;
    if (this.phase !== 'wave' || this.userPaused || this.systemPaused) return;
    if (this.selectedHandIndex === null) return;
    const w = this.screenToWorld(e.clientX, e.clientY);
    if (this.tryDeployCardAt(this.selectedHandIndex, w.x, w.y)) {
      this.selectedHandIndex = null;
      this.pointerInsideCanvas = false;
      this.pushHudSnapshot();
    } else {
      this.selectedHandIndex = null;
      this.pointerInsideCanvas = false;
      soundEngine.playCardCancel();
      this.pushHudSnapshot();
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.phase !== 'wave' || this.userPaused || this.systemPaused) return;
    if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
      this.selectHandCard(Number(e.key) - 1);
    } else if (e.key === ' ' || e.key.toLowerCase() === 'q') {
      e.preventDefault();
      this.triggerSkill1();
    } else if (e.key === 'Escape') {
      this.selectedHandIndex = null;
      this.draggingHandIndex = null;
      this.pushHudSnapshot();
    }
  }

  private canDeployCardAt(cardId: CardId, x: number, y: number): boolean {
    if (x < PLAY_MIN_X - 24 || x > PLAY_MAX_X + 24) return false;
    const def = CARD_DEFS[cardId];
    const minY = this.getDeployMinY(cardId);
    if (y < minY || y > DEPLOY_MAX_Y + 40) return false;
    if (def.kind !== 'spell') {
      const lockedLane = this.currentWave?.lockedLane ?? null;
      if (lockedLane === 1 && x > KEEP_X + 4) return false;
      if (lockedLane === 0 && x < KEEP_X - 4) return false;
      const pad = def.kind === 'building' ? 18 : 0;
      if (isInsideKeepFootprint(x, y, pad)) return false;
      const towerPad = def.kind === 'building' ? 18 : 12;
      for (const t of this.enemyTowers) {
        if (t.hp <= 0) continue;
        if (Math.hypot(x - t.x, y - t.y) < t.radius + towerPad) return false;
      }
    }
    return true;
  }

  private tryDeployCardAt(handIdx: number, rawX: number, rawY: number): boolean {
    if (handIdx < 0 || handIdx >= this.hand.length) return false;
    const cardId = this.hand[handIdx];
    const def = CARD_DEFS[cardId];
    const cost = this.getEffectiveManaCost(cardId, handIdx);
    if (this.mana < cost) return false;
    if (!this.canDeployCardAt(cardId, rawX, rawY)) return false;

    const lockedLane = this.currentWave?.lockedLane ?? null;
    let x = Math.max(PLAY_MIN_X + 12, Math.min(PLAY_MAX_X - 12, rawX));
    if (def.kind !== 'spell') {
      if (lockedLane === 1) x = Math.min(412, x);
      else if (lockedLane === 0) x = Math.max(428, x);
    }
    const zoneMinY = this.getDeployMinY(cardId);
    const minY = zoneMinY + (def.kind === 'spell' ? 14 : 6);
    const y = Math.max(minY, Math.min(DEPLOY_MAX_Y, rawY));
    const deployY =
      def.kind === 'building'
        ? Math.max(zoneMinY + 18, Math.min(DEPLOY_MAX_Y - 22, y))
        : y;
    if (def.kind !== 'spell') {
      const pad = def.kind === 'building' ? 18 : 0;
      if (isInsideKeepFootprint(x, deployY, pad)) return false;
      const towerPad = def.kind === 'building' ? 18 : 12;
      for (const t of this.enemyTowers) {
        if (t.hp <= 0) continue;
        if (Math.hypot(x - t.x, deployY - t.y) < t.radius + towerPad) return false;
      }
    }

    this.mana -= cost;
    this.hasPlayedCardThisRun = true;
    if (this.chainDiscountReady) this.chainDiscountReady = false;
    if (this.vexDiscountReady && handIdx === this.hand.length - 1) {
      this.vexDiscountReady = false;
    }
    if (this.activeCommander === 'tinkerspark') {
      this.cardsPlayedForDiscount =
        this.cardsPlayedForDiscount >= 3 ? 0 : this.cardsPlayedForDiscount + 1;
    }
    const level = this.save.cardLevels[cardId] ?? 1;
    const stats = getCardStatsAtLevel(cardId, level);

    // Wizard Spellfire Charge (Incant): playing ANY Spell or Wizard card adds +1 Charge to active Wizards!
    const emberOverflowLv = this.getPerkLevel('wiz_ember_overflow');
    if (def.kind === 'spell' || def.faction === 'pyre') {
      const chargeGain = def.kind === 'spell' && emberOverflowLv > 0 ? 2 : 1;
      for (let i = 0; i < this.playerUnits.length; i++) {
        const u = this.playerUnits[i];
        if (u.faction === 'pyre' && u.hp > 0) {
          u.arcaneCharges = Math.min(3, u.arcaneCharges + chargeGain);
        }
      }
    }

    if (def.kind === 'spell') {
      this.spellsCastThisRun++;
      // Wizard Spellfire mana refund (0.4 / 1.0 / 1.2)
      const pyreTier = this.getSynergyTier('pyre');
      if (pyreTier >= 2) {
        const refund = pyreTier >= 6 ? 1.2 : pyreTier >= 4 ? 1.0 : 0.4;
        this.mana = Math.min(this.maxMana, this.mana + refund);
      }
      // Role Boon: Spellweaver refunds 1 Mana every 3rd spell
      if (this.getPerkLevel('role_spellweaver') > 0) {
        this.spellsCastForWeaver++;
        if (this.spellsCastForWeaver >= 3) {
          this.spellsCastForWeaver = 0;
          this.mana = Math.min(this.maxMana, this.mana + 1);
          this.spawnFloatingText(x, y - 56, '+1 MANA', '#7eeeff');
        }
      }
      // Chronomancer Vex passive: discount rightmost card after spell
      if (this.activeCommander === 'vex' && this.vexDiscountCd <= 0) {
        this.vexDiscountReady = true;
        this.vexDiscountCd = 6.0;
      }
      this.castSpellCard(cardId, x, y, stats);

      // Ascended: Spellblade Swarm (every 2nd non-echo Spell cast drops 2 Swarm copies)
      if (this.getPerkLevel('asc_mix_spellblade_swarm') > 0) {
        this.spellsCastForBladeSwarm++;
        if (this.spellsCastForBladeSwarm % 2 === 0) {
          const swarmCardId =
            this.save.equippedDeck.find((cid) => {
              const cd = CARD_DEFS[cid];
              return cd?.primaryRole === 'swarm';
            }) ?? 'squire_trio';
          const swarmStats = getCardStatsAtLevel(
            swarmCardId,
            this.save.cardLevels[swarmCardId] ?? 1
          );
          const swarmLane: 0 | 1 =
            lockedLane !== null ? (lockedLane === 0 ? 1 : 0) : x < 420 ? 0 : 1;
          const sx =
            lockedLane === 1 ? Math.min(412, x) : lockedLane === 0 ? Math.max(428, x) : x;
          let sy = Math.min(DEPLOY_MAX_Y, Math.max(DEPLOY_MIN_Y_SPELL + 10, y));
          if (isInsideKeepFootprint(sx, sy, 4)) {
            sy = KEEP_FOOTPRINT.minY - 8;
          }
          this.spawnPlayerCardUnits(
            swarmCardId,
            swarmLane,
            sx,
            sy,
            { ...swarmStats, spawnCount: 2 },
            true
          );
          this.spawnFloatingText(sx, sy - 42, '+2 SWARM!', '#a8ffd0');
        }
      }
    } else if (def.kind === 'building') {
      const lane: 0 | 1 = lockedLane !== null ? (lockedLane === 0 ? 1 : 0) : x < 420 ? 0 : 1;
      this.spawnPlayerBuilding(cardId, lane, x, deployY, stats);
      soundEngine.playBuildingSummon(def.faction);
      this.spawnRing(x, deployY, 72, def.accentColor, 4);
    } else {
      const lane: 0 | 1 = lockedLane !== null ? (lockedLane === 0 ? 1 : 0) : x < 420 ? 0 : 1;
      const mut = this.cardMutationMap.get(cardId);
      let extraSpawn = mut?.buffId === 'u_plus1_spawn' ? 1 : 0;
      if (def.primaryRole === 'swarm' && this.isArchetypeActive('swarm')) {
        this.swarmCardsPlayedForOverwhelm++;
        if (this.swarmCardsPlayedForOverwhelm % 3 === 0) {
          extraSpawn += 1;
          this.spawnFloatingText(x, y - 34, 'OVERWHELM +1!', '#34d399');
        }
      }
      const spawnStats =
        extraSpawn > 0 ? { ...stats, spawnCount: stats.spawnCount + extraSpawn } : stats;
      this.spawnPlayerCardUnits(cardId, lane, x, y, spawnStats);
      soundEngine.playUnitSummon(def.faction, getCardSummonArchetype(cardId));
      this.spawnRing(x, y, 56, def.accentColor, 3.5);

      // Ascended: Siege Engineers (bonus shot from combat turrets when playing a Ranged card, 3s CD)
      if (
        def.isRanged &&
        this.getPerkLevel('asc_mix_siege_engineers') > 0 &&
        this.siegeEngineersCd <= 0
      ) {
        let firedAny = false;
        for (const b of this.buildings) {
          if (b.hp <= 0 || (b.kind !== 'sniper' && b.kind !== 'splash')) continue;
          if (this.fireTurretBuildingShot(b)) firedAny = true;
        }
        if (firedAny) {
          this.siegeEngineersCd = 3.0;
        }
      }
    }

    // Ascended: Judgment of the Crown (every 3rd Human card played)
    if (
      def.faction === 'crownward' &&
      this.getPerkLevel('asc_human_crown_judgment') > 0
    ) {
      this.humanCardsPlayedForJudgment++;
      if (this.humanCardsPlayedForJudgment % 3 === 0) {
        this.syncUnitCachesIfDirty();
        let px = 420;
        let py = 560;
        let bestCount = -1;
        let bestY = -1;
        for (let i = 0; i < this.enemyUnits.length; i++) {
          const e = this.enemyUnits[i];
          if (e.hp <= 0) continue;
          let count = 0;
          for (let j = 0; j < this.enemyUnits.length; j++) {
            const o = this.enemyUnits[j];
            if (o.hp <= 0) continue;
            const dx = o.x - e.x;
            const dy = o.y - e.y;
            if (dx * dx + dy * dy <= 12100) count++;
          }
          if (count > bestCount || (count === bestCount && e.y > bestY)) {
            bestCount = count;
            bestY = e.y;
            px = e.x;
            py = e.y;
          }
        }
        const pillarDmg = Math.round(90 + this.waveNumber * 8);
        this.spawnRing(px, py, 110, '#ffe082', 6);
        this.spawnStarburst(px, py, 85, '#fff9d6', 12);
        this.spawnFloatingText(px, py - 46, 'CROWN JUDGMENT!', '#ffe082');
        for (let i = 0; i < this.enemyUnits.length; i++) {
          const e = this.enemyUnits[i];
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - px, e.y - py) <= 110 + e.radius) {
            this.applyMitigatedProcDamage(e, pillarDmg, { applyShatter: true });
            e.stunTimer = Math.max(e.stunTimer, 1.1);
          }
        }
        for (let i = 0; i < this.playerUnits.length; i++) {
          const ally = this.playerUnits[i];
          if (ally.hp <= 0 || ally.faction !== 'crownward') continue;
          if (Math.hypot(ally.x - px, ally.y - py) <= 160) {
            this.healAlliedUnit(ally, ally.maxHp * 0.12);
          }
        }
      }
    }

    // Track Royal Frenzy surge perk
    if (this.getPerkLevel('frenzy_surge') > 0) {
      this.cardsPlayedForFrenzy++;
      if (this.cardsPlayedForFrenzy >= 4) {
        this.cardsPlayedForFrenzy = 0;
        this.frenzySurgeTimer = 4.0;
        const cmdPos = this.getCommanderWorldPos();
        this.spawnRing(cmdPos.x, cmdPos.footY - 34, 210, '#ffd54f', 5);
        this.spawnFloatingText(cmdPos.x, cmdPos.footY - 88, 'ROYAL FRENZY!', '#ffd54f');
        soundEngine.playRally();
      }
    }

    // Bottom-of-deck FIFO cycling
    this.deckQueue.push(cardId);
    const next = this.deckQueue.shift() ?? cardId;
    this.hand[handIdx] = next;
    return true;
  }

  private castSpellCard(
    cardId: CardId,
    x: number,
    y: number,
    stats: ReturnType<typeof getCardStatsAtLevel>,
    powerMult = 1,
    isEcho = false
  ): void {
    const def = CARD_DEFS[cardId];
    const mut = this.cardMutationMap.get(cardId);
    const surgeLv = this.getPerkLevel('spell_surge');
    const weaverLv = this.getPerkLevel('role_spellweaver');
    const overflowLv = this.getPerkLevel('wiz_ember_overflow');
    const kegLv = cardId === 'barrel_roll' ? this.getPerkLevel('orc_volatile_kegs') : 0;
    const ignisMult = this.activeCommander === 'ignis' ? 1.2 : 1.0;
    const lensLv = this.getRelicLevel('relic_solar_lens');
    const lensMult = [1, 1.14, 1.24, 1.36][Math.min(3, lensLv)];
    const mutDmgMult = mut?.buffId === 's_rad45_dmg35' ? 1.35 : 1;
    const mutRadMult =
      mut?.buffId === 's_rad45_dmg35' ? 1.45 : mut?.drawbackId === 'd_s_rad_minus20' ? 0.8 : 1;
    const dmgMult =
      (1 + 0.14 * surgeLv + 0.14 * weaverLv + 0.12 * overflowLv + 0.2 * kegLv) *
      ignisMult *
      lensMult *
      mutDmgMult *
      powerMult;
    const radiusMult = (1 + Math.min(0.7, 0.04 * surgeLv + 0.25 * kegLv)) * mutRadMult;
    const radius = stats.spellRadius * radiusMult;
    const damage = Math.round(stats.damage * dmgMult);
    const cardLv = this.save.cardLevels[cardId] ?? 1;

    if (!isEcho) {
      if (mut?.drawbackId === 'd_s_keep_hp3') {
        const hpCost = Math.max(1, Math.floor(this.keepHp * 0.03));
        this.keepHp = Math.max(1, this.keepHp - hpCost);
        this.keepHitFlash = 0.12;
      }
      if (this.isArchetypeActive('spell')) {
        this.spellsCastForArcaneEcho++;
        if (this.spellsCastForArcaneEcho % 3 === 0) {
          this.mana = Math.min(this.maxMana, this.mana + 1);
          this.skill1Cd = Math.max(0, this.skill1Cd - 2.0);
          this.spawnFloatingText(x, y - 72, 'ARCANE ECHO! +1 MANA', '#c084fc');
        }
      }
      const pyreTier = this.getSynergyTier('pyre');
      if (pyreTier >= 4) {
        this.spellfireNonWizBuffTimer = pyreTier >= 6 ? 5.0 : 4.0;
      }
      const hourglassLv = this.getRelicLevel('relic_ember_hourglass');
      if (hourglassLv > 0) {
        const trim = [0, 0.5, 0.8, 1.2][Math.min(3, hourglassLv)];
        this.skill1Cd = Math.max(0, this.skill1Cd - trim);
      }
      if (this.getPerkLevel('asc_wiz_arcane_echo') > 0) {
        this.pendingEchoSpells.push({ delay: 1.2, cardId, x, y, stats });
        this.skill1Cd = Math.max(0, this.skill1Cd - 1.5);
      }
      if (mut?.buffId === 's_echo_60' && Math.random() < 0.6) {
        this.pendingEchoSpells.push({ delay: 0.38, cardId, x, y, stats });
      }
    }

    soundEngine.playSpellWindup(cardId, this.battleSpeed);

    const delay =
      (SPELL_TRAVEL_DELAYS[cardId] ?? 0) + (mut?.drawbackId === 'd_s_delay_06' ? 0.6 : 0);
    const impact: PendingSpellImpact = {
      cardId,
      x,
      y,
      radius,
      damage,
      cardLv,
      powerMult,
      delay,
      totalDelay: delay,
      impactSfxLead: SPELL_IMPACT_SFX_LEAD[cardId] ?? 0,
      impactSfxPlayed: false,
      isEcho,
      freezeDuration: stats.freezeDuration,
      slowDuration: def.spellSlowDuration ?? (cardId === 'arrow_rain' ? 3.5 : 3),
      slowFactor: def.spellSlowFactor ?? (cardId === 'arrow_rain' ? 0.42 : 0.55),
      lensLv,
    };

    if (delay <= 0) {
      this.resolveSpellImpact(impact);
      return;
    }

    this.pendingSpellImpacts.push(impact);

    if (cardId === 'wiz_fireball') {
      this.spawnDropVfx('meteor', x, y, {
        duration: delay,
        startX: x - 210,
        startY: y - 620,
        showShadow: true,
        shadowRadius: radius * 0.45,
      });
    } else if (cardId === 'barrel_roll') {
      this.spawnDropVfx('keg', x, y, {
        duration: delay,
        showShadow: true,
        shadowRadius: 34,
      });
    } else if (cardId === 'elf_volley') {
      for (let i = 0; i < 12; i++) {
        const ang = Math.random() * Math.PI * 2;
        const r = Math.random() * radius * 0.85;
        const tx = x + Math.cos(ang) * r;
        const ty = y + Math.sin(ang) * r;
        const dur = 0.22 + (i / 11) * 0.30 + Math.random() * 0.04;
        const dropH = Math.round(1250 * dur);
        const startX = tx - Math.round(dropH * 0.16);
        const startY = ty - dropH;
        this.projectiles.push({
          team: 'player',
          x: startX,
          y: startY,
          startX,
          startY,
          targetX: tx,
          targetY: ty,
          kind: 'arrow',
          style: 'star_bolt',
          progress: 0,
          duration: dur,
          damage: 0,
          slowFactor: 0,
          slowDuration: 0,
          splashRadius: 0,
        });
      }
    } else if (cardId === 'arrow_rain') {
      for (let i = 0; i < 12; i++) {
        const ang = Math.random() * Math.PI * 2;
        const r = Math.random() * radius * 0.85;
        const tx = x + Math.cos(ang) * r;
        const ty = y + Math.sin(ang) * r;
        const dur = 0.17 + (i / 11) * 0.28 + Math.random() * 0.04;
        const dropH = Math.round(1450 * dur);
        const startX = tx;
        const startY = ty - dropH;
        this.projectiles.push({
          team: 'player',
          x: startX,
          y: startY,
          startX,
          startY,
          targetX: tx,
          targetY: ty,
          kind: 'arrow',
          style: 'arrow',
          progress: 0,
          duration: dur,
          damage: 0,
          slowFactor: 0,
          slowDuration: 0,
          splashRadius: 0,
        });
      }
    } else if (cardId === 'frost_nova' || cardId === 'spartan_flare') {
      const telegraphColor = cardId === 'frost_nova' ? '#6ce2ff' : '#ffd54f';
      this.spawnRing(x, y, radius, telegraphColor, 4, Math.max(0.45, delay));
    }
  }

  private resolveSpellImpact(impact: PendingSpellImpact): void {
    const {
      cardId,
      x,
      y,
      radius,
      damage,
      cardLv,
      powerMult,
      freezeDuration,
      slowDuration,
      slowFactor,
      lensLv,
    } = impact;

    if (!impact.impactSfxPlayed) {
      impact.impactSfxPlayed = true;
      soundEngine.playSpellImpact(cardId);
    }
    if (cardId === 'frost_nova') {
      this.spawnRing(x, y, radius, '#6ce2ff', 6);
      this.spawnStarburst(x, y, radius * 0.72, '#c8f6ff', 10);
      this.spawnFrostBurst(x, y, radius);
      this.triggerShake(0.16, 5);
    } else if (cardId === 'wiz_fireball') {
      this.spawnRing(x, y, radius, '#ff8a42', 6);
      this.spawnStarburst(x, y, radius * 0.85, '#ffe082', 12);
      this.triggerShake(0.22, 6);
      this.bannerZones.push({
        x,
        y,
        radius: radius * 0.82,
        life: cardLv >= 3 ? 5.0 : 3.0,
        maxLife: cardLv >= 3 ? 5.0 : 3.0,
        pulseTimer: 0.4,
        kind: 'ember',
        dps: Math.round(damage * 0.28),
        maxHpPctPerSec: 0.022,
        bossMaxHpPctPerSec: 0.011,
      });
    } else if (cardId === 'spartan_flare') {
      this.spawnRing(x, y, radius, '#ffd54f', 6);
      this.spawnStarburst(x, y, radius * 0.9, '#fff7c2', 12);
      this.triggerShake(0.18, 5);
    } else if (cardId === 'barrel_roll') {
      this.spawnRing(x, y, radius, '#ff9f43', 5);
      this.spawnStarburst(x, y, radius * 0.75, '#ffe694', 10);
      this.triggerShake(0.16, 4.5);
      const gobStats = getCardStatsAtLevel('goblin_swarm', this.save.cardLevels.goblin_swarm ?? 1);
      const lockedLane = this.currentWave?.lockedLane ?? null;
      const gobLane: 0 | 1 = lockedLane !== null ? (lockedLane === 0 ? 1 : 0) : x < 420 ? 0 : 1;
      const gobX =
        lockedLane === 1 ? Math.min(412, x) : lockedLane === 0 ? Math.max(428, x) : x;
      this.spawnPlayerCardUnits(
        'goblin_swarm',
        gobLane,
        gobX,
        Math.min(DEPLOY_MAX_Y, y + 12),
        {
          ...gobStats,
          spawnCount: Math.max(1, Math.round((cardLv >= 3 ? 3 : 2) * powerMult)),
        },
        true
      );
    } else if (cardId === 'elf_volley') {
      this.spawnRing(x, y, radius, '#4fd18a', 5);
      this.spawnStarburst(x, y, radius * 0.65, '#9effd6', 10);
    } else {
      this.spawnRing(x, y, radius, '#73f09b', 5);
    }

    const spellDmgType: DamageSoundType =
      cardId === 'frost_nova'
        ? 'frost'
        : cardId === 'wiz_fireball'
        ? 'fire'
        : cardId === 'spartan_flare'
        ? 'arcane'
        : cardId === 'barrel_roll'
        ? 'explosive'
        : 'pierce';

    const mut = this.cardMutationMap.get(cardId);
    this.syncUnitCachesIfDirty();
    for (let i = 0; i < this.enemyUnits.length; i++) {
      const u = this.enemyUnits[i];
      if (u.hp <= 0) continue;
      if (Math.hypot(u.x - x, u.y - y) <= radius + u.radius) {
        this.damageUnit(u, damage, 0, cardId === 'barrel_roll' ? -160 : -60, undefined, false, spellDmgType);
        if (lensLv > 0) {
          u.shatterTimer = Math.max(u.shatterTimer, 2.5);
        }
        if (this.activeCommander === 'ignis' || cardId === 'wiz_fireball') {
          u.burnTimer = Math.max(u.burnTimer, 3.0);
          u.burnDps = Math.max(u.burnDps, Math.round(damage * 0.22));
        }
        if (cardId === 'frost_nova') {
          const spireFrost = this.save.castleLevels.spire >= 5 ? 0.5 : 0;
          u.stunTimer = Math.max(u.stunTimer, freezeDuration + spireFrost);
          u.slowTimer = Math.max(u.slowTimer, slowDuration);
          u.slowFactor = Math.max(u.slowFactor, slowFactor);
          if (u.shatterTimer <= 0) soundEngine.playShatter();
          u.shatterTimer = Math.max(u.shatterTimer, 4.0);
        } else if (cardId === 'spartan_flare') {
          u.stunTimer = Math.max(u.stunTimer, cardLv >= 3 ? 2.4 : 1.6);
          if (u.shatterTimer <= 0) soundEngine.playShatter();
          u.shatterTimer = Math.max(u.shatterTimer, 4.0);
        } else if (cardId === 'elf_volley') {
          u.markStacks = Math.min(3, u.markStacks + (cardLv >= 3 ? 3 : 2));
        } else if (cardId === 'arrow_rain') {
          u.slowTimer = Math.max(u.slowTimer, slowDuration);
          u.slowFactor = Math.max(u.slowFactor, slowFactor);
        }
        if (mut?.buffId === 's_stun_18') {
          u.stunTimer = Math.max(u.stunTimer, 1.8);
        }
      }
    }

    if (cardId === 'spartan_flare') {
      let hastedCount = 0;
      for (let i = 0; i < this.playerUnits.length; i++) {
        const ally = this.playerUnits[i];
        if (ally.hp <= 0) continue;
        if (Math.hypot(ally.x - x, ally.y - y) <= radius + ally.radius) {
          ally.flareHasteTimer = Math.max(ally.flareHasteTimer, 3.0);
          this.spawnRing(ally.x, ally.y - 6, 30, '#ffd54f', 2.5);
          hastedCount++;
        }
      }
      if (hastedCount > 0) {
        this.spawnFloatingText(x, y - 44, '+18% HASTE!', '#ffd54f');
      }
    }

    // Spells can also break in-lane destructible caches and Volatile Goblin Kegs
    for (const c of this.caches) {
      if (c.hp <= 0) continue;
      if (Math.hypot(c.x - x, c.y - y) <= radius + c.radius) {
        c.hp -= damage;
        c.hitFlash = 0.14;
        soundEngine.playCombatHit(spellDmgType, 'wood', { heavy: damage >= 45 });
      }
    }
    if (this.volatileKeg && !this.volatileKeg.exploded && this.volatileKeg.hp > 0) {
      if (Math.hypot(this.volatileKeg.x - x, this.volatileKeg.y - y) <= radius + this.volatileKeg.radius) {
        this.damageVolatileKeg(damage, spellDmgType);
      }
    }

    // Spells also damage living Enemy Guard Towers (85% damage)
    for (const t of this.enemyTowers) {
      if (t.hp <= 0) continue;
      if (Math.hypot(t.x - x, t.y - y) <= radius + t.radius) {
        this.damageEnemyTower(t, Math.round(damage * 0.85), spellDmgType);
      }
    }

    // Spells can also chip the Enemy Gate if aimed on it
    if (Math.hypot(420 - x, ENEMY_GATE_Y - y) <= radius + 120 || y <= 265) {
      this.damageGate(Math.round(damage * 0.65), spellDmgType);
    }
  }

  private getLaneX(lane: 0 | 1, y: number): number {
    const base = this.def.layout?.laneX?.[lane] ?? LANE_X[lane];
    const cr = this.def.layout?.crossroadCenter;
    if (!cr) return base;
    const dist = Math.abs(y - cr.y);
    if (dist > 260) return base;
    const factor = 0.5 * (1 + Math.cos((dist / 260) * Math.PI));
    return base + (420 - base) * cr.pullStrength * factor;
  }

  private getBridgeHalfW(lane: 0 | 1): number {
    return this.def.layout?.bridgeHalfWidths?.[lane] ?? 84;
  }

  private getLaneBuff(lane: 0 | 1): 'haste' | 'ward' | null {
    return this.def.layout?.laneBuffs?.[lane] ?? null;
  }

  private spawnPlayerBuilding(
    cardId: CardId,
    lane: 0 | 1,
    x: number,
    y: number,
    stats: ReturnType<typeof getCardStatsAtLevel>
  ): void {
    const def = CARD_DEFS[cardId];
    if (!def.buildingKind) return;
    // Max 2 active structures: expire oldest cleanly when deploying a 3rd
    if (this.buildings.length >= 2) {
      const oldest = this.buildings.shift()!;
      this.spawnDustBurst(oldest.x, oldest.y, 10, '#d7ccc8');
    }

    const mut = this.cardMutationMap.get(cardId);
    const fortressGridActive = this.isArchetypeActive('building');
    const level = this.save.cardLevels[cardId] ?? 1;
    const wcMult = this.getWarCollegeMult();
    const archLv = this.getPerkLevel('role_architect');
    const hpMutMult =
      mut?.buffId === 'b_life_hp60' ? 1.6 : mut?.drawbackId === 'd_b_hp_minus30' ? 0.7 : 1;
    const lifeMutMult = mut?.buffId === 'b_life_hp60' ? 1.6 : 1;
    const pulseMutMult = mut?.buffId === 'b_pulse_45' ? 1.45 : 1;
    const hpPerk = (1 + 0.25 * archLv) * hpMutMult;
    const duration =
      (def.buildingDuration ?? 26) *
      (1 + 0.25 * archLv) *
      lifeMutMult *
      (fortressGridActive ? 1.35 : 1);
    const basePulse =
      stats.attackCooldown > 0
        ? stats.attackCooldown
        : def.buildingPulseInterval ?? 2.0;
    const pulseInterval = Math.max(
      0.35,
      basePulse / ((1 + 0.15 * archLv) * pulseMutMult)
    );
    const maxHp = Math.round(stats.hp * wcMult * hpPerk);
    const medicLv = this.getPerkLevel('role_field_medic');
    const eagleLv = this.getPerkLevel('role_eagle_eye');
    const salvoLv = def.faction === 'solar' ? this.getPerkLevel('spartan_siege_salvo') : 0;

    this.buildings.push({
      id: this.nextEntityId++,
      cardId,
      faction: def.faction,
      kind: def.buildingKind,
      lane,
      x,
      y,
      radius: def.radius,
      drawSize: def.drawSize,
      hp: maxHp,
      maxHp,
      duration,
      elapsed: 0,
      pulseTimer: Math.min(1.1, pulseInterval * 0.6),
      pulseInterval,
      pulseCount: 0,
      damage:
        def.buildingKind === 'shrine'
          ? Math.round(stats.damage * wcMult * (1 + 0.18 * medicLv + 0.25 * this.getPerkLevel('human_divine_mend')))
          : def.buildingKind === 'spawner' || def.buildingKind === 'manawell'
          ? def.baseDamage
          : Math.round(stats.damage * wcMult * (1 + 0.14 * eagleLv + 0.22 * salvoLv)),
      range: (() => {
        const baseRange =
          def.buildingKind === 'sniper'
            ? Math.round(stats.attackRange * (1 + 0.15 * eagleLv))
            : stats.attackRange;
        return baseRange > 0 && this.getPerkLevel('asc_mix_siege_engineers') > 0
          ? Math.round(baseRange * 1.3)
          : baseRange;
      })(),
      splashRadius: stats.splashRadius,
      knockbackForce: stats.knockbackForce,
      level,
      hitFlash: 0,
      spriteKey: def.buildingSpriteKey ?? def.buildingFallbackSpriteKey ?? 'tower_archer_lv3',
      fallbackSpriteKey: def.buildingFallbackSpriteKey ?? 'tower_archer_lv3',
      spawnGuardsOnExpire: mut?.buffId === 'b_expire_guards',
    });
    if (fortressGridActive) {
      this.syncUnitCachesIfDirty();
      this.spawnRing(x, y, 115, '#94a3b8', 4.5);
      for (let i = 0; i < this.enemyUnits.length; i++) {
        const foe = this.enemyUnits[i];
        if (foe.hp <= 0) continue;
        const dx = foe.x - x;
        const dy = foe.y - y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 115 + foe.radius) {
          const inv = 1 / Math.max(1, dist);
          foe.kbVx += dx * inv * 95;
          foe.kbVy += dy * inv * 95 - 120;
          foe.stunTimer = Math.max(foe.stunTimer, 1.0);
        }
      }
      this.spawnFloatingText(x, y - 66, 'FORTRESS GRID!', '#cbd5e1');
    }
    this.spawnFloatingText(x, y - 48, def.name.toUpperCase(), def.accentColor);
  }

  private spawnPlayerCardUnits(
    cardId: CardId,
    lane: 0 | 1,
    cx: number,
    cy: number,
    stats: ReturnType<typeof getCardStatsAtLevel>,
    allowAnyZone = false
  ): void {
    const def = CARD_DEFS[cardId];
    const mut = this.cardMutationMap.get(cardId);
    const wcMult = this.getWarCollegeMult();
    const isHeavy = def.primaryRole === 'tank';
    const isSwarm = def.primaryRole === 'swarm';
    const isRangedRole = def.primaryRole === 'ranged';
    const isStrikerRole = def.primaryRole === 'striker';
    const swarmArchActive = isSwarm && this.isArchetypeActive('swarm');
    const tankArchActive = isHeavy && this.isArchetypeActive('tank');
    const rangedArchActive = isRangedRole && this.isArchetypeActive('ranged');
    const strikerArchActive = isStrikerRole && this.isArchetypeActive('striker');
    const aegisRelicLv = !def.isRanged ? this.getRelicLevel('relic_bronze_aegis') : 0;
    const aegisRelicHpMult = [1, 1.1, 1.16, 1.24][Math.min(3, aegisRelicLv)];
    const aegisRelicArmor = [0, 0.08, 0.14, 0.2][Math.min(3, aegisRelicLv)];
    const quiverLv = def.isRanged ? this.getRelicLevel('relic_starleaf_quiver') : 0;
    const quiverAtkSpdMult = [1, 1.1, 1.18, 1.28][Math.min(3, quiverLv)];
    const quiverRangeMult = [1, 1.08, 1.14, 1.22][Math.min(3, quiverLv)];
    const powderMult = [1, 1.15, 1.25, 1.38][Math.min(3, this.getRelicLevel('relic_marsh_powderhorn'))];
    const mutTwinMult = mut?.buffId === 'u_plus1_spawn' ? 0.8 : 1;
    const mutHpMult =
      (mut?.buffId === 'u_hp_55' ? 1.55 : mut?.drawbackId === 'd_u_hp_minus22' ? 0.78 : 1) *
      mutTwinMult;
    const mutDmgMult = (mut?.buffId === 'u_dmg_45' ? 1.45 : 1) * mutTwinMult;
    const mutSpdMult =
      mut?.buffId === 'u_spd_35' ? 1.35 : mut?.drawbackId === 'd_u_spd_minus18' ? 0.82 : 1;
    const mutAtkSpdMult = mut?.drawbackId === 'd_u_atkspd_minus20' ? 0.8 : 1;
    const hpPerk =
      (1 +
        0.12 * this.getPerkLevel('iron_bastion') +
        (isHeavy ? 0.18 * this.getPerkLevel('role_juggernaut') : 0) +
        (def.unitKind === 'orc' || def.unitKind === 'boss'
          ? 0.18 * this.getPerkLevel('orc_ironhide_charge')
          : 0)) *
      aegisRelicHpMult *
      mutHpMult;
    const dmgPerk =
      (def.isHealer
        ? 1
        : 1 +
          0.1 * this.getPerkLevel('vanguard_steel') +
          (def.isRanged ? 0.14 * this.getPerkLevel('role_eagle_eye') : 0) +
          (def.isSapper ? 0.2 * this.getPerkLevel('orc_volatile_kegs') : 0) +
          (def.unitKind === 'orc' || def.unitKind === 'boss'
            ? 0.12 * this.getPerkLevel('orc_ironhide_charge')
            : 0)) * mutDmgMult;
    const hasteLv = this.getPerkLevel('battle_haste');
    const elfStrideLv = def.faction === 'sylvan' ? this.getPerkLevel('elf_forest_stride') : 0;
    const wizRekindleLv = def.faction === 'pyre' ? this.getPerkLevel('wiz_phoenix_rekindle') : 0;
    const swarmRushLv = isSwarm ? this.getPerkLevel('role_swarm_rush') : 0;
    const atkSpdMult =
      (1 + 0.07 * hasteLv + 0.12 * elfStrideLv + 0.18 * wizRekindleLv + 0.1 * swarmRushLv) *
      quiverAtkSpdMult *
      mutAtkSpdMult;
    const moveSpdMult =
      (1 + Math.min(0.6, 0.03 * hasteLv + 0.15 * elfStrideLv + 0.08 * swarmRushLv)) *
      (swarmArchActive ? 1.12 : 1) *
      mutSpdMult;
    const siegeMult =
      (1 +
        0.16 * this.getPerkLevel('siege_breaker') +
        (def.faction === 'solar' && (def.isPiercing || def.targetGateOnly)
          ? 0.22 * this.getPerkLevel('spartan_siege_salvo')
          : 0)) *
      powderMult;
    const medicShieldMult = 1 + 0.1 * this.getPerkLevel('role_field_medic');
    const cwMasteryShieldMult =
      def.faction === 'crownward' && this.isFactionMasteryLv3Active('crownward') ? 1.15 : 1;

    const frostShieldLv = this.getPerkLevel('frost_shields');
    const frostShieldPct =
      frostShieldLv > 0 && (cardId === 'guard' || cardId === 'warlord')
        ? [0, 0.15, 0.25, 0.35, 0.45, 0.55][Math.min(5, frostShieldLv)]
        : 0;
    const cwTier = this.getSynergyTier('crownward');
    const aegisPct =
      def.faction === 'crownward'
        ? cwTier >= 6
          ? 0.32
          : cwTier >= 4
          ? 0.2
          : cwTier >= 2
          ? 0.08
          : 0
        : cwTier >= 6
        ? 0.16
        : cwTier >= 4
        ? 0.1
        : 0;

    const grimgutHeavy =
      this.activeCommander === 'grimgut' && (def.unitKind === 'orc' || def.unitKind === 'boss');
    const splashMult = grimgutHeavy ? 1.2 : 1;
    const kbMult = grimgutHeavy ? 1.2 : 1;

    const isAwakened = isCardAwakened(cardId, this.save);
    const aspect = getCardAspectChoice(cardId, this.save);
    const crownDawnMult = this.getCrownOfDawnMult();
    const bastionBonusPct = isAwakened && cardId === 'sun_knight' && aspect === 'B' ? 0.3 : 0;
    const paladinCleaveBonus = isAwakened && cardId === 'sun_knight' && aspect === 'A' ? 24 : 0;
    const spawnWithRampage = isAwakened && cardId === 'orc_brute' && aspect === 'B';
    const awakenedWalkKey =
      isAwakened && def.ascended ? def.ascended.walkSpriteKey : undefined;
    const awakenedAtkKey =
      isAwakened && def.ascended ? def.ascended.attackSpriteKey : undefined;

    const lockedLane = this.currentWave?.lockedLane ?? null;
    const effectiveLane: 0 | 1 =
      lockedLane !== null ? (lockedLane === 0 ? 1 : 0) : lane;
    const clampedCx =
      lockedLane === 1
        ? Math.min(412, cx)
        : lockedLane === 0
        ? Math.max(428, cx)
        : cx;
    const hasAmbush = allowAnyZone || this.isAmbushActive();
    const minSpawnY = (hasAmbush ? DEPLOY_MIN_Y_AMBUSH : DEPLOY_MIN_Y_NORMAL) + 12;
    const positions = computeUnitSpawnPositions(
      clampedCx,
      cy,
      stats.spawnCount,
      minSpawnY,
      DEPLOY_MAX_Y,
      0
    );
    for (const pos of positions) {
      let sx = pos.x;
      let sy = pos.y;
      if (lockedLane === 1) sx = Math.min(412, sx);
      else if (lockedLane === 0) sx = Math.max(428, sx);
      if (isInsideKeepFootprint(sx, sy, 0)) {
        sy =
          cy < 1124
            ? Math.max(minSpawnY, KEEP_FOOTPRINT.minY - 4)
            : Math.min(DEPLOY_MAX_Y, KEEP_FOOTPRINT.maxY + 4);
      }
      const baseHp = Math.round(stats.hp * wcMult * hpPerk);
      const maxHp = isAwakened ? Math.round(baseHp * 1.14) : baseHp;
      const baseDmg = Math.round(stats.damage * wcMult * dmgPerk);
      const damage = isAwakened ? Math.round(baseDmg * 1.12) : baseDmg;
      const maxShieldHp = Math.round(
        (maxHp * (frostShieldPct + aegisPct * medicShieldMult) * cwMasteryShieldMult +
          maxHp * bastionBonusPct) *
          crownDawnMult
      );

      const effectiveAttackRange = def.isRanged
        ? Math.round(
            stats.attackRange *
              (this.activeCommander === 'lyra' ? 1.18 : 1) *
              (1 + 0.15 * this.getPerkLevel('role_eagle_eye')) *
              quiverRangeMult *
              (rangedArchActive ? 1.15 : 1)
          )
        : stats.attackRange;

      const unit: BattleUnit = {
        id: this.nextEntityId++,
        team: 'player',
        unitKind: def.unitKind ?? 'guard',
        cardId,
        faction: def.faction,
        lane: effectiveLane,
        x: sx,
        y: sy,
        kbVx: 0,
        kbVy: 0,
        hp: maxHp,
        maxHp,
        shieldHp: maxShieldHp,
        maxShieldHp,
        outOfCombatTimer: 0,
        rampageStacks: spawnWithRampage ? 1 : 0,
        rampageTimer: spawnWithRampage ? 5.5 : 0,
        rampageHealCd: 0,
        hasteTimer: 0,
        flareHasteTimer: 0,
        oracleHasteTimer: 0,
        drumHasteTimer: 0,
        juggernautAuraTimer: 0,
        tauntAtkSlowTimer: 0,
        blitzSurgeTimer: strikerArchActive ? 3.0 : 0,
        blitzFirstHitReady: strikerArchActive,
        mutationIgnite: mut?.buffId === 'u_ignite',
        mutationDeathKb: mut?.buffId === 'u_death_kb',
        mutationOpenVulnTimer: mut?.drawbackId === 'd_u_open_dmg20' ? 7.0 : 0,
        meleeHitCounter: 0,
        isAwakened,
        ascendedAspect: isAwakened ? aspect : undefined,
        markStacks: 0,
        arcaneCharges:
          def.faction === 'pyre' ? (this.isFactionMasteryLv3Active('pyre') ? 2 : 1) : 0,
        phalanxLinked: false,
        attackCounter: 0,
        chargeReady: Boolean(def.isCharger),
        chargeDistPx: 0,
        burnTimer: 0,
        burnDps: 0,
        shatterTimer: 0,
        firstHitShield: stats.firstHitShield,
        armorPct: Math.min(0.65, stats.armorPct + aegisRelicArmor + (tankArchActive ? 0.15 : 0)),
        damage,
        speed: stats.speed * moveSpdMult,
        attackRange: effectiveAttackRange,
        sightRange: Math.max(def.sightRange, Math.round(effectiveAttackRange + 45)),
        attackCooldown: Math.max(0.28, stats.attackCooldown / atkSpdMult),
        mass: def.mass * (isHeavy && this.getPerkLevel('role_juggernaut') > 0 ? 1.4 : 1),
        radius: def.radius,
        drawSize: def.drawSize + (isAwakened ? 6 : 0),
        splashRadius:
          Math.round(
            stats.splashRadius *
              splashMult *
              (def.isSapper ? 1 + 0.25 * this.getPerkLevel('orc_volatile_kegs') : 1)
          ) + paladinCleaveBonus,
        knockbackForce: Math.round(
          stats.knockbackForce *
            kbMult *
            (def.unitKind === 'orc' || def.unitKind === 'boss'
              ? 1 + 0.25 * this.getPerkLevel('orc_ironhide_charge')
              : 1)
        ),
        gateDmgMult:
          stats.gateDmgMult * siegeMult * (this.activeCommander === 'solon' && def.targetGateOnly ? 1.25 : 1),
        stunOnHit: stats.stunOnHit,
        chargeStunDur: stats.chargeStunDur,
        isRanged: Boolean(def.isRanged),
        isSapper: Boolean(def.isSapper),
        isBoss: Boolean(def.isBoss),
        isHealer: Boolean(def.isHealer),
        isCharger: Boolean(def.isCharger),
        isMounted: Boolean(def.isMounted),
        ignoresRiver: Boolean(def.ignoresRiver),
        isPiercing: Boolean(def.isPiercing),
        targetGateOnly: Boolean(def.targetGateOnly),
        walkSpriteKey: awakenedWalkKey ?? def.walkSpriteKey ?? 'unit_guard_walk',
        attackSpriteKey: awakenedAtkKey ?? def.attackSpriteKey ?? 'unit_guard_attack',
        fallbackWalkKey: def.fallbackWalkKey ?? 'unit_guard_walk',
        fallbackAttackKey: def.fallbackAttackKey ?? 'unit_guard_attack',
        placeholderTint: def.placeholderTint,
        state: 'walk',
        attackCd: 0.15,
        attackElapsed: 0,
        attackDuration: Math.min(0.62, Math.max(0.28, stats.attackCooldown / atkSpdMult) * 0.82),
        attackHitDealt: false,
        targetUnitId: null,
        targetBuilding: false,
        targetTowerId: null,
        targetPlayerBuildingId: null,
        targetCacheId: null,
        aliveSec: 0,
        firstHitBonusReady:
          cardId === 'guard' || cardId === 'squire_trio' || cardId === 'sun_knight',
        aegisNovaTriggered: false,
        aegisPulseTriggered: false,
        slowTimer: 0,
        slowFactor: 0,
        stunTimer: 0,
        hitFlash: 0,
        spawnAnimTimer: 0.26,
        retargetCd: 0,
        solarDmgBuffTimer: 0,
        anim: { phase: Math.random(), isMoving: true },
        facingLeft: false,
        mergeTier: 0,
        holyAuraUsed: false,
        volatileVanguardTriggered: false,
        wasMarkedCritDefeat: false,
        testudoDeflectCd: 0,
        syncThrustCd: 0,
        titanPulseCd: 4.0,
      };
      this.units.push(unit);
      this.registerUnitInCaches(unit);
      this.spawnDustBurst(sx, sy + 6, 4, '#b8e0ff');
      if (tankArchActive) {
        this.spawnRing(sx, sy, 120, '#60a5fa', 3.5);
        for (let ei = 0; ei < this.enemyUnits.length; ei++) {
          const foe = this.enemyUnits[ei];
          if (foe.hp <= 0) continue;
          if (Math.hypot(foe.x - sx, foe.y - sy) <= 120 + foe.radius) {
            foe.tauntAtkSlowTimer = Math.max(foe.tauntAtkSlowTimer, 2.5);
          }
        }
      }
    }
  }

  private spawnEnemyUnit(
    lane: 0 | 1,
    type: EnemyType,
    opts?: {
      isElite?: boolean;
      eliteTrait?: 'frenzied' | 'armored' | 'vanguard';
      isHexFiend?: boolean;
      visitingBiomeId?: ExpeditionId;
    }
  ): void {
    const def = ENEMY_DEFS[type];
    const homeProfile = BIOME_ENEMY_PROFILES[this.expeditionId];
    const isHexFiend = Boolean(opts?.isHexFiend);
    const homeSlot = isHexFiend
      ? this.currentWave.isBoss
        ? homeProfile.units.orc
        : homeProfile.units.boss
      : homeProfile.units[type];
    const visitingProfile = !isHexFiend && opts?.visitingBiomeId
      ? BIOME_ENEMY_PROFILES[opts.visitingBiomeId]
      : undefined;
    const slot = visitingProfile?.units[type] ?? homeSlot;
    const isSapper = isHexFiend
      ? false
      : slot.isSapperOverride !== undefined
      ? slot.isSapperOverride
      : Boolean(def.isSapper);
    const targetGateOnly = isHexFiend
      ? false
      : slot.targetGateOnlyOverride !== undefined
      ? slot.targetGateOnlyOverride
      : Boolean(def.isSapper);
    const isRanged = isHexFiend
      ? false
      : slot.isRangedOverride !== undefined
      ? slot.isRangedOverride
      : Boolean(def.isRanged);
    const baseAttackRange = isHexFiend ? 48 : isRanged ? 185 : def.isBoss ? 56 : 42;
    const attackRange =
      !isHexFiend && slot.attackRangeOverride !== undefined
        ? slot.attackRangeOverride
        : baseAttackRange;
    const baseSightRange = isRanged ? 225 : isHexFiend ? 210 : 185;
    const sightRange =
      !isHexFiend && slot.sightRangeOverride !== undefined
        ? Math.max(baseSightRange, slot.sightRangeOverride)
        : baseSightRange;

    const sx = this.getLaneX(lane, ENEMY_GATE_PORTAL_Y + 12) + (Math.random() - 0.5) * 44;
    const sy = ENEMY_GATE_PORTAL_Y + 12 + Math.random() * 14;
    const minibossHpMult = type === 'boss' && !this.currentWave.isBoss ? 0.72 : 1;
    const isElite = Boolean(!isHexFiend && opts?.isElite && type !== 'boss');
    const eliteTrait = isElite ? opts?.eliteTrait ?? 'vanguard' : undefined;
    const curseCount = this.activeCurses.length;
    const curseHpMult = this.hasCurse('curse_iron_hide') ? 1.24 : 1;
    const curseDmgMult = this.hasCurse('curse_heavy_coffers') ? 1.22 : 1;
    const curseSpdMult = this.hasCurse('curse_swift_march') ? 1.18 : 1;
    const eliteHpMult = isElite ? 1.45 : 1;
    const eliteDmgMult = isElite && eliteTrait === 'vanguard' ? 1.2 : 1;
    const eliteSpdMult = isElite && eliteTrait === 'frenzied' ? 1.2 : 1;
    const eliteArmorBonus = isElite && eliteTrait === 'armored' ? 0.15 : 0;

    const maxHp = isHexFiend
      ? Math.round(
          ENEMY_DEFS.orc.baseHp *
            this.currentWave.hpScale *
            (3.1 + curseCount * 0.35) *
            curseHpMult
        )
      : Math.round(
          def.baseHp * this.currentWave.hpScale * minibossHpMult * curseHpMult * eliteHpMult
        );
    const baseDamage = def.isSapper && !isSapper ? 18 : def.damage;
    const damage = isHexFiend
      ? Math.round(
          ENEMY_DEFS.orc.damage *
            this.currentWave.dmgScale *
            (1.42 + curseCount * 0.1) *
            curseDmgMult
        )
      : Math.round(baseDamage * this.currentWave.dmgScale * curseDmgMult * eliteDmgMult);
    const baseAtkCd = isHexFiend ? 1.15 : def.isSapper && !isSapper ? 1.0 : def.attackCooldown;
    const atkCd = Math.max(0.45, baseAtkCd / this.currentWave.speedScale);
    const baseArmor = type === 'orc' || type === 'boss' ? this.currentWave.heavyArmorPct : 0;
    const armorPct = isHexFiend
      ? Math.min(0.4, 0.18 + curseCount * 0.03)
      : Math.min(0.65, baseArmor + (slot.armorBonus ?? 0) + eliteArmorBonus);
    const speed = isHexFiend
      ? ENEMY_DEFS.orc.speed * 0.88 * this.currentWave.speedScale * curseSpdMult
      : def.speed *
        0.82 *
        this.currentWave.speedScale *
        (slot.speedMult ?? 1) *
        curseSpdMult *
        eliteSpdMult;
    const splashRadius = isHexFiend
      ? 58
      : slot.splashRadius !== undefined
      ? slot.splashRadius
      : isRanged
      ? 0
      : def.isBoss
      ? 78
      : isSapper
      ? 72
      : type === 'orc'
      ? 48
      : 0;
    const knockbackForce = isHexFiend ? 115 : def.isBoss ? 140 : type === 'orc' && !isRanged ? 95 : 35;

    const enemyUnit: BattleUnit = {
      id: this.nextEntityId++,
      team: 'enemy',
      unitKind: isHexFiend ? 'orc' : type,
      name: isHexFiend ? 'Hex Fiend' : isElite ? `Elite ${slot.name}` : slot.name,
      lane,
      x: sx,
      y: sy,
      kbVx: 0,
      kbVy: 0,
      hp: maxHp,
      maxHp,
      shieldHp: 0,
      maxShieldHp: 0,
      outOfCombatTimer: 0,
      rampageStacks: 0,
      rampageTimer: 0,
      rampageHealCd: 0,
      hasteTimer: 0,
      flareHasteTimer: 0,
      oracleHasteTimer: 0,
      tauntAtkSlowTimer: 0,
      blitzSurgeTimer: 0,
      blitzFirstHitReady: false,
      mutationOpenVulnTimer: 0,
      meleeHitCounter: 0,
      isElite,
      eliteTrait,
      isHexFiend,
      markStacks: 0,
      arcaneCharges: 0,
      phalanxLinked: false,
      attackCounter: 0,
      chargeReady: false,
      chargeDistPx: 0,
      burnTimer: 0,
      burnDps: 0,
      shatterTimer: 0,
      faction: visitingProfile ? EXPEDITIONS[opts!.visitingBiomeId!].enemyFactionId : this.def.enemyFactionId,
      firstHitShield: false,
      armorPct,
      damage,
      speed,
      attackRange,
      sightRange,
      attackCooldown: atkCd,
      mass: isHexFiend ? 2.4 : slot.mass,
      radius: isHexFiend ? 24 : def.radius,
      drawSize: isHexFiend ? 78 : isElite ? Math.round(slot.drawSize * 1.1) : slot.drawSize,
      splashRadius,
      knockbackForce,
      gateDmgMult: 1,
      stunOnHit: 0,
      chargeStunDur: 0,
      isRanged,
      isSapper,
      isBoss: isHexFiend ? false : Boolean(def.isBoss),
      isHealer: false,
      isCharger: false,
      isMounted: false,
      ignoresRiver: false,
      isPiercing: false,
      targetGateOnly,
      walkSpriteKey: slot.walkSpriteKey,
      attackSpriteKey: slot.attackSpriteKey,
      fallbackWalkKey: homeSlot.walkSpriteKey,
      fallbackAttackKey: homeSlot.attackSpriteKey,
      biomeProjectileStyle: slot.projectileStyle,
      projectileBurnDpsPct: slot.burnDpsPct,
      projectileBurnDuration: slot.burnDuration,
      state: 'walk',
      attackCd: 0.25,
      attackElapsed: 0,
      attackDuration: Math.min(0.66, atkCd * 0.78),
      attackHitDealt: false,
      targetUnitId: null,
      targetBuilding: false,
      targetTowerId: null,
      targetPlayerBuildingId: null,
      targetCacheId: null,
      aliveSec: 0,
      firstHitBonusReady: false,
      aegisNovaTriggered: false,
      aegisPulseTriggered: false,
      slowTimer: 0,
      slowFactor: 0,
      stunTimer: 0,
      hitFlash: 0,
      spawnAnimTimer: 0.26,
      retargetCd: 0,
      solarDmgBuffTimer: 0,
      anim: { phase: Math.random(), isMoving: true },
      facingLeft: lane === 1,
      mergeTier: 0,
      holyAuraUsed: false,
      volatileVanguardTriggered: false,
      wasMarkedCritDefeat: false,
      testudoDeflectCd: 0,
      syncThrustCd: 0,
      titanPulseCd: 4.0,
    };
    this.units.push(enemyUnit);
    this.registerUnitInCaches(enemyUnit);
    if (isHexFiend) {
      soundEngine.playBossWaveStart(false);
      this.spawnRing(sx, sy, 68, '#c084fc', 4);
      this.spawnDustBurst(sx, sy + 6, 9, '#c084fc');
    } else {
      this.spawnDustBurst(sx, sy + 6, 4, '#d7ccc8');
    }
  }

  private getCommanderWorldPos(): { x: number; footY: number } {
    const keepScale = isCompactBattleViewport(this.viewportW, this.viewportH) ? 1.18 : 1.0;
    const cmdFaction = COMMANDER_DEFS[this.activeCommander]?.factionId;
    return getCommanderAnchorPos(this.save.castleLevels.keep, keepScale, cmdFaction);
  }

  public triggerSkill1(): void {
    if (this.phase !== 'wave' || this.skill1Cd > 0) return;
    this.syncUnitCachesIfDirty();
    const kit = ROYAL_KITS[this.save.equippedKit ?? 'crossbow'];
    const surgeLv = this.getPerkLevel('spell_surge');
    const forgeLv = this.save.castleLevels?.forge ?? 1;
    const forgeMult =
      forgeLv >= 5 ? 1.55 : forgeLv === 4 ? 1.38 : forgeLv === 3 ? 1.24 : forgeLv === 2 ? 1.12 : 1;
    const lensLv = this.getRelicLevel('relic_solar_lens');
    const lensMult = [1, 1.14, 1.24, 1.36][Math.min(3, lensLv)];
    const dmg = Math.round(95 * forgeMult * (1 + 0.14 * surgeLv) * lensMult);
    const radiusMult = 1 + Math.min(0.65, 0.04 * surgeLv);
    const cmdPos = this.getCommanderWorldPos();

    // Find densest enemy cluster, or fall back to living Guard Tower, or front
    let tx = cmdPos.x;
    let ty = 640;
    const enemies = this.enemyUnits;
    let firstLivingTower: EnemyGuardTower | null = null;
    for (let i = 0; i < this.enemyTowers.length; i++) {
      if (this.enemyTowers[i].hp > 0) {
        firstLivingTower = this.enemyTowers[i];
        break;
      }
    }
    if (enemies.length > 0) {
      let best: BattleUnit | null = null;
      let bestCount = -1;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.hp <= 0) continue;
        let count = 0;
        for (let j = 0; j < enemies.length; j++) {
          const o = enemies[j];
          if (o.hp <= 0) continue;
          const dx = o.x - e.x;
          const dy = o.y - e.y;
          if (dx * dx + dy * dy <= 18225) count++;
        }
        if (count > bestCount || (count === bestCount && (!best || e.y > best.y))) {
          bestCount = count;
          best = e;
        }
      }
      if (best) {
        tx = best.x;
        ty = best.y;
      }
    } else if (firstLivingTower) {
      tx = firstLivingTower.x;
      ty = firstLivingTower.y;
    }

    this.skill1Cd = this.skill1MaxCd;
    this.hasUsedSkillThisRun = true;
    this.keepRecoil = 0.18;
    this.monarchAttackAnim = 1;
    this.monarchFacingLeft = tx < cmdPos.x;

    if (this.activeCommander === 'aurelia') {
      const bx = enemies.length > 0 ? tx : cmdPos.x;
      const by = enemies.length > 0 ? Math.min(920, Math.max(360, ty + 70)) : 820;
      soundEngine.playCommanderSkill('aurelia');
      this.bannerZones.push({ x: bx, y: by, radius: 135, life: 6.0, maxLife: 6.0, pulseTimer: 0 });
      this.commanderBeamVfx.push({
        x: bx,
        topY: 0,
        bottomY: by + 16,
        width: 92,
        color: 'rgba(255, 213, 79, 0.72)',
        coreColor: 'rgba(255, 250, 224, 0.92)',
        life: 0.55,
        maxLife: 0.55,
      });
      this.spawnRing(bx, by, 145, '#ffd54f', 5);
      this.spawnStarburst(bx, by - 12, 95, '#fff4b8', 8);
      this.spawnDustBurst(bx, by, 10, '#ffe082');
      this.spawnFloatingText(bx, by - 46, 'DAWN BANNER!', '#ffd54f');
      this.pushHudSnapshot();
      return;
    }

    if (this.activeCommander === 'grimgut') {
      this.hornHasteTimer = 5.0;
      soundEngine.playCommanderSkill('grimgut');
      this.triggerShake(0.18, 4.5);
      this.spawnRing(cmdPos.x, cmdPos.footY - 34, 210, '#ff7043', 6, 0.28);
      this.spawnRing(cmdPos.x, cmdPos.footY - 34, 285, '#ffb74d', 5.5, 0.42);
      this.spawnRing(cmdPos.x, cmdPos.footY - 34, 350, '#9be066', 5, 0.56);
      for (let i = 0; i < this.playerUnits.length; i++) {
        const u = this.playerUnits[i];
        if (u.hp > 0) {
          u.hasteTimer = Math.max(u.hasteTimer, 5.0);
          this.spawnRing(u.x, u.y - 6, 30, '#ffb74d', 3, 0.3);
          this.spawnDustBurst(u.x, u.y - 12, 5, '#ff8a42');
        }
      }
      this.spawnFloatingText(cmdPos.x, cmdPos.footY - 88, 'BATTLE HORN!', '#9be066');
      this.pushHudSnapshot();
      return;
    }

    if (this.activeCommander === 'tinkerspark') {
      soundEngine.playCommanderSkill('tinkerspark');
      this.triggerShake(0.24, 6.5);
      const kegR = 92 * radiusMult;
      for (let i = 0; i < 3; i++) {
        const kx = Math.max(PLAY_MIN_X + 24, Math.min(PLAY_MAX_X - 24, tx + (i - 1) * 76));
        const ky = Math.max(250, Math.min(1020, ty + ((i % 2) * 32 - 16)));
        this.spawnDropVfx('keg', kx, ky, {
          startX: cmdPos.x + (i - 1) * 18,
          startY: cmdPos.footY - 46,
          duration: 0.22 + i * 0.06,
          showShadow: true,
          shadowRadius: 34,
        });
        this.spawnRing(kx, ky, kegR, '#ff9f43', 5);
        this.spawnStarburst(kx, ky, kegR * 0.78, '#fff0a8', 9);
        this.spawnDustBurst(kx, ky, 7, '#ff9f43');
        for (let j = 0; j < enemies.length; j++) {
          const e = enemies[j];
          if (e.hp > 0 && Math.hypot(e.x - kx, e.y - ky) <= kegR + e.radius) {
            this.damageUnit(e, Math.round(dmg * 0.85), (e.x - kx) * 1.1, -135);
            e.stunTimer = Math.max(e.stunTimer, 0.9);
            if (lensLv > 0) e.shatterTimer = Math.max(e.shatterTimer, 2.5);
          }
        }
        for (let j = 0; j < this.enemyTowers.length; j++) {
          const t = this.enemyTowers[j];
          if (t.hp > 0 && Math.hypot(t.x - kx, t.y - ky) <= kegR + t.radius) {
            this.damageEnemyTower(t, Math.round(dmg * 0.85 * 0.85));
          }
        }
        for (const c of this.caches) {
          if (c.hp > 0 && Math.hypot(c.x - kx, c.y - ky) <= kegR + c.radius) {
            c.hp -= Math.round(dmg * 0.85);
            c.hitFlash = 0.14;
            soundEngine.playCombatHit('explosive', 'wood', { heavy: true });
          }
        }
        if (this.volatileKeg && !this.volatileKeg.exploded && this.volatileKeg.hp > 0) {
          if (Math.hypot(this.volatileKeg.x - kx, this.volatileKeg.y - ky) <= kegR + this.volatileKeg.radius) {
            this.damageVolatileKeg(Math.round(dmg * 0.85), 'explosive');
          }
        }
      }
      this.spawnFloatingText(tx, ty - 48, 'KEG BARRAGE!', '#ffb74d');
      this.pushHudSnapshot();
      return;
    }

    if (this.activeCommander === 'lyra') {
      const r = 155 * radiusMult;
      soundEngine.playCommanderSkill('lyra');
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + (this.vfxRand() - 0.5) * 0.4;
        const dist = (0.18 + this.vfxRand() * 0.67) * r;
        const ax = tx + Math.cos(ang) * dist;
        const ay = ty + Math.sin(ang) * dist;
        const dur = 0.14 + (i / 11) * 0.2;
        const dropH = Math.round(1150 * dur);
        const startX = ax - Math.round(dropH * 0.2);
        const startY = ay - dropH;
        this.projectiles.push({
          team: 'player',
          x: startX,
          y: startY,
          startX,
          startY,
          targetX: ax,
          targetY: ay,
          kind: 'arrow',
          style: 'star_bolt',
          progress: 0,
          duration: dur,
          damage: 0,
          slowFactor: 0,
          slowDuration: 0,
          splashRadius: 0,
        });
      }
      this.spawnRing(tx, ty, r, '#4fd18a', 6);
      this.spawnRing(tx, ty, r * 0.68, '#c8ffd4', 4, 0.28);
      this.spawnStarburst(tx, ty, r * 0.72, '#c8ffd4', 10);
      this.spawnStarburst(tx + 24, ty - 18, r * 0.4, '#ffe8a3', 6);
      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (e.hp > 0 && Math.hypot(e.x - tx, e.y - ty) <= r + e.radius) {
          this.damageUnit(e, dmg, 0, -40);
          e.markStacks = Math.min(3, e.markStacks + 2);
          if (lensLv > 0) e.shatterTimer = Math.max(e.shatterTimer, 2.5);
        }
      }
      for (let j = 0; j < this.enemyTowers.length; j++) {
        const t = this.enemyTowers[j];
        if (t.hp > 0 && Math.hypot(t.x - tx, t.y - ty) <= r + t.radius) {
          this.damageEnemyTower(t, Math.round(dmg * 0.85));
        }
      }
      for (const c of this.caches) {
        if (c.hp > 0 && Math.hypot(c.x - tx, c.y - ty) <= r + c.radius) {
          c.hp -= dmg;
          c.hitFlash = 0.14;
          soundEngine.playCombatHit('pierce', 'wood', { heavy: dmg >= 45 });
        }
      }
      if (this.volatileKeg && !this.volatileKeg.exploded && this.volatileKeg.hp > 0) {
        if (Math.hypot(this.volatileKeg.x - tx, this.volatileKeg.y - ty) <= r + this.volatileKeg.radius) {
          this.damageVolatileKeg(dmg, 'pierce');
        }
      }
      this.spawnFloatingText(tx, ty - 42, 'STARFALL VOLLEY!', '#76f0a5');
      this.pushHudSnapshot();
      return;
    }

    if (this.activeCommander === 'oakheart') {
      const r = 155 * radiusMult;
      const crownDawnMult = this.getCrownOfDawnMult();
      soundEngine.playCommanderSkill('oakheart');
      this.spawnRing(tx, ty, r, '#76c442', 6);
      this.spawnRing(tx, ty, r * 0.72, '#c8ffd4', 3.5, 0.44);
      const leafColors = ['#5ee08e', '#34d399', '#a7f3d0'];
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2 + this.vfxRand() * 0.4;
        const dist = 35 + this.vfxRand() * 190;
        const cx = Math.max(PLAY_MIN_X + 18, Math.min(PLAY_MAX_X - 18, cmdPos.x + Math.cos(ang) * dist));
        const cy = Math.max(260, Math.min(1080, 740 + Math.sin(ang) * (dist * 0.9) - 90));
        this.canopyLeaves.push({
          x: cx,
          y: cy,
          vx: (this.vfxRand() - 0.5) * 44,
          vy: 38 + this.vfxRand() * 34,
          rot: this.vfxRand() * Math.PI * 2,
          vRot: (this.vfxRand() - 0.5) * 5.2,
          size: 7 + this.vfxRand() * 4.5,
          color: leafColors[i % leafColors.length],
          life: 1.0 + this.vfxRand() * 0.45,
          maxLife: 1.45,
        });
      }
      for (let i = 0; i < this.playerUnits.length; i++) {
        const u = this.playerUnits[i];
        if (u.hp > 0) {
          this.healAlliedUnit(u, u.maxHp * 0.25);
          const shieldAmt = Math.round(u.maxHp * 0.18 * crownDawnMult);
          u.shieldHp = Math.max(u.shieldHp, shieldAmt);
          u.maxShieldHp = Math.max(u.maxShieldHp, shieldAmt);
          this.spawnRing(u.x, u.y - 4, 34, '#76c442', 3.2, 0.34);
          this.spawnDustBurst(u.x, u.y - 12, 4, '#a7f3d0');
        }
      }
      this.spawnFloatingText(cmdPos.x, 760, 'LIVING CANOPY!', '#9cf070');
      this.pushHudSnapshot();
      return;
    }

    if (this.activeCommander === 'leos') {
      this.shieldWallTimer = 3.5;
      const crownDawnMult = this.getCrownOfDawnMult();
      soundEngine.playCommanderSkill('leos');
      this.triggerShake(0.16, 4.5);
      this.commanderWaveVfx.push({
        startY: 1050,
        endY: 360,
        color: '#f5b942',
        accentColor: '#fff6c4',
        life: 0.58,
        maxLife: 0.58,
      });
      this.spawnRing(cmdPos.x, 780, 260, '#f5b942', 6);
      for (let i = 0; i < this.playerUnits.length; i++) {
        const u = this.playerUnits[i];
        if (u.hp > 0) {
          u.hasteTimer = Math.max(u.hasteTimer, 3.5);
          const shieldAmt = Math.round(u.maxHp * 0.15 * crownDawnMult);
          u.shieldHp = Math.max(u.shieldHp, shieldAmt);
          u.maxShieldHp = Math.max(u.maxShieldHp, shieldAmt);
          this.spawnStarburst(u.x, u.y - 12, 36, '#ffe082', 4);
        }
      }
      this.spawnFloatingText(cmdPos.x, 720, 'SHIELD WALL!', '#ffe082');
      this.pushHudSnapshot();
      return;
    }

    if (this.activeCommander === 'solon') {
      const lockedLane = this.currentWave?.lockedLane ?? null;
      const targetLane: 0 | 1 =
        lockedLane !== null
          ? lockedLane === 0
            ? 1
            : 0
          : enemies.length > 0 || firstLivingTower !== null
          ? tx < 420
            ? 0
            : 1
          : 0;
      const laneX = this.getLaneX(targetLane, 560);
      soundEngine.playCommanderSkill('solon');
      this.triggerShake(0.24, 6);
      this.commanderBeamVfx.push({
        x: laneX,
        topY: 0,
        bottomY: 1040,
        width: 138,
        color: 'rgba(255, 200, 60, 0.82)',
        coreColor: 'rgba(255, 252, 228, 0.96)',
        life: 0.95,
        maxLife: 0.95,
      });
      this.spawnRing(laneX, 320, 108, '#ffd54f', 5.5, 0.4);
      this.spawnRing(laneX, 560, 128, '#ffd54f', 6, 0.46);
      this.spawnRing(laneX, 800, 108, '#ffd54f', 5.5, 0.4);
      this.spawnStarburst(laneX, 360, 96, '#fff7c2', 10);
      this.spawnStarburst(laneX, 560, 118, '#fff7c2', 12);
      this.spawnDustBurst(laneX, 560, 12, '#ffe082');
      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (e.hp > 0 && Math.abs(e.x - laneX) <= 88 + e.radius) {
          this.damageUnit(e, Math.round(dmg * 1.15), 0, -90);
          e.stunTimer = Math.max(e.stunTimer, 1.3);
          e.shatterTimer = Math.max(e.shatterTimer, 4.0);
        }
      }
      for (let j = 0; j < this.enemyTowers.length; j++) {
        const t = this.enemyTowers[j];
        if (t.hp > 0 && Math.abs(t.x - laneX) <= 88 + t.radius) {
          this.damageEnemyTower(t, Math.round(dmg * 1.15 * 0.85));
        }
      }
      for (const c of this.caches) {
        if (c.hp > 0 && Math.abs(c.x - laneX) <= 88 + c.radius) {
          c.hp -= Math.round(dmg * 1.15);
          c.hitFlash = 0.14;
          soundEngine.playCombatHit('fire', 'wood', { heavy: true });
        }
      }
      if (
        this.volatileKeg &&
        !this.volatileKeg.exploded &&
        this.volatileKeg.hp > 0 &&
        Math.abs(this.volatileKeg.x - laneX) <= 88 + this.volatileKeg.radius
      ) {
        this.damageVolatileKeg(Math.round(dmg * 1.15), 'fire');
      }
      this.spawnFloatingText(laneX, 420, 'SOLAR BEAM!', '#ffd54f');
      this.pushHudSnapshot();
      return;
    }

    if (this.activeCommander === 'ignis') {
      soundEngine.playCommanderSkill('ignis');
      this.triggerShake(0.26, 7);
      const r = 105 * radiusMult;
      for (let i = 0; i < 3; i++) {
        const mx = Math.max(PLAY_MIN_X + 24, Math.min(PLAY_MAX_X - 24, tx + (i - 1) * 72));
        const my = Math.max(250, Math.min(1020, ty + ((i % 2) * 34 - 17)));
        this.spawnDropVfx('meteor', mx, my, {
          startX: mx - 130,
          startY: my - 360,
          duration: 0.22 + i * 0.07,
          showShadow: true,
          shadowRadius: 48,
        });
        this.spawnRing(mx, my, r, '#ff7b3b', 6);
        this.spawnStarburst(mx, my, r * 0.85, '#ffe082', 12);
        this.bannerZones.push({
          x: mx,
          y: my,
          radius: r * 0.78,
          life: 3.0,
          maxLife: 3.0,
          pulseTimer: 0.4,
          kind: 'ember',
          dps: Math.round(dmg * 0.22),
        });
        for (let j = 0; j < enemies.length; j++) {
          const e = enemies[j];
          if (e.hp > 0 && Math.hypot(e.x - mx, e.y - my) <= r + e.radius) {
            this.damageUnit(e, Math.round(dmg * 0.9), 0, -110);
            e.burnTimer = Math.max(e.burnTimer, 3.0);
            e.burnDps = Math.max(e.burnDps, 20);
            if (lensLv > 0) e.shatterTimer = Math.max(e.shatterTimer, 2.5);
          }
        }
        for (let j = 0; j < this.enemyTowers.length; j++) {
          const t = this.enemyTowers[j];
          if (t.hp > 0 && Math.hypot(t.x - mx, t.y - my) <= r + t.radius) {
            this.damageEnemyTower(t, Math.round(dmg * 0.9 * 0.85));
          }
        }
        for (const c of this.caches) {
          if (c.hp > 0 && Math.hypot(c.x - mx, c.y - my) <= r + c.radius) {
            c.hp -= Math.round(dmg * 0.9);
            c.hitFlash = 0.14;
            soundEngine.playCombatHit('fire', 'wood', { heavy: true });
          }
        }
        if (this.volatileKeg && !this.volatileKeg.exploded && this.volatileKeg.hp > 0) {
          if (Math.hypot(this.volatileKeg.x - mx, this.volatileKeg.y - my) <= r + this.volatileKeg.radius) {
            this.damageVolatileKeg(Math.round(dmg * 0.9), 'fire');
          }
        }
      }
      this.spawnFloatingText(tx, ty - 48, 'METEOR SHOWER!', '#ff9842');
      this.pushHudSnapshot();
      return;
    }

    if (this.activeCommander === 'vex') {
      this.timeWarpTimer = 3.0;
      soundEngine.playCommanderSkill('vex');
      this.spawnRing(cmdPos.x, 640, 380, '#ffb74d', 7, 0.52);
      this.spawnRing(cmdPos.x, 640, 260, '#6be2ff', 5.5, 0.52);
      this.spawnStarburst(cmdPos.x, 560, 125, '#ffe8a3', 12);
      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (e.hp > 0) e.stunTimer = Math.max(e.stunTimer, 3.0);
      }
      this.spawnFloatingText(cmdPos.x, 580, 'TIME WARP! 2× MANA', '#ffd54f');
      this.pushHudSnapshot();
      return;
    }

    if (kit.id === 'crossbow') {
      const r = 140 * radiusMult;
      soundEngine.playCommanderSkill('monarch', 'crossbow');
      this.triggerShake(0.18, 5);
      this.spawnStarburst(cmdPos.x, cmdPos.footY - 34, 48, '#ffe082', 8);
      for (let i = 0; i < 5; i++) {
        const targetBoltX = tx + (i - 2) * 34;
        this.projectiles.push({
          team: 'player',
          x: cmdPos.x,
          y: cmdPos.footY - 34,
          startX: cmdPos.x,
          startY: cmdPos.footY - 34,
          targetX: targetBoltX,
          targetY: ty,
          kind: 'arrow',
          style: 'piercing_bolt',
          progress: 0,
          duration: 0.18,
          damage: 0,
          slowFactor: 0,
          slowDuration: 0,
          splashRadius: 0,
        });
      }
      this.spawnRing(tx, ty, r, '#ff9860', 6);
      this.spawnRing(tx, ty, r * 0.7, '#ffe082', 4, 0.3);
      this.spawnStarburst(tx, ty, r * 0.72, '#fff0b3', 10);
      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (e.hp > 0 && Math.hypot(e.x - tx, e.y - ty) <= r + e.radius) {
          this.damageUnit(e, dmg, (e.x - tx) * 1.1, -175);
          e.stunTimer = Math.max(e.stunTimer, 1.5);
          if (lensLv > 0) e.shatterTimer = Math.max(e.shatterTimer, 2.5);
        }
      }
      for (let j = 0; j < this.enemyTowers.length; j++) {
        const t = this.enemyTowers[j];
        if (t.hp > 0 && Math.hypot(t.x - tx, t.y - ty) <= r + t.radius) {
          this.damageEnemyTower(t, Math.round(dmg * 0.85));
        }
      }
      for (const c of this.caches) {
        if (c.hp > 0 && Math.hypot(c.x - tx, c.y - ty) <= r + c.radius) {
          c.hp -= dmg;
          c.hitFlash = 0.14;
          soundEngine.playCombatHit('pierce', 'wood', { heavy: dmg >= 45 });
        }
      }
      if (this.volatileKeg && !this.volatileKeg.exploded && this.volatileKeg.hp > 0) {
        if (Math.hypot(this.volatileKeg.x - tx, this.volatileKeg.y - ty) <= r + this.volatileKeg.radius) {
          this.damageVolatileKeg(dmg, 'pierce');
        }
      }
      this.spawnFloatingText(tx, ty - 40, 'SIEGE VOLLEY!', '#ffd54f');
    } else if (kit.id === 'longbow') {
      const r = 155 * radiusMult;
      soundEngine.playCommanderSkill('monarch', 'longbow');
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2 + (this.vfxRand() - 0.5) * 0.35;
        const dist = (0.12 + this.vfxRand() * 0.73) * r;
        const ax = tx + Math.cos(ang) * dist;
        const ay = ty + Math.sin(ang) * dist;
        const dur = 0.14 + (i / 13) * 0.18;
        const dropH = Math.round(1300 * dur);
        const startX = ax;
        const startY = ay - dropH;
        this.projectiles.push({
          team: 'player',
          x: startX,
          y: startY,
          startX,
          startY,
          targetX: ax,
          targetY: ay,
          kind: 'arrow',
          style: 'arrow',
          progress: 0,
          duration: dur,
          damage: 0,
          slowFactor: 0,
          slowDuration: 0,
          splashRadius: 0,
        });
      }
      this.spawnRing(tx, ty, r, '#5ee08e', 5.5);
      this.spawnRing(tx, ty, r * 0.65, '#c8ffd4', 3.5, 0.28);
      this.spawnDustBurst(tx, ty, 8, '#a7f3d0');
      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (e.hp > 0 && Math.hypot(e.x - tx, e.y - ty) <= r + e.radius) {
          this.damageUnit(e, dmg, 0, -45);
          e.slowTimer = Math.max(e.slowTimer, 3.8);
          e.slowFactor = Math.max(e.slowFactor, 0.48);
          if (lensLv > 0) e.shatterTimer = Math.max(e.shatterTimer, 2.5);
        }
      }
      for (let j = 0; j < this.enemyTowers.length; j++) {
        const t = this.enemyTowers[j];
        if (t.hp > 0 && Math.hypot(t.x - tx, t.y - ty) <= r + t.radius) {
          this.damageEnemyTower(t, Math.round(dmg * 0.85));
        }
      }
      for (const c of this.caches) {
        if (c.hp > 0 && Math.hypot(c.x - tx, c.y - ty) <= r + c.radius) {
          c.hp -= dmg;
          c.hitFlash = 0.14;
          soundEngine.playCombatHit('pierce', 'wood', { heavy: dmg >= 45 });
        }
      }
      if (this.volatileKeg && !this.volatileKeg.exploded && this.volatileKeg.hp > 0) {
        if (Math.hypot(this.volatileKeg.x - tx, this.volatileKeg.y - ty) <= r + this.volatileKeg.radius) {
          this.damageVolatileKeg(dmg, 'pierce');
        }
      }
      this.spawnFloatingText(tx, ty - 40, 'ARROW RAIN!', '#7ff5a6');
    } else {
      const r = 155 * radiusMult;
      soundEngine.playCommanderSkill('monarch', 'warstaff');
      this.projectiles.push({
        team: 'player',
        x: cmdPos.x,
        y: cmdPos.footY - 34,
        startX: cmdPos.x,
        startY: cmdPos.footY - 34,
        targetX: tx,
        targetY: ty,
        kind: 'arcane',
        style: 'arcane_bolt',
        progress: 0,
        duration: 0.14,
        damage: 0,
        slowFactor: 0,
        slowDuration: 0,
        splashRadius: 0,
      });
      this.spawnRing(tx, ty, r, '#6be2ff', 6);
      this.spawnStarburst(tx, ty, r * 0.78, '#d4f8ff', 10);
      this.spawnFrostBurst(tx, ty, r);
      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (e.hp > 0 && Math.hypot(e.x - tx, e.y - ty) <= r + e.radius) {
          this.damageUnit(e, dmg, 0, -50);
          e.stunTimer = Math.max(e.stunTimer, 2.5);
          e.slowTimer = Math.max(e.slowTimer, 4.0);
          e.slowFactor = Math.max(e.slowFactor, 0.55);
          if (lensLv > 0) e.shatterTimer = Math.max(e.shatterTimer, 2.5);
        }
      }
      for (let j = 0; j < this.enemyTowers.length; j++) {
        const t = this.enemyTowers[j];
        if (t.hp > 0 && Math.hypot(t.x - tx, t.y - ty) <= r + t.radius) {
          this.damageEnemyTower(t, Math.round(dmg * 0.85));
        }
      }
      for (const c of this.caches) {
        if (c.hp > 0 && Math.hypot(c.x - tx, c.y - ty) <= r + c.radius) {
          c.hp -= dmg;
          c.hitFlash = 0.14;
          soundEngine.playCombatHit('frost', 'wood', { heavy: dmg >= 45 });
        }
      }
      if (this.volatileKeg && !this.volatileKeg.exploded && this.volatileKeg.hp > 0) {
        if (Math.hypot(this.volatileKeg.x - tx, this.volatileKeg.y - ty) <= r + this.volatileKeg.radius) {
          this.damageVolatileKeg(dmg, 'frost');
        }
      }
      this.spawnFloatingText(tx, ty - 40, 'FROST NOVA!', '#8ce9ff');
    }
    this.pushHudSnapshot();
  }

  public pickPerk(perkId: string): void {
    if (this.phase !== 'perk_draft') return;
    const picked = this.perkChoices.find((c) => c.perk.id === perkId);
    if (!picked) return;

    const prevLvForSfx = picked.perk.isRepeatableFallback ? 0 : this.getPerkLevel(perkId);
    const nextLvForSfx = picked.perk.isRepeatableFallback
      ? 0
      : Math.min(picked.perk.maxLevel, prevLvForSfx + picked.levelGain);
    const threshold = picked.perk.activationThreshold ?? 0;
    const unlockedAmbush = threshold > 0 && prevLvForSfx < threshold && nextLvForSfx >= threshold;
    if (picked.perk.isAscended) {
      this.ownedPerks.set(perkId, 1);
      if (!this.discoveredAscendedSet.has(perkId)) {
        this.discoveredAscendedSet.add(perkId);
        this.callbacks.onAscendedDiscovered?.(perkId);
      }
      soundEngine.playAscendedDiscovery(false);
    } else {
      soundEngine.playBoonPick(picked.rolledRarity, {
        unlockedAmbush,
        isOverflowGrant: Boolean(picked.perk.isRepeatableFallback),
      });
      if (picked.perk.isRepeatableFallback) {
        const reward = getOverflowGrantReward(perkId, this.waveNumber, picked.rolledRarity);
        this.harvested.coins += reward.coins;
        this.harvested.wood += reward.wood;
        this.harvested.stone += reward.stone;
        this.harvested.gems += reward.gems;
        if (reward.healPct > 0) {
          const heal = Math.round(this.keepMaxHp * (reward.healPct / 100));
          this.keepHp = Math.min(this.keepMaxHp, this.keepHp + heal);
        }
      } else {
        const prevLv = this.getPerkLevel(perkId);
        const nextLv = Math.min(picked.perk.maxLevel, prevLv + picked.levelGain);
        this.ownedPerks.set(perkId, nextLv);

        // Immediate effects on pick
        if (perkId === 'keep_masonry') {
          const delta = nextLv - prevLv;
          const newMax = Math.round(this.keepMaxHp * (1 + 0.12 * delta));
          const heal = Math.round(newMax * Math.min(0.6, 0.12 + nextLv * 0.02));
          this.keepMaxHp = newMax;
          this.keepHp = Math.min(this.keepMaxHp, this.keepHp + heal);
        }
      }
    }

    this.bossChest = null;
    if (this.isHeadstartDraft) {
      this.isHeadstartDraft = false;
      this.beginWave(this.waveNumber);
    } else {
      if (this.waveNumber < 100) {
        const unbankedDelta = this.consumeUnbankedDelta();
        this.callbacks.onWaveCheckpoint(
          this.buildCheckpoint(this.waveNumber + 1),
          this.waveNumber,
          false,
          unbankedDelta,
          this.relicPityCounter
        );
      }
      if (this.waveNumber % 10 === 0 && this.waveNumber < 100) {
        this.openAlchemistLab();
        this.phase = 'lab_draft';
        this.pushHudSnapshot();
        return;
      }
      if (
        this.waveNumber % 15 === 0 &&
        this.waveNumber < 100 &&
        this.activeCurses.length < MAX_ACTIVE_CURSES
      ) {
        this.openCurseDraft();
        this.phase = 'curse_draft';
        this.pushHudSnapshot();
        return;
      }
      this.beginWave(this.waveNumber + 1);
    }
  }

  private openAlchemistLab(): void {
    const deck = this.getEquippedDeckList();
    const buffsByCard: Partial<Record<CardId, AlchemistModifierDef[]>> = {};
    const drawbacksByCard: Partial<Record<CardId, AlchemistModifierDef[]>> = {};
    for (const cid of deck) {
      const rolled = rollAlchemistOffersForCard(cid, this.cardMutationMap.get(cid));
      buffsByCard[cid] = rolled.buffs;
      drawbacksByCard[cid] = rolled.drawbacks;
    }
    this.labOffer = {
      step: 'pick_card',
      selectedCardId: null,
      buffsByCard,
      drawbacksByCard,
      selectedBuffId: null,
      selectedDrawbackId: null,
    };
  }

  public selectAlchemistCard(cardId: CardId): void {
    if (this.phase !== 'lab_draft' || !this.labOffer) return;
    if (this.labOffer.step !== 'pick_card') return;
    const deck = this.getEquippedDeckList();
    if (!deck.includes(cardId) && !CARD_DEFS[cardId]) return;
    if (!this.labOffer.buffsByCard[cardId] || !this.labOffer.drawbacksByCard[cardId]) {
      const rolled = rollAlchemistOffersForCard(cardId, this.cardMutationMap.get(cardId));
      this.labOffer.buffsByCard[cardId] = rolled.buffs;
      this.labOffer.drawbacksByCard[cardId] = rolled.drawbacks;
    }
    this.labOffer.selectedCardId = cardId;
    this.labOffer.selectedBuffId = null;
    this.labOffer.selectedDrawbackId = null;
    soundEngine.playClick();
    this.pushHudSnapshot();
  }

  public advanceAlchemistStep(): void {
    if (this.phase !== 'lab_draft' || !this.labOffer) return;
    if (this.labOffer.step === 'pick_card') {
      const cid = this.labOffer.selectedCardId;
      if (!cid) return;
      if (!this.labOffer.buffsByCard[cid] || !this.labOffer.drawbacksByCard[cid]) {
        const rolled = rollAlchemistOffersForCard(cid, this.cardMutationMap.get(cid));
        this.labOffer.buffsByCard[cid] = rolled.buffs;
        this.labOffer.drawbacksByCard[cid] = rolled.drawbacks;
      }
      this.labOffer.step = 'pick_buff';
      this.labOffer.selectedBuffId = null;
      this.labOffer.selectedDrawbackId = null;
      soundEngine.playClick();
      this.pushHudSnapshot();
      return;
    }
    if (this.labOffer.step === 'pick_buff') {
      const cid = this.labOffer.selectedCardId;
      const bid = this.labOffer.selectedBuffId;
      if (!cid || !bid) return;
      if (this.labOffer.selectedDrawbackId) {
        const validDrawbacks = getFilteredDrawbacksForBuff(
          cid,
          bid,
          this.labOffer.drawbacksByCard[cid] ?? []
        );
        if (!validDrawbacks.some((d) => d.id === this.labOffer!.selectedDrawbackId)) {
          this.labOffer.selectedDrawbackId = null;
        }
      }
      this.labOffer.step = 'pick_drawback';
      soundEngine.playClick();
      this.pushHudSnapshot();
    }
  }

  public selectAlchemistBuff(buffId: string): void {
    if (this.phase !== 'lab_draft' || !this.labOffer || !this.labOffer.selectedCardId) return;
    const cid = this.labOffer.selectedCardId;
    const offers = this.labOffer.buffsByCard[cid] ?? [];
    if (!offers.some((b) => b.id === buffId)) return;
    this.labOffer.selectedBuffId = buffId;
    if (this.labOffer.selectedDrawbackId) {
      const validDrawbacks = getFilteredDrawbacksForBuff(
        cid,
        buffId,
        this.labOffer.drawbacksByCard[cid] ?? []
      );
      if (!validDrawbacks.some((d) => d.id === this.labOffer!.selectedDrawbackId)) {
        this.labOffer.selectedDrawbackId = null;
      }
    }
    soundEngine.playClick();
    this.pushHudSnapshot();
  }

  public selectAlchemistDrawback(drawbackId: string): void {
    if (this.phase !== 'lab_draft' || !this.labOffer || !this.labOffer.selectedCardId) return;
    const cid = this.labOffer.selectedCardId;
    const candidates = this.labOffer.drawbacksByCard[cid] ?? [];
    const valid = this.labOffer.selectedBuffId
      ? getFilteredDrawbacksForBuff(cid, this.labOffer.selectedBuffId, candidates)
      : candidates;
    if (!valid.some((d) => d.id === drawbackId)) return;
    this.labOffer.selectedDrawbackId = drawbackId;
    soundEngine.playClick();
    this.pushHudSnapshot();
  }

  public confirmAlchemistMutation(
    cardId?: CardId,
    buffId?: string,
    drawbackId?: string
  ): void {
    if (this.phase !== 'lab_draft' || !this.labOffer) return;
    const cid = cardId ?? this.labOffer.selectedCardId;
    const bId = buffId ?? this.labOffer.selectedBuffId;
    const dId = drawbackId ?? this.labOffer.selectedDrawbackId;
    if (!cid || !bId || !dId) return;

    const buffDef = getAlchemistModifierById(bId);
    const drawDef = getAlchemistModifierById(dId);
    const def = CARD_DEFS[cid];
    if (!def || !buffDef || !drawDef || buffDef.kind !== 'buff' || drawDef.kind !== 'drawback') {
      return;
    }
    const expectedScope =
      def.kind === 'spell' ? 'spell' : def.kind === 'building' ? 'building' : 'unit';
    if (buffDef.scope !== expectedScope || drawDef.scope !== expectedScope) return;
    if (
      buffDef.conflictsWith?.includes(dId) ||
      drawDef.conflictsWith?.includes(bId)
    ) {
      return;
    }

    const mut: RunCardMutation = {
      cardId: cid,
      buffId: bId,
      drawbackId: dId,
      waveApplied: this.waveNumber,
    };
    this.cardMutationMap.set(cid, mut);
    this.cardMutations = Array.from(this.cardMutationMap.values());
    this.labOffer = null;
    soundEngine.playBoonPick('epic');

    if (this.waveNumber < 100) {
      this.callbacks.onWaveCheckpoint(
        this.buildCheckpoint(this.waveNumber + 1),
        this.waveNumber,
        false,
        { coins: 0, wood: 0, stone: 0, gems: 0 },
        this.relicPityCounter
      );
    }
    this.advanceAfterLabDraft();
  }

  public skipAlchemistLab(): void {
    if (this.phase !== 'lab_draft') return;
    if (this.labOffer && this.labOffer.step !== 'pick_card') return;
    this.labOffer = null;
    soundEngine.playClick();
    this.advanceAfterLabDraft();
  }

  private advanceAfterLabDraft(): void {
    if (
      this.waveNumber % 15 === 0 &&
      this.waveNumber < 100 &&
      this.activeCurses.length < MAX_ACTIVE_CURSES
    ) {
      this.openCurseDraft();
      this.phase = 'curse_draft';
      this.pushHudSnapshot();
      return;
    }
    this.beginWave(this.waveNumber + 1);
  }

  private openCurseDraft(): void {
    const pool = CURSE_DEFS.filter((c) => !this.activeCurseSet.has(c.id));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    this.curseChoices = pool.slice(0, 3);
  }

  public pickCurse(curseId: string): void {
    if (this.phase !== 'curse_draft') return;
    const def = getCurseDefById(curseId);
    if (!def || this.activeCurseSet.has(curseId) || this.activeCurses.length >= MAX_ACTIVE_CURSES) {
      return;
    }
    this.activeCurseSet.add(curseId);
    this.activeCurses.push(curseId);
    this.curseChoices = [];
    soundEngine.playBoonPick('rare');
    if (this.waveNumber < 100) {
      this.callbacks.onWaveCheckpoint(
        this.buildCheckpoint(this.waveNumber + 1),
        this.waveNumber,
        false,
        { coins: 0, wood: 0, stone: 0, gems: 0 },
        this.relicPityCounter
      );
    }
    this.beginWave(this.waveNumber + 1);
  }

  public skipCurseDraft(): void {
    if (this.phase !== 'curse_draft') return;
    this.curseChoices = [];
    soundEngine.playClick();
    this.beginWave(this.waveNumber + 1);
  }

  public cashOutAndReturn(): void {
    if (this.resultEmitted) return;
    soundEngine.playVictory();
    this.finishRun(this.bestWaveSoFar >= 100, true);
  }

  private finishRun(victory: boolean, cashedOut = false): void {
    if (this.resultEmitted) return;
    this.resultEmitted = true;
    this.waveBanner = null;
    this.phase = victory || cashedOut ? 'victory' : 'defeat';
    const unbankedDelta = this.consumeUnbankedDelta();
    this.callbacks.onRunComplete({
      expeditionId: this.expeditionId,
      victory,
      cashedOut,
      wavesCleared: this.wavesClearedThisRun,
      bestWaveReached: this.bestWaveSoFar,
      starsEarned: getStarsForWave(this.bestWaveSoFar),
      checkpointsUnlocked: [...this.checkpointsUnlocked].sort((a, b) => a - b),
      enemiesKilled: this.enemiesKilled,
      gatesBroken: this.gatesBrokenThisRun,
      spellsCast: this.spellsCastThisRun,
      critsTriggered: this.critsTriggeredThisRun,
      runScore: this.runScore,
      harvested: { ...this.harvested },
      unbankedDelta,
      relicsFound: [...this.relicsFoundThisRun],
      relicPityCounter: this.relicPityCounter,
    });
    this.pushHudSnapshot();
  }

  public destroy(): void {
    this.destroyed = true;
    this.victoryHopUnits = [];
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResizeBound);
    window.visualViewport?.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    this.canvas.removeEventListener('pointermove', this.onPointerMoveBound);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeaveBound);
    clearTintedSheetCache();
  }

  // ===== Main Loop =====

  private loop(now: number): void {
    if (this.destroyed) return;
    const rawDt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.userPaused && !this.systemPaused) {
      this.elapsed += rawDt;

      if (this.phase === 'wave') {
        const aimingSlowMo = this.draggingHandIndex !== null || this.selectedHandIndex !== null;
        const targetScale = aimingSlowMo ? 0.35 : this.battleSpeed;
        this.timeScale += (targetScale - this.timeScale) * Math.min(1, rawDt * 12);

        if (this.hitstopTimer > 0) {
          this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
        } else {
          const simDt = rawDt * this.timeScale;
          this.updateSimulation(simDt);
        }
      } else if (this.phase === 'wave_clear') {
        for (let i = this.victoryHopUnits.length - 1; i >= 0; i--) {
          const h = this.victoryHopUnits[i];
          h.life -= rawDt;
          h.bouncePhase += rawDt * 12;
          if (h.life <= 0) this.victoryHopUnits.splice(i, 1);
        }
        this.waveClearTransitionTimer -= rawDt;
        if (this.waveClearTransitionTimer <= 0) {
          this.victoryHopUnits = [];
          this.rollPerkChoices(this.currentWave.isMiniboss, this.currentWave.isBoss);
          this.isHeadstartDraft = false;
          this.phase = 'perk_draft';
          soundEngine.playBoonDraftOpen(this.currentWave.isMiniboss, this.currentWave.isBoss);
          this.pushHudSnapshot();
        }
      }

      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - rawDt);
      if (this.gateHitFlash > 0) this.gateHitFlash = Math.max(0, this.gateHitFlash - rawDt);
      if (this.keepHitFlash > 0) this.keepHitFlash = Math.max(0, this.keepHitFlash - rawDt);
      if (this.monarchAttackAnim > 0) {
        this.monarchAttackAnim = Math.max(0, this.monarchAttackAnim - rawDt * 2.8);
      }

      this.updateVfx(rawDt * (this.phase === 'wave' ? Math.min(1.5, this.timeScale) : 1));
    }

    this.render();

    this.hudSyncTimer += rawDt;
    if (this.hudSyncTimer >= 0.12) {
      this.hudSyncTimer = 0;
      this.pushHudSnapshot();
    }

    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  private damageVolatileKeg(amount: number, damageType: DamageSoundType = 'slash'): void {
    const keg = this.volatileKeg;
    if (!keg || keg.exploded || keg.hp <= 0 || amount <= 0) return;
    keg.hp -= amount;
    keg.hitFlash = 0.14;
    soundEngine.playCombatHit(damageType, 'wood', { heavy: amount >= 45 });
    if (keg.hp <= 0) {
      this.detonateVolatileKeg();
    }
  }

  private detonateVolatileKeg(): void {
    const keg = this.volatileKeg;
    if (!keg || keg.exploded) return;
    keg.exploded = true;
    keg.hp = 0;
    const blastRadius = 95;
    const blastDmg = Math.round(95 + this.waveNumber * 18);
    soundEngine.playBombardImpact();
    this.triggerShake(0.22, 6);
    this.spawnRing(keg.x, keg.y, blastRadius, '#ff9f43', 5.5);
    this.spawnStarburst(keg.x, keg.y, blastRadius * 0.82, '#ffe694', 11);
    this.spawnDustBurst(keg.x, keg.y, 14, '#ffcc80');
    this.spawnFloatingText(keg.x, keg.y - 42, 'KEG BOOM!', '#ff9f43');

    this.syncUnitCachesIfDirty();
    for (let i = 0; i < this.enemyUnits.length; i++) {
      const e = this.enemyUnits[i];
      if (e.hp <= 0) continue;
      if (Math.hypot(e.x - keg.x, e.y - keg.y) <= blastRadius + e.radius) {
        this.damageUnit(e, blastDmg, 0, -160, undefined, false, 'explosive');
      }
    }
  }

  private updateArenaMechanics(dt: number): void {
    const mechId = this.def.arenaMechanic.id;
    const lockedLane = this.currentWave?.lockedLane ?? null;
    const openLane: 0 | 1 = lockedLane === 0 ? 1 : 0;

    if (mechId === 'sylvan_glade') {
      if (this.gladeActiveTimer > 0) {
        this.gladeActiveTimer = Math.max(0, this.gladeActiveTimer - dt);
        const gx = this.getLaneX(this.gladeLane, 760);
        const gy = 760;
        const rSq = 86 * 86;
        for (let i = 0; i < this.playerUnits.length; i++) {
          const u = this.playerUnits[i];
          if (u.hp <= 0) continue;
          const dx = u.x - gx;
          const dy = u.y - gy;
          if (dx * dx + dy * dy <= rSq) {
            this.healAlliedUnit(u, u.maxHp * 0.03 * dt);
          }
        }
        if (this.gladeMode === 'both') {
          this.gladeEnemyHealTickTimer += dt;
          const doTick = this.gladeEnemyHealTickTimer >= 0.85;
          if (doTick) this.gladeEnemyHealTickTimer = 0;
          for (let i = 0; i < this.enemyUnits.length; i++) {
            const e = this.enemyUnits[i];
            if (e.hp <= 0) continue;
            const dx = e.x - gx;
            const dy = e.y - gy;
            if (dx * dx + dy * dy <= rSq) {
              const rate = e.isBoss ? 0.015 : 0.03;
              const prevHp = e.hp;
              e.hp = Math.min(e.maxHp, e.hp + e.maxHp * rate * dt);
              if (doTick && prevHp < e.maxHp) {
                const tickHeal = Math.round(Math.min(e.maxHp - prevHp, e.maxHp * rate * 0.85));
                if (tickHeal >= 1) {
                  this.spawnFloatingText(e.x, e.y - 34, `+${tickHeal}`, '#ffe082');
                }
              }
            }
          }
        }
      } else {
        this.gladeTimer -= dt;
        if (this.gladeTimer <= 0) {
          this.gladeTimer = 14.0 * this.getWaveAct().arenaCycleMult;
          this.gladeActiveTimer = 7.0;
          this.gladeMode = Math.random() < 0.5 ? 'ally' : 'both';
          this.gladeEnemyHealTickTimer = 0;
          this.gladeLane =
            lockedLane !== null ? openLane : this.gladeCycleCount % 2 === 0 ? 0 : 1;
          this.gladeCycleCount++;
          const gx = this.getLaneX(this.gladeLane, 760);
          const color = this.gladeMode === 'ally' ? '#4fd18a' : '#fbbf24';
          this.spawnRing(gx, 760, 92, color, 4);
          this.spawnFloatingText(
            gx,
            712,
            this.gladeMode === 'ally' ? 'ALLY GLADE!' : 'SHARED GLADE!',
            color
          );
        }
      }
    } else if (mechId === 'solar_beam') {
      if (this.solarStrikeTimer > 0) {
        this.solarStrikeTimer = Math.max(0, this.solarStrikeTimer - dt);
        const sx = this.getLaneX(this.solarLane, 565);
        const sy = 565;
        const r = 105;
        for (let i = 0; i < this.enemyUnits.length; i++) {
          const e = this.enemyUnits[i];
          if (e.hp <= 0 || this.solarStruckUnitIds.has(e.id)) continue;
          if (Math.hypot(e.x - sx, e.y - sy) <= r + e.radius) {
            this.solarStruckUnitIds.add(e.id);
            const solarDmg = Math.max(8, Math.round(e.maxHp * 0.14));
            this.damageUnit(e, solarDmg, 0, -45, undefined, false, 'fire');
            this.spawnFloatingText(e.x, e.y - 34, `-${solarDmg}`, '#ff8a65');
          }
        }
        for (let i = 0; i < this.playerUnits.length; i++) {
          const u = this.playerUnits[i];
          if (u.hp <= 0) continue;
          if (Math.hypot(u.x - sx, u.y - sy) <= r + u.radius + 20) {
            u.solarDmgBuffTimer = Math.max(u.solarDmgBuffTimer, 3.0);
            if (!this.solarBuffedUnitIds.has(u.id)) {
              this.solarBuffedUnitIds.add(u.id);
              this.spawnFloatingText(u.x, u.y - 36, '+20% DMG!', '#ffe082');
            }
          }
        }
      } else if (this.solarTelegraphTimer > 0) {
        this.solarTelegraphTimer = Math.max(0, this.solarTelegraphTimer - dt);
        if (this.solarTelegraphTimer <= 0) {
          this.solarStrikeTimer = 1.2;
          this.solarStruckUnitIds.clear();
          this.solarBuffedUnitIds.clear();
          const sx = this.getLaneX(this.solarLane, 565);
          soundEngine.playBombardImpact();
          this.triggerShake(0.18, 4.5);
          this.spawnRing(sx, 565, 115, '#ffd54f', 6);
          this.spawnStarburst(sx, 565, 105, '#fff7c2', 12);
          this.spawnFloatingText(sx, 501, 'SOLAR FLARE!', '#ffd54f');
        }
      } else {
        this.solarTimer -= dt;
        if (this.solarTimer <= 0) {
          this.solarTimer = 16.0 * this.getWaveAct().arenaCycleMult;
          this.solarTelegraphTimer = 2.2;
          if (lockedLane !== null) {
            this.solarLane = openLane;
          } else {
            let leftCount = 0;
            let rightCount = 0;
            for (let i = 0; i < this.enemyUnits.length; i++) {
              const e = this.enemyUnits[i];
              if (e.hp <= 0) continue;
              if (e.lane === 0) leftCount++;
              else rightCount++;
            }
            if (leftCount === rightCount) {
              for (let i = 0; i < this.playerUnits.length; i++) {
                const u = this.playerUnits[i];
                if (u.hp <= 0) continue;
                if (u.lane === 0) leftCount++;
                else rightCount++;
              }
            }
            this.solarLane = rightCount > leftCount ? 1 : 0;
          }
        }
      }
    } else if (mechId === 'marsh_mire') {
      if (this.volatileKeg) {
        if (this.volatileKeg.hitFlash > 0) {
          this.volatileKeg.hitFlash = Math.max(0, this.volatileKeg.hitFlash - dt);
        }
        if (this.volatileKeg.hp <= 0 && !this.volatileKeg.exploded) {
          this.detonateVolatileKeg();
        }
        if (
          this.volatileKeg.exploded &&
          this.getWaveAct().actNumber >= 3 &&
          !this.currentWave.isBoss &&
          !this.currentWave.isMiniboss &&
          !this.kegRespawnUsed
        ) {
          this.kegRespawnTimer += dt;
          if (this.kegRespawnTimer >= 14.0) {
            this.kegRespawnUsed = true;
            this.kegRespawnTimer = 0;
            const kegHp = Math.round(120 + this.waveNumber * 14);
            this.volatileKeg = {
              id: this.nextEntityId++,
              lane: this.volatileKeg.lane,
              x: this.volatileKeg.x,
              y: this.volatileKeg.y,
              radius: 26,
              hp: kegHp,
              maxHp: kegHp,
              hitFlash: 0,
              exploded: false,
            };
            this.spawnRing(this.volatileKeg.x, this.volatileKeg.y, 48, '#4fd18a', 3);
            this.spawnFloatingText(this.volatileKeg.x, this.volatileKeg.y - 38, 'KEG RESPAWNED!', '#4fd18a');
          }
        }
      }
    } else if (mechId === 'arcane_leyline') {
      this.leylinePlayerInside = false;
      if (this.leylineSurgeTimer > 0) {
        this.leylineSurgeTimer = Math.max(0, this.leylineSurgeTimer - dt);
        const lx = this.getLaneX(this.leylineLane, 740);
        const rSq = 74 * 74;
        for (let i = 0; i < this.playerUnits.length; i++) {
          const u = this.playerUnits[i];
          if (u.hp <= 0) continue;
          const dx = u.x - lx;
          const dy = u.y - 740;
          if (dx * dx + dy * dy <= rSq) {
            this.leylinePlayerInside = true;
            break;
          }
        }
      } else {
        this.leylineTimer -= dt;
        if (this.leylineTimer <= 0) {
          this.leylineTimer = 18.0 * this.getWaveAct().arenaCycleMult;
          this.leylineSurgeTimer = 6.0;
          this.leylineMode = Math.random() < 0.5 ? 'ally' : 'both';
          this.leylineLane =
            lockedLane !== null ? openLane : this.leylineCycleCount % 2 === 0 ? 0 : 1;
          this.leylineCycleCount++;
          const lx = this.getLaneX(this.leylineLane, 740);
          const color = this.leylineMode === 'ally' ? '#4fd18a' : '#fbbf24';
          this.spawnRing(lx, 740, 84, color, 4);
          this.spawnFloatingText(
            lx,
            686,
            this.leylineLane === 0 ? 'HASTE SURGE!' : 'WARD SURGE!',
            color
          );
        }
      }
    }
  }

  private updateSimulation(dt: number): void {
    this.rebuildUnitCaches();
    this.waveElapsed += dt;
    if (!this.currentWave.isBoss) {
      let livingEnemies = 0;
      for (let i = 0; i < this.enemyUnits.length; i++) {
        if (this.enemyUnits[i].hp > 0) livingEnemies++;
      }
      const enemiesRemaining = this.pendingSpawns.length + livingEnemies;
      const hasLivingTower = this.enemyTowers.some((t) => t.hp > 0);
      const isUnderPressure =
        enemiesRemaining >= 4 || hasLivingTower || this.currentWave.isMiniboss;
      const shouldDeactivate =
        enemiesRemaining < 3 && !hasLivingTower && !this.currentWave.isMiniboss;

      if (this.waveElapsed >= 29 && this.waveElapsed < 32 && isUnderPressure) {
        const tick = Math.ceil(32 - this.waveElapsed);
        if (tick !== this.lastOvertimeTick) {
          this.lastOvertimeTick = tick;
          soundEngine.playOvertimeTick(tick);
        }
      } else if (this.waveElapsed >= 32) {
        if (!this.overtimeActive && isUnderPressure) {
          this.overtimeActive = true;
          this.overtimeDropTimer = 0;
          if (!this.overtimeHornPlayed) {
            this.overtimeHornPlayed = true;
            soundEngine.playOvertimeTick(0);
          }
        } else if (this.overtimeActive) {
          if (shouldDeactivate) {
            this.overtimeDropTimer += dt;
            if (this.overtimeDropTimer >= 2.0) {
              this.overtimeActive = false;
              this.overtimeDropTimer = 0;
            }
          } else {
            this.overtimeDropTimer = 0;
          }
        }
      }
    }
    if (this.waveBanner) {
      this.waveBanner.remainingSec -= dt;
      if (this.waveBanner.remainingSec <= 0) {
        this.waveBanner = null;
      }
    }
    if (this.lanesOpenedBanner) {
      this.lanesOpenedBanner.remainingSec -= dt;
      if (this.lanesOpenedBanner.remainingSec <= 0) {
        this.lanesOpenedBanner = null;
      }
    }
    if (this.skill1Cd > 0) this.skill1Cd = Math.max(0, this.skill1Cd - dt);
    if (this.frenzySurgeTimer > 0) this.frenzySurgeTimer = Math.max(0, this.frenzySurgeTimer - dt);
    if (this.hornHasteTimer > 0) this.hornHasteTimer = Math.max(0, this.hornHasteTimer - dt);
    if (this.spellfireNonWizBuffTimer > 0) {
      this.spellfireNonWizBuffTimer = Math.max(0, this.spellfireNonWizBuffTimer - dt);
    }
    if (this.shieldWallTimer > 0) this.shieldWallTimer = Math.max(0, this.shieldWallTimer - dt);
    if (this.timeWarpTimer > 0) this.timeWarpTimer = Math.max(0, this.timeWarpTimer - dt);
    if (this.vexDiscountCd > 0) this.vexDiscountCd = Math.max(0, this.vexDiscountCd - dt);
    if (this.supernovaConfluxCd > 0) {
      this.supernovaConfluxCd = Math.max(0, this.supernovaConfluxCd - dt);
    }
    if (this.siegeEngineersCd > 0) {
      this.siegeEngineersCd = Math.max(0, this.siegeEngineersCd - dt);
    }

    this.updateDropVfx(dt);

    for (let i = this.pendingSpellImpacts.length - 1; i >= 0; i--) {
      const impact = this.pendingSpellImpacts[i];
      impact.delay -= dt;
      if (
        !impact.impactSfxPlayed &&
        impact.impactSfxLead > 0 &&
        impact.delay <= impact.impactSfxLead + 1e-6 &&
        impact.delay > 1e-6
      ) {
        impact.impactSfxPlayed = true;
        soundEngine.playSpellImpact(impact.cardId);
      }
      if (impact.delay <= 1e-6) {
        this.pendingSpellImpacts.splice(i, 1);
        this.resolveSpellImpact(impact);
      }
    }

    for (let i = this.pendingEchoSpells.length - 1; i >= 0; i--) {
      const echo = this.pendingEchoSpells[i];
      echo.delay -= dt;
      if (echo.delay <= 0) {
        this.pendingEchoSpells.splice(i, 1);
        this.castSpellCard(echo.cardId, echo.x, echo.y, echo.stats, 0.5, true);
      }
    }

    // Elder Oakheart Passive: free Sapling tank every 12s in busiest lane
    if (this.activeCommander === 'oakheart') {
      this.oakheartSpawnTimer -= dt;
      if (this.oakheartSpawnTimer <= 0) {
        this.oakheartSpawnTimer = 12.0;
        let l = 0;
        let r = 0;
        for (const e of this.enemyUnits) {
          if (e.lane === 0) l++;
          else r++;
        }
        const locked = this.currentWave?.lockedLane ?? null;
        const lane: 0 | 1 = locked !== null ? (locked === 0 ? 1 : 0) : r > l ? 1 : 0;
        const spawnX = this.getLaneX(lane, 930);
        const stats = getCardStatsAtLevel('guard', this.save.cardLevels.guard ?? 1);
        this.spawnPlayerCardUnits('guard', lane, spawnX, 930, {
          ...stats,
          spawnCount: 1,
          hp: Math.round(stats.hp * 1.45),
          damage: Math.round(stats.damage * 1.15),
        });
        soundEngine.playSpawnerTick('sylvan');
        this.spawnFloatingText(spawnX, 880, 'SAPLING!', '#76c442');
      }
    }

    // Consecrated Banner (Aurelia) & Ember Patch (Wizards) ground zones
    for (let i = this.bannerZones.length - 1; i >= 0; i--) {
      const bz = this.bannerZones[i];
      bz.life -= dt;
      bz.pulseTimer -= dt;
      if (bz.pulseTimer <= 0) {
        if (bz.kind === 'ember') {
          bz.pulseTimer = 0.65;
          this.spawnRing(bz.x, bz.y, bz.radius, '#ff8a42', 2.5);
          for (let j = 0; j < this.enemyUnits.length; j++) {
            const u = this.enemyUnits[j];
            if (u.hp <= 0) continue;
            if (Math.hypot(u.x - bz.x, u.y - bz.y) <= bz.radius + u.radius) {
              const pctPerSec = u.isBoss
                ? bz.bossMaxHpPctPerSec ?? 0
                : bz.maxHpPctPerSec ?? 0;
              const pctPulseDmg = pctPerSec > 0 ? Math.round(u.maxHp * pctPerSec * 0.65) : 0;
              this.damageUnit(u, (bz.dps ?? 18) + pctPulseDmg, 0, 0, undefined, false, 'fire');
              u.burnTimer = Math.max(u.burnTimer, 2.0);
              u.burnDps = Math.max(u.burnDps, bz.dps ?? 18);
            }
          }
        } else {
          bz.pulseTimer = 1.0;
          this.spawnRing(bz.x, bz.y, bz.radius, '#ffe082', 3);
          for (let j = 0; j < this.playerUnits.length; j++) {
            const u = this.playerUnits[j];
            if (u.hp <= 0) continue;
            if (Math.hypot(u.x - bz.x, u.y - bz.y) <= bz.radius) {
              this.healAlliedUnit(u, u.maxHp * 0.08);
              if (u.maxShieldHp > 0) {
                u.shieldHp = Math.min(u.maxShieldHp, u.shieldHp + u.maxShieldHp * 0.1);
              }
            }
          }
        }
      }
      if (bz.life <= 0) this.bannerZones.splice(i, 1);
    }

    this.updateArenaMechanics(dt);

    // Mana regeneration
    this.mana = Math.min(this.maxMana, this.mana + this.getManaRegenRate() * dt);
    if (this.mana >= this.maxMana - 0.001 && !this.wasManaFull) {
      this.wasManaFull = true;
      soundEngine.playManaFull();
    } else if (this.mana < this.maxMana - 0.15) {
      this.wasManaFull = false;
    }

    // Spawn scheduled enemy clusters + lane warnings
    for (const ps of this.pendingSpawns) {
      if (!ps.warned && ps.spawnAt - this.waveElapsed <= 1.6) {
        ps.warned = true;
        if (ps.enemyType === 'boss' || ps.enemyType === 'orc' || ps.enemyType === 'sapper') {
          this.pushLaneWarning(
            ps.lane,
            ps.isHexFiend
              ? '⚠ HEX FIEND'
              : ps.enemyType === 'boss'
              ? '⚠ BOSS'
              : ps.enemyType === 'orc'
              ? '⚠ BRUTE'
              : '⚠ SAPPER',
            ps.isHexFiend
              ? '#c084fc'
              : ps.enemyType === 'boss'
              ? '#ff5a52'
              : '#ffb74d',
            ps.isHexFiend ? 2.6 : 2.0,
            ps.isHexFiend ? 2 : ps.enemyType === 'boss' ? 3 : ps.enemyType === 'sapper' ? 2 : 1
          );
        }
      }
    }

    while (this.pendingSpawns.length > 0 && this.pendingSpawns[0].spawnAt <= this.waveElapsed) {
      const ps = this.pendingSpawns.shift()!;
      this.spawnEnemyUnit(ps.lane, ps.enemyType, {
        isElite: ps.isElite,
        eliteTrait: ps.eliteTrait,
        isHexFiend: ps.isHexFiend,
        visitingBiomeId: ps.visitingBiomeId,
      });
    }

    this.updateCommanderAndTurrets(dt);
    this.updateBuildings(dt);
    this.updateEnemyTowers(dt);
    this.updateUnits(dt);
    this.resolveMassSeparation(dt);
    this.updateProjectiles(dt);
    this.updateCaches(dt);
    this.mergeTimer -= dt;
    if (this.mergeTimer <= 0) {
      this.mergeTimer = 0.35;
      this.tryMergePlayerUnits();
    }

    const gateImmuneNow = this.isEnemyGateImmune();
    if (this.wasGateImmune && !gateImmuneNow) {
      this.wasGateImmune = false;
      this.spawnRing(420, ENEMY_GATE_Y, 175, '#ff8a42', 5);
      this.spawnFloatingText(420, ENEMY_GATE_Y + 8, 'GATE VULNERABLE!', '#ffecb3');
    } else {
      this.wasGateImmune = gateImmuneNow;
    }

    // Keep regeneration (Oak Heartwood relic)
    const oakLv = this.getRelicLevel('relic_oak_heartwood');
    if (oakLv > 0 && this.keepHp > 0 && this.keepHp < this.keepMaxHp) {
      const oakRegen = [0, 0.005, 0.009, 0.014][Math.min(3, oakLv)];
      this.keepHp = Math.min(this.keepMaxHp, this.keepHp + this.keepMaxHp * oakRegen * dt);
    }

    // Phoenix Feather once-per-run Keep KO prevention
    const phoenixLv = this.getRelicLevel('relic_phoenix_feather');
    if (this.keepHp <= 0 && !this.phoenixFeatherUsed && phoenixLv > 0) {
      this.phoenixFeatherUsed = true;
      const reviveFrac = [0, 0.25, 0.38, 0.5][Math.min(3, phoenixLv)];
      this.keepHp = Math.max(1, Math.round(this.keepMaxHp * reviveFrac));
      this.keepHitFlash = 0.28;
      const burstDmg = 220 + this.waveNumber * 20;
      soundEngine.playBombardImpact();
      this.triggerShake(0.32, 8);
      this.spawnRing(KEEP_X, KEEP_Y - 24, 340, '#ff8a42', 7);
      this.spawnStarburst(KEEP_X, KEEP_Y - 24, 180, '#ffe082', 14);
      this.spawnFloatingText(KEEP_X, KEEP_Y - 96, 'PHOENIX REVIVE!', '#ffd54f');
      for (let i = 0; i < this.enemyUnits.length; i++) {
        const foe = this.enemyUnits[i];
        if (foe.hp <= 0) continue;
        foe.stunTimer = Math.max(foe.stunTimer, 2.5);
        this.applyMitigatedProcDamage(foe, burstDmg, { applyShatter: true });
        foe.kbVy -= 220;
      }
    }

    // Defeat check
    if (this.keepHp <= 0) {
      this.keepHp = 0;
      soundEngine.playDefeat();
      this.finishRun(false, false);
      return;
    }

    // Wave Clear Check: Gate Broken OR All Enemies Defeated
    let enemiesAlive = false;
    for (let i = 0; i < this.enemyUnits.length; i++) {
      if (this.enemyUnits[i].hp > 0) {
        enemiesAlive = true;
        break;
      }
    }
    if (this.gateHp <= 0) {
      this.onWaveCleared(true);
    } else if (this.pendingSpawns.length === 0 && !enemiesAlive) {
      this.onWaveCleared(false);
    }
  }

  private tryMergePlayerUnits(): void {
    this.syncUnitCachesIfDirty();
    if (this.playerUnits.length < 24) return;

    let bestA: BattleUnit | null = null;
    let bestB: BattleUnit | null = null;
    let bestDistSq = 140 * 140 + 0.001;

    for (let i = 0; i < this.playerUnits.length; i++) {
      const a = this.playerUnits[i];
      if (a.hp <= 0 || !a.cardId || a.mergeTier >= 2 || a.aliveSec < 0.4 || a.isSapper || a.isBoss) {
        continue;
      }
      for (let j = i + 1; j < this.playerUnits.length; j++) {
        const b = this.playerUnits[j];
        if (
          b.hp <= 0 ||
          b.cardId !== a.cardId ||
          b.mergeTier !== a.mergeTier ||
          b.lane !== a.lane ||
          b.aliveSec < 0.4 ||
          b.isSapper ||
          b.isBoss
        ) {
          continue;
        }
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestA = a;
          bestB = b;
        }
      }
    }

    if (!bestA || !bestB) return;

    let u1 = bestA;
    let u2 = bestB;
    if (u2.y < u1.y) {
      u1 = bestB;
      u2 = bestA;
    }

    u1.mergeTier = (u1.mergeTier + 1) as 1 | 2;
    u1.maxHp = Math.round(u1.maxHp + u2.maxHp);
    u1.hp = Math.min(u1.maxHp, u1.hp + u2.hp);
    u1.maxShieldHp = Math.round(u1.maxShieldHp + u2.maxShieldHp);
    u1.shieldHp = Math.min(u1.maxShieldHp, u1.shieldHp + u2.shieldHp);
    u1.damage = Math.round((u1.damage + u2.damage) * 1.025);
    u1.mass *= 1.45;
    u1.rampageStacks = Math.max(u1.rampageStacks, u2.rampageStacks);
    u1.rampageTimer = Math.max(u1.rampageTimer, u2.rampageTimer);
    u1.arcaneCharges = Math.min(3, Math.max(u1.arcaneCharges, u2.arcaneCharges));
    u1.hasteTimer = Math.max(u1.hasteTimer, u2.hasteTimer);
    u1.oracleHasteTimer = Math.max(u1.oracleHasteTimer, u2.oracleHasteTimer);
    u1.juggernautAuraTimer = Math.max(u1.juggernautAuraTimer ?? 0, u2.juggernautAuraTimer ?? 0);
    u1.chargeStunDur = Math.max(u1.chargeStunDur, u2.chargeStunDur);
    u1.solarDmgBuffTimer = Math.max(u1.solarDmgBuffTimer, u2.solarDmgBuffTimer);
    u1.firstHitShield = u1.firstHitShield || u2.firstHitShield;
    u1.firstHitBonusReady = u1.firstHitBonusReady || u2.firstHitBonusReady;
    u1.chargeReady = u1.chargeReady || u2.chargeReady;
    u1.chargeDistPx = Math.max(u1.chargeDistPx, u2.chargeDistPx);
    u1.phalanxLinked = u1.phalanxLinked || u2.phalanxLinked;

    const uIdx = this.units.indexOf(u2);
    if (uIdx >= 0) this.units.splice(uIdx, 1);
    const pIdx = this.playerUnits.indexOf(u2);
    if (pIdx >= 0) this.playerUnits.splice(pIdx, 1);
    this.unitById.delete(u2.id);

    for (let i = 0; i < this.projectiles.length; i++) {
      if (this.projectiles[i].targetUnitId === u2.id) {
        this.projectiles[i].targetUnitId = u1.id;
      }
    }
    for (let i = 0; i < this.units.length; i++) {
      if (this.units[i].targetUnitId === u2.id) {
        this.units[i].targetUnitId = u1.id;
      }
    }

    this.spawnRing(u1.x, u1.y, 58, '#ffd54f', 4);
    this.spawnDustBurst(u1.x, u1.y, 10, '#ffe082');
    this.spawnFloatingText(
      u1.x,
      u1.y - 44,
      u1.mergeTier === 2 ? '★★ CHAMPION!' : '★ VETERAN!',
      '#ffd54f'
    );
  }

  private updateCommanderAndTurrets(dt: number): void {
    this.syncUnitCachesIfDirty();
    const enemies = this.enemyUnits;
    const forgeLv = this.save.castleLevels.forge;
    const forgeDmgMult =
      forgeLv >= 5 ? 1.55 : forgeLv === 4 ? 1.38 : forgeLv === 3 ? 1.24 : forgeLv === 2 ? 1.12 : 1;
    const forgeRateMult = forgeLv >= 5 ? 1.18 : 1;
    const kit = ROYAL_KITS[this.save.equippedKit];

    if (this.keepRecoil > 0) this.keepRecoil = Math.max(0, this.keepRecoil - dt);
    for (let i = 0; i < 2; i++) {
      if (this.turretRecoil[i] > 0) {
        this.turretRecoil[i] = Math.max(0, this.turretRecoil[i] - dt);
      }
    }

    const cmdPos = this.getCommanderWorldPos();
    if (this.monarchAtkCd > 0) this.monarchAtkCd -= dt;
    if (this.monarchAtkCd <= 0 && enemies.length > 0) {
      let closest: BattleUnit | null = null;
      let bestDistSq = 360 * 360;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.hp <= 0) continue;
        const dx = e.x - cmdPos.x;
        const dy = e.y - cmdPos.footY;
        const dSq = dx * dx + dy * dy;
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          closest = e;
        }
      }
      if (closest) {
        const bestDist = Math.sqrt(bestDistSq);
        const blessingRateMult = this.save.equippedBlessings.includes('windstride_crest') ? 1.15 : 1;
        this.monarchAttackAnim = 1;
        this.keepRecoil = 0.18;
        this.monarchFacingLeft = closest.x < cmdPos.x;

        if (this.activeCommander === 'monarch') {
          this.monarchAtkCd = Math.max(0.28, kit.attackCooldown / (forgeRateMult * blessingRateMult));
          this.projectiles.push({
            team: 'player',
            x: cmdPos.x,
            y: cmdPos.footY - 34,
            startX: cmdPos.x,
            startY: cmdPos.footY - 34,
            targetX: closest.x,
            targetY: closest.y,
            targetUnitId: closest.id,
            kind: kit.id === 'warstaff' ? 'arcane' : 'arrow',
            style: kit.id === 'warstaff' ? 'arcane_bolt' : kit.id === 'crossbow' ? 'piercing_bolt' : 'arrow',
            damageType: kit.id === 'warstaff' ? 'arcane' : 'pierce',
            knockbackY: kit.id === 'crossbow' ? -65 : 0,
            progress: 0,
            duration: Math.max(0.16, bestDist / 680),
            damage: Math.round(kit.attackDamage * forgeDmgMult),
            slowFactor: kit.id === 'warstaff' ? 0.35 : 0,
            slowDuration: kit.id === 'warstaff' ? 2.0 : 0,
            splashRadius: 0,
          });
          if (kit.id === 'warstaff') soundEngine.playUnitAttack('arcane', true);
          else if (kit.id === 'crossbow') soundEngine.playUnitAttack('crossbow', true);
          else soundEngine.playUnitAttack('bow', true);
        } else {
          const cmdDef = COMMANDER_DEFS[this.activeCommander];
          const ka = cmdDef?.keepAttack ?? {
            name: 'Royal Bolt',
            damage: 26,
            cooldown: 0.6,
            projectileStyle: 'sunbolt' as ProjectileStyle,
            damageType: 'pierce' as DamageSoundType,
            sfx: 'crossbow' as const,
          };
          this.monarchAtkCd = Math.max(0.28, ka.cooldown / (forgeRateMult * blessingRateMult));
          const scaledDmg = Math.round(ka.damage * forgeDmgMult);
          const burnDps = ka.burnDpsPct ? Math.round(scaledDmg * ka.burnDpsPct) : 0;
          const pKind: Projectile['kind'] =
            ka.damageType === 'arcane' || ka.damageType === 'fire' ? 'arcane' : 'arrow';
          this.projectiles.push({
            team: 'player',
            x: cmdPos.x,
            y: cmdPos.footY - 34,
            startX: cmdPos.x,
            startY: cmdPos.footY - 34,
            targetX: closest.x,
            targetY: closest.y,
            targetUnitId: closest.id,
            kind: pKind,
            style: ka.projectileStyle,
            damageType: ka.damageType,
            knockbackY: ka.knockbackY ?? 0,
            knockbackForce: ka.knockbackForce ?? 0,
            progress: 0,
            duration: Math.max(0.16, bestDist / 680),
            damage: scaledDmg,
            slowFactor: ka.slowFactor ?? 0,
            slowDuration: ka.slowDuration ?? 0,
            splashRadius: ka.splashRadius ?? 0,
            burnDps,
            burnDuration: ka.burnDuration ?? 0,
            appliesShatter: ka.appliesShatter,
          });
          soundEngine.playUnitAttack(ka.sfx, true);
        }
      }
    }

    // Masons' Guild Lv 2+ Flanking Keep Turrets
    const masonsLv = this.save.castleLevels.masons;
    if (masonsLv >= 2) {
      const s = computeMobileStructureVisualScale(this.viewportW, this.viewportH);
      const launchY = 1094 - Math.round(108 * s * 0.68);
      const turretPos: [number, number][] = [
        [this.getLaneX(0, 1065), 1065],
        [this.getLaneX(1, 1065), 1065],
      ];
      const dmgMult =
        masonsLv >= 5 ? 1.9 : masonsLv === 4 ? 1.55 : masonsLv === 3 ? 1.25 : 1.0;
      const turretDmg = Math.round(16 * dmgMult);
      const cmdFaction = COMMANDER_DEFS[this.activeCommander]?.factionId ?? 'crownward';
      let turretStyle: ProjectileStyle = 'arrow';
      let turretDamageType: DamageSoundType = 'pierce';
      let turretSfx: AttackSoundType = 'crossbow';
      if (cmdFaction === 'sylvan') {
        turretStyle = 'emerald_arrow';
        turretDamageType = 'pierce';
        turretSfx = 'bow';
      } else if (cmdFaction === 'solar') {
        turretStyle = 'sunbolt';
        turretDamageType = 'pierce';
        turretSfx = 'crossbow';
      } else if (cmdFaction === 'orcs') {
        turretStyle = 'boulder';
        turretDamageType = 'blunt';
        turretSfx = 'boulder';
      } else if (cmdFaction === 'pyre') {
        turretStyle = 'ember_bolt';
        turretDamageType = 'fire';
        turretSfx = 'fire';
      }
      for (let i = 0; i < 2; i++) {
        this.turretCds[i] -= dt;
        if (this.turretCds[i] > 0) continue;
        const [tx, ty] = turretPos[i];
        let best: BattleUnit | null = null;
        let bestDistSq = 275 * 275;
        for (let j = 0; j < enemies.length; j++) {
          const e = enemies[j];
          if (e.hp <= 0) continue;
          const dx = e.x - tx;
          const dy = e.y - ty;
          const dSq = dx * dx + dy * dy;
          if (dSq <= bestDistSq) {
            bestDistSq = dSq;
            best = e;
          }
        }
        if (best) {
          const bestDist = Math.sqrt(bestDistSq);
          this.turretCds[i] = 0.85;
          this.turretRecoil[i] = 0.18;
          this.projectiles.push({
            team: 'player',
            x: tx,
            y: launchY,
            startX: tx,
            startY: launchY,
            targetX: best.x,
            targetY: best.y,
            targetUnitId: best.id,
            kind: 'turret_bolt',
            style: turretStyle,
            damageType: turretDamageType,
            progress: 0,
            duration: Math.max(0.15, bestDist / 650),
            damage: turretDmg,
            slowFactor: 0,
            slowDuration: 0,
            splashRadius: 0,
            burnDps: 0,
          });
          soundEngine.playUnitAttack(turretSfx, true);
        }
      }
    }
  }

  private updateEnemyTowers(dt: number): void {
    if (this.timeWarpTimer > 0) return;

    for (const t of this.enemyTowers) {
      if (t.hp <= 0) continue;
      if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt);
      if (t.muzzleFlash > 0) t.muzzleFlash = Math.max(0, t.muzzleFlash - dt);
      if (t.attackCd > 0) t.attackCd -= dt;
      if (t.attackCd > 0) continue;

      let bestUnit: BattleUnit | null = null;
      let bestBuilding: DeployedBuilding | null = null;
      let bestScore = Infinity;

      for (let i = 0; i < this.playerUnits.length; i++) {
        const u = this.playerUnits[i];
        if (u.hp <= 0) continue;
        const maxR = t.range + u.radius;
        const dx = u.x - t.x;
        const dy = u.y - t.y;
        if (Math.abs(dx) > maxR || Math.abs(dy) > maxR) continue;
        const dSq = dx * dx + dy * dy;
        if (dSq > maxR * maxR) continue;
        const dist = Math.sqrt(dSq);
        const score = dist + (u.lane === t.lane ? 0 : 1000);
        if (score < bestScore) {
          bestScore = score;
          bestUnit = u;
          bestBuilding = null;
        }
      }

      for (const b of this.buildings) {
        if (b.hp <= 0) continue;
        const dist = Math.hypot(b.x - t.x, b.y - t.y);
        if (dist > t.range + b.radius) continue;
        const score = dist + (b.lane === t.lane ? 0 : 1000);
        if (score < bestScore) {
          bestScore = score;
          bestUnit = null;
          bestBuilding = b;
        }
      }

      if (!bestUnit && !bestBuilding) continue;

      t.attackCd = t.attackCooldown;
      t.muzzleFlash = 0.16;

      const targetX = bestUnit ? bestUnit.x : bestBuilding!.x;
      const targetY = bestUnit ? bestUnit.y - 14 : bestBuilding!.y - 16;
      const startX = t.x;
      const startY = t.y - 34;
      const dist = Math.hypot(targetX - startX, targetY - startY);
      const speed = t.style === 'boulder' ? 430 : 620;

      this.projectiles.push({
        team: 'enemy',
        x: startX,
        y: startY,
        startX,
        startY,
        targetX,
        targetY,
        targetUnitId: bestUnit?.id,
        targetPlayerBuildingId: bestBuilding?.id,
        kind: t.style === 'ember_bolt' || t.style === 'sunbolt' ? 'arcane' : 'enemy_bolt',
        style: t.style,
        damageType:
          t.style === 'boulder'
            ? 'blunt'
            : t.style === 'ember_bolt'
            ? 'fire'
            : t.style === 'sunbolt'
            ? 'arcane'
            : 'pierce',
        isPiercing: t.isPiercing,
        pierceMult: t.isPiercing ? t.pierceMult : undefined,
        progress: 0,
        duration: Math.max(0.14, dist / speed),
        damage: t.damage,
        slowFactor: 0,
        slowDuration: 0,
        splashRadius: t.splashRadius,
        burnDps: t.burnDpsPct > 0 ? Math.round(t.damage * t.burnDpsPct) : 0,
        burnDuration: t.burnDuration,
      });

      if (t.style === 'boulder') soundEngine.playUnitAttack('boulder', false);
      else if (t.style === 'ember_bolt') soundEngine.playUnitAttack('fire', false);
      else if (t.style === 'sunbolt') soundEngine.playUnitAttack('arcane', false);
      else soundEngine.playUnitAttack('bow', false);
    }
  }

  private updateUnits(dt: number): void {
    const frenzySpeedBonus = this.frenzySurgeTimer > 0 ? 1.2 : 1;
    const cwTier = this.getSynergyTier('crownward');
    const orcTier = this.getSynergyTier('orcs');
    const lockedLane = this.currentWave?.lockedLane ?? null;
    const openLane: 0 | 1 = lockedLane === 0 ? 1 : 0;
    const leylineHasteActive =
      this.expeditionId === 'wizard_ember_spire' &&
      this.leylineSurgeTimer > 0 &&
      this.leylineLane === 0;
    const leylineHasteX = leylineHasteActive ? this.getLaneX(0, 740) : 0;

    // Throttled Spartan Shield Wall spatial links (every 0.15s, short-circuits when < 2 Spartans or no allies)
    this.phalanxUpdateTimer -= dt;
    if (this.phalanxUpdateTimer <= 0) {
      this.phalanxUpdateTimer = 0.15;
      const hasAegisPhalanx = this.getPerkLevel('asc_mix_aegis_phalanx') > 0;
      const solarTier = this.getSynergyTier('solar');
      const basePhalanxR = this.isFactionMasteryLv3Active('solar') ? 115 : 95;
      const basePhalanxRSq = basePhalanxR * basePhalanxR;
      const oraclePhalanxRSq = 145 * 145;
      const bulwarkPhalanxRSq = 135 * 135;
      let spartanCount = 0;
      for (let i = 0; i < this.playerUnits.length; i++) {
        const u = this.playerUnits[i];
        u.phalanxLinked = false;
        if (u.hp > 0 && u.faction === 'solar') spartanCount++;
      }
      if (spartanCount > 0 && this.playerUnits.length >= 2) {
        for (let i = 0; i < this.playerUnits.length; i++) {
          const u = this.playerUnits[i];
          if (u.hp <= 0) continue;
          const uBulwark = Boolean(
            u.isAwakened && u.cardId === 'spartan_captain' && u.ascendedAspect === 'B'
          );
          if (u.faction === 'solar') {
            let linked = false;
            for (let j = 0; j < this.playerUnits.length; j++) {
              if (i === j) continue;
              const o = this.playerUnits[j];
              if (o.hp <= 0) continue;
              const oBulwark = Boolean(
                o.isAwakened && o.cardId === 'spartan_captain' && o.ascendedAspect === 'B'
              );
              const rSq = Math.max(
                basePhalanxRSq,
                u.cardId === 'spartan_oracle' || o.cardId === 'spartan_oracle'
                  ? oraclePhalanxRSq
                  : 0,
                uBulwark || oBulwark ? bulwarkPhalanxRSq : 0
              );
              const dx = o.x - u.x;
              const dy = o.y - u.y;
              if (dx * dx + dy * dy <= rSq) {
                linked = true;
                break;
              }
            }
            u.phalanxLinked = linked;
          } else if (solarTier >= 4) {
            let linked = false;
            for (let j = 0; j < this.playerUnits.length; j++) {
              if (i === j) continue;
              const o = this.playerUnits[j];
              if (o.hp <= 0 || o.faction !== 'solar') continue;
              const oBulwark = Boolean(
                o.isAwakened && o.cardId === 'spartan_captain' && o.ascendedAspect === 'B'
              );
              const rSq = Math.max(
                basePhalanxRSq,
                o.cardId === 'spartan_oracle' ? oraclePhalanxRSq : 0,
                oBulwark ? bulwarkPhalanxRSq : 0
              );
              const dx = o.x - u.x;
              const dy = o.y - u.y;
              if (dx * dx + dy * dy <= rSq) {
                linked = true;
                break;
              }
            }
            u.phalanxLinked = linked;
          }
        }
      }
      if (hasAegisPhalanx) {
        for (let i = 0; i < this.playerUnits.length; i++) {
          const u = this.playerUnits[i];
          if (u.hp > 0 && u.shieldHp > 0) {
            u.phalanxLinked = true;
          }
        }
      }
      // Awakened Ironjaw Juggernaut Aspect B (Bloodfury War-Chief) +12% AtkSpd aura (135px, non-stacking)
      for (let i = 0; i < this.playerUnits.length; i++) {
        const warchief = this.playerUnits[i];
        if (
          warchief.hp <= 0 ||
          !warchief.isAwakened ||
          warchief.cardId !== 'orc_brute' ||
          warchief.ascendedAspect !== 'B'
        ) {
          continue;
        }
        for (let j = 0; j < this.playerUnits.length; j++) {
          const ally = this.playerUnits[j];
          if (ally.hp <= 0) continue;
          if (ally.faction !== 'orcs' && ally.rampageStacks <= 0) continue;
          const dx = ally.x - warchief.x;
          const dy = ally.y - warchief.y;
          if (dx * dx + dy * dy <= 135 * 135) {
            ally.juggernautAuraTimer = Math.max(ally.juggernautAuraTimer ?? 0, 0.35);
          }
        }
      }
    }

    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (u.hp <= 0) {
        if (!u.defeatedHandled) {
          u.defeatedHandled = true;
          this.onUnitDefeated(u);
        }
        this.units.splice(i, 1);
        this.unitById.delete(u.id);
        continue;
      }

      if (lockedLane !== null) {
        u.lane = openLane;
      }

      u.aliveSec += dt;
      if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
      if (u.spawnAnimTimer > 0) u.spawnAnimTimer = Math.max(0, u.spawnAnimTimer - dt);
      if (u.attackCd > 0) u.attackCd -= dt;
      if (u.retargetCd > 0) u.retargetCd = Math.max(0, u.retargetCd - dt);
      if (u.solarDmgBuffTimer > 0) u.solarDmgBuffTimer = Math.max(0, u.solarDmgBuffTimer - dt);
      if (u.shatterTimer > 0) u.shatterTimer = Math.max(0, u.shatterTimer - dt);
      if (u.flareHasteTimer > 0) u.flareHasteTimer = Math.max(0, u.flareHasteTimer - dt);
      if (u.tauntAtkSlowTimer > 0) u.tauntAtkSlowTimer = Math.max(0, u.tauntAtkSlowTimer - dt);
      if (u.blitzSurgeTimer > 0) u.blitzSurgeTimer = Math.max(0, u.blitzSurgeTimer - dt);
      if (u.mutationOpenVulnTimer > 0) {
        u.mutationOpenVulnTimer = Math.max(0, u.mutationOpenVulnTimer - dt);
      }
      if (u.burnTimer > 0) {
        u.burnTimer -= dt;
        u.hp -= u.burnDps * dt;
        if (u.hp <= 0) {
          if (!u.defeatedHandled) {
            u.defeatedHandled = true;
            this.onUnitDefeated(u);
          }
          this.units.splice(i, 1);
          this.unitById.delete(u.id);
          continue;
        }
      }
      u.outOfCombatTimer += dt;
      if (u.hasteTimer > 0) u.hasteTimer = Math.max(0, u.hasteTimer - dt);
      if (u.oracleHasteTimer > 0) u.oracleHasteTimer = Math.max(0, u.oracleHasteTimer - dt);
      if (u.drumHasteTimer && u.drumHasteTimer > 0) {
        u.drumHasteTimer = Math.max(0, u.drumHasteTimer - dt);
      }
      if (u.juggernautAuraTimer && u.juggernautAuraTimer > 0) {
        u.juggernautAuraTimer = Math.max(0, u.juggernautAuraTimer - dt);
      }
      const dewLv = this.getRelicLevel('relic_dewdrop_vial');
      if (dewLv > 0 && u.team === 'player' && u.hp > 0 && u.hp < u.maxHp) {
        const dewRate = [0, 0.012, 0.02, 0.03][Math.min(3, dewLv)];
        this.healAlliedUnit(u, u.maxHp * dewRate * dt);
      }
      if (u.rampageHealCd > 0) u.rampageHealCd = Math.max(0, u.rampageHealCd - dt);
      if (u.testudoDeflectCd > 0) u.testudoDeflectCd = Math.max(0, u.testudoDeflectCd - dt);
      if (u.syncThrustCd > 0) u.syncThrustCd = Math.max(0, u.syncThrustCd - dt);
      if (u.titanPulseCd > 0) u.titanPulseCd = Math.max(0, u.titanPulseCd - dt);
      if (
        u.team === 'player' &&
        u.hp > 0 &&
        Boolean(u.cardId && CARD_DEFS[u.cardId]?.primaryRole === 'tank') &&
        u.titanPulseCd <= 0 &&
        this.getPerkLevel('asc_mix_titans_bastion') > 0
      ) {
        u.titanPulseCd = 4.0;
        this.spawnRing(u.x, u.y, 130, '#ffd54f', 3);
        for (let j = 0; j < this.playerUnits.length; j++) {
          const ally = this.playerUnits[j];
          if (ally.hp <= 0) continue;
          if (Math.hypot(ally.x - u.x, ally.y - u.y) <= 130) {
            this.healAlliedUnit(ally, ally.maxHp * 0.06);
          }
        }
        this.keepHp = Math.min(this.keepMaxHp, this.keepHp + this.keepMaxHp * 0.015);
      }
      if (u.rampageTimer > 0) {
        u.rampageTimer -= dt;
        if (u.rampageTimer <= 0) u.rampageStacks = 0;
      }
      // Crownward (4+) out-of-combat shield regeneration (any shielded ally)
      if (
        u.team === 'player' &&
        cwTier >= 4 &&
        u.maxShieldHp > 0 &&
        u.shieldHp < u.maxShieldHp &&
        u.outOfCombatTimer >= 3.0
      ) {
        u.shieldHp = Math.min(u.maxShieldHp, u.shieldHp + u.maxShieldHp * 0.03 * dt);
      }
      if (u.slowTimer > 0) {
        u.slowTimer -= dt;
        if (u.slowTimer <= 0) u.slowFactor = 0;
      }
      if (
        u.team === 'player' &&
        u.faction === 'orcs' &&
        u.rampageStacks >= 3 &&
        this.getPerkLevel('asc_orc_unstoppable_stampede') > 0
      ) {
        u.stunTimer = 0;
        u.slowTimer = 0;
        u.slowFactor = 0;
      }

      // Apply decaying knockback impulse velocity
      if (Math.abs(u.kbVx) > 1 || Math.abs(u.kbVy) > 1) {
        u.x += u.kbVx * dt;
        u.y += u.kbVy * dt;
        const damp = Math.exp(-8 * dt);
        u.kbVx *= damp;
        u.kbVy *= damp;
      }

      if (u.stunTimer > 0) {
        u.stunTimer -= dt;
        u.chargeDistPx = 0;
        u.anim.isMoving = false;
        u.state = 'walk';
        u.attackElapsed = 0;
        continue;
      }

      let leylineHasteMult = 1;
      if (
        leylineHasteActive &&
        (u.team === 'player' || this.leylineMode === 'both')
      ) {
        const ldx = u.x - leylineHasteX;
        const ldy = u.y - 740;
        if (ldx * ldx + ldy * ldy <= 74 * 74) {
          leylineHasteMult = 1.35;
        }
      }

      const drumLv = this.getRelicLevel('relic_iron_war_drum');
      const drumHasteMult =
        u.team === 'player' && (u.drumHasteTimer ?? 0) > 0 && drumLv > 0
          ? [1, 1.18, 1.28, 1.4][Math.min(3, drumLv)]
          : 1;
      const rampagePerStack =
        u.team === 'player'
          ? getRampageSpeedPerStack(orcTier, u.faction === 'orcs')
          : 0;
      const tauntAtkMult = u.tauntAtkSlowTimer > 0 ? 0.75 : 1;
      const unitSpeedBuff =
        (u.team === 'player'
          ? frenzySpeedBonus *
            leylineHasteMult *
            drumHasteMult *
            (u.hasteTimer > 0 || this.hornHasteTimer > 0 ? 1.3 : 1) *
            (u.flareHasteTimer > 0 ? 1.18 : 1) *
            (u.oracleHasteTimer > 0 ? 1.15 : 1) *
            (u.juggernautAuraTimer && u.juggernautAuraTimer > 0 ? 1.12 : 1) *
            (1 + u.rampageStacks * rampagePerStack)
          : leylineHasteMult) * tauntAtkMult;

      // Continue active 4-frame attack animation
      if (u.state === 'attack') {
        u.attackElapsed += dt * unitSpeedBuff;
        const progress = u.attackElapsed / Math.max(0.12, u.attackDuration);
        if (!u.attackHitDealt && progress >= 0.34) {
          u.attackHitDealt = true;
          this.executeUnitAttack(u);
        }
        if (progress >= 1) {
          u.state = 'walk';
          u.attackElapsed = 0;
          u.attackHitDealt = false;
          u.targetKeg = false;
          u.targetPlayerBuildingId = null;
          u.targetCacheId = null;
          u.attackCd = Math.max(
            0.08,
            (u.attackCooldown - u.attackDuration * 0.65) / unitSpeedBuff
          );
        }
        continue;
      }

      // Healer AI (Royal Cleric): heal lowest-% injured ally inside range
      if (u.isHealer && u.team === 'player') {
        let injured: BattleUnit | null = null;
        let worstPct = 0.99;
        for (let j = 0; j < this.playerUnits.length; j++) {
          const ally = this.playerUnits[j];
          if (ally.id === u.id || ally.hp <= 0) continue;
          const pct = ally.hp / Math.max(1, ally.maxHp);
          if (pct < worstPct) {
            const dx = ally.x - u.x;
            const dy = ally.y - u.y;
            if (Math.abs(dx) <= u.attackRange && Math.abs(dy) <= u.attackRange && dx * dx + dy * dy <= u.attackRange * u.attackRange) {
              worstPct = pct;
              injured = ally;
            }
          }
        }
        if (injured) {
          u.facingLeft = injured.x < u.x;
          u.anim.isMoving = false;
          if (u.attackCd <= 0) {
            u.state = 'attack';
            u.attackElapsed = 0;
            u.attackHitDealt = false;
            u.targetUnitId = injured.id;
            u.targetBuilding = false;
            u.targetTowerId = null;
            u.targetPlayerBuildingId = null;
            u.targetCacheId = null;
            u.targetKeg = false;
          }
          continue;
        }
      }

      // Target acquisition
      const laneTower =
        u.team === 'player'
          ? this.enemyTowers.find((t) => t.lane === u.lane && t.hp > 0) ?? null
          : null;
      const goalY = u.team === 'player' ? (laneTower ? laneTower.y : ENEMY_GATE_PORTAL_Y) : COMMANDER_Y;
      const goalX =
        u.team === 'player'
          ? laneTower
            ? laneTower.x
            : this.getLaneX(u.lane, goalY)
          : KEEP_X;
      const keepDx = Math.max(KEEP_FOOTPRINT.minX - u.x, 0, u.x - KEEP_FOOTPRINT.maxX);
      const keepDy = Math.max(KEEP_FOOTPRINT.minY - u.y, 0, u.y - KEEP_FOOTPRINT.maxY);
      const distToKeepRect = Math.hypot(keepDx, keepDy);
      const distToBuilding =
        u.team === 'player'
          ? Math.max(0, u.y - ENEMY_GATE_PORTAL_Y)
          : Math.min(Math.hypot(KEEP_X - u.x, KEEPY_TARGET(u.lane) - u.y), distToKeepRect + 36);

      // Enemy baiting toward nearby player deployed buildings (max 150px for gate-only units)
      let targetDeployed: DeployedBuilding | null = null;
      if (u.team === 'enemy' && this.buildings.length > 0) {
        let bestBd = u.targetGateOnly ? 150 : Math.max(185, u.sightRange);
        for (const b of this.buildings) {
          if (b.hp <= 0) continue;
          const d = Math.hypot(b.x - u.x, b.y - u.y);
          if (d < bestBd) {
            bestBd = d;
            targetDeployed = b;
          }
        }
      }

      // Player in-lane destructible cache & Volatile Goblin Keg sight pull (non-sappers) + in-range keg (sappers)
      let targetCache: LaneCache | null = null;
      let targetKeg: VolatileKeg | null = null;
      let neutralDist = Infinity;
      let neutralRadius = 0;
      if (u.team === 'player') {
        if (!u.isSapper) {
          const pullRange = Math.max(u.sightRange, 190);
          for (const c of this.caches) {
            if (c.hp <= 0 || c.lane !== u.lane) continue;
            const d = Math.hypot(c.x - u.x, c.y - u.y);
            if (d <= pullRange && d < neutralDist) {
              neutralDist = d;
              neutralRadius = c.radius;
              targetCache = c;
              targetKeg = null;
            }
          }
          if (
            this.volatileKeg &&
            !this.volatileKeg.exploded &&
            this.volatileKeg.hp > 0 &&
            this.volatileKeg.lane === u.lane
          ) {
            const d = Math.hypot(this.volatileKeg.x - u.x, this.volatileKeg.y - u.y);
            if (d <= pullRange && d < neutralDist) {
              neutralDist = d;
              neutralRadius = this.volatileKeg.radius;
              targetCache = null;
              targetKeg = this.volatileKeg;
            }
          }
        } else if (
          this.volatileKeg &&
          !this.volatileKeg.exploded &&
          this.volatileKeg.hp > 0 &&
          this.volatileKeg.lane === u.lane
        ) {
          const d = Math.hypot(this.volatileKeg.x - u.x, this.volatileKeg.y - u.y);
          if (d <= u.attackRange + this.volatileKeg.radius + 14) {
            neutralDist = d;
            neutralRadius = this.volatileKeg.radius;
            targetKeg = this.volatileKeg;
          }
        }
      }

      let targetEnemy: BattleUnit | null = null;
      if (!u.targetGateOnly) {
        targetEnemy = this.findBestTargetUnit(u);
      }
      const enemyDist = targetEnemy
        ? Math.hypot(targetEnemy.x - u.x, targetEnemy.y - u.y)
        : Infinity;

      const neutralTarget = targetCache ?? targetKeg;
      const prioritizeNeutral = Boolean(
        neutralTarget &&
          (u.isSapper
            ? !targetEnemy
            : !targetEnemy ||
              neutralDist < enemyDist ||
              (neutralDist <= u.attackRange + neutralRadius + 55 && enemyDist > 70))
      );

      // Check attack range
      const canHitTower = Boolean(
        laneTower && Math.hypot(laneTower.x - u.x, laneTower.y - u.y) <= u.attackRange + laneTower.radius
      );
      const canHitBuilding =
        u.team === 'player'
          ? !laneTower && u.y <= ENEMY_GATE_PORTAL_Y + u.attackRange + 8
          : distToBuilding <= u.attackRange + 42;

      if (prioritizeNeutral && neutralTarget) {
        u.facingLeft = neutralTarget.x < u.x;
        if (neutralDist <= u.attackRange + neutralRadius + 14) {
          u.anim.isMoving = false;
          if (u.attackCd <= 0) {
            u.state = 'attack';
            u.attackElapsed = 0;
            u.attackHitDealt = false;
            u.targetUnitId = null;
            u.targetBuilding = false;
            u.targetTowerId = null;
            u.targetPlayerBuildingId = null;
            if (targetCache) {
              u.targetCacheId = targetCache.id;
              u.targetKeg = false;
            } else {
              u.targetCacheId = null;
              u.targetKeg = true;
            }
          }
        } else {
          const moveTarget = this.getBridgeSteeredTarget(
            u.x,
            u.y,
            neutralTarget.x,
            neutralTarget.y,
            u.lane,
            u.ignoresRiver
          );
          this.moveUnitToward(u, moveTarget.x, moveTarget.y, dt, frenzySpeedBonus);
        }
        continue;
      }

      if (targetDeployed && !targetEnemy) {
        const bd = Math.hypot(targetDeployed.x - u.x, targetDeployed.y - u.y);
        u.facingLeft = targetDeployed.x < u.x;
        if (bd <= u.attackRange + targetDeployed.radius + 4) {
          u.anim.isMoving = false;
          if (u.attackCd <= 0) {
            u.state = 'attack';
            u.attackElapsed = 0;
            u.attackHitDealt = false;
            u.targetUnitId = null;
            u.targetBuilding = false;
            u.targetTowerId = null;
            u.targetCacheId = null;
            u.targetKeg = false;
            u.targetPlayerBuildingId = targetDeployed.id;
          }
          continue;
        }
        const moveTarget = this.getBridgeSteeredTarget(
          u.x,
          u.y,
          targetDeployed.x,
          targetDeployed.y,
          u.lane,
          u.ignoresRiver
        );
        this.moveUnitToward(u, moveTarget.x, moveTarget.y, dt, frenzySpeedBonus);
        continue;
      }

      if (targetEnemy) {
        const d = enemyDist;
        u.facingLeft = targetEnemy.x < u.x;
        if (d <= u.attackRange + targetEnemy.radius * 0.85) {
          u.anim.isMoving = false;
          if (u.attackCd <= 0) {
            u.state = 'attack';
            u.attackElapsed = 0;
            u.attackHitDealt = false;
            u.targetUnitId = targetEnemy.id;
            u.targetBuilding = false;
            u.targetTowerId = null;
            u.targetPlayerBuildingId = null;
            u.targetCacheId = null;
            u.targetKeg = false;
          }
          continue;
        }
        // Chase target (with bridge funneling if crossing river, unless River-Glider)
        const moveTarget = this.getBridgeSteeredTarget(
          u.x,
          u.y,
          targetEnemy.x,
          targetEnemy.y,
          u.lane,
          u.ignoresRiver
        );
        this.moveUnitToward(u, moveTarget.x, moveTarget.y, dt, frenzySpeedBonus);
      } else if (laneTower && canHitTower) {
        u.facingLeft = laneTower.x < u.x;
        u.anim.isMoving = false;
        if (u.attackCd <= 0) {
          u.state = 'attack';
          u.attackElapsed = 0;
          u.attackHitDealt = false;
          u.targetUnitId = null;
          u.targetBuilding = false;
          u.targetTowerId = laneTower.id;
          u.targetPlayerBuildingId = null;
          u.targetCacheId = null;
          u.targetKeg = false;
        }
      } else if (canHitBuilding) {
        u.facingLeft = goalX < u.x;
        u.anim.isMoving = false;
        if (u.attackCd <= 0) {
          u.state = 'attack';
          u.attackElapsed = 0;
          u.attackHitDealt = false;
          u.targetUnitId = null;
          u.targetBuilding = true;
          u.targetTowerId = null;
          u.targetPlayerBuildingId = null;
          u.targetCacheId = null;
          u.targetKeg = false;
        }
      } else {
        const moveTarget = this.getBridgeSteeredTarget(
          u.x,
          u.y,
          goalX,
          goalY,
          u.lane,
          u.ignoresRiver
        );
        this.moveUnitToward(u, moveTarget.x, moveTarget.y, dt, frenzySpeedBonus);
      }
    }
  }

  private findBestTargetUnit(u: BattleUnit): BattleUnit | null {
    const detectRange = Math.max(u.sightRange, u.attackRange);
    if (u.retargetCd > 0 && u.targetUnitId !== null) {
      const cached = this.getUnitById(u.targetUnitId);
      if (cached && cached.team !== u.team && cached.hp > 0) {
        const maxR = detectRange + cached.radius;
        const dx = cached.x - u.x;
        const dy = cached.y - u.y;
        if (Math.abs(dx) <= maxR && Math.abs(dy) <= maxR && dx * dx + dy * dy <= maxR * maxR) {
          return cached;
        }
      }
    }

    u.retargetCd = 0.12 + Math.random() * 0.04;
    this.syncUnitCachesIfDirty();
    const candidates = u.team === 'player' ? this.enemyUnits : this.playerUnits;
    let best: BattleUnit | null = null;
    let bestScore = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const other = candidates[i];
      if (other.hp <= 0) continue;
      const maxR = detectRange + other.radius;
      const dx = other.x - u.x;
      if (dx > maxR || dx < -maxR) continue;
      const dy = other.y - u.y;
      if (dy > maxR || dy < -maxR) continue;
      const dSq = dx * dx + dy * dy;
      if (dSq > maxR * maxR) continue;
      const d = Math.sqrt(dSq);
      // Prefer targets in same lane / same side of river slightly
      const lanePenalty = other.lane === u.lane ? 0 : 48;
      const score = d + lanePenalty;
      if (score < bestScore) {
        bestScore = score;
        best = other;
      }
    }
    return best;
  }

  private segmentIntersectsKeep(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    pad = 4
  ): boolean {
    const minX = KEEP_FOOTPRINT.minX - pad;
    const maxX = KEEP_FOOTPRINT.maxX + pad;
    const minY = KEEP_FOOTPRINT.minY - pad;
    const maxY = KEEP_FOOTPRINT.maxY + pad;

    let t0 = 0;
    let t1 = 1;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const p = [-dx, dx, -dy, dy];
    const q = [x1 - minX, maxX - x1, y1 - minY, maxY - y1];
    for (let i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < 1e-6) {
        if (q[i] < 0) return false;
      } else {
        const t = q[i] / p[i];
        if (p[i] < 0) {
          if (t > t1) return false;
          if (t > t0) t0 = t;
        } else {
          if (t < t0) return false;
          if (t < t1) t1 = t;
        }
      }
    }
    return t0 <= t1;
  }

  private steerAroundKeep(
    x: number,
    y: number,
    tx: number,
    ty: number,
    lane: 0 | 1
  ): { x: number; y: number } {
    if (isInsideKeepFootprint(tx, ty, 0)) {
      return { x: tx, y: ty };
    }
    if (!this.segmentIntersectsKeep(x, y, tx, ty, 4)) {
      return { x: tx, y: ty };
    }

    const leftX = KEEP_FOOTPRINT.minX - 20;
    const rightX = KEEP_FOOTPRINT.maxX + 20;
    const topY = KEEP_FOOTPRINT.minY - 18;
    const botY = KEEP_FOOTPRINT.maxY + 18;

    // Case 1: Unit is inside the Keep's X-band — clear horizontally without flipping sides later
    if (x > KEEP_FOOTPRINT.minX - 10 && x < KEEP_FOOTPRINT.maxX + 10) {
      let sideX: number;
      if (
        ty >= KEEP_FOOTPRINT.minY - 10 &&
        ty <= KEEP_FOOTPRINT.maxY + 10 &&
        (tx < KEEP_FOOTPRINT.minX || tx > KEEP_FOOTPRINT.maxX)
      ) {
        sideX = tx < KEEP_X ? leftX : rightX;
      } else {
        const leftCost = Math.abs(x - leftX) + Math.abs(tx - leftX);
        const rightCost = Math.abs(x - rightX) + Math.abs(tx - rightX);
        sideX =
          Math.abs(leftCost - rightCost) < 8
            ? lane === 0
              ? leftX
              : rightX
            : leftCost < rightCost
            ? leftX
            : rightX;
      }
      if (y >= KEEP_FOOTPRINT.maxY - 4) {
        return { x: sideX, y: Math.max(botY, Math.min(DEPLOY_MAX_Y, y)) };
      }
      if (y <= KEEP_FOOTPRINT.minY + 4) {
        return { x: sideX, y: Math.min(topY, y) };
      }
      return { x: sideX, y };
    }

    // Case 2: Unit is outside the Keep's X-band — keep it on its current side while clearing vertically
    const curSideX = x < KEEP_X ? leftX : rightX;
    if (y > KEEP_FOOTPRINT.minY - 4 && ty < KEEP_FOOTPRINT.minY - 4) {
      return { x: curSideX, y: topY };
    }
    if (y < KEEP_FOOTPRINT.maxY + 4 && ty > KEEP_FOOTPRINT.maxY + 4) {
      return { x: curSideX, y: botY };
    }

    // Same-band horizontal wrap (unit on one side of Keep, target on the opposite side)
    const useTop =
      Math.abs(y - topY) + Math.abs(ty - topY) <= Math.abs(y - botY) + Math.abs(ty - botY);
    const cornerY = useTop ? topY : botY;
    if (y > topY + 6 && y < botY - 6) {
      return { x: curSideX, y: cornerY };
    }
    const farX = tx < KEEP_X ? leftX : rightX;
    return { x: farX, y: cornerY };
  }

  private getBridgeSteeredTarget(
    x: number,
    y: number,
    tx: number,
    ty: number,
    lane: 0 | 1,
    ignoresRiver = false
  ): { x: number; y: number } {
    const lockedLane = this.currentWave?.lockedLane ?? null;
    const effectiveLane: 0 | 1 =
      lockedLane !== null ? (lockedLane === 0 ? 1 : 0) : lane;
    let targetX = tx;
    let targetY = ty;
    if (!ignoresRiver) {
      const uAbove = y < RIVER_CENTER_Y;
      const tAbove = ty < RIVER_CENTER_Y;
      if (uAbove !== tAbove) {
        const bridgeX = this.getLaneX(effectiveLane, RIVER_CENTER_Y);
        const halfW = this.getBridgeHalfW(effectiveLane);
        if (Math.abs(x - bridgeX) > halfW * 0.55) {
          targetX = bridgeX;
          targetY = uAbove ? RIVER_TOP - 8 : RIVER_BOTTOM + 8;
        } else {
          targetX = bridgeX;
          targetY = tAbove ? RIVER_TOP - 16 : RIVER_BOTTOM + 16;
        }
      } else if (lockedLane !== null) {
        const closedBridgeX = this.getLaneX(lockedLane, RIVER_CENTER_Y);
        const closedHalfW = this.getBridgeHalfW(lockedLane);
        if (
          Math.abs(x - closedBridgeX) <= closedHalfW + 24 &&
          y > RIVER_TOP - 40 &&
          y < RIVER_BOTTOM + 40
        ) {
          targetX = this.getLaneX(effectiveLane, y);
          targetY = y < RIVER_CENTER_Y ? RIVER_TOP - 18 : RIVER_BOTTOM + 18;
        }
      }
    }
    return this.steerAroundKeep(x, y, targetX, targetY, effectiveLane);
  }

  private moveUnitToward(
    u: BattleUnit,
    tx: number,
    ty: number,
    dt: number,
    frenzySpeedBonus: number
  ): void {
    const dx = tx - u.x;
    const dy = ty - u.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) {
      u.anim.isMoving = false;
      return;
    }
    const slowMult = 1 - u.slowFactor;
    const laneHaste = this.getLaneBuff(u.lane) === 'haste' ? 1.2 : 1.0;
    let mechanicSpeedMult = 1.0;
    if (
      this.expeditionId === 'elven_greatwood' &&
      this.gladeActiveTimer > 0 &&
      (u.team === 'player' || this.gladeMode === 'both')
    ) {
      const gx = this.getLaneX(this.gladeLane, 760);
      const gdx = u.x - gx;
      const gdy = u.y - 760;
      if (gdx * gdx + gdy * gdy <= 86 * 86) {
        mechanicSpeedMult = 1.18;
      }
    } else if (this.expeditionId === 'orc_war_marsh' && !u.ignoresRiver) {
      const m0x = this.getLaneX(0, 670);
      const m1x = this.getLaneX(1, 670);
      const mdy = u.y - 670;
      if (mdy * mdy <= 68 * 68) {
        const d0x = u.x - m0x;
        const d1x = u.x - m1x;
        if (d0x * d0x + mdy * mdy <= 68 * 68 || d1x * d1x + mdy * mdy <= 68 * 68) {
          mechanicSpeedMult = this.getWaveAct().actNumber >= 3 ? 0.72 : 0.78;
        }
      }
    } else if (
      this.expeditionId === 'wizard_ember_spire' &&
      this.leylineSurgeTimer > 0 &&
      this.leylineLane === 0 &&
      (u.team === 'player' || this.leylineMode === 'both')
    ) {
      const lx = this.getLaneX(0, 740);
      const ldx = u.x - lx;
      const ldy = u.y - 740;
      if (ldx * ldx + ldy * ldy <= 74 * 74) {
        mechanicSpeedMult = 1.35;
      }
    }

    const rampagePerStack =
      u.team === 'player'
        ? getRampageSpeedPerStack(this.getSynergyTier('orcs'), u.faction === 'orcs')
        : 0;
    const hornLv = this.getRelicLevel('relic_sunforged_horn');
    const hornSpeedMult =
      u.team === 'player' && hornLv > 0 && this.waveElapsed <= 5.0
        ? [1, 1.12, 1.2, 1.3][Math.min(3, hornLv)]
        : 1;
    const drumLv = this.getRelicLevel('relic_iron_war_drum');
    const drumHasteMult =
      u.team === 'player' && (u.drumHasteTimer ?? 0) > 0 && drumLv > 0
        ? [1, 1.18, 1.28, 1.4][Math.min(3, drumLv)]
        : 1;
    const teamSpeed =
      u.team === 'player'
        ? frenzySpeedBonus *
          laneHaste *
          mechanicSpeedMult *
          hornSpeedMult *
          drumHasteMult *
          (u.hasteTimer > 0 || this.hornHasteTimer > 0 ? 1.3 : 1) *
          (u.flareHasteTimer > 0 ? 1.18 : 1) *
          (u.blitzSurgeTimer > 0 ? 1.2 : 1) *
          (u.oracleHasteTimer > 0 ? 1.15 : 1) *
          (1 + u.rampageStacks * rampagePerStack)
        : laneHaste * mechanicSpeedMult;
    const gallopSpeedMult =
      u.isMounted && u.chargeReady
        ? 1 + MOUNTED_GALLOP_MAX_BONUS * Math.min(1, u.chargeDistPx / CHARGE_FULL_DIST_PX)
        : 1;
    const step = Math.min(dist, u.speed * slowMult * teamSpeed * gallopSpeedMult * dt);
    u.x += (dx / dist) * step;
    u.y += (dy / dist) * step;
    if (u.isCharger && u.chargeReady && step > 0.1) {
      u.chargeDistPx = Math.min(CHARGE_FULL_DIST_PX, u.chargeDistPx + step);
      const chargeRatio = u.chargeDistPx / CHARGE_FULL_DIST_PX;
      if (step > 0.5 && this.vfxRand() < dt * (8 + chargeRatio * 14)) {
        this.spawnDustBurst(u.x, u.y + 6, 1, chargeRatio >= 0.45 ? '#ffe082' : '#e6dcc8');
      }
    }
    if (Math.abs(dx) > 1.5) u.facingLeft = dx < 0;
    const animCfg = u.isBoss ? BOSS_WALK_ANIM : u.team === 'player' ? SOLDIER_WALK_ANIM : ENEMY_WALK_ANIM;
    advanceWalkState(u.anim, step, animCfg, dt);
  }

  private executeUnitAttack(u: BattleUnit): void {
    this.syncUnitCachesIfDirty();
    const sfx = getUnitAttackSound(u);
    const solarDmgMult = u.team === 'player' && u.solarDmgBuffTimer > 0 ? 1.2 : 1;
    const rampageDmgMult =
      u.team === 'player' && u.rampageStacks > 0
        ? 1 +
          u.rampageStacks *
            getRampageDmgPerStack(this.getSynergyTier('orcs'), u.faction === 'orcs')
        : 1;
    const pyreTier = this.getSynergyTier('pyre');
    const spellfireNonWizMult =
      u.team === 'player' &&
      u.faction !== 'pyre' &&
      this.spellfireNonWizBuffTimer > 0 &&
      pyreTier >= 4
        ? pyreTier >= 6
          ? 1.22
          : 1.12
        : 1;
    const strikerSiegeMult =
      u.team === 'player' &&
      u.cardId &&
      CARD_DEFS[u.cardId]?.primaryRole === 'striker' &&
      this.isArchetypeActive('striker')
        ? 1.25
        : 1;
    const enemySiegeCurseMult =
      u.team === 'enemy' &&
      (u.isSapper || u.unitKind === 'sapper' || u.targetGateOnly) &&
      this.hasCurse('curse_siege_pressure')
        ? 1.4
        : 1;
    const oppUnits = u.team === 'player' ? this.enemyUnits : this.playerUnits;
    // Healer orb cast (Royal Cleric) — only fire heal orbs at living friendly allies
    if (u.isHealer && u.team === 'player') {
      const ally = u.targetUnitId ? this.getUnitById(u.targetUnitId) : undefined;
      if (ally && ally.team === u.team && ally.hp > 0) {
        soundEngine.playUnitAttack('heal_orb', true);
        const dist = Math.hypot(ally.x - u.x, ally.y - u.y);
        this.projectiles.push({
          team: 'player',
          x: u.x,
          y: u.y - 22,
          startX: u.x,
          startY: u.y - 22,
          targetX: ally.x,
          targetY: ally.y - 14,
          targetUnitId: ally.id,
          attackerId: u.id,
          isHeal: true,
          kind: 'arcane',
          style: 'heal_orb',
          damageType: 'arcane',
          progress: 0,
          duration: Math.max(0.14, dist / 520),
          damage: u.damage,
          slowFactor: 0,
          slowDuration: 0,
          splashRadius: 0,
        });
        return;
      }
      const hasHostileTarget =
        (ally && ally.team !== u.team && ally.hp > 0) ||
        u.targetTowerId !== null ||
        u.targetCacheId !== null ||
        u.targetPlayerBuildingId !== null ||
        u.targetBuilding ||
        Boolean(u.targetKeg);
      if (!hasHostileTarget) {
        return;
      }
    }

    // Sapper suicidal detonation!
    if (u.isSapper) {
      let sapperTower: EnemyGuardTower | null = null;
      if (u.targetTowerId !== null) {
        sapperTower = this.enemyTowers.find((et) => et.id === u.targetTowerId && et.hp > 0) ?? null;
        if (!sapperTower) {
          u.targetTowerId = null;
          return;
        }
      }
      let sapperKeg = false;
      if (u.targetKeg) {
        if (!this.volatileKeg || this.volatileKeg.exploded || this.volatileKeg.hp <= 0) {
          u.targetKeg = false;
          return;
        }
        sapperKeg = true;
      }
      let sapperCache: LaneCache | null = null;
      if (u.targetCacheId !== null) {
        sapperCache = this.caches.find((c) => c.id === u.targetCacheId && c.hp > 0) ?? null;
        if (!sapperCache) {
          u.targetCacheId = null;
          return;
        }
      }
      let sapperPlayerBldg: DeployedBuilding | null = null;
      if (u.targetPlayerBuildingId !== null) {
        sapperPlayerBldg =
          this.buildings.find((b) => b.id === u.targetPlayerBuildingId && b.hp > 0) ?? null;
        if (!sapperPlayerBldg) {
          u.targetPlayerBuildingId = null;
          return;
        }
      }
      soundEngine.playBombardImpact();
      this.spawnRing(u.x, u.y, u.splashRadius, '#ff9f43', 5);
      this.spawnStarburst(u.x, u.y, u.splashRadius * 0.85, '#ffe694', 10);
      this.triggerShake(0.14, 4.5);

      const sapperDmg = Math.round(u.damage * solarDmgMult);
      const sapperStructDmg = Math.round(
        u.damage * solarDmgMult * rampageDmgMult * spellfireNonWizMult
      );
      if (sapperTower) {
        this.damageEnemyTower(sapperTower, Math.round(sapperStructDmg * u.gateDmgMult * strikerSiegeMult), 'explosive');
      } else if (sapperKeg) {
        this.damageVolatileKeg(Math.round(sapperStructDmg * u.gateDmgMult), 'explosive');
      } else if (sapperCache) {
        sapperCache.hp -= sapperStructDmg;
        sapperCache.hitFlash = 0.14;
        soundEngine.playCombatHit('explosive', 'wood', { heavy: true });
      } else if (sapperPlayerBldg) {
        sapperPlayerBldg.hp -= Math.round(sapperDmg * enemySiegeCurseMult);
        sapperPlayerBldg.hitFlash = 0.14;
        soundEngine.playCombatHit('explosive', 'wood', { heavy: true, isAllyTarget: true });
      } else if (u.targetBuilding) {
        if (u.team === 'player') {
          this.damageGate(Math.round(sapperStructDmg * u.gateDmgMult * strikerSiegeMult), 'explosive');
        } else {
          this.damageKeep(Math.round(sapperDmg * enemySiegeCurseMult), 'explosive');
        }
      }
      for (let i = 0; i < oppUnits.length; i++) {
        const other = oppUnits[i];
        if (other.hp <= 0) continue;
        if (Math.hypot(other.x - u.x, other.y - u.y) <= u.splashRadius + other.radius) {
          const dx = other.x - u.x;
          const dy = other.y - u.y;
          const d = Math.max(1, Math.hypot(dx, dy));
          this.damageUnit(other, sapperDmg, (dx / d) * u.knockbackForce, (dy / d) * u.knockbackForce, u, false, 'explosive');
        }
      }

      // Splitting Sappers Heroic Perk!
      if (u.team === 'player') {
        const splitLv = this.getPerkLevel('splitting_sappers');
        if (splitLv > 0) {
          const gobStats = getCardStatsAtLevel('goblin_swarm', this.save.cardLevels.goblin_swarm ?? 1);
          const customStats = { ...gobStats, spawnCount: splitLv };
          this.spawnPlayerCardUnits('goblin_swarm', u.lane, u.x, u.y + 18, customStats, true);
          this.spawnFloatingText(u.x, u.y - 30, `+${splitLv} GOBLINS!`, '#88f080');
        }
      }

      u.hp = 0;
      return;
    }

    if (u.isRanged) {
      let rangedTower: EnemyGuardTower | null = null;
      if (u.targetTowerId !== null) {
        rangedTower = this.enemyTowers.find((et) => et.id === u.targetTowerId && et.hp > 0) ?? null;
        if (!rangedTower) {
          u.targetTowerId = null;
          return;
        }
      }
      let rangedKeg: VolatileKeg | null = null;
      if (u.targetKeg) {
        rangedKeg =
          this.volatileKeg && !this.volatileKeg.exploded && this.volatileKeg.hp > 0
            ? this.volatileKeg
            : null;
        if (!rangedKeg) {
          u.targetKeg = false;
          return;
        }
      }
      let rangedCache: LaneCache | null = null;
      if (u.targetCacheId !== null) {
        rangedCache = this.caches.find((c) => c.id === u.targetCacheId && c.hp > 0) ?? null;
        if (!rangedCache) {
          u.targetCacheId = null;
          return;
        }
      }
      let rangedPlayerBldg: DeployedBuilding | null = null;
      if (u.targetPlayerBuildingId !== null) {
        rangedPlayerBldg =
          this.buildings.find((b) => b.id === u.targetPlayerBuildingId && b.hp > 0) ?? null;
        if (!rangedPlayerBldg) {
          u.targetPlayerBuildingId = null;
          return;
        }
      }
      const target = u.targetUnitId ? this.getUnitById(u.targetUnitId) : undefined;
      if (
        !rangedTower &&
        !rangedKeg &&
        !rangedCache &&
        !rangedPlayerBldg &&
        !u.targetBuilding &&
        (!target || target.hp <= 0)
      ) {
        return;
      }
      soundEngine.playUnitAttack(u.isHealer ? 'arcane' : sfx.attack, u.team === 'player');
      u.attackCounter++;
      const tx = rangedTower
        ? rangedTower.x
        : rangedKeg
        ? rangedKeg.x
        : rangedCache
        ? rangedCache.x
        : rangedPlayerBldg
        ? rangedPlayerBldg.x
        : target
        ? target.x
        : u.team === 'player'
        ? this.getLaneX(u.lane, ENEMY_GATE_Y)
        : KEEP_X;
      const ty = rangedTower
        ? rangedTower.y
        : rangedKeg
        ? rangedKeg.y - 12
        : rangedCache
        ? rangedCache.y - 12
        : rangedPlayerBldg
        ? rangedPlayerBldg.y - 16
        : target
        ? target.y
        : u.team === 'player'
        ? ENEMY_GATE_Y
        : KEEP_Y - 35;
      const dist = Math.hypot(tx - u.x, ty - u.y);
      const empoweredWizard = u.team === 'player' && u.faction === 'pyre' && u.arcaneCharges >= 3;
      if (empoweredWizard) u.arcaneCharges = 0;

      const projStyle: ProjectileStyle = u.biomeProjectileStyle
        ? u.biomeProjectileStyle
        : u.cardId === 'orc_bombardier'
        ? 'boulder'
        : u.cardId === 'spartan_oracle'
        ? 'sunbolt'
        : u.cardId === 'wiz_arcanist'
        ? 'arcane_bolt'
        : u.cardId === 'elf_shadow_archer' ||
          (u.isAwakened && u.cardId === 'elf_archer')
        ? 'emerald_arrow'
        : u.cardId === 'human_arbalest'
        ? 'piercing_bolt'
        : u.isHealer
        ? 'arcane_bolt'
        : u.isPiercing
        ? 'piercing_bolt'
        : (u.team === 'player' && u.faction === 'pyre') || empoweredWizard
        ? empoweredWizard || u.splashRadius > 0
          ? 'ember_bolt'
          : 'arcane_bolt'
        : u.team === 'player'
        ? 'arrow'
        : 'enemy_bolt';

      const baseShotDmg = Math.round(u.damage * (empoweredWizard ? 1.8 : 1) * solarDmgMult);
      const hasNonUnitTarget = Boolean(
        rangedTower || rangedKeg || rangedCache || rangedPlayerBldg
      );
      const isPlayerGateShot = Boolean(
        !hasNonUnitTarget && !target && u.targetBuilding && u.team === 'player'
      );
      const applyRangedRampageToStruct = Boolean(
        rangedTower ||
          rangedKeg ||
          rangedCache ||
          isPlayerGateShot
      );
      const gateSiegeMult =
        u.team === 'player' && (rangedTower || isPlayerGateShot) ? u.gateDmgMult : 1;
      const shotDmg = applyRangedRampageToStruct
        ? Math.round(baseShotDmg * gateSiegeMult * rampageDmgMult * spellfireNonWizMult)
        : baseShotDmg;
      const projDmgType: DamageSoundType =
        empoweredWizard || projStyle === 'ember_bolt' ? 'fire' : sfx.damage;
      const cardLv = u.cardId ? this.save.cardLevels[u.cardId] ?? 1 : 1;
      const isStarleafB = Boolean(
        u.isAwakened && u.cardId === 'elf_archer' && u.ascendedAspect === 'B'
      );
      const isArchmageA = Boolean(
        u.isAwakened && u.cardId === 'wiz_pyro' && u.ascendedAspect === 'A'
      );
      const fireBolt = (offsetX = 0) => {
        const burnDps =
          u.projectileBurnDpsPct && u.projectileBurnDpsPct > 0
            ? Math.round(shotDmg * u.projectileBurnDpsPct)
            : undefined;
        this.projectiles.push({
          team: u.team,
          x: u.x,
          y: u.y - 20,
          startX: u.x,
          startY: u.y - 20,
          targetX: tx + offsetX,
          targetY: ty,
          targetUnitId: hasNonUnitTarget ? undefined : target?.id,
          targetBuilding: hasNonUnitTarget
            ? undefined
            : u.targetBuilding
            ? u.team === 'player'
              ? 'gate'
              : 'keep'
            : undefined,
          targetTowerId: rangedTower?.id,
          targetKeg: rangedKeg ? true : undefined,
          targetCacheId: rangedCache?.id,
          targetPlayerBuildingId: rangedPlayerBldg?.id,
          attackerId: u.id,
          mutationIgnite: u.mutationIgnite,
          attackerCardId: u.cardId,
          attackerFaction: u.faction,
          isPiercing: u.isPiercing || isStarleafB,
          pierceMult: isStarleafB ? 0.7 : undefined,
          pierceCap: isStarleafB ? 2 : undefined,
          isEmpoweredPyro: empoweredWizard && u.cardId === 'wiz_pyro' ? true : undefined,
          kind:
            projStyle === 'ember_bolt' ||
            projStyle === 'arcane_bolt' ||
            (u.team === 'player' && u.faction === 'pyre') ||
            empoweredWizard
              ? 'arcane'
              : u.team === 'player'
              ? 'arrow'
              : 'enemy_bolt',
          style: projStyle,
          damageType: projDmgType,
          progress: 0,
          duration: Math.max(0.14, dist / 600),
          damage: shotDmg,
          slowFactor: u.cardId === 'elf_shadow_archer' ? 0.25 : 0,
          slowDuration: u.cardId === 'elf_shadow_archer' ? 2.0 : 0,
          splashRadius: empoweredWizard ? 85 : u.splashRadius,
          knockbackY:
            u.cardId === 'human_arbalest' && !hasNonUnitTarget && target
              ? -Math.round(u.knockbackForce * 0.55)
              : 0,
          knockbackForce:
            u.cardId === 'human_arbalest' || u.cardId === 'orc_bombardier'
              ? u.knockbackForce
              : undefined,
          bonusMarks:
            (u.cardId === 'elf_shadow_archer' && cardLv >= 3 ? 1 : 0) +
            (isStarleafB ? 1 : 0),
          chainCount:
            u.cardId === 'wiz_arcanist'
              ? cardLv >= 3
                ? 2
                : 1
              : isArchmageA
              ? 2
              : undefined,
          chainDmgMult:
            u.cardId === 'wiz_arcanist'
              ? cardLv >= 5
                ? 0.61
                : 0.5
              : isArchmageA
              ? 0.5
              : undefined,
          bonusVsBurnMult: u.cardId === 'wiz_arcanist' ? 1.2 : undefined,
          appliesShatter: u.cardId === 'spartan_oracle' ? true : undefined,
          gateDmgMult: u.cardId === 'orc_bombardier' ? u.gateDmgMult : undefined,
          burnDps,
          burnDuration: burnDps ? u.projectileBurnDuration : undefined,
        });
      };
      fireBolt(0);

      // Awakened Starleaf Ranger Aspect A (Twin-Shot Volley): +1 bonus arrow at 55% DMG
      if (
        u.team === 'player' &&
        u.isAwakened &&
        u.cardId === 'elf_archer' &&
        u.ascendedAspect === 'A'
      ) {
        let alt: BattleUnit | null = null;
        let altDist = u.attackRange + 40;
        for (let i = 0; i < oppUnits.length; i++) {
          const foe = oppUnits[i];
          if (foe.hp <= 0 || foe.id === target?.id) continue;
          const fd = Math.hypot(foe.x - u.x, foe.y - u.y);
          if (fd <= altDist) {
            altDist = fd;
            alt = foe;
          }
        }
        const bonusTarget = alt ?? target;
        const bx = bonusTarget ? bonusTarget.x : tx + 8;
        const by = bonusTarget ? bonusTarget.y : ty;
        const bDist = Math.hypot(bx - u.x, by - u.y);
        this.projectiles.push({
          team: u.team,
          x: u.x,
          y: u.y - 20,
          startX: u.x,
          startY: u.y - 20,
          targetX: bx,
          targetY: by,
          targetUnitId: bonusTarget?.id,
          targetBuilding:
            !bonusTarget && !hasNonUnitTarget && u.targetBuilding ? 'gate' : undefined,
          targetTowerId: !bonusTarget ? rangedTower?.id : undefined,
          targetKeg: !bonusTarget && rangedKeg ? true : undefined,
          targetCacheId: !bonusTarget ? rangedCache?.id : undefined,
          attackerId: u.id,
          mutationIgnite: u.mutationIgnite,
          attackerCardId: u.cardId,
          attackerFaction: u.faction,
          kind: 'arrow',
          style: 'emerald_arrow',
          damageType: 'pierce',
          progress: 0,
          duration: Math.max(0.14, bDist / 600),
          damage: Math.round(shotDmg * 0.55),
          slowFactor: 0,
          slowDuration: 0,
          splashRadius: 0,
        });
      }

      if (u.team === 'player' && u.cardId === 'spartan_oracle' && cardLv >= 3) {
        this.spawnRing(u.x, u.y - 10, 145, '#ffd54f', 2.5);
        for (let i = 0; i < this.playerUnits.length; i++) {
          const ally = this.playerUnits[i];
          if (ally.hp <= 0) continue;
          if (Math.hypot(ally.x - u.x, ally.y - u.y) <= 145) {
            ally.oracleHasteTimer = Math.max(ally.oracleHasteTimer, 2.0);
          }
        }
      }

      // Twin Bolts Epic perk
      if (u.team === 'player' && u.cardId === 'crossbow') {
        const twinLv = this.getPerkLevel('twin_bolts');
        const chance = [0, 0.25, 0.45, 0.65, 0.85, 1][Math.min(5, twinLv)];
        if (Math.random() < chance) {
          fireBolt((Math.random() - 0.5) * 14);
        }
      }
      if (
        u.team === 'player' &&
        u.faction === 'orcs' &&
        u.rampageStacks >= 3 &&
        u.attackCounter % 3 === 0 &&
        this.getPerkLevel('asc_orc_unstoppable_stampede') > 0
      ) {
        const stompDmg = Math.round(u.damage * 0.55);
        this.spawnRing(u.x, u.y, 72, '#ff9842', 4);
        this.spawnDustBurst(u.x, u.y + 6, 6, '#d7ccc8');
        for (let i = 0; i < oppUnits.length; i++) {
          const foe = oppUnits[i];
          if (foe.hp <= 0) continue;
          const sdx = foe.x - u.x;
          const sdy = foe.y - u.y;
          const sdist = Math.hypot(sdx, sdy);
          if (sdist <= 72 + foe.radius) {
            this.applyMitigatedProcDamage(foe, stompDmg, { applyShatter: true });
            const inv = 1 / Math.max(1, sdist);
            foe.kbVx += sdx * inv * 85;
            foe.kbVy += sdy * inv * 85 - 45;
          }
        }
      }
      return;
    }

    // Melee Attack
    const lanceLv =
      u.team === 'player' && u.firstHitBonusReady
        ? this.getPerkLevel('human_lance_impact')
        : 0;
    const lanceDmgMult = lanceLv > 0 ? 1 + 0.22 * lanceLv : 1;

    const heavyImpactLv = u.team === 'player' ? this.getPerkLevel('heavy_impact') : 0;
    const orcCapstoneCleave =
      u.team === 'player' &&
      u.faction === 'orcs' &&
      this.getSynergyTier('orcs') >= 6 &&
      u.rampageStacks >= 3;
    const extraSplash =
      heavyImpactLv > 0
        ? Math.max(u.splashRadius, 62)
        : orcCapstoneCleave
        ? Math.max(u.splashRadius, 56)
        : u.splashRadius;
    const splashPct =
      heavyImpactLv > 0
        ? [0, 0.15, 0.25, 0.35, 0.45, 0.55][Math.min(5, heavyImpactLv)]
        : orcCapstoneCleave
        ? 0.45
        : 0;
    const kbBoost = heavyImpactLv > 0 ? 1.45 : 1;
    const isPaladinA = Boolean(
      u.isAwakened && u.cardId === 'sun_knight' && u.ascendedAspect === 'A'
    );
    const isPaladinB = Boolean(
      u.isAwakened && u.cardId === 'sun_knight' && u.ascendedAspect === 'B'
    );

    const consumeCharge = (
      hitX: number,
      hitY: number
    ): { isChargeHit: boolean; chargeRatio: number; chargeDmgMult: number; chargeKbMult: number } => {
      const isChargeHit = u.chargeReady;
      const chargeRatio = isChargeHit ? Math.min(1, u.chargeDistPx / CHARGE_FULL_DIST_PX) : 0;
      const chargeDmgMult = isChargeHit ? 1 + chargeRatio : 1;
      const chargeKbMult = isChargeHit ? 1 + 0.6 * chargeRatio : 1;
      if (isChargeHit) {
        u.chargeReady = false;
        u.chargeDistPx = 0;
        if (chargeRatio >= 0.25) {
          this.spawnRing(hitX, hitY, 44 + Math.round(chargeRatio * 18), '#ffe082', 3.5);
          this.spawnFloatingText(
            hitX,
            hitY - 34,
            chargeRatio >= 0.85 ? 'FULL CHARGE!' : 'CHARGE!',
            '#fde047'
          );
          this.spawnDustBurst(u.x, u.y + 6, 8, '#ffe082');
        } else {
          this.spawnDustBurst(u.x, u.y + 6, 4, '#ffe082');
        }
      }
      return { isChargeHit, chargeRatio, chargeDmgMult, chargeKbMult };
    };

    if (u.targetTowerId !== null) {
      const tower = this.enemyTowers.find((et) => et.id === u.targetTowerId && et.hp > 0);
      if (tower) {
        soundEngine.playUnitAttack(sfx.attack, u.team === 'player');
        if (u.isBoss || u.cardId === 'elf_treant' || u.cardId === 'wiz_golem') {
          this.triggerShake(0.12, 4);
        }
        u.attackCounter++;
        const { isChargeHit, chargeDmgMult, chargeKbMult } = consumeCharge(tower.x, tower.y);
        const isBlitzFirstHit = u.blitzFirstHitReady;
        if (isBlitzFirstHit) u.blitzFirstHitReady = false;
        u.firstHitBonusReady = false;
        const dmg = Math.round(
          u.damage *
            chargeDmgMult *
            (isBlitzFirstHit ? 1.25 : 1) *
            solarDmgMult *
            lanceDmgMult *
            u.gateDmgMult *
            strikerSiegeMult *
            rampageDmgMult *
            spellfireNonWizMult
        );
        this.damageEnemyTower(tower, dmg, sfx.damage);
        if (isBlitzFirstHit) {
          this.spawnRing(tower.x, tower.y, 48, '#f87171', 3.5);
        }
        this.spawnStarburst(tower.x, tower.y - 12, u.isBoss || isChargeHit ? 46 : 28, '#fff2ad', 4);
        if (isChargeHit && isPaladinB) this.triggerPaladinAegisBastion(u);
        if (u.isBoss || u.cardId === 'elf_treant' || u.cardId === 'wiz_golem' || u.cardId === 'warlord') {
          this.spawnDustBurst(u.x, u.y + 6, 6, '#d7ccc8');
        }
        if (u.team === 'player' && isChargeHit && (extraSplash > 0 || u.chargeStunDur > 0)) {
          const sRadius = Math.max(extraSplash, 56);
          const sDmg = Math.round(
            u.damage * 0.65 * solarDmgMult * lanceDmgMult * (isPaladinA ? 1.25 : 1)
          );
          for (let i = 0; i < oppUnits.length; i++) {
            const other = oppUnits[i];
            if (other.hp <= 0) continue;
            if (Math.hypot(other.x - tower.x, other.y - tower.y) <= sRadius + other.radius) {
              const ox = other.x - tower.x;
              const oy = other.y - tower.y;
              const rawD = Math.hypot(ox, oy);
              const nx = rawD > 0.01 ? ox / rawD : 0;
              const ny = rawD > 0.01 ? oy / rawD : -1;
              const okb =
                (u.knockbackForce * 0.75 * kbBoost * chargeKbMult) / Math.max(0.8, other.mass * 0.55);
              this.damageUnit(other, sDmg, nx * okb, ny * okb, u, false, sfx.damage);
              if (isPaladinA) {
                other.burnTimer = Math.max(other.burnTimer, 2.5);
                other.burnDps = Math.max(other.burnDps, Math.round(u.damage * 0.25));
              }
              if (u.chargeStunDur > 0) {
                other.stunTimer = Math.max(other.stunTimer, u.chargeStunDur);
              }
            }
          }
        }
        this.triggerAwakenedMeleeThirdHit(u, tower.x, tower.y, solarDmgMult, oppUnits);
      } else {
        u.targetTowerId = null;
      }
      return;
    }

    if (u.targetKeg) {
      const keg = this.volatileKeg;
      if (keg && !keg.exploded && keg.hp > 0) {
        soundEngine.playUnitAttack(sfx.attack, u.team === 'player');
        if (u.isBoss || u.cardId === 'elf_treant' || u.cardId === 'wiz_golem') {
          this.triggerShake(0.12, 4);
        }
        const { isChargeHit, chargeDmgMult } = consumeCharge(keg.x, keg.y);
        u.firstHitBonusReady = false;
        const dmg = Math.round(
          u.damage *
            chargeDmgMult *
            solarDmgMult *
            lanceDmgMult *
            rampageDmgMult *
            spellfireNonWizMult
        );
        this.damageVolatileKeg(dmg, sfx.damage);
        this.spawnStarburst(keg.x, keg.y - 12, u.isBoss || isChargeHit ? 46 : 28, '#fff2ad', 4);
        if (isChargeHit && isPaladinB) this.triggerPaladinAegisBastion(u);
      } else {
        u.targetKeg = false;
      }
      return;
    }

    if (u.targetCacheId !== null) {
      const cache = this.caches.find((c) => c.id === u.targetCacheId && c.hp > 0);
      if (cache) {
        soundEngine.playUnitAttack(sfx.attack, u.team === 'player');
        if (u.isBoss || u.cardId === 'elf_treant' || u.cardId === 'wiz_golem') {
          this.triggerShake(0.12, 4);
        }
        const { isChargeHit, chargeDmgMult } = consumeCharge(cache.x, cache.y);
        u.firstHitBonusReady = false;
        const dmg = Math.round(
          u.damage *
            chargeDmgMult *
            solarDmgMult *
            lanceDmgMult *
            rampageDmgMult *
            spellfireNonWizMult
        );
        cache.hp -= dmg;
        cache.hitFlash = 0.14;
        soundEngine.playCombatHit(sfx.damage, 'wood', { heavy: u.isBoss });
        this.spawnStarburst(cache.x, cache.y - 12, u.isBoss || isChargeHit ? 46 : 28, '#fff2ad', 4);
        if (isChargeHit && isPaladinB) this.triggerPaladinAegisBastion(u);
      } else {
        u.targetCacheId = null;
      }
      return;
    }

    if (u.targetPlayerBuildingId !== null) {
      const bd = this.buildings.find((b) => b.id === u.targetPlayerBuildingId && b.hp > 0);
      if (bd) {
        soundEngine.playUnitAttack(sfx.attack, u.team === 'player');
        if (u.isBoss || u.cardId === 'elf_treant' || u.cardId === 'wiz_golem') {
          this.triggerShake(0.12, 4);
        }
        const dmg = Math.round(u.damage * solarDmgMult * lanceDmgMult * enemySiegeCurseMult);
        bd.hp -= dmg;
        bd.hitFlash = 0.14;
        soundEngine.playCombatHit(sfx.damage, 'wood', { heavy: u.isBoss, isAllyTarget: true });
        this.spawnStarburst(bd.x, bd.y - 12, u.isBoss ? 46 : 28, '#ff9c8a', 4);
      } else {
        u.targetPlayerBuildingId = null;
      }
      return;
    }

    if (u.targetBuilding) {
      soundEngine.playUnitAttack(sfx.attack, u.team === 'player');
      if (u.isBoss || u.cardId === 'elf_treant' || u.cardId === 'wiz_golem') {
        this.triggerShake(0.12, 4);
      }
      u.firstHitBonusReady = false;
      if (u.team === 'player') {
        u.attackCounter++;
        const { isChargeHit, chargeDmgMult, chargeKbMult } = consumeCharge(u.x, ENEMY_GATE_PORTAL_Y);
        const isBlitzFirstHit = u.blitzFirstHitReady;
        if (isBlitzFirstHit) u.blitzFirstHitReady = false;
        this.damageGate(
          Math.round(
            u.damage *
              chargeDmgMult *
              (isBlitzFirstHit ? 1.25 : 1) *
              solarDmgMult *
              lanceDmgMult *
              u.gateDmgMult *
              strikerSiegeMult *
              rampageDmgMult *
              spellfireNonWizMult
          ),
          sfx.damage
        );
        if (isBlitzFirstHit) {
          this.spawnRing(u.x, ENEMY_GATE_PORTAL_Y, 48, '#f87171', 3.5);
        }
        this.spawnStarburst(
          u.x,
          ENEMY_GATE_PORTAL_Y,
          u.isBoss || isChargeHit ? 46 : 30,
          '#fff2ad',
          4
        );
        if (isChargeHit && isPaladinB) this.triggerPaladinAegisBastion(u);
        if (u.isBoss || u.cardId === 'elf_treant' || u.cardId === 'wiz_golem' || u.cardId === 'warlord') {
          this.spawnDustBurst(u.x, u.y + 6, 6, '#d7ccc8');
        }
        if (isChargeHit && (extraSplash > 0 || u.chargeStunDur > 0)) {
          const sRadius = Math.max(extraSplash, 56);
          const sDmg = Math.round(
            u.damage * 0.65 * solarDmgMult * lanceDmgMult * (isPaladinA ? 1.25 : 1)
          );
          for (let i = 0; i < oppUnits.length; i++) {
            const other = oppUnits[i];
            if (other.hp <= 0) continue;
            if (
              Math.hypot(other.x - u.x, other.y - ENEMY_GATE_PORTAL_Y) <=
              sRadius + other.radius
            ) {
              const ox = other.x - u.x;
              const oy = other.y - ENEMY_GATE_PORTAL_Y;
              const rawD = Math.hypot(ox, oy);
              const nx = rawD > 0.01 ? ox / rawD : 0;
              const ny = rawD > 0.01 ? oy / rawD : 1;
              const okb =
                (u.knockbackForce * 0.75 * kbBoost * chargeKbMult) / Math.max(0.8, other.mass * 0.55);
              this.damageUnit(other, sDmg, nx * okb, ny * okb, u, false, sfx.damage);
              if (isPaladinA) {
                other.burnTimer = Math.max(other.burnTimer, 2.5);
                other.burnDps = Math.max(other.burnDps, Math.round(u.damage * 0.25));
              }
              if (u.chargeStunDur > 0) {
                other.stunTimer = Math.max(other.stunTimer, u.chargeStunDur);
              }
            }
          }
        }
        this.triggerAwakenedMeleeThirdHit(u, u.x, ENEMY_GATE_PORTAL_Y, solarDmgMult, oppUnits);
      } else {
        this.damageKeep(Math.round(u.damage * enemySiegeCurseMult), sfx.damage);
        this.spawnStarburst(u.x, COMMANDER_Y + 12, u.isBoss ? 48 : 28, '#ff9c8a', 4);
        // Keep melee retaliatory thorns bounce (scaled by Masons' Guild)
        const thornsDmg = 14 + this.save.castleLevels.masons * 10;
        this.damageUnit(u, thornsDmg, 0, -95, undefined, false, 'pierce');
        this.spawnRing(u.x, u.y, 30, '#ffd54f', 2.5);
      }
      return;
    }

    const primary = u.targetUnitId ? this.getUnitById(u.targetUnitId) : undefined;
    if (primary && primary.hp > 0) {
      soundEngine.playUnitAttack(sfx.attack, u.team === 'player');
      if (u.isBoss || u.cardId === 'elf_treant' || u.cardId === 'wiz_golem') {
        this.triggerShake(0.12, 4);
      }
      u.attackCounter++;
      u.firstHitBonusReady = false;
      const empoweredWizard = u.team === 'player' && u.faction === 'pyre' && u.arcaneCharges >= 3;
      if (empoweredWizard) u.arcaneCharges = 0;
      const { isChargeHit, chargeDmgMult, chargeKbMult } = consumeCharge(primary.x, primary.y);
      const isBlitzFirstHit = u.blitzFirstHitReady;
      if (isBlitzFirstHit) u.blitzFirstHitReady = false;
      const dmgMult =
        chargeDmgMult *
        (isBlitzFirstHit ? 1.25 : 1) *
        (empoweredWizard ? 1.8 : 1) *
        solarDmgMult;
      const kbMult = chargeKbMult;

      const dx = primary.x - u.x;
      const dy = primary.y - u.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const kbMag = (u.knockbackForce * kbBoost * kbMult) / Math.max(0.8, primary.mass * 0.55);
      const hitDmgType: DamageSoundType = empoweredWizard ? 'fire' : sfx.damage;
      this.damageUnit(
        primary,
        Math.round(u.damage * dmgMult * lanceDmgMult),
        (dx / d) * kbMag,
        (dy / d) * kbMag + (isBlitzFirstHit ? -110 : 0),
        u,
        empoweredWizard,
        hitDmgType
      );
      if (isBlitzFirstHit) {
        this.spawnRing(primary.x, primary.y, 48, '#f87171', 3.5);
      }
      if (
        u.team === 'player' &&
        !u.isRanged &&
        !u.isSapper &&
        primary.team === 'enemy'
      ) {
        u.meleeHitCounter++;
        if (u.meleeHitCounter % 3 === 0 && this.hasCurse('curse_thorn_brambles')) {
          const thornTotal = Math.max(14, Math.round(u.maxHp * 0.06));
          let thornRem = thornTotal;
          if (u.shieldHp > 0) {
            const absorbed = Math.min(u.shieldHp, thornRem);
            u.shieldHp -= absorbed;
            thornRem -= absorbed;
          }
          if (thornRem > 0) {
            u.hp = Math.max(0, u.hp - thornRem);
          }
          u.hitFlash = 0.12;
          this.spawnFloatingText(u.x, u.y - 34, `-${thornTotal} THORN`, '#f87171');
          if (u.hp <= 0 && !u.defeatedHandled) {
            u.defeatedHandled = true;
            this.onUnitDefeated(u);
          }
        }
      }
      if (isChargeHit && isPaladinA && primary.hp > 0) {
        primary.burnTimer = Math.max(primary.burnTimer, 2.5);
        primary.burnDps = Math.max(primary.burnDps, Math.round(u.damage * 0.25));
      }
      const chargeStun = isChargeHit ? u.chargeStunDur : 0;
      const baseUnitStun = Math.max(u.stunOnHit, chargeStun);
      if (baseUnitStun > 0 || lanceLv > 0) {
        const stunDur = Math.max(baseUnitStun, lanceLv > 0 ? 0.75 : 0);
        primary.stunTimer = Math.max(primary.stunTimer, stunDur);
      }
      this.spawnStarburst(primary.x, primary.y - 16, u.isBoss || empoweredWizard ? 52 : 26, empoweredWizard ? '#ff9842' : '#fff3b8', 4);
      if (isChargeHit && isPaladinB) this.triggerPaladinAegisBastion(u);
      if (u.isBoss || u.cardId === 'elf_treant' || u.cardId === 'wiz_golem' || u.cardId === 'warlord') {
        this.spawnDustBurst(u.x, u.y + 6, 6, '#d7ccc8');
      }

      if (
        u.team === 'player' &&
        u.faction === 'orcs' &&
        u.rampageStacks >= 3 &&
        u.attackCounter % 3 === 0 &&
        this.getPerkLevel('asc_orc_unstoppable_stampede') > 0
      ) {
        const stompDmg = Math.round(u.damage * 0.55);
        this.spawnRing(u.x, u.y, 72, '#ff9842', 4);
        this.spawnDustBurst(u.x, u.y + 6, 6, '#d7ccc8');
        for (let i = 0; i < oppUnits.length; i++) {
          const foe = oppUnits[i];
          if (foe.hp <= 0) continue;
          const sdx = foe.x - u.x;
          const sdy = foe.y - u.y;
          const sdist = Math.hypot(sdx, sdy);
          if (sdist <= 72 + foe.radius) {
            this.applyMitigatedProcDamage(foe, stompDmg, { applyShatter: true });
            const inv = 1 / Math.max(1, sdist);
            foe.kbVx += sdx * inv * 85;
            foe.kbVy += sdy * inv * 85 - 45;
          }
        }
      }

      // Spartan (6) Capstone: piercing spear thrust every 4th linked attack!
      if (u.team === 'player' && u.faction === 'solar' && u.phalanxLinked && this.getSynergyTier('solar') >= 6 && u.attackCounter % 4 === 0) {
        this.spawnRing(primary.x, primary.y - 18, 95, '#ffd54f', 4);
        for (let i = 0; i < this.enemyUnits.length; i++) {
          const other = this.enemyUnits[i];
          if (other.id === primary.id || other.hp <= 0) continue;
          if (other.y < u.y && Math.abs(other.x - u.x) <= 55 && Math.hypot(other.x - u.x, other.y - u.y) <= 135) {
            this.damageUnit(
              other,
              Math.round(u.damage * 0.9 * solarDmgMult * lanceDmgMult),
              0,
              -60,
              u,
              false,
              'pierce'
            );
          }
        }
      }

      if (extraSplash > 0 || empoweredWizard) {
        const sRadius = empoweredWizard ? Math.max(extraSplash, 85) : extraSplash;
        const sDmg = Math.round(
          u.damage *
            solarDmgMult *
            lanceDmgMult *
            (empoweredWizard ? 0.9 : u.splashRadius > 0 ? 0.65 : splashPct) *
            (isPaladinA ? 1.25 : 1)
        );
        for (let i = 0; i < oppUnits.length; i++) {
          const other = oppUnits[i];
          if (other.id === primary.id || other.hp <= 0) continue;
          if (Math.hypot(other.x - primary.x, other.y - primary.y) <= sRadius) {
            const ox = other.x - u.x;
            const oy = other.y - u.y;
            const od = Math.max(1, Math.hypot(ox, oy));
            const okb = (u.knockbackForce * 0.75 * kbBoost) / Math.max(0.8, other.mass * 0.55);
            this.damageUnit(other, sDmg, (ox / od) * okb, (oy / od) * okb, u, empoweredWizard, hitDmgType);
            if (isChargeHit && isPaladinA && other.hp > 0) {
              other.burnTimer = Math.max(other.burnTimer, 2.5);
              other.burnDps = Math.max(other.burnDps, Math.round(u.damage * 0.25));
            }
          }
        }
      }

      this.triggerAwakenedMeleeThirdHit(u, primary.x, primary.y, solarDmgMult, oppUnits);

      if (empoweredWizard && this.getSynergyTier('pyre') >= 4) {
        this.bannerZones.push({
          x: primary.x,
          y: primary.y,
          radius: 75,
          life: 3.0,
          maxLife: 3.0,
          pulseTimer: 0.4,
          kind: 'ember',
          dps: Math.round(u.damage * 0.35 * solarDmgMult),
        });
      }
    }
  }

  private triggerPaladinAegisBastion(u: BattleUnit): void {
    this.spawnRing(u.x, u.y - 8, 110, '#ffe082', 3.5);
    for (let i = 0; i < this.playerUnits.length; i++) {
      const ally = this.playerUnits[i];
      if (ally.hp <= 0) continue;
      if (Math.hypot(ally.x - u.x, ally.y - u.y) <= 110) {
        this.grantAlliedShield(ally, ally.maxHp * 0.12);
      }
    }
    this.spawnFloatingText(u.x, u.y - 44, 'AEGIS BASTION!', '#ffe082');
  }

  private triggerAwakenedMeleeThirdHit(
    u: BattleUnit,
    cx: number,
    cy: number,
    solarDmgMult: number,
    oppUnits: BattleUnit[]
  ): void {
    if (!u.isAwakened || u.team !== 'player' || u.attackCounter <= 0 || u.attackCounter % 3 !== 0) {
      return;
    }
    if (u.cardId === 'spartan_captain' && u.ascendedAspect === 'A') {
      const waveDmg = Math.round(u.damage * 0.85 * solarDmgMult);
      this.spawnRing(cx, cy, 95, '#ffd54f', 4.5);
      this.spawnStarburst(cx, cy, 72, '#fff5b3', 10);
      for (let j = 0; j < oppUnits.length; j++) {
        const foe = oppUnits[j];
        if (foe.hp <= 0) continue;
        if (Math.hypot(foe.x - cx, foe.y - cy) <= 95 + foe.radius) {
          if (foe.shatterTimer <= 0) soundEngine.playShatter();
          foe.shatterTimer = Math.max(foe.shatterTimer, 3.0);
          this.applyMitigatedProcDamage(foe, waveDmg, { applyShatter: true });
        }
      }
    } else if (u.cardId === 'orc_brute' && u.ascendedAspect === 'A') {
      const slamDmg = Math.round(u.damage * 0.75 * solarDmgMult);
      const slamKb = u.knockbackForce * 1.4;
      this.spawnRing(cx, cy, 88, '#ff9f43', 4.5);
      this.spawnDustBurst(cx, cy + 6, 8, '#d7ccc8');
      this.triggerShake(0.12, 3.5);
      for (let j = 0; j < oppUnits.length; j++) {
        const foe = oppUnits[j];
        if (foe.hp <= 0) continue;
        const fdx = foe.x - cx;
        const fdy = foe.y - cy;
        const fdist = Math.hypot(fdx, fdy);
        if (fdist <= 88 + foe.radius) {
          this.applyMitigatedProcDamage(foe, slamDmg, { applyShatter: true });
          foe.stunTimer = Math.max(foe.stunTimer, 0.6);
          const inv = 1 / Math.max(1, fdist);
          const k = slamKb / Math.max(0.8, foe.mass * 0.55);
          foe.kbVx += fdx * inv * k;
          foe.kbVy += fdy * inv * k - 35;
        }
      }
    }
  }

  private getEffectiveArmor(target: BattleUnit): number {
    let effArmor = target.armorPct;
    if (this.getLaneBuff(target.lane) === 'ward') effArmor += 0.15;
    if (
      this.expeditionId === 'wizard_ember_spire' &&
      this.leylineSurgeTimer > 0 &&
      this.leylineLane === 1 &&
      (target.team === 'player' || this.leylineMode === 'both')
    ) {
      const lx = this.getLaneX(1, 740);
      const ldx = target.x - lx;
      const ldy = target.y - 740;
      if (ldx * ldx + ldy * ldy <= 74 * 74) {
        effArmor += 0.35;
      }
    }
    if (target.team === 'player' && target.phalanxLinked) {
      const sTier = this.getSynergyTier('solar');
      if (target.faction === 'solar') {
        effArmor += sTier >= 6 ? 0.38 : sTier >= 4 ? 0.24 : sTier >= 2 ? 0.1 : 0;
        const pWallLv = this.getPerkLevel('spartan_phalanx_wall');
        if (pWallLv > 0) {
          effArmor += 0.07 * pWallLv;
        }
      } else if (sTier >= 4) {
        effArmor += sTier >= 6 ? 0.19 : 0.12;
      }
      let hasBulwarkLink = Boolean(
        target.isAwakened &&
          target.cardId === 'spartan_captain' &&
          target.ascendedAspect === 'B'
      );
      if (!hasBulwarkLink) {
        for (let i = 0; i < this.playerUnits.length; i++) {
          const pu = this.playerUnits[i];
          if (
            pu.hp > 0 &&
            pu.isAwakened &&
            pu.cardId === 'spartan_captain' &&
            pu.ascendedAspect === 'B'
          ) {
            const dx = pu.x - target.x;
            const dy = pu.y - target.y;
            if (dx * dx + dy * dy <= 135 * 135) {
              hasBulwarkLink = true;
              break;
            }
          }
        }
      }
      if (hasBulwarkLink) {
        effArmor += 0.12;
      }
    }
    if (target.team === 'player' && this.shieldWallTimer > 0) effArmor += 0.35;
    return Math.min(0.65, effArmor);
  }

  private applyMitigatedProcDamage(
    target: BattleUnit,
    rawAmount: number,
    opts?: { applyShatter?: boolean }
  ): void {
    if (target.hp <= 0 || rawAmount <= 0) return;
    let dmg = rawAmount;
    if (opts?.applyShatter && target.shatterTimer > 0) {
      dmg *= 1 + Math.min(1.0, 0.2 + 0.1 * this.getPerkLevel('spartan_sun_shatter'));
    }
    const effArmor = this.getEffectiveArmor(target);
    dmg *= 1 - Math.min(0.65, effArmor);
    if (target.shieldHp > 0) {
      const absorbed = Math.min(target.shieldHp, dmg);
      target.shieldHp -= absorbed;
      dmg -= absorbed;
    }
    target.outOfCombatTimer = 0;
    target.hp -= dmg;
    target.hitFlash = 0.12;
  }

  private damageUnit(
    target: BattleUnit,
    rawAmount: number,
    kbX = 0,
    kbY = 0,
    attacker?: BattleUnit,
    empoweredSpellfire = false,
    damageType: DamageSoundType = 'slash',
    attackerSnapshot?: {
      team?: Team;
      cardId?: CardId;
      faction?: FactionId;
      isRanged?: boolean;
      attackRange?: number;
      damage?: number;
      mutationIgnite?: boolean;
      bonusMarks?: number;
      bonusVsBurnMult?: number;
      appliesShatter?: boolean;
    }
  ): void {
    if (target.hp <= 0) return;

    if (target.firstHitShield) {
      target.firstHitShield = false;
      soundEngine.playCombatHit(damageType, 'shield', { isAllyTarget: target.team === 'player' });
      this.spawnRing(target.x, target.y - 10, 32, '#99dbff', 3);
      this.spawnFloatingText(target.x, target.y - 38, 'BLOCK!', '#99dbff');
      return;
    }

    const effTeam = attacker?.team ?? attackerSnapshot?.team;
    const effCardId = attacker?.cardId ?? attackerSnapshot?.cardId;
    const effFaction = attacker?.faction ?? attackerSnapshot?.faction;
    const effIsRanged = attacker?.isRanged ?? attackerSnapshot?.isRanged ?? false;

    let dmg = rawAmount;
    const hasKillzoneCondition =
      target.slowTimer > 0 || target.stunTimer > 0 || target.markStacks > 0;
    if (
      effTeam === 'player' &&
      target.team === 'enemy' &&
      effCardId &&
      CARD_DEFS[effCardId]?.primaryRole === 'ranged' &&
      this.isArchetypeActive('ranged') &&
      hasKillzoneCondition
    ) {
      dmg *= 1.2;
    }
    if (target.mutationOpenVulnTimer > 0) {
      dmg *= 1.2;
    }
    if ((attacker?.mutationIgnite || attackerSnapshot?.mutationIgnite) && target.team === 'enemy') {
      const baseAtkDmg = attacker?.damage ?? attackerSnapshot?.damage ?? rawAmount;
      target.burnTimer = Math.max(target.burnTimer, 3.0);
      target.burnDps = Math.max(target.burnDps, Math.round(baseAtkDmg * 0.18));
    }
    const burnBonusMult =
      attackerSnapshot?.bonusVsBurnMult ?? (effCardId === 'wiz_arcanist' ? 1.2 : 1);
    if (burnBonusMult > 1 && target.burnTimer > 0 && target.team === 'enemy') {
      dmg *= burnBonusMult;
    }
    let didTriggerMarkCrit = false;

    // Elves Hunter's Mark -> Guaranteed Crit on every 3rd hit! (Tier 4+: non-Elves share at 50% Crit bonus)
    const elfTier = this.getSynergyTier('sylvan');
    const isElfAttacker = effTeam === 'player' && effFaction === 'sylvan';
    if (
      effTeam === 'player' &&
      target.team === 'enemy' &&
      (isElfAttacker || elfTier >= 4)
    ) {
      if (
        isElfAttacker &&
        target.markStacks === 0 &&
        !target.elfFirstMarkUsed &&
        this.isFactionMasteryLv3Active('sylvan')
      ) {
        target.elfFirstMarkUsed = true;
        target.markStacks = 2;
      } else {
        target.markStacks++;
      }
      const extraMarks = attackerSnapshot?.bonusMarks ?? 0;
      if (extraMarks > 0) {
        target.markStacks += extraMarks;
      }
      if (target.markStacks >= 3) {
        target.markStacks = 0;
        didTriggerMarkCrit = true;
        const critMult = isElfAttacker
          ? elfTier >= 6
            ? 2.8
            : elfTier >= 4
            ? 2.1
            : elfTier >= 2
            ? 1.45
            : 1.35
          : elfTier >= 6
          ? 1.9
          : 1.55;
        dmg *= critMult;
        this.critsTriggeredThisRun++;
        soundEngine.playCrit();
        this.spawnStarburst(target.x, target.y - 20, 42, '#76f0a5', 9);
        this.spawnFloatingText(target.x, target.y - 46, 'CRIT!', '#76f0a5');

        if (this.getPerkLevel('asc_mix_sun_piercer') > 0) {
          if (target.shatterTimer <= 0) soundEngine.playShatter();
          target.shatterTimer = Math.max(target.shatterTimer, 4.0);
        }

        const hasSunPiercer = this.getPerkLevel('asc_mix_sun_piercer') > 0;

        // Boon: Starleaf Burst (AoE splash on crit)
        const critBurstLv = this.getPerkLevel('elf_crit_burst');
        if (critBurstLv > 0) {
          this.spawnRing(target.x, target.y, 68, '#4fd18a', 3.5);
          const baseSplash = dmg * (0.35 + 0.15 * critBurstLv);
          for (let i = 0; i < this.enemyUnits.length; i++) {
            const near = this.enemyUnits[i];
            if (near.id === target.id || near.hp <= 0) continue;
            if (Math.hypot(near.x - target.x, near.y - target.y) <= 68) {
              const sunMult = hasSunPiercer && near.shatterTimer > 0 ? 1.3 : 1;
              this.applyMitigatedProcDamage(near, Math.round(baseSplash * sunMult), {
                applyShatter: true,
              });
            }
          }
        }
        // Boon: Ricochet Marks
        const ricoLv = this.getPerkLevel('elf_ricochet_marks');
        if (ricoLv > 0) {
          let jumped = 0;
          for (let i = 0; i < this.enemyUnits.length; i++) {
            const near = this.enemyUnits[i];
            if (near.id === target.id || near.hp <= 0) continue;
            if (Math.hypot(near.x - target.x, near.y - target.y) <= 135 && jumped < 1 + ricoLv) {
              near.markStacks = Math.min(3, near.markStacks + 1);
              jumped++;
            }
          }
        }
        if (isElfAttacker && target.hp - dmg <= 0 && elfTier >= 6) {
          let bounced = 0;
          for (let i = 0; i < this.enemyUnits.length; i++) {
            const near = this.enemyUnits[i];
            if (near.id === target.id || near.hp <= 0) continue;
            if (Math.hypot(near.x - target.x, near.y - target.y) <= 135 && bounced < 2) {
              near.markStacks = Math.min(3, near.markStacks + 2);
              const sunMult = hasSunPiercer && near.shatterTimer > 0 ? 1.3 : 1;
              this.applyMitigatedProcDamage(near, Math.round(dmg * 0.45 * sunMult), {
                applyShatter: true,
              });
              bounced++;
            }
          }
        }

        // Ascended: Phantom Volley (fire free homing emerald arrow at another enemy)
        if (attacker && attacker.hp > 0 && this.getPerkLevel('asc_elf_phantom_volley') > 0) {
          const maxR = Math.max(220, attacker.attackRange + 40);
          let alt: BattleUnit | null = null;
          let altDist = Infinity;
          for (let i = 0; i < this.enemyUnits.length; i++) {
            const near = this.enemyUnits[i];
            if (near.id === target.id || near.hp <= 0) continue;
            const d = Math.hypot(near.x - attacker.x, near.y - attacker.y);
            if (d <= maxR && d < altDist) {
              altDist = d;
              alt = near;
            }
          }
          if (alt) {
            this.projectiles.push({
              team: 'player',
              x: attacker.x,
              y: attacker.y - 20,
              startX: attacker.x,
              startY: attacker.y - 20,
              targetX: alt.x,
              targetY: alt.y - 16,
              targetUnitId: alt.id,
              attackerId: attacker.id,
              isProc: true,
              isPhantomProc: true,
              kind: 'arrow',
              style: 'emerald_arrow',
              damageType: 'pierce',
              progress: 0,
              duration: Math.max(0.12, altDist / 680),
              damage: Math.round(attacker.damage * 0.65),
              slowFactor: 0,
              slowDuration: 0,
              splashRadius: 0,
            });
          }
        }

        // Ascended: Dawnstar Wardens (Ranged Crits shield most injured frontline ally)
        if (effIsRanged && this.getPerkLevel('asc_mix_dawnstar_wardens') > 0) {
          let bestFront: BattleUnit | null = null;
          let bestFrontPct = Infinity;
          let bestAny: BattleUnit | null = null;
          let bestAnyPct = Infinity;
          for (let i = 0; i < this.playerUnits.length; i++) {
            const ally = this.playerUnits[i];
            if (ally.hp <= 0) continue;
            const pct = ally.hp / Math.max(1, ally.maxHp);
            if (!ally.isRanged && pct < bestFrontPct) {
              bestFrontPct = pct;
              bestFront = ally;
            }
            if (pct < bestAnyPct) {
              bestAnyPct = pct;
              bestAny = ally;
            }
          }
          const recipient = bestFront ?? bestAny;
          if (recipient) {
            this.grantAlliedShield(recipient, recipient.maxHp * 0.15);
            this.spawnRing(recipient.x, recipient.y - 8, 32, '#ffe082', 2.5);
          }
        }
      }
    }

    // Spartan Shield Wall bonus dmg on attacker (Tier 4+: linked non-Spartans get 50%)
    if (attacker && attacker.team === 'player' && attacker.phalanxLinked) {
      const sTier = this.getSynergyTier('solar');
      if (attacker.faction === 'solar') {
        dmg *= sTier >= 6 ? 1.38 : sTier >= 4 ? 1.24 : sTier >= 2 ? 1.1 : 1;
      } else if (sTier >= 4) {
        dmg *= sTier >= 6 ? 1.19 : 1.12;
      }
    }

    // Orcs Rampage bonus dmg on player attackers
    if (attacker && attacker.team === 'player' && attacker.rampageStacks > 0) {
      const rampageDmgPerStack = getRampageDmgPerStack(
        this.getSynergyTier('orcs'),
        attacker.faction === 'orcs'
      );
      if (rampageDmgPerStack > 0) {
        dmg *= 1 + attacker.rampageStacks * rampageDmgPerStack;
      }
      if (
        target.team === 'enemy' &&
        this.getPerkLevel('asc_mix_brimstone_warband') > 0
      ) {
        target.burnTimer = Math.max(target.burnTimer, 2.5);
        target.burnDps = Math.max(target.burnDps, Math.round(attacker.damage * 0.25));
      }
    }

    // Wizards (4/6) Cross-Faction Spellfire Aura for non-Wizard player allies
    const pyreTier = this.getSynergyTier('pyre');
    if (
      this.spellfireNonWizBuffTimer > 0 &&
      pyreTier >= 4 &&
      effTeam === 'player' &&
      effFaction &&
      effFaction !== 'pyre' &&
      target.team === 'enemy'
    ) {
      dmg *= pyreTier >= 6 ? 1.22 : 1.12;
      target.burnTimer = Math.max(target.burnTimer, 3.0);
      target.burnDps = Math.max(target.burnDps, Math.round(rawAmount * 0.15));
    }

    // Wizard (6) Capstone Chain Ignition + Chain Sparks Boon
    if (empoweredSpellfire && target.burnTimer > 0 && this.getSynergyTier('pyre') >= 6) {
      dmg *= 1.5;
      this.chainDiscountReady = true;
      soundEngine.playIgnite();
      this.spawnStarburst(target.x, target.y - 18, 56, '#ff9842', 11);
      this.spawnFloatingText(target.x, target.y - 48, 'IGNITE!', '#ff9842');
    }
    if (
      empoweredSpellfire &&
      target.burnTimer > 0 &&
      this.supernovaConfluxCd <= 0 &&
      this.getPerkLevel('asc_wiz_supernova_conflux') > 0
    ) {
      this.supernovaConfluxCd = 4.0;
      const spreadDps = Math.max(target.burnDps || 0, Math.round(dmg * 0.2));
      for (let i = 0; i < this.enemyUnits.length; i++) {
        const near = this.enemyUnits[i];
        if (near.id === target.id || near.hp <= 0) continue;
        if (Math.hypot(near.x - target.x, near.y - target.y) <= 110) {
          near.burnTimer = Math.max(near.burnTimer, 3.0);
          near.burnDps = Math.max(near.burnDps, spreadDps);
        }
      }
      this.mana = Math.min(this.maxMana, this.mana + 1);
      this.spawnRing(target.x, target.y, 110, '#ff8a42', 4);
      this.spawnFloatingText(target.x, target.y - 58, 'SUPERNOVA +1 MANA!', '#ff9842');
    }
    if (empoweredSpellfire && this.getPerkLevel('wiz_chain_sparks') > 0 && target.team === 'enemy') {
      const chainCap = 1 + this.getPerkLevel('wiz_chain_sparks');
      let chained = 0;
      for (let i = 0; i < this.enemyUnits.length; i++) {
        const near = this.enemyUnits[i];
        if (near.id === target.id || near.hp <= 0) continue;
        if (Math.hypot(near.x - target.x, near.y - target.y) <= 130 && chained < chainCap) {
          this.applyMitigatedProcDamage(near, Math.round(dmg * 0.45), { applyShatter: true });
          this.spawnRing(near.x, near.y, 28, '#ffb74d', 2.5);
          chained++;
        }
      }
    }

    // Armor Shatter vulnerability (+20% base, +10%/lv Sun Shatter, capped at +100%)
    if (target.shatterTimer > 0) {
      dmg *= 1 + Math.min(1.0, 0.2 + 0.1 * this.getPerkLevel('spartan_sun_shatter'));
    }

    // Ascended: Synchronized Thrust (Linked Spartan hits Shattered foe -> nearby Linked Spartans thrust)
    if (
      attacker &&
      attacker.team === 'player' &&
      attacker.faction === 'solar' &&
      attacker.phalanxLinked &&
      target.team === 'enemy' &&
      target.shatterTimer > 0 &&
      attacker.syncThrustCd <= 0 &&
      this.getPerkLevel('asc_spartan_sun_phalanx') > 0
    ) {
      attacker.syncThrustCd = 3.0;
      for (let i = 0; i < this.playerUnits.length; i++) {
        const sp = this.playerUnits[i];
        if (sp.hp <= 0 || sp.faction !== 'solar' || !sp.phalanxLinked) continue;
        if (Math.hypot(sp.x - attacker.x, sp.y - attacker.y) <= 95) {
          this.spawnRing(sp.x, sp.y - 10, 48, '#ffd54f', 2.5);
          let hitCount = 0;
          for (let j = 0; j < this.enemyUnits.length; j++) {
            const foe = this.enemyUnits[j];
            if (foe.hp <= 0) continue;
            if (Math.hypot(foe.x - sp.x, foe.y - sp.y) <= 120 && hitCount < 2) {
              this.applyMitigatedProcDamage(foe, Math.round(sp.damage * 0.7), {
                applyShatter: true,
              });
              hitCount++;
            }
          }
        }
      }
    }

    // Solon passive, Sun Shatter boon, or Sun-Herald Oracle applies Armor Shatter
    if (
      effTeam === 'player' &&
      target.team === 'enemy' &&
      (attackerSnapshot?.appliesShatter ||
        effCardId === 'spartan_oracle' ||
        (this.activeCommander === 'solon' && effIsRanged) ||
        (effFaction === 'solar' && this.getPerkLevel('spartan_sun_shatter') > 0))
    ) {
      if (target.shatterTimer <= 0) {
        soundEngine.playShatter();
      }
      target.shatterTimer = Math.max(target.shatterTimer, 4.0);
    }

    // Spartan Phalanx Wall & Aegis Phalanx melee reflection (mitigated proc, no shatter)
    if (target.team === 'player' && attacker && !attacker.isRanged && attacker.hp > 0) {
      if (target.faction === 'solar' && target.phalanxLinked) {
        const pWallLv = this.getPerkLevel('spartan_phalanx_wall');
        if (pWallLv > 0) {
          this.applyMitigatedProcDamage(attacker, Math.round(rawAmount * 0.08 * pWallLv));
        }
      }
      if (target.shieldHp > 0 && this.getPerkLevel('asc_mix_aegis_phalanx') > 0) {
        this.applyMitigatedProcDamage(attacker, Math.round(rawAmount * 0.12));
      }
    }

    // Target armor, Spartan Shield Wall, Ward lane buff, Arcane Leyline Ward & Leos Charge dmg reduction
    const effArmor = this.getEffectiveArmor(target);
    dmg *= 1 - Math.min(0.65, effArmor);

    // Leos Unbroken Line: 30% damage shared across linked allies!
    if (
      target.team === 'player' &&
      this.activeCommander === 'leos' &&
      target.phalanxLinked
    ) {
      let allyCount = 0;
      for (let i = 0; i < this.playerUnits.length; i++) {
        const a = this.playerUnits[i];
        if (a.id !== target.id && a.hp > 0) {
          const dx = a.x - target.x;
          const dy = a.y - target.y;
          if (dx * dx + dy * dy <= 11025) allyCount++;
        }
      }
      if (allyCount > 0) {
        const shared = dmg * 0.3;
        dmg -= shared;
        const perAlly = shared / allyCount;
        for (let i = 0; i < this.playerUnits.length; i++) {
          const a = this.playerUnits[i];
          if (a.id !== target.id && a.hp > 0) {
            const dx = a.x - target.x;
            const dy = a.y - target.y;
            if (dx * dx + dy * dy <= 11025) a.hp -= perAlly;
          }
        }
      }
      kbX *= 0.2;
      kbY *= 0.2;
    }

    const hadShield = target.shieldHp > 0;
    if (hadShield) {
      const absorbed = Math.min(target.shieldHp, dmg);
      target.shieldHp -= absorbed;
      dmg -= absorbed;
      if (
        attacker &&
        !attacker.isRanged &&
        this.getPerkLevel('frost_shields') > 0 &&
        (target.cardId === 'guard' || target.cardId === 'warlord')
      ) {
        attacker.slowTimer = Math.max(attacker.slowTimer, 2.2);
        attacker.slowFactor = Math.max(attacker.slowFactor, 0.35);
      }
      if (target.shieldHp <= 0 && target.team === 'player') {
        soundEngine.playShieldBreak();
        this.spawnRing(target.x, target.y, 125, '#ffe082', 4);
        const cwTier = this.getSynergyTier('crownward');
        const healWave =
          cwTier >= 6 &&
          target.faction === 'crownward' &&
          target.maxShieldHp > 0 &&
          !target.aegisPulseTriggered;
        const aureliaHaste = this.activeCommander === 'aurelia';
        const novaLv = this.getPerkLevel('human_aegis_nova');
        if (
          novaLv > 0 &&
          target.faction === 'crownward' &&
          !target.aegisNovaTriggered &&
          target.aliveSec >= 0.5 &&
          target.maxShieldHp > 0
        ) {
          target.aegisNovaTriggered = true;
          const novaDmg = Math.round(target.maxShieldHp * (0.25 + 0.1 * novaLv));
          for (let i = 0; i < this.enemyUnits.length; i++) {
            const foe = this.enemyUnits[i];
            if (foe.hp <= 0) continue;
            if (Math.hypot(foe.x - target.x, foe.y - target.y) <= 85) {
              this.damageUnit(foe, novaDmg, 0, -55, undefined, false, 'arcane');
            }
          }
          this.spawnFloatingText(target.x, target.y - 54, 'AEGIS NOVA!', '#ffe082');
        }
        if (healWave || aureliaHaste) {
          if (healWave) target.aegisPulseTriggered = true;
          for (let i = 0; i < this.playerUnits.length; i++) {
            const ally = this.playerUnits[i];
            if (ally.hp <= 0) continue;
            if (Math.hypot(ally.x - target.x, ally.y - target.y) <= 140) {
              if (healWave) this.healAlliedUnit(ally, ally.maxHp * 0.08);
              if (aureliaHaste) ally.hasteTimer = Math.max(ally.hasteTimer, 3.0);
            }
          }
          if (healWave) this.spawnFloatingText(target.x, target.y - 44, 'AEGIS PULSE!', '#ffe082');
        }
        // Ascended: Holy Aura (first Human shield break passes 100% shield to unshielded Human or self)
        if (
          target.faction === 'crownward' &&
          !target.holyAuraUsed &&
          target.maxShieldHp > 0 &&
          this.getPerkLevel('asc_human_holy_aura') > 0
        ) {
          target.holyAuraUsed = true;
          let nearestHuman: BattleUnit | null = null;
          let bestDist = 160;
          for (let i = 0; i < this.playerUnits.length; i++) {
            const ally = this.playerUnits[i];
            if (
              ally.id === target.id ||
              ally.hp <= 0 ||
              ally.faction !== 'crownward' ||
              ally.shieldHp > 0
            ) {
              continue;
            }
            const d = Math.hypot(ally.x - target.x, ally.y - target.y);
            if (d <= bestDist) {
              bestDist = d;
              nearestHuman = ally;
            }
          }
          if (nearestHuman) {
            const freshShield = Math.max(
              nearestHuman.maxShieldHp,
              Math.round(nearestHuman.maxHp * 0.25 * this.getCrownOfDawnMult())
            );
            nearestHuman.maxShieldHp = Math.max(nearestHuman.maxShieldHp, freshShield);
            nearestHuman.shieldHp = freshShield;
            this.spawnRing(nearestHuman.x, nearestHuman.y, 44, '#ffe082', 3);
            this.spawnFloatingText(nearestHuman.x, nearestHuman.y - 36, 'HOLY AURA!', '#ffe082');
          } else {
            target.shieldHp = target.maxShieldHp;
            this.spawnRing(target.x, target.y, 44, '#ffe082', 3);
            this.spawnFloatingText(target.x, target.y - 36, 'HOLY AURA!', '#ffe082');
          }
        }
        // Ascended: Volatile Vanguard (Human shield break launches mini powder keg)
        if (
          target.faction === 'crownward' &&
          target.aliveSec >= 0.5 &&
          !target.volatileVanguardTriggered &&
          target.maxShieldHp > 0 &&
          this.getPerkLevel('asc_mix_volatile_vanguard') > 0
        ) {
          target.volatileVanguardTriggered = true;
          const kegDmg = Math.round(35 + target.maxHp * 0.14);
          this.spawnRing(target.x, target.y, 75, '#ff9f43', 4);
          this.spawnStarburst(target.x, target.y, 58, '#ffe694', 9);
          this.spawnFloatingText(target.x, target.y - 62, 'VOLATILE KEG!', '#ff9f43');
          for (let i = 0; i < this.enemyUnits.length; i++) {
            const foe = this.enemyUnits[i];
            if (foe.hp <= 0) continue;
            if (Math.hypot(foe.x - target.x, foe.y - target.y) <= 75) {
              this.applyMitigatedProcDamage(foe, kegDmg, { applyShatter: true });
              foe.kbVy -= 120;
              foe.stunTimer = Math.max(foe.stunTimer, 0.7);
            }
          }
        }
      }
    }

    target.outOfCombatTimer = 0;
    target.hp -= dmg;
    if (didTriggerMarkCrit && target.hp <= 0) {
      target.wasMarkedCritDefeat = true;
    }
    target.hitFlash = 0.12;
    target.kbVx += kbX;
    target.kbVy += kbY;
    const hitMaterial: TargetMaterial =
      effArmor >= 0.18 || (target.team === 'player' && target.phalanxLinked)
        ? 'armor'
        : 'flesh';
    soundEngine.playCombatHit(damageType, hitMaterial, {
      heavy: rawAmount >= 45,
      isAllyTarget: target.team === 'player',
    });
  }

  private damageEnemyTower(
    tower: EnemyGuardTower,
    amount: number,
    damageType: DamageSoundType = 'slash'
  ): void {
    if (tower.hp <= 0 || amount <= 0) return;
    tower.hp = Math.max(0, tower.hp - amount);
    tower.hitFlash = 0.14;
    soundEngine.playCombatHit(damageType, 'stone', { heavy: amount >= 45 });
    this.spawnFloatingText(
      tower.x + (Math.random() - 0.5) * 26,
      tower.y - 46,
      `-${amount}`,
      '#ffd54f'
    );

    if (tower.hp <= 0) {
      this.cachedWaveScaling = null;
      this.mana = Math.min(this.maxMana, this.mana + 2);
      const plunderMult = (this.def.lootMultiplier ?? 1) * this.getTreasuryMultiplier();
      const satchelMult = this.getSatchelMult();
      const curseLootMult = this.getCurseLootMultiplier();
      const r = Math.random();
      let resKey: keyof Resources = 'wood';
      let resAmount = 0;
      let labelRes = '';
      if (r < 0.35) {
        resKey = 'wood';
        resAmount = Math.max(1, Math.round((6 + Math.random() * 6) * plunderMult * satchelMult * curseLootMult));
        labelRes = `+${resAmount} WOOD!`;
      } else if (r < 0.70) {
        resKey = 'stone';
        resAmount = Math.max(1, Math.round((5 + Math.random() * 5) * plunderMult * satchelMult * curseLootMult));
        labelRes = `+${resAmount} STONE!`;
      } else if (r < 0.90) {
        resKey = 'coins';
        resAmount = Math.max(1, Math.round((16 + Math.random() * 12) * plunderMult * satchelMult * curseLootMult));
        labelRes = `+${resAmount} COINS!`;
      } else {
        resKey = 'gems';
        const baseGems = this.def.worldNumber >= 3 ? 2 : 1;
        resAmount = this.activeCurses.length > 0 ? Math.ceil(baseGems * curseLootMult) : baseGems;
        labelRes = `+${resAmount} GEM${resAmount > 1 ? 'S' : ''}!`;
      }
      this.harvested[resKey] += resAmount;
      this.currentWavePlunder[resKey] += resAmount;

      this.spawnFloatingText(tower.x, tower.y - 68, `+2 MANA · ${labelRes}`, '#7eeeff');
      this.spawnDustBurst(tower.x, tower.y, 16, '#d7ccc8');
      this.spawnRing(tower.x, tower.y, 92, '#ffd54f', 5);
      this.triggerShake(0.22, 6);
      soundEngine.playTowerDestroy(resKey === 'gems');
    }
  }

  private damageGate(amount: number, damageType: DamageSoundType = 'slash'): void {
    if (this.gateHp <= 0 || amount <= 0) return;
    if (this.isEnemyGateImmune()) {
      if (this.elapsed - this.gateImmuneAlertAt >= 0.65) {
        this.gateImmuneAlertAt = this.elapsed;
        soundEngine.playCombatHit(damageType, 'immune');
        this.spawnRing(420, ENEMY_GATE_Y, 130, '#ffd54f', 4);
        this.spawnFloatingText(
          420 + (Math.random() - 0.5) * 60,
          ENEMY_GATE_Y - 14,
          this.currentWave?.isMiniboss ? 'IMMUNE! DEFEAT MINIBOSS' : 'IMMUNE! DEFEAT BOSS',
          '#ffd54f'
        );
      }
      return;
    }
    this.gateHp = Math.max(0, this.gateHp - amount);
    this.gateHitFlash = 0.16;
    soundEngine.playCombatHit(damageType, 'stone', { heavy: amount >= 45 });
    this.spawnFloatingText(420 + (Math.random() - 0.5) * 80, ENEMY_GATE_Y - 12, `-${amount}`, '#ffd54f');
  }

  private damageKeep(rawAmount: number, damageType: DamageSoundType = 'slash'): void {
    if (this.keepHp <= 0 || rawAmount <= 0) return;
    const masonsLv = this.save.castleLevels.masons;
    const armor =
      masonsLv >= 5 ? 0.26 : masonsLv === 4 ? 0.2 : masonsLv === 3 ? 0.14 : masonsLv === 2 ? 0.08 : 0;
    const ward = this.save.equippedBlessings.includes('masonry_ward') ? 0.15 : 0;
    const dmg = Math.max(1, Math.round(rawAmount * (1 - Math.min(0.55, armor + ward))));
    this.keepHp = Math.max(0, this.keepHp - dmg);
    this.keepHitFlash = 0.18;
    soundEngine.playCombatHit(damageType, 'stone', { heavy: true, isAllyTarget: true });
    this.triggerShake(0.14, 5);
    this.spawnFloatingText(KEEP_X + (Math.random() - 0.5) * 60, KEEP_Y - 72, `-${dmg}`, '#ff6b6b');
  }

  private onUnitDefeated(u: BattleUnit): void {
    const pushDir = u.team === 'enemy' ? -1 : 1;
    this.koUnits.push({
      x: u.x,
      y: u.y - 12,
      vx: (Math.random() - 0.5) * 140 + (u.facingLeft ? 85 : -85),
      vy: pushDir * 130 - 170,
      rotation: 0,
      vRot: (u.facingLeft ? 1 : -1) * (8 + Math.random() * 5),
      life: 0.45,
      maxLife: 0.45,
      spriteKey: u.walkSpriteKey,
      fallbackKey: u.fallbackWalkKey,
      placeholderTint: u.placeholderTint,
      drawSize: u.drawSize,
      facingLeft: u.facingLeft,
    });
    this.spawnDustBurst(u.x, u.y, 7, u.team === 'enemy' ? '#ffe082' : '#9ad0ff');

    if (u.team === 'enemy') {
      const def = ENEMY_DEFS[u.unitKind as EnemyType];
      soundEngine.playEnemyDeath(u.isBoss, u.unitKind);
      this.enemiesKilled++;
      this.runScore += def?.scoreValue ?? 20;

      if (u.isHexFiend) {
        this.mana = Math.min(this.maxMana, this.mana + 1.0);
        const fiendCoins = 18 + this.waveNumber * 2;
        this.harvested.coins += fiendCoins;
        this.currentWavePlunder.coins += fiendCoins;
        this.spawnStarburst(u.x, u.y - 16, 68, '#c084fc', 8);
        this.spawnRing(u.x, u.y, 82, '#f472b6', 4);
        this.spawnFloatingText(u.x, u.y - 58, `+1.0 MANA · +${fiendCoins}c`, '#e9d5ff');
      }

      if (u.isElite) {
        this.mana = Math.min(this.maxMana, this.mana + 0.8);
        const eliteCoins = Math.round(6 + this.waveNumber * 0.5);
        this.harvested.coins += eliteCoins;
        this.currentWavePlunder.coins += eliteCoins;
        this.spawnFloatingText(u.x, u.y - 54, `+0.8 MANA · +${eliteCoins}c`, '#ffd54f');
      }

      if ((u.isBoss || u.isElite) && this.hasCurse('curse_volatile_elites')) {
        const volatileDmg = Math.round(35 * this.currentWave.dmgScale);
        this.spawnRing(u.x, u.y, 110, '#ff7043', 4.5);
        this.spawnStarburst(u.x, u.y, 75, '#ffd54f', 10);
        for (let i = 0; i < this.playerUnits.length; i++) {
          const ally = this.playerUnits[i];
          if (ally.hp <= 0) continue;
          if (Math.hypot(ally.x - u.x, ally.y - u.y) <= 110 + ally.radius) {
            this.damageUnit(ally, volatileDmg, 0, 55, undefined, false, 'explosive');
          }
        }
      }

      const drumLv = this.getRelicLevel('relic_iron_war_drum');
      if (drumLv > 0) {
        this.relicKillCounter++;
        if (u.isBoss || this.relicKillCounter % 8 === 0) {
          for (let i = 0; i < this.playerUnits.length; i++) {
            const ally = this.playerUnits[i];
            if (ally.hp > 0) {
              ally.drumHasteTimer = Math.max(ally.drumHasteTimer ?? 0, 3.5);
            }
          }
          this.spawnFloatingText(u.x, u.y - 44, 'WAR DRUM HASTE!', '#ffb74d');
        }
      }

      // Ascended: Heartwood Snare (Marked enemy defeat roots within 85px & heals Elves 8%)
      if (
        this.getPerkLevel('asc_elf_heartwood_snare') > 0 &&
        (u.markStacks > 0 || u.wasMarkedCritDefeat)
      ) {
        this.spawnRing(u.x, u.y, 85, '#34d399', 4);
        for (let i = 0; i < this.enemyUnits.length; i++) {
          const e = this.enemyUnits[i];
          if (e.id === u.id || e.hp <= 0) continue;
          if (Math.hypot(e.x - u.x, e.y - u.y) <= 85) {
            e.stunTimer = Math.max(e.stunTimer, 1.2);
          }
        }
        for (let i = 0; i < this.playerUnits.length; i++) {
          const ally = this.playerUnits[i];
          if (ally.hp <= 0 || ally.faction !== 'sylvan') continue;
          if (Math.hypot(ally.x - u.x, ally.y - u.y) <= 160) {
            this.healAlliedUnit(ally, ally.maxHp * 0.08);
          }
        }
      }

      // Orcs (2/4/6) Rampage on Enemy KO (Orc-only at Tier 2; Orcs + non-Orcs at Tier 4/6 within 210px), or Brimstone Warband on burning KO
      const orcTier = this.getSynergyTier('orcs');
      const hasBrimstoneBurnKo =
        this.getPerkLevel('asc_mix_brimstone_warband') > 0 && u.burnTimer > 0;
      const rampageDur = this.isFactionMasteryLv3Active('orcs') ? 5.5 : 4.5;
      if (orcTier >= 2 || hasBrimstoneBurnKo) {
        const allowNonOrcs = orcTier >= 4;
        const leechPct = 0.05 * this.getPerkLevel('orc_bloodlust_leech');
        let granted = 0;
        for (let i = 0; i < this.playerUnits.length; i++) {
          const ally = this.playerUnits[i];
          if (ally.hp <= 0) continue;
          if (!allowNonOrcs && ally.faction !== 'orcs') continue;
          if (Math.hypot(ally.x - u.x, ally.y - u.y) <= 210) {
            ally.rampageStacks = Math.min(3, ally.rampageStacks + 1);
            ally.rampageTimer = rampageDur;
            if (leechPct > 0 && ally.rampageHealCd <= 0) {
              this.healAlliedUnit(ally, ally.maxHp * leechPct);
              ally.rampageHealCd = 2.0;
            }
            granted++;
          }
        }
        if (granted > 0) {
          this.spawnRing(u.x, u.y, 110, '#8fe05a', 3);
        }
      }
    } else {
      if (u.mutationDeathKb) {
        this.spawnRing(u.x, u.y, 95, '#ff9f43', 4);
        const kbDmg = Math.round(u.damage * 0.35);
        for (let i = 0; i < this.enemyUnits.length; i++) {
          const foe = this.enemyUnits[i];
          if (foe.hp <= 0) continue;
          const dx = foe.x - u.x;
          const dy = foe.y - u.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= 95 + foe.radius) {
            this.applyMitigatedProcDamage(foe, kbDmg, { applyShatter: true });
            const inv = 1 / Math.max(1, dist);
            foe.kbVx += dx * inv * 110;
            foe.kbVy += dy * inv * 110 - 140;
          }
        }
      }
      // Ascended: Scrap-Boom Encore (Allied Orc defeated at 3 Rampage stacks drops Powder Keg)
      if (
        u.faction === 'orcs' &&
        u.rampageStacks >= 3 &&
        this.getPerkLevel('asc_orc_scrap_encore') > 0
      ) {
        const kegDmg = Math.round(u.damage * 1.1);
        this.spawnDropVfx('keg', u.x, u.y, { showShadow: true, shadowRadius: 32 });
        this.spawnRing(u.x, u.y, 78, '#ff9f43', 5);
        this.spawnStarburst(u.x, u.y, 64, '#ffe694', 9);
        this.spawnFloatingText(u.x, u.y - 36, 'SCRAP-BOOM!', '#ff9f43');
        for (let i = 0; i < this.enemyUnits.length; i++) {
          const e = this.enemyUnits[i];
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - u.x, e.y - u.y) <= 78 + e.radius) {
            this.applyMitigatedProcDamage(e, kegDmg, { applyShatter: true });
            e.kbVy -= 140;
          }
        }
      }

      // Orcs (2/4/6) Rampage on Allied Orc KO (Orc-only at Tier 2; Orcs + non-Orcs at Tier 4/6 within 210px)
      const orcTierOnAllyKo = u.faction === 'orcs' ? this.getSynergyTier('orcs') : 0;
      if (orcTierOnAllyKo >= 2) {
        const allowNonOrcs = orcTierOnAllyKo >= 4;
        const rampageDur = this.isFactionMasteryLv3Active('orcs') ? 5.5 : 4.5;
        const leechPct = 0.05 * this.getPerkLevel('orc_bloodlust_leech');
        for (let i = 0; i < this.playerUnits.length; i++) {
          const ally = this.playerUnits[i];
          if (ally.id === u.id || ally.hp <= 0) continue;
          if (!allowNonOrcs && ally.faction !== 'orcs') continue;
          if (Math.hypot(ally.x - u.x, ally.y - u.y) <= 210) {
            ally.rampageStacks = Math.min(3, ally.rampageStacks + 1);
            ally.rampageTimer = rampageDur;
            if (leechPct > 0 && ally.rampageHealCd <= 0) {
              this.healAlliedUnit(ally, ally.maxHp * leechPct);
              ally.rampageHealCd = 2.0;
            }
          }
        }
        this.spawnRing(u.x, u.y, 110, '#8fe05a', 3);
      }
      // Wizard Phoenix Rekindle boon: orange ember burst on KO
      if (u.faction === 'pyre' && this.getPerkLevel('wiz_phoenix_rekindle') > 0) {
        soundEngine.playFireball();
        this.spawnRing(u.x, u.y, 82, '#ff8a42', 4);
        const burst = Math.round(u.damage * 0.65);
        for (let i = 0; i < this.enemyUnits.length; i++) {
          const e = this.enemyUnits[i];
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - u.x, e.y - u.y) <= 82) {
            this.applyMitigatedProcDamage(e, burst, { applyShatter: true });
          }
        }
      }
      // Chief Tinkerspark Passive: KO'd Goblins/Sappers stun nearby enemies
      if (
        this.activeCommander === 'tinkerspark' &&
        (u.unitKind === 'goblin' || u.unitKind === 'sapper')
      ) {
        this.spawnRing(u.x, u.y, 90, '#d7ccc8', 4);
        for (let i = 0; i < this.enemyUnits.length; i++) {
          const e = this.enemyUnits[i];
          if (e.hp > 0 && Math.hypot(e.x - u.x, e.y - u.y) <= 90 + e.radius) {
            e.stunTimer = Math.max(e.stunTimer, 1.4);
          }
        }
      }
    }
  }

  private resolveMassSeparation(dt: number): void {
    const n = this.units.length;
    if (n > 1) {
      for (let i = 0; i < this.sepActiveBuckets.length; i++) {
        this.sepBuckets[this.sepActiveBuckets[i]].length = 0;
      }
      this.sepActiveBuckets.length = 0;

      const cols = this.sepCols;
      const rows = this.sepRows;
      for (let i = 0; i < n; i++) {
        const u = this.units[i];
        const col = Math.max(0, Math.min(cols - 1, (u.x / 64) | 0));
        const row = Math.max(0, Math.min(rows - 1, (u.y / 64) | 0));
        const key = row * cols + col;
        const bucket = this.sepBuckets[key];
        if (bucket.length === 0) this.sepActiveBuckets.push(key);
        bucket.push(u);
      }

      const dtFactor = Math.min(1, dt * 10);
      const resolvePair = (a: BattleUnit, b: BattleUnit) => {
        const minDist = (a.radius + b.radius) * 0.92;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dSq = dx * dx + dy * dy;
        if (dSq > 0.000001 && dSq < minDist * minDist) {
          const dist = Math.sqrt(dSq);
          const overlap = minDist - dist;
          const totalMass = a.mass + b.mass;
          const pushA = (b.mass / totalMass) * overlap * dtFactor;
          const pushB = (a.mass / totalMass) * overlap * dtFactor;
          const inv = 1 / dist;
          const nx = dx * inv;
          const ny = dy * inv;
          a.x -= nx * pushA;
          a.y -= ny * pushA;
          b.x += nx * pushB;
          b.y += ny * pushB;
        }
      };

      for (let bIdx = 0; bIdx < this.sepActiveBuckets.length; bIdx++) {
        const key = this.sepActiveBuckets[bIdx];
        const cell = this.sepBuckets[key];
        const clen = cell.length;
        for (let i = 0; i < clen; i++) {
          const a = cell[i];
          for (let j = i + 1; j < clen; j++) {
            resolvePair(a, cell[j]);
          }
        }
        const row = (key / cols) | 0;
        const col = key - row * cols;
        if (col + 1 < cols) {
          const nb = this.sepBuckets[row * cols + (col + 1)];
          for (let i = 0; i < clen; i++) {
            for (let j = 0; j < nb.length; j++) resolvePair(cell[i], nb[j]);
          }
        }
        if (row + 1 < rows) {
          const nextRow = (row + 1) * cols;
          if (col - 1 >= 0) {
            const nb = this.sepBuckets[nextRow + (col - 1)];
            for (let i = 0; i < clen; i++) {
              for (let j = 0; j < nb.length; j++) resolvePair(cell[i], nb[j]);
            }
          }
          {
            const nb = this.sepBuckets[nextRow + col];
            for (let i = 0; i < clen; i++) {
              for (let j = 0; j < nb.length; j++) resolvePair(cell[i], nb[j]);
            }
          }
          if (col + 1 < cols) {
            const nb = this.sepBuckets[nextRow + (col + 1)];
            for (let i = 0; i < clen; i++) {
              for (let j = 0; j < nb.length; j++) resolvePair(cell[i], nb[j]);
            }
          }
        }
      }
    }

    const lockedLane = this.currentWave?.lockedLane ?? null;
    const openLane: 0 | 1 = lockedLane === 0 ? 1 : 0;
    const closedBridgeX =
      lockedLane !== null ? this.getLaneX(lockedLane, RIVER_CENTER_Y) : 0;
    const closedHalfW =
      lockedLane !== null ? this.getBridgeHalfW(lockedLane) : 0;

    // Clamp all units inside playable corridor, push outside Keep footprint, and keep non-gliding river crossers on bridges
    for (let i = 0; i < n; i++) {
      const u = this.units[i];
      if (!u.ignoresRiver && lockedLane !== null) {
        if (
          Math.abs(u.x - closedBridgeX) < closedHalfW + u.radius &&
          u.y > RIVER_TOP - 10 &&
          u.y < RIVER_BOTTOM + 10
        ) {
          u.y = u.y < RIVER_CENTER_Y ? RIVER_TOP - 10 : RIVER_BOTTOM + 10;
          u.x += (openLane === 0 ? -1 : 1) * 72 * dt;
        }
      }
      if (!u.ignoresRiver && u.y > RIVER_TOP + 6 && u.y < RIVER_BOTTOM - 6) {
        const lane = lockedLane !== null ? openLane : u.lane;
        const bx = this.getLaneX(lane, RIVER_CENTER_Y);
        const halfW = this.getBridgeHalfW(lane);
        u.x = Math.max(bx - halfW + 14, Math.min(bx + halfW - 14, u.x));
      } else {
        u.x = Math.max(PLAY_MIN_X, Math.min(PLAY_MAX_X, u.x));
      }
      const keepPad = Math.min(10, u.radius * 0.35);
      if (isInsideKeepFootprint(u.x, u.y, keepPad)) {
        const leftD = Math.abs(u.x - (KEEP_FOOTPRINT.minX - keepPad));
        const rightD = Math.abs(KEEP_FOOTPRINT.maxX + keepPad - u.x);
        const topD = Math.abs(u.y - (KEEP_FOOTPRINT.minY - keepPad));
        const botD = Math.abs(KEEP_FOOTPRINT.maxY + keepPad - u.y);
        const minD = Math.min(leftD, rightD, topD, botD);
        const pushFactor = Math.min(1, dt * 14);
        if (minD === leftD) u.x += (KEEP_FOOTPRINT.minX - keepPad - 2 - u.x) * pushFactor;
        else if (minD === rightD) u.x += (KEEP_FOOTPRINT.maxX + keepPad + 2 - u.x) * pushFactor;
        else if (minD === topD) u.y += (KEEP_FOOTPRINT.minY - keepPad - 2 - u.y) * pushFactor;
        else u.y += (KEEP_FOOTPRINT.maxY + keepPad + 2 - u.y) * pushFactor;
      }
      for (const t of this.enemyTowers) {
        if (t.hp <= 0) continue;
        const minDist = u.radius + t.radius;
        const dx = u.x - t.x;
        const dy = u.y - t.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < minDist * minDist) {
          const dist = Math.sqrt(dSq);
          const nx = dist > 0.001 ? dx / dist : 0;
          const ny = dist > 0.001 ? dy / dist : 1;
          const push = (minDist - dist) * Math.min(1, dt * 14);
          u.x += nx * push;
          u.y += ny * push;
          if (Math.abs(dx) < 8 && ((u.team === 'enemy' && dy < 0) || (u.team === 'player' && dy > 0))) {
            u.x += (dx >= 0 ? 1 : -1) * 48 * dt;
          }
        }
      }
      u.y = Math.max(ENEMY_GATE_PORTAL_Y - 12, Math.min(DEPLOY_MAX_Y, u.y));
    }
  }

  private updateProjectiles(dt: number): void {
    this.syncUnitCachesIfDirty();
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      // Time Warp freezes enemy projectiles
      if (p.team === 'enemy' && this.timeWarpTimer > 0) continue;

      p.progress += dt / Math.max(0.05, p.duration);
      if (p.targetTowerId) {
        const tw = this.enemyTowers.find((et) => et.id === p.targetTowerId && et.hp > 0);
        if (tw) {
          p.targetX = tw.x;
          p.targetY = tw.y - 14;
        }
      } else if (p.targetKeg) {
        if (this.volatileKeg && !this.volatileKeg.exploded && this.volatileKeg.hp > 0) {
          p.targetX = this.volatileKeg.x;
          p.targetY = this.volatileKeg.y - 12;
        }
      } else if (p.targetCacheId) {
        const cc = this.caches.find((c) => c.id === p.targetCacheId && c.hp > 0);
        if (cc) {
          p.targetX = cc.x;
          p.targetY = cc.y - 12;
        }
      } else if (p.targetPlayerBuildingId) {
        const bd = this.buildings.find((b) => b.id === p.targetPlayerBuildingId && b.hp > 0);
        if (bd) {
          p.targetX = bd.x;
          p.targetY = bd.y - 16;
        }
      } else if (p.targetUnitId) {
        const t = this.getUnitById(p.targetUnitId);
        if (t && t.hp > 0) {
          p.targetX = t.x;
          p.targetY = t.y - 16;
        }
      }
      p.x = p.startX + (p.targetX - p.startX) * Math.min(1, p.progress);
      p.y =
        p.startY +
        (p.targetY - p.startY) * Math.min(1, p.progress) -
        Math.sin(Math.min(1, p.progress) * Math.PI) * 28;

      if (p.progress >= 1) {
        const attacker = p.attackerId ? this.getUnitById(p.attackerId) : undefined;
        const attackerSnap =
          p.attackerCardId ||
          p.attackerFaction ||
          p.mutationIgnite ||
          p.bonusMarks ||
          p.bonusVsBurnMult ||
          p.appliesShatter
            ? {
                team: p.team,
                cardId: p.attackerCardId ?? attacker?.cardId,
                faction: p.attackerFaction ?? attacker?.faction,
                isRanged: attacker?.isRanged ?? true,
                attackRange: attacker?.attackRange ?? 230,
                damage: attacker?.damage ?? p.damage,
                mutationIgnite: p.mutationIgnite ?? attacker?.mutationIgnite,
                bonusMarks: p.bonusMarks,
                bonusVsBurnMult: p.bonusVsBurnMult,
                appliesShatter: p.appliesShatter,
              }
            : undefined;
        const oppUnits = p.team === 'player' ? this.enemyUnits : this.playerUnits;
        if (p.isHeal && p.targetUnitId) {
          const ally = this.getUnitById(p.targetUnitId);
          if (ally && ally.team === p.team && ally.hp > 0) {
            const healAmt = Math.round(
              p.damage *
                (1 + 0.18 * this.getPerkLevel('role_field_medic') + 0.25 * this.getPerkLevel('human_divine_mend'))
            );
            this.healAlliedUnit(ally, healAmt);
            const mendLv = this.getPerkLevel('human_divine_mend');
            if (mendLv > 0) {
              ally.hasteTimer = Math.max(ally.hasteTimer, Math.min(2.5, mendLv * 0.5 + 0.5));
            }
            if (attacker?.cardId === 'royal_cleric' && (this.save.cardLevels.royal_cleric ?? 1) >= 3) {
              const shieldAmt = Math.round(ally.maxHp * 0.12 * this.getCrownOfDawnMult());
              ally.shieldHp = Math.max(ally.shieldHp, shieldAmt);
              ally.maxShieldHp = Math.max(ally.maxShieldHp, shieldAmt);
            }
            soundEngine.playHeal();
            this.spawnRing(ally.x, ally.y - 8, 28, '#ffe082', 2.5);
          }
        } else if (p.damage > 0) {
          const pStyle = this.resolveProjectileStyle(p);
          const dmgType: DamageSoundType =
            p.damageType ??
            (pStyle === 'ember_bolt'
              ? 'fire'
              : pStyle === 'arcane_bolt' || pStyle === 'sunbolt'
              ? 'arcane'
              : pStyle === 'boulder'
              ? 'blunt'
              : 'pierce');
          if (p.targetTowerId) {
            const tw = this.enemyTowers.find((et) => et.id === p.targetTowerId && et.hp > 0);
            if (tw) {
              this.damageEnemyTower(tw, p.damage, dmgType);
              if (p.splashRadius > 0 && p.team === 'player') {
                if (pStyle === 'boulder' || pStyle === 'sunbolt') {
                  soundEngine.playBombardImpact();
                } else if (pStyle === 'ember_bolt') {
                  soundEngine.playFireball();
                }
                this.spawnStarburst(
                  tw.x,
                  tw.y - 12,
                  p.splashRadius * 0.72,
                  pStyle === 'boulder' ? '#d7ccc8' : pStyle === 'sunbolt' ? '#ffd54f' : '#ff9842',
                  10
                );
                const baseSplashDmg = Math.round(
                  (p.damage / Math.max(1, p.gateDmgMult ?? 1)) * 0.65
                );
                for (let j = 0; j < oppUnits.length; j++) {
                  const other = oppUnits[j];
                  if (other.hp <= 0) continue;
                  if (Math.hypot(other.x - tw.x, other.y - tw.y) <= p.splashRadius + other.radius) {
                    let okbX = 0;
                    let okbY = 0;
                    if (p.knockbackForce && p.knockbackForce > 0) {
                      const dx = other.x - tw.x;
                      const dy = other.y - tw.y;
                      const d = Math.max(1, Math.hypot(dx, dy));
                      const kbMag = p.knockbackForce / Math.max(0.7, other.mass);
                      okbX = (dx / d) * kbMag;
                      okbY = (dy / d) * kbMag;
                    }
                    this.damageUnit(
                      other,
                      baseSplashDmg,
                      okbX,
                      okbY,
                      attacker,
                      false,
                      dmgType,
                      attackerSnap
                    );
                  }
                }
              }
            }
          } else if (p.targetKeg) {
            if (this.volatileKeg && !this.volatileKeg.exploded && this.volatileKeg.hp > 0) {
              this.damageVolatileKeg(p.damage, dmgType);
            }
          } else if (p.targetCacheId) {
            const cc = this.caches.find((c) => c.id === p.targetCacheId && c.hp > 0);
            if (cc) {
              cc.hp -= p.damage;
              cc.hitFlash = 0.14;
              soundEngine.playCombatHit(dmgType, 'wood', { heavy: p.damage >= 45 });
            }
          } else if (p.targetPlayerBuildingId) {
            const bd = this.buildings.find((b) => b.id === p.targetPlayerBuildingId && b.hp > 0);
            if (bd) {
              const siegeMult =
                p.team === 'enemy' &&
                attacker &&
                (attacker.isSapper || attacker.unitKind === 'sapper' || attacker.targetGateOnly) &&
                this.hasCurse('curse_siege_pressure')
                  ? 1.4
                  : 1;
              bd.hp -= Math.round(p.damage * siegeMult);
              bd.hitFlash = 0.14;
              soundEngine.playCombatHit(dmgType, 'wood', {
                heavy: p.damage >= 45,
                isAllyTarget: true,
              });
              if (p.splashRadius > 0) {
                if (pStyle === 'boulder' || pStyle === 'sunbolt') {
                  soundEngine.playBombardImpact();
                } else if (pStyle === 'ember_bolt') {
                  soundEngine.playFireball();
                }
                this.spawnStarburst(
                  bd.x,
                  bd.y - 12,
                  p.splashRadius * 0.72,
                  pStyle === 'boulder' ? '#d7ccc8' : pStyle === 'sunbolt' ? '#ffd54f' : '#ff9842',
                  10
                );
                for (let j = 0; j < oppUnits.length; j++) {
                  const other = oppUnits[j];
                  if (other.hp <= 0) continue;
                  if (Math.hypot(other.x - bd.x, other.y - bd.y) <= p.splashRadius) {
                    this.damageUnit(
                      other,
                      Math.round(p.damage * 0.65),
                      0,
                      0,
                      attacker,
                      false,
                      dmgType,
                      attackerSnap
                    );
                  }
                }
                if (p.team === 'enemy') {
                  for (const otherB of this.buildings) {
                    if (otherB.id === bd.id || otherB.hp <= 0) continue;
                    if (Math.hypot(otherB.x - bd.x, otherB.y - bd.y) <= p.splashRadius) {
                      otherB.hp -= Math.round(p.damage * 0.65);
                      otherB.hitFlash = 0.14;
                    }
                  }
                }
              }
            }
          } else if (p.targetBuilding === 'gate') {
            this.damageGate(p.damage, dmgType);
            if (p.splashRadius > 0 && p.team === 'player') {
              if (pStyle === 'boulder' || pStyle === 'sunbolt') {
                soundEngine.playBombardImpact();
              } else if (pStyle === 'ember_bolt') {
                soundEngine.playFireball();
              }
              const gx = p.targetX;
              const gy = ENEMY_GATE_PORTAL_Y;
              this.spawnStarburst(
                gx,
                gy,
                p.splashRadius * 0.72,
                pStyle === 'boulder' ? '#d7ccc8' : pStyle === 'sunbolt' ? '#ffd54f' : '#ff9842',
                10
              );
              const baseSplashDmg = Math.round(
                (p.damage / Math.max(1, p.gateDmgMult ?? 1)) * 0.65
              );
              for (let j = 0; j < oppUnits.length; j++) {
                const other = oppUnits[j];
                if (other.hp <= 0) continue;
                if (Math.hypot(other.x - gx, other.y - gy) <= p.splashRadius + other.radius) {
                  let okbX = 0;
                  let okbY = 0;
                  if (p.knockbackForce && p.knockbackForce > 0) {
                    const dx = other.x - gx;
                    const dy = other.y - gy;
                    const d = Math.max(1, Math.hypot(dx, dy));
                    const kbMag = p.knockbackForce / Math.max(0.7, other.mass);
                    okbX = (dx / d) * kbMag;
                    okbY = (dy / d) * kbMag;
                  }
                  this.damageUnit(
                    other,
                    baseSplashDmg,
                    okbX,
                    okbY,
                    attacker,
                    false,
                    dmgType,
                    attackerSnap
                  );
                }
              }
            }
          } else if (p.targetBuilding === 'keep') {
            const siegeMult =
              p.team === 'enemy' &&
              attacker &&
              (attacker.isSapper || attacker.unitKind === 'sapper' || attacker.targetGateOnly) &&
              this.hasCurse('curse_siege_pressure')
                ? 1.4
                : 1;
            this.damageKeep(Math.round(p.damage * siegeMult), dmgType);
          } else if (p.targetUnitId) {
            const t = this.getUnitById(p.targetUnitId);
            if (t && t.hp > 0) {
              if (
                p.team === 'enemy' &&
                t.team === 'player' &&
                t.faction === 'solar' &&
                t.phalanxLinked &&
                t.testudoDeflectCd <= 0 &&
                this.getPerkLevel('asc_spartan_testudo_deflect') > 0
              ) {
                t.testudoDeflectCd = 4.0;
                this.spawnRing(t.x, t.y - 12, 34, '#f5b942', 3);
                this.spawnFloatingText(t.x, t.y - 38, 'DEFLECT!', '#ffd066');
                soundEngine.playCombatHit('pierce', 'shield', { isAllyTarget: true });
                if (attacker && attacker.hp > 0) {
                  const rDist = Math.hypot(attacker.x - t.x, attacker.y - t.y);
                  this.projectiles.push({
                    team: 'player',
                    x: t.x,
                    y: t.y - 18,
                    startX: t.x,
                    startY: t.y - 18,
                    targetX: attacker.x,
                    targetY: attacker.y - 14,
                    targetUnitId: attacker.id,
                    attackerId: t.id,
                    isProc: true,
                    kind: 'arrow',
                    style: 'sunbolt',
                    damageType: 'pierce',
                    progress: 0,
                    duration: Math.max(0.12, rDist / 650),
                    damage: Math.round(t.damage * 0.75),
                    slowFactor: 0,
                    slowDuration: 0,
                    splashRadius: 0,
                  });
                }
                this.projectiles.splice(i, 1);
                continue;
              }
              const empowered = Boolean(
                p.isEmpoweredPyro || (p.attackerFaction === 'pyre' && p.splashRadius >= 85)
              );
              let primaryKbX = 0;
              let primaryKbY = p.knockbackY ?? 0;
              if (p.attackerCardId === 'orc_bombardier' && p.knockbackForce && p.knockbackForce > 0) {
                const fdx = t.x - p.startX;
                const fdy = t.y - p.startY;
                const fd = Math.max(1, Math.hypot(fdx, fdy));
                const kbMag = p.knockbackForce / Math.max(0.7, t.mass);
                primaryKbX = (fdx / fd) * kbMag;
                primaryKbY = (fdy / fd) * kbMag;
              }
              if (p.isProc) {
                this.applyMitigatedProcDamage(t, p.damage, { applyShatter: true });
                if (p.isPhantomProc) {
                  t.markStacks = Math.min(3, t.markStacks + 1);
                }
              } else {
                this.damageUnit(
                  t,
                  p.damage,
                  primaryKbX,
                  primaryKbY,
                  attacker,
                  empowered,
                  dmgType,
                  attackerSnap
                );
              }
              if (p.burnDps && p.burnDps > 0 && p.burnDuration && p.burnDuration > 0) {
                t.burnTimer = Math.max(t.burnTimer, p.burnDuration);
                t.burnDps = Math.max(t.burnDps, p.burnDps);
              }
              if (p.slowFactor > 0) {
                t.slowFactor = Math.max(t.slowFactor, p.slowFactor);
                t.slowTimer = Math.max(t.slowTimer, p.slowDuration);
              }
              if (
                p.team === 'player' &&
                (p.attackerCardId === 'wiz_arcanist' || p.attackerCardId === 'wiz_pyro') &&
                (p.chainCount ?? 0) > 0 &&
                (p.chainDmgMult ?? 0) > 0
              ) {
                const isPyroChain = p.attackerCardId === 'wiz_pyro';
                const maxChains = p.chainCount ?? 1;
                const chainDmg = Math.round(p.damage * (p.chainDmgMult ?? 0.5));
                const chainRadiusSq = isPyroChain ? 130 * 130 : 140 * 140;
                const candidates: Array<{ unit: BattleUnit; dSq: number }> = [];
                for (let j = 0; j < oppUnits.length; j++) {
                  const near = oppUnits[j];
                  if (near.id === t.id || near.hp <= 0) continue;
                  const dx = near.x - t.x;
                  const dy = near.y - t.y;
                  const dSq = dx * dx + dy * dy;
                  if (dSq <= chainRadiusSq) {
                    candidates.push({ unit: near, dSq });
                  }
                }
                candidates.sort((a, b) => a.dSq - b.dSq);
                const count = Math.min(maxChains, candidates.length);
                for (let c = 0; c < count; c++) {
                  const near = candidates[c].unit;
                  this.applyMitigatedProcDamage(near, chainDmg, { applyShatter: true });
                  if (isPyroChain) {
                    near.burnTimer = Math.max(near.burnTimer, 2.5);
                    near.burnDps = Math.max(near.burnDps, Math.max(6, Math.round(p.damage * 0.25)));
                  }
                  this.spawnRing(near.x, near.y - 10, 30, isPyroChain ? '#ff8a42' : '#7eeeff', 2.5);
                  this.spawnStarburst(near.x, near.y - 12, 22, isPyroChain ? '#ffe082' : '#c8a6ff', 6);
                  for (let s = 1; s < 4; s++) {
                    const frac = s / 4;
                    this.pushParticle({
                      x: t.x + (near.x - t.x) * frac + (Math.random() - 0.5) * 10,
                      y: t.y - 14 + (near.y - t.y) * frac + (Math.random() - 0.5) * 10,
                      vx: 0,
                      vy: -12,
                      life: 0.22,
                      maxLife: 0.22,
                      color: isPyroChain ? '#ff8a42' : '#7eeeff',
                      size: 4.5,
                    });
                  }
                }
                if (isPyroChain) {
                  t.burnTimer = Math.max(t.burnTimer, 2.5);
                  t.burnDps = Math.max(t.burnDps, Math.max(6, Math.round(p.damage * 0.25)));
                }
              }
              if (
                p.isEmpoweredPyro &&
                isCardAwakened('wiz_pyro', this.save) &&
                getCardAspectChoice('wiz_pyro', this.save) === 'B'
              ) {
                this.spawnRing(t.x, t.y, 85, '#ffe082', 4.5);
                this.spawnStarburst(t.x, t.y, 68, '#ff8a42', 10);
                this.spawnFloatingText(t.x, t.y - 46, 'PHOENIX NOVA!', '#ffe082');
                for (let j = 0; j < this.playerUnits.length; j++) {
                  const ally = this.playerUnits[j];
                  if (ally.hp <= 0) continue;
                  if (Math.hypot(ally.x - t.x, ally.y - t.y) <= 85 + ally.radius) {
                    this.healAlliedUnit(ally, ally.maxHp * 0.12);
                  }
                }
                for (let j = 0; j < oppUnits.length; j++) {
                  const foe = oppUnits[j];
                  if (foe.hp <= 0) continue;
                  if (Math.hypot(foe.x - t.x, foe.y - t.y) <= 85 + foe.radius) {
                    foe.burnTimer = Math.max(foe.burnTimer, 3.5);
                    foe.burnDps = Math.max(foe.burnDps, Math.max(8, Math.round(p.damage * 0.22)));
                  }
                }
              }
              if (p.splashRadius > 0) {
                if (pStyle === 'ember_bolt') {
                  soundEngine.playFireball();
                } else if (pStyle === 'sunbolt' || pStyle === 'boulder') {
                  soundEngine.playBombardImpact();
                }
                this.spawnStarburst(
                  t.x,
                  t.y - 14,
                  p.splashRadius * 0.72,
                  pStyle === 'boulder'
                    ? '#d7ccc8'
                    : pStyle === 'sunbolt'
                    ? '#ffd54f'
                    : pStyle === 'axe'
                    ? '#ffe694'
                    : '#ff9842',
                  10
                );
                for (let j = 0; j < oppUnits.length; j++) {
                  const other = oppUnits[j];
                  if (other.id === t.id || other.hp <= 0) continue;
                  if (Math.hypot(other.x - t.x, other.y - t.y) <= p.splashRadius) {
                    let okbX = 0;
                    let okbY = 0;
                    if (p.knockbackForce && p.knockbackForce > 0) {
                      const dx = other.x - t.x;
                      const dy = other.y - t.y;
                      const d = Math.max(1, Math.hypot(dx, dy));
                      const kbMag = p.knockbackForce / Math.max(0.7, other.mass);
                      okbX = (dx / d) * kbMag;
                      okbY = (dy / d) * kbMag;
                    }
                    if (p.knockbackY && p.knockbackY !== 0 && p.attackerCardId !== 'orc_bombardier') {
                      okbY = Math.max(-180, okbY + p.knockbackY * 0.75);
                    }
                    this.damageUnit(
                      other,
                      Math.round(p.damage * 0.65),
                      okbX,
                      okbY,
                      attacker,
                      empowered,
                      dmgType,
                      attackerSnap
                    );
                  }
                }
                if (p.team === 'player') {
                  for (const c of this.caches) {
                    if (c.hp <= 0) continue;
                    if (Math.hypot(c.x - t.x, c.y - t.y) <= p.splashRadius + c.radius) {
                      c.hp -= Math.round(p.damage * 0.65);
                      c.hitFlash = 0.14;
                      soundEngine.playCombatHit(dmgType, 'wood', { heavy: p.damage >= 65 });
                    }
                  }
                  if (p.attackerCardId === 'orc_bombardier') {
                    const structSplashDmg = Math.round(
                      p.damage * 0.65 * (p.gateDmgMult ?? 1)
                    );
                    for (const tw of this.enemyTowers) {
                      if (tw.hp <= 0) continue;
                      if (Math.hypot(tw.x - t.x, tw.y - t.y) <= p.splashRadius + tw.radius) {
                        this.damageEnemyTower(tw, structSplashDmg, dmgType);
                      }
                    }
                    if (
                      Math.hypot(420 - t.x, ENEMY_GATE_Y - t.y) <= p.splashRadius + 80 ||
                      t.y - p.splashRadius <= ENEMY_GATE_PORTAL_Y + 12
                    ) {
                      this.damageGate(structSplashDmg, dmgType);
                    }
                  }
                }
                if (p.team === 'player' && this.volatileKeg && !this.volatileKeg.exploded && this.volatileKeg.hp > 0) {
                  if (Math.hypot(this.volatileKeg.x - t.x, this.volatileKeg.y - t.y) <= p.splashRadius + this.volatileKeg.radius) {
                    this.damageVolatileKeg(Math.round(p.damage * 0.65), dmgType);
                  }
                }
                if (p.team === 'enemy') {
                  for (const otherB of this.buildings) {
                    if (otherB.hp <= 0) continue;
                    if (Math.hypot(otherB.x - t.x, otherB.y - t.y) <= p.splashRadius) {
                      otherB.hp -= Math.round(p.damage * 0.65);
                      otherB.hitFlash = 0.14;
                    }
                  }
                }
                if (p.team === 'player' && empowered && this.getSynergyTier('pyre') >= 4) {
                  this.bannerZones.push({
                    x: t.x,
                    y: t.y,
                    radius: 72,
                    life: 3.0,
                    maxLife: 3.0,
                    pulseTimer: 0.4,
                    kind: 'ember',
                    dps: Math.round(p.damage * 0.25),
                  });
                }
              } else if (p.isPiercing) {
                const forwardDir = p.targetY >= p.startY ? 1 : -1;
                const pierceCap = p.pierceCap ?? (p.pierceMult !== undefined ? 1 : 2);
                const pierceDmg = Math.round(p.damage * (p.pierceMult ?? 0.8));
                let pierced = 0;
                for (let j = 0; j < oppUnits.length; j++) {
                  const other = oppUnits[j];
                  if (other.id === t.id || other.hp <= 0) continue;
                  if (
                    (other.y - t.y) * forwardDir > 0 &&
                    Math.abs(other.x - t.x) <= 45 &&
                    Math.hypot(other.x - t.x, other.y - t.y) <= 95 &&
                    pierced < pierceCap
                  ) {
                    this.damageUnit(
                      other,
                      pierceDmg,
                      0,
                      0,
                      attacker,
                      false,
                      dmgType,
                      attackerSnap
                    );
                    if (p.slowFactor > 0) {
                      other.slowFactor = Math.max(other.slowFactor, p.slowFactor);
                      other.slowTimer = Math.max(other.slowTimer, p.slowDuration);
                    }
                    pierced++;
                  }
                }
              }
            }
          }
        }
        this.projectiles.splice(i, 1);
      }
    }
  }

  private onWaveCleared(gateBreaker: boolean): void {
    if (gateBreaker) {
      this.gatesBrokenThisRun++;
      this.spawnRing(420, ENEMY_GATE_Y, 260, '#ffd54f', 8);
      this.spawnStarburst(420, ENEMY_GATE_Y, 130, '#fff3b0', 12);
      this.spawnFloatingText(420, ENEMY_GATE_Y + 20, 'GATE BROKEN! +25%', '#ffd54f');
      this.triggerShake(0.3, 8);
      for (let i = this.units.length - 1; i >= 0; i--) {
        const u = this.units[i];
        if (u.team === 'enemy') {
          this.onUnitDefeated(u);
          this.units.splice(i, 1);
        }
      }
      this.pendingSpawns = [];
    }

    const cleared = this.waveNumber;
    this.victoryHopUnits = [];
    for (const u of this.units) {
      if (u.team === 'player' && u.hp > 0) {
        this.spawnDustBurst(u.x, u.y, 6, '#b8e0ff');
        if (cleared < 100) {
          this.victoryHopUnits.push({
            x: u.x,
            y: u.y,
            drawSize: u.drawSize,
            spriteKey: u.walkSpriteKey,
            fallbackKey: u.fallbackWalkKey,
            facingLeft: u.facingLeft,
            life: 1.4,
            maxLife: 1.4,
            bouncePhase: this.vfxRand() * Math.PI * 2,
          });
          this.spawnDustBurst(u.x, u.y + 4, 4, '#ffe082');
        }
      }
    }
    for (const t of this.enemyTowers) {
      if (t.hp > 0) {
        this.spawnDustBurst(t.x, t.y, 12, '#d7ccc8');
        this.spawnRing(t.x, t.y, 70, '#d7ccc8', 4);
      }
    }
    this.enemyTowers = [];
    this.units = [];
    this.playerUnits.length = 0;
    this.enemyUnits.length = 0;
    this.unitById.clear();
    this.renderSortedUnits.length = 0;
    this.projectiles = [];
    this.pendingEchoSpells = [];
    this.pendingSpellImpacts = [];
    this.dropVfx = [];
    this.lanesOpenedBanner = null;
    this.resetArenaMechanics();

    this.wavesClearedThisRun++;
    const prevBest = this.bestWaveSoFar;
    if (cleared > this.bestWaveSoFar) {
      this.bestWaveSoFar = cleared;
    }
    const checkpointNewlyUnlocked = cleared % 10 === 0 && cleared <= 90 && prevBest < cleared;
    if (checkpointNewlyUnlocked) {
      this.checkpointsUnlocked.add(cleared);
    }

    // Calculate Rewards
    const mult =
      this.getTreasuryMultiplier() *
      (gateBreaker ? 1.25 + 0.06 * this.getPerkLevel('siege_breaker') : 1);
    const satchelMult = this.getSatchelMult();
    const curseLootMult = this.getCurseLootMultiplier();
    const waveLoot: Resources = {
      coins: Math.round(this.currentWave.waveReward.coins * mult * satchelMult * curseLootMult),
      wood: Math.round(this.currentWave.waveReward.wood * mult * satchelMult * curseLootMult),
      stone: Math.round(this.currentWave.waveReward.stone * mult * satchelMult * curseLootMult),
      gems:
        this.currentWave.waveReward.gems > 0 && this.activeCurses.length > 0
          ? Math.ceil(this.currentWave.waveReward.gems * mult * curseLootMult)
          : Math.round(this.currentWave.waveReward.gems * mult),
    };

    const gatePlunder: Resources = { coins: 0, wood: 0, stone: 0, gems: 0 };
    if (gateBreaker) {
      const gateScale =
        (1 + (this.waveNumber - 1) * 0.04) *
        (this.def.lootMultiplier ?? 1) *
        this.getTreasuryMultiplier();
      const r = Math.random();
      let plunderLabel = '';
      if (r < 0.35) {
        gatePlunder.wood = Math.max(1, Math.round((7 + Math.random() * 5) * gateScale * satchelMult * curseLootMult));
        plunderLabel = `+${gatePlunder.wood} WOOD`;
      } else if (r < 0.70) {
        gatePlunder.stone = Math.max(1, Math.round((6 + Math.random() * 5) * gateScale * satchelMult * curseLootMult));
        plunderLabel = `+${gatePlunder.stone} STONE`;
      } else {
        gatePlunder.coins = Math.max(1, Math.round((18 + Math.random() * 12) * gateScale * satchelMult * curseLootMult));
        plunderLabel = `+${gatePlunder.coins} COINS`;
      }
      if (this.currentWave.isBoss || this.currentWave.isMiniboss || Math.random() < 0.2) {
        gatePlunder.gems =
          this.activeCurses.length > 0 ? Math.ceil(1 * curseLootMult) : 1;
        plunderLabel += ` · +${gatePlunder.gems} GEM${gatePlunder.gems > 1 ? 'S' : ''}`;
      }
      this.harvested.coins += gatePlunder.coins;
      this.harvested.wood += gatePlunder.wood;
      this.harvested.stone += gatePlunder.stone;
      this.harvested.gems += gatePlunder.gems;
      this.spawnFloatingText(420, ENEMY_GATE_Y + 46, `GATE PLUNDER! ${plunderLabel}`, '#ffd54f');
    }

    let chestLoot: Resources | null = null;
    if (this.currentWave.bossChestReward) {
      chestLoot = {
        coins: Math.round(this.currentWave.bossChestReward.coins * this.getTreasuryMultiplier() * satchelMult * curseLootMult),
        wood: Math.round(this.currentWave.bossChestReward.wood * this.getTreasuryMultiplier() * satchelMult * curseLootMult),
        stone: Math.round(this.currentWave.bossChestReward.stone * this.getTreasuryMultiplier() * satchelMult * curseLootMult),
        gems:
          this.currentWave.bossChestReward.gems > 0 && this.activeCurses.length > 0
            ? Math.ceil(this.currentWave.bossChestReward.gems * this.getTreasuryMultiplier() * curseLootMult)
            : Math.round(this.currentWave.bossChestReward.gems * this.getTreasuryMultiplier()),
      };
      let relicFoundId: string | null = null;
      if (this.currentWave.isBoss && cleared > 20) {
        const unowned = getRelicsForWorld(this.expeditionId).filter(
          (r) => !(r.id in this.ownedRelicsSnapshot)
        );
        if (unowned.length > 0) {
          const guaranteed = cleared >= 50 && this.relicPityCounter >= 4;
          const chance = getRelicDropChance(cleared, this.activeCurses.length, true);
          if (guaranteed || Math.random() < chance) {
            const relic = unowned[Math.floor(Math.random() * unowned.length)];
            relicFoundId = relic.id;
            this.ownedRelicsSnapshot[relic.id] = 1;
            this.relicPityCounter = 0;
            this.relicsFoundThisRun.push(relic.id);
            this.callbacks.onRelicFound?.(relic.id, 1, true, 0);
          } else if (cleared >= 50) {
            this.relicPityCounter++;
          }
        }
      }
      this.bossChest = {
        waveNumber: cleared,
        resources: chestLoot,
        checkpointNewlyUnlocked,
        relicFoundId,
      };
      this.harvested.coins += chestLoot.coins;
      this.harvested.wood += chestLoot.wood;
      this.harvested.stone += chestLoot.stone;
      this.harvested.gems += chestLoot.gems;
    } else {
      this.bossChest = null;
    }

    if (
      !this.currentWave.isBoss &&
      !this.currentWave.isMiniboss &&
      this.waveElapsed < 24 &&
      cleared < 100
    ) {
      this.swiftClearManaBonus = 0.5;
      this.spawnFloatingText(420, 620, 'SWIFT CLEAR! +0.5 MANA', '#38bdf8');
    } else {
      this.swiftClearManaBonus = 0;
    }

    this.harvested.coins += waveLoot.coins;
    this.harvested.wood += waveLoot.wood;
    this.harvested.stone += waveLoot.stone;
    this.harvested.gems += waveLoot.gems;
    this.lastWaveHarvest = {
      resources: {
        coins: waveLoot.coins + this.currentWavePlunder.coins + gatePlunder.coins,
        wood: waveLoot.wood + this.currentWavePlunder.wood + gatePlunder.wood,
        stone: waveLoot.stone + this.currentWavePlunder.stone + gatePlunder.stone,
        gems: waveLoot.gems + this.currentWavePlunder.gems + gatePlunder.gems,
      },
      gateBreaker,
    };
    this.runScore += 80 + cleared * 12 + (gateBreaker ? 45 : 0);
    soundEngine.playHarvest();
    if (gateBreaker && typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
      window.setTimeout(() => {
        soundEngine.playPlunderDrop(gatePlunder.gems > 0);
      }, 150);
    }

    // Auto-save checkpoint between waves
    if (cleared < 100) {
      const unbankedDelta = this.consumeUnbankedDelta();
      this.callbacks.onWaveCheckpoint(
        this.buildCheckpoint(cleared + 1),
        cleared,
        this.currentWave.isBoss,
        unbankedDelta,
        this.relicPityCounter
      );
    }

    if (cleared >= 100) {
      soundEngine.playVictory();
      this.finishRun(true, false);
      return;
    }

    this.waveBanner = null;
    this.waveClearGateBreaker = gateBreaker;
    this.waveClearTransitionTimer = 1.4;
    this.phase = 'wave_clear';
    this.selectedHandIndex = null;
    this.draggingHandIndex = null;
    this.pushHudSnapshot();
  }

  private fireTurretBuildingShot(b: DeployedBuilding): boolean {
    let target: BattleUnit | null = null;
    let bestDist = b.range;
    for (let j = 0; j < this.enemyUnits.length; j++) {
      const foe = this.enemyUnits[j];
      if (foe.hp <= 0) continue;
      const d = Math.hypot(foe.x - b.x, foe.y - b.y);
      if (d <= bestDist + foe.radius) {
        bestDist = d;
        target = foe;
      }
    }
    if (!target) return false;
    const dist = Math.hypot(target.x - b.x, target.y - b.y);
    if (b.kind === 'sniper') {
      soundEngine.playUnitAttack('bow', true);
      target.markStacks = Math.min(3, target.markStacks + (b.level >= 3 ? 2 : 1));
      this.projectiles.push({
        team: 'player',
        x: b.x,
        y: b.y - 42,
        startX: b.x,
        startY: b.y - 42,
        targetX: target.x,
        targetY: target.y - 16,
        targetUnitId: target.id,
        kind: 'arrow',
        style: 'arrow',
        damageType: 'pierce',
        progress: 0,
        duration: Math.max(0.12, dist / 760),
        damage: b.damage,
        slowFactor: 0,
        slowDuration: 0,
        splashRadius: 0,
      });
    } else {
      soundEngine.playUnitAttack('arcane', true);
      if (b.level >= 3) {
        target.shatterTimer = Math.max(target.shatterTimer, 4.0);
      }
      this.projectiles.push({
        team: 'player',
        x: b.x,
        y: b.y - 38,
        startX: b.x,
        startY: b.y - 38,
        targetX: target.x,
        targetY: target.y - 16,
        targetUnitId: target.id,
        kind: 'arcane',
        style: 'sunbolt',
        damageType: 'arcane',
        progress: 0,
        duration: Math.max(0.18, dist / 500),
        damage: b.damage,
        slowFactor: 0,
        slowDuration: 0,
        splashRadius: b.splashRadius,
      });
    }
    return true;
  }

  private updateBuildings(dt: number): void {
    for (let i = this.buildings.length - 1; i >= 0; i--) {
      const b = this.buildings[i];
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
      b.elapsed += dt;
      // Lifetime HP decay (like Clash Royale structures)
      b.hp -= (b.maxHp / Math.max(4, b.duration)) * dt;

      b.pulseTimer -= dt;
      if (b.pulseTimer <= 0 && b.hp > 0) {
        b.pulseTimer = b.pulseInterval;
        b.pulseCount++;

        if (b.kind === 'shrine') {
          const medicShieldMult = 1 + 0.1 * this.getPerkLevel('role_field_medic');
          const crownDawnMult = this.getCrownOfDawnMult();
          const shieldPct = b.level >= 3 ? 0.16 : 0.12;
          const mendLv = this.getPerkLevel('human_divine_mend');
          const mendHasteDur = mendLv > 0 ? Math.min(2.5, mendLv * 0.5 + 0.5) : 0;
          let healedAny = false;
          for (let j = 0; j < this.playerUnits.length; j++) {
            const ally = this.playerUnits[j];
            if (ally.hp <= 0) continue;
            if (Math.hypot(ally.x - b.x, ally.y - b.y) <= b.range) {
              this.healAlliedUnit(ally, b.damage);
              this.grantAlliedShield(ally, ally.maxHp * shieldPct * medicShieldMult, {
                cap: Math.round(ally.maxHp * 0.45 * crownDawnMult),
              });
              if (mendHasteDur > 0) ally.hasteTimer = Math.max(ally.hasteTimer, mendHasteDur);
              healedAny = true;
            }
          }
          if (healedAny) soundEngine.playHeal();
          this.spawnRing(b.x, b.y, b.range * 0.85, '#ffe082', 3);
        } else if (b.kind === 'spawner') {
          const gobStats = getCardStatsAtLevel('goblin_swarm', this.save.cardLevels.goblin_swarm ?? 1);
          const count = b.pulseCount === 1 && b.level >= 3 ? 3 : 2;
          this.spawnPlayerCardUnits('goblin_swarm', b.lane, b.x, b.y - 26, {
            ...gobStats,
            spawnCount: count,
          });
          soundEngine.playSpawnerTick('orcs');
          this.spawnRing(b.x, b.y - 16, 48, '#6ec44f', 2.5);
        } else if (b.kind === 'sniper' || b.kind === 'splash') {
          if (!this.fireTurretBuildingShot(b)) {
            b.pulseTimer = 0.25;
          }
        } else if (b.kind === 'manawell') {
          this.mana = Math.min(this.maxMana, this.mana + 1);
          soundEngine.playArcane();
          this.spawnRing(b.x, b.y, b.range * 0.72, '#ff9842', 3);
          this.spawnFloatingText(b.x, b.y - 52, '+1 MANA', '#7eeeff');
          const chargeAmt = b.level >= 3 ? 2 : 1;
          for (let j = 0; j < this.playerUnits.length; j++) {
            const ally = this.playerUnits[j];
            if (ally.faction !== 'pyre' || ally.hp <= 0) continue;
            if (Math.hypot(ally.x - b.x, ally.y - b.y) <= b.range) {
              ally.arcaneCharges = Math.min(3, ally.arcaneCharges + chargeAmt);
            }
          }
        }
      }

      if (b.hp <= 0 || b.elapsed >= b.duration) {
        this.spawnDustBurst(b.x, b.y, 12, '#d7ccc8');
        if (b.cardId === 'orc_hut' && b.level >= 5) {
          const gobStats = getCardStatsAtLevel('goblin_swarm', this.save.cardLevels.goblin_swarm ?? 1);
          this.spawnPlayerCardUnits('goblin_swarm', b.lane, b.x, b.y, { ...gobStats, spawnCount: 2 });
        } else if (b.cardId === 'wiz_manawell' && b.level >= 5) {
          this.mana = Math.min(this.maxMana, this.mana + 1);
          this.spawnFloatingText(b.x, b.y - 36, '+1 MANA', '#7eeeff');
        }
        if (b.spawnGuardsOnExpire) {
          const guardStats = getCardStatsAtLevel('guard', this.save.cardLevels.guard ?? 1);
          this.spawnPlayerCardUnits(
            'guard',
            b.lane,
            b.x,
            b.y,
            { ...guardStats, spawnCount: 2 },
            true
          );
          this.spawnFloatingText(b.x, b.y - 46, '+2 ROYAL GUARDS!', '#60a5fa');
        }
        this.buildings.splice(i, 1);
      }
    }
  }

  private updateCaches(dt: number): void {
    for (let i = this.caches.length - 1; i >= 0; i--) {
      const c = this.caches[i];
      if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt);
      if (c.hp <= 0) {
        if (c.kind === 'mana_crystal') {
          this.mana = Math.min(this.maxMana, this.mana + 3);
          soundEngine.playCacheBreak('mana');
          this.spawnRing(c.x, c.y, 92, '#7eeeff', 5);
          this.spawnFloatingText(c.x, c.y - 42, '+3 MANA!', '#7eeeff');
        } else if (c.kind === 'supply_crate') {
          this.harvested.coins += 20;
          this.harvested.gems += 1;
          soundEngine.playCacheBreak('crate');
          this.spawnRing(c.x, c.y, 92, '#ffd54f', 5);
          this.spawnFloatingText(c.x, c.y - 42, '+20 COINS +1 GEM', '#ffd54f');
        } else {
          soundEngine.playCacheBreak('drum');
          this.spawnRing(c.x, c.y, 165, '#ffab91', 5);
          this.spawnFloatingText(c.x, c.y - 42, 'WAR DRUM!', '#ffab91');
          for (const ally of this.units) {
            if (ally.team !== 'player' || ally.hp <= 0) continue;
            if (ally.lane === c.lane) {
              ally.hasteTimer = Math.max(ally.hasteTimer, 6.0);
              this.healAlliedUnit(ally, ally.maxHp * 0.25);
            }
          }
        }
        this.spawnDustBurst(c.x, c.y, 14, '#ffe082');
        this.caches.splice(i, 1);
      }
    }
  }

  private rollPerkChoices(isMiniboss: boolean, isBoss: boolean): void {
    this.revealedNewAscendedIds.clear();
    const deck = this.save.equippedDeck;
    const synergies = this.getActiveSynergies();
    const cmdFaction = COMMANDER_DEFS[this.activeCommander].factionId;

    // Option B weights: # cards of each faction in deck (+1 for Commander's faction when present in deck)
    const factionCardCounts: Record<FactionId, number> = {
      crownward: 0,
      orcs: 0,
      sylvan: 0,
      solar: 0,
      pyre: 0,
    };
    const deckRoles = new Set<string>();
    for (const cid of deck) {
      const d = CARD_DEFS[cid];
      if (!d) continue;
      factionCardCounts[d.faction]++;
      deckRoles.add(d.primaryRole);
      if (d.traits?.includes('healer')) deckRoles.add('healer');
    }
    const factionWeights: Record<FactionId, number> = { ...factionCardCounts };
    if (factionCardCounts[cmdFaction] > 0) {
      factionWeights[cmdFaction] += 1;
    }

    const getCount = (fid: FactionId) => synergies.find((s) => s.factionId === fid)?.count ?? 0;
    const DAMAGING_SKILL_COMMANDERS = new Set<CommanderId>([
      'monarch',
      'lyra',
      'solon',
      'tinkerspark',
      'ignis',
      'vex',
    ]);

    const eligible = PERK_DEFS.filter((p) => {
      if (this.getPerkLevel(p.id) >= p.maxLevel) return false;
      if (p.id === 'twin_bolts' && !deck.includes('crossbow')) return false;
      if (p.id === 'splitting_sappers' && !deck.includes('sapper_duo')) return false;
      if (p.id === 'frost_shields' && !deck.includes('guard') && !deck.includes('warlord')) return false;
      if (p.id === 'human_divine_mend' && !deck.includes('royal_cleric') && !deck.includes('human_shrine')) {
        return false;
      }
      if (
        p.id === 'human_lance_impact' &&
        !deck.includes('guard') &&
        !deck.includes('squire_trio') &&
        !deck.includes('sun_knight')
      ) {
        return false;
      }
      if (p.id === 'orc_volatile_kegs' && !deck.includes('sapper_duo') && !deck.includes('barrel_roll')) {
        return false;
      }
      if (p.id === 'orc_ironhide_charge' && !deck.includes('orc_brute') && !deck.includes('warlord')) {
        return false;
      }
      if (
        p.id === 'spartan_siege_salvo' &&
        !deck.some((id) => {
          const d = CARD_DEFS[id];
          return (
            d?.faction === 'solar' &&
            Boolean(
              d.traits?.includes('piercing') ||
                d.traits?.includes('siege') ||
                d.isPiercing ||
                d.targetGateOnly
            )
          );
        })
      ) {
        return false;
      }
      if (
        p.id === 'wiz_ember_overflow' &&
        (!deckRoles.has('spell') ||
          !deck.some((id) => CARD_DEFS[id]?.faction === 'pyre' && CARD_DEFS[id]?.kind === 'unit'))
      ) {
        return false;
      }
      if (
        p.id === 'heavy_impact' &&
        !deck.some((id) => {
          const d = CARD_DEFS[id];
          return (
            d?.kind === 'unit' &&
            d.primaryRole !== 'ranged' &&
            d.primaryRole !== 'support' &&
            !d.isSapper
          );
        })
      ) {
        return false;
      }
      if (
        p.id === 'role_field_medic' &&
        !deckRoles.has('healer') &&
        !deck.includes('human_shrine') &&
        factionCardCounts.crownward < 2
      ) {
        return false;
      }
      if (
        p.id === 'role_eagle_eye' &&
        !deckRoles.has('ranged') &&
        !deck.includes('elf_watchtower') &&
        !deck.includes('spartan_turret')
      ) {
        return false;
      }
      if (
        p.id === 'spell_surge' &&
        !deckRoles.has('spell') &&
        !DAMAGING_SKILL_COMMANDERS.has(this.activeCommander)
      ) {
        return false;
      }
      if (p.id === 'crownward_emblem' && (getCount('crownward') === 0 || getCount('crownward') >= 6)) return false;
      if (p.id === 'orc_emblem' && (getCount('orcs') === 0 || getCount('orcs') >= 6)) return false;
      if (p.id === 'elf_emblem' && (getCount('sylvan') === 0 || getCount('sylvan') >= 6)) return false;
      if (p.id === 'spartan_emblem' && (getCount('solar') === 0 || getCount('solar') >= 6)) return false;
      if (p.id === 'wizard_emblem' && (getCount('pyre') === 0 || getCount('pyre') >= 6)) return false;
      if (p.category === 'faction' && p.factionId && factionCardCounts[p.factionId] <= 0) return false;
      if (
        p.category === 'role' &&
        p.id !== 'role_field_medic' &&
        p.id !== 'role_eagle_eye' &&
        p.requiredRole &&
        !deckRoles.has(p.requiredRole)
      ) {
        return false;
      }
      return true;
    });

    const usedIds = new Set<string>();
    const pickWeightedFaction = (): PerkDef | null => {
      const fPool = eligible.filter((p) => p.category === 'faction' && !usedIds.has(p.id));
      if (fPool.length === 0) return null;
      const totalW = fPool.reduce((acc, p) => acc + (p.factionId ? Math.max(1, factionWeights[p.factionId]) : 1), 0);
      let r = Math.random() * totalW;
      for (const p of fPool) {
        r -= p.factionId ? Math.max(1, factionWeights[p.factionId]) : 1;
        if (r <= 0) return p;
      }
      return fPool[fPool.length - 1];
    };

    const pickFrom = (cat: 'role' | 'universal'): PerkDef | null => {
      const cPool = eligible.filter((p) => p.category === cat && !usedIds.has(p.id));
      if (cPool.length === 0) return null;
      return cPool[Math.floor(Math.random() * cPool.length)];
    };

    const maxKeepRarity = getMaxDecreeRarityForKeepLevel(this.save.castleLevels.keep);
    const rollRarityForPerk = (perk: PerkDef): { rolledRarity: PerkRarity; levelGain: number } => {
      const roll = Math.random();
      let rarity: PerkRarity = 'common';
      if (isBoss) {
        rarity = roll < 0.2 ? 'heroic' : roll < 0.55 ? 'epic' : 'rare';
      } else if (isMiniboss) {
        rarity =
          roll < 0.06
            ? 'heroic'
            : roll < 0.24
            ? 'epic'
            : roll < 0.62
            ? 'rare'
            : 'uncommon';
      } else {
        rarity =
          roll < 0.015
            ? 'heroic'
            : roll < 0.06
            ? 'epic'
            : roll < 0.16
            ? 'rare'
            : roll < 0.42
            ? 'uncommon'
            : 'common';
      }
      rarity = clampDecreeRarity(rarity, maxKeepRarity);
      if (perk.isRepeatableFallback) {
        return { rolledRarity: rarity, levelGain: 1 };
      }
      const rawGain =
        perk.isMechanical && !perk.activationThreshold ? 1 : RARITY_LEVEL_GAIN[rarity];
      const remaining = perk.maxLevel - this.getPerkLevel(perk.id);
      return { rolledRarity: rarity, levelGain: Math.max(1, Math.min(remaining, rawGain)) };
    };

    const picked: Array<{ perk: PerkDef; rolledRarity: PerkRarity; levelGain: number }> = [];
    const slotOrder: Array<() => PerkDef | null> = [
      () => pickWeightedFaction() ?? pickFrom('role') ?? pickFrom('universal'),
      () => pickFrom('role') ?? pickWeightedFaction() ?? pickFrom('universal'),
      () => pickFrom('universal') ?? pickFrom('role') ?? pickWeightedFaction(),
    ];

    for (const chooser of slotOrder) {
      const perk = chooser();
      if (!perk) continue;
      usedIds.add(perk.id);
      const { rolledRarity, levelGain } = rollRarityForPerk(perk);
      picked.push({ perk, rolledRarity, levelGain });
    }

    // Fill any remaining draft slots when fewer than 3 eligible boons remain
    if (picked.length < 3) {
      for (const fallbackPerk of OVERFLOW_GRANT_PERKS) {
        if (picked.length >= 3) break;
        if (usedIds.has(fallbackPerk.id)) continue;
        usedIds.add(fallbackPerk.id);
        const { rolledRarity, levelGain } = rollRarityForPerk(fallbackPerk);
        picked.push({ perk: fallbackPerk, rolledRarity, levelGain });
      }
    }

    // Ascended Decree Capstone check (bypasses Keep rarity cap)
    const treePoints = computeTreePoints(this.ownedPerks);
    const eligibleAscended = ASCENDED_PERK_DEFS.filter(
      (a) =>
        this.getPerkLevel(a.id) === 0 &&
        a.requirements.every((req) => treePoints[req.tree] >= req.points)
    );
    const newlyCrossed = eligibleAscended.filter(
      (a) => !this.prevEligibleAscendedIds.has(a.id)
    );
    this.prevEligibleAscendedIds = new Set(eligibleAscended.map((a) => a.id));

    const matchesLv4Mastery = (a: (typeof ASCENDED_PERK_DEFS)[number]): boolean =>
      (a.factionId !== undefined && this.getFactionMasteryLevel(a.factionId) >= 4) ||
      (a.secondaryFactionId !== undefined && this.getFactionMasteryLevel(a.secondaryFactionId) >= 4);

    const hasLv4Ascended = eligibleAscended.some(matchesLv4Mastery);
    const ascBaseChance = newlyCrossed.length > 0 ? 0.55 : 0.3;
    const ascRollChance = Math.min(0.95, ascBaseChance + (hasLv4Ascended ? 0.15 : 0));

    if (eligibleAscended.length > 0 && Math.random() < ascRollChance) {
      const pool = newlyCrossed.length > 0 ? newlyCrossed : eligibleAscended;
      const weightedPool = pool.map((a) => ({
        item: a,
        w: matchesLv4Mastery(a) ? 3 : 1,
      }));
      const totalW = weightedPool.reduce((acc, entry) => acc + entry.w, 0);
      let r = Math.random() * totalW;
      let asc = weightedPool[weightedPool.length - 1].item;
      for (const entry of weightedPool) {
        r -= entry.w;
        if (r <= 0) {
          asc = entry.item;
          break;
        }
      }
      const ascChoice = { perk: asc, rolledRarity: 'heroic' as PerkRarity, levelGain: 1 };
      if (picked.length >= 3) picked[2] = ascChoice;
      else picked.push(ascChoice);

      const isNew = !this.discoveredAscendedSet.has(asc.id);
      if (isNew) {
        this.discoveredAscendedSet.add(asc.id);
        this.revealedNewAscendedIds.add(asc.id);
        this.callbacks.onAscendedDiscovered?.(asc.id);
      }
      soundEngine.playAscendedDiscovery(isNew);
    }

    this.perkChoices = picked;
  }

  // ===== VFX Helpers =====

  private triggerShake(duration: number, intensity: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  private pushParticle(cfg: Particle): void {
    if (this.particles.length >= this.maxActiveParticles) {
      const evicted = this.particles.shift();
      if (evicted && this.particlePool.length < this.maxActiveParticles) {
        evicted.text = undefined;
        this.particlePool.push(evicted);
      }
    }
    const p = this.particlePool.pop();
    if (p) {
      p.x = cfg.x;
      p.y = cfg.y;
      p.vx = cfg.vx;
      p.vy = cfg.vy;
      p.life = cfg.life;
      p.maxLife = cfg.maxLife;
      p.color = cfg.color;
      p.size = cfg.size;
      p.text = cfg.text;
      this.particles.push(p);
    } else {
      this.particles.push({ ...cfg });
    }
  }

  private spawnRing(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    lineWidth = 4,
    maxLife = 0.36,
    isFrostSnowflake = false
  ): void {
    if (this.rings.length >= this.maxActiveRings) {
      const evicted = this.rings.shift();
      if (evicted && this.ringPool.length < this.maxActiveRings) {
        evicted.isFrostSnowflake = false;
        this.ringPool.push(evicted);
      }
    }
    const r = this.ringPool.pop();
    if (r) {
      r.x = x;
      r.y = y;
      r.radius = isFrostSnowflake ? 14 : 12;
      r.maxRadius = maxRadius;
      r.life = maxLife;
      r.maxLife = maxLife;
      r.color = color;
      r.lineWidth = lineWidth;
      r.isFrostSnowflake = isFrostSnowflake;
      this.rings.push(r);
    } else {
      this.rings.push({
        x,
        y,
        radius: isFrostSnowflake ? 14 : 12,
        maxRadius,
        life: maxLife,
        maxLife,
        color,
        lineWidth,
        isFrostSnowflake,
      });
    }
  }

  private spawnStarburst(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    rays = 4
  ): void {
    if (this.starbursts.length >= this.maxActiveStarbursts) {
      const evicted = this.starbursts.shift();
      if (evicted && this.starburstPool.length < this.maxActiveStarbursts) {
        this.starburstPool.push(evicted);
      }
    }
    const s = this.starburstPool.pop();
    const rot = this.vfxRand() * Math.PI;
    if (s) {
      s.x = x;
      s.y = y;
      s.radius = maxRadius * 0.35;
      s.maxRadius = maxRadius;
      s.life = 0.18;
      s.maxLife = 0.18;
      s.color = color;
      s.rays = rays;
      s.rotation = rot;
      this.starbursts.push(s);
    } else {
      this.starbursts.push({
        x,
        y,
        radius: maxRadius * 0.35,
        maxRadius,
        life: 0.18,
        maxLife: 0.18,
        color,
        rays,
        rotation: rot,
      });
    }
  }

  private spawnDustBurst(x: number, y: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      const ang = this.vfxRand() * Math.PI * 2;
      const spd = 25 + this.vfxRand() * 65;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        life: 0.35 + this.vfxRand() * 0.2,
        maxLife: 0.55,
        color,
        size: 5 + this.vfxRand() * 5,
      });
    }
  }

  private spawnDropVfx(
    kind: 'meteor' | 'keg',
    targetX: number,
    targetY: number,
    opts?: {
      duration?: number;
      startX?: number;
      startY?: number;
      shadowRadius?: number;
      showShadow?: boolean;
      scale?: number;
    }
  ): void {
    const isMeteor = kind === 'meteor';
    const startX = opts?.startX ?? (isMeteor ? targetX - 95 : targetX - 72);
    const startY = opts?.startY ?? (isMeteor ? targetY - 290 : targetY - 195);
    const duration = opts?.duration ?? (isMeteor ? 0.26 : 0.28);
    this.dropVfx.push({
      kind,
      x: startX,
      y: startY,
      startX,
      startY,
      targetX,
      targetY,
      elapsed: 0,
      duration,
      spin: isMeteor ? Math.atan2(targetY - startY, targetX - startX) : 0,
      scale: opts?.scale ?? 1,
      shadowRadius: opts?.shadowRadius,
      showShadow: opts?.showShadow,
    });
  }

  private updateDropVfx(dt: number): void {
    for (let i = this.dropVfx.length - 1; i >= 0; i--) {
      const d = this.dropVfx[i];
      d.elapsed += dt;
      const t = Math.min(1, d.elapsed / Math.max(0.01, d.duration));
      if (d.kind === 'meteor') {
        const ease = t * t * 0.65 + t * 0.35;
        d.x = d.startX + (d.targetX - d.startX) * ease;
        d.y = d.startY + (d.targetY - d.startY) * ease;
        d.spin = Math.atan2(d.targetY - d.startY, d.targetX - d.startX);
        this.pushParticle({
          x: d.x + (Math.random() - 0.5) * 14,
          y: d.y + (Math.random() - 0.5) * 14,
          vx: (d.startX - d.targetX) * 0.35 + (Math.random() - 0.5) * 30,
          vy: (d.startY - d.targetY) * 0.35 + (Math.random() - 0.5) * 30,
          life: 0.22,
          maxLife: 0.22,
          color: Math.random() < 0.5 ? '#ff9842' : '#ffe082',
          size: 6 + Math.random() * 5,
        });
      } else {
        d.x = d.startX + (d.targetX - d.startX) * t;
        d.y = d.startY + (d.targetY - d.startY) * t - Math.sin(t * Math.PI) * 95;
        d.spin += dt * 15;
        this.pushParticle({
          x: d.x + (Math.random() - 0.5) * 10,
          y: d.y - 10 + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 45,
          vy: -35 - Math.random() * 35,
          life: 0.18,
          maxLife: 0.18,
          color: Math.random() < 0.5 ? '#ffe082' : '#ff7043',
          size: 3.5 + Math.random() * 3,
        });
      }
      if (d.elapsed + 1e-6 >= d.duration) {
        this.dropVfx.splice(i, 1);
      }
    }
  }

  private spawnFrostBurst(x: number, y: number, radius: number): void {
    this.spawnRing(x, y, radius * 0.92, '#b8f4ff', 3.5, 0.42, true);
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      const spd = 170 + Math.random() * 115;
      this.frostShards.push({
        x: x + Math.cos(ang) * 14,
        y: y + Math.sin(ang) * 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        rot: ang,
        vRot: (Math.random() - 0.5) * 10,
        size: 11 + Math.random() * 6,
        life: 0.44,
        maxLife: 0.44,
      });
    }
  }

  private resolveProjectileStyle(p: Projectile): ProjectileStyle {
    if (p.style) return p.style;
    if (p.isHeal) return 'heal_orb';
    if (p.isPiercing) return 'piercing_bolt';
    if (p.kind === 'turret_bolt') return 'sunbolt';
    if (p.kind === 'enemy_bolt' || p.team === 'enemy') return 'enemy_bolt';
    if (p.kind === 'arcane') return p.splashRadius > 0 ? 'ember_bolt' : 'arcane_bolt';
    return 'arrow';
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    this.pushParticle({ x, y, vx: 0, vy: -48, life: 0.9, maxLife: 0.9, color, size: 16, text });
  }

  private updateVfx(dt: number): void {
    for (let i = this.koUnits.length - 1; i >= 0; i--) {
      const k = this.koUnits[i];
      k.life -= dt;
      k.x += k.vx * dt;
      k.y += k.vy * dt;
      k.vy += 520 * dt;
      k.rotation += k.vRot * dt;
      if (k.life <= 0) this.koUnits.splice(i, 1);
    }

    for (let i = this.frostShards.length - 1; i >= 0; i--) {
      const f = this.frostShards[i];
      f.life -= dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vx *= 0.92;
      f.vy *= 0.92;
      f.rot += f.vRot * dt;
      if (f.life <= 0) this.frostShards.splice(i, 1);
    }

    for (let i = this.commanderBeamVfx.length - 1; i >= 0; i--) {
      const b = this.commanderBeamVfx[i];
      b.life -= dt;
      if (b.life <= 0) this.commanderBeamVfx.splice(i, 1);
    }

    for (let i = this.commanderWaveVfx.length - 1; i >= 0; i--) {
      const w = this.commanderWaveVfx[i];
      w.life -= dt;
      if (w.life <= 0) this.commanderWaveVfx.splice(i, 1);
    }

    for (let i = this.canopyLeaves.length - 1; i >= 0; i--) {
      const leaf = this.canopyLeaves[i];
      leaf.life -= dt;
      leaf.x += (leaf.vx + Math.sin(this.elapsed * 4.5 + i * 1.4) * 26) * dt;
      leaf.y += leaf.vy * dt;
      leaf.rot += leaf.vRot * dt;
      if (leaf.life <= 0) this.canopyLeaves.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (!p.text) {
        p.vx *= 0.94;
        p.vy *= 0.94;
      }
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        if (this.particlePool.length < this.maxActiveParticles) {
          p.text = undefined;
          this.particlePool.push(p);
        }
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const t = 1 - Math.max(0, r.life / r.maxLife);
      r.radius = 12 + (r.maxRadius - 12) * (1 - Math.pow(1 - t, 3));
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        if (this.ringPool.length < this.maxActiveRings) {
          r.isFrostSnowflake = false;
          this.ringPool.push(r);
        }
      }
    }

    for (let i = this.starbursts.length - 1; i >= 0; i--) {
      const s = this.starbursts[i];
      s.life -= dt;
      const t = 1 - Math.max(0, s.life / s.maxLife);
      s.radius = s.maxRadius * (0.4 + 0.6 * t);
      if (s.life <= 0) {
        this.starbursts.splice(i, 1);
        if (this.starburstPool.length < this.maxActiveStarbursts) {
          this.starburstPool.push(s);
        }
      }
    }

    for (let i = this.laneWarnings.length - 1; i >= 0; i--) {
      this.laneWarnings[i].life -= dt;
      if (this.laneWarnings[i].life <= 0) this.laneWarnings.splice(i, 1);
    }
  }

  // ===== Rendering =====

  private render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.viewportW, this.viewportH);

    // Biome-matched deep outer backdrop for ultrawide monitors
    const backdrop = BIOME_BACKDROP[this.expeditionId] ?? '#120f17';
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, this.viewportW, this.viewportH);

    ctx.save();
    let sx = 0;
    let sy = 0;
    if (this.shakeTimer > 0) {
      sx = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      sy = (Math.random() - 0.5) * 2 * this.shakeIntensity;
    }
    ctx.translate(this.viewOffsetX + sx, this.viewOffsetY + sy);
    ctx.scale(this.viewScale, this.viewScale);

    this.drawArenaTerrain(ctx);
    this.drawRiverAndBridges(ctx);
    this.drawArenaMechanicsGround(ctx);
    this.drawDeploymentOverlay(ctx);
    this.drawBannerZones(ctx);
    this.drawDropShadows(ctx);
    this.drawProps(ctx);
    this.drawEnemyGate(ctx);
    this.drawEnemyTowers(ctx);
    this.drawKeepAndTurrets(ctx);
    this.drawCaches(ctx);
    this.drawVolatileKeg(ctx);
    this.drawBuildings(ctx);
    this.drawUnits(ctx);
    this.drawVictoryHopUnits(ctx);
    this.drawKOUnits(ctx);
    this.drawMonarchCommander(ctx);
    this.drawProjectiles(ctx);
    this.drawArenaMechanicsOverlay(ctx);
    this.drawCommanderSkillVfx(ctx);
    this.drawVfx(ctx);
    this.drawLaneWarnings(ctx);

    ctx.restore();
  }

  private drawArenaTerrain(ctx: CanvasRenderingContext2D): void {
    const { palette, layout } = this.def;
    const bgImg = layout?.bgSpriteKey ? spriteRegistry.get(layout.bgSpriteKey) : undefined;
    if (bgImg && bgImg.width > 0) {
      const aspect = bgImg.width / Math.max(1, bgImg.height);
      const drawW = this.worldH * aspect;
      const drawX = (this.worldW - drawW) * 0.5;
      const visTop = -this.viewOffsetY / Math.max(0.001, this.viewScale);
      const visBottom = (this.viewportH - this.viewOffsetY) / Math.max(0.001, this.viewScale);

      // Subtle mirrored vertical continuation strips if landscape framing exposes above y=0 or below y=1340
      if (visTop < 0) {
        const stripH = Math.ceil(-visTop) + 2;
        ctx.save();
        ctx.translate(0, 0);
        ctx.scale(1, -1);
        ctx.drawImage(bgImg, 0, 0, bgImg.width, Math.min(90, bgImg.height), drawX, 0, drawW, stripH);
        ctx.restore();
      }
      if (visBottom > this.worldH) {
        const stripH = Math.ceil(visBottom - this.worldH) + 2;
        ctx.save();
        ctx.translate(0, this.worldH * 2);
        ctx.scale(1, -1);
        const srcY = Math.max(0, bgImg.height - 120);
        ctx.drawImage(
          bgImg,
          0,
          srcY,
          bgImg.width,
          bgImg.height - srcY,
          drawX,
          this.worldH - stripH,
          drawW,
          stripH
        );
        ctx.restore();
      }

      ctx.drawImage(bgImg, drawX, 0, drawW, this.worldH);

      // Feathered vertical edge gradients crossing y = 0 and y = worldH seams smoothly
      if (visTop < 0) {
        const topGrad = ctx.createLinearGradient(0, visTop - 4, 0, 14);
        topGrad.addColorStop(0, 'rgba(10, 12, 16, 0.38)');
        topGrad.addColorStop(1, 'rgba(10, 12, 16, 0)');
        ctx.fillStyle = topGrad;
        ctx.fillRect(drawX - 40, visTop - 4, drawW + 80, Math.ceil(-visTop) + 18);
      }
      if (visBottom > this.worldH) {
        const bottomGrad = ctx.createLinearGradient(0, this.worldH - 14, 0, visBottom + 4);
        bottomGrad.addColorStop(0, 'rgba(10, 12, 16, 0)');
        bottomGrad.addColorStop(1, 'rgba(10, 12, 16, 0.42)');
        ctx.fillStyle = bottomGrad;
        ctx.fillRect(
          drawX - 40,
          this.worldH - 14,
          drawW + 80,
          Math.ceil(visBottom - this.worldH) + 18
        );
      }

      // Soft side-wing vignette & ultrawide outer-edge fade (cached & skipped on portrait viewports inside [0, worldW])
      const visLeft = -this.viewOffsetX / Math.max(0.001, this.viewScale);
      const visRight = (this.viewportW - this.viewOffsetX) / Math.max(0.001, this.viewScale);
      const fadeW = 120;
      const needWingL = visLeft < 0 && drawX < 0;
      const needWingR = visRight > this.worldW && drawX + drawW > this.worldW;
      const needFadeL = visLeft < drawX + fadeW;
      const needFadeR = visRight > drawX + drawW - fadeW;
      if (needWingL || needWingR || needFadeL || needFadeR) {
        const backdrop = BIOME_BACKDROP[this.expeditionId] ?? '#120f17';
        const cacheKey = `${this.expeditionId}:${Math.round(drawX)}:${Math.round(drawW)}`;
        if (!this.terrainGradCache || this.terrainGradCache.key !== cacheKey) {
          const wingLeftGrad = ctx.createLinearGradient(0, 0, -260, 0);
          wingLeftGrad.addColorStop(0, 'rgba(10, 12, 16, 0)');
          wingLeftGrad.addColorStop(1, 'rgba(10, 12, 16, 0.24)');

          const wingRightGrad = ctx.createLinearGradient(this.worldW, 0, this.worldW + 260, 0);
          wingRightGrad.addColorStop(0, 'rgba(10, 12, 16, 0)');
          wingRightGrad.addColorStop(1, 'rgba(10, 12, 16, 0.24)');

          const leftEdgeFade = ctx.createLinearGradient(drawX, 0, drawX + fadeW, 0);
          leftEdgeFade.addColorStop(0, backdrop);
          leftEdgeFade.addColorStop(1, 'rgba(0,0,0,0)');

          const rightEdgeFade = ctx.createLinearGradient(drawX + drawW, 0, drawX + drawW - fadeW, 0);
          rightEdgeFade.addColorStop(0, backdrop);
          rightEdgeFade.addColorStop(1, 'rgba(0,0,0,0)');

          this.terrainGradCache = {
            key: cacheKey,
            wingLeftGrad,
            wingRightGrad,
            leftEdgeFade,
            rightEdgeFade,
          };
        }
        const g = this.terrainGradCache;
        if (needWingL) {
          ctx.fillStyle = g.wingLeftGrad;
          ctx.fillRect(drawX, visTop - 10, -drawX, visBottom - visTop + 20);
        }
        if (needWingR) {
          ctx.fillStyle = g.wingRightGrad;
          ctx.fillRect(this.worldW, visTop - 10, drawX + drawW - this.worldW, visBottom - visTop + 20);
        }
        if (needFadeL) {
          ctx.fillStyle = g.leftEdgeFade;
          ctx.fillRect(drawX - 2, visTop - 10, fadeW + 4, visBottom - visTop + 20);
        }
        if (needFadeR) {
          ctx.fillStyle = g.rightEdgeFade;
          ctx.fillRect(drawX + drawW - fadeW - 2, visTop - 10, fadeW + 4, visBottom - visTop + 20);
        }
      }

      return;
    }

    ctx.fillStyle = palette.ground;
    ctx.fillRect(0, 0, this.worldW, this.worldH);

    for (let i = 0; i < 28; i++) {
      const h = mixHash(i, 7, 19);
      const px = (h % 780) + 30;
      const py = ((h >>> 8) % 1240) + 50;
      const rx = 55 + ((h >>> 16) % 75);
      const ry = 28 + ((h >>> 20) % 45);
      ctx.fillStyle = palette.groundAccent;
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (layout?.crossroadCenter) {
      ctx.fillStyle = palette.roadEdge;
      ctx.beginPath();
      ctx.ellipse(420, layout.crossroadCenter.y, 195, 168, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = palette.road;
      ctx.beginPath();
      ctx.ellipse(420, layout.crossroadCenter.y, 178, 150, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const lane of [0, 1] as const) {
      const halfRoad = Math.max(46, this.getBridgeHalfW(lane));
      ctx.strokeStyle = palette.roadEdge;
      ctx.lineWidth = halfRoad * 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let y = ENEMY_GATE_Y; y <= KEEP_Y - 12; y += 28) {
        const lx = this.getLaneX(lane, y);
        if (y === ENEMY_GATE_Y) ctx.moveTo(lx, y);
        else ctx.lineTo(lx, y);
      }
      ctx.stroke();

      ctx.strokeStyle = palette.road;
      ctx.lineWidth = halfRoad * 2 - 22;
      ctx.beginPath();
      for (let y = ENEMY_GATE_Y; y <= KEEP_Y - 12; y += 28) {
        const lx = this.getLaneX(lane, y);
        if (y === ENEMY_GATE_Y) ctx.moveTo(lx, y);
        else ctx.lineTo(lx, y);
      }
      ctx.stroke();
    }

    ctx.fillStyle = palette.roadEdge;
    ctx.fillRect(168, 1020, 504, 100);
    ctx.fillStyle = palette.road;
    ctx.fillRect(180, 1030, 480, 80);

    ctx.fillStyle = palette.roadEdge;
    ctx.fillRect(168, 165, 504, 80);
    ctx.fillStyle = palette.road;
    ctx.fillRect(180, 175, 480, 62);
  }

  private drawRiverAndBridges(ctx: CanvasRenderingContext2D): void {
    const hasPaintedBg = Boolean(
      this.def.layout?.bgSpriteKey && spriteRegistry.get(this.def.layout.bgSpriteKey)
    );
    if (hasPaintedBg) {
      // Only draw animated water shimmer ripples clipped strictly inside painted map bounds & outside bridge spans
      ctx.save();
      ctx.beginPath();
      const bgImg = this.def.layout?.bgSpriteKey
        ? spriteRegistry.get(this.def.layout.bgSpriteKey)
        : undefined;
      const bgAspect = bgImg && bgImg.height > 0 ? bgImg.width / bgImg.height : this.worldW / this.worldH;
      const bgDrawW = this.worldH * bgAspect;
      const bgDrawX = (this.worldW - bgDrawW) * 0.5;
      const visLeft = -this.viewOffsetX / Math.max(0.001, this.viewScale);
      const visRight = (this.viewportW - this.viewOffsetX) / Math.max(0.001, this.viewScale);
      const spanLeft = Math.max(bgDrawX + 24, visLeft - 20);
      const spanRight = Math.min(bgDrawX + bgDrawW - 24, visRight + 20);
      const b0x = this.getLaneX(0, RIVER_CENTER_Y);
      const b0w = this.getBridgeHalfW(0) + 6;
      const b1x = this.getLaneX(1, RIVER_CENTER_Y);
      const b1w = this.getBridgeHalfW(1) + 6;
      ctx.rect(spanLeft, RIVER_TOP, Math.max(0, b0x - b0w - spanLeft), RIVER_BOTTOM - RIVER_TOP);
      ctx.rect(b0x + b0w, RIVER_TOP, Math.max(0, b1x - b1w - (b0x + b0w)), RIVER_BOTTOM - RIVER_TOP);
      ctx.rect(b1x + b1w, RIVER_TOP, Math.max(0, spanRight - (b1x + b1w)), RIVER_BOTTOM - RIVER_TOP);
      ctx.clip();

      ctx.strokeStyle = 'rgba(220, 248, 255, 0.36)';
      ctx.lineWidth = 3;
      const shift = (this.elapsed * 32) % 120;
      const startX = Math.floor((spanLeft - 120) / 120) * 120 + shift;
      for (let x = startX; x < spanRight + 60; x += 120) {
        ctx.beginPath();
        ctx.moveTo(x, RIVER_TOP + 34);
        ctx.lineTo(x + 42, RIVER_TOP + 34);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + 35, RIVER_TOP + 52);
        ctx.lineTo(x + 82, RIVER_TOP + 52);
        ctx.stroke();
      }
      ctx.restore();
      this.drawLockedBridgeBarricade(ctx);
      return;
    }

    ctx.fillStyle = '#5c4b3a';
    ctx.fillRect(0, RIVER_TOP - 8, this.worldW, RIVER_BOTTOM - RIVER_TOP + 16);

    const wg = ctx.createLinearGradient(0, RIVER_TOP, 0, RIVER_BOTTOM);
    wg.addColorStop(0, '#2a78b5');
    wg.addColorStop(0.5, '#3b9bd6');
    wg.addColorStop(1, '#26699e');
    ctx.fillStyle = wg;
    ctx.fillRect(0, RIVER_TOP, this.worldW, RIVER_BOTTOM - RIVER_TOP);

    ctx.strokeStyle = 'rgba(210, 245, 255, 0.34)';
    ctx.lineWidth = 3;
    const shift = (this.elapsed * 32) % 120;
    for (let x = -60 + shift; x < this.worldW + 60; x += 120) {
      ctx.beginPath();
      ctx.moveTo(x, RIVER_TOP + 22);
      ctx.lineTo(x + 42, RIVER_TOP + 22);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 35, RIVER_TOP + 54);
      ctx.lineTo(x + 82, RIVER_TOP + 54);
      ctx.stroke();
    }

    for (const lane of [0, 1] as const) {
      const bx = this.getLaneX(lane, RIVER_CENTER_Y);
      const halfW = this.getBridgeHalfW(lane);
      const left = bx - halfW;
      const w = halfW * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(left - 4, RIVER_TOP - 2, w + 8, RIVER_BOTTOM - RIVER_TOP + 12);

      ctx.fillStyle = '#8b6343';
      ctx.fillRect(left, RIVER_TOP - 10, w, RIVER_BOTTOM - RIVER_TOP + 20);

      ctx.strokeStyle = '#5a3d27';
      ctx.lineWidth = 2.5;
      for (let py = RIVER_TOP - 2; py <= RIVER_BOTTOM + 6; py += 14) {
        ctx.beginPath();
        ctx.moveTo(left + 4, py);
        ctx.lineTo(left + w - 4, py);
        ctx.stroke();
      }

      ctx.fillStyle = '#8f939e';
      ctx.fillRect(left - 6, RIVER_TOP - 12, 12, RIVER_BOTTOM - RIVER_TOP + 24);
      ctx.fillRect(left + w - 6, RIVER_TOP - 12, 12, RIVER_BOTTOM - RIVER_TOP + 24);
      ctx.fillStyle = '#cfd4de';
      ctx.fillRect(left - 6, RIVER_TOP - 14, 12, 10);
      ctx.fillRect(left + w - 6, RIVER_TOP - 14, 12, 10);
    }
    this.drawLockedBridgeBarricade(ctx);
  }

  private drawLockedBridgeBarricade(ctx: CanvasRenderingContext2D): void {
    const lockedLane = this.currentWave?.lockedLane ?? null;
    if (lockedLane === null) return;
    const bx = this.getLaneX(lockedLane, RIVER_CENTER_Y);
    const halfW = this.getBridgeHalfW(lockedLane);

    ctx.save();
    // Dim closed bridge span
    ctx.fillStyle = 'rgba(18, 14, 12, 0.28)';
    ctx.beginPath();
    ctx.roundRect(bx - halfW, RIVER_TOP - 8, halfW * 2, RIVER_BOTTOM - RIVER_TOP + 16, 10);
    ctx.fill();

    const spriteKey =
      this.expeditionId === 'elven_greatwood'
        ? 'prop_barricade_sylvan'
        : 'prop_barricade_solar';
    const img = spriteRegistry.get(spriteKey);
    if (img && img.width > 0) {
      const drawW = Math.max(halfW * 2.15, 178);
      const rawH = drawW * (img.height / img.width);
      const drawH = Math.max(96, Math.min(128, rawH));
      const barricadeBaseY = RIVER_CENTER_Y + 26;
      ctx.fillStyle = 'rgba(14, 10, 8, 0.32)';
      ctx.beginPath();
      ctx.ellipse(bx, barricadeBaseY - 4, drawW * 0.44, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(img, bx - drawW * 0.5, barricadeBaseY - drawH, drawW, drawH);
    } else if (this.expeditionId === 'elven_greatwood') {
      // Fallback: Fallen mossy timber & vines barricade
      ctx.fillStyle = '#5b3f28';
      ctx.strokeStyle = '#22150f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(bx - halfW + 4, RIVER_CENTER_Y - 14, halfW * 2 - 8, 22, 9);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#6f4e32';
      ctx.beginPath();
      ctx.roundRect(bx - halfW + 10, RIVER_CENTER_Y + 4, halfW * 2 - 20, 16, 8);
      ctx.fill();
      ctx.stroke();

      // Mossy tufts & vine coils
      ctx.fillStyle = '#4f9c46';
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.ellipse(bx + i * 26, RIVER_CENTER_Y - 10 + (i % 2) * 8, 13, 7, 0.2 * i, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.strokeStyle = '#2d6e2c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bx - halfW + 12, RIVER_CENTER_Y - 4);
      ctx.quadraticCurveTo(bx - 22, RIVER_CENTER_Y + 12, bx, RIVER_CENTER_Y - 6);
      ctx.quadraticCurveTo(bx + 26, RIVER_CENTER_Y + 14, bx + halfW - 12, RIVER_CENTER_Y - 2);
      ctx.stroke();
    } else {
      // Fallback: Bronze phalanx barrier (World 2 Spartan Sun-Gorge)
      ctx.strokeStyle = '#22150f';
      ctx.lineWidth = 2.8;
      // Crossed bronze spear shafts
      for (let i = -2; i <= 2; i++) {
        const sx = bx + i * 24;
        ctx.fillStyle = '#8b5a2b';
        ctx.beginPath();
        ctx.roundRect(sx - 3, RIVER_CENTER_Y - 28, 6, 48, 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffe082';
        ctx.beginPath();
        ctx.moveTo(sx, RIVER_CENTER_Y - 36);
        ctx.lineTo(sx + 6, RIVER_CENTER_Y - 25);
        ctx.lineTo(sx - 6, RIVER_CENTER_Y - 25);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Interlocking bronze shields
      for (let i = -2; i <= 2; i++) {
        const cx = bx + i * 28;
        ctx.fillStyle = '#c8872c';
        ctx.beginPath();
        ctx.arc(cx, RIVER_CENTER_Y + 4, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffd54f';
        ctx.beginPath();
        ctx.arc(cx, RIVER_CENTER_Y + 4, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const unlockLabel = this.expeditionId === 'elven_greatwood' ? 'UNLOCKS W3' : 'UNLOCKS W2';
    ctx.fillStyle = 'rgba(20, 14, 12, 0.9)';
    ctx.strokeStyle = '#ffd54f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx - 52, RIVER_CENTER_Y + 23, 104, 22, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe8a3';
    ctx.font = 'bold 11.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(unlockLabel, bx, RIVER_CENTER_Y + 34.5);
    ctx.restore();
  }

  private drawArenaMechanicsGround(ctx: CanvasRenderingContext2D): void {
    const mechId = this.def.arenaMechanic.id;
    if (mechId === 'sylvan_glade') {
      if (this.gladeActiveTimer > 0) {
        const gx = this.getLaneX(this.gladeLane, 760);
        const gy = 760;
        const r = 86;
        const isAllyOnly = this.gladeMode === 'ally';
        const alpha = Math.min(1, this.gladeActiveTimer / 0.6);
        const pulse = 0.88 + Math.sin(this.elapsed * 4.5) * 0.12;
        ctx.save();
        ctx.globalAlpha = alpha;
        const grad = ctx.createRadialGradient(gx, gy, 8, gx, gy, r);
        if (isAllyOnly) {
          grad.addColorStop(0, `rgba(118, 240, 165, ${0.32 * pulse})`);
          grad.addColorStop(0.65, `rgba(79, 209, 138, ${0.22 * pulse})`);
          grad.addColorStop(1, 'rgba(79, 209, 138, 0)');
        } else {
          grad.addColorStop(0, `rgba(255, 224, 130, ${0.32 * pulse})`);
          grad.addColorStop(0.65, `rgba(251, 191, 36, ${0.22 * pulse})`);
          grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(gx, gy, r, 0, Math.PI * 2);
        ctx.fill();

        if (isAllyOnly) {
          ctx.strokeStyle = 'rgba(79, 209, 138, 0.92)';
          ctx.lineWidth = 3;
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(gx, gy, r * 0.96, 0, Math.PI * 2);
          ctx.stroke();
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(gx, gy, r * 0.84, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.92)';
          ctx.lineWidth = 3;
          ctx.setLineDash([12, 8]);
          ctx.lineDashOffset = -this.elapsed * 24;
          ctx.beginPath();
          ctx.arc(gx, gy, r * 0.96, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        const label = `${isAllyOnly ? 'ALLY' : 'BOTH'} · GLADE +18% SPD · HEAL`;
        ctx.font = 'bold 11px system-ui, sans-serif';
        const pillW = Math.max(136, ctx.measureText(label).width + 20);
        const pillX = Math.max(
          PLAY_MIN_X + 4,
          Math.min(PLAY_MAX_X - pillW - 4, gx - pillW * 0.5)
        );
        ctx.fillStyle = isAllyOnly ? 'rgba(14, 34, 22, 0.88)' : 'rgba(38, 26, 10, 0.88)';
        ctx.strokeStyle = isAllyOnly ? '#4fd18a' : '#fbbf24';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(pillX, gy - 14, pillW, 22, 11);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isAllyOnly ? '#a8ffd0' : '#ffe8a3';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, pillX + pillW * 0.5, gy - 2.5);
        ctx.restore();
      }
    } else if (mechId === 'solar_beam') {
      const sx = this.getLaneX(this.solarLane, 565);
      const sy = 565;
      const r = 105;
      if (this.solarTelegraphTimer > 0) {
        const t = 1 - Math.max(0, Math.min(1, this.solarTelegraphTimer / 2.2));
        ctx.save();
        ctx.fillStyle = `rgba(255, 213, 79, ${(0.14 + 0.14 * t).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 195, 64, 0.22)';
        ctx.beginPath();
        ctx.arc(sx, sy, r * t, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#ffd54f';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        const label = `☀ SOLAR · BURN FOE / +20% ALLY ${this.solarTelegraphTimer.toFixed(1)}s`;
        ctx.font = 'bold 11px system-ui, sans-serif';
        const pillW = Math.max(132, ctx.measureText(label).width + 20);
        const pillX = Math.max(
          PLAY_MIN_X + 4,
          Math.min(PLAY_MAX_X - pillW - 4, sx - pillW * 0.5)
        );
        ctx.fillStyle = 'rgba(34, 22, 8, 0.9)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(pillX, sy - 13, pillW, 22, 11);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffe082';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, pillX + pillW * 0.5, sy - 1.5);
        ctx.restore();
      } else if (this.solarStrikeTimer > 0) {
        const alpha = Math.min(1, this.solarStrikeTimer / 0.4);
        ctx.save();
        ctx.globalAlpha = alpha;
        const grad = ctx.createRadialGradient(sx, sy, 6, sx, sy, r);
        grad.addColorStop(0, 'rgba(255, 249, 214, 0.65)');
        grad.addColorStop(0.55, 'rgba(255, 213, 79, 0.35)');
        grad.addColorStop(1, 'rgba(255, 167, 38, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (mechId === 'marsh_mire') {
      const mireImg = spriteRegistry.get('prop_marsh_mire');
      ctx.save();
      for (const lane of [0, 1] as const) {
        const mx = this.getLaneX(lane, 670);
        const my = 670;
        const r = 68;
        if (mireImg && mireImg.width > 0) {
          const drawW = 166;
          const drawH = drawW * (mireImg.height / mireImg.width);
          ctx.globalAlpha = 0.94;
          ctx.drawImage(mireImg, mx - drawW * 0.5, my - drawH * 0.5, drawW, drawH);
          ctx.globalAlpha = 1;
          // Subtle animated glossy mud bubble glints
          for (let b = 0; b < 3; b++) {
            const phase = (this.elapsed * 0.75 + lane * 0.42 + b * 0.33) % 1;
            const bx = mx + (b - 1) * 34 + Math.sin(lane * 2 + b * 1.9) * 8;
            const by = my - 4 + (b % 2 === 0 ? -10 : 8);
            const br = 2.5 + Math.sin(phase * Math.PI) * 3.8;
            ctx.fillStyle = `rgba(182, 162, 114, ${(0.52 * Math.sin(phase * Math.PI)).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(bx, by, br, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          const grad = ctx.createRadialGradient(mx, my, 10, mx, my, r);
          grad.addColorStop(0, 'rgba(54, 42, 28, 0.56)');
          grad.addColorStop(0.7, 'rgba(66, 52, 34, 0.38)');
          grad.addColorStop(1, 'rgba(66, 52, 34, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(mx, my, r, r * 0.72, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Amber dashed BOTH ring in both sprite & fallback branches
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
        ctx.lineWidth = 2.6;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.ellipse(mx, my, r * 0.94, r * 0.68, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        const label = 'BOTH · MIRE -22% SPD';
        ctx.font = 'bold 10px system-ui, sans-serif';
        const pillW = Math.max(96, ctx.measureText(label).width + 20);
        const pillX = Math.max(
          PLAY_MIN_X + 4,
          Math.min(PLAY_MAX_X - pillW - 4, mx - pillW * 0.5)
        );
        ctx.fillStyle = 'rgba(30, 22, 10, 0.88)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(pillX, my + 27, pillW, 18, 9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffe8a3';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, pillX + pillW * 0.5, my + 36.5);
      }
      ctx.restore();
    } else if (mechId === 'arcane_leyline') {
      const runeImg = spriteRegistry.get('prop_leyline_rune');
      ctx.save();
      for (const lane of [0, 1] as const) {
        const lx = this.getLaneX(lane, 740);
        const ly = 740;
        const r = 74;
        const isSurged = this.leylineSurgeTimer > 0 && this.leylineLane === lane;
        const isAllySurged = isSurged && this.leylineMode === 'ally';
        const isHaste = lane === 0;
        const pulse = 0.75 + Math.sin(this.elapsed * (isSurged ? 6 : 2.6) + lane) * 0.25;
        const baseAlpha = isSurged ? 0.34 : 0.14;

        if (runeImg && runeImg.width > 0) {
          const size = 158;
          ctx.globalAlpha = isSurged ? 0.96 : 0.78;
          ctx.drawImage(runeImg, lx - size * 0.5, ly - size * 0.5, size, size);
          ctx.globalAlpha = 1;
          if (isSurged) {
            drawCompositeFlashMask(
              ctx,
              runeImg,
              lx - size * 0.5,
              ly - size * 0.5,
              size,
              size,
              isAllySurged ? '#4fd18a' : '#fbbf24',
              0.24 + 0.22 * pulse,
              'lighter',
              'prop_leyline_rune'
            );
          }
        } else {
          ctx.fillStyle = isAllySurged
            ? `rgba(79, 209, 138, ${baseAlpha * pulse})`
            : isSurged
            ? `rgba(251, 191, 36, ${baseAlpha * pulse})`
            : `rgba(251, 191, 36, ${(baseAlpha * 0.8 * pulse).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(lx, ly, r, 0, Math.PI * 2);
          ctx.fill();
        }

        if (isAllySurged) {
          ctx.strokeStyle = `rgba(79, 209, 138, ${(0.95 * pulse).toFixed(3)})`;
          ctx.lineWidth = 3.2;
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(lx, ly, r * 0.96, 0, Math.PI * 2);
          ctx.stroke();
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(lx, ly, r * 0.84, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.strokeStyle = isSurged
            ? `rgba(251, 191, 36, ${(0.96 * pulse).toFixed(3)})`
            : `rgba(251, 191, 36, ${(0.62 * pulse).toFixed(3)})`;
          ctx.lineWidth = isSurged ? 3.5 : 2.4;
          ctx.setLineDash(isSurged ? [14, 6] : [10, 7]);
          ctx.lineDashOffset = (isHaste ? -1 : 1) * this.elapsed * (isSurged ? 32 : 12);
          ctx.beginPath();
          ctx.arc(lx, ly, r * 0.96, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        const label = isSurged
          ? `${isAllySurged ? 'ALLY' : 'BOTH'} · ${isHaste ? 'HASTE +35%!' : 'WARD +35%!'}`
          : `BOTH · ${isHaste ? 'HASTE RUNE' : 'WARD RUNE'}`;
        ctx.font = 'bold 10.5px system-ui, sans-serif';
        const pillW = Math.max(108, ctx.measureText(label).width + 20);
        const pillX = Math.max(
          PLAY_MIN_X + 4,
          Math.min(PLAY_MAX_X - pillW - 4, lx - pillW * 0.5)
        );
        ctx.fillStyle = isAllySurged ? 'rgba(14, 34, 22, 0.88)' : 'rgba(30, 24, 12, 0.88)';
        ctx.strokeStyle = isAllySurged ? '#4fd18a' : '#fbbf24';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(pillX, ly + 42, pillW, 20, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isAllySurged ? '#a8ffd0' : '#ffe8a3';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, pillX + pillW * 0.5, ly + 52.5);
      }
      ctx.restore();
    }
  }

  private drawVolatileKeg(ctx: CanvasRenderingContext2D): void {
    const keg = this.volatileKeg;
    if (!keg || keg.exploded || keg.hp <= 0) return;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(keg.x, keg.y + 12, 26, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fixed ALLY green solid double concentric ring beneath Volatile Keg
    ctx.strokeStyle = 'rgba(79, 209, 138, 0.92)';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.ellipse(keg.x, keg.y + 10, 34, 15, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(keg.x, keg.y + 10, 27, 12, 0, 0, Math.PI * 2);
    ctx.stroke();

    const img = spriteRegistry.get('prop_keg');
    if (img && img.width > 0) {
      ctx.drawImage(img, keg.x - 30, keg.y - 46, 60, 60);
      if (keg.hitFlash > 0) {
        drawCompositeFlashMask(ctx, img, keg.x - 30, keg.y - 46, 60, 60, '#ffffff', 0.6, 'lighter', 'prop_keg');
      }
    } else {
      ctx.fillStyle = keg.hitFlash > 0 ? '#ffffff' : '#9e6634';
      ctx.strokeStyle = '#22150f';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.roundRect(keg.x - 17, keg.y - 24, 34, 38, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff9f43';
      ctx.beginPath();
      ctx.arc(keg.x, keg.y - 27, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    this.drawHpBar(ctx, keg.x, keg.y - 52, 46, Math.max(0, keg.hp / keg.maxHp), '#4fd18a');
    ctx.restore();
  }

  private drawArenaMechanicsOverlay(ctx: CanvasRenderingContext2D): void {
    if (this.def.arenaMechanic.id === 'solar_beam' && this.solarStrikeTimer > 0) {
      const sx = this.getLaneX(this.solarLane, 565);
      const sy = 565;
      const alpha = Math.min(1, this.solarStrikeTimer / 0.35);
      ctx.save();
      ctx.globalAlpha = alpha;
      const beamGrad = ctx.createLinearGradient(sx - 68, 0, sx + 68, 0);
      beamGrad.addColorStop(0, 'rgba(255, 213, 79, 0)');
      beamGrad.addColorStop(0.5, 'rgba(255, 249, 214, 0.72)');
      beamGrad.addColorStop(1, 'rgba(255, 213, 79, 0)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(sx - 68, 0, 136, sy + 14);
      ctx.restore();
    }
  }

  private drawCommanderSkillVfx(ctx: CanvasRenderingContext2D): void {
    // 1. Vex Time Warp chronomancy tint + subtle rotating astral clockface
    if (this.timeWarpTimer > 0) {
      const fade = Math.min(1, this.timeWarpTimer / 0.45);
      ctx.save();
      const visScale = Math.max(0.001, this.viewScale);
      const visLeft = -this.viewOffsetX / visScale;
      const visTop = -this.viewOffsetY / visScale;
      const visW = this.viewportW / visScale;
      const visH = this.viewportH / visScale;
      const tintGrad = ctx.createRadialGradient(420, 560, 80, 420, 560, Math.max(620, visW * 0.58));
      tintGrad.addColorStop(0, `rgba(107, 226, 255, ${(0.05 * fade).toFixed(3)})`);
      tintGrad.addColorStop(1, `rgba(26, 20, 56, ${(0.24 * fade).toFixed(3)})`);
      ctx.fillStyle = tintGrad;
      ctx.fillRect(visLeft - 20, visTop - 20, visW + 40, visH + 40);

      ctx.translate(420, 560);
      ctx.globalAlpha = 0.56 * fade;
      const clockR = 175;
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([14, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, clockR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#6be2ff';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, clockR * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 12 hour ticks
      ctx.strokeStyle = '#ffe8a3';
      for (let i = 0; i < 12; i++) {
        const ang = (i * Math.PI) / 6;
        const inner = i % 3 === 0 ? clockR * 0.82 : clockR * 0.89;
        ctx.lineWidth = i % 3 === 0 ? 3.2 : 1.8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * inner, Math.sin(ang) * inner);
        ctx.lineTo(Math.cos(ang) * (clockR * 0.96), Math.sin(ang) * (clockR * 0.96));
        ctx.stroke();
      }

      // Sweeping hands driven by elapsed time
      const minAng = -Math.PI * 0.5 + this.elapsed * 2.1;
      const hrAng = -Math.PI * 0.5 + this.elapsed * 0.55;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(hrAng) * (clockR * 0.48), Math.sin(hrAng) * (clockR * 0.48));
      ctx.stroke();

      ctx.strokeStyle = '#9be8ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(minAng) * (clockR * 0.72), Math.sin(minAng) * (clockR * 0.72));
      ctx.stroke();

      ctx.fillStyle = '#fff6c4';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Vertical Solar / Dawn Pillar Beams (Solon & Aurelia)
    for (const b of this.commanderBeamVfx) {
      const t = Math.max(0, b.life / Math.max(0.01, b.maxLife));
      const curW = b.width * (0.45 + 0.55 * t);
      const halfW = curW * 0.5;
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 1.25);
      const grad = ctx.createLinearGradient(b.x - halfW, 0, b.x + halfW, 0);
      grad.addColorStop(0, 'rgba(255, 213, 79, 0)');
      grad.addColorStop(0.28, b.color);
      grad.addColorStop(0.5, b.coreColor);
      grad.addColorStop(0.72, b.color);
      grad.addColorStop(1, 'rgba(255, 213, 79, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(b.x - halfW, b.topY, curW, b.bottomY - b.topY);

      // Subtle vertical shimmer streaks
      ctx.fillStyle = b.coreColor;
      ctx.globalAlpha = t * 0.42;
      const streakOff = Math.sin(this.elapsed * 22 + b.x) * (halfW * 0.25);
      ctx.fillRect(b.x + streakOff - 4, b.topY, 8, b.bottomY - b.topY);
      ctx.fillRect(b.x - streakOff * 0.8 - 2.5, b.topY, 5, b.bottomY - b.topY);

      // Glowing ground flare
      const flareY = b.bottomY > 980 ? 560 : b.bottomY;
      const flareR = halfW * 1.15;
      const flareGrad = ctx.createRadialGradient(b.x, flareY, 4, b.x, flareY, flareR);
      flareGrad.addColorStop(0, b.coreColor);
      flareGrad.addColorStop(0.55, b.color);
      flareGrad.addColorStop(1, 'rgba(255, 200, 60, 0)');
      ctx.globalAlpha = t * 0.85;
      ctx.fillStyle = flareGrad;
      ctx.beginPath();
      ctx.arc(b.x, flareY, flareR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Sweeping Golden Shield Wall Phalanx Wave (Leos)
    for (const w of this.commanderWaveVfx) {
      const progress = 1 - Math.max(0, w.life / Math.max(0.01, w.maxLife));
      const alpha = Math.max(0, 1 - progress * progress);
      const y = w.startY + (w.endY - w.startY) * (1 - Math.pow(1 - progress, 2));
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.lineCap = 'round';

      // Trailing luminous glow band
      ctx.strokeStyle = w.color;
      ctx.lineWidth = 22 * (1 - progress * 0.35);
      ctx.beginPath();
      ctx.moveTo(PLAY_MIN_X + 12, y + 34);
      ctx.quadraticCurveTo(420, y - 48, PLAY_MAX_X - 12, y + 34);
      ctx.stroke();

      // Bright white-gold leading edge
      ctx.strokeStyle = w.accentColor;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(PLAY_MIN_X + 12, y + 26);
      ctx.quadraticCurveTo(420, y - 56, PLAY_MAX_X - 12, y + 26);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Drifting Canopy Leaves (Oakheart)
    for (const leaf of this.canopyLeaves) {
      const alpha = Math.min(1, (leaf.life / Math.max(0.01, leaf.maxLife)) * 2.2);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(leaf.x, leaf.y);
      ctx.rotate(leaf.rot);
      ctx.fillStyle = leaf.color;
      ctx.strokeStyle = '#1f4a2a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-leaf.size, 0);
      ctx.quadraticCurveTo(0, -leaf.size * 0.65, leaf.size, 0);
      ctx.quadraticCurveTo(0, leaf.size * 0.65, -leaf.size, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBuildings(ctx: CanvasRenderingContext2D): void {
    for (const b of this.buildings) {
      ctx.save();
      if (b.kind === 'shrine' || b.kind === 'manawell') {
        ctx.strokeStyle = b.kind === 'shrine' ? 'rgba(255,224,130,0.38)' : 'rgba(255,152,66,0.38)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.range * 0.85, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const bScale = isCompactBattleViewport(this.viewportW, this.viewportH) ? 1.22 : 1.0;
      const dh = b.drawSize * bScale;
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + Math.round(dh * 0.18), b.radius * 1.1, b.radius * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();

      const img = spriteRegistry.get(b.spriteKey) ?? spriteRegistry.get(b.fallbackSpriteKey);
      const dw =
        img && img.width > 0 && img.height > 0 ? dh * (img.width / img.height) : dh;
      if (img && img.width > 0) {
        ctx.drawImage(img, b.x - dw / 2, b.y - dh * 0.78, dw, dh);
        if (b.hitFlash > 0) {
          drawCompositeFlashMask(
            ctx,
            img,
            b.x - dw / 2,
            b.y - dh * 0.78,
            dw,
            dh,
            '#ffffff',
            0.55,
            'lighter',
            b.spriteKey
          );
        }
      } else {
        ctx.fillStyle = '#5a6378';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      this.drawHpBar(ctx, b.x, b.y - dh * 0.78 - 6, 48, Math.max(0, b.hp / b.maxHp), '#4aa8ff');
      const lifePct = Math.max(0, 1 - b.elapsed / Math.max(1, b.duration));
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(b.x - 24, b.y - dh * 0.78, 48, 3);
      ctx.fillStyle = '#ffe082';
      ctx.fillRect(b.x - 24, b.y - dh * 0.78, 48 * lifePct, 3);
      ctx.restore();
    }
  }

  private drawCaches(ctx: CanvasRenderingContext2D): void {
    for (const c of this.caches) {
      const isCrate = c.kind === 'supply_crate';
      ctx.save();
      ctx.fillStyle = isCrate ? 'rgba(0,0,0,0.32)' : 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      if (isCrate) {
        ctx.ellipse(c.x + 1, c.y + 13, 27, 9.5, 0, 0, Math.PI * 2);
      } else {
        ctx.ellipse(c.x, c.y + 12, 24, 9, 0, 0, Math.PI * 2);
      }
      ctx.fill();

      const spriteKey =
        c.kind === 'mana_crystal'
          ? 'prop_cache_mana'
          : isCrate
          ? 'prop_cache_crate'
          : 'prop_cache_drum';
      const img = spriteRegistry.get(spriteKey);

      if (img && img.width > 0) {
        const drawW = 64;
        const drawH = 64;
        const drawX = c.x - 32;
        const drawY = isCrate ? c.y - 42 : c.y - 46;
        const outlined = isCrate
          ? getOutlinedStaticSprite(img, spriteKey, '#ffe082', {
              rimRadius: 2.8,
              inkRadius: 1.8,
              rimAlpha: 0.72,
            })
          : null;
        if (outlined) {
          const padX = outlined.pad * (drawW / Math.max(1, outlined.srcW));
          const padY = outlined.pad * (drawH / Math.max(1, outlined.srcH));
          ctx.drawImage(
            outlined.canvas,
            drawX - padX,
            drawY - padY,
            drawW + padX * 2,
            drawH + padY * 2
          );
        } else {
          ctx.drawImage(img, drawX, drawY, drawW, drawH);
        }
        if (c.hitFlash > 0) {
          drawCompositeFlashMask(
            ctx,
            img,
            drawX,
            drawY,
            drawW,
            drawH,
            '#ffffff',
            0.6,
            'lighter',
            spriteKey
          );
        }
        this.drawHpBar(ctx, c.x, drawY - 6, 46, Math.max(0, c.hp / c.maxHp), '#ffd54f');
      } else {
        const flash = c.hitFlash > 0;
        ctx.strokeStyle = '#2a1b14';
        ctx.lineWidth = 2.8;
        ctx.lineJoin = 'round';

        if (c.kind === 'mana_crystal') {
          // Stone socket base
          ctx.fillStyle = flash ? '#ffffff' : '#525b6c';
          ctx.beginPath();
          ctx.ellipse(c.x, c.y + 6, 20, 9, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Left crystal shard
          ctx.fillStyle = flash ? '#ffffff' : '#2c8ec4';
          ctx.beginPath();
          ctx.moveTo(c.x - 16, c.y + 5);
          ctx.lineTo(c.x - 20, c.y - 14);
          ctx.lineTo(c.x - 10, c.y - 24);
          ctx.lineTo(c.x - 4, c.y + 4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Right crystal shard
          ctx.fillStyle = flash ? '#ffffff' : '#35a6db';
          ctx.beginPath();
          ctx.moveTo(c.x + 4, c.y + 4);
          ctx.lineTo(c.x + 12, c.y - 22);
          ctx.lineTo(c.x + 20, c.y - 10);
          ctx.lineTo(c.x + 15, c.y + 5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Center tall crystal + specular facet
          ctx.fillStyle = flash ? '#ffffff' : '#56c2f0';
          ctx.beginPath();
          ctx.moveTo(c.x - 9, c.y + 6);
          ctx.lineTo(c.x - 11, c.y - 18);
          ctx.lineTo(c.x, c.y - 34);
          ctx.lineTo(c.x + 11, c.y - 17);
          ctx.lineTo(c.x + 9, c.y + 6);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          if (!flash) {
            ctx.fillStyle = '#c4f4ff';
            ctx.beginPath();
            ctx.moveTo(c.x, c.y - 30);
            ctx.lineTo(c.x - 7, c.y - 16);
            ctx.lineTo(c.x, c.y - 2);
            ctx.lineTo(c.x + 2, c.y - 16);
            ctx.closePath();
            ctx.fill();
          }
        } else if (c.kind === 'supply_crate') {
          // Oak chest/crate body
          ctx.fillStyle = flash ? '#ffffff' : '#9c6434';
          ctx.beginPath();
          ctx.roundRect(c.x - 20, c.y - 22, 40, 34, 5);
          ctx.fill();
          ctx.stroke();

          // Top lid highlight band
          ctx.fillStyle = flash ? '#ffffff' : '#c4864b';
          ctx.beginPath();
          ctx.roundRect(c.x - 22, c.y - 25, 44, 12, 4);
          ctx.fill();
          ctx.stroke();

          // Diagonal plank slat
          ctx.beginPath();
          ctx.moveTo(c.x - 17, c.y - 12);
          ctx.lineTo(c.x + 17, c.y + 10);
          ctx.stroke();

          // Iron corner straps
          ctx.fillStyle = flash ? '#ffffff' : '#586270';
          ctx.fillRect(c.x - 20, c.y - 22, 6, 34);
          ctx.strokeRect(c.x - 20, c.y - 22, 6, 34);
          ctx.fillRect(c.x + 14, c.y - 22, 6, 34);
          ctx.strokeRect(c.x + 14, c.y - 22, 6, 34);

          // Gold lockplate
          ctx.fillStyle = flash ? '#ffffff' : '#ffd54f';
          ctx.beginPath();
          ctx.roundRect(c.x - 5, c.y - 16, 10, 11, 2);
          ctx.fill();
          ctx.stroke();
        } else {
          // War drum crimson barrel body
          ctx.fillStyle = flash ? '#ffffff' : '#b83935';
          ctx.beginPath();
          ctx.moveTo(c.x - 19, c.y - 16);
          ctx.quadraticCurveTo(c.x - 23, c.y - 1, c.x - 16, c.y + 11);
          ctx.lineTo(c.x + 16, c.y + 11);
          ctx.quadraticCurveTo(c.x + 23, c.y - 1, c.x + 19, c.y - 16);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Rope lacings
          if (!flash) {
            ctx.strokeStyle = '#e6c280';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(c.x - 15, c.y - 11);
            ctx.lineTo(c.x - 8, c.y + 9);
            ctx.lineTo(c.x, c.y - 11);
            ctx.lineTo(c.x + 8, c.y + 9);
            ctx.lineTo(c.x + 15, c.y - 11);
            ctx.stroke();
            ctx.strokeStyle = '#2a1b14';
            ctx.lineWidth = 2.6;
          }

          // Tan drumhead
          ctx.fillStyle = flash ? '#ffffff' : '#f2d8a7';
          ctx.beginPath();
          ctx.ellipse(c.x, c.y - 16, 19, 8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Crossed drumsticks
          ctx.strokeStyle = '#2a1b14';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(c.x - 14, c.y - 28);
          ctx.lineTo(c.x + 12, c.y - 14);
          ctx.moveTo(c.x + 14, c.y - 28);
          ctx.lineTo(c.x - 12, c.y - 14);
          ctx.stroke();
          ctx.strokeStyle = flash ? '#ffffff' : '#c9985a';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(c.x - 14, c.y - 28);
          ctx.lineTo(c.x + 12, c.y - 14);
          ctx.moveTo(c.x + 14, c.y - 28);
          ctx.lineTo(c.x - 12, c.y - 14);
          ctx.stroke();
        }
        this.drawHpBar(ctx, c.x, c.y - 42, 46, Math.max(0, c.hp / c.maxHp), '#ffd54f');
      }
      ctx.restore();
    }
  }

  private drawDeploymentOverlay(ctx: CanvasRenderingContext2D): void {
    const activeIdx = this.draggingHandIndex ?? this.selectedHandIndex;
    if (activeIdx === null || this.phase !== 'wave') return;
    const cardId = this.hand[activeIdx];
    const def = CARD_DEFS[cardId];
    if (!def) return;

    const isBackHalfOnly =
      this.cardMutationMap.get(cardId)?.drawbackId === 'd_b_backhalf_only';
    const anyZone = def.kind === 'spell' || (this.isAmbushActive() && !isBackHalfOnly);
    const minY = this.getDeployMinY(cardId);
    const lockedLane = this.currentWave?.lockedLane ?? null;
    const openLane: 0 | 1 = lockedLane === 0 ? 1 : 0;

    ctx.save();
    ctx.fillStyle = anyZone ? 'rgba(92, 224, 165, 0.14)' : 'rgba(72, 165, 255, 0.16)';
    ctx.strokeStyle = anyZone ? 'rgba(110, 255, 190, 0.85)' : 'rgba(110, 195, 255, 0.85)';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([12, 8]);
    if (def.kind !== 'spell') {
      const keepPad = def.kind === 'building' ? 18 : 0;
      const kx = KEEP_FOOTPRINT.minX - keepPad;
      const ky = KEEP_FOOTPRINT.minY - keepPad;
      const kw = KEEP_FOOTPRINT.maxX + keepPad - kx;
      const kh = KEEP_FOOTPRINT.maxY + keepPad - ky;
      const zoneLeft = lockedLane === 0 ? 420 : PLAY_MIN_X;
      const zoneRight = lockedLane === 1 ? 420 : PLAY_MAX_X;
      ctx.beginPath();
      ctx.rect(zoneLeft, minY, zoneRight - zoneLeft, DEPLOY_MAX_Y - minY);
      ctx.rect(kx, ky, kw, kh);
      ctx.fill('evenodd');
      ctx.strokeRect(zoneLeft, minY, zoneRight - zoneLeft, DEPLOY_MAX_Y - minY);

      if (lockedLane !== null) {
        const lockX = lockedLane === 1 ? 420 : PLAY_MIN_X;
        const lockW = lockedLane === 1 ? PLAY_MAX_X - 420 : 420 - PLAY_MIN_X;
        ctx.save();
        ctx.fillStyle = 'rgba(20, 14, 16, 0.42)';
        ctx.fillRect(lockX, minY, lockW, DEPLOY_MAX_Y - minY);
        ctx.strokeStyle = 'rgba(255, 107, 107, 0.45)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
        ctx.strokeRect(lockX, minY, lockW, DEPLOY_MAX_Y - minY);
        ctx.setLineDash([]);
        const lockCenterX = lockX + lockW * 0.5;
        const lockCenterY = (minY + DEPLOY_MAX_Y) * 0.5;
        ctx.fillStyle = 'rgba(32, 16, 18, 0.88)';
        ctx.beginPath();
        ctx.roundRect(lockCenterX - 62, lockCenterY - 14, 124, 28, 14);
        ctx.fill();
        ctx.strokeStyle = '#ff6b6b';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#ffd4d4';
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('LANE LOCKED', lockCenterX, lockCenterY + 0.5);
        ctx.restore();
      }

      ctx.setLineDash([8, 6]);
      ctx.fillStyle = 'rgba(255, 78, 78, 0.22)';
      ctx.strokeStyle = 'rgba(255, 110, 110, 0.92)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(kx, ky, kw, kh, 10);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#ffd4d4';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        'KEEP',
        (KEEP_FOOTPRINT.minX + KEEP_FOOTPRINT.maxX) * 0.5,
        (KEEP_FOOTPRINT.minY + KEEP_FOOTPRINT.maxY) * 0.5
      );

      if (this.isAmbushActive() && !isBackHalfOnly) {
        ctx.save();
        ctx.strokeStyle = 'rgba(110, 255, 190, 0.95)';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 7]);
        ctx.beginPath();
        ctx.moveTo(zoneLeft, DEPLOY_MIN_Y_AMBUSH);
        ctx.lineTo(zoneRight, DEPLOY_MIN_Y_AMBUSH);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(12, 34, 24, 0.9)';
        ctx.strokeStyle = 'rgba(110, 255, 190, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(420 - 66, DEPLOY_MIN_Y_AMBUSH - 12, 132, 24, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#a7f3d0';
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('AMBUSH LINE', 420, DEPLOY_MIN_Y_AMBUSH + 0.5);
        ctx.restore();
      }
    } else {
      ctx.fillRect(PLAY_MIN_X, minY, PLAY_MAX_X - PLAY_MIN_X, DEPLOY_MAX_Y - minY);
      ctx.strokeRect(PLAY_MIN_X, minY, PLAY_MAX_X - PLAY_MIN_X, DEPLOY_MAX_Y - minY);
      ctx.setLineDash([]);
    }

    const isLaneCard =
      def.kind === 'unit' || (def.kind === 'building' && def.buildingKind === 'spawner');

    // Animated getLaneX chevrons while holding/selecting units or unit-spawning buildings
    if (isLaneCard) {
      const targetLanes: ReadonlyArray<0 | 1> =
        lockedLane !== null
          ? [openLane]
          : this.pointerInsideCanvas
          ? [this.hoverWorldX < 420 ? 0 : 1]
          : [0, 1];
      const offset = (this.elapsed * 44) % 72;
      ctx.save();
      ctx.strokeStyle = 'rgba(140, 225, 255, 0.55)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([]);
      for (const lane of targetLanes) {
        for (let cy = DEPLOY_MAX_Y - 50 - offset; cy > ENEMY_GATE_PORTAL_Y + 40; cy -= 72) {
          const lx = this.getLaneX(lane, cy);
          ctx.beginPath();
          ctx.moveTo(lx - 18, cy + 10);
          ctx.lineTo(lx, cy - 6);
          ctx.lineTo(lx + 18, cy + 10);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Cursor-tracked preview
    if (this.pointerInsideCanvas) {
      const valid = this.canDeployCardAt(cardId, this.hoverWorldX, this.hoverWorldY);
      const px = Math.max(PLAY_MIN_X + 12, Math.min(PLAY_MAX_X - 12, this.hoverWorldX));
      const py = Math.max(minY + 12, Math.min(DEPLOY_MAX_Y, this.hoverWorldY));

      if (def.kind === 'spell') {
        const stats = getCardStatsAtLevel(cardId, this.save.cardLevels[cardId] ?? 1);
        const radiusMult =
          1 +
          Math.min(
            0.7,
            0.04 * this.getPerkLevel('spell_surge') +
              (cardId === 'barrel_roll' ? 0.25 * this.getPerkLevel('orc_volatile_kegs') : 0)
          );
        const r = stats.spellRadius * radiusMult;
        ctx.fillStyle = valid ? 'rgba(105, 225, 255, 0.22)' : 'rgba(255, 85, 85, 0.18)';
        ctx.strokeStyle = valid ? '#7eeeff' : '#ff6b6b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (def.kind === 'building') {
        if (def.buildingKind === 'spawner') {
          const lane: 0 | 1 = lockedLane !== null ? openLane : px < 420 ? 0 : 1;
          ctx.save();
          ctx.strokeStyle = valid ? 'rgba(120, 200, 255, 0.14)' : 'rgba(255, 95, 95, 0.12)';
          ctx.lineWidth = 144;
          ctx.lineCap = 'butt';
          ctx.setLineDash([]);
          ctx.beginPath();
          for (let y = minY; y <= DEPLOY_MAX_Y; y += 24) {
            const lx = this.getLaneX(lane, y);
            if (y === minY) ctx.moveTo(lx, y);
            else ctx.lineTo(lx, y);
          }
          ctx.lineTo(this.getLaneX(lane, DEPLOY_MAX_Y), DEPLOY_MAX_Y);
          ctx.stroke();
          ctx.restore();
        }

        const bImg =
          (def.buildingSpriteKey ? spriteRegistry.get(def.buildingSpriteKey) : undefined) ??
          (def.buildingFallbackSpriteKey ? spriteRegistry.get(def.buildingFallbackSpriteKey) : undefined);
        ctx.fillStyle = valid ? 'rgba(255, 224, 130, 0.35)' : 'rgba(255, 95, 95, 0.45)';
        ctx.beginPath();
        ctx.ellipse(px, py + 12, def.radius * 1.15, def.radius * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        if (bImg && bImg.width > 0) {
          const bScale = isCompactBattleViewport(this.viewportW, this.viewportH) ? 1.22 : 1.0;
          const bDrawSize = def.drawSize * bScale;
          ctx.globalAlpha = valid ? 0.78 : 0.48;
          ctx.drawImage(bImg, px - bDrawSize / 2, py - bDrawSize * 0.78, bDrawSize, bDrawSize);
          ctx.globalAlpha = 1;
        }

        if (def.buildingKind !== 'spawner') {
          const cardLv = this.save.cardLevels[cardId] ?? 1;
          const stats = getCardStatsAtLevel(cardId, cardLv);
          const eagleLv = this.getPerkLevel('role_eagle_eye');
          const previewRadius =
            def.buildingKind === 'shrine' || def.buildingKind === 'manawell'
              ? stats.attackRange * 0.85
              : def.buildingKind === 'sniper'
              ? Math.round(stats.attackRange * (1 + 0.15 * eagleLv))
              : stats.attackRange;
          ctx.save();
          ctx.strokeStyle = valid
            ? def.buildingKind === 'manawell'
              ? 'rgba(255, 152, 66, 0.78)'
              : def.buildingKind === 'shrine'
              ? 'rgba(255, 224, 130, 0.78)'
              : 'rgba(126, 238, 255, 0.78)'
            : 'rgba(255, 107, 107, 0.75)';
          ctx.lineWidth = 2.8;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.arc(px, py, previewRadius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      } else {
        const lane: 0 | 1 = lockedLane !== null ? openLane : px < 420 ? 0 : 1;
        ctx.save();
        ctx.strokeStyle = valid ? 'rgba(120, 200, 255, 0.14)' : 'rgba(255, 95, 95, 0.12)';
        ctx.lineWidth = 144;
        ctx.lineCap = 'butt';
        ctx.setLineDash([]);
        ctx.beginPath();
        for (let y = minY; y <= DEPLOY_MAX_Y; y += 24) {
          const lx = this.getLaneX(lane, y);
          if (y === minY) ctx.moveTo(lx, y);
          else ctx.lineTo(lx, y);
        }
        ctx.lineTo(this.getLaneX(lane, DEPLOY_MAX_Y), DEPLOY_MAX_Y);
        ctx.stroke();
        ctx.restore();

        const hasAmbush = this.isAmbushActive();
        const positions = computeUnitSpawnPositions(
          px,
          py,
          this.getEffectiveSpawnCount(cardId),
          (hasAmbush ? DEPLOY_MIN_Y_AMBUSH : DEPLOY_MIN_Y_NORMAL) + 12,
          DEPLOY_MAX_Y,
          0
        );

        ctx.fillStyle = valid ? 'rgba(82, 185, 255, 0.45)' : 'rgba(255, 95, 95, 0.45)';
        for (const pos of positions) {
          ctx.beginPath();
          ctx.ellipse(
            pos.x,
            pos.y,
            positions.length > 1 ? 26 : 34,
            positions.length > 1 ? 11 : 15,
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }

        const effCard = getEffectiveCardDisplay(cardId, this.save);
        const primaryWalkKey = effCard.walkSpriteKey ?? def.walkSpriteKey;
        const previewBaseDrawSize = def.drawSize + (effCard.isAwakened ? 6 : 0);
        const sheet =
          (primaryWalkKey ? spriteRegistry.get(primaryWalkKey) : undefined) ??
          (def.fallbackWalkKey ? spriteRegistry.get(def.fallbackWalkKey) : undefined);
        const usingFallback = Boolean(primaryWalkKey && !spriteRegistry.get(primaryWalkKey));
        if (sheet && sheet.width > 0) {
          const sortedPos = [...positions].sort((a, b) => a.y - b.y);
          const mobileUnitScale = computeMobileUnitVisualScale(
            this.viewportW,
            previewBaseDrawSize,
            this.viewportH
          );
          ctx.globalAlpha = valid ? 0.78 : 0.48;
          for (const pos of sortedPos) {
            drawAnimatedWalkSprite(
              ctx,
              sheet,
              pos.x,
              pos.y + 10,
              previewBaseDrawSize * mobileUnitScale,
              false,
              { phase: 0, isMoving: false },
              SOLDIER_WALK_ANIM,
              {
                spriteKey: usingFallback ? def.fallbackWalkKey : primaryWalkKey,
                overlayTint:
                  usingFallback && def.placeholderTint
                    ? { color: '#ffe082', alpha: 0.25, composite: 'source-over' }
                    : undefined,
              }
            );
          }
          ctx.globalAlpha = 1;
        }

        if (positions.length > 1) {
          const minPosY = positions.reduce((acc, pos) => Math.min(acc, pos.y), py);
          const previewDrawSize =
            previewBaseDrawSize *
            computeMobileUnitVisualScale(this.viewportW, previewBaseDrawSize, this.viewportH);
          const pillY = Math.max(84, minPosY - previewDrawSize - 10);
          ctx.fillStyle = valid ? 'rgba(18, 26, 40, 0.88)' : 'rgba(60, 18, 20, 0.9)';
          ctx.strokeStyle = valid ? '#73c6ff' : '#ff6b6b';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(px - 24, pillY - 12, 48, 24, 12);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = valid ? '#e8f5ff' : '#ffd4d4';
          ctx.font = 'bold 14px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`×${positions.length}`, px, pillY + 0.5);
        }
      }
    }

    // Slow-mo tactical pill
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(20, 24, 34, 0.85)';
    ctx.beginPath();
    ctx.roundRect(245, 536, 350, 42, 21);
    ctx.fill();
    ctx.strokeStyle = '#73c6ff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#e8f5ff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('0.35× SLOW-MO · DROP TO DEPLOY', 420, 563);
    ctx.restore();
  }

  private drawBannerZones(ctx: CanvasRenderingContext2D): void {
    for (const bz of this.bannerZones) {
      const alpha = Math.min(1, bz.life / 0.8);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (bz.kind === 'ember') {
        const pulse = 0.88 + Math.sin(this.elapsed * 6 + bz.x * 0.03) * 0.12;
        const grad = ctx.createRadialGradient(bz.x, bz.y, 4, bz.x, bz.y, bz.radius);
        grad.addColorStop(0, `rgba(255, 214, 102, ${0.34 * pulse})`);
        grad.addColorStop(0.55, `rgba(255, 138, 42, ${0.26 * pulse})`);
        grad.addColorStop(1, 'rgba(255, 102, 24, 0.04)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(bz.x, bz.y, bz.radius, 0, Math.PI * 2);
        ctx.fill();

        // Rotating dashed amber-orange ring
        ctx.save();
        ctx.translate(bz.x, bz.y);
        ctx.rotate(this.elapsed * 1.15);
        ctx.strokeStyle = 'rgba(255, 178, 68, 0.88)';
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, bz.radius * 0.94, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // 5 animated rising stylized ember sparks (zero emoji, zero magenta/purple)
        for (let s = 0; s < 5; s++) {
          const cycle = (this.elapsed * 0.95 + s * 0.2 + bz.x * 0.01) % 1;
          const angle = s * 1.256 + bz.y * 0.02;
          const dist = (0.22 + (s % 3) * 0.2) * bz.radius;
          const sx = bz.x + Math.cos(angle) * dist + Math.sin(cycle * Math.PI * 2 + s) * 6;
          const sy = bz.y + Math.sin(angle) * dist * 0.65 - cycle * 32;
          const sz = (1 - cycle) * 7 + 2;
          ctx.fillStyle = cycle < 0.45 ? '#ffe082' : '#ff7043';
          ctx.strokeStyle = '#2a1b14';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(sx, sy - sz * 1.4);
          ctx.lineTo(sx + sz * 0.7, sy);
          ctx.lineTo(sx, sy + sz * 0.8);
          ctx.lineTo(sx - sz * 0.7, sy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else {
        const pulse = 0.86 + Math.sin(this.elapsed * 5) * 0.14;
        const grad = ctx.createRadialGradient(bz.x, bz.y, 6, bz.x, bz.y, bz.radius);
        grad.addColorStop(0, `rgba(255, 240, 175, ${0.32 * pulse})`);
        grad.addColorStop(0.65, `rgba(255, 215, 80, ${0.18 * pulse})`);
        grad.addColorStop(1, 'rgba(255, 200, 60, 0.02)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(bz.x, bz.y, bz.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 224, 130, 0.88)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(bz.x, bz.y, bz.radius * (0.94 + Math.sin(this.elapsed * 4) * 0.03), 0, Math.PI * 2);
        ctx.stroke();

        const bannerImg = spriteRegistry.get('prop_banner_dawn');
        const sway = Math.sin(this.elapsed * 4) * 0.06;
        ctx.save();
        ctx.translate(bz.x, bz.y + 8);
        ctx.rotate(sway);
        if (bannerImg && bannerImg.width > 0) {
          ctx.drawImage(bannerImg, -34, -64, 68, 68);
        } else {
          ctx.strokeStyle = '#2a1b14';
          ctx.lineWidth = 2.6;
          ctx.lineJoin = 'round';
          // Pole
          ctx.fillStyle = '#d9a441';
          ctx.fillRect(-3, -60, 6, 62);
          ctx.strokeRect(-3, -60, 6, 62);
          // Crossbar
          ctx.fillRect(-20, -48, 40, 5);
          ctx.strokeRect(-20, -48, 40, 5);
          // Spear finial
          ctx.fillStyle = '#ffe588';
          ctx.beginPath();
          ctx.moveTo(0, -70);
          ctx.lineTo(6, -58);
          ctx.lineTo(-6, -58);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Swallowtail dawn cloth
          ctx.fillStyle = '#e88b25';
          ctx.beginPath();
          ctx.moveTo(-16, -43);
          ctx.lineTo(16, -43);
          ctx.lineTo(16, -8);
          ctx.lineTo(0, -17);
          ctx.lineTo(-16, -8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Inner gold sunburst emblem
          ctx.fillStyle = '#ffd54f';
          ctx.beginPath();
          for (let r = 0; r < 16; r++) {
            const rad = r % 2 === 0 ? 11 : 5;
            const ang = (r * Math.PI) / 8;
            const px = Math.cos(ang) * rad;
            const py = -28 + Math.sin(ang) * rad;
            if (r === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#fff9d6';
          ctx.beginPath();
          ctx.arc(0, -28, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  private drawDropShadows(ctx: CanvasRenderingContext2D): void {
    for (const d of this.dropVfx) {
      if (!d.showShadow) continue;
      const progress = Math.max(0, Math.min(1, d.elapsed / Math.max(0.01, d.duration)));
      const scale = 0.22 + 0.78 * progress;
      const alpha = 0.16 + 0.42 * progress;
      const baseRx = d.shadowRadius ?? (d.kind === 'meteor' ? 46 : 34);
      const rx = Math.max(8, baseRx * scale);
      const ry = Math.max(4, rx * 0.42);
      ctx.save();
      ctx.fillStyle = `rgba(14, 10, 8, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(d.targetX, d.targetY + 4, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const p of this.pendingSpellImpacts) {
      const t = Math.max(0, Math.min(1, 1 - p.delay / Math.max(0.01, p.totalDelay)));
      const scale = 0.22 + 0.78 * t;
      const alpha = 0.16 + 0.42 * t;
      ctx.save();
      if (p.cardId === 'wiz_fireball') {
        ctx.fillStyle = `rgba(255, 138, 66, ${(alpha * 0.34).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * scale, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(255, 183, 77, ${(0.45 + 0.5 * t).toFixed(3)})`;
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 7]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = `rgba(255, 112, 67, ${(0.5 + 0.45 * t).toFixed(3)})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * scale, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.cardId === 'barrel_roll') {
        ctx.fillStyle = `rgba(214, 142, 64, ${(alpha * 0.3).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * scale, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(255, 184, 92, ${(0.45 + 0.45 * t).toFixed(3)})`;
        ctx.lineWidth = 2.8;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = `rgba(255, 213, 128, ${(0.55 + 0.4 * t).toFixed(3)})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * scale, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.cardId === 'elf_volley') {
        const pulse = 0.85 + Math.sin(this.elapsed * 10) * 0.15;
        ctx.fillStyle = `rgba(52, 211, 153, ${(0.12 + 0.16 * t).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(110, 245, 210, ${((0.55 + 0.4 * t) * pulse).toFixed(3)})`;
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = `rgba(126, 238, 255, ${(0.5 + 0.45 * t).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * scale, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.cardId === 'frost_nova') {
        const pulse = 0.86 + Math.sin(this.elapsed * 9) * 0.14;
        ctx.fillStyle = `rgba(108, 226, 255, ${(0.12 + 0.16 * t).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(108, 226, 255, ${((0.55 + 0.4 * t) * pulse).toFixed(3)})`;
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (p.cardId === 'spartan_flare') {
        const pulse = 0.86 + Math.sin(this.elapsed * 9) * 0.14;
        ctx.fillStyle = `rgba(255, 213, 79, ${(0.12 + 0.16 * t).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(255, 213, 79, ${((0.55 + 0.4 * t) * pulse).toFixed(3)})`;
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        const pulse = 0.86 + Math.sin(this.elapsed * 9) * 0.14;
        ctx.fillStyle = `rgba(115, 240, 155, ${(0.1 + 0.14 * t).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(115, 240, 155, ${((0.48 + 0.4 * t) * pulse).toFixed(3)})`;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([9, 6]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }
  }

  private drawProps(ctx: CanvasRenderingContext2D): void {
    if (this.def.layout?.bgSpriteKey && spriteRegistry.get(this.def.layout.bgSpriteKey)?.width) {
      return;
    }
    for (const p of this.def.props) {
      // Keep props outside active bridge / lane corridor
      if (p.y > RIVER_TOP - 28 && p.y < RIVER_BOTTOM + 28) continue;
      if (Math.abs(p.x - LANE_X[0]) < 84 || Math.abs(p.x - LANE_X[1]) < 84) continue;
      if (p.y < 230 || p.y > 1060) continue;
      this.drawSingleProp(ctx, p);
    }
  }

  private drawSingleProp(ctx: CanvasRenderingContext2D, p: PropDef): void {
    const img = spriteRegistry.get(`prop_${p.kind}`);
    if (img && img.width > 0) {
      const sz = (p.kind === 'tree' ? 76 : p.kind === 'ruin' ? 68 : 48) * p.scale;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + sz * 0.14, sz * 0.34, sz * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(img, p.x - sz * 0.5, p.y - sz * 0.78, sz, sz);
    }
  }

  private drawFramingProp(
    ctx: CanvasRenderingContext2D,
    spriteKey: string,
    x: number,
    footY: number,
    size: number,
    flipX = false,
    alpha = 1
  ): void {
    const img = spriteRegistry.get(spriteKey);
    if (!img || img.width === 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    // Soft grounded shadow under prop base
    ctx.fillStyle = 'rgba(12, 9, 7, 0.24)';
    ctx.beginPath();
    ctx.ellipse(x, footY - size * 0.04, size * 0.34, size * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(x, footY);
    if (flipX) ctx.scale(-1, 1);
    ctx.drawImage(img, -size * 0.5, -size, size, size);
    ctx.restore();
  }

  private drawEnemyGate(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    const tier = getWaveTier(this.waveNumber);
    const tieredKey = getEnemyGateSpriteKey(this.expeditionId, this.waveNumber);
    const fallbackKey = this.def.enemyGateSpriteKey;
    const tieredImg = tieredKey ? spriteRegistry.get(tieredKey) : undefined;
    const fallbackImg = fallbackKey ? spriteRegistry.get(fallbackKey) : undefined;
    const gateImg =
      tieredImg && tieredImg.width > 0
        ? tieredImg
        : fallbackImg && fallbackImg.width > 0
        ? fallbackImg
        : undefined;
    const framing = GATE_FRAMING_BY_WORLD[this.expeditionId];
    const baseY = tier === 'boss' ? 224 : tier === 'miniboss' ? 220 : 218;
    let barY = 74;

    if (gateImg && gateImg.width > 0) {
      const maxW = tier === 'boss' ? 635 : tier === 'miniboss' ? 605 : 580;
      const maxH = tier === 'boss' ? 285 : tier === 'miniboss' ? 265 : 195;
      const scale = Math.min(maxW / gateImg.width, maxH / gateImg.height);
      const targetW = gateImg.width * scale;
      const targetH = gateImg.height * scale;
      const drawX = 420 - targetW / 2;
      const drawY = baseY - targetH;

      // Layer 0: Tiered battle/command aura behind battlements & central citadel
      if (tier === 'miniboss') {
        const pulse = 0.16 + Math.sin(this.elapsed * 3.1) * 0.06;
        const auraY = drawY + targetH * 0.45;
        const auraGrad = ctx.createRadialGradient(420, auraY, 24, 420, auraY, targetW * 0.56);
        auraGrad.addColorStop(0, `rgba(255, 183, 51, ${pulse.toFixed(3)})`);
        auraGrad.addColorStop(0.6, `rgba(255, 136, 0, ${(pulse * 0.45).toFixed(3)})`);
        auraGrad.addColorStop(1, 'rgba(255, 136, 0, 0)');
        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.ellipse(420, auraY, targetW * 0.58, targetH * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (tier === 'boss') {
        const pulse = 0.22 + Math.sin(this.elapsed * 3.6) * 0.07;
        const spireY = drawY + targetH * 0.36;
        const outerGrad = ctx.createRadialGradient(420, spireY, 28, 420, spireY, targetW * 0.62);
        outerGrad.addColorStop(0, `rgba(255, 213, 79, ${(pulse * 0.95).toFixed(3)})`);
        outerGrad.addColorStop(0.42, `rgba(229, 57, 53, ${(pulse * 0.78).toFixed(3)})`);
        outerGrad.addColorStop(1, 'rgba(229, 57, 53, 0)');
        ctx.fillStyle = outerGrad;
        ctx.beginPath();
        ctx.ellipse(420, spireY, targetW * 0.64, targetH * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();

        // Subtle rising cartoon gold/amber spark motes behind the central citadel spire
        for (let i = 0; i < 8; i++) {
          const cycle = (this.elapsed * 0.55 + i * 0.137) % 1;
          const driftX =
            420 + Math.sin(i * 2.1 + this.elapsed * 1.4) * (42 + (i % 3) * 26);
          const sparkY = drawY + targetH * 0.52 - cycle * 96;
          const alpha = Math.sin(cycle * Math.PI) * 0.85;
          const radius = 2.2 + (i % 3) * 0.8;
          ctx.fillStyle =
            i % 2 === 0
              ? `rgba(255, 224, 110, ${alpha.toFixed(3)})`
              : `rgba(255, 167, 38, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(driftX, sparkY, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Layer 1: Tall biome props tucked behind the gate's upper-outer corners
      if (framing) {
        const leftLayer1X = Math.min(156, drawX - 18);
        const rightLayer1X = Math.max(684, drawX + targetW + 18);
        this.drawFramingProp(ctx, framing.flankKey, leftLayer1X, baseY - targetH * 0.14, 132, false, 0.98);
        this.drawFramingProp(
          ctx,
          framing.flankKey,
          rightLayer1X,
          baseY - targetH * 0.14,
          132,
          true,
          0.98
        );
      }

      // Layer 2: Multi-stop ground-contact ambient occlusion band + dark portal threshold shadows
      const aoGrad = ctx.createLinearGradient(0, baseY - 10, 0, baseY + 11);
      aoGrad.addColorStop(0, 'rgba(12, 9, 7, 0.36)');
      aoGrad.addColorStop(0.45, 'rgba(12, 9, 7, 0.16)');
      aoGrad.addColorStop(1, 'rgba(12, 9, 7, 0)');
      ctx.fillStyle = aoGrad;
      ctx.beginPath();
      ctx.roundRect(drawX + 6, baseY - 10, targetW - 12, 21, 10);
      ctx.fill();

      for (const lane of [0, 1] as const) {
        const lx = this.getLaneX(lane, baseY);
        const portalGrad = ctx.createRadialGradient(lx, baseY + 1, 6, lx, baseY + 1, 42);
        portalGrad.addColorStop(0, 'rgba(10, 8, 6, 0.30)');
        portalGrad.addColorStop(1, 'rgba(10, 8, 6, 0)');
        ctx.fillStyle = portalGrad;
        ctx.beginPath();
        ctx.ellipse(lx, baseY + 1, 42, 9, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Layer 3: Gate sprite (aspect-preserving, zero squash)
      ctx.drawImage(gateImg, drawX, drawY, targetW, targetH);
      if (this.gateHitFlash > 0) {
        drawCompositeFlashMask(
          ctx,
          gateImg,
          drawX,
          drawY,
          targetW,
          targetH,
          '#ffffff',
          0.48,
          'lighter',
          tieredImg && tieredImg.width > 0 ? tieredKey : fallbackKey
        );
      }

      // Layer 4: Foreground masking props strictly outside both spawn arches ([185..295] & [545..655])
      if (framing) {
        const leftFlankX = Math.min(168, drawX + 6);
        const leftBaseX = Math.min(180, drawX + 38);
        const rightFlankX = Math.max(672, drawX + targetW - 6);
        const rightBaseX = Math.max(660, drawX + targetW - 38);
        this.drawFramingProp(ctx, framing.flankKey, leftFlankX, baseY + 6, 118, false);
        this.drawFramingProp(ctx, framing.baseKey, leftBaseX, baseY + 10, 76, false);
        this.drawFramingProp(ctx, framing.flankKey, rightFlankX, baseY + 6, 118, true);
        this.drawFramingProp(ctx, framing.baseKey, rightBaseX, baseY + 10, 76, true);
        this.drawFramingProp(ctx, framing.baseKey, 420, baseY + 8, 72, false);
      }

      barY = Math.max(108, drawY + 48);
    } else {
      // Gate shadow
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.roundRect(142, 118, 556, 112, 20);
      ctx.fill();

      // Stone battlement wall spanning both lanes
      ctx.fillStyle = this.gateHitFlash > 0 ? '#ffd0c4' : '#3a323b';
      ctx.strokeStyle = '#1b141a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(146, 108, 548, 102, 14);
      ctx.fill();
      ctx.stroke();

      // Battlement merlons
      ctx.fillStyle = this.gateHitFlash > 0 ? '#ffe6db' : '#4e4450';
      for (let x = 160; x <= 650; x += 56) {
        ctx.fillRect(x, 94, 34, 22);
        ctx.strokeRect(x, 94, 34, 22);
      }

      // Two dark iron spawn portals over left & right lanes
      for (const lx of LANE_X) {
        ctx.fillStyle = '#1a0f12';
        ctx.beginPath();
        ctx.roundRect(lx - 42, 142, 84, 72, [42, 42, 6, 6]);
        ctx.fill();
        ctx.strokeStyle = tier === 'boss' ? '#ff6257' : '#803838';
        ctx.lineWidth = 4;
        ctx.stroke();
      }

      // Central crimson banner emblem
      ctx.fillStyle = '#b8322f';
      ctx.beginPath();
      ctx.roundRect(388, 118, 64, 78, 8);
      ctx.fill();
      ctx.strokeStyle = '#f2c14e';
      ctx.lineWidth = 3;
      ctx.stroke();
      const bannerIconKey =
        tier === 'boss' ? 'icon_boss' : tier === 'miniboss' ? 'icon_swords' : 'icon_wave';
      const bannerImg = spriteRegistry.get(bannerIconKey);
      if (bannerImg && bannerImg.width > 0) {
        ctx.drawImage(bannerImg, 420 - 18, 157 - 18, 36, 36);
      } else {
        ctx.fillStyle = '#ffe082';
        ctx.font = 'bold 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(tier === 'boss' ? 'BOSS' : 'WAVE', 420, 162);
      }
      barY = 108;
    }

    // Layer 5: Tiered Floating Gate HP Bar & Nameplate (+ Boss Gate Immunity Ward)
    const gateImmune = this.isEnemyGateImmune();
    if (gateImmune) {
      const pulse = 0.65 + Math.sin(this.elapsed * 4.5) * 0.25;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 215, 79, ${(0.32 * pulse).toFixed(3)})`;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.ellipse(420, baseY - 18, 290, 62, 0, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 232, 130, ${(0.88 * pulse).toFixed(3)})`;
      ctx.lineWidth = 3.5;
      ctx.setLineDash([16, 10]);
      ctx.lineDashOffset = -this.elapsed * 28;
      ctx.beginPath();
      ctx.ellipse(420, baseY - 18, 290, 62, 0, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.stroke();
      ctx.setLineDash([]);

      const shieldImg = spriteRegistry.get('icon_shield');
      if (shieldImg && shieldImg.width > 0) {
        ctx.drawImage(shieldImg, 420 - 18, baseY + 26, 36, 36);
      } else {
        ctx.fillStyle = '#ffd54f';
        ctx.strokeStyle = '#2a1b14';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(420, baseY + 26);
        ctx.lineTo(435, baseY + 32);
        ctx.lineTo(432, baseY + 48);
        ctx.lineTo(420, baseY + 58);
        ctx.lineTo(408, baseY + 48);
        ctx.lineTo(405, baseY + 32);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    const hpText = `${Math.ceil(this.gateHp)}/${this.gateMaxHp}`;
    const baseLabel =
      tier === 'boss'
        ? `BOSS CITADEL ${hpText}`
        : tier === 'miniboss'
        ? `WAR GATE ${hpText}`
        : `ENEMY GATE ${hpText}`;
    const label = gateImmune ? `${baseLabel} · SHIELDED` : baseLabel;
    const barWidth = tier === 'boss' ? 292 : tier === 'miniboss' ? 276 : 260;
    const barColor = gateImmune
      ? '#c8a951'
      : tier === 'boss'
      ? '#e53935'
      : tier === 'miniboss'
      ? '#ff7043'
      : '#ef5350';
    this.drawHpBar(ctx, 420, barY, barWidth, this.gateHp / Math.max(1, this.gateMaxHp), barColor);

    ctx.font = tier === 'boss' ? 'bold 13.5px system-ui, sans-serif' : 'bold 13px system-ui, sans-serif';
    const textW = ctx.measureText(label).width;
    const badgeKey = gateImmune
      ? 'icon_shield'
      : tier === 'boss'
      ? 'icon_boss'
      : tier === 'miniboss'
      ? 'icon_swords'
      : null;
    const badgeImg = badgeKey ? spriteRegistry.get(badgeKey) : undefined;
    const hasBadge = Boolean(badgeImg && badgeImg.width > 0);
    const badgeSize = tier === 'boss' ? 17 : 15;
    const badgeGap = hasBadge ? badgeSize + 6 : 0;
    const pillH = tier === 'boss' ? 24 : tier === 'miniboss' ? 22 : 19;
    const pillW = Math.max(tier === 'boss' ? 250 : tier === 'miniboss' ? 232 : 220, textW + badgeGap + 24);
    const pillX = 420 - pillW / 2;
    const pillY = barY - pillH - 3;

    if (gateImmune) {
      ctx.fillStyle = 'rgba(38, 30, 14, 0.92)';
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 10);
      ctx.fill();
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    } else if (tier === 'boss') {
      ctx.fillStyle = 'rgba(30, 10, 12, 0.9)';
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 10);
      ctx.fill();
      ctx.strokeStyle = '#e53935';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(pillX + 2.2, pillY + 2.2, pillW - 4.4, pillH - 4.4, 8);
      ctx.stroke();
    } else if (tier === 'miniboss') {
      ctx.fillStyle = 'rgba(26, 17, 10, 0.86)';
      ctx.strokeStyle = 'rgba(255, 179, 0, 0.9)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 10);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(18, 14, 14, 0.72)';
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 9);
      ctx.fill();
    }

    const totalContentW = textW + badgeGap;
    const contentStartX = 420 - totalContentW / 2;
    if (hasBadge && badgeImg) {
      ctx.drawImage(
        badgeImg,
        contentStartX,
        pillY + (pillH - badgeSize) / 2,
        badgeSize,
        badgeSize
      );
    }

    ctx.fillStyle = gateImmune ? '#ffe89e' : tier === 'boss' ? '#ffecb3' : tier === 'miniboss' ? '#ffe8a3' : '#fff3e0';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, contentStartX + badgeGap, pillY + pillH / 2 + 0.5);

    // Enemy Spawn Counter pill directly above the Enemy Gate nameplate & HP bar (only while reinforcements remain)
    const toSpawn = this.getEnemiesToSpawn();
    if (toSpawn > 0) {
      const spawnLabel = `LEFT TO SPAWN: ${toSpawn}`;
      ctx.font = 'bold 11.5px system-ui, sans-serif';
      const spawnTextW = ctx.measureText(spawnLabel).width;
      const spawnPillW = Math.max(150, spawnTextW + 24);
      const spawnPillH = 20;
      const spawnPillX = 420 - spawnPillW / 2;
      const spawnPillY = pillY - 23;

      ctx.fillStyle = 'rgba(16, 14, 20, 0.88)';
      ctx.beginPath();
      ctx.roundRect(spawnPillX, spawnPillY, spawnPillW, spawnPillH, 10);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = '#ffe8a3';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(spawnLabel, 420, spawnPillY + spawnPillH / 2 + 0.5);
    }
    ctx.restore();
  }

  private drawEnemyTowers(ctx: CanvasRenderingContext2D): void {
    for (const t of this.enemyTowers) {
      if (t.hp <= 0) continue;
      ctx.save();

      const baseH = isCompactBattleViewport(this.viewportW, this.viewportH)
        ? Math.round(112 * 1.2)
        : 112;
      const img = spriteRegistry.get(t.spriteKey);
      const w =
        img && img.width > 0 && img.height > 0
          ? Math.round(baseH * (img.width / Math.max(1, img.height)))
          : baseH;
      const towerFootY = t.y + Math.round(baseH * 0.2);

      // Ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(
        t.x,
        towerFootY,
        Math.max(t.radius * 1.12, w * 0.34),
        Math.round(baseH * 0.105),
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // Subtle red base ring
      ctx.strokeStyle = 'rgba(255, 88, 80, 0.78)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(
        t.x,
        towerFootY - 1,
        Math.max(t.radius * 1.02, w * 0.31),
        Math.round(baseH * 0.095),
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      if (img && img.width > 0) {
        ctx.drawImage(img, t.x - w / 2, t.y - baseH * 0.76, w, baseH);
        if (t.hitFlash > 0) {
          drawCompositeFlashMask(
            ctx,
            img,
            t.x - w / 2,
            t.y - baseH * 0.76,
            w,
            baseH,
            '#ffffff',
            0.55,
            'lighter',
            t.spriteKey
          );
        }
      } else {
        ctx.fillStyle = '#5c4b47';
        ctx.strokeStyle = '#22150f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(t.x, t.y - 10, t.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Muzzle glow when firing
      if (t.muzzleFlash > 0) {
        const a = Math.min(1, t.muzzleFlash / 0.16);
        const glowColor =
          t.style === 'sunbolt'
            ? `rgba(255, 224, 130, ${(0.85 * a).toFixed(3)})`
            : t.style === 'ember_bolt'
            ? `rgba(255, 138, 66, ${(0.85 * a).toFixed(3)})`
            : t.style === 'boulder'
            ? `rgba(215, 204, 200, ${(0.8 * a).toFixed(3)})`
            : `rgba(255, 120, 100, ${(0.8 * a).toFixed(3)})`;
        const muzzleY = t.y - Math.round(baseH * 0.35);
        const grad = ctx.createRadialGradient(t.x, muzzleY, 2, t.x, muzzleY, 26);
        grad.addColorStop(0, glowColor);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(t.x, muzzleY, 26, 0, Math.PI * 2);
        ctx.fill();
      }

      this.drawHpBar(ctx, t.x, t.y - baseH * 0.76 - 8, 56, t.hp / Math.max(1, t.maxHp), '#ef5350');
      ctx.restore();
    }
  }

  private drawKeepAndTurrets(ctx: CanvasRenderingContext2D): void {
    const cmdFaction = COMMANDER_DEFS[this.activeCommander]?.factionId;
    const battleKeepKey = getBattleKeepSpriteKey(this.save.castleLevels.keep, cmdFaction);
    const defaultKeepKey = getBattleKeepSpriteKey(this.save.castleLevels.keep);
    const fallbackKeepKey = getCastleBuildingSpriteKey('keep', this.save.castleLevels.keep);
    const battleImg = spriteRegistry.get(battleKeepKey);
    const defaultImg = spriteRegistry.get(defaultKeepKey);
    const resolvedKey =
      battleImg && battleImg.width > 0
        ? battleKeepKey
        : defaultImg && defaultImg.width > 0
        ? defaultKeepKey
        : fallbackKeepKey;
    const keepImg =
      battleImg && battleImg.width > 0
        ? battleImg
        : defaultImg && defaultImg.width > 0
        ? defaultImg
        : spriteRegistry.get(fallbackKeepKey);
    const keepScale = isCompactBattleViewport(this.viewportW, this.viewportH) ? 1.18 : 1.0;
    const box = getBattleKeepDrawBox(keepScale);

    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(KEEP_X, KEEP_Y + 58, 106 * keepScale, 20 * keepScale, 0, 0, Math.PI * 2);
    ctx.fill();

    const keepRec = this.keepRecoil > 0 ? Math.sin((this.keepRecoil / 0.18) * Math.PI) : 0;
    const keepScaleX = 1 + keepRec * 0.035;
    const keepScaleY = 1 - keepRec * 0.04;
    const keepRecOffY = keepRec * 2;

    if (keepImg && keepImg.width > 0 && keepImg.height > 0) {
      const aspect = keepImg.width / keepImg.height;
      let drawW = box.drawW;
      let drawH = box.drawH;
      if (Math.abs(aspect - 1) > 0.01) {
        if (aspect > 1) {
          drawH = box.drawW / aspect;
        } else {
          drawW = box.drawH * aspect;
        }
      }
      const drawX = KEEP_X - drawW / 2;
      const drawY = box.drawY + box.drawH - drawH;
      const keepBaseY = drawY + drawH;
      ctx.save();
      ctx.translate(KEEP_X, keepBaseY);
      ctx.scale(keepScaleX, keepScaleY);
      ctx.translate(-KEEP_X, -keepBaseY + keepRecOffY);
      ctx.drawImage(keepImg, drawX, drawY, drawW, drawH);
      if (this.keepHitFlash > 0) {
        drawCompositeFlashMask(
          ctx,
          keepImg,
          drawX,
          drawY,
          drawW,
          drawH,
          '#ffffff',
          0.48,
          'lighter',
          resolvedKey
        );
      }
      ctx.restore();
    } else {
      const keepBaseY = KEEP_Y + 30;
      ctx.save();
      ctx.translate(KEEP_X, keepBaseY);
      ctx.scale(keepScaleX, keepScaleY);
      ctx.translate(-KEEP_X, -keepBaseY + keepRecOffY);
      ctx.fillStyle = '#3b6db0';
      ctx.fillRect(KEEP_X - 70, KEEP_Y - 70, 140, 100);
      ctx.restore();
    }

    // Subtle biome base framing props tucked around Royal Keep corners
    const keepFraming = GATE_FRAMING_BY_WORLD[this.expeditionId];
    if (keepFraming) {
      this.drawFramingProp(ctx, keepFraming.baseKey, KEEP_X - 88, KEEP_Y + 64, 64, false, 0.96);
      this.drawFramingProp(ctx, keepFraming.baseKey, KEEP_X + 88, KEEP_Y + 64, 64, true, 0.96);
    }

    // Flanking Outpost Turrets (Masons Lv 2+)
    if (this.save.castleLevels.masons >= 2) {
      const s = computeMobileStructureVisualScale(this.viewportW, this.viewportH);
      const th = Math.round(108 * s);
      const primaryKey =
        this.save.castleLevels.masons >= 4 ? 'tower_archer_lv3' : 'tower_archer_lv2';
      const fallbackKey =
        primaryKey === 'tower_archer_lv3' ? 'tower_archer_lv2' : 'tower_archer_lv3';
      const factionTurretKey =
        cmdFaction && cmdFaction !== 'crownward'
          ? FACTION_TURRET_SPRITE_KEYS[cmdFaction]
          : undefined;
      const factionImg = factionTurretKey ? spriteRegistry.get(factionTurretKey) : undefined;
      const primaryImg = spriteRegistry.get(primaryKey);
      const fallbackImg = spriteRegistry.get(fallbackKey);
      const tImg =
        factionImg && factionImg.width > 0
          ? factionImg
          : primaryImg && primaryImg.width > 0
          ? primaryImg
          : fallbackImg;
      const aspect =
        tImg && tImg.width > 0 && tImg.height > 0 ? tImg.width / tImg.height : 1;
      const tw = Math.round(th * aspect);
      const baseY = 1094;
      for (const lane of [0, 1] as const) {
        const tx = this.getLaneX(lane, 1065);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(tx, baseY + 4, 34 * s, 12 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        const tRec =
          this.turretRecoil[lane] > 0 ? Math.sin((this.turretRecoil[lane] / 0.18) * Math.PI) : 0;
        const tScaleX = 1 + tRec * 0.08;
        const tScaleY = 1 - tRec * 0.09;
        const tOffY = tRec * 3;
        ctx.save();
        ctx.translate(tx, baseY);
        ctx.scale(tScaleX, tScaleY);
        ctx.translate(-tx, -baseY + tOffY);
        if (tImg && tImg.width > 0) {
          ctx.drawImage(tImg, tx - tw / 2, baseY - th + 8, tw, th);
        } else {
          ctx.fillStyle = '#8e96a4';
          ctx.strokeStyle = '#22150f';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.roundRect(tx - tw * 0.28, baseY - th * 0.56, tw * 0.56, th * 0.56, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#3b6db0';
          ctx.beginPath();
          ctx.moveTo(tx - tw * 0.38, baseY - th * 0.52);
          ctx.lineTo(tx, baseY - th * 0.92);
          ctx.lineTo(tx + tw * 0.38, baseY - th * 0.52);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    this.drawHpBar(ctx, KEEP_X, KEEP_Y + 74, 220, this.keepHp / Math.max(1, this.keepMaxHp), '#45d46e');
    ctx.save();
    ctx.fillStyle = 'rgba(18, 14, 14, 0.78)';
    ctx.strokeStyle = 'rgba(115, 224, 145, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(KEEP_X - 112, KEEP_Y + 87, 224, 22, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e8ffe9';
    ctx.font = 'bold 13.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`ROYAL KEEP ${Math.ceil(this.keepHp)}/${this.keepMaxHp}`, KEEP_X, KEEP_Y + 98);
    ctx.restore();
  }

  private drawMonarchCommander(ctx: CanvasRenderingContext2D): void {
    const { x: cmdX, footY: cmdFootY } = this.getCommanderWorldPos();

    // Royal gold command aura under Keep Commander
    ctx.strokeStyle = 'rgba(255, 213, 79, 0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cmdX, cmdFootY, 30, 12, 0, 0, Math.PI * 2);
    ctx.stroke();

    const compactView = isCompactBattleViewport(this.viewportW, this.viewportH);
    const drawSize = compactView ? Math.round(66 * 1.32) : 66;
    const shadowScale = compactView ? 1.45 : 1.25;

    if (this.activeCommander === 'monarch') {
      drawMonarchWithWeapon(ctx, {
        gender: this.save.monarchGender,
        kitId: this.save.equippedKit,
        x: cmdX,
        footY: cmdFootY,
        drawSize,
        facingLeft: this.monarchFacingLeft,
        anim: { phase: 0, isMoving: false },
        elapsed: this.elapsed,
        attackProgress: this.monarchAttackAnim,
        shadowScale,
      });
      return;
    }

    const cmdDef = COMMANDER_DEFS[this.activeCommander];
    const readyKey = cmdDef?.readySpriteKey;
    const readySprite = readyKey ? spriteRegistry.get(readyKey) : undefined;
    if (readySprite && readySprite.width > 0 && readySprite.height > 0) {
      const recoilStyle =
        this.activeCommander === 'grimgut' || this.activeCommander === 'leos'
          ? 'heavy'
          : this.activeCommander === 'lyra'
          ? 'longbow'
          : this.activeCommander === 'oakheart' || this.activeCommander === 'tinkerspark'
          ? 'crossbow'
          : 'caster';
      drawReadyCommanderSprite(ctx, readySprite, {
        cacheKey: readyKey!,
        x: cmdX,
        footY: cmdFootY,
        drawSize,
        facingLeft: this.monarchFacingLeft,
        elapsed: this.elapsed,
        attackProgress: this.monarchAttackAnim,
        shadowScale,
        recoilStyle,
      });
      return;
    }

    // Fallback while standing ready sprite finishes loading
    const portraitKey = cmdDef?.portraitSpriteKey;
    const portraitImg = portraitKey ? spriteRegistry.get(portraitKey) : undefined;
    ctx.fillStyle = 'rgba(26, 18, 12, 0.28)';
    ctx.beginPath();
    ctx.ellipse(cmdX, cmdFootY, 13 * shadowScale, 5.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    const cy = cmdFootY - drawSize * 0.42;
    const r = drawSize * 0.34;
    if (portraitImg && portraitImg.width > 0 && portraitImg.height > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cmdX, cy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(portraitImg, cmdX - r, cy - r, r * 2, r * 2);
      ctx.restore();
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cmdX, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = cmdDef?.accentColor ?? '#ffd54f';
      ctx.strokeStyle = '#22150f';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cmdX, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawUnits(ctx: CanvasRenderingContext2D): void {
    const len = this.units.length;
    this.renderSortedUnits.length = len;
    for (let i = 0; i < len; i++) {
      this.renderSortedUnits[i] = this.units[i];
    }
    for (let i = 1; i < len; i++) {
      const key = this.renderSortedUnits[i];
      let j = i - 1;
      while (j >= 0 && this.renderSortedUnits[j].y > key.y) {
        this.renderSortedUnits[j + 1] = this.renderSortedUnits[j];
        j--;
      }
      this.renderSortedUnits[j + 1] = key;
    }
    const sorted = this.renderSortedUnits;
    const gladeBothActive =
      this.expeditionId === 'elven_greatwood' &&
      this.gladeActiveTimer > 0 &&
      this.gladeMode === 'both';
    const gladeBothX = gladeBothActive ? this.getLaneX(this.gladeLane, 760) : 0;
    const mireActive = this.expeditionId === 'orc_war_marsh';
    const mireX0 = mireActive ? this.getLaneX(0, 670) : 0;
    const mireX1 = mireActive ? this.getLaneX(1, 670) : 0;
    const leylineActive = this.expeditionId === 'wizard_ember_spire';
    const leylineBothSurged = leylineActive && this.leylineSurgeTimer > 0 && this.leylineMode === 'both';
    const leylineBothX = leylineBothSurged ? this.getLaneX(this.leylineLane, 740) : 0;

    for (let ui = 0; ui < len; ui++) {
      const u = sorted[ui];
      const footY = u.y + u.radius * 0.65;

      // Rampage max-stack glow swell + merge scale + adaptive mobile readability boost
      const maxRampage = u.team === 'player' && u.rampageStacks >= 3;
      const mergeScale = u.mergeTier === 2 ? 1.24 : u.mergeTier === 1 ? 1.12 : 1.0;
      const mobileUnitScale = computeMobileUnitVisualScale(
        this.viewportW,
        u.drawSize,
        this.viewportH
      );
      const drawSize =
        (maxRampage ? u.drawSize * 1.12 : u.drawSize) * mergeScale * mobileUnitScale;

      // High-readability team ground ring (cached stamp with fallback)
      const teamStamp = getTeamRingStamp(u.team, u.isBoss, false);
      if (teamStamp && teamStamp.width > 0) {
        const rw = u.radius * 2.15;
        const rh = u.radius * 0.96;
        ctx.drawImage(teamStamp, u.x - rw * 0.5, footY - rh * 0.5, rw, rh);
      } else {
        ctx.strokeStyle =
          u.team === 'player' ? 'rgba(74, 168, 255, 0.9)' : 'rgba(255, 90, 82, 0.85)';
        ctx.lineWidth = u.isBoss ? 3.5 : 2.5;
        ctx.beginPath();
        ctx.ellipse(u.x, footY, u.radius * 0.95, u.radius * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Awakened mythic gold aura ring at feet (zero canvas filter, zero allocations)
      if (u.isAwakened) {
        const auraPulse = 0.85 + Math.sin(this.elapsed * 4.2 + u.id * 0.7) * 0.15;
        ctx.strokeStyle = `rgba(255, 213, 79, ${(0.78 * auraPulse).toFixed(3)})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(
          u.x,
          footY,
          u.radius * 1.15 * auraPulse,
          u.radius * 0.52 * auraPulse,
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }

      // Cursed Miniboss ("Hex Fiend") pulsing violet/magenta ground double ring & rising wisps (zero canvas filter)
      if (u.isHexFiend) {
        ctx.save();
        const fPulse = 0.88 + Math.sin(this.elapsed * 5.2 + u.id * 0.9) * 0.12;
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(
          u.x,
          footY,
          u.radius * 1.32 * fPulse,
          u.radius * 0.6 * fPulse,
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();

        ctx.strokeStyle = '#f472b6';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = this.elapsed * 26;
        ctx.beginPath();
        ctx.ellipse(u.x, footY, u.radius * 1.12, u.radius * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Act II+ Elite two-stroke golden ground aura ring (zero canvas filter)
      if (u.isElite) {
        ctx.strokeStyle = '#ffd54f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(u.x, footY, u.radius * 1.24, u.radius * 0.56, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.save();
        ctx.strokeStyle = '#fff3b0';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([7, 5]);
        ctx.lineDashOffset = -this.elapsed * 20;
        ctx.beginPath();
        ctx.ellipse(u.x, footY, u.radius * 1.08, u.radius * 0.48, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Frost/Aegis shield ring if active (centered on torso above team ground ellipse)
      if (u.shieldHp > 0) {
        const ringTopY = footY - u.radius * 0.42;
        const shieldCy = footY - drawSize * 0.56;
        const shieldR = Math.min(drawSize * 0.40, Math.max(12, ringTopY - shieldCy - 2));
        const shieldStamp = getShieldBubbleStamp(
          u.faction === 'crownward' ? 'crownward' : 'frost'
        );
        if (shieldStamp && shieldStamp.width > 0) {
          const bs = shieldR * 2.4;
          ctx.drawImage(shieldStamp, u.x - bs * 0.5, shieldCy - bs * 0.5, bs, bs);
        } else {
          ctx.fillStyle =
            u.faction === 'crownward' ? 'rgba(255, 224, 130, 0.14)' : 'rgba(155, 232, 255, 0.14)';
          ctx.strokeStyle = u.faction === 'crownward' ? '#ffe082' : '#9be8ff';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.arc(u.x, shieldCy, shieldR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Spartan Shield Wall golden link ring (cached stamp with fallback)
      if (
        u.team === 'player' &&
        u.phalanxLinked &&
        (u.faction === 'solar' ||
          this.getSynergyTier('solar') >= 4 ||
          this.getPerkLevel('asc_mix_aegis_phalanx') > 0)
      ) {
        const phalanxStamp = getTeamRingStamp(u.team, u.isBoss, true);
        if (phalanxStamp && phalanxStamp.width > 0) {
          const pw = u.radius * 2.55;
          const ph = u.radius * 1.2;
          ctx.drawImage(phalanxStamp, u.x - pw * 0.5, footY - ph * 0.5, pw, ph);
        } else {
          ctx.strokeStyle = 'rgba(255, 213, 79, 0.85)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(u.x, footY, u.radius * 1.18, u.radius * 0.56, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Charge momentum streaks & max-charge golden arc (zero canvas filter, zero allocations)
      if (u.isCharger && u.chargeReady && u.chargeDistPx >= CHARGE_FULL_DIST_PX * 0.3) {
        const cr = Math.min(1, u.chargeDistPx / CHARGE_FULL_DIST_PX);
        const dirY = u.team === 'enemy' ? -1 : 1;
        const streakLen = 12 + cr * 16;
        const bob = Math.sin(this.elapsed * 22 + u.id) * 3;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 224, 130, ${(0.35 + 0.45 * cr).toFixed(3)})`;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(u.x - u.radius * 0.65, footY + dirY * (4 + bob));
        ctx.lineTo(u.x - u.radius * 0.65, footY + dirY * (4 + bob + streakLen * 0.85));
        ctx.moveTo(u.x, footY + dirY * (8 - bob * 0.6));
        ctx.lineTo(u.x, footY + dirY * (8 - bob * 0.6 + streakLen));
        ctx.moveTo(u.x + u.radius * 0.65, footY + dirY * (4 + bob * 0.8));
        ctx.lineTo(u.x + u.radius * 0.65, footY + dirY * (4 + bob * 0.8 + streakLen * 0.85));
        ctx.stroke();
        if (cr >= 0.9) {
          const pulse = 0.88 + Math.sin(this.elapsed * 12 + u.id) * 0.12;
          ctx.strokeStyle = `rgba(253, 224, 71, ${(0.82 * pulse).toFixed(3)})`;
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.ellipse(u.x, footY, u.radius * 1.28 * pulse, u.radius * 0.58 * pulse, 0, Math.PI, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      const primaryAtk = spriteRegistry.get(u.attackSpriteKey);
      const primaryWalk = spriteRegistry.get(u.walkSpriteKey);
      const usingFallback = u.state === 'attack' ? !primaryAtk : !primaryWalk;

      let overlayTint: SpriteTintOverlay | undefined;
      if (u.hitFlash > 0) {
        const hf = Math.min(1, u.hitFlash / 0.12);
        overlayTint = { color: '#ffffff', alpha: 0.45 + 0.3 * hf, composite: 'lighter' };
      } else if (u.stunTimer > 0) {
        overlayTint = { color: '#5ce1ff', alpha: 0.44, composite: 'source-over' };
      } else if (usingFallback && u.placeholderTint) {
        overlayTint = { color: '#ffe082', alpha: 0.25, composite: 'source-over' };
      }

      let slapScaleX = 1;
      let slapScaleY = 1;
      let slapRot = 0;

      if (u.spawnAnimTimer > 0) {
        const sp = 1 - u.spawnAnimTimer / 0.26;
        if (sp < 0.55) {
          const t = sp / 0.55;
          const ease = 1 - Math.pow(1 - t, 2);
          slapScaleX = 1.32 - 0.42 * ease;
          slapScaleY = 0.52 + 0.66 * ease;
        } else {
          const t = (sp - 0.55) / 0.45;
          const wave = Math.sin(t * Math.PI) * (1 - t) * 0.14;
          slapScaleX = 0.9 + 0.1 * t + wave;
          slapScaleY = 1.18 - 0.18 * t - wave;
        }
      }

      if (u.hitFlash > 0) {
        const hf = Math.min(1, u.hitFlash / 0.12);
        slapScaleX *= 1 + 0.18 * hf;
        slapScaleY *= 1 - 0.15 * hf;
        slapRot += Math.sin(this.elapsed * 58 + u.id * 1.7) * 0.14 * hf;
      }

      const kbSpeed = Math.hypot(u.kbVx, u.kbVy);
      if (kbSpeed > 14) {
        const dirSign = u.team === 'enemy' ? -1 : 1;
        slapRot += Math.max(-0.24, Math.min(0.24, u.kbVx * 0.0014 + dirSign * u.kbVy * 0.0009));
        const stretch = Math.min(0.14, kbSpeed * 0.0006);
        slapScaleY *= 1 + stretch;
        slapScaleX *= 1 - stretch * 0.65;
      }

      const hasSlap = slapRot !== 0 || slapScaleX !== 1 || slapScaleY !== 1;
      if (hasSlap) {
        ctx.save();
        ctx.translate(u.x, footY);
        if (slapRot !== 0) ctx.rotate(slapRot);
        if (slapScaleX !== 1 || slapScaleY !== 1) ctx.scale(slapScaleX, slapScaleY);
        ctx.translate(-u.x, -footY);
      }

      if (u.state === 'attack') {
        const safeFbAtk =
          u.fallbackAttackKey !== 'unit_guard_attack' || u.unitKind === 'guard'
            ? spriteRegistry.get(u.fallbackAttackKey)
            : undefined;
        const atkSheet = primaryAtk ?? safeFbAtk;
        const attackStyle = resolveUnitAttackStyle(u);
        if (atkSheet && atkSheet.width > 0) {
          drawAnimatedAttackSprite(
            ctx,
            atkSheet,
            u.x,
            footY,
            drawSize,
            u.facingLeft,
            u.attackElapsed / Math.max(0.12, u.attackDuration),
            {
              overlayTint,
              shadowScale: u.isBoss ? 1.65 : 1,
              spriteKey: primaryAtk ? u.attackSpriteKey : u.fallbackAttackKey,
              teamOutline: u.team,
              attackStyle,
            }
          );
        } else {
          const walkFallback = primaryWalk ?? spriteRegistry.get(u.fallbackWalkKey);
          const cfg = u.isBoss
            ? BOSS_WALK_ANIM
            : u.team === 'player'
            ? SOLDIER_WALK_ANIM
            : ENEMY_WALK_ANIM;
          if (walkFallback && walkFallback.width > 0) {
            drawAnimatedWalkSprite(
              ctx,
              walkFallback,
              u.x,
              footY,
              drawSize,
              u.facingLeft,
              u.anim,
              cfg,
              {
                overlayTint,
                shadowScale: u.isBoss ? 1.65 : 1,
                spriteKey: primaryWalk ? u.walkSpriteKey : u.fallbackWalkKey,
                teamOutline: u.team,
                elapsed: this.elapsed,
                animSeed: u.id,
              }
            );
          }
        }
      } else {
        const walkSheet = primaryWalk ?? spriteRegistry.get(u.fallbackWalkKey);
        const cfg = u.isBoss
          ? BOSS_WALK_ANIM
          : u.team === 'player'
          ? SOLDIER_WALK_ANIM
          : ENEMY_WALK_ANIM;
        if (walkSheet && walkSheet.width > 0) {
          drawAnimatedWalkSprite(
            ctx,
            walkSheet,
            u.x,
            footY,
            drawSize,
            u.facingLeft,
            u.anim,
            cfg,
            {
              overlayTint,
              shadowScale: u.isBoss ? 1.65 : 1,
              spriteKey: primaryWalk ? u.walkSpriteKey : u.fallbackWalkKey,
              teamOutline: u.team,
              elapsed: this.elapsed,
              animSeed: u.id,
            }
          );
        }
      }

      if (hasSlap) {
        ctx.restore();
      }

      // Hex Fiend 3 rising violet cursed flame wisps around torso (zero canvas filter, zero allocations)
      if (u.isHexFiend) {
        for (let wp = 0; wp < 3; wp++) {
          const cyc = (this.elapsed * 1.2 + wp * 0.333 + u.id * 0.19) % 1;
          const wx = u.x + Math.sin(cyc * Math.PI * 2 + wp * 2.1) * (u.radius * 1.05);
          const wy = footY - drawSize * 0.28 - cyc * (drawSize * 0.62);
          const wr = 3.2 + Math.sin(cyc * Math.PI) * 3.0;
          ctx.fillStyle = wp === 1 ? '#f472b6' : '#c084fc';
          ctx.globalAlpha = Math.sin(cyc * Math.PI) * 0.88;
          ctx.beginPath();
          ctx.arc(wx, wy, wr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // Awakened mythic 3 rising golden sparkle motes around torso (zero canvas filter, zero allocations)
      if (u.isAwakened) {
        for (let sp = 0; sp < 3; sp++) {
          const cyc = (this.elapsed * 0.95 + sp * 0.333 + u.id * 0.17) % 1;
          const sx = u.x + Math.sin(cyc * Math.PI * 2 + sp * 2.1) * (u.radius * 0.9);
          const sy = footY - drawSize * 0.35 - cyc * (drawSize * 0.48);
          const sz = 2.2 + Math.sin(cyc * Math.PI) * 2.2;
          ctx.fillStyle = sp === 1 ? '#fff7c2' : '#ffd54f';
          ctx.globalAlpha = Math.sin(cyc * Math.PI) * 0.92;
          ctx.beginPath();
          ctx.moveTo(sx, sy - sz * 1.5);
          ctx.lineTo(sx + sz * 0.65, sy);
          ctx.lineTo(sx, sy + sz * 1.5);
          ctx.lineTo(sx - sz * 0.65, sy);
          ctx.closePath();
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // Wizard Spellfire Ember Orbs
      if (u.team === 'player' && u.faction === 'pyre' && u.arcaneCharges > 0) {
        for (let o = 0; o < u.arcaneCharges; o++) {
          const ang = this.elapsed * 3.8 + (o * Math.PI * 2) / 3;
          const ox = u.x + Math.cos(ang) * 18;
          const oy = footY - drawSize - 4 + Math.sin(ang) * 6;
          ctx.fillStyle = u.arcaneCharges >= 3 ? '#ff9800' : '#ffd54f';
          ctx.beginPath();
          ctx.arc(ox, oy, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Elves Hunter's Mark pips on enemies (lightweight geometric diamonds)
      if (u.team === 'enemy' && u.markStacks > 0) {
        const count = u.markStacks;
        const spacing = 10;
        const startX = u.x - (count - 1) * spacing * 0.5;
        const cy = footY - drawSize - 12;
        ctx.fillStyle = '#4fd18a';
        ctx.strokeStyle = '#1b2a1e';
        ctx.lineWidth = 1.2;
        for (let m = 0; m < count; m++) {
          const mx = startX + m * spacing;
          ctx.beginPath();
          ctx.moveTo(mx, cy - 4.5);
          ctx.lineTo(mx + 3.8, cy);
          ctx.lineTo(mx, cy + 4.5);
          ctx.lineTo(mx - 3.8, cy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      // Rampage stack pips (lightweight geometric triangles)
      if (u.rampageStacks > 0 && u.team === 'player') {
        const count = u.rampageStacks;
        const spacing = 10;
        const startX = u.x - (count - 1) * spacing * 0.5;
        const cy = footY - drawSize - 9;
        ctx.fillStyle = maxRampage ? '#ff9800' : '#a8f06a';
        ctx.strokeStyle = '#22150f';
        ctx.lineWidth = 1.2;
        for (let r = 0; r < count; r++) {
          const rx = startX + r * spacing;
          ctx.beginPath();
          ctx.moveTo(rx, cy - 4.5);
          ctx.lineTo(rx + 4, cy + 3.5);
          ctx.lineTo(rx - 4, cy + 3.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      // Orbiting dizzy stars when stunned/frozen (lightweight geometric 4-point stars)
      if (u.stunTimer > 0) {
        ctx.fillStyle = '#fff59d';
        ctx.strokeStyle = '#22150f';
        ctx.lineWidth = 1.1;
        for (let s = 0; s < 3; s++) {
          const ang = this.elapsed * 5 + (s * Math.PI * 2) / 3;
          const sx = u.x + Math.cos(ang) * 16;
          const sy = footY - drawSize + 2 + Math.sin(ang) * 5;
          ctx.beginPath();
          ctx.moveTo(sx, sy - 5);
          ctx.lineTo(sx + 1.8, sy - 1.8);
          ctx.lineTo(sx + 5, sy);
          ctx.lineTo(sx + 1.8, sy + 1.8);
          ctx.lineTo(sx, sy + 5);
          ctx.lineTo(sx - 1.8, sy + 1.8);
          ctx.lineTo(sx - 5, sy);
          ctx.lineTo(sx - 1.8, sy - 1.8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      // Solar Flare +20% DMG rising golden sun-motes / chevrons above buffed player units
      if (u.team === 'player' && u.solarDmgBuffTimer > 0) {
        for (let sm = 0; sm < 3; sm++) {
          const cycle = (this.elapsed * 1.25 + sm * 0.33 + u.id * 0.11) % 1;
          const mx = u.x + (sm - 1) * 10 + Math.sin(cycle * Math.PI * 2 + sm) * 2.5;
          const my = footY - drawSize * 0.72 - cycle * 16;
          ctx.save();
          ctx.globalAlpha = Math.sin(cycle * Math.PI) * 0.95;
          ctx.fillStyle = sm === 1 ? '#ffe082' : '#fbbf24';
          ctx.strokeStyle = '#22150f';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(mx, my - 4.5);
          ctx.lineTo(mx + 4, my + 1.5);
          ctx.lineTo(mx + 1.5, my + 1.5);
          ctx.lineTo(mx, my - 0.8);
          ctx.lineTo(mx - 1.5, my + 1.5);
          ctx.lineTo(mx - 4, my + 1.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // Overhead enemy buff chevron (▲ amber) & Marsh Mire slow chevron (▼ muddy)
      let enemyBuffed = false;
      if (u.team === 'enemy') {
        if (gladeBothActive) {
          const gdx = u.x - gladeBothX;
          const gdy = u.y - 760;
          if (gdx * gdx + gdy * gdy <= 86 * 86) enemyBuffed = true;
        }
        if (!enemyBuffed && leylineActive) {
          if (this.getLaneBuff(u.lane) !== null) {
            enemyBuffed = true;
          } else if (leylineBothSurged) {
            const ldx = u.x - leylineBothX;
            const ldy = u.y - 740;
            if (ldx * ldx + ldy * ldy <= 74 * 74) enemyBuffed = true;
          }
        }
      }
      let mireSlowed = false;
      if (mireActive && !u.ignoresRiver) {
        const mdy = u.y - 670;
        if (mdy * mdy <= 68 * 68) {
          const d0x = u.x - mireX0;
          const d1x = u.x - mireX1;
          if (d0x * d0x + mdy * mdy <= 68 * 68 || d1x * d1x + mdy * mdy <= 68 * 68) {
            mireSlowed = true;
          }
        }
      }

      if (enemyBuffed || mireSlowed) {
        const bob = Math.sin(this.elapsed * 4.8 + u.id) * 1.5;
        const baseCy = footY - drawSize - (u.hp < u.maxHp || u.isBoss ? 8 : 2) + bob;
        if (enemyBuffed) {
          const cx = mireSlowed ? u.x - 7 : u.x;
          ctx.fillStyle = '#fbbf24';
          ctx.strokeStyle = '#22150f';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(cx, baseCy - 6);
          ctx.lineTo(cx + 5.5, baseCy + 3);
          ctx.lineTo(cx + 2, baseCy + 3);
          ctx.lineTo(cx, baseCy - 0.5);
          ctx.lineTo(cx - 2, baseCy + 3);
          ctx.lineTo(cx - 5.5, baseCy + 3);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        if (mireSlowed) {
          const cx = enemyBuffed ? u.x + 7 : u.x;
          ctx.fillStyle = '#a8875a';
          ctx.strokeStyle = '#22150f';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(cx, baseCy + 5);
          ctx.lineTo(cx + 5.5, baseCy - 4);
          ctx.lineTo(cx + 2, baseCy - 4);
          ctx.lineTo(cx, baseCy - 0.5);
          ctx.lineTo(cx - 2, baseCy - 4);
          ctx.lineTo(cx - 5.5, baseCy - 4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    // Pass 2: Batched HP bars, Hex Fiend crest & merge tier stars
    for (let ui = 0; ui < len; ui++) {
      const u = sorted[ui];
      if (u.hp < u.maxHp || u.isBoss || u.isHexFiend || u.mergeTier > 0) {
        const footY = u.y + u.radius * 0.65;
        const maxRampage = u.team === 'player' && u.rampageStacks >= 3;
        const mergeScale = u.mergeTier === 2 ? 1.24 : u.mergeTier === 1 ? 1.12 : 1.0;
        const mobileUnitScale = computeMobileUnitVisualScale(
          this.viewportW,
          u.drawSize,
          this.viewportH
        );
        const drawSize =
          (maxRampage ? u.drawSize * 1.12 : u.drawSize) * mergeScale * mobileUnitScale;
        const barY = footY - drawSize + 4;
        this.drawHpBar(
          ctx,
          u.x,
          barY,
          u.isBoss ? 68 : u.isHexFiend ? 58 : u.mergeTier > 0 ? 40 : 34,
          u.hp / Math.max(1, u.maxHp),
          u.isHexFiend ? '#c084fc' : u.team === 'player' ? '#4aa8ff' : '#ef5350'
        );
        if (u.isHexFiend) {
          // E-rated golden-violet twin-horn crest above HP bar
          ctx.save();
          ctx.fillStyle = '#c084fc';
          ctx.strokeStyle = '#ffd54f';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(u.x - 10, barY - 2);
          ctx.lineTo(u.x - 13, barY - 12);
          ctx.lineTo(u.x - 4, barY - 5);
          ctx.lineTo(u.x, barY - 10);
          ctx.lineTo(u.x + 4, barY - 5);
          ctx.lineTo(u.x + 13, barY - 12);
          ctx.lineTo(u.x + 10, barY - 2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        if (u.mergeTier > 0) {
          ctx.save();
          ctx.font = 'bold 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.strokeStyle = '#1a110e';
          ctx.lineWidth = 3;
          const stars = u.mergeTier === 2 ? '★★' : '★';
          ctx.strokeText(stars, u.x, barY - 2);
          ctx.fillStyle = '#ffd54f';
          ctx.fillText(stars, u.x, barY - 2);
          ctx.restore();
        }
      }
    }
  }

  private drawVictoryHopUnits(ctx: CanvasRenderingContext2D): void {
    for (const h of this.victoryHopUnits) {
      const sheet = spriteRegistry.get(h.spriteKey) ?? spriteRegistry.get(h.fallbackKey);
      if (!sheet || sheet.width === 0) continue;
      const hopOffset = Math.abs(Math.sin(h.bouncePhase)) * 18;
      const drawSz =
        h.drawSize * computeMobileUnitVisualScale(this.viewportW, h.drawSize, this.viewportH);
      drawAnimatedWalkSprite(
        ctx,
        sheet,
        h.x,
        h.y - hopOffset,
        drawSz,
        h.facingLeft,
        { phase: 0, isMoving: false },
        SOLDIER_WALK_ANIM,
        {
          disableSecondaryMotion: true,
          shadowScale: Math.max(0.55, 1 - hopOffset * 0.02),
          spriteKey: h.spriteKey,
          teamOutline: 'player',
        }
      );
    }
  }

  private drawKOUnits(ctx: CanvasRenderingContext2D): void {
    for (const k of this.koUnits) {
      const sheet = spriteRegistry.get(k.spriteKey) ?? spriteRegistry.get(k.fallbackKey);
      if (!sheet || sheet.width === 0) continue;
      const ratio = Math.max(0, k.life / k.maxLife);
      drawKOUnitSprite(
        ctx,
        sheet,
        k.x,
        k.y,
        k.drawSize * computeMobileUnitVisualScale(this.viewportW, k.drawSize, this.viewportH),
        k.facingLeft,
        k.rotation,
        ratio,
        0.7 + 0.3 * ratio
      );
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.projectiles) {
      const style = this.resolveProjectileStyle(p);
      const t = Math.min(1, p.progress);
      const vx = p.targetX - p.startX;
      const vy = p.targetY - p.startY - Math.cos(t * Math.PI) * Math.PI * 28;
      const ang = Math.atan2(vy, vx);

      ctx.save();
      ctx.translate(p.x, p.y);

      if (style === 'heal_orb') {
        // Warm healing orb with soft aura & 2 orbiting sparkle motes
        const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, 16);
        aura.addColorStop(0, 'rgba(255, 248, 210, 0.95)');
        aura.addColorStop(0.5, 'rgba(255, 224, 130, 0.52)');
        aura.addColorStop(1, 'rgba(255, 213, 79, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fff9d6';
        ctx.strokeStyle = '#2a1b14';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        for (let m = 0; m < 2; m++) {
          const ma = this.elapsed * 9 + m * Math.PI;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(Math.cos(ma) * 11, Math.sin(ma) * 11, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        continue;
      }

      ctx.rotate(ang);

      if (style === 'sunbolt' || style === 'piercing_bolt') {
        const len = style === 'piercing_bolt' ? 20 : 15;
        // Golden tail flare trail
        const trail = ctx.createLinearGradient(-len - 22, 0, len, 0);
        trail.addColorStop(0, 'rgba(255, 159, 67, 0)');
        trail.addColorStop(0.6, 'rgba(255, 213, 79, 0.55)');
        trail.addColorStop(1, 'rgba(255, 249, 214, 0.95)');
        ctx.fillStyle = trail;
        ctx.beginPath();
        ctx.moveTo(-len - 22, 0);
        ctx.lineTo(0, -6);
        ctx.lineTo(len, 0);
        ctx.lineTo(0, 6);
        ctx.closePath();
        ctx.fill();

        // Cel-shaded spearhead bolt
        ctx.fillStyle = '#ffd54f';
        ctx.strokeStyle = '#2a1b14';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(len, 0);
        ctx.lineTo(0, -4.5);
        ctx.lineTo(-len * 0.75, -2.5);
        ctx.lineTo(-len * 0.55, 0);
        ctx.lineTo(-len * 0.75, 2.5);
        ctx.lineTo(0, 4.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fff9d6';
        ctx.beginPath();
        ctx.ellipse(2, 0, len * 0.45, 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (style === 'boulder') {
        // Pebble dust trail behind spinning boulder
        for (let k = 0; k < 3; k++) {
          const px = -14 - k * 7;
          const py = ((k % 2) * 2 - 1) * 3.5;
          ctx.fillStyle = k === 0 ? 'rgba(215, 204, 200, 0.75)' : 'rgba(161, 136, 127, 0.52)';
          ctx.beginPath();
          ctx.arc(px, py, 3.4 - k * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }

        // Spinning cel-shaded jagged rock with dark-brown #22150f outline
        ctx.save();
        ctx.rotate(this.elapsed * 12 + p.startX);
        ctx.fillStyle = '#8d7b74';
        ctx.strokeStyle = '#22150f';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(9, -2);
        ctx.lineTo(5, -9);
        ctx.lineTo(-4, -8);
        ctx.lineTo(-10, -1);
        ctx.lineTo(-7, 7);
        ctx.lineTo(2, 9);
        ctx.lineTo(9, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Highlight facet
        ctx.fillStyle = '#c5b8b1';
        ctx.beginPath();
        ctx.moveTo(4, -6);
        ctx.lineTo(-3, -5);
        ctx.lineTo(-5, 0);
        ctx.lineTo(2, -1);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (style === 'ember_bolt') {
        // Blazing orange-amber comet trail
        const trail = ctx.createLinearGradient(-28, 0, 8, 0);
        trail.addColorStop(0, 'rgba(255, 112, 67, 0)');
        trail.addColorStop(0.55, 'rgba(255, 152, 66, 0.65)');
        trail.addColorStop(1, 'rgba(255, 224, 130, 0.95)');
        ctx.fillStyle = trail;
        ctx.beginPath();
        ctx.moveTo(-28, 0);
        ctx.lineTo(-4, -8);
        ctx.lineTo(6, 0);
        ctx.lineTo(-4, 8);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ff8a42';
        ctx.strokeStyle = '#2a1b14';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffe082';
        ctx.beginPath();
        ctx.arc(1.5, -1, 3.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (style === 'arcane_bolt') {
        // Crisp sky-cyan star-bolt with sparkling tail
        const trail = ctx.createLinearGradient(-26, 0, 8, 0);
        trail.addColorStop(0, 'rgba(77, 168, 255, 0)');
        trail.addColorStop(0.6, 'rgba(126, 238, 255, 0.55)');
        trail.addColorStop(1, 'rgba(232, 251, 255, 0.95)');
        ctx.fillStyle = trail;
        ctx.beginPath();
        ctx.moveTo(-26, 0);
        ctx.lineTo(-2, -6);
        ctx.lineTo(8, 0);
        ctx.lineTo(-2, 6);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#56c2f0';
        ctx.strokeStyle = '#2a1b14';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(0, -5);
        ctx.lineTo(-7, 0);
        ctx.lineTo(0, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#e8fbff';
        ctx.beginPath();
        ctx.arc(1, 0, 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (style === 'star_bolt') {
        // Luminous cyan-emerald celestial star-bolt with sparkling starlight trail
        const trail = ctx.createLinearGradient(-32, 0, 10, 0);
        trail.addColorStop(0, 'rgba(52, 211, 153, 0)');
        trail.addColorStop(0.5, 'rgba(110, 231, 183, 0.62)');
        trail.addColorStop(0.82, 'rgba(126, 238, 255, 0.92)');
        trail.addColorStop(1, 'rgba(232, 251, 255, 0.98)');
        ctx.fillStyle = trail;
        ctx.beginPath();
        ctx.moveTo(-32, 0);
        ctx.lineTo(-2, -6.5);
        ctx.lineTo(10, 0);
        ctx.lineTo(-2, 6.5);
        ctx.closePath();
        ctx.fill();

        for (let sp = 0; sp < 2; sp++) {
          const sx = -15 - sp * 9;
          const sy = (sp === 0 ? -1 : 1) * 3.2;
          ctx.fillStyle = sp === 0 ? '#b9fff0' : '#7ef9ff';
          ctx.beginPath();
          ctx.moveTo(sx, sy - 3);
          ctx.lineTo(sx + 2.4, sy);
          ctx.lineTo(sx, sy + 3);
          ctx.lineTo(sx - 2.4, sy);
          ctx.closePath();
          ctx.fill();
        }

        ctx.fillStyle = '#56f2c8';
        ctx.strokeStyle = '#1b2d26';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(2, -3);
        ctx.lineTo(0, -8);
        ctx.lineTo(-2, -3);
        ctx.lineTo(-8, 0);
        ctx.lineTo(-2, 3);
        ctx.lineTo(0, 8);
        ctx.lineTo(2, 3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(1, 0, 2.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (style === 'axe') {
        // Spinning cel-shaded throwing axe with #22150f dark-brown ink outline
        ctx.strokeStyle = 'rgba(235, 224, 196, 0.42)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-24, -3);
        ctx.lineTo(-9, -1);
        ctx.moveTo(-21, 4);
        ctx.lineTo(-8, 2);
        ctx.stroke();

        ctx.save();
        ctx.rotate(this.elapsed * 14 + p.startX);

        // Wooden haft + pommel cap
        ctx.fillStyle = '#8c5832';
        ctx.strokeStyle = '#22150f';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-2.5, -11, 5, 24, 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#635b57';
        ctx.beginPath();
        ctx.arc(0, 12, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Curved iron/steel crescent war-axe blade
        ctx.fillStyle = '#9ca6b3';
        ctx.strokeStyle = '#22150f';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(1, -9);
        ctx.quadraticCurveTo(13, -13, 14, -1);
        ctx.quadraticCurveTo(12, 8, 1, 4);
        ctx.quadraticCurveTo(4, -2.5, 1, -9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Cel-shaded bright steel edge highlight
        ctx.fillStyle = '#dbe4ee';
        ctx.beginPath();
        ctx.moveTo(8, -9.5);
        ctx.quadraticCurveTo(12.5, -6, 12.2, 0.5);
        ctx.quadraticCurveTo(10.5, 4.5, 7.5, 4.5);
        ctx.quadraticCurveTo(9.8, -1, 8, -9.5);
        ctx.closePath();
        ctx.fill();

        // Brass collar rivet
        ctx.fillStyle = '#e5a93c';
        ctx.strokeStyle = '#22150f';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, -3.5, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.restore();
      } else if (style === 'emerald_arrow') {
        // Sylvan emerald-fletched arrow
        ctx.strokeStyle = 'rgba(88, 240, 148, 0.5)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-25, 0);
        ctx.lineTo(-9, 0);
        ctx.stroke();

        ctx.fillStyle = '#3aa865';
        ctx.strokeStyle = '#22150f';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.rect(-10, -2, 18, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#b9ffd6';
        ctx.beginPath();
        ctx.moveTo(13, 0);
        ctx.lineTo(5, -4.5);
        ctx.lineTo(5, 4.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#43e884';
        ctx.beginPath();
        ctx.moveTo(-9, -1.5);
        ctx.lineTo(-15, -5.5);
        ctx.lineTo(-11, -1.5);
        ctx.moveTo(-9, 1.5);
        ctx.lineTo(-15, 5.5);
        ctx.lineTo(-11, 1.5);
        ctx.fill();
      } else {
        // Feathered arrow ('arrow' or 'enemy_bolt')
        const isEnemy = style === 'enemy_bolt';
        ctx.strokeStyle = isEnemy ? 'rgba(255, 138, 128, 0.42)' : 'rgba(232, 241, 255, 0.42)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-24, 0);
        ctx.lineTo(-9, 0);
        ctx.stroke();

        // Wood shaft with espresso outline
        ctx.fillStyle = isEnemy ? '#6d4337' : '#a87042';
        ctx.strokeStyle = '#2a1b14';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.rect(-10, -2, 18, 4);
        ctx.fill();
        ctx.stroke();

        // Pointed arrowhead
        ctx.fillStyle = isEnemy ? '#ff6b6b' : '#e8f1ff';
        ctx.beginPath();
        ctx.moveTo(13, 0);
        ctx.lineTo(5, -4.5);
        ctx.lineTo(5, 4.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Twin tail fletching feathers
        ctx.fillStyle = isEnemy ? '#ff8a80' : '#7ee8a2';
        ctx.beginPath();
        ctx.moveTo(-9, -1.5);
        ctx.lineTo(-15, -5.5);
        ctx.lineTo(-11, -1.5);
        ctx.moveTo(-9, 1.5);
        ctx.lineTo(-15, 5.5);
        ctx.lineTo(-11, 1.5);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private drawVfx(ctx: CanvasRenderingContext2D): void {
    for (const r of this.rings) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, r.life / r.maxLife);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      if (r.isFrostSnowflake) {
        ctx.strokeStyle = '#e8fbff';
        ctx.lineWidth = 2.4;
        for (let b = 0; b < 6; b++) {
          const ang = (b * Math.PI) / 3;
          const bx = r.x + Math.cos(ang) * r.radius;
          const by = r.y + Math.sin(ang) * r.radius;
          ctx.beginPath();
          ctx.moveTo(r.x, r.y);
          ctx.lineTo(bx, by);
          const tipBack = r.radius * 0.72;
          const barbLen = r.radius * 0.18;
          const mx = r.x + Math.cos(ang) * tipBack;
          const my = r.y + Math.sin(ang) * tipBack;
          ctx.moveTo(mx + Math.cos(ang + 0.7) * barbLen, my + Math.sin(ang + 0.7) * barbLen);
          ctx.lineTo(mx, my);
          ctx.lineTo(mx + Math.cos(ang - 0.7) * barbLen, my + Math.sin(ang - 0.7) * barbLen);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Frost Nova diamond/hex ice crystals
    for (const f of this.frostShards) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.fillStyle = '#6ce2ff';
      ctx.strokeStyle = '#2a1b14';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(f.size, 0);
      ctx.lineTo(0, -f.size * 0.52);
      ctx.lineTo(-f.size * 0.75, 0);
      ctx.lineTo(0, f.size * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e0faff';
      ctx.beginPath();
      ctx.moveTo(f.size * 0.65, 0);
      ctx.lineTo(0, -f.size * 0.28);
      ctx.lineTo(-f.size * 0.35, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Descending Meteors & Arcing Powder Kegs
    for (const d of this.dropVfx) {
      ctx.save();
      ctx.translate(d.x, d.y);
      if (d.scale !== 1) ctx.scale(d.scale, d.scale);
      if (d.kind === 'meteor') {
        const meteorImg = spriteRegistry.get('prop_meteor');
        ctx.rotate(d.spin);
        if (meteorImg && meteorImg.width > 0) {
          ctx.drawImage(meteorImg, -36, -36, 72, 72);
        } else {
          // Blazing cel-shaded vector comet fallback
          const tail = ctx.createLinearGradient(-46, 0, 12, 0);
          tail.addColorStop(0, 'rgba(255, 112, 67, 0)');
          tail.addColorStop(0.55, 'rgba(255, 152, 66, 0.8)');
          tail.addColorStop(1, 'rgba(255, 224, 130, 0.98)');
          ctx.fillStyle = tail;
          ctx.beginPath();
          ctx.moveTo(-46, 0);
          ctx.lineTo(-6, -16);
          ctx.lineTo(10, 0);
          ctx.lineTo(-6, 16);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#754736';
          ctx.strokeStyle = '#2a1b14';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, 15, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#ff9842';
          ctx.beginPath();
          ctx.arc(4, -3, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        const kegImg = spriteRegistry.get('prop_keg');
        ctx.rotate(d.spin);
        if (kegImg && kegImg.width > 0) {
          ctx.drawImage(kegImg, -29, -29, 58, 58);
        } else {
          // Banded oak powder-keg fallback
          ctx.fillStyle = '#9e6634';
          ctx.strokeStyle = '#2a1b14';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.roundRect(-16, -19, 32, 38, 8);
          ctx.fill();
          ctx.stroke();

          // Iron hoops
          ctx.fillStyle = '#4e5866';
          ctx.fillRect(-16, -12, 32, 5);
          ctx.strokeRect(-16, -12, 32, 5);
          ctx.fillRect(-16, 7, 32, 5);
          ctx.strokeRect(-16, 7, 32, 5);

          // Glowing fuse spark
          ctx.fillStyle = '#ffe082';
          ctx.beginPath();
          ctx.arc(0, -22, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Comic starburst flashes (E-rated slapstick impact juice)
    for (const s of this.starbursts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rotation);
      ctx.fillStyle = s.color;
      const innerRatio = s.rays === 4 ? 0.24 : 0.44;
      ctx.beginPath();
      for (let i = 0; i < s.rays * 2; i++) {
        const rad = i % 2 === 0 ? s.radius : s.radius * innerRatio;
        const ang = (i * Math.PI) / s.rays;
        if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath();
      ctx.fill();
      if (s.rays === 4) {
        ctx.strokeStyle = '#22150f';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      if (p.text) {
        ctx.font = `900 ${p.size}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0,0,0,0.75)';
        ctx.lineWidth = 4;
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.life / p.maxLife), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private pushLaneWarning(
    lane: 0 | 1,
    label: string,
    color: string,
    life: number,
    priority: number
  ): void {
    const existing = this.laneWarnings.find((w) => w.lane === lane);
    if (existing) {
      if (priority >= (existing.priority ?? 0)) {
        existing.label = label;
        existing.color = color;
        existing.life = life;
        existing.maxLife = life;
        existing.priority = priority;
      }
      return;
    }
    this.laneWarnings.push({ lane, label, color, life, maxLife: life, priority });
  }

  private drawLaneWarnings(ctx: CanvasRenderingContext2D): void {
    for (const w of this.laneWarnings) {
      const alpha = Math.min(1, w.life / 0.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      const x = LANE_X[w.lane];
      const y = 248;
      ctx.fillStyle = 'rgba(20, 14, 16, 0.85)';
      ctx.beginPath();
      ctx.roundRect(x - 62, y - 16, 124, 30, 15);
      ctx.fill();
      ctx.strokeStyle = w.color;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = w.color;
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(w.label, x, y + 4);
      ctx.restore();
    }
  }

  private drawHpBar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    y: number,
    w: number,
    pct: number,
    color: string
  ): void {
    const p = Math.max(0, Math.min(1, pct));
    ctx.fillStyle = 'rgba(18, 12, 12, 0.85)';
    ctx.beginPath();
    ctx.roundRect(cx - w / 2 - 2, y - 2, w + 4, 10, 5);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, y, w * p, 6, 3);
    ctx.fill();
  }

  // ===== HUD Snapshot =====

  private pushHudSnapshot(): void {
    const kit = ROYAL_KITS[this.save.equippedKit];
    const cmdDef = COMMANDER_DEFS[this.activeCommander];
    const activeSynergies = this.getActiveSynergies();
    const nextId = this.deckQueue[0] ?? null;
    const frenzyReason = this.getFrenzyReason();
    this.syncUnitCachesIfDirty();
    let livingEnemies = 0;
    for (let i = 0; i < this.enemyUnits.length; i++) {
      if (this.enemyUnits[i].hp > 0) livingEnemies++;
    }
    const enemiesRemaining = this.pendingSpawns.length + livingEnemies;
    const waveTotal = Math.max(1, this.waveTotalEnemies);
    const waveProgress =
      this.phase === 'wave_clear' ||
      this.phase === 'perk_draft' ||
      this.phase === 'lab_draft' ||
      this.phase === 'curse_draft' ||
      this.phase === 'victory'
        ? 1
        : Math.max(0, Math.min(1, 1 - enemiesRemaining / waveTotal));
    const isUnderPressure =
      enemiesRemaining >= 4 ||
      this.enemyTowers.some((t) => t.hp > 0) ||
      Boolean(this.currentWave?.isMiniboss);
    const overtimeCountdown =
      this.phase === 'wave' &&
      !this.currentWave?.isBoss &&
      isUnderPressure &&
      this.waveElapsed >= 29 &&
      this.waveElapsed < 32
        ? Math.max(1, Math.min(3, Math.ceil(32 - this.waveElapsed)))
        : null;
    const waveClearedBanner =
      this.phase === 'wave_clear'
        ? { waveNumber: this.waveNumber, gateBreaker: this.waveClearGateBreaker }
        : null;

    const perkChoices: PerkChoiceWithImpact[] = this.perkChoices.map(
      ({ perk, rolledRarity, levelGain }) => {
        if (perk.isRepeatableFallback) {
          const reward = getOverflowGrantReward(perk.id, this.waveNumber, rolledRarity);
          return {
            perk,
            rolledRarity,
            levelGain: 1,
            currentLevel: 0,
            nextLevel: 1,
            levelDesc: reward.desc,
            impactLabel: 'Instant',
            synergyLevel: 'high',
          };
        }
        const cur = this.getPerkLevel(perk.id);
        const next = Math.min(perk.maxLevel, cur + levelGain);
        return {
          perk,
          rolledRarity,
          levelGain,
          currentLevel: cur,
          nextLevel: next,
          levelDesc: getPerkDescAtLevel(perk.id, next, levelGain),
          impactLabel: perk.isAscended ? 'Ascended' : cur === 0 ? 'New' : `+${Math.max(1, next - cur)}`,
          synergyLevel: perk.isAscended || perk.isMechanical ? 'high' : cur > 0 ? 'active' : 'future',
          ...(perk.isAscended
            ? {
                isAscended: true,
                isNewDiscovery: this.revealedNewAscendedIds.has(perk.id),
                ascendedComboLabel: perk.comboLabel,
                secondaryFactionId: perk.secondaryFactionId,
              }
            : {}),
        };
      }
    );

    this.callbacks.onHudUpdate({
      expeditionId: this.expeditionId,
      expeditionName: this.def.name,
      layoutMode: this.layoutMode,
      phase: this.phase,
      waveNumber: this.waveNumber,
      waveTitle: this.currentWave?.title ?? `Wave ${this.waveNumber}`,
      isMiniboss: Boolean(this.currentWave?.isMiniboss),
      isBoss: Boolean(this.currentWave?.isBoss),
      isHeadstartDraft: this.isHeadstartDraft,
      showDeployHint: this.phase === 'wave' && this.waveNumber === 1 && !this.hasPlayedCardThisRun,
      waveBanner: this.waveBanner ? { ...this.waveBanner } : null,
      bestWaveSoFar: this.bestWaveSoFar,
      starsEarned: getStarsForWave(this.bestWaveSoFar),
      mana: this.mana,
      maxMana: this.maxMana,
      manaRegenRate: this.getManaRegenRate(),
      frenzyActive: frenzyReason.length > 0,
      frenzyReason,
      keepHp: this.keepHp,
      keepMaxHp: this.keepMaxHp,
      gateHp: this.gateHp,
      gateMaxHp: this.gateMaxHp,
      skill1Name: this.activeCommander === 'monarch' ? kit.skillName : cmdDef.activeName,
      skill1ShortLabel: this.activeCommander === 'monarch' ? kit.skillShortLabel : cmdDef.activeShortLabel,
      skill1Desc: this.activeCommander === 'monarch' ? kit.skillDesc : cmdDef.activeDesc,
      skill1Cd: this.skill1Cd,
      skill1MaxCd: this.skill1MaxCd,
      showSkillHint:
        this.hasPlayedCardThisRun &&
        this.phase === 'wave' &&
        this.waveNumber === 1 &&
        !this.hasUsedSkillThisRun &&
        this.skill1Cd <= 0 &&
        enemiesRemaining >= 3,
      commanderId: this.activeCommander,
      commanderIcon: cmdDef.icon,
      commanderName: cmdDef.name,
      activeSynergies,
      activeArchetypes: this.getActiveArchetypes(),
      cardMutations: this.cardMutations.map((m) => ({ ...m })),
      activeCurses: [...this.activeCurses],
      curseLootBonusPct: this.activeCurses.length * 10,
      curseRelicBonusPct: this.activeCurses.length * 2,
      waveAct: this.getWaveAct(),
      labOffer: this.labOffer
        ? {
            step: this.labOffer.step,
            selectedCardId: this.labOffer.selectedCardId,
            buffsByCard: { ...this.labOffer.buffsByCard },
            drawbacksByCard: { ...this.labOffer.drawbacksByCard },
            selectedBuffId: this.labOffer.selectedBuffId,
            selectedDrawbackId: this.labOffer.selectedDrawbackId,
          }
        : null,
      curseChoices: [...this.curseChoices],
      manaSurgeActive: this.overtimeActive,
      swiftClearBonusNext: this.swiftClearManaBonus,
      hand: this.hand.map((cardId, idx) => {
        const manaCost = this.getEffectiveManaCost(cardId, idx);
        const spawnBoosted =
          CARD_DEFS[cardId]?.kind === 'unit' &&
          this.cardMutationMap.get(cardId)?.buffId === 'u_plus1_spawn';
        return {
          cardId,
          level: this.save.cardLevels[cardId] ?? 1,
          manaCost,
          affordable: this.mana >= manaCost,
          spawnCount: this.getEffectiveSpawnCount(cardId),
          spawnBoosted: spawnBoosted || undefined,
          awakened: isCardAwakened(cardId, this.save),
          aspect: getCardAspectChoice(cardId, this.save),
        };
      }),
      nextCard: nextId
        ? (() => {
            const manaCost = this.getEffectiveManaCost(nextId);
            const spawnBoosted =
              CARD_DEFS[nextId]?.kind === 'unit' &&
              this.cardMutationMap.get(nextId)?.buffId === 'u_plus1_spawn';
            return {
              cardId: nextId,
              level: this.save.cardLevels[nextId] ?? 1,
              manaCost,
              affordable: this.mana >= manaCost,
              spawnCount: this.getEffectiveSpawnCount(nextId),
              spawnBoosted: spawnBoosted || undefined,
              awakened: isCardAwakened(nextId, this.save),
              aspect: getCardAspectChoice(nextId, this.save),
            };
          })()
        : null,
      selectedHandIndex: this.selectedHandIndex,
      draggingHandIndex: this.draggingHandIndex,
      slowMoActive: this.draggingHandIndex !== null || this.selectedHandIndex !== null,
      battleSpeed: this.battleSpeed,
      harvested: { ...this.harvested },
      lastWaveHarvest: this.lastWaveHarvest,
      bossChest: this.bossChest,
      perkChoices,
      ownedPerks: Array.from(this.ownedPerks.entries()).map(([id, level]) => ({
        id,
        level,
        maxLevel: getPerkDefById(id)?.maxLevel ?? MAX_PERK_LEVEL,
      })),
      discoveredAscendedCount: this.discoveredAscendedSet.size,
      runScore: this.runScore,
      enemiesKilled: this.enemiesKilled,
      isPaused: this.userPaused || this.systemPaused,
      enemiesRemaining,
      enemiesToSpawn: this.getEnemiesToSpawn(),
      waveTotalEnemies: this.waveTotalEnemies,
      waveProgress,
      overtimeCountdown,
      waveClearedBanner,
      ambushUnlocked: this.isAmbushActive(),
      keepLevel: this.save.castleLevels.keep,
      maxDecreeRarity: getMaxDecreeRarityForKeepLevel(this.save.castleLevels.keep),
      gateImmune: this.isEnemyGateImmune(),
      lockedLane: this.currentWave?.lockedLane ?? null,
      lanesOpenedBanner: this.lanesOpenedBanner ? { ...this.lanesOpenedBanner } : null,
      waveScaling:
        this.cachedWaveScaling ??
        (this.cachedWaveScaling = {
          hpScale: this.currentWave?.hpScale ?? 1,
          dmgScale: this.currentWave?.dmgScale ?? 1,
          speedBonusPct: Math.round(((this.currentWave?.speedScale ?? 1) - 1) * 100),
          heavyArmorPct: Math.round((this.currentWave?.heavyArmorPct ?? 0) * 100),
          towerCount: this.currentWave?.towerLanes.length ?? 0,
          activeTowerCount: this.enemyTowers.filter((t) => t.hp > 0).length,
          towerName: ENEMY_TOWER_DEFS[this.expeditionId].name,
          towerTrait: ENEMY_TOWER_DEFS[this.expeditionId].traitSummary,
          biomeTraitName: BIOME_ENEMY_PROFILES[this.expeditionId].traitName,
          biomeTraitDesc: BIOME_ENEMY_PROFILES[this.expeditionId].traitDesc,
          arenaMechanicName: this.def.arenaMechanic.name,
          arenaMechanicDesc: this.def.arenaMechanic.desc,
          biomeEnemies: (['goblin', 'archer', 'sapper', 'orc', 'boss'] as EnemyType[]).map((role) => {
            const slot = BIOME_ENEMY_PROFILES[this.expeditionId].units[role];
            return {
              role,
              name: slot.name,
              walkSpriteKey: slot.walkSpriteKey,
            };
          }),
        }),
    });
  }
}

function KEEPY_TARGET(lane: 0 | 1): number {
  return lane === 0 ? 1085 : 1085;
}
