import {
  BIOME_ENEMY_PROFILES,
  CARD_DEFS,
  CASTLE_BUILDINGS,
  COMMANDER_DEFS,
  EXPEDITIONS,
  getBattleKeepSpriteKey,
  getCastleBuildingSpriteKey,
  getEnemyGateSpriteKey,
  isBuildingUnlocked,
} from './data';
import type {
  CastleBuildingId,
  ExpeditionId,
  FactionId,
  SaveDataV1,
} from './saveSchema';

export const SPRITE_KEYS = [
  'king_walk',
  'queen_walk',
  'king_crossbow_ready',
  'king_longbow_ready',
  'king_warstaff_ready',
  'queen_crossbow_ready',
  'queen_longbow_ready',
  'queen_warstaff_ready',
  'weapon_crossbow',
  'weapon_longbow',
  'weapon_warstaff',
  'weapon_quiver',
  'unit_guard_walk',
  'unit_guard_attack',
  'unit_squire_walk',
  'unit_squire_attack',
  'unit_cleric_walk',
  'unit_cleric_attack',
  'unit_knight_walk',
  'unit_knight_attack',
  'elf_sprite_walk',
  'elf_sprite_attack',
  'elf_archer_walk',
  'elf_archer_attack',
  'elf_dancer_walk',
  'elf_dancer_attack',
  'elf_stag_walk',
  'elf_stag_attack',
  'elf_treant_walk',
  'elf_treant_attack',
  'spartan_hoplite_walk',
  'spartan_hoplite_attack',
  'spartan_javelin_walk',
  'spartan_javelin_attack',
  'spartan_captain_walk',
  'spartan_captain_attack',
  'spartan_chariot_walk',
  'spartan_chariot_attack',
  'spartan_ballista_walk',
  'spartan_ballista_attack',
  'wiz_imp_walk',
  'wiz_imp_attack',
  'wiz_mage_walk',
  'wiz_mage_attack',
  'wiz_prism_walk',
  'wiz_prism_attack',
  'wiz_golem_walk',
  'wiz_golem_attack',
  'wiz_phoenix_walk',
  'wiz_phoenix_attack',
  'spell_arrow_rain',
  'spell_frost_nova',
  'spell_barrel_roll',
  'spell_elf_volley',
  'spell_spartan_flare',
  'spell_wiz_meteor',
  'cmd_monarch',
  'cmd_aurelia',
  'cmd_grimgut',
  'cmd_tinkerspark',
  'cmd_lyra',
  'cmd_oakheart',
  'cmd_leos',
  'cmd_solon',
  'cmd_ignis',
  'cmd_vex',
  'gate_orcs',
  'gate_orcs_miniboss',
  'gate_orcs_boss',
  'gate_sylvan',
  'gate_sylvan_miniboss',
  'gate_sylvan_boss',
  'gate_solar',
  'gate_solar_miniboss',
  'gate_solar_boss',
  'gate_pyre',
  'gate_pyre_miniboss',
  'gate_pyre_boss',
  'enemy_tower_sylvan',
  'enemy_tower_solar',
  'enemy_tower_orcs',
  'enemy_tower_pyre',
  'bg_elven_greatwood',
  'bg_spartan_sun_gorge',
  'bg_orc_war_marsh',
  'bg_wizard_ember_spire',
  'bg_citadel_hub',
  'bldg_human_shrine',
  'bldg_orc_hut',
  'bldg_elf_watchtower',
  'bldg_spartan_turret',
  'bldg_wiz_manawell',
  'npc_villager_a_walk',
  'npc_villager_b_walk',
  'npc_sheep_walk',
  'npc_chicken_walk',
  'enemy_goblin_walk',
  'enemy_goblin_attack',
  'enemy_orc_walk',
  'enemy_orc_attack',
  'enemy_sapper_walk',
  'enemy_sapper_attack',
  'enemy_archer_walk',
  'enemy_archer_attack',
  'enemy_boss_walk',
  'enemy_boss_attack',
  'tower_archer_lv2',
  'tower_archer_lv3',
  'tower_bombard_lv3',
  'tower_barracks_lv3',
  'prop_tree',
  'prop_bush',
  'prop_rock',
  'prop_ruin',
  'prop_crystal',
  'castle_keep_lv1',
  'castle_keep_lv2',
  'castle_keep_lv3',
  'castle_keep_lv4',
  'castle_keep_lv5',
  'battle_keep_lv1',
  'battle_keep_lv2',
  'battle_keep_lv3',
  'battle_keep_lv4',
  'battle_keep_lv5',
  'castle_forge_lv1',
  'castle_forge_lv2',
  'castle_forge_lv3',
  'castle_forge_lv4',
  'castle_forge_lv5',
  'castle_masons_lv1',
  'castle_masons_lv2',
  'castle_masons_lv3',
  'castle_masons_lv4',
  'castle_masons_lv5',
  'castle_warcollege_lv1',
  'castle_warcollege_lv2',
  'castle_warcollege_lv3',
  'castle_warcollege_lv4',
  'castle_warcollege_lv5',
  'castle_treasury_lv1',
  'castle_treasury_lv2',
  'castle_treasury_lv3',
  'castle_treasury_lv4',
  'castle_treasury_lv5',
  'castle_spire_lv1',
  'castle_spire_lv2',
  'castle_spire_lv3',
  'castle_spire_lv4',
  'castle_spire_lv5',
  'prop_cache_mana',
  'prop_cache_crate',
  'prop_cache_drum',
  'prop_banner_dawn',
  'prop_keg',
  'prop_meteor',
  'prop_frame_pine',
  'prop_frame_shrub_rock',
  'prop_frame_ivy_ruin',
  'prop_frame_marsh_fern',
  'prop_frame_quarry_cliff',
  'prop_frame_quarry_rubble',
  'prop_frame_crystal_outcrop',
  'prop_frame_crystal_rubble',
  'prop_barricade_sylvan',
  'prop_barricade_solar',
  'prop_marsh_mire',
  'prop_leyline_rune',
  'icon_coins',
  'icon_wood',
  'icon_stone',
  'icon_gems',
  'icon_trophy',
  'icon_mana',
  'icon_keep',
  'icon_gate',
  'icon_swords',
  'icon_shield',
  'icon_wave',
  'icon_boss',
  'icon_cards',
  'icon_map',
  'icon_scroll',
  'icon_crown',
  'icon_axe',
  'icon_leaf',
  'icon_sun',
  'icon_flame',
  'icon_bow',
  'icon_target',
  'icon_bomb',
  'icon_keg',
  'icon_spark',
  'icon_ice',
  'icon_bolt',
  'icon_blast',
  'icon_chest',
  'icon_feather',
  'icon_gauntlet',
  'icon_phoenix',
  'icon_spyglass',
  'icon_paw',
  'icon_heal_gold',
  'icon_heal_green',
  'icon_feast',
  'icon_hammer',
  'icon_dawn_cross',
  'icon_gear',
  'icon_hourglass',
  'icon_heart',
  'icon_flag',
  'icon_radius',
  'icon_lock',
  'icon_unlock',
  'icon_warning',
  'icon_pointer',
] as const;

export type SpriteKey = (typeof SPRITE_KEYS)[number];

const SPRITE_KEY_SET = new Set<string>(SPRITE_KEYS);
const PRELOAD_CONCURRENCY = 12;
const RETRY_DELAYS_MS = [250, 700] as const;

const FACTION_HALL_SPRITE_KEYS: Record<FactionId, SpriteKey> = {
  crownward: 'bldg_human_shrine',
  orcs: 'bldg_orc_hut',
  sylvan: 'bldg_elf_watchtower',
  solar: 'bldg_spartan_turret',
  pyre: 'bldg_wiz_manawell',
};

const WORLD_FRAME_PROP_KEYS: Record<ExpeditionId, readonly [SpriteKey, SpriteKey]> = {
  elven_greatwood: ['prop_frame_pine', 'prop_frame_shrub_rock'],
  spartan_sun_gorge: ['prop_frame_quarry_cliff', 'prop_frame_quarry_rubble'],
  orc_war_marsh: ['prop_frame_ivy_ruin', 'prop_frame_marsh_fern'],
  wizard_ember_spire: ['prop_frame_crystal_outcrop', 'prop_frame_crystal_rubble'],
};

const WORLD_FIXTURE_PROP_KEYS: Record<ExpeditionId, SpriteKey> = {
  elven_greatwood: 'prop_barricade_sylvan',
  spartan_sun_gorge: 'prop_barricade_solar',
  orc_war_marsh: 'prop_marsh_mire',
  wizard_ember_spire: 'prop_leyline_rune',
};

const WORLD_BG_KEYS: Record<ExpeditionId, SpriteKey> = {
  elven_greatwood: 'bg_elven_greatwood',
  spartan_sun_gorge: 'bg_spartan_sun_gorge',
  orc_war_marsh: 'bg_orc_war_marsh',
  wizard_ember_spire: 'bg_wizard_ember_spire',
};

const BOOT_CRITICAL_ICONS: readonly SpriteKey[] = [
  'icon_coins',
  'icon_wood',
  'icon_stone',
  'icon_gems',
  'icon_gear',
  'icon_cards',
  'icon_swords',
  'icon_map',
  'icon_crown',
  'icon_trophy',
  'icon_lock',
  'icon_unlock',
  'icon_keep',
  'icon_shield',
  'icon_mana',
  'icon_wave',
];

const BOOT_CRITICAL_ICON_SET = new Set<string>(BOOT_CRITICAL_ICONS);

export function getDeferredUiIconKeys(): SpriteKey[] {
  return SPRITE_KEYS.filter(
    (key) => key.startsWith('icon_') && !BOOT_CRITICAL_ICON_SET.has(key)
  );
}

function toUniqueSpriteKeys(candidates: readonly (string | undefined | null)[]): SpriteKey[] {
  const out: SpriteKey[] = [];
  const seen = new Set<string>();
  for (const key of candidates) {
    if (key && SPRITE_KEY_SET.has(key) && !seen.has(key)) {
      seen.add(key);
      out.push(key as SpriteKey);
    }
  }
  return out;
}

export function getBuildingTierKey(id: CastleBuildingId, lv: number): SpriteKey {
  const key = getCastleBuildingSpriteKey(id, lv);
  return SPRITE_KEY_SET.has(key) ? (key as SpriteKey) : 'castle_keep_lv1';
}

export function getFactionSpriteKeys(factionId: FactionId): SpriteKey[] {
  const keys: Array<string | undefined> = [FACTION_HALL_SPRITE_KEYS[factionId]];
  for (const card of Object.values(CARD_DEFS)) {
    if (card.faction !== factionId) continue;
    keys.push(
      card.walkSpriteKey,
      card.attackSpriteKey,
      card.spellSpriteKey,
      card.buildingSpriteKey
    );
  }
  for (const cmd of Object.values(COMMANDER_DEFS)) {
    if (cmd.factionId !== factionId) continue;
    keys.push(cmd.portraitSpriteKey);
  }
  return toUniqueSpriteKeys(keys);
}

export function getBootCriticalKeys(save: SaveDataV1): SpriteKey[] {
  const keys: Array<string | undefined> = [
    'bg_citadel_hub',
    'npc_villager_a_walk',
    'npc_villager_b_walk',
    'npc_sheep_walk',
    'npc_chicken_walk',
    `${save.monarchGender}_${save.equippedKit}_ready`,
    `${save.monarchGender}_walk`,
    `weapon_${save.equippedKit}`,
  ];
  if (save.equippedKit === 'longbow') {
    keys.push('weapon_quiver');
  }

  for (const id of Object.keys(CASTLE_BUILDINGS) as CastleBuildingId[]) {
    if (isBuildingUnlocked(id, save)) {
      keys.push(getBuildingTierKey(id, save.castleLevels[id] ?? 1));
    }
  }

  for (const factionId of save.unlockedFactions) {
    keys.push(FACTION_HALL_SPRITE_KEYS[factionId]);
  }

  for (const cardId of save.equippedDeck) {
    const card = CARD_DEFS[cardId];
    if (!card) continue;
    keys.push(
      card.walkSpriteKey,
      card.attackSpriteKey,
      card.spellSpriteKey,
      card.buildingSpriteKey
    );
  }

  const cmd = COMMANDER_DEFS[save.equippedCommander];
  if (cmd?.portraitSpriteKey) {
    keys.push(cmd.portraitSpriteKey);
  }

  for (const key of BOOT_CRITICAL_ICONS) {
    keys.push(key);
  }

  return toUniqueSpriteKeys(keys);
}

export function getWorldSpriteKeys(expeditionId: ExpeditionId, save: SaveDataV1): SpriteKey[] {
  const exp = EXPEDITIONS[expeditionId];
  const enemyFactionId = exp.enemyFactionId;
  const keys: Array<string | undefined> = [
    `bg_${expeditionId}`,
    getEnemyGateSpriteKey(expeditionId, 1),
    getEnemyGateSpriteKey(expeditionId, 5),
    getEnemyGateSpriteKey(expeditionId, 10),
    `enemy_tower_${enemyFactionId}`,
    ...WORLD_FRAME_PROP_KEYS[expeditionId],
    WORLD_FIXTURE_PROP_KEYS[expeditionId],
    getBattleKeepSpriteKey(save.castleLevels.keep ?? 1),
    'prop_cache_mana',
    'prop_cache_crate',
    'prop_cache_drum',
    'prop_keg',
    'prop_meteor',
  ];

  if ((save.castleLevels.masons ?? 1) >= 2) {
    keys.push('tower_archer_lv2', 'tower_archer_lv3');
  }

  const profile = BIOME_ENEMY_PROFILES[expeditionId];
  for (const slot of Object.values(profile.units)) {
    keys.push(slot.walkSpriteKey, slot.attackSpriteKey);
  }

  return toUniqueSpriteKeys(keys);
}

class SpriteRegistry {
  private images = new Map<string, HTMLImageElement>();
  private loadPromise: Promise<void> | null = null;
  private inFlight = new Map<string, Promise<void>>();
  private lazyAttempts = new Map<string, number>();

  private loadKey(key: string, maxRetries = 2, decodeOnLoad = false): Promise<void> {
    if (this.images.has(key)) return Promise.resolve();
    const existing = this.inFlight.get(key);
    if (existing) return existing;
    if (typeof Image === 'undefined') return Promise.resolve();

    const task = (async () => {
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        const ok = await new Promise<boolean>((resolve) => {
          const img = new Image();
          img.onload = () => {
            if (img.naturalWidth > 0) {
              const finish = () => {
                this.images.set(key, img);
                resolve(true);
              };
              if (decodeOnLoad && typeof img.decode === 'function') {
                void img.decode().catch(() => {}).finally(finish);
              } else {
                finish();
              }
            } else {
              resolve(false);
            }
          };
          img.onerror = () => resolve(false);
          img.src = attempt === 0 ? `./sprites/${key}.webp` : `./sprites/${key}.webp?r=${attempt}`;
        });
        if (ok) break;
        if (attempt < maxRetries) {
          const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
          await new Promise<void>((r) => setTimeout(r, delay));
        }
      }
    })().finally(() => {
      this.inFlight.delete(key);
    });

    this.inFlight.set(key, task);
    return task;
  }

  public has(key: string): boolean {
    return this.images.has(key);
  }

  public evictInactiveWorldBgs(activeExpeditionId?: ExpeditionId | null): number {
    const keepKey = activeExpeditionId ? WORLD_BG_KEYS[activeExpeditionId] : null;
    let evicted = 0;
    for (const bgKey of Object.values(WORLD_BG_KEYS)) {
      if (bgKey !== keepKey && this.images.has(bgKey)) {
        this.images.delete(bgKey);
        this.lazyAttempts.delete(bgKey);
        evicted++;
      }
    }
    return evicted;
  }

  public preloadKeys(
    keys: readonly string[],
    onProgress?: (ratio: number) => void,
    options?: { concurrency?: number; decode?: boolean }
  ): Promise<void> {
    const pendingSet = new Set<string>();
    for (const k of keys) {
      if (SPRITE_KEY_SET.has(k) && !this.images.has(k)) {
        pendingSet.add(k);
      }
    }
    const pending = Array.from(pendingSet);
    const pendingCount = pending.length;
    if (pendingCount === 0) {
      onProgress?.(1);
      return Promise.resolve();
    }

    let done = 0;
    let nextIdx = 0;
    const workerLimit = Math.max(1, options?.concurrency ?? PRELOAD_CONCURRENCY);
    const decode = Boolean(options?.decode);
    const workerCount = Math.min(workerLimit, pendingCount);

    const runWorker = async () => {
      while (nextIdx < pendingCount) {
        const key = pending[nextIdx++];
        await this.loadKey(key, 2, decode);
        done++;
        onProgress?.(done / pendingCount);
      }
    };

    return Promise.all(
      Array.from({ length: workerCount }, () => runWorker())
    ).then(() => {});
  }

  public isWorldPreloaded(expeditionId: ExpeditionId, save: SaveDataV1): boolean {
    return getWorldSpriteKeys(expeditionId, save).every((k) => this.images.has(k));
  }

  public preloadWorld(
    expeditionId: ExpeditionId,
    save: SaveDataV1,
    onProgress?: (ratio: number) => void,
    options?: { concurrency?: number; decode?: boolean }
  ): Promise<void> {
    return this.preloadKeys(getWorldSpriteKeys(expeditionId, save), onProgress, options);
  }

  public preloadAll(onProgress?: (ratio: number) => void): Promise<void> {
    if (this.loadPromise) return this.loadPromise;

    let done = 0;
    let nextIdx = 0;
    const total = SPRITE_KEYS.length;
    const workerCount = Math.min(PRELOAD_CONCURRENCY, total);

    const runWorker = async () => {
      while (nextIdx < total) {
        const key = SPRITE_KEYS[nextIdx++];
        await this.loadKey(key, 2);
        done++;
        onProgress?.(done / total);
      }
    };

    this.loadPromise = Promise.all(
      Array.from({ length: workerCount }, () => runWorker())
    ).then(() => {});

    return this.loadPromise;
  }

  public get(key: string): HTMLImageElement | undefined {
    const cached = this.images.get(key);
    if (cached) return cached;
    if (
      typeof Image !== 'undefined' &&
      SPRITE_KEY_SET.has(key) &&
      !this.inFlight.has(key)
    ) {
      const tries = this.lazyAttempts.get(key) ?? 0;
      if (tries < 2) {
        this.lazyAttempts.set(key, tries + 1);
        void this.loadKey(key, 1);
      }
    }
    return undefined;
  }
}

export const spriteRegistry = new SpriteRegistry();
