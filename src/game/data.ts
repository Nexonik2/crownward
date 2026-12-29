import type { GameIconId } from '../ui/GameIcon';
import {
  ALL_FACTION_IDS,
  CardId,
  CastleBuildingId,
  CommanderId,
  ExpeditionId,
  FactionId,
  ResourceKey,
  Resources,
  RoyalKitId,
  SaveDataV1,
} from './saveSchema';

export type EnemyType = 'goblin' | 'orc' | 'sapper' | 'archer' | 'boss';

export interface RoyalKitDef {
  id: RoyalKitId;
  name: string;
  subtitle: string;
  unlockForgeLevel: number;
  hpBonus: number;
  moveSpeed: number;
  attackDamage: number;
  attackRange: number;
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
    hpBonus: 50,
    moveSpeed: 220,
    attackDamage: 30,
    attackRange: 250,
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
    hpBonus: 20,
    moveSpeed: 230,
    attackDamage: 24,
    attackRange: 230,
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
    hpBonus: 35,
    moveSpeed: 222,
    attackDamage: 26,
    attackRange: 205,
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
      { coins: 120, wood: 115, stone: 95, gems: 2 },
      { coins: 200, wood: 185, stone: 155, gems: 5 },
    ],
  },
  forge: {
    id: 'forge',
    name: 'Royal Forge',
    spriteKey: 'castle_forge',
    shortRole: 'Commander Kits & Volley Power',
    maxLevel: 5,
    requiredKeepLevel: 2,
    courtyardPos: { x: 625, y: 730 },
    levelDescriptions: [
      'Arms your Keep Commander with the Heavy Royal Crossbow.',
      'Lv 2: Unlocks Sovereign Longbow! +12% Commander volley damage.',
      'Lv 3: Unlocks Astral Warstaff! +24% Commander volley damage.',
      'Lv 4: Masterwork tempering — +38% Commander volley damage.',
      'Lv 5: Mythic Armory — +55% Commander damage & +18% fire rate.',
    ],
    upgradeCosts: [
      { coins: 40, wood: 25, stone: 25, gems: 0 },
      { coins: 85, wood: 55, stone: 60, gems: 1 },
      { coins: 145, wood: 95, stone: 110, gems: 3 },
      { coins: 225, wood: 150, stone: 170, gems: 6 },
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
      { coins: 115, wood: 125, stone: 120, gems: 2 },
      { coins: 185, wood: 195, stone: 185, gems: 5 },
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
      { coins: 130, wood: 105, stone: 90, gems: 3 },
      { coins: 210, wood: 165, stone: 145, gems: 5 },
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
      { coins: 140, wood: 100, stone: 95, gems: 3 },
      { coins: 220, wood: 155, stone: 150, gems: 6 },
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
      { coins: 145, wood: 80, stone: 95, gems: 4 },
      { coins: 230, wood: 130, stone: 145, gems: 7 },
    ],
  },
};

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

export function getBattleKeepSpriteKey(level: number): string {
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
      return `Spartan Siege (Vs Heavy/Gates): +${22 * lv}% Damage`;
    case 'wiz_chain_sparks':
      return `Wizards (3-Charge Hit): Chain Spark to ${1 + lv} Enemies (45% Damage)`;
    case 'wiz_ember_overflow':
      return `Spells (On Cast): +1 Ember Charge to Wizards, +${12 * lv}% Damage`;
    case 'wiz_phoenix_rekindle':
      return `Wizards: +${18 * lv}% Attack Speed · On Death: Fire Blast (65% Attack Damage AoE)`;
    // ===== Role Boons (6) =====
    case 'role_swarm_rush':
      return `Swarm Cards ×3+: +${10 * lv}% Attack Speed, +${8 * lv}% Move Speed`;
    case 'role_eagle_eye':
      return `Ranged & Sniper Towers: +${15 * lv}% Range, +${14 * lv}% Damage`;
    case 'role_juggernaut':
      return `Heavy Units 250+ HP: +${18 * lv}% Max HP + Knockback Resistance`;
    case 'role_spellweaver':
      return `Spells (Every 3rd Cast): +1 Mana Refund, +${14 * lv}% Spell Damage`;
    case 'role_field_medic':
      return `Heals & Royal Shields: +${18 * lv}% Healing, +${10 * lv}% Royal Shields`;
    case 'role_architect':
      return `Buildings: +${25 * lv}% HP & Lifetime, +${15 * lv}% Pulse Speed`;
    default:
      return '';
  }
}

export type PerkCategory = 'universal' | 'faction' | 'role';
export type DeckRoleTag = 'swarm' | 'ranged' | 'tank' | 'spell' | 'healer' | 'building';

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
    tier2Desc: 'Humans (On Spawn): Gain a 12% Max HP Royal Shield',
    tier4Desc: 'Humans (On Spawn): Gain a 20% Max HP Royal Shield · Out of Combat (3s): Regenerate 3% Shield per second',
    tier6Desc: 'Humans (On Spawn): Gain a 30% Max HP Royal Shield · On Shield Break: Heal nearby allies 8% Max HP',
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
    tier2Desc: "Elves (Every 3rd Hit): Trigger Hunter's Mark for a guaranteed 160% Crit",
    tier4Desc: "Elves (Every 3rd Hit): Trigger Hunter's Mark for a guaranteed 210% Crit burst",
    tier6Desc: "Elves (Every 3rd Hit): 275% Crit · On Crit Defeat: Chain Marks to 2 nearby enemies",
    unlockHint: 'Reach Wave 20 ★ on Elven Greatwood',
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
    tier2Desc: 'Spartans (Within 95px): Link Shield Wall for +12% Armor and Attack Damage',
    tier4Desc: 'Spartans (Within 95px): Link Shield Wall for +24% Armor and Attack Damage',
    tier6Desc: 'Spartans (Within 95px): +38% Armor and Attack Damage · Every 4th Hit: Piercing spear thrust',
    unlockHint: 'Reach Wave 20 ★ on Spartan Sun-Gorge',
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
    tier2Desc: 'Orcs (On Defeat): Nearby allies gain +12% Move Speed, +12% Attack Speed, and +6% Attack Damage per Rampage stack for 4.5s (max 3 stacks)',
    tier4Desc: 'Orcs (On Defeat): Nearby allies gain +20% Move Speed, +20% Attack Speed, and +10% Attack Damage per Rampage stack for 4.5s (max 3 stacks)',
    tier6Desc: 'Orcs (On Defeat): +30% Move Speed, +30% Attack Speed, and +16% Attack Damage per stack · At 3 Stacks: Melee attacks cleave 56px',
    unlockHint: 'Reach Wave 20 ★ on Orc War-Marsh',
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
    tier2Desc: 'Spells (On Cast): Grant +1 Ember Charge to Wizards and refund 0.5 Mana',
    tier4Desc: 'Spells (On Cast): Refund 1.0 Mana · At 3 Ember Charges: Attacks leave burning Ember Patches',
    tier6Desc: 'Wizards (At 3 Ember Charges): Blast burning enemies and discount your next card -1 Mana',
    unlockHint: 'Reach Wave 20 ★ on Wizard Ember-Spire',
    comingSoon: false,
  },
};

export interface CommanderDef {
  id: CommanderId;
  factionId: FactionId;
  name: string;
  subfactionName: string;
  icon: GameIconId;
  portraitSpriteKey?: string;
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
    name: 'Royal Monarch',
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
    accentColor: '#ffd54f',
    passiveName: 'Dawnbreak Fervor',
    passiveDesc: 'Allied Shields (On Break): Nearby allies gain +25% Attack Speed for 3s',
    activeName: 'Consecrated Banner',
    activeShortLabel: 'Banner',
    activeDesc: 'Consecrated Banner (On Cast): Drop a 6s banner healing +8% Max HP and granting +10% Shield per pulse',
    activeCooldown: 11.0,
    unlockHint: 'Reach Wave 20 ★ on any Battlefront',
    implemented: true,
  },
  lyra: {
    id: 'lyra',
    factionId: 'sylvan',
    name: 'Warden Lyra',
    subfactionName: 'Starleaf Wardens',
    icon: 'bow',
    portraitSpriteKey: 'cmd_lyra',
    accentColor: '#34d399',
    passiveName: 'Canopy Sight',
    passiveDesc: 'Ranged Units: +18% Attack Range to snipe across the river',
    activeName: 'Starfall Volley',
    activeShortLabel: 'Starfall',
    activeDesc: "Starfall Volley (On Cast): Rain emerald arrows that apply Hunter's Marks to enemies",
    activeCooldown: 9.0,
    unlockHint: 'Reach Wave 20 ★ on Elven Greatwood (Unlocks Elves)',
    implemented: true,
  },
  oakheart: {
    id: 'oakheart',
    factionId: 'sylvan',
    name: 'Elder Oakheart',
    subfactionName: 'Heartwood Grove',
    icon: 'leaf',
    portraitSpriteKey: 'cmd_oakheart',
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
    accentColor: '#f5b942',
    passiveName: 'Unbroken Line',
    passiveDesc: 'Linked Spartans: +15% Attack Speed, 30% Damage Shared, and Knockback Resistance',
    activeName: 'Shield Wall Charge',
    activeShortLabel: 'Shield',
    activeDesc: 'Allied Units (On Cast): Lock golden shields on allies for 3.5s and surge forward',
    activeCooldown: 11.5,
    unlockHint: 'Reach Wave 20 ★ on Spartan Sun-Gorge (Unlocks Spartans)',
    implemented: true,
  },
  solon: {
    id: 'solon',
    factionId: 'solar',
    name: 'Arch-Smith Solon',
    subfactionName: 'Sunforge Artificers',
    icon: 'gear',
    portraitSpriteKey: 'cmd_solon',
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
    accentColor: '#c8523b',
    passiveName: 'Brutal Cleave',
    passiveDesc: 'Brutes & Champions: +20% Splash Radius and Knockback',
    activeName: 'Battle Horn',
    activeShortLabel: 'Horn',
    activeDesc: 'All Your Units (On Cast): Gain +30% Move Speed and Attack Speed for 5s',
    activeCooldown: 11.0,
    unlockHint: 'Reach Wave 20 ★ on Orc War-Marsh (Unlocks Orcs)',
    implemented: true,
  },
  tinkerspark: {
    id: 'tinkerspark',
    factionId: 'orcs',
    name: 'Chief Tinkerspark',
    subfactionName: 'Boom-Scrap Mob',
    icon: 'bomb',
    portraitSpriteKey: 'cmd_tinkerspark',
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
    accentColor: '#b388ff',
    passiveName: 'Searing Sigils',
    passiveDesc: 'Spells: +20% Spell Damage and briefly ignite hit enemies',
    activeName: 'Meteor Shower',
    activeShortLabel: 'Meteors',
    activeDesc: 'Meteor Shower (On Cast): Drop 3 giant meteors onto the densest enemy cluster',
    activeCooldown: 10.0,
    unlockHint: 'Reach Wave 20 ★ on Wizard Ember-Spire (Unlocks Wizards)',
    implemented: true,
  },
  vex: {
    id: 'vex',
    factionId: 'pyre',
    name: 'Chronomancer Vex',
    subfactionName: 'Temporal Conduit',
    icon: 'hourglass',
    portraitSpriteKey: 'cmd_vex',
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
  ignoresRiver?: boolean;
  isPiercing?: boolean;
  targetGateOnly?: boolean;
  spellRadius?: number;
  spellSlowFactor?: number;
  spellSlowDuration?: number;
  spellFreezeDuration?: number;
  unlockCost?: { coins: number; gems: number };
  upgradeCosts: Array<{ coins: number; gems: number }>;
  lv3Trait: string;
  lv5Trait: string;
  desc: string;
}

export const CARD_DEFS: Record<CardId, CardDef> = {
  // ===== Humans (7) =====
  guard: {
    id: 'guard',
    faction: 'crownward',
    name: 'Royal Guard',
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
    baseHp: 175,
    baseDamage: 18,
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
    lv3Trait: 'Blocks first incoming hit',
    lv5Trait: '+25% Armor damage reduction',
    desc: 'Shielded pair of royal guards who anchor the lane front.',
  },
  squire_trio: {
    id: 'squire_trio',
    faction: 'crownward',
    name: 'Squire Trio',
    roleTag: 'Swarm ×3',
    manaCost: 2,
    kind: 'unit',
    unitKind: 'guard',
    walkSpriteKey: 'unit_squire_walk',
    attackSpriteKey: 'unit_squire_attack',
    fallbackWalkKey: 'unit_guard_walk',
    fallbackAttackKey: 'unit_guard_attack',
    placeholderTint: 'brightness(1.12) saturate(0.9)',
    accentColor: '#4aa8ff',
    spawnCount: 3,
    baseHp: 112,
    baseDamage: 17,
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
    lv3Trait: 'Spawns 4 Squires',
    lv5Trait: '+18% Move & Attack Speed',
    desc: 'Eager young footmen who soak early hits with Royal Shields.',
  },
  royal_cleric: {
    id: 'royal_cleric',
    faction: 'crownward',
    name: 'Royal Cleric',
    roleTag: 'Healer',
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
    lv3Trait: 'Heals also grant small Shield',
    lv5Trait: '+25% Healing power',
    desc: 'Tosses golden healing orbs to wounded allies in the lane.',
  },
  sun_knight: {
    id: 'sun_knight',
    faction: 'crownward',
    name: 'Sun Knight',
    roleTag: 'Charger ×3',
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
    baseHp: 205,
    baseDamage: 24,
    speed: 86,
    attackRange: 48,
    sightRange: 205,
    attackCooldown: 1.12,
    mass: 1.8,
    radius: 17,
    drawSize: 54,
    splashRadius: 42,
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
    lv5Trait: '+25% Armor reduction',
    desc: 'Trio of solar lancers whose opening charge sends packs flying.',
  },
  arrow_rain: {
    id: 'arrow_rain',
    faction: 'crownward',
    name: 'Arrow Rain',
    roleTag: 'Spell',
    manaCost: 3,
    kind: 'spell',
    spellIcon: 'bow',
    spellSpriteKey: 'spell_arrow_rain',
    accentColor: '#4aa8ff',
    spawnCount: 1,
    baseHp: 0,
    baseDamage: 94,
    speed: 0,
    attackRange: 0,
    sightRange: 0,
    attackCooldown: 0,
    mass: 0,
    radius: 0,
    drawSize: 0,
    spellRadius: 136,
    spellSlowFactor: 0.42,
    spellSlowDuration: 3.5,
    upgradeCosts: [
      { coins: 45, gems: 0 },
      { coins: 95, gems: 1 },
      { coins: 165, gems: 2 },
      { coins: 265, gems: 4 },
    ],
    lv3Trait: '+22% Volley radius',
    lv5Trait: '+30% Volley damage',
    desc: 'Volley anywhere on the map, damaging and slowing foes.',
  },
  frost_nova: {
    id: 'frost_nova',
    faction: 'crownward',
    name: 'Frost Nova',
    roleTag: 'Spell',
    manaCost: 4,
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
    lv3Trait: '+0.8s Freeze duration',
    lv5Trait: '+35% Frost damage',
    desc: 'Freezes enemies solid anywhere and shatters armor.',
  },
  human_shrine: {
    id: 'human_shrine',
    faction: 'crownward',
    name: 'Sanctuary Shrine',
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
  // ===== Elves (7) =====
  elf_sprites: {
    id: 'elf_sprites',
    faction: 'sylvan',
    name: 'Forest Sprites',
    roleTag: 'Swarm ×3',
    manaCost: 2,
    kind: 'unit',
    unitKind: 'goblin',
    walkSpriteKey: 'elf_sprite_walk',
    attackSpriteKey: 'elf_sprite_attack',
    fallbackWalkKey: 'enemy_goblin_walk',
    fallbackAttackKey: 'enemy_goblin_attack',
    placeholderTint: 'hue-rotate(38deg) saturate(1.45) brightness(1.12)',
    accentColor: '#34d399',
    spawnCount: 3,
    baseHp: 88,
    baseDamage: 20,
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
    lv3Trait: 'Spawns 4 Sprites',
    lv5Trait: '+20% Move speed',
    desc: 'Lightning-fast scouts that stack Hunter’s Marks rapidly.',
  },
  elf_archer: {
    id: 'elf_archer',
    faction: 'sylvan',
    name: 'Elf Archer',
    roleTag: 'Sniper',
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
    lv3Trait: '+25% Crit arrow damage',
    lv5Trait: '+20% Attack range',
    desc: 'Long-range sharpshooter able to snipe across the central river.',
  },
  elf_dancer: {
    id: 'elf_dancer',
    faction: 'sylvan',
    name: 'Blade Dancer',
    roleTag: 'Assassin',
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
    lv3Trait: '+25% Attack speed',
    lv5Trait: '+25% Attack damage',
    desc: 'Swift duelist who shreds marked brutes and bosses.',
  },
  elf_stag: {
    id: 'elf_stag',
    faction: 'sylvan',
    name: 'Stag Rider',
    roleTag: 'River-Leap',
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
    speed: 108,
    attackRange: 46,
    sightRange: 210,
    attackCooldown: 0.9,
    mass: 2.6,
    radius: 20,
    drawSize: 62,
    knockbackForce: 110,
    isCharger: true,
    ignoresRiver: true,
    unlockCost: { coins: 140, gems: 2 },
    upgradeCosts: [
      { coins: 55, gems: 1 },
      { coins: 110, gems: 2 },
      { coins: 185, gems: 3 },
      { coins: 290, gems: 5 },
    ],
    lv3Trait: 'Charge stuns 0.7s',
    lv5Trait: '+20% Move speed',
    desc: 'Leaps straight across the river to ambush enemy backlines!',
  },
  elf_treant: {
    id: 'elf_treant',
    faction: 'sylvan',
    name: 'Moss Treant',
    roleTag: 'Titan',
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
    lv5Trait: '+25% Armor reduction',
    desc: 'Ancient tree giant that tanks lanes and applies heavy cleave.',
  },
  elf_volley: {
    id: 'elf_volley',
    faction: 'sylvan',
    name: "Hunter's Volley",
    roleTag: 'Spell',
    manaCost: 3,
    kind: 'spell',
    spellIcon: 'target',
    spellSpriteKey: 'spell_elf_volley',
    accentColor: '#34d399',
    spawnCount: 1,
    baseHp: 0,
    baseDamage: 88,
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
    lv5Trait: '+30% Volley damage',
    desc: 'Emerald arrow storm that marks every hit enemy for crits!',
  },
  elf_watchtower: {
    id: 'elf_watchtower',
    faction: 'sylvan',
    name: 'Starleaf Watchtower',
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
    lv5Trait: '+25% Fire speed',
    desc: 'Long-range sniper tower that marks foes across the river (26s).',
  },
  // ===== Spartans (7) =====
  spartan_hoplites: {
    id: 'spartan_hoplites',
    faction: 'solar',
    name: 'Hoplite Duo',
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
    lv3Trait: 'First hit blocked by Shield Wall',
    lv5Trait: '+25% Armor reduction',
    desc: 'Instant-linked spear duo built to hold the bridge line.',
  },
  spartan_javelin: {
    id: 'spartan_javelin',
    faction: 'solar',
    name: 'Javelin Throwers',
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
    lv3Trait: '+25% Javelin damage',
    lv5Trait: '+20% Range',
    desc: 'Pair of bronze skirmishers backing up the Shield Wall.',
  },
  spartan_captain: {
    id: 'spartan_captain',
    faction: 'solar',
    name: 'Golden Captain',
    roleTag: 'Bruiser',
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
    lv3Trait: '+20% Attack speed',
    lv5Trait: '+30% Cleave radius',
    desc: 'Plumed officer anchoring linked Spartans with heavy slashes.',
  },
  spartan_chariot: {
    id: 'spartan_chariot',
    faction: 'solar',
    name: 'Sun Chariot',
    roleTag: 'Siege Ram',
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
    speed: 92,
    attackRange: 52,
    sightRange: 170,
    attackCooldown: 1.15,
    mass: 4.8,
    radius: 25,
    drawSize: 70,
    splashRadius: 72,
    knockbackForce: 165,
    isCharger: true,
    targetGateOnly: true,
    unlockCost: { coins: 165, gems: 3 },
    upgradeCosts: [
      { coins: 65, gems: 1 },
      { coins: 125, gems: 2 },
      { coins: 205, gems: 3 },
      { coins: 310, gems: 5 },
    ],
    lv3Trait: '+35% Gate smash damage',
    lv5Trait: 'Charge impact stuns 0.9s',
    desc: 'Plows straight toward the Enemy Gate scattering crowds.',
  },
  spartan_ballista: {
    id: 'spartan_ballista',
    faction: 'solar',
    name: 'Sun Ballista',
    roleTag: 'Piercing',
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
    drawSize: 60,
    isRanged: true,
    isPiercing: true,
    unlockCost: { coins: 185, gems: 3 },
    upgradeCosts: [
      { coins: 65, gems: 1 },
      { coins: 130, gems: 2 },
      { coins: 215, gems: 3 },
      { coins: 320, gems: 5 },
    ],
    lv3Trait: '+25% Bolt damage',
    lv5Trait: '+25% Gate damage',
    desc: 'Heavy siege bolt pierces straight through up to 3 enemies.',
  },
  spartan_flare: {
    id: 'spartan_flare',
    faction: 'solar',
    name: 'Solar Flare',
    roleTag: 'Spell',
    manaCost: 4,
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
    lv3Trait: '+0.8s Dazzle stun',
    lv5Trait: '+30% Flare damage',
    desc: 'Dazzles foes with a golden flash and shatters their armor!',
  },
  spartan_turret: {
    id: 'spartan_turret',
    faction: 'solar',
    name: 'Sunfire Turret',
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
  // ===== Orcs (7) =====
  goblin_swarm: {
    id: 'goblin_swarm',
    faction: 'orcs',
    name: 'Goblin Trio',
    roleTag: 'Swarm ×3',
    manaCost: 2,
    kind: 'unit',
    unitKind: 'goblin',
    walkSpriteKey: 'enemy_goblin_walk',
    attackSpriteKey: 'enemy_goblin_attack',
    fallbackWalkKey: 'enemy_goblin_walk',
    fallbackAttackKey: 'enemy_goblin_attack',
    accentColor: '#c8523b',
    spawnCount: 3,
    baseHp: 96,
    baseDamage: 18,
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
    lv3Trait: 'Spawns 4 Goblins',
    lv5Trait: '+18% Move & Attack Speed',
    desc: 'Cheap fast skirmishers that overwhelm lone targets.',
  },
  crossbow: {
    id: 'crossbow',
    faction: 'orcs',
    name: 'Crossbow Ranger',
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
    lv3Trait: 'Heavy Bolts (+25% dmg)',
    lv5Trait: '+20% Range',
    desc: 'Reliable backline shooter that shreds approaching waves.',
  },
  sapper_duo: {
    id: 'sapper_duo',
    faction: 'orcs',
    name: 'Powder Sappers',
    roleTag: 'Siege ×2',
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
    lv5Trait: '+20% Sprint speed',
    desc: 'Sprints straight at the Enemy Gate for massive blast damage.',
  },
  orc_brute: {
    id: 'orc_brute',
    faction: 'orcs',
    name: 'Iron Brute',
    roleTag: 'Bruiser',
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
    lv3Trait: 'Mega Knockback shove',
    lv5Trait: '+25% Cleave radius',
    desc: 'Heavy axe-cleaver that shoves enemy swarms backward.',
  },
  warlord: {
    id: 'warlord',
    faction: 'orcs',
    name: 'Siege Champion',
    roleTag: 'Titan',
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
    lv5Trait: '+30% Gate smash damage',
    desc: 'Armored juggernaut whose warhammer slams shake the lane.',
  },
  barrel_roll: {
    id: 'barrel_roll',
    faction: 'orcs',
    name: 'Barrel Roll',
    roleTag: 'Spell',
    manaCost: 3,
    kind: 'spell',
    spellIcon: 'keg',
    spellSpriteKey: 'spell_barrel_roll',
    accentColor: '#c8523b',
    spawnCount: 1,
    baseHp: 0,
    baseDamage: 102,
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
    lv3Trait: 'Spawns 3 Goblins on impact',
    lv5Trait: '+30% Blast damage',
    desc: 'Bowls foes back and pops 2 Goblin Raiders onto the spot!',
  },
  orc_hut: {
    id: 'orc_hut',
    faction: 'orcs',
    name: 'Goblin War-Hut',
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
    lv3Trait: 'Spawns 3 Goblins on first pulse',
    lv5Trait: 'Pops 2 Goblins when destroyed',
    desc: 'Deploys 2 Goblin Raiders every 6.5s down its lane (28s).',
  },
  // ===== Wizards (7) =====
  wiz_sparks: {
    id: 'wiz_sparks',
    faction: 'pyre',
    name: 'Fire Imps',
    roleTag: 'Swarm ×3',
    manaCost: 2,
    kind: 'unit',
    unitKind: 'goblin',
    walkSpriteKey: 'wiz_imp_walk',
    attackSpriteKey: 'wiz_imp_attack',
    fallbackWalkKey: 'enemy_goblin_walk',
    fallbackAttackKey: 'enemy_goblin_attack',
    placeholderTint: 'hue-rotate(-72deg) saturate(1.9) brightness(1.08)',
    accentColor: '#b388ff',
    spawnCount: 3,
    baseHp: 90,
    baseDamage: 20,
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
    lv3Trait: 'Spawns 4 Fire Imps',
    lv5Trait: '+20% Blast damage',
    desc: 'Cheap spell-charging imps that trigger Spellfire combos.',
  },
  wiz_pyro: {
    id: 'wiz_pyro',
    faction: 'pyre',
    name: 'Fire Mage',
    roleTag: 'Ranged AoE',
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
    baseHp: 138,
    baseDamage: 35,
    speed: 72,
    attackRange: 215,
    sightRange: 255,
    attackCooldown: 1.15,
    mass: 0.95,
    radius: 16,
    drawSize: 54,
    splashRadius: 52,
    isRanged: true,
    upgradeCosts: [
      { coins: 45, gems: 0 },
      { coins: 95, gems: 1 },
      { coins: 165, gems: 2 },
      { coins: 265, gems: 4 },
    ],
    lv3Trait: '+25% Fireball damage',
    lv5Trait: '+25% Blast radius',
    desc: 'Hurls cartoon fireballs that super-charge at 3 Ember Orbs.',
  },
  wiz_prism: {
    id: 'wiz_prism',
    faction: 'pyre',
    name: 'Arcane Prism',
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
    lv3Trait: '+25% Zap damage',
    lv5Trait: '+20% Attack speed',
    desc: 'Floating crystal mage feeding Spellfire charges to your deck.',
  },
  wiz_golem: {
    id: 'wiz_golem',
    faction: 'pyre',
    name: 'Ember Golem',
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
    baseHp: 650,
    baseDamage: 56,
    speed: 50,
    attackRange: 50,
    sightRange: 195,
    attackCooldown: 1.32,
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
    lv5Trait: '+25% Armor reduction',
    desc: 'Runic furnace tank whose 3-Charge slam scorches nearby foes.',
  },
  wiz_phoenix: {
    id: 'wiz_phoenix',
    faction: 'pyre',
    name: 'Phoenix Bot',
    roleTag: 'River-Glide',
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
    lv5Trait: '+30% Gate damage',
    desc: 'Glides effortlessly over the river unleashing fiery slams.',
  },
  wiz_fireball: {
    id: 'wiz_fireball',
    faction: 'pyre',
    name: 'Comet Strike',
    roleTag: 'Spell',
    manaCost: 4,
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
    lv3Trait: 'Leaves longer 5s Ember Patch',
    lv5Trait: '+35% Impact damage',
    desc: 'Drops a cartoon comet that blasts foes and leaves glowing embers!',
  },
  wiz_manawell: {
    id: 'wiz_manawell',
    faction: 'pyre',
    name: 'Arcane Mana Well',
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
};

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

  if (cardId === 'guard') {
    if (lv3) firstHitShield = true;
    if (lv5) armorPct = 0.25;
  } else if (cardId === 'goblin_swarm' || cardId === 'squire_trio') {
    if (lv3) spawnCount = 4;
    if (lv5) {
      speed = Math.round(speed * 1.18);
      attackCooldown = attackCooldown / 1.18;
    }
  } else if (cardId === 'elf_sprites') {
    if (lv3) spawnCount = 4;
    if (lv5) speed = Math.round(speed * 1.2);
  } else if (cardId === 'wiz_sparks') {
    if (lv3) spawnCount = 4;
    if (lv5) damage = Math.round(damage * 1.2);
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
    if (lv3) stunOnHit = 0.8;
    if (lv5) armorPct = 0.25;
  } else if (cardId === 'wiz_golem' || cardId === 'elf_treant') {
    if (lv3) stunOnHit = 0.6;
    if (lv5) armorPct = 0.25;
  } else if (cardId === 'elf_stag') {
    if (lv3) stunOnHit = 0.7;
    if (lv5) speed = Math.round(speed * 1.2);
  } else if (cardId === 'spartan_hoplites') {
    if (lv3) firstHitShield = true;
    if (lv5) armorPct = 0.25;
  } else if (cardId === 'spartan_chariot') {
    if (lv3) gateDmgMult = 1.35;
    if (lv5) stunOnHit = 0.9;
  } else if (cardId === 'spartan_ballista') {
    if (lv3) damage = Math.round(damage * 1.25);
    if (lv5) gateDmgMult = 1.25;
  } else if (cardId === 'royal_cleric') {
    if (lv5) damage = Math.round(damage * 1.25);
  } else if (cardId === 'elf_dancer') {
    if (lv3) attackCooldown = attackCooldown / 1.25;
    if (lv5) damage = Math.round(damage * 1.25);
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
  if (abs < 10_000) return `${sign}${abs}`;
  if (abs < 100_000) return `${sign}${(Math.floor(abs / 100) / 10).toFixed(1)}K`;
  if (abs < 1_000_000) return `${sign}${Math.floor(abs / 1000)}K`;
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
  return `Beat World ${idx} (${EXPEDITIONS[prevId].name}) Wave 20 ★`;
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
  const towerLanes: Array<0 | 1> = w < 10 ? [] : w < 20 ? [mainLane] : [0, 1];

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

  const lockedLane = getLockedLaneForWave(expId, w);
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
