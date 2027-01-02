import type { GameIconId, WebpGameIconId } from '../ui/GameIcon';
import type { DamageSoundType } from './audio';
import type { SpriteKey } from './sprites';
import {
  ALL_FACTION_IDS,
  AscendedPerkId,
  AWAKENABLE_CARD_IDS as SAVE_AWAKENABLE_CARD_IDS,
  CardId,
  CastleBuildingId,
  CommanderId,
  ExpeditionId,
  FactionId,
  PRESTIGE_CARD_BY_FACTION,
  RelicId,
  ResourceKey,
  Resources,
  RoyalKitId,
  RunCardMutation,
  SaveDataV1,
} from './saveSchema';

// ===== R1: Canonical Roles & Traits =====
export type CardPrimaryRole =
  | 'tank'
  | 'swarm'
  | 'ranged'
  | 'striker'
  | 'support'
  | 'spell'
  | 'building';

export type CardTraitKeyword = 'river' | 'siege' | 'aoe' | 'healer' | 'piercing' | 'charge';

export const CHARGE_FULL_DIST_PX = 220;
export const MOUNTED_GALLOP_MAX_BONUS = 0.25;

export interface RoleMetaDef {
  id: CardPrimaryRole;
  label: string;
  shortLabel: string;
  icon: WebpGameIconId;
  accentColor: string;
}

export const ROLE_META: Record<CardPrimaryRole, RoleMetaDef> = {
  tank: { id: 'tank', label: 'Tank', shortLabel: 'Tank', icon: 'shield', accentColor: '#60a5fa' },
  swarm: { id: 'swarm', label: 'Swarm', shortLabel: 'Swarm', icon: 'paw', accentColor: '#34d399' },
  ranged: { id: 'ranged', label: 'Ranged', shortLabel: 'Ranged', icon: 'bow', accentColor: '#fbbf24' },
  striker: { id: 'striker', label: 'Striker', shortLabel: 'Striker', icon: 'bolt', accentColor: '#f87171' },
  support: { id: 'support', label: 'Support', shortLabel: 'Support', icon: 'heal_gold', accentColor: '#a78bfa' },
  spell: { id: 'spell', label: 'Spell', shortLabel: 'Spell', icon: 'spark', accentColor: '#c084fc' },
  building: { id: 'building', label: 'Building', shortLabel: 'Bldg', icon: 'keep', accentColor: '#94a3b8' },
};

export interface TraitMetaDef {
  id: CardTraitKeyword;
  label: string;
  desc: string;
  icon: WebpGameIconId;
}

export const TRAIT_META: Record<CardTraitKeyword, TraitMetaDef> = {
  river: { id: 'river', label: 'River', desc: 'Crosses river lanes directly (ignores bridges)', icon: 'feather' },
  siege: { id: 'siege', label: 'Siege', desc: 'Prioritizes Towers & Enemy Gates with bonus siege force', icon: 'gate' },
  aoe: { id: 'aoe', label: 'AoE', desc: 'Deals splash damage to clustered enemies', icon: 'blast' },
  healer: { id: 'healer', label: 'Healer', desc: 'Restores ally HP in combat', icon: 'heal_gold' },
  piercing: { id: 'piercing', label: 'Piercing', desc: 'Bolts pass through multiple enemies in a line', icon: 'swords' },
  charge: {
    id: 'charge',
    label: 'Charge',
    desc: 'Builds momentum while advancing; first hit scales up to 2× DMG & 1.6× knockback (mounted units also gallop +25% faster)',
    icon: 'bolt',
  },
};

export type EnemyType = 'goblin' | 'orc' | 'sapper' | 'archer' | 'boss';

export type ProjectileStyle =
  | 'arrow'
  | 'emerald_arrow'
  | 'sunbolt'
  | 'boulder'
  | 'heal_orb'
  | 'ember_bolt'
  | 'arcane_bolt'
  | 'enemy_bolt'
  | 'piercing_bolt'
  | 'star_bolt'
  | 'axe';

export type CommanderKeepSfx =
  | 'crossbow'
  | 'bow'
  | 'javelin'
  | 'arcane'
  | 'fire'
  | 'heavy_slash'
  | 'boulder';

export interface CommanderKeepAttackDef {
  name: string;
  damage: number;
  cooldown: number; // base attack cooldown (s), scaled by Royal Forge Lv.5 (1.18x) & Windstride Crest (1.15x)
  projectileStyle: ProjectileStyle;
  damageType: DamageSoundType;
  sfx: CommanderKeepSfx;
  knockbackY?: number;
  knockbackForce?: number;
  splashRadius?: number;
  slowFactor?: number;
  slowDuration?: number;
  burnDpsPct?: number;
  burnDuration?: number;
  appliesShatter?: boolean;
}

export interface RoyalKitDef {
  id: RoyalKitId;
  name: string;
  subtitle: string;
  unlockForgeLevel: number;
  attackDamage: number;
  attackCooldown: number;
  projectileType: 'bolt' | 'arrow' | 'arcane';
  skillName: string;
  skillShortLabel: string;
  skillDesc: string;
  skillCooldown: number;
  accentColor: string;
}

export const ROYAL_KITS: Record<RoyalKitId, RoyalKitDef> = {
  crossbow: {
    id: 'crossbow',
    name: 'Heavy Royal Crossbow',
    subtitle: 'Knockback Bolts & Siege Volley',
    unlockForgeLevel: 1,
    attackDamage: 30,
    attackCooldown: 0.64,
    projectileType: 'bolt',
    skillName: 'Siege Volley',
    skillShortLabel: 'Volley',
    skillDesc: 'Siege Volley (On Cast): Fire 5 bolts — Knockback + 1.5s Stun',
    skillCooldown: 11.0,
    accentColor: '#e04f3e',
  },
  longbow: {
    id: 'longbow',
    name: 'Sovereign Longbow',
    subtitle: 'Piercing Arrows & Arrow Rain',
    unlockForgeLevel: 2,
    attackDamage: 24,
    attackCooldown: 0.52,
    projectileType: 'arrow',
    skillName: 'Arrow Rain',
    skillShortLabel: 'Rain',
    skillDesc: 'Arrow Rain (On Cast): Rain 14 arrows — 45% Slow',
    skillCooldown: 11.5,
    accentColor: '#3ea86b',
  },
  warstaff: {
    id: 'warstaff',
    name: 'Astral Warstaff',
    subtitle: 'Homing Bolts & Frost Nova',
    unlockForgeLevel: 3,
    attackDamage: 26,
    attackCooldown: 0.6,
    projectileType: 'arcane',
    skillName: 'Frost Nova',
    skillShortLabel: 'Frost',
    skillDesc: 'Frost Nova (On Cast): Freeze nearby enemies 2.4s + Break Armor',
    skillCooldown: 12.5,
    accentColor: '#4da8ff',
  },
};

export interface BlessingDef {
  id: string;
  name: string;
  desc: string;
  unlockSpireLevel: number;
  icon: GameIconId;
}

export const ROYAL_BLESSINGS: BlessingDef[] = [
  {
    id: 'royal_purse',
    name: 'Royal Purse',
    desc: 'Begin every wave with +1.5 extra Starting Mana.',
    unlockSpireLevel: 2,
    icon: 'coins',
  },
  {
    id: 'windstride_crest',
    name: 'Windstride Crest',
    desc: 'Commander attacks 15% faster and Active Skill Cooldown is reduced by 15%.',
    unlockSpireLevel: 2,
    icon: 'feather',
  },
  {
    id: 'masonry_ward',
    name: 'Masonry Ward',
    desc: 'Royal Keep gains +20% Max HP and 15% damage reduction.',
    unlockSpireLevel: 3,
    icon: 'shield',
  },
  {
    id: 'crown_tithe',
    name: 'Crown Tithe',
    desc: 'Gain +20% bonus persistent Castle resources at the end of runs.',
    unlockSpireLevel: 4,
    icon: 'gems',
  },
];

export interface CastleBuildingDef {
  id: CastleBuildingId;
  name: string;
  spriteKey: string;
  shortRole: string;
  maxLevel: number;
  requiredKeepLevel: 1 | 2 | 3;
  courtyardPos: { x: number; y: number };
  levelDescriptions: string[];
  upgradeCosts: Resources[]; // index 0 = Lv 1->2, index 3 = Lv 4->5
}

export const CASTLE_BUILDINGS: Record<CastleBuildingId, CastleBuildingDef> = {
  keep: {
    id: 'keep',
    name: 'Royal Keep',
    spriteKey: 'castle_keep',
    shortRole: 'Keep HP & Starting Mana',
    maxLevel: 5,
    requiredKeepLevel: 1,
    courtyardPos: { x: 420, y: 270 },
    levelDescriptions: [
      'Stone-and-timber Royal Watchtower. Standard Keep HP, 3 starting Mana & Common Decrees.',
      'Lv 2: +0.5 starting Mana, +15% Keep Max HP & Uncommon Decrees.',
      'Lv 3: +1.0 starting Mana, +30% Keep Max HP & Rare Decrees.',
      'Lv 4: +1.5 starting Mana, +50% Keep Max HP & Epic Decrees.',
      'Lv 5: Grand Citadel — +2.0 starting Mana, +75% Keep Max HP & Heroic Decrees.',
    ],
    upgradeCosts: [
      { coins: 35, wood: 30, stone: 20, gems: 0 },
      { coins: 70, wood: 65, stone: 50, gems: 1 },
      { coins: 190, wood: 185, stone: 150, gems: 3 },
      { coins: 500, wood: 460, stone: 390, gems: 12 },
    ],
  },
  forge: {
    id: 'forge',
    name: 'Royal Forge',
    spriteKey: 'castle_forge',
    shortRole: 'Commander Damage & Royal Weapons',
    maxLevel: 5,
    requiredKeepLevel: 2,
    courtyardPos: { x: 625, y: 730 },
    levelDescriptions: [
      'Empowers all Keep Commanders & arms King/Queen with Heavy Royal Crossbow.',
      'Lv 2: Unlocks Sovereign Longbow for King/Queen! +12% Keep Commander damage.',
      'Lv 3: Unlocks Astral Warstaff for King/Queen! +24% Keep Commander damage.',
      'Lv 4: Masterwork tempering — +38% Keep Commander damage.',
      'Lv 5: Mythic Forge — +55% Keep Commander damage & +18% fire rate.',
    ],
    upgradeCosts: [
      { coins: 40, wood: 25, stone: 25, gems: 0 },
      { coins: 85, wood: 55, stone: 60, gems: 1 },
      { coins: 230, wood: 150, stone: 175, gems: 5 },
      { coins: 560, wood: 375, stone: 425, gems: 15 },
    ],
  },
  masons: {
    id: 'masons',
    name: "Masons' Guild",
    spriteKey: 'castle_masons',
    shortRole: 'Keep Armor & Flanking Turrets',
    maxLevel: 5,
    requiredKeepLevel: 3,
    courtyardPos: { x: 215, y: 1005 },
    levelDescriptions: [
      'Reinforces Keep battlements with standard masonry.',
      'Lv 2: Unlocks 2 Keep flanking turrets! +8% Keep damage reduction.',
      'Lv 3: Steel ballistae — +25% turret dmg & +14% Keep armor.',
      'Lv 4: Citadel stonework — +55% turret dmg & +20% Keep armor.',
      'Lv 5: Grand Architects — +90% turret dmg & +26% Keep armor.',
    ],
    upgradeCosts: [
      { coins: 30, wood: 35, stone: 25, gems: 0 },
      { coins: 65, wood: 75, stone: 70, gems: 1 },
      { coins: 185, wood: 200, stone: 190, gems: 3 },
      { coins: 460, wood: 490, stone: 460, gems: 12 },
    ],
  },
  warCollege: {
    id: 'warCollege',
    name: 'War College',
    spriteKey: 'castle_warcollege',
    shortRole: 'Card Shop & Deck Mastery',
    maxLevel: 5,
    requiredKeepLevel: 1,
    courtyardPos: { x: 185, y: 465 },
    levelDescriptions: [
      'Houses your Card Deck & enables Lv 1–2 card upgrades.',
      'Lv 2: Unlocks Lv 3 Card Upgrades & +10% all troop HP/DMG.',
      'Lv 3: Unlocks Lv 4 Card Upgrades & +20% all troop HP/DMG.',
      'Lv 4: Unlocks Lv 5 Card Upgrades & +30% all troop HP/DMG.',
      'Lv 5: Royal Champions — +40% all troop HP/DMG.',
    ],
    upgradeCosts: [
      { coins: 35, wood: 30, stone: 20, gems: 0 },
      { coins: 75, wood: 60, stone: 50, gems: 1 },
      { coins: 210, wood: 170, stone: 145, gems: 5 },
      { coins: 525, wood: 415, stone: 360, gems: 13 },
    ],
  },
  treasury: {
    id: 'treasury',
    name: 'Royal Treasury',
    spriteKey: 'castle_treasury',
    shortRole: 'Wave Payouts & Boss War Chests',
    maxLevel: 5,
    requiredKeepLevel: 2,
    courtyardPos: { x: 240, y: 745 },
    levelDescriptions: [
      'Tracks expedition taxes and Castle coffers.',
      'Lv 2: +15% wave payouts, Gate-Breaker & War Chest loot.',
      'Lv 3: +30% wave payouts, Gate-Breaker & War Chest loot.',
      'Lv 4: +48% wave payouts, Gate-Breaker & War Chest loot.',
      'Lv 5: Golden Vault — +70% wave payouts & War Chest loot.',
    ],
    upgradeCosts: [
      { coins: 40, wood: 25, stone: 25, gems: 0 },
      { coins: 80, wood: 55, stone: 55, gems: 1 },
      { coins: 225, wood: 160, stone: 150, gems: 5 },
      { coins: 550, wood: 390, stone: 375, gems: 15 },
    ],
  },
  spire: {
    id: 'spire',
    name: 'Arcane Spire',
    spriteKey: 'castle_spire',
    shortRole: 'Blessings, Cooldowns & Max Mana',
    maxLevel: 5,
    requiredKeepLevel: 3,
    courtyardPos: { x: 610, y: 990 },
    levelDescriptions: [
      'Awakens dormant ley lines beneath the Castle.',
      'Lv 2: Unlocks 1st Royal Blessing slot & -8% Skill Cooldowns.',
      'Lv 3: Unlocks 2nd Blessing & Masonry Ward! +1 Max Mana (11) & -15% Skill Cooldowns.',
      'Lv 4: Unlocks 3rd Blessing & Crown Tithe! +1 Max Mana (11) & -22% Skill Cooldowns.',
      'Lv 5: Archmage Conduit — +2 Max Mana (12), -30% Skill Cooldowns & +20% Frost slow.',
    ],
    upgradeCosts: [
      { coins: 40, wood: 20, stone: 25, gems: 1 },
      { coins: 85, wood: 45, stone: 55, gems: 2 },
      { coins: 230, wood: 130, stone: 150, gems: 6 },
      { coins: 575, wood: 325, stone: 360, gems: 18 },
    ],
  },
};

export interface RoyalTraderOffer {
  id: string;
  costKey: ResourceKey;
  costAmount: number;
  gainKey: ResourceKey;
  gainAmount: number;
  label: string;
}

export const ROYAL_TRADER_OFFERS: RoyalTraderOffer[] = [
  { id: 'wood_to_stone', costKey: 'wood', costAmount: 10, gainKey: 'stone', gainAmount: 7, label: 'Timber for Masonry' },
  { id: 'stone_to_wood', costKey: 'stone', costAmount: 10, gainKey: 'wood', gainAmount: 7, label: 'Masonry for Timber' },
  { id: 'wood_to_coins', costKey: 'wood', costAmount: 10, gainKey: 'coins', gainAmount: 15, label: 'Sell Timber' },
  { id: 'stone_to_coins', costKey: 'stone', costAmount: 10, gainKey: 'coins', gainAmount: 18, label: 'Sell Stone' },
  { id: 'coins_to_gem', costKey: 'coins', costAmount: 150, gainKey: 'gems', gainAmount: 1, label: 'Mint Royal Gem' },
];

export const FACTION_MONUMENT_POSITIONS: Record<FactionId, { x: number; y: number }> = {
  crownward: { x: 645, y: 475 },
  sylvan: { x: 165, y: 1245 },
  solar: { x: 445, y: 1210 },
  orcs: { x: 685, y: 1265 },
  pyre: { x: 315, y: 1415 },
};

export const CITADEL_SOUTH_GATE_POS = { x: 430, y: 1565 } as const;

export function isBuildingUnlocked(id: CastleBuildingId, save: SaveDataV1): boolean {
  const req = CASTLE_BUILDINGS[id]?.requiredKeepLevel ?? 1;
  return save.castleLevels.keep >= req || (save.castleLevels[id] ?? 1) > 1;
}

export function getNewBuildingsUnlockedAtKeepLevel(
  prevLv: number,
  nextLv: number
): CastleBuildingId[] {
  if (nextLv <= prevLv) return [];
  return (Object.keys(CASTLE_BUILDINGS) as CastleBuildingId[]).filter((id) => {
    const req = CASTLE_BUILDINGS[id].requiredKeepLevel;
    return req > prevLv && req <= nextLv;
  });
}

export function getCastleBuildingSpriteKey(
  id: CastleBuildingId,
  level: number
): string {
  const clamped = Math.max(1, Math.min(5, Math.floor(level)));
  return `${CASTLE_BUILDINGS[id].spriteKey}_lv${clamped}`;
}

export const BATTLE_KEEP_PLATFORM_ANCHORS: Record<
  1 | 2 | 3 | 4 | 5,
  { normX: number; normFootY: number }
> = {
  1: { normX: 0.5, normFootY: 0.582 },
  2: { normX: 0.5, normFootY: 0.5703 },
  3: { normX: 0.4961, normFootY: 0.5469 },
  4: { normX: 0.5, normFootY: 0.5313 },
  5: { normX: 0.4961, normFootY: 0.5234 },
};

export const FACTION_BATTLE_KEEP_ANCHORS: Partial<
  Record<FactionId, { normX: number; normFootY: number }>
> = {
  sylvan: { normX: 0.4961, normFootY: 0.5352 },
  solar: { normX: 0.5, normFootY: 0.5352 },
  orcs: { normX: 0.4961, normFootY: 0.5313 },
  pyre: { normX: 0.5, normFootY: 0.5352 },
};

export function getBattleKeepSpriteKey(
  level: number,
  commanderFaction?: FactionId
): string {
  if (commanderFaction && commanderFaction !== 'crownward') {
    return `battle_keep_${commanderFaction}`;
  }
  const clamped = Math.max(1, Math.min(5, Math.floor(level)));
  return `battle_keep_lv${clamped}`;
}

export interface EnemyDef {
  id: EnemyType;
  name: string;
  spriteKey: string;
  baseHp: number;
  speed: number;
  damage: number;
  attackCooldown: number;
  attackRange: number;
  goldDrop: number;
  scoreValue: number;
  radius: number;
  color: string;
  isRanged?: boolean;
  isSapper?: boolean;
  isBoss?: boolean;
}

export const ENEMY_DEFS: Record<EnemyType, EnemyDef> = {
  goblin: {
    id: 'goblin',
    name: 'Goblin Raider',
    spriteKey: 'enemy_goblin_walk',
    baseHp: 58,
    speed: 92,
    damage: 10,
    attackCooldown: 0.95,
    attackRange: 30,
    goldDrop: 3,
    scoreValue: 18,
    radius: 17,
    color: '#6ec44f',
  },
  orc: {
    id: 'orc',
    name: 'Iron Orc Brute',
    spriteKey: 'enemy_orc_walk',
    baseHp: 175,
    speed: 55,
    damage: 20,
    attackCooldown: 1.3,
    attackRange: 34,
    goldDrop: 6,
    scoreValue: 38,
    radius: 22,
    color: '#8f9b4d',
  },
  sapper: {
    id: 'sapper',
    name: 'Powder Sapper',
    spriteKey: 'enemy_sapper_walk',
    baseHp: 78,
    speed: 105,
    damage: 95, // explosive burst against wall/objective
    attackCooldown: 0.5,
    attackRange: 34,
    goldDrop: 6,
    scoreValue: 32,
    radius: 18,
    color: '#f27830',
    isSapper: true,
  },
  archer: {
    id: 'archer',
    name: 'Shadow Crossbow',
    spriteKey: 'enemy_archer_walk',
    baseHp: 72,
    speed: 74,
    damage: 13,
    attackCooldown: 1.45,
    attackRange: 175,
    goldDrop: 5,
    scoreValue: 26,
    radius: 18,
    color: '#69788f',
    isRanged: true,
  },
  boss: {
    id: 'boss',
    name: 'Siege Warlord',
    spriteKey: 'enemy_boss_walk',
    baseHp: 960,
    speed: 44,
    damage: 42,
    attackCooldown: 1.5,
    attackRange: 46,
    goldDrop: 38,
    scoreValue: 220,
    radius: 32,
    color: '#d9483b',
    isBoss: true,
  },
};

export type BiomeProjectileStyle =
  | 'arrow'
  | 'emerald_arrow'
  | 'sunbolt'
  | 'enemy_bolt'
  | 'ember_bolt';

export interface BiomeEnemySlotDef {
  role: EnemyType;
  name: string;
  walkSpriteKey: string;
  attackSpriteKey: string;
  drawSize: number;
  mass: number;
  speedMult?: number;
  armorBonus?: number;
  isRangedOverride?: boolean;
  attackRangeOverride?: number;
  sightRangeOverride?: number;
  isSapperOverride?: boolean;
  targetGateOnlyOverride?: boolean;
  projectileStyle?: BiomeProjectileStyle;
  splashRadius?: number;
  burnDpsPct?: number;
  burnDuration?: number;
}

export interface BiomeEnemyProfile {
  expeditionId: ExpeditionId;
  traitName: string;
  traitDesc: string;
  units: Record<EnemyType, BiomeEnemySlotDef>;
}

export const BIOME_ENEMY_PROFILES: Record<ExpeditionId, BiomeEnemyProfile> = {
  elven_greatwood: {
    expeditionId: 'elven_greatwood',
    traitName: 'Nimble Stride',
    traitDesc: '+8% Move Speed on all enemies; Emerald Arrow volleys.',
    units: {
      goblin: {
        role: 'goblin',
        name: 'Forest Sprite',
        walkSpriteKey: 'elf_sprite_walk',
        attackSpriteKey: 'elf_sprite_attack',
        drawSize: 44,
        mass: 0.65,
        speedMult: 1.08,
      },
      archer: {
        role: 'archer',
        name: 'Elf Archer',
        walkSpriteKey: 'elf_archer_walk',
        attackSpriteKey: 'elf_archer_attack',
        drawSize: 54,
        mass: 0.9,
        speedMult: 1.08,
        projectileStyle: 'emerald_arrow',
      },
      sapper: {
        role: 'sapper',
        name: 'Blade Dancer',
        walkSpriteKey: 'elf_dancer_walk',
        attackSpriteKey: 'elf_dancer_attack',
        drawSize: 54,
        mass: 1.0,
        speedMult: 1.08,
        isSapperOverride: false,
        targetGateOnlyOverride: false,
      },
      orc: {
        role: 'orc',
        name: 'Stag Rider',
        walkSpriteKey: 'elf_stag_walk',
        attackSpriteKey: 'elf_stag_attack',
        drawSize: 62,
        mass: 2.6,
        speedMult: 1.08,
      },
      boss: {
        role: 'boss',
        name: 'Moss Treant',
        walkSpriteKey: 'elf_treant_walk',
        attackSpriteKey: 'elf_treant_attack',
        drawSize: 78,
        mass: 5.5,
        speedMult: 1.08,
      },
    },
  },
  spartan_sun_gorge: {
    expeditionId: 'spartan_sun_gorge',
    traitName: 'Bronze Phalanx',
    traitDesc: '+10% Frontliner Armor; Solar Javelins & Ballista sunbolts.',
    units: {
      goblin: {
        role: 'goblin',
        name: 'Hoplite',
        walkSpriteKey: 'spartan_hoplite_walk',
        attackSpriteKey: 'spartan_hoplite_attack',
        drawSize: 54,
        mass: 2.5,
        armorBonus: 0.10,
      },
      archer: {
        role: 'archer',
        name: 'Javelin Thrower',
        walkSpriteKey: 'spartan_javelin_walk',
        attackSpriteKey: 'spartan_javelin_attack',
        drawSize: 50,
        mass: 1.0,
        projectileStyle: 'sunbolt',
      },
      sapper: {
        role: 'sapper',
        name: 'Sun Chariot',
        walkSpriteKey: 'spartan_chariot_walk',
        attackSpriteKey: 'spartan_chariot_attack',
        drawSize: 70,
        mass: 4.8,
        armorBonus: 0.10,
        isSapperOverride: false,
        targetGateOnlyOverride: false,
      },
      orc: {
        role: 'orc',
        name: 'Sun Ballista',
        walkSpriteKey: 'spartan_ballista_walk',
        attackSpriteKey: 'spartan_ballista_attack',
        drawSize: 60,
        mass: 3.0,
        isRangedOverride: true,
        attackRangeOverride: 190,
        sightRangeOverride: 240,
        projectileStyle: 'sunbolt',
      },
      boss: {
        role: 'boss',
        name: 'Golden Captain',
        walkSpriteKey: 'spartan_captain_walk',
        attackSpriteKey: 'spartan_captain_attack',
        drawSize: 72,
        mass: 4.5,
        armorBonus: 0.10,
      },
    },
  },
  orc_war_marsh: {
    expeditionId: 'orc_war_marsh',
    traitName: 'Demolition Sappers',
    traitDesc: 'Keep-rushing Powder Sappers & heavy Orc vanguard.',
    units: {
      goblin: {
        role: 'goblin',
        name: 'Goblin Raider',
        walkSpriteKey: 'enemy_goblin_walk',
        attackSpriteKey: 'enemy_goblin_attack',
        drawSize: 48,
        mass: 0.7,
      },
      archer: {
        role: 'archer',
        name: 'Shadow Crossbow',
        walkSpriteKey: 'enemy_archer_walk',
        attackSpriteKey: 'enemy_archer_attack',
        drawSize: 54,
        mass: 1.0,
        projectileStyle: 'enemy_bolt',
      },
      sapper: {
        role: 'sapper',
        name: 'Powder Sapper',
        walkSpriteKey: 'enemy_sapper_walk',
        attackSpriteKey: 'enemy_sapper_attack',
        drawSize: 52,
        mass: 1.0,
        isSapperOverride: true,
        targetGateOnlyOverride: true,
      },
      orc: {
        role: 'orc',
        name: 'Iron Orc Brute',
        walkSpriteKey: 'enemy_orc_walk',
        attackSpriteKey: 'enemy_orc_attack',
        drawSize: 66,
        mass: 3.8,
      },
      boss: {
        role: 'boss',
        name: 'Siege Warlord',
        walkSpriteKey: 'enemy_boss_walk',
        attackSpriteKey: 'enemy_boss_attack',
        drawSize: 88,
        mass: 6.5,
      },
    },
  },
  wizard_ember_spire: {
    expeditionId: 'wizard_ember_spire',
    traitName: 'Arcane Ember Bolts',
    traitDesc: 'Fiery caster bolts deal light 36px splash & 15% burn (1.5s).',
    units: {
      goblin: {
        role: 'goblin',
        name: 'Fire Imp',
        walkSpriteKey: 'wiz_imp_walk',
        attackSpriteKey: 'wiz_imp_attack',
        drawSize: 44,
        mass: 0.7,
      },
      archer: {
        role: 'archer',
        name: 'Fire Mage',
        walkSpriteKey: 'wiz_mage_walk',
        attackSpriteKey: 'wiz_mage_attack',
        drawSize: 54,
        mass: 0.95,
        projectileStyle: 'ember_bolt',
        splashRadius: 36,
        burnDpsPct: 0.15,
        burnDuration: 1.5,
      },
      sapper: {
        role: 'sapper',
        name: 'Arcane Prism',
        walkSpriteKey: 'wiz_prism_walk',
        attackSpriteKey: 'wiz_prism_attack',
        drawSize: 52,
        mass: 1.3,
        isSapperOverride: false,
        targetGateOnlyOverride: false,
      },
      orc: {
        role: 'orc',
        name: 'Ember Golem',
        walkSpriteKey: 'wiz_golem_walk',
        attackSpriteKey: 'wiz_golem_attack',
        drawSize: 70,
        mass: 4.8,
      },
      boss: {
        role: 'boss',
        name: 'Phoenix Automaton',
        walkSpriteKey: 'wiz_phoenix_walk',
        attackSpriteKey: 'wiz_phoenix_attack',
        drawSize: 82,
        mass: 5.2,
      },
    },
  },
};

export type EnemyTowerProjectileStyle = 'arrow' | 'sunbolt' | 'boulder' | 'ember_bolt';

export interface EnemyTowerDef {
  id: string;
  expeditionId: ExpeditionId;
  name: string;
  spriteKey: string;
  traitSummary: string;
  hpMult: number;
  dmgMult: number;
  attackCooldown: number;
  range: number;
  style: EnemyTowerProjectileStyle;
  isPiercing?: boolean;
  pierceMult?: number;
  splashRadius?: number;
  burnDpsPct?: number;
  burnDuration?: number;
}

export const ENEMY_TOWER_DEFS: Record<ExpeditionId, EnemyTowerDef> = {
  elven_greatwood: {
    id: 'sylvan_watchtower',
    expeditionId: 'elven_greatwood',
    name: 'Sylvan Watchtower',
    spriteKey: 'enemy_tower_sylvan',
    traitSummary: 'Rapid arrows',
    hpMult: 0.90,
    dmgMult: 0.82,
    attackCooldown: 0.95,
    range: 230,
    style: 'arrow',
  },
  spartan_sun_gorge: {
    id: 'solar_obelisk',
    expeditionId: 'spartan_sun_gorge',
    name: 'Solar Obelisk',
    spriteKey: 'enemy_tower_solar',
    traitSummary: 'Piercing sun-bolts',
    hpMult: 1.12,
    dmgMult: 1.15,
    attackCooldown: 1.55,
    range: 215,
    style: 'sunbolt',
    isPiercing: true,
    pierceMult: 0.55,
  },
  orc_war_marsh: {
    id: 'scrap_lobber',
    expeditionId: 'orc_war_marsh',
    name: 'Scrap Lobber',
    spriteKey: 'enemy_tower_orcs',
    traitSummary: 'Splash boulders',
    hpMult: 1.05,
    dmgMult: 1.00,
    attackCooldown: 1.75,
    range: 205,
    style: 'boulder',
    splashRadius: 56,
  },
  wizard_ember_spire: {
    id: 'ember_rune_spire',
    expeditionId: 'wizard_ember_spire',
    name: 'Ember Rune Spire',
    spriteKey: 'enemy_tower_pyre',
    traitSummary: 'Burning ember bolts',
    hpMult: 0.96,
    dmgMult: 0.95,
    attackCooldown: 1.25,
    range: 225,
    style: 'ember_bolt',
    burnDpsPct: 0.20,
    burnDuration: 2.0,
  },
};

export type PerkRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'heroic';

export const PERK_RARITY_ORDER: PerkRarity[] = ['common', 'uncommon', 'rare', 'epic', 'heroic'];

export function getMaxDecreeRarityForKeepLevel(keepLv: number): PerkRarity {
  const lv = Math.max(1, Math.floor(keepLv));
  if (lv >= 5) return 'heroic';
  if (lv === 4) return 'epic';
  if (lv === 3) return 'rare';
  if (lv === 2) return 'uncommon';
  return 'common';
}

export function clampDecreeRarity(rarity: PerkRarity, maxRarity: PerkRarity): PerkRarity {
  const idx = Math.max(0, PERK_RARITY_ORDER.indexOf(rarity));
  const maxIdx = Math.max(0, PERK_RARITY_ORDER.indexOf(maxRarity));
  return PERK_RARITY_ORDER[Math.min(idx, maxIdx)];
}

export const MAX_PERK_LEVEL = 15;

export const RARITY_LEVEL_GAIN: Record<PerkRarity, number> = {
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 4,
  heroic: 5,
};

export function getLevelBandRarity(level: number): PerkRarity {
  if (level >= 12) return 'heroic';
  if (level >= 9) return 'epic';
  if (level >= 6) return 'rare';
  if (level >= 3) return 'uncommon';
  return 'common';
}

export function getPerkDescAtLevel(
  perkId: string,
  level: number,
  _deltaLevels = level
): string {
  const lv = Math.max(1, Math.floor(level));
  switch (perkId) {
    case 'mana_spring':
      return `Mana: +${7 * lv}% Regen Speed`;
    case 'vanguard_steel':
      return `All Your Units: +${10 * lv}% Attack Damage`;
    case 'iron_bastion':
      return `All Your Units: +${12 * lv}% Max HP`;
    case 'battle_haste':
      return `All Your Units: +${7 * lv}% Attack Speed, +${Math.min(60, 3 * lv)}% Move Speed`;
    case 'siege_breaker':
      return `Your Units (Vs Enemy Gate): +${16 * lv}% Damage, +${6 * lv}% Break Loot`;
    case 'spell_surge':
      return `Spells & Skills (On Cast): +${14 * lv}% Damage, +${Math.min(70, 4 * lv)}% Radius`;
    case 'keep_masonry':
      return `Royal Keep: +${12 * lv}% Max HP + Heal ${Math.min(60, 12 + lv * 2)}% HP`;
    case 'bountiful_tithe':
      return `Wave & Boss Chests (On Clear): +${9 * lv}% Castle Loot`;
    case 'ambush_deployment':
      return lv >= 10
        ? `Your Units (On Drop): Deploy Past River to Halfway Point (Active)`
        : `Your Units (On Drop): Deploy Past River to Halfway Point (Unlocks at 10/10)`;
    case 'frost_shields': {
      const pct = [15, 25, 35, 45, 55][Math.min(5, lv) - 1];
      return `Guards & Champions (On Spawn): +${pct}% Frost Shield (Chills Melee)`;
    }
    case 'twin_bolts': {
      const chance = [25, 45, 65, 85, 100][Math.min(5, lv) - 1];
      return `Crossbow Rangers (On Shot): ${chance}% Chance for +1 Piercing Bolt`;
    }
    case 'splitting_sappers':
      return `Powder Sappers (On Boom): Spawn ${lv} Allied Goblin Raider${lv > 1 ? 's' : ''}`;
    case 'heavy_impact': {
      const pct = [15, 25, 35, 45, 55][Math.min(5, lv) - 1];
      return `Melee Units (On Hit): ${pct}% AoE Splash Damage + Knockback`;
    }
    case 'frenzy_surge': {
      const boost = [25, 40, 55, 70, 85][Math.min(5, lv) - 1];
      return `Royal Frenzy (Every 4 Cards): +${boost}% Mana Regen, +20% Speed (4s)`;
    }
    case 'crownward_emblem':
      return `Crownward Synergy: +${lv} Toward Royal Shield (2/4/6)`;
    case 'orc_emblem':
      return `Orcs Synergy: +${lv} Toward Rampage (2/4/6)`;
    case 'elf_emblem':
      return `Elves Synergy: +${lv} Toward Hunter's Mark (2/4/6)`;
    case 'spartan_emblem':
      return `Spartans Synergy: +${lv} Toward Shield Wall (2/4/6)`;
    case 'wizard_emblem':
      return `Wizards Synergy: +${lv} Toward Spellfire (2/4/6)`;
    // ===== Faction Boons (15) =====
    case 'human_aegis_nova':
      return `Humans (On Shield Break): ${25 + 10 * lv}% Shield AoE Damage + Knockback (Once)`;
    case 'human_divine_mend': {
      const hasteSec = Math.min(2.5, lv * 0.5 + 0.5);
      return `Clerics & Shrines (On Heal): +${25 * lv}% Healing, +${hasteSec}s Haste`;
    }
    case 'human_lance_impact':
      return `Human Melee (First Attack): +${22 * lv}% Damage + 0.75s Stun`;
    case 'orc_bloodlust_leech':
      return `Orcs (On Rampage): Heal ${5 * lv}% Max HP (2s Cooldown)`;
    case 'orc_volatile_kegs':
      return `Sappers & Barrel Roll (On Boom): +${25 * lv}% Radius, +${20 * lv}% Damage`;
    case 'orc_ironhide_charge':
      return `Brutes & Champions: +${18 * lv}% Max HP, +${12 * lv}% Damage, +${25 * lv}% Knockback`;
    case 'elf_ricochet_marks':
      return `Hunter's Mark (On Crit): Jump 1 Mark to ${1 + lv} Nearby Enemies`;
    case 'elf_crit_burst':
      return `Hunter's Mark (On Crit): ${35 + 15 * lv}% AoE Splash Damage (68px)`;
    case 'elf_forest_stride':
      return `Elves: +${12 * lv}% Attack Speed, +${15 * lv}% Move Speed`;
    case 'spartan_sun_shatter':
      return `Spartans (On Hit): Shatter Armor (+${Math.min(100, 20 + 10 * lv)}% Damage Taken, 4s)`;
    case 'spartan_phalanx_wall':
      return `Linked Spartans: -${Math.min(56, 7 * lv)}% Damage Taken + ${8 * lv}% Thorns`;
    case 'spartan_siege_salvo':
      return `Spartan Siege (Vs Brutes & Gates): +${22 * lv}% Damage`;
    case 'wiz_chain_sparks':
      return `Wizards (3-Charge Hit): Chain Spark to ${1 + lv} Enemies (45% Damage)`;
    case 'wiz_ember_overflow':
      return `Spells (On Cast): +1 Ember Charge to Wizards, +${12 * lv}% Damage`;
    case 'wiz_phoenix_rekindle':
      return `Wizards: +${18 * lv}% Attack Speed · On Death: Fire Blast (65% Attack Damage AoE)`;
    // ===== Role Boons (6) =====
    case 'role_swarm_rush':
      return `Swarm: +${10 * lv}% Attack Speed, +${8 * lv}% Move Speed`;
    case 'role_eagle_eye':
      return `Ranged & Sniper Towers: +${15 * lv}% Range, +${14 * lv}% Damage`;
    case 'role_juggernaut':
      return `Tanks: +${18 * lv}% Max HP + Knockback Resistance`;
    case 'role_spellweaver':
      return `Spells (Every 3rd Cast): +1 Mana Refund, +${14 * lv}% Spell Damage`;
    case 'role_field_medic':
      return `Heals & Royal Shields: +${18 * lv}% Healing, +${10 * lv}% Royal Shields`;
    case 'role_architect':
      return `Buildings: +${25 * lv}% HP & Lifetime, +${15 * lv}% Pulse Speed`;
    default: {
      const asc = ASCENDED_PERK_DEFS.find((p) => p.id === perkId);
      return asc ? asc.desc : '';
    }
  }
}

export type PerkCategory = 'universal' | 'faction' | 'role';
export type DeckRoleTag =
  | 'swarm'
  | 'ranged'
  | 'tank'
  | 'striker'
  | 'support'
  | 'spell'
  | 'healer'
  | 'building';

export interface PerkDef {
  id: string;
  name: string;
  desc: string;
  rarity: PerkRarity;
  icon: GameIconId;
  maxLevel: number;
  category: PerkCategory;
  factionId?: FactionId;
  requiredRole?: DeckRoleTag;
  isMechanical?: boolean;
  activationThreshold?: number;
  isRepeatableFallback?: boolean;
  requiresWarCollegeLv?: number;
  requiresSpireLv?: number;
  isAscended?: boolean;
  comboLabel?: string;
  secondaryFactionId?: FactionId;
}

export const PERK_DEFS: PerkDef[] = [
  {
    id: 'mana_spring',
    name: 'Leyline Spring',
    desc: getPerkDescAtLevel('mana_spring', 1),
    rarity: 'common',
    icon: 'mana',
    maxLevel: 15,
    category: 'universal',
  },
  {
    id: 'vanguard_steel',
    name: 'Vanguard Steel',
    desc: getPerkDescAtLevel('vanguard_steel', 1),
    rarity: 'common',
    icon: 'swords',
    maxLevel: 15,
    category: 'universal',
  },
  {
    id: 'iron_bastion',
    name: 'Iron Bastion',
    desc: getPerkDescAtLevel('iron_bastion', 1),
    rarity: 'common',
    icon: 'shield',
    maxLevel: 15,
    category: 'universal',
  },
  {
    id: 'battle_haste',
    name: 'Battle Haste',
    desc: getPerkDescAtLevel('battle_haste', 1),
    rarity: 'uncommon',
    icon: 'bolt',
    maxLevel: 15,
    category: 'universal',
  },
  {
    id: 'siege_breaker',
    name: 'Gate Breaker',
    desc: getPerkDescAtLevel('siege_breaker', 1),
    rarity: 'uncommon',
    icon: 'gate',
    maxLevel: 15,
    category: 'universal',
  },
  {
    id: 'spell_surge',
    name: 'Arcane Surge',
    desc: getPerkDescAtLevel('spell_surge', 1),
    rarity: 'uncommon',
    icon: 'spark',
    maxLevel: 15,
    category: 'universal',
  },
  {
    id: 'keep_masonry',
    name: "Masons' Blessing",
    desc: getPerkDescAtLevel('keep_masonry', 1),
    rarity: 'common',
    icon: 'keep',
    maxLevel: 15,
    category: 'universal',
  },
  {
    id: 'bountiful_tithe',
    name: 'Bountiful Tithe',
    desc: getPerkDescAtLevel('bountiful_tithe', 1),
    rarity: 'rare',
    icon: 'coins',
    maxLevel: 15,
    category: 'universal',
  },
  {
    id: 'ambush_deployment',
    name: 'Royal Ambush',
    desc: getPerkDescAtLevel('ambush_deployment', 1),
    rarity: 'epic',
    icon: 'target',
    maxLevel: 10,
    activationThreshold: 10,
    category: 'universal',
    isMechanical: true,
  },
  {
    id: 'frost_shields',
    name: 'Frost Shields',
    desc: getPerkDescAtLevel('frost_shields', 1),
    rarity: 'epic',
    icon: 'ice',
    maxLevel: 5,
    category: 'universal',
    isMechanical: true,
  },
  {
    id: 'twin_bolts',
    name: 'Twin Bolts',
    desc: getPerkDescAtLevel('twin_bolts', 1),
    rarity: 'epic',
    icon: 'bow',
    maxLevel: 5,
    category: 'faction',
    factionId: 'orcs',
    isMechanical: true,
  },
  {
    id: 'heavy_impact',
    name: 'Heavy Impact',
    desc: getPerkDescAtLevel('heavy_impact', 1),
    rarity: 'epic',
    icon: 'blast',
    maxLevel: 5,
    category: 'universal',
    isMechanical: true,
  },
  {
    id: 'splitting_sappers',
    name: 'Splitting Sappers',
    desc: getPerkDescAtLevel('splitting_sappers', 1),
    rarity: 'heroic',
    icon: 'bomb',
    maxLevel: 5,
    category: 'faction',
    factionId: 'orcs',
    isMechanical: true,
  },
  {
    id: 'frenzy_surge',
    name: 'Royal Frenzy',
    desc: getPerkDescAtLevel('frenzy_surge', 1),
    rarity: 'heroic',
    icon: 'crown',
    maxLevel: 5,
    category: 'universal',
    isMechanical: true,
  },
  {
    id: 'crownward_emblem',
    name: 'Crownward Crest',
    desc: getPerkDescAtLevel('crownward_emblem', 1),
    rarity: 'epic',
    icon: 'shield',
    maxLevel: 2,
    category: 'faction',
    factionId: 'crownward',
    isMechanical: true,
  },
  {
    id: 'orc_emblem',
    name: 'Orc War-Brand',
    desc: getPerkDescAtLevel('orc_emblem', 1),
    rarity: 'epic',
    icon: 'axe',
    maxLevel: 2,
    category: 'faction',
    factionId: 'orcs',
    isMechanical: true,
  },
  {
    id: 'elf_emblem',
    name: 'Elven Leaf-Crest',
    desc: getPerkDescAtLevel('elf_emblem', 1),
    rarity: 'epic',
    icon: 'leaf',
    maxLevel: 2,
    category: 'faction',
    factionId: 'sylvan',
    isMechanical: true,
  },
  {
    id: 'spartan_emblem',
    name: 'Spartan Sun-Crest',
    desc: getPerkDescAtLevel('spartan_emblem', 1),
    rarity: 'epic',
    icon: 'sun',
    maxLevel: 2,
    category: 'faction',
    factionId: 'solar',
    isMechanical: true,
  },
  {
    id: 'wizard_emblem',
    name: 'Wizard Ember-Sigil',
    desc: getPerkDescAtLevel('wizard_emblem', 1),
    rarity: 'epic',
    icon: 'flame',
    maxLevel: 2,
    category: 'faction',
    factionId: 'pyre',
    isMechanical: true,
  },
  // ===== 15 Faction Boons =====
  {
    id: 'human_aegis_nova',
    name: 'Aegis Nova',
    desc: getPerkDescAtLevel('human_aegis_nova', 1),
    rarity: 'rare',
    icon: 'spark',
    maxLevel: 8,
    category: 'faction',
    factionId: 'crownward',
  },
  {
    id: 'human_divine_mend',
    name: 'Divine Mend',
    desc: getPerkDescAtLevel('human_divine_mend', 1),
    rarity: 'uncommon',
    icon: 'heal_gold',
    maxLevel: 8,
    category: 'faction',
    factionId: 'crownward',
  },
  {
    id: 'human_lance_impact',
    name: 'Dawn Lance',
    desc: getPerkDescAtLevel('human_lance_impact', 1),
    rarity: 'rare',
    icon: 'swords',
    maxLevel: 8,
    category: 'faction',
    factionId: 'crownward',
  },
  {
    id: 'orc_bloodlust_leech',
    name: 'Warband Feast',
    desc: getPerkDescAtLevel('orc_bloodlust_leech', 1),
    rarity: 'uncommon',
    icon: 'feast',
    maxLevel: 8,
    category: 'faction',
    factionId: 'orcs',
  },
  {
    id: 'orc_volatile_kegs',
    name: 'Volatile Kegs',
    desc: getPerkDescAtLevel('orc_volatile_kegs', 1),
    rarity: 'rare',
    icon: 'keg',
    maxLevel: 8,
    category: 'faction',
    factionId: 'orcs',
  },
  {
    id: 'orc_ironhide_charge',
    name: 'Ironhide Shove',
    desc: getPerkDescAtLevel('orc_ironhide_charge', 1),
    rarity: 'uncommon',
    icon: 'gauntlet',
    maxLevel: 8,
    category: 'faction',
    factionId: 'orcs',
  },
  {
    id: 'elf_ricochet_marks',
    name: 'Ricochet Marks',
    desc: getPerkDescAtLevel('elf_ricochet_marks', 1),
    rarity: 'rare',
    icon: 'target',
    maxLevel: 8,
    category: 'faction',
    factionId: 'sylvan',
  },
  {
    id: 'elf_crit_burst',
    name: 'Starleaf Burst',
    desc: getPerkDescAtLevel('elf_crit_burst', 1),
    rarity: 'rare',
    icon: 'leaf',
    maxLevel: 8,
    category: 'faction',
    factionId: 'sylvan',
  },
  {
    id: 'elf_forest_stride',
    name: 'Forest Stride',
    desc: getPerkDescAtLevel('elf_forest_stride', 1),
    rarity: 'uncommon',
    icon: 'leaf',
    maxLevel: 8,
    category: 'faction',
    factionId: 'sylvan',
  },
  {
    id: 'spartan_sun_shatter',
    name: 'Sun Shatter',
    desc: getPerkDescAtLevel('spartan_sun_shatter', 1),
    rarity: 'rare',
    icon: 'sun',
    maxLevel: 8,
    category: 'faction',
    factionId: 'solar',
  },
  {
    id: 'spartan_phalanx_wall',
    name: 'Phalanx Thorns',
    desc: getPerkDescAtLevel('spartan_phalanx_wall', 1),
    rarity: 'uncommon',
    icon: 'shield',
    maxLevel: 8,
    category: 'faction',
    factionId: 'solar',
  },
  {
    id: 'spartan_siege_salvo',
    name: 'Siege Salvo',
    desc: getPerkDescAtLevel('spartan_siege_salvo', 1),
    rarity: 'rare',
    icon: 'bow',
    maxLevel: 8,
    category: 'faction',
    factionId: 'solar',
  },
  {
    id: 'wiz_chain_sparks',
    name: 'Chain Sparks',
    desc: getPerkDescAtLevel('wiz_chain_sparks', 1),
    rarity: 'rare',
    icon: 'bolt',
    maxLevel: 8,
    category: 'faction',
    factionId: 'pyre',
  },
  {
    id: 'wiz_ember_overflow',
    name: 'Ember Overflow',
    desc: getPerkDescAtLevel('wiz_ember_overflow', 1),
    rarity: 'uncommon',
    icon: 'flame',
    maxLevel: 8,
    category: 'faction',
    factionId: 'pyre',
  },
  {
    id: 'wiz_phoenix_rekindle',
    name: 'Phoenix Rekindle',
    desc: getPerkDescAtLevel('wiz_phoenix_rekindle', 1),
    rarity: 'rare',
    icon: 'phoenix',
    maxLevel: 8,
    category: 'faction',
    factionId: 'pyre',
  },
  // ===== 6 Role Boons (Cross-Faction Bridges) =====
  {
    id: 'role_swarm_rush',
    name: 'Swarm Rush',
    desc: getPerkDescAtLevel('role_swarm_rush', 1),
    rarity: 'uncommon',
    icon: 'paw',
    maxLevel: 8,
    category: 'role',
    requiredRole: 'swarm',
  },
  {
    id: 'role_eagle_eye',
    name: 'Eagle Eye',
    desc: getPerkDescAtLevel('role_eagle_eye', 1),
    rarity: 'uncommon',
    icon: 'spyglass',
    maxLevel: 8,
    category: 'role',
    requiredRole: 'ranged',
  },
  {
    id: 'role_juggernaut',
    name: 'Juggernaut',
    desc: getPerkDescAtLevel('role_juggernaut', 1),
    rarity: 'uncommon',
    icon: 'stone',
    maxLevel: 8,
    category: 'role',
    requiredRole: 'tank',
  },
  {
    id: 'role_spellweaver',
    name: 'Spellweaver',
    desc: getPerkDescAtLevel('role_spellweaver', 1),
    rarity: 'rare',
    icon: 'scroll',
    maxLevel: 8,
    category: 'role',
    requiredRole: 'spell',
  },
  {
    id: 'role_field_medic',
    name: 'Field Medic',
    desc: getPerkDescAtLevel('role_field_medic', 1),
    rarity: 'uncommon',
    icon: 'heal_green',
    maxLevel: 8,
    category: 'role',
    requiredRole: 'healer',
  },
  {
    id: 'role_architect',
    name: 'Master Architect',
    desc: getPerkDescAtLevel('role_architect', 1),
    rarity: 'rare',
    icon: 'hammer',
    maxLevel: 8,
    category: 'role',
    requiredRole: 'building',
  },
];

export type AscendedTreeId =
  | FactionId
  | 'spells'
  | 'swarm'
  | 'buildings'
  | 'ranged'
  | 'heavy'
  | 'heals';

export interface AscendedRequirement {
  tree: AscendedTreeId;
  points: number;
}

export interface AscendedPerkDef extends PerkDef {
  id: AscendedPerkId;
  isAscended: true;
  requirements: AscendedRequirement[];
  comboLabel: string;
  secondaryFactionId?: FactionId;
}

export const PERK_TREE_TAGS: Record<string, AscendedTreeId[]> = {
  mana_spring: ['spells'],
  vanguard_steel: [],
  iron_bastion: ['heavy'],
  battle_haste: ['swarm'],
  siege_breaker: ['buildings'],
  spell_surge: ['spells'],
  keep_masonry: ['buildings', 'heals'],
  bountiful_tithe: [],
  ambush_deployment: [],
  frost_shields: ['heals'],
  twin_bolts: ['orcs', 'ranged'],
  heavy_impact: ['heavy'],
  splitting_sappers: ['orcs', 'swarm'],
  frenzy_surge: ['spells'],
  crownward_emblem: ['crownward'],
  orc_emblem: ['orcs'],
  elf_emblem: ['sylvan'],
  spartan_emblem: ['solar'],
  wizard_emblem: ['pyre'],
  human_aegis_nova: ['crownward', 'heals'],
  human_divine_mend: ['crownward', 'heals'],
  human_lance_impact: ['crownward'],
  orc_bloodlust_leech: ['orcs', 'heals'],
  orc_volatile_kegs: ['orcs'],
  orc_ironhide_charge: ['orcs', 'heavy'],
  elf_ricochet_marks: ['sylvan', 'ranged'],
  elf_crit_burst: ['sylvan'],
  elf_forest_stride: ['sylvan'],
  spartan_sun_shatter: ['solar'],
  spartan_phalanx_wall: ['solar', 'heavy'],
  spartan_siege_salvo: ['solar', 'ranged'],
  wiz_chain_sparks: ['pyre'],
  wiz_ember_overflow: ['pyre', 'spells'],
  wiz_phoenix_rekindle: ['pyre'],
  role_swarm_rush: ['swarm'],
  role_eagle_eye: ['ranged'],
  role_juggernaut: ['heavy'],
  role_spellweaver: ['spells'],
  role_field_medic: ['heals'],
  role_architect: ['buildings'],
};

export const ASCENDED_PERK_DEFS: AscendedPerkDef[] = [
  // ===== 10 Pure Faction Ascended =====
  {
    id: 'asc_human_holy_aura',
    name: 'Holy Aura',
    desc: 'Humans (First Shield Break): Pass a fresh 100% Royal Shield to a nearby unshielded Human ally (or re-shield self)',
    rarity: 'heroic',
    icon: 'shield',
    maxLevel: 1,
    category: 'faction',
    factionId: 'crownward',
    isAscended: true,
    requirements: [{ tree: 'crownward', points: 10 }],
    comboLabel: '10 Humans',
  },
  {
    id: 'asc_human_crown_judgment',
    name: 'Judgment of the Crown',
    desc: 'Humans (Every 3rd Card): Drop a radiant pillar (1.1s Stun) and heal nearby Humans 12% Max HP',
    rarity: 'heroic',
    icon: 'dawn_cross',
    maxLevel: 1,
    category: 'faction',
    factionId: 'crownward',
    isAscended: true,
    requirements: [{ tree: 'crownward', points: 16 }],
    comboLabel: '16 Humans',
  },
  {
    id: 'asc_elf_phantom_volley',
    name: 'Phantom Volley',
    desc: "Hunter's Mark (On Crit): Fire a homing emerald arrow (65% Attack Damage) at another enemy and add +1 Mark",
    rarity: 'heroic',
    icon: 'bow',
    maxLevel: 1,
    category: 'faction',
    factionId: 'sylvan',
    isAscended: true,
    requirements: [{ tree: 'sylvan', points: 10 }],
    comboLabel: '10 Elves',
  },
  {
    id: 'asc_elf_heartwood_snare',
    name: 'Heartwood Snare',
    desc: 'Marked Enemies (On Defeat): Root nearby enemies within 85px (1.2s) and heal nearby Elves 8% Max HP',
    rarity: 'heroic',
    icon: 'leaf',
    maxLevel: 1,
    category: 'faction',
    factionId: 'sylvan',
    isAscended: true,
    requirements: [{ tree: 'sylvan', points: 16 }],
    comboLabel: '16 Elves',
  },
  {
    id: 'asc_spartan_testudo_deflect',
    name: 'Testudo Deflect',
    desc: 'Linked Spartans (4s Cooldown): Block 1 enemy bolt and hurl a bronze javelin (75% Attack Damage) back',
    rarity: 'heroic',
    icon: 'shield',
    maxLevel: 1,
    category: 'faction',
    factionId: 'solar',
    isAscended: true,
    requirements: [{ tree: 'solar', points: 10 }],
    comboLabel: '10 Spartans',
  },
  {
    id: 'asc_spartan_sun_phalanx',
    name: 'Synchronized Thrust',
    desc: 'Linked Spartans (Vs Shattered): Nearby Linked Spartans within 95px unleash a piercing spear thrust (70% Attack Damage, 3s Cooldown)',
    rarity: 'heroic',
    icon: 'sun',
    maxLevel: 1,
    category: 'faction',
    factionId: 'solar',
    isAscended: true,
    requirements: [{ tree: 'solar', points: 16 }],
    comboLabel: '16 Spartans',
  },
  {
    id: 'asc_orc_unstoppable_stampede',
    name: 'Unstoppable Stampede',
    desc: 'Orcs (At 3 Rampage Stacks): Immune to Stun & Slow · Every 3rd Hit: Knockback stomp (55% Attack Damage, 72px)',
    rarity: 'heroic',
    icon: 'axe',
    maxLevel: 1,
    category: 'faction',
    factionId: 'orcs',
    isAscended: true,
    requirements: [{ tree: 'orcs', points: 10 }],
    comboLabel: '10 Orcs',
  },
  {
    id: 'asc_orc_scrap_encore',
    name: 'Scrap-Boom Encore',
    desc: 'Orcs (Defeated at 3 Rampage Stacks): Drop a bouncing Powder Keg (110% Attack Damage AoE + Knockback)',
    rarity: 'heroic',
    icon: 'keg',
    maxLevel: 1,
    category: 'faction',
    factionId: 'orcs',
    isAscended: true,
    requirements: [{ tree: 'orcs', points: 16 }],
    comboLabel: '16 Orcs',
  },
  {
    id: 'asc_wiz_arcane_echo',
    name: 'Arcane Echo',
    desc: 'Spells (On Cast): Trigger a free 50%-power echo 1.2s later and trim 1.5s off your Hero Skill Cooldown',
    rarity: 'heroic',
    icon: 'spark',
    maxLevel: 1,
    category: 'faction',
    factionId: 'pyre',
    isAscended: true,
    requirements: [{ tree: 'pyre', points: 10 }],
    comboLabel: '10 Wizards',
  },
  {
    id: 'asc_wiz_supernova_conflux',
    name: 'Supernova Conflux',
    desc: 'Wizards (3-Charge Detonation): Spread Burn within 110px and refund +1 Mana (4s Cooldown)',
    rarity: 'heroic',
    icon: 'flame',
    maxLevel: 1,
    category: 'faction',
    factionId: 'pyre',
    isAscended: true,
    requirements: [{ tree: 'pyre', points: 16 }],
    comboLabel: '16 Wizards',
  },
  // ===== 8 Mixed / Duo Ascended =====
  {
    id: 'asc_mix_dawnstar_wardens',
    name: 'Dawnstar Wardens',
    desc: 'Ranged Units (On Crit): Grant a 15% Royal Shield to your most injured frontline ally',
    rarity: 'heroic',
    icon: 'target',
    maxLevel: 1,
    category: 'faction',
    factionId: 'crownward',
    secondaryFactionId: 'sylvan',
    isAscended: true,
    requirements: [
      { tree: 'crownward', points: 6 },
      { tree: 'sylvan', points: 6 },
    ],
    comboLabel: '6 Humans + 6 Elves',
  },
  {
    id: 'asc_mix_aegis_phalanx',
    name: 'Aegis Phalanx',
    desc: 'Allied Shields (While Active): Units count as Shield-Wall Linked and reflect 12% melee Thorns',
    rarity: 'heroic',
    icon: 'shield',
    maxLevel: 1,
    category: 'faction',
    factionId: 'crownward',
    secondaryFactionId: 'solar',
    isAscended: true,
    requirements: [
      { tree: 'crownward', points: 6 },
      { tree: 'solar', points: 6 },
    ],
    comboLabel: '6 Humans + 6 Spartans',
  },
  {
    id: 'asc_mix_brimstone_warband',
    name: 'Brimstone Warband',
    desc: 'Orcs & Wizards (On Rampage Hit): Ignite enemies (2.5s Burn), and burning enemy defeats grant Rampage',
    rarity: 'heroic',
    icon: 'flame',
    maxLevel: 1,
    category: 'faction',
    factionId: 'orcs',
    secondaryFactionId: 'pyre',
    isAscended: true,
    requirements: [
      { tree: 'orcs', points: 6 },
      { tree: 'pyre', points: 6 },
    ],
    comboLabel: '6 Orcs + 6 Wizards',
  },
  {
    id: 'asc_mix_sun_piercer',
    name: 'Sun-Piercer Mark',
    desc: "Hunter's Mark (On Crit): Shatter Armor (4s), and Shattered enemies take +30% Crit splash damage",
    rarity: 'heroic',
    icon: 'sun',
    maxLevel: 1,
    category: 'faction',
    factionId: 'sylvan',
    secondaryFactionId: 'solar',
    isAscended: true,
    requirements: [
      { tree: 'sylvan', points: 6 },
      { tree: 'solar', points: 6 },
    ],
    comboLabel: '6 Elves + 6 Spartans',
  },
  {
    id: 'asc_mix_volatile_vanguard',
    name: 'Volatile Vanguard',
    desc: 'Humans (On Shield Break): Launch a mini powder keg (75px AoE Knockback + 0.7s Stun)',
    rarity: 'heroic',
    icon: 'bomb',
    maxLevel: 1,
    category: 'faction',
    factionId: 'crownward',
    secondaryFactionId: 'orcs',
    isAscended: true,
    requirements: [
      { tree: 'crownward', points: 6 },
      { tree: 'orcs', points: 6 },
    ],
    comboLabel: '6 Humans + 6 Orcs',
  },
  {
    id: 'asc_mix_spellblade_swarm',
    name: 'Spellblade Swarm',
    desc: 'Spells (Every 2nd Cast): Drop 2 free copies of your deck Swarm unit at the cast center',
    rarity: 'heroic',
    icon: 'paw',
    maxLevel: 1,
    category: 'role',
    isAscended: true,
    requirements: [
      { tree: 'spells', points: 6 },
      { tree: 'swarm', points: 6 },
    ],
    comboLabel: '6 Spells + 6 Swarm',
  },
  {
    id: 'asc_mix_siege_engineers',
    name: 'Siege Engineers',
    desc: 'Buildings & Ranged: Allied Buildings gain +30% Range and fire a bonus shot when playing Ranged cards (3s Cooldown)',
    rarity: 'heroic',
    icon: 'hammer',
    maxLevel: 1,
    category: 'role',
    isAscended: true,
    requirements: [
      { tree: 'buildings', points: 6 },
      { tree: 'ranged', points: 6 },
    ],
    comboLabel: '6 Buildings + 6 Ranged',
  },
  {
    id: 'asc_mix_titans_bastion',
    name: "Titan's Bastion",
    desc: 'Tanks (Every 4s): Heal nearby allies 6% Max HP and repair Royal Keep 1.5% HP',
    rarity: 'heroic',
    icon: 'heal_gold',
    maxLevel: 1,
    category: 'role',
    isAscended: true,
    requirements: [
      { tree: 'heavy', points: 6 },
      { tree: 'heals', points: 6 },
    ],
    comboLabel: '6 Tanks + 6 Heals',
  },
];

export const ALL_PERK_DEFS: PerkDef[] = [...PERK_DEFS, ...ASCENDED_PERK_DEFS];

const ALL_PERK_BY_ID = new Map<string, PerkDef>(
  ALL_PERK_DEFS.map((p) => [p.id, p])
);

export function getPerkDefById(id: string): PerkDef | undefined {
  return ALL_PERK_BY_ID.get(id);
}

export function computeTreePoints(
  ownedPerks: ReadonlyMap<string, number> | Record<string, number>
): Record<AscendedTreeId, number> {
  const totals: Record<AscendedTreeId, number> = {
    crownward: 0,
    sylvan: 0,
    solar: 0,
    orcs: 0,
    pyre: 0,
    spells: 0,
    swarm: 0,
    buildings: 0,
    ranged: 0,
    heavy: 0,
    heals: 0,
  };
  const entries: Iterable<[string, number]> =
    ownedPerks instanceof Map ? ownedPerks.entries() : Object.entries(ownedPerks);
  for (const [id, lv] of entries) {
    if (typeof lv !== 'number' || !Number.isFinite(lv) || lv <= 0) continue;
    const tags = PERK_TREE_TAGS[id];
    if (!tags) continue;
    const pts = Math.floor(lv);
    for (const tag of tags) {
      totals[tag] += pts;
    }
  }
  return totals;
}

export const OVERFLOW_GRANT_PERKS: PerkDef[] = [
  {
    id: 'treasury_grant_coins',
    name: 'Royal War Chest',
    desc: 'Instant Grant: Bonus Coins & Keep Heal',
    rarity: 'common',
    icon: 'coins',
    maxLevel: 1,
    category: 'universal',
    isRepeatableFallback: true,
  },
  {
    id: 'treasury_grant_gems',
    name: 'Crown Gem Cache',
    desc: 'Instant Grant: Bonus Gems & Coins',
    rarity: 'rare',
    icon: 'gems',
    maxLevel: 1,
    category: 'universal',
    isRepeatableFallback: true,
  },
  {
    id: 'treasury_grant_masonry',
    name: 'Citadel Supply Convoy',
    desc: 'Instant Grant: Wood, Stone & Keep Repair',
    rarity: 'uncommon',
    icon: 'keep',
    maxLevel: 1,
    category: 'universal',
    isRepeatableFallback: true,
  },
];

export function getOverflowGrantReward(
  perkId: string,
  waveNumber: number,
  rarity: PerkRarity
): { coins: number; wood: number; stone: number; gems: number; healPct: number; desc: string } {
  const waveScale = 1 + Math.max(0, waveNumber) * 0.03;
  const rarityMult =
    rarity === 'heroic' ? 1.8 : rarity === 'epic' ? 1.5 : rarity === 'rare' ? 1.25 : rarity === 'uncommon' ? 1.1 : 1;
  const mult = waveScale * rarityMult;

  if (perkId === 'treasury_grant_gems') {
    const gems = Math.max(1, Math.round(1.2 * rarityMult + waveNumber / 50));
    const coins = Math.round(28 * mult);
    return {
      coins,
      wood: 0,
      stone: 0,
      gems,
      healPct: 10,
      desc: `Royal Treasury (Instant): +${gems} Gem${gems > 1 ? 's' : ''}, +${coins} Coins & Heal 10% Keep HP`,
    };
  }
  if (perkId === 'treasury_grant_masonry') {
    const wood = Math.round(18 * mult);
    const stone = Math.round(16 * mult);
    return {
      coins: 0,
      wood,
      stone,
      gems: 0,
      healPct: 28,
      desc: `Royal Treasury (Instant): +${wood} Wood, +${stone} Stone & Heal 28% Keep HP`,
    };
  }
  const coins = Math.round(52 * mult);
  return {
    coins,
    wood: 0,
    stone: 0,
    gems: 0,
    healPct: 15,
    desc: `Royal Treasury (Instant): +${coins} Coins & Heal 15% Keep HP`,
  };
}

export interface FactionDef {
  id: FactionId;
  name: string;
  icon: GameIconId;
  complexity: number; // 1..5
  accentColor: string;
  textColor: string;
  traitName: string;
  traitIcon: GameIconId;
  tier2Desc: string;
  tier4Desc: string;
  tier6Desc: string;
  unlockHint: string;
  comingSoon: boolean;
}

export const FACTION_DEFS: Record<FactionId, FactionDef> = {
  crownward: {
    id: 'crownward',
    name: 'Humans',
    icon: 'crown',
    complexity: 1,
    accentColor: '#4aa8ff',
    textColor: '#6ec0ff',
    traitName: 'Royal Shield',
    traitIcon: 'shield',
    tier2Desc: 'Humans (On Spawn): Gain an 8% Max HP Royal Shield',
    tier4Desc: 'Humans (On Spawn): 20% Royal Shield (Non-Humans: 10%) · Out of Combat (3s): Regenerate 3% Shield/s',
    tier6Desc: 'Humans (On Spawn): 32% Royal Shield (Non-Humans: 16%) · On Shield Break: Heal nearby allies 8% Max HP',
    unlockHint: 'Starter Faction',
    comingSoon: false,
  },
  sylvan: {
    id: 'sylvan',
    name: 'Elves',
    icon: 'leaf',
    complexity: 3,
    accentColor: '#34d399',
    textColor: '#4ee5ad',
    traitName: "Hunter's Mark",
    traitIcon: 'target',
    tier2Desc: "Elves (Every 3rd Hit): Trigger Hunter's Mark for a guaranteed 145% Crit",
    tier4Desc: "Elves (Every 3rd Hit): 210% Crit · Non-Elves apply Marks & trigger 155% Crit",
    tier6Desc: "Elves (Every 3rd Hit): 280% Crit + Crit-Defeat bounce · Non-Elves trigger 190% Crit",
    unlockHint: 'Reach Wave 20 on Elven Greatwood',
    comingSoon: false,
  },
  solar: {
    id: 'solar',
    name: 'Spartans',
    icon: 'sun',
    complexity: 4,
    accentColor: '#f5b942',
    textColor: '#ffd066',
    traitName: 'Shield Wall',
    traitIcon: 'shield',
    tier2Desc: 'Spartans (Within 95px): Link Shield Wall for +10% Armor and Attack Damage',
    tier4Desc: 'Spartans (Within 95px): +24% Armor & Attack Damage (Linked Non-Spartans: +12%)',
    tier6Desc: 'Spartans (Within 95px): +38% Armor & Attack Damage (Linked Non-Spartans: +19%) · Every 4th Hit: Piercing thrust',
    unlockHint: 'Reach Wave 20 on Spartan Sun-Gorge',
    comingSoon: false,
  },
  orcs: {
    id: 'orcs',
    name: 'Orcs',
    icon: 'axe',
    complexity: 2,
    accentColor: '#c8523b',
    textColor: '#e6765f',
    traitName: 'Rampage',
    traitIcon: 'flame',
    tier2Desc: 'Orcs (On Defeat): Nearby Orcs gain +10% Move & Attack Speed and +4% Attack Damage per Rampage stack (4.5s, max 3)',
    tier4Desc: 'Orcs (On Defeat): Orcs gain +22% Speed & +10% Damage per stack · Nearby Non-Orcs gain +11% Speed & +5% Damage per stack',
    tier6Desc: 'Orcs (On Defeat): +34% Speed & +16% Damage per stack (Non-Orcs: +17% & +8%) · At 3 Stacks: Orcs cleave 56px',
    unlockHint: 'Reach Wave 20 on Orc War-Marsh',
    comingSoon: false,
  },
  pyre: {
    id: 'pyre',
    name: 'Wizards',
    icon: 'flame',
    complexity: 5,
    accentColor: '#b388ff',
    textColor: '#c8a6ff',
    traitName: 'Spellfire',
    traitIcon: 'spark',
    tier2Desc: 'Spells (On Cast): Grant +1 Ember Charge to Wizards and refund 0.4 Mana',
    tier4Desc: 'Spells (On Cast): Refund 1.0 Mana · Ember Patches · Non-Wizards gain +12% Damage & Ignite (3s) for 4s',
    tier6Desc: 'Spells: Refund 1.2 Mana & Ignite Blast/-1 Discount · Non-Wizards gain +22% Damage & Ignite (3s) for 5s',
    unlockHint: 'Reach Wave 20 on Wizard Ember-Spire',
    comingSoon: false,
  },
};

export interface FactionMasteryDef {
  factionId: FactionId;
  hallName: string;
  maxLevel: 5;
  passiveName: string;
  passiveSummary: string;
  upgradeCosts: Resources[]; // index 0 = Lv.1->2 .. index 3 = Lv.4->5
  levelDescriptions: [string, string, string, string, string];
}

const FACTION_MASTERY_UPGRADE_COSTS: Resources[] = [
  { coins: 90, wood: 45, stone: 45, gems: 1 },
  { coins: 180, wood: 90, stone: 90, gems: 3 },
  { coins: 340, wood: 165, stone: 165, gems: 6 },
  { coins: 600, wood: 280, stone: 280, gems: 12 },
];

export const PRESTIGE_HALL_CARDS: Record<FactionId, CardId> = PRESTIGE_CARD_BY_FACTION;

export const FACTION_MASTERY_DEFS: Record<FactionId, FactionMasteryDef> = {
  crownward: {
    factionId: 'crownward',
    hallName: 'Human Royal Hall',
    maxLevel: 5,
    passiveName: 'Bulwark Oath',
    passiveSummary: '+15% Royal Shield capacity when fielding >= 2 Human cards.',
    upgradeCosts: FACTION_MASTERY_UPGRADE_COSTS.map((c) => ({ ...c })),
    levelDescriptions: [
      'Lv 1: Base Faction Hall. Houses Human cards and Ascended traditions.',
      'Lv 2: Guild Training — -15% Coin cost on all Human card upgrades.',
      'Lv 3: Signature Passive (>= 2 Human cards in deck) — +15% Royal Shield capacity.',
      'Lv 4: Unlocks Royal Arbalest (4 Mana) + +15% bonus roll chance for Human Ascended Decrees.',
      'Lv 5: Grand Banner — Counts as +1 permanent Synergy Emblem when fielding >= 3 Human cards.',
    ],
  },
  sylvan: {
    factionId: 'sylvan',
    hallName: 'Elven Grove Hall',
    maxLevel: 5,
    passiveName: 'Twin-Quiver Mark',
    passiveSummary: "First Elf hit on an unmarked enemy applies 2 Hunter's Marks (first Crit on 2nd hit) when fielding >= 2 Elf cards.",
    upgradeCosts: FACTION_MASTERY_UPGRADE_COSTS.map((c) => ({ ...c })),
    levelDescriptions: [
      'Lv 1: Base Faction Hall. Houses Elf cards and Ascended traditions.',
      'Lv 2: Guild Training — -15% Coin cost on all Elf card upgrades.',
      "Lv 3: Signature Passive (>= 2 Elf cards in deck) — First Elf hit on an unmarked enemy applies 2 Hunter's Marks (first Crit on 2nd hit).",
      'Lv 4: Unlocks Dark Elf Ranger (4 Mana) + +15% bonus roll chance for Elf Ascended Decrees.',
      'Lv 5: Grand Banner — Counts as +1 permanent Synergy Emblem when fielding >= 3 Elf cards.',
    ],
  },
  solar: {
    factionId: 'solar',
    hallName: 'Spartan Sun-Hall',
    maxLevel: 5,
    passiveName: 'Extended Phalanx',
    passiveSummary: 'Shield Wall link radius increases from 95px to 115px when fielding >= 2 Spartan cards.',
    upgradeCosts: FACTION_MASTERY_UPGRADE_COSTS.map((c) => ({ ...c })),
    levelDescriptions: [
      'Lv 1: Base Faction Hall. Houses Spartan cards and Ascended traditions.',
      'Lv 2: Guild Training — -15% Coin cost on all Spartan card upgrades.',
      'Lv 3: Signature Passive (>= 2 Spartan cards in deck) — Shield Wall link radius increases from 95px to 115px.',
      'Lv 4: Unlocks Sun-Herald Oracle (4 Mana) + +15% bonus roll chance for Spartan Ascended Decrees.',
      'Lv 5: Grand Banner — Counts as +1 permanent Synergy Emblem when fielding >= 3 Spartan cards.',
    ],
  },
  orcs: {
    factionId: 'orcs',
    hallName: 'Orcish War-Hall',
    maxLevel: 5,
    passiveName: 'Relentless Frenzy',
    passiveSummary: 'Rampage duration increases by +1.0s (4.5s -> 5.5s) when fielding >= 2 Orc cards.',
    upgradeCosts: FACTION_MASTERY_UPGRADE_COSTS.map((c) => ({ ...c })),
    levelDescriptions: [
      'Lv 1: Base Faction Hall. Houses Orc cards and Ascended traditions.',
      'Lv 2: Guild Training — -15% Coin cost on all Orc card upgrades.',
      'Lv 3: Signature Passive (>= 2 Orc cards in deck) — Rampage duration increases by +1.0s (4.5s → 5.5s).',
      'Lv 4: Unlocks Keg Bombardier (4 Mana) + +15% bonus roll chance for Orc Ascended Decrees.',
      'Lv 5: Grand Banner — Counts as +1 permanent Synergy Emblem when fielding >= 3 Orc cards.',
    ],
  },
  pyre: {
    factionId: 'pyre',
    hallName: 'Wizard Arcane Hall',
    maxLevel: 5,
    passiveName: 'Primed Conduit',
    passiveSummary: 'Wizards spawn with 2 Ember Charges instead of 1 when fielding >= 2 Wizard cards.',
    upgradeCosts: FACTION_MASTERY_UPGRADE_COSTS.map((c) => ({ ...c })),
    levelDescriptions: [
      'Lv 1: Base Faction Hall. Houses Wizard cards and Ascended traditions.',
      'Lv 2: Guild Training — -15% Coin cost on all Wizard card upgrades.',
      'Lv 3: Signature Passive (>= 2 Wizard cards in deck) — Wizards spawn with 2 Ember Charges instead of 1.',
      'Lv 4: Unlocks Void Arcanist (4 Mana) + +15% bonus roll chance for Wizard Ascended Decrees.',
      'Lv 5: Grand Banner — Counts as +1 permanent Synergy Emblem when fielding >= 3 Wizard cards.',
    ],
  },
};

export interface RelicDef {
  id: string;
  name: string;
  worldId: ExpeditionId | 'any';
  rarity: PerkRarity; // 'uncommon' | 'rare' | 'epic' | 'heroic'
  icon: GameIconId;
  maxLevel: 3;
  upgradeCosts: [Resources, Resources]; // Lv.1->2, Lv.2->3
  levelDescs: [string, string, string];
  unlockHint: string;
}

export const RELIC_DEFS: RelicDef[] = [
  // Elven Greatwood (3)
  {
    id: 'relic_dewdrop_vial',
    name: 'Dewdrop Vial',
    worldId: 'elven_greatwood',
    rarity: 'uncommon',
    icon: 'heal_green',
    maxLevel: 3,
    upgradeCosts: [
      { coins: 120, wood: 55, stone: 55, gems: 2 },
      { coins: 260, wood: 120, stone: 120, gems: 5 },
    ],
    levelDescs: [
      'Allies regenerate 1.2% Max HP/s.',
      'Allies regenerate 2.0% Max HP/s.',
      'Allies regenerate 3.0% Max HP/s.',
    ],
    unlockHint: 'Boss War Chest drop in Elven Greatwood (Wave 30+; higher odds at Wave 50+)',
  },
  {
    id: 'relic_oak_heartwood',
    name: 'Oak Heartwood',
    worldId: 'elven_greatwood',
    rarity: 'rare',
    icon: 'leaf',
    maxLevel: 3,
    upgradeCosts: [
      { coins: 165, wood: 75, stone: 75, gems: 3 },
      { coins: 350, wood: 160, stone: 160, gems: 7 },
    ],
    levelDescs: [
      'Royal Keep gains +12% Max HP and regenerates 0.5% Max HP/s.',
      'Royal Keep gains +20% Max HP and regenerates 0.9% Max HP/s.',
      'Royal Keep gains +30% Max HP and regenerates 1.4% Max HP/s.',
    ],
    unlockHint: 'Boss War Chest drop in Elven Greatwood (Wave 30+; higher odds at Wave 50+)',
  },
  {
    id: 'relic_starleaf_quiver',
    name: 'Starleaf Quiver',
    worldId: 'elven_greatwood',
    rarity: 'epic',
    icon: 'bow',
    maxLevel: 3,
    upgradeCosts: [
      { coins: 220, wood: 100, stone: 100, gems: 5 },
      { coins: 460, wood: 210, stone: 210, gems: 10 },
    ],
    levelDescs: [
      'Ranged allies gain +10% Attack Speed & +8% Attack Range.',
      'Ranged allies gain +18% Attack Speed & +14% Attack Range.',
      'Ranged allies gain +28% Attack Speed & +22% Attack Range.',
    ],
    unlockHint: 'Boss War Chest drop in Elven Greatwood (Wave 30+; higher odds at Wave 50+)',
  },
  // Spartan Sun-Gorge (3)
  {
    id: 'relic_sunforged_horn',
    name: 'Sunforged Horn',
    worldId: 'spartan_sun_gorge',
    rarity: 'uncommon',
    icon: 'flag',
    maxLevel: 3,
    upgradeCosts: [
      { coins: 120, wood: 55, stone: 55, gems: 2 },
      { coins: 260, wood: 120, stone: 120, gems: 5 },
    ],
    levelDescs: [
      'Gain +0.8 Bonus Starting Mana each wave and +12% Move Speed for the first 5s.',
      'Gain +1.4 Bonus Starting Mana each wave and +20% Move Speed for the first 5s.',
      'Gain +2.0 Bonus Starting Mana each wave and +30% Move Speed for the first 5s.',
    ],
    unlockHint: 'Boss War Chest drop in Spartan Sun-Gorge (Wave 30+; higher odds at Wave 50+)',
  },
  {
    id: 'relic_bronze_aegis',
    name: 'Bronze Aegis',
    worldId: 'spartan_sun_gorge',
    rarity: 'rare',
    icon: 'shield',
    maxLevel: 3,
    upgradeCosts: [
      { coins: 165, wood: 75, stone: 75, gems: 3 },
      { coins: 350, wood: 160, stone: 160, gems: 7 },
    ],
    levelDescs: [
      'Melee allies gain +8% Armor (0.65 cap) and +10% Max HP.',
      'Melee allies gain +14% Armor (0.65 cap) and +16% Max HP.',
      'Melee allies gain +20% Armor (0.65 cap) and +24% Max HP.',
    ],
    unlockHint: 'Boss War Chest drop in Spartan Sun-Gorge (Wave 30+; higher odds at Wave 50+)',
  },
  {
    id: 'relic_solar_lens',
    name: 'Solar Lens',
    worldId: 'spartan_sun_gorge',
    rarity: 'epic',
    icon: 'sun',
    maxLevel: 3,
    upgradeCosts: [
      { coins: 220, wood: 100, stone: 100, gems: 5 },
      { coins: 460, wood: 210, stone: 210, gems: 10 },
    ],
    levelDescs: [
      'Spells & Hero Skills deal +14% Damage and Shatter Armor (2.5s).',
      'Spells & Hero Skills deal +24% Damage and Shatter Armor (2.5s).',
      'Spells & Hero Skills deal +36% Damage and Shatter Armor (2.5s).',
    ],
    unlockHint: 'Boss War Chest drop in Spartan Sun-Gorge (Wave 30+; higher odds at Wave 50+)',
  },
  // Orc War-Marsh (3)
  {
    id: 'relic_marsh_powderhorn',
    name: 'Marsh Powderhorn',
    worldId: 'orc_war_marsh',
    rarity: 'uncommon',
    icon: 'keg',
    maxLevel: 3,
    upgradeCosts: [
      { coins: 120, wood: 55, stone: 55, gems: 2 },
      { coins: 260, wood: 120, stone: 120, gems: 5 },
    ],
    levelDescs: [
      'Enemy Gates & Guard Towers take +15% Siege Damage.',
      'Enemy Gates & Guard Towers take +25% Siege Damage.',
      'Enemy Gates & Guard Towers take +38% Siege Damage.',
    ],
    unlockHint: 'Boss War Chest drop in Orc War-Marsh (Wave 30+; higher odds at Wave 50+)',
  },
  {
    id: 'relic_iron_war_drum',
    name: 'Iron War Drum',
    worldId: 'orc_war_marsh',
    rarity: 'rare',
    icon: 'feast',
    maxLevel: 3,
    upgradeCosts: [
      { coins: 165, wood: 75, stone: 75, gems: 3 },
      { coins: 350, wood: 160, stone: 160, gems: 7 },
    ],
    levelDescs: [
      'Every Boss/Miniboss or 8th enemy KO grants allies +18% Haste (3.5s).',
      'Every Boss/Miniboss or 8th enemy KO grants allies +28% Haste (3.5s).',
      'Every Boss/Miniboss or 8th enemy KO grants allies +40% Haste (3.5s).',
    ],
    unlockHint: 'Boss War Chest drop in Orc War-Marsh (Wave 30+; higher odds at Wave 50+)',
  },
  {
    id: 'relic_goblin_satchel',
    name: 'Goblin Satchel',
    worldId: 'orc_war_marsh',
    rarity: 'epic',
    icon: 'chest',
    maxLevel: 3,
    upgradeCosts: [
      { coins: 220, wood: 100, stone: 100, gems: 5 },
      { coins: 460, wood: 210, stone: 210, gems: 10 },
    ],
    levelDescs: [
      'Wave & Siege Plunder yields +12% bonus Coins, Wood & Stone.',
      'Wave & Siege Plunder yields +22% bonus Coins, Wood & Stone.',
      'Wave & Siege Plunder yields +35% bonus Coins, Wood & Stone.',
    ],
    unlockHint: 'Boss War Chest drop in Orc War-Marsh (Wave 30+; higher odds at Wave 50+)',
  },
  // Wizard Ember-Spire (3)
  {
    id: 'relic_ember_hourglass',
    name: 'Ember Hourglass',
    worldId: 'wizard_ember_spire',
    rarity: 'uncommon',
    icon: 'hourglass',
    maxLevel: 3,
    upgradeCosts: [
      { coins: 120, wood: 55, stone: 55, gems: 2 },
      { coins: 260, wood: 120, stone: 120, gems: 5 },
    ],
    levelDescs: [
      'Hero Active Skill cooldown -12%; Spell casts trim 0.5s off cooldown.',
      'Hero Active Skill cooldown -20%; Spell casts trim 0.8s off cooldown.',
      'Hero Active Skill cooldown -28%; Spell casts trim 1.2s off cooldown.',
    ],
    unlockHint: 'Boss War Chest drop in Wizard Ember-Spire (Wave 30+; higher odds at Wave 50+)',
  },
  {
    id: 'relic_arcane_conduit',
    name: 'Arcane Conduit',
    worldId: 'wizard_ember_spire',
    rarity: 'rare',
    icon: 'spark',
    maxLevel: 3,
    upgradeCosts: [
      { coins: 165, wood: 75, stone: 75, gems: 3 },
      { coins: 350, wood: 160, stone: 160, gems: 7 },
    ],
    levelDescs: [
      'Mana regenerates +10% faster.',
      'Mana regenerates +18% faster.',
      'Mana regenerates +28% faster.',
    ],
    unlockHint: 'Boss War Chest drop in Wizard Ember-Spire (Wave 30+; higher odds at Wave 50+)',
  },
  {
    id: 'relic_phoenix_feather',
    name: 'Phoenix Feather',
    worldId: 'wizard_ember_spire',
    rarity: 'heroic',
    icon: 'phoenix',
    maxLevel: 3,
    upgradeCosts: [
      { coins: 300, wood: 140, stone: 140, gems: 8 },
      { coins: 620, wood: 280, stone: 280, gems: 16 },
    ],
    levelDescs: [
      'Once per run, prevents Royal Keep KO — revives Keep to 25% Max HP with an AoE stun shockwave (2.5s).',
      'Once per run, prevents Royal Keep KO — revives Keep to 38% Max HP with an AoE stun shockwave (2.5s).',
      'Once per run, prevents Royal Keep KO — revives Keep to 50% Max HP with an AoE stun shockwave (2.5s).',
    ],
    unlockHint: 'Boss War Chest drop in Wizard Ember-Spire (Wave 30+; higher odds at Wave 50+)',
  },
  // Universal (1)
  {
    id: 'relic_crown_of_dawn',
    name: 'Crown of Dawn',
    worldId: 'any',
    rarity: 'epic',
    icon: 'dawn_cross',
    maxLevel: 3,
    upgradeCosts: [
      { coins: 220, wood: 100, stone: 100, gems: 5 },
      { coins: 460, wood: 210, stone: 210, gems: 10 },
    ],
    levelDescs: [
      'Allies gain +8% Royal Shield strength and +8% Healing received.',
      'Allies gain +14% Royal Shield strength and +14% Healing received.',
      'Allies gain +22% Royal Shield strength and +22% Healing received.',
    ],
    unlockHint: 'Boss War Chest drop in any World (Wave 30+; higher odds at Wave 50+)',
  },
];

const RELIC_BY_ID = new Map<string, RelicDef>(RELIC_DEFS.map((r) => [r.id, r]));

export function getRelicDefById(id: string): RelicDef | undefined {
  return RELIC_BY_ID.get(id);
}

export function getRelicDropChance(
  waveNumber: number,
  activeCurseCount = 0,
  includeActBonus = false
): number {
  const w = Math.floor(waveNumber);
  let base = 0;
  if (w < 30) base = 0;
  else if (w < 40) base = 0.03;
  else if (w < 50) base = 0.05;
  else if (w < 60) base = 0.14;
  else if (w < 70) base = 0.2;
  else if (w < 80) base = 0.28;
  else if (w < 90) base = 0.36;
  else if (w < 100) base = 0.44;
  else base = 0.52;

  if (activeCurseCount <= 0 && !includeActBonus) {
    return base;
  }
  const actBonus = includeActBonus ? getWaveActInfo(w).actRelicBonus : 0;
  const curseBonus = Math.max(0, Math.floor(activeCurseCount)) * CURSE_RELIC_BONUS_PER_STACK;
  return Math.min(MAX_RELIC_DROP_CHANCE, base + actBonus + curseBonus);
}

export function getRelicsForWorld(worldId: ExpeditionId): RelicDef[] {
  return RELIC_DEFS.filter((r) => r.worldId === worldId || r.worldId === 'any');
}

export interface CommanderDef {
  id: CommanderId;
  factionId: FactionId;
  name: string;
  subfactionName: string;
  icon: GameIconId;
  portraitSpriteKey?: string;
  readySpriteKey?: SpriteKey;
  keepAttack?: CommanderKeepAttackDef;
  accentColor: string;
  passiveName: string;
  passiveDesc: string;
  activeName: string;
  activeShortLabel: string;
  activeDesc: string;
  activeCooldown: number;
  unlockHint: string;
  implemented: boolean;
}

export const COMMANDER_DEFS: Record<CommanderId, CommanderDef> = {
  monarch: {
    id: 'monarch',
    factionId: 'crownward',
    name: 'King / Queen',
    subfactionName: 'Royal Vanguard',
    icon: 'crown',
    portraitSpriteKey: 'cmd_monarch',
    accentColor: '#4aa8ff',
    passiveName: 'Royal Presence',
    passiveDesc: 'Mana (All Waves): +10% Mana Regen Speed',
    activeName: 'Royal Kit Skill',
    activeShortLabel: 'Volley',
    activeDesc: 'Forge Weapon (On Cast): Fire your equipped Royal Forge weapon skill at the densest enemies',
    activeCooldown: 11.0,
    unlockHint: 'Starter Commander',
    implemented: true,
  },
  aurelia: {
    id: 'aurelia',
    factionId: 'crownward',
    name: 'Paladin Aurelia',
    subfactionName: 'Order of the Dawn',
    icon: 'dawn_cross',
    portraitSpriteKey: 'cmd_aurelia',
    readySpriteKey: 'cmd_aurelia_ready',
    keepAttack: {
      name: 'Radiant Bolt',
      damage: 27,
      cooldown: 0.58,
      projectileStyle: 'sunbolt',
      damageType: 'arcane',
      sfx: 'arcane',
    },
    accentColor: '#ffd54f',
    passiveName: 'Dawnbreak Fervor',
    passiveDesc: 'Allied Shields (On Break): Nearby allies gain +25% Attack Speed for 3s',
    activeName: 'Consecrated Banner',
    activeShortLabel: 'Banner',
    activeDesc: 'Consecrated Banner (On Cast): Drop a 6s banner healing +8% Max HP and granting +10% Shield per pulse',
    activeCooldown: 11.0,
    unlockHint: 'Reach Wave 20 on any Battlefront',
    implemented: true,
  },
  lyra: {
    id: 'lyra',
    factionId: 'sylvan',
    name: 'Warden Lyra',
    subfactionName: 'Starleaf Wardens',
    icon: 'bow',
    portraitSpriteKey: 'cmd_lyra',
    readySpriteKey: 'cmd_lyra_ready',
    keepAttack: {
      name: 'Starleaf Longbow',
      damage: 24,
      cooldown: 0.52,
      projectileStyle: 'emerald_arrow',
      damageType: 'pierce',
      sfx: 'bow',
    },
    accentColor: '#34d399',
    passiveName: 'Canopy Sight',
    passiveDesc: 'Ranged Units: +18% Attack Range to snipe across the river',
    activeName: 'Starfall Volley',
    activeShortLabel: 'Starfall',
    activeDesc: "Starfall Volley (On Cast): Rain emerald arrows that apply Hunter's Marks to enemies",
    activeCooldown: 9.0,
    unlockHint: 'Reach Wave 20 on Elven Greatwood (Unlocks Elves)',
    implemented: true,
  },
  oakheart: {
    id: 'oakheart',
    factionId: 'sylvan',
    name: 'Elder Oakheart',
    subfactionName: 'Heartwood Grove',
    icon: 'leaf',
    portraitSpriteKey: 'cmd_oakheart',
    readySpriteKey: 'cmd_oakheart_ready',
    keepAttack: {
      name: 'Thornwood Bolt',
      damage: 26,
      cooldown: 0.60,
      projectileStyle: 'emerald_arrow',
      damageType: 'pierce',
      sfx: 'bow',
      slowFactor: 0.25,
      slowDuration: 1.8,
    },
    accentColor: '#76c442',
    passiveName: 'Living Roots',
    passiveDesc: 'Busiest Lane (Every 12s): Summon a free Sapling Tank',
    activeName: 'Living Canopy',
    activeShortLabel: 'Canopy',
    activeDesc: 'Allied Units (On Cast): Heal allies in a lane and grant a protective Royal Shield',
    activeCooldown: 12.0,
    unlockHint: 'Trigger 400 Crits or reach Elven Greatwood Wave 30',
    implemented: true,
  },
  leos: {
    id: 'leos',
    factionId: 'solar',
    name: 'Strategos Leos',
    subfactionName: 'Sun-Guard',
    icon: 'shield',
    portraitSpriteKey: 'cmd_leos',
    readySpriteKey: 'cmd_leos_ready',
    keepAttack: {
      name: 'Bronze Javelin',
      damage: 28,
      cooldown: 0.62,
      projectileStyle: 'sunbolt',
      damageType: 'pierce',
      sfx: 'javelin',
      knockbackY: -95,
    },
    accentColor: '#f5b942',
    passiveName: 'Unbroken Line',
    passiveDesc: 'Linked Spartans: +15% Attack Speed, 30% Damage Shared, and Knockback Resistance',
    activeName: 'Shield Wall Charge',
    activeShortLabel: 'Shield',
    activeDesc: 'Allied Units (On Cast): Lock golden shields on allies for 3.5s and surge forward',
    activeCooldown: 11.5,
    unlockHint: 'Reach Wave 20 on Spartan Sun-Gorge (Unlocks Spartans)',
    implemented: true,
  },
  solon: {
    id: 'solon',
    factionId: 'solar',
    name: 'Arch-Smith Solon',
    subfactionName: 'Sunforge Artificers',
    icon: 'gear',
    portraitSpriteKey: 'cmd_solon',
    readySpriteKey: 'cmd_solon_ready',
    keepAttack: {
      name: 'Sunforge Bolt',
      damage: 29,
      cooldown: 0.64,
      projectileStyle: 'sunbolt',
      damageType: 'fire',
      sfx: 'arcane',
      appliesShatter: true,
    },
    accentColor: '#ffca63',
    passiveName: 'Shattering Bronze',
    passiveDesc: 'Siege & Keep Shots: +25% Enemy Gate Damage and Shatter Armor (+20% Damage Taken, 4s)',
    activeName: 'Solar Mirror Beam',
    activeShortLabel: 'Beam',
    activeDesc: 'Solar Mirror Beam (On Cast): Sweep a golden sunbeam down the busiest lane',
    activeCooldown: 10.5,
    unlockHint: 'Cast 150 Spells or reach Spartan Sun-Gorge Wave 30',
    implemented: true,
  },
  grimgut: {
    id: 'grimgut',
    factionId: 'orcs',
    name: 'Warboss Grimgut',
    subfactionName: 'Ironjaw Warband',
    icon: 'axe',
    portraitSpriteKey: 'cmd_grimgut',
    readySpriteKey: 'cmd_grimgut_ready',
    keepAttack: {
      name: 'Ironjaw Throwing Axe',
      damage: 34,
      cooldown: 0.74,
      projectileStyle: 'axe',
      damageType: 'slash',
      sfx: 'heavy_slash',
      splashRadius: 36,
      knockbackY: -105,
      knockbackForce: 105,
    },
    accentColor: '#c8523b',
    passiveName: 'Brutal Cleave',
    passiveDesc: 'Brutes & Champions: +20% Splash Radius and Knockback',
    activeName: 'Battle Horn',
    activeShortLabel: 'Horn',
    activeDesc: 'All Your Units (On Cast): Gain +30% Move Speed and Attack Speed for 5s',
    activeCooldown: 11.0,
    unlockHint: 'Reach Wave 20 on Orc War-Marsh (Unlocks Orcs)',
    implemented: true,
  },
  tinkerspark: {
    id: 'tinkerspark',
    factionId: 'orcs',
    name: 'Chief Tinkerspark',
    subfactionName: 'Boom-Scrap Mob',
    icon: 'bomb',
    portraitSpriteKey: 'cmd_tinkerspark',
    readySpriteKey: 'cmd_tinkerspark_ready',
    keepAttack: {
      name: 'Scrap Shot',
      damage: 28,
      cooldown: 0.66,
      projectileStyle: 'boulder',
      damageType: 'explosive',
      sfx: 'boulder',
      splashRadius: 45,
    },
    accentColor: '#f27830',
    passiveName: 'Scrap Discount',
    passiveDesc: 'Every 4th Card: Costs -1 Mana (minimum 1) · Defeated Goblins & Sappers: Stun nearby enemies 1.4s',
    activeName: 'Keg Barrage',
    activeShortLabel: 'Kegs',
    activeDesc: 'Powder Kegs (On Cast): Lob 3 bouncing powder kegs onto the densest enemy pack',
    activeCooldown: 9.5,
    unlockHint: 'Break 25 Enemy Gates or reach Orc War-Marsh Wave 30',
    implemented: true,
  },
  ignis: {
    id: 'ignis',
    factionId: 'pyre',
    name: 'Archmage Ignis',
    subfactionName: 'Pyromancy',
    icon: 'flame',
    portraitSpriteKey: 'cmd_ignis',
    readySpriteKey: 'cmd_ignis_ready',
    keepAttack: {
      name: 'Pyre Firebolt',
      damage: 27,
      cooldown: 0.60,
      projectileStyle: 'ember_bolt',
      damageType: 'fire',
      sfx: 'fire',
      burnDpsPct: 0.20,
      burnDuration: 2.0,
    },
    accentColor: '#b388ff',
    passiveName: 'Searing Sigils',
    passiveDesc: 'Spells: +20% Spell Damage and briefly ignite hit enemies',
    activeName: 'Meteor Shower',
    activeShortLabel: 'Meteors',
    activeDesc: 'Meteor Shower (On Cast): Drop 3 giant meteors onto the densest enemy cluster',
    activeCooldown: 10.0,
    unlockHint: 'Reach Wave 20 on Wizard Ember-Spire (Unlocks Wizards)',
    implemented: true,
  },
  vex: {
    id: 'vex',
    factionId: 'pyre',
    name: 'Chronomancer Vex',
    subfactionName: 'Temporal Conduit',
    icon: 'hourglass',
    portraitSpriteKey: 'cmd_vex',
    readySpriteKey: 'cmd_vex_ready',
    keepAttack: {
      name: 'Chrono Bolt',
      damage: 25,
      cooldown: 0.58,
      projectileStyle: 'arcane_bolt',
      damageType: 'arcane',
      sfx: 'arcane',
      slowFactor: 0.35,
      slowDuration: 2.0,
    },
    accentColor: '#ffb74d',
    passiveName: 'Borrowed Seconds',
    passiveDesc: 'Spells (On Cast, 6s Cooldown): Discount your rightmost hand card by -1 Mana',
    activeName: 'Time Warp',
    activeShortLabel: 'Warp',
    activeDesc: 'Time Warp (On Cast): Freeze enemies and enemy bolts for 3s while Mana charges at 2× speed',
    activeCooldown: 14.0,
    unlockHint: 'Cast 150 Spells or reach Wizard Ember-Spire Wave 30',
    implemented: true,
  },
};

export interface AffectedDeckCardsResult {
  isGlobal: boolean;
  matchedCardIds: CardId[];
  totalDeckSize: number;
  commanderMatched?: boolean;
}

const DAMAGING_SKILL_COMMANDER_SET = new Set<CommanderId>([
  'monarch',
  'lyra',
  'solon',
  'tinkerspark',
  'ignis',
  'vex',
]);

const GLOBAL_PERK_IDS = new Set<string>([
  'mana_spring',
  'keep_masonry',
  'bountiful_tithe',
  'frenzy_surge',
  'treasury_grant_coins',
  'treasury_grant_gems',
  'treasury_grant_masonry',
  'grant_mana_drop',
  'grant_supply_cache',
  'grant_war_funds',
]);

export function getAffectedDeckCardsForPerk(
  perkId: string,
  deck: readonly CardId[],
  activeCommander?: CommanderId
): AffectedDeckCardsResult {
  const totalDeckSize = deck.length;
  if (GLOBAL_PERK_IDS.has(perkId)) {
    return { isGlobal: true, matchedCardIds: [], totalDeckSize };
  }

  let commanderMatched = false;
  if (perkId === 'spell_surge' || perkId === 'asc_wiz_arcane_echo') {
    commanderMatched = activeCommander ? DAMAGING_SKILL_COMMANDER_SET.has(activeCommander) : false;
  }

  const matchedCardIds: CardId[] = [];
  for (const id of deck) {
    const def = CARD_DEFS[id];
    if (!def) continue;
    let matches = false;
    switch (perkId) {
      case 'ambush_deployment':
        matches = def.kind !== 'spell';
        break;
      case 'vanguard_steel':
      case 'siege_breaker':
        matches = def.kind === 'unit' && !def.isHealer;
        break;
      case 'iron_bastion':
      case 'battle_haste':
        matches = def.kind === 'unit';
        break;
      case 'spell_surge':
        matches = def.kind === 'spell';
        break;
      case 'frost_shields':
        matches = id === 'guard' || id === 'warlord';
        break;
      case 'twin_bolts':
        matches = id === 'crossbow';
        break;
      case 'heavy_impact':
        matches =
          def.kind === 'unit' &&
          def.primaryRole !== 'ranged' &&
          def.primaryRole !== 'support' &&
          !def.isSapper;
        break;
      case 'splitting_sappers':
        matches = id === 'sapper_duo';
        break;
      case 'crownward_emblem':
        matches = def.faction === 'crownward';
        break;
      case 'orc_emblem':
        matches = def.faction === 'orcs';
        break;
      case 'elf_emblem':
        matches = def.faction === 'sylvan';
        break;
      case 'spartan_emblem':
        matches = def.faction === 'solar';
        break;
      case 'wizard_emblem':
        matches = def.faction === 'pyre';
        break;
      // Faction Boons
      case 'human_aegis_nova':
        matches = def.faction === 'crownward' && def.kind === 'unit';
        break;
      case 'human_divine_mend':
        matches = id === 'royal_cleric' || id === 'human_shrine';
        break;
      case 'human_lance_impact':
        matches = id === 'guard' || id === 'squire_trio' || id === 'sun_knight';
        break;
      case 'orc_bloodlust_leech':
        matches = def.faction === 'orcs' && def.kind === 'unit';
        break;
      case 'orc_volatile_kegs':
        matches = id === 'sapper_duo' || id === 'barrel_roll';
        break;
      case 'orc_ironhide_charge':
        matches = id === 'orc_brute' || id === 'warlord';
        break;
      case 'elf_ricochet_marks':
      case 'elf_crit_burst':
        matches = def.faction === 'sylvan';
        break;
      case 'elf_forest_stride':
        matches = def.faction === 'sylvan' && def.kind === 'unit';
        break;
      case 'spartan_sun_shatter':
      case 'spartan_phalanx_wall':
        matches = def.faction === 'solar' && def.kind === 'unit';
        break;
      case 'spartan_siege_salvo':
        matches =
          def.faction === 'solar' &&
          Boolean(
            def.traits?.includes('piercing') ||
              def.traits?.includes('siege') ||
              def.isPiercing ||
              def.targetGateOnly
          );
        break;
      case 'wiz_chain_sparks':
      case 'wiz_phoenix_rekindle':
        matches = def.faction === 'pyre' && def.kind === 'unit';
        break;
      case 'wiz_ember_overflow':
        matches = def.kind === 'spell' || (def.faction === 'pyre' && def.kind === 'unit');
        break;
      // Role Boons
      case 'role_swarm_rush':
        matches = def.primaryRole === 'swarm';
        break;
      case 'role_eagle_eye':
        matches =
          def.primaryRole === 'ranged' || id === 'elf_watchtower' || id === 'spartan_turret';
        break;
      case 'role_juggernaut':
        matches = def.primaryRole === 'tank';
        break;
      case 'role_spellweaver':
        matches = def.primaryRole === 'spell';
        break;
      case 'role_field_medic':
        matches =
          Boolean(def.traits?.includes('healer')) ||
          (def.faction === 'crownward' && def.kind === 'unit') ||
          id === 'human_shrine';
        break;
      case 'role_architect':
        matches = def.primaryRole === 'building';
        break;
      // Ascended Boons
      case 'asc_human_holy_aura':
        matches = def.faction === 'crownward' && def.kind === 'unit';
        break;
      case 'asc_human_crown_judgment':
        matches = def.faction === 'crownward';
        break;
      case 'asc_elf_phantom_volley':
      case 'asc_elf_heartwood_snare':
        matches = def.faction === 'sylvan';
        break;
      case 'asc_spartan_testudo_deflect':
      case 'asc_spartan_sun_phalanx':
        matches = def.faction === 'solar' && def.kind === 'unit';
        break;
      case 'asc_orc_unstoppable_stampede':
      case 'asc_orc_scrap_encore':
        matches = def.faction === 'orcs' && def.kind === 'unit';
        break;
      case 'asc_wiz_arcane_echo':
        matches = def.kind === 'spell';
        break;
      case 'asc_wiz_supernova_conflux':
        matches = def.faction === 'pyre' && def.kind === 'unit';
        break;
      case 'asc_mix_dawnstar_wardens':
        matches = def.primaryRole === 'ranged';
        break;
      case 'asc_mix_aegis_phalanx':
        matches = (def.faction === 'crownward' || def.faction === 'solar') && def.kind === 'unit';
        break;
      case 'asc_mix_brimstone_warband':
        matches = (def.faction === 'orcs' || def.faction === 'pyre') && def.kind === 'unit';
        break;
      case 'asc_mix_sun_piercer':
        matches = def.faction === 'sylvan' || (def.faction === 'solar' && def.kind === 'unit');
        break;
      case 'asc_mix_volatile_vanguard':
        matches = def.faction === 'crownward' && def.kind === 'unit';
        break;
      case 'asc_mix_spellblade_swarm':
        matches = def.primaryRole === 'spell' || def.primaryRole === 'swarm';
        break;
      case 'asc_mix_siege_engineers':
        matches = def.primaryRole === 'building' || def.primaryRole === 'ranged';
        break;
      case 'asc_mix_titans_bastion':
        matches = def.primaryRole === 'tank';
        break;
      default:
        break;
    }
    if (matches) {
      matchedCardIds.push(id);
    }
  }

  return {
    isGlobal: false,
    matchedCardIds,
    totalDeckSize,
    commanderMatched: commanderMatched || undefined,
  };
}

// ===== R3: Archetype Synergies =====
export type ArchetypeId = 'swarm' | 'building' | 'spell' | 'tank' | 'ranged' | 'striker';

export interface ArchetypeSynergyDef {
  id: ArchetypeId;
  name: string;
  roleLabel: string;
  threshold: 3 | 4;
  icon: WebpGameIconId;
  accentColor: string;
  desc: string;
}

export interface ActiveArchetypeSynergy {
  archetypeId: ArchetypeId;
  count: number;
  threshold: 3 | 4;
  active: boolean;
}

export const ARCHETYPE_ORDER: ArchetypeId[] = [
  'swarm',
  'building',
  'spell',
  'tank',
  'ranged',
  'striker',
];

export const ARCHETYPE_SYNERGY_DEFS: Record<ArchetypeId, ArchetypeSynergyDef> = {
  swarm: {
    id: 'swarm',
    name: 'Overwhelm',
    roleLabel: 'Swarm',
    threshold: 3,
    icon: 'paw',
    accentColor: '#34d399',
    desc: 'Every 3rd Swarm card played spawns +1 bonus unit for free + Swarm units gain +12% Move Speed.',
  },
  building: {
    id: 'building',
    name: 'Fortress Grid',
    roleLabel: 'Building',
    threshold: 3,
    icon: 'keep',
    accentColor: '#94a3b8',
    desc: 'Allied Buildings last +35% longer and deploying any Building emits a 115px shockwave (knockback + 1.0s Stun).',
  },
  spell: {
    id: 'spell',
    name: 'Arcane Echo',
    roleLabel: 'Spell',
    threshold: 3,
    icon: 'spark',
    accentColor: '#c084fc',
    desc: 'Every 3rd Spell cast refunds +1 Mana and trims 2.0s off Commander Active Cooldown.',
  },
  tank: {
    id: 'tank',
    name: 'Bulwark Line',
    roleLabel: 'Tank',
    threshold: 4,
    icon: 'shield',
    accentColor: '#60a5fa',
    desc: 'Tanks gain +15% Armor (within 0.65 cap) and emit a spawn Taunt Pulse (120px enemy -25% Attack Speed for 2.5s).',
  },
  ranged: {
    id: 'ranged',
    name: 'Killzone Volley',
    roleLabel: 'Ranged',
    threshold: 4,
    icon: 'bow',
    accentColor: '#fbbf24',
    desc: 'Ranged units gain +15% Range and deal +20% Bonus Damage vs. slowed, stunned, or marked enemies.',
  },
  striker: {
    id: 'striker',
    name: 'Blitz Assault',
    roleLabel: 'Striker',
    threshold: 4,
    icon: 'bolt',
    accentColor: '#f87171',
    desc: 'Opening Surge (3s): +20% Move Speed & first hit impact burst (+25% DMG + knockback), plus +25% DMG vs. Enemy Guard Towers & Gates.',
  },
};

export function computeArchetypeSynergies(
  deck: readonly CardId[]
): ActiveArchetypeSynergy[] {
  const counts: Record<ArchetypeId, number> = {
    swarm: 0,
    building: 0,
    spell: 0,
    tank: 0,
    ranged: 0,
    striker: 0,
  };
  for (const id of deck) {
    const def = CARD_DEFS[id];
    if (!def) continue;
    const role = def.primaryRole;
    if (role !== 'support' && role in counts) {
      counts[role as ArchetypeId]++;
    }
  }
  return ARCHETYPE_ORDER.map((archetypeId) => {
    const threshold = ARCHETYPE_SYNERGY_DEFS[archetypeId].threshold;
    const count = counts[archetypeId];
    return {
      archetypeId,
      count,
      threshold,
      active: count >= threshold,
    };
  })
    .filter((s) => s.count > 0)
    .sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      const ratioA = a.count / a.threshold;
      const ratioB = b.count / b.threshold;
      if (ratioB !== ratioA) return ratioB - ratioA;
      return b.count - a.count;
    });
}

// ===== R4: Alchemist Lab, Curses & 5-Act Escalation =====
export type AlchemistScope = 'unit' | 'spell' | 'building';

export interface AlchemistModifierDef {
  id: string;
  kind: 'buff' | 'drawback';
  scope: AlchemistScope;
  name: string;
  shortDesc: string;
  icon: WebpGameIconId;
  conflictsWith?: string[];
}

export const ALCHEMIST_BUFF_DEFS: AlchemistModifierDef[] = [
  // Unit Buffs (7)
  { id: 'u_mana_minus1', kind: 'buff', scope: 'unit', name: 'Condensed Brew', shortDesc: '-1 Mana (min 1)', icon: 'mana', conflictsWith: ['d_u_mana_plus1'] },
  { id: 'u_plus1_spawn', kind: 'buff', scope: 'unit', name: 'Twin Vial', shortDesc: '+1 Spawn Count (-20% HP & DMG each)', icon: 'paw' },
  { id: 'u_dmg_45', kind: 'buff', scope: 'unit', name: 'Fury Serum', shortDesc: '+45% Attack Damage', icon: 'swords' },
  { id: 'u_hp_55', kind: 'buff', scope: 'unit', name: 'Titan Tonic', shortDesc: '+55% Max HP', icon: 'shield', conflictsWith: ['d_u_hp_minus22'] },
  { id: 'u_ignite', kind: 'buff', scope: 'unit', name: 'Ember Coating', shortDesc: 'Attacks Ignite (18% DMG/s, 3s)', icon: 'flame' },
  { id: 'u_spd_35', kind: 'buff', scope: 'unit', name: 'Quicksilver', shortDesc: '+35% Move Speed', icon: 'feather', conflictsWith: ['d_u_spd_minus18'] },
  { id: 'u_death_kb', kind: 'buff', scope: 'unit', name: 'Volatile Exit', shortDesc: 'On KO: Shockwave Knockback', icon: 'blast' },
  // Spell Buffs (4)
  { id: 's_mana_minus1', kind: 'buff', scope: 'spell', name: 'Arcane Distillate', shortDesc: '-1 Mana (min 1)', icon: 'mana' },
  { id: 's_echo_60', kind: 'buff', scope: 'spell', name: 'Echo Flask', shortDesc: '60% Chance to Double Cast', icon: 'spark' },
  { id: 's_rad45_dmg35', kind: 'buff', scope: 'spell', name: 'Volatile Brew', shortDesc: '+45% Radius & +35% Damage', icon: 'blast', conflictsWith: ['d_s_rad_minus20'] },
  { id: 's_stun_18', kind: 'buff', scope: 'spell', name: 'Concussive Mix', shortDesc: 'Applies 1.8s Stun on hit', icon: 'bolt' },
  // Building Buffs (4)
  { id: 'b_mana_minus1', kind: 'buff', scope: 'building', name: 'Prefab Mortar', shortDesc: '-1 Mana (min 1)', icon: 'mana', conflictsWith: ['d_b_mana_plus1'] },
  { id: 'b_life_hp60', kind: 'buff', scope: 'building', name: 'Reinforced Timber', shortDesc: '+60% Lifetime & Max HP', icon: 'keep', conflictsWith: ['d_b_hp_minus30'] },
  { id: 'b_pulse_45', kind: 'buff', scope: 'building', name: 'Overclocked Core', shortDesc: '+45% Pulse / Fire Speed', icon: 'gear' },
  { id: 'b_expire_guards', kind: 'buff', scope: 'building', name: 'Garrison Blueprint', shortDesc: 'Spawns 2 Royal Guards on Expire', icon: 'shield' },
];

export const ALCHEMIST_DRAWBACK_DEFS: AlchemistModifierDef[] = [
  // Unit Drawbacks (5)
  { id: 'd_u_hp_minus22', kind: 'drawback', scope: 'unit', name: 'Brittle Glass', shortDesc: '-22% Max HP', icon: 'warning', conflictsWith: ['u_hp_55'] },
  { id: 'd_u_spd_minus18', kind: 'drawback', scope: 'unit', name: 'Lead Boots', shortDesc: '-18% Move Speed', icon: 'warning', conflictsWith: ['u_spd_35'] },
  { id: 'd_u_mana_plus1', kind: 'drawback', scope: 'unit', name: 'Heavy Formula', shortDesc: '+1 Mana Cost', icon: 'warning', conflictsWith: ['u_mana_minus1'] },
  { id: 'd_u_atkspd_minus20', kind: 'drawback', scope: 'unit', name: 'Thick Viscosity', shortDesc: '-20% Attack Speed', icon: 'warning' },
  { id: 'd_u_open_dmg20', kind: 'drawback', scope: 'unit', name: 'Exposed Primer', shortDesc: '+20% Damage Taken (first 7s)', icon: 'flame' },
  // Spell Drawbacks (3)
  { id: 'd_s_delay_06', kind: 'drawback', scope: 'spell', name: 'Slow Fuse', shortDesc: '+0.6s Cast Delay', icon: 'hourglass' },
  { id: 'd_s_rad_minus20', kind: 'drawback', scope: 'spell', name: 'Tightened Vial', shortDesc: '-20% Blast Radius', icon: 'warning', conflictsWith: ['s_rad45_dmg35'] },
  { id: 'd_s_keep_hp3', kind: 'drawback', scope: 'spell', name: 'Blood Catalyst', shortDesc: 'Costs 3% Current Keep HP', icon: 'flame' },
  // Building Drawbacks (3)
  { id: 'd_b_hp_minus30', kind: 'drawback', scope: 'building', name: 'Hollow Masonry', shortDesc: '-30% Max HP', icon: 'warning', conflictsWith: ['b_life_hp60'] },
  { id: 'd_b_mana_plus1', kind: 'drawback', scope: 'building', name: 'Stone Surcharge', shortDesc: '+1 Mana Cost', icon: 'warning', conflictsWith: ['b_mana_minus1'] },
  { id: 'd_b_backhalf_only', kind: 'drawback', scope: 'building', name: 'Rear Anchor', shortDesc: 'Back-half deploy only', icon: 'warning' },
];

const ALCHEMIST_MOD_BY_ID = new Map<string, AlchemistModifierDef>(
  [...ALCHEMIST_BUFF_DEFS, ...ALCHEMIST_DRAWBACK_DEFS].map((m) => [m.id, m])
);

export function getAlchemistModifierById(id: string): AlchemistModifierDef | undefined {
  return ALCHEMIST_MOD_BY_ID.get(id);
}

function shuffleArray<T>(arr: readonly T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function getCardAlchemistScope(cardId: CardId): AlchemistScope {
  const def = CARD_DEFS[cardId];
  if (!def) return 'unit';
  if (def.kind === 'spell') return 'spell';
  if (def.kind === 'building') return 'building';
  return 'unit';
}

export function rollAlchemistOffersForCard(
  cardId: CardId,
  existingMutation?: RunCardMutation | null
): { buffs: AlchemistModifierDef[]; drawbacks: AlchemistModifierDef[] } {
  const def = CARD_DEFS[cardId];
  const scope = getCardAlchemistScope(cardId);
  const allowMinusMana = (def?.manaCost ?? 2) > 1;
  let eligibleBuffs = ALCHEMIST_BUFF_DEFS.filter(
    (b) => b.scope === scope && (allowMinusMana || !b.id.endsWith('_mana_minus1'))
  );
  if (existingMutation && eligibleBuffs.length > 3) {
    const alt = eligibleBuffs.filter((b) => b.id !== existingMutation.buffId);
    if (alt.length >= 3) eligibleBuffs = alt;
  }
  const buffs = shuffleArray(eligibleBuffs).slice(0, 3);
  const eligibleDrawbacks = ALCHEMIST_DRAWBACK_DEFS.filter((d) => d.scope === scope);
  const drawbacks = shuffleArray(eligibleDrawbacks).slice(0, 3);
  return { buffs, drawbacks };
}

export function getFilteredDrawbacksForBuff(
  cardId: CardId,
  buffId: string,
  candidateDrawbacks: AlchemistModifierDef[]
): AlchemistModifierDef[] {
  const scope = getCardAlchemistScope(cardId);
  const buff = getAlchemistModifierById(buffId);
  const buffConflicts = new Set(buff?.conflictsWith ?? []);
  return candidateDrawbacks.filter(
    (d) =>
      d.kind === 'drawback' &&
      d.scope === scope &&
      !buffConflicts.has(d.id) &&
      !d.conflictsWith?.includes(buffId)
  );
}

export interface CurseDef {
  id: string;
  name: string;
  shortDesc: string;
  icon: 'warning' | 'flame';
}

export const CURSE_DEFS: CurseDef[] = [
  { id: 'curse_swift_march', name: 'Swift March', shortDesc: 'Enemies gain +18% Move Speed', icon: 'warning' },
  { id: 'curse_iron_hide', name: 'Iron Hide', shortDesc: 'Enemies gain +24% Max HP', icon: 'warning' },
  { id: 'curse_relentless_tide', name: 'Relentless Tide', shortDesc: 'Normal enemies gain +1 extra unit per cluster (cap +2)', icon: 'warning' },
  { id: 'curse_siege_pressure', name: 'Siege Pressure', shortDesc: 'Enemy Sappers & Siege deal +40% damage to Keep & Buildings', icon: 'flame' },
  { id: 'curse_thorn_brambles', name: 'Thorn Brambles', shortDesc: 'Allied melee units take 6% Max HP (min 14) reflected damage every 3rd hit', icon: 'flame' },
  { id: 'curse_heavy_coffers', name: 'Heavy Coffers', shortDesc: 'Enemies deal +22% Attack Damage', icon: 'warning' },
  { id: 'curse_volatile_elites', name: 'Volatile Elites', shortDesc: 'Bosses & Elites explode on KO (110px AoE damage)', icon: 'flame' },
  { id: 'curse_vanguard_escort', name: 'Vanguard Escort', shortDesc: 'Enemy waves spawn 20% faster + Guard Towers +30% HP', icon: 'warning' },
];

export function getHexFiendSpawnPlan(curseCount: number): {
  firstChance: number;
  secondChance: number;
} {
  const n = Math.max(0, Math.floor(curseCount));
  if (n <= 0) return { firstChance: 0, secondChance: 0 };
  return {
    firstChance: Math.min(1, n * 0.2),
    secondChance: n >= 4 ? Math.min(0.75, (n - 3) * 0.25) : 0,
  };
}

export const MAX_ACTIVE_CURSES = 6;
export const CURSE_WAVES: readonly number[] = [15, 30, 45, 60, 75, 90];
export const CURSE_LOOT_BONUS_PER_STACK = 0.10;
export const CURSE_RELIC_BONUS_PER_STACK = 0.02;
export const MAX_RELIC_DROP_CHANCE = 0.75;

const CURSE_BY_ID = new Map<string, CurseDef>(CURSE_DEFS.map((c) => [c.id, c]));

export function getCurseDefById(id: string): CurseDef | undefined {
  return CURSE_BY_ID.get(id);
}

export interface WaveActInfo {
  actNumber: 1 | 2 | 3 | 4 | 5;
  name: string;
  waveRangeLabel: string;
  summary: string;
  eliteCountRange: [number, number];
  arenaCycleMult: number;
  visitingSquadRatio: number;
  dualMinibossWaves: readonly number[];
  actRelicBonus: number;
}

export function getWaveActInfo(waveNumber: number): WaveActInfo {
  const w = Math.max(1, Math.floor(waveNumber));
  if (w <= 20) {
    return {
      actNumber: 1,
      name: 'Act I: Skirmish',
      waveRangeLabel: 'Waves 1–20',
      summary: 'Standard waves and biome hazards.',
      eliteCountRange: [0, 0],
      arenaCycleMult: 1.0,
      visitingSquadRatio: 0,
      dualMinibossWaves: [85, 95],
      actRelicBonus: 0,
    };
  }
  if (w <= 40) {
    return {
      actNumber: 2,
      name: 'Act II: Elites',
      waveRangeLabel: 'Waves 21–40',
      summary: '1–2 golden Elites/wave (+45% HP + trait; +0.8 Mana & Coins on KO).',
      eliteCountRange: [1, 2],
      arenaCycleMult: 1.0,
      visitingSquadRatio: 0,
      dualMinibossWaves: [85, 95],
      actRelicBonus: 0,
    };
  }
  if (w <= 60) {
    return {
      actNumber: 3,
      name: 'Act III: Overdrive',
      waveRangeLabel: 'Waves 41–60',
      summary: 'Elites + 25% faster arena mechanic cycles.',
      eliteCountRange: [1, 2],
      arenaCycleMult: 0.75,
      visitingSquadRatio: 0,
      dualMinibossWaves: [85, 95],
      actRelicBonus: 0,
    };
  }
  if (w <= 80) {
    return {
      actNumber: 4,
      name: 'Act IV: Cross-Biome Raids',
      waveRangeLabel: 'Waves 61–80',
      summary: 'Elites + Overdrive + 25% visiting biome squads.',
      eliteCountRange: [1, 2],
      arenaCycleMult: 0.75,
      visitingSquadRatio: 0.25,
      dualMinibossWaves: [85, 95],
      actRelicBonus: 0,
    };
  }
  return {
    actNumber: 5,
    name: 'Act V: Sovereign Ascent',
    waveRangeLabel: 'Waves 81–100',
    summary: 'All escalations + dual Minibosses on W85/W95 + +8% Relic odds.',
    eliteCountRange: [1, 2],
    arenaCycleMult: 0.75,
    visitingSquadRatio: 0.25,
    dualMinibossWaves: [85, 95],
    actRelicBonus: 0.08,
  };
}

export interface ActiveSynergy {
  factionId: FactionId;
  count: number;
  tier: 0 | 2 | 4 | 6;
}

/**
 * Computes always-on 2/4/6 deck synergies strictly from cards in the player's deck
 * plus any in-run Faction Emblem bonuses (Commanders grant 0 trait count).
 */
export function computeDeckSynergies(
  deck: CardId[],
  bonusEmblems?: Partial<Record<FactionId, number>>
): ActiveSynergy[] {
  const counts: Record<FactionId, number> = {
    crownward: bonusEmblems?.crownward ?? 0,
    sylvan: bonusEmblems?.sylvan ?? 0,
    solar: bonusEmblems?.solar ?? 0,
    orcs: bonusEmblems?.orcs ?? 0,
    pyre: bonusEmblems?.pyre ?? 0,
  };
  for (const id of deck) {
    const def = CARD_DEFS[id];
    if (def) counts[def.faction]++;
  }
  return ALL_FACTION_IDS.map((factionId) => {
    const count = counts[factionId];
    const tier: 0 | 2 | 4 | 6 = count >= 6 ? 6 : count >= 4 ? 4 : count >= 2 ? 2 : 0;
    return { factionId, count, tier };
  })
    .filter((s) => s.count > 0)
    .sort((a, b) => b.tier - a.tier || b.count - a.count);
}

export type BuildingKind = 'shrine' | 'spawner' | 'sniper' | 'splash' | 'manawell';

export interface CardDef {
  id: CardId;
  faction: FactionId;
  name: string;
  primaryRole: CardPrimaryRole;
  traits?: CardTraitKeyword[];
  roleTag: string;
  manaCost: number;
  kind: 'unit' | 'spell' | 'building';
  unitKind?: EnemyType | 'guard';
  walkSpriteKey?: string;
  attackSpriteKey?: string;
  fallbackWalkKey?: string;
  fallbackAttackKey?: string;
  buildingSpriteKey?: string;
  buildingFallbackSpriteKey?: string;
  buildingKind?: BuildingKind;
  buildingDuration?: number;
  buildingPulseInterval?: number;
  placeholderTint?: string;
  spellIcon?: GameIconId;
  spellSpriteKey?: string;
  accentColor: string;
  spawnCount: number;
  baseHp: number;
  baseDamage: number;
  speed: number;
  attackRange: number;
  sightRange: number;
  attackCooldown: number;
  mass: number;
  radius: number;
  drawSize: number;
  splashRadius?: number;
  knockbackForce?: number;
  isRanged?: boolean;
  isSapper?: boolean;
  isBoss?: boolean;
  isHealer?: boolean;
  isCharger?: boolean;
  isMounted?: boolean;
  ignoresRiver?: boolean;
  isPiercing?: boolean;
  targetGateOnly?: boolean;
  spellRadius?: number;
  spellSlowFactor?: number;
  spellSlowDuration?: number;
  spellFreezeDuration?: number;
  requiresHallLevel?: 4;
  unlockCost?: { coins: number; gems: number };
  upgradeCosts: Array<{ coins: number; gems: number }>;
  lv3Trait: string;
  lv5Trait: string;
  desc: string;
  ascended?: CardAscendedDef;
}

export const CARD_AWAKENING_COST: Resources = {
  coins: 600,
  wood: 220,
  stone: 220,
  gems: 12,
};

export interface CardAspectDef {
  id: 'A' | 'B';
  name: string;
  shortTag: string;
  desc: string;
}

export interface CardAscendedDef {
  name: string;
  pairedRelicId: RelicId;
  walkSpriteKey: SpriteKey;
  attackSpriteKey: SpriteKey;
  aspectA: CardAspectDef;
  aspectB: CardAspectDef;
}

export const CARD_DEFS: Record<CardId, CardDef> = {
  // ===== Humans (8) =====
  guard: {
    id: 'guard',
    faction: 'crownward',
    name: 'Royal Guard',
    primaryRole: 'tank',
    roleTag: 'Tank ×2',
    manaCost: 3,
    kind: 'unit',
    unitKind: 'guard',
    walkSpriteKey: 'unit_guard_walk',
    attackSpriteKey: 'unit_guard_attack',
    fallbackWalkKey: 'unit_guard_walk',
    fallbackAttackKey: 'unit_guard_attack',
    accentColor: '#4aa8ff',
    spawnCount: 2,
    baseHp: 235,
    baseDamage: 24,
    speed: 70,
    attackRange: 44,
    sightRange: 190,
    attackCooldown: 0.95,
    mass: 1.5,
    radius: 16,
    drawSize: 50,
    knockbackForce: 36,
    upgradeCosts: [
      { coins: 40, gems: 0 },
      { coins: 85, gems: 1 },
      { coins: 150, gems: 2 },
      { coins: 240, gems: 4 },
    ],
    lv3Trait: 'Blocks first hit',
    lv5Trait: '+25% Armor',
    desc: 'Shielded pair of royal guards who anchor the lane front.',
  },
  squire_trio: {
    id: 'squire_trio',
    faction: 'crownward',
    name: 'Squire Squad',
    primaryRole: 'swarm',
    roleTag: 'Swarm ×4',
    manaCost: 2,
    kind: 'unit',
    unitKind: 'guard',
    walkSpriteKey: 'unit_squire_walk',
    attackSpriteKey: 'unit_squire_attack',
    fallbackWalkKey: 'unit_guard_walk',
    fallbackAttackKey: 'unit_guard_attack',
    placeholderTint: 'brightness(1.12) saturate(0.9)',
    accentColor: '#4aa8ff',
    spawnCount: 4,
    baseHp: 74,
    baseDamage: 15,
    speed: 98,
    attackRange: 38,
    sightRange: 175,
    attackCooldown: 0.78,
    mass: 0.85,
    radius: 14,
    drawSize: 44,
    knockbackForce: 28,
    unlockCost: { coins: 70, gems: 1 },
    upgradeCosts: [
      { coins: 35, gems: 0 },
      { coins: 75, gems: 1 },
      { coins: 135, gems: 2 },
      { coins: 220, gems: 4 },
    ],
    lv3Trait: 'Count: ×4 → ×5',
    lv5Trait: '+18% Move & Atk Speed',
    desc: 'Eager young footmen who soak early hits with Royal Shields.',
  },
  royal_cleric: {
    id: 'royal_cleric',
    faction: 'crownward',
    name: 'Royal Cleric',
    primaryRole: 'support',
    traits: ['healer'],
    roleTag: 'Support',
    manaCost: 3,
    kind: 'unit',
    unitKind: 'archer',
    walkSpriteKey: 'unit_cleric_walk',
    attackSpriteKey: 'unit_cleric_attack',
    fallbackWalkKey: 'unit_guard_walk',
    fallbackAttackKey: 'unit_guard_attack',
    placeholderTint: 'sepia(0.35) saturate(1.8) brightness(1.18)',
    accentColor: '#4aa8ff',
    spawnCount: 1,
    baseHp: 165,
    baseDamage: 32, // heals allies for this amount!
    speed: 70,
    attackRange: 210,
    sightRange: 260,
    attackCooldown: 1.35,
    mass: 1.0,
    radius: 16,
    drawSize: 52,
    isRanged: true,
    isHealer: true,
    unlockCost: { coins: 110, gems: 2 },
    upgradeCosts: [
      { coins: 45, gems: 0 },
      { coins: 95, gems: 1 },
      { coins: 160, gems: 2 },
      { coins: 255, gems: 4 },
    ],
    lv3Trait: 'Heals grant 12% Max HP Shield',
    lv5Trait: '+25% Healing',
    desc: 'Tosses golden healing orbs to wounded allies in the lane.',
  },
  sun_knight: {
    id: 'sun_knight',
    faction: 'crownward',
    name: 'Sun Knight',
    primaryRole: 'striker',
    traits: ['charge'],
    roleTag: 'Striker ×3',
    manaCost: 5,
    kind: 'unit',
    unitKind: 'guard',
    walkSpriteKey: 'unit_knight_walk',
    attackSpriteKey: 'unit_knight_attack',
    fallbackWalkKey: 'unit_guard_walk',
    fallbackAttackKey: 'unit_guard_attack',
    placeholderTint: 'saturate(1.35) brightness(1.08) contrast(1.06)',
    accentColor: '#4aa8ff',
    spawnCount: 3,
    baseHp: 265,
    baseDamage: 40,
    speed: 86,
    attackRange: 48,
    sightRange: 205,
    attackCooldown: 0.85,
    mass: 1.8,
    radius: 17,
    drawSize: 60,
    splashRadius: 54,
    knockbackForce: 95,
    isCharger: true,
    unlockCost: { coins: 160, gems: 3 },
    upgradeCosts: [
      { coins: 60, gems: 1 },
      { coins: 120, gems: 2 },
      { coins: 195, gems: 3 },
      { coins: 300, gems: 5 },
    ],
    lv3Trait: 'Charge hit stuns 0.8s',
    lv5Trait: '+25% Armor',
    desc: 'Trio of solar lancers whose run-up charge scales up to 2× impact.',
    ascended: {
      name: 'Dawnlight Paladin',
      pairedRelicId: 'relic_crown_of_dawn',
      walkSpriteKey: 'asc_paladin_walk',
      attackSpriteKey: 'asc_paladin_attack',
      aspectA: {
        id: 'A',
        name: 'Solar Cleave',
        shortTag: 'Cleave + Burn',
        desc: 'Solar Cleave: +24px cleave radius, +25% cleave damage, and ignites hit enemies (2.5s Burn, 25% DMG/s) on charge hit.',
      },
      aspectB: {
        id: 'B',
        name: 'Aegis Bastion',
        shortTag: 'Team Shield',
        desc: 'Aegis Bastion: Spawns with +30% Max HP Royal Shield and pulses 12% Max HP Royal Shield to nearby allies (110px) on charge impact.',
      },
    },
  },
  arrow_rain: {
    id: 'arrow_rain',
    faction: 'crownward',
    name: 'Arrow Rain',
    primaryRole: 'spell',
    traits: ['aoe'],
    roleTag: 'Spell',
    manaCost: 2,
    kind: 'spell',
    spellIcon: 'bow',
    spellSpriteKey: 'spell_arrow_rain',
    accentColor: '#4aa8ff',
    spawnCount: 1,
    baseHp: 0,
    baseDamage: 84,
    speed: 0,
    attackRange: 0,
    sightRange: 0,
    attackCooldown: 0,
    mass: 0,
    radius: 0,
    drawSize: 0,
    spellRadius: 136,
    spellSlowFactor: 0.5,
    spellSlowDuration: 3.5,
    upgradeCosts: [
      { coins: 45, gems: 0 },
      { coins: 95, gems: 1 },
      { coins: 165, gems: 2 },
      { coins: 265, gems: 4 },
    ],
    lv3Trait: '+22% Volley radius',
    lv5Trait: '+30% Damage',
    desc: 'Volley anywhere on the map, dealing damage and slowing foes by 50% (3.5s).',
  },
  frost_nova: {
    id: 'frost_nova',
    faction: 'crownward',
    name: 'Frost Nova',
    primaryRole: 'spell',
    traits: ['aoe'],
    roleTag: 'Spell',
    manaCost: 3,
    kind: 'spell',
    spellIcon: 'ice',
    spellSpriteKey: 'spell_frost_nova',
    accentColor: '#4aa8ff',
    spawnCount: 1,
    baseHp: 0,
    baseDamage: 84,
    speed: 0,
    attackRange: 0,
    sightRange: 0,
    attackCooldown: 0,
    mass: 0,
    radius: 0,
    drawSize: 0,
    spellRadius: 145,
    spellSlowFactor: 0.55,
    spellSlowDuration: 3.0,
    spellFreezeDuration: 2.4,
    unlockCost: { coins: 120, gems: 2 },
    upgradeCosts: [
      { coins: 55, gems: 1 },
      { coins: 110, gems: 2 },
      { coins: 185, gems: 3 },
      { coins: 290, gems: 5 },
    ],
    lv3Trait: '+0.8s Freeze duration (3.2s)',
    lv5Trait: '+35% Damage',
    desc: 'Freezes enemies solid anywhere (2.4s) and shatters armor for 4.0s.',
  },
  human_shrine: {
    id: 'human_shrine',
    faction: 'crownward',
    name: 'Sanctuary Shrine',
    primaryRole: 'building',
    traits: ['healer'],
    roleTag: 'Building',
    manaCost: 4,
    kind: 'building',
    buildingKind: 'shrine',
    buildingSpriteKey: 'bldg_human_shrine',
    buildingFallbackSpriteKey: 'castle_spire_lv3',
    buildingDuration: 26,
    buildingPulseInterval: 3.5,
    accentColor: '#4aa8ff',
    spawnCount: 1,
    baseHp: 440,
    baseDamage: 35,
    speed: 0,
    attackRange: 175,
    sightRange: 175,
    attackCooldown: 3.5,
    mass: 10,
    radius: 26,
    drawSize: 70,
    unlockCost: { coins: 125, gems: 2 },
    upgradeCosts: [
      { coins: 50, gems: 1 },
      { coins: 105, gems: 2 },
      { coins: 175, gems: 3 },
      { coins: 275, gems: 5 },
    ],
    lv3Trait: '+30% Shield pulse strength',
    lv5Trait: '+25% Aura radius',
    desc: 'Pulses healing light and Royal Shields to nearby allies (26s).',
  },
  human_arbalest: {
    id: 'human_arbalest',
    faction: 'crownward',
    name: 'Royal Arbalest',
    primaryRole: 'ranged',
    traits: ['piercing'],
    roleTag: 'Ranged',
    manaCost: 4,
    kind: 'unit',
    unitKind: 'archer',
    walkSpriteKey: 'unit_arbalest_walk',
    attackSpriteKey: 'unit_arbalest_attack',
    fallbackWalkKey: 'unit_guard_walk',
    fallbackAttackKey: 'unit_guard_attack',
    accentColor: '#4aa8ff',
    spawnCount: 1,
    baseHp: 190,
    baseDamage: 52,
    speed: 68,
    attackRange: 240,
    sightRange: 270,
    attackCooldown: 1.35,
    mass: 1.3,
    radius: 17,
    drawSize: 56,
    knockbackForce: 95,
    isRanged: true,
    isPiercing: true,
    requiresHallLevel: 4,
    upgradeCosts: [
      { coins: 55, gems: 1 },
      { coins: 110, gems: 2 },
      { coins: 185, gems: 3 },
      { coins: 290, gems: 5 },
    ],
    lv3Trait: '+25% Damage',
    lv5Trait: '+25% Knockback & +20% Range',
    desc: 'Sallet-helmed sharpshooter whose piercing bolts knock foes backward.',
  },
  // ===== Elves (8) =====
  elf_sprites: {
    id: 'elf_sprites',
    faction: 'sylvan',
    name: 'Forest Sprites',
    primaryRole: 'swarm',
    roleTag: 'Swarm ×4',
    manaCost: 2,
    kind: 'unit',
    unitKind: 'goblin',
    walkSpriteKey: 'elf_sprite_walk',
    attackSpriteKey: 'elf_sprite_attack',
    fallbackWalkKey: 'enemy_goblin_walk',
    fallbackAttackKey: 'enemy_goblin_attack',
    placeholderTint: 'hue-rotate(38deg) saturate(1.45) brightness(1.12)',
    accentColor: '#34d399',
    spawnCount: 4,
    baseHp: 60,
    baseDamage: 17,
    speed: 118,
    attackRange: 38,
    sightRange: 185,
    attackCooldown: 0.66,
    mass: 0.65,
    radius: 13,
    drawSize: 44,
    knockbackForce: 22,
    upgradeCosts: [
      { coins: 35, gems: 0 },
      { coins: 75, gems: 1 },
      { coins: 135, gems: 2 },
      { coins: 220, gems: 4 },
    ],
    lv3Trait: 'Count: ×4 → ×5',
    lv5Trait: '+20% Move Speed',
    desc: 'Lightning-fast scouts that stack Hunter’s Marks rapidly.',
  },
  elf_archer: {
    id: 'elf_archer',
    faction: 'sylvan',
    name: 'Elf Archer',
    primaryRole: 'ranged',
    roleTag: 'Ranged',
    manaCost: 3,
    kind: 'unit',
    unitKind: 'archer',
    walkSpriteKey: 'elf_archer_walk',
    attackSpriteKey: 'elf_archer_attack',
    fallbackWalkKey: 'enemy_archer_walk',
    fallbackAttackKey: 'enemy_archer_attack',
    placeholderTint: 'hue-rotate(-30deg) saturate(1.45) brightness(1.1)',
    accentColor: '#34d399',
    spawnCount: 1,
    baseHp: 130,
    baseDamage: 33,
    speed: 78,
    attackRange: 255,
    sightRange: 280,
    attackCooldown: 0.98,
    mass: 0.9,
    radius: 15,
    drawSize: 54,
    isRanged: true,
    upgradeCosts: [
      { coins: 45, gems: 0 },
      { coins: 90, gems: 1 },
      { coins: 160, gems: 2 },
      { coins: 260, gems: 4 },
    ],
    lv3Trait: '+25% Damage',
    lv5Trait: '+20% Range',
    desc: 'Long-range sharpshooter able to snipe across the central river.',
    ascended: {
      name: 'Starleaf Ranger',
      pairedRelicId: 'relic_starleaf_quiver',
      walkSpriteKey: 'asc_starleaf_walk',
      attackSpriteKey: 'asc_starleaf_attack',
      aspectA: {
        id: 'A',
        name: 'Twin-Shot Volley',
        shortTag: 'Bonus Arrow',
        desc: 'Twin-Shot Volley: Fires +1 bonus arrow at 55% damage toward a nearby enemy (or same target if alone) on every attack.',
      },
      aspectB: {
        id: 'B',
        name: 'Piercing Starlance',
        shortTag: 'Pierce 2 + Mark',
        desc: "Piercing Starlance: Arrows pierce up to 2 enemies (70% pierce damage) and apply +1 bonus Hunter's Mark on hit.",
      },
    },
  },
  elf_dancer: {
    id: 'elf_dancer',
    faction: 'sylvan',
    name: 'Blade Dancer',
    primaryRole: 'striker',
    roleTag: 'Striker',
    manaCost: 3,
    kind: 'unit',
    unitKind: 'goblin',
    walkSpriteKey: 'elf_dancer_walk',
    attackSpriteKey: 'elf_dancer_attack',
    fallbackWalkKey: 'enemy_archer_walk',
    fallbackAttackKey: 'enemy_archer_attack',
    placeholderTint: 'hue-rotate(110deg) saturate(1.5) brightness(1.1)',
    accentColor: '#34d399',
    spawnCount: 1,
    baseHp: 182,
    baseDamage: 42,
    speed: 126,
    attackRange: 44,
    sightRange: 215,
    attackCooldown: 0.62,
    mass: 1.0,
    radius: 16,
    drawSize: 54,
    unlockCost: { coins: 110, gems: 2 },
    upgradeCosts: [
      { coins: 45, gems: 0 },
      { coins: 95, gems: 1 },
      { coins: 160, gems: 2 },
      { coins: 255, gems: 4 },
    ],
    lv3Trait: '+18% Atk Speed',
    lv5Trait: '+18% Damage',
    desc: 'Swift duelist who shreds marked brutes and bosses.',
  },
  elf_stag: {
    id: 'elf_stag',
    faction: 'sylvan',
    name: 'Stag Rider',
    primaryRole: 'striker',
    traits: ['river', 'charge'],
    roleTag: 'Striker',
    manaCost: 4,
    kind: 'unit',
    unitKind: 'orc',
    walkSpriteKey: 'elf_stag_walk',
    attackSpriteKey: 'elf_stag_attack',
    fallbackWalkKey: 'unit_guard_walk',
    fallbackAttackKey: 'unit_guard_attack',
    placeholderTint: 'hue-rotate(-75deg) saturate(1.55) brightness(1.08)',
    accentColor: '#34d399',
    spawnCount: 1,
    baseHp: 350,
    baseDamage: 46,
    speed: 122,
    attackRange: 46,
    sightRange: 210,
    attackCooldown: 0.9,
    mass: 2.6,
    radius: 20,
    drawSize: 68,
    knockbackForce: 110,
    isCharger: true,
    isMounted: true,
    ignoresRiver: true,
    unlockCost: { coins: 140, gems: 2 },
    upgradeCosts: [
      { coins: 55, gems: 1 },
      { coins: 110, gems: 2 },
      { coins: 185, gems: 3 },
      { coins: 290, gems: 5 },
    ],
    lv3Trait: 'Charge stuns 0.7s',
    lv5Trait: '+20% Move Speed',
    desc: 'Gallops straight across the river to slam enemy backlines with a scaling charge!',
  },
  elf_treant: {
    id: 'elf_treant',
    faction: 'sylvan',
    name: 'Moss Treant',
    primaryRole: 'tank',
    roleTag: 'Tank',
    manaCost: 5,
    kind: 'unit',
    unitKind: 'boss',
    walkSpriteKey: 'elf_treant_walk',
    attackSpriteKey: 'elf_treant_attack',
    fallbackWalkKey: 'enemy_orc_walk',
    fallbackAttackKey: 'enemy_orc_attack',
    placeholderTint: 'hue-rotate(15deg) saturate(1.25) brightness(0.92)',
    accentColor: '#34d399',
    spawnCount: 1,
    baseHp: 745,
    baseDamage: 58,
    speed: 48,
    attackRange: 54,
    sightRange: 195,
    attackCooldown: 1.35,
    mass: 5.5,
    radius: 28,
    drawSize: 78,
    splashRadius: 74,
    knockbackForce: 145,
    isBoss: true,
    unlockCost: { coins: 190, gems: 3 },
    upgradeCosts: [
      { coins: 70, gems: 1 },
      { coins: 135, gems: 2 },
      { coins: 220, gems: 3 },
      { coins: 330, gems: 5 },
    ],
    lv3Trait: 'Heavy slam stuns 0.6s',
    lv5Trait: '+25% Armor',
    desc: 'Ancient tree giant that tanks lanes and applies heavy cleave.',
  },
  elf_volley: {
    id: 'elf_volley',
    faction: 'sylvan',
    name: "Hunter's Volley",
    primaryRole: 'spell',
    traits: ['aoe'],
    roleTag: 'Spell',
    manaCost: 2,
    kind: 'spell',
    spellIcon: 'target',
    spellSpriteKey: 'spell_elf_volley',
    accentColor: '#34d399',
    spawnCount: 1,
    baseHp: 0,
    baseDamage: 78,
    speed: 0,
    attackRange: 0,
    sightRange: 0,
    attackCooldown: 0,
    mass: 0,
    radius: 0,
    drawSize: 0,
    spellRadius: 138,
    unlockCost: { coins: 120, gems: 2 },
    upgradeCosts: [
      { coins: 50, gems: 0 },
      { coins: 100, gems: 1 },
      { coins: 170, gems: 2 },
      { coins: 265, gems: 4 },
    ],
    lv3Trait: 'Applies full 3 Marks on hit',
    lv5Trait: '+30% Damage',
    desc: "Emerald arrow storm that applies 2 Hunter's Marks (3 at 3★) for crits!",
  },
  elf_watchtower: {
    id: 'elf_watchtower',
    faction: 'sylvan',
    name: 'Starleaf Watchtower',
    primaryRole: 'building',
    roleTag: 'Building',
    manaCost: 3,
    kind: 'building',
    buildingKind: 'sniper',
    buildingSpriteKey: 'bldg_elf_watchtower',
    buildingFallbackSpriteKey: 'tower_archer_lv3',
    buildingDuration: 26,
    buildingPulseInterval: 1.1,
    accentColor: '#34d399',
    spawnCount: 1,
    baseHp: 370,
    baseDamage: 40,
    speed: 0,
    attackRange: 300,
    sightRange: 300,
    attackCooldown: 1.1,
    mass: 10,
    radius: 25,
    drawSize: 74,
    isRanged: true,
    unlockCost: { coins: 130, gems: 2 },
    upgradeCosts: [
      { coins: 50, gems: 1 },
      { coins: 105, gems: 2 },
      { coins: 175, gems: 3 },
      { coins: 275, gems: 5 },
    ],
    lv3Trait: 'Applies +2 Hunter’s Marks per shot',
    lv5Trait: '+25% Atk Speed',
    desc: 'Long-range sniper tower that marks foes across the river (26s).',
  },
  elf_shadow_archer: {
    id: 'elf_shadow_archer',
    faction: 'sylvan',
    name: 'Dark Elf Ranger',
    primaryRole: 'ranged',
    roleTag: 'Ranged',
    manaCost: 4,
    kind: 'unit',
    unitKind: 'archer',
    walkSpriteKey: 'elf_shadow_archer_walk',
    attackSpriteKey: 'elf_shadow_archer_attack',
    fallbackWalkKey: 'elf_archer_walk',
    fallbackAttackKey: 'elf_archer_attack',
    accentColor: '#34d399',
    spawnCount: 1,
    baseHp: 165,
    baseDamage: 42,
    speed: 82,
    attackRange: 250,
    sightRange: 280,
    attackCooldown: 1.05,
    mass: 1.0,
    radius: 16,
    drawSize: 54,
    isRanged: true,
    isPiercing: true,
    requiresHallLevel: 4,
    upgradeCosts: [
      { coins: 55, gems: 1 },
      { coins: 110, gems: 2 },
      { coins: 185, gems: 3 },
      { coins: 290, gems: 5 },
    ],
    lv3Trait: "Piercing bolts apply +2 Hunter's Marks",
    lv5Trait: '+22% Atk Speed',
    desc: 'Cloaked marksman whose piercing emerald arrows chill and mark lines.',
  },
  // ===== Spartans (8) =====
  spartan_hoplites: {
    id: 'spartan_hoplites',
    faction: 'solar',
    name: 'Hoplite Duo',
    primaryRole: 'tank',
    roleTag: 'Tank ×2',
    manaCost: 3,
    kind: 'unit',
    unitKind: 'guard',
    walkSpriteKey: 'spartan_hoplite_walk',
    attackSpriteKey: 'spartan_hoplite_attack',
    fallbackWalkKey: 'unit_guard_walk',
    fallbackAttackKey: 'unit_guard_attack',
    placeholderTint: 'sepia(0.65) saturate(2.1) hue-rotate(-10deg)',
    accentColor: '#f5b942',
    spawnCount: 2,
    baseHp: 250,
    baseDamage: 30,
    speed: 66,
    attackRange: 48,
    sightRange: 190,
    attackCooldown: 0.95,
    mass: 2.5,
    radius: 18,
    drawSize: 54,
    knockbackForce: 55,
    upgradeCosts: [
      { coins: 45, gems: 0 },
      { coins: 90, gems: 1 },
      { coins: 155, gems: 2 },
      { coins: 250, gems: 4 },
    ],
    lv3Trait: 'Blocks first hit',
    lv5Trait: '+25% Armor',
    desc: 'Instant-linked spear duo built to hold the bridge line.',
  },
  spartan_javelin: {
    id: 'spartan_javelin',
    faction: 'solar',
    name: 'Javelin Throwers',
    primaryRole: 'ranged',
    roleTag: 'Ranged ×2',
    manaCost: 3,
    kind: 'unit',
    unitKind: 'archer',
    walkSpriteKey: 'spartan_javelin_walk',
    attackSpriteKey: 'spartan_javelin_attack',
    fallbackWalkKey: 'enemy_archer_walk',
    fallbackAttackKey: 'enemy_archer_attack',
    placeholderTint: 'sepia(0.6) saturate(1.9) hue-rotate(-12deg)',
    accentColor: '#f5b942',
    spawnCount: 2,
    baseHp: 115,
    baseDamage: 25,
    speed: 82,
    attackRange: 190,
    sightRange: 235,
    attackCooldown: 1.1,
    mass: 1.0,
    radius: 15,
    drawSize: 50,
    isRanged: true,
    upgradeCosts: [
      { coins: 45, gems: 0 },
      { coins: 95, gems: 1 },
      { coins: 165, gems: 2 },
      { coins: 260, gems: 4 },
    ],
    lv3Trait: '+25% Damage',
    lv5Trait: '+20% Range',
    desc: 'Pair of bronze skirmishers backing up the Shield Wall.',
  },
  spartan_captain: {
    id: 'spartan_captain',
    faction: 'solar',
    name: 'Golden Captain',
    primaryRole: 'tank',
    roleTag: 'Tank',
    manaCost: 4,
    kind: 'unit',
    unitKind: 'orc',
    walkSpriteKey: 'spartan_captain_walk',
    attackSpriteKey: 'spartan_captain_attack',
    fallbackWalkKey: 'unit_guard_walk',
    fallbackAttackKey: 'unit_guard_attack',
    placeholderTint: 'sepia(0.75) saturate(2.5) brightness(1.1)',
    accentColor: '#f5b942',
    spawnCount: 1,
    baseHp: 405,
    baseDamage: 46,
    speed: 74,
    attackRange: 50,
    sightRange: 200,
    attackCooldown: 0.96,
    mass: 3.1,
    radius: 21,
    drawSize: 62,
    splashRadius: 56,
    knockbackForce: 110,
    unlockCost: { coins: 135, gems: 2 },
    upgradeCosts: [
      { coins: 55, gems: 1 },
      { coins: 110, gems: 2 },
      { coins: 180, gems: 3 },
      { coins: 280, gems: 5 },
    ],
    lv3Trait: '+20% Atk Speed',
    lv5Trait: '+30% Cleave radius',
    desc: 'Plumed officer anchoring linked Spartans with heavy slashes.',
    ascended: {
      name: 'Solar Strategos',
      pairedRelicId: 'relic_bronze_aegis',
      walkSpriteKey: 'asc_strategos_walk',
      attackSpriteKey: 'asc_strategos_attack',
      aspectA: {
        id: 'A',
        name: 'Sunburst Spear',
        shortTag: '3rd-Hit Shockwave',
        desc: 'Sunburst Spear: Every 3rd melee strike unleashes a 95px golden sunburst shockwave (85% DMG) + Armor Shatter (3s).',
      },
      aspectB: {
        id: 'B',
        name: 'Phalanx Bulwark',
        shortTag: '+Armor Aura',
        desc: 'Phalanx Bulwark: Extends Shield Wall link radius to 135px and grants linked allies +12% Armor (0.65 cap).',
      },
    },
  },
  spartan_chariot: {
    id: 'spartan_chariot',
    faction: 'solar',
    name: 'Sun Chariot',
    primaryRole: 'striker',
    traits: ['siege', 'charge'],
    roleTag: 'Striker',
    manaCost: 5,
    kind: 'unit',
    unitKind: 'sapper',
    walkSpriteKey: 'spartan_chariot_walk',
    attackSpriteKey: 'spartan_chariot_attack',
    fallbackWalkKey: 'enemy_boss_walk',
    fallbackAttackKey: 'enemy_boss_attack',
    placeholderTint: 'sepia(0.8) saturate(2.2) brightness(1.12)',
    accentColor: '#f5b942',
    spawnCount: 1,
    baseHp: 600,
    baseDamage: 75,
    speed: 112,
    attackRange: 52,
    sightRange: 170,
    attackCooldown: 1.15,
    mass: 4.8,
    radius: 25,
    drawSize: 74,
    splashRadius: 72,
    knockbackForce: 165,
    isCharger: true,
    isMounted: true,
    targetGateOnly: true,
    unlockCost: { coins: 165, gems: 3 },
    upgradeCosts: [
      { coins: 65, gems: 1 },
      { coins: 125, gems: 2 },
      { coins: 205, gems: 3 },
      { coins: 310, gems: 5 },
    ],
    lv3Trait: '+35% Damage vs Gates',
    lv5Trait: 'Charge impact stuns 0.9s',
    desc: 'Gallops straight toward the Enemy Gate, building momentum to scatter crowds.',
  },
  spartan_ballista: {
    id: 'spartan_ballista',
    faction: 'solar',
    name: 'Sun Ballista',
    primaryRole: 'ranged',
    traits: ['piercing'],
    roleTag: 'Ranged',
    manaCost: 5,
    kind: 'unit',
    unitKind: 'archer',
    walkSpriteKey: 'spartan_ballista_walk',
    attackSpriteKey: 'spartan_ballista_attack',
    fallbackWalkKey: 'enemy_archer_walk',
    fallbackAttackKey: 'enemy_archer_attack',
    placeholderTint: 'sepia(0.75) saturate(2.4) brightness(1.06)',
    accentColor: '#f5b942',
    spawnCount: 1,
    baseHp: 245,
    baseDamage: 68,
    speed: 52,
    attackRange: 270,
    sightRange: 295,
    attackCooldown: 1.65,
    mass: 3.0,
    radius: 21,
    drawSize: 74,
    isRanged: true,
    isPiercing: true,
    unlockCost: { coins: 185, gems: 3 },
    upgradeCosts: [
      { coins: 65, gems: 1 },
      { coins: 130, gems: 2 },
      { coins: 215, gems: 3 },
      { coins: 320, gems: 5 },
    ],
    lv3Trait: '+25% Damage',
    lv5Trait: '+25% Damage vs Gates',
    desc: 'Heavy siege bolt pierces straight through up to 3 enemies.',
  },
  spartan_flare: {
    id: 'spartan_flare',
    faction: 'solar',
    name: 'Solar Flare',
    primaryRole: 'spell',
    traits: ['aoe'],
    roleTag: 'Spell',
    manaCost: 3,
    kind: 'spell',
    spellIcon: 'sun',
    spellSpriteKey: 'spell_spartan_flare',
    accentColor: '#f5b942',
    spawnCount: 1,
    baseHp: 0,
    baseDamage: 98,
    speed: 0,
    attackRange: 0,
    sightRange: 0,
    attackCooldown: 0,
    mass: 0,
    radius: 0,
    drawSize: 0,
    spellRadius: 142,
    unlockCost: { coins: 130, gems: 2 },
    upgradeCosts: [
      { coins: 55, gems: 1 },
      { coins: 110, gems: 2 },
      { coins: 180, gems: 3 },
      { coins: 280, gems: 5 },
    ],
    lv3Trait: '+0.8s Stun duration (2.4s)',
    lv5Trait: '+30% Damage',
    desc: 'Stuns foes (1.6s), shatters armor (4.0s), and grants allies +18% Haste (3s)!',
  },
  spartan_turret: {
    id: 'spartan_turret',
    faction: 'solar',
    name: 'Sunfire Turret',
    primaryRole: 'building',
    roleTag: 'Building',
    manaCost: 4,
    kind: 'building',
    buildingKind: 'splash',
    buildingSpriteKey: 'bldg_spartan_turret',
    buildingFallbackSpriteKey: 'tower_bombard_lv3',
    buildingDuration: 26,
    buildingPulseInterval: 1.75,
    accentColor: '#f5b942',
    spawnCount: 1,
    baseHp: 510,
    baseDamage: 56,
    speed: 0,
    attackRange: 235,
    sightRange: 235,
    attackCooldown: 1.75,
    mass: 10,
    radius: 27,
    drawSize: 72,
    splashRadius: 72,
    knockbackForce: 110,
    isRanged: true,
    unlockCost: { coins: 145, gems: 2 },
    upgradeCosts: [
      { coins: 55, gems: 1 },
      { coins: 115, gems: 2 },
      { coins: 185, gems: 3 },
      { coins: 285, gems: 5 },
    ],
    lv3Trait: 'Shatters armor (+20% dmg taken, 4s)',
    lv5Trait: '+25% Blast radius',
    desc: 'Blasts swarming foes with golden AoE bolts and knockback (26s).',
  },
  spartan_oracle: {
    id: 'spartan_oracle',
    faction: 'solar',
    name: 'Sun-Herald Oracle',
    primaryRole: 'support',
    roleTag: 'Support',
    manaCost: 4,
    kind: 'unit',
    unitKind: 'archer',
    walkSpriteKey: 'spartan_oracle_walk',
    attackSpriteKey: 'spartan_oracle_attack',
    fallbackWalkKey: 'spartan_hoplite_walk',
    fallbackAttackKey: 'spartan_hoplite_attack',
    accentColor: '#f5b942',
    spawnCount: 1,
    baseHp: 310,
    baseDamage: 34,
    speed: 74,
    attackRange: 145,
    sightRange: 195,
    attackCooldown: 1.05,
    mass: 1.8,
    radius: 18,
    drawSize: 56,
    isRanged: true,
    requiresHallLevel: 4,
    upgradeCosts: [
      { coins: 55, gems: 1 },
      { coins: 110, gems: 2 },
      { coins: 185, gems: 3 },
      { coins: 290, gems: 5 },
    ],
    lv3Trait: 'Attacks pulse +15% Haste (2s) to nearby allies',
    lv5Trait: '+25% Armor',
    desc: 'Mid-range solar herald extending Shield Wall to 145px and shattering armor.',
  },
  // ===== Orcs (8) =====
  goblin_swarm: {
    id: 'goblin_swarm',
    faction: 'orcs',
    name: 'Goblin Mob',
    primaryRole: 'swarm',
    roleTag: 'Swarm ×4',
    manaCost: 2,
    kind: 'unit',
    unitKind: 'goblin',
    walkSpriteKey: 'enemy_goblin_walk',
    attackSpriteKey: 'enemy_goblin_attack',
    fallbackWalkKey: 'enemy_goblin_walk',
    fallbackAttackKey: 'enemy_goblin_attack',
    accentColor: '#c8523b',
    spawnCount: 4,
    baseHp: 66,
    baseDamage: 16,
    speed: 108,
    attackRange: 38,
    sightRange: 180,
    attackCooldown: 0.72,
    mass: 0.7,
    radius: 14,
    drawSize: 48,
    knockbackForce: 28,
    upgradeCosts: [
      { coins: 35, gems: 0 },
      { coins: 75, gems: 1 },
      { coins: 135, gems: 2 },
      { coins: 220, gems: 4 },
    ],
    lv3Trait: 'Count: ×4 → ×5',
    lv5Trait: '+18% Move & Atk Speed',
    desc: 'Cheap fast skirmishers that overwhelm lone targets.',
  },
  crossbow: {
    id: 'crossbow',
    faction: 'orcs',
    name: 'Crossbow Ranger',
    primaryRole: 'ranged',
    roleTag: 'Ranged',
    manaCost: 3,
    kind: 'unit',
    unitKind: 'archer',
    walkSpriteKey: 'enemy_archer_walk',
    attackSpriteKey: 'enemy_archer_attack',
    fallbackWalkKey: 'enemy_archer_walk',
    fallbackAttackKey: 'enemy_archer_attack',
    accentColor: '#c8523b',
    spawnCount: 1,
    baseHp: 142,
    baseDamage: 34,
    speed: 74,
    attackRange: 215,
    sightRange: 250,
    attackCooldown: 1.05,
    mass: 1.0,
    radius: 16,
    drawSize: 54,
    isRanged: true,
    upgradeCosts: [
      { coins: 45, gems: 0 },
      { coins: 90, gems: 1 },
      { coins: 160, gems: 2 },
      { coins: 260, gems: 4 },
    ],
    lv3Trait: '+25% Damage',
    lv5Trait: '+20% Range',
    desc: 'Reliable backline shooter that shreds approaching waves.',
  },
  sapper_duo: {
    id: 'sapper_duo',
    faction: 'orcs',
    name: 'Powder Sappers',
    primaryRole: 'striker',
    traits: ['siege'],
    roleTag: 'Striker ×2',
    manaCost: 3,
    kind: 'unit',
    unitKind: 'sapper',
    walkSpriteKey: 'enemy_sapper_walk',
    attackSpriteKey: 'enemy_sapper_attack',
    fallbackWalkKey: 'enemy_sapper_walk',
    fallbackAttackKey: 'enemy_sapper_attack',
    accentColor: '#c8523b',
    spawnCount: 2,
    baseHp: 118,
    baseDamage: 178,
    speed: 116,
    attackRange: 44,
    sightRange: 120,
    attackCooldown: 0.65,
    mass: 1.0,
    radius: 15,
    drawSize: 52,
    splashRadius: 78,
    knockbackForce: 120,
    isSapper: true,
    targetGateOnly: true,
    unlockCost: { coins: 115, gems: 2 },
    upgradeCosts: [
      { coins: 50, gems: 0 },
      { coins: 100, gems: 1 },
      { coins: 170, gems: 2 },
      { coins: 270, gems: 4 },
    ],
    lv3Trait: '+30% Blast radius',
    lv5Trait: '+20% Move Speed',
    desc: 'Sprints straight at the Enemy Gate for massive blast damage.',
  },
  orc_brute: {
    id: 'orc_brute',
    faction: 'orcs',
    name: 'Iron Brute',
    primaryRole: 'tank',
    roleTag: 'Tank',
    manaCost: 5,
    kind: 'unit',
    unitKind: 'orc',
    walkSpriteKey: 'enemy_orc_walk',
    attackSpriteKey: 'enemy_orc_attack',
    fallbackWalkKey: 'enemy_orc_walk',
    fallbackAttackKey: 'enemy_orc_attack',
    accentColor: '#c8523b',
    spawnCount: 1,
    baseHp: 525,
    baseDamage: 68,
    speed: 56,
    attackRange: 50,
    sightRange: 200,
    attackCooldown: 1.25,
    mass: 3.8,
    radius: 23,
    drawSize: 66,
    splashRadius: 62,
    knockbackForce: 135,
    unlockCost: { coins: 155, gems: 3 },
    upgradeCosts: [
      { coins: 60, gems: 0 },
      { coins: 115, gems: 1 },
      { coins: 190, gems: 3 },
      { coins: 300, gems: 5 },
    ],
    lv3Trait: '+45% Knockback',
    lv5Trait: '+25% Cleave radius',
    desc: 'Heavy axe-cleaver that shoves enemy swarms backward.',
    ascended: {
      name: 'Ironjaw Juggernaut',
      pairedRelicId: 'relic_iron_war_drum',
      walkSpriteKey: 'asc_juggernaut_walk',
      attackSpriteKey: 'asc_juggernaut_attack',
      aspectA: {
        id: 'A',
        name: 'Earthshaker Slam',
        shortTag: '3rd-Hit Stun',
        desc: 'Earthshaker Slam: Every 3rd melee hit triggers an 88px ground slam (75% DMG, 0.6s stun, +40% knockback).',
      },
      aspectB: {
        id: 'B',
        name: 'Bloodfury War-Chief',
        shortTag: 'Rampage + Haste',
        desc: 'Bloodfury War-Chief: Spawns with 1 Rampage stack and radiates a +12% Attack Speed aura (135px) to nearby Orc/Rampage allies.',
      },
    },
  },
  warlord: {
    id: 'warlord',
    faction: 'orcs',
    name: 'Siege Champion',
    primaryRole: 'tank',
    roleTag: 'Tank',
    manaCost: 6,
    kind: 'unit',
    unitKind: 'boss',
    walkSpriteKey: 'enemy_boss_walk',
    attackSpriteKey: 'enemy_boss_attack',
    fallbackWalkKey: 'enemy_boss_walk',
    fallbackAttackKey: 'enemy_boss_attack',
    accentColor: '#c8523b',
    spawnCount: 1,
    baseHp: 1090,
    baseDamage: 98,
    speed: 50,
    attackRange: 58,
    sightRange: 215,
    attackCooldown: 1.45,
    mass: 6.5,
    radius: 30,
    drawSize: 88,
    splashRadius: 92,
    knockbackForce: 175,
    isBoss: true,
    unlockCost: { coins: 220, gems: 4 },
    upgradeCosts: [
      { coins: 75, gems: 1 },
      { coins: 145, gems: 2 },
      { coins: 235, gems: 4 },
      { coins: 350, gems: 6 },
    ],
    lv3Trait: 'Hammer shockwave stuns 0.7s',
    lv5Trait: '+30% Damage vs Gates',
    desc: 'Armored juggernaut whose warhammer slams shake the lane.',
  },
  barrel_roll: {
    id: 'barrel_roll',
    faction: 'orcs',
    name: 'Barrel Roll',
    primaryRole: 'spell',
    traits: ['aoe'],
    roleTag: 'Spell',
    manaCost: 2,
    kind: 'spell',
    spellIcon: 'keg',
    spellSpriteKey: 'spell_barrel_roll',
    accentColor: '#c8523b',
    spawnCount: 1,
    baseHp: 0,
    baseDamage: 86,
    speed: 0,
    attackRange: 0,
    sightRange: 0,
    attackCooldown: 0,
    mass: 0,
    radius: 0,
    drawSize: 0,
    spellRadius: 118,
    unlockCost: { coins: 100, gems: 2 },
    upgradeCosts: [
      { coins: 45, gems: 0 },
      { coins: 90, gems: 1 },
      { coins: 160, gems: 2 },
      { coins: 255, gems: 4 },
    ],
    lv3Trait: 'Goblin Count: ×2 → ×3',
    lv5Trait: '+30% Damage',
    desc: 'Bowls foes back and pops 2 Goblin Raiders (3 at 3★) onto the spot!',
  },
  orc_hut: {
    id: 'orc_hut',
    faction: 'orcs',
    name: 'Goblin War-Hut',
    primaryRole: 'building',
    roleTag: 'Building',
    manaCost: 4,
    kind: 'building',
    buildingKind: 'spawner',
    buildingSpriteKey: 'bldg_orc_hut',
    buildingFallbackSpriteKey: 'tower_barracks_lv3',
    buildingDuration: 28,
    buildingPulseInterval: 6.5,
    accentColor: '#c8523b',
    spawnCount: 2,
    baseHp: 485,
    baseDamage: 2,
    speed: 0,
    attackRange: 0,
    sightRange: 0,
    attackCooldown: 6.5,
    mass: 10,
    radius: 28,
    drawSize: 74,
    unlockCost: { coins: 125, gems: 2 },
    upgradeCosts: [
      { coins: 50, gems: 1 },
      { coins: 105, gems: 2 },
      { coins: 175, gems: 3 },
      { coins: 275, gems: 5 },
    ],
    lv3Trait: 'First wave: ×2 → ×3 Goblins',
    lv5Trait: 'Pops 2 Goblins when destroyed',
    desc: 'Deploys 2 Goblin Raiders every 6.5s down its lane (28s).',
  },
  orc_bombardier: {
    id: 'orc_bombardier',
    faction: 'orcs',
    name: 'Keg Bombardier',
    primaryRole: 'ranged',
    traits: ['aoe'],
    roleTag: 'Ranged',
    manaCost: 4,
    kind: 'unit',
    unitKind: 'archer',
    walkSpriteKey: 'orc_bombardier_walk',
    attackSpriteKey: 'orc_bombardier_attack',
    fallbackWalkKey: 'enemy_archer_walk',
    fallbackAttackKey: 'enemy_archer_attack',
    accentColor: '#c8523b',
    spawnCount: 1,
    baseHp: 215,
    baseDamage: 48,
    speed: 68,
    attackRange: 225,
    sightRange: 255,
    attackCooldown: 1.45,
    mass: 1.4,
    radius: 18,
    drawSize: 56,
    splashRadius: 76,
    knockbackForce: 110,
    isRanged: true,
    requiresHallLevel: 4,
    upgradeCosts: [
      { coins: 55, gems: 1 },
      { coins: 110, gems: 2 },
      { coins: 185, gems: 3 },
      { coins: 290, gems: 5 },
    ],
    lv3Trait: '+25% Blast radius',
    lv5Trait: '+25% Damage & +25% vs Gates',
    desc: 'Lobs heavy powder-keg mortar shells that blast and scatter enemy packs.',
  },
  // ===== Wizards (8) =====
  wiz_sparks: {
    id: 'wiz_sparks',
    faction: 'pyre',
    name: 'Fire Imps',
    primaryRole: 'swarm',
    roleTag: 'Swarm ×4',
    manaCost: 2,
    kind: 'unit',
    unitKind: 'goblin',
    walkSpriteKey: 'wiz_imp_walk',
    attackSpriteKey: 'wiz_imp_attack',
    fallbackWalkKey: 'enemy_goblin_walk',
    fallbackAttackKey: 'enemy_goblin_attack',
    placeholderTint: 'hue-rotate(-72deg) saturate(1.9) brightness(1.08)',
    accentColor: '#b388ff',
    spawnCount: 4,
    baseHp: 62,
    baseDamage: 17,
    speed: 112,
    attackRange: 40,
    sightRange: 185,
    attackCooldown: 0.7,
    mass: 0.7,
    radius: 14,
    drawSize: 44,
    knockbackForce: 28,
    upgradeCosts: [
      { coins: 35, gems: 0 },
      { coins: 75, gems: 1 },
      { coins: 135, gems: 2 },
      { coins: 220, gems: 4 },
    ],
    lv3Trait: 'Count: ×4 → ×5',
    lv5Trait: '+15% Damage',
    desc: 'Cheap spell-charging imps that trigger Spellfire combos.',
  },
  wiz_pyro: {
    id: 'wiz_pyro',
    faction: 'pyre',
    name: 'Fire Mage',
    primaryRole: 'ranged',
    traits: ['aoe'],
    roleTag: 'Ranged',
    manaCost: 3,
    kind: 'unit',
    unitKind: 'archer',
    walkSpriteKey: 'wiz_mage_walk',
    attackSpriteKey: 'wiz_mage_attack',
    fallbackWalkKey: 'enemy_archer_walk',
    fallbackAttackKey: 'enemy_archer_attack',
    placeholderTint: 'hue-rotate(-135deg) saturate(1.75) brightness(1.1)',
    accentColor: '#b388ff',
    spawnCount: 1,
    baseHp: 170,
    baseDamage: 44,
    speed: 72,
    attackRange: 215,
    sightRange: 255,
    attackCooldown: 1.0,
    mass: 0.95,
    radius: 16,
    drawSize: 54,
    splashRadius: 58,
    isRanged: true,
    upgradeCosts: [
      { coins: 45, gems: 0 },
      { coins: 95, gems: 1 },
      { coins: 165, gems: 2 },
      { coins: 265, gems: 4 },
    ],
    lv3Trait: '+25% Damage',
    lv5Trait: '+25% Blast radius',
    desc: 'Hurls cartoon fireballs that super-charge at 3 Ember Orbs.',
    ascended: {
      name: 'Archmage of the Pyre',
      pairedRelicId: 'relic_phoenix_feather',
      walkSpriteKey: 'asc_archmage_walk',
      attackSpriteKey: 'asc_archmage_attack',
      aspectA: {
        id: 'A',
        name: 'Chain Inferno',
        shortTag: 'Chain + Ignite',
        desc: 'Chain Inferno: Fireballs chain secondary ember bolts (50% DMG) to 2 additional enemies within 130px and Ignite them.',
      },
      aspectB: {
        id: 'B',
        name: 'Phoenix Nova',
        shortTag: 'Heal + Burn Nova',
        desc: 'Phoenix Nova: On 3-Ember-Orb empowered cast, erupts an 85px Phoenix Nova (+12% Max HP heal to nearby allies + 3.5s Burn on foes).',
      },
    },
  },
  wiz_prism: {
    id: 'wiz_prism',
    faction: 'pyre',
    name: 'Arcane Prism',
    primaryRole: 'support',
    roleTag: 'Support',
    manaCost: 3,
    kind: 'unit',
    unitKind: 'archer',
    walkSpriteKey: 'wiz_prism_walk',
    attackSpriteKey: 'wiz_prism_attack',
    fallbackWalkKey: 'enemy_sapper_walk',
    fallbackAttackKey: 'enemy_sapper_attack',
    placeholderTint: 'hue-rotate(155deg) saturate(1.85) brightness(1.16)',
    accentColor: '#b388ff',
    spawnCount: 1,
    baseHp: 228,
    baseDamage: 30,
    speed: 64,
    attackRange: 195,
    sightRange: 235,
    attackCooldown: 1.1,
    mass: 1.3,
    radius: 17,
    drawSize: 52,
    isRanged: true,
    unlockCost: { coins: 120, gems: 2 },
    upgradeCosts: [
      { coins: 50, gems: 1 },
      { coins: 100, gems: 2 },
      { coins: 170, gems: 2 },
      { coins: 270, gems: 4 },
    ],
    lv3Trait: '+25% Damage',
    lv5Trait: '+20% Atk Speed',
    desc: 'Floating crystal mage feeding Spellfire charges to your deck.',
  },
  wiz_golem: {
    id: 'wiz_golem',
    faction: 'pyre',
    name: 'Ember Golem',
    primaryRole: 'tank',
    roleTag: 'Tank',
    manaCost: 5,
    kind: 'unit',
    unitKind: 'orc',
    walkSpriteKey: 'wiz_golem_walk',
    attackSpriteKey: 'wiz_golem_attack',
    fallbackWalkKey: 'enemy_orc_walk',
    fallbackAttackKey: 'enemy_orc_attack',
    placeholderTint: 'hue-rotate(-68deg) saturate(1.9) brightness(0.98)',
    accentColor: '#b388ff',
    spawnCount: 1,
    baseHp: 780,
    baseDamage: 88,
    speed: 70,
    attackRange: 50,
    sightRange: 195,
    attackCooldown: 1.05,
    mass: 4.8,
    radius: 26,
    drawSize: 70,
    splashRadius: 68,
    knockbackForce: 140,
    unlockCost: { coins: 170, gems: 3 },
    upgradeCosts: [
      { coins: 65, gems: 1 },
      { coins: 125, gems: 2 },
      { coins: 205, gems: 3 },
      { coins: 315, gems: 5 },
    ],
    lv3Trait: 'Stuns foes 0.6s on slam',
    lv5Trait: '+25% Armor',
    desc: 'Runic furnace tank whose 3-Charge slam scorches nearby foes.',
  },
  wiz_phoenix: {
    id: 'wiz_phoenix',
    faction: 'pyre',
    name: 'Phoenix Bot',
    primaryRole: 'striker',
    traits: ['river'],
    roleTag: 'Striker',
    manaCost: 6,
    kind: 'unit',
    unitKind: 'boss',
    walkSpriteKey: 'wiz_phoenix_walk',
    attackSpriteKey: 'wiz_phoenix_attack',
    fallbackWalkKey: 'enemy_boss_walk',
    fallbackAttackKey: 'enemy_boss_attack',
    placeholderTint: 'sepia(0.55) hue-rotate(-30deg) saturate(2.5) brightness(1.1)',
    accentColor: '#b388ff',
    spawnCount: 1,
    baseHp: 900,
    baseDamage: 90,
    speed: 62,
    attackRange: 64,
    sightRange: 225,
    attackCooldown: 1.35,
    mass: 5.2,
    radius: 29,
    drawSize: 82,
    splashRadius: 88,
    knockbackForce: 155,
    isBoss: true,
    ignoresRiver: true,
    unlockCost: { coins: 220, gems: 4 },
    upgradeCosts: [
      { coins: 75, gems: 1 },
      { coins: 145, gems: 2 },
      { coins: 235, gems: 4 },
      { coins: 350, gems: 6 },
    ],
    lv3Trait: 'Slam stuns 0.7s',
    lv5Trait: '+30% Damage vs Gates',
    desc: 'Glides effortlessly over the river unleashing fiery slams.',
  },
  wiz_fireball: {
    id: 'wiz_fireball',
    faction: 'pyre',
    name: 'Comet Strike',
    primaryRole: 'spell',
    traits: ['aoe'],
    roleTag: 'Spell',
    manaCost: 3,
    kind: 'spell',
    spellIcon: 'blast',
    spellSpriteKey: 'spell_wiz_meteor',
    accentColor: '#b388ff',
    spawnCount: 1,
    baseHp: 0,
    baseDamage: 118,
    speed: 0,
    attackRange: 0,
    sightRange: 0,
    attackCooldown: 0,
    mass: 0,
    radius: 0,
    drawSize: 0,
    spellRadius: 138,
    unlockCost: { coins: 140, gems: 2 },
    upgradeCosts: [
      { coins: 55, gems: 1 },
      { coins: 115, gems: 2 },
      { coins: 185, gems: 3 },
      { coins: 290, gems: 5 },
    ],
    lv3Trait: 'Ember patch: 3s → 5s',
    lv5Trait: '+35% Damage',
    desc: 'Drops a comet leaving an ember zone (flat + 2.2% Max HP/s; 1.1%/s vs Bosses)!',
  },
  wiz_manawell: {
    id: 'wiz_manawell',
    faction: 'pyre',
    name: 'Arcane Mana Well',
    primaryRole: 'building',
    roleTag: 'Building',
    manaCost: 5,
    kind: 'building',
    buildingKind: 'manawell',
    buildingSpriteKey: 'bldg_wiz_manawell',
    buildingFallbackSpriteKey: 'castle_spire_lv3',
    buildingDuration: 28,
    buildingPulseInterval: 5.5,
    accentColor: '#b388ff',
    spawnCount: 1,
    baseHp: 395,
    baseDamage: 1,
    speed: 0,
    attackRange: 220,
    sightRange: 220,
    attackCooldown: 5.5,
    mass: 10,
    radius: 26,
    drawSize: 74,
    unlockCost: { coins: 160, gems: 3 },
    upgradeCosts: [
      { coins: 60, gems: 1 },
      { coins: 120, gems: 2 },
      { coins: 195, gems: 3 },
      { coins: 300, gems: 5 },
    ],
    lv3Trait: 'Grants +2 Ember Charges per pulse',
    lv5Trait: 'Refunds +1 Mana when destroyed',
    desc: 'Generates +1 Mana every 5.5s & charges nearby Wizards (28s).',
  },
  wiz_arcanist: {
    id: 'wiz_arcanist',
    faction: 'pyre',
    name: 'Void Arcanist',
    primaryRole: 'ranged',
    roleTag: 'Ranged',
    manaCost: 4,
    kind: 'unit',
    unitKind: 'archer',
    walkSpriteKey: 'wiz_arcanist_walk',
    attackSpriteKey: 'wiz_arcanist_attack',
    fallbackWalkKey: 'wiz_mage_walk',
    fallbackAttackKey: 'wiz_mage_attack',
    accentColor: '#b388ff',
    spawnCount: 1,
    baseHp: 180,
    baseDamage: 44,
    speed: 70,
    attackRange: 230,
    sightRange: 260,
    attackCooldown: 1.15,
    mass: 1.1,
    radius: 16,
    drawSize: 56,
    isRanged: true,
    requiresHallLevel: 4,
    upgradeCosts: [
      { coins: 55, gems: 1 },
      { coins: 110, gems: 2 },
      { coins: 185, gems: 3 },
      { coins: 290, gems: 5 },
    ],
    lv3Trait: 'Chains to +1 extra enemy',
    lv5Trait: 'Chain: 50%→61% DMG & +15% Range',
    desc: 'Astral mage whose bolts chain between foes and scorch burning targets.',
  },
};

export const AWAKENABLE_CARD_IDS: CardId[] = [...SAVE_AWAKENABLE_CARD_IDS];

export function isCardAwakened(
  cardId: CardId,
  save: Pick<SaveDataV1, 'awakenedCards' | 'cardLevels'>
): boolean {
  return (
    Boolean(save.awakenedCards?.includes(cardId)) &&
    (save.cardLevels?.[cardId] ?? 1) >= 5 &&
    Boolean(CARD_DEFS[cardId]?.ascended)
  );
}

export function canAwakenCard(
  cardId: CardId,
  save: SaveDataV1
): { eligible: boolean; reason?: string } {
  const def = CARD_DEFS[cardId];
  const asc = def?.ascended;
  if (!def || !asc) {
    return { eligible: false, reason: 'This card cannot be Awakened.' };
  }
  if (!save.unlockedCards?.includes(cardId)) {
    return { eligible: false, reason: 'Card not yet unlocked.' };
  }
  if (save.awakenedCards?.includes(cardId)) {
    return { eligible: false, reason: 'Already Awakened.' };
  }
  if ((save.cardLevels?.[cardId] ?? 1) < 5) {
    return { eligible: false, reason: 'Requires 5★.' };
  }
  if (!(asc.pairedRelicId in (save.ownedRelics ?? {}))) {
    const relicName = getRelicDefById(asc.pairedRelicId)?.name ?? 'Paired Relic';
    return { eligible: false, reason: `Requires ${relicName} Relic.` };
  }
  const res = save.resources;
  if (
    res.coins < CARD_AWAKENING_COST.coins ||
    res.wood < CARD_AWAKENING_COST.wood ||
    res.stone < CARD_AWAKENING_COST.stone ||
    res.gems < CARD_AWAKENING_COST.gems
  ) {
    return { eligible: false, reason: 'Insufficient resources.' };
  }
  return { eligible: true };
}

export function getCardAspectChoice(
  cardId: CardId,
  save: Pick<SaveDataV1, 'cardAspectChoice'>
): 'A' | 'B' {
  return save.cardAspectChoice?.[cardId] === 'B' ? 'B' : 'A';
}

export function getEffectiveCardDisplay(
  cardId: CardId,
  save: Pick<SaveDataV1, 'awakenedCards' | 'cardAspectChoice' | 'cardLevels'>
): {
  name: string;
  walkSpriteKey: string | undefined;
  attackSpriteKey: string | undefined;
  isAwakened: boolean;
  aspect: 'A' | 'B';
} {
  const def = CARD_DEFS[cardId];
  const awakened = isCardAwakened(cardId, save);
  const aspect = getCardAspectChoice(cardId, save);
  if (awakened && def?.ascended) {
    return {
      name: def.ascended.name,
      walkSpriteKey: def.ascended.walkSpriteKey,
      attackSpriteKey: def.ascended.attackSpriteKey,
      isAwakened: true,
      aspect,
    };
  }
  return {
    name: def?.name ?? cardId,
    walkSpriteKey: def?.walkSpriteKey,
    attackSpriteKey: def?.attackSpriteKey,
    isAwakened: false,
    aspect,
  };
}

export interface ComputedCardStats {
  hp: number;
  damage: number;
  spawnCount: number;
  speed: number;
  attackRange: number;
  attackCooldown: number;
  splashRadius: number;
  knockbackForce: number;
  spellRadius: number;
  freezeDuration: number;
  firstHitShield: boolean;
  armorPct: number;
  gateDmgMult: number;
  stunOnHit: number;
  chargeStunDur: number;
}

export function getCardUpgradeCostWithDiscount(
  cardId: CardId,
  level: number,
  save: SaveDataV1
): { coins: number; gems: number } | null {
  const def = CARD_DEFS[cardId];
  const lv = Math.floor(level);
  if (!def || lv < 1 || lv >= 5) return null;
  const base = def.upgradeCosts[lv - 1];
  if (!base) return null;
  if ((save.factionMasteryLevels?.[def.faction] ?? 1) >= 2) {
    return {
      coins: Math.round(base.coins * 0.85),
      gems: base.gems,
    };
  }
  return { ...base };
}

export function getCardStatsAtLevel(cardId: CardId, level: number): ComputedCardStats {
  const def = CARD_DEFS[cardId];
  const lv = Math.max(1, Math.min(5, Math.floor(level)));
  const scale = 1 + (lv - 1) * 0.18;
  const lv3 = lv >= 3;
  const lv5 = lv >= 5;

  let hp = Math.round(def.baseHp * scale);
  let damage = Math.round(def.baseDamage * scale);
  let spawnCount = def.spawnCount;
  let speed = def.speed;
  let attackRange = def.attackRange;
  let attackCooldown = def.attackCooldown;
  let splashRadius = def.splashRadius ?? 0;
  let knockbackForce = def.knockbackForce ?? 40;
  let spellRadius = def.spellRadius ?? 120;
  let freezeDuration = def.spellFreezeDuration ?? 0;
  let firstHitShield = false;
  let armorPct = 0;
  let gateDmgMult = 1;
  let stunOnHit = 0;
  let chargeStunDur = 0;

  if (cardId === 'guard') {
    if (lv3) firstHitShield = true;
    if (lv5) armorPct = 0.25;
  } else if (cardId === 'goblin_swarm' || cardId === 'squire_trio') {
    if (lv3) spawnCount = 5;
    if (lv5) {
      speed = Math.round(speed * 1.18);
      attackCooldown = attackCooldown / 1.18;
    }
  } else if (cardId === 'elf_sprites') {
    if (lv3) spawnCount = 5;
    if (lv5) speed = Math.round(speed * 1.2);
  } else if (cardId === 'wiz_sparks') {
    if (lv3) spawnCount = 5;
    if (lv5) damage = Math.round(damage * 1.15);
  } else if (cardId === 'crossbow' || cardId === 'elf_archer' || cardId === 'spartan_javelin') {
    if (lv3) damage = Math.round(damage * 1.25);
    if (lv5) attackRange = Math.round(attackRange * 1.2);
  } else if (cardId === 'orc_brute') {
    if (lv3) knockbackForce = Math.round(knockbackForce * 1.45);
    if (lv5) splashRadius = Math.round(splashRadius * 1.25);
  } else if (cardId === 'sapper_duo') {
    if (lv3) splashRadius = Math.round(splashRadius * 1.3);
    if (lv5) speed = Math.round(speed * 1.2);
  } else if (cardId === 'arrow_rain') {
    if (lv3) spellRadius = Math.round(spellRadius * 1.22);
    if (lv5) damage = Math.round(damage * 1.3);
  } else if (cardId === 'frost_nova') {
    if (lv3) freezeDuration += 0.8;
    if (lv5) damage = Math.round(damage * 1.35);
  } else if (cardId === 'warlord' || cardId === 'wiz_phoenix') {
    if (lv3) stunOnHit = 0.7;
    if (lv5) gateDmgMult = 1.3;
  } else if (cardId === 'sun_knight') {
    if (lv3) chargeStunDur = 0.8;
    if (lv5) armorPct = 0.25;
  } else if (cardId === 'wiz_golem' || cardId === 'elf_treant') {
    if (lv3) stunOnHit = 0.6;
    if (lv5) armorPct = 0.25;
  } else if (cardId === 'elf_stag') {
    if (lv3) chargeStunDur = 0.7;
    if (lv5) speed = Math.round(speed * 1.2);
  } else if (cardId === 'spartan_hoplites') {
    if (lv3) firstHitShield = true;
    if (lv5) armorPct = 0.25;
  } else if (cardId === 'spartan_chariot') {
    if (lv3) gateDmgMult = 1.35;
    if (lv5) chargeStunDur = 0.9;
  } else if (cardId === 'spartan_ballista') {
    if (lv3) damage = Math.round(damage * 1.25);
    if (lv5) gateDmgMult = 1.25;
  } else if (cardId === 'royal_cleric') {
    if (lv5) damage = Math.round(damage * 1.25);
  } else if (cardId === 'elf_dancer') {
    if (lv3) attackCooldown = attackCooldown / 1.18;
    if (lv5) damage = Math.round(damage * 1.18);
  } else if (cardId === 'wiz_prism') {
    if (lv3) damage = Math.round(damage * 1.25);
    if (lv5) attackCooldown = attackCooldown / 1.2;
  } else if (cardId === 'spartan_captain') {
    if (lv3) attackCooldown = attackCooldown / 1.2;
    if (lv5) splashRadius = Math.round(splashRadius * 1.3);
  } else if (cardId === 'wiz_pyro') {
    if (lv3) damage = Math.round(damage * 1.25);
    if (lv5) splashRadius = Math.round(splashRadius * 1.25);
  } else if (cardId === 'barrel_roll' || cardId === 'elf_volley' || cardId === 'spartan_flare') {
    if (lv5) damage = Math.round(damage * 1.3);
  } else if (cardId === 'wiz_fireball') {
    if (lv5) damage = Math.round(damage * 1.35);
  } else if (cardId === 'human_shrine') {
    if (lv5) attackRange = Math.round(attackRange * 1.25);
  } else if (cardId === 'elf_watchtower') {
    if (lv5) attackCooldown = attackCooldown / 1.25;
  } else if (cardId === 'spartan_turret') {
    if (lv5) splashRadius = Math.round(splashRadius * 1.25);
  } else if (cardId === 'human_arbalest') {
    if (lv3) damage = Math.round(damage * 1.25);
    if (lv5) {
      knockbackForce = Math.round(knockbackForce * 1.25);
      attackRange = Math.round(attackRange * 1.2);
    }
  } else if (cardId === 'elf_shadow_archer') {
    if (lv5) attackCooldown = attackCooldown / 1.22;
  } else if (cardId === 'spartan_oracle') {
    if (lv5) armorPct = 0.25;
  } else if (cardId === 'orc_bombardier') {
    if (lv3) splashRadius = Math.round(splashRadius * 1.25);
    if (lv5) {
      damage = Math.round(damage * 1.25);
      gateDmgMult = 1.25;
    }
  } else if (cardId === 'wiz_arcanist') {
    if (lv5) attackRange = Math.round(attackRange * 1.15);
  }

  return {
    hp,
    damage,
    spawnCount,
    speed,
    attackRange,
    attackCooldown,
    splashRadius,
    knockbackForce,
    spellRadius,
    freezeDuration,
    firstHitShield,
    armorPct,
    gateDmgMult,
    stunOnHit,
    chargeStunDur,
  };
}

export type ArenaMechanicId =
  | 'sylvan_glade'
  | 'solar_beam'
  | 'marsh_mire'
  | 'arcane_leyline';

export interface ArenaMechanicDef {
  id: ArenaMechanicId;
  name: string;
  desc: string;
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const trunc = Math.trunc(value);
  const abs = Math.abs(trunc);
  const sign = trunc < 0 && abs > 0 ? '-' : '';
  if (abs < 1_000) return `${sign}${abs}`;
  if (abs < 10_000) return `${sign}${(Math.floor(abs / 100) / 10).toFixed(1)}k`;
  if (abs < 1_000_000) return `${sign}${Math.floor(abs / 1000)}k`;
  return `${sign}${(Math.floor(abs / 100_000) / 10).toFixed(1)}M`;
}

export interface LaneSpawnCluster {
  lane: 0 | 1; // 0 = left lane, 1 = right lane
  enemyType: EnemyType;
  count: number;
  delay: number;
  interval: number;
}

export interface GeneratedLaneWave {
  waveNumber: number;
  title: string;
  isMiniboss: boolean;
  isBoss: boolean;
  lockedLane: 0 | 1 | null;
  gateHp: number;
  hpScale: number;
  dmgScale: number;
  speedScale: number;
  heavyArmorPct: number;
  towerLanes: Array<0 | 1>;
  clusters: LaneSpawnCluster[];
  waveReward: Resources;
  bossChestReward: Resources | null;
}

export function getLockedLaneForWave(
  expId: ExpeditionId,
  waveNumber: number
): 0 | 1 | null {
  const w = Math.max(1, Math.floor(waveNumber));
  if (expId === 'elven_greatwood') return w <= 2 ? 1 : null;
  if (expId === 'spartan_sun_gorge') return w === 1 ? 0 : null;
  return null;
}

export function getCheckpointBaselineSummary(wave: number): {
  dmgHpLv: number;
  manaKeepLv: number;
  label: string;
} | null {
  const tier = Math.floor(Math.max(0, wave) / 10);
  if (tier <= 0) return null;
  const dmgHpLv = Math.min(MAX_PERK_LEVEL, tier * 2);
  const manaKeepLv = Math.min(MAX_PERK_LEVEL, tier);
  return {
    dmgHpLv,
    manaKeepLv,
    label: `Lv.${dmgHpLv} DMG/HP · Lv.${manaKeepLv} Mana/Keep + 1 Boss Draft`,
  };
}

const EXPEDITION_POWER_MULT: Record<ExpeditionId, number> = {
  elven_greatwood: 1.0,
  spartan_sun_gorge: 1.25,
  orc_war_marsh: 1.55,
  wizard_ember_spire: 1.9,
};

export const WORLD_ORDER: ExpeditionId[] = [
  'elven_greatwood',
  'spartan_sun_gorge',
  'orc_war_marsh',
  'wizard_ember_spire',
];

export const WORLD_LOOT_MULT: Record<ExpeditionId, number> = {
  elven_greatwood: 1.0,
  spartan_sun_gorge: 1.3,
  orc_war_marsh: 1.65,
  wizard_ember_spire: 2.05,
};

export function getWorldNumber(expId: ExpeditionId): number {
  const idx = WORLD_ORDER.indexOf(expId);
  return idx >= 0 ? idx + 1 : 1;
}

export function isWorldUnlocked(
  expId: ExpeditionId,
  bestWaves: Record<ExpeditionId, number>
): boolean {
  const idx = WORLD_ORDER.indexOf(expId);
  if (idx <= 0) return true;
  const prevId = WORLD_ORDER[idx - 1];
  return (bestWaves[prevId] ?? 0) >= 20;
}

export function getWorldUnlockRequirement(expId: ExpeditionId): string | null {
  const idx = WORLD_ORDER.indexOf(expId);
  if (idx <= 0) return null;
  const prevId = WORLD_ORDER[idx - 1];
  return `Beat World ${idx} (${EXPEDITIONS[prevId].name}) Wave 20`;
}

export interface ExpeditionUnlockGrants {
  factions: FactionId[];
  commanders: CommanderId[];
  cards: CardId[];
}

export function getExpeditionMilestoneUnlocks(
  expeditionId: ExpeditionId,
  bestWave: number,
  stats?: { gatesBroken?: number; critsTriggered?: number; spellsCast?: number }
): ExpeditionUnlockGrants {
  const factions: FactionId[] = [];
  const commanders: CommanderId[] = [];
  const cards: CardId[] = [];

  if (bestWave >= 20) {
    commanders.push('aurelia');
  }
  if (expeditionId === 'elven_greatwood') {
    if (bestWave >= 20) {
      factions.push('sylvan');
      commanders.push('lyra');
      cards.push('elf_sprites', 'elf_archer');
    }
    if (bestWave >= 30) {
      commanders.push('oakheart');
    }
  } else if (expeditionId === 'spartan_sun_gorge') {
    if (bestWave >= 20) {
      factions.push('solar');
      commanders.push('leos');
      cards.push('spartan_hoplites', 'spartan_javelin');
    }
    if (bestWave >= 30) {
      commanders.push('solon');
    }
  } else if (expeditionId === 'orc_war_marsh') {
    if (bestWave >= 20) {
      factions.push('orcs');
      commanders.push('grimgut');
      cards.push('goblin_swarm', 'crossbow');
    }
    if (bestWave >= 30) {
      commanders.push('tinkerspark');
    }
  } else if (expeditionId === 'wizard_ember_spire') {
    if (bestWave >= 20) {
      factions.push('pyre');
      commanders.push('ignis');
      cards.push('wiz_sparks', 'wiz_pyro');
    }
    if (bestWave >= 30) {
      commanders.push('vex');
    }
  }

  if ((stats?.gatesBroken ?? 0) >= 25 && !commanders.includes('tinkerspark')) {
    commanders.push('tinkerspark');
  }
  if ((stats?.critsTriggered ?? 0) >= 400 && !commanders.includes('oakheart')) {
    commanders.push('oakheart');
  }
  if ((stats?.spellsCast ?? 0) >= 150) {
    if (!commanders.includes('solon')) commanders.push('solon');
    if (!commanders.includes('vex')) commanders.push('vex');
  }

  return { factions, commanders, cards };
}

export type WaveTier = 'standard' | 'miniboss' | 'boss';

export function getWaveTier(waveNumber: number): WaveTier {
  const w = Math.max(1, Math.floor(waveNumber));
  if (w % 10 === 0) return 'boss';
  if (w % 10 === 5) return 'miniboss';
  return 'standard';
}

export function getEnemyGateSpriteKey(
  expId: ExpeditionId,
  waveNumber: number
): string | undefined {
  const base = EXPEDITIONS[expId]?.enemyGateSpriteKey;
  if (!base) return undefined;
  const tier = getWaveTier(waveNumber);
  if (tier === 'boss') return `${base}_boss`;
  if (tier === 'miniboss') return `${base}_miniboss`;
  return base;
}

/**
 * Deterministic procedural wave generator supporting Waves 1..100+ per expedition map.
 * Miniboss waves occur on 5, 15, 25... and Boss + Royal War Chest waves occur on 10, 20, 30...
 */
export function generateLaneWave(
  expId: ExpeditionId,
  waveNumber: number
): GeneratedLaneWave {
  const w = Math.max(1, Math.floor(waveNumber));
  const mapMult = EXPEDITION_POWER_MULT[expId] ?? 1;
  const lootMult = WORLD_LOOT_MULT[expId] ?? 1;
  const isBoss = w % 10 === 0;
  const isMiniboss = !isBoss && w % 10 === 5;
  const tier = Math.floor((w - 1) / 10);

  const hpScale =
    mapMult * (1 + (w - 1) * 0.16 + Math.pow(Math.max(0, w - 5), 1.28) * 0.045);
  const dmgScale =
    mapMult * (1 + (w - 1) * 0.105 + Math.pow(Math.max(0, w - 5), 1.24) * 0.028);
  const speedScale = Math.min(1.30, 1 + Math.max(0, w - 1) * 0.005);
  const heavyArmorPct =
    w < 10 ? 0 : Math.min(0.25, 0.05 + Math.floor((w - 10) / 10) * 0.04);

  const gateHp = Math.round(
    380 * hpScale * (isBoss ? 1.65 : isMiniboss ? 1.25 : 1.0)
  );

  const seedSalt =
    expId === 'elven_greatwood'
      ? 11
      : expId === 'spartan_sun_gorge'
      ? 23
      : expId === 'orc_war_marsh'
      ? 37
      : 53;
  const h1 = mixHash(w, 1, seedSalt);
  const h2 = mixHash(w, 2, seedSalt);
  const mainLane: 0 | 1 = h1 % 2 === 0 ? 0 : 1;
  const offLane: 0 | 1 = mainLane === 0 ? 1 : 0;
  const lockedLane = getLockedLaneForWave(expId, w);
  const singleTowerLane: 0 | 1 =
    lockedLane !== null ? (lockedLane === 0 ? 1 : 0) : offLane;
  const towerLanes: Array<0 | 1> =
    w < 10 ? [] : w < 20 ? [singleTowerLane] : [0, 1];

  const clusters: LaneSpawnCluster[] = [];

  if (w === 1) {
    clusters.push(
      { lane: 0, enemyType: 'goblin', count: 3, delay: 1.5, interval: 0.9 },
      { lane: 1, enemyType: 'goblin', count: 2, delay: 5.0, interval: 1.0 },
      { lane: 0, enemyType: 'archer', count: 1, delay: 7.0, interval: 1.0 }
    );
  } else if (isBoss) {
    const bossCount = Math.min(3, 1 + Math.floor(tier / 3));
    clusters.push({
      lane: mainLane,
      enemyType: 'boss',
      count: 1,
      delay: 1.4,
      interval: 4.0,
    });
    if (bossCount >= 2) {
      clusters.push({
        lane: offLane,
        enemyType: 'boss',
        count: bossCount - 1,
        delay: 7.5,
        interval: 6.0,
      });
    }
    clusters.push(
      { lane: mainLane, enemyType: 'archer', count: 2 + Math.min(4, Math.floor(tier / 2)), delay: 2.5, interval: 1.1 },
      { lane: offLane, enemyType: 'orc', count: 1 + Math.min(3, Math.floor(tier / 2)), delay: 3.5, interval: 2.2 },
      { lane: mainLane, enemyType: 'goblin', count: 4 + Math.min(6, tier), delay: 6.0, interval: 0.55 },
      { lane: offLane, enemyType: 'sapper', count: 1 + Math.min(3, Math.floor(tier / 3)), delay: 10.5, interval: 2.4 }
    );
  } else if (isMiniboss) {
    clusters.push(
      { lane: mainLane, enemyType: 'boss', count: 1, delay: 2.0, interval: 2.0 },
      { lane: offLane, enemyType: 'orc', count: 1 + Math.min(3, Math.floor(tier / 2)), delay: 1.5, interval: 1.9 },
      { lane: mainLane, enemyType: 'archer', count: 2 + Math.min(4, Math.floor(tier / 2)), delay: 3.8, interval: 1.0 },
      { lane: offLane, enemyType: 'sapper', count: 1 + Math.min(2, Math.floor(tier / 3)), delay: 6.5, interval: 2.1 },
      { lane: mainLane, enemyType: 'goblin', count: 3 + Math.min(5, tier), delay: 8.5, interval: 0.6 }
    );
    if (w === 85 || w === 95) {
      clusters.push({
        lane: offLane,
        enemyType: 'boss',
        count: 1,
        delay: 4.5,
        interval: 2.0,
      });
    }
  } else {
    const gobCount = 3 + Math.min(7, Math.floor(w * 0.14) + (h1 % 2));
    clusters.push({
      lane: mainLane,
      enemyType: 'goblin',
      count: gobCount,
      delay: 0.9,
      interval: Math.max(0.42, 0.9 - tier * 0.05),
    });

    if (w >= 2 || h2 % 2 === 0) {
      clusters.push({
        lane: offLane,
        enemyType: 'archer',
        count: 1 + Math.min(5, Math.floor(w / 6)),
        delay: 2.4,
        interval: 1.15,
      });
    }

    if (w >= 2) {
      const orcCount = 1 + Math.min(4, Math.floor((w - 1) / 8));
      clusters.push({
        lane: h2 % 3 === 0 ? offLane : mainLane,
        enemyType: 'orc',
        count: orcCount,
        delay: 3.6,
        interval: Math.max(1.4, 2.5 - tier * 0.12),
      });
    }

    if (w >= 3 && (w % 2 === 1 || h1 % 3 === 0)) {
      clusters.push({
        lane: offLane,
        enemyType: 'sapper',
        count: 1 + Math.min(3, Math.floor(w / 14)),
        delay: 6.2,
        interval: 2.0,
      });
    }

    if (w >= 7) {
      clusters.push({
        lane: offLane,
        enemyType: 'goblin',
        count: Math.min(6, 2 + Math.floor(tier * 0.8)),
        delay: 8.0,
        interval: 0.55,
      });
    }
  }

  if (lockedLane !== null) {
    const openLane: 0 | 1 = lockedLane === 0 ? 1 : 0;
    for (const c of clusters) {
      c.lane = openLane;
    }
  }

  // Balanced 4-resource payout scaling cleanly by world & wave number
  const rewardScale = lootMult * (1 + (w - 1) * 0.055);
  const waveReward: Resources = {
    coins: Math.round(12 * rewardScale + (isMiniboss ? 18 * lootMult : 0) + (isBoss ? 36 * lootMult : 0)),
    wood: Math.round(5 * rewardScale + (isMiniboss ? 6 * lootMult : 0) + (isBoss ? 12 * lootMult : 0)),
    stone: Math.round(4.5 * rewardScale + (isMiniboss ? 5 * lootMult : 0) + (isBoss ? 10 * lootMult : 0)),
    gems: isBoss
      ? Math.max(1, Math.round(1.5 * lootMult))
      : isMiniboss
      ? Math.max(1, Math.round(1.2 * lootMult))
      : w % 4 === 0
      ? Math.max(1, Math.round(0.75 * lootMult))
      : 0,
  };

  const bossChestReward: Resources | null = isBoss
    ? {
        coins: Math.round((70 + tier * 28) * lootMult),
        wood: Math.round((28 + tier * 10) * lootMult),
        stone: Math.round((24 + tier * 9) * lootMult),
        gems: Math.round((2 + Math.floor(tier * 0.9) + (w === 100 ? 12 : w === 50 ? 6 : w === 20 ? 3 : 0)) * lootMult),
      }
    : null;

  const title = isBoss
    ? `Wave ${w} · Siege Warlord Boss`
    : isMiniboss
    ? `Wave ${w} · Iron Vanguard Miniboss`
    : `Wave ${w}`;

  return {
    waveNumber: w,
    title,
    isMiniboss,
    isBoss,
    lockedLane,
    gateHp,
    hpScale,
    dmgScale,
    speedScale,
    heavyArmorPct,
    towerLanes,
    clusters,
    waveReward,
    bossChestReward,
  };
}

export interface SpawnCluster {
  roadIndex: number;
  enemyType: EnemyType;
  count: number;
  delay: number;
  interval: number;
}

export interface WaveDef {
  waveNumber: number;
  clusters: SpawnCluster[];
  bonusGold: number;
}

export interface BuildSlotDef {
  id: string;
  kind: 'tower' | 'wall';
  x: number;
  y: number;
  angle?: number;
}

export interface PropDef {
  kind: 'tree' | 'bush' | 'rock' | 'ruin' | 'crystal';
  x: number;
  y: number;
  scale: number;
}

export type LaneBuffKind = 'haste' | 'ward';

export interface ArenaLayoutConfig {
  laneX: [number, number];
  bridgeHalfWidths: [number, number];
  crossroadCenter?: { y: number; pullStrength: number };
  laneBuffs?: [LaneBuffKind | null, LaneBuffKind | null];
  bgSpriteKey?: string;
}

export interface ExpeditionDef {
  id: ExpeditionId;
  name: string;
  subtitle: string;
  worldNumber: 1 | 2 | 3 | 4;
  lootMultiplier: number;
  unlocksFaction?: FactionId;
  enemyFactionId: FactionId;
  spriteKey: string;
  enemyGateSpriteKey?: string;
  arenaMechanic: ArenaMechanicDef;
  layout: ArenaLayoutConfig;
  recommendedKeepLevel: number;
  objectivePos: { x: number; y: number };
  objectiveName: string;
  objectiveMaxHp: number;
  palette: {
    ground: string;
    groundAccent: string;
    road: string;
    roadEdge: string;
    propColor: string;
  };
  roads: Array<Array<{ x: number; y: number }>>;
  slots: BuildSlotDef[];
  props: PropDef[];
  waves: WaveDef[];
  baseWaveYield: Resources;
  clearBonusYield: Resources;
}

export const EXPEDITIONS: Record<ExpeditionId, ExpeditionDef> = {
  elven_greatwood: {
    id: 'elven_greatwood',
    name: 'Elven Greatwood',
    subtitle: 'Storm the Elven Greatroot Gate.',
    worldNumber: 1,
    lootMultiplier: 1.0,
    unlocksFaction: 'sylvan',
    enemyFactionId: 'sylvan',
    spriteKey: 'icon_leaf',
    enemyGateSpriteKey: 'gate_sylvan',
    arenaMechanic: {
      id: 'sylvan_glade',
      name: 'Sylvan Glade Breeze',
      desc: 'Every 14s, an open lane blooms for 7s (+18% Speed & +3% Max HP/s healing; Bosses half-heal). Green (ALLY) affects allies only; Amber (BOTH) affects both sides.',
    },
    layout: {
      laneX: [210, 630],
      bridgeHalfWidths: [84, 84],
      bgSpriteKey: 'bg_elven_greatwood',
    },
    recommendedKeepLevel: 1,
    objectivePos: { x: 420, y: 1135 },
    objectiveName: 'Royal Keep',
    objectiveMaxHp: 620,
    palette: {
      ground: '#557d44',
      groundAccent: '#486d39',
      road: '#b7976b',
      roadEdge: '#8b6f47',
      propColor: '#2f5729',
    },
    roads: [
      [
        { x: 130, y: 85 },
        { x: 530, y: 230 },
        { x: 190, y: 445 },
        { x: 420, y: 680 },
        { x: 420, y: 915 },
        { x: 420, y: 1135 },
      ],
      [
        { x: 710, y: 105 },
        { x: 660, y: 415 },
        { x: 420, y: 680 },
        { x: 420, y: 915 },
        { x: 420, y: 1135 },
      ],
    ],
    slots: [
      { id: 'w1', kind: 'wall', x: 305, y: 562, angle: 0.79 },
      { id: 'w2', kind: 'wall', x: 420, y: 955, angle: 0 },
      { id: 't1', kind: 'tower', x: 330, y: 255 },
      { id: 't2', kind: 'tower', x: 550, y: 365 },
      { id: 't3', kind: 'tower', x: 120, y: 325 },
      { id: 't4', kind: 'tower', x: 420, y: 515 },
      { id: 't5', kind: 'tower', x: 245, y: 745 },
      { id: 't6', kind: 'tower', x: 595, y: 745 },
      { id: 't7', kind: 'tower', x: 275, y: 965 },
      { id: 't8', kind: 'tower', x: 565, y: 965 },
    ],
    props: [
      { kind: 'tree', x: 90, y: 215, scale: 1.15 },
      { kind: 'bush', x: 115, y: 575, scale: 0.95 },
      { kind: 'tree', x: 745, y: 280, scale: 1.2 },
      { kind: 'bush', x: 525, y: 105, scale: 1.0 },
      { kind: 'tree', x: 125, y: 1040, scale: 1.2 },
      { kind: 'tree', x: 715, y: 1035, scale: 1.15 },
      { kind: 'rock', x: 735, y: 805, scale: 1.0 },
    ],
    baseWaveYield: { coins: 12, wood: 18, stone: 4, gems: 0 },
    clearBonusYield: { coins: 24, wood: 40, stone: 10, gems: 1 },
    waves: [
      {
        waveNumber: 1,
        bonusGold: 28,
        clusters: [{ roadIndex: 0, enemyType: 'goblin', count: 10, delay: 0.4, interval: 0.78 }],
      },
      {
        waveNumber: 2,
        bonusGold: 34,
        clusters: [
          { roadIndex: 0, enemyType: 'goblin', count: 9, delay: 0.35, interval: 0.75 },
          { roadIndex: 1, enemyType: 'goblin', count: 8, delay: 1.4, interval: 0.8 },
        ],
      },
      {
        waveNumber: 3,
        bonusGold: 40,
        clusters: [
          { roadIndex: 0, enemyType: 'orc', count: 5, delay: 0.45, interval: 1.45 },
          { roadIndex: 1, enemyType: 'archer', count: 6, delay: 1.1, interval: 1.05 },
          { roadIndex: 0, enemyType: 'goblin', count: 10, delay: 2.6, interval: 0.65 },
        ],
      },
      {
        waveNumber: 4,
        bonusGold: 46,
        clusters: [
          { roadIndex: 0, enemyType: 'sapper', count: 4, delay: 0.6, interval: 1.6 },
          { roadIndex: 1, enemyType: 'orc', count: 6, delay: 1.0, interval: 1.35 },
          { roadIndex: 1, enemyType: 'archer', count: 6, delay: 2.2, interval: 0.95 },
          { roadIndex: 0, enemyType: 'goblin', count: 8, delay: 3.0, interval: 0.65 },
        ],
      },
      {
        waveNumber: 5,
        bonusGold: 56,
        clusters: [
          { roadIndex: 0, enemyType: 'boss', count: 1, delay: 0.8, interval: 1.0 },
          { roadIndex: 0, enemyType: 'goblin', count: 14, delay: 1.8, interval: 0.55 },
          { roadIndex: 1, enemyType: 'orc', count: 5, delay: 2.0, interval: 1.35 },
          { roadIndex: 1, enemyType: 'sapper', count: 4, delay: 4.0, interval: 1.75 },
          { roadIndex: 1, enemyType: 'archer', count: 6, delay: 4.8, interval: 0.9 },
        ],
      },
    ],
  },

  spartan_sun_gorge: {
    id: 'spartan_sun_gorge',
    name: 'Spartan Sun-Gorge',
    subtitle: 'Storm the Spartan Sun-Citadel Gate.',
    worldNumber: 2,
    lootMultiplier: 1.3,
    unlocksFaction: 'solar',
    enemyFactionId: 'solar',
    spriteKey: 'icon_sun',
    enemyGateSpriteKey: 'gate_solar',
    arenaMechanic: {
      id: 'solar_beam',
      name: 'Solar Obelisk Beam',
      desc: 'Every 16s, a Solar Flare telegraphs (2.2s) then strikes the busier mid-bridge — dealing 14% Max HP fire damage to enemies and granting allies +20% Damage for 3s.',
    },
    layout: {
      laneX: [238, 596],
      bridgeHalfWidths: [84, 92],
      bgSpriteKey: 'bg_spartan_sun_gorge',
    },
    recommendedKeepLevel: 2,
    objectivePos: { x: 420, y: 1135 },
    objectiveName: 'Royal Keep',
    objectiveMaxHp: 680,
    palette: {
      ground: '#706e64',
      groundAccent: '#5f5d54',
      road: '#a79f8e',
      roadEdge: '#7b7466',
      propColor: '#4c4b44',
    },
    roads: [
      [
        { x: 115, y: 100 },
        { x: 160, y: 415 },
        { x: 310, y: 650 },
        { x: 420, y: 880 },
        { x: 420, y: 1135 },
      ],
      [
        { x: 420, y: 80 },
        { x: 575, y: 265 },
        { x: 265, y: 470 },
        { x: 420, y: 680 },
        { x: 420, y: 880 },
        { x: 420, y: 1135 },
      ],
      [
        { x: 725, y: 100 },
        { x: 685, y: 420 },
        { x: 530, y: 650 },
        { x: 420, y: 880 },
        { x: 420, y: 1135 },
      ],
    ],
    slots: [
      { id: 'w1', kind: 'wall', x: 235, y: 532, angle: 1.0 },
      { id: 'w2', kind: 'wall', x: 607, y: 535, angle: -0.98 },
      { id: 'w3', kind: 'wall', x: 420, y: 955, angle: 0 },
      { id: 't1', kind: 'tower', x: 270, y: 235 },
      { id: 't2', kind: 'tower', x: 595, y: 170 },
      { id: 't3', kind: 'tower', x: 445, y: 445 },
      { id: 't4', kind: 'tower', x: 120, y: 610 },
      { id: 't5', kind: 'tower', x: 720, y: 610 },
      { id: 't6', kind: 'tower', x: 265, y: 830 },
      { id: 't7', kind: 'tower', x: 575, y: 830 },
      { id: 't8', kind: 'tower', x: 275, y: 990 },
      { id: 't9', kind: 'tower', x: 565, y: 990 },
    ],
    props: [
      { kind: 'rock', x: 85, y: 295, scale: 1.2 },
      { kind: 'rock', x: 755, y: 295, scale: 1.15 },
      { kind: 'rock', x: 125, y: 1030, scale: 1.2 },
      { kind: 'rock', x: 715, y: 1030, scale: 1.15 },
      { kind: 'tree', x: 95, y: 830, scale: 0.95 },
    ],
    baseWaveYield: { coins: 12, wood: 10, stone: 18, gems: 1 },
    clearBonusYield: { coins: 25, wood: 20, stone: 42, gems: 2 },
    waves: [
      {
        waveNumber: 1,
        bonusGold: 32,
        clusters: [
          { roadIndex: 0, enemyType: 'goblin', count: 9, delay: 0.4, interval: 0.78 },
          { roadIndex: 2, enemyType: 'goblin', count: 9, delay: 1.2, interval: 0.78 },
        ],
      },
      {
        waveNumber: 2,
        bonusGold: 38,
        clusters: [
          { roadIndex: 0, enemyType: 'orc', count: 5, delay: 0.5, interval: 1.45 },
          { roadIndex: 1, enemyType: 'goblin', count: 12, delay: 0.9, interval: 0.65 },
          { roadIndex: 2, enemyType: 'archer', count: 6, delay: 1.6, interval: 1.0 },
        ],
      },
      {
        waveNumber: 3,
        bonusGold: 44,
        clusters: [
          { roadIndex: 0, enemyType: 'archer', count: 8, delay: 0.6, interval: 0.9 },
          { roadIndex: 1, enemyType: 'orc', count: 6, delay: 1.0, interval: 1.35 },
          { roadIndex: 2, enemyType: 'sapper', count: 4, delay: 1.4, interval: 1.5 },
          { roadIndex: 1, enemyType: 'goblin', count: 8, delay: 2.6, interval: 0.65 },
        ],
      },
      {
        waveNumber: 4,
        bonusGold: 50,
        clusters: [
          { roadIndex: 0, enemyType: 'orc', count: 6, delay: 0.45, interval: 1.3 },
          { roadIndex: 1, enemyType: 'sapper', count: 5, delay: 1.2, interval: 1.5 },
          { roadIndex: 2, enemyType: 'archer', count: 9, delay: 1.6, interval: 0.85 },
          { roadIndex: 0, enemyType: 'goblin', count: 10, delay: 2.4, interval: 0.6 },
        ],
      },
      {
        waveNumber: 5,
        bonusGold: 56,
        clusters: [
          { roadIndex: 0, enemyType: 'goblin', count: 16, delay: 0.35, interval: 0.5 },
          { roadIndex: 1, enemyType: 'orc', count: 7, delay: 0.9, interval: 1.25 },
          { roadIndex: 2, enemyType: 'sapper', count: 5, delay: 1.8, interval: 1.4 },
          { roadIndex: 1, enemyType: 'archer', count: 6, delay: 2.5, interval: 0.9 },
          { roadIndex: 2, enemyType: 'goblin', count: 10, delay: 3.4, interval: 0.55 },
        ],
      },
      {
        waveNumber: 6,
        bonusGold: 64,
        clusters: [
          { roadIndex: 1, enemyType: 'boss', count: 1, delay: 0.7, interval: 1.0 },
          { roadIndex: 0, enemyType: 'orc', count: 6, delay: 1.2, interval: 1.3 },
          { roadIndex: 2, enemyType: 'archer', count: 10, delay: 1.8, interval: 0.8 },
          { roadIndex: 1, enemyType: 'sapper', count: 5, delay: 3.5, interval: 1.5 },
          { roadIndex: 2, enemyType: 'goblin', count: 10, delay: 4.2, interval: 0.55 },
        ],
      },
    ],
  },

  orc_war_marsh: {
    id: 'orc_war_marsh',
    name: 'Orc War-Marsh',
    subtitle: 'Smash the Orcish War-Palisade Gate.',
    worldNumber: 3,
    lootMultiplier: 1.65,
    unlocksFaction: 'orcs',
    enemyFactionId: 'orcs',
    spriteKey: 'icon_axe',
    enemyGateSpriteKey: 'gate_orcs',
    arenaMechanic: {
      id: 'marsh_mire',
      name: 'Marsh Mire & Volatile Kegs',
      desc: 'Amber (BOTH) Marsh Mire patches slow all ground troops (-22% Speed); smash the Green (ALLY) Volatile Keg on normal waves for 95px enemy AoE + knockback.',
    },
    layout: {
      laneX: [232, 608],
      bridgeHalfWidths: [84, 84],
      crossroadCenter: { y: 670, pullStrength: 0.52 },
      bgSpriteKey: 'bg_orc_war_marsh',
    },
    recommendedKeepLevel: 2,
    objectivePos: { x: 420, y: 1135 },
    objectiveName: 'Royal Keep',
    objectiveMaxHp: 720,
    palette: {
      ground: '#5f735b',
      groundAccent: '#4f624c',
      road: '#ccb88c',
      roadEdge: '#9b875f',
      propColor: '#8d8b7d',
    },
    roads: [
      [
        { x: 420, y: 85 },
        { x: 420, y: 480 },
        { x: 420, y: 860 },
        { x: 420, y: 1135 },
      ],
      [
        { x: 125, y: 130 },
        { x: 285, y: 360 },
        { x: 145, y: 620 },
        { x: 315, y: 860 },
        { x: 420, y: 1135 },
      ],
      [
        { x: 715, y: 130 },
        { x: 555, y: 360 },
        { x: 695, y: 620 },
        { x: 525, y: 860 },
        { x: 420, y: 1135 },
      ],
    ],
    slots: [
      { id: 'w1', kind: 'wall', x: 420, y: 520, angle: 0 },
      { id: 'w2', kind: 'wall', x: 230, y: 740, angle: 0.95 },
      { id: 'w3', kind: 'wall', x: 610, y: 740, angle: -0.95 },
      { id: 't1', kind: 'tower', x: 270, y: 195 },
      { id: 't2', kind: 'tower', x: 570, y: 195 },
      { id: 't3', kind: 'tower', x: 305, y: 515 },
      { id: 't4', kind: 'tower', x: 535, y: 515 },
      { id: 't5', kind: 'tower', x: 115, y: 445 },
      { id: 't6', kind: 'tower', x: 725, y: 445 },
      { id: 't7', kind: 'tower', x: 255, y: 965 },
      { id: 't8', kind: 'tower', x: 585, y: 965 },
    ],
    props: [
      { kind: 'ruin', x: 100, y: 855, scale: 1.05 },
      { kind: 'ruin', x: 740, y: 855, scale: 1.05 },
      { kind: 'ruin', x: 145, y: 1085, scale: 1.0 },
      { kind: 'ruin', x: 695, y: 1085, scale: 1.0 },
      { kind: 'tree', x: 95, y: 310, scale: 1.05 },
      { kind: 'bush', x: 745, y: 310, scale: 1.0 },
    ],
    baseWaveYield: { coins: 26, wood: 8, stone: 10, gems: 1 },
    clearBonusYield: { coins: 58, wood: 18, stone: 24, gems: 2 },
    waves: [
      {
        waveNumber: 1,
        bonusGold: 36,
        clusters: [
          { roadIndex: 1, enemyType: 'goblin', count: 10, delay: 0.4, interval: 0.72 },
          { roadIndex: 2, enemyType: 'goblin', count: 10, delay: 1.1, interval: 0.72 },
        ],
      },
      {
        waveNumber: 2,
        bonusGold: 42,
        clusters: [
          { roadIndex: 0, enemyType: 'orc', count: 5, delay: 0.45, interval: 1.35 },
          { roadIndex: 1, enemyType: 'goblin', count: 10, delay: 1.0, interval: 0.7 },
          { roadIndex: 2, enemyType: 'archer', count: 8, delay: 1.5, interval: 0.9 },
        ],
      },
      {
        waveNumber: 3,
        bonusGold: 48,
        clusters: [
          { roadIndex: 0, enemyType: 'archer', count: 9, delay: 0.5, interval: 0.85 },
          { roadIndex: 1, enemyType: 'sapper', count: 5, delay: 1.0, interval: 1.35 },
          { roadIndex: 2, enemyType: 'orc', count: 6, delay: 1.4, interval: 1.25 },
          { roadIndex: 0, enemyType: 'goblin', count: 8, delay: 2.8, interval: 0.6 },
        ],
      },
      {
        waveNumber: 4,
        bonusGold: 54,
        clusters: [
          { roadIndex: 0, enemyType: 'orc', count: 6, delay: 0.4, interval: 1.25 },
          { roadIndex: 1, enemyType: 'sapper', count: 5, delay: 1.0, interval: 1.35 },
          { roadIndex: 1, enemyType: 'archer', count: 8, delay: 1.8, interval: 0.8 },
          { roadIndex: 2, enemyType: 'goblin', count: 16, delay: 2.0, interval: 0.48 },
          { roadIndex: 2, enemyType: 'orc', count: 4, delay: 3.5, interval: 1.3 },
        ],
      },
      {
        waveNumber: 5,
        bonusGold: 62,
        clusters: [
          { roadIndex: 1, enemyType: 'boss', count: 1, delay: 0.7, interval: 1.0 },
          { roadIndex: 2, enemyType: 'orc', count: 7, delay: 1.2, interval: 1.2 },
          { roadIndex: 0, enemyType: 'sapper', count: 5, delay: 1.8, interval: 1.4 },
          { roadIndex: 0, enemyType: 'goblin', count: 12, delay: 2.4, interval: 0.55 },
          { roadIndex: 1, enemyType: 'archer', count: 8, delay: 3.0, interval: 0.8 },
        ],
      },
      {
        waveNumber: 6,
        bonusGold: 72,
        clusters: [
          { roadIndex: 0, enemyType: 'boss', count: 1, delay: 0.7, interval: 1.0 },
          { roadIndex: 1, enemyType: 'boss', count: 1, delay: 2.6, interval: 1.0 },
          { roadIndex: 1, enemyType: 'orc', count: 6, delay: 1.4, interval: 1.25 },
          { roadIndex: 0, enemyType: 'sapper', count: 6, delay: 2.2, interval: 1.4 },
          { roadIndex: 2, enemyType: 'archer', count: 10, delay: 2.4, interval: 0.75 },
          { roadIndex: 2, enemyType: 'goblin', count: 14, delay: 3.8, interval: 0.5 },
        ],
      },
    ],
  },

  wizard_ember_spire: {
    id: 'wizard_ember_spire',
    name: 'Wizard Ember-Spire',
    subtitle: 'Storm the Wizard Ember-Spire Gate.',
    worldNumber: 4,
    lootMultiplier: 2.05,
    unlocksFaction: 'pyre',
    enemyFactionId: 'pyre',
    spriteKey: 'icon_flame',
    enemyGateSpriteKey: 'gate_pyre',
    arenaMechanic: {
      id: 'arcane_leyline',
      name: 'Arcane Leyline Overcharge',
      desc: 'Amber (BOTH) passive Haste/Ward runes aid both sides; every 18s an Arcane Surge supercharges one rune (+35% Haste/Ward: Green = ALLY only, Amber = BOTH) + 0.35/s Ally Mana.',
    },
    layout: {
      laneX: [230, 610],
      bridgeHalfWidths: [84, 84],
      laneBuffs: ['haste', 'ward'],
      bgSpriteKey: 'bg_wizard_ember_spire',
    },
    recommendedKeepLevel: 3,
    objectivePos: { x: 420, y: 1125 },
    objectiveName: 'Royal Keep',
    objectiveMaxHp: 780,
    palette: {
      ground: '#3c4364',
      groundAccent: '#323855',
      road: '#787fa3',
      roadEdge: '#545a79',
      propColor: '#5db7f2',
    },
    roads: [
      [
        { x: 120, y: 95 },
        { x: 330, y: 275 },
        { x: 185, y: 515 },
        { x: 420, y: 825 },
        { x: 420, y: 1125 },
      ],
      [
        { x: 720, y: 95 },
        { x: 510, y: 275 },
        { x: 655, y: 515 },
        { x: 420, y: 825 },
        { x: 420, y: 1125 },
      ],
      [
        { x: 95, y: 650 },
        { x: 285, y: 725 },
        { x: 420, y: 825 },
        { x: 420, y: 1125 },
      ],
      [
        { x: 745, y: 650 },
        { x: 555, y: 725 },
        { x: 420, y: 825 },
        { x: 420, y: 1125 },
      ],
    ],
    slots: [
      { id: 'w1', kind: 'wall', x: 302, y: 670, angle: 0.92 },
      { id: 'w2', kind: 'wall', x: 538, y: 670, angle: -0.92 },
      { id: 'w3', kind: 'wall', x: 420, y: 945, angle: 0 },
      { id: 't1', kind: 'tower', x: 420, y: 175 },
      { id: 't2', kind: 'tower', x: 140, y: 335 },
      { id: 't3', kind: 'tower', x: 700, y: 335 },
      { id: 't4', kind: 'tower', x: 420, y: 455 },
      { id: 't5', kind: 'tower', x: 280, y: 495 },
      { id: 't6', kind: 'tower', x: 560, y: 495 },
      { id: 't7', kind: 'tower', x: 255, y: 940 },
      { id: 't8', kind: 'tower', x: 585, y: 940 },
    ],
    props: [
      { kind: 'crystal', x: 95, y: 490, scale: 1.15 },
      { kind: 'crystal', x: 745, y: 490, scale: 1.15 },
      { kind: 'crystal', x: 130, y: 1055, scale: 1.15 },
      { kind: 'crystal', x: 710, y: 1055, scale: 1.15 },
      { kind: 'rock', x: 290, y: 105, scale: 0.95 },
      { kind: 'rock', x: 550, y: 105, scale: 0.95 },
    ],
    baseWaveYield: { coins: 18, wood: 8, stone: 8, gems: 2 },
    clearBonusYield: { coins: 42, wood: 16, stone: 16, gems: 6 },
    waves: [
      {
        waveNumber: 1,
        bonusGold: 40,
        clusters: [
          { roadIndex: 0, enemyType: 'goblin', count: 11, delay: 0.4, interval: 0.7 },
          { roadIndex: 1, enemyType: 'goblin', count: 11, delay: 1.1, interval: 0.7 },
        ],
      },
      {
        waveNumber: 2,
        bonusGold: 46,
        clusters: [
          { roadIndex: 0, enemyType: 'sapper', count: 4, delay: 0.5, interval: 1.5 },
          { roadIndex: 1, enemyType: 'orc', count: 6, delay: 0.9, interval: 1.3 },
          { roadIndex: 2, enemyType: 'archer', count: 9, delay: 1.4, interval: 0.85 },
          { roadIndex: 0, enemyType: 'goblin', count: 10, delay: 2.2, interval: 0.6 },
        ],
      },
      {
        waveNumber: 3,
        bonusGold: 54,
        clusters: [
          { roadIndex: 0, enemyType: 'orc', count: 6, delay: 0.45, interval: 1.25 },
          { roadIndex: 1, enemyType: 'sapper', count: 5, delay: 1.1, interval: 1.35 },
          { roadIndex: 2, enemyType: 'goblin', count: 16, delay: 1.4, interval: 0.48 },
          { roadIndex: 3, enemyType: 'archer', count: 8, delay: 1.8, interval: 0.85 },
        ],
      },
      {
        waveNumber: 4,
        bonusGold: 60,
        clusters: [
          { roadIndex: 0, enemyType: 'sapper', count: 5, delay: 0.45, interval: 1.3 },
          { roadIndex: 1, enemyType: 'archer', count: 10, delay: 0.85, interval: 0.75 },
          { roadIndex: 2, enemyType: 'orc', count: 7, delay: 1.3, interval: 1.2 },
          { roadIndex: 3, enemyType: 'orc', count: 7, delay: 1.7, interval: 1.2 },
          { roadIndex: 1, enemyType: 'goblin', count: 10, delay: 2.8, interval: 0.55 },
        ],
      },
      {
        waveNumber: 5,
        bonusGold: 68,
        clusters: [
          { roadIndex: 0, enemyType: 'boss', count: 1, delay: 0.7, interval: 1.0 },
          { roadIndex: 1, enemyType: 'orc', count: 7, delay: 1.3, interval: 1.15 },
          { roadIndex: 2, enemyType: 'sapper', count: 5, delay: 1.8, interval: 1.35 },
          { roadIndex: 3, enemyType: 'goblin', count: 18, delay: 2.0, interval: 0.45 },
          { roadIndex: 0, enemyType: 'goblin', count: 8, delay: 2.8, interval: 0.6 },
        ],
      },
      {
        waveNumber: 6,
        bonusGold: 76,
        clusters: [
          { roadIndex: 1, enemyType: 'boss', count: 1, delay: 0.6, interval: 1.0 },
          { roadIndex: 2, enemyType: 'boss', count: 1, delay: 2.4, interval: 1.0 },
          { roadIndex: 0, enemyType: 'archer', count: 11, delay: 1.2, interval: 0.72 },
          { roadIndex: 3, enemyType: 'sapper', count: 6, delay: 2.0, interval: 1.25 },
          { roadIndex: 3, enemyType: 'goblin', count: 12, delay: 3.2, interval: 0.5 },
        ],
      },
      {
        waveNumber: 7,
        bonusGold: 86,
        clusters: [
          { roadIndex: 0, enemyType: 'boss', count: 1, delay: 0.6, interval: 1.0 },
          { roadIndex: 1, enemyType: 'boss', count: 1, delay: 2.0, interval: 1.0 },
          { roadIndex: 2, enemyType: 'orc', count: 8, delay: 1.1, interval: 1.1 },
          { roadIndex: 3, enemyType: 'orc', count: 8, delay: 1.3, interval: 1.1 },
          { roadIndex: 0, enemyType: 'sapper', count: 5, delay: 3.2, interval: 1.35 },
          { roadIndex: 1, enemyType: 'sapper', count: 5, delay: 3.6, interval: 1.35 },
          { roadIndex: 2, enemyType: 'goblin', count: 10, delay: 4.5, interval: 0.5 },
          { roadIndex: 3, enemyType: 'archer', count: 10, delay: 4.8, interval: 0.7 },
        ],
      },
    ],
  },
};

export const RESOURCE_META: Record<
  ResourceKey,
  { label: string; icon: GameIconId; color: string }
> = {
  coins: { label: 'Coins', icon: 'coins', color: '#f4c542' },
  wood: { label: 'Wood', icon: 'wood', color: '#c48349' },
  stone: { label: 'Stone', icon: 'stone', color: '#a8b0bc' },
  gems: { label: 'Gems', icon: 'gems', color: '#61c8ff' },
};

/** 32-bit Murmur3 avalanche hash for breaking up procedural grid regularity. */
export function mixHash(a: number, b: number, salt = 0): number {
  let h = (Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ Math.imul(salt | 0, 83492791)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}
