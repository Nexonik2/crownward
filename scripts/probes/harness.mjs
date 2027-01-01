import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';
import { createServer } from 'vite';

export const ROOT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');

export function createMockContext2D() {
  const noop = () => {};
  const grad = () => ({ addColorStop: noop });
  return new Proxy(
    {
      canvas: { width: 840, height: 1340 },
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      font: '12px sans-serif',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      lineCap: 'butt',
      lineJoin: 'round',
      shadowColor: 'transparent',
      shadowBlur: 0,
      createLinearGradient: grad,
      createRadialGradient: grad,
      createPattern: () => ({}),
      measureText: (t) => ({ width: String(t ?? '').length * 7 }),
      getImageData: (_x, _y, w, h) => ({
        data: new Uint8ClampedArray(Math.max(1, w) * Math.max(1, h) * 4),
        width: w,
        height: h,
      }),
    },
    {
      get(target, prop) {
        if (prop in target) return target[prop];
        return noop;
      },
    }
  );
}

export function createMockCanvas(width = 1280, height = 900) {
  const ctx = createMockContext2D();
  return {
    width,
    height,
    clientWidth: width,
    clientHeight: height,
    style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height, right: width, bottom: height }),
    getContext: (kind) => (kind === '2d' ? ctx : null),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
}

export function installEngineGlobals() {
  const prev = {
    window: globalThis.window,
    document: globalThis.document,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
    AudioContext: globalThis.AudioContext,
  };

  globalThis.window = {
    devicePixelRatio: 1,
    innerWidth: 1280,
    innerHeight: 900,
    addEventListener: () => {},
    removeEventListener: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout: (fn) => {
      // No-op delayed sound timers in headless probe
      void fn;
      return 1;
    },
  };
  globalThis.document = {
    createElement: (tag) => (tag === 'canvas' ? createMockCanvas(256, 256) : {}),
  };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};

  return () => {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  };
}

export function createHeadlessEngine(ExpeditionEngine, save, expeditionId = 'elven_greatwood', startWave = 1) {
  let latestHud = null;
  const checkpoints = [];
  const runResults = [];
  const engine = new ExpeditionEngine(
    createMockCanvas(1280, 900),
    expeditionId,
    startWave,
    save,
    {
      onHudUpdate: (s) => {
        latestHud = s;
      },
      onWaveCheckpoint: (cp, cleared, isBoss) => {
        checkpoints.push({ cp, cleared, isBoss });
      },
      onRunComplete: (res) => {
        runResults.push(res);
      },
    }
  );
  // Skip headstart draft if startWave >= 10
  if (engine.phase === 'perk_draft' && engine.perkChoices.length > 0) {
    engine.pickPerk(engine.perkChoices[0].perk.id);
  }
  return {
    engine,
    getHud: () => {
      engine.pushHudSnapshot();
      return latestHud;
    },
    checkpoints,
    runResults,
  };
}

export function stepSim(engine, totalSec, dt = 0.05) {
  const steps = Math.ceil(totalSec / dt);
  for (let i = 0; i < steps; i++) {
    if (engine.phase === 'wave') {
      engine.updateSimulation(dt);
    } else if (engine.phase === 'wave_clear') {
      engine.waveClearTransitionTimer -= dt;
      if (engine.waveClearTransitionTimer <= 0) {
        engine.rollPerkChoices(engine.currentWave.isMiniboss, engine.currentWave.isBoss);
        engine.isHeadstartDraft = false;
        engine.phase = 'perk_draft';
        engine.pushHudSnapshot();
      }
    }
  }
}

export async function createProbeContext() {
  let totalChecks = 0;
  let failedChecks = 0;
  const failures = [];
  const advisories = [];

  function check(cond, msg) {
    totalChecks++;
    if (!cond) {
      failedChecks++;
      failures.push(msg);
      console.error(`  [FAIL] ${msg}`);
      return false;
    }
    return true;
  }

  function advise(msg) {
    advisories.push(msg);
    console.log(`  [INFO] ${msg}`);
  }

  async function runProbe(title, fn) {
    console.log(`\n=== ${title} ===`);
    const before = failedChecks;
    try {
      await fn();
      if (failedChecks === before) {
        console.log(`  [PASS] ${title}`);
      }
    } catch (err) {
      if (failedChecks === before) {
        failedChecks++;
        failures.push(`${title}: ${err?.stack ?? err?.message ?? String(err)}`);
      }
      console.error(`  [ERROR] ${title}: ${err?.stack ?? err?.message ?? String(err)}`);
    }
  }

  const vite = await createServer({
    root: ROOT_DIR,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });
  const restoreGlobals = installEngineGlobals();

  try {
    const saveMod = await vite.ssrLoadModule('/src/game/saveSchema.ts');
    const dataMod = await vite.ssrLoadModule('/src/game/data.ts');
    const engineMod = await vite.ssrLoadModule('/src/game/expeditionEngine.ts');
    const kwMod = await vite.ssrLoadModule('/src/ui/decreeKeywords.tsx');
    const audioMod = await vite.ssrLoadModule('/src/game/audio.ts');
    const castleSceneMod = await vite.ssrLoadModule('/src/game/castleScene.ts');
    const spritesMod = await vite.ssrLoadModule('/src/game/sprites.ts');
    const animMod = await vite.ssrLoadModule('/src/game/animator.ts');
    const fmbMod = await vite.ssrLoadModule('/src/ui/FactionManaBadge.tsx');
    const castleHudMod = await vite.ssrLoadModule('/src/ui/CastleHUD.tsx');

    const close = async () => {
      try {
        restoreGlobals();
      } finally {
        await vite.close();
      }
    };

    const getSummary = () => ({ totalChecks, failedChecks, failures, advisories });

    return {
      // Node & libraries
      fs,
      path,
      process,
      React,
      renderToStaticMarkup,
      sharp,
      ROOT_DIR,
      vite,
      // Harness API
      check,
      advise,
      runProbe,
      getSummary,
      close,
      createMockContext2D,
      createMockCanvas,
      createHeadlessEngine,
      stepSim,
      // Module namespaces
      saveMod,
      dataMod,
      engineMod,
      kwMod,
      audioMod,
      castleSceneMod,
      spritesMod,
      animMod,
      fmbMod,
      castleHudMod,
      // saveSchema
      ALL_FACTION_IDS: saveMod.ALL_FACTION_IDS,
      ALL_COMMANDER_IDS: saveMod.ALL_COMMANDER_IDS,
      ALL_CARD_IDS: saveMod.ALL_CARD_IDS,
      STARTER_FACTIONS: saveMod.STARTER_FACTIONS,
      STARTER_COMMANDERS: saveMod.STARTER_COMMANDERS,
      STARTER_CARDS: saveMod.STARTER_CARDS,
      createDefaultSave: saveMod.createDefaultSave,
      parseAndMigrateSave: saveMod.parseAndMigrateSave,
      getRequiredDeckSize: saveMod.getRequiredDeckSize,
      MAX_DECK_SIZE: saveMod.MAX_DECK_SIZE,
      ALL_ASCENDED_PERK_IDS: saveMod.ALL_ASCENDED_PERK_IDS,
      PRESTIGE_CARD_BY_FACTION: saveMod.PRESTIGE_CARD_BY_FACTION,
      ALL_RELIC_IDS: saveMod.ALL_RELIC_IDS,
      VALID_RELIC_IDS: saveMod.VALID_RELIC_IDS,
      AWAKENABLE_CARD_IDS: saveMod.AWAKENABLE_CARD_IDS,
      getMaxEquippedRelics: saveMod.getMaxEquippedRelics,
      VALID_CURSE_IDS: saveMod.VALID_CURSE_IDS,
      VALID_ALCHEMIST_BUFF_IDS: saveMod.VALID_ALCHEMIST_BUFF_IDS,
      VALID_ALCHEMIST_DRAWBACK_IDS: saveMod.VALID_ALCHEMIST_DRAWBACK_IDS,
      parseSavedRunCheckpoint: saveMod.parseSavedRunCheckpoint,
      // data
      CARD_DEFS: dataMod.CARD_DEFS,
      ROLE_META: dataMod.ROLE_META,
      TRAIT_META: dataMod.TRAIT_META,
      getAffectedDeckCardsForPerk: dataMod.getAffectedDeckCardsForPerk,
      ARCHETYPE_ORDER: dataMod.ARCHETYPE_ORDER,
      ARCHETYPE_SYNERGY_DEFS: dataMod.ARCHETYPE_SYNERGY_DEFS,
      computeArchetypeSynergies: dataMod.computeArchetypeSynergies,
      ALCHEMIST_BUFF_DEFS: dataMod.ALCHEMIST_BUFF_DEFS,
      ALCHEMIST_DRAWBACK_DEFS: dataMod.ALCHEMIST_DRAWBACK_DEFS,
      getAlchemistModifierById: dataMod.getAlchemistModifierById,
      rollAlchemistOffersForCard: dataMod.rollAlchemistOffersForCard,
      getFilteredDrawbacksForBuff: dataMod.getFilteredDrawbacksForBuff,
      CURSE_DEFS: dataMod.CURSE_DEFS,
      MAX_ACTIVE_CURSES: dataMod.MAX_ACTIVE_CURSES,
      CURSE_WAVES: dataMod.CURSE_WAVES,
      CURSE_LOOT_BONUS_PER_STACK: dataMod.CURSE_LOOT_BONUS_PER_STACK,
      CURSE_RELIC_BONUS_PER_STACK: dataMod.CURSE_RELIC_BONUS_PER_STACK,
      MAX_RELIC_DROP_CHANCE: dataMod.MAX_RELIC_DROP_CHANCE,
      getCurseDefById: dataMod.getCurseDefById,
      getWaveActInfo: dataMod.getWaveActInfo,
      CARD_AWAKENING_COST: dataMod.CARD_AWAKENING_COST,
      isCardAwakened: dataMod.isCardAwakened,
      canAwakenCard: dataMod.canAwakenCard,
      getCardAspectChoice: dataMod.getCardAspectChoice,
      getEffectiveCardDisplay: dataMod.getEffectiveCardDisplay,
      CASTLE_BUILDINGS: dataMod.CASTLE_BUILDINGS,
      ENEMY_DEFS: dataMod.ENEMY_DEFS,
      PERK_DEFS: dataMod.PERK_DEFS,
      ASCENDED_PERK_DEFS: dataMod.ASCENDED_PERK_DEFS,
      ALL_PERK_DEFS: dataMod.ALL_PERK_DEFS,
      PERK_TREE_TAGS: dataMod.PERK_TREE_TAGS,
      getPerkDefById: dataMod.getPerkDefById,
      computeTreePoints: dataMod.computeTreePoints,
      OVERFLOW_GRANT_PERKS: dataMod.OVERFLOW_GRANT_PERKS,
      MAX_PERK_LEVEL: dataMod.MAX_PERK_LEVEL,
      EXPEDITIONS: dataMod.EXPEDITIONS,
      WORLD_ORDER: dataMod.WORLD_ORDER,
      ENEMY_TOWER_DEFS: dataMod.ENEMY_TOWER_DEFS,
      FACTION_DEFS: dataMod.FACTION_DEFS,
      FACTION_MASTERY_DEFS: dataMod.FACTION_MASTERY_DEFS,
      PRESTIGE_HALL_CARDS: dataMod.PRESTIGE_HALL_CARDS,
      getCardUpgradeCostWithDiscount: dataMod.getCardUpgradeCostWithDiscount,
      RELIC_DEFS: dataMod.RELIC_DEFS,
      getRelicDefById: dataMod.getRelicDefById,
      getRelicDropChance: dataMod.getRelicDropChance,
      getRelicsForWorld: dataMod.getRelicsForWorld,
      ROYAL_TRADER_OFFERS: dataMod.ROYAL_TRADER_OFFERS,
      COMMANDER_DEFS: dataMod.COMMANDER_DEFS,
      ROYAL_BLESSINGS: dataMod.ROYAL_BLESSINGS,
      ROYAL_KITS: dataMod.ROYAL_KITS,
      BIOME_ENEMY_PROFILES: dataMod.BIOME_ENEMY_PROFILES,
      BATTLE_KEEP_PLATFORM_ANCHORS: dataMod.BATTLE_KEEP_PLATFORM_ANCHORS,
      FACTION_BATTLE_KEEP_ANCHORS: dataMod.FACTION_BATTLE_KEEP_ANCHORS,
      isBuildingUnlocked: dataMod.isBuildingUnlocked,
      getNewBuildingsUnlockedAtKeepLevel: dataMod.getNewBuildingsUnlockedAtKeepLevel,
      getExpeditionMilestoneUnlocks: dataMod.getExpeditionMilestoneUnlocks,
      getBattleKeepSpriteKey: dataMod.getBattleKeepSpriteKey,
      getPerkDescAtLevel: dataMod.getPerkDescAtLevel,
      getCardStatsAtLevel: dataMod.getCardStatsAtLevel,
      generateLaneWave: dataMod.generateLaneWave,
      getCheckpointBaselineSummary: dataMod.getCheckpointBaselineSummary,
      formatCompactNumber: dataMod.formatCompactNumber,
      getLockedLaneForWave: dataMod.getLockedLaneForWave,
      PERK_RARITY_ORDER: dataMod.PERK_RARITY_ORDER,
      getMaxDecreeRarityForKeepLevel: dataMod.getMaxDecreeRarityForKeepLevel,
      clampDecreeRarity: dataMod.clampDecreeRarity,
      // expeditionEngine
      ExpeditionEngine: engineMod.ExpeditionEngine,
      KEEP_FOOTPRINT: engineMod.KEEP_FOOTPRINT,
      DEPLOY_MAX_Y: engineMod.DEPLOY_MAX_Y,
      isInsideKeepFootprint: engineMod.isInsideKeepFootprint,
      computeUnitSpawnPositions: engineMod.computeUnitSpawnPositions,
      computeMobileUnitVisualScale: engineMod.computeMobileUnitVisualScale,
      computeMobileStructureVisualScale: engineMod.computeMobileStructureVisualScale,
      getBattleLayoutMode: engineMod.getBattleLayoutMode,
      isCompactBattleViewport: engineMod.isCompactBattleViewport,
      getRampageDmgPerStack: engineMod.getRampageDmgPerStack,
      getRampageSpeedPerStack: engineMod.getRampageSpeedPerStack,
      getBattleKeepDrawBox: engineMod.getBattleKeepDrawBox,
      getCommanderAnchorPos: engineMod.getCommanderAnchorPos,
      getCardSummonArchetype: engineMod.getCardSummonArchetype,
      getUnitAttackSound: engineMod.getUnitAttackSound,
      // sprites
      SPRITE_KEYS: spritesMod.SPRITE_KEYS,
      spriteRegistry: spritesMod.spriteRegistry,
      getBootCriticalKeys: spritesMod.getBootCriticalKeys,
      getBootCanvasKeys: spritesMod.getBootCanvasKeys,
      getBootDomKeys: spritesMod.getBootDomKeys,
      getTier1WarmupKeys: spritesMod.getTier1WarmupKeys,
      getWorldSpriteKeys: spritesMod.getWorldSpriteKeys,
      getFactionSpriteKeys: spritesMod.getFactionSpriteKeys,
      getBuildingTierKey: spritesMod.getBuildingTierKey,
      FACTION_TURRET_SPRITE_KEYS: spritesMod.FACTION_TURRET_SPRITE_KEYS,
      WORLD_THUMB_KEYS: spritesMod.WORLD_THUMB_KEYS,
      // keywords / audio / scene / animator / UI
      tokenizeDecreeDesc: kwMod.tokenizeDecreeDesc,
      renderHighlightedDecreeDesc: kwMod.renderHighlightedDecreeDesc,
      soundEngine: audioMod.soundEngine,
      BOOT_CORE_SFX_KEYS: audioMod.BOOT_CORE_SFX_KEYS,
      BUNDLED_SFX_FILES: audioMod.BUNDLED_SFX_FILES,
      BUNDLED_MUSIC_FILES: audioMod.BUNDLED_MUSIC_FILES,
      MUSIC_LOOP_POINTS: audioMod.MUSIC_LOOP_POINTS,
      CastleDioramaEngine: castleSceneMod.CastleDioramaEngine,
      getGroundShadowStamp: animMod.getGroundShadowStamp,
      getTeamRingStamp: animMod.getTeamRingStamp,
      getShieldBubbleStamp: animMod.getShieldBubbleStamp,
      prewarmOutlinedSheet: animMod.prewarmOutlinedSheet,
      getOutlinedStaticSprite: animMod.getOutlinedStaticSprite,
      drawAnimatedWalkSprite: animMod.drawAnimatedWalkSprite,
      drawAnimatedAttackSprite: animMod.drawAnimatedAttackSprite,
      FactionManaBadge: fmbMod.FactionManaBadge,
      getShortRoleLabel: castleHudMod.getShortRoleLabel,
    };
  } catch (err) {
    try {
      restoreGlobals();
    } finally {
      await vite.close();
    }
    throw err;
  }
}
