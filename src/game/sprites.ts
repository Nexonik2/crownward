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
  isWorldUnlocked,
  WORLD_ORDER,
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
  'unit_arbalest_walk',
  'unit_arbalest_attack',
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
  'elf_shadow_archer_walk',
  'elf_shadow_archer_attack',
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
  'spartan_oracle_walk',
  'spartan_oracle_attack',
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
  'wiz_arcanist_walk',
  'wiz_arcanist_attack',
  'asc_paladin_walk',
  'asc_paladin_attack',
  'asc_starleaf_walk',
  'asc_starleaf_attack',
  'asc_strategos_walk',
  'asc_strategos_attack',
  'asc_juggernaut_walk',
  'asc_juggernaut_attack',
  'asc_archmage_walk',
  'asc_archmage_attack',
  'spell_arrow_rain',
  'spell_frost_nova',
  'spell_barrel_roll',
  'spell_elf_volley',
  'spell_spartan_flare',
  'spell_wiz_meteor',
  'cmd_monarch',
  'cmd_aurelia',
  'cmd_aurelia_ready',
  'cmd_grimgut',
  'cmd_grimgut_ready',
  'cmd_tinkerspark',
  'cmd_tinkerspark_ready',
  'cmd_lyra',
  'cmd_lyra_ready',
  'cmd_oakheart',
  'cmd_oakheart_ready',
  'cmd_leos',
  'cmd_leos_ready',
  'cmd_solon',
  'cmd_solon_ready',
  'cmd_ignis',
  'cmd_ignis_ready',
  'cmd_vex',
  'cmd_vex_ready',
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
  'thumb_elven_greatwood',
  'thumb_spartan_sun_gorge',
  'thumb_orc_war_marsh',
  'thumb_wizard_ember_spire',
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
  'orc_bombardier_walk',
  'orc_bombardier_attack',
  'tower_archer_lv2',
  'tower_archer_lv3',
  'tower_bombard_lv3',
  'tower_barracks_lv3',
  'tower_turret_sylvan',
  'tower_turret_solar',
  'tower_turret_orcs',
  'tower_turret_pyre',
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
  'battle_keep_sylvan',
  'battle_keep_solar',
  'battle_keep_orcs',
  'battle_keep_pyre',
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
const IDLE_CONCURRENCY = 2;
const RETRY_DELAYS_MS = [250, 700] as const;

export const WORLD_THUMB_KEYS: Record<ExpeditionId, SpriteKey> = {
  elven_greatwood: 'thumb_elven_greatwood',
  spartan_sun_gorge: 'thumb_spartan_sun_gorge',
  orc_war_marsh: 'thumb_orc_war_marsh',
  wizard_ember_spire: 'thumb_wizard_ember_spire',
};

export function getPrimaryBattlefrontId(save: SaveDataV1): ExpeditionId {
  if (save.activeRun && EXPEDITIONS[save.activeRun.expeditionId]) {
    return save.activeRun.expeditionId;
  }
  for (let i = WORLD_ORDER.length - 1; i >= 0; i--) {
    const id = WORLD_ORDER[i];
    if (isWorldUnlocked(id, save.expeditionBestWave)) {
      return id;
    }
  }
  return 'elven_greatwood';
}

const FACTION_HALL_SPRITE_KEYS: Record<FactionId, SpriteKey> = {
  crownward: 'bldg_human_shrine',
  orcs: 'bldg_orc_hut',
  sylvan: 'bldg_elf_watchtower',
  solar: 'bldg_spartan_turret',
  pyre: 'bldg_wiz_manawell',
};

export const FACTION_BATTLE_KEEP_KEYS: Partial<Record<FactionId, SpriteKey>> = {
  sylvan: 'battle_keep_sylvan',
  solar: 'battle_keep_solar',
  orcs: 'battle_keep_orcs',
  pyre: 'battle_keep_pyre',
};

export const FACTION_TURRET_SPRITE_KEYS: Partial<Record<FactionId, SpriteKey>> = {
  sylvan: 'tower_turret_sylvan',
  solar: 'tower_turret_solar',
  orcs: 'tower_turret_orcs',
  pyre: 'tower_turret_pyre',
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

export function getDeferredUiIconKeys(): SpriteKey[] {
  return [];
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
  const keys: Array<string | undefined> = [
    FACTION_HALL_SPRITE_KEYS[factionId],
    FACTION_BATTLE_KEEP_KEYS[factionId],
    FACTION_TURRET_SPRITE_KEYS[factionId],
  ];
  for (const card of Object.values(CARD_DEFS)) {
    if (card.faction !== factionId) continue;
    keys.push(
      card.walkSpriteKey,
      card.attackSpriteKey,
      card.spellSpriteKey,
      card.buildingSpriteKey,
      card.fallbackWalkKey,
      card.fallbackAttackKey,
      card.buildingFallbackSpriteKey
    );
  }
  for (const cmd of Object.values(COMMANDER_DEFS)) {
    if (cmd.factionId !== factionId) continue;
    keys.push(cmd.portraitSpriteKey, cmd.readySpriteKey);
  }
  return toUniqueSpriteKeys(keys);
}

const BOOT_CANVAS_ICON_KEYS: readonly SpriteKey[] = [
  'icon_lock',
  'icon_crown',
  'icon_leaf',
  'icon_sun',
  'icon_axe',
  'icon_flame',
];

const BOOT_DOM_ICON_KEYS: readonly SpriteKey[] = [
  'icon_coins',
  'icon_wood',
  'icon_stone',
  'icon_gems',
  'icon_trophy',
  'icon_gear',
  'icon_cards',
  'icon_swords',
  'icon_map',
  'icon_keep',
  'icon_scroll',
  'icon_warning',
];

export function getBootCanvasKeys(save: SaveDataV1): SpriteKey[] {
  const keys: Array<string | undefined> = [
    'bg_citadel_hub',
    'npc_villager_a_walk',
    'npc_villager_b_walk',
    'npc_sheep_walk',
    'npc_chicken_walk',
    ...BOOT_CANVAS_ICON_KEYS,
  ];

  for (const id of Object.keys(CASTLE_BUILDINGS) as CastleBuildingId[]) {
    if (isBuildingUnlocked(id, save)) {
      keys.push(getBuildingTierKey(id, save.castleLevels[id] ?? 1));
    }
  }

  for (const factionId of save.unlockedFactions) {
    keys.push(FACTION_HALL_SPRITE_KEYS[factionId]);
  }

  return toUniqueSpriteKeys(keys);
}

export function getBootDomKeys(save: SaveDataV1): SpriteKey[] {
  const keys: Array<string | undefined> = [
    COMMANDER_DEFS[save.equippedCommander]?.portraitSpriteKey,
    ...BOOT_DOM_ICON_KEYS,
  ];
  return toUniqueSpriteKeys(keys);
}

export function getBootCriticalKeys(save: SaveDataV1): SpriteKey[] {
  return toUniqueSpriteKeys([...getBootCanvasKeys(save), ...getBootDomKeys(save)]);
}

export function getTier1WarmupKeys(save: SaveDataV1): SpriteKey[] {
  const keys: Array<string | undefined> = [
    ...getWorldSpriteKeys(getPrimaryBattlefrontId(save), save),
    ...Object.values(WORLD_THUMB_KEYS),
  ];

  for (const cardId of save.equippedDeck) {
    const card = CARD_DEFS[cardId];
    if (!card) continue;
    keys.push(
      card.walkSpriteKey,
      card.attackSpriteKey,
      card.spellSpriteKey,
      card.buildingSpriteKey,
      card.fallbackWalkKey,
      card.fallbackAttackKey,
      card.buildingFallbackSpriteKey
    );
  }

  for (const cardId of save.awakenedCards ?? []) {
    const asc = CARD_DEFS[cardId]?.ascended;
    if (asc) {
      keys.push(asc.walkSpriteKey, asc.attackSpriteKey);
    }
  }

  const cmdSet = new Set([...save.unlockedCommanders, save.equippedCommander]);
  for (const cmdId of cmdSet) {
    const cmd = COMMANDER_DEFS[cmdId];
    if (!cmd) continue;
    keys.push(cmd.portraitSpriteKey, cmd.readySpriteKey);
    if (cmdId === 'monarch') {
      keys.push(`${save.monarchGender}_${save.equippedKit}_ready`);
    }
  }

  for (const key of SPRITE_KEYS) {
    if (key.startsWith('icon_')) {
      keys.push(key);
    }
  }

  return toUniqueSpriteKeys(keys);
}

export function getWorldSpriteKeys(expeditionId: ExpeditionId, save: SaveDataV1): SpriteKey[] {
  const exp = EXPEDITIONS[expeditionId];
  const enemyFactionId = exp.enemyFactionId;
  const cmdDef = COMMANDER_DEFS[save.equippedCommander];
  const cmdFaction = cmdDef?.factionId;
  const keys: Array<string | undefined> = [
    `bg_${expeditionId}`,
    getEnemyGateSpriteKey(expeditionId, 1),
    getEnemyGateSpriteKey(expeditionId, 5),
    getEnemyGateSpriteKey(expeditionId, 10),
    `enemy_tower_${enemyFactionId}`,
    ...WORLD_FRAME_PROP_KEYS[expeditionId],
    WORLD_FIXTURE_PROP_KEYS[expeditionId],
    getBattleKeepSpriteKey(save.castleLevels.keep ?? 1, cmdFaction),
    save.equippedCommander === 'monarch'
      ? `${save.monarchGender}_${save.equippedKit}_ready`
      : cmdDef?.readySpriteKey,
    'prop_cache_mana',
    'prop_cache_crate',
    'prop_cache_drum',
    'prop_keg',
    'prop_meteor',
  ];

  if ((save.castleLevels.masons ?? 1) >= 2) {
    keys.push('tower_archer_lv2', 'tower_archer_lv3');
    if (cmdFaction && cmdFaction !== 'crownward' && FACTION_TURRET_SPRITE_KEYS[cmdFaction]) {
      keys.push(FACTION_TURRET_SPRITE_KEYS[cmdFaction]);
    }
  }

  const profile = BIOME_ENEMY_PROFILES[expeditionId];
  for (const slot of Object.values(profile.units)) {
    keys.push(slot.walkSpriteKey, slot.attackSpriteKey);
  }

  return toUniqueSpriteKeys(keys);
}

interface IdleQueueItem {
  key: SpriteKey;
  decode: boolean;
}

class SpriteRegistry {
  private images = new Map<string, HTMLImageElement>();
  private loadPromise: Promise<void> | null = null;
  private inFlight = new Map<string, Promise<void>>();
  private lazyAttempts = new Map<string, number>();

  // IdleAssetUnpacker state
  private idleQueue: IdleQueueItem[] = [];
  private idleQueuedSet = new Set<string>();
  private idlePaused = false;
  private idleActiveCount = 0;
  private idleHandle: { kind: 'idle' | 'timeout'; id: number } | null = null;

  private cancelIdleHandle(): void {
    if (!this.idleHandle || typeof window === 'undefined') return;
    if (
      this.idleHandle.kind === 'idle' &&
      typeof window.cancelIdleCallback === 'function'
    ) {
      window.cancelIdleCallback(this.idleHandle.id);
    } else if (typeof window.clearTimeout === 'function') {
      window.clearTimeout(this.idleHandle.id);
    }
    this.idleHandle = null;
  }

  private scheduleIdleSlice(): void {
    if (
      this.idlePaused ||
      this.idleHandle !== null ||
      this.idleQueue.length === 0 ||
      this.idleActiveCount >= IDLE_CONCURRENCY ||
      typeof window === 'undefined'
    ) {
      return;
    }

    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(
        (deadline) => {
          this.idleHandle = null;
          this.runIdleSlice(deadline);
        },
        { timeout: 250 }
      );
      this.idleHandle = { kind: 'idle', id };
    } else if (typeof window.setTimeout === 'function') {
      const id = window.setTimeout(() => {
        this.idleHandle = null;
        this.runIdleSlice();
      }, 32);
      this.idleHandle = { kind: 'timeout', id };
    }
  }

  private runIdleSlice(deadline?: IdleDeadline): void {
    if (this.idlePaused || this.idleQueue.length === 0) return;
    let decodedThisSlice = false;
    let launched = 0;

    while (
      !this.idlePaused &&
      this.idleActiveCount < IDLE_CONCURRENCY &&
      this.idleQueue.length > 0
    ) {
      if (launched > 0 && deadline && deadline.timeRemaining() < 2) {
        break;
      }
      const next = this.idleQueue.shift()!;
      this.idleQueuedSet.delete(next.key);
      if (this.images.has(next.key)) continue;

      const allowDecode = next.decode && !decodedThisSlice;
      if (allowDecode) {
        decodedThisSlice = true;
      }

      this.idleActiveCount++;
      launched++;
      void this.loadKey(next.key, 1, allowDecode).finally(() => {
        this.idleActiveCount = Math.max(0, this.idleActiveCount - 1);
        this.scheduleIdleSlice();
      });
    }

    if (!this.idlePaused && this.idleQueue.length > 0 && this.idleActiveCount < IDLE_CONCURRENCY) {
      this.scheduleIdleSlice();
    }
  }

  private promoteIdleKeys(keys: readonly string[]): void {
    if (this.idleQueue.length === 0) return;
    let removedAny = false;
    const targetSet = new Set(keys);
    for (const k of targetSet) {
      if (this.idleQueuedSet.has(k)) {
        this.idleQueuedSet.delete(k);
        removedAny = true;
      }
    }
    if (removedAny) {
      this.idleQueue = this.idleQueue.filter((item) => this.idleQueuedSet.has(item.key));
    }
  }

  public enqueueIdlePreload(
    keys: readonly string[],
    options?: { decode?: boolean }
  ): void {
    const decode = Boolean(options?.decode);
    for (const k of keys) {
      if (!SPRITE_KEY_SET.has(k)) continue;
      if (this.images.has(k)) continue;
      if (this.idleQueuedSet.has(k)) {
        if (decode) {
          const item = this.idleQueue.find((q) => q.key === k);
          if (item) item.decode = true;
        }
        continue;
      }
      this.idleQueuedSet.add(k);
      this.idleQueue.push({ key: k as SpriteKey, decode });
    }
    this.scheduleIdleSlice();
  }

  public setIdlePreloadPaused(paused: boolean): void {
    if (this.idlePaused === paused) return;
    this.idlePaused = paused;
    if (paused) {
      this.cancelIdleHandle();
    } else {
      this.scheduleIdleSlice();
    }
  }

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
    this.promoteIdleKeys(keys);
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
