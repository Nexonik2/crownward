#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';
import { createServer } from 'vite';

const ROOT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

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

function createMockContext2D() {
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

function createMockCanvas(width = 1280, height = 900) {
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

function installEngineGlobals() {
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

function createHeadlessEngine(ExpeditionEngine, save, expeditionId = 'elven_greatwood', startWave = 1) {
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

function stepSim(engine, totalSec, dt = 0.05) {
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

async function main() {
  const vite = await createServer({
    root: ROOT_DIR,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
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

      const {
        ALL_FACTION_IDS,
        ALL_COMMANDER_IDS,
        ALL_CARD_IDS,
        STARTER_FACTIONS,
        STARTER_COMMANDERS,
        STARTER_CARDS,
        createDefaultSave,
        parseAndMigrateSave,
        getRequiredDeckSize,
        MAX_DECK_SIZE,
        ALL_ASCENDED_PERK_IDS,
        PRESTIGE_CARD_BY_FACTION,
        ALL_RELIC_IDS,
        VALID_RELIC_IDS,
        getMaxEquippedRelics,
      } = saveMod;
      const {
        CARD_DEFS,
        CASTLE_BUILDINGS,
        ENEMY_DEFS,
        PERK_DEFS,
        ASCENDED_PERK_DEFS,
        ALL_PERK_DEFS,
        PERK_TREE_TAGS,
        getPerkDefById,
        computeTreePoints,
        OVERFLOW_GRANT_PERKS,
        MAX_PERK_LEVEL,
        EXPEDITIONS,
        WORLD_ORDER,
        ENEMY_TOWER_DEFS,
        FACTION_DEFS,
        FACTION_MASTERY_DEFS,
        PRESTIGE_HALL_CARDS,
        getCardUpgradeCostWithDiscount,
        RELIC_DEFS,
        getRelicDefById,
        getRelicDropChance,
        getRelicsForWorld,
        ROYAL_TRADER_OFFERS,
        COMMANDER_DEFS,
        ROYAL_BLESSINGS,
        ROYAL_KITS,
        BIOME_ENEMY_PROFILES,
        BATTLE_KEEP_PLATFORM_ANCHORS,
        isBuildingUnlocked,
        getNewBuildingsUnlockedAtKeepLevel,
        getExpeditionMilestoneUnlocks,
        getBattleKeepSpriteKey,
        getPerkDescAtLevel,
        getCardStatsAtLevel,
        generateLaneWave,
        getCheckpointBaselineSummary,
        formatCompactNumber,
        getLockedLaneForWave,
        PERK_RARITY_ORDER,
        getMaxDecreeRarityForKeepLevel,
        clampDecreeRarity,
      } = dataMod;
      const {
        ExpeditionEngine,
        KEEP_FOOTPRINT,
        DEPLOY_MAX_Y,
        isInsideKeepFootprint,
        computeUnitSpawnPositions,
        computeMobileUnitVisualScale,
        computeMobileStructureVisualScale,
        getBattleLayoutMode,
        isCompactBattleViewport,
        getRampageDmgPerStack,
        getRampageSpeedPerStack,
        getCommanderAnchorPos,
        getCardSummonArchetype,
        getUnitAttackSound,
      } = engineMod;
      const {
        SPRITE_KEYS,
        spriteRegistry,
        getBootCriticalKeys,
        getWorldSpriteKeys,
        getFactionSpriteKeys,
        getBuildingTierKey,
      } = spritesMod;
      const { tokenizeDecreeDesc, renderHighlightedDecreeDesc } = kwMod;
      const { soundEngine, BOOT_CORE_SFX_KEYS, BUNDLED_SFX_FILES, BUNDLED_MUSIC_FILES } = audioMod;
      const { CastleDioramaEngine } = castleSceneMod;
      const {
        getGroundShadowStamp,
        getTeamRingStamp,
        getShieldBubbleStamp,
        prewarmOutlinedSheet,
        getOutlinedStaticSprite,
      } = animMod;
      const fmbMod = await vite.ssrLoadModule('/src/ui/FactionManaBadge.tsx');
      const { FactionManaBadge } = fmbMod;
      const castleHudMod = await vite.ssrLoadModule('/src/ui/CastleHUD.tsx');
      const { getShortRoleLabel } = castleHudMod;

      // =======================================================================
      // Probe R1: Wave-Clear Wipe & KO-Passive Isolation
      // =======================================================================
      await runProbe('Probe R1: Wave-Clear Unit Wipe & KO-Passive Isolation', async () => {
        // Case A: Enemy wipe with Orc Rampage, Tinkerspark, and Phoenix Rekindle active
        const saveA = createDefaultSave();
        saveA.equippedCommander = 'tinkerspark';
        saveA.equippedDeck = ['goblin_swarm', 'sapper_duo', 'wiz_sparks', 'orc_brute', 'guard', 'crossbow'];
        const { engine: engA } = createHeadlessEngine(ExpeditionEngine, saveA, 'elven_greatwood', 1);
        try {
          engA.ownedPerks.set('wiz_phoenix_rekindle', 1);
          engA.ownedPerks.set('orc_emblem', 2); // Ensure Orcs (2) Rampage active
          engA.mana = 10;

          // Spawn player units of Orc/Goblin/Wizard factions
          engA.spawnPlayerCardUnits('goblin_swarm', 0, 240, 860, getCardStatsAtLevel('goblin_swarm', 1));
          engA.spawnPlayerCardUnits('wiz_sparks', 1, 600, 860, getCardStatsAtLevel('wiz_sparks', 1));
          engA.spawnPlayerCardUnits('orc_brute', 0, 240, 900, getCardStatsAtLevel('orc_brute', 1));
          const spawnedPlayers = engA.units.filter((u) => u.team === 'player').length;
          check(spawnedPlayers >= 7, `Expected >= 7 player units spawned, got ${spawnedPlayers}`);

          // Add an active in-flight projectile
          engA.projectiles.push({
            team: 'player',
            x: 240,
            y: 700,
            startX: 240,
            startY: 800,
            targetX: 240,
            targetY: 205,
            kind: 'arrow',
            progress: 0.5,
            duration: 0.4,
            damage: 25,
            slowFactor: 0,
            slowDuration: 0,
            splashRadius: 0,
          });

          // Clear all enemies & pendingSpawns and step simulation
          engA.pendingSpawns = [];
          engA.units = engA.units.filter((u) => u.team === 'player');
          engA.koUnits = [];
          engA.rings = [];
          stepSim(engA, 0.1, 0.05);

          check(engA.phase === 'wave_clear', `Expected phase === 'wave_clear', got ${engA.phase}`);
          check(engA.units.length === 0, `R1 enemy-wipe: units.length expected 0, got ${engA.units.length}`);
          check(engA.projectiles.length === 0, `R1 enemy-wipe: projectiles.length expected 0, got ${engA.projectiles.length}`);
          check(engA.koUnits.length === 0, `R1 enemy-wipe: KO passives/tumblers must NOT fire on wipe (koUnits=${engA.koUnits.length})`);
          const passiveRingColors = new Set(['#8fe05a', '#ff8a42', '#d7ccc8']);
          const spuriousRings = engA.rings.filter((r) => passiveRingColors.has(r.color));
          check(spuriousRings.length === 0, `R1 enemy-wipe: KO passive rings must not fire (${JSON.stringify(spuriousRings)})`);

          // Transition through wave_clear -> perk_draft -> beginWave(2)
          stepSim(engA, 1.5, 0.05);
          check(engA.phase === 'perk_draft', `Expected phase === 'perk_draft' after 1.4s beat, got ${engA.phase}`);
          engA.pickPerk(engA.perkChoices[0].perk.id);
          check(engA.waveNumber === 2 && engA.phase === 'wave', `Expected Wave 2 active, got W${engA.waveNumber} (${engA.phase})`);
          check(engA.units.length === 0, `Wave 2 must start with 0 carried-over units, got ${engA.units.length}`);
          check(engA.projectiles.length === 0, `Wave 2 must start with 0 projectiles, got ${engA.projectiles.length}`);
        } finally {
          engA.destroy();
        }

        // Case B: Gate Break wipe
        const saveB = createDefaultSave();
        saveB.equippedCommander = 'tinkerspark';
        saveB.equippedDeck = ['goblin_swarm', 'sapper_duo', 'wiz_sparks', 'orc_brute', 'guard', 'crossbow'];
        const { engine: engB } = createHeadlessEngine(ExpeditionEngine, saveB, 'elven_greatwood', 1);
        try {
          engB.ownedPerks.set('wiz_phoenix_rekindle', 1);
          engB.ownedPerks.set('orc_emblem', 2);
          engB.spawnPlayerCardUnits('goblin_swarm', 0, 240, 860, getCardStatsAtLevel('goblin_swarm', 1));
          engB.spawnPlayerCardUnits('wiz_sparks', 1, 600, 860, getCardStatsAtLevel('wiz_sparks', 1));
          engB.koUnits = [];
          engB.rings = [];
          engB.gateHp = 0;
          stepSim(engB, 0.1, 0.05);

          check(engB.phase === 'wave_clear', `R1 gate-break: expected wave_clear, got ${engB.phase}`);
          check(engB.units.length === 0, `R1 gate-break: units.length expected 0, got ${engB.units.length}`);
          check(engB.projectiles.length === 0, `R1 gate-break: projectiles.length expected 0, got ${engB.projectiles.length}`);
          // Only enemies (0 alive here) could be KO'd; player units must NOT emit KO tumblers or Rampage/Phoenix/Tinkerspark rings
          check(engB.koUnits.length === 0, `R1 gate-break: wiped player units must not trigger KO tumblers (got ${engB.koUnits.length})`);
          const passiveRingColors = new Set(['#8fe05a', '#ff8a42', '#d7ccc8']);
          const spuriousRings = engB.rings.filter((r) => passiveRingColors.has(r.color));
          check(spuriousRings.length === 0, `R1 gate-break: KO passive rings must not fire (${JSON.stringify(spuriousRings)})`);
        } finally {
          engB.destroy();
        }
      });

      // =======================================================================
      // Probe R2: Boss Gate Immunity (Pre-spawn, Alive, Multi-Boss W40, Spells, Miniboss W5)
      // =======================================================================
      await runProbe('Probe R2: Boss Gate Immunity Edge Cases (W10, W40 Multi-Boss, Spells, W5 Miniboss)', async () => {
        // Wave 10: pre-spawn (t=0.1s), alive (t=2.0s), post-death
        const save10 = createDefaultSave();
        save10.equippedDeck = ['wiz_fireball', 'arrow_rain', 'guard', 'crossbow', 'goblin_swarm', 'orc_brute'];
        const { engine: e10, getHud: hud10 } = createHeadlessEngine(ExpeditionEngine, save10, 'elven_greatwood', 10);
        try {
          stepSim(e10, 0.1, 0.05);
          check(e10.pendingSpawns.some((ps) => ps.enemyType === 'boss'), 'W10 at t=0.1s must still have boss in pendingSpawns');
          check(e10.isEnemyGateImmune() === true, 'W10 gate must be immune at t=0.1s before boss spawns');
          check(hud10().gateImmune === true, 'W10 HUD gateImmune must be true at t=0.1s');

          const maxGate10 = e10.gateMaxHp;
          e10.damageGate(250);
          check(e10.gateHp === maxGate10, `W10 at t=0.1s: damageGate(250) must not reduce gateHp (${e10.gateHp}/${maxGate10})`);

          // Cast wiz_fireball & arrow_rain directly on gate at t=0.1s
          e10.castSpellCard('wiz_fireball', 420, 180, getCardStatsAtLevel('wiz_fireball', 1));
          e10.castSpellCard('arrow_rain', 420, 180, getCardStatsAtLevel('arrow_rain', 1));
          check(e10.gateHp === maxGate10, `W10 at t=0.1s: spells directly on gate must deal 0 gate damage (${e10.gateHp}/${maxGate10})`);

          // Advance past 1.4s so boss spawns
          stepSim(e10, 2.0, 0.05);
          const bossesAlive = e10.units.filter((u) => u.team === 'enemy' && u.isBoss && u.hp > 0);
          check(bossesAlive.length === 1, `W10 at t=2.1s: expected 1 live boss, got ${bossesAlive.length}`);
          check(e10.isEnemyGateImmune() === true, 'W10 while boss alive: gate must be immune');

          e10.damageGate(300);
          e10.castSpellCard('wiz_fireball', 420, 180, getCardStatsAtLevel('wiz_fireball', 1));
          check(e10.gateHp === maxGate10, `W10 while boss alive: gateHp must stay ${maxGate10}, got ${e10.gateHp}`);

          // Kill boss and advance 1 frame
          for (const b of bossesAlive) b.hp = 0;
          stepSim(e10, 0.1, 0.05);
          check(e10.isEnemyGateImmune() === false, 'W10 after boss dies: gate must no longer be immune');
          check(hud10().gateImmune === false, 'W10 after boss dies: HUD gateImmune must be false');

          e10.damageGate(150);
          check(e10.gateHp === maxGate10 - 150, `W10 after boss dies: damageGate(150) should leave ${maxGate10 - 150}, got ${e10.gateHp}`);
          const afterDirect = e10.gateHp;
          e10.castSpellCard('wiz_fireball', 420, 180, getCardStatsAtLevel('wiz_fireball', 1));
          check(e10.gateHp < afterDirect, `W10 after boss dies: fireball on gate should reduce gateHp (${afterDirect} -> ${e10.gateHp})`);
        } finally {
          e10.destroy();
        }

        // Wave 40: Multi-boss edge case (1st boss dies while 2nd boss is still queued or alive)
        const save40 = createDefaultSave();
        const { engine: e40 } = createHeadlessEngine(ExpeditionEngine, save40, 'elven_greatwood', 40);
        try {
          const totalBossScheduled = e40.pendingSpawns.filter((ps) => ps.enemyType === 'boss').length;
          check(totalBossScheduled >= 2, `W40 expected >= 2 bosses scheduled, got ${totalBossScheduled}`);

          // Step to t=2.0s: 1st boss alive, 2nd boss still queued (delay 7.5s)
          stepSim(e40, 2.0, 0.05);
          const boss1List = e40.units.filter((u) => u.team === 'enemy' && u.isBoss && u.hp > 0);
          const queuedBosses = e40.pendingSpawns.filter((ps) => ps.enemyType === 'boss');
          check(boss1List.length === 1 && queuedBosses.length >= 1, `W40 at t=2s expected 1 live & >=1 queued boss (live=${boss1List.length}, queued=${queuedBosses.length})`);

          // Kill 1st boss while 2nd boss is still in pendingSpawns
          boss1List[0].hp = 0;
          stepSim(e40, 0.1, 0.05);
          check(e40.isEnemyGateImmune() === true, 'W40: gate MUST remain immune when 1st boss dies while 2nd boss is still queued');
          const maxGate40 = e40.gateMaxHp;
          e40.damageGate(500);
          check(e40.gateHp === maxGate40, `W40: damageGate blocked while 2nd boss queued (${e40.gateHp}/${maxGate40})`);

          // Advance past 7.5s so 2nd boss spawns
          stepSim(e40, 6.0, 0.05);
          const boss2List = e40.units.filter((u) => u.team === 'enemy' && u.isBoss && u.hp > 0);
          check(boss2List.length >= 1, `W40 at t=8.1s expected 2nd boss alive, got ${boss2List.length}`);
          check(e40.isEnemyGateImmune() === true, 'W40 while 2nd boss alive: gate must be immune');
          e40.damageGate(500);
          check(e40.gateHp === maxGate40, 'W40 while 2nd boss alive: damageGate blocked');

          // Kill all remaining bosses
          for (const b of boss2List) b.hp = 0;
          e40.pendingSpawns = e40.pendingSpawns.filter((ps) => ps.enemyType !== 'boss');
          stepSim(e40, 0.1, 0.05);
          check(e40.isEnemyGateImmune() === false, 'W40 after ALL bosses dead: gate must become vulnerable');
          e40.damageGate(200);
          check(e40.gateHp === maxGate40 - 200, `W40 after ALL bosses dead: damageGate(200) must apply (${e40.gateHp})`);
        } finally {
          e40.destroy();
        }

        // Wave 5: Miniboss must grant gate immunity pre-spawn & while alive, then unlock on death
        const save5 = createDefaultSave();
        const { engine: e5, getHud: hud5 } = createHeadlessEngine(ExpeditionEngine, save5, 'elven_greatwood', 5);
        try {
          check(e5.currentWave.isMiniboss === true && e5.currentWave.isBoss === false, 'W5 must be miniboss, not boss');
          stepSim(e5, 0.1, 0.05);
          check(e5.pendingSpawns.some((ps) => ps.enemyType === 'boss'), 'W5 at t=0.1s must still have miniboss in pendingSpawns');
          check(e5.isEnemyGateImmune() === true, 'W5 miniboss gate must be immune at t=0.1s pre-spawn');
          check(hud5().gateImmune === true, 'W5 HUD gateImmune must be true pre-spawn');

          const maxGate5 = e5.gateMaxHp;
          e5.particles = [];
          e5.damageGate(100);
          check(e5.gateHp === maxGate5, `W5 miniboss gate must block damage pre-spawn (${e5.gateHp}/${maxGate5})`);
          check(
            e5.particles.some((p) => p.text === 'IMMUNE! DEFEAT MINIBOSS'),
            'W5 damageGate() while miniboss immune must emit IMMUNE! DEFEAT MINIBOSS alert'
          );

          // Advance past 2.0s so miniboss spawns
          stepSim(e5, 2.2, 0.05);
          const minibossesAlive = e5.units.filter((u) => u.team === 'enemy' && u.isBoss && u.hp > 0);
          check(minibossesAlive.length === 1, `W5 at t=2.3s expected 1 live miniboss, got ${minibossesAlive.length}`);
          check(e5.isEnemyGateImmune() === true, 'W5 while miniboss alive: gate must remain immune');
          e5.damageGate(100);
          check(e5.gateHp === maxGate5, `W5 while miniboss alive: gateHp must stay ${maxGate5}, got ${e5.gateHp}`);

          // Kill miniboss -> gate becomes vulnerable
          for (const mb of minibossesAlive) mb.hp = 0;
          stepSim(e5, 0.1, 0.05);
          check(e5.isEnemyGateImmune() === false, 'W5 after miniboss dies: gate must become vulnerable');
          check(hud5().gateImmune === false, 'W5 after miniboss dies: HUD gateImmune must be false');
          e5.damageGate(100);
          check(e5.gateHp === maxGate5 - 100, `W5 after miniboss dies: damageGate(100) must apply (${maxGate5} -> ${e5.gateHp})`);
        } finally {
          e5.destroy();
        }
      });

      // =======================================================================
      // Probe R3: Deployment Around Keep & Keep-Perimeter Steering
      // =======================================================================
      await runProbe('Probe R3: Keep Deployment Boundaries & Keep-Perimeter Steering', async () => {
        const save3 = createDefaultSave();
        save3.equippedDeck = ['guard', 'human_shrine', 'arrow_rain', 'wiz_fireball', 'crossbow', 'goblin_swarm'];
        const { engine } = createHeadlessEngine(ExpeditionEngine, save3, 'elven_greatwood', 3);
        try {
          check(engine.currentWave.lockedLane === null, 'Probe R3 requires unlocked lanes (elven_greatwood W3)');
          // 1. Check all 4 sides & corners around KEEP_FOOTPRINT {minX:336, maxX:504, minY:1056, maxY:1192}
          const validUnitSpots = [
            [220, 1120], // Left of Keep
            [620, 1120], // Right of Keep
            [420, 1230], // Directly behind Keep
            [420, 1020], // Directly above Keep
            [320, 1040], // Top-left outside corner
            [520, 1040], // Top-right outside corner
            [320, 1210], // Bottom-left outside corner
            [520, 1210], // Bottom-right outside corner
            [94, 1246],  // Bottom-left arena edge
            [746, 1246], // Bottom-right arena edge
          ];
          for (const [x, y] of validUnitSpots) {
            check(engine.canDeployCardAt('guard', x, y) === true, `Unit deploy at (${x},${y}) should be valid`);
          }

          const blockedKeepSpots = [
            [420, 1120], // Center
            [336, 1056], // Top-left boundary
            [504, 1192], // Bottom-right boundary
            [340, 1188], // Bottom-left inside
            [500, 1060], // Top-right inside
          ];
          for (const [x, y] of blockedKeepSpots) {
            check(engine.canDeployCardAt('guard', x, y) === false, `Unit deploy inside Keep (${x},${y}) must be rejected`);
            check(engine.canDeployCardAt('human_shrine', x, y) === false, `Building deploy inside Keep (${x},${y}) must be rejected`);
            check(engine.canDeployCardAt('arrow_rain', x, y) === true, `Spell deploy over Keep (${x},${y}) must be allowed`);
          }

          // Building pad=18 checks
          check(engine.canDeployCardAt('human_shrine', 324, 1120) === false, 'Building at (324,1120) within 18px Keep pad must be rejected');
          check(engine.canDeployCardAt('human_shrine', 420, 1205) === false, 'Building at (420,1205) within 18px Keep pad must be rejected');
          check(engine.canDeployCardAt('human_shrine', 220, 1120) === true, 'Building left of Keep (220,1120) must be allowed');
          check(engine.canDeployCardAt('human_shrine', 420, 1224) === true, 'Building cleanly behind Keep (420,1224) must be allowed');

          // 2. Simulate units deployed directly behind Keep (x=420, y=1230) in both lanes & with central enemy threat
          engine.pendingSpawns = [];
          engine.units = [];
          engine.spawnPlayerCardUnits('guard', 0, 420, 1230, getCardStatsAtLevel('guard', 1));
          // Also place a solo unit right at exact center behind Keep (420, 1230)
          engine.spawnPlayerCardUnits('crossbow', 1, 420, 1230, getCardStatsAtLevel('crossbow', 1));
          const testUnits = engine.units.filter((u) => u.team === 'player');
          check(testUnits.length === 3, `Expected 3 spawned test units behind Keep, got ${testUnits.length}`);

          // Place a distant non-interfering enemy on enemy side so wave doesn't end early
          engine.spawnEnemyUnit(0, 'orc');
          const dummyOrc = engine.units.find((u) => u.team === 'enemy');
          dummyOrc.hp = 99999;
          dummyOrc.maxHp = 99999;
          dummyOrc.speed = 0;

          let minObservedY = 1230;
          let enteredKeepCount = 0;
          for (let step = 0; step < 240; step++) {
            // 12 seconds at dt=0.05
            engine.updateSimulation(0.05);
            for (const u of testUnits) {
              if (isInsideKeepFootprint(u.x, u.y, 0)) {
                enteredKeepCount++;
              }
              if (u.y < minObservedY) minObservedY = u.y;
            }
          }
          check(enteredKeepCount === 0, `Units steering around Keep must never enter KEEP_FOOTPRINT (entered ${enteredKeepCount} times)`);
          for (const u of testUnits) {
            check(
              u.y < 1050,
              `Unit id=${u.id} (${u.cardId}, lane=${u.lane}) deployed at (420,1230) got stuck at (${u.x.toFixed(1)}, ${u.y.toFixed(1)}) instead of advancing past y < 1050`
            );
          }

          // 3. Adversarial steering check: player unit directly behind Keep (420,1230) targeting an enemy directly across Keep (420, 900)
          engine.units = [];
          engine.spawnPlayerCardUnits('crossbow', 0, 420, 1230, getCardStatsAtLevel('crossbow', 1));
          const ranger = engine.units[0];
          ranger.sightRange = 600; // Sees enemy straight across Keep
          ranger.attackRange = 180;
          engine.spawnEnemyUnit(0, 'orc');
          const centerEnemy = engine.units.find((u) => u.team === 'enemy');
          centerEnemy.x = 420;
          centerEnemy.y = 900;
          centerEnemy.hp = 99999;
          centerEnemy.maxHp = 99999;
          centerEnemy.speed = 0;

          let stuckBehind = true;
          for (let step = 0; step < 200; step++) {
            engine.updateSimulation(0.05);
            if (ranger.y < 1050) {
              stuckBehind = false;
              break;
            }
          }
          check(
            !stuckBehind,
            `Ranger behind Keep (420,1230) chasing center enemy (420,900) got stuck at (${ranger.x.toFixed(1)}, ${ranger.y.toFixed(1)})`
          );

          // 4. Player unit behind Keep chasing slightly-left center enemy (380,900)
          engine.units = [];
          engine.spawnPlayerCardUnits('crossbow', 0, 420, 1230, getCardStatsAtLevel('crossbow', 1));
          const ranger2 = engine.units[0];
          ranger2.sightRange = 600;
          ranger2.attackRange = 180;
          engine.spawnEnemyUnit(0, 'orc');
          const leftCenterEnemy = engine.units.find((u) => u.team === 'enemy');
          leftCenterEnemy.x = 380;
          leftCenterEnemy.y = 900;
          leftCenterEnemy.hp = 99999;
          leftCenterEnemy.maxHp = 99999;
          leftCenterEnemy.speed = 0;

          let stuckBehindLeft = true;
          for (let step = 0; step < 200; step++) {
            engine.updateSimulation(0.05);
            if (ranger2.y < 1050) {
              stuckBehindLeft = false;
              break;
            }
          }
          check(
            !stuckBehindLeft,
            `Ranger behind Keep (420,1230) chasing enemy (380,900) got stuck at (${ranger2.x.toFixed(1)}, ${ranger2.y.toFixed(1)})`
          );

          // 5. Symmetric case: Enemy above Keep (316,1038) chasing player unit behind Keep (420,1230)
          engine.units = [];
          engine.spawnPlayerCardUnits('crossbow', 0, 420, 1230, getCardStatsAtLevel('crossbow', 1));
          const baitPlayer = engine.units[0];
          baitPlayer.speed = 0; // Stationary behind Keep
          baitPlayer.hp = 99999;
          baitPlayer.maxHp = 99999;
          baitPlayer.attackRange = 10;
          engine.spawnEnemyUnit(0, 'orc');
          const flankEnemy = engine.units.find((u) => u.team === 'enemy');
          flankEnemy.x = 316;
          flankEnemy.y = 1038;
          flankEnemy.hp = 99999;
          flankEnemy.maxHp = 99999;
          flankEnemy.sightRange = 600;

          let enemyStuckAbove = true;
          for (let step = 0; step < 200; step++) {
            engine.updateSimulation(0.05);
            if (flankEnemy.y > 1192) {
              enemyStuckAbove = false;
              break;
            }
          }
          check(
            !enemyStuckAbove,
            `Enemy above Keep (316,1038) chasing player behind Keep (420,1230) got stuck at (${flankEnemy.x.toFixed(1)}, ${flankEnemy.y.toFixed(1)})`
          );
        } finally {
          engine.destroy();
        }
      });

      // =======================================================================
      // Probe R6: Multi-Unit Spawn Formation Boundaries
      // =======================================================================
      await runProbe('Probe R6: Multi-Unit Spawn Formation (count 1..4) Near Keep & Borders', async () => {
        const edgeAnchors = [
          [330, 1120], // Left Keep wall
          [335.5, 1120], // 0.5px outside Left Keep wall
          [510, 1120], // Right Keep wall
          [504.5, 1120], // 0.5px outside Right Keep wall
          [420, 1050], // Top Keep wall
          [420, 1055.5], // 0.5px outside Top Keep wall
          [420, 1198], // Bottom Keep wall
          [420, 1192.5], // 0.5px outside Bottom Keep wall
          [330, 1050], // Top-left Keep corner
          [510, 1198], // Bottom-right Keep corner
          [94, 1246],  // Bottom-left arena corner
          [746, 1246], // Bottom-right arena corner
          [94, 690],   // Top-left normal deploy corner
          [746, 690],  // Top-right normal deploy corner
        ];

        for (const count of [1, 2, 3, 4]) {
          for (const [cx, cy] of edgeAnchors) {
            const pts = computeUnitSpawnPositions(cx, cy, count, 690, DEPLOY_MAX_Y);
            check(pts.length === count, `computeUnitSpawnPositions(${cx},${cy},${count}) returned ${pts.length} pts`);
            for (const p of pts) {
              check(
                p.x >= 94 && p.x <= 746 && p.y >= 690 && p.y <= DEPLOY_MAX_Y,
                `Out-of-bounds spawn pos (${p.x.toFixed(1)}, ${p.y.toFixed(1)}) from (${cx},${cy}) count=${count}`
              );
              check(
                !isInsideKeepFootprint(p.x, p.y, 0),
                `Spawn pos (${p.x.toFixed(1)}, ${p.y.toFixed(1)}) overlapped KEEP_FOOTPRINT from (${cx},${cy}) count=${count}`
              );
            }
          }
        }
      });

      // =======================================================================
      // Probe R5: Percentage-Based Armor Reduction (Proportional Scaling & 0.65 Cap)
      // =======================================================================
      await runProbe('Probe R5: armorPct Proportional Reduction & 0.65 Cap', async () => {
        const save5 = createDefaultSave();
        const { engine } = createHeadlessEngine(ExpeditionEngine, save5, 'elven_greatwood', 1);
        try {
          engine.units = [];
          engine.spawnEnemyUnit(0, 'orc');
          const u25 = engine.units[0];
          u25.hp = 1000;
          u25.maxHp = 1000;
          u25.armorPct = 0.25;
          u25.firstHitShield = false;
          u25.shieldHp = 0;

          engine.damageUnit(u25, 10);
          const dmg10 = 1000 - u25.hp;
          check(
            Math.abs(dmg10 - 7.5) < 0.001,
            `armorPct=0.25 vs raw=10 expected 7.5 dmg (25% reduction), got ${dmg10}`
          );

          u25.hp = 1000;
          engine.damageUnit(u25, 100);
          const dmg100 = 1000 - u25.hp;
          check(
            Math.abs(dmg100 - 75) < 0.001,
            `armorPct=0.25 vs raw=100 expected 75 dmg (25% reduction), got ${dmg100}`
          );
          check(
            Math.abs(dmg100 / dmg10 - 10) < 0.001,
            `Damage ratio (100 vs 10) must be 10x (proportional, not flat), got ${dmg100 / dmg10}`
          );

          // Cap check: armorPct = 0.75 must cap at 0.65 -> 35 dmg taken from 100 raw
          u25.hp = 1000;
          u25.armorPct = 0.75;
          engine.damageUnit(u25, 100);
          const dmgCapped = 1000 - u25.hp;
          check(
            Math.abs(dmgCapped - 35) < 0.001,
            `armorPct=0.75 must cap at 0.65 (35 dmg taken from 100 raw), got ${dmgCapped}`
          );
        } finally {
          engine.destroy();
        }
      });

      // =======================================================================
      // Probe R4 & R7: Full Wave 1 Combat Simulation (0.62/s Mana + Knight Squads + Buffed Spells)
      // =======================================================================
      await runProbe('Probe R4 & R7: Wave 1 Full Combat Pacing & Knight Squads', async () => {
        const saveW1 = createDefaultSave();
        saveW1.equippedDeck = ['guard', 'sun_knight', 'arrow_rain', 'wiz_fireball', 'crossbow', 'goblin_swarm', 'squire_trio', 'royal_cleric'];
        const { engine, getHud } = createHeadlessEngine(ExpeditionEngine, saveW1, 'elven_greatwood', 1);
        try {
          // Verify Knight squad stats (Pass 5 R2 guard = 235 / 24)
          const guardStats = getCardStatsAtLevel('guard', 1);
          const sunStats = getCardStatsAtLevel('sun_knight', 1);
          check(guardStats.spawnCount === 2 && guardStats.hp === 235 && guardStats.damage === 24, `Guard Lv1 stats unexpected: ${JSON.stringify(guardStats)}`);
          check(sunStats.spawnCount === 3 && sunStats.hp === 265 && sunStats.damage === 40, `Sun Knight Lv1 stats unexpected: ${JSON.stringify(sunStats)}`);

          // Force hand to start with guard, sun_knight, arrow_rain, wiz_fireball
          engine.hand = ['guard', 'sun_knight', 'arrow_rain', 'wiz_fireball'];
          engine.deckQueue = ['crossbow', 'goblin_swarm', 'squire_trio', 'royal_cleric'];

          const baseRate = getHud().manaRegenRate;
          check(Math.abs(baseRate - 0.682) < 0.01, `Wave 1 mana regen expected ~0.682 (0.62*1.1), got ${baseRate}`);

          let resolvedAt = null;
          let cardsPlayed = 0;
          for (let step = 0; step < 900; step++) {
            // Up to 45s simulated
            const t = step * 0.05;
            if (engine.phase !== 'wave') {
              resolvedAt = t;
              break;
            }
            // Play affordable cards sensibly
            for (let idx = 0; idx < engine.hand.length; idx++) {
              const cid = engine.hand[idx];
              const cost = engine.getEffectiveManaCost(cid, idx);
              if (engine.mana >= cost) {
                const def = CARD_DEFS[cid];
                const enemies = engine.units.filter((u) => u.team === 'enemy' && u.hp > 0);
                if (def.kind === 'spell') {
                  if (enemies.length > 0) {
                    const target = enemies[0];
                    if (engine.tryDeployCardAt(idx, target.x, target.y)) cardsPlayed++;
                  }
                } else {
                  const laneX = enemies.length > 0 && enemies[0].lane === 1 ? 600 : 240;
                  if (engine.tryDeployCardAt(idx, laneX, 860)) cardsPlayed++;
                }
                break;
              }
            }
            engine.updateSimulation(0.05);
          }

          advise(`Wave 1 simulated resolution: resolvedAt=${resolvedAt?.toFixed(2)}s, cardsPlayed=${cardsPlayed}, phase=${engine.phase}, keepHp=${Math.round(engine.keepHp)}/${engine.keepMaxHp}`);
          check(resolvedAt !== null && resolvedAt <= 45, `Wave 1 did not resolve within 45s (phase=${engine.phase})`);
          check(engine.phase === 'wave_clear' || engine.phase === 'perk_draft', `Wave 1 should clear cleanly, got phase=${engine.phase}`);
          check(engine.keepHp > 0, `Keep must survive Wave 1 cleanly (keepHp=${engine.keepHp})`);
        } finally {
          engine.destroy();
        }
      });

      // =======================================================================
      // Probe R8: Royal Decree Keyword Tokenizer Edge Cases & R1 Copy/Title
      // =======================================================================
      await runProbe('Probe R8: Decree Keyword Tokenizer (40 Decrees Lv1..5) & R1 Title/Boon Hygiene', async () => {
        const indexHtml = await fs.readFile(path.join(ROOT_DIR, 'index.html'), 'utf8');
        const titleMatch = indexHtml.match(/<title>([^<]*)<\/title>/i);
        const titleText = titleMatch ? titleMatch[1].trim() : '';
        check(titleText.length > 0, 'index.html must contain a non-empty <title>');
        check(!/[—–]/.test(titleText), `index.html <title> must not contain em/en dash (—/–), got "${titleText}"`);
        check(
          !/\bTD\b/i.test(titleText) && !/tower\s*defense/i.test(titleText),
          `index.html <title> must not contain "TD" or "tower defense", got "${titleText}"`
        );

        check(PERK_DEFS.length === 40, `Expected 40 decrees, got ${PERK_DEFS.length}`);

        const phoenixLv1 = getPerkDescAtLevel('wiz_phoenix_rekindle', 1);
        check(
          phoenixLv1 === 'Wizards: +18% Attack Speed · On Death: Fire Blast (65% Attack Damage AoE)',
          `wiz_phoenix_rekindle lv1 wording mismatch: "${phoenixLv1}"`
        );
        const phoenixTokens = tokenizeDecreeDesc(phoenixLv1);
        for (const [tokText, tokCat] of [
          ['Wizards', 'faction_pyre'],
          ['+18%', 'stat'],
          ['Attack Speed', 'tempo'],
          ['65%', 'stat'],
          ['Attack Damage', 'offense'],
        ]) {
          check(
            phoenixTokens.some((t) => t.text === tokText && t.category === tokCat),
            `wiz_phoenix_rekindle missing expected token (${tokText}: ${tokCat})`
          );
        }

        for (const perk of PERK_DEFS) {
          check(
            !/\b(always|now)\b/i.test(perk.desc),
            `PERK_DEFS.${perk.id}.desc must not contain "always" or "now": "${perk.desc}"`
          );
          for (let lv = 1; lv <= perk.maxLevel; lv++) {
            const desc = getPerkDescAtLevel(perk.id, lv);
            check(typeof desc === 'string' && desc.trim().length > 0, `Missing description for ${perk.id} lv${lv}`);
            check(
              !/\b(always|now)\b/i.test(desc),
              `R1 copy check: ${perk.id} lv${lv} must not contain "always" or "now": "${desc}"`
            );
            check(
              /^[^:()]+(?:\s*\([^()]+\))?:\s+\S+/.test(desc),
              `R1/R6 format mismatch on ${perk.id} lv${lv}: "${desc}"`
            );
            check(
              !/\+\s+\+/.test(desc),
              `R6 double-plus "+ +" found on ${perk.id} lv${lv}: "${desc}"`
            );
            const tokens = tokenizeDecreeDesc(desc);
            const joined = tokens.map((t) => t.text).join('');
            check(joined === desc, `Tokenizer roundtrip mismatch on ${perk.id} lv${lv}: "${joined}" !== "${desc}"`);
            check(tokens.some((t) => t.category !== null), `No keywords matched on ${perk.id} lv${lv}: "${desc}"`);

            const html = renderToStaticMarkup(React.createElement('div', null, renderHighlightedDecreeDesc(desc)));
            // Check no nested <strong> inside <strong>
            check(!/<strong[^>]*>[^<]*<strong/i.test(html), `Nested <strong> detected in ${perk.id} lv${lv}: ${html}`);
          }
        }

        const cssSrc = await fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');
        check(
          /\.perk-desc\s*\{[^}]*overflow-wrap:\s*break-word\s*;/.test(cssSrc),
          '.perk-desc must define overflow-wrap: break-word to prevent text clipping'
        );

        // Adversarial strings
        const adversarial = [
          {
            input: '1% vs 1 card',
            expect: [
              { text: '1%', category: 'stat' },
              { text: '1 card', category: 'stat' },
            ],
          },
          {
            input: 'Enemy Gate vs Gate',
            expect: [{ text: 'Enemy Gate', category: 'entity' }],
          },
          {
            input: 'Max HP vs HP',
            expect: [
              { text: 'Max HP', category: 'defense' },
              { text: 'HP', category: 'defense' },
            ],
          },
          {
            input: 'Royal Shields vs Royal Shield',
            expect: [
              { text: 'Royal Shields', category: 'faction_crownward' },
              { text: 'Royal Shield', category: 'faction_crownward' },
            ],
          },
          {
            input: "Humans Elves Hunter's Mark Spartans Shield Wall Orcs Rampage Wizards Spellfire",
            expect: [
              { text: 'Humans', category: 'faction_crownward' },
              { text: 'Elves', category: 'faction_sylvan' },
              { text: "Hunter's Mark", category: 'faction_sylvan' },
              { text: 'Spartans', category: 'faction_solar' },
              { text: 'Shield Wall', category: 'faction_solar' },
              { text: 'Orcs', category: 'faction_orcs' },
              { text: 'Rampage', category: 'faction_orcs' },
              { text: 'Wizards', category: 'faction_pyre' },
              { text: 'Spellfire', category: 'faction_pyre' },
            ],
          },
          {
            input: 'knockback resistance vs knockback',
            expect: [
              { text: 'knockback resistance', category: 'defense' },
              { text: 'knockback', category: 'offense' },
            ],
          },
          {
            input: 'blast radius vs radius',
            expect: [
              { text: 'blast radius', category: 'tempo' },
              { text: 'radius', category: 'tempo' },
            ],
          },
          {
            input: '3-Charge vs 1 Mana vs 1 Mark vs 1 allied vs 1',
            expect: [
              { text: '3-Charge', category: 'stat' },
              { text: '1 Mana', category: 'stat' },
              { text: '1 Mark', category: 'stat' },
              { text: '1', category: 'stat' }, // from "1 allied"
            ],
          },
        ];

        for (const testCase of adversarial) {
          const toks = tokenizeDecreeDesc(testCase.input);
          const summary = toks.filter((t) => t.category !== null).map((t) => `${t.text}:${t.category}`);
          advise(`Tokenizer "${testCase.input}" -> [${summary.join(', ')}]`);
          check(toks.map((t) => t.text).join('') === testCase.input, `Roundtrip failed for "${testCase.input}"`);
          for (const exp of testCase.expect) {
            const found = toks.find((t) => t.text === exp.text && t.category === exp.category);
            check(Boolean(found), `Adversarial "${testCase.input}" expected token (${exp.text}: ${exp.category}), got [${summary.join(', ')}]`);
          }
          // Ensure bare trailing "1" in "vs 1" was NOT matched as stat
          if (testCase.input.endsWith('vs 1')) {
            const lastTok = toks[toks.length - 1];
            check(lastTok.category === null && lastTok.text.endsWith('1'), `Trailing bare "1" should stay unhighlighted, got ${JSON.stringify(lastTok)}`);
          }
        }
      });

      // =======================================================================
      // Probe R9: Unified Nano Banana Base Unit .webp Pixel Leakage, Cell Clipping & COM Jitter
      // =======================================================================
      await runProbe('Probe R9: Unified Nano Banana Base Unit .webp Chroma-Key Leakage, Cell Clipping & COM Jitter', async () => {
        const baseUnits = [
          'unit_guard',
          'unit_knight',
          'unit_squire',
          'unit_cleric',
          'enemy_goblin',
          'enemy_archer',
          'enemy_sapper',
          'enemy_orc',
          'enemy_boss',
        ];
        const pilots = baseUnits.flatMap((u) => [
          { file: `${u}_walk.webp`, frames: 6 },
          { file: `${u}_attack.webp`, frames: 4 },
        ]);

        for (const p of pilots) {
          const imgPath = path.join(ROOT_DIR, 'public/sprites', p.file);
          const { data, info } = await sharp(imgPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          const frameW = Math.floor(info.width / p.frames);
          let magentaLeak = 0;
          const comXs = [];
          const comYs = [];
          const edgeClips = [];

          for (let f = 0; f < p.frames; f++) {
            let minX = frameW;
            let maxX = -1;
            let minY = info.height;
            let maxY = -1;
            let sumX = 0;
            let sumY = 0;
            let mass = 0;

            for (let y = 0; y < info.height; y++) {
              for (let lx = 0; lx < frameW; lx++) {
                const gx = f * frameW + lx;
                const idx = (y * info.width + gx) * 4;
                const r = data[idx];
                const g = data[idx + 1];
                const b = data[idx + 2];
                const a = data[idx + 3];

                if (a > 10 && r > 100 && b > 100 && g < Math.min(r, b) - 35) {
                  magentaLeak++;
                }
                if (a > 20) {
                  if (lx < minX) minX = lx;
                  if (lx > maxX) maxX = lx;
                  if (y < minY) minY = y;
                  if (y > maxY) maxY = y;
                  sumX += lx * a;
                  sumY += y * a;
                  mass += a;
                }
              }
            }

            check(mass > 0, `${p.file} frame ${f} is empty`);
            const comX = sumX / mass;
            const comY = sumY / mass;
            comXs.push(comX);
            comYs.push(comY);

            if (minX === 0 || maxX === frameW - 1 || minY === 0 || maxY === info.height - 1) {
              edgeClips.push(`f${f}[x:${minX}..${maxX}/${frameW - 1},y:${minY}..${maxY}/${info.height - 1}]`);
            }
          }

          const spreadX = Math.max(...comXs) - Math.min(...comXs);
          const spreadY = Math.max(...comYs) - Math.min(...comYs);
          advise(`${p.file}: COM_X spread=${spreadX.toFixed(1)}px, COM_Y spread=${spreadY.toFixed(1)}px, edgeClips=${edgeClips.length ? edgeClips.join(' ') : 'none'}`);

          check(magentaLeak === 0, `${p.file} had ${magentaLeak} magenta/pink/purple leaked pixels`);
          check(edgeClips.length === 0, `${p.file} has frame(s) clipping cell edges: ${edgeClips.join(', ')}`);
          check(spreadX <= frameW * 0.18, `${p.file} COM_X jitter too large (${spreadX.toFixed(1)}px > ${(frameW * 0.18).toFixed(1)}px)`);
          check(spreadY <= info.height * 0.18, `${p.file} COM_Y jitter too large (${spreadY.toFixed(1)}px > ${(info.height * 0.18).toFixed(1)}px)`);
        }
      });

      // =======================================================================
      // Probe R10: Zero-Fetch Guard on Unbundled Keys & 16-bit PCM WAV Validation
      // =======================================================================
      await runProbe('Probe R10: Zero-Fetch on Unbundled Audio & 16-bit PCM WAV Energy Validation', async () => {
        const prevFetch = globalThis.fetch;
        const fetchCalls = [];
        globalThis.fetch = async (url) => {
          fetchCalls.push(String(url));
          return {
            ok: false,
            headers: new Map([['content-type', 'text/plain']]),
            arrayBuffer: async () => new ArrayBuffer(0),
          };
        };

        try {
          // Spy on unbundled loadMusicSample and loadSfxSample
          const musicModes = ['castle', 'crownward', 'orcs', 'sylvan', 'solar', 'pyre'];
          for (const m of musicModes) {
            const res = await soundEngine.loadMusicSample(m);
            check(res === null, `Unbundled music mode '${m}' must return null`);
          }
          const unbundledRes = await soundEngine.loadSfxSample('unbundled_test_key');
          check(unbundledRes === null, 'Unbundled SFX key must return null');
          check(
            fetchCalls.length === 0,
            `Zero-404 guard failed: unbundled music/SFX keys issued fetch() calls: ${JSON.stringify(fetchCalls)}`
          );
        } finally {
          if (prevFetch === undefined) delete globalThis.fetch;
          else globalThis.fetch = prevFetch;
        }

        // Validate every .wav file in public/audio/ is valid 16-bit PCM RIFF WAV with non-zero energy
        const audioDir = path.join(ROOT_DIR, 'public/audio');
        const files = (await fs.readdir(audioDir)).filter((f) => f.endsWith('.wav')).sort();
        check(files.length >= 40, `Expected >= 40 .wav files in public/audio/, got ${files.length}`);

        for (const f of files) {
          const buf = await fs.readFile(path.join(audioDir, f));
          check(buf.length >= 44, `${f} too small (${buf.length} bytes) to be a valid WAV`);
          const riff = buf.toString('ascii', 0, 4);
          const wave = buf.toString('ascii', 8, 12);
          check(riff === 'RIFF' && wave === 'WAVE', `${f} invalid RIFF/WAVE header (${riff}/${wave})`);

          // Parse chunks
          let offset = 12;
          let audioFormat = null;
          let bitsPerSample = null;
          let sampleRate = null;
          let dataOffset = null;
          let dataSize = null;
          while (offset + 8 <= buf.length) {
            const chunkId = buf.toString('ascii', offset, offset + 4);
            const chunkSize = buf.readUInt32LE(offset + 4);
            const payloadStart = offset + 8;
            if (chunkId === 'fmt ' && payloadStart + 16 <= buf.length) {
              audioFormat = buf.readUInt16LE(payloadStart);
              sampleRate = buf.readUInt32LE(payloadStart + 4);
              bitsPerSample = buf.readUInt16LE(payloadStart + 14);
            } else if (chunkId === 'data') {
              dataOffset = payloadStart;
              dataSize = chunkSize;
            }
            offset = payloadStart + chunkSize + (chunkSize % 2);
          }

          check(audioFormat === 1, `${f} expected PCM audioFormat=1, got ${audioFormat}`);
          check(bitsPerSample === 16, `${f} expected 16-bit PCM, got ${bitsPerSample}-bit`);
          check(dataOffset !== null && dataSize > 0 && dataOffset + dataSize <= buf.length, `${f} invalid data chunk (offset=${dataOffset}, size=${dataSize}, file=${buf.length})`);

          // Compute peak & RMS energy
          const sampleCount = Math.floor(dataSize / 2);
          let peak = 0;
          let sumSq = 0;
          for (let i = 0; i < sampleCount; i++) {
            const s = buf.readInt16LE(dataOffset + i * 2) / 32768;
            const abs = Math.abs(s);
            if (abs > peak) peak = abs;
            sumSq += s * s;
          }
          const rms = Math.sqrt(sumSq / Math.max(1, sampleCount));
          check(peak > 0.01 && rms > 0.001, `${f} appears silent or near-silent (peak=${peak.toFixed(4)}, rms=${rms.toFixed(5)}, sr=${sampleRate})`);
        }
        advise(`Validated ${files.length} 16-bit PCM RIFF WAV files in public/audio/ with non-zero audio energy`);
      });

      // =======================================================================
      // Probe R11: Enemy Spawn Counter (R5) & Castle Hitbox Floor (R1)
      // =======================================================================
      await runProbe('Probe R11: Enemy Spawn Counter (R5) & Castle Hitbox Floor (R1)', async () => {
        // Part A: R5 Enemy Spawn Counter simulation probe
        const saveR5 = createDefaultSave();
        const { engine: engR5, getHud: getHudR5 } = createHeadlessEngine(ExpeditionEngine, saveR5, 'elven_greatwood', 1);
        try {
          const initialToSpawn = engR5.getEnemiesToSpawn();
          const initialHud = getHudR5();
          check(initialToSpawn > 0, `Wave 1 getEnemiesToSpawn() at t=0 must be > 0, got ${initialToSpawn}`);
          check(
            initialHud.enemiesToSpawn === initialToSpawn,
            `HUD enemiesToSpawn (${initialHud.enemiesToSpawn}) must match getEnemiesToSpawn() (${initialToSpawn})`
          );
          check(
            engR5.units.filter((u) => u.team === 'enemy').length === 0,
            'Wave 1 at t=0 must have 0 alive field enemies'
          );

          // Step past first cluster delay (1.5s) to t=2.0s: 1 goblin spawned, rest still pending
          stepSim(engR5, 2.0, 0.05);
          const midToSpawn = engR5.getEnemiesToSpawn();
          const midAlive = engR5.units.filter((u) => u.team === 'enemy' && u.hp > 0).length;
          const midHud = getHudR5();
          check(midAlive >= 1, `Expected >= 1 alive enemy on field at t=2.0s, got ${midAlive}`);
          check(
            midToSpawn > 0 && midToSpawn < initialToSpawn,
            `Expected getEnemiesToSpawn() to decrement (${initialToSpawn} -> ${midToSpawn})`
          );
          check(
            midHud.enemiesRemaining === midToSpawn + midAlive,
            `enemiesRemaining (${midHud.enemiesRemaining}) must equal enemiesToSpawn (${midToSpawn}) + alive (${midAlive})`
          );

          // Keep alive enemies invincible while stepping to t=9.0s (past all Wave 1 spawn delays <= 7.0s)
          for (const u of engR5.units) {
            if (u.team === 'enemy') {
              u.hp = 99999;
              u.maxHp = 99999;
            }
          }
          stepSim(engR5, 7.0, 0.05);
          const aliveAfterAllSpawned = engR5.units.filter((u) => u.team === 'enemy' && u.hp > 0).length;
          const endToSpawn = engR5.getEnemiesToSpawn();
          const endHud = getHudR5();
          check(
            aliveAfterAllSpawned >= 1,
            `Expected field enemies still alive at t=9.0s, got ${aliveAfterAllSpawned}`
          );
          check(
            endToSpawn === 0 && endHud.enemiesToSpawn === 0,
            `getEnemiesToSpawn() and HUD enemiesToSpawn must reach 0 once all reinforcements spawn even while ${aliveAfterAllSpawned} enemies remain alive (got ${endToSpawn}/${endHud.enemiesToSpawn})`
          );
          check(
            endHud.enemiesRemaining === aliveAfterAllSpawned,
            `enemiesRemaining (${endHud.enemiesRemaining}) must equal alive field enemies (${aliveAfterAllSpawned}) when enemiesToSpawn === 0`
          );

          // Clear all remaining field enemies -> wave clears and enemiesToSpawn stays 0
          engR5.units = engR5.units.filter((u) => u.team !== 'enemy');
          stepSim(engR5, 0.1, 0.05);
          check(engR5.phase === 'wave_clear', `Expected wave_clear after all enemies defeated, got ${engR5.phase}`);
          check(
            engR5.getEnemiesToSpawn() === 0 && getHudR5().enemiesToSpawn === 0,
            'getEnemiesToSpawn() must remain 0 during wave_clear'
          );
        } finally {
          engR5.destroy();
        }

        // Part B: R1 Castle Hub mobile (430x860) hitbox floor & tap drift tolerance
        const saveR1 = createDefaultSave();
        saveR1.resources = { coins: 9999, wood: 9999, stone: 9999, gems: 9999 };
        saveR1.unlockedFactions = ['crownward'];

        const canvas430 = createMockCanvas(430, 860);
        const canvasListeners = new Map();
        const winListeners = new Map();
        const prevWinAdd = globalThis.window.addEventListener;
        const prevWinRem = globalThis.window.removeEventListener;
        canvas430.addEventListener = (ev, fn) => {
          if (!canvasListeners.has(ev)) canvasListeners.set(ev, new Set());
          canvasListeners.get(ev).add(fn);
        };
        canvas430.removeEventListener = (ev, fn) => {
          canvasListeners.get(ev)?.delete(fn);
        };
        globalThis.window.addEventListener = (ev, fn) => {
          if (!winListeners.has(ev)) winListeners.set(ev, new Set());
          winListeners.get(ev).add(fn);
        };
        globalThis.window.removeEventListener = (ev, fn) => {
          winListeners.get(ev)?.delete(fn);
        };

        const selectedBuildings = [];
        const selectedMonuments = [];
        const diorama = new CastleDioramaEngine(canvas430, saveR1, {
          onSelectBuilding: (id) => selectedBuildings.push(id),
          onSelectFactionMonument: (fid) => selectedMonuments.push(fid),
        });
        try {
          diorama.render();
          const cssZoom = diorama.getEffectiveCssZoom();
          check(
            Math.abs(cssZoom - 430 / 740) < 0.01,
            `At 430x860 dpr=1, getEffectiveCssZoom() expected ${(430 / 740).toFixed(4)}, got ${cssZoom}`
          );

          const worldToClient = (wx, wy) => ({
            clientX: (wx - diorama.camX) * cssZoom + 430 / 2,
            clientY: (wy - diorama.camY) * cssZoom + 860 / 2,
          });
          const dispatchTap = (x1, y1, x2 = x1, y2 = y1) => {
            for (const fn of canvasListeners.get('pointerdown') ?? []) fn({ clientX: x1, clientY: y1 });
            for (const fn of winListeners.get('pointermove') ?? []) fn({ clientX: x2, clientY: y2 });
            for (const fn of winListeners.get('pointerup') ?? []) fn({ clientX: x2, clientY: y2 });
          };

          // Keep Lv.1: forge is locked so tapping outside bodyR at its badge offset must NOT select forge via badge
          const forgeBadge = diorama.getBadgeCenter('forge');
          const badgeEdge = worldToClient(forgeBadge.bx + 40, forgeBadge.by);
          dispatchTap(badgeEdge.clientX, badgeEdge.clientY);
          check(
            selectedBuildings[selectedBuildings.length - 1] === null,
            `At Keep Lv.1, tapping 20 CSS px outside locked forge badge must NOT select 'forge' via upgrade badge, got ${selectedBuildings[selectedBuildings.length - 1]}`
          );

          // Keep Lv.2: forge is unlocked & affordable so tapping 20 CSS px from forge badge selects 'forge'
          saveR1.castleLevels.keep = 2;
          diorama.updateSave(saveR1);
          diorama.render();
          dispatchTap(badgeEdge.clientX, badgeEdge.clientY);
          check(
            selectedBuildings[selectedBuildings.length - 1] === 'forge',
            `At Keep Lv.2, tapping 20 CSS px from forge upgrade badge must select 'forge', got ${selectedBuildings[selectedBuildings.length - 1]}`
          );

          // Tap with 15 CSS px finger drift (<= 20 px threshold) must still register selection
          const keepCenter = worldToClient(420, 270);
          dispatchTap(keepCenter.clientX, keepCenter.clientY, keepCenter.clientX + 15, keepCenter.clientY);
          check(
            selectedBuildings[selectedBuildings.length - 1] === 'keep',
            `Tap with 15 CSS px mobile drift must still select 'keep', got ${selectedBuildings[selectedBuildings.length - 1]}`
          );

          // Tap Crownward monument at calibrated asymmetric (645, 475)
          const monPt = worldToClient(645, 475);
          dispatchTap(monPt.clientX, monPt.clientY);
          check(
            selectedMonuments[selectedMonuments.length - 1] === 'crownward',
            `Tapping Crownward monument must select 'crownward', got ${selectedMonuments[selectedMonuments.length - 1]}`
          );

          // Tap locked empty Faction Hall stone pads at 430x860 — must fire onSelectFactionMonument without selecting a building
          const lockedPadCoords = [
            ['sylvan', 165, 1245],
            ['solar', 445, 1210],
            ['orcs', 685, 1265],
            ['pyre', 315, 1415],
          ];
          for (const [fid, wx, wy] of lockedPadCoords) {
            const prevBldgCount = selectedBuildings.length;
            const prevMonCount = selectedMonuments.length;
            const padPt = worldToClient(wx, wy);
            dispatchTap(padPt.clientX, padPt.clientY);
            check(
              selectedMonuments.length === prevMonCount + 1 &&
                selectedMonuments[selectedMonuments.length - 1] === fid,
              `Tapping locked ${fid} pad (${wx},${wy}) at 430x860 must trigger onSelectFactionMonument('${fid}'), got ${selectedMonuments[selectedMonuments.length - 1]}`
            );
            check(
              selectedBuildings.length === prevBldgCount,
              `Tapping locked ${fid} pad (${wx},${wy}) must not fire onSelectBuilding`
            );
          }

          // Render cleanly across Keep Lv.1..5 in headless mode (sprites unmounted)
          for (const keepLv of [1, 2, 3, 4, 5]) {
            saveR1.castleLevels.keep = keepLv;
            diorama.updateSave(saveR1);
            diorama.render();
          }
        } finally {
          diorama.destroy();
          globalThis.window.addEventListener = prevWinAdd;
          globalThis.window.removeEventListener = prevWinRem;
        }
      });

      // =======================================================================
      // Probe R12: Faction-Aligned Worlds (R2) & Battle Keep Platform Anchors (R3)
      // =======================================================================
      await runProbe('Probe R12: Faction-Aligned Worlds, Legacy Save Migration & Battle Keep Anchors', async () => {
        check(
          JSON.stringify(WORLD_ORDER) ===
            JSON.stringify(['elven_greatwood', 'spartan_sun_gorge', 'orc_war_marsh', 'wizard_ember_spire']),
          `WORLD_ORDER mismatch: ${JSON.stringify(WORLD_ORDER)}`
        );

        // R2: Expected faction-aligned world definitions
        const expectedWorlds = {
          elven_greatwood: { name: 'Elven Greatwood', spriteKey: 'icon_leaf', enemyFactionId: 'sylvan', bgSpriteKey: 'bg_elven_greatwood' },
          spartan_sun_gorge: { name: 'Spartan Sun-Gorge', spriteKey: 'icon_sun', enemyFactionId: 'solar', bgSpriteKey: 'bg_spartan_sun_gorge' },
          orc_war_marsh: { name: 'Orc War-Marsh', spriteKey: 'icon_axe', enemyFactionId: 'orcs', bgSpriteKey: 'bg_orc_war_marsh' },
          wizard_ember_spire: { name: 'Wizard Ember-Spire', spriteKey: 'icon_flame', enemyFactionId: 'pyre', bgSpriteKey: 'bg_wizard_ember_spire' },
        };

        for (const [expId, expSpec] of Object.entries(expectedWorlds)) {
          const exp = EXPEDITIONS[expId];
          if (!check(Boolean(exp), `Missing EXPEDITIONS.${expId}`)) continue;
          check(exp.name === expSpec.name, `EXPEDITIONS.${expId}.name expected "${expSpec.name}", got "${exp.name}"`);
          check(exp.spriteKey === expSpec.spriteKey, `EXPEDITIONS.${expId}.spriteKey expected "${expSpec.spriteKey}", got "${exp.spriteKey}"`);
          check(exp.enemyFactionId === expSpec.enemyFactionId, `EXPEDITIONS.${expId}.enemyFactionId expected "${expSpec.enemyFactionId}", got "${exp.enemyFactionId}"`);
          check(exp.layout?.bgSpriteKey === expSpec.bgSpriteKey, `EXPEDITIONS.${expId}.layout.bgSpriteKey expected "${expSpec.bgSpriteKey}", got "${exp.layout?.bgSpriteKey}"`);
        }

        const dataSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/data.ts'), 'utf8');
        check(!/\bTOWER_DEFS\b/.test(dataSrc), 'src/game/data.ts must not contain pruned TOWER_DEFS');
        check(!/\bTowerType\b/.test(dataSrc), 'src/game/data.ts must not contain pruned TowerType');
        check(!/\bgetTowerSpriteKey\b/.test(dataSrc), 'src/game/data.ts must not contain pruned getTowerSpriteKey');

        const bannedWorldRegex = /Timber\s+Camp|Granite\s+Quarry|Sunken\s+Mint|Crystal\s+Spire|Royal\s+Sawmill|Granite\s+Hoist|Gilded\s+Mint\s+Vault|Crystal\s+Sanctuary/i;

        for (const [expId, exp] of Object.entries(EXPEDITIONS)) {
          for (const field of ['name', 'subtitle', 'objectiveName']) {
            check(
              !bannedWorldRegex.test(String(exp[field] ?? '')),
              `EXPEDITIONS.${expId}.${field} must not contain legacy world/objective name: "${exp[field]}"`
            );
          }
        }
        for (const [fid, fac] of Object.entries(FACTION_DEFS)) {
          for (const field of ['name', 'traitName', 'tier2Desc', 'tier4Desc', 'tier6Desc', 'unlockHint']) {
            check(
              !bannedWorldRegex.test(String(fac[field] ?? '')),
              `FACTION_DEFS.${fid}.${field} must not contain legacy world name: "${fac[field]}"`
            );
          }
        }
        for (const [cid, cmd] of Object.entries(COMMANDER_DEFS)) {
          for (const field of ['name', 'subfactionName', 'passiveName', 'passiveDesc', 'activeName', 'activeDesc', 'unlockHint']) {
            check(
              !bannedWorldRegex.test(String(cmd[field] ?? '')),
              `COMMANDER_DEFS.${cid}.${field} must not contain legacy world name: "${cmd[field]}"`
            );
          }
        }

        const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
        check(
          !bannedWorldRegex.test(castleHudSrc),
          'CastleHUD.tsx must contain zero user-facing legacy world/objective names'
        );
        check(
          !/\b(?:timber_camp|granite_quarry|sunken_mint|crystal_spire)\b/.test(castleHudSrc),
          'CastleHUD.tsx must not reference legacy world IDs'
        );

        // Legacy save migration maps timber_camp..crystal_spire & old blessing IDs cleanly to new IDs
        const legacySave = JSON.stringify({
          version: 1,
          equippedBlessings: ['starting_gold', 'swift_boots', 'bastion_ward', 'gem_magnet'],
          expeditionStars: { timber_camp: 3, granite_quarry: 2, sunken_mint: 1, crystal_spire: 1 },
          expeditionBestWave: { timber_camp: 100, granite_quarry: 54, sunken_mint: 25, crystal_spire: 20 },
          activeRun: {
            expeditionId: 'sunken_mint',
            waveNumber: 22,
            startWave: 20,
            keepHp: 600,
            keepMaxHp: 720,
            ownedPerks: {},
            harvested: { coins: 5, wood: 2, stone: 2, gems: 0 },
            runScore: 100,
            enemiesKilled: 12,
          },
        });
        const migrated = parseAndMigrateSave(legacySave);
        check(migrated.expeditionBestWave.elven_greatwood === 100 && migrated.expeditionStars.elven_greatwood === 3, 'Legacy migration failed for timber_camp -> elven_greatwood');
        check(migrated.expeditionBestWave.spartan_sun_gorge === 54 && migrated.expeditionStars.spartan_sun_gorge === 2, 'Legacy migration failed for granite_quarry -> spartan_sun_gorge');
        check(migrated.expeditionBestWave.orc_war_marsh === 25 && migrated.expeditionStars.orc_war_marsh === 1, 'Legacy migration failed for sunken_mint -> orc_war_marsh');
        check(migrated.expeditionBestWave.wizard_ember_spire === 20 && migrated.expeditionStars.wizard_ember_spire === 1, 'Legacy migration failed for crystal_spire -> wizard_ember_spire');
        check(migrated.activeRun?.expeditionId === 'orc_war_marsh' && migrated.activeRun?.waveNumber === 22, 'Legacy migration failed for activeRun.expeditionId sunken_mint -> orc_war_marsh');
        check(
          JSON.stringify(migrated.equippedBlessings) === JSON.stringify(['royal_purse', 'windstride_crest', 'masonry_ward']),
          `Legacy blessing migration failed (expected 3-slot cap): ${JSON.stringify(migrated.equippedBlessings)}`
        );

        const migratedTithe = parseAndMigrateSave(JSON.stringify({ equippedBlessings: ['gem_magnet', 'crown_tithe', 'unknown_x'] }));
        check(
          JSON.stringify(migratedTithe.equippedBlessings) === JSON.stringify(['crown_tithe']),
          `Legacy gem_magnet deduplication migration failed: ${JSON.stringify(migratedTithe.equippedBlessings)}`
        );

        // Corrupt / boundary activeRun.waveNumber regression checks
        for (const badWave of [0, -5, 0.5, NaN, '5']) {
          const badSave = parseAndMigrateSave(
            JSON.stringify({
              activeRun: {
                expeditionId: 'elven_greatwood',
                waveNumber: badWave,
                startWave: 1,
                keepHp: 500,
                keepMaxHp: 1000,
              },
            })
          );
          check(
            badSave.activeRun === null,
            `parseAndMigrateSave must reject corrupt activeRun.waveNumber=${String(badWave)}, got ${JSON.stringify(badSave.activeRun)}`
          );
        }
        const flooredRun = parseAndMigrateSave(
          JSON.stringify({
            activeRun: {
              expeditionId: 'elven_greatwood',
              waveNumber: 5.9,
              startWave: 1,
              keepHp: 500,
              keepMaxHp: 1000,
            },
          })
        );
        check(
          flooredRun.activeRun?.waveNumber === 5,
          `parseAndMigrateSave must floor activeRun.waveNumber 5.9 -> 5, got ${flooredRun.activeRun?.waveNumber}`
        );
        const cappedRun = parseAndMigrateSave(
          JSON.stringify({
            activeRun: {
              expeditionId: 'elven_greatwood',
              waveNumber: 150,
              startWave: 1,
              keepHp: 500,
              keepMaxHp: 1000,
            },
          })
        );
        check(
          cappedRun.activeRun?.waveNumber === 100,
          `parseAndMigrateSave must cap activeRun.waveNumber 150 -> 100, got ${cappedRun.activeRun?.waveNumber}`
        );

        // R3: Battle Keep sprites, SPRITE_KEYS (230), 4 world thumbs, deleted TD sprites, retained turrets & anchors, Prestige sheets lazy-loaded
        check(SPRITE_KEYS.length === 230, `Expected exact SPRITE_KEYS.length === 230, got ${SPRITE_KEYS.length}`);
        const defaultBootSet = new Set(getBootCriticalKeys(createDefaultSave()));
        for (const pKey of [
          'unit_arbalest_walk',
          'unit_arbalest_attack',
          'elf_shadow_archer_walk',
          'elf_shadow_archer_attack',
          'spartan_oracle_walk',
          'spartan_oracle_attack',
          'orc_bombardier_walk',
          'orc_bombardier_attack',
          'wiz_arcanist_walk',
          'wiz_arcanist_attack',
        ]) {
          check(!defaultBootSet.has(pKey), `Prestige sprite ${pKey} must NOT be in default boot critical keys`);
        }
        for (const expId of WORLD_ORDER) {
          const thumbKey = spritesMod.WORLD_THUMB_KEYS?.[expId];
          check(
            thumbKey === `thumb_${expId}` && SPRITE_KEYS.includes(thumbKey),
            `WORLD_THUMB_KEYS.${expId} must be thumb_${expId} and in SPRITE_KEYS`
          );
          const thumbPath = path.join(ROOT_DIR, 'public/sprites', `${thumbKey}.webp`);
          const { data: tData, info: tInfo } = await sharp(thumbPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          check(tInfo.width === 360 && tInfo.height === 120, `${thumbKey}.webp expected 360x120, got ${tInfo.width}x${tInfo.height}`);
          let tMagenta = 0;
          for (let i = 0; i < tInfo.width * tInfo.height; i++) {
            const p = i * 4;
            if (tData[p + 3] > 10 && tData[p] > 100 && tData[p + 2] > 100 && tData[p + 1] < Math.min(tData[p], tData[p + 2]) - 35) tMagenta++;
          }
          check(tMagenta === 0, `${thumbKey}.webp leaked ${tMagenta} magenta pixels`);
        }
        for (const deadKey of [
          'tower_archer_lv1',
          'tower_bombard_lv1',
          'tower_bombard_lv2',
          'tower_barracks_lv1',
          'tower_barracks_lv2',
          'tower_frost_lv1',
          'tower_frost_lv2',
          'tower_frost_lv3',
          'wall_gate',
          'obj_timber_camp',
          'obj_quarry',
          'obj_mint',
          'obj_crystal_spire',
          'bg_timber_camp',
          'bg_granite_quarry',
          'bg_sunken_mint',
          'bg_crystal_spire',
        ]) {
          check(!SPRITE_KEYS.includes(deadKey), `SPRITE_KEYS must not include deleted sprite ${deadKey}`);
          const deadExists = await fs.stat(path.join(ROOT_DIR, 'public/sprites', `${deadKey}.webp`)).then(() => true).catch(() => false);
          check(!deadExists, `public/sprites/${deadKey}.webp must be deleted`);
        }
        for (const keepKey of ['tower_archer_lv2', 'tower_archer_lv3', 'tower_bombard_lv3', 'tower_barracks_lv3']) {
          check(SPRITE_KEYS.includes(keepKey), `SPRITE_KEYS must retain ${keepKey}`);
          const keepStat = await fs.stat(path.join(ROOT_DIR, 'public/sprites', `${keepKey}.webp`)).catch(() => null);
          check(Boolean(keepStat && keepStat.size > 0), `public/sprites/${keepKey}.webp must exist`);
        }

        for (const lv of [1, 2, 3, 4, 5]) {
          const battleKey = `battle_keep_lv${lv}`;
          const castleKey = `castle_keep_lv${lv}`;
          check(SPRITE_KEYS.includes(battleKey), `SPRITE_KEYS missing ${battleKey}`);
          check(SPRITE_KEYS.includes(castleKey), `SPRITE_KEYS missing ${castleKey}`);
          check(getBattleKeepSpriteKey(lv) === battleKey, `getBattleKeepSpriteKey(${lv}) expected ${battleKey}`);

          const castleStat = await fs.stat(path.join(ROOT_DIR, 'public/sprites', `${castleKey}.webp`)).catch(() => null);
          check(Boolean(castleStat && castleStat.size > 0), `Town sprite ${castleKey}.webp missing or empty`);

          const battlePath = path.join(ROOT_DIR, 'public/sprites', `${battleKey}.webp`);
          const battleStat = await fs.stat(battlePath).catch(() => null);
          if (!check(Boolean(battleStat && battleStat.size > 0), `Battle keep sprite ${battleKey}.webp missing or empty`)) continue;

          const { data, info } = await sharp(battlePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          check(info.width === 256 && info.height === 256, `${battleKey}.webp expected 256x256, got ${info.width}x${info.height}`);

          let magentaLeak = 0;
          for (let i = 0; i < info.width * info.height; i++) {
            const p = i * 4;
            const r = data[p];
            const g = data[p + 1];
            const b = data[p + 2];
            const a = data[p + 3];
            if (a > 10 && r > 100 && b > 100 && g < Math.min(r, b) - 35) {
              magentaLeak++;
            }
          }
          check(magentaLeak === 0, `${battleKey}.webp leaked ${magentaLeak} magenta pixels`);

          const anchor = BATTLE_KEEP_PLATFORM_ANCHORS[lv];
          if (check(Boolean(anchor), `Missing BATTLE_KEEP_PLATFORM_ANCHORS[${lv}]`)) {
            const px = Math.max(0, Math.min(info.width - 1, Math.round(anchor.normX * info.width)));
            const py = Math.max(0, Math.min(info.height - 1, Math.round(anchor.normFootY * info.height)));
            const alphaAt = (x, y) => data[(y * info.width + x) * 4 + 3];
            const aMid = alphaAt(px, py);
            const aLeft = alphaAt(Math.max(0, px - 20), py);
            const aRight = alphaAt(Math.min(info.width - 1, px + 20), py);
            const aSky = alphaAt(px, Math.max(0, py - 72));

            check(aMid > 24, `${battleKey}.webp platform center (${px},${py}) alpha=${aMid} <= 24`);
            check(aLeft > 24, `${battleKey}.webp platform left (${px - 20},${py}) alpha=${aLeft} <= 24`);
            check(aRight > 24, `${battleKey}.webp platform right (${px + 20},${py}) alpha=${aRight} <= 24`);
            check(aSky === 0, `${battleKey}.webp sky clearance (${px},${Math.max(0, py - 72)}) alpha=${aSky} !== 0`);
          }

          const cmdPos = getCommanderAnchorPos(lv);
          check(
            cmdPos.x >= 318 && cmdPos.x <= 522 && cmdPos.footY >= 1012 && cmdPos.footY <= 1216,
            `getCommanderAnchorPos(${lv}) (${cmdPos.x.toFixed(1)}, ${cmdPos.footY.toFixed(1)}) outside Keep draw box [318..522, 1012..1216]`
          );
          check(
            cmdPos.footY < 1222,
            `getCommanderAnchorPos(${lv}).footY (${cmdPos.footY.toFixed(1)}) must be < 1222 (above Keep HP bar)`
          );
          advise(`battle_keep_lv${lv}: anchor=(${cmdPos.x.toFixed(1)}, ${cmdPos.footY.toFixed(1)}), alpha checks OK`);
        }
      });

      // =======================================================================
      // Probe R13: Track 1 Live Simulation — Arcane Blessings & Hero Skill (#7)
      // =======================================================================
      await runProbe('Probe R13: Track 1 Live Simulation — Arcane Blessings & Hero Skill (#7)', async () => {
        // 1. Baseline vs Royal Purse (+1.5 Starting Mana)
        const baseSave = createDefaultSave();
        const { engine: engBase, getHud: hudBase } = createHeadlessEngine(ExpeditionEngine, baseSave, 'elven_greatwood', 1);
        const purseSave = createDefaultSave();
        purseSave.equippedBlessings = ['royal_purse'];
        const { engine: engPurse, getHud: hudPurse } = createHeadlessEngine(ExpeditionEngine, purseSave, 'elven_greatwood', 1);
        try {
          check(Math.abs(engBase.getStartingMana() - 3.0) < 0.001, `Baseline getStartingMana() expected 3.0, got ${engBase.getStartingMana()}`);
          check(Math.abs(engPurse.getStartingMana() - 4.5) < 0.001, `Royal Purse getStartingMana() expected 4.5, got ${engPurse.getStartingMana()}`);
          check(Math.abs(hudPurse().mana - 4.5) < 0.01, `Royal Purse Wave 1 initial mana expected 4.5, got ${hudPurse().mana}`);
        } finally {
          engBase.destroy();
          engPurse.destroy();
        }

        // 2. Windstride Crest (+15% Commander Attack Speed & -15% Skill Cooldown)
        const windSave = createDefaultSave();
        windSave.equippedBlessings = ['windstride_crest'];
        const { engine: engNoWind } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'elven_greatwood', 1);
        const { engine: engWind } = createHeadlessEngine(ExpeditionEngine, windSave, 'elven_greatwood', 1);
        try {
          const baseSkillCd = ROYAL_KITS.crossbow.skillCooldown; // 6.5s
          check(
            Math.abs(engNoWind.skill1MaxCd - baseSkillCd) < 0.001,
            `Baseline skill1MaxCd expected ${baseSkillCd}, got ${engNoWind.skill1MaxCd}`
          );
          check(
            Math.abs(engWind.skill1MaxCd - baseSkillCd * 0.85) < 0.001,
            `Windstride Crest skill1MaxCd expected ${(baseSkillCd * 0.85).toFixed(4)}, got ${engWind.skill1MaxCd}`
          );

          // Spawn enemy in Monarch range (y = 950) and step one frame so Monarch fires
          for (const eng of [engNoWind, engWind]) {
            eng.pendingSpawns = [];
            eng.units = [];
            eng.spawnEnemyUnit(0, 'orc');
            const foe = eng.units.find((u) => u.team === 'enemy');
            foe.x = 420;
            foe.y = 950;
            foe.hp = 99999;
            foe.maxHp = 99999;
            eng.monarchAtkCd = 0;
            eng.updateCommanderAndTurrets(0.05);
          }
          const expectedBaseAtkCd = ROYAL_KITS.crossbow.attackCooldown; // 0.64
          const expectedWindAtkCd = expectedBaseAtkCd / 1.15;
          check(
            Math.abs(engNoWind.monarchAtkCd - expectedBaseAtkCd) < 0.001,
            `Baseline monarchAtkCd expected ${expectedBaseAtkCd}, got ${engNoWind.monarchAtkCd}`
          );
          check(
            Math.abs(engWind.monarchAtkCd - expectedWindAtkCd) < 0.001,
            `Windstride Crest monarchAtkCd expected ${expectedWindAtkCd.toFixed(4)}, got ${engWind.monarchAtkCd}`
          );
          advise(`Windstride Crest verified: skill1MaxCd ${engNoWind.skill1MaxCd.toFixed(3)}s -> ${engWind.skill1MaxCd.toFixed(3)}s, monarchAtkCd ${engNoWind.monarchAtkCd.toFixed(3)}s -> ${engWind.monarchAtkCd.toFixed(3)}s`);
        } finally {
          engNoWind.destroy();
          engWind.destroy();
        }

        // 3. Masonry Ward (Royal Keep +20% Max HP & 15% damage reduction)
        const wardSave = createDefaultSave();
        wardSave.equippedBlessings = ['masonry_ward'];
        const { engine: engNoWard } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'elven_greatwood', 1);
        const { engine: engWard } = createHeadlessEngine(ExpeditionEngine, wardSave, 'elven_greatwood', 1);
        try {
          check(engNoWard.keepMaxHp === 1150, `Baseline keepMaxHp expected 1150, got ${engNoWard.keepMaxHp}`);
          check(engWard.keepMaxHp === 1380, `Masonry Ward keepMaxHp expected 1380 (+20%), got ${engWard.keepMaxHp}`);
          engNoWard.damageKeep(100);
          engWard.damageKeep(100);
          const dmgNoWard = 1150 - engNoWard.keepHp;
          const dmgWard = 1380 - engWard.keepHp;
          check(dmgNoWard === 100, `Baseline damageKeep(100) expected 100 dmg, got ${dmgNoWard}`);
          check(dmgWard === 85, `Masonry Ward damageKeep(100) expected 85 dmg (15% DR), got ${dmgWard}`);
          const wardDef = ROYAL_BLESSINGS.find((b) => b.id === 'masonry_ward');
          check(Boolean(wardDef && wardDef.desc.includes('Royal Keep') && !/Expedition Objective/i.test(wardDef.desc)), 'Masonry Ward desc must mention Royal Keep');
        } finally {
          engNoWard.destroy();
          engWard.destroy();
        }

        // 4. Crown Tithe (+20% persistent Castle resources)
        const titheSave = createDefaultSave();
        titheSave.equippedBlessings = ['crown_tithe'];
        const { engine: engNoTithe } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'elven_greatwood', 1);
        const { engine: engTithe } = createHeadlessEngine(ExpeditionEngine, titheSave, 'elven_greatwood', 1);
        try {
          check(Math.abs(engNoTithe.getTreasuryMultiplier() - 1.0) < 0.001, `Baseline getTreasuryMultiplier expected 1.0, got ${engNoTithe.getTreasuryMultiplier()}`);
          check(Math.abs(engTithe.getTreasuryMultiplier() - 1.2) < 0.001, `Crown Tithe getTreasuryMultiplier expected 1.2, got ${engTithe.getTreasuryMultiplier()}`);
          engNoTithe.pendingSpawns = [];
          engNoTithe.units = [];
          engTithe.pendingSpawns = [];
          engTithe.units = [];
          stepSim(engNoTithe, 0.1, 0.05);
          stepSim(engTithe, 0.1, 0.05);
          check(
            engTithe.harvested.coins > engNoTithe.harvested.coins,
            `Crown Tithe Wave 1 coins (${engTithe.harvested.coins}) must exceed baseline (${engNoTithe.harvested.coins})`
          );
        } finally {
          engNoTithe.destroy();
          engTithe.destroy();
        }

        // 5. Hero Skill #7 live HUD snapshot (skill1ShortLabel, skill1Desc, showSkillHint)
        const skillSave = createDefaultSave();
        skillSave.equippedDeck = ['guard', 'goblin_swarm', 'crossbow', 'orc_brute', 'sapper_duo', 'arrow_rain'];
        const { engine: engSkill, getHud: hudSkill } = createHeadlessEngine(ExpeditionEngine, skillSave, 'elven_greatwood', 1);
        try {
          const h0 = hudSkill();
          check(h0.skill1ShortLabel === 'Volley', `Monarch Crossbow skill1ShortLabel expected 'Volley', got '${h0.skill1ShortLabel}'`);
          check(!/disarm\s+Sappers/i.test(h0.skill1Desc), `Monarch Crossbow skill1Desc must not claim disarm Sappers: "${h0.skill1Desc}"`);
          check(h0.showSkillHint === false, 'showSkillHint must be false before playing first card');

          // Play one affordable unit card while >= 3 enemies remain
          const unitIdx = engSkill.hand.findIndex(
            (id) => CARD_DEFS[id].kind === 'unit' && CARD_DEFS[id].manaCost <= engSkill.mana
          );
          check(unitIdx >= 0 && engSkill.tryDeployCardAt(unitIdx, 240, 860), 'Expected to deploy starter unit card');
          const h1 = hudSkill();
          check(h1.enemiesRemaining >= 3, `Expected >= 3 enemiesRemaining in Wave 1, got ${h1.enemiesRemaining}`);
          check(h1.showSkillHint === true, 'showSkillHint must become true in Wave 1 after playing a card while skill ready & >= 3 enemies remain');

          engSkill.triggerSkill1();
          const h2 = hudSkill();
          check(h2.skill1Cd > 0 && h2.showSkillHint === false, 'showSkillHint must clear after triggerSkill1()');
        } finally {
          engSkill.destroy();
        }

        const grimgutSave = createDefaultSave();
        grimgutSave.equippedCommander = 'grimgut';
        const { engine: engGrim, getHud: hudGrim } = createHeadlessEngine(ExpeditionEngine, grimgutSave, 'elven_greatwood', 1);
        try {
          check(hudGrim().skill1ShortLabel === 'Horn', `Grimgut skill1ShortLabel expected 'Horn', got '${hudGrim().skill1ShortLabel}'`);
        } finally {
          engGrim.destroy();
        }
      });

      // =======================================================================
      // Probe R14: Art Unification — bg_citadel_hub, 35 Building Sprites & Retired SVG Cleanup
      // =======================================================================
      await runProbe('Probe R14: Art Unification — bg_citadel_hub, 35 Buildings & Retired SVG Cleanup', async () => {
        const retiredKeys = [
          'prop_monument_plinth',
          'prop_town_wall_straight',
          'prop_town_wall_angled',
          'prop_town_wall_side',
          'prop_town_wall_ruin',
          'prop_town_gate_pier',
          'prop_town_gate_pier_royal',
          'prop_town_grass_tuft',
        ];
        for (const rk of retiredKeys) {
          check(!SPRITE_KEYS.includes(rk), `SPRITE_KEYS must not include retired key ${rk}`);
          const exists = await fs.stat(path.join(ROOT_DIR, 'public/sprites', `${rk}.webp`)).then(() => true).catch(() => false);
          check(!exists, `public/sprites/${rk}.webp must be deleted`);
        }
        for (const rp of [
          'scripts/vector-town',
          'scripts/vector-units',
          'scripts/generate-vector-town.mjs',
          'scripts/generate-pilot-vector-sprites.mjs',
        ]) {
          const exists = await fs.stat(path.join(ROOT_DIR, rp)).then(() => true).catch(() => false);
          check(!exists, `Retired coded-SVG path ${rp} must not exist`);
        }

        check(SPRITE_KEYS.includes('bg_citadel_hub'), 'SPRITE_KEYS must include bg_citadel_hub');
        const hubPath = path.join(ROOT_DIR, 'public/sprites/bg_citadel_hub.webp');
        const hubStat = await fs.stat(hubPath).catch(() => null);
        check(Boolean(hubStat && hubStat.size > 80 * 1024), `bg_citadel_hub.webp missing or <= 80KB`);
        if (hubStat) {
          const meta = await sharp(hubPath).metadata();
          check(meta.width === 1600 && meta.height === 900, `bg_citadel_hub.webp expected 1600x900, got ${meta.width}x${meta.height}`);
        }

        const metricsRaw = await fs.readFile(path.join(ROOT_DIR, 'src/game/buildingMetrics.json'), 'utf8');
        const metrics = JSON.parse(metricsRaw);
        check(Object.keys(metrics).length === 35, `buildingMetrics.json expected 35 entries, got ${Object.keys(metrics).length}`);

        for (const [key, m] of Object.entries(metrics)) {
          check(
            typeof m.baseCenterNormX === 'number' && m.baseCenterNormX > 0.3 && m.baseCenterNormX < 0.7,
            `${key}.baseCenterNormX (${m.baseCenterNormX}) must satisfy 0.3 < baseCenterNormX < 0.7`
          );
          check(
            typeof m.baseCenterNormY === 'number' && m.baseCenterNormY > 0.7 && m.baseCenterNormY < 1.0,
            `${key}.baseCenterNormY (${m.baseCenterNormY}) must satisfy 0.7 < baseCenterNormY < 1.0`
          );
        }

        const prefixes = [
          'castle_keep',
          'castle_forge',
          'castle_masons',
          'castle_warcollege',
          'castle_treasury',
          'castle_spire',
        ];
        for (const p of prefixes) {
          let prev = 0;
          for (let lv = 1; lv <= 5; lv++) {
            const key = `${p}_lv${lv}`;
            const m = metrics[key];
            check(Boolean(m), `Missing metric ${key}`);
            if (m) {
              check(m.baseFootprintPx >= 130, `${key}.baseFootprintPx (${m.baseFootprintPx}) must be >= 130`);
              if (lv > 1) {
                check(m.baseFootprintPx >= prev - 4, `${key}.baseFootprintPx (${m.baseFootprintPx}) shrunk vs lv${lv - 1} (${prev})`);
              }
              prev = m.baseFootprintPx;
            }
          }
        }
        check((metrics.castle_spire_lv3?.baseFootprintPx ?? 0) >= 130, `castle_spire_lv3.baseFootprintPx expected >= 130`);

        const buildingSprites = [
          ...prefixes.flatMap((p) => [1, 2, 3, 4, 5].map((lv) => `${p}_lv${lv}`)),
          'bldg_human_shrine',
          'bldg_orc_hut',
          'bldg_elf_watchtower',
          'bldg_spartan_turret',
          'bldg_wiz_manawell',
        ];
        check(buildingSprites.length === 35, `Expected 35 building sprite keys, got ${buildingSprites.length}`);

        for (const key of buildingSprites) {
          const filePath = path.join(ROOT_DIR, 'public/sprites', `${key}.webp`);
          const { data, info } = await sharp(filePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          let magentaCount = 0;
          let opaqueCount = 0;
          for (let i = 0; i < info.width * info.height; i++) {
            const idx = i * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];
            if (a > 20) opaqueCount++;
            if (a > 10 && r > 100 && b > 100 && g < Math.min(r, b) - 35) magentaCount++;
          }
          check(opaqueCount >= 40, `${key}.webp opaque pixel count too low (${opaqueCount})`);
          check(magentaCount === 0, `${key}.webp leaked ${magentaCount} magenta-like pixels`);
        }
        advise(`Validated bg_citadel_hub.webp (1600x900), buildingMetrics.json (35 entries), 35 building .webp sprites (0 magenta), and retired SVG cleanup`);
        const extraIcons = [
          'icon_spyglass', 'icon_paw', 'icon_heal_gold', 'icon_heal_green',
          'icon_feast', 'icon_hammer', 'icon_dawn_cross', 'icon_gear',
          'icon_hourglass', 'icon_heart', 'icon_flag', 'icon_radius',
          'icon_lock', 'icon_unlock', 'icon_warning', 'icon_pointer',
        ];
        for (const ik of extraIcons) {
          check(SPRITE_KEYS.includes(ik), `SPRITE_KEYS missing ${ik}`);
          const ip = path.join(ROOT_DIR, 'public/sprites', `${ik}.webp`);
          const { data, info } = await sharp(ip).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          check(info.width === 128 && info.height === 128, `${ik}.webp expected 128x128, got ${info.width}x${info.height}`);
          let magenta = 0;
          for (let i = 0; i < info.width * info.height; i++) {
            const idx = i * 4;
            if (data[idx + 3] > 10 && data[idx] > 100 && data[idx + 2] > 100 && data[idx + 1] < Math.min(data[idx], data[idx + 2]) - 35) magenta++;
          }
          check(magenta === 0, `${ik}.webp leaked ${magenta} magenta-like pixels`);
        }
        advise(`Validated 16 painted extra RPG icons (128x128, 0 magenta leaks)`);
      });

      // =======================================================================
      // Probe R15: Faction/Commander/Kit Keyword Tokenization, Null-Last Table Sort & R3 Bridge Layout
      // =======================================================================
      await runProbe('Probe R15: Faction/Commander/Kit Keyword Tokenization, Null-Last Sort & Bridge Centers', async () => {
        // 1. Validate FACTION_DEFS, COMMANDER_DEFS, and ROYAL_KITS phrasing & keyword tokenization
        const copyEntries = [];
        for (const [fid, fdef] of Object.entries(FACTION_DEFS)) {
          copyEntries.push([`FACTION_DEFS.${fid}.tier2Desc`, fdef.tier2Desc]);
          copyEntries.push([`FACTION_DEFS.${fid}.tier4Desc`, fdef.tier4Desc]);
          copyEntries.push([`FACTION_DEFS.${fid}.tier6Desc`, fdef.tier6Desc]);
        }
        for (const [cid, cdef] of Object.entries(COMMANDER_DEFS)) {
          copyEntries.push([`COMMANDER_DEFS.${cid}.passiveDesc`, cdef.passiveDesc]);
          copyEntries.push([`COMMANDER_DEFS.${cid}.activeDesc`, cdef.activeDesc]);
        }
        for (const [kid, kdef] of Object.entries(ROYAL_KITS)) {
          copyEntries.push([`ROYAL_KITS.${kid}.skillDesc`, kdef.skillDesc]);
        }

        for (const [label, desc] of copyEntries) {
          check(
            /^[^:()]+(?:\s*\([^()]+\))?:\s+\S+/.test(desc),
            `${label} must match "Subject[ (Trigger)]: Effect", got "${desc}"`
          );
          check(
            !/\b(?:KO['’]?d|atk|dmg|CD|min\s+\d+)\b/i.test(desc) && !/\/stack\b/i.test(desc),
            `${label} must be abbreviation-free, got "${desc}"`
          );
          check(
            !/\b(?:always|now)\b/i.test(desc),
            `${label} must not contain "always" or "now": "${desc}"`
          );
          const toks = tokenizeDecreeDesc(desc);
          check(toks.map((t) => t.text).join('') === desc, `Tokenizer roundtrip failed on ${label}`);
          check(toks.some((t) => t.category !== null), `Tokenizer matched 0 keywords on ${label}: "${desc}"`);

          const html = renderToStaticMarkup(React.createElement('div', null, renderHighlightedDecreeDesc(desc)));
          check(!/<strong[^>]*>[^<]*<strong/i.test(html), `Nested <strong> detected in ${label}`);
        }

        // Verify ROYAL_BLESSINGS[0].desc (+1.5) & zero split decimals across all copy sources
        const purseDesc = ROYAL_BLESSINGS[0]?.desc ?? '';
        const purseTokens = tokenizeDecreeDesc(purseDesc);
        check(
          purseTokens.some((t) => t.text === '+1.5' && t.category === 'stat'),
          `ROYAL_BLESSINGS[0].desc ("${purseDesc}") must tokenize "+1.5" as a single 'stat' token, got ${JSON.stringify(purseTokens)}`
        );

        const allCopyStrings = [
          ...PERK_DEFS.map((p) => [`PERK_DEFS.${p.id}.desc`, p.desc]),
          ...copyEntries,
          ...ROYAL_BLESSINGS.map((b) => [`ROYAL_BLESSINGS.${b.id}.desc`, b.desc]),
        ];
        for (const [label, text] of allCopyStrings) {
          const toks = tokenizeDecreeDesc(text);
          check(toks.map((t) => t.text).join('') === text, `Decimal/token roundtrip failed on ${label}`);
          for (let ti = 0; ti < toks.length - 1; ti++) {
            const cur = toks[ti];
            const nxt = toks[ti + 1];
            const splitDecimal =
              (/[+-]?\d$/.test(cur.text) && /^\.\d/.test(nxt.text)) ||
              (/[+-]?\d+\.$/.test(cur.text) && /^\d/.test(nxt.text));
            check(
              !splitDecimal,
              `Split decimal token detected in ${label} ("${text}"): ${JSON.stringify([cur, nxt])}`
            );
          }
        }

        // Verify specific newly-added tokens resolve to expected categories
        const tokenExpectations = [
          ['Spells (On Cast): Grant +1 Ember Charge to Wizards and refund 0.5 Mana', '0.5 Mana', 'stat'],
          ['Time Warp (On Cast): Freeze enemies and enemy bolts for 3s while Mana charges at 2× speed', '2×', 'stat'],
          ['Linked Spartans: +15% Attack Speed, 30% Damage Shared, and Knockback Resistance', 'Damage Shared', 'defense'],
          ['Siege & Keep Shots: +25% Enemy Gate Damage and Shatter Armor (+20% Damage Taken, 4s)', 'Shatter Armor', 'offense'],
          ['Mana (All Waves): +10% Mana Regen Speed', 'Mana Regen Speed', 'tempo'],
        ];
        for (const [sample, tokText, tokCat] of tokenExpectations) {
          const toks = tokenizeDecreeDesc(sample);
          check(
            toks.some((t) => t.text === tokText && t.category === tokCat),
            `Expected token (${tokText}: ${tokCat}) in "${sample}", got ${JSON.stringify(toks.filter((t) => t.category !== null))}`
          );
        }

        // 2. Verify null-last table sort comparator semantics across all nullable metrics
        const nullLastCompare = (valA, valB, dir) => {
          if (valA === null && valB === null) return 0;
          if (valA === null) return 1;
          if (valB === null) return -1;
          return dir === 'asc' ? valA - valB : valB - valA;
        };

        const sampleCards = ['guard', 'arrow_rain', 'wiz_manawell', 'orc_hut', 'crossbow'];
        const metricRows = sampleCards.map((cid) => {
          const def = CARD_DEFS[cid];
          const stats = getCardStatsAtLevel(cid, 1);
          const isNonCombatBuilding =
            def.kind === 'building' && (def.buildingKind === 'spawner' || def.buildingKind === 'manawell');
          const isCombatActive =
            (def.kind === 'unit' || (def.kind === 'building' && !isNonCombatBuilding)) &&
            stats.attackCooldown > 0;
          const atkSpd = isCombatActive ? 1 / stats.attackCooldown : null;
          const unitCount = def.kind === 'unit' ? stats.spawnCount : 1;
          const dps = isCombatActive && atkSpd !== null ? (stats.damage / stats.attackCooldown) * unitCount : null;
          return {
            cid,
            hp: def.kind === 'spell' ? null : stats.hp,
            dps,
            dmg: isNonCombatBuilding ? null : stats.damage,
            atkSpd,
            speed: def.kind === 'unit' && stats.speed > 0 ? stats.speed : null,
            range: def.kind === 'spell' ? stats.spellRadius : stats.attackRange > 0 ? stats.attackRange : null,
          };
        });

        for (const key of ['hp', 'dps', 'dmg', 'atkSpd', 'speed', 'range']) {
          for (const dir of ['asc', 'desc']) {
            const sorted = [...metricRows].sort((a, b) => nullLastCompare(a[key], b[key], dir));
            let seenNull = false;
            for (const row of sorted) {
              if (row[key] === null) seenNull = true;
              else check(!seenNull, `Null-last table sort violated for ${key} (${dir}): non-null ${row.cid} appeared after null`);
            }
          }
        }

        // 3. Verify calibrated bridge laneX centers & orc_war_marsh crossroadCenter in live ExpeditionEngine
        const expectedWorldLaneX = {
          elven_greatwood: [210, 630],
          spartan_sun_gorge: [238, 596],
          orc_war_marsh: [232, 608],
          wizard_ember_spire: [230, 610],
        };
        for (const [expId, expLaneX] of Object.entries(expectedWorldLaneX)) {
          const saveW = createDefaultSave();
          const { engine } = createHeadlessEngine(ExpeditionEngine, saveW, expId, 1);
          try {
            const x0Top = engine.getLaneX(0, 260);
            const x1Top = engine.getLaneX(1, 260);
            check(
              x0Top === expLaneX[0] && x1Top === expLaneX[1],
              `${expId} getLaneX(0/1, 260) expected [${expLaneX[0]}, ${expLaneX[1]}], got [${x0Top}, ${x1Top}]`
            );
            if (expId === 'orc_war_marsh') {
              const x0Cross = engine.getLaneX(0, 670);
              const x1Cross = engine.getLaneX(1, 670);
              check(
                x0Cross > expLaneX[0] && x1Cross < expLaneX[1],
                `orc_war_marsh crossroad pull at y=670 expected inward pull from [${expLaneX[0]}, ${expLaneX[1]}], got [${x0Cross}, ${x1Cross}]`
              );
            }
          } finally {
            engine.destroy();
          }
        }
        advise('Validated FACTION_DEFS/COMMANDER_DEFS/ROYAL_KITS tokenization, null-last table sort, and calibrated bridge laneX');
      });

      // =======================================================================
      // Probe R16: Villager Road-Graph Traversal & R3–R5 Armory/HUD Contracts
      // =======================================================================
      await runProbe('Probe R16: Villager Road-Graph Traversal & R3-R5 Armory/Battle HUD Contracts', async () => {
        // Part A: Villager road-graph traversal via CastleDioramaEngine.step(dt)
        const saveV = createDefaultSave();
        saveV.unlockedFactions = ['crownward'];
        const canvasV = createMockCanvas(430, 860);
        const dioramaV = new CastleDioramaEngine(canvasV, saveV, {
          onSelectBuilding: () => {},
          onSelectFactionMonument: () => {},
        });

        try {
          const lockedDoors = new Set(['door_orcs', 'door_sylvan', 'door_solar', 'door_pyre']);
          const initStates = dioramaV.getVillagerStates();
          check(initStates.length === 4, `Expected 4 villagers, got ${initStates.length}`);
          for (let i = 0; i < initStates.length; i++) {
            const v = initStates[i];
            check(v.state === 'walking', `Villager ${i} must start in 'walking' state, got '${v.state}'`);
            check(
              !lockedDoors.has(v.targetNodeId),
              `Initial villager ${i} targeted locked Faction Hall '${v.targetNodeId}'`
            );
            check(
              v.routeNodeIds.every((nid) => !lockedDoors.has(nid)),
              `Initial villager ${i} route included locked Faction Hall: ${JSON.stringify(v.routeNodeIds)}`
            );
          }

          const seenStates = initStates.map((v) => new Set([v.state]));
          const transitions = initStates.map((v) => [v.state]);
          let lockedTargetedDuringLockedPhase = false;
          let observedEnteringAlpha = false;
          let observedInsideAlphaZero = false;

          for (let stepIdx = 0; stepIdx < 1200; stepIdx++) {
            dioramaV.step(0.1);
            const cur = dioramaV.getVillagerStates();
            for (let i = 0; i < cur.length; i++) {
              const v = cur[i];
              seenStates[i].add(v.state);
              const prevArr = transitions[i];
              if (prevArr[prevArr.length - 1] !== v.state) {
                prevArr.push(v.state);
              }
              if (lockedDoors.has(v.targetNodeId)) {
                lockedTargetedDuringLockedPhase = true;
              }
              if (v.state === 'entering' && v.alpha < 1 && v.alpha >= 0 && v.scale < 1) {
                observedEnteringAlpha = true;
              }
              if (v.state === 'inside' && v.alpha === 0) {
                observedInsideAlphaZero = true;
              }
            }
          }

          check(
            !lockedTargetedDuringLockedPhase,
            'Villagers targeted a locked Faction Hall while only crownward was unlocked'
          );
          check(observedEnteringAlpha, "Expected villager 'entering' state to fade alpha < 1 and step-in scale < 1");
          check(observedInsideAlphaZero, "Expected villager 'inside' state to hide villager with alpha === 0");
          for (let i = 0; i < 4; i++) {
            for (const reqState of ['walking', 'entering', 'inside', 'exiting']) {
              check(
                seenStates[i].has(reqState),
                `Villager ${i} never entered '${reqState}' state over 120s (transitions: ${transitions[i].join('->')})`
              );
            }
            const joined = transitions[i].join('->');
            check(
              joined.includes('walking->entering->inside->exiting->walking'),
              `Villager ${i} expected full 'walking->entering->inside->exiting->walking' cycle, got '${joined}'`
            );
          }

          // Unlock remaining Faction Halls and verify villagers start visiting newly unlocked doorways
          saveV.unlockedFactions = ['crownward', 'orcs', 'sylvan', 'solar', 'pyre'];
          dioramaV.updateSave(saveV);
          const visitedUnlockedHalls = new Set();
          for (let stepIdx = 0; stepIdx < 2400; stepIdx++) {
            dioramaV.step(0.1);
            for (const v of dioramaV.getVillagerStates()) {
              if (lockedDoors.has(v.targetNodeId)) {
                visitedUnlockedHalls.add(v.targetNodeId);
              }
            }
            if (visitedUnlockedHalls.size >= 2) break;
          }
          check(
            visitedUnlockedHalls.size >= 1,
            `Expected villagers to pick newly unlocked Faction Halls after updateSave(), visited=${JSON.stringify([...visitedUnlockedHalls])}`
          );
          advise(`Villager road-graph traversal verified (4/4 full cycles, newly unlocked halls targeted: ${[...visitedUnlockedHalls].join(', ')})`);
        } finally {
          dioramaV.destroy();
        }

        // Part B: R3-R5 Data & Static Markup Contracts
        check(
          ROYAL_KITS.crossbow.skillDesc === 'Siege Volley (On Cast): Fire 5 bolts — Knockback + 1.5s Stun',
          `ROYAL_KITS.crossbow.skillDesc mismatch: "${ROYAL_KITS.crossbow.skillDesc}"`
        );
        check(
          ROYAL_KITS.longbow.skillDesc === 'Arrow Rain (On Cast): Rain 14 arrows — 45% Slow',
          `ROYAL_KITS.longbow.skillDesc mismatch: "${ROYAL_KITS.longbow.skillDesc}"`
        );
        check(
          ROYAL_KITS.warstaff.skillDesc === 'Frost Nova (On Cast): Freeze nearby enemies 2.4s + Break Armor',
          `ROYAL_KITS.warstaff.skillDesc mismatch: "${ROYAL_KITS.warstaff.skillDesc}"`
        );
        const longbowTokens = tokenizeDecreeDesc(ROYAL_KITS.longbow.skillDesc);
        check(
          longbowTokens.some((t) => t.text === 'Slow' && t.category === 'defense') &&
            longbowTokens.some((t) => t.text === '45%' && t.category === 'stat'),
          `ROYAL_KITS.longbow.skillDesc must highlight '45%' (stat) and 'Slow' (defense), got ${JSON.stringify(longbowTokens)}`
        );

        const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
        const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');

        check(
          castleHudSrc.includes('armory-stat-chips') &&
            castleHudSrc.includes('armory-skill-badge') &&
            castleHudSrc.includes('armory-blessing-preview') &&
            castleHudSrc.includes('armory-stat-grid') &&
            castleHudSrc.includes('>Damage<') &&
            castleHudSrc.includes('>Range<') &&
            castleHudSrc.includes('>Fire Rate<') &&
            castleHudSrc.includes('>Keep HP<') &&
            !castleHudSrc.includes('attackFlourishRef'),
          'CastleHUD.tsx failed R3/R4 Armory stat chips, 4-tile info grid, or Option 4A non-recoil invariants'
        );

        check(
          !expHudSrc.includes('mini-hp-pill') &&
            /className="hud-pill wave-progress-pill"\s+data-enemies-to-spawn=\{hud\.enemiesToSpawn\}/.test(expHudSrc) &&
            expHudSrc.includes('{hud.enemiesRemaining} left') &&
            expHudSrc.includes('{fd.traitName} ({syn.tier})') &&
            !expHudSrc.includes("fd.traitName.split(' ')[0]") &&
            expHudSrc.includes('synergy-tooltip-popover'),
          'ExpeditionHUD.tsx failed R5 de-duplicated top bar, N left pill, or full synergy trait invariants'
        );

        // Part C: Public Road Nodes Must Sit Outside Building/Monument Rendered Base Footprints (Pixel-Verified)
        const castleSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/castleScene.ts'), 'utf8');
        const buildingMetrics = JSON.parse(
          await fs.readFile(path.join(ROOT_DIR, 'src/game/buildingMetrics.json'), 'utf8')
        );
        const nodesMatch = castleSrc.match(/const ROAD_NODES:\s*Record<RoadNodeId,\s*Point2D>\s*=\s*\{([\s\S]*?)\n\};/);
        const monMatch = castleSrc.match(/const FACTION_MONUMENTS:[^=]*=\s*\{([\s\S]*?)\n\};/);
        check(Boolean(nodesMatch && monMatch), 'Could not parse ROAD_NODES and FACTION_MONUMENTS in castleScene.ts');
        if (nodesMatch && monMatch) {
          const publicNodes = [];
          for (const m of nodesMatch[1].matchAll(/^\s*([a-zA-Z0-9_]+):\s*\{\s*x:\s*(-?\d+(?:\.\d+)?),\s*y:\s*(-?\d+(?:\.\d+)?)\s*\}/gm)) {
            if (!m[1].startsWith('door_') && m[1] !== 'south_gate') {
              publicNodes.push({ id: m[1], x: Number(m[2]), y: Number(m[3]) });
            }
          }
          const entities = [];
          for (const [bId, bDef] of Object.entries(dataMod.CASTLE_BUILDINGS)) {
            for (let lv = 1; lv <= 5; lv++) {
              const sk = dataMod.getCastleBuildingSpriteKey(bId, lv);
              const tbw = bId === 'keep' ? 148 + (lv - 1) * 9 : 112 + (lv - 1) * 5.5;
              entities.push({ name: sk, cx: bDef.courtyardPos.x, cy: bDef.courtyardPos.y, sk, tbw });
            }
          }
          for (const m of monMatch[1].matchAll(/^\s*([a-z]+):\s*\{\s*x:\s*(\d+),\s*y:\s*(\d+),\s*spriteKey:\s*'([^']+)'/gm)) {
            entities.push({ name: m[4], cx: Number(m[2]), cy: Number(m[3]), sk: m[4], tbw: 86 });
          }

          const nodeFootprintHits = [];
          for (const ent of entities) {
            const metric = buildingMetrics[ent.sk];
            const scale = ent.tbw / metric.baseFootprintPx;
            const dw = metric.width * scale;
            const dh = metric.height * scale;
            const cxNorm = metric.baseCenterNormX ?? metric.anchorNormX;
            const cyNorm = metric.baseCenterNormY ?? (metric.anchorNormFootY - 0.08);
            const drawX = ent.cx - dw * cxNorm;
            const drawY = ent.cy - dh * cyNorm;
            const footY = drawY + dh * metric.anchorNormFootY;
            const { data, info } = await sharp(path.join(ROOT_DIR, 'public/sprites', `${ent.sk}.webp`))
              .ensureAlpha()
              .raw()
              .toBuffer({ resolveWithObject: true });

            for (const pt of publicNodes) {
              const sx = Math.round((pt.x - drawX) / scale);
              const sy = Math.round((pt.y - drawY) / scale);
              if (sx >= 0 && sx < info.width && sy >= 0 && sy < info.height) {
                const alpha = data[(sy * info.width + sx) * 4 + 3];
                if (alpha > 128) {
                  nodeFootprintHits.push(`${pt.id} (${pt.x},${pt.y}) overlaps opaque pixel (alpha=${alpha}) of ${ent.name} (footY=${footY.toFixed(1)})`);
                }
              }
            }
          }
          check(
            nodeFootprintHits.length === 0,
            `Public road junction nodes must clear all building/monument opaque base footprints: ${nodeFootprintHits.join('; ')}`
          );
        }
      });

      // =======================================================================
      // Probe R17: Mobile Portrait Zoom (390x664), 6A Boon Pacing & 7A Royal Ambush
      // =======================================================================
      await runProbe('Probe R17: Mobile Portrait Zoom, 6A Boon Pacing & 7A Royal Ambush', async () => {
        // 1. 6A Pacing caps & saveSchema Lv.15 persistence
        check(MAX_PERK_LEVEL === 15, `MAX_PERK_LEVEL must be 15, got ${MAX_PERK_LEVEL}`);
        check(PERK_DEFS.length === 40, `PERK_DEFS must remain 40 decrees, got ${PERK_DEFS.length}`);
        check(OVERFLOW_GRANT_PERKS.length >= 3, `Expected >= 3 OVERFLOW_GRANT_PERKS, got ${OVERFLOW_GRANT_PERKS.length}`);
        const universalIds = ['mana_spring', 'vanguard_steel', 'iron_bastion', 'battle_haste', 'siege_breaker', 'spell_surge', 'keep_masonry', 'bountiful_tithe'];
        for (const uid of universalIds) {
          const p = PERK_DEFS.find((d) => d.id === uid);
          check(p && p.maxLevel === 15, `Universal boon '${uid}' must have maxLevel 15, got ${p?.maxLevel}`);
        }
        const ambushDef = PERK_DEFS.find((d) => d.id === 'ambush_deployment');
        check(
          ambushDef && ambushDef.maxLevel === 10 && ambushDef.activationThreshold === 10,
          `ambush_deployment must have maxLevel=10 and activationThreshold=10`
        );
        const testSave = createDefaultSave();
        testSave.activeRun = {
          expeditionId: 'elven_greatwood',
          waveNumber: 42,
          startWave: 1,
          keepHp: 900,
          keepMaxHp: 1000,
          ownedPerks: { vanguard_steel: 15, ambush_deployment: 9 },
          harvested: { coins: 100, wood: 50, stone: 40, gems: 2 },
          runScore: 500,
          enemiesKilled: 80,
        };
        const migrated = parseAndMigrateSave(JSON.stringify(testSave));
        check(
          migrated.activeRun?.ownedPerks?.vanguard_steel === 15,
          `saveSchema must preserve Lv.15 ownedPerks, got ${migrated.activeRun?.ownedPerks?.vanguard_steel}`
        );

        // 2. Overflow grants fill remaining slots when all boons are maxed & do not mutate ownedPerks
        const saveMax = createDefaultSave();
        let hudMax = null;
        const engMax = new ExpeditionEngine(
          createMockCanvas(390, 664),
          'elven_greatwood',
          1,
          saveMax,
          { onHudUpdate: (h) => { hudMax = h; }, onWaveCheckpoint: () => {}, onRunComplete: () => {} }
        );
        try {
          check(
            engMax.viewScale >= 0.39,
            `390x664 mobile battle viewScale must be >= 0.39 (larger zoom), got ${engMax.viewScale}`
          );
          check(
            computeMobileUnitVisualScale(1280, 44) === 1.0 &&
              computeMobileUnitVisualScale(560, 56) === 1.0 &&
              computeMobileUnitVisualScale(390, 44) === 1.45 &&
              computeMobileUnitVisualScale(390, 56) === 1.45 &&
              computeMobileUnitVisualScale(390, 66) === 1.38 &&
              computeMobileUnitVisualScale(390, 88) === 1.42 &&
              computeMobileStructureVisualScale(1280) === 1.0 &&
              computeMobileStructureVisualScale(390) === 1.24,
            `computeMobileUnitVisualScale / computeMobileStructureVisualScale mismatch across desktop/mobile tiers`
          );
          for (const worldId of WORLD_ORDER) {
            const bhw = EXPEDITIONS[worldId].layout?.bridgeHalfWidths ?? [];
            check(
              bhw.length === 2 && bhw[0] >= 84 && bhw[1] >= 84,
              `${worldId} bridgeHalfWidths must both be >= 84, got ${JSON.stringify(bhw)}`
            );
          }
          for (const p of ALL_PERK_DEFS) {
            engMax.ownedPerks.set(p.id, p.maxLevel);
          }
          engMax.phase = 'perk_draft';
          engMax.rollPerkChoices(false, false);
          engMax.pushHudSnapshot();
          check(
            engMax.perkChoices.length === 3 &&
              engMax.perkChoices.every((c) => Boolean(c.perk.isRepeatableFallback)),
            `When all 40 boons are maxed, 3 repeatable overflow grants must fill the draft`
          );
          const beforeCoins = engMax.harvested.coins;
          const beforeWood = engMax.harvested.wood;
          const beforeStone = engMax.harvested.stone;
          const beforeGems = engMax.harvested.gems;
          const chosenGrantId = engMax.perkChoices[0].perk.id;
          engMax.pickPerk(chosenGrantId);
          check(
            !engMax.ownedPerks.has(chosenGrantId),
            `Overflow grant '${chosenGrantId}' must not be stored in ownedPerks`
          );
          check(
            engMax.harvested.coins > beforeCoins ||
              engMax.harvested.wood > beforeWood ||
              engMax.harvested.stone > beforeStone ||
              engMax.harvested.gems > beforeGems,
            `Picking overflow grant '${chosenGrantId}' must grant resources`
          );
        } finally {
          engMax.destroy();
        }

        // 3. 7A Royal Ambush threshold (1..9 inactive, 10 active up to y=400, spells still y>=205)
        const saveAmb = createDefaultSave();
        saveAmb.equippedDeck = ['guard', 'crossbow', 'arrow_rain', 'orc_brute', 'goblin_swarm', 'sapper_duo'];
        let hudAmb = null;
        const engAmb = new ExpeditionEngine(
          createMockCanvas(390, 664),
          'elven_greatwood',
          1,
          saveAmb,
          { onHudUpdate: (h) => { hudAmb = h; }, onWaveCheckpoint: () => {}, onRunComplete: () => {} }
        );
        try {
          for (const lv of [1, 5, 9]) {
            engAmb.ownedPerks.set('ambush_deployment', lv);
            engAmb.pushHudSnapshot();
            check(
              hudAmb.ambushUnlocked === false,
              `At Royal Ambush Lv.${lv}/10, ambushUnlocked must be false`
            );
            check(
              engAmb.canDeployCardAt('guard', 240, 500) === false,
              `At Royal Ambush Lv.${lv}/10, deploying guard at y=500 must be rejected`
            );
            check(
              engAmb.canDeployCardAt('guard', 240, 740) === true,
              `At Royal Ambush Lv.${lv}/10, deploying guard at y=740 must succeed`
            );
          }

          engAmb.ownedPerks.set('ambush_deployment', 10);
          engAmb.pushHudSnapshot();
          check(hudAmb.ambushUnlocked === true, `At Royal Ambush Lv.10/10, ambushUnlocked must be true`);
          check(
            engAmb.canDeployCardAt('guard', 240, 430) === true,
            `At Royal Ambush Lv.10/10, deploying guard at y=430 must succeed`
          );
          check(
            engAmb.canDeployCardAt('guard', 240, 320) === false,
            `At Royal Ambush Lv.10/10, deploying guard at y=320 (above DEPLOY_MIN_Y_AMBUSH=400) must be rejected`
          );
          check(
            engAmb.canDeployCardAt('arrow_rain', 240, 260) === true,
            `Spells must remain castable above ambush line at y=260`
          );
        } finally {
          engAmb.destroy();
        }

        // 4. 390x664 Citadel Hub zoom, clamped pan & hit-testing across all 6 buildings + 5 pads
        const save390 = createDefaultSave();
        save390.resources = { coins: 9999, wood: 9999, stone: 9999, gems: 9999 };
        save390.unlockedFactions = ['crownward'];
        const canvas390 = createMockCanvas(390, 664);
        const c390Listeners = new Map();
        const w390Listeners = new Map();
        const prevWAdd = globalThis.window.addEventListener;
        const prevWRem = globalThis.window.removeEventListener;
        canvas390.addEventListener = (ev, fn) => {
          if (!c390Listeners.has(ev)) c390Listeners.set(ev, new Set());
          c390Listeners.get(ev).add(fn);
        };
        canvas390.removeEventListener = (ev, fn) => { c390Listeners.get(ev)?.delete(fn); };
        globalThis.window.addEventListener = (ev, fn) => {
          if (!w390Listeners.has(ev)) w390Listeners.set(ev, new Set());
          w390Listeners.get(ev).add(fn);
        };
        globalThis.window.removeEventListener = (ev, fn) => { w390Listeners.get(ev)?.delete(fn); };

        const hitsB = [];
        const hitsM = [];
        const d390 = new CastleDioramaEngine(canvas390, save390, {
          onSelectBuilding: (id) => hitsB.push(id),
          onSelectFactionMonument: (fid) => hitsM.push(fid),
        });
        try {
          d390.render();
          const z390 = d390.getEffectiveCssZoom();
          check(
            Math.abs(z390 - 390 / 740) < 0.01,
            `At 390x664 dpr=1, getEffectiveCssZoom() expected ${(390 / 740).toFixed(4)}, got ${z390}`
          );
          const toClient = (wx, wy) => ({
            clientX: (wx - d390.camX) * z390 + 390 / 2,
            clientY: (wy - d390.camY) * z390 + 664 / 2,
          });
          const tap = (wx, wy) => {
            const p = toClient(wx, wy);
            for (const fn of c390Listeners.get('pointerdown') ?? []) fn({ clientX: p.clientX, clientY: p.clientY });
            for (const fn of w390Listeners.get('pointerup') ?? []) fn({ clientX: p.clientX, clientY: p.clientY });
          };
          for (const keepLv of [1, 3]) {
            save390.castleLevels.keep = keepLv;
            d390.updateSave(save390);
            d390.render();
            for (const [bid, bdef] of Object.entries(CASTLE_BUILDINGS)) {
              tap(bdef.courtyardPos.x, bdef.courtyardPos.y);
              check(
                hitsB[hitsB.length - 1] === bid,
                `At 390x664 (Keep Lv.${keepLv}) tapping '${bid}' must select '${bid}', got '${hitsB[hitsB.length - 1]}'`
              );
            }
          }
          for (const [fid, wx, wy] of [
            ['crownward', 645, 475],
            ['sylvan', 165, 1245],
            ['solar', 445, 1210],
            ['orcs', 685, 1265],
            ['pyre', 315, 1415],
          ]) {
            tap(wx, wy);
            check(
              hitsM[hitsM.length - 1] === fid,
              `At 390x664 tapping '${fid}' monument/pad must select '${fid}', got '${hitsM[hitsM.length - 1]}'`
            );
          }
          // Vertical drag beyond bounds must stay clamped in [0, maxCamY - minCamY] for worldH=1620
          const visH390 = 664 / z390;
          const expectedMaxPanY = Math.max(0, 1620 - visH390);
          d390.panOffsetY = 9999;
          d390.computeCamera();
          check(
            Math.abs(d390.panOffsetY - expectedMaxPanY) < 0.05,
            `At 390x664 upper vertical pan must clamp to maxPanY=${expectedMaxPanY.toFixed(2)}, got panOffsetY=${d390.panOffsetY}`
          );
          d390.panOffsetY = -500;
          d390.computeCamera();
          check(
            d390.panOffsetY === 0,
            `At 390x664 lower vertical pan must clamp to 0, got panOffsetY=${d390.panOffsetY}`
          );
        } finally {
          d390.destroy();
          globalThis.window.addEventListener = prevWAdd;
          globalThis.window.removeEventListener = prevWRem;
        }
      });

      // =======================================================================
      // Probe R18: Post-W10 Scaling, 4 Biome Enemy Guard Towers, Combat & Siege Plunder
      // =======================================================================
      await runProbe('Probe R18: Post-W10 Scaling, Enemy Guard Towers, Combat & Siege Plunder', async () => {
        // 1. Scaling formulas across worlds & W1, W10, W20, W50, W100 + W1-10 pacing intact
        const mapMults = {
          elven_greatwood: 1.0,
          spartan_sun_gorge: 1.25,
          orc_war_marsh: 1.55,
          wizard_ember_spire: 1.9,
        };
        for (const expId of WORLD_ORDER) {
          const mapMult = mapMults[expId];
          // Verify W1..10 Mode B scaling (exponential ramp begins after W5)
          for (let w = 1; w <= 10; w++) {
            const wv = generateLaneWave(expId, w);
            const expHp = mapMult * (1 + (w - 1) * 0.16 + Math.pow(Math.max(0, w - 5), 1.28) * 0.045);
            const expDmg = mapMult * (1 + (w - 1) * 0.105 + Math.pow(Math.max(0, w - 5), 1.24) * 0.028);
            const expGateHp = Math.round(380 * expHp * (wv.isBoss ? 1.65 : wv.isMiniboss ? 1.25 : 1.0));
            check(
              Math.abs(wv.hpScale - expHp) < 1e-9,
              `${expId} W${w} hpScale expected ${expHp}, got ${wv.hpScale}`
            );
            check(
              Math.abs(wv.dmgScale - expDmg) < 1e-9,
              `${expId} W${w} dmgScale expected ${expDmg}, got ${wv.dmgScale}`
            );
            check(
              wv.gateHp === expGateHp,
              `${expId} W${w} gateHp expected ${expGateHp}, got ${wv.gateHp}`
            );
            if (w < 10) {
              check(wv.heavyArmorPct === 0, `${expId} W${w} heavyArmorPct expected 0, got ${wv.heavyArmorPct}`);
              check(wv.towerLanes.length === 0, `${expId} W${w} towerLanes expected [], got ${JSON.stringify(wv.towerLanes)}`);
            }
          }

          for (const w of [1, 5, 10, 20, 50, 100]) {
            const wv = generateLaneWave(expId, w);
            const expHp = mapMult * (1 + (w - 1) * 0.16 + Math.pow(Math.max(0, w - 5), 1.28) * 0.045);
            const expDmg = mapMult * (1 + (w - 1) * 0.105 + Math.pow(Math.max(0, w - 5), 1.24) * 0.028);
            const expGateHp = Math.round(380 * expHp * (wv.isBoss ? 1.65 : wv.isMiniboss ? 1.25 : 1.0));
            const expSpd = Math.min(1.30, 1 + Math.max(0, w - 1) * 0.005);
            const expArmor = w < 10 ? 0 : Math.min(0.25, 0.05 + Math.floor((w - 10) / 10) * 0.04);
            check(Math.abs(wv.hpScale - expHp) < 1e-9, `${expId} W${w} hpScale formula mismatch`);
            check(Math.abs(wv.dmgScale - expDmg) < 1e-9, `${expId} W${w} dmgScale formula mismatch`);
            check(wv.gateHp === expGateHp, `${expId} W${w} gateHp formula mismatch (expected ${expGateHp}, got ${wv.gateHp})`);
            check(Math.abs(wv.speedScale - expSpd) < 1e-9, `${expId} W${w} speedScale expected ${expSpd}, got ${wv.speedScale}`);
            check(Math.abs(wv.heavyArmorPct - expArmor) < 1e-9, `${expId} W${w} heavyArmorPct expected ${expArmor}, got ${wv.heavyArmorPct}`);
            if (w < 10) {
              check(wv.towerLanes.length === 0, `${expId} W${w} towerLanes must be empty`);
            } else if (w === 10) {
              check(wv.towerLanes.length === 1 && (wv.towerLanes[0] === 0 || wv.towerLanes[0] === 1), `${expId} W10 towerLanes expected 1 mainLane, got ${JSON.stringify(wv.towerLanes)}`);
            } else {
              check(JSON.stringify(wv.towerLanes) === JSON.stringify([0, 1]), `${expId} W${w} towerLanes expected [0,1], got ${JSON.stringify(wv.towerLanes)}`);
            }
          }
        }

        // Verify live spawnEnemyUnit applies speedScale and heavyArmorPct (orc/boss only)
        const saveScale = createDefaultSave();
        const { engine: engScale } = createHeadlessEngine(ExpeditionEngine, saveScale, 'elven_greatwood', 20);
        try {
          engScale.units = [];
          engScale.spawnEnemyUnit(0, 'goblin');
          engScale.spawnEnemyUnit(0, 'archer');
          engScale.spawnEnemyUnit(0, 'orc');
          engScale.spawnEnemyUnit(0, 'boss');
          const gob = engScale.units.find((u) => u.unitKind === 'goblin');
          const arc = engScale.units.find((u) => u.unitKind === 'archer');
          const orc = engScale.units.find((u) => u.unitKind === 'orc');
          const boss = engScale.units.find((u) => u.unitKind === 'boss');
          check(gob && gob.armorPct === 0, `W20 goblin armorPct must be 0, got ${gob?.armorPct}`);
          check(arc && arc.armorPct === 0, `W20 archer armorPct must be 0, got ${arc?.armorPct}`);
          check(orc && Math.abs(orc.armorPct - 0.09) < 1e-6, `W20 orc armorPct must be 0.09, got ${orc?.armorPct}`);
          check(boss && Math.abs(boss.armorPct - 0.09) < 1e-6, `W20 boss armorPct must be 0.09, got ${boss?.armorPct}`);
          check(
            gob && Math.abs(gob.speed - ENEMY_DEFS.goblin.speed * 0.82 * engScale.currentWave.speedScale * 1.08) < 0.01,
            `W20 Elven Greatwood goblin speed must scale by speedScale=${engScale.currentWave.speedScale} * Nimble Stride 1.08, got ${gob?.speed}`
          );
        } finally {
          engScale.destroy();
        }

        // 2. getCheckpointBaselineSummary consistency with grantCheckpointBaselinePerks
        for (let w = 1; w <= 9; w++) {
          check(
            getCheckpointBaselineSummary(w) === null,
            `getCheckpointBaselineSummary(${w}) must be null`
          );
        }
        for (const w of [10, 20, 50, 90]) {
          const sum = getCheckpointBaselineSummary(w);
          const saveCp = createDefaultSave();
          const engCp = new ExpeditionEngine(
            createMockCanvas(1280, 900),
            'elven_greatwood',
            w,
            saveCp,
            { onHudUpdate: () => {}, onWaveCheckpoint: () => {}, onRunComplete: () => {} }
          );
          try {
            check(Boolean(sum), `getCheckpointBaselineSummary(${w}) must be non-null`);
            check(
              engCp.ownedPerks.get('vanguard_steel') === sum.dmgHpLv &&
                engCp.ownedPerks.get('iron_bastion') === sum.dmgHpLv &&
                engCp.ownedPerks.get('mana_spring') === sum.manaKeepLv &&
                engCp.ownedPerks.get('keep_masonry') === sum.manaKeepLv,
              `W${w} grantCheckpointBaselinePerks mismatch with getCheckpointBaselineSummary: summary=${JSON.stringify(sum)}, perks=${JSON.stringify(Object.fromEntries(engCp.ownedPerks))}`
            );
            check(
              sum.label === `Lv.${sum.dmgHpLv} DMG/HP · Lv.${sum.manaKeepLv} Mana/Keep + 1 Boss Draft`,
              `W${w} summary.label mismatch: "${sum.label}"`
            );
          } finally {
            engCp.destroy();
          }
        }

        // 3. Validate all 4 enemy_tower_*.webp sprites (256x256, valid alpha, 0 magenta leaks)
        const towerSpriteKeys = ['enemy_tower_sylvan', 'enemy_tower_solar', 'enemy_tower_orcs', 'enemy_tower_pyre'];
        for (const sk of towerSpriteKeys) {
          check(SPRITE_KEYS.includes(sk), `SPRITE_KEYS missing ${sk}`);
          const sp = path.join(ROOT_DIR, 'public/sprites', `${sk}.webp`);
          const st = await fs.stat(sp).catch(() => null);
          if (!check(Boolean(st && st.size > 0), `Missing or empty sprite ${sk}.webp`)) continue;
          const { data, info } = await sharp(sp).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          check(info.width === 256 && info.height === 256, `${sk}.webp expected 256x256, got ${info.width}x${info.height}`);
          let opaque = 0;
          let transparent = 0;
          let magenta = 0;
          for (let i = 0; i < info.width * info.height; i++) {
            const idx = i * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];
            if (a > 20) opaque++;
            if (a < 10) transparent++;
            if (a > 10 && r > 100 && b > 100 && g < Math.min(r, b) - 35) magenta++;
          }
          check(opaque >= 500 && transparent >= 500, `${sk}.webp invalid alpha (opaque=${opaque}, transparent=${transparent})`);
          check(magenta === 0, `${sk}.webp leaked ${magenta} magenta pixels`);
        }

        // 4. W10 (1 tower) & W20 (2 towers) spawning + distinct projectile combat across all 4 worlds
        for (const expId of WORLD_ORDER) {
          const tDef = ENEMY_TOWER_DEFS[expId];
          check(towerSpriteKeys.includes(tDef.spriteKey), `ENEMY_TOWER_DEFS.${expId} spriteKey invalid: ${tDef.spriteKey}`);

          const { engine: e10, getHud: h10 } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), expId, 10);
          try {
            const wave10 = generateLaneWave(expId, 10);
            check(e10.enemyTowers.length === 1, `${expId} W10 expected 1 enemyTower, got ${e10.enemyTowers.length}`);
            const tw = e10.enemyTowers[0];
            check(
              tw && tw.lane === wave10.towerLanes[0] && tw.y === 355 && tw.x === e10.getLaneX(tw.lane, 355),
              `${expId} W10 tower coords/lane mismatch`
            );
            const hud10 = h10();
            check(
              hud10.waveScaling.towerCount === 1 &&
                hud10.waveScaling.activeTowerCount === 1 &&
                hud10.waveScaling.towerName === tDef.name &&
                hud10.waveScaling.towerTrait === tDef.traitSummary,
              `${expId} W10 HUD waveScaling mismatch: ${JSON.stringify(hud10.waveScaling)}`
            );
          } finally {
            e10.destroy();
          }

          const { engine: e20, getHud: h20 } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), expId, 20);
          try {
            e20.ownedPerks.clear();
            check(e20.enemyTowers.length === 2, `${expId} W20 expected 2 enemyTowers, got ${e20.enemyTowers.length}`);
            check(
              e20.enemyTowers[0].lane === 0 && e20.enemyTowers[1].lane === 1,
              `${expId} W20 tower lanes expected [0, 1]`
            );
            const hud20 = h20();
            check(
              hud20.waveScaling.towerCount === 2 && hud20.waveScaling.activeTowerCount === 2,
              `${expId} W20 HUD waveScaling tower counts expected 2/2, got ${hud20.waveScaling.activeTowerCount}/${hud20.waveScaling.towerCount}`
            );

            // Isolate tower 0 combat test (keep 1 stunned enemy far away so wave doesn't clear)
            e20.pendingSpawns = [];
            e20.units = [];
            e20.spawnEnemyUnit(1, 'orc');
            const anchorFoe = e20.units[0];
            anchorFoe.x = e20.getLaneX(1, 180);
            anchorFoe.y = 180;
            anchorFoe.hp = 99999;
            anchorFoe.maxHp = 99999;
            anchorFoe.stunTimer = 999;

            const t0 = e20.enemyTowers[0];
            e20.enemyTowers[1].hp = 0; // silence lane 1 tower
            const guardStats = getCardStatsAtLevel('guard', 1);
            e20.spawnPlayerCardUnits('guard', 0, t0.x, t0.y + 115, { ...guardStats, spawnCount: 1 }, true);
            const u1 = e20.units.find((u) => u.team === 'player');
            u1.x = t0.x;
            u1.y = t0.y + 115;
            u1.hp = 5000;
            u1.maxHp = 5000;
            u1.shieldHp = 0;
            u1.armorPct = 0;
            u1.firstHitShield = false;
            u1.stunTimer = 999; // hold position

            let u2 = null;
            if (expId === 'spartan_sun_gorge') {
              e20.spawnPlayerCardUnits('guard', 0, t0.x, t0.y + 170, { ...guardStats, spawnCount: 1 }, true);
              u2 = e20.units.filter((u) => u.team === 'player')[1];
              u2.x = t0.x;
              u2.y = t0.y + 170;
              u2.hp = 5000;
              u2.maxHp = 5000;
              u2.shieldHp = 0;
              u2.armorPct = 0;
              u2.firstHitShield = false;
              u2.stunTimer = 999;
            } else if (expId === 'orc_war_marsh') {
              e20.spawnPlayerCardUnits('guard', 0, t0.x + 28, t0.y + 125, { ...guardStats, spawnCount: 1 }, true);
              u2 = e20.units.filter((u) => u.team === 'player')[1];
              u2.x = t0.x + 28;
              u2.y = t0.y + 125;
              u2.hp = 5000;
              u2.maxHp = 5000;
              u2.shieldHp = 0;
              u2.armorPct = 0;
              u2.firstHitShield = false;
              u2.stunTimer = 999;
            }

            t0.attackCd = 0;
            e20.updateEnemyTowers(0.05);
            const enemyProjs = e20.projectiles.filter((p) => p.team === 'enemy');
            check(
              enemyProjs.length === 1 && enemyProjs[0].style === tDef.style,
              `${expId} tower must fire '${tDef.style}' projectile, got ${enemyProjs[0]?.style}`
            );
            if (expId === 'elven_greatwood') {
              check(
                t0.attackCd < 0.95 && Math.abs(t0.attackCd - t0.attackCooldown) < 0.001,
                `${expId} rapid arrow cooldown expected < 0.95s, got ${t0.attackCd}`
              );
            }

            // Advance until projectile hits
            stepSim(e20, 0.45, 0.05);
            const u1Dmg = Math.round(5000 - u1.hp);
            check(
              u1Dmg >= t0.damage - 2 && u1Dmg <= t0.damage + 20,
              `${expId} primary target expected ~${t0.damage} dmg, took ${u1Dmg}`
            );

            if (expId === 'spartan_sun_gorge') {
              const expectedPierce = Math.round(t0.damage * 0.55);
              const u2Dmg = Math.round(5000 - u2.hp);
              check(
                Math.abs(u2Dmg - expectedPierce) <= 2,
                `Solar Obelisk piercing 2nd hit expected ~${expectedPierce} (55% of ${t0.damage}), got ${u2Dmg}`
              );
            } else if (expId === 'orc_war_marsh') {
              const expectedSplash = Math.round(t0.damage * 0.65);
              const u2Dmg = Math.round(5000 - u2.hp);
              check(
                Math.abs(u2Dmg - expectedSplash) <= 2,
                `Scrap Lobber boulder splash expected ~${expectedSplash} (65% of ${t0.damage}), got ${u2Dmg}`
              );
            } else if (expId === 'wizard_ember_spire') {
              const expectedBurnDps = Math.round(t0.damage * 0.20);
              check(
                u1.burnTimer >= 1.5 && u1.burnDps === expectedBurnDps,
                `Ember Rune Spire burn expected timer>=1.5s & burnDps=${expectedBurnDps}, got timer=${u1.burnTimer}, dps=${u1.burnDps}`
              );
              const hpBeforeBurn = u1.hp;
              t0.attackCd = 99;
              stepSim(e20, 1.0, 0.05);
              const burnLoss = hpBeforeBurn - u1.hp;
              check(
                burnLoss >= expectedBurnDps * 0.85,
                `Ember burn DoT over 1s expected ~${expectedBurnDps} dmg, got ${burnLoss.toFixed(1)}`
              );
            }
          } finally {
            e20.destroy();
          }
        }

        // 5. Lane blocking (targetGateOnly + normal units), footprint separation & deployment block
        const saveBlock = createDefaultSave();
        saveBlock.equippedDeck = ['guard', 'sapper_duo', 'spartan_ballista', 'arrow_rain', 'crossbow', 'goblin_swarm'];
        const { engine: engBlk } = createHeadlessEngine(ExpeditionEngine, saveBlock, 'elven_greatwood', 20);
        try {
          engBlk.ownedPerks.clear();
          engBlk.ownedPerks.set('ambush_deployment', 10);
          engBlk.pendingSpawns = [];
          engBlk.units = [];
          engBlk.spawnEnemyUnit(1, 'orc');
          engBlk.units[0].hp = 99999;
          engBlk.units[0].maxHp = 99999;
          engBlk.units[0].stunTimer = 999;
          engBlk.units[0].y = 180;

          const l0Tower = engBlk.enemyTowers.find((t) => t.lane === 0);
          const initTowerHp = l0Tower.hp;
          const initGateHp = engBlk.gateHp;

          // Deployment block on living tower footprint, allowed clear of tower
          check(
            engBlk.canDeployCardAt('guard', l0Tower.x, l0Tower.y) === false,
            'canDeployCardAt must reject deploying a unit directly on a living enemy tower'
          );
          check(
            engBlk.canDeployCardAt('guard', l0Tower.x, l0Tower.y + 45) === true,
            'canDeployCardAt with Royal Ambush must allow deploying clear of tower footprint'
          );

          // Mass separation pushes unit outside tower footprint
          engBlk.spawnPlayerCardUnits('guard', 0, l0Tower.x + 4, l0Tower.y + 6, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
          const overlapUnit = engBlk.units.find((u) => u.team === 'player');
          overlapUnit.x = l0Tower.x + 4;
          overlapUnit.y = l0Tower.y + 6;
          const dBeforeSep = Math.hypot(overlapUnit.x - l0Tower.x, overlapUnit.y - l0Tower.y);
          engBlk.resolveMassSeparation(0.1);
          const dAfterSep = Math.hypot(overlapUnit.x - l0Tower.x, overlapUnit.y - l0Tower.y);
          check(
            dAfterSep > dBeforeSep,
            `resolveMassSeparation must push unit outward from tower (${dBeforeSep.toFixed(1)} -> ${dAfterSep.toFixed(1)})`
          );

          // targetGateOnly units (sapper_duo & spartan_ballista) + normal guard must attack lane 0 tower before gate
          engBlk.units = engBlk.units.filter((u) => u.team === 'enemy');
          engBlk.spawnPlayerCardUnits('spartan_ballista', 0, l0Tower.x, l0Tower.y + 135, getCardStatsAtLevel('spartan_ballista', 1), true);
          engBlk.spawnPlayerCardUnits('sapper_duo', 0, l0Tower.x, l0Tower.y + 95, { ...getCardStatsAtLevel('sapper_duo', 1), spawnCount: 1 }, true);
          stepSim(engBlk, 2.2, 0.05);
          check(
            l0Tower.hp < initTowerHp,
            `targetGateOnly units (spartan_ballista/sapper_duo) must damage living lane tower (${initTowerHp} -> ${l0Tower.hp})`
          );
          check(
            engBlk.gateHp === initGateHp,
            `Enemy Gate must stay untouched (${engBlk.gateHp}/${initGateHp}) while lane tower blocks units`
          );
        } finally {
          engBlk.destroy();
        }

        // 6. Time Warp freeze pauses enemy towers
        const { engine: engTw } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'elven_greatwood', 20);
        try {
          engTw.pendingSpawns = [];
          engTw.units = [];
          engTw.projectiles = [];
          engTw.spawnEnemyUnit(1, 'orc');
          engTw.units[0].hp = 99999;
          engTw.units[0].stunTimer = 999;
          const tw0 = engTw.enemyTowers[0];
          engTw.spawnPlayerCardUnits('guard', 0, tw0.x, tw0.y + 110, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
          const targetGuard = engTw.units.find((u) => u.team === 'player');
          targetGuard.hp = 5000;
          targetGuard.maxHp = 5000;
          targetGuard.stunTimer = 999;
          tw0.attackCd = 0;

          engTw.timeWarpTimer = 3.0;
          stepSim(engTw, 0.5, 0.05);
          check(
            engTw.projectiles.filter((p) => p.team === 'enemy').length === 0 && targetGuard.hp === 5000,
            `Time Warp (timeWarpTimer > 0) must pause enemy tower firing (projs=${engTw.projectiles.length}, hp=${targetGuard.hp})`
          );

          engTw.timeWarpTimer = 0;
          stepSim(engTw, 0.1, 0.05);
          check(
            engTw.projectiles.filter((p) => p.team === 'enemy').length >= 1,
            'Enemy tower must resume firing once Time Warp ends'
          );
        } finally {
          engTw.destroy();
        }

        // 7. Spells hit living towers in radius for ~85% damage
        const { engine: engSp } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'spartan_sun_gorge', 20);
        try {
          engSp.ownedPerks.clear();
          const spTower = engSp.enemyTowers[0];
          const hpBeforeSpell = spTower.hp;
          const arrowStats = getCardStatsAtLevel('arrow_rain', 1);
          const expectedSpellTowerDmg = Math.round(arrowStats.damage * 0.85);
          engSp.castSpellCard('arrow_rain', spTower.x, spTower.y, arrowStats);
          check(
            spTower.hp === hpBeforeSpell - expectedSpellTowerDmg,
            `Spell on living tower expected ${expectedSpellTowerDmg} dmg (85% of ${arrowStats.damage}), got ${hpBeforeSpell - spTower.hp}`
          );
        } finally {
          engSp.destroy();
        }

        // 8. Tower Siege Plunder (+2 Mana capped at maxMana + 1 resource, no double-plunder on simultaneous lethal hits)
        const { engine: engPl } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'orc_war_marsh', 20);
        try {
          engPl.ownedPerks.clear();
          engPl.pendingSpawns = [];
          engPl.units = [];
          const tA = engPl.enemyTowers[0];
          const tB = engPl.enemyTowers[1];
          tA.hp = 50;
          engPl.mana = 4.0;
          const harvBefore = { ...engPl.harvested };

          // Simultaneous same-frame lethal hits on Tower A
          engPl.damageEnemyTower(tA, 60);
          engPl.damageEnemyTower(tA, 60);

          check(tA.hp === 0, 'Tower A hp must be 0 after lethal hit');
          check(
            Math.abs(engPl.mana - 6.0) < 1e-6,
            `Destroying 1 tower with simultaneous lethal hits must grant +2 Mana once (4 -> 6), got ${engPl.mana}`
          );
          const deltaA = {
            coins: engPl.harvested.coins - harvBefore.coins,
            wood: engPl.harvested.wood - harvBefore.wood,
            stone: engPl.harvested.stone - harvBefore.stone,
            gems: engPl.harvested.gems - harvBefore.gems,
          };
          const changedKeysA = Object.entries(deltaA).filter(([, v]) => v > 0);
          check(
            changedKeysA.length === 1 && changedKeysA[0][1] > 0,
            `Tower Siege Plunder must award exactly 1 Castle resource once (no double plunder), got delta=${JSON.stringify(deltaA)}`
          );

          // Cap mana at maxMana on 2nd tower destroy, then clear wave & verify lastWaveHarvest includes plunder
          engPl.mana = engPl.maxMana - 0.5;
          tB.hp = 20;
          engPl.damageEnemyTower(tB, 40);
          check(
            engPl.mana === engPl.maxMana,
            `Tower destroy mana grant must cap at maxMana (${engPl.maxMana}), got ${engPl.mana}`
          );
          const plunderSum = { ...engPl.currentWavePlunder };
          stepSim(engPl, 0.1, 0.05); // clears wave because pendingSpawns=[] and units=[]
          check(engPl.phase === 'wave_clear', `Expected wave_clear, got ${engPl.phase}`);
          const [resKeyA, resAmtA] = changedKeysA[0];
          const baseWaveLootA = engPl.currentWave.waveReward[resKeyA];
          check(
            engPl.lastWaveHarvest &&
              engPl.lastWaveHarvest.resources[resKeyA] >= baseWaveLootA + resAmtA &&
              plunderSum[resKeyA] >= resAmtA,
            `lastWaveHarvest must include Tower Siege Plunder (${resKeyA}: base=${baseWaveLootA} + plunder=${plunderSum[resKeyA]} <= ${engPl.lastWaveHarvest?.resources?.[resKeyA]})`
          );
        } finally {
          engPl.destroy();
        }

        // 9. Gate Siege Plunder (+25% multiplier + guaranteed resource drop + guaranteed +1 Gem on Boss/Miniboss gates)
        for (const [waveNum, label] of [
          [5, 'Miniboss'],
          [10, 'Boss'],
        ]) {
          const { engine: engGp } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'elven_greatwood', waveNum);
          try {
            engGp.ownedPerks.clear();
            // For W10 Boss wave, remove queued/alive boss so gate is vulnerable when broken
            engGp.pendingSpawns = engGp.pendingSpawns.filter((ps) => ps.enemyType !== 'boss');
            engGp.units = engGp.units.filter((u) => !u.isBoss);
            const harvBefore = { ...engGp.harvested };
            const baseGateWaveLoot = {
              coins: Math.round(engGp.currentWave.waveReward.coins * 1.25),
              wood: Math.round(engGp.currentWave.waveReward.wood * 1.25),
              stone: Math.round(engGp.currentWave.waveReward.stone * 1.25),
              gems: Math.round(engGp.currentWave.waveReward.gems * 1.25),
            };
            engGp.gateHp = 0;
            stepSim(engGp, 0.1, 0.05);
            check(engGp.phase === 'wave_clear', `W${waveNum} (${label}) gate break expected wave_clear, got ${engGp.phase}`);
            check(engGp.lastWaveHarvest?.gateBreaker === true, `W${waveNum} lastWaveHarvest.gateBreaker must be true`);

            const lwh = engGp.lastWaveHarvest.resources;
            const extraWood = lwh.wood - baseGateWaveLoot.wood;
            const extraStone = lwh.stone - baseGateWaveLoot.stone;
            const extraCoins = lwh.coins - baseGateWaveLoot.coins;
            const extraGems = lwh.gems - baseGateWaveLoot.gems;
            check(
              extraWood > 0 || extraStone > 0 || extraCoins > 0,
              `W${waveNum} (${label}) Gate Siege Plunder must grant a guaranteed resource drop beyond +25% waveLoot (extras: coins=${extraCoins}, wood=${extraWood}, stone=${extraStone})`
            );
            check(
              extraGems >= 1,
              `W${waveNum} (${label}) Gate Siege Plunder must grant guaranteed +1 Gem beyond waveLoot (${lwh.gems} vs base ${baseGateWaveLoot.gems})`
            );
            const chestGems = engGp.bossChest?.resources?.gems ?? 0;
            check(
              engGp.harvested.gems - harvBefore.gems === lwh.gems + chestGems,
              `W${waveNum} harvested.gems delta must equal lastWaveHarvest.gems + bossChest.gems`
            );
          } finally {
            engGp.destroy();
          }
        }
      });

      // =======================================================================
      // Probe R19: SFX Pass Routing, Variety & Jingle Coverage
      // =======================================================================
      await runProbe('Probe R19: SFX Pass Routing, Variety & Jingle Coverage', async () => {
        // 1. Catalog parity (51 bundled WAVs incl. sheep_baa, chicken_cluck, villager_poke)
        const bundledKeys = Object.keys(BUNDLED_SFX_FILES);
        const catalogSfx = soundEngine.getAudioDebugCatalog().filter((e) => e.kind === 'sfx');
        check(bundledKeys.length === 51, `Expected 51 BUNDLED_SFX_FILES keys, got ${bundledKeys.length}`);
        check(catalogSfx.length === 51, `Expected 51 SFX catalog entries, got ${catalogSfx.length}`);
        for (const newKey of ['card_place', 'scroll_open', 'ko_goblin', 'ko_brute', 'sheep_baa', 'chicken_cluck', 'villager_poke']) {
          check(
            newKey in BUNDLED_SFX_FILES,
            `Missing foley/critter key '${newKey}' in BUNDLED_SFX_FILES`
          );
        }

        // 2. Smoke-test every new public SoundEngine method in headless Node mode (must never throw)
        const smokeCalls = [
          ['playUiTap', () => soundEngine.playUiTap('tab')],
          ['playCardPickup', () => soundEngine.playCardPickup()],
          ['playCardCancel', () => soundEngine.playCardCancel()],
          ['playDeny', () => soundEngine.playDeny()],
          ['playManaFull', () => soundEngine.playManaFull()],
          ['playBoonDraftOpen', () => soundEngine.playBoonDraftOpen(true, false)],
          ['playBoonPick common', () => soundEngine.playBoonPick('common')],
          ['playBoonPick rare', () => soundEngine.playBoonPick('rare')],
          ['playBoonPick heroic', () => soundEngine.playBoonPick('heroic')],
          ['playBoonPick ambush', () => soundEngine.playBoonPick('heroic', { unlockedAmbush: true })],
          ['playBoonPick overflow', () => soundEngine.playBoonPick('common', { isOverflowGrant: true })],
          ['playBuildingUpgrade', () => soundEngine.playBuildingUpgrade(5, 5)],
          ['playCardUnlock', () => soundEngine.playCardUnlock()],
          ['playCardUpgrade', () => soundEngine.playCardUpgrade(3)],
          ['playArmoryEquip weapon', () => soundEngine.playArmoryEquip('weapon')],
          ['playArmoryEquip blessing', () => soundEngine.playArmoryEquip('blessing')],
          ['playArmoryEquip commander', () => soundEngine.playArmoryEquip('commander', 'pyre')],
          ['playArmoryEquip monarch', () => soundEngine.playArmoryEquip('monarch')],
          ['playPlunderDrop', () => soundEngine.playPlunderDrop(true)],
          ['playUnitSummon', () => soundEngine.playUnitSummon('crownward', 'tank')],
          ['playBuildingSummon', () => soundEngine.playBuildingSummon('sylvan')],
          ['playSpawnerTick', () => soundEngine.playSpawnerTick('orcs')],
          ['playSpellCast', () => soundEngine.playSpellCast('frost_nova')],
          ['playUnitAttack', () => soundEngine.playUnitAttack('fire', true)],
          ['playCombatHit stone', () => soundEngine.playCombatHit('blunt', 'stone', { heavy: true })],
          ['playIgnite', () => soundEngine.playIgnite()],
          ['playShatter', () => soundEngine.playShatter()],
          ['playTowerDestroy', () => soundEngine.playTowerDestroy(true)],
          ['playOvertimeTick', () => soundEngine.playOvertimeTick(2)],
          ['playEnemyDeath goblin', () => soundEngine.playEnemyDeath(false, 'goblin')],
          ['playEnemyDeath orc', () => soundEngine.playEnemyDeath(false, 'orc')],
          ['playEnemyDeath boss', () => soundEngine.playEnemyDeath(true, 'boss')],
          ['previewSfxSample', () => soundEngine.previewSfxSample('ui_click')],
        ];
        soundEngine.setMusicMuted(true);
        check(soundEngine.isMusicMuted() === true, 'setMusicMuted(true) must set isMusicMuted() true');
        soundEngine.unlock();
        soundEngine.setUserMuted(false);
        check(
          soundEngine.isMusicMuted() === true,
          'musicMuted must stay true after unlock() and setUserMuted(false)'
        );
        soundEngine.setMusicMuted(false);
        check(soundEngine.isMusicMuted() === false, 'setMusicMuted(false) must restore musicMuted to false');
        check(typeof soundEngine.dispose === 'function', 'soundEngine.dispose() must be defined for HMR cleanup');
        for (const [label, fn] of smokeCalls) {
          let threw = null;
          try {
            fn();
          } catch (err) {
            threw = err;
          }
          check(threw === null, `soundEngine.${label} threw headlessly: ${threw}`);
        }

        // 3. Pure routing functions: summon archetypes & weapon/damage profiles
        check(getCardSummonArchetype('guard') === 'tank', 'guard -> tank');
        check(getCardSummonArchetype('goblin_swarm') === 'swarm', 'goblin_swarm -> swarm');
        check(getCardSummonArchetype('royal_cleric') === 'healer', 'royal_cleric -> healer');
        check(getCardSummonArchetype('sun_knight') === 'cavalry', 'sun_knight -> cavalry');
        check(getCardSummonArchetype('wiz_pyro') === 'arcane', 'wiz_pyro -> arcane');
        check(getCardSummonArchetype('sapper_duo') === 'siege', 'sapper_duo -> siege');

        const mkUnit = (overrides) => ({
          team: 'player',
          unitKind: 'guard',
          isRanged: false,
          isHealer: false,
          isSapper: false,
          isBoss: false,
          faction: 'crownward',
          ...overrides,
        });
        const fireAtk = getUnitAttackSound(mkUnit({ cardId: 'wiz_pyro', faction: 'pyre', isRanged: true }));
        check(fireAtk.attack === 'fire' && fireAtk.damage === 'fire', `wiz_pyro expected fire/fire, got ${JSON.stringify(fireAtk)}`);
        const prismAtk = getUnitAttackSound(mkUnit({ cardId: 'wiz_prism', faction: 'pyre', isRanged: true }));
        check(prismAtk.attack === 'arcane' && prismAtk.damage === 'arcane', `wiz_prism expected arcane/arcane, got ${JSON.stringify(prismAtk)}`);
        const xbowAtk = getUnitAttackSound(mkUnit({ cardId: 'crossbow', faction: 'orcs', isRanged: true }));
        check(xbowAtk.attack === 'crossbow' && xbowAtk.damage === 'pierce', `crossbow expected crossbow/pierce, got ${JSON.stringify(xbowAtk)}`);
        const ballistaAtk = getUnitAttackSound(mkUnit({ cardId: 'spartan_ballista', faction: 'solar', isRanged: true }));
        check(ballistaAtk.attack === 'crossbow' && ballistaAtk.damage === 'pierce', `spartan_ballista expected crossbow/pierce, got ${JSON.stringify(ballistaAtk)}`);
        const elfAtk = getUnitAttackSound(mkUnit({ cardId: 'elf_archer', faction: 'sylvan', isRanged: true }));
        check(elfAtk.attack === 'bow' && elfAtk.damage === 'pierce', `elf_archer expected bow/pierce, got ${JSON.stringify(elfAtk)}`);
        const bruteAtk = getUnitAttackSound(mkUnit({ cardId: 'orc_brute', faction: 'orcs' }));
        check(bruteAtk.attack === 'blunt' && bruteAtk.damage === 'blunt', `orc_brute expected blunt/blunt, got ${JSON.stringify(bruteAtk)}`);
        const guardAtk = getUnitAttackSound(mkUnit({ cardId: 'guard', faction: 'crownward' }));
        check(guardAtk.attack === 'sword' && guardAtk.damage === 'slash', `guard expected sword/slash, got ${JSON.stringify(guardAtk)}`);

        // 4. Spy on soundEngine during headless ExpeditionEngine runs
        const spellCasts = [];
        const cardDeploys = [];
        const unitSummons = [];
        const combatHits = [];
        const boonPicks = [];
        const savedMethods = {
          playSpellCast: soundEngine.playSpellCast,
          playCardDeploy: soundEngine.playCardDeploy,
          playUnitSummon: soundEngine.playUnitSummon,
          playCombatHit: soundEngine.playCombatHit,
          playBoonPick: soundEngine.playBoonPick,
        };
        soundEngine.playSpellCast = (cardId) => spellCasts.push(cardId);
        soundEngine.playCardDeploy = (faction, kind) => cardDeploys.push([faction, kind]);
        soundEngine.playUnitSummon = (faction, archetype) => unitSummons.push([faction, archetype]);
        soundEngine.playCombatHit = (dmg, mat, opts) => combatHits.push({ dmg, mat, opts });
        soundEngine.playBoonPick = (rarity, opts) => boonPicks.push({ rarity, opts });

        const { engine: engSfx } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'elven_greatwood', 10);
        try {
          // 4a. Spells fire playSpellCast ONLY (zero double-deploy)
          engSfx.mana = 10;
          engSfx.hand = ['frost_nova', 'wiz_fireball', 'arrow_rain', 'guard'];
          check(engSfx.tryDeployCardAt(0, 420, 420) === true, 'frost_nova deploy failed');
          engSfx.mana = 10;
          engSfx.hand[0] = 'wiz_fireball';
          check(engSfx.tryDeployCardAt(0, 420, 420) === true, 'wiz_fireball deploy failed');
          engSfx.mana = 10;
          engSfx.hand[0] = 'arrow_rain';
          check(engSfx.tryDeployCardAt(0, 420, 420) === true, 'arrow_rain deploy failed');
          check(
            spellCasts.includes('frost_nova') &&
              spellCasts.includes('wiz_fireball') &&
              spellCasts.includes('arrow_rain'),
            `Expected all 3 spells in spellCasts, got ${JSON.stringify(spellCasts)}`
          );
          check(
            cardDeploys.filter(([, k]) => k === 'spell').length === 0,
            `Spell deploy must NOT double-fire playCardDeploy(..., 'spell'), got ${JSON.stringify(cardDeploys)}`
          );

          // 4b. Unit deploys use archetype layering
          engSfx.mana = 10;
          engSfx.hand = ['guard', 'goblin_swarm', 'royal_cleric', 'sun_knight'];
          engSfx.tryDeployCardAt(0, 260, 820);
          engSfx.mana = 10;
          engSfx.tryDeployCardAt(1, 260, 860);
          engSfx.mana = 10;
          engSfx.tryDeployCardAt(2, 560, 820);
          engSfx.mana = 10;
          engSfx.tryDeployCardAt(3, 560, 860);
          const archetypes = unitSummons.map(([, a]) => a);
          check(
            archetypes.includes('tank') &&
              archetypes.includes('swarm') &&
              archetypes.includes('healer') &&
              archetypes.includes('cavalry'),
            `Expected distinct summon archetypes tank/swarm/healer/cavalry, got ${JSON.stringify(archetypes)}`
          );

          // 4c. Material hits: stone (tower/keep/gate), immune (boss gate), shield (firstHitShield), armor (heavy armor)
          combatHits.length = 0;
          engSfx.damageKeep(25, 'blunt');
          check(
            combatHits.some((h) => h.mat === 'stone' && h.opts?.isAllyTarget === true),
            `damageKeep must play stone hit with isAllyTarget=true, got ${JSON.stringify(combatHits)}`
          );
          combatHits.length = 0;
          if (engSfx.enemyTowers.length > 0) {
            engSfx.damageEnemyTower(engSfx.enemyTowers[0], 20, 'pierce');
            check(
              combatHits.some((h) => h.mat === 'stone' && h.dmg === 'pierce'),
              `damageEnemyTower must play stone hit, got ${JSON.stringify(combatHits)}`
            );
          }
          combatHits.length = 0;
          // Boss wave W10 has queued boss so Gate is immune
          engSfx.elapsed = 10;
          engSfx.gateImmuneAlertAt = -10;
          engSfx.damageGate(30, 'slash');
          check(
            combatHits.some((h) => h.mat === 'immune'),
            `Boss-immune Gate must play immune deflect, got ${JSON.stringify(combatHits)}`
          );
          combatHits.length = 0;
          engSfx.pendingSpawns = engSfx.pendingSpawns.filter((ps) => ps.enemyType !== 'boss');
          engSfx.units = engSfx.units.filter((u) => !u.isBoss);
          engSfx.damageGate(30, 'blunt');
          check(
            combatHits.some((h) => h.mat === 'stone' && h.dmg === 'blunt'),
            `Vulnerable Gate must play stone hit, got ${JSON.stringify(combatHits)}`
          );

          // Shield & armor unit hits
          combatHits.length = 0;
          const shieldTarget = {
            id: 999901,
            team: 'player',
            x: 300,
            y: 700,
            hp: 100,
            maxHp: 100,
            shieldHp: 0,
            maxShieldHp: 0,
            firstHitShield: true,
            armorPct: 0,
            faction: 'crownward',
            phalanxLinked: false,
            outOfCombatTimer: 0,
            hitFlash: 0,
            kbVx: 0,
            kbVy: 0,
            markStacks: 0,
            shatterTimer: 0,
            burnTimer: 0,
            stunTimer: 0,
            slowTimer: 0,
            slowFactor: 0,
            chargeReady: false,
            cardId: 'guard',
          };
          engSfx.damageUnit(shieldTarget, 20, 0, 0, undefined, false, 'slash');
          check(
            combatHits.some((h) => h.mat === 'shield'),
            `First-hit shield block must play shield material, got ${JSON.stringify(combatHits)}`
          );
          combatHits.length = 0;
          shieldTarget.armorPct = 0.25;
          shieldTarget.team = 'enemy';
          engSfx.damageUnit(shieldTarget, 20, 0, 0, undefined, false, 'pierce');
          check(
            combatHits.some((h) => h.mat === 'armor' && h.dmg === 'pierce'),
            `High-armor target (armorPct=0.25) must play armor material, got ${JSON.stringify(combatHits)}`
          );

          // 4d. pickPerk jingles: rolled rarity & ambush 10/10 unlock
          boonPicks.length = 0;
          const ambushPerk = PERK_DEFS.find((p) => p.id === 'ambush_deployment');
          check(Boolean(ambushPerk), 'Missing ambush_deployment perk');
          engSfx.phase = 'perk_draft';
          engSfx.ownedPerks.set('ambush_deployment', 9);
          engSfx.perkChoices = [{ perk: ambushPerk, rolledRarity: 'rare', levelGain: 1 }];
          engSfx.pickPerk('ambush_deployment');
          check(
            boonPicks.length === 1 &&
              boonPicks[0].rarity === 'rare' &&
              boonPicks[0].opts?.unlockedAmbush === true,
            `Expected pickPerk ambush 9->10 to fire rare + unlockedAmbush=true, got ${JSON.stringify(boonPicks)}`
          );
        } finally {
          Object.assign(soundEngine, savedMethods);
          engSfx.destroy();
        }
      });

      // =======================================================================
      // Probe R20: Mobile Playtest Regressions (Citadel DPR Reset, Building Click
      //            Isolation, Sticky Footers, Wave Tile Style)
      // =======================================================================
      await runProbe('Probe R20: Mobile Playtest Regressions', async () => {
        // 1. Citadel canvas DPR transform reset even when backing dimensions already match
        const prevDpr = globalThis.window.devicePixelRatio;
        globalThis.window.devicePixelRatio = 2;
        const canvasR20 = createMockCanvas(390, 664);
        canvasR20.width = 780;
        canvasR20.height = 1328;
        const origGetCtx = canvasR20.getContext.bind(canvasR20);
        const transformCalls = [];
        let staleTransform = [2, 0, 0, 2, 0, 0];
        canvasR20.getContext = (type) => {
          const ctx = origGetCtx(type);
          ctx.setTransform = (a, b, c, d, e, f) => {
            transformCalls.push([a, b, c, d, e, f]);
            staleTransform = [a, b, c, d, e, f];
          };
          return ctx;
        };

        const dR20 = new CastleDioramaEngine(canvasR20, createDefaultSave(), {
          onSelectBuilding: () => {},
          onSelectFactionMonument: () => {},
        });
        try {
          check(
            transformCalls.length >= 1 &&
              staleTransform.join(',') === '1,0,0,1,0,0',
            `CastleDioramaEngine constructor must reset ctx transform to identity, got ${JSON.stringify(transformCalls)}`
          );
          // Simulate stale 2x transform left behind by ExpeditionEngine
          transformCalls.length = 0;
          staleTransform = [2, 0, 0, 2, 0, 0];
          dR20.render();
          check(
            transformCalls.length >= 1 &&
              staleTransform.join(',') === '1,0,0,1,0,0',
            `CastleDioramaEngine.render() must reset ctx transform to identity even when canvas size matches, got ${JSON.stringify(transformCalls)}`
          );
        } finally {
          dR20.destroy();
          globalThis.window.devicePixelRatio = prevDpr;
        }

        // 2. App.tsx distinct canvas keys & stable callbacks
        const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
        check(
          appSrc.includes('key="castle-canvas"') && appSrc.includes('key="expedition-canvas"'),
          'App.tsx must assign distinct React keys to castle and expedition canvases'
        );
        check(
          appSrc.includes('handleDismissLockedFaction = useCallback') &&
            appSrc.includes('handleConsumeOpenCardsReq = useCallback') &&
            appSrc.includes('onConsumeOpenCardsReq={handleConsumeOpenCardsReq}'),
          'App.tsx must stabilize onDismissLockedFaction and onConsumeOpenCardsReq via useCallback'
        );

        // 3. CastleHUD.tsx nonce guard & consumption on openCardsFactionReq
        const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
        check(
          castleHudSrc.includes('lastHandledCardsReqNonceRef') &&
            castleHudSrc.includes('onConsumeOpenCardsReq?.()'),
          'CastleHUD.tsx must guard openCardsFactionReq with lastHandledCardsReqNonceRef and consume it'
        );

        // 4. ExpeditionHUD.tsx pinned boon footer outside .modal-scroll-body
        const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
        const perkStart = expHudSrc.indexOf('className="modal-card perk-modal-card"');
        const perkFooterIdx = expHudSrc.indexOf('modal-footer perk-confirm-footer', perkStart);
        const perkScrollOpenIdx = expHudSrc.indexOf('className="modal-scroll-body"', perkStart);
        const perkChunkBeforeFooter = expHudSrc.slice(perkScrollOpenIdx, perkFooterIdx);
        // Count <div> vs </div> balancing — footer must appear after .modal-scroll-body closes
        check(
          perkStart !== -1 && perkFooterIdx > perkScrollOpenIdx,
          'ExpeditionHUD.tsx must render modal-footer perk-confirm-footer after .modal-scroll-body'
        );
        const openDivs = (perkChunkBeforeFooter.match(/<div\b/g) || []).length;
        const closeDivs = (perkChunkBeforeFooter.match(/<\/div>/g) || []).length;
        check(
          openDivs === closeDivs,
          `ExpeditionHUD.tsx perk-confirm-footer must be a sibling outside .modal-scroll-body (open=${openDivs}, close=${closeDivs})`
        );

        // 5. CastleHUD.tsx Wave tile uses .selected (not btn-primary) & pins .wave-picker-actions in .modal-footer
        const waveBtnMatch = castleHudSrc.match(/className=\{`btn checkpoint-cell [^`]+`\}/);
        check(
          Boolean(waveBtnMatch) &&
            waveBtnMatch[0].includes('selected') &&
            !waveBtnMatch[0].includes('btn-primary'),
          `Starting wave .checkpoint-cell must use .selected instead of btn-primary, got ${waveBtnMatch?.[0]}`
        );
        const waveFooterIdx = castleHudSrc.indexOf('<div className="modal-footer">\n                  <div className="wave-picker-actions">');
        check(
          waveFooterIdx !== -1,
          'CastleHUD.tsx must render .wave-picker-actions inside .modal-footer'
        );

        // 6. styles.css .checkpoint-cell.selected shares background with unlocked (no override)
        const cssSrc = await fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');
        const selectedRule = cssSrc.match(/\.checkpoint-cell\.selected\s*\{([^}]*)\}/);
        check(
          Boolean(selectedRule) &&
            !/background\s*:/.test(selectedRule[1]) &&
            /border\s*:/.test(selectedRule[1]),
          '.checkpoint-cell.selected must inherit background and differentiate via border only'
        );
      });

      // =======================================================================
      // Probe R21: Mobile Playtest Fixes II (Preload Concurrency, Safe Fallbacks,
      //            Checkpoint Toast Guard, Background Audio, Drag Cancel, Deck Gate)
      // =======================================================================
      await runProbe('Probe R21: Mobile Playtest Fixes II', async () => {
        // 1. Bounded sprite preload & safe Orc fallbackAttackKeys
        const spritesSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/sprites.ts'), 'utf8');
        check(
          /PRELOAD_CONCURRENCY\s*=\s*12/.test(spritesSrc) &&
            /RETRY_DELAYS_MS/.test(spritesSrc) &&
            /lazyAttempts/.test(spritesSrc),
          'sprites.ts must enforce bounded concurrency, retry backoff, and lazy reload in get()'
        );
        for (const orcId of ['goblin_swarm', 'crossbow', 'orc_brute', 'sapper_duo', 'warlord']) {
          const def = CARD_DEFS[orcId];
          check(
            Boolean(def && def.fallbackAttackKey && def.fallbackAttackKey !== 'unit_guard_attack'),
            `CARD_DEFS.${orcId} must define a self-consistent fallbackAttackKey (not unit_guard_attack), got ${def?.fallbackAttackKey}`
          );
          check(
            Boolean(def && def.fallbackWalkKey && def.fallbackWalkKey !== 'unit_guard_walk'),
            `CARD_DEFS.${orcId} must define a self-consistent fallbackWalkKey (not unit_guard_walk), got ${def?.fallbackWalkKey}`
          );
        }

        // 2. Wave 10 BossChestBanner.checkpointNewlyUnlocked guard (first clear vs re-clear)
        const saveFirstW10 = createDefaultSave();
        saveFirstW10.expeditionBestWave.elven_greatwood = 0;
        const { engine: engW10First } = createHeadlessEngine(
          ExpeditionEngine,
          saveFirstW10,
          'elven_greatwood',
          10
        );
        try {
          engW10First.phase = 'wave';
          engW10First.onWaveCleared(false);
          check(
            engW10First.bossChest?.checkpointNewlyUnlocked === true,
            `First Wave 10 clear (prevBest=0) must set checkpointNewlyUnlocked=true, got ${JSON.stringify(engW10First.bossChest)}`
          );
        } finally {
          engW10First.destroy();
        }
        const saveRepeatW10 = createDefaultSave();
        saveRepeatW10.expeditionBestWave.elven_greatwood = 10;
        const { engine: engW10Repeat } = createHeadlessEngine(
          ExpeditionEngine,
          saveRepeatW10,
          'elven_greatwood',
          10
        );
        try {
          engW10Repeat.phase = 'wave';
          engW10Repeat.onWaveCleared(false);
          check(
            engW10Repeat.bossChest?.checkpointNewlyUnlocked === false,
            `Re-clearing Wave 10 (prevBest=10) must set checkpointNewlyUnlocked=false, got ${JSON.stringify(engW10Repeat.bossChest)}`
          );
        } finally {
          engW10Repeat.destroy();
        }

        // 3. Background audio silencing state
        check(
          typeof soundEngine.setBackgrounded === 'function' &&
            typeof soundEngine.isBackgrounded === 'function',
          'soundEngine must expose setBackgrounded() and isBackgrounded()'
        );
        soundEngine.setBackgrounded(true);
        check(soundEngine.isBackgrounded() === true, 'setBackgrounded(true) must set backgrounded state');
        soundEngine.setBackgrounded(false);
        check(soundEngine.isBackgrounded() === false, 'setBackgrounded(false) must clear backgrounded state');

        // 4. Robust drag/tap cancellation (no stuck slowMoActive)
        let latestDragHud = null;
        const saveDrag = createDefaultSave();
        const engDrag = new ExpeditionEngine(
          createMockCanvas(390, 664),
          'elven_greatwood',
          1,
          saveDrag,
          {
            onHudUpdate: (h) => { latestDragHud = h; },
            onWaveCheckpoint: () => {},
            onRunComplete: () => {},
          }
        );
        try {
          engDrag.mana = 10;
          engDrag.hand = ['guard', 'crossbow', 'goblin_swarm', 'arrow_rain'];
          // Invalid arena drop (above deploy line)
          engDrag.beginCardDrag(0, 195, 120);
          engDrag.endCardDrag(195, 120);
          check(
            engDrag.draggingHandIndex === null &&
              engDrag.selectedHandIndex === null &&
              latestDragHud?.slowMoActive === false,
            'endCardDrag outside valid zone must clear drag/selection and exit slow-mo'
          );
          // Hand dock drop (below arena)
          engDrag.beginCardDrag(0, 195, 620);
          engDrag.endCardDrag(195, 640);
          check(
            engDrag.draggingHandIndex === null &&
              engDrag.selectedHandIndex === null &&
              latestDragHud?.slowMoActive === false,
            'endCardDrag back over hand dock must clear drag/selection and exit slow-mo'
          );
          // pointercancel
          engDrag.beginCardDrag(0, 195, 450);
          engDrag.cancelCardDrag();
          check(
            engDrag.draggingHandIndex === null &&
              engDrag.selectedHandIndex === null &&
              latestDragHud?.slowMoActive === false,
            'cancelCardDrag must clear drag/selection and exit slow-mo'
          );
          // Invalid canvas tap while card selected
          engDrag.selectHandCard(0);
          engDrag.handleCanvasPointerDown({ clientX: 195, clientY: 120, isPrimary: true });
          check(
            engDrag.selectedHandIndex === null && latestDragHud?.slowMoActive === false,
            'Invalid canvas tap with selected card must cancel selection and exit slow-mo'
          );
        } finally {
          engDrag.destroy();
        }

        // 5. Full-deck requirement & saveSchema 0..8 migration
        check(
          MAX_DECK_SIZE === 8 &&
            getRequiredDeckSize(0) === 0 &&
            getRequiredDeckSize(6) === 6 &&
            getRequiredDeckSize(8) === 8 &&
            getRequiredDeckSize(35) === 8,
          'getRequiredDeckSize must equal Math.min(8, unlockedCount)'
        );
        const partialSave = createDefaultSave();
        partialSave.equippedDeck = ['guard', 'arrow_rain'];
        const parsedPartial = parseAndMigrateSave(JSON.stringify(partialSave));
        check(
          parsedPartial.equippedDeck.length === 2,
          `parseAndMigrateSave must preserve user-edited 2-card deck, got ${parsedPartial.equippedDeck.length}`
        );
        const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
        check(
          /getRequiredDeckSize\((?:save|curSave)\.unlockedCards\.length\)/.test(appSrc) &&
            appSrc.includes('handleAutoFillDeck'),
          'App.tsx must guard battle entry with getRequiredDeckSize and wire handleAutoFillDeck'
        );
        const castleHudSrc2 = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
        check(
          castleHudSrc2.includes('showIncompleteDeckPrompt') &&
            castleHudSrc2.includes('Open Deckbuilder'),
          'CastleHUD.tsx must render incomplete-deck prompt with Open Deckbuilder CTA'
        );
      });

      // =======================================================================
      // Probe R22: Uplift Epic R1-R5 Invariants
      // =======================================================================
      await runProbe('Probe R22: Uplift Epic R1-R5 Invariants', async () => {
        // 1. R1: Boss Chest non-card UI, compact synergy strip (< 430px), mobile battle card badges & Citadel/Worlds UI
        const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
        const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
        const cssSrc = await fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');

        check(
          expHudSrc.includes('boss-chest-banner') &&
            expHudSrc.includes('✓ AUTO-CLAIMED') &&
            expHudSrc.includes('decree-section-divider') &&
            expHudSrc.includes('CHOOSE 1 ROYAL DECREE'),
          'ExpeditionHUD.tsx must render flat .boss-chest-banner with ✓ AUTO-CLAIMED and .decree-section-divider CHOOSE 1 ROYAL DECREE'
        );
        const chestBannerCss = cssSrc.match(/\.boss-chest-banner\s*\{([^}]*)\}/)?.[1] ?? '';
        check(
          Boolean(chestBannerCss) &&
            /background:\s*rgba\(\s*14\s*,\s*11\s*,\s*14/.test(chestBannerCss) &&
            !/linear-gradient/.test(chestBannerCss),
          '.boss-chest-banner CSS must be a flat, recessed non-card strip (no gradient card styling)'
        );
        check(
          /@media\s*\(\s*max-width:\s*429px\s*\)\s*\{[\s\S]*?\.synergy-full-label\s*\{\s*display:\s*none\s*;[\s\S]*?\.synergy-compact-label\s*\{\s*display:\s*inline\s*;/.test(cssSrc) &&
            expHudSrc.includes('synergy-full-label') &&
            expHudSrc.includes('synergy-compact-label') &&
            expHudSrc.includes('{syn.count}/6'),
          'ExpeditionHUD.tsx + styles.css must compact synergy strip to crest + {syn.count}/6 below 430px'
        );
        check(
          expHudSrc.includes("def.spawnCount > 1 ? 'is-count' : ''") &&
            /@media\s*\(\s*max-width:\s*559px\s*\)\s*\{[\s\S]*?\.battle-card-badge:not\(\.is-count\)\s*\{\s*display:\s*none\s*;/.test(cssSrc) &&
            /@media\s*\(\s*max-width:\s*559px\s*\)\s*\{[\s\S]*?\.battle-card-name\s*\{[^}]*-webkit-line-clamp:\s*2/.test(cssSrc),
          'Mobile battle hand (< 560px) must hide non-count role badges, keep xN badges, and allow 2-line .battle-card-name'
        );
        check(
          castleHudSrc.includes('castle-audio-popover') &&
            castleHudSrc.includes('castle-hint-dismiss') &&
            castleHudSrc.includes('worlds-modal-header') &&
            cssSrc.includes('.modal-card > .modal-header.worlds-modal-header'),
          'CastleHUD.tsx + styles.css must expose Citadel audio popover, dismissible bottom hint, and Worlds header divider'
        );

        // 2. R2: Humans-only starter + legacy parseAndMigrateSave preservation
        check(
          JSON.stringify(STARTER_FACTIONS) === JSON.stringify(['crownward']) &&
            JSON.stringify(STARTER_COMMANDERS) === JSON.stringify(['monarch']) &&
            JSON.stringify(STARTER_CARDS) === JSON.stringify(['guard', 'squire_trio', 'royal_cleric', 'arrow_rain', 'frost_nova']) &&
            getRequiredDeckSize(STARTER_CARDS.length) === 5,
          'Starters must be Humans-only with 5 starter cards and getRequiredDeckSize(5) === 5'
        );
        const freshSave = createDefaultSave();
        check(
          JSON.stringify(freshSave.unlockedFactions) === JSON.stringify(['crownward']) &&
            JSON.stringify(freshSave.unlockedCommanders) === JSON.stringify(['monarch']) &&
            JSON.stringify(freshSave.unlockedCards) === JSON.stringify(STARTER_CARDS) &&
            freshSave.userMusicMuted === false &&
            freshSave.userSfxMuted === false &&
            freshSave.castleHintDismissed === false,
          'createDefaultSave() must initialize Humans-only progression, unmuted split audio, and castleHintDismissed=false'
        );

        const legacyRichSave = parseAndMigrateSave(
          JSON.stringify({
            version: 1,
            unlockedFactions: ['crownward', 'orcs', 'sylvan'],
            unlockedCommanders: ['monarch', 'grimgut', 'lyra'],
            unlockedCards: ['guard', 'goblin_swarm', 'orc_brute', 'elf_archer'],
            equippedCommander: 'grimgut',
            equippedDeck: ['guard', 'goblin_swarm', 'orc_brute', 'elf_archer'],
            userAudioMuted: true,
          })
        );
        check(
          legacyRichSave.unlockedFactions.includes('orcs') &&
            legacyRichSave.unlockedFactions.includes('sylvan') &&
            legacyRichSave.unlockedCommanders.includes('grimgut') &&
            legacyRichSave.unlockedCommanders.includes('lyra') &&
            legacyRichSave.equippedCommander === 'grimgut' &&
            legacyRichSave.unlockedCards.includes('goblin_swarm') &&
            legacyRichSave.unlockedCards.includes('orc_brute') &&
            legacyRichSave.unlockedCards.includes('elf_archer') &&
            legacyRichSave.unlockedCards.includes('squire_trio'),
          `parseAndMigrateSave must never strip existing unlocks while ensuring starters: ${JSON.stringify({
            f: legacyRichSave.unlockedFactions,
            cmd: legacyRichSave.unlockedCommanders,
            cards: legacyRichSave.unlockedCards,
          })}`
        );
        check(
          legacyRichSave.userMusicMuted === true &&
            legacyRichSave.userSfxMuted === true &&
            legacyRichSave.userAudioMuted === true,
          'parseAndMigrateSave must migrate legacy userAudioMuted=true to userMusicMuted=true & userSfxMuted=true'
        );
        const splitMuteSave = parseAndMigrateSave(
          JSON.stringify({ userAudioMuted: true, userMusicMuted: true, userSfxMuted: false, castleHintDismissed: true })
        );
        check(
          splitMuteSave.userMusicMuted === true &&
            splitMuteSave.userSfxMuted === false &&
            splitMuteSave.userAudioMuted === false &&
            splitMuteSave.castleHintDismissed === true,
          'parseAndMigrateSave must preserve explicit split mute flags and castleHintDismissed=true'
        );

        // 3. R2: 1-to-1 World Ladder unlocks & Orc card unlockCosts
        check(
          Boolean(CARD_DEFS.orc_brute.unlockCost && CARD_DEFS.sapper_duo.unlockCost),
          'orc_brute and sapper_duo must define unlockCost for War College unlocking'
        );
        const ladderExpected = [
          ['elven_greatwood', 'sylvan', 'lyra', ['elf_sprites', 'elf_archer'], 'oakheart'],
          ['spartan_sun_gorge', 'solar', 'leos', ['spartan_hoplites', 'spartan_javelin'], 'solon'],
          ['orc_war_marsh', 'orcs', 'grimgut', ['goblin_swarm', 'crossbow'], 'tinkerspark'],
          ['wizard_ember_spire', 'pyre', 'ignis', ['wiz_sparks', 'wiz_pyro'], 'vex'],
        ];
        for (const [expId, fac, cmd20, cards20, cmd30] of ladderExpected) {
          check(
            EXPEDITIONS[expId].unlocksFaction === fac,
            `EXPEDITIONS.${expId}.unlocksFaction expected '${fac}', got '${EXPEDITIONS[expId].unlocksFaction}'`
          );
          const g20 = getExpeditionMilestoneUnlocks(expId, 20);
          check(
            g20.factions.includes(fac) &&
              g20.commanders.includes('aurelia') &&
              g20.commanders.includes(cmd20) &&
              !g20.commanders.includes(cmd30) &&
              cards20.every((cid) => g20.cards.includes(cid)),
            `${expId} W20 grants mismatch: ${JSON.stringify(g20)}`
          );
          const g30 = getExpeditionMilestoneUnlocks(expId, 30);
          check(
            g30.commanders.includes(cmd30),
            `${expId} W30 must unlock '${cmd30}', got ${JSON.stringify(g30.commanders)}`
          );
        }

        // 4. R2: Biome-native enemies across all 4 worlds + projectile burn/splash + waveScaling roster
        for (const expId of WORLD_ORDER) {
          const profile = BIOME_ENEMY_PROFILES[expId];
          check(Boolean(profile && profile.traitName && profile.traitDesc), `Missing BIOME_ENEMY_PROFILES.${expId}`);
          for (const role of ['goblin', 'archer', 'sapper', 'orc', 'boss']) {
            const slot = profile.units[role];
            check(Boolean(slot), `Missing ${expId} slot '${role}'`);
            check(
              SPRITE_KEYS.includes(slot.walkSpriteKey) && SPRITE_KEYS.includes(slot.attackSpriteKey),
              `${expId}.${role} sprites not registered in SPRITE_KEYS`
            );
          }

          const { engine: engB, getHud: hudB } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), expId, 1);
          try {
            engB.units = [];
            for (const role of ['goblin', 'archer', 'sapper', 'orc', 'boss']) {
              engB.spawnEnemyUnit(0, role);
            }
            const enemies = engB.units.filter((u) => u.team === 'enemy');
            check(enemies.length === 5, `${expId} expected 5 spawned biome enemy roles`);
            for (const role of ['goblin', 'archer', 'sapper', 'orc', 'boss']) {
              const slot = profile.units[role];
              const u = enemies.find((e) => e.unitKind === role);
              check(
                Boolean(u) &&
                  u.walkSpriteKey === slot.walkSpriteKey &&
                  u.attackSpriteKey === slot.attackSpriteKey &&
                  u.fallbackWalkKey === slot.walkSpriteKey &&
                  u.fallbackAttackKey === slot.attackSpriteKey,
                `${expId}.${role} unit sprite/fallback mismatch: walk=${u?.walkSpriteKey}/${u?.fallbackWalkKey}, atk=${u?.attackSpriteKey}/${u?.fallbackAttackKey}`
              );
            }

            const sapperUnit = enemies.find((e) => e.unitKind === 'sapper');
            const orcUnit = enemies.find((e) => e.unitKind === 'orc');
            const archerUnit = enemies.find((e) => e.unitKind === 'archer');
            const gobUnit = enemies.find((e) => e.unitKind === 'goblin');
            const bossUnit = enemies.find((e) => e.unitKind === 'boss');

            if (expId === 'elven_greatwood') {
              check(
                sapperUnit.isSapper === false &&
                  sapperUnit.targetGateOnly === false &&
                  archerUnit.biomeProjectileStyle === 'emerald_arrow',
                'Elven Greatwood Blade Dancer must not be suicidal sapper and Elf Archer must fire emerald_arrow'
              );
            } else if (expId === 'spartan_sun_gorge') {
              check(
                sapperUnit.isSapper === false &&
                  sapperUnit.targetGateOnly === false &&
                  orcUnit.isRanged === true &&
                  orcUnit.biomeProjectileStyle === 'sunbolt' &&
                  archerUnit.biomeProjectileStyle === 'sunbolt' &&
                  Math.abs(gobUnit.armorPct - 0.1) < 1e-6 &&
                  Math.abs(sapperUnit.armorPct - 0.1) < 1e-6 &&
                  Math.abs(bossUnit.armorPct - 0.1) < 1e-6,
                'Spartan Sun-Gorge Bronze Phalanx armor, Sun Ballista ranged sunbolt, and non-sapper Sun Chariot mismatch'
              );
            } else if (expId === 'orc_war_marsh') {
              check(
                sapperUnit.isSapper === true && sapperUnit.targetGateOnly === true,
                'Orc War-Marsh Powder Sapper must retain isSapper=true and targetGateOnly=true'
              );
            } else if (expId === 'wizard_ember_spire') {
              check(
                sapperUnit.isSapper === false &&
                  sapperUnit.targetGateOnly === false &&
                  archerUnit.biomeProjectileStyle === 'ember_bolt',
                'Wizard Ember-Spire Arcane Prism must not be suicidal sapper and Fire Mage must fire ember_bolt'
              );
              // Verify Fire Mage ember_bolt applies splash & burn DoT to player units
              engB.pendingSpawns = [];
              engB.units = [archerUnit];
              archerUnit.x = 230;
              archerUnit.y = 650;
              archerUnit.attackCd = 0;
              archerUnit.stunTimer = 0;
              const guardStats = getCardStatsAtLevel('guard', 1);
              engB.spawnPlayerCardUnits('guard', 0, 230, 790, { ...guardStats, spawnCount: 2 }, true);
              const targets = engB.units.filter((u) => u.team === 'player');
              for (const t of targets) {
                t.x = 230;
                t.y = 790;
                t.hp = 2000;
                t.maxHp = 2000;
                t.shieldHp = 0;
                t.firstHitShield = false;
                t.stunTimer = 999;
              }
              archerUnit.targetUnitId = targets[0].id;
              engB.executeUnitAttack(archerUnit);
              const emberProjs = engB.projectiles.filter((p) => p.team === 'enemy' && p.style === 'ember_bolt');
              check(
                emberProjs.length === 1 && emberProjs[0].splashRadius === 36 && emberProjs[0].burnDps > 0,
                `Fire Mage must fire ember_bolt with 36px splash & burnDps>0, got ${JSON.stringify(emberProjs[0])}`
              );
              stepSim(engB, 0.5, 0.05);
              check(
                targets[0].burnTimer > 0 && targets.every((t) => t.hp < 2000),
                `Fire Mage ember_bolt must burn primary target and splash clustered target (burnTimer=${targets[0].burnTimer}, hps=${targets.map((t) => t.hp).join(',')})`
              );
            }

            const hud = hudB();
            check(
              hud.waveScaling?.biomeTraitName === profile.traitName &&
                hud.waveScaling?.biomeTraitDesc === profile.traitDesc &&
                hud.waveScaling?.biomeEnemies?.length === 5,
              `${expId} HUD waveScaling must expose biomeTraitName, biomeTraitDesc, and 5 biomeEnemies`
            );
          } finally {
            engB.destroy();
          }
        }

        // 5. R3: 3-tier sprite preloading + Track 1 expanded boot unpack
        const bootKeys = getBootCriticalKeys(createDefaultSave());
        check(
          bootKeys.includes('bg_citadel_hub') &&
            bootKeys.includes('npc_sheep_walk') &&
            bootKeys.includes('npc_chicken_walk') &&
            bootKeys.includes('castle_keep_lv1') &&
            bootKeys.includes('castle_warcollege_lv1') &&
            bootKeys.includes('bldg_human_shrine') &&
            bootKeys.includes('icon_coins') &&
            bootKeys.includes('icon_dawn_cross') &&
            bootKeys.includes('thumb_elven_greatwood') &&
            bootKeys.includes('thumb_wizard_ember_spire') &&
            bootKeys.includes('gate_sylvan') &&
            bootKeys.includes('gate_pyre') &&
            bootKeys.includes('bg_elven_greatwood') &&
            !bootKeys.includes('castle_forge_lv1') &&
            !bootKeys.includes('castle_treasury_lv1') &&
            !bootKeys.includes('castle_masons_lv1') &&
            !bootKeys.includes('castle_spire_lv1') &&
            !bootKeys.includes('bldg_orc_hut') &&
            !bootKeys.includes('bg_orc_war_marsh'),
          `Tier 0 getBootCriticalKeys mismatch: included locked/non-primary keys or missed expanded boot-critical keys`
        );
        const world1Keys = getWorldSpriteKeys('elven_greatwood', createDefaultSave());
        check(
          world1Keys.includes('bg_elven_greatwood') &&
            world1Keys.includes('gate_sylvan') &&
            world1Keys.includes('gate_sylvan_miniboss') &&
            world1Keys.includes('gate_sylvan_boss') &&
            world1Keys.includes('enemy_tower_sylvan') &&
            world1Keys.includes('elf_treant_walk') &&
            world1Keys.includes('battle_keep_lv1') &&
            !world1Keys.includes('bg_orc_war_marsh'),
          `Tier 1 getWorldSpriteKeys('elven_greatwood') mismatch`
        );
        const sylvanKeys = getFactionSpriteKeys('sylvan');
        check(
          sylvanKeys.includes('bldg_elf_watchtower') &&
            sylvanKeys.includes('elf_archer_walk') &&
            sylvanKeys.includes('cmd_lyra') &&
            sylvanKeys.includes('cmd_oakheart'),
          'getFactionSpriteKeys(sylvan) must include hall, cards, and commanders'
        );
        check(
          getBuildingTierKey('forge', 3) === 'castle_forge_lv3' &&
            typeof spriteRegistry.preloadKeys === 'function' &&
            typeof spriteRegistry.isWorldPreloaded === 'function' &&
            typeof spriteRegistry.preloadWorld === 'function' &&
            typeof spriteRegistry.has === 'function' &&
            typeof spriteRegistry.preloadAll === 'function',
          'SpriteRegistry must expose 3-tier preload methods and getBuildingTierKey'
        );
        let emptyProgress = 0;
        await spriteRegistry.preloadKeys([], (r) => {
          emptyProgress = r;
        });
        check(emptyProgress === 1, `preloadKeys([]) should report progress=1, got ${emptyProgress}`);

        // 6. R3 & R5: Split Music/SFX mute & 5 bundled .mp3 music loops (0 .ogg)
        const prevMusicMuted = soundEngine.isUserMusicMuted();
        const prevSfxMuted = soundEngine.isUserSfxMuted();
        try {
          soundEngine.setUserMusicMuted(true);
          soundEngine.setUserSfxMuted(false);
          check(
            soundEngine.isUserMusicMuted() === true &&
              soundEngine.isUserSfxMuted() === false &&
              soundEngine.isMusicMuted() === true &&
              soundEngine.isUserMuted() === false,
            'Music mute must remain independent from SFX mute'
          );
          soundEngine.setUserMusicMuted(false);
          soundEngine.setUserSfxMuted(true);
          check(
            soundEngine.isUserMusicMuted() === false &&
              soundEngine.isUserSfxMuted() === true &&
              soundEngine.isUserMuted() === false,
            'SFX mute must remain independent from Music mute'
          );
          soundEngine.setUserMuted(true);
          check(
            soundEngine.isUserMusicMuted() === true && soundEngine.isUserSfxMuted() === true,
            'Legacy setUserMuted(true) must mute both Music and SFX'
          );
        } finally {
          soundEngine.setUserMusicMuted(prevMusicMuted);
          soundEngine.setUserSfxMuted(prevSfxMuted);
        }

        const audioDirFiles = await fs.readdir(path.join(ROOT_DIR, 'public/audio'));
        check(!audioDirFiles.some((f) => /\.ogg$/i.test(f)), 'public/audio/ must contain 0 .ogg files');
        const musicEntries = Object.entries(BUNDLED_MUSIC_FILES);
        check(musicEntries.length === 6, `Expected 6 BUNDLED_MUSIC_FILES entries, got ${musicEntries.length}`);
        for (const mode of ['castle', 'crownward', 'sylvan', 'solar', 'orcs', 'pyre']) {
          const rel = BUNDLED_MUSIC_FILES[mode];
          check(typeof rel === 'string' && /\.mp3$/i.test(rel), `BUNDLED_MUSIC_FILES.${mode} must point to .mp3`);
          const mp3Buf = await fs.readFile(path.join(ROOT_DIR, 'public', rel.replace(/^\.?\//, '')));
          const hasMp3Header =
            mp3Buf.toString('ascii', 0, 3) === 'ID3' ||
            (mp3Buf[0] === 0xff && (mp3Buf[1] & 0xe0) === 0xe0);
          check(hasMp3Header && mp3Buf.length > 50000, `${rel} must be a valid non-empty MP3`);
        }

        // 7. R4: Keep-gated buildings & critter poke/drag
        const lv1Save = createDefaultSave();
        check(
          isBuildingUnlocked('keep', lv1Save) === true &&
            isBuildingUnlocked('warCollege', lv1Save) === true &&
            isBuildingUnlocked('treasury', lv1Save) === false &&
            isBuildingUnlocked('forge', lv1Save) === false &&
            isBuildingUnlocked('masons', lv1Save) === false &&
            isBuildingUnlocked('spire', lv1Save) === false,
          'Keep Lv.1 must unlock only keep & warCollege'
        );
        const lv2Save = { ...lv1Save, castleLevels: { ...lv1Save.castleLevels, keep: 2 } };
        check(
          isBuildingUnlocked('treasury', lv2Save) === true &&
            isBuildingUnlocked('forge', lv2Save) === true &&
            isBuildingUnlocked('masons', lv2Save) === false &&
            isBuildingUnlocked('spire', lv2Save) === false,
          'Keep Lv.2 must unlock treasury & forge while keeping masons & spire locked'
        );
        const lv3Save = { ...lv1Save, castleLevels: { ...lv1Save.castleLevels, keep: 3 } };
        check(
          isBuildingUnlocked('masons', lv3Save) === true && isBuildingUnlocked('spire', lv3Save) === true,
          'Keep Lv.3 must unlock masons & spire'
        );
        const upgradedForgeSave = { ...lv1Save, castleLevels: { ...lv1Save.castleLevels, forge: 2 } };
        check(
          isBuildingUnlocked('forge', upgradedForgeSave) === true,
          'Existing upgraded buildings (castleLevels[id] > 1) must stay unlocked even at Keep Lv.1'
        );
        check(
          JSON.stringify(getNewBuildingsUnlockedAtKeepLevel(1, 2).sort()) === JSON.stringify(['forge', 'treasury']) &&
            JSON.stringify(getNewBuildingsUnlockedAtKeepLevel(2, 3).sort()) === JSON.stringify(['masons', 'spire']),
          'getNewBuildingsUnlockedAtKeepLevel must report newly unlocked buildings cleanly'
        );

        // Critter poke & drag in CastleDioramaEngine + Keep-gated villager routing
        const cCanvas = createMockCanvas(430, 860);
        const cListeners = new Map();
        const wListeners = new Map();
        const prevWAdd2 = globalThis.window.addEventListener;
        const prevWRem2 = globalThis.window.removeEventListener;
        cCanvas.addEventListener = (ev, fn) => {
          if (!cListeners.has(ev)) cListeners.set(ev, new Set());
          cListeners.get(ev).add(fn);
        };
        cCanvas.removeEventListener = (ev, fn) => { cListeners.get(ev)?.delete(fn); };
        globalThis.window.addEventListener = (ev, fn) => {
          if (!wListeners.has(ev)) wListeners.set(ev, new Set());
          wListeners.get(ev).add(fn);
        };
        globalThis.window.removeEventListener = (ev, fn) => { wListeners.get(ev)?.delete(fn); };

        const pokeCalls = [];
        const origPoke = soundEngine.playCritterPoke;
        soundEngine.playCritterPoke = (kind) => pokeCalls.push(kind);

        const cDiorama = new CastleDioramaEngine(cCanvas, createDefaultSave(), {
          onSelectBuilding: () => {},
          onSelectFactionMonument: () => {},
        });
        try {
          cDiorama.render();
          const lockedKeepDoors = new Set(['door_treasury', 'door_forge', 'door_masons', 'door_spire']);
          const initVillagers = cDiorama.getVillagerStates();
          check(
            initVillagers.every(
              (v) =>
                !lockedKeepDoors.has(v.currentNodeId) &&
                !lockedKeepDoors.has(v.targetNodeId) &&
                v.routeNodeIds.every((nid) => !lockedKeepDoors.has(nid))
            ),
            'At Keep Lv.1, villagers must never start at or route to locked Keep Lv.2/3 doorways'
          );

          const critters = cDiorama.getCritterStates();
          const sheep = critters.find((c) => c.species === 'sheep');
          const chicken = critters.find((c) => c.species === 'chicken');
          check(
            critters.some((c) => c.spriteKey === 'npc_sheep_walk') &&
              critters.some((c) => c.spriteKey === 'npc_chicken_walk') &&
              Boolean(sheep && chicken),
            'CastleDioramaEngine must spawn sheep (npc_sheep_walk) and chicken (npc_chicken_walk) critters'
          );

          const z = cDiorama.getEffectiveCssZoom();
          const toClientPt = (wx, wy) => ({
            clientX: (wx - cDiorama.camX) * z + 430 / 2,
            clientY: (wy - cDiorama.camY) * z + 860 / 2,
          });

          // Tap sheep -> hopTimer > 0 + playCritterPoke('sheep')
          const sheepPt = toClientPt(sheep.x, sheep.y);
          for (const fn of cListeners.get('pointerdown') ?? []) fn({ clientX: sheepPt.clientX, clientY: sheepPt.clientY, pointerId: 1 });
          for (const fn of wListeners.get('pointerup') ?? []) fn({ clientX: sheepPt.clientX, clientY: sheepPt.clientY, pointerId: 1 });
          const sheepAfterTap = cDiorama.getCritterStates().find((c) => c.species === 'sheep');
          check(
            sheepAfterTap.hopTimer > 0 && pokeCalls.includes('sheep'),
            `Tapping sheep must trigger hopTimer > 0 and playCritterPoke('sheep'), got hop=${sheepAfterTap.hopTimer}, pokes=${JSON.stringify(pokeCalls)}`
          );

          // Drag chicken > 14px -> isHeld === true, release -> isHeld === false & state === 'returning'
          const chickPt = toClientPt(chicken.x, chicken.y);
          for (const fn of cListeners.get('pointerdown') ?? []) fn({ clientX: chickPt.clientX, clientY: chickPt.clientY, pointerId: 2 });
          for (const fn of wListeners.get('pointermove') ?? []) fn({ clientX: chickPt.clientX + 40, clientY: chickPt.clientY + 20, pointerId: 2 });
          const chickHeld = cDiorama.getCritterStates().find((c) => c.species === 'chicken');
          check(
            chickHeld.isHeld === true && pokeCalls.includes('chicken'),
            `Dragging chicken must set isHeld=true and fire playCritterPoke('chicken')`
          );
          for (const fn of wListeners.get('pointerup') ?? []) fn({ clientX: chickPt.clientX + 40, clientY: chickPt.clientY + 20, pointerId: 2 });
          const chickReleased = cDiorama.getCritterStates().find((c) => c.species === 'chicken');
          check(
            chickReleased.isHeld === false && chickReleased.state === 'returning',
            `Releasing dragged chicken must clear isHeld and transition to 'returning', got state=${chickReleased.state}`
          );
        } finally {
          soundEngine.playCritterPoke = origPoke;
          cDiorama.destroy();
          globalThis.window.addEventListener = prevWAdd2;
          globalThis.window.removeEventListener = prevWRem2;
        }

        // 8. R3: Zero ctx.filter calls in src/ & ErrorBoundary wrapping <App />
        async function listSrcFiles(dir) {
          const out = [];
          const ents = await fs.readdir(dir, { withFileTypes: true });
          for (const ent of ents) {
            const p = path.join(dir, ent.name);
            if (ent.isDirectory()) out.push(...(await listSrcFiles(p)));
            else if (ent.isFile() && /\.(ts|tsx|js|jsx)$/.test(ent.name)) out.push(p);
          }
          return out;
        }
        const allSrc = await listSrcFiles(path.join(ROOT_DIR, 'src'));
        const filterMatches = [];
        for (const f of allSrc) {
          const text = await fs.readFile(f, 'utf8');
          if (/ctx\.filter\b/.test(text)) filterMatches.push(path.relative(ROOT_DIR, f));
        }
        check(filterMatches.length === 0, `Zero ctx.filter allowed in src/, found in: ${filterMatches.join(', ')}`);

        const mainSrc = await fs.readFile(path.join(ROOT_DIR, 'src/main.tsx'), 'utf8');
        const ebSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ErrorBoundary.tsx'), 'utf8');
        check(
          mainSrc.includes('ErrorBoundary') &&
            /<ErrorBoundary>\s*<App\s*\/>\s*<\/ErrorBoundary>/.test(mainSrc) &&
            ebSrc.includes('getDerivedStateFromError'),
          'src/main.tsx must wrap <App /> inside ErrorBoundary'
        );
      });

      // =======================================================================
      // Probe R23: Mobile Resilience, Early-Wave Lane Locking, Arena Mechanics & 60fps Stress
      // =======================================================================
      await runProbe('Probe R23: Mobile Resilience, Lane Locking, Arena Mechanics & 80-Unit Stress', async () => {
        // 1. formatCompactNumber boundary cases (1_000 threshold) & CastleHUD pill tooltips
        const compactCases = [
          [999, '999'],
          [1000, '1.0k'],
          [1163, '1.1k'],
          [9999, '9.9k'],
          [10000, '10k'],
          [12450, '12k'],
          [99999, '99k'],
          [125400, '125k'],
          [999999, '999k'],
          [1250000, '1.2M'],
          [-999, '-999'],
          [-1000, '-1.0k'],
          [-9999, '-9.9k'],
          [-10000, '-10k'],
          [-12450, '-12k'],
          [-125400, '-125k'],
          [-1250000, '-1.2M'],
          [0, '0'],
          [-0.5, '0'],
          [Number.NaN, '0'],
          [Number.POSITIVE_INFINITY, '0'],
          [Number.NEGATIVE_INFINITY, '0'],
        ];
        for (const [input, expected] of compactCases) {
          const got = formatCompactNumber(input);
          check(got === expected, `formatCompactNumber(${String(input)}) expected '${expected}', got '${got}'`);
        }

        const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
        const cssSrc = await fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');
        const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
        const castleSceneSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/castleScene.ts'), 'utf8');

        check(
          castleHudSrc.includes('formatCompactNumber(save.resources[key])') &&
            castleHudSrc.includes('formatCompactNumber(kingdomScore)') &&
            castleHudSrc.includes('save.resources[key].toLocaleString()') &&
            castleHudSrc.includes('kingdomScore.toLocaleString()'),
          'CastleHUD.tsx must format resource & score pills with formatCompactNumber and preserve full toLocaleString() tooltips'
        );

        // 2. Audio popover X + backdrop, compact <400px / <379px top bar, and Battle Pause backdrop resume
        check(
          castleHudSrc.includes('castle-audio-backdrop') &&
            castleHudSrc.includes('castle-audio-close') &&
            castleHudSrc.includes('aria-label="Close settings"') &&
            castleHudSrc.includes('onPointerDown={(e) => e.stopPropagation()}'),
          'CastleHUD.tsx must render .castle-audio-backdrop and explicit ✕ close button in .castle-audio-popover'
        );
        const backdropCss = cssSrc.match(/\.castle-audio-backdrop\s*\{([^}]*)\}/)?.[1] ?? '';
        const popoverCss = cssSrc.match(/\.castle-audio-popover\s*\{([^}]*)\}/)?.[1] ?? '';
        const closeBtnCss = cssSrc.match(/\.btn\.btn-icon\.btn-close\.castle-audio-close\s*\{([^}]*)\}/)?.[1] ?? '';
        check(
          /position:\s*fixed/.test(backdropCss) &&
            /inset:\s*0/.test(backdropCss) &&
            /z-index:\s*33/.test(backdropCss) &&
            /z-index:\s*34/.test(popoverCss) &&
            /max-width:\s*calc\(100vw\s*-\s*16px\)/.test(popoverCss) &&
            /min-width:\s*44px/.test(closeBtnCss) &&
            /min-height:\s*44px/.test(closeBtnCss),
          'styles.css must layer .castle-audio-backdrop (z-index: 33) behind .castle-audio-popover (z-index: 34) with 44x44 close button'
        );
        check(
          /@media\s*\(\s*max-width:\s*399px\s*\)\s*\{[\s\S]*?\.hud-overlay:not\(\.expedition-hud\)\s+\.top-bar\s+\.hud-pill\s*\{[^}]*padding:\s*3px\s+5px[^}]*font-size:\s*10\.5px[^}]*min-width:\s*0/.test(
            cssSrc
          ) &&
            /@media\s*\(\s*max-width:\s*379px\s*\)\s*\{[\s\S]*?\.hud-overlay:not\(\.expedition-hud\)\s+\.top-bar\s*\{[^}]*flex-wrap:\s*wrap/.test(
              cssSrc
            ),
          'styles.css must define <400px tight pill sizing and <379px wrap safety for Citadel top bar'
        );
        check(
          /className="modal-backdrop"\s+onClick=\{\(\)\s*=>\s*\{\s*if\s*\(!systemPaused\)/.test(appSrc) &&
            appSrc.includes('onClick={(e) => e.stopPropagation()}'),
          'App.tsx Battle Pause backdrop must resume when !systemPaused while stopping propagation on .modal-card'
        );

        // 3. castleScene.ts pointer, blur & visibilitychange recovery (empirical + source assertions)
        check(
          castleSceneSrc.includes("window.addEventListener('blur', this.onWindowBlur)") &&
            castleSceneSrc.includes("document.addEventListener('visibilitychange', this.onVisibilityChange)") &&
            castleSceneSrc.includes("window.removeEventListener('blur', this.onWindowBlur)") &&
            castleSceneSrc.includes("document.removeEventListener('visibilitychange', this.onVisibilityChange)"),
          'castleScene.ts must register and clean up window blur and document visibilitychange listeners'
        );

        {
          const c23 = createMockCanvas(430, 860);
          const c23L = new Map();
          const w23L = new Map();
          const d23L = new Map();
          const prevWAdd23 = globalThis.window.addEventListener;
          const prevWRem23 = globalThis.window.removeEventListener;
          const prevDocAdd23 = globalThis.document.addEventListener;
          const prevDocRem23 = globalThis.document.removeEventListener;
          const prevDocHidden = globalThis.document.hidden;

          c23.addEventListener = (ev, fn) => {
            if (!c23L.has(ev)) c23L.set(ev, new Set());
            c23L.get(ev).add(fn);
          };
          c23.removeEventListener = (ev, fn) => c23L.get(ev)?.delete(fn);
          globalThis.window.addEventListener = (ev, fn) => {
            if (!w23L.has(ev)) w23L.set(ev, new Set());
            w23L.get(ev).add(fn);
          };
          globalThis.window.removeEventListener = (ev, fn) => w23L.get(ev)?.delete(fn);
          globalThis.document.addEventListener = (ev, fn) => {
            if (!d23L.has(ev)) d23L.set(ev, new Set());
            d23L.get(ev).add(fn);
          };
          globalThis.document.removeEventListener = (ev, fn) => d23L.get(ev)?.delete(fn);
          globalThis.document.hidden = false;

          const selected23 = [];
          const pokeCalls23 = [];
          const origPoke23 = soundEngine.playCritterPoke;
          soundEngine.playCritterPoke = (kind) => pokeCalls23.push(kind);

          const diorama23 = new CastleDioramaEngine(c23, createDefaultSave(), {
            onSelectBuilding: (id) => selected23.push(id),
            onSelectFactionMonument: () => {},
          });
          try {
            diorama23.render();
            const z23 = diorama23.getEffectiveCssZoom();
            const toClient23 = (wx, wy) => ({
              clientX: (wx - diorama23.camX) * z23 + 430 / 2,
              clientY: (wy - diorama23.camY) * z23 + 860 / 2,
            });

            // 3a. Orphaned activePointerId reset when a new isPrimary pointerId arrives
            const keepPt = toClient23(420, 276);
            for (const fn of c23L.get('pointerdown') ?? []) {
              fn({ clientX: 20, clientY: 20, pointerId: 101, isPrimary: true });
            }
            check(diorama23.activePointerId === 101, `Expected activePointerId === 101, got ${diorama23.activePointerId}`);
            // Secondary pointer (isPrimary: false) must be ignored
            for (const fn of c23L.get('pointerdown') ?? []) {
              fn({ clientX: keepPt.clientX, clientY: keepPt.clientY, pointerId: 102, isPrimary: false });
            }
            check(diorama23.activePointerId === 101, 'Non-primary pointerdown must not hijack activePointerId');
            // New primary pointerId resets orphaned 101 and selects Keep on pointerup
            for (const fn of c23L.get('pointerdown') ?? []) {
              fn({ clientX: keepPt.clientX, clientY: keepPt.clientY, pointerId: 103, isPrimary: true });
            }
            check(diorama23.activePointerId === 103, `New primary pointerId must replace orphaned pointer, got ${diorama23.activePointerId}`);
            for (const fn of w23L.get('pointerup') ?? []) {
              fn({ clientX: keepPt.clientX, clientY: keepPt.clientY, pointerId: 103, isPrimary: true });
            }
            check(
              selected23[selected23.length - 1] === 'keep' && diorama23.activePointerId === null,
              `New primary pointer tap after orphaned pointer must select 'keep' and clear activePointerId`
            );

            // 3b. visibilitychange (hidden) clears non-dragged heldNpc SILENTLY (no poke sound/hop)
            const sheep23 = diorama23.getCritterStates().find((c) => c.species === 'sheep');
            const sheepPt23 = toClient23(sheep23.x, sheep23.y);
            pokeCalls23.length = 0;
            for (const fn of c23L.get('pointerdown') ?? []) {
              fn({ clientX: sheepPt23.clientX, clientY: sheepPt23.clientY, pointerId: 104, isPrimary: true });
            }
            check(diorama23.heldNpc !== null && diorama23.heldNpcDragging === false, 'Expected non-dragged heldNpc on sheep pointerdown');
            globalThis.document.hidden = true;
            for (const fn of d23L.get('visibilitychange') ?? []) fn({});
            const sheepAfterVis = diorama23.getCritterStates().find((c) => c.species === 'sheep');
            check(
              diorama23.activePointerId === null &&
                diorama23.isDragging === false &&
                diorama23.heldNpc === null &&
                pokeCalls23.length === 0 &&
                sheepAfterVis.hopTimer === 0 &&
                sheepAfterVis.isHeld === false,
              'visibilitychange(hidden) must silently clear non-dragged heldNpc and pointer state without firing poke'
            );
            globalThis.document.hidden = false;

            // 3c. window.blur releases actively dragged heldNpc cleanly
            const chick23 = diorama23.getCritterStates().find((c) => c.species === 'chicken');
            const chickPt23 = toClient23(chick23.x, chick23.y);
            for (const fn of c23L.get('pointerdown') ?? []) {
              fn({ clientX: chickPt23.clientX, clientY: chickPt23.clientY, pointerId: 105, isPrimary: true });
            }
            for (const fn of w23L.get('pointermove') ?? []) {
              fn({ clientX: chickPt23.clientX + 42, clientY: chickPt23.clientY + 18, pointerId: 105, isPrimary: true });
            }
            check(diorama23.heldNpcDragging === true, 'Expected heldNpcDragging=true after >14px drag');
            for (const fn of w23L.get('blur') ?? []) fn({});
            const chickAfterBlur = diorama23.getCritterStates().find((c) => c.species === 'chicken');
            check(
              diorama23.activePointerId === null &&
                diorama23.isDragging === false &&
                diorama23.heldNpc === null &&
                chickAfterBlur.isHeld === false &&
                chickAfterBlur.state === 'returning',
              `window.blur during dragged heldNpc must release to 'returning' and clear pointer state`
            );
          } finally {
            soundEngine.playCritterPoke = origPoke23;
            diorama23.destroy();
            check(
              (w23L.get('blur')?.size ?? 0) === 0 && (d23L.get('visibilitychange')?.size ?? 0) === 0,
              'CastleDioramaEngine.destroy() must remove blur and visibilitychange listeners'
            );
            globalThis.window.addEventListener = prevWAdd23;
            globalThis.window.removeEventListener = prevWRem23;
            globalThis.document.addEventListener = prevDocAdd23;
            globalThis.document.removeEventListener = prevDocRem23;
            globalThis.document.hidden = prevDocHidden;
          }
        }

        // 4. audio.ts zero-copy prepareSeamlessMusicEntry, eviction outside /studio, SFX mute gate + concurrency <= 6, & biome music mode
        {
          const sr = 48000;
          const totalSamples = sr * 8; // 8 seconds
          const ch0 = new Float32Array(totalSamples);
          const ch1 = new Float32Array(totalSamples);
          const leadPad = 2048;
          const tailPad = 2048;
          for (let i = leadPad; i < totalSamples - tailPad; i++) {
            const val = 0.25 * Math.sin((2 * Math.PI * 220 * i) / sr);
            ch0[i] = val;
            ch1[i] = val;
          }
          const origHeadVal = ch0[leadPad];
          const mockRaw = {
            numberOfChannels: 2,
            length: totalSamples,
            sampleRate: sr,
            duration: totalSamples / sr,
            getChannelData: (c) => (c === 0 ? ch0 : ch1),
          };
          let createBufferCalls = 0;
          const prevCtx = soundEngine.ctx;
          soundEngine.ctx = {
            createBuffer: () => {
              createBufferCalls++;
              throw new Error('createBuffer must NOT be called by prepareSeamlessMusicEntry');
            },
          };
          try {
            const entry = soundEngine.prepareSeamlessMusicEntry(mockRaw);
            check(createBufferCalls === 0, `prepareSeamlessMusicEntry must perform zero createBuffer calls, got ${createBufferCalls}`);
            check(entry.buffer === mockRaw, 'prepareSeamlessMusicEntry must return the exact same raw AudioBuffer reference');
            check(entry.loopStart > 0 && entry.loopStart < 0.1, `Expected trimmed loopStart > 0, got ${entry.loopStart}`);
            check(
              entry.loopEnd > 5.0 && entry.loopEnd < mockRaw.duration - 0.5,
              `Expected trimmed/crossfaded loopEnd < duration, got ${entry.loopEnd}`
            );
            check(
              Number.isFinite(entry.gain) && entry.gain >= 0.55 && entry.gain <= 1.85,
              `Expected valid RMS-leveled gain in [0.55, 1.85], got ${entry.gain}`
            );
            check(
              ch0[leadPad] !== origHeadVal,
              'prepareSeamlessMusicEntry must blend the overlap window in-place on raw channel data'
            );

            // Short buffer (< 6s) fallback
            const shortCh = new Float32Array(sr * 3);
            const shortRaw = {
              numberOfChannels: 1,
              length: sr * 3,
              sampleRate: sr,
              duration: 3,
              getChannelData: () => shortCh,
            };
            const shortEntry = soundEngine.prepareSeamlessMusicEntry(shortRaw);
            check(
              shortEntry.buffer === shortRaw &&
                shortEntry.loopStart === 0 &&
                shortEntry.loopEnd === 3 &&
                shortEntry.gain === 1.0,
              'Short <6s buffer must return unblended { buffer: raw, loopStart: 0, loopEnd: duration, gain: 1.0 }'
            );
          } finally {
            soundEngine.ctx = prevCtx;
          }

          // Music eviction outside /studio vs retention inside /studio + SFX concurrency <= 6 & mute gate
          const prevFetch = globalThis.fetch;
          const prevWinLoc = globalThis.window.location;
          const prevAudioCtx = globalThis.window.AudioContext;
          const prevSoundCtx = soundEngine.ctx;
          const prevMusicBus = soundEngine.musicBus;
          const prevSfxBus = soundEngine.sfxBus;
          const prevNoiseBuf = soundEngine.noiseBuffer;
          const prevSfxPreloaded = soundEngine.sfxPreloaded;
          const prevUserSfxMuted = soundEngine.userSfxMuted;
          const prevUserMusicMuted = soundEngine.userMusicMuted;
          const prevMusicMode = soundEngine.musicMode;
          const prevMusicMap = new Map(soundEngine.musicBuffers);
          const prevSfxMap = new Map(soundEngine.sfxBuffers);

          const makeFakeNode = () => ({
            gain: {
              value: 1,
              setValueAtTime: () => {},
              linearRampToValueAtTime: () => {},
              cancelScheduledValues: () => {},
            },
            threshold: { value: 0 },
            knee: { value: 0 },
            ratio: { value: 0 },
            attack: { value: 0 },
            release: { value: 0 },
            buffer: null,
            loop: false,
            loopStart: 0,
            loopEnd: 0,
            connect: () => {},
            disconnect: () => {},
            start: () => {},
            stop: () => {},
          });
          class FakeAudioContext {
            constructor() {
              this.state = 'running';
              this.sampleRate = 48000;
              this.currentTime = 0;
              this.destination = {};
            }
            createDynamicsCompressor() { return makeFakeNode(); }
            createGain() { return makeFakeNode(); }
            createBufferSource() { return makeFakeNode(); }
            createBuffer(_ch, len, srVal) {
              const arr = new Float32Array(len);
              return {
                numberOfChannels: 1,
                length: len,
                sampleRate: srVal,
                duration: len / srVal,
                getChannelData: () => arr,
              };
            }
            async decodeAudioData() {
              const len = 48000 * 7;
              const arr = new Float32Array(len).fill(0.15);
              return {
                numberOfChannels: 1,
                length: len,
                sampleRate: 48000,
                duration: 7,
                getChannelData: () => arr,
              };
            }
            resume() { return Promise.resolve(); }
            suspend() { return Promise.resolve(); }
            close() { return Promise.resolve(); }
          }

          let activeFetches = 0;
          let peakFetchConcurrency = 0;
          let sfxFetchCount = 0;
          const flushMicrotasks = () => new Promise((r) => setTimeout(r, 12));

          globalThis.window.AudioContext = FakeAudioContext;
          globalThis.fetch = async (url) => {
            activeFetches++;
            if (activeFetches > peakFetchConcurrency) peakFetchConcurrency = activeFetches;
            if (String(url).includes('sfx_')) sfxFetchCount++;
            await new Promise((r) => setTimeout(r, 2));
            activeFetches--;
            return {
              ok: true,
              headers: new Map([['content-type', 'audio/mpeg']]),
              arrayBuffer: async () => new ArrayBuffer(16),
            };
          };

          try {
            soundEngine.ctx = null;
            soundEngine.musicBus = null;
            soundEngine.sfxBus = null;
            soundEngine.musicBuffers.clear();
            soundEngine.sfxBuffers.clear();
            soundEngine.sfxPreloaded = false;

            // Outside /studio: load 'sylvan', then 'solar' -> only 1 decoded music buffer kept
            globalThis.window.location = { pathname: '/', search: '' };
            soundEngine.setUserMusicMuted(true);
            soundEngine.setUserSfxMuted(true);
            soundEngine.musicMode = 'sylvan';
            await soundEngine.loadMusicSample('sylvan');
            check(soundEngine.musicBuffers.has('sylvan'), 'Expected sylvan music cached after load');
            soundEngine.musicMode = 'solar';
            await soundEngine.loadMusicSample('solar');
            check(
              soundEngine.musicBuffers.size === 1 &&
                soundEngine.musicBuffers.has('solar') &&
                !soundEngine.musicBuffers.has('sylvan'),
              `Outside /studio, musicBuffers must evict prior track (size=${soundEngine.musicBuffers.size}, keys=${JSON.stringify([...soundEngine.musicBuffers.keys()])})`
            );

            // Inside /studio: retain multiple tracks
            globalThis.window.location = { pathname: '/studio', search: '' };
            soundEngine.musicMode = 'sylvan';
            await soundEngine.loadMusicSample('sylvan');
            soundEngine.musicMode = 'orcs';
            await soundEngine.loadMusicSample('orcs');
            check(
              soundEngine.musicBuffers.size >= 3 &&
                soundEngine.musicBuffers.has('solar') &&
                soundEngine.musicBuffers.has('sylvan') &&
                soundEngine.musicBuffers.has('orcs'),
              `Inside /studio, multi-track music cache must be retained (keys=${JSON.stringify([...soundEngine.musicBuffers.keys()])})`
            );

            // SFX preload gated on !userSfxMuted
            sfxFetchCount = 0;
            soundEngine.sfxPreloaded = false;
            soundEngine.setUserSfxMuted(true);
            soundEngine.unlock();
            await flushMicrotasks();
            check(sfxFetchCount === 0, `unlock() with userSfxMuted=true must trigger 0 SFX fetches, got ${sfxFetchCount}`);

            // Unmute SFX -> immediate UI SFX + trickle-decode completion (no 51-clip synchronous storm)
            activeFetches = 0;
            peakFetchConcurrency = 0;
            soundEngine.sfxBuffers.clear();
            soundEngine.sfxPreloaded = false;
            soundEngine.setUserSfxMuted(false);
            soundEngine.unlock();
            await flushMicrotasks();
            check(
              soundEngine.sfxBuffers.has('ui_click') &&
                soundEngine.sfxBuffers.has('scroll_open') &&
                soundEngine.sfxBuffers.has('ui_deny') &&
                soundEngine.sfxBuffers.size < 51,
              `unlock() must decode UI SFX immediately without launching a 51-clip synchronous storm (size=${soundEngine.sfxBuffers.size})`
            );
            for (let wait = 0; wait < 140 && soundEngine.sfxBuffers.size < 51; wait++) {
              await new Promise((r) => setTimeout(r, 25));
            }
            check(
              sfxFetchCount === 51 &&
                soundEngine.sfxBuffers.size === 51 &&
                peakFetchConcurrency >= 1 &&
                peakFetchConcurrency <= 4,
              `SFX trickle preload concurrency expected in [1, 4] across 51 samples, got peak=${peakFetchConcurrency}, count=${sfxFetchCount}, size=${soundEngine.sfxBuffers.size}`
            );
          } finally {
            soundEngine.sfxPreloadGeneration++;
            soundEngine.stopSynthMusicLoop();
            soundEngine.stopSampleMusic();
            soundEngine.ctx = prevSoundCtx;
            soundEngine.musicBus = prevMusicBus;
            soundEngine.sfxBus = prevSfxBus;
            soundEngine.noiseBuffer = prevNoiseBuf;
            soundEngine.sfxPreloaded = prevSfxPreloaded;
            soundEngine.userSfxMuted = prevUserSfxMuted;
            soundEngine.userMusicMuted = prevUserMusicMuted;
            soundEngine.musicMode = prevMusicMode;
            soundEngine.musicBuffers.clear();
            for (const [k, v] of prevMusicMap.entries()) soundEngine.musicBuffers.set(k, v);
            soundEngine.sfxBuffers.clear();
            for (const [k, v] of prevSfxMap.entries()) soundEngine.sfxBuffers.set(k, v);
            globalThis.fetch = prevFetch;
            globalThis.window.location = prevWinLoc;
            globalThis.window.AudioContext = prevAudioCtx;
          }

          // ExpeditionEngine sets music mode to this.def.enemyFactionId (not monarch's 'crownward')
          const recordedModes = [];
          const origSetMusicMode = soundEngine.setMusicMode;
          soundEngine.setMusicMode = (m) => recordedModes.push(m);
          try {
            for (const expId of WORLD_ORDER) {
              const sBiome = createDefaultSave();
              sBiome.equippedCommander = 'monarch';
              const { engine: engBiome } = createHeadlessEngine(ExpeditionEngine, sBiome, expId, 1);
              engBiome.destroy();
              check(
                recordedModes[recordedModes.length - 1] === EXPEDITIONS[expId].enemyFactionId,
                `${expId} with Monarch must setMusicMode('${EXPEDITIONS[expId].enemyFactionId}'), got '${recordedModes[recordedModes.length - 1]}'`
              );
            }
          } finally {
            soundEngine.setMusicMode = origSetMusicMode;
          }
        }

        // 5. generateLaneWave lockedLane rules, live lane locking, lanesOpenedBanner & 4 Arena Mechanics
        check(
          getLockedLaneForWave('elven_greatwood', 1) === 1 &&
            getLockedLaneForWave('elven_greatwood', 2) === 1 &&
            getLockedLaneForWave('elven_greatwood', 3) === null &&
            getLockedLaneForWave('spartan_sun_gorge', 1) === 0 &&
            getLockedLaneForWave('spartan_sun_gorge', 2) === null &&
            getLockedLaneForWave('orc_war_marsh', 1) === null &&
            getLockedLaneForWave('wizard_ember_spire', 1) === null,
          'getLockedLaneForWave mismatch across worlds'
        );

        for (const [expId, w, expLocked] of [
          ['elven_greatwood', 1, 1],
          ['elven_greatwood', 2, 1],
          ['elven_greatwood', 3, null],
          ['spartan_sun_gorge', 1, 0],
          ['spartan_sun_gorge', 2, null],
          ['orc_war_marsh', 1, null],
          ['wizard_ember_spire', 1, null],
        ]) {
          const gw = generateLaneWave(expId, w);
          check(gw.lockedLane === expLocked, `${expId} W${w} lockedLane expected ${expLocked}, got ${gw.lockedLane}`);
          if (expLocked !== null) {
            check(
              gw.clusters.every((c) => c.lane !== expLocked),
              `${expId} W${w} must have zero spawns on locked lane ${expLocked}: ${JSON.stringify(gw.clusters)}`
            );
          }
        }

        // Live lockedLane & lanesOpenedBanner checks
        {
          const sLock = createDefaultSave();
          sLock.equippedDeck = ['guard', 'human_shrine', 'arrow_rain', 'frost_nova', 'squire_trio'];
          const { engine: engW1, getHud: hudW1 } = createHeadlessEngine(ExpeditionEngine, sLock, 'elven_greatwood', 1);
          try {
            const h1 = hudW1();
            check(h1.lockedLane === 1 && h1.lanesOpenedBanner === null, 'Elven W1 must lock lane 1 with no lanesOpenedBanner');
            check(engW1.canDeployCardAt('guard', 600, 860) === false, 'Elven W1 must reject unit drop in locked Right Lane');
            check(engW1.canDeployCardAt('human_shrine', 600, 860) === false, 'Elven W1 must reject building drop in locked Right Lane');
            check(engW1.canDeployCardAt('guard', 424, 900) === true, 'Elven W1 must accept center-Keep tolerance x <= 424');
            check(engW1.canDeployCardAt('guard', 425, 900) === false, 'Elven W1 must reject x > 424');
            check(engW1.canDeployCardAt('arrow_rain', 600, 500) === true, 'Elven W1 must allow spells in locked Right Lane');

            engW1.mana = 10;
            engW1.hand = ['guard', 'human_shrine', 'arrow_rain', 'frost_nova'];
            check(engW1.tryDeployCardAt(0, 424, 900) === true, 'Deploying guard at tolerance x=424 must succeed');
            const clampedGuard = engW1.units.find((u) => u.team === 'player');
            check(
              clampedGuard && clampedGuard.lane === 0 && clampedGuard.x <= 412,
              `Clamped guard on W1 must have lane=0 and x<=412, got lane=${clampedGuard?.lane}, x=${clampedGuard?.x}`
            );

            engW1.beginWave(3);
            const h3 = hudW1();
            check(
              h3.lockedLane === null && h3.lanesOpenedBanner?.title === 'BOTH LANES OPEN!',
              `Elven W3 must unlock both lanes and emit BOTH LANES OPEN! banner, got ${JSON.stringify(h3.lanesOpenedBanner)}`
            );
            stepSim(engW1, 2.7, 0.05);
            check(hudW1().lanesOpenedBanner === null, 'lanesOpenedBanner must expire after 2.6s');
          } finally {
            engW1.destroy();
          }

          const { engine: engS1, getHud: hudS1 } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'spartan_sun_gorge', 1);
          try {
            check(hudS1().lockedLane === 0 && hudS1().lanesOpenedBanner === null, 'Spartan W1 must lock lane 0');
            check(engS1.canDeployCardAt('guard', 240, 860) === false, 'Spartan W1 must reject unit drop in locked Left Lane');
            check(engS1.canDeployCardAt('guard', 416, 900) === true, 'Spartan W1 must accept center-Keep tolerance x >= 416');
            check(engS1.canDeployCardAt('guard', 415, 900) === false, 'Spartan W1 must reject x < 416');
            check(engS1.canDeployCardAt('arrow_rain', 240, 500) === true, 'Spartan W1 must allow spells in locked Left Lane');

            engS1.beginWave(2);
            check(
              hudS1().lockedLane === null && hudS1().lanesOpenedBanner?.title === 'BOTH LANES OPEN!',
              'Spartan W2 must unlock both lanes and emit BOTH LANES OPEN! banner'
            );
          } finally {
            engS1.destroy();
          }
        }

        // Verify all 4 arenaMechanic definitions & deterministic runtime behavior
        const expectedMechanics = {
          elven_greatwood: 'sylvan_glade',
          spartan_sun_gorge: 'solar_beam',
          orc_war_marsh: 'marsh_mire',
          wizard_ember_spire: 'arcane_leyline',
        };
        for (const [expId, mechId] of Object.entries(expectedMechanics)) {
          const def = EXPEDITIONS[expId];
          check(
            def.arenaMechanic?.id === mechId &&
              def.arenaMechanic.name.length > 0 &&
              def.arenaMechanic.desc.length > 0,
            `${expId} missing valid arenaMechanic '${mechId}'`
          );
          const { engine, getHud } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), expId, 1);
          try {
            const ws = getHud().waveScaling;
            check(
              ws.arenaMechanicName === def.arenaMechanic.name &&
                ws.arenaMechanicDesc === def.arenaMechanic.desc,
              `${expId} HUD waveScaling must expose arenaMechanicName & arenaMechanicDesc`
            );
          } finally {
            engine.destroy();
          }
        }

        // 5a. Sylvan Glade Breeze ('ally' vs 'both': enemy +18% speed, +3%/s heal, boss +1.5%/s half-heal)
        {
          const { engine: engG } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'elven_greatwood', 3);
          try {
            engG.pendingSpawns = [];
            engG.units = [];
            engG.spawnEnemyUnit(1, 'orc');
            engG.units[0].hp = 99999;
            engG.units[0].stunTimer = 999;

            engG.gladeTimer = 0.05;
            engG.updateArenaMechanics(0.1);
            check(engG.gladeActiveTimer > 6.5, `Sylvan Glade must activate after timer expires, got ${engG.gladeActiveTimer}`);
            check(
              engG.gladeMode === 'ally' || engG.gladeMode === 'both',
              `Sylvan Glade gladeMode must be 'ally' or 'both', got ${engG.gladeMode}`
            );

            const gx = engG.getLaneX(engG.gladeLane, 760);
            const gStats = getCardStatsAtLevel('guard', 1);
            engG.spawnPlayerCardUnits('guard', engG.gladeLane, gx, 760, { ...gStats, spawnCount: 1 }, true);
            engG.spawnPlayerCardUnits('guard', engG.gladeLane, gx, 940, { ...gStats, spawnCount: 1 }, true);
            engG.spawnEnemyUnit(engG.gladeLane, 'orc');
            engG.spawnEnemyUnit(engG.gladeLane, 'boss');
            engG.spawnEnemyUnit(engG.gladeLane, 'orc');

            const players = engG.units.filter((u) => u.team === 'player');
            const insideU = players[0];
            const outsideU = players[1];
            const enemies = engG.units.filter((u) => u.team === 'enemy');
            const enemyIn = enemies[1];
            const bossIn = enemies[2];
            const enemyOut = enemies[3];

            insideU.x = gx; insideU.y = 760; insideU.maxHp = 1000; insideU.hp = 500;
            outsideU.x = gx; outsideU.y = 940; outsideU.maxHp = 1000; outsideU.hp = 500;
            enemyIn.x = gx; enemyIn.y = 760; enemyIn.maxHp = 1000; enemyIn.hp = 500;
            bossIn.x = gx; bossIn.y = 760; bossIn.maxHp = 1000; bossIn.hp = 500; bossIn.isBoss = true;
            enemyOut.x = gx; enemyOut.y = 940; enemyOut.maxHp = 1000; enemyOut.hp = 500;
            enemyIn.speed = enemyOut.speed;

            // Mode 'ally': allies heal & speed up, enemies inside do NOT heal or speed up
            engG.gladeMode = 'ally';
            engG.rebuildUnitCaches();
            engG.updateArenaMechanics(1.0);
            check(
              Math.abs(insideU.hp - 530) < 0.01 &&
                outsideU.hp === 500 &&
                enemyIn.hp === 500 &&
                bossIn.hp === 500,
              `Sylvan Glade 'ally' expected ally inside 530, outside 500, enemies 500, got in=${insideU.hp}, enemyIn=${enemyIn.hp}, bossIn=${bossIn.hp}`
            );
            const yBeforeIn = insideU.y;
            const yBeforeOut = outsideU.y;
            engG.moveUnitToward(insideU, gx, 200, 0.2, 1);
            engG.moveUnitToward(outsideU, gx, 200, 0.2, 1);
            check(
              Math.abs((yBeforeIn - insideU.y) / Math.max(0.001, yBeforeOut - outsideU.y) - 1.18) < 0.01,
              'Sylvan Glade ally inside speed boost expected 1.18x'
            );
            const eyAllyIn0 = enemyIn.y;
            const eyAllyOut0 = enemyOut.y;
            engG.moveUnitToward(enemyIn, gx, 1100, 0.2, 1);
            engG.moveUnitToward(enemyOut, gx, 1100, 0.2, 1);
            check(
              Math.abs((enemyIn.y - eyAllyIn0) / Math.max(0.001, enemyOut.y - eyAllyOut0) - 1.0) < 0.01,
              `Sylvan Glade 'ally' must NOT speed up enemies inside`
            );

            // Mode 'both': enemies inside gain +18% speed, +3%/s heal, boss +1.5%/s half-heal
            engG.gladeMode = 'both';
            engG.gladeActiveTimer = 5.0;
            enemyIn.x = gx; enemyIn.y = 760; enemyIn.hp = 500;
            bossIn.x = gx; bossIn.y = 760; bossIn.hp = 500;
            enemyOut.x = gx; enemyOut.y = 940; enemyOut.hp = 500;
            engG.updateArenaMechanics(1.0);
            check(
              Math.abs(enemyIn.hp - 530) < 0.01 &&
                Math.abs(bossIn.hp - 515) < 0.01 &&
                enemyOut.hp === 500,
              `Sylvan Glade 'both' expected normal enemy +30 HP (530), boss half-heal +15 HP (515), outside 500, got enemyIn=${enemyIn.hp}, bossIn=${bossIn.hp}, enemyOut=${enemyOut.hp}`
            );
            const eyBothIn0 = enemyIn.y;
            const eyBothOut0 = enemyOut.y;
            engG.moveUnitToward(enemyIn, gx, 1100, 0.2, 1);
            engG.moveUnitToward(enemyOut, gx, 1100, 0.2, 1);
            check(
              Math.abs((enemyIn.y - eyBothIn0) / Math.max(0.001, enemyOut.y - eyBothOut0) - 1.18) < 0.01,
              `Sylvan Glade 'both' enemy inside speed boost expected 1.18x`
            );
          } finally {
            engG.destroy();
          }
        }

        // 5b. Solar Obelisk Beam (y=565 mid-bridge, 2.2s telegraph -> 1.2s strike, floating -dmg/+20% DMG!, no duplicate foot ellipse)
        {
          const expEngineSrc23 = await fs.readFile(path.join(ROOT_DIR, 'src/game/expeditionEngine.ts'), 'utf8');
          const drawUnitsSrc23 = expEngineSrc23.match(/private drawUnits[\s\S]*?(?=\n  private drawKOUnits)/)?.[0] ?? '';
          check(
            drawUnitsSrc23.includes('solarDmgBuffTimer > 0') &&
              !/solarDmgBuffTimer[\s\S]{0,180}ctx\.ellipse/.test(drawUnitsSrc23),
            'drawUnits() must render rising sun-motes instead of a duplicate golden foot ellipse on solarDmgBuffTimer'
          );

          const { engine: engSol } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'spartan_sun_gorge', 2);
          try {
            engSol.pendingSpawns = [];
            engSol.units = [];
            engSol.spawnEnemyUnit(0, 'orc');
            const foe = engSol.units[0];
            const sx = engSol.getLaneX(0, 565);
            foe.x = sx;
            foe.y = 565;
            foe.lane = 0;
            foe.maxHp = 1000;
            foe.hp = 1000;
            foe.armorPct = 0;

            engSol.spawnPlayerCardUnits('guard', 0, sx, 565, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
            const ally = engSol.units.find((u) => u.team === 'player');
            ally.x = sx;
            ally.y = 565;
            const origDmg = ally.damage;

            engSol.rebuildUnitCaches();
            engSol.solarTimer = 0.05;
            engSol.updateArenaMechanics(0.1);
            check(engSol.solarTelegraphTimer > 2.0, `Solar Beam must enter 2.2s telegraph, got ${engSol.solarTelegraphTimer}`);
            check(foe.hp === 1000, 'Enemy must take 0 damage during Solar Beam telegraph');

            engSol.particles = [];
            engSol.updateArenaMechanics(2.25);
            check(engSol.solarStrikeTimer > 1.0, `Solar Beam must transition to 1.2s strike, got ${engSol.solarStrikeTimer}`);

            // Multiple ticks during strike: enemy struck ONCE for 14% Max HP (140), ally buffed + floating callouts once
            engSol.updateArenaMechanics(0.1);
            engSol.updateArenaMechanics(0.1);
            engSol.updateArenaMechanics(0.1);
            check(
              foe.hp === 860,
              `Solar Strike at y=565 must damage each enemy inside once for 14% Max HP (1000 -> 860), got ${foe.hp}`
            );
            check(
              ally.solarDmgBuffTimer >= 2.8 && ally.damage === origDmg,
              `Solar Strike must grant solarDmgBuffTimer without mutating u.damage (timer=${ally.solarDmgBuffTimer}, dmg=${ally.damage}/${origDmg})`
            );
            const enemyDmgCallouts = engSol.particles.filter((p) => p.text === '-140');
            const allyBuffCallouts = engSol.particles.filter((p) => p.text === '+20% DMG!');
            check(
              enemyDmgCallouts.length === 1 && allyBuffCallouts.length === 1,
              `Solar Strike at y=565 must emit floating -140 and +20% DMG! callouts once each (got -140:${enemyDmgCallouts.length}, +20% DMG!:${allyBuffCallouts.length})`
            );
          } finally {
            engSol.destroy();
          }
        }

        // 5c. Marsh Mire (BOTH pill + Amber dashed ring) & ALLY Volatile Goblin Keg
        {
          const expEngineSrc23 = await fs.readFile(path.join(ROOT_DIR, 'src/game/expeditionEngine.ts'), 'utf8');
          const drawMechGroundSrc23 = expEngineSrc23.match(/private drawArenaMechanicsGround[\s\S]*?(?=\n  private drawVolatileKeg)/)?.[0] ?? '';
          const drawKegSrc23 = expEngineSrc23.match(/private drawVolatileKeg[\s\S]*?(?=\n  private drawArenaMechanicsOverlay)/)?.[0] ?? '';
          check(
            drawMechGroundSrc23.includes("'BOTH · MIRE -22% SPD'") &&
              drawMechGroundSrc23.includes('rgba(251, 191, 36, 0.85)') &&
              drawKegSrc23.includes('rgba(79, 209, 138, 0.92)'),
            'Marsh Mire must draw BOTH pill & Amber dashed ring and Volatile Keg must draw Green ALLY double ring'
          );

          const { engine: engM } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'orc_war_marsh', 1);
          try {
            check(
              Boolean(engM.volatileKeg) && !engM.volatileKeg.exploded && engM.volatileKeg.y === 560,
              `Orc War-Marsh W1 must spawn Volatile Keg at y=560`
            );
            engM.pendingSpawns = [];
            engM.units = [];
            const mireX = engM.getLaneX(0, 670);
            const gStats = getCardStatsAtLevel('guard', 1);
            const stagStats = getCardStatsAtLevel('elf_stag', 1);
            engM.spawnPlayerCardUnits('guard', 0, mireX, 670, { ...gStats, spawnCount: 1 }, true);
            engM.spawnPlayerCardUnits('guard', 0, mireX, 900, { ...gStats, spawnCount: 1 }, true);
            engM.spawnPlayerCardUnits('elf_stag', 0, mireX, 670, { ...stagStats, spawnCount: 1 }, true);
            engM.spawnPlayerCardUnits('elf_stag', 0, mireX, 900, { ...stagStats, spawnCount: 1 }, true);
            engM.spawnEnemyUnit(0, 'orc');
            engM.spawnEnemyUnit(0, 'orc');
            const [gIn, gOut, sIn, sOut, eMireIn, eMireOut] = engM.units;
            gIn.x = mireX; gIn.y = 670;
            gOut.x = mireX; gOut.y = 900;
            sIn.x = mireX; sIn.y = 670;
            sOut.x = mireX; sOut.y = 900;
            eMireIn.x = mireX; eMireIn.y = 670; eMireIn.speed = eMireOut.speed;
            eMireOut.x = mireX; eMireOut.y = 900;

            const gInY0 = gIn.y; const gOutY0 = gOut.y;
            const sInY0 = sIn.y; const sOutY0 = sOut.y;
            const eInY0 = eMireIn.y; const eOutY0 = eMireOut.y;
            engM.moveUnitToward(gIn, mireX, 200, 0.2, 1);
            engM.moveUnitToward(gOut, mireX, 200, 0.2, 1);
            engM.moveUnitToward(sIn, mireX, 200, 0.2, 1);
            engM.moveUnitToward(sOut, mireX, 200, 0.2, 1);
            engM.moveUnitToward(eMireIn, mireX, 1100, 0.2, 1);
            engM.moveUnitToward(eMireOut, mireX, 1100, 0.2, 1);
            const gRatio = (gInY0 - gIn.y) / (gOutY0 - gOut.y);
            const sRatio = (sInY0 - sIn.y) / (sOutY0 - sOut.y);
            const eRatio = (eMireIn.y - eInY0) / (eMireOut.y - eOutY0);
            check(
              Math.abs(gRatio - 0.78) < 0.01 && Math.abs(sRatio - 1.0) < 0.01 && Math.abs(eRatio - 0.78) < 0.01,
              `Marsh Mire expected 0.78x speed for both ground sides & 1.0x for ignoresRiver, got g=${gRatio.toFixed(4)}, s=${sRatio.toFixed(4)}, e=${eRatio.toFixed(4)}`
            );

            // Detonate Volatile Keg -> 95px AoE splash + knockback on enemies
            engM.units = [];
            engM.spawnEnemyUnit(engM.volatileKeg.lane, 'orc');
            const kegFoe = engM.units[0];
            kegFoe.x = engM.volatileKeg.x + 40;
            kegFoe.y = engM.volatileKeg.y;
            kegFoe.maxHp = 2000;
            kegFoe.hp = 2000;
            kegFoe.armorPct = 0;
            kegFoe.kbVy = 0;
            engM.rebuildUnitCaches();
            engM.damageVolatileKeg(engM.volatileKeg.hp + 10, 'slash');
            const expKegDmg = Math.round(95 + 1 * 18);
            check(
              engM.volatileKeg.exploded === true &&
                kegFoe.hp === 2000 - expKegDmg &&
                kegFoe.kbVy < 0,
              `Volatile Keg detonation expected exploded=true, dmg=${expKegDmg}, kbVy<0, got hp=${kegFoe.hp}, kbVy=${kegFoe.kbVy}`
            );

            // Boss & Miniboss waves must NOT spawn Volatile Keg
            engM.beginWave(5);
            check(engM.volatileKeg === null, 'Orc War-Marsh W5 Miniboss must not spawn Volatile Keg');
            engM.beginWave(10);
            check(engM.volatileKeg === null, 'Orc War-Marsh W10 Boss must not spawn Volatile Keg');
          } finally {
            engM.destroy();
          }
        }

        // 5d. Arcane Leyline Overcharge ('ally' vs 'both', zero y=780 pill, +0.35/s Mana player-only, enemy +35% Haste/Armor on 'both')
        {
          const expEngineSrc23 = await fs.readFile(path.join(ROOT_DIR, 'src/game/expeditionEngine.ts'), 'utf8');
          check(
            !expEngineSrc23.includes('drawLaneBuffPill'),
            'expeditionEngine.ts must remove overlapping y=780 drawLaneBuffPill method & calls'
          );

          const { engine: engArc } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'wizard_ember_spire', 1);
          try {
            engArc.pendingSpawns = [];
            engArc.units = [];
            engArc.spawnEnemyUnit(0, 'orc');
            engArc.units[0].hp = 99999;
            engArc.units[0].stunTimer = 999;

            const baseRegen = engArc.getManaRegenRate();
            engArc.leylineTimer = 0.05;
            engArc.updateArenaMechanics(0.1); // Triggers cycle 0 -> lane 0 (HASTE)
            check(engArc.leylineSurgeTimer > 5.5 && engArc.leylineLane === 0, 'Leyline first surge must activate on Lane 0 (HASTE)');

            const l0x = engArc.getLaneX(0, 740);
            const gStats = getCardStatsAtLevel('guard', 1);
            engArc.spawnPlayerCardUnits('guard', 0, l0x, 740, { ...gStats, spawnCount: 1 }, true);
            engArc.spawnPlayerCardUnits('guard', 0, l0x, 940, { ...gStats, spawnCount: 1 }, true);
            engArc.spawnEnemyUnit(0, 'orc');
            engArc.spawnEnemyUnit(0, 'orc');
            const [, uIn, uOut, foeIn, foeOut] = engArc.units;
            uIn.x = l0x; uIn.y = 740;
            uOut.x = l0x; uOut.y = 940;
            foeIn.x = l0x; foeIn.y = 740; foeIn.speed = foeOut.speed;
            foeOut.x = l0x; foeOut.y = 940;

            // Player inside -> +0.35/s Mana + 1.35x Haste
            engArc.leylineMode = 'ally';
            engArc.rebuildUnitCaches();
            engArc.updateArenaMechanics(0.05);
            check(
              engArc.leylinePlayerInside === true &&
                Math.abs(engArc.getManaRegenRate() - (baseRegen + 0.35)) < 0.001,
              `Arcane Leyline occupied by player must add +0.35/s mana regen (${baseRegen} -> ${engArc.getManaRegenRate()})`
            );
            const yIn0 = uIn.y; const yOut0 = uOut.y;
            engArc.moveUnitToward(uIn, l0x, 200, 0.2, 1);
            engArc.moveUnitToward(uOut, l0x, 200, 0.2, 1);
            check(
              Math.abs((yIn0 - uIn.y) / Math.max(0.001, yOut0 - uOut.y) - 1.35) < 0.01,
              'Arcane Leyline player Haste surge expected 1.35x speed'
            );

            // In 'ally' mode, enemy inside Haste surge gets 1.0x (no surge speed bonus)
            const fyAllyIn0 = foeIn.y; const fyAllyOut0 = foeOut.y;
            engArc.moveUnitToward(foeIn, l0x, 1100, 0.2, 1);
            engArc.moveUnitToward(foeOut, l0x, 1100, 0.2, 1);
            check(
              Math.abs((foeIn.y - fyAllyIn0) / Math.max(0.001, foeOut.y - fyAllyOut0) - 1.0) < 0.01,
              `Arcane Leyline 'ally' Haste surge must NOT boost enemy speed`
            );

            // Move player out, leave enemy inside, switch to 'both': +0.35/s Mana MUST stay player-only, enemy gets +35% Haste
            uIn.y = 940;
            engArc.leylineMode = 'both';
            engArc.updateArenaMechanics(0.05);
            check(
              engArc.leylinePlayerInside === false &&
                Math.abs(engArc.getManaRegenRate() - baseRegen) < 0.001,
              `Arcane Leyline +0.35/s Mana must stay player-only even when enemy stands inside 'both' rune`
            );
            foeIn.y = 740; foeOut.y = 940;
            const fyBothIn0 = foeIn.y; const fyBothOut0 = foeOut.y;
            engArc.moveUnitToward(foeIn, l0x, 1100, 0.2, 1);
            engArc.moveUnitToward(foeOut, l0x, 1100, 0.2, 1);
            check(
              Math.abs((foeIn.y - fyBothIn0) / Math.max(0.001, foeOut.y - fyBothOut0) - 1.35) < 0.01,
              `Arcane Leyline 'both' Haste surge must boost enemy inside by 1.35x`
            );

            // Second cycle -> lane 1 (WARD: +35% DR, capped at 0.65 total armor)
            engArc.leylineSurgeTimer = 0;
            engArc.leylineTimer = 0.05;
            engArc.updateArenaMechanics(0.1);
            check(engArc.leylineLane === 1, 'Leyline second surge must alternate to Lane 1 (WARD)');
            const l1x = engArc.getLaneX(1, 740);
            uIn.x = l1x; uIn.y = 740; uIn.lane = 1;
            uIn.maxHp = 1000; uIn.hp = 1000; uIn.shieldHp = 0; uIn.firstHitShield = false; uIn.armorPct = 0.4;
            engArc.damageUnit(uIn, 100);
            const dmgWardCap = Math.round(1000 - uIn.hp);
            check(
              dmgWardCap === 35,
              `Arcane Leyline Ward (0.40 base + 0.35 surge -> 0.65 cap) on 100 raw dmg expected 35, got ${dmgWardCap}`
            );

            // Enemy inside Ward rune: 'ally' gives only passive 0.15 Ward (85 dmg), 'both' adds +0.35 Ward (50 dmg)
            foeIn.x = l1x; foeIn.y = 740; foeIn.lane = 1;
            foeIn.maxHp = 1000; foeIn.hp = 1000; foeIn.shieldHp = 0; foeIn.firstHitShield = false; foeIn.armorPct = 0;
            engArc.leylineMode = 'ally';
            engArc.damageUnit(foeIn, 100);
            check(
              Math.round(1000 - foeIn.hp) === 85,
              `Arcane Leyline 'ally' Ward must NOT grant +35% Armor to enemies (expected 85 dmg, got ${1000 - foeIn.hp})`
            );
            foeIn.hp = 1000;
            engArc.leylineMode = 'both';
            engArc.damageUnit(foeIn, 100);
            check(
              Math.round(1000 - foeIn.hp) === 50,
              `Arcane Leyline 'both' Ward must grant +35% Armor to enemies (0.15 passive + 0.35 surge -> 50 dmg, got ${1000 - foeIn.hp})`
            );
          } finally {
            engArc.destroy();
          }
        }

        // 6. Deterministic 80-unit x 300-tick headless stress benchmark (< 2.5ms/tick, zero NaN/OOB)
        {
          const stressSave = createDefaultSave();
          stressSave.equippedDeck = ['guard', 'squire_trio', 'spartan_hoplites', 'elf_archer', 'wiz_pyro', 'royal_cleric', 'orc_brute', 'crossbow'];
          const { engine: engStress } = createHeadlessEngine(ExpeditionEngine, stressSave, 'orc_war_marsh', 20);
          try {
            engStress.pendingSpawns = [];
            engStress.units = [];
            const playerPool = ['guard', 'squire_trio', 'spartan_hoplites', 'elf_archer', 'wiz_pyro', 'orc_brute', 'crossbow'];
            for (let i = 0; i < 40; i++) {
              const cid = playerPool[i % playerPool.length];
              const lane = i % 2;
              const x = engStress.getLaneX(lane, 760 + (i % 5) * 45) + ((i % 3) - 1) * 28;
              const y = 760 + (i % 5) * 45;
              engStress.spawnPlayerCardUnits(cid, lane, x, y, { ...getCardStatsAtLevel(cid, 3), spawnCount: 1 }, true);
            }
            const enemyKinds = ['goblin', 'archer', 'orc', 'goblin'];
            for (let i = 0; i < 40; i++) {
              const lane = i % 2;
              engStress.spawnEnemyUnit(lane, enemyKinds[i % enemyKinds.length]);
              const foe = engStress.units[engStress.units.length - 1];
              foe.x = engStress.getLaneX(lane, 340 + (i % 5) * 45) + ((i % 3) - 1) * 28;
              foe.y = 340 + (i % 5) * 45;
            }
            for (const u of engStress.units) {
              u.hp = 50000;
              u.maxHp = 50000;
            }
            engStress.gateHp = 500000;
            engStress.gateMaxHp = 500000;
            engStress.keepHp = 500000;
            engStress.keepMaxHp = 500000;
            check(engStress.units.length === 80, `Stress test expected 80 spawned units, got ${engStress.units.length}`);

            const t0 = performance.now();
            for (let tick = 0; tick < 300; tick++) {
              engStress.updateSimulation(1 / 30);
            }
            const elapsedMs = performance.now() - t0;
            const avgMsPerTick = elapsedMs / 300;
            advise(`80-unit x 300-tick benchmark: total=${elapsedMs.toFixed(2)}ms, avg=${avgMsPerTick.toFixed(4)}ms/tick, alive=${engStress.units.length}`);
            check(
              avgMsPerTick < 2.5,
              `80-unit x 300-tick avg ${avgMsPerTick.toFixed(4)}ms/tick exceeded 2.5ms/tick budget`
            );
            for (const u of engStress.units) {
              check(
                Number.isFinite(u.x) &&
                  Number.isFinite(u.y) &&
                  u.x >= 90 &&
                  u.x <= 750 &&
                  u.y >= 190 &&
                  u.y <= 1250,
                `Stress unit id=${u.id} out-of-bounds or NaN: (${u.x}, ${u.y})`
              );
            }
          } finally {
            engStress.destroy();
          }
        }

        // 7. Gate-2 repair regressions: Cleric cross-team heal guard, SFX preload generation race, Volatile Keg targeting & CSS top-right wrap alignment
        // 7a. royal_cleric never heals injured enemies & p.isHeal ignores cross-team targets
        {
          const saveCleric = createDefaultSave();
          saveCleric.equippedDeck = ['royal_cleric', 'guard', 'squire_trio', 'arrow_rain', 'frost_nova'];
          const { engine: engC } = createHeadlessEngine(ExpeditionEngine, saveCleric, 'elven_greatwood', 3);
          try {
            engC.pendingSpawns = [];
            engC.units = [];
            const clericStats = getCardStatsAtLevel('royal_cleric', 1);
            engC.spawnPlayerCardUnits('royal_cleric', 0, 210, 760, { ...clericStats, spawnCount: 1 }, true);
            const cleric = engC.units[0];
            cleric.attackCd = 0;
            engC.spawnEnemyUnit(0, 'orc');
            const injuredFoe = engC.units[1];
            injuredFoe.x = 210;
            injuredFoe.y = 700;
            injuredFoe.maxHp = 1000;
            injuredFoe.hp = 500;
            injuredFoe.stunTimer = 999;

            stepSim(engC, 1.0, 0.05);
            check(
              injuredFoe.hp <= 500,
              `royal_cleric with no injured allies must never heal an injured enemy (500 -> ${injuredFoe.hp})`
            );
            check(
              !engC.projectiles.some((p) => p.isHeal && p.targetUnitId === injuredFoe.id),
              'royal_cleric must never spawn an isHeal projectile targeting an enemy'
            );

            // Direct cross-team p.isHeal projectile guard
            const hpBeforeCrossHeal = injuredFoe.hp;
            engC.projectiles.push({
              team: 'player',
              x: injuredFoe.x,
              y: injuredFoe.y,
              startX: cleric.x,
              startY: cleric.y,
              targetX: injuredFoe.x,
              targetY: injuredFoe.y,
              targetUnitId: injuredFoe.id,
              attackerId: cleric.id,
              isHeal: true,
              kind: 'arcane',
              style: 'heal_orb',
              progress: 0.99,
              duration: 0.2,
              damage: 90,
              slowFactor: 0,
              slowDuration: 0,
              splashRadius: 0,
            });
            engC.updateProjectiles(0.1);
            check(
              injuredFoe.hp === hpBeforeCrossHeal,
              `p.isHeal projectile must ignore cross-team targets (${hpBeforeCrossHeal} -> ${injuredFoe.hp})`
            );
          } finally {
            engC.destroy();
          }
        }

        // 7b. Rapid setUserSfxMuted(true) -> setUserSfxMuted(false) mid-preload does not clobber sfxPreloaded
        {
          const prevFetch = globalThis.fetch;
          const prevWinLoc = globalThis.window.location;
          const prevAudioCtx = globalThis.window.AudioContext;
          const prevSoundCtx = soundEngine.ctx;
          const prevMusicBus = soundEngine.musicBus;
          const prevSfxBus = soundEngine.sfxBus;
          const prevNoiseBuf = soundEngine.noiseBuffer;
          const prevSfxPreloaded = soundEngine.sfxPreloaded;
          const prevUserSfxMuted = soundEngine.userSfxMuted;
          const prevUserMusicMuted = soundEngine.userMusicMuted;
          const prevSfxMap = new Map(soundEngine.sfxBuffers);

          const makeFakeNode = () => ({
            gain: { value: 1, setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, cancelScheduledValues: () => {} },
            threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 0 }, attack: { value: 0 }, release: { value: 0 },
            connect: () => {}, disconnect: () => {},
          });
          class FakeRaceAudioContext {
            constructor() { this.state = 'running'; this.sampleRate = 48000; this.currentTime = 0; this.destination = {}; }
            createDynamicsCompressor() { return makeFakeNode(); }
            createGain() { return makeFakeNode(); }
            createBuffer(_ch, len, srVal) {
              const arr = new Float32Array(len);
              return { numberOfChannels: 1, length: len, sampleRate: srVal, duration: len / srVal, getChannelData: () => arr };
            }
            async decodeAudioData() {
              return { numberOfChannels: 1, length: 1024, sampleRate: 48000, duration: 1024 / 48000, getChannelData: () => new Float32Array(1024) };
            }
            resume() { return Promise.resolve(); }
            suspend() { return Promise.resolve(); }
            close() { return Promise.resolve(); }
          }

          const releaseGen1 = [];
          let fetchPhase = 1;
          globalThis.window.AudioContext = FakeRaceAudioContext;
          globalThis.window.location = { pathname: '/', search: '' };
          globalThis.fetch = () => {
            if (fetchPhase === 1) {
              return new Promise((resolve) => {
                releaseGen1.push(() =>
                  resolve({
                    ok: true,
                    headers: new Map([['content-type', 'audio/wav']]),
                    arrayBuffer: async () => new ArrayBuffer(16),
                  })
                );
              });
            }
            return Promise.resolve({
              ok: true,
              headers: new Map([['content-type', 'audio/wav']]),
              arrayBuffer: async () => new ArrayBuffer(16),
            });
          };

          try {
            soundEngine.ctx = null;
            soundEngine.musicBus = null;
            soundEngine.sfxBus = null;
            soundEngine.sfxBuffers.clear();
            soundEngine.sfxPreloaded = false;
            soundEngine.setUserMusicMuted(true);
            soundEngine.setUserSfxMuted(false);
            soundEngine.unlock(); // Launches generation 1 immediate UI SFX (blocked on releaseGen1) + trickle loop
            await new Promise((r) => setTimeout(r, 10));
            check(
              releaseGen1.length === 3,
              `Expected generation 1 to launch only the 3 immediate UI SFX workers (no 51-clip storm), got ${releaseGen1.length}`
            );

            // Rapid mute -> unmute mid-preload: spawns generation 2 while generation 1 is exiting
            soundEngine.setUserSfxMuted(true);
            fetchPhase = 2;
            soundEngine.setUserSfxMuted(false);

            // Wait for generation 2 trickle-decode to finish the 48 combat samples, then release stalled generation 1 UI SFX promises
            for (let w = 0; w < 140 && soundEngine.sfxBuffers.size < 48; w++) {
              await new Promise((r) => setTimeout(r, 25));
            }
            for (const rel of releaseGen1) rel();
            for (let w = 0; w < 20 && soundEngine.sfxBuffers.size < 51; w++) {
              await new Promise((r) => setTimeout(r, 25));
            }

            check(
              soundEngine.sfxBuffers.size === 51 && soundEngine.sfxPreloaded === true,
              `Older exiting SFX preload generation must not clobber sfxPreloaded back to false (size=${soundEngine.sfxBuffers.size}, sfxPreloaded=${soundEngine.sfxPreloaded})`
            );
          } finally {
            soundEngine.sfxPreloadGeneration++;
            soundEngine.ctx = prevSoundCtx;
            soundEngine.musicBus = prevMusicBus;
            soundEngine.sfxBus = prevSfxBus;
            soundEngine.noiseBuffer = prevNoiseBuf;
            soundEngine.sfxPreloaded = prevSfxPreloaded;
            soundEngine.userSfxMuted = prevUserSfxMuted;
            soundEngine.userMusicMuted = prevUserMusicMuted;
            soundEngine.sfxBuffers.clear();
            for (const [k, v] of prevSfxMap.entries()) soundEngine.sfxBuffers.set(k, v);
            globalThis.fetch = prevFetch;
            globalThis.window.location = prevWinLoc;
            globalThis.window.AudioContext = prevAudioCtx;
          }
        }

        // 7c. marsh_mire volatileKeg: elf_archer, sapper_duo & solon SOLAR BEAM
        {
          // elf_archer ranged attack on volatileKeg (no frame-0 damage, no phantom gate arrows)
          const { engine: engArcKeg } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'orc_war_marsh', 1);
          try {
            engArcKeg.pendingSpawns = [];
            engArcKeg.units = [];
            const keg = engArcKeg.volatileKeg;
            check(Boolean(keg), 'orc_war_marsh W1 must have volatileKeg');
            const offLane = keg.lane === 0 ? 1 : 0;
            engArcKeg.spawnEnemyUnit(offLane, 'orc');
            engArcKeg.units[0].y = 200;
            engArcKeg.units[0].hp = 99999;
            engArcKeg.units[0].stunTimer = 999;

            const arcStats = getCardStatsAtLevel('elf_archer', 1);
            engArcKeg.spawnPlayerCardUnits('elf_archer', keg.lane, keg.x, keg.y + 110, { ...arcStats, spawnCount: 1 }, true);
            const archer = engArcKeg.units.find((u) => u.team === 'player');
            archer.attackCd = 0;

            const initKegHp = keg.hp;
            const initGateHp = engArcKeg.gateHp;
            engArcKeg.updateSimulation(0.05);
            check(
              archer.state === 'attack' && archer.targetKeg === true && keg.hp === initKegHp,
              `elf_archer targeting volatileKeg must not deal instant frame-0 damage (state=${archer.state}, targetKeg=${archer.targetKeg}, kegHp=${keg.hp}/${initKegHp})`
            );

            // Advance past attack hit frame so projectile launches & impacts
            stepSim(engArcKeg, 0.25, 0.05);
            const kegProj = engArcKeg.projectiles.find((p) => p.team === 'player');
            if (kegProj) {
              check(
                kegProj.targetKeg === true && kegProj.targetBuilding === undefined,
                `elf_archer projectile aimed at volatileKeg must have targetKeg=true & no phantom gate targetBuilding`
              );
            }
            stepSim(engArcKeg, 0.5, 0.05);
            check(
              keg.hp < initKegHp && engArcKeg.gateHp === initGateHp,
              `elf_archer projectile must damage volatileKeg without touching gateHp (keg=${keg.hp}/${initKegHp}, gate=${engArcKeg.gateHp}/${initGateHp})`
            );
          } finally {
            engArcKeg.destroy();
          }

          // sapper_duo suicidal attack on volatileKeg
          const { engine: engSapKeg } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'orc_war_marsh', 1);
          try {
            engSapKeg.pendingSpawns = [];
            engSapKeg.units = [];
            const keg = engSapKeg.volatileKeg;
            const offLane = keg.lane === 0 ? 1 : 0;
            engSapKeg.spawnEnemyUnit(offLane, 'orc');
            engSapKeg.units[0].y = 200;
            engSapKeg.units[0].hp = 99999;
            engSapKeg.units[0].stunTimer = 999;

            const sapStats = getCardStatsAtLevel('sapper_duo', 1);
            engSapKeg.spawnPlayerCardUnits('sapper_duo', keg.lane, keg.x, keg.y + 32, { ...sapStats, spawnCount: 1 }, true);
            const sapper = engSapKeg.units.find((u) => u.team === 'player');
            sapper.attackCd = 0;

            const initKegHp = keg.hp;
            const initGateHp = engSapKeg.gateHp;
            engSapKeg.updateSimulation(0.05);
            check(
              sapper.targetKeg === true && keg.hp === initKegHp,
              `sapper_duo must wind up on volatileKeg without frame-0 damage (kegHp=${keg.hp}/${initKegHp})`
            );
            stepSim(engSapKeg, 0.5, 0.05);
            check(
              (keg.hp < initKegHp || keg.exploded) && sapper.hp <= 0 && engSapKeg.gateHp === initGateHp,
              `sapper_duo detonation must damage/detonate volatileKeg, kill sapper, and leave gateHp untouched (keg=${keg.hp}/${initKegHp}, exploded=${keg.exploded}, sapperHp=${sapper.hp}, gate=${engSapKeg.gateHp}/${initGateHp})`
            );
          } finally {
            engSapKeg.destroy();
          }

          // solon SOLAR BEAM! damages volatileKeg
          const solSave = createDefaultSave();
          solSave.equippedCommander = 'solon';
          const { engine: engSolKeg } = createHeadlessEngine(ExpeditionEngine, solSave, 'orc_war_marsh', 1);
          try {
            engSolKeg.pendingSpawns = [];
            engSolKeg.units = [];
            const keg = engSolKeg.volatileKeg;
            const initKegHp = keg.hp;
            // Place enemy on keg's lane so Solon's SOLAR BEAM aims at that lane
            engSolKeg.spawnEnemyUnit(keg.lane, 'orc');
            engSolKeg.units[0].x = keg.x;
            engSolKeg.units[0].y = keg.y - 80;
            engSolKeg.units[0].hp = 99999;
            engSolKeg.units[0].stunTimer = 999;
            engSolKeg.rebuildUnitCaches();
            engSolKeg.skill1Cd = 0;
            engSolKeg.triggerSkill1();
            check(
              keg.hp < initKegHp || keg.exploded,
              `Solon SOLAR BEAM! must damage volatileKeg on target lane (keg=${keg.hp}/${initKegHp}, exploded=${keg.exploded})`
            );
          } finally {
            engSolKeg.destroy();
          }
        }

        // 7d. .castle-top-right margin-left: auto CSS guard for wrapped < 379px viewport
        const topRightCss = cssSrc.match(/\.castle-top-right\s*\{([^}]*)\}/)?.[1] ?? '';
        check(
          /flex-shrink:\s*0/.test(topRightCss) && /margin-left:\s*auto/.test(topRightCss),
          '.castle-top-right in src/styles.css must include margin-left: auto so wrapped <379px top-bar keeps .castle-audio-popover inside viewport'
        );
      });

      await runProbe('Probe R24: Quick Interactive Tutorial & How to Play Guide', async () => {
        // 1. Save schema default & migration behavior
        const defSave = createDefaultSave();
        check(
          defSave.tutorialCompleted === false,
          'createDefaultSave().tutorialCompleted must default to false'
        );

        const explicitTrue = parseAndMigrateSave(
          JSON.stringify({ ...defSave, tutorialCompleted: true })
        );
        check(
          explicitTrue.tutorialCompleted === true,
          'parseAndMigrateSave must preserve explicit tutorialCompleted: true'
        );

        const explicitFalse = parseAndMigrateSave(
          JSON.stringify({
            ...defSave,
            tutorialCompleted: false,
            stats: { ...defSave.stats, runsCompleted: 3, totalWavesCleared: 12 },
          })
        );
        check(
          explicitFalse.tutorialCompleted === false,
          'parseAndMigrateSave must preserve explicit tutorialCompleted: false'
        );

        const legacyPlayedRuns = { ...defSave };
        delete legacyPlayedRuns.tutorialCompleted;
        legacyPlayedRuns.stats = { ...defSave.stats, runsCompleted: 1, totalWavesCleared: 0 };
        check(
          parseAndMigrateSave(JSON.stringify(legacyPlayedRuns)).tutorialCompleted === true,
          'Legacy save without tutorialCompleted and runsCompleted > 0 must migrate to tutorialCompleted: true'
        );

        const legacyPlayedWaves = { ...defSave };
        delete legacyPlayedWaves.tutorialCompleted;
        legacyPlayedWaves.stats = { ...defSave.stats, runsCompleted: 0, totalWavesCleared: 4 };
        check(
          parseAndMigrateSave(JSON.stringify(legacyPlayedWaves)).tutorialCompleted === true,
          'Legacy save without tutorialCompleted and totalWavesCleared > 0 must migrate to tutorialCompleted: true'
        );

        const legacyFresh = { ...defSave };
        delete legacyFresh.tutorialCompleted;
        legacyFresh.stats = { ...defSave.stats, runsCompleted: 0, totalWavesCleared: 0 };
        check(
          parseAndMigrateSave(JSON.stringify(legacyFresh)).tutorialCompleted === false,
          'Legacy fresh save (0 runs, 0 waves) without tutorialCompleted must migrate to false'
        );

        // 2. Source/contract checks across HowToPlayModal, CastleHUD, App, ExpeditionHUD
        const howToSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/HowToPlayModal.tsx'), 'utf8');
        check(
          howToSrc.includes('Deploy & Lanes') &&
            howToSrc.includes('Free Hero Skill & Gate Breaker') &&
            howToSrc.includes('Royal Decrees & World Unlocks') &&
            howToSrc.includes('Citadel Upgrades & 2/4/6 Synergies') &&
            howToSrc.includes('Replay Tutorial') &&
            howToSrc.includes('Got It'),
          'HowToPlayModal.tsx must render all 4 guide sections, Replay Tutorial, and Got It'
        );

        const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
        check(
          castleHudSrc.includes('tutorial-coach-card') &&
            castleHudSrc.includes('QUICK TUTORIAL · 1/4') &&
            castleHudSrc.includes('Start Wave 1 Battle') &&
            castleHudSrc.includes('How to Play') &&
            castleHudSrc.includes('castle-audio-divider'),
          'CastleHUD.tsx must include Step 1 .tutorial-coach-card and How to Play inside .castle-audio-popover'
        );

        const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
        check(
          appSrc.includes('HowToPlayModal') &&
            appSrc.includes('handleCompleteTutorial') &&
            appSrc.includes('handleReplayTutorial') &&
            appSrc.includes('handleOpenHowToPlay') &&
            appSrc.includes('tutorialActive={!save.tutorialCompleted}') &&
            appSrc.includes('tutorialCompleted: true'),
          'App.tsx must wire HowToPlayModal, Pause How to Play, tutorial completion & replay'
        );

        const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
        check(
          expHudSrc.includes('2/4 · DEPLOY') &&
            expHudSrc.includes('3/4 · FREE SKILL') &&
            expHudSrc.includes('4/4 · DECREES') &&
            expHudSrc.includes('is-tutorial-focus') &&
            expHudSrc.includes('skill-hint-pill') &&
            expHudSrc.includes('Tap Hero Skill (Free)!'),
          'ExpeditionHUD.tsx must render Steps 2/3/4, .is-tutorial-focus, and preserve .skill-hint-pill ("Tap Hero Skill (Free)!")'
        );

        // 3. Reset Progress in Citadel popover + 2-step confirmation preserving audio mutes
        check(
          castleHudSrc.includes('Reset Progress') &&
            castleHudSrc.includes('castle-audio-reset-row') &&
            castleHudSrc.includes('onRequestResetProgress'),
          'CastleHUD.tsx must render Reset Progress inside .castle-audio-popover wired to onRequestResetProgress'
        );
        check(
          appSrc.includes('showResetConfirm') &&
            appSrc.includes('handleResetProgress') &&
            appSrc.includes('...createDefaultSave()') &&
            appSrc.includes('userMusicMuted: prev.userMusicMuted') &&
            appSrc.includes('userSfxMuted: prev.userSfxMuted') &&
            appSrc.includes('Reset Save'),
          'App.tsx must wire showResetConfirm, handleResetProgress preserving audio mute settings, and Reset Save button'
        );
      });

      await runProbe('Probe R25: Settings Cog, Multi-Stage Async Boot + Scene Fade Overlay, Monarch Cooldowns & Skill Recharge UX', async () => {
        const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
        const spritesSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/sprites.ts'), 'utf8');
        const castleSceneSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/castleScene.ts'), 'utf8');
        const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
        const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
        const cssSrc = await fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');

        // 1. Settings cog wheel icon + Settings & Guide label
        check(
          castleHudSrc.includes('castle-audio-btn') &&
            castleHudSrc.includes('<GameIcon id="gear" size={18} />') &&
            castleHudSrc.includes('Settings &amp; Guide') &&
            castleHudSrc.includes('aria-label="Settings & Guide"'),
          'CastleHUD.tsx must display gear icon on .castle-audio-btn and label popover Settings & Guide'
        );

        // 2. Boot decode + async shadow/outline prewarm + idle unpacker + .scene-fade-overlay + fast 4-SFX boot
        check(
          spritesSrc.includes('decodeOnLoad') &&
            spritesSrc.includes('img.decode()') &&
            spritesSrc.includes('concurrency?: number; decode?: boolean') &&
            spritesSrc.includes('enqueueIdlePreload') &&
            spritesSrc.includes('setIdlePreloadPaused'),
          'sprites.ts must support decode, concurrency, and IdleAssetUnpacker methods'
        );
        check(
          castleSceneSrc.includes('export function prewarmCastleBaseShadows') &&
            castleSceneSrc.includes('export async function prewarmCastleBaseShadowsAsync') &&
            castleSceneSrc.includes('SHARED_BASE_SHADOW_CACHE'),
          'castleScene.ts must export prewarmCastleBaseShadows & prewarmCastleBaseShadowsAsync backed by SHARED_BASE_SHADOW_CACHE'
        );
        check(
          appSrc.includes('decode: true') &&
            appSrc.includes('preloadAudioForBoot') &&
            appSrc.includes('startPostBootIdlePreload') &&
            appSrc.includes('prewarmCastleBaseShadowsAsync') &&
            appSrc.includes('prewarmOutlinedSheetsAsync') &&
            appSrc.includes('enqueueIdlePreload') &&
            appSrc.includes('setIdlePreloadPaused') &&
            appSrc.includes('scene-fade-overlay'),
          'App.tsx must decode boot sprites, fast-preload boot audio, async prewarm shadows/outlines, start idle preload, and render .scene-fade-overlay'
        );
        check(
          cssSrc.includes('.scene-fade-overlay') &&
            cssSrc.includes('.scene-fade-overlay.is-visible') &&
            /transition:\s*opacity\s+220ms\s+ease-out/.test(cssSrc) &&
            /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]{0,160}\.scene-fade-overlay\s*\{[^}]*transition:\s*none/.test(
              cssSrc
            ),
          'styles.css must define GPU-composited .scene-fade-overlay with prefers-reduced-motion guard'
        );

        // 3. Monarch weapon kit & commander cooldown rebalance
        check(
          ROYAL_KITS.crossbow.skillCooldown === 11.0 &&
            ROYAL_KITS.longbow.skillCooldown === 11.5 &&
            ROYAL_KITS.warstaff.skillCooldown === 12.5 &&
            COMMANDER_DEFS.monarch.activeCooldown === 11.0,
          `Monarch cooldowns must be 11.0/11.5/12.5 and monarch.activeCooldown 11.0 (got ${ROYAL_KITS.crossbow.skillCooldown}/${ROYAL_KITS.longbow.skillCooldown}/${ROYAL_KITS.warstaff.skillCooldown}/${COMMANDER_DEFS.monarch.activeCooldown})`
        );

        // 4. Yellow fill-up recharge visual, :focus-visible tooltip fix, 450ms touch hold & Battle Pause summary
        check(
          expHudSrc.includes("'--charge-pct'") &&
            expHudSrc.includes('skill-charge-bg') &&
            expHudSrc.includes('skill-charge-fill') &&
            expHudSrc.includes('skill-cd-sweep') &&
            expHudSrc.includes('skill-tooltip-popover') &&
            expHudSrc.includes("matches(':focus-visible')") &&
            expHudSrc.includes('}, 450);'),
          'ExpeditionHUD.tsx must drive --charge-pct fill-up, gate onFocus on :focus-visible, use 450ms touch hold, and keep .skill-cd-sweep/.skill-tooltip-popover'
        );
        check(
          appSrc.includes('pause-skill-summary') && cssSrc.includes('.pause-skill-summary'),
          'App.tsx and styles.css must render .pause-skill-summary in the Battle Pause modal'
        );
      });

      await runProbe('Probe R26: Starting Mana 3 + 50% Surplus, Spire Max Mana Cap, 4 Map Fixture Sprites & Asset/VRAM Optimizations', async () => {
        const expEngineSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/expeditionEngine.ts'), 'utf8');
        const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
        const gitignoreSrc = await fs.readFile(path.join(ROOT_DIR, '.gitignore'), 'utf8');
        const animSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/animator.ts'), 'utf8');
        const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');

        // 1. Starting mana = 3 + Keep bonus + Royal Purse & 50% surplus carryover across waves
        const s1 = createDefaultSave();
        const s5 = createDefaultSave();
        s5.castleLevels.keep = 5;
        const s5Purse = createDefaultSave();
        s5Purse.castleLevels.keep = 5;
        s5Purse.equippedBlessings = ['royal_purse'];
        const { engine: e1 } = createHeadlessEngine(ExpeditionEngine, s1, 'elven_greatwood', 1);
        const { engine: e5 } = createHeadlessEngine(ExpeditionEngine, s5, 'elven_greatwood', 1);
        const { engine: e5p } = createHeadlessEngine(ExpeditionEngine, s5Purse, 'elven_greatwood', 1);
        try {
          check(Math.abs(e1.getStartingMana() - 3.0) < 0.001, `Keep Lv.1 starting mana expected 3.0, got ${e1.getStartingMana()}`);
          check(Math.abs(e5.getStartingMana() - 5.0) < 0.001, `Keep Lv.5 starting mana expected 5.0, got ${e5.getStartingMana()}`);
          check(Math.abs(e5p.getStartingMana() - 6.5) < 0.001, `Keep Lv.5 + Royal Purse starting mana expected 6.5, got ${e5p.getStartingMana()}`);
          check(Math.abs(e1.mana - 3.0) < 0.001, `Wave 1 initial mana expected 3.0, got ${e1.mana}`);

          e1.mana = 7.0;
          e1.beginWave(2);
          check(Math.abs(e1.mana - 5.0) < 0.001, `Carryover from 7.0 (base 3.0) expected 5.0, got ${e1.mana}`);

          e1.mana = 6.0;
          e1.beginWave(3);
          check(Math.abs(e1.mana - 4.5) < 0.001, `Carryover from 6.0 (base 3.0) expected 4.5, got ${e1.mana}`);

          e1.mana = 1.2;
          e1.beginWave(4);
          check(Math.abs(e1.mana - 3.0) < 0.001, `Floor carryover from 1.2 (base 3.0) expected 3.0, got ${e1.mana}`);
        } finally {
          e1.destroy();
          e5.destroy();
          e5p.destroy();
        }

        // 2. Arcane Spire maxMana cap (Lv.1-2 -> 10, Lv.3-4 -> 11, Lv.5 -> 12) + HUD segments + descriptions
        for (const [lv, expected] of [
          [1, 10],
          [2, 10],
          [3, 11],
          [4, 11],
          [5, 12],
        ]) {
          const spSave = createDefaultSave();
          spSave.castleLevels.spire = lv;
          const { engine: eSp, getHud: hudSp } = createHeadlessEngine(ExpeditionEngine, spSave, 'elven_greatwood', 1);
          try {
            check(hudSp().maxMana === expected, `Spire Lv.${lv} maxMana expected ${expected}, got ${hudSp().maxMana}`);
          } finally {
            eSp.destroy();
          }
        }
        check(
          expHudSrc.includes('Math.round(hud.maxMana)') && expHudSrc.includes('data-max-mana={hud.maxMana}'),
          'ExpeditionHUD.tsx must render dynamic mana segments using Math.round(hud.maxMana)'
        );
        check(
          CASTLE_BUILDINGS.keep.levelDescriptions[0].includes('3 starting Mana') &&
            CASTLE_BUILDINGS.spire.levelDescriptions[2].includes('+1 Max Mana (11)') &&
            CASTLE_BUILDINGS.spire.levelDescriptions[4].includes('+2 Max Mana (12)'),
          'CASTLE_BUILDINGS keep & spire descriptions must reflect 3 starting Mana and +1/+2 Max Mana'
        );

        // 3. 4 Nano Banana map fixture sprites registered, world-gated, pixel-clean & rendered
        const fixtures = [
          ['elven_greatwood', 'prop_barricade_sylvan'],
          ['spartan_sun_gorge', 'prop_barricade_solar'],
          ['orc_war_marsh', 'prop_marsh_mire'],
          ['wizard_ember_spire', 'prop_leyline_rune'],
        ];
        for (const [expId, key] of fixtures) {
          check(SPRITE_KEYS.includes(key), `SPRITE_KEYS missing ${key}`);
          check(getWorldSpriteKeys(expId, createDefaultSave()).includes(key), `getWorldSpriteKeys('${expId}') missing ${key}`);
          check(expEngineSrc.includes(`'${key}'`), `expeditionEngine.ts must reference '${key}'`);
          const fp = path.join(ROOT_DIR, 'public/sprites', `${key}.webp`);
          const { data, info } = await sharp(fp).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          let magenta = 0;
          let opaque = 0;
          for (let i = 0; i < info.width * info.height; i++) {
            const r = data[i * 4];
            const g = data[i * 4 + 1];
            const b = data[i * 4 + 2];
            const a = data[i * 4 + 3];
            if (a > 20) opaque++;
            if (a > 32 && r > 150 && b > 150 && g < Math.min(r, b) - 45) magenta++;
          }
          check(opaque > 1000 && magenta === 0, `${key}.webp opaque=${opaque} magenta=${magenta}`);
        }

        // 4. Asset/VRAM optimizations & archive hygiene
        const spriteFiles = (await fs.readdir(path.join(ROOT_DIR, 'public/sprites'))).filter((f) => f.endsWith('.webp'));
        let vp8lCount = 0;
        for (const f of spriteFiles) {
          const buf = await fs.readFile(path.join(ROOT_DIR, 'public/sprites', f));
          if (buf.toString('ascii', 12, 16) === 'VP8L') vp8lCount++;
          if (f.startsWith('bg_')) {
            const m = await sharp(buf).metadata();
            check(m.width === 1600 && m.height === 900, `${f} expected 1600x900, got ${m.width}x${m.height}`);
          }
          if (f.startsWith('gate_')) {
            const m = await sharp(buf).metadata();
            check((m.width ?? 9999) <= 512, `${f} expected width <= 512, got ${m.width}`);
          }
        }
        check(vp8lCount === 0, `Expected 0 lossless VP8L WebPs in public/sprites/, found ${vp8lCount}`);
        check(/asset-archive\/?/m.test(gitignoreSrc), '.gitignore must ignore asset-archive/');

        const bootIcons = getBootCriticalKeys(createDefaultSave()).filter((k) => k.startsWith('icon_'));
        const deferredIcons = spritesMod.getDeferredUiIconKeys();
        check(
          bootIcons.length === 48 &&
            bootIcons.includes('icon_coins') &&
            bootIcons.includes('icon_gear') &&
            bootIcons.includes('icon_dawn_cross') &&
            deferredIcons.length === 0,
          `Expanded boot icon check mismatch: boot=${bootIcons.length} deferred=${deferredIcons.length}`
        );

        check(
          animSrc.includes('export function clearTintedSheetCache') &&
            /export function clearTintedSheetCache\(\):\s*void\s*\{\s*tintSheetCache\.clear\(\);\s*\}/.test(animSrc) &&
            expEngineSrc.includes('clearTintedSheetCache()') &&
            appSrc.includes('evictInactiveWorldBgs') &&
            appSrc.includes('enqueueIdlePreload'),
          'clearTintedSheetCache (preserving outlinedSheetCache), evictInactiveWorldBgs, and enqueueIdlePreload must be wired'
        );

        // Behavioral check for evictInactiveWorldBgs
        const savedImages = spriteRegistry.images;
        try {
          spriteRegistry.images = new Map([
            ['bg_citadel_hub', {}],
            ['bg_elven_greatwood', {}],
            ['bg_spartan_sun_gorge', {}],
            ['bg_orc_war_marsh', {}],
          ]);
          const evicted = spriteRegistry.evictInactiveWorldBgs('elven_greatwood');
          check(
            evicted === 2 &&
              spriteRegistry.has('bg_citadel_hub') &&
              spriteRegistry.has('bg_elven_greatwood') &&
              !spriteRegistry.has('bg_spartan_sun_gorge') &&
              !spriteRegistry.has('bg_orc_war_marsh'),
            `evictInactiveWorldBgs('elven_greatwood') expected to evict 2 inactive world BGs and retain hub+active, evicted=${evicted}`
          );
        } finally {
          spriteRegistry.images = savedImages;
        }
      });

      // =======================================================================
      // Probe R27: 5-Track Behavioral Regressions (R1 Unpacker/Outlines/Audio Boot,
      //            R2 Faction Order/Palette, R4 35-Card Lv.3/Lv.5 & Building Non-Doubling)
      // =======================================================================
      await runProbe('Probe R27: 5-Track Behavioral Regressions & 40-Card Stat/Building Sync', async () => {
        // 1. Track 1: getPrimaryBattlefrontId, IdleAssetUnpacker, collectArenaOutlineSpecs & clearTintedSheetCache
        const { getPrimaryBattlefrontId } = spritesMod;
        const {
          isOutlinedSheetCached,
          prewarmOutlinedSheetsAsync,
          prewarmOutlinedSheet,
          clearTintedSheetCache,
        } = animMod;
        const { prewarmCastleBaseShadowsAsync } = castleSceneMod;
        const { collectArenaOutlineSpecs } = engineMod;

        const baseSave = createDefaultSave();
        check(getPrimaryBattlefrontId(baseSave) === 'elven_greatwood', 'Fresh save primary battlefront must be elven_greatwood');
        const w20Save = {
          ...baseSave,
          expeditionBestWave: { ...baseSave.expeditionBestWave, elven_greatwood: 20 },
        };
        check(getPrimaryBattlefrontId(w20Save) === 'spartan_sun_gorge', 'Highest unlocked world primary battlefront must be spartan_sun_gorge');
        const resumableSave = {
          ...w20Save,
          activeRun: {
            expeditionId: 'wizard_ember_spire',
            waveNumber: 12,
            startWave: 10,
            keepHp: 800,
            keepMaxHp: 1000,
            ownedPerks: {},
            harvested: { coins: 0, wood: 0, stone: 0, gems: 0 },
            runScore: 0,
            enemiesKilled: 0,
          },
        };
        check(getPrimaryBattlefrontId(resumableSave) === 'wizard_ember_spire', 'Resumable activeRun must override highest unlocked world in getPrimaryBattlefrontId');

        // collectArenaOutlineSpecs deduplication across player units + fallbacks + biome enemies
        const outlineSpecs = collectArenaOutlineSpecs('elven_greatwood', baseSave);
        const specKeys = outlineSpecs.map((s) => `${s.spriteKey}:${s.team}`);
        check(
          new Set(specKeys).size === specKeys.length &&
            specKeys.includes('unit_guard_walk:player') &&
            specKeys.includes('unit_guard_attack:player') &&
            specKeys.includes('elf_treant_walk:enemy') &&
            specKeys.includes('elf_treant_attack:enemy'),
          `collectArenaOutlineSpecs must deduplicate and include deck + biome enemy sheets`
        );

        // prewarmOutlinedSheetsAsync & prewarmCastleBaseShadowsAsync progress completion
        let outlineProg = 0;
        await prewarmOutlinedSheetsAsync([], (r) => { outlineProg = r; });
        check(outlineProg === 1, `prewarmOutlinedSheetsAsync([]) must report 1, got ${outlineProg}`);
        let shadowProg = 0;
        await prewarmCastleBaseShadowsAsync(baseSave, (r) => { shadowProg = r; });
        check(shadowProg === 1, `prewarmCastleBaseShadowsAsync must report 1, got ${shadowProg}`);

        // IdleAssetUnpacker enqueue, pause & promotion
        const savedImages = spriteRegistry.images;
        const savedQueue = [...spriteRegistry.idleQueue];
        const savedQueuedSet = new Set(spriteRegistry.idleQueuedSet);
        const savedIdlePaused = spriteRegistry.idlePaused;
        try {
          spriteRegistry.images = new Map();
          spriteRegistry.idleQueue = [];
          spriteRegistry.idleQueuedSet = new Set();
          spriteRegistry.setIdlePreloadPaused(true);
          spriteRegistry.enqueueIdlePreload(['bg_orc_war_marsh', 'bg_orc_war_marsh', 'bg_wizard_ember_spire']);
          check(
            spriteRegistry.idleQueue.length === 2 && spriteRegistry.idlePaused === true,
            `IdleAssetUnpacker must deduplicate queue (len=${spriteRegistry.idleQueue.length}) and stay paused`
          );
          // Mark loaded & promote via preloadKeys
          spriteRegistry.images.set('bg_orc_war_marsh', {});
          spriteRegistry.images.set('bg_wizard_ember_spire', {});
          await spriteRegistry.preloadKeys(['bg_orc_war_marsh']);
          check(
            !spriteRegistry.idleQueuedSet.has('bg_orc_war_marsh') &&
              spriteRegistry.idleQueuedSet.has('bg_wizard_ember_spire'),
            'preloadKeys must promote and remove matching keys from IdleAssetUnpacker queue'
          );
        } finally {
          spriteRegistry.images = savedImages;
          spriteRegistry.idleQueue = savedQueue;
          spriteRegistry.idleQueuedSet = savedQueuedSet;
          spriteRegistry.setIdlePreloadPaused(savedIdlePaused);
        }

        // clearTintedSheetCache preserves outlinedSheetCache
        const prevImgMap = spriteRegistry.images;
        try {
          const fakeImg = { complete: true, width: 768, height: 128, src: 'unit_guard_walk.webp' };
          spriteRegistry.images = new Map([['unit_guard_walk', fakeImg]]);
          const warmed = prewarmOutlinedSheet('unit_guard_walk', 'player', 6);
          check(warmed && isOutlinedSheetCached('unit_guard_walk', 'player', 6), 'Expected prewarmOutlinedSheet to cache sheet');
          clearTintedSheetCache();
          check(
            isOutlinedSheetCached('unit_guard_walk', 'player', 6) === true,
            'clearTintedSheetCache() must preserve outlinedSheetCache entries'
          );
        } finally {
          spriteRegistry.images = prevImgMap;
        }

        // Track 1 Audio: preloadAudioForBoot (OfflineAudioContext -> rawAudioBuffers) & 0ms unlock path
        {
          const prevFetch = globalThis.fetch;
          const prevAudioCtx = globalThis.window.AudioContext;
          const prevOfflineCtx = globalThis.window.OfflineAudioContext;
          const prevSoundCtx = soundEngine.ctx;
          const prevMusicBus = soundEngine.musicBus;
          const prevSfxBus = soundEngine.sfxBus;
          const prevNoiseBuf = soundEngine.noiseBuffer;
          const prevBootPromise = soundEngine.bootPreloadPromise;
          const prevSfxPreloaded = soundEngine.sfxPreloaded;
          const prevUserSfxMuted = soundEngine.userSfxMuted;
          const prevUserMusicMuted = soundEngine.userMusicMuted;
          const prevRawMap = new Map(soundEngine.rawAudioBuffers);
          const prevSfxMap = new Map(soundEngine.sfxBuffers);
          const prevMusicMap = new Map(soundEngine.musicBuffers);

          const makeFakeNode = () => ({
            gain: { value: 1, setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, cancelScheduledValues: () => {} },
            threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 0 }, attack: { value: 0 }, release: { value: 0 },
            connect: () => {}, disconnect: () => {},
          });
          class FakeLiveCtx {
            constructor() { this.state = 'running'; this.sampleRate = 48000; this.currentTime = 0; this.destination = {}; }
            createDynamicsCompressor() { return makeFakeNode(); }
            createGain() { return makeFakeNode(); }
            createBuffer(_ch, len, sr) {
              return { numberOfChannels: 1, length: len, sampleRate: sr, duration: len / sr, getChannelData: () => new Float32Array(len) };
            }
            async decodeAudioData() {
              return { numberOfChannels: 1, length: 1024, sampleRate: 48000, duration: 1024 / 48000, getChannelData: () => new Float32Array(1024) };
            }
            resume() { return Promise.resolve(); }
            suspend() { return Promise.resolve(); }
            close() { return Promise.resolve(); }
          }
          class FakeOfflineAllowCtx {
            async decodeAudioData() {
              const len = 48000;
              return { numberOfChannels: 1, length: len, sampleRate: 48000, duration: 1, getChannelData: () => new Float32Array(len) };
            }
          }
          class FakeOfflineBlockCtx {
            async decodeAudioData() {
              throw new Error('Autoplay blocked pre-gesture decode');
            }
          }

          let bootFetchCount = 0;
          let liveCtxConstructions = 0;
          class CountingLiveCtx extends FakeLiveCtx {
            constructor() {
              super();
              liveCtxConstructions++;
            }
          }
          globalThis.fetch = async () => {
            bootFetchCount++;
            return {
              ok: true,
              headers: new Map([['content-type', 'audio/wav']]),
              arrayBuffer: async () => new ArrayBuffer(32),
            };
          };
          globalThis.window.AudioContext = CountingLiveCtx;

          try {
            // Case A: OfflineAudioContext succeeds -> ONLY 4 core UI SFX fetched/decoded, 0 pre-gesture AudioContext
            soundEngine.ctx = null;
            soundEngine.musicBus = null;
            soundEngine.sfxBus = null;
            soundEngine.bootPreloadPromise = null;
            soundEngine.rawAudioBuffers.clear();
            soundEngine.sfxBuffers.clear();
            soundEngine.musicBuffers.clear();
            soundEngine.sfxPreloaded = false;
            globalThis.window.OfflineAudioContext = FakeOfflineAllowCtx;

            let bootAudioProg = 0;
            await soundEngine.preloadAudioForBoot((r) => { bootAudioProg = r; });
            check(
              bootAudioProg === 1 &&
                bootFetchCount === 4 &&
                soundEngine.sfxBuffers.size === 4 &&
                BOOT_CORE_SFX_KEYS.every((k) => soundEngine.sfxBuffers.has(k)) &&
                soundEngine.musicBuffers.size === 0 &&
                liveCtxConstructions === 0,
              `preloadAudioForBoot (allow) expected 4 fetches, 4 core sfxBuffers, 0 musicBuffers & 0 pre-gesture AudioContext (fetches=${bootFetchCount}, sfx=${soundEngine.sfxBuffers.size}, liveCtx=${liveCtxConstructions}, prog=${bootAudioProg})`
            );

            // Case B: OfflineAudioContext blocks pre-gesture decode -> preserves 4 core rawAudioBuffers without marking 'missing'
            bootFetchCount = 0;
            soundEngine.bootPreloadPromise = null;
            soundEngine.rawAudioBuffers.clear();
            soundEngine.sfxBuffers.clear();
            soundEngine.musicBuffers.clear();
            soundEngine.sfxPreloaded = false;
            globalThis.window.OfflineAudioContext = FakeOfflineBlockCtx;
            await soundEngine.preloadAudioForBoot();
            check(
              bootFetchCount === 4 &&
                soundEngine.sfxBuffers.size === 0 &&
                soundEngine.rawAudioBuffers.size === 4 &&
                BOOT_CORE_SFX_KEYS.every((k) => soundEngine.rawAudioBuffers.has(`sfx:${k}`)) &&
                liveCtxConstructions === 0,
              `Blocked OfflineAudioContext must preserve all 4 core rawAudioBuffers without marking 'missing' or creating AudioContext (sfx=${soundEngine.sfxBuffers.size}, raw=${soundEngine.rawAudioBuffers.size}, liveCtx=${liveCtxConstructions})`
            );

            // Post-gesture unlock creates 1 AudioContext and does not re-fetch already-buffered core keys when pre-decoded
            soundEngine.setUserMusicMuted(true);
            soundEngine.setUserSfxMuted(false);
            soundEngine.unlock();
            check(
              liveCtxConstructions === 1,
              `Post-gesture unlock() should construct 1 live AudioContext (got ${liveCtxConstructions})`
            );
          } finally {
            soundEngine.sfxPreloadGeneration++;
            soundEngine.ctx = prevSoundCtx;
            soundEngine.musicBus = prevMusicBus;
            soundEngine.sfxBus = prevSfxBus;
            soundEngine.noiseBuffer = prevNoiseBuf;
            soundEngine.bootPreloadPromise = prevBootPromise;
            soundEngine.sfxPreloaded = prevSfxPreloaded;
            soundEngine.userSfxMuted = prevUserSfxMuted;
            soundEngine.userMusicMuted = prevUserMusicMuted;
            soundEngine.rawAudioBuffers.clear();
            for (const [k, v] of prevRawMap.entries()) soundEngine.rawAudioBuffers.set(k, v);
            soundEngine.sfxBuffers.clear();
            for (const [k, v] of prevSfxMap.entries()) soundEngine.sfxBuffers.set(k, v);
            soundEngine.musicBuffers.clear();
            for (const [k, v] of prevMusicMap.entries()) soundEngine.musicBuffers.set(k, v);
            globalThis.fetch = prevFetch;
            globalThis.window.AudioContext = prevAudioCtx;
            if (prevOfflineCtx === undefined) delete globalThis.window.OfflineAudioContext;
            else globalThis.window.OfflineAudioContext = prevOfflineCtx;
          }
        }

        // 2. Track 2: World-Aligned Order, Canonical Palette & Keyword Silver Entity Color
        check(
          JSON.stringify(ALL_FACTION_IDS) === JSON.stringify(['crownward', 'sylvan', 'solar', 'orcs', 'pyre']),
          `ALL_FACTION_IDS world-aligned order mismatch`
        );
        check(
          JSON.stringify(ALL_COMMANDER_IDS) ===
            JSON.stringify(['monarch', 'aurelia', 'lyra', 'oakheart', 'leos', 'solon', 'grimgut', 'tinkerspark', 'ignis', 'vex']),
          `ALL_COMMANDER_IDS world-aligned order mismatch`
        );
        check(ALL_CARD_IDS.length === 40, `Expected 40 cards in ALL_CARD_IDS, got ${ALL_CARD_IDS.length}`);
        for (const cid of ALL_CARD_IDS) {
          const def = CARD_DEFS[cid];
          check(
            def.accentColor === FACTION_DEFS[def.faction].accentColor,
            `CARD_DEFS.${cid}.accentColor must match FACTION_DEFS.${def.faction}.accentColor`
          );
        }
        check(
          kwMod.DECREE_KEYWORD_COLORS.entity === '#cbd5e1' &&
            FACTION_DEFS.orcs.accentColor === '#c8523b' &&
            FACTION_DEFS.orcs.textColor === '#e6765f',
          'Canonical Orcs palette (#c8523b/#e6765f) and entity silver (#cbd5e1) mismatch'
        );

        // 3. Track 4: Exhaustive 40-Card getCardStatsAtLevel() Lv.3/Lv.5 Matrix
        const statsChecks = [
          ['guard', (s1, s3, s5) => s3.firstHitShield === true && s5.armorPct === 0.25 && s1.firstHitShield === false],
          ['squire_trio', (s1, s3, s5) => s1.spawnCount === 4 && s3.spawnCount === 5 && s5.speed === Math.round(CARD_DEFS.squire_trio.speed * 1.18) && Math.abs(s5.attackCooldown - CARD_DEFS.squire_trio.attackCooldown / 1.18) < 1e-6],
          ['royal_cleric', (s1, s3, s5) => Math.abs(s3.attackCooldown - CARD_DEFS.royal_cleric.attackCooldown) < 1e-6 && s5.damage === Math.round(Math.round(CARD_DEFS.royal_cleric.baseDamage * 1.72) * 1.25)],
          ['sun_knight', (s1, s3, s5) => s1.chargeStunDur === 0 && s3.chargeStunDur === 0.8 && s3.stunOnHit === 0 && s5.armorPct === 0.25],
          ['arrow_rain', (_s1, s3, s5) => s3.spellRadius === Math.round(CARD_DEFS.arrow_rain.spellRadius * 1.22) && s5.damage === Math.round(Math.round(CARD_DEFS.arrow_rain.baseDamage * 1.72) * 1.3)],
          ['frost_nova', (s1, s3, s5) => Math.abs(s3.freezeDuration - (s1.freezeDuration + 0.8)) < 1e-6 && s5.damage === Math.round(Math.round(CARD_DEFS.frost_nova.baseDamage * 1.72) * 1.35)],
          ['human_shrine', (_s1, _s3, s5) => s5.attackRange === Math.round(CARD_DEFS.human_shrine.attackRange * 1.25)],
          ['human_arbalest', (_s1, s3, s5) => s3.damage === Math.round(Math.round(CARD_DEFS.human_arbalest.baseDamage * 1.36) * 1.25) && s5.knockbackForce === Math.round(CARD_DEFS.human_arbalest.knockbackForce * 1.25) && s5.attackRange === Math.round(CARD_DEFS.human_arbalest.attackRange * 1.2)],
          ['elf_sprites', (s1, s3, s5) => s1.spawnCount === 4 && s3.spawnCount === 5 && s5.speed === Math.round(CARD_DEFS.elf_sprites.speed * 1.2) && Math.abs(s5.attackCooldown - CARD_DEFS.elf_sprites.attackCooldown) < 1e-6],
          ['elf_archer', (_s1, s3, s5) => s3.damage === Math.round(Math.round(CARD_DEFS.elf_archer.baseDamage * 1.36) * 1.25) && s5.attackRange === Math.round(CARD_DEFS.elf_archer.attackRange * 1.2)],
          ['elf_dancer', (_s1, s3, s5) => Math.abs(s3.attackCooldown - CARD_DEFS.elf_dancer.attackCooldown / 1.18) < 1e-6 && s5.damage === Math.round(Math.round(CARD_DEFS.elf_dancer.baseDamage * 1.72) * 1.18)],
          ['elf_stag', (s1, s3, s5) => s1.chargeStunDur === 0 && s3.chargeStunDur === 0.7 && s3.stunOnHit === 0 && s5.speed === Math.round(CARD_DEFS.elf_stag.speed * 1.2)],
          ['elf_treant', (s1, s3, s5) => s1.stunOnHit === 0 && s3.stunOnHit === 0.6 && s5.armorPct === 0.25],
          ['elf_volley', (_s1, _s3, s5) => s5.damage === Math.round(Math.round(CARD_DEFS.elf_volley.baseDamage * 1.72) * 1.3)],
          ['elf_watchtower', (_s1, _s3, s5) => Math.abs(s5.attackCooldown - CARD_DEFS.elf_watchtower.attackCooldown / 1.25) < 1e-6],
          ['elf_shadow_archer', (s1, _s3, s5) => Math.abs(s1.attackCooldown - CARD_DEFS.elf_shadow_archer.attackCooldown) < 1e-6 && Math.abs(s5.attackCooldown - CARD_DEFS.elf_shadow_archer.attackCooldown / 1.22) < 1e-6],
          ['spartan_hoplites', (s1, s3, s5) => s1.firstHitShield === false && s3.firstHitShield === true && s5.armorPct === 0.25],
          ['spartan_javelin', (_s1, s3, s5) => s3.damage === Math.round(Math.round(CARD_DEFS.spartan_javelin.baseDamage * 1.36) * 1.25) && s5.attackRange === Math.round(CARD_DEFS.spartan_javelin.attackRange * 1.2)],
          ['spartan_captain', (_s1, s3, s5) => Math.abs(s3.attackCooldown - CARD_DEFS.spartan_captain.attackCooldown / 1.2) < 1e-6 && s3.damage === Math.round(CARD_DEFS.spartan_captain.baseDamage * 1.36) && s5.splashRadius === Math.round(CARD_DEFS.spartan_captain.splashRadius * 1.3)],
          ['spartan_chariot', (s1, s3, s5) => s1.gateDmgMult === 1 && s3.gateDmgMult === 1.35 && s5.chargeStunDur === 0.9 && s5.stunOnHit === 0],
          ['spartan_ballista', (_s1, s3, s5) => s3.damage === Math.round(Math.round(CARD_DEFS.spartan_ballista.baseDamage * 1.36) * 1.25) && s5.gateDmgMult === 1.25],
          ['spartan_flare', (_s1, _s3, s5) => s5.damage === Math.round(Math.round(CARD_DEFS.spartan_flare.baseDamage * 1.72) * 1.3)],
          ['spartan_turret', (_s1, _s3, s5) => s5.splashRadius === Math.round(CARD_DEFS.spartan_turret.splashRadius * 1.25)],
          ['spartan_oracle', (s1, _s3, s5) => s1.armorPct === 0 && s5.armorPct === 0.25],
          ['goblin_swarm', (s1, s3, s5) => s1.spawnCount === 4 && s3.spawnCount === 5 && s5.speed === Math.round(CARD_DEFS.goblin_swarm.speed * 1.18) && Math.abs(s5.attackCooldown - CARD_DEFS.goblin_swarm.attackCooldown / 1.18) < 1e-6],
          ['crossbow', (_s1, s3, s5) => s3.damage === Math.round(Math.round(CARD_DEFS.crossbow.baseDamage * 1.36) * 1.25) && s5.attackRange === Math.round(CARD_DEFS.crossbow.attackRange * 1.2)],
          ['sapper_duo', (_s1, s3, s5) => s3.splashRadius === Math.round(CARD_DEFS.sapper_duo.splashRadius * 1.3) && s5.speed === Math.round(CARD_DEFS.sapper_duo.speed * 1.2)],
          ['orc_brute', (_s1, s3, s5) => s3.knockbackForce === Math.round(CARD_DEFS.orc_brute.knockbackForce * 1.45) && s5.splashRadius === Math.round(CARD_DEFS.orc_brute.splashRadius * 1.25)],
          ['warlord', (s1, s3, s5) => s1.stunOnHit === 0 && s3.stunOnHit === 0.7 && s5.gateDmgMult === 1.3],
          ['barrel_roll', (_s1, _s3, s5) => s5.damage === Math.round(Math.round(CARD_DEFS.barrel_roll.baseDamage * 1.72) * 1.3)],
          ['orc_hut', (s1, s3, s5) => s1.spawnCount === 2 && s3.spawnCount === 2 && s5.spawnCount === 2],
          ['orc_bombardier', (_s1, s3, s5) => s3.splashRadius === Math.round(CARD_DEFS.orc_bombardier.splashRadius * 1.25) && s5.damage === Math.round(Math.round(CARD_DEFS.orc_bombardier.baseDamage * 1.72) * 1.25) && s5.gateDmgMult === 1.25],
          ['wiz_sparks', (s1, s3, s5) => s1.spawnCount === 4 && s3.spawnCount === 5 && s5.damage === Math.round(Math.round(CARD_DEFS.wiz_sparks.baseDamage * 1.72) * 1.15) && Math.abs(s5.attackCooldown - CARD_DEFS.wiz_sparks.attackCooldown) < 1e-6],
          ['wiz_pyro', (_s1, s3, s5) => s3.damage === Math.round(Math.round(CARD_DEFS.wiz_pyro.baseDamage * 1.36) * 1.25) && s5.splashRadius === Math.round(CARD_DEFS.wiz_pyro.splashRadius * 1.25)],
          ['wiz_prism', (_s1, s3, s5) => s3.damage === Math.round(Math.round(CARD_DEFS.wiz_prism.baseDamage * 1.36) * 1.25) && Math.abs(s3.attackCooldown - CARD_DEFS.wiz_prism.attackCooldown) < 1e-6 && Math.abs(s5.attackCooldown - CARD_DEFS.wiz_prism.attackCooldown / 1.2) < 1e-6],
          ['wiz_golem', (s1, s3, s5) => s1.stunOnHit === 0 && s3.stunOnHit === 0.6 && s5.armorPct === 0.25],
          ['wiz_phoenix', (s1, s3, s5) => s1.stunOnHit === 0 && s3.stunOnHit === 0.7 && s5.gateDmgMult === 1.3],
          ['wiz_fireball', (_s1, _s3, s5) => s5.damage === Math.round(Math.round(CARD_DEFS.wiz_fireball.baseDamage * 1.72) * 1.35)],
          ['wiz_manawell', (s1, s3, s5) => s1.damage === 1 && s3.damage === 1 && s5.damage === 2],
          ['wiz_arcanist', (_s1, _s3, s5) => s5.attackRange === Math.round(CARD_DEFS.wiz_arcanist.attackRange * 1.15)],
        ];
        check(statsChecks.length === 40, `Expected 40 card stat checks, got ${statsChecks.length}`);
        for (const [cardId, fn] of statsChecks) {
          const s1 = getCardStatsAtLevel(cardId, 1);
          const s3 = getCardStatsAtLevel(cardId, 3);
          const s5 = getCardStatsAtLevel(cardId, 5);
          check(fn(s1, s3, s5), `getCardStatsAtLevel Lv.1/3/5 audit failed for ${cardId}: s1=${JSON.stringify(s1)}, s3=${JSON.stringify(s3)}, s5=${JSON.stringify(s5)}`);
        }

        // 4. Track 4: Live ExpeditionEngine spawnPlayerBuilding() Non-Doubling Probe
        const bSave = createDefaultSave();
        bSave.cardLevels.elf_watchtower = 5;
        bSave.cardLevels.human_shrine = 5;
        bSave.cardLevels.spartan_turret = 5;
        bSave.equippedDeck = ['elf_watchtower', 'human_shrine', 'spartan_turret', 'guard', 'squire_trio'];
        const { engine: engBldg } = createHeadlessEngine(ExpeditionEngine, bSave, 'elven_greatwood', 3);
        try {
          engBldg.ownedPerks.clear();
          const watchStats = getCardStatsAtLevel('elf_watchtower', 5);
          engBldg.spawnPlayerBuilding('elf_watchtower', 0, 210, 820, watchStats);
          const watchBldg = engBldg.buildings[engBldg.buildings.length - 1];
          check(
            Math.abs(watchBldg.pulseInterval - watchStats.attackCooldown) < 1e-6,
            `elf_watchtower Lv.5 pulseInterval must equal stats.attackCooldown (${watchStats.attackCooldown}, no double division), got ${watchBldg.pulseInterval}`
          );

          const shrineStats = getCardStatsAtLevel('human_shrine', 5);
          engBldg.spawnPlayerBuilding('human_shrine', 0, 210, 860, shrineStats);
          const shrineBldg = engBldg.buildings[engBldg.buildings.length - 1];
          check(
            shrineBldg.range === shrineStats.attackRange,
            `human_shrine Lv.5 range must equal stats.attackRange (${shrineStats.attackRange}, no double *1.25), got ${shrineBldg.range}`
          );

          const turretStats = getCardStatsAtLevel('spartan_turret', 5);
          engBldg.spawnPlayerBuilding('spartan_turret', 1, 630, 860, turretStats);
          const turretBldg = engBldg.buildings[engBldg.buildings.length - 1];
          check(
            turretBldg.splashRadius === turretStats.splashRadius,
            `spartan_turret Lv.5 splashRadius must equal stats.splashRadius (${turretStats.splashRadius}, no double *1.25), got ${turretBldg.splashRadius}`
          );
        } finally {
          engBldg.destroy();
        }
      });

      // =======================================================================
      // Probe R28: Pass 1 — Zero Phantom Keep/Gate Projectiles & Frame-0 Damage
      // =======================================================================
      await runProbe('Probe R28: Zero Phantom Keep/Gate Projectiles & Zero Frame-0 Damage', async () => {
        // 1. Target dies mid-windup before 0.34 hit frame -> zero phantom gate projectiles
        const saveA = createDefaultSave();
        saveA.equippedDeck = ['elf_archer', 'guard', 'squire_trio', 'arrow_rain', 'frost_nova'];
        const { engine: engA } = createHeadlessEngine(ExpeditionEngine, saveA, 'elven_greatwood', 3);
        try {
          engA.pendingSpawns = [];
          engA.units = [];
          engA.projectiles = [];
          const arcStats = getCardStatsAtLevel('elf_archer', 1);
          engA.spawnPlayerCardUnits('elf_archer', 0, 210, 720, { ...arcStats, spawnCount: 1 }, true);
          const archer = engA.units[0];
          engA.spawnEnemyUnit(0, 'goblin');
          const foe = engA.units[1];
          foe.x = 210;
          foe.y = 580;
          foe.hp = 10;
          archer.attackCd = 0;

          const initGateHp = engA.gateHp;
          engA.updateSimulation(0.05); // Begins attack windup on foe
          check(
            archer.state === 'attack' && archer.targetUnitId === foe.id && !archer.attackHitDealt,
            `Archer must enter attack windup on foe before hit frame`
          );
          // Kill target mid-windup before hit frame 0.34
          foe.hp = 0;
          engA.rebuildUnitCaches();
          engA.executeUnitAttack(archer);
          check(
            engA.projectiles.length === 0 && engA.gateHp === initGateHp,
            `Mid-windup target death must NOT launch a phantom Keep/Gate projectile (projs=${engA.projectiles.length}, gate=${engA.gateHp}/${initGateHp})`
          );
        } finally {
          engA.destroy();
        }

        // 2. Neutral LaneCache: zero frame-0 damage, real targetCacheId projectile, mid-windup death guard
        const { engine: engC } = createHeadlessEngine(ExpeditionEngine, saveA, 'elven_greatwood', 3);
        try {
          engC.pendingSpawns = [];
          engC.units = [];
          engC.projectiles = [];
          engC.spawnEnemyUnit(1, 'orc');
          engC.units[0].y = 200;
          engC.units[0].hp = 99999;
          engC.units[0].stunTimer = 999;

          engC.caches = [{ id: 901, lane: 0, x: 210, y: 660, kind: 'mana_crystal', hp: 200, maxHp: 200, radius: 22, hitFlash: 0 }];
          const arcStats = getCardStatsAtLevel('elf_archer', 1);
          engC.spawnPlayerCardUnits('elf_archer', 0, 210, 790, { ...arcStats, spawnCount: 1 }, true);
          const archer = engC.units.find((u) => u.team === 'player');
          archer.attackCd = 0;

          const initGateHp = engC.gateHp;
          engC.updateSimulation(0.05);
          check(
            archer.state === 'attack' && archer.targetCacheId === 901 && engC.caches[0].hp === 200,
            `Archer targeting LaneCache must deal 0 frame-0 damage (state=${archer.state}, targetCacheId=${archer.targetCacheId}, hp=${engC.caches[0].hp})`
          );

          // Advance past hit frame 0.34 -> launches real projectile with targetCacheId
          stepSim(engC, 0.25, 0.05);
          const cacheProj = engC.projectiles.find((p) => p.team === 'player');
          check(
            Boolean(cacheProj) && cacheProj.targetCacheId === 901 && cacheProj.targetBuilding === undefined && cacheProj.targetUnitId === undefined,
            `Archer cache projectile must set targetCacheId=901 with no phantom targetBuilding/targetUnitId`
          );
          stepSim(engC, 0.45, 0.05);
          check(
            engC.caches[0].hp < 200 && engC.gateHp === initGateHp,
            `Archer projectile must damage LaneCache without touching gateHp (cache=${engC.caches[0].hp}/200, gate=${engC.gateHp}/${initGateHp})`
          );

          // Mid-windup cache death prevents phantom shot
          engC.projectiles = [];
          archer.attackCd = 0;
          archer.state = 'attack';
          archer.targetCacheId = 901;
          engC.caches[0].hp = 0;
          engC.executeUnitAttack(archer);
          check(
            engC.projectiles.length === 0,
            `Dead LaneCache mid-windup must emit 0 projectiles (got ${engC.projectiles.length})`
          );
        } finally {
          engC.destroy();
        }

        // 3. Deployed Player Building: zero frame-0 damage, real targetPlayerBuildingId projectile & sapper mid-windup guard
        const saveB = createDefaultSave();
        saveB.equippedDeck = ['human_shrine', 'guard', 'squire_trio', 'arrow_rain', 'frost_nova'];
        const { engine: engB } = createHeadlessEngine(ExpeditionEngine, saveB, 'elven_greatwood', 3);
        try {
          engB.pendingSpawns = [];
          engB.units = [];
          engB.projectiles = [];
          engB.spawnPlayerBuilding('human_shrine', 0, 210, 820, getCardStatsAtLevel('human_shrine', 1));
          const bldg = engB.buildings[0];
          const initBldgHp = bldg.hp;
          const initKeepHp = engB.keepHp;

          // Enemy archer targeting deployed building
          engB.spawnEnemyUnit(0, 'archer');
          const eArc = engB.units[0];
          eArc.x = 210;
          eArc.y = 670;
          eArc.attackCd = 0;
          const expectedDecay1 = (bldg.maxHp / bldg.duration) * 0.05;
          engB.updateSimulation(0.05);
          check(
            eArc.state === 'attack' &&
              eArc.targetPlayerBuildingId === bldg.id &&
              !eArc.attackHitDealt &&
              Math.abs(bldg.hp - (initBldgHp - expectedDecay1)) < 0.05,
            `Enemy archer targeting player building must deal 0 frame-0 damage (hp=${bldg.hp}, expected=${initBldgHp - expectedDecay1})`
          );
          stepSim(engB, 0.25, 0.05);
          const bldgProj = engB.projectiles.find((p) => p.team === 'enemy');
          check(
            Boolean(bldgProj) && bldgProj.targetPlayerBuildingId === bldg.id && bldgProj.targetBuilding === undefined,
            `Enemy projectile aimed at player building must set targetPlayerBuildingId with no phantom Keep target`
          );
          stepSim(engB, 0.45, 0.05);
          check(
            bldg.hp < initBldgHp - 15 && engB.keepHp === initKeepHp,
            `Enemy projectile must damage player building without touching keepHp`
          );

          // Enemy sapper mid-windup death guard when building dies before detonation
          engB.units = [];
          engB.spawnEnemyUnit(0, 'sapper');
          const eSap = engB.units[0];
          eSap.x = 210;
          eSap.y = 785;
          eSap.attackCd = 0;
          bldg.hp = 500;
          const expectedSapperDecay = (bldg.maxHp / bldg.duration) * 0.05;
          engB.updateSimulation(0.05);
          check(
            eSap.state === 'attack' &&
              eSap.targetPlayerBuildingId === bldg.id &&
              !eSap.attackHitDealt &&
              Math.abs(bldg.hp - (500 - expectedSapperDecay)) < 0.05,
            `Enemy sapper targeting player building must deal 0 frame-0 damage (hp=${bldg.hp})`
          );
          bldg.hp = 0;
          engB.executeUnitAttack(eSap);
          check(
            eSap.hp > 0 && engB.keepHp === initKeepHp,
            `Enemy sapper must NOT suicide when targeted player building dies mid-windup (sapperHp=${eSap.hp})`
          );
        } finally {
          engB.destroy();
        }
      });

      // =======================================================================
      // Probe R29: Pass 1 — Keep Lv.1–5 Decree Rarity Clamping & Notice UI
      // =======================================================================
      await runProbe('Probe R29: Keep Lv.1-5 Decree Rarity Clamping & Smart Next Step', async () => {
        check(
          JSON.stringify(PERK_RARITY_ORDER) === JSON.stringify(['common', 'uncommon', 'rare', 'epic', 'heroic']),
          `PERK_RARITY_ORDER mismatch: ${JSON.stringify(PERK_RARITY_ORDER)}`
        );
        const expectedByKeep = [
          [1, 'common'],
          [2, 'uncommon'],
          [3, 'rare'],
          [4, 'epic'],
          [5, 'heroic'],
          [6, 'heroic'],
        ];
        for (const [lv, expRar] of expectedByKeep) {
          check(
            getMaxDecreeRarityForKeepLevel(lv) === expRar,
            `getMaxDecreeRarityForKeepLevel(${lv}) expected '${expRar}', got '${getMaxDecreeRarityForKeepLevel(lv)}'`
          );
        }
        check(
          clampDecreeRarity('heroic', 'common') === 'common' &&
            clampDecreeRarity('epic', 'uncommon') === 'uncommon' &&
            clampDecreeRarity('common', 'rare') === 'common' &&
            clampDecreeRarity('heroic', 'heroic') === 'heroic',
          'clampDecreeRarity failed boundary clamping'
        );
        check(
          CASTLE_BUILDINGS.keep.levelDescriptions[0].includes('3 starting Mana') &&
            CASTLE_BUILDINGS.keep.levelDescriptions[0].includes('Common Decrees') &&
            CASTLE_BUILDINGS.keep.levelDescriptions[1].includes('Uncommon Decrees') &&
            CASTLE_BUILDINGS.keep.levelDescriptions[2].includes('Rare Decrees') &&
            CASTLE_BUILDINGS.keep.levelDescriptions[3].includes('Epic Decrees') &&
            CASTLE_BUILDINGS.keep.levelDescriptions[4].includes('Heroic Decrees'),
          'CASTLE_BUILDINGS.keep.levelDescriptions must preserve 3 starting Mana and advertise Decree Rarity unlocks'
        );

        const rank = (r) => PERK_RARITY_ORDER.indexOf(r);
        for (let keepLv = 1; keepLv <= 5; keepLv++) {
          const sv = createDefaultSave();
          sv.castleLevels.keep = keepLv;
          const { engine, getHud } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
          try {
            const h = getHud();
            const expectedMax = getMaxDecreeRarityForKeepLevel(keepLv);
            check(
              h.keepLevel === keepLv && h.maxDecreeRarity === expectedMax,
              `Keep Lv.${keepLv} HUD snapshot mismatch: keepLevel=${h.keepLevel}, maxDecreeRarity=${h.maxDecreeRarity}`
            );
            let sawHeroic = false;
            for (let i = 0; i < 35; i++) {
              engine.ownedPerks.clear();
              engine.rollPerkChoices(false, true); // Boss wave upper-tail roll
              for (const choice of engine.perkChoices) {
                check(
                  rank(choice.rolledRarity) <= rank(expectedMax),
                  `Keep Lv.${keepLv} Boss roll exceeded max rarity '${expectedMax}': got '${choice.rolledRarity}'`
                );
                if (choice.rolledRarity === 'heroic') sawHeroic = true;
              }
            }
            if (keepLv === 5) {
              check(sawHeroic, 'Keep Lv.5 Boss wave rolls over 35 trials should include heroic');
            }
          } finally {
            engine.destroy();
          }
        }

        const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
        const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
        check(
          expHudSrc.includes('decree-rarity-cap-notice') &&
            expHudSrc.includes('hud.keepLevel < 5') &&
            appSrc.includes('Uncommon Decrees') &&
            appSrc.includes('Rare Decrees') &&
            appSrc.includes('Epic Decrees') &&
            appSrc.includes('Heroic Decrees'),
          'ExpeditionHUD.tsx and App.tsx must wire .decree-rarity-cap-notice and Keep rarity Smart Next Step copy'
        );
      });

      // =======================================================================
      // Probe R30: Pass 1 — human_aegis_nova, Crownward (2/4/6) & Shield Chill Gate
      // =======================================================================
      await runProbe('Probe R30: human_aegis_nova, Crownward (2/4/6) & Universal Shield Chill Gate', async () => {
        const sv = createDefaultSave();
        sv.equippedDeck = ['guard', 'squire_trio', 'elf_archer', 'goblin_swarm', 'spartan_javelin', 'wiz_pyro'];
        const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 3);
        try {
          // 1. Crownward (2) = 8%, (4) = 20% + 3%/s regen after 3s OOC, (6) = 32% + 8% AoE heal once per spawn
          engine.ownedPerks.clear();
          engine.spawnPlayerCardUnits('guard', 0, 210, 760, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
          const g2 = engine.units[engine.units.length - 1];
          check(
            g2.maxShieldHp === Math.round(g2.maxHp * 0.08),
            `Crownward (2) expected 8% shield (${Math.round(g2.maxHp * 0.08)}), got ${g2.maxShieldHp}`
          );

          engine.ownedPerks.set('crownward_emblem', 2); // 2 cards + 2 emblem = 4 (Tier 4)
          engine.spawnPlayerCardUnits('guard', 0, 210, 760, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
          const g4 = engine.units[engine.units.length - 1];
          check(
            g4.maxShieldHp === Math.round(g4.maxHp * 0.2),
            `Crownward (4) expected 20% shield (${Math.round(g4.maxHp * 0.2)}), got ${g4.maxShieldHp}`
          );
          g4.shieldHp = 0;
          g4.outOfCombatTimer = 3.1;
          g4.stunTimer = 0;
          engine.pendingSpawns = [];
          engine.units = [g4];
          engine.spawnEnemyUnit(1, 'orc');
          engine.units[1].hp = 99999;
          engine.units[1].stunTimer = 999;
          engine.updateSimulation(1.0);
          check(
            Math.abs(g4.shieldHp - g4.maxShieldHp * 0.03) < 0.2,
            `Crownward (4) OOC >= 3s must regen 3%/s shield (${(g4.maxShieldHp * 0.03).toFixed(2)}), got ${g4.shieldHp.toFixed(2)}`
          );

          // 2. human_aegis_nova: aliveSec < 0.5 blocks, >= 0.5 fires once-per-spawn off maxShieldHp * (0.25 + 0.1*lv) through armor, 85px, -55 kb
          sv.equippedDeck = ['guard', 'squire_trio', 'royal_cleric', 'sun_knight', 'elf_archer', 'goblin_swarm'];
          engine.ownedPerks.set('crownward_emblem', 2); // 4 cards + 2 emblem = 6 (Tier 6: 32% shield)
          engine.ownedPerks.set('human_aegis_nova', 2); // 0.45 * maxShieldHp
          engine.units = [];
          engine.spawnPlayerCardUnits('guard', 0, 210, 760, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
          engine.spawnPlayerCardUnits('squire_trio', 0, 260, 760, { ...getCardStatsAtLevel('squire_trio', 1), spawnCount: 1 }, true);
          const g6 = engine.units[0];
          const injuredAlly = engine.units[1];
          check(
            g6.maxShieldHp === Math.round(g6.maxHp * 0.32),
            `Crownward (6) expected 32% shield (${Math.round(g6.maxHp * 0.32)}), got ${g6.maxShieldHp}`
          );
          injuredAlly.maxHp = 1000;
          injuredAlly.hp = 500;

          engine.spawnEnemyUnit(0, 'orc');
          engine.spawnEnemyUnit(0, 'orc');
          const nearFoe = engine.units[2];
          const farFoe = engine.units[3];
          nearFoe.x = g6.x + 50; nearFoe.y = g6.y; nearFoe.maxHp = 1000; nearFoe.hp = 1000; nearFoe.armorPct = 0.2; nearFoe.kbVy = 0;
          farFoe.x = g6.x + 100; farFoe.y = g6.y; farFoe.maxHp = 1000; farFoe.hp = 1000; farFoe.armorPct = 0;

          // aliveSec < 0.5 -> Aegis Nova must NOT trigger
          g6.aliveSec = 0.2;
          engine.damageUnit(g6, g6.shieldHp + 1);
          check(
            g6.aegisNovaTriggered === false && nearFoe.hp === 1000,
            `human_aegis_nova must NOT trigger when aliveSec < 0.5 (hp=${nearFoe.hp})`
          );
          // Also verify Crownward (6) AoE heal pulse fired once (aegisPulseTriggered = true) and doesn't repeat
          check(
            g6.aegisPulseTriggered === true && Math.abs(injuredAlly.hp - 580) < 0.1,
            `Crownward (6) shield break must heal nearby ally 8% Max HP (500 -> 580), got ${injuredAlly.hp}`
          );

          // Restore shield, advance aliveSec >= 0.5, break shield -> Aegis Nova fires once + AoE heal does NOT repeat
          g6.shieldHp = g6.maxShieldHp;
          g6.aliveSec = 0.6;
          injuredAlly.hp = 500;
          nearFoe.kbVy = 0;
          engine.damageUnit(g6, g6.shieldHp + 1);
          const expectedNovaRaw = Math.round(g6.maxShieldHp * 0.45);
          const expectedNovaAfterArmor = expectedNovaRaw * 0.8;
          check(
            g6.aegisNovaTriggered === true &&
              Math.abs((1000 - nearFoe.hp) - expectedNovaAfterArmor) < 0.5 &&
              nearFoe.kbVy === -55 &&
              farFoe.hp === 1000 &&
              injuredAlly.hp === 500,
            `human_aegis_nova Lv.2 must deal ${expectedNovaAfterArmor} after 20% armor within 85px with -55 kbVy, leave 100px foe untouched, and not re-fire Crownward (6) pulse (got dmg=${1000 - nearFoe.hp}, kbVy=${nearFoe.kbVy}, farHp=${farFoe.hp}, allyHp=${injuredAlly.hp})`
          );

          // Restore shield again -> Aegis Nova must NOT trigger a 2nd time on same unit
          g6.shieldHp = g6.maxShieldHp;
          engine.damageUnit(g6, g6.shieldHp + 1);
          check(
            Math.abs((1000 - nearFoe.hp) - expectedNovaAfterArmor) < 0.5,
            'human_aegis_nova must be capped to once per unit spawn'
          );

          // Non-Crownward unit (warlord) with Frost Shield must NOT trigger human_aegis_nova
          engine.ownedPerks.set('frost_shields', 2);
          engine.spawnPlayerCardUnits('warlord', 0, 210, 760, { ...getCardStatsAtLevel('warlord', 1), spawnCount: 1 }, true);
          const warlord = engine.units[engine.units.length - 1];
          warlord.aliveSec = 1.0;
          nearFoe.x = warlord.x + 30; nearFoe.y = warlord.y; nearFoe.hp = 1000;
          engine.damageUnit(warlord, warlord.shieldHp + 1);
          check(
            warlord.aegisNovaTriggered === false && nearFoe.hp === 1000,
            'human_aegis_nova must NOT trigger on non-Crownward unit (warlord)'
          );

          // 3. Universal Shield Melee Chill Gate
          engine.ownedPerks.clear();
          engine.ownedPerks.set('crownward_emblem', 1); // Royal Shield active, frost_shields = 0
          engine.units = [];
          engine.spawnPlayerCardUnits('guard', 0, 210, 760, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
          engine.spawnPlayerCardUnits('squire_trio', 0, 210, 780, { ...getCardStatsAtLevel('squire_trio', 1), spawnCount: 1 }, true);
          engine.spawnEnemyUnit(0, 'goblin');
          engine.spawnEnemyUnit(0, 'archer');
          const [guardU, squireU, meleeFoe, rangedFoe] = engine.units;
          engine.damageUnit(guardU, 5, 0, 0, meleeFoe);
          check(meleeFoe.slowTimer === 0, 'Base Crownward Royal Shield with frost_shields=0 must NOT chill melee');

          engine.ownedPerks.set('frost_shields', 1);
          engine.damageUnit(squireU, 5, 0, 0, meleeFoe);
          check(meleeFoe.slowTimer === 0, 'Squire with frost_shields > 0 must NOT chill melee (guard/warlord only)');

          engine.damageUnit(guardU, 5, 0, 0, rangedFoe);
          check(rangedFoe.slowTimer === 0, 'frost_shields must NOT chill ranged attackers');

          engine.damageUnit(guardU, 5, 0, 0, meleeFoe);
          check(
            meleeFoe.slowTimer >= 2.2 && meleeFoe.slowFactor >= 0.35,
            `frost_shields on guard must chill melee attacker (slowTimer=${meleeFoe.slowTimer}, slowFactor=${meleeFoe.slowFactor})`
          );

          const meleeFoe2 = { ...meleeFoe, id: 99999, slowTimer: 0, slowFactor: 0 };
          engine.spawnPlayerCardUnits('warlord', 0, 210, 760, { ...getCardStatsAtLevel('warlord', 1), spawnCount: 1 }, true);
          const warU = engine.units[engine.units.length - 1];
          engine.damageUnit(warU, 5, 0, 0, meleeFoe2);
          check(
            meleeFoe2.slowTimer >= 2.2 && meleeFoe2.slowFactor >= 0.35,
            `frost_shields on warlord must chill melee attacker`
          );
        } finally {
          engine.destroy();
        }
      });

      // =======================================================================
      // Probe R31: Pass 1 — human_lance_impact, royal_cleric, divine_mend & field_medic
      // =======================================================================
      await runProbe('Probe R31: human_lance_impact First-Hit, Cleric Scaling, Divine Mend & Field Medic', async () => {
        const sv = createDefaultSave();
        sv.equippedDeck = ['guard', 'royal_cleric', 'elf_archer', 'goblin_swarm', 'spartan_javelin'];
        const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 3);
        try {
          engine.pendingSpawns = [];
          engine.ownedPerks.set('human_lance_impact', 2); // +44% first-hit dmg + 0.75s stun
          engine.ownedPerks.set('vanguard_steel', 5); // +50% dmg (excluded for healers)
          engine.ownedPerks.set('role_eagle_eye', 5); // +70% dmg (excluded for healers)
          engine.ownedPerks.set('frost_shields', 1); // 15% frost shield
          // 2 Crownward cards in deck -> Crownward (2) = 12% Royal Shield
          engine.ownedPerks.set('role_field_medic', 2); // +20% Royal Shield ONLY (+36% heal)
          engine.ownedPerks.set('human_divine_mend', 8); // Clamped to 2.5s haste

          const guardStats = getCardStatsAtLevel('guard', 1);
          const squireStats = getCardStatsAtLevel('squire_trio', 1);
          const sunStats = getCardStatsAtLevel('sun_knight', 1);
          const clericStats = getCardStatsAtLevel('royal_cleric', 1);
          const arcStats = getCardStatsAtLevel('elf_archer', 1);

          engine.units = [];
          engine.spawnPlayerCardUnits('guard', 0, 210, 760, { ...guardStats, spawnCount: 1 }, true);
          engine.spawnPlayerCardUnits('squire_trio', 0, 210, 760, { ...squireStats, spawnCount: 1 }, true);
          engine.spawnPlayerCardUnits('sun_knight', 0, 210, 760, { ...sunStats, spawnCount: 1 }, true);
          engine.spawnPlayerCardUnits('royal_cleric', 0, 210, 760, { ...clericStats, spawnCount: 1 }, true);
          engine.spawnPlayerCardUnits('elf_archer', 0, 210, 760, { ...arcStats, spawnCount: 1 }, true);
          const [guardU, squireU, sunU, clericU, archerU] = engine.units;

          check(
            guardU.firstHitBonusReady === true &&
              squireU.firstHitBonusReady === true &&
              sunU.firstHitBonusReady === true &&
              clericU.firstHitBonusReady === false &&
              archerU.firstHitBonusReady === false,
            'firstHitBonusReady must be true only on guard/squire_trio/sun_knight'
          );

          // guard.damage should NOT include human_lance_impact permanently
          const expectedGuardDmg = Math.round(guardStats.damage * 1.5); // vanguard_steel Lv5 only
          check(
            guardU.damage === expectedGuardDmg,
            `human_lance_impact must NOT permanently increase spawn damage (expected ${expectedGuardDmg}, got ${guardU.damage})`
          );

          // royal_cleric excluded from vanguard_steel & role_eagle_eye
          check(
            clericU.damage === clericStats.damage &&
              archerU.damage === Math.round(arcStats.damage * (1 + 0.5 + 0.7)),
            `royal_cleric must stay at base damage (${clericStats.damage}, got ${clericU.damage}) while elf_archer scales (${archerU.damage})`
          );

          // role_field_medic +10%/lv applies to Royal Shield (0.08 * 1.2) ONLY, NOT frost_shields (0.15)
          const expectedShield = Math.round(guardU.maxHp * (0.15 + 0.08 * 1.2));
          check(
            guardU.maxShieldHp === expectedShield,
            `role_field_medic Lv2 expected shield ${expectedShield} (0.15 frost + 0.08*1.2 royal), got ${guardU.maxShieldHp}`
          );

          // human_lance_impact: whiff on dead target preserves firstHitBonusReady; 1st hit +44% & 0.75s stun; 2nd hit base dmg & 0 stun
          engine.spawnEnemyUnit(0, 'orc');
          const foe = engine.units[engine.units.length - 1];
          foe.maxHp = 5000;
          foe.hp = 0;
          foe.armorPct = 0;
          guardU.targetUnitId = foe.id;
          engine.executeUnitAttack(guardU);
          check(
            guardU.firstHitBonusReady === true,
            'firstHitBonusReady must stay true if target dies mid-windup before hit'
          );

          foe.hp = 5000;
          foe.stunTimer = 0;
          engine.executeUnitAttack(guardU);
          const firstHitDmg = 5000 - foe.hp;
          check(
            firstHitDmg === Math.round(guardU.damage * 1.44) &&
              foe.stunTimer >= 0.75 &&
              guardU.firstHitBonusReady === false,
            `Lance 1st hit expected dmg=${Math.round(guardU.damage * 1.44)}, stun>=0.75, ready=false; got dmg=${firstHitDmg}, stun=${foe.stunTimer}, ready=${guardU.firstHitBonusReady}`
          );

          foe.hp = 5000;
          foe.stunTimer = 0;
          engine.executeUnitAttack(guardU);
          const secondHitDmg = 5000 - foe.hp;
          check(
            secondHitDmg === guardU.damage && foe.stunTimer === 0,
            `Lance 2nd hit expected base dmg=${guardU.damage} & stun=0; got dmg=${secondHitDmg}, stun=${foe.stunTimer}`
          );

          // human_divine_mend capped at 2.5s on heal orb & tooltip
          check(
            getPerkDescAtLevel('human_divine_mend', 8).includes('+2.5s Haste'),
            `getPerkDescAtLevel('human_divine_mend', 8) must cap at +2.5s Haste`
          );
          guardU.hasteTimer = 0;
          guardU.hp = 100;
          engine.projectiles.push({
            team: 'player',
            x: guardU.x,
            y: guardU.y,
            startX: clericU.x,
            startY: clericU.y,
            targetX: guardU.x,
            targetY: guardU.y,
            targetUnitId: guardU.id,
            attackerId: clericU.id,
            isHeal: true,
            kind: 'arcane',
            style: 'heal_orb',
            progress: 0.99,
            duration: 0.2,
            damage: clericU.damage,
            slowFactor: 0,
            slowDuration: 0,
            splashRadius: 0,
          });
          engine.updateProjectiles(0.1);
          check(
            Math.abs(guardU.hasteTimer - 2.5) < 0.01,
            `human_divine_mend Lv.8 hasteTimer must cap at 2.5s, got ${guardU.hasteTimer}`
          );
        } finally {
          engine.destroy();
        }
      });

      // =======================================================================
      // Probe R32: Pass 1 — isSwarm Tagging & Boss/Miniboss Draft Slot 3
      // =======================================================================
      await runProbe('Probe R32: isSwarm (spawnCount>=3 && manaCost<=2) & Slot 3 Non-Double Faction', async () => {
        const swarmCards = Object.values(CARD_DEFS)
          .filter((d) => d.kind === 'unit' && d.spawnCount >= 3 && d.manaCost <= 2)
          .map((d) => d.id)
          .sort();
        check(
          JSON.stringify(swarmCards) === JSON.stringify(['elf_sprites', 'goblin_swarm', 'squire_trio', 'wiz_sparks']),
          `Swarm cards expected ['elf_sprites','goblin_swarm','squire_trio','wiz_sparks'], got ${JSON.stringify(swarmCards)}`
        );

        const sv = createDefaultSave();
        sv.equippedDeck = ['guard', 'sun_knight', 'spartan_hoplites', 'spartan_javelin', 'royal_cleric'];
        const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 5);
        try {
          // Non-swarm deck must never be offered role_swarm_rush
          for (let i = 0; i < 30; i++) {
            engine.ownedPerks.clear();
            engine.rollPerkChoices(true, false);
            check(
              !engine.perkChoices.some((c) => c.perk.id === 'role_swarm_rush'),
              'Deck without spawnCount>=3 && manaCost<=2 must not be offered role_swarm_rush'
            );
          }

          // Boss/Miniboss Slot 3 must pick universal (not a 2nd faction boon) when universal boons exist
          for (const [isMini, isBoss] of [
            [true, false],
            [false, true],
          ]) {
            for (let i = 0; i < 20; i++) {
              engine.ownedPerks.clear();
              engine.rollPerkChoices(isMini, isBoss);
              const slot3 = engine.perkChoices[2];
              check(
                slot3 && slot3.perk.category === 'universal',
                `Miniboss/Boss Slot 3 must pick 'universal', got ${slot3?.perk?.id} (${slot3?.perk?.category})`
              );
            }
          }

          // Verify role_swarm_rush applies +10%/lv atkSpd & +8%/lv moveSpd ONLY to isSwarm cards
          engine.ownedPerks.clear();
          engine.ownedPerks.set('role_swarm_rush', 2); // +20% atkSpd, +16% moveSpd
          const sqStats = getCardStatsAtLevel('squire_trio', 1);
          const sunStats = getCardStatsAtLevel('sun_knight', 1);
          engine.units = [];
          engine.spawnPlayerCardUnits('squire_trio', 0, 210, 760, { ...sqStats, spawnCount: 1 }, true);
          engine.spawnPlayerCardUnits('sun_knight', 0, 210, 760, { ...sunStats, spawnCount: 1 }, true);
          const sqU = engine.units[0];
          const sunU = engine.units[1];
          check(
            Math.abs(sqU.speed - sqStats.speed * 1.16) < 0.01 &&
              Math.abs(sqU.attackCooldown - sqStats.attackCooldown / 1.2) < 0.001 &&
              Math.abs(sunU.speed - sunStats.speed) < 0.01 &&
              Math.abs(sunU.attackCooldown - sunStats.attackCooldown) < 0.001,
            `role_swarm_rush Lv2 must buff squire_trio (+16% spd, +20% atkSpd) and leave sun_knight unchanged`
          );
        } finally {
          engine.destroy();
        }
      });

      // =======================================================================
      // Probe R33: Pass 1 — In-Lane Cache Sight Pull, Sapper Exemption, HP & Hero Skills
      // =======================================================================
      await runProbe('Probe R33: Cache Sight Pull, Sapper Exemption, 90+12W HP & Hero Skills', async () => {
        const sv = createDefaultSave();
        sv.equippedDeck = ['guard', 'sapper_duo', 'squire_trio', 'arrow_rain', 'frost_nova'];
        const { engine: eng1 } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
        try {
          // Verify cache HP formula 90 + waveNum * 12 (on W1 caches spawned with 102 HP)
          eng1.beginWave(1);
          if (eng1.caches.length > 0) {
            check(
              eng1.caches[0].maxHp === 90 + 1 * 12,
              `W1 cache maxHp expected 102 (90+12*1), got ${eng1.caches[0].maxHp}`
            );
          }
          eng1.beginWave(4);
          eng1.caches = [
            { id: 700, lane: 0, x: 210, y: 660, kind: 'supply_crate', hp: 138, maxHp: 138, radius: 22, hitFlash: 0 },
          ];
          eng1.pendingSpawns = [];
          eng1.units = [];
          eng1.spawnEnemyUnit(1, 'orc');
          eng1.units[0].y = 200;
          eng1.units[0].hp = 99999;
          eng1.units[0].stunTimer = 999;

          // Non-sapper guard with reduced sightRange=120 still pulls toward cache at distance 185 (<= Math.max(sightRange, 190))
          eng1.spawnPlayerCardUnits('guard', 0, 210, 845, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
          const guard = eng1.units[1];
          guard.sightRange = 120;
          const y0 = guard.y;
          stepSim(eng1, 0.5, 0.05);
          check(guard.y < y0, 'Guard within 190px of same-lane cache must advance toward it');

          // Sapper ignores neutral LaneCache even at distance 80px
          eng1.spawnPlayerCardUnits('sapper_duo', 0, 210, 740, { ...getCardStatsAtLevel('sapper_duo', 1), spawnCount: 1 }, true);
          const sapper = eng1.units[2];
          sapper.attackCd = 0;
          eng1.updateSimulation(0.05);
          check(
            sapper.targetCacheId === null && sapper.hp > 0,
            `Sapper must ignore neutral LaneCache (targetCacheId=${sapper.targetCacheId}, hp=${sapper.hp})`
          );
        } finally {
          eng1.destroy();
        }

        // Hero Skills damage caches inside AoE / lane
        for (const [cmdId, kitId] of [
          ['monarch', 'crossbow'],
          ['lyra', 'crossbow'],
          ['tinkerspark', 'crossbow'],
          ['ignis', 'crossbow'],
          ['solon', 'crossbow'],
        ]) {
          const skSv = createDefaultSave();
          skSv.equippedCommander = cmdId;
          skSv.equippedKit = kitId;
          const { engine: engSk } = createHeadlessEngine(ExpeditionEngine, skSv, 'elven_greatwood', 3);
          try {
            engSk.pendingSpawns = [];
            engSk.units = [];
            engSk.caches = [
              { id: 800, lane: 0, x: 210, y: 600, kind: 'supply_crate', hp: 500, maxHp: 500, radius: 22, hitFlash: 0 },
            ];
            engSk.spawnEnemyUnit(0, 'orc');
            engSk.units[0].x = 210;
            engSk.units[0].y = 600;
            engSk.units[0].hp = 99999;
            engSk.units[0].stunTimer = 999;
            engSk.rebuildUnitCaches();
            engSk.skill1Cd = 0;
            engSk.triggerSkill1();
            check(
              engSk.caches[0].hp < 500,
              `Commander '${cmdId}' Hero Skill must damage LaneCache in AoE/lane (hp=${engSk.caches[0].hp}/500)`
            );
          } finally {
            engSk.destroy();
          }
        }
      });

      // =======================================================================
      // Probe R34: Pass 1 — Single Hero Skill Cooldown Indicator
      // =======================================================================
      await runProbe('Probe R34: Single Hero Skill Cooldown Indicator (.skill-charge-fill + Flat .skill-cd-sweep)', async () => {
        const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
        const cssSrc = await fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');
        check(
          expHudSrc.includes("'--charge-pct'") &&
            expHudSrc.includes('skill-charge-fill') &&
            expHudSrc.includes('skill-cd-sweep') &&
            !expHudSrc.includes('--cd-pct') &&
            !expHudSrc.includes('cdPct'),
          'ExpeditionHUD.tsx must use --charge-pct on .skill-charge-fill and remove --cd-pct/cdPct wipe'
        );
        const sweepRule = cssSrc.match(/\.skill-cd-sweep\s*\{([^}]*)\}/)?.[1] ?? '';
        check(
          Boolean(sweepRule) &&
            /rgba\(\s*10\s*,\s*8\s*,\s*14\s*,\s*0\.56\s*\)/.test(sweepRule) &&
            !/--cd-pct|linear-gradient/.test(sweepRule),
          '.skill-cd-sweep in src/styles.css must be a flat uniform dark scrim without --cd-pct gradient'
        );
      });

      // =======================================================================
      // Probe R35: Pass 1 — W20/W30 Checkpoint Headstart Survivability Under Mode B
      // =======================================================================
      await runProbe('Probe R35: W20 & W30 Checkpoint Headstart Survivability Under Mode B', async () => {
        const runHeadstart = (startWave, keepLv, cardLv) => {
          const sv = createDefaultSave();
          sv.castleLevels = { keep: keepLv, warCollege: keepLv, treasury: keepLv, forge: keepLv, masons: keepLv, spire: keepLv };
          sv.unlockedCards = ['guard', 'squire_trio', 'royal_cleric', 'sun_knight', 'arrow_rain', 'frost_nova', 'elf_sprites', 'elf_archer'];
          sv.equippedDeck = [...sv.unlockedCards];
          for (const cid of sv.equippedDeck) sv.cardLevels[cid] = cardLv;

          const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', startWave);
          try {
            let cleared = false;
            for (let step = 0; step < 2400; step++) {
              if (engine.phase === 'wave_clear' || engine.phase === 'perk_draft') {
                cleared = true;
                break;
              }
              if (engine.phase === 'defeat' || engine.phase === 'victory') break;
              if (engine.skill1Cd <= 0 && engine.enemyUnits.some((u) => u.hp > 0)) {
                engine.triggerSkill1();
              }
              const enemies = engine.units.filter((u) => u.team === 'enemy' && u.hp > 0);
              const targetEnemy = enemies.length > 0 ? enemies.reduce((b, c) => (c.y > b.y ? c : b), enemies[0]) : null;
              const laneX = engine.getLaneX(targetEnemy ? targetEnemy.lane : 0, 840);
              for (let idx = 0; idx < engine.hand.length; idx++) {
                const cid = engine.hand[idx];
                if (engine.mana >= engine.getEffectiveManaCost(cid, idx)) {
                  if (CARD_DEFS[cid].kind === 'spell') {
                    if (enemies.length >= 2 || (targetEnemy && targetEnemy.y > 680)) {
                      if (engine.tryDeployCardAt(idx, targetEnemy ? targetEnemy.x : laneX, targetEnemy ? targetEnemy.y : 640)) break;
                    }
                  } else if (engine.tryDeployCardAt(idx, laneX, 800)) {
                    break;
                  }
                }
              }
              engine.updateSimulation(0.05);
            }
            return { cleared, keepHp: engine.keepHp, keepMaxHp: engine.keepMaxHp, phase: engine.phase };
          } finally {
            engine.destroy();
          }
        };

        const r20 = runHeadstart(20, 2, 2);
        const r30 = runHeadstart(30, 3, 3);
        advise(`Mode B W20 headstart: ${JSON.stringify(r20)}; W30 headstart: ${JSON.stringify(r30)}`);
        check(r20.cleared && r20.keepHp > 0, `W20 checkpoint headstart must survive & clear under Mode B, got ${JSON.stringify(r20)}`);
        check(r30.cleared && r30.keepHp > 0, `W30 checkpoint headstart must survive & clear under Mode B, got ${JSON.stringify(r30)}`);
      });

      // =======================================================================
      // Probe R36: Pass 2 — Layout Mode Matrix, Scale Helpers & Corridor Bounds
      // =======================================================================
      await runProbe('Probe R36: Pass 2 Layout Mode Matrix, Scale Helpers & Corridor Bounds', async () => {
        // 1. getBattleLayoutMode matrix & boundary checks
        const layoutCases = [
          [390, 664, 'portrait'],
          [844, 390, 'landscape-dock'],
          [664, 390, 'landscape-dock'],
          [500, 420, 'compact-square'],
          [1280, 900, 'desktop'],
          [580, 540, 'compact-square'],
          [729, 540, 'landscape-dock'],
          [844, 541, 'desktop'],
          [559, 541, 'portrait'],
        ];
        for (const [w, h, expected] of layoutCases) {
          const got = getBattleLayoutMode(w, h);
          check(
            got === expected,
            `getBattleLayoutMode(${w}, ${h}) expected '${expected}', got '${got}'`
          );
        }

        // 2. Backward-compatible 1/2-arg scale helpers + optional viewportH <= 540
        check(
          isCompactBattleViewport(390) === true &&
            isCompactBattleViewport(560) === false &&
            isCompactBattleViewport(844) === false &&
            isCompactBattleViewport(844, 390) === true &&
            isCompactBattleViewport(844, 540) === true &&
            isCompactBattleViewport(844, 541) === false &&
            isCompactBattleViewport(500, 420) === true &&
            isCompactBattleViewport(1280, 900) === false,
          'isCompactBattleViewport backward-compatible 1-arg & viewportH <= 540 checks failed'
        );
        check(
          computeMobileStructureVisualScale(1280) === 1.0 &&
            computeMobileStructureVisualScale(390) === 1.24 &&
            computeMobileStructureVisualScale(844, 390) === 1.24 &&
            computeMobileStructureVisualScale(844, 600) === 1.0 &&
            computeMobileUnitVisualScale(1280, 44) === 1.0 &&
            computeMobileUnitVisualScale(390, 44) === 1.45 &&
            computeMobileUnitVisualScale(844, 44, 390) === 1.45 &&
            computeMobileUnitVisualScale(844, 66, 390) === 1.38 &&
            computeMobileUnitVisualScale(844, 88, 390) === 1.42 &&
            computeMobileUnitVisualScale(844, 44, 600) === 1.0,
          'computeMobileStructureVisualScale / computeMobileUnitVisualScale viewportH behavior mismatch'
        );

        // 3. Headless ExpeditionEngine at 844x390 and 664x390 (zero dock/corridor overlap)
        for (const [vw, vh] of [
          [844, 390],
          [664, 390],
        ]) {
          let latestHud = null;
          const eng = new ExpeditionEngine(
            createMockCanvas(vw, vh),
            'elven_greatwood',
            1,
            createDefaultSave(),
            {
              onHudUpdate: (s) => {
                latestHud = s;
              },
              onWaveCheckpoint: () => {},
              onRunComplete: () => {},
            }
          );
          try {
            eng.resizeCanvas();
            eng.pushHudSnapshot();
            check(
              latestHud?.layoutMode === 'landscape-dock',
              `ExpeditionEngine at ${vw}x${vh} expected hud.layoutMode='landscape-dock', got '${latestHud?.layoutMode}'`
            );
            check(
              eng.viewScale >= 0.28,
              `ExpeditionEngine at ${vw}x${vh} viewScale must be >= 0.28, got ${eng.viewScale}`
            );
            const leftDockW = Math.max(138, Math.min(178, vw * 0.19));
            const rightDockW = Math.max(192, Math.min(238, vw * 0.26));
            const corridorLeft = eng.viewOffsetX + (420 - 353) * eng.viewScale;
            const corridorRight = eng.viewOffsetX + (420 + 353) * eng.viewScale;
            check(
              corridorLeft >= leftDockW + 6 - 0.01 &&
                corridorRight <= vw - rightDockW - 6 + 0.01,
              `Playable corridor [${corridorLeft.toFixed(1)}, ${corridorRight.toFixed(1)}] overlaps docks [${(leftDockW + 6).toFixed(1)}, ${(vw - rightDockW - 6).toFixed(1)}] at ${vw}x${vh}`
            );
          } finally {
            eng.destroy();
          }
        }

        // Live viewport flip 390x664 -> 844x390 & compact-square / desktop layoutMode checks
        {
          let curW = 390;
          let curH = 664;
          const dynCanvas = createMockCanvas(curW, curH);
          dynCanvas.getBoundingClientRect = () => ({
            left: 0,
            top: 0,
            width: curW,
            height: curH,
            right: curW,
            bottom: curH,
          });
          let flipHud = null;
          const engFlip = new ExpeditionEngine(
            dynCanvas,
            'elven_greatwood',
            1,
            createDefaultSave(),
            {
              onHudUpdate: (s) => {
                flipHud = s;
              },
              onWaveCheckpoint: () => {},
              onRunComplete: () => {},
            }
          );
          try {
            engFlip.pushHudSnapshot();
            check(flipHud?.layoutMode === 'portrait', `Expected initial 390x664 layoutMode='portrait', got '${flipHud?.layoutMode}'`);
            curW = 844;
            curH = 390;
            engFlip.resizeCanvas();
            check(flipHud?.layoutMode === 'landscape-dock', `Live flip 390x664->844x390 must push layoutMode='landscape-dock', got '${flipHud?.layoutMode}'`);
            curW = 500;
            curH = 420;
            engFlip.resizeCanvas();
            check(flipHud?.layoutMode === 'compact-square', `500x420 must push layoutMode='compact-square', got '${flipHud?.layoutMode}'`);
            curW = 1280;
            curH = 900;
            engFlip.resizeCanvas();
            check(flipHud?.layoutMode === 'desktop', `1280x900 must push layoutMode='desktop', got '${flipHud?.layoutMode}'`);
          } finally {
            engFlip.destroy();
          }
        }

        // 4. Headless CastleDioramaEngine at 844x390: zoomed short-landscape camera + vertical pan clamp
        {
          const cLand = createMockCanvas(844, 390);
          const dioramaLand = new CastleDioramaEngine(cLand, createDefaultSave(), {
            onSelectBuilding: () => {},
            onSelectFactionMonument: () => {},
          });
          try {
            dioramaLand.render();
            const expectedZoom = Math.min(844 / 820, 390 / 620);
            check(
              dioramaLand.isCompactViewport() === true &&
                dioramaLand.getMobileBuildingScale() === 1.14 &&
                Math.abs(dioramaLand.zoom - expectedZoom) < 0.001,
              `CastleDioramaEngine at 844x390 expected compact=true, scale=1.14, zoom=${expectedZoom.toFixed(4)}, got compact=${dioramaLand.isCompactViewport()}, scale=${dioramaLand.getMobileBuildingScale()}, zoom=${dioramaLand.zoom}`
            );

            const visH = 390 / dioramaLand.zoom;
            const minCamY = visH * 0.5;
            const maxCamY = Math.max(minCamY, dioramaLand.worldH - visH * 0.5);

            dioramaLand.panOffsetX = 120;
            dioramaLand.panOffsetY = -500;
            dioramaLand.computeCamera();
            check(
              dioramaLand.panOffsetX === 0 &&
                dioramaLand.panOffsetY === 0 &&
                Math.abs(dioramaLand.camY - minCamY) < 0.01,
              `CastleDioramaEngine vertical pan lower clamp failed (panY=${dioramaLand.panOffsetY}, camY=${dioramaLand.camY}, minCamY=${minCamY})`
            );

            dioramaLand.panOffsetY = 99999;
            dioramaLand.computeCamera();
            check(
              Math.abs(dioramaLand.camY - maxCamY) < 0.01 &&
                dioramaLand.panOffsetY <= maxCamY - minCamY + 0.01,
              `CastleDioramaEngine vertical pan upper clamp failed (camY=${dioramaLand.camY}, maxCamY=${maxCamY})`
            );
          } finally {
            dioramaLand.destroy();
          }
        }

        // 5. ExpeditionHUD.tsx & styles.css layout selectors
        const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
        const cssSrc = await fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');
        check(
          expHudSrc.includes('data-layout={hud.layoutMode}'),
          'ExpeditionHUD.tsx must stamp data-layout={hud.layoutMode}'
        );
        check(
          /\[data-layout=['"]landscape-dock['"]\]/.test(cssSrc) &&
            /\[data-layout=['"]compact-square['"]\]/.test(cssSrc) &&
            /@media\s*\(\s*max-height:\s*540px\s*\)/.test(cssSrc),
          'styles.css must define [data-layout="landscape-dock"], [data-layout="compact-square"], and @media (max-height: 540px)'
        );
      });

      // =======================================================================
      // Probe R37: Pass 2 — Orcs Rampage, Ironhide Charge & Card Tuning
      // =======================================================================
      await runProbe('Probe R37: Pass 2 Orcs Rampage, Ironhide Charge & Card Tuning', async () => {
        // 1. Base card stats & Rampage DMG/stack helper
        check(
          CARD_DEFS.crossbow.baseDamage === 34 && CARD_DEFS.orc_brute.baseDamage === 68,
          `Expected crossbow.baseDamage=34 & orc_brute.baseDamage=68, got ${CARD_DEFS.crossbow.baseDamage} & ${CARD_DEFS.orc_brute.baseDamage}`
        );
        check(
          getRampageDmgPerStack(0) === 0 &&
            getRampageDmgPerStack(1) === 0 &&
            getRampageDmgPerStack(2) === 0.04 &&
            getRampageDmgPerStack(3) === 0.04 &&
            getRampageDmgPerStack(4) === 0.1 &&
            getRampageDmgPerStack(5) === 0.1 &&
            getRampageDmgPerStack(6) === 0.16 &&
            getRampageDmgPerStack(2, false) === 0 &&
            getRampageDmgPerStack(4, false) === 0.05 &&
            getRampageDmgPerStack(6, false) === 0.08,
          `getRampageDmgPerStack tiers mismatch`
        );

        // 2. Rampage KO triggers, DMG/stack without double-multiplication, & rampageHealCd throttle
        const sv = createDefaultSave();
        sv.equippedDeck = ['goblin_swarm', 'crossbow', 'orc_brute', 'warlord', 'guard', 'sapper_duo', 'barrel_roll', 'orc_hut'];
        const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 3);
        try {
          engine.pendingSpawns = [];
          engine.units = [];
          engine.projectiles = [];
          engine.ownedPerks.clear();
          // Deck already has 7 Orcs cards -> Orcs Tier 6

          // 2a. Allied Orc KO buffs all nearby allies (Orc & non-Orc) within 210px, not >210px
          engine.spawnPlayerCardUnits('goblin_swarm', 0, 240, 760, { ...getCardStatsAtLevel('goblin_swarm', 1), spawnCount: 1 }, true);
          engine.spawnPlayerCardUnits('orc_brute', 0, 240, 860, { ...getCardStatsAtLevel('orc_brute', 1), spawnCount: 1 }, true);
          engine.spawnPlayerCardUnits('guard', 0, 240, 880, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
          engine.spawnPlayerCardUnits('crossbow', 0, 240, 1020, { ...getCardStatsAtLevel('crossbow', 1), spawnCount: 1 }, true); // 260px away
          const [sacGoblin, brute, guardAlly, farXbow] = engine.units;
          engine.rebuildUnitCaches();
          engine.onUnitDefeated(sacGoblin);
          check(
            brute.rampageStacks === 1 &&
              brute.rampageTimer === 4.5 &&
              guardAlly.rampageStacks === 1 &&
              guardAlly.rampageTimer === 4.5 &&
              farXbow.rampageStacks === 0,
            `Allied Orc KO Rampage mismatch (brute=${brute.rampageStacks}, guard=${guardAlly.rampageStacks}, far=${farXbow.rampageStacks})`
          );

          // 2b. Enemy KO buffs nearby allied Orcs ONLY at Tier 2, and shares to non-Orc allies at Tier 4/6 within 210px
          {
            const svT2 = createDefaultSave();
            svT2.equippedDeck = ['orc_brute', 'crossbow', 'guard', 'squire_trio', 'elf_archer'];
            const { engine: engT2 } = createHeadlessEngine(ExpeditionEngine, svT2, 'elven_greatwood', 3);
            try {
              engT2.pendingSpawns = [];
              engT2.units = [];
              engT2.spawnPlayerCardUnits('orc_brute', 0, 240, 860, { ...getCardStatsAtLevel('orc_brute', 1), spawnCount: 1 }, true);
              engT2.spawnPlayerCardUnits('guard', 0, 240, 880, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
              engT2.spawnEnemyUnit(0, 'goblin');
              const [t2Brute, t2Guard, t2Gob] = engT2.units;
              t2Gob.x = 240;
              t2Gob.y = 760;
              engT2.rebuildUnitCaches();
              engT2.onUnitDefeated(t2Gob);
              check(
                t2Brute.rampageStacks === 1 && t2Guard.rampageStacks === 0,
                `Enemy KO Rampage at Tier 2 must buff Orcs ONLY (brute=${t2Brute.rampageStacks}, nonOrcGuard=${t2Guard.rampageStacks})`
              );
            } finally {
              engT2.destroy();
            }
          }

          brute.rampageStacks = 0;
          guardAlly.rampageStacks = 0;
          farXbow.x = 240;
          farXbow.y = 820;
          engine.spawnEnemyUnit(0, 'goblin');
          const enemyGob = engine.units[engine.units.length - 1];
          enemyGob.x = 240;
          enemyGob.y = 760;
          engine.rebuildUnitCaches();
          engine.onUnitDefeated(enemyGob);
          check(
            brute.rampageStacks === 1 &&
              farXbow.rampageStacks === 1 &&
              guardAlly.rampageStacks === 1,
            `Enemy KO Rampage at Tier 6 must buff Orcs AND nearby non-Orc allies (brute=${brute.rampageStacks}, xbow=${farXbow.rampageStacks}, nonOrcGuard=${guardAlly.rampageStacks})`
          );

          // Stack cap = 3
          for (let k = 0; k < 4; k++) {
            engine.onUnitDefeated(enemyGob);
          }
          check(
            farXbow.rampageStacks === 3 && farXbow.rampageTimer === 4.5,
            `Rampage must cap at 3 stacks & refresh timer=4.5 (got stacks=${farXbow.rampageStacks}, timer=${farXbow.rampageTimer})`
          );

          // 2c. Rampage DMG/stack on unit target (no double-multiplication) & structure targets
          engine.spawnEnemyUnit(0, 'orc');
          const foe = engine.units[engine.units.length - 1];
          foe.maxHp = 5000;
          foe.hp = 5000;
          foe.armorPct = 0;
          foe.shieldHp = 0;
          foe.firstHitShield = false;
          foe.stunTimer = 999;

          // Ranged unit target via executeUnitAttack + updateProjectiles
          farXbow.targetUnitId = foe.id;
          farXbow.targetBuilding = false;
          farXbow.targetTowerId = null;
          farXbow.targetCacheId = null;
          farXbow.targetKeg = false;
          engine.projectiles = [];
          engine.executeUnitAttack(farXbow);
          const unitProj = engine.projectiles[0];
          check(
            Boolean(unitProj) && unitProj.damage === farXbow.damage,
            `Ranged projectile aimed at unit must NOT pre-multiply Rampage (proj.damage=${unitProj?.damage}, base=${farXbow.damage})`
          );
          engine.updateProjectiles(1.5);
          const expectedRangedUnitDmg = farXbow.damage * 1.48;
          check(
            Math.abs((5000 - foe.hp) - expectedRangedUnitDmg) < 0.01,
            `Ranged unit hit with 3 Rampage stacks expected ${expectedRangedUnitDmg} dmg (single 1.48x), got ${5000 - foe.hp}`
          );

          // Melee unit target via executeUnitAttack
          foe.hp = 5000;
          brute.rampageStacks = 3;
          brute.targetUnitId = foe.id;
          brute.targetBuilding = false;
          brute.targetTowerId = null;
          engine.executeUnitAttack(brute);
          const expectedMeleeUnitDmg = Math.round(brute.damage * 1.0) * 1.48;
          check(
            Math.abs((5000 - foe.hp) - expectedMeleeUnitDmg) < 0.5,
            `Melee unit hit with 3 Rampage stacks expected ${expectedMeleeUnitDmg} dmg (single 1.48x), got ${5000 - foe.hp}`
          );

          // Ranged structure target (Enemy Gate)
          engine.projectiles = [];
          const gateBeforeRanged = engine.gateHp;
          farXbow.targetUnitId = null;
          farXbow.targetBuilding = true;
          engine.executeUnitAttack(farXbow);
          const gateProj = engine.projectiles[0];
          check(
            Boolean(gateProj) && gateProj.damage === Math.round(farXbow.damage * 1.48),
            `Ranged projectile aimed at Gate must apply Rampage 1.48x (${Math.round(farXbow.damage * 1.48)}), got ${gateProj?.damage}`
          );
          engine.updateProjectiles(1.2);
          check(
            engine.gateHp === gateBeforeRanged - Math.round(farXbow.damage * 1.48),
            `Gate HP must drop by Rampage-boosted ranged damage (expected ${gateBeforeRanged - Math.round(farXbow.damage * 1.48)}, got ${engine.gateHp})`
          );

          // Melee structure targets (Gate & Enemy Tower)
          const gateBeforeMelee = engine.gateHp;
          brute.targetUnitId = null;
          brute.targetBuilding = true;
          engine.executeUnitAttack(brute);
          check(
            engine.gateHp === gateBeforeMelee - Math.round(brute.damage * 1.48),
            `Melee Gate hit must apply Rampage 1.48x (${Math.round(brute.damage * 1.48)}), got ${gateBeforeMelee - engine.gateHp}`
          );
          engine.enemyTowers = [
            {
              id: 888,
              lane: 0,
              x: 240,
              y: 355,
              radius: 28,
              hp: 2000,
              maxHp: 2000,
              damage: 0,
              attackCooldown: 99,
              attackCd: 99,
              range: 100,
              style: 'arrow',
              spriteKey: 'tower_archer_lv2',
              name: 'Test Tower',
              isPiercing: false,
              pierceMult: 1,
              splashRadius: 0,
              burnDpsPct: 0,
              burnDuration: 0,
              hitFlash: 0,
              muzzleFlash: 0,
            },
          ];
          brute.targetBuilding = false;
          brute.targetTowerId = 888;
          engine.executeUnitAttack(brute);
          check(
            engine.enemyTowers[0].hp === 2000 - Math.round(brute.damage * 1.48),
            `Melee Tower hit must apply Rampage 1.48x (${Math.round(brute.damage * 1.48)}), got ${2000 - engine.enemyTowers[0].hp}`
          );

          // 2d. orc_bloodlust_leech rampageHealCd = 2.0s throttle
          engine.ownedPerks.set('orc_bloodlust_leech', 2); // 10% Max HP heal
          brute.maxHp = 1000;
          brute.hp = 500;
          brute.rampageHealCd = 0;
          brute.stunTimer = 999; // Keep brute stationary during dt ticks
          guardAlly.stunTimer = 999;
          farXbow.stunTimer = 999;
          engine.rebuildUnitCaches();

          engine.onUnitDefeated(enemyGob);
          check(
            brute.hp === 600 && brute.rampageHealCd === 2.0,
            `First Rampage leech Lv.2 expected hp=600 & rampageHealCd=2.0, got hp=${brute.hp}, cd=${brute.rampageHealCd}`
          );

          engine.updateUnits(1.0);
          check(
            Math.abs(brute.rampageHealCd - 1.0) < 0.01,
            `After 1.0s, rampageHealCd expected ~1.0s, got ${brute.rampageHealCd}`
          );
          engine.onUnitDefeated(enemyGob);
          check(
            brute.hp === 600,
            `Second KO before 2.0s cooldown must NOT heal (expected hp=600, got ${brute.hp})`
          );

          engine.updateUnits(1.05);
          check(brute.rampageHealCd === 0, `rampageHealCd must decay to 0, got ${brute.rampageHealCd}`);
          engine.onUnitDefeated(enemyGob);
          check(
            brute.hp === 700 && brute.rampageHealCd === 2.0,
            `KO after rampageHealCd <= 0 must heal again (expected hp=700, got ${brute.hp})`
          );

          // 2e. orc_ironhide_charge (+18%/lv HP, +12%/lv DMG, +25%/lv KB) + tooltip/synergy copy
          engine.ownedPerks.clear();
          const bruteStats = getCardStatsAtLevel('orc_brute', 1);
          const gobStats = getCardStatsAtLevel('goblin_swarm', 1);
          engine.units = [];
          engine.spawnPlayerCardUnits('orc_brute', 0, 240, 820, { ...bruteStats, spawnCount: 1 }, true);
          const b0 = engine.units[0];
          engine.ownedPerks.set('orc_ironhide_charge', 2);
          engine.spawnPlayerCardUnits('orc_brute', 0, 240, 820, { ...bruteStats, spawnCount: 1 }, true);
          engine.spawnPlayerCardUnits('goblin_swarm', 0, 240, 820, { ...gobStats, spawnCount: 1 }, true);
          const b2 = engine.units[1];
          const g2 = engine.units[2];
          check(
            b2.maxHp === Math.round(bruteStats.hp * 1.36) &&
              b2.damage === Math.round(bruteStats.damage * 1.24) &&
              b2.knockbackForce === Math.round(b0.knockbackForce * 1.5) &&
              g2.maxHp === gobStats.hp &&
              g2.damage === gobStats.damage,
            `orc_ironhide_charge Lv.2 mismatch: brute HP=${b2.maxHp}/${Math.round(bruteStats.hp * 1.36)}, DMG=${b2.damage}/${Math.round(bruteStats.damage * 1.24)}, KB=${b2.knockbackForce}/${Math.round(b0.knockbackForce * 1.5)}`
          );

          check(
            FACTION_DEFS.orcs.tier2Desc.includes('+4% Attack Damage') &&
              FACTION_DEFS.orcs.tier4Desc.includes('+10% Damage') &&
              FACTION_DEFS.orcs.tier6Desc.includes('+16% Damage') &&
              getPerkDescAtLevel('orc_ironhide_charge', 2) ===
                'Brutes & Champions: +36% Max HP, +24% Damage, +50% Knockback' &&
              getPerkDescAtLevel('orc_bloodlust_leech', 2) ===
                'Orcs (On Rampage): Heal 10% Max HP (2s Cooldown)',
            'FACTION_DEFS.orcs or Orcs boon copy mismatch'
          );
        } finally {
          engine.destroy();
        }
      });

      // =======================================================================
      // Probe R38: Pass 2 — spartan_sun_shatter Tooltip-to-Runtime Parity Lv.0-8
      // =======================================================================
      await runProbe('Probe R38: Pass 2 spartan_sun_shatter Tooltip-to-Runtime Parity Lv.0-Lv.8', async () => {
        const { engine } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'elven_greatwood', 1);
        try {
          engine.pendingSpawns = [];
          engine.units = [];
          engine.spawnEnemyUnit(0, 'orc');
          const foe = engine.units[0];
          foe.armorPct = 0;
          foe.shieldHp = 0;
          foe.firstHitShield = false;
          foe.maxHp = 2000;

          for (let lv = 0; lv <= 8; lv++) {
            engine.ownedPerks.clear();
            if (lv > 0) engine.ownedPerks.set('spartan_sun_shatter', lv);
            foe.hp = 2000;
            foe.shatterTimer = 4.0;
            engine.damageUnit(foe, 100);
            const actualDmg = 2000 - foe.hp;
            const expectedPct = Math.min(100, 20 + 10 * lv);
            const expectedDmg = 100 * (1 + expectedPct / 100);
            check(
              Math.abs(actualDmg - expectedDmg) < 0.001,
              `spartan_sun_shatter Lv.${lv} expected ${expectedDmg} dmg (+${expectedPct}%), got ${actualDmg}`
            );
            if (lv >= 1) {
              const tip = getPerkDescAtLevel('spartan_sun_shatter', lv);
              const expectedTip = `Spartans (On Hit): Shatter Armor (+${expectedPct}% Damage Taken, 4s)`;
              check(
                tip === expectedTip,
                `spartan_sun_shatter Lv.${lv} tooltip mismatch: expected "${expectedTip}", got "${tip}"`
              );
            }
          }
        } finally {
          engine.destroy();
        }
      });

      // =======================================================================
      // Probe R39: Pass 2 — Secondary Proc Mitigation & True-Damage Exemptions
      // =======================================================================
      await runProbe('Probe R39: Pass 2 Secondary Proc Armor/Shield Mitigation & True-Damage Exemptions', async () => {
        const sv = createDefaultSave();
        sv.equippedDeck = ['elf_archer', 'wiz_pyro', 'spartan_hoplites', 'spartan_javelin', 'guard', 'squire_trio', 'elf_sprites', 'wiz_sparks'];
        const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 3);
        try {
          // 1. elf_crit_burst 68px splash (armor + shield + OOC + hitFlash + zero recursion)
          engine.pendingSpawns = [];
          engine.units = [];
          engine.ownedPerks.clear();
          engine.ownedPerks.set('elf_crit_burst', 2); // 65% splash
          engine.spawnPlayerCardUnits('elf_archer', 0, 240, 760, { ...getCardStatsAtLevel('elf_archer', 1), spawnCount: 1 }, true);
          engine.spawnEnemyUnit(0, 'orc');
          engine.spawnEnemyUnit(0, 'orc');
          const [archer, primary1, near1] = engine.units;
          archer.damage = 100;
          primary1.x = 240; primary1.y = 650; primary1.maxHp = 5000; primary1.hp = 5000;
          primary1.armorPct = 0; primary1.shieldHp = 0; primary1.firstHitShield = false; primary1.markStacks = 2;
          near1.x = 285; near1.y = 650; near1.maxHp = 1000; near1.hp = 1000;
          near1.armorPct = 0.5; near1.shieldHp = 500; near1.maxShieldHp = 500;
          near1.firstHitShield = false; near1.outOfCombatTimer = 5.0; near1.hitFlash = 0;
          near1.markStacks = 2; // Must NOT trigger recursive crit
          engine.rebuildUnitCaches();

          const critsBefore = engine.critsTriggeredThisRun;
          engine.damageUnit(primary1, 100, 0, 0, archer);
          const critDmg1 = 100 * 1.45; // Sylvan (2) = 1.45x
          const expectedSplash = Math.round(critDmg1 * 0.65) * 0.5;
          check(
            Math.abs((500 - near1.shieldHp) - expectedSplash) < 0.01 &&
              near1.hp === 1000 &&
              near1.outOfCombatTimer === 0 &&
              near1.hitFlash > 0 &&
              engine.critsTriggeredThisRun === critsBefore + 1,
            `elf_crit_burst expected shield absorb ${expectedSplash} (hp=1000, OOC=0, hitFlash>0, 1 crit), got shield=${near1.shieldHp}, hp=${near1.hp}, OOC=${near1.outOfCombatTimer}, crits=${engine.critsTriggeredThisRun - critsBefore}`
          );

          // 2. Elves (6) crit-kill bounce (shield first + 0.5 armor + OOC + hitFlash + zero recursion)
          engine.units = [];
          engine.ownedPerks.clear();
          engine.ownedPerks.set('elf_emblem', 4); // 2 sylvan cards + 4 = Tier 6 (2.80x crit)
          engine.spawnPlayerCardUnits('elf_archer', 0, 240, 760, { ...getCardStatsAtLevel('elf_archer', 1), spawnCount: 1 }, true);
          engine.spawnEnemyUnit(0, 'orc');
          engine.spawnEnemyUnit(0, 'orc');
          const [archer2, primary2, near2] = engine.units;
          archer2.damage = 100;
          primary2.x = 240; primary2.y = 650; primary2.maxHp = 500; primary2.hp = 50;
          primary2.armorPct = 0; primary2.shieldHp = 0; primary2.firstHitShield = false; primary2.markStacks = 2;
          near2.x = 300; near2.y = 650; near2.maxHp = 1000; near2.hp = 1000;
          near2.armorPct = 0.5; near2.shieldHp = 20; near2.maxShieldHp = 20;
          near2.firstHitShield = false; near2.outOfCombatTimer = 5.0; near2.hitFlash = 0;
          engine.rebuildUnitCaches();

          engine.damageUnit(primary2, 100, 0, 0, archer2);
          const critDmg2 = 100 * 2.8;
          const expectedBounceMitigated = Math.round(critDmg2 * 0.45) * 0.5; // 126 * 0.5 = 63 -> 20 shield + 43 hp
          check(
            near2.shieldHp === 0 &&
              Math.abs((1000 - near2.hp) - (expectedBounceMitigated - 20)) < 0.01 &&
              near2.outOfCombatTimer === 0 &&
              near2.hitFlash > 0,
            `Elves (6) bounce expected shield=0 & hp loss ${(expectedBounceMitigated - 20).toFixed(2)}, got shield=${near2.shieldHp}, hpLoss=${(1000 - near2.hp).toFixed(2)}, OOC=${near2.outOfCombatTimer}`
          );

          // 3. wiz_chain_sparks arc (armor cap 0.65 + shield + shatter + zero recursion)
          engine.units = [];
          engine.ownedPerks.clear();
          engine.ownedPerks.set('wiz_chain_sparks', 2); // chains up to 3
          engine.spawnPlayerCardUnits('wiz_pyro', 0, 240, 760, { ...getCardStatsAtLevel('wiz_pyro', 1), spawnCount: 1 }, true);
          engine.spawnEnemyUnit(0, 'orc');
          engine.spawnEnemyUnit(0, 'orc');
          engine.spawnEnemyUnit(0, 'orc');
          const [pyro, primary3, near3, capTarget] = engine.units;
          primary3.x = 240; primary3.y = 650; primary3.maxHp = 5000; primary3.hp = 5000;
          primary3.armorPct = 0; primary3.shieldHp = 0; primary3.firstHitShield = false;
          near3.x = 290; near3.y = 650; near3.maxHp = 1000; near3.hp = 1000;
          near3.armorPct = 0.5; near3.shieldHp = 500; near3.maxShieldHp = 500;
          near3.firstHitShield = false; near3.outOfCombatTimer = 5.0; near3.hitFlash = 0;
          capTarget.x = 290; capTarget.y = 690; capTarget.maxHp = 1000; capTarget.hp = 1000;
          capTarget.armorPct = 0.85; // Must cap at 0.65 -> 35% passes
          capTarget.shieldHp = 500; capTarget.maxShieldHp = 500; capTarget.firstHitShield = false;
          engine.rebuildUnitCaches();

          engine.damageUnit(primary3, 200, 0, 0, pyro, true);
          const expectedArc = Math.round(200 * 0.45); // 90
          check(
            Math.abs((500 - near3.shieldHp) - expectedArc * 0.5) < 0.01 &&
              near3.hp === 1000 &&
              near3.outOfCombatTimer === 0 &&
              near3.hitFlash > 0 &&
              Math.abs((500 - capTarget.shieldHp) - expectedArc * 0.35) < 0.01,
            `wiz_chain_sparks expected near3 absorb=${expectedArc * 0.5} & 0.65-capped absorb=${expectedArc * 0.35}, got ${500 - near3.shieldHp} & ${500 - capTarget.shieldHp}`
          );

          // 4. spartan_phalanx_wall melee reflection (armor + shield + NO shatter + zero recursion)
          engine.units = [];
          engine.ownedPerks.clear();
          engine.ownedPerks.set('spartan_phalanx_wall', 2); // 16% reflected
          engine.spawnPlayerCardUnits('spartan_hoplites', 0, 240, 760, { ...getCardStatsAtLevel('spartan_hoplites', 1), spawnCount: 1 }, true);
          engine.spawnEnemyUnit(0, 'orc');
          const [spartan, meleeFoe] = engine.units;
          spartan.phalanxLinked = true;
          spartan.shieldHp = 0; spartan.firstHitShield = false; spartan.hp = 5000; spartan.maxHp = 5000;
          meleeFoe.isRanged = false;
          meleeFoe.armorPct = 0.5;
          meleeFoe.shieldHp = 500; meleeFoe.maxShieldHp = 500;
          meleeFoe.shatterTimer = 4.0; // Reflection intentionally omits applyShatter
          meleeFoe.outOfCombatTimer = 5.0; meleeFoe.hitFlash = 0;
          engine.rebuildUnitCaches();

          engine.damageUnit(spartan, 100, 0, 0, meleeFoe);
          const expectedReflectMitigated = Math.round(100 * 0.08 * 2) * 0.5; // 16 * 0.5 = 8
          check(
            Math.abs((500 - meleeFoe.shieldHp) - expectedReflectMitigated) < 0.01 &&
              meleeFoe.hp === meleeFoe.maxHp &&
              meleeFoe.outOfCombatTimer === 0 &&
              meleeFoe.hitFlash > 0,
            `spartan_phalanx_wall reflection expected shield absorb=${expectedReflectMitigated} (no shatter), got ${500 - meleeFoe.shieldHp}`
          );

          // 5. wiz_phoenix_rekindle on-death Fire Blast AoE (armor + shield + OOC + hitFlash)
          engine.units = [];
          engine.ownedPerks.clear();
          engine.ownedPerks.set('wiz_phoenix_rekindle', 1);
          engine.spawnPlayerCardUnits('wiz_pyro', 0, 240, 760, { ...getCardStatsAtLevel('wiz_pyro', 1), spawnCount: 1 }, true);
          engine.spawnEnemyUnit(0, 'orc');
          const [dyingWiz, blastFoe] = engine.units;
          dyingWiz.damage = 100;
          blastFoe.x = 240; blastFoe.y = 720; blastFoe.maxHp = 1000; blastFoe.hp = 1000;
          blastFoe.armorPct = 0.5; blastFoe.shieldHp = 500; blastFoe.maxShieldHp = 500;
          blastFoe.outOfCombatTimer = 5.0; blastFoe.hitFlash = 0;
          engine.rebuildUnitCaches();

          engine.onUnitDefeated(dyingWiz);
          const expectedBlast = Math.round(100 * 0.65) * 0.5; // 32.5
          check(
            Math.abs((500 - blastFoe.shieldHp) - expectedBlast) < 0.01 &&
              blastFoe.hp === 1000 &&
              blastFoe.outOfCombatTimer === 0 &&
              blastFoe.hitFlash > 0,
            `wiz_phoenix_rekindle AoE expected shield absorb=${expectedBlast}, got ${500 - blastFoe.shieldHp}`
          );

          // 6. True-damage exemptions: burnDps * dt & Leos Unbroken Line shared damage
          engine.units = [];
          engine.ownedPerks.clear();
          engine.spawnEnemyUnit(0, 'orc');
          const burnFoe = engine.units[0];
          burnFoe.maxHp = 1000;
          burnFoe.hp = 1000;
          burnFoe.armorPct = 0.65;
          burnFoe.shieldHp = 500;
          burnFoe.maxShieldHp = 500;
          burnFoe.burnDps = 40;
          burnFoe.burnTimer = 2.0;
          burnFoe.stunTimer = 5.0;
          engine.rebuildUnitCaches();
          engine.updateUnits(0.5);
          check(
            Math.abs(burnFoe.hp - 980) < 0.01 && burnFoe.shieldHp === 500,
            `burnDps*dt must bypass armor (0.65) & shield (500) as true damage (expected hp=980, shield=500; got hp=${burnFoe.hp}, shield=${burnFoe.shieldHp})`
          );

          // Leos Unbroken Line direct shared damage
          const svLeos = createDefaultSave();
          svLeos.equippedCommander = 'leos';
          svLeos.equippedDeck = ['spartan_hoplites', 'spartan_javelin', 'guard', 'squire_trio', 'elf_archer'];
          const { engine: engLeos } = createHeadlessEngine(ExpeditionEngine, svLeos, 'elven_greatwood', 3);
          try {
            engLeos.pendingSpawns = [];
            engLeos.units = [];
            engLeos.spawnPlayerCardUnits('spartan_hoplites', 0, 240, 760, { ...getCardStatsAtLevel('spartan_hoplites', 1), spawnCount: 1 }, true);
            engLeos.spawnPlayerCardUnits('guard', 0, 270, 760, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
            const [leosSpartan, leosAlly] = engLeos.units;
            leosSpartan.phalanxLinked = true;
            leosSpartan.armorPct = 0; leosSpartan.shieldHp = 0; leosSpartan.firstHitShield = false;
            leosSpartan.maxHp = 1000; leosSpartan.hp = 1000;
            leosAlly.armorPct = 0.5; leosAlly.shieldHp = 500; leosAlly.maxShieldHp = 500;
            leosAlly.maxHp = 1000; leosAlly.hp = 1000;
            engLeos.rebuildUnitCaches();

            engLeos.damageUnit(leosSpartan, 100);
            // Spartan (2) linked adds 0.10 armor -> dmg = 90; 30% shared = 27 direct to leosAlly.hp; 63 to leosSpartan.hp
            check(
              Math.abs((1000 - leosAlly.hp) - 27) < 0.01 && leosAlly.shieldHp === 500,
              `Leos Unbroken Line shared damage must remain direct (expected ally hp=973, shield=500; got hp=${leosAlly.hp}, shield=${leosAlly.shieldHp})`
            );
          } finally {
            engLeos.destroy();
          }
        } finally {
          engine.destroy();
        }
      });

      // =======================================================================
      // Probe R40: Pass 2 — Cross-Faction Headless DPS / Wave-Clear Parity
      // =======================================================================
      await runProbe('Probe R40: Pass 2 Cross-Faction Headless DPS / Wave-Clear Parity', async () => {
        const factionConfigs = {
          crownward: {
            deck: ['guard', 'squire_trio', 'sun_knight', 'royal_cleric', 'arrow_rain', 'frost_nova', 'human_shrine', 'elf_sprites'],
            emblem: 'crownward_emblem',
            boons: ['human_lance_impact', 'human_aegis_nova'],
            spawn: [['guard', 1], ['squire_trio', 2], ['sun_knight', 1], ['royal_cleric', 1]], // 15 mana
          },
          sylvan: {
            deck: ['elf_sprites', 'elf_archer', 'elf_dancer', 'elf_stag', 'elf_treant', 'elf_volley', 'elf_watchtower', 'guard'],
            emblem: 'elf_emblem',
            boons: ['elf_forest_stride', 'elf_crit_burst'],
            spawn: [['elf_sprites', 2], ['elf_archer', 1], ['elf_dancer', 1], ['elf_treant', 1]], // 15 mana
          },
          solar: {
            deck: ['spartan_hoplites', 'spartan_javelin', 'spartan_captain', 'spartan_chariot', 'spartan_ballista', 'spartan_flare', 'spartan_turret', 'guard'],
            emblem: 'spartan_emblem',
            boons: ['spartan_sun_shatter', 'spartan_phalanx_wall'],
            spawn: [['spartan_hoplites', 2], ['spartan_captain', 1], ['spartan_ballista', 1]], // 15 mana
          },
          orcs: {
            deck: ['goblin_swarm', 'crossbow', 'orc_brute', 'warlord', 'sapper_duo', 'barrel_roll', 'orc_hut', 'guard'],
            emblem: 'orc_emblem',
            boons: ['orc_ironhide_charge', 'orc_bloodlust_leech'],
            spawn: [['goblin_swarm', 2], ['crossbow', 2], ['orc_brute', 1]], // 15 mana
          },
          pyre: {
            deck: ['wiz_sparks', 'wiz_pyro', 'wiz_prism', 'wiz_golem', 'wiz_phoenix', 'wiz_fireball', 'wiz_manawell', 'guard'],
            emblem: 'wizard_emblem',
            boons: ['wiz_chain_sparks', 'wiz_phoenix_rekindle'],
            spawn: [['wiz_sparks', 2], ['wiz_pyro', 2], ['wiz_golem', 1]], // 15 mana
          },
        };

        const runLiveWaveParity = (waveNum, seeds = [101, 202, 303]) => {
          const results = {};
          for (const [fac, cfg] of Object.entries(factionConfigs)) {
            const perSeedSecs = [];
            let allCleared = true;
            for (const initialSeed of seeds) {
              let seed = initialSeed;
              const origRand = Math.random;
              Math.random = () => {
                seed = (seed * 1664525 + 1013904223) >>> 0;
                return seed / 4294967296;
              };
              let engine = null;
              let clearSec = null;
              try {
                const sv = createDefaultSave();
                sv.castleLevels = { keep: 3, warCollege: 3, treasury: 3, forge: 3, masons: 3, spire: 3 };
                sv.equippedDeck = cfg.deck;
                for (const cid of Object.keys(CARD_DEFS)) sv.cardLevels[cid] = 3;

                engine = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', waveNum).engine;
                engine.ownedPerks.clear();
                engine.ownedPerks.set(cfg.emblem, 2);
                for (let step = 0; step < 3000; step++) {
                  if (engine.phase === 'wave_clear' || engine.phase === 'perk_draft') {
                    clearSec = Number((step * 0.05).toFixed(2));
                    break;
                  }
                  if (engine.phase === 'defeat') break;
                  const enemies = engine.units.filter((u) => u.team === 'enemy' && u.hp > 0);
                  const front = enemies.length
                    ? enemies.reduce((a, b) => (b.y > a.y ? b : a), enemies[0])
                    : null;
                  const lx = engine.getLaneX(front ? front.lane : 0, 820);
                  for (let idx = 0; idx < engine.hand.length; idx++) {
                    const cid = engine.hand[idx];
                    if (cid === cfg.deck[7]) continue;
                    if (engine.mana >= engine.getEffectiveManaCost(cid, idx)) {
                      const def = CARD_DEFS[cid];
                      if (def.kind === 'spell') {
                        if (enemies.length >= 2 && front && front.y > 360) {
                          if (engine.tryDeployCardAt(idx, front.x, front.y)) break;
                        }
                      } else if (engine.tryDeployCardAt(idx, lx, 820)) {
                        break;
                      }
                    }
                  }
                  engine.updateSimulation(0.05);
                }
              } finally {
                Math.random = origRand;
                engine?.destroy();
              }
              if (clearSec === null) allCleared = false;
              perSeedSecs.push(clearSec ?? 150);
            }
            const meanSec = perSeedSecs.reduce((a, b) => a + b, 0) / perSeedSecs.length;
            results[fac] = {
              cleared: allCleared,
              perSeedSecs,
              meanSec: Number(meanSec.toFixed(2)),
              clearRate: Number((100 / meanSec).toFixed(3)),
            };
          }
          return results;
        };

        const runSquadBench = (withBoons, enemiesList, waveNum) => {
          const results = {};
          for (const [fac, cfg] of Object.entries(factionConfigs)) {
            let seed = 4242;
            const origRand = Math.random;
            Math.random = () => {
              seed = (seed * 1664525 + 1013904223) >>> 0;
              return seed / 4294967296;
            };
            let engine = null;
            try {
              const sv = createDefaultSave();
              sv.castleLevels = { keep: 3, warCollege: 3, treasury: 3, forge: 3, masons: 3, spire: 3 };
              sv.equippedDeck = cfg.deck;
              for (const cid of Object.keys(CARD_DEFS)) sv.cardLevels[cid] = 3;

              engine = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', waveNum).engine;
              engine.ownedPerks.clear();
              engine.ownedPerks.set(cfg.emblem, 2);
              if (withBoons) {
                for (const b of cfg.boons) engine.ownedPerks.set(b, 2);
              }
              engine.pendingSpawns = [];
              engine.units = [];
              engine.gladeTimer = 9999;

              for (const [cid, count] of cfg.spawn) {
                for (let k = 0; k < count; k++) {
                  engine.spawnPlayerCardUnits(
                    cid,
                    0,
                    240 + (k - 0.5) * 24,
                    780 + k * 24,
                    getCardStatsAtLevel(cid, 3),
                    true
                  );
                }
              }
              enemiesList.forEach((et, idx) => {
                engine.spawnEnemyUnit(0, et);
                const u = engine.units[engine.units.length - 1];
                u.x = 240 + ((idx % 3) - 1) * 24;
                u.y = 540 - Math.floor(idx / 3) * 32;
              });
              engine.rebuildUnitCaches();
              const totalEnemyHp = engine.enemyUnits.reduce((s, u) => s + u.maxHp, 0);

              let elapsed = 0;
              const dt = 0.05;
              while (elapsed < 60) {
                engine.updateSimulation(dt);
                elapsed += dt;
                if (
                  engine.phase !== 'wave' ||
                  engine.enemyUnits.every((u) => u.hp <= 0) ||
                  engine.playerUnits.every((u) => u.hp <= 0)
                ) {
                  break;
                }
              }
              const remEnemyHp = engine.enemyUnits.reduce((s, u) => s + Math.max(0, u.hp), 0);
              const dmgDealt = totalEnemyHp - remEnemyHp;
              const effDps = dmgDealt / Math.max(0.05, elapsed);
              const cleared = engine.enemyUnits.every((u) => u.hp <= 0);
              results[fac] = {
                cleared,
                elapsed: Number(elapsed.toFixed(2)),
                dmgDealt: Math.round(dmgDealt),
                effDps: Number(effDps.toFixed(1)),
              };
            } finally {
              Math.random = origRand;
              engine?.destroy();
            }
          }
          return results;
        };

        const w15Res = runLiveWaveParity(15);
        const w20Res = runLiveWaveParity(20);
        const boonRes = runSquadBench(
          true,
          ['goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'orc', 'orc', 'orc', 'archer', 'archer'],
          18
        );

        const summarizeMetric = (label, res, key) => {
          const others = ['crownward', 'sylvan', 'solar', 'pyre'].map((f) => res[f][key]);
          const otherMean = others.reduce((a, b) => a + b, 0) / others.length;
          const orcVal = res.orcs[key];
          const relPct = ((orcVal - otherMean) / otherMean) * 100;
          advise(
            `R40 ${label}: ${JSON.stringify(res)} | otherMean=${otherMean.toFixed(2)}, orcs=${orcVal.toFixed(2)} (${relPct >= 0 ? '+' : ''}${relPct.toFixed(1)}%)`
          );
          check(
            orcVal >= otherMean * 0.85 && orcVal <= otherMean * 1.2,
            `R40 ${label}: Orcs ${key} (${orcVal.toFixed(2)}) outside [-15%, +20%] of other-4 mean (${otherMean.toFixed(2)}; ${relPct.toFixed(1)}%)`
          );
        };

        for (const fac of Object.keys(factionConfigs)) {
          check(w15Res[fac].cleared === true, `R40 Live W15: faction '${fac}' failed to clear`);
          check(w20Res[fac].cleared === true, `R40 Live W20: faction '${fac}' failed to clear`);
          check(boonRes[fac].cleared === true, `R40 Squad + Lv2 Boons: faction '${fac}' failed to clear`);
        }
        summarizeMetric('Live Wave 15 Clear Rate (100/s)', w15Res, 'clearRate');
        summarizeMetric('Live Wave 20 Clear Rate (100/s)', w20Res, 'clearRate');
        summarizeMetric('Tier-6 + Lv2 Boons (15 Mana EffDPS)', boonRes, 'effDps');
      });

      // =======================================================================
      // Probe R41: Pass 3 — Volume Sliders, Legacy Save Migration & Discovery Field
      // =======================================================================
      await runProbe('Probe R41: Pass 3 Volume Sliders, Save Migration & SoundEngine API', async () => {
        const defSave = createDefaultSave();
        check(
          defSave.musicVolume === 1 &&
            defSave.sfxVolume === 1 &&
            defSave.userMusicMuted === false &&
            defSave.userSfxMuted === false &&
            defSave.userAudioMuted === false &&
            Array.isArray(defSave.discoveredAscendedIds) &&
            defSave.discoveredAscendedIds.length === 0,
          `createDefaultSave() volume/discovered defaults mismatch: ${JSON.stringify({
            musicVolume: defSave.musicVolume,
            sfxVolume: defSave.sfxVolume,
            discoveredAscendedIds: defSave.discoveredAscendedIds,
          })}`
        );

        // Legacy muted flags without numeric volumes
        const migLegacy1 = parseAndMigrateSave(
          JSON.stringify({ userMusicMuted: true, userSfxMuted: false })
        );
        check(
          migLegacy1.musicVolume === 0 &&
            migLegacy1.sfxVolume === 1 &&
            migLegacy1.userMusicMuted === true &&
            migLegacy1.userSfxMuted === false &&
            migLegacy1.userAudioMuted === false,
          `Legacy userMusicMuted=true/userSfxMuted=false migration failed: ${JSON.stringify({
            musicVolume: migLegacy1.musicVolume,
            sfxVolume: migLegacy1.sfxVolume,
            userMusicMuted: migLegacy1.userMusicMuted,
            userSfxMuted: migLegacy1.userSfxMuted,
            userAudioMuted: migLegacy1.userAudioMuted,
          })}`
        );

        const migLegacyGlobal = parseAndMigrateSave(JSON.stringify({ userAudioMuted: true }));
        check(
          migLegacyGlobal.musicVolume === 0 &&
            migLegacyGlobal.sfxVolume === 0 &&
            migLegacyGlobal.userMusicMuted === true &&
            migLegacyGlobal.userSfxMuted === true &&
            migLegacyGlobal.userAudioMuted === true,
          `Legacy userAudioMuted=true migration failed`
        );

        // Clamping 0..1 & near-zero mute sync
        const migClamp = parseAndMigrateSave(
          JSON.stringify({ musicVolume: 2.5, sfxVolume: -0.5 })
        );
        check(
          migClamp.musicVolume === 1 &&
            migClamp.sfxVolume === 0 &&
            migClamp.userMusicMuted === false &&
            migClamp.userSfxMuted === true &&
            migClamp.userAudioMuted === false,
          `Volume clamping 0..1 failed: music=${migClamp.musicVolume}, sfx=${migClamp.sfxVolume}`
        );

        const migThreshold = parseAndMigrateSave(
          JSON.stringify({ musicVolume: 0.0005, sfxVolume: 0.35 })
        );
        check(
          migThreshold.userMusicMuted === true &&
            migThreshold.userSfxMuted === false &&
            migThreshold.userAudioMuted === false &&
            Math.abs(migThreshold.sfxVolume - 0.35) < 1e-6,
          `Near-zero threshold mute sync failed`
        );

        // discoveredAscendedIds validation & deduplication
        const migAsc = parseAndMigrateSave(
          JSON.stringify({
            discoveredAscendedIds: [
              'asc_human_holy_aura',
              'asc_human_holy_aura',
              'invalid_perk_id',
              42,
              'asc_mix_titans_bastion',
            ],
          })
        );
        check(
          JSON.stringify(migAsc.discoveredAscendedIds) ===
            JSON.stringify(['asc_human_holy_aura', 'asc_mix_titans_bastion']),
          `discoveredAscendedIds validation/dedup failed: ${JSON.stringify(migAsc.discoveredAscendedIds)}`
        );

        // SoundEngine volume + mute + discovery API
        try {
          soundEngine.setUserMusicVolume(0.4);
          check(
            Math.abs(soundEngine.getUserMusicVolume() - 0.4) < 1e-6 &&
              soundEngine.isUserMusicMuted() === false,
            `setUserMusicVolume(0.4) failed`
          );
          soundEngine.setUserMusicVolume(0);
          check(
            soundEngine.getUserMusicVolume() === 0 && soundEngine.isUserMusicMuted() === true,
            `setUserMusicVolume(0) should mute music`
          );
          soundEngine.setUserMusicMuted(false);
          check(
            Math.abs(soundEngine.getUserMusicVolume() - 0.4) < 1e-6 &&
              soundEngine.isUserMusicMuted() === false,
            `setUserMusicMuted(false) should restore lastNonZeroMusicVolume (0.4), got ${soundEngine.getUserMusicVolume()}`
          );

          soundEngine.setUserSfxVolume(0.65);
          check(
            Math.abs(soundEngine.getUserSfxVolume() - 0.65) < 1e-6 &&
              soundEngine.isUserSfxMuted() === false,
            `setUserSfxVolume(0.65) failed`
          );
          soundEngine.setUserSfxMuted(true);
          check(
            soundEngine.getUserSfxVolume() === 0 && soundEngine.isUserSfxMuted() === true,
            `setUserSfxMuted(true) should zero sfxVolume`
          );
          soundEngine.setUserSfxMuted(false);
          check(
            Math.abs(soundEngine.getUserSfxVolume() - 0.65) < 1e-6 &&
              soundEngine.isUserSfxMuted() === false,
            `setUserSfxMuted(false) should restore lastNonZeroSfxVolume (0.65), got ${soundEngine.getUserSfxVolume()}`
          );

          soundEngine.playAscendedDiscovery(true);
          soundEngine.playAscendedDiscovery(false);
        } finally {
          soundEngine.setUserMusicVolume(1);
          soundEngine.setUserSfxVolume(1);
        }

        // App.tsx Reset Progress preservation & volume sync check
        const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
        check(
          appSrc.includes('discoveredAscendedIds: []') &&
            appSrc.includes('musicVolume: prev.musicVolume') &&
            appSrc.includes('sfxVolume: prev.sfxVolume') &&
            appSrc.includes('soundEngine.setUserMusicVolume(save.musicVolume)') &&
            appSrc.includes('soundEngine.setUserSfxVolume(save.sfxVolume)'),
          'App.tsx must preserve audio volumes on Reset Progress, reset discoveredAscendedIds, and sync volume via setUser*Volume'
        );
      });

      // =======================================================================
      // Probe R42: Pass 3 — FactionManaBadge SVG Silhouettes & Short Role Labels
      // =======================================================================
      await runProbe('Probe R42: Pass 3 FactionManaBadge & Short Role Labels', async () => {
        check(typeof FactionManaBadge === 'function', 'FactionManaBadge must be exported');
        check(typeof getShortRoleLabel === 'function', 'CastleHUD.tsx must export getShortRoleLabel');

        const pathsSeen = new Set();
        const rimsSeen = new Set();
        const multiHtml = renderToStaticMarkup(
          React.createElement(
            'div',
            null,
            ...ALL_FACTION_IDS.map((fid, idx) =>
              React.createElement(FactionManaBadge, {
                key: fid,
                faction: fid,
                cost: idx + 2,
                size: 23,
              })
            )
          )
        );
        const gradIds = [...multiHtml.matchAll(/<linearGradient[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
        check(
          gradIds.length === 5 && new Set(gradIds).size === 5,
          `FactionManaBadge must generate unique gradient IDs per instance, got ${JSON.stringify(gradIds)}`
        );

        for (let i = 0; i < ALL_FACTION_IDS.length; i++) {
          const fid = ALL_FACTION_IDS[i];
          const cost = i === 4 ? 10 : i + 2;
          const html = renderToStaticMarkup(
            React.createElement(FactionManaBadge, { faction: fid, cost, size: 23 })
          );
          check(
            html.includes('<svg') &&
              html.includes(`data-faction="${fid}"`) &&
              html.includes('aria-hidden="true"') &&
              html.includes(`>${cost}</text>`) &&
              !html.includes('#3898ff') &&
              !html.includes('#1b5ec7'),
            `FactionManaBadge Pure Faction Fill SSR output invalid for ${fid}: ${html.slice(0, 180)}`
          );
          const gradMatch = html.match(/<linearGradient[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/linearGradient>/);
          check(Boolean(gradMatch), `FactionManaBadge missing <linearGradient> for ${fid}`);
          const stops = gradMatch ? [...gradMatch[2].matchAll(/stop-color="([^"]+)"/g)].map((m) => m[1]) : [];
          check(stops.length === 2, `FactionManaBadge ${fid} expected 2 gradient stops, got ${stops.length}`);
          const pathMatch = html.match(/<path[^>]*\bd="([^"]+)"[^>]*\bfill="([^"]+)"/);
          check(Boolean(pathMatch), `FactionManaBadge missing silhouette <path> for ${fid}`);
          if (pathMatch && gradMatch) {
            pathsSeen.add(pathMatch[1]);
            rimsSeen.add(stops[0].toLowerCase());
            check(
              pathMatch[2] === `url(#${gradMatch[1]})`,
              `FactionManaBadge silhouette fill for ${fid} (${pathMatch[2]}) must reference url(#${gradMatch[1]})`
            );
          }
          if (fid === 'crownward') {
            check((html.match(/<circle\b/g) ?? []).length === 3, 'Humans Crown badge must include 3 pearls');
          } else if (fid === 'orcs') {
            check((html.match(/<polygon\b[^>]*fill="#8b5a2b"/g) ?? []).length === 4, 'Orcs Crossed Axe badge must include 4 wooden handle stubs');
          } else if (fid === 'pyre') {
            check(html.includes('fill-opacity="0.32"'), 'Wizards Flame badge must include subtle inner flame highlight');
          }
        }
        check(pathsSeen.size === 5, `Expected 5 distinct faction silhouettes, got ${pathsSeen.size}`);
        check(rimsSeen.size === 5, `Expected 5 distinct faction gradient palettes, got ${rimsSeen.size}`);

        // Verify .faction-crest-micro removed from portrait wraps while .faction-frame-* remains
        const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
        const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
        const battlePortraitMatch = expHudSrc.match(/<div className="battle-card-portrait-wrap">[\s\S]*?<\/div>/);
        const shopPortraitMatches = [...castleHudSrc.matchAll(/<div className="shop-card-portrait-wrap">[\s\S]*?<\/div>/g)].map((m) => m[0]);
        const statsMobileMatch = castleHudSrc.match(/className=\{`stats-mobile-card[\s\S]*?<\/div>\s*\)\s*;\s*\}\)\}/);
        check(
          Boolean(battlePortraitMatch) &&
            !battlePortraitMatch[0].includes('faction-crest-micro') &&
            !battlePortraitMatch[0].includes('showFactionCrest') &&
            shopPortraitMatches.length >= 2 &&
            shopPortraitMatches.every((b) => !b.includes('faction-crest-micro') && !b.includes('showFactionCrest')) &&
            Boolean(statsMobileMatch) &&
            !statsMobileMatch[0].includes('faction-crest-micro') &&
            !statsMobileMatch[0].includes('showFactionCrest'),
          'Portrait corner .faction-crest-micro overlays must be removed from .battle-card-portrait-wrap, .shop-card-portrait-wrap, and .stats-mobile-card'
        );
        check(
          expHudSrc.includes('faction-frame-') && castleHudSrc.includes('faction-frame-'),
          '.faction-frame-* borders must remain on battle & collection cards'
        );

        // Short role labels strip ×N
        check(getShortRoleLabel(CARD_DEFS.squire_trio) === 'Swarm', `squire_trio role expected 'Swarm', got '${getShortRoleLabel(CARD_DEFS.squire_trio)}'`);
        check(getShortRoleLabel(CARD_DEFS.guard) === 'Tank', `guard role expected 'Tank', got '${getShortRoleLabel(CARD_DEFS.guard)}'`);
        check(getShortRoleLabel(CARD_DEFS.sun_knight) === 'Charger', `sun_knight role expected 'Charger', got '${getShortRoleLabel(CARD_DEFS.sun_knight)}'`);
        for (const cid of ALL_CARD_IDS) {
          const short = getShortRoleLabel(CARD_DEFS[cid]);
          check(
            short.length > 0 && !short.includes('×'),
            `getShortRoleLabel(${cid}) must be non-empty and strip ×N, got '${short}'`
          );
        }
      });

      // =======================================================================
      // Probe R43: Pass 3 — Strict Deck-Matched Boon Filtering & Additive Royal Frenzy
      // =======================================================================
      await runProbe('Probe R43: Pass 3 Strict Deck-Matched Boon Filtering & Additive Royal Frenzy', async () => {
        // 1. Humans deck without royal_cleric / human_shrine never rolls human_divine_mend or foreign faction/specific boons
        const svNoHeal = createDefaultSave();
        svNoHeal.equippedDeck = ['guard', 'squire_trio', 'sun_knight', 'arrow_rain', 'frost_nova'];
        svNoHeal.equippedCommander = 'leos'; // Solar commander with 0 solar cards in deck
        const { engine: engNoHeal } = createHeadlessEngine(ExpeditionEngine, svNoHeal, 'elven_greatwood', 1);
        try {
          const rolledIds = new Set();
          for (let i = 0; i < 60; i++) {
            engNoHeal.rollPerkChoices(false, false);
            for (const c of engNoHeal.perkChoices) rolledIds.add(c.perk.id);
          }
          for (const banned of [
            'human_divine_mend',
            'orc_volatile_kegs',
            'orc_ironhide_charge',
            'spartan_siege_salvo',
            'wiz_ember_overflow',
            'spartan_emblem',
            'spartan_sun_shatter',
          ]) {
            check(
              !rolledIds.has(banned),
              `Deck without required cards rolled forbidden boon '${banned}'`
            );
          }
        } finally {
          engNoHeal.destroy();
        }

        // 2. Deck with royal_cleric enables human_divine_mend
        const svWithCleric = createDefaultSave();
        svWithCleric.equippedDeck = ['guard', 'squire_trio', 'royal_cleric', 'arrow_rain', 'frost_nova'];
        const { engine: engCleric } = createHeadlessEngine(ExpeditionEngine, svWithCleric, 'elven_greatwood', 1);
        try {
          for (const p of PERK_DEFS) {
            if (p.id !== 'human_divine_mend' && p.category === 'faction') {
              engCleric.ownedPerks.set(p.id, p.maxLevel);
            }
          }
          for (const a of ASCENDED_PERK_DEFS) {
            engCleric.ownedPerks.set(a.id, a.maxLevel);
          }
          engCleric.rollPerkChoices(false, false);
          check(
            engCleric.perkChoices.some((c) => c.perk.id === 'human_divine_mend'),
            'Deck with royal_cleric must allow human_divine_mend'
          );
        } finally {
          engCleric.destroy();
        }

        // 3. heavy_impact requires non-sapper, non-healer melee unit
        const svNoMelee = createDefaultSave();
        svNoMelee.equippedDeck = ['elf_archer', 'royal_cleric', 'sapper_duo', 'arrow_rain', 'human_shrine'];
        const { engine: engNoMelee } = createHeadlessEngine(ExpeditionEngine, svNoMelee, 'elven_greatwood', 1);
        try {
          for (const p of PERK_DEFS) {
            if (p.id !== 'heavy_impact' && p.category === 'universal') {
              engNoMelee.ownedPerks.set(p.id, p.maxLevel);
            }
          }
          const seen = new Set();
          for (let i = 0; i < 20; i++) {
            engNoMelee.rollPerkChoices(false, false);
            for (const c of engNoMelee.perkChoices) seen.add(c.perk.id);
          }
          check(!seen.has('heavy_impact'), 'heavy_impact must NOT roll without non-sapper/non-healer melee unit');
        } finally {
          engNoMelee.destroy();
        }

        // 4. spell_surge gated on spells OR damaging-skill commander
        const svNoSpells = createDefaultSave();
        svNoSpells.equippedDeck = ['guard', 'squire_trio', 'sun_knight', 'human_shrine', 'elf_archer'];
        svNoSpells.equippedCommander = 'aurelia'; // non-damaging skill
        const { engine: engAurelia } = createHeadlessEngine(ExpeditionEngine, svNoSpells, 'elven_greatwood', 1);
        try {
          for (const p of PERK_DEFS) {
            if (p.id !== 'spell_surge' && p.category === 'universal') {
              engAurelia.ownedPerks.set(p.id, p.maxLevel);
            }
          }
          for (const a of ASCENDED_PERK_DEFS) {
            engAurelia.ownedPerks.set(a.id, a.maxLevel);
          }
          const seenA = new Set();
          for (let i = 0; i < 20; i++) {
            engAurelia.rollPerkChoices(false, false);
            for (const c of engAurelia.perkChoices) seenA.add(c.perk.id);
          }
          check(!seenA.has('spell_surge'), 'aurelia with 0 spells must exclude spell_surge');

          engAurelia.activeCommander = 'monarch'; // damaging skill
          engAurelia.rollPerkChoices(false, false);
          check(
            engAurelia.perkChoices.some((c) => c.perk.id === 'spell_surge'),
            'monarch with 0 spells must allow spell_surge'
          );
        } finally {
          engAurelia.destroy();
        }

        // 5. Additive Royal Frenzy & Combined Reason Labels
        const { engine: engFrenzy } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'elven_greatwood', 1);
        try {
          engFrenzy.ownedPerks.clear();
          engFrenzy.waveElapsed = 0;
          engFrenzy.timeWarpTimer = 0;
          engFrenzy.frenzySurgeTimer = 0;
          engFrenzy.leylinePlayerInside = false;
          engFrenzy.currentWave.isMiniboss = false;
          engFrenzy.currentWave.isBoss = false;

          const baseRate = engFrenzy.getManaRegenRate(); // 0.62 * 1.1 = 0.682
          check(Math.abs(baseRate - 0.682) < 1e-6 && engFrenzy.getFrenzyReason() === '', `Base rate mismatch: ${baseRate}`);

          engFrenzy.ownedPerks.set('frenzy_surge', 2); // +0.40
          engFrenzy.frenzySurgeTimer = 4.0;
          check(
            Math.abs(engFrenzy.getManaRegenRate() - 0.682 * 1.4) < 1e-6 &&
              engFrenzy.getFrenzyReason() === 'Royal Frenzy',
            `Royal Frenzy alone mismatch: rate=${engFrenzy.getManaRegenRate()}, reason='${engFrenzy.getFrenzyReason()}'`
          );

          engFrenzy.currentWave.isMiniboss = true;
          check(
            Math.abs(engFrenzy.getManaRegenRate() - 0.682 * 1.62) < 1e-6 &&
              engFrenzy.getFrenzyReason() === 'Miniboss + Royal Frenzy',
            `Miniboss + Royal Frenzy additive mismatch: rate=${engFrenzy.getManaRegenRate()}, reason='${engFrenzy.getFrenzyReason()}'`
          );

          engFrenzy.currentWave.isMiniboss = false;
          engFrenzy.currentWave.isBoss = true;
          check(
            Math.abs(engFrenzy.getManaRegenRate() - 0.682 * 1.9) < 1e-6 &&
              engFrenzy.getFrenzyReason() === 'Boss + Royal Frenzy',
            `Boss + Royal Frenzy additive mismatch: rate=${engFrenzy.getManaRegenRate()}, reason='${engFrenzy.getFrenzyReason()}'`
          );

          engFrenzy.currentWave.isBoss = false;
          engFrenzy.waveElapsed = 35;
          check(
            Math.abs(engFrenzy.getManaRegenRate() - 0.682 * 1.9) < 1e-6 &&
              engFrenzy.getFrenzyReason() === 'Overtime + Royal Frenzy',
            `Overtime + Royal Frenzy additive mismatch: rate=${engFrenzy.getManaRegenRate()}, reason='${engFrenzy.getFrenzyReason()}'`
          );

          engFrenzy.waveElapsed = 0;
          engFrenzy.timeWarpTimer = 2.0;
          check(
            Math.abs(engFrenzy.getManaRegenRate() - 0.682 * 2.4) < 1e-6 &&
              engFrenzy.getFrenzyReason() === 'Time Warp + Royal Frenzy',
            `Time Warp + Royal Frenzy additive mismatch: rate=${engFrenzy.getManaRegenRate()}, reason='${engFrenzy.getFrenzyReason()}'`
          );
        } finally {
          engFrenzy.destroy();
        }
      });

      // =======================================================================
      // Probe R44: Pass 3 — 18 Ascended Decrees, Discovery & All 18 Combat Hooks
      // =======================================================================
      await runProbe('Probe R44: Pass 3 18 Ascended Decrees, Discovery Persistence & Combat Hooks', async () => {
        // 1. Data & Tree Tag invariants
        check(ALL_ASCENDED_PERK_IDS.length === 18, `ALL_ASCENDED_PERK_IDS must have 18 entries, got ${ALL_ASCENDED_PERK_IDS.length}`);
        check(ASCENDED_PERK_DEFS.length === 18, `ASCENDED_PERK_DEFS must have 18 entries, got ${ASCENDED_PERK_DEFS.length}`);
        check(ALL_PERK_DEFS.length === 58, `ALL_PERK_DEFS must have 58 entries, got ${ALL_PERK_DEFS.length}`);
        for (const p of PERK_DEFS) {
          check(Array.isArray(PERK_TREE_TAGS[p.id]), `PERK_TREE_TAGS missing base perk '${p.id}'`);
        }

        const bannedWordRe = new RegExp('waa' + 'agh', 'i');
        for (const asc of ASCENDED_PERK_DEFS) {
          check(
            asc.maxLevel === 1 && asc.rarity === 'heroic' && asc.isAscended === true,
            `Ascended '${asc.id}' metadata mismatch`
          );
          check(getPerkDefById(asc.id) === asc, `getPerkDefById('${asc.id}') mismatch`);
          const desc = getPerkDescAtLevel(asc.id, 1);
          check(
            desc === asc.desc &&
              /^[^:()]+(?:\s*\([^()]+\))?:\s+\S+/.test(desc) &&
              !/\b(always|now)\b/i.test(desc) &&
              !bannedWordRe.test(desc),
            `Ascended '${asc.id}' copy contract failed: "${desc}"`
          );
          const tokens = tokenizeDecreeDesc(desc);
          check(
            tokens.map((t) => t.text).join('') === desc && tokens.some((t) => t.category !== null),
            `Ascended '${asc.id}' keyword tokenizer failed: "${desc}"`
          );
          const html = renderToStaticMarkup(React.createElement('div', null, renderHighlightedDecreeDesc(desc)));
          check(html.includes('<span') || html.includes('<strong'), `Ascended '${asc.id}' rendered 0 highlight spans`);
        }

        // 2. computeTreePoints pure 10 / 16 & mixed 6+6 eligibility
        const pts10 = computeTreePoints({ crownward_emblem: 2, human_lance_impact: 8 });
        check(pts10.crownward === 10, `Expected crownward=10, got ${pts10.crownward}`);
        const pts16 = computeTreePoints({ crownward_emblem: 2, human_lance_impact: 8, human_aegis_nova: 6 });
        check(pts16.crownward === 16 && pts16.heals === 6, `Expected crownward=16, heals=6, got ${JSON.stringify(pts16)}`);
        const ptsMix = computeTreePoints({ human_lance_impact: 6, elf_forest_stride: 6 });
        check(ptsMix.crownward === 6 && ptsMix.sylvan === 6, `Expected mixed 6+6, got ${JSON.stringify(ptsMix)}`);

        // 3. Draft replacement bypasses Keep Lv.1 rarity cap & fires onAscendedDiscovered once per new ID
        const discoveredCalls = [];
        const svDisc = createDefaultSave();
        svDisc.castleLevels.keep = 1; // Normal decrees capped at Common!
        let hudDisc = null;
        const engDisc = new ExpeditionEngine(
          createMockCanvas(1280, 900),
          'elven_greatwood',
          1,
          svDisc,
          {
            onHudUpdate: (h) => { hudDisc = h; },
            onRunComplete: () => {},
            onAscendedDiscovered: (id) => discoveredCalls.push(id),
          }
        );
        const origRand = Math.random;
        try {
          engDisc.ownedPerks.set('crownward_emblem', 2);
          engDisc.ownedPerks.set('human_lance_impact', 8); // 10 Humans -> asc_human_holy_aura
          Math.random = () => 0.1; // Force Ascended roll (< 0.55)
          engDisc.phase = 'perk_draft';
          engDisc.rollPerkChoices(false, false);
          engDisc.pushHudSnapshot();

          const ascCard = hudDisc.perkChoices.find((c) => c.perk.id === 'asc_human_holy_aura');
          check(
            Boolean(ascCard) &&
              ascCard.rolledRarity === 'heroic' &&
              ascCard.isAscended === true &&
              ascCard.isNewDiscovery === true &&
              discoveredCalls.length === 1 &&
              discoveredCalls[0] === 'asc_human_holy_aura' &&
              hudDisc.discoveredAscendedCount === 1,
            `Ascended draft discovery failed: ${JSON.stringify({ ascCard, discoveredCalls, count: hudDisc.discoveredAscendedCount })}`
          );

          // Rolling again without picking must NOT fire onAscendedDiscovered a second time
          engDisc.rollPerkChoices(false, false);
          engDisc.pushHudSnapshot();
          const ascCard2 = hudDisc.perkChoices.find((c) => c.perk.id === 'asc_human_holy_aura');
          check(
            Boolean(ascCard2) && ascCard2.isNewDiscovery === false && discoveredCalls.length === 1,
            `Repeated draft must mark isNewDiscovery=false and not re-fire onAscendedDiscovered`
          );
        } finally {
          Math.random = origRand;
          engDisc.destroy();
        }

        // 4. Combat simulation checks across all 18 Ascended hooks (zero recursion, zero NaN HP)
        const svAll = createDefaultSave();
        svAll.equippedDeck = [
          'guard',
          'squire_trio',
          'elf_archer',
          'spartan_hoplites',
          'orc_brute',
          'wiz_pyro',
          'arrow_rain',
          'spartan_turret',
        ];
        const { engine: engHooks } = createHeadlessEngine(ExpeditionEngine, svAll, 'elven_greatwood', 1);
        try {
          const resetArena = (perks) => {
            engHooks.pendingSpawns = [];
            engHooks.units = [];
            engHooks.projectiles = [];
            engHooks.buildings = [];
            engHooks.pendingEchoSpells = [];
            engHooks.ownedPerks.clear();
            for (const p of perks) engHooks.ownedPerks.set(p, 1);
            engHooks.rebuildUnitCaches();
          };

          // Hook 1: asc_human_holy_aura (passes shield to unshielded Human ally)
          resetArena(['asc_human_holy_aura']);
          engHooks.spawnPlayerCardUnits('guard', 0, 240, 820, { ...getCardStatsAtLevel('guard', 1), spawnCount: 2 }, true);
          const [g1, g2] = engHooks.units;
          g1.maxShieldHp = 60; g1.shieldHp = 10; g1.firstHitShield = false;
          g2.maxShieldHp = 60; g2.shieldHp = 0; g2.firstHitShield = false;
          engHooks.damageUnit(g1, 30);
          check(g1.holyAuraUsed === true && g2.shieldHp > 0, 'asc_human_holy_aura must pass shield to unshielded Human');

          // Hook 2: asc_human_crown_judgment (every 3rd Human card drops radiant pillar)
          resetArena(['asc_human_crown_judgment']);
          engHooks.humanCardsPlayedForJudgment = 2;
          engHooks.spawnEnemyUnit(0, 'orc');
          const judgFoe = engHooks.units[0];
          judgFoe.x = 240; judgFoe.y = 700; judgFoe.hp = 500; judgFoe.maxHp = 500;
          engHooks.mana = 10;
          engHooks.hand = ['guard', 'squire_trio', 'arrow_rain', 'frost_nova'];
          engHooks.tryDeployCardAt(0, 240, 820);
          check(judgFoe.stunTimer >= 1.0 && judgFoe.hp < 500, 'asc_human_crown_judgment must stun and damage enemies on 3rd Human card');

          // Hook 3 & 14: asc_elf_phantom_volley + asc_mix_sun_piercer
          resetArena(['asc_elf_phantom_volley', 'asc_mix_sun_piercer']);
          engHooks.spawnPlayerCardUnits('elf_archer', 0, 240, 820, { ...getCardStatsAtLevel('elf_archer', 1), spawnCount: 1 }, true);
          engHooks.spawnEnemyUnit(0, 'orc');
          engHooks.spawnEnemyUnit(0, 'orc');
          const [ea, ef1, ef2] = engHooks.units;
          ef1.x = 240; ef1.y = 700; ef1.markStacks = 2; ef1.hp = 1000; ef1.maxHp = 1000;
          ef2.x = 280; ef2.y = 700; ef2.hp = 1000; ef2.maxHp = 1000; ef2.markStacks = 0;
          engHooks.rebuildUnitCaches();
          engHooks.damageUnit(ef1, 50, 0, 0, ea);
          check(
            ef1.shatterTimer >= 3.9 &&
              engHooks.projectiles.some((p) => p.isPhantomProc === true && p.isProc === true && p.targetUnitId === ef2.id),
            'asc_elf_phantom_volley + asc_mix_sun_piercer must shatter & launch phantom proc arrow'
          );
          engHooks.updateProjectiles(1.0);
          check(ef2.markStacks >= 1 && ef2.hp < 1000, 'Phantom proc arrow arrival must damage & apply +1 Mark');

          // Hook 4: asc_elf_heartwood_snare (Marked enemy defeat roots nearby foes & heals Elves)
          resetArena(['asc_elf_heartwood_snare']);
          engHooks.spawnPlayerCardUnits('elf_archer', 0, 240, 740, { ...getCardStatsAtLevel('elf_archer', 1), spawnCount: 1 }, true);
          engHooks.spawnEnemyUnit(0, 'goblin');
          engHooks.spawnEnemyUnit(0, 'orc');
          const [elfHealee, markedDead, snareNear] = engHooks.units;
          elfHealee.hp = 50; elfHealee.maxHp = 130;
          markedDead.x = 240; markedDead.y = 700; markedDead.hp = 10; markedDead.markStacks = 2;
          snareNear.x = 260; snareNear.y = 700; snareNear.hp = 400; snareNear.stunTimer = 0;
          engHooks.rebuildUnitCaches();
          engHooks.damageUnit(markedDead, 100, 0, 0, elfHealee);
          engHooks.onUnitDefeated(markedDead);
          check(snareNear.stunTimer >= 1.1 && elfHealee.hp > 50, 'asc_elf_heartwood_snare must root nearby foes and heal Elves');

          // Hook 5: asc_spartan_testudo_deflect (blocks unit bolt AND safely handles Guard Tower bolt w/o attackerId)
          resetArena(['asc_spartan_testudo_deflect']);
          engHooks.spawnPlayerCardUnits('spartan_hoplites', 0, 240, 760, { ...getCardStatsAtLevel('spartan_hoplites', 1), spawnCount: 1 }, true);
          engHooks.spawnEnemyUnit(0, 'archer');
          const [spDef, enemyBow] = engHooks.units;
          spDef.phalanxLinked = true; spDef.hp = 500; spDef.maxHp = 500; spDef.testudoDeflectCd = 0;
          enemyBow.x = 240; enemyBow.y = 600; enemyBow.hp = 200; enemyBow.maxHp = 200;
          engHooks.rebuildUnitCaches();
          engHooks.projectiles.push({
            team: 'enemy', x: 240, y: 760, startX: 240, startY: 600,
            targetX: 240, targetY: 760, targetUnitId: spDef.id, attackerId: enemyBow.id,
            kind: 'arrow', style: 'enemy_bolt', damageType: 'pierce',
            progress: 0.99, duration: 0.2, damage: 40, slowFactor: 0, slowDuration: 0, splashRadius: 0,
          });
          engHooks.updateProjectiles(0.1);
          check(
            spDef.hp === 500 &&
              spDef.testudoDeflectCd > 3.0 &&
              engHooks.projectiles.some((p) => p.team === 'player' && p.isProc === true && p.targetUnitId === enemyBow.id),
            'asc_spartan_testudo_deflect must block enemy bolt and return proc javelin'
          );
          spDef.testudoDeflectCd = 0;
          engHooks.projectiles.push({
            team: 'enemy', x: 240, y: 760, startX: 240, startY: 300,
            targetX: 240, targetY: 760, targetUnitId: spDef.id, attackerId: undefined,
            kind: 'arrow', style: 'enemy_bolt', damageType: 'pierce',
            progress: 0.99, duration: 0.2, damage: 40, slowFactor: 0, slowDuration: 0, splashRadius: 0,
          });
          engHooks.updateProjectiles(0.1);
          check(spDef.hp === 500, 'asc_spartan_testudo_deflect must safely block Guard Tower bolts with undefined attackerId');

          // Hook 6: asc_spartan_sun_phalanx (Linked Spartan hits Shattered foe -> nearby Linked Spartans thrust)
          resetArena(['asc_spartan_sun_phalanx']);
          engHooks.spawnPlayerCardUnits('spartan_hoplites', 0, 240, 760, { ...getCardStatsAtLevel('spartan_hoplites', 1), spawnCount: 2 }, true);
          engHooks.spawnEnemyUnit(0, 'orc');
          const [sp1, sp2, shatFoe] = engHooks.units;
          sp1.phalanxLinked = true; sp2.phalanxLinked = true; sp2.x = 270; sp2.y = 760;
          shatFoe.x = 240; shatFoe.y = 720; shatFoe.hp = 1000; shatFoe.maxHp = 1000; shatFoe.shatterTimer = 3.0;
          engHooks.rebuildUnitCaches();
          engHooks.damageUnit(shatFoe, 50, 0, 0, sp1);
          check(sp1.syncThrustCd > 0 && shatFoe.hp < 950, 'asc_spartan_sun_phalanx must trigger extra piercing thrust');

          // Hook 7: asc_orc_unstoppable_stampede (3 Rampage clears stun & 3rd hit stomp)
          resetArena(['asc_orc_unstoppable_stampede']);
          engHooks.spawnPlayerCardUnits('orc_brute', 0, 240, 760, { ...getCardStatsAtLevel('orc_brute', 1), spawnCount: 1 }, true);
          engHooks.spawnEnemyUnit(0, 'orc');
          const [orc1, orcFoe] = engHooks.units;
          orc1.rampageStacks = 3; orc1.rampageTimer = 4; orc1.stunTimer = 2.0; orc1.slowTimer = 2.0;
          orc1.attackCounter = 2;
          orcFoe.x = 240; orcFoe.y = 735; orcFoe.hp = 1000; orcFoe.maxHp = 1000;
          engHooks.rebuildUnitCaches();
          engHooks.updateUnits(0.05);
          check(orc1.stunTimer === 0 && orc1.slowTimer === 0, 'asc_orc_unstoppable_stampede must clear Stun & Slow at 3 Rampage');
          orc1.targetUnitId = orcFoe.id;
          engHooks.executeUnitAttack(orc1);
          check(orcFoe.hp < 1000 - orc1.damage, 'asc_orc_unstoppable_stampede 3rd hit must deal stomp AoE');

          // Hook 8: asc_orc_scrap_encore (Allied Orc KO at 3 Rampage drops bouncing keg)
          resetArena(['asc_orc_scrap_encore']);
          engHooks.spawnPlayerCardUnits('orc_brute', 0, 240, 760, { ...getCardStatsAtLevel('orc_brute', 1), spawnCount: 1 }, true);
          engHooks.spawnEnemyUnit(0, 'orc');
          const [deadOrc, kegFoe] = engHooks.units;
          deadOrc.rampageStacks = 3;
          kegFoe.x = 250; kegFoe.y = 740; kegFoe.hp = 1000; kegFoe.maxHp = 1000;
          engHooks.rebuildUnitCaches();
          engHooks.onUnitDefeated(deadOrc);
          check(kegFoe.hp < 1000 && kegFoe.kbVy < 0, 'asc_orc_scrap_encore must damage and knock back enemies');

          // Hook 9: asc_wiz_arcane_echo (casts 50% echo 1.2s later without recursion; trims 1.5s Skill CD)
          resetArena(['asc_wiz_arcane_echo']);
          engHooks.spawnEnemyUnit(0, 'orc');
          const echoFoe = engHooks.units[0];
          echoFoe.x = 240; echoFoe.y = 600; echoFoe.hp = 2000; echoFoe.maxHp = 2000;
          engHooks.skill1Cd = 5.0;
          engHooks.mana = 10;
          engHooks.hand = ['arrow_rain', 'guard', 'squire_trio', 'frost_nova'];
          const spellsBefore = engHooks.spellsCastThisRun;
          engHooks.tryDeployCardAt(0, 240, 600);
          check(
            engHooks.pendingEchoSpells.length === 1 &&
              engHooks.skill1Cd <= 3.6 &&
              engHooks.spellsCastThisRun === spellsBefore + 1,
            'asc_wiz_arcane_echo must queue 1 echo, trim skill CD, and count 1 spell'
          );
          stepSim(engHooks, 1.3, 0.05);
          check(
            engHooks.pendingEchoSpells.length === 0 &&
              engHooks.spellsCastThisRun === spellsBefore + 1 &&
              echoFoe.hp < 2000,
            'asc_wiz_arcane_echo echo must execute once without re-queueing'
          );

          // Hook 10: asc_wiz_supernova_conflux (3-Charge detonation on burning enemy spreads burn & refunds +1 Mana)
          resetArena(['asc_wiz_supernova_conflux']);
          engHooks.spawnPlayerCardUnits('wiz_pyro', 0, 240, 760, { ...getCardStatsAtLevel('wiz_pyro', 1), spawnCount: 1 }, true);
          engHooks.spawnEnemyUnit(0, 'orc');
          engHooks.spawnEnemyUnit(0, 'orc');
          const [wiz1, burnPrimary, burnSpread] = engHooks.units;
          burnPrimary.x = 240; burnPrimary.y = 680; burnPrimary.arcaneCharges = 2; burnPrimary.burnTimer = 2.0; burnPrimary.burnDps = 20; burnPrimary.hp = 1000; burnPrimary.maxHp = 1000;
          burnSpread.x = 280; burnSpread.y = 680; burnSpread.burnTimer = 0; burnSpread.hp = 1000; burnSpread.maxHp = 1000;
          engHooks.mana = 2.0;
          engHooks.supernovaConfluxCd = 0;
          engHooks.rebuildUnitCaches();
          engHooks.damageUnit(burnPrimary, 50, 0, 0, wiz1, true, 'fire');
          check(
            burnSpread.burnTimer >= 2.5 && engHooks.mana >= 2.99 && engHooks.supernovaConfluxCd > 3.0,
            'asc_wiz_supernova_conflux must spread Burn and refund +1 Mana'
          );

          // Hook 11: asc_mix_dawnstar_wardens (Ranged Crit grants 15% Royal Shield to most injured frontline)
          resetArena(['asc_mix_dawnstar_wardens']);
          engHooks.spawnPlayerCardUnits('elf_archer', 0, 240, 820, { ...getCardStatsAtLevel('elf_archer', 1), spawnCount: 1 }, true);
          engHooks.spawnPlayerCardUnits('guard', 0, 240, 780, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
          engHooks.spawnEnemyUnit(0, 'orc');
          const [dsArcher, dsFront, dsFoe] = engHooks.units;
          dsFront.hp = 40; dsFront.shieldHp = 0; dsFront.maxShieldHp = 0; dsFront.firstHitShield = false;
          dsFoe.x = 240; dsFoe.y = 700; dsFoe.markStacks = 2; dsFoe.hp = 1000; dsFoe.maxHp = 1000;
          engHooks.rebuildUnitCaches();
          engHooks.damageUnit(dsFoe, 50, 0, 0, dsArcher);
          check(dsFront.shieldHp > 0, 'asc_mix_dawnstar_wardens must grant 15% Royal Shield on Ranged Crit');

          // Hook 12: asc_mix_aegis_phalanx (shielded unit links phalanx & reflects 12% thorns)
          resetArena(['asc_mix_aegis_phalanx']);
          engHooks.spawnPlayerCardUnits('guard', 0, 240, 780, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
          engHooks.spawnEnemyUnit(0, 'orc');
          const [apGuard, apFoe] = engHooks.units;
          apGuard.shieldHp = 200; apGuard.maxShieldHp = 200; apGuard.firstHitShield = false;
          apFoe.isRanged = false; apFoe.hp = 500; apFoe.maxHp = 500; apFoe.armorPct = 0;
          engHooks.phalanxUpdateTimer = 0.01;
          engHooks.rebuildUnitCaches();
          engHooks.updateUnits(0.05);
          check(apGuard.phalanxLinked === true, 'asc_mix_aegis_phalanx must link shielded allies');
          engHooks.damageUnit(apGuard, 100, 0, 0, apFoe);
          check(apFoe.hp < 500, 'asc_mix_aegis_phalanx must reflect 12% melee thorns');

          // Hook 13: asc_mix_brimstone_warband (Rampage hit ignites & burning KO grants Rampage even if orcTier<2)
          resetArena(['asc_mix_brimstone_warband']);
          engHooks.spawnPlayerCardUnits('orc_brute', 0, 240, 780, { ...getCardStatsAtLevel('orc_brute', 1), spawnCount: 1 }, true);
          engHooks.spawnEnemyUnit(0, 'orc');
          const [bwOrc, bwFoe] = engHooks.units;
          bwOrc.rampageStacks = 1; bwOrc.rampageTimer = 4;
          bwFoe.x = 240; bwFoe.y = 750; bwFoe.hp = 500; bwFoe.maxHp = 500; bwFoe.burnTimer = 0;
          engHooks.rebuildUnitCaches();
          engHooks.damageUnit(bwFoe, 40, 0, 0, bwOrc);
          check(bwFoe.burnTimer >= 2.0, 'asc_mix_brimstone_warband Rampage hit must ignite foe');
          engHooks.onUnitDefeated(bwFoe);
          check(bwOrc.rampageStacks >= 2, 'asc_mix_brimstone_warband burning enemy defeat must grant Rampage');

          // Hook 15: asc_mix_volatile_vanguard (Human shield break after 0.5s launches keg)
          resetArena(['asc_mix_volatile_vanguard']);
          engHooks.spawnPlayerCardUnits('guard', 0, 240, 780, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
          engHooks.spawnEnemyUnit(0, 'orc');
          const [vvGuard, vvFoe] = engHooks.units;
          vvGuard.aliveSec = 0.6; vvGuard.maxShieldHp = 60; vvGuard.shieldHp = 10; vvGuard.firstHitShield = false;
          vvFoe.x = 245; vvFoe.y = 770; vvFoe.hp = 500; vvFoe.maxHp = 500;
          engHooks.rebuildUnitCaches();
          engHooks.damageUnit(vvGuard, 25);
          check(
            vvGuard.volatileVanguardTriggered === true && vvFoe.hp < 500 && vvFoe.stunTimer >= 0.6,
            'asc_mix_volatile_vanguard must launch keg + stun on shield break'
          );

          // Hook 16: asc_mix_spellblade_swarm (every 2nd non-echo spell drops 2 Swarm units)
          resetArena(['asc_mix_spellblade_swarm']);
          engHooks.spellsCastForBladeSwarm = 1;
          engHooks.mana = 10;
          engHooks.hand = ['arrow_rain', 'guard', 'squire_trio', 'frost_nova'];
          engHooks.tryDeployCardAt(0, 240, 760);
          check(engHooks.playerUnits.length === 2, `asc_mix_spellblade_swarm must drop 2 Swarm units, got ${engHooks.playerUnits.length}`);

          // Hook 17: asc_mix_siege_engineers (+30% turret range, orc_hut stays 0, bonus shot on Ranged card)
          resetArena(['asc_mix_siege_engineers']);
          engHooks.spawnPlayerBuilding('orc_hut', 0, 200, 860, getCardStatsAtLevel('orc_hut', 1));
          engHooks.spawnPlayerBuilding('spartan_turret', 0, 240, 820, getCardStatsAtLevel('spartan_turret', 1));
          const [hut, turret] = engHooks.buildings;
          check(
            hut.range === 0 &&
              turret.range === Math.round(getCardStatsAtLevel('spartan_turret', 1).attackRange * 1.3),
            `asc_mix_siege_engineers range mismatch: hut=${hut.range}, turret=${turret.range}`
          );
          engHooks.spawnEnemyUnit(0, 'orc');
          const seFoe = engHooks.units[0];
          seFoe.x = 240; seFoe.y = 740; seFoe.hp = 500; seFoe.maxHp = 500;
          engHooks.rebuildUnitCaches();
          engHooks.siegeEngineersCd = 0;
          engHooks.mana = 10;
          engHooks.hand = ['elf_archer', 'guard', 'squire_trio', 'arrow_rain'];
          engHooks.tryDeployCardAt(0, 240, 820);
          check(
            engHooks.siegeEngineersCd > 2.5 && engHooks.projectiles.length >= 1,
            'asc_mix_siege_engineers must fire bonus turret shot when playing Ranged card'
          );

          // Hook 18: asc_mix_titans_bastion (Heavy player units >=250 HP heal allies & Keep every 4s)
          resetArena(['asc_mix_titans_bastion']);
          engHooks.spawnPlayerCardUnits('orc_brute', 0, 240, 780, { ...getCardStatsAtLevel('orc_brute', 1), spawnCount: 1 }, true);
          engHooks.spawnPlayerCardUnits('squire_trio', 0, 260, 780, { ...getCardStatsAtLevel('squire_trio', 1), spawnCount: 1 }, true);
          const [titan, squire] = engHooks.units;
          titan.titanPulseCd = 0.01;
          squire.hp = 20;
          engHooks.keepHp = Math.max(100, engHooks.keepMaxHp - 100);
          const keepBefore = engHooks.keepHp;
          engHooks.rebuildUnitCaches();
          engHooks.updateUnits(0.05);
          check(
            squire.hp > 20 && engHooks.keepHp > keepBefore && titan.titanPulseCd > 3.5,
            'asc_mix_titans_bastion must heal nearby allies and Royal Keep'
          );

          for (const u of engHooks.units) {
            check(Number.isFinite(u.hp) && Number.isFinite(u.shieldHp), `Unit ${u.id} had non-finite HP/shield`);
          }
          check(Number.isFinite(engHooks.keepHp), 'Keep HP must remain finite');
        } finally {
          engHooks.destroy();
        }
      });

      // =======================================================================
      // Probe R45: Pass 3 — Unit Merging up to T3, Stamp Caches & Baked Rim State
      // =======================================================================
      await runProbe('Probe R45: Pass 3 Unit Merging (T1->T2->T3), Stamp Caches & Baked Rim', async () => {
        // 1. Stamp helpers return null safely when document is undefined (fresh SSR instance)
        const savedDoc = globalThis.document;
        try {
          delete globalThis.document;
          const freshAnim = await vite.ssrLoadModule('/src/game/animator.ts?r45_nodoc');
          check(freshAnim.getGroundShadowStamp() === null, 'getGroundShadowStamp() must return null without document');
          check(freshAnim.getTeamRingStamp('player') === null, 'getTeamRingStamp() must return null without document');
          check(freshAnim.getShieldBubbleStamp('crownward') === null, 'getShieldBubbleStamp() must return null without document');
        } finally {
          globalThis.document = savedDoc;
        }

        // 2. Stamp helpers cache and reuse offscreen canvases when document is present
        const g1 = getGroundShadowStamp();
        const g2 = getGroundShadowStamp();
        const tr1 = getTeamRingStamp('player', false, false);
        const tr2 = getTeamRingStamp('player', false, false);
        const trPhalanx = getTeamRingStamp('player', false, true);
        const sb1 = getShieldBubbleStamp('crownward');
        const sb2 = getShieldBubbleStamp('crownward');
        const sbFrost = getShieldBubbleStamp('frost');
        check(
          Boolean(g1) && g1 === g2 &&
            Boolean(tr1) && tr1 === tr2 && tr1 !== trPhalanx &&
            Boolean(sb1) && sb1 === sb2 && sb1 !== sbFrost,
          'Stamp helpers must create, cache, and reuse offscreen canvases per key'
        );

        // 3. prewarmOutlinedSheet / getOutlinedSpriteSheet resets canvas composite/alpha cleanly
        const createdContexts = [];
        const origCreateEl = globalThis.document.createElement;
        globalThis.document.createElement = (tag) => {
          if (tag === 'canvas') {
            const c = createMockCanvas(256, 256);
            createdContexts.push(c.getContext('2d'));
            return c;
          }
          return origCreateEl(tag);
        };
        const origGet = spriteRegistry.get.bind(spriteRegistry);
        try {
          spriteRegistry.get = (k) => {
            if (k === 'r45_test_sheet') {
              return { complete: true, width: 768, height: 128, src: 'r45_test_sheet.webp' };
            }
            return origGet(k);
          };
          const ok = prewarmOutlinedSheet('r45_test_sheet', 'enemy', 6);
          check(ok === true && createdContexts.length >= 1, 'prewarmOutlinedSheet must succeed on mocked sheet');
          for (const ctx2d of createdContexts) {
            check(
              ctx2d.globalCompositeOperation === 'source-over' && ctx2d.globalAlpha === 1,
              `Outlined sheet baking leaked canvas state: comp=${ctx2d.globalCompositeOperation}, alpha=${ctx2d.globalAlpha}`
            );
          }
        } finally {
          spriteRegistry.get = origGet;
          globalThis.document.createElement = origCreateEl;
        }

        // 4. tryMergePlayerUnits: below 24 no merge; at >=24 merges T1->T2 and T2->T3, caps at T3, redirects targets
        const { engine } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'elven_greatwood', 1);
        try {
          engine.pendingSpawns = [];
          engine.units = [];
          engine.projectiles = [];
          const stats = { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 };
          for (let i = 0; i < 23; i++) {
            const gx = i === 0 ? 240 : 120 + ((i % 4) * 160);
            const gy = i === 0 ? 800 : 880 + Math.floor(i / 4) * 60;
            engine.spawnPlayerCardUnits('guard', i === 0 ? 0 : 1, gx, gy, stats, true);
            engine.units[engine.units.length - 1].aliveSec = i === 0 ? 0.5 : 0.1;
          }
          engine.rebuildUnitCaches();
          engine.tryMergePlayerUnits();
          check(
            engine.playerUnits.length === 23 && engine.playerUnits.every((u) => u.mergeTier === 0),
            `Below 24 playerUnits (${engine.playerUnits.length}), tryMergePlayerUnits must not merge`
          );

          // Add 24th guard close to units[0] (lane 0) while the other 22 are on lane 1
          const frontGuard = engine.units[0];
          engine.spawnPlayerCardUnits('guard', 0, 250, 810, stats, true);
          const secondGuard = engine.units[engine.units.length - 1];
          secondGuard.aliveSec = 0.5;
          const origDrawSize = frontGuard.drawSize;
          const origMass = frontGuard.mass;
          const expectedHp = frontGuard.hp + secondGuard.hp;
          const expectedDmg = Math.round((frontGuard.damage + secondGuard.damage) * 1.025);

          engine.spawnEnemyUnit(0, 'orc');
          const trackerEnemy = engine.units[engine.units.length - 1];
          trackerEnemy.targetUnitId = secondGuard.id;
          engine.projectiles.push({
            team: 'enemy', x: 240, y: 700, startX: 240, startY: 650,
            targetX: 250, targetY: 810, targetUnitId: secondGuard.id,
            kind: 'arrow', style: 'enemy_bolt', damageType: 'pierce',
            progress: 0.5, duration: 0.5, damage: 10, slowFactor: 0, slowDuration: 0, splashRadius: 0,
          });
          engine.rebuildUnitCaches();

          engine.tryMergePlayerUnits();
          check(
            engine.playerUnits.length === 23 &&
              frontGuard.mergeTier === 1 &&
              frontGuard.hp === expectedHp &&
              frontGuard.maxHp === expectedHp &&
              frontGuard.damage === expectedDmg &&
              Math.abs(frontGuard.mass - origMass * 1.45) < 0.001 &&
              frontGuard.drawSize === origDrawSize &&
              !engine.unitById.has(secondGuard.id) &&
              trackerEnemy.targetUnitId === frontGuard.id &&
              engine.projectiles[0].targetUnitId === frontGuard.id,
            `T1->T2 merge failed: len=${engine.playerUnits.length}, tier=${frontGuard.mergeTier}, hp=${frontGuard.hp}/${expectedHp}, dmg=${frontGuard.damage}/${expectedDmg}, drawSize=${frontGuard.drawSize}/${origDrawSize}`
          );

          // Promote a second guard to T2 in lane 0, then merge T2 + T2 -> T3, and confirm T3 does not merge further
          const partnerT2 = engine.playerUnits[1];
          partnerT2.lane = 0;
          partnerT2.aliveSec = 0.5;
          partnerT2.mergeTier = 1;
          partnerT2.x = 242; partnerT2.y = 805;
          engine.spawnPlayerCardUnits('guard', 1, 700, 1220, stats, true); // keep playerUnits >= 24
          engine.units[engine.units.length - 1].aliveSec = 0.1;
          engine.rebuildUnitCaches();

          engine.tryMergePlayerUnits();
          check(
            frontGuard.mergeTier === 2 &&
              frontGuard.drawSize === origDrawSize &&
              Number.isFinite(frontGuard.hp),
            `T2->T3 merge failed: tier=${frontGuard.mergeTier}, hp=${frontGuard.hp}`
          );

          // Add another T3 right next to frontGuard in lane 0; must NOT merge beyond tier 2
          const secondT3 = engine.playerUnits[2];
          secondT3.lane = 0;
          secondT3.aliveSec = 0.5;
          secondT3.mergeTier = 2;
          secondT3.x = 241; secondT3.y = 801;
          // Spread other T1 guards > 140px apart (or mark aliveSec=0) so no unrelated T1 pair merges
          for (let i = 3; i < engine.playerUnits.length; i++) {
            engine.playerUnits[i].lane = 1;
            engine.playerUnits[i].aliveSec = 0.1;
          }
          const lenBeforeT3Cap = engine.playerUnits.length;
          engine.tryMergePlayerUnits();
          check(
            engine.playerUnits.length === lenBeforeT3Cap && frontGuard.mergeTier === 2,
            `T3 units must not merge beyond mergeTier 2`
          );

          // Verify drawUnits() renders T2/T3 units + stamps + batched HP bars without throwing
          engine.drawUnits(createMockContext2D());
        } finally {
          engine.destroy();
        }
      });

      // =======================================================================
      // Probe R46: Pass 4 Track A/B — 4-SFX Boot Timeout, Static Monarch Outline,
      //            Pure-Fill FactionManaBadge Sizes, Wave N/100 & 1_000 Compact
      // =======================================================================
      await runProbe('Probe R46: Pass 4 Fast 4-SFX Boot, Monarch Static Outline, Pure-Fill Badges & Wave N/100', async () => {
        // 1. preloadAudioForBoot 1200ms timeout guard, stalled fetch suppression, & pre-gesture idle preload
        {
          const prevFetch = globalThis.fetch;
          const prevAudioCtx = globalThis.window.AudioContext;
          const prevOfflineCtx = globalThis.window.OfflineAudioContext;
          const prevSoundCtx = soundEngine.ctx;
          const prevBootPromise = soundEngine.bootPreloadPromise;
          const prevIdlePromise = soundEngine.idlePreloadPromise;
          const prevIdleGen = soundEngine.idlePreloadGeneration;
          const prevRawMap = new Map(soundEngine.rawAudioBuffers);
          const prevSfxMap = new Map(soundEngine.sfxBuffers);
          const prevMusicMap = new Map(soundEngine.musicBuffers);
          const prevSetTimeout = globalThis.window.setTimeout;

          let liveCtxCount = 0;
          globalThis.window.AudioContext = class {
            constructor() {
              liveCtxCount++;
            }
          };
          globalThis.window.OfflineAudioContext = undefined;
          globalThis.window.setTimeout = prevSetTimeout;

          const releaseStalled = [];
          globalThis.fetch = () =>
            new Promise((resolve) => {
              releaseStalled.push(() =>
                resolve({
                  ok: true,
                  headers: new Map([['content-type', 'audio/wav']]),
                  arrayBuffer: async () => new ArrayBuffer(16),
                })
              );
            });

          try {
            soundEngine.ctx = null;
            soundEngine.bootPreloadPromise = null;
            soundEngine.idlePreloadPromise = null;
            soundEngine.rawAudioBuffers.clear();
            soundEngine.sfxBuffers.clear();
            soundEngine.musicBuffers.clear();

            const progEvents = [];
            const t0 = performance.now();
            await soundEngine.preloadAudioForBoot((r) => progEvents.push(r));
            const elapsedMs = performance.now() - t0;

            check(
              elapsedMs >= 1100 && elapsedMs < 1800,
              `Stalled preloadAudioForBoot must settle via ~1200ms timeout, took ${elapsedMs.toFixed(1)}ms`
            );
            check(
              progEvents.filter((v) => v === 1).length === 1 && liveCtxCount === 0,
              `Stalled preloadAudioForBoot must fire onProgress(1) once with 0 pre-gesture AudioContext (events=${JSON.stringify(progEvents)}, liveCtx=${liveCtxCount})`
            );

            // Releasing late fetches after bootSettled must NOT emit late progress callbacks
            const countAtSettle = progEvents.length;
            for (const rel of releaseStalled) rel();
            await new Promise((r) => setTimeout(r, 20));
            check(
              progEvents.length === countAtSettle,
              `Late stalled fetches must not emit progress after bootSettled (${countAtSettle} -> ${progEvents.length})`
            );

            // Pre-gesture startPostBootIdlePreload fetches into rawAudioBuffers with 0 AudioContext creation
            let idleFetchCount = 0;
            globalThis.fetch = async () => {
              idleFetchCount++;
              return {
                ok: true,
                headers: new Map([['content-type', 'audio/wav']]),
                arrayBuffer: async () => new ArrayBuffer(24),
              };
            };
            soundEngine.rawAudioBuffers.clear();
            soundEngine.sfxBuffers.clear();
            soundEngine.musicBuffers.clear();
            await soundEngine.startPostBootIdlePreload();
            check(
              liveCtxCount === 0 &&
                idleFetchCount === 52 &&
                soundEngine.rawAudioBuffers.has('sfx:hit') &&
                soundEngine.rawAudioBuffers.has('music:castle'),
              `startPostBootIdlePreload() must buffer remaining SFX & castle music pre-gesture with 0 AudioContext (liveCtx=${liveCtxCount}, fetches=${idleFetchCount}, raw=${soundEngine.rawAudioBuffers.size})`
            );
          } finally {
            soundEngine.idlePreloadGeneration = prevIdleGen + 1;
            soundEngine.ctx = prevSoundCtx;
            soundEngine.bootPreloadPromise = prevBootPromise;
            soundEngine.idlePreloadPromise = prevIdlePromise;
            soundEngine.rawAudioBuffers.clear();
            for (const [k, v] of prevRawMap.entries()) soundEngine.rawAudioBuffers.set(k, v);
            soundEngine.sfxBuffers.clear();
            for (const [k, v] of prevSfxMap.entries()) soundEngine.sfxBuffers.set(k, v);
            soundEngine.musicBuffers.clear();
            for (const [k, v] of prevMusicMap.entries()) soundEngine.musicBuffers.set(k, v);
            globalThis.fetch = prevFetch;
            globalThis.window.AudioContext = prevAudioCtx;
            globalThis.window.OfflineAudioContext = prevOfflineCtx;
            globalThis.window.setTimeout = prevSetTimeout;
          }
        }

        // 2. getOutlinedStaticSprite caching, null safety & canvas state hygiene
        {
          const savedDoc = globalThis.document;
          try {
            delete globalThis.document;
            const noDocAnim = await vite.ssrLoadModule('/src/game/animator.ts?r46_nodoc');
            check(
              noDocAnim.getOutlinedStaticSprite({ complete: true, width: 256, height: 256 }, 'king_crossbow_ready') === null,
              'getOutlinedStaticSprite must return null safely when document is undefined'
            );
          } finally {
            globalThis.document = savedDoc;
          }

          const createdContexts = [];
          const origCreateEl = globalThis.document.createElement;
          globalThis.document.createElement = (tag) => {
            if (tag === 'canvas') {
              const c = createMockCanvas(256, 256);
              createdContexts.push(c.getContext('2d'));
              return c;
            }
            return origCreateEl(tag);
          };
          try {
            const fakeReady = { complete: true, width: 256, height: 256, src: 'king_crossbow_ready.webp' };
            check(
              getOutlinedStaticSprite({ complete: false, width: 256, height: 256 }, 'incomplete_test') === null,
              'getOutlinedStaticSprite must return null for incomplete images'
            );
            const entry1 = getOutlinedStaticSprite(fakeReady, 'r46_king_crossbow_ready', '#ffd54f');
            const ctxCountAfterFirst = createdContexts.length;
            const entry2 = getOutlinedStaticSprite(fakeReady, 'r46_king_crossbow_ready', '#ffd54f');
            check(
              Boolean(entry1) &&
                entry1 === entry2 &&
                createdContexts.length === ctxCountAfterFirst &&
                entry1.srcW === 256 &&
                entry1.srcH === 256 &&
                entry1.pad > 0,
              'getOutlinedStaticSprite must bake once and return cached OutlinedSheetEntry on repeated calls'
            );
            for (const c2d of createdContexts) {
              check(
                c2d.globalCompositeOperation === 'source-over' && c2d.globalAlpha === 1,
                `getOutlinedStaticSprite leaked canvas state: comp=${c2d.globalCompositeOperation}, alpha=${c2d.globalAlpha}`
              );
            }
          } finally {
            globalThis.document.createElement = origCreateEl;
          }
        }

        // 3. FactionManaBadge Pure Faction Fill across 64px, 28px, 23px + Wave N/100 copy
        for (const sz of [64, 28, 23]) {
          for (const fid of ALL_FACTION_IDS) {
            const html = renderToStaticMarkup(
              React.createElement(FactionManaBadge, { faction: fid, cost: 5, size: sz })
            );
            check(
              html.includes(`width="${sz}"`) &&
                html.includes(`height="${sz}"`) &&
                html.includes('dy="0.35em"') &&
                !html.includes('#3898ff') &&
                !html.includes('#1b5ec7'),
              `FactionManaBadge ${fid} @ ${sz}px failed Pure Faction Fill check`
            );
          }
        }
        const expHudSrc46 = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
        check(
          expHudSrc46.includes('Wave {hud.waveNumber}/100') &&
            !/["'`]W(?:\{hud\.|\$\{)/.test(expHudSrc46) &&
            formatCompactNumber(1000) === '1.0k' &&
            formatCompactNumber(1163) === '1.1k' &&
            formatCompactNumber(999) === '999',
          'ExpeditionHUD must display Wave N/100 without W{n} and formatCompactNumber must start at 1_000'
        );
      });

      // =======================================================================
      // Probe R47: Pass 4 Track C — Immediate Wave-Clear Auto-Banking & Zero Double-Credit
      // =======================================================================
      await runProbe('Probe R47: Pass 4 Immediate Wave-Clear Auto-Banking & Zero Double-Credit', async () => {
        // 1. Standard wave clear -> checkpoint credits unbankedDelta immediately; Pause -> Back to Castle leaves 0 stranded loot
        {
          const sv = createDefaultSave();
          const startRes = { ...sv.resources };
          let bankedRes = { ...startRes };
          const checkpointEvents = [];
          const runResults = [];
          const eng = new ExpeditionEngine(
            createMockCanvas(1280, 900),
            'elven_greatwood',
            1,
            sv,
            {
              onHudUpdate: () => {},
              onWaveCheckpoint: (cp, cleared, isBoss, unbankedDelta, pity) => {
                const d = unbankedDelta ?? { coins: 0, wood: 0, stone: 0, gems: 0 };
                bankedRes = {
                  coins: bankedRes.coins + d.coins,
                  wood: bankedRes.wood + d.wood,
                  stone: bankedRes.stone + d.stone,
                  gems: bankedRes.gems + d.gems,
                };
                checkpointEvents.push({ cp, cleared, isBoss, unbankedDelta: d, pity });
              },
              onRunComplete: (res) => {
                const d = res.unbankedDelta !== undefined ? res.unbankedDelta : res.harvested;
                bankedRes = {
                  coins: bankedRes.coins + d.coins,
                  wood: bankedRes.wood + d.wood,
                  stone: bankedRes.stone + d.stone,
                  gems: bankedRes.gems + d.gems,
                };
                runResults.push(res);
              },
            }
          );
          try {
            // Clear Wave 1
            eng.pendingSpawns = [];
            eng.units = [];
            eng.onWaveCleared(false);
            check(checkpointEvents.length === 1, `Expected 1 checkpoint after W1 clear, got ${checkpointEvents.length}`);
            const cp1 = checkpointEvents[0];
            check(
              JSON.stringify(cp1.unbankedDelta) === JSON.stringify(eng.harvested) &&
                JSON.stringify(cp1.cp.bankedHarvested) === JSON.stringify(eng.harvested),
              `W1 checkpoint unbankedDelta & bankedHarvested must equal harvested (${JSON.stringify(eng.harvested)})`
            );
            check(
              bankedRes.coins === startRes.coins + eng.harvested.coins &&
                bankedRes.wood === startRes.wood + eng.harvested.wood &&
                bankedRes.stone === startRes.stone + eng.harvested.stone,
              'Wave 1 loot must be immediately banked into Treasury at checkpoint'
            );

            // Transition to perk_draft with Overflow Grant picked -> immediately banked via onWaveCheckpoint!
            for (const p of ALL_PERK_DEFS) eng.ownedPerks.set(p.id, p.maxLevel);
            eng.rollPerkChoices(false, false);
            eng.phase = 'perk_draft';
            const grantId = eng.perkChoices[0].perk.id;
            const beforeGrantHarvest = { ...eng.harvested };
            eng.pickPerk(grantId);
            check(checkpointEvents.length === 2, `Overflow Grant pickPerk() must invoke onWaveCheckpoint (count=${checkpointEvents.length})`);
            const grantDelta = checkpointEvents[1].unbankedDelta;
            check(
              grantDelta.coins === eng.harvested.coins - beforeGrantHarvest.coins &&
                grantDelta.wood === eng.harvested.wood - beforeGrantHarvest.wood &&
                grantDelta.stone === eng.harvested.stone - beforeGrantHarvest.stone &&
                grantDelta.gems === eng.harvested.gems - beforeGrantHarvest.gems,
              'Overflow Grant pickPerk() must emit exact grant unbankedDelta into Treasury'
            );

            // Simulate Pause -> "Back to Castle" (destroy without finishRun) -> 0 stranded loot
            const totalGain = {
              coins: bankedRes.coins - startRes.coins,
              wood: bankedRes.wood - startRes.wood,
              stone: bankedRes.stone - startRes.stone,
              gems: bankedRes.gems - startRes.gems,
            };
            check(
              JSON.stringify(totalGain) === JSON.stringify(eng.harvested) &&
                runResults.length === 0,
              `After Pause->Back to Castle, total banked gain (${JSON.stringify(totalGain)}) must equal eng.harvested (${JSON.stringify(eng.harvested)}) with 0 stranded loot`
            );
          } finally {
            eng.destroy();
          }
        }

        // 2. Defeat & Boss War Chest Cash Out -> zero double-crediting (only unbanked mid-wave plunder credited)
        {
          const sv = createDefaultSave();
          let banked = { coins: 0, wood: 0, stone: 0, gems: 0 };
          let lastResult = null;
          const eng = new ExpeditionEngine(
            createMockCanvas(1280, 900),
            'elven_greatwood',
            10,
            sv,
            {
              onHudUpdate: () => {},
              onWaveCheckpoint: (_cp, _cl, _b, delta) => {
                if (delta) {
                  banked.coins += delta.coins;
                  banked.wood += delta.wood;
                  banked.stone += delta.stone;
                  banked.gems += delta.gems;
                }
              },
              onRunComplete: (res) => {
                lastResult = res;
                const credit = res.unbankedDelta !== undefined ? res.unbankedDelta : res.harvested;
                banked.coins += credit.coins;
                banked.wood += credit.wood;
                banked.stone += credit.stone;
                banked.gems += credit.gems;
              },
            }
          );
          try {
            if (eng.phase === 'perk_draft') eng.pickPerk(eng.perkChoices[0].perk.id);
            eng.pendingSpawns = [];
            eng.units = [];
            eng.onWaveCleared(false);
            eng.waveClearTransitionTimer = 0;
            eng.rollPerkChoices(false, true);
            eng.phase = 'perk_draft';
            const bankedAtBossClear = { ...banked };
            // Cash out right after Boss chest -> unbankedDelta must be {0,0,0,0}
            eng.cashOutAndReturn();
            check(
              lastResult !== null &&
                lastResult.unbankedDelta.coins === 0 &&
                lastResult.unbankedDelta.wood === 0 &&
                lastResult.unbankedDelta.stone === 0 &&
                lastResult.unbankedDelta.gems === 0 &&
                JSON.stringify(banked) === JSON.stringify(bankedAtBossClear) &&
                JSON.stringify(banked) === JSON.stringify(lastResult.harvested),
              `Boss Cash Out must not double-credit already banked loot (banked=${JSON.stringify(banked)}, unbanked=${JSON.stringify(lastResult?.unbankedDelta)})`
            );
          } finally {
            eng.destroy();
          }

          // Defeat after mid-wave cache plunder credits ONLY mid-wave delta
          const svDef = createDefaultSave();
          let bankedDef = { coins: 0, wood: 0, stone: 0, gems: 0 };
          let defResult = null;
          const engDef = new ExpeditionEngine(
            createMockCanvas(1280, 900),
            'elven_greatwood',
            1,
            svDef,
            {
              onHudUpdate: () => {},
              onWaveCheckpoint: (_cp, _cl, _b, delta) => {
                if (delta) {
                  bankedDef.coins += delta.coins;
                  bankedDef.wood += delta.wood;
                  bankedDef.stone += delta.stone;
                  bankedDef.gems += delta.gems;
                }
              },
              onRunComplete: (res) => {
                defResult = res;
                const credit = res.unbankedDelta !== undefined ? res.unbankedDelta : res.harvested;
                bankedDef.coins += credit.coins;
                bankedDef.wood += credit.wood;
                bankedDef.stone += credit.stone;
                bankedDef.gems += credit.gems;
              },
            }
          );
          try {
            engDef.pendingSpawns = [];
            engDef.units = [];
            engDef.onWaveCleared(false);
            engDef.rollPerkChoices(false, false);
            engDef.phase = 'perk_draft';
            engDef.pickPerk(engDef.perkChoices[0].perk.id);
            // Mid-wave plunder on Wave 2 before Keep falls
            engDef.harvested.coins += 20;
            engDef.harvested.gems += 1;
            engDef.keepHp = 0;
            engDef.updateSimulation(0.05);
            check(
              defResult !== null &&
                defResult.unbankedDelta.coins === 20 &&
                defResult.unbankedDelta.gems === 1 &&
                JSON.stringify(bankedDef) === JSON.stringify(defResult.harvested),
              `Defeat must credit only remaining mid-wave unbankedDelta (20c, 1g), got unbanked=${JSON.stringify(defResult?.unbankedDelta)}`
            );
          } finally {
            engDef.destroy();
          }

          // Wave 100 Victory credits W100 rewards via finishRun cleanly once
          const sv100 = createDefaultSave();
          let banked100 = { coins: 0, wood: 0, stone: 0, gems: 0 };
          let cpCount100 = 0;
          let res100 = null;
          const eng100 = new ExpeditionEngine(
            createMockCanvas(1280, 900),
            'elven_greatwood',
            100,
            sv100,
            {
              onHudUpdate: () => {},
              onWaveCheckpoint: () => { cpCount100++; },
              onRunComplete: (res) => {
                res100 = res;
                const credit = res.unbankedDelta !== undefined ? res.unbankedDelta : res.harvested;
                banked100.coins += credit.coins;
                banked100.wood += credit.wood;
                banked100.stone += credit.stone;
                banked100.gems += credit.gems;
              },
            },
            {
              expeditionId: 'elven_greatwood',
              waveNumber: 100,
              startWave: 90,
              keepHp: 1150,
              keepMaxHp: 1150,
              ownedPerks: {},
              harvested: { coins: 0, wood: 0, stone: 0, gems: 0 },
              bankedHarvested: { coins: 0, wood: 0, stone: 0, gems: 0 },
              runScore: 0,
              enemiesKilled: 0,
            }
          );
          try {
            eng100.pendingSpawns = [];
            eng100.units = [];
            eng100.onWaveCleared(false);
            check(
              res100?.victory === true &&
                eng100.waveNumber === 100 &&
                cpCount100 === 0 &&
                JSON.stringify(res100.unbankedDelta) === JSON.stringify(res100.harvested) &&
                JSON.stringify(banked100) === JSON.stringify(res100.harvested),
              `Wave 100 victory must credit W100 loot cleanly once (victory=${res100?.victory}, wave=${eng100.waveNumber}, cp=${cpCount100}, unbanked=${JSON.stringify(res100?.unbankedDelta)}, harvested=${JSON.stringify(res100?.harvested)})`
            );
          } finally {
            eng100.destroy();
          }
        }

        // 3. Legacy checkpoint migration (absent bankedHarvested -> undefined in save, defaults to 0 on resume)
        {
          const legacyRaw = JSON.stringify({
            version: 1,
            activeRun: {
              expeditionId: 'elven_greatwood',
              waveNumber: 4,
              startWave: 1,
              keepHp: 800,
              keepMaxHp: 1150,
              ownedPerks: { vanguard_steel: 2 },
              harvested: { coins: 55, wood: 22, stone: 18, gems: 1 },
              runScore: 300,
              enemiesKilled: 24,
            },
          });
          const migrated = parseAndMigrateSave(legacyRaw);
          check(
            migrated.activeRun !== null && migrated.activeRun.bankedHarvested === undefined,
            `Legacy checkpoint without bankedHarvested must migrate with bankedHarvested === undefined`
          );
          const engResumed = createHeadlessEngine(ExpeditionEngine, migrated, 'elven_greatwood', 4);
          // Also instantiate directly with resumeCheckpoint
          let resumeResult = null;
          const engRes = new ExpeditionEngine(
            createMockCanvas(1280, 900),
            'elven_greatwood',
            4,
            migrated,
            {
              onHudUpdate: () => {},
              onWaveCheckpoint: () => {},
              onRunComplete: (res) => { resumeResult = res; },
            },
            migrated.activeRun
          );
          try {
            engRes.keepHp = 0;
            engRes.updateSimulation(0.05);
            check(
              resumeResult !== null &&
                resumeResult.unbankedDelta.coins === 55 &&
                resumeResult.unbankedDelta.wood === 22 &&
                resumeResult.unbankedDelta.stone === 18 &&
                resumeResult.unbankedDelta.gems === 1,
              `Resumed legacy checkpoint without bankedHarvested must default bankedHarvested to 0 so unbankedDelta preserves 55c/22w/18s/1g, got ${JSON.stringify(resumeResult?.unbankedDelta)}`
            );
          } finally {
            engRes.destroy();
            engResumed.engine.destroy();
          }
        }
      });

      // =======================================================================
      // Probe R48: Pass 4 Track D — Steepened Lv.4-5 Costs & Royal Trader 1x/5x
      // =======================================================================
      await runProbe('Probe R48: Pass 4 Steepened Lv.4-5 Costs & Royal Trader 1x/5x', async () => {
        // 1. Lv.1->2 and Lv.2->3 preserved; Lv.3->4 and Lv.4->5 steepened across all 6 buildings
        const expectedBuildingCosts = {
          keep: [
            { coins: 35, wood: 30, stone: 20, gems: 0 },
            { coins: 70, wood: 65, stone: 50, gems: 1 },
            { coins: 190, wood: 185, stone: 150, gems: 3 },
            { coins: 500, wood: 460, stone: 390, gems: 12 },
          ],
          forge: [
            { coins: 40, wood: 25, stone: 25, gems: 0 },
            { coins: 85, wood: 55, stone: 60, gems: 1 },
            { coins: 230, wood: 150, stone: 175, gems: 5 },
            { coins: 560, wood: 375, stone: 425, gems: 15 },
          ],
          masons: [
            { coins: 30, wood: 35, stone: 25, gems: 0 },
            { coins: 65, wood: 75, stone: 70, gems: 1 },
            { coins: 185, wood: 200, stone: 190, gems: 3 },
            { coins: 460, wood: 490, stone: 460, gems: 12 },
          ],
          warCollege: [
            { coins: 35, wood: 30, stone: 20, gems: 0 },
            { coins: 75, wood: 60, stone: 50, gems: 1 },
            { coins: 210, wood: 170, stone: 145, gems: 5 },
            { coins: 525, wood: 415, stone: 360, gems: 13 },
          ],
          treasury: [
            { coins: 40, wood: 25, stone: 25, gems: 0 },
            { coins: 80, wood: 55, stone: 55, gems: 1 },
            { coins: 225, wood: 160, stone: 150, gems: 5 },
            { coins: 550, wood: 390, stone: 375, gems: 15 },
          ],
          spire: [
            { coins: 40, wood: 20, stone: 25, gems: 1 },
            { coins: 85, wood: 45, stone: 55, gems: 2 },
            { coins: 230, wood: 130, stone: 150, gems: 6 },
            { coins: 575, wood: 325, stone: 360, gems: 18 },
          ],
        };
        for (const [bid, expCosts] of Object.entries(expectedBuildingCosts)) {
          check(
            JSON.stringify(CASTLE_BUILDINGS[bid].upgradeCosts) === JSON.stringify(expCosts),
            `CASTLE_BUILDINGS.${bid}.upgradeCosts mismatch: got ${JSON.stringify(CASTLE_BUILDINGS[bid].upgradeCosts)}`
          );
        }

        // 2. ROYAL_TRADER_OFFERS definitions, Keep Lv.2 unlock guard, and 1x/5x execution math
        const expectedOffers = [
          ['wood_to_stone', 'wood', 10, 'stone', 7],
          ['stone_to_wood', 'stone', 10, 'wood', 7],
          ['wood_to_coins', 'wood', 10, 'coins', 15],
          ['stone_to_coins', 'stone', 10, 'coins', 18],
          ['coins_to_gem', 'coins', 150, 'gems', 1],
        ];
        check(ROYAL_TRADER_OFFERS.length === 5, `Expected 5 ROYAL_TRADER_OFFERS, got ${ROYAL_TRADER_OFFERS.length}`);
        for (let i = 0; i < expectedOffers.length; i++) {
          const [id, cKey, cAmt, gKey, gAmt] = expectedOffers[i];
          const offer = ROYAL_TRADER_OFFERS[i];
          check(
            offer.id === id &&
              offer.costKey === cKey &&
              offer.costAmount === cAmt &&
              offer.gainKey === gKey &&
              offer.gainAmount === gAmt,
            `ROYAL_TRADER_OFFERS[${i}] mismatch: ${JSON.stringify(offer)}`
          );
        }

        const applyTraderOffer = (saveObj, offerId, mult) => {
          if (!isBuildingUnlocked('treasury', saveObj)) return null;
          if (mult !== 1 && mult !== 5) return null;
          const offer = ROYAL_TRADER_OFFERS.find((o) => o.id === offerId);
          if (!offer || saveObj.resources[offer.costKey] < offer.costAmount * mult) return null;
          return {
            ...saveObj,
            resources: {
              ...saveObj.resources,
              [offer.costKey]: saveObj.resources[offer.costKey] - offer.costAmount * mult,
              [offer.gainKey]: saveObj.resources[offer.gainKey] + offer.gainAmount * mult,
            },
          };
        };

        const lockedSave = createDefaultSave();
        lockedSave.resources = { coins: 1000, wood: 100, stone: 100, gems: 0 };
        check(
          applyTraderOffer(lockedSave, 'wood_to_stone', 1) === null,
          'Royal Trader must be blocked at Keep Lv.1 (Treasury locked)'
        );

        let traderSave = { ...lockedSave, castleLevels: { ...lockedSave.castleLevels, keep: 2 } };
        check(isBuildingUnlocked('treasury', traderSave) === true, 'Treasury must unlock at Keep Lv.2');
        traderSave = applyTraderOffer(traderSave, 'wood_to_stone', 5);
        check(
          traderSave !== null &&
            traderSave.resources.wood === 50 &&
            traderSave.resources.stone === 135,
          `5x wood_to_stone failed: ${JSON.stringify(traderSave?.resources)}`
        );
        traderSave = applyTraderOffer(traderSave, 'coins_to_gem', 5);
        check(
          traderSave !== null &&
            traderSave.resources.coins === 250 &&
            traderSave.resources.gems === 5,
          `5x coins_to_gem failed: ${JSON.stringify(traderSave?.resources)}`
        );
        check(
          applyTraderOffer(traderSave, 'coins_to_gem', 5) === null,
          'Royal Trader must reject 5x coins_to_gem when coins < 750'
        );
      });

      // =======================================================================
      // Probe R49: Pass 5 Zero-Stat Mastery Halls Lv.1-5 Runtime Effects
      // =======================================================================
      await runProbe('Probe R49: Zero-Stat Mastery Halls Lv.1-5 (Discount, Passives, Prestige Unlock & Emblem)', async () => {
        check(
          ALL_FACTION_IDS.every((fid) => FACTION_MASTERY_DEFS[fid]?.maxLevel === 5),
          'All 5 Faction Mastery Halls must have maxLevel 5'
        );

        // 1. ZERO passive HP/DMG stat buffs across Hall Lv.1-5
        for (const lv of [1, 2, 3, 4, 5]) {
          const sv = createDefaultSave();
          sv.factionMasteryLevels.crownward = lv;
          sv.equippedDeck = ['guard', 'royal_cleric', 'arrow_rain', 'human_shrine', 'squire_trio'];
          const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
          try {
            engine.pendingSpawns = [];
            engine.units = [];
            engine.buildings = [];
            const gStats = getCardStatsAtLevel('guard', 1);
            const cStats = getCardStatsAtLevel('royal_cleric', 1);
            const sStats = getCardStatsAtLevel('human_shrine', 1);
            engine.spawnPlayerCardUnits('guard', 0, 210, 760, { ...gStats, spawnCount: 1 }, true);
            engine.spawnPlayerCardUnits('royal_cleric', 0, 210, 820, { ...cStats, spawnCount: 1 }, true);
            engine.spawnPlayerBuilding('human_shrine', 0, 210, 860, sStats);
            const guardU = engine.units.find((u) => u.cardId === 'guard');
            const clericU = engine.units.find((u) => u.cardId === 'royal_cleric');
            const shrineB = engine.buildings[0];
            check(
              guardU.maxHp === gStats.hp &&
                guardU.damage === gStats.damage &&
                clericU.maxHp === cStats.hp &&
                clericU.damage === cStats.damage &&
                shrineB.maxHp === sStats.hp,
              `Zero-stat Mastery Lv.${lv} must apply 1.0x base stats: guard=${guardU.maxHp}/${guardU.damage}, cleric=${clericU.maxHp}/${clericU.damage}, shrineHp=${shrineB.maxHp}`
            );

            // Spell damage also stays 1.0x across Hall Lv.1-5
            engine.spawnEnemyUnit(0, 'orc');
            const foe = engine.units.find((u) => u.team === 'enemy');
            foe.x = 210; foe.y = 600; foe.maxHp = 2000; foe.hp = 2000; foe.armorPct = 0;
            engine.rebuildUnitCaches();
            engine.castSpellCard('arrow_rain', 210, 600, getCardStatsAtLevel('arrow_rain', 1));
            const expSpellDmg = getCardStatsAtLevel('arrow_rain', 1).damage;
            check(
              2000 - foe.hp === expSpellDmg,
              `Zero-stat Mastery Lv.${lv} spell damage expected ${expSpellDmg} (1.0x), got ${2000 - foe.hp}`
            );
          } finally {
            engine.destroy();
          }
        }

        // 1b. Lv.2 -15% Coin discount via getCardUpgradeCostWithDiscount (Gems untouched, null at Lv.5)
        for (const [fid, cid] of [
          ['crownward', 'guard'],
          ['sylvan', 'elf_archer'],
          ['solar', 'spartan_hoplites'],
          ['orcs', 'orc_brute'],
          ['pyre', 'wiz_pyro'],
        ]) {
          const sv1 = createDefaultSave();
          const sv2 = createDefaultSave();
          sv2.factionMasteryLevels[fid] = 2;
          for (const lv of [1, 2, 3, 4]) {
            const base = CARD_DEFS[cid].upgradeCosts[lv - 1];
            const c1 = getCardUpgradeCostWithDiscount(cid, lv, sv1);
            const c2 = getCardUpgradeCostWithDiscount(cid, lv, sv2);
            check(
              c1 && c1.coins === base.coins && c1.gems === base.gems &&
                c2 && c2.coins === Math.round(base.coins * 0.85) && c2.gems === base.gems,
              `Hall Lv.2 -15% Coin discount failed for ${cid} lv${lv}: c1=${JSON.stringify(c1)}, c2=${JSON.stringify(c2)}`
            );
          }
          check(
            getCardUpgradeCostWithDiscount(cid, 5, sv2) === null,
            `getCardUpgradeCostWithDiscount(${cid}, 5) must return null`
          );
        }

        // 2. Lv.3 Signature Passives (strictly gated on >= 2 faction cards in equippedDeck)
        // 2a. Humans: +15% Royal Shield capacity (Crownward (2) = 8%)
        {
          const sv1Card = createDefaultSave();
          sv1Card.factionMasteryLevels.crownward = 3;
          sv1Card.equippedDeck = ['guard', 'elf_sprites', 'elf_archer', 'elf_dancer', 'elf_stag'];
          const { engine: eng1 } = createHeadlessEngine(ExpeditionEngine, sv1Card, 'elven_greatwood', 1);
          try {
            eng1.ownedPerks.set('crownward_emblem', 1); // Crownward (2) active, but only 1 Human card in deck
            eng1.spawnPlayerCardUnits('guard', 0, 210, 760, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
            const g1 = eng1.units[eng1.units.length - 1];
            check(
              g1.maxShieldHp === Math.round(g1.maxHp * 0.08),
              `Humans Mastery Lv.3 with only 1 Human card must NOT grant +15% shield (got ${g1.maxShieldHp})`
            );
          } finally {
            eng1.destroy();
          }

          const sv2Card = createDefaultSave();
          sv2Card.factionMasteryLevels.crownward = 3;
          sv2Card.equippedDeck = ['guard', 'squire_trio', 'elf_sprites', 'elf_archer', 'elf_dancer'];
          const { engine: eng2 } = createHeadlessEngine(ExpeditionEngine, sv2Card, 'elven_greatwood', 1);
          try {
            eng2.spawnPlayerCardUnits('guard', 0, 210, 760, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
            const g2 = eng2.units[eng2.units.length - 1];
            check(
              g2.maxShieldHp === Math.round(g2.maxHp * 0.08 * 1.15),
              `Humans Mastery Lv.3 with >=2 Human cards expected ${Math.round(g2.maxHp * 0.08 * 1.15)} shield, got ${g2.maxShieldHp}`
            );
          } finally {
            eng2.destroy();
          }
        }

        // 2b. Elves: first Elf hit on unmarked enemy applies 2 Hunter's Marks -> 1st Crit on 2nd hit
        {
          const svElf = createDefaultSave();
          svElf.factionMasteryLevels.sylvan = 3;
          svElf.equippedDeck = ['elf_archer', 'elf_sprites', 'guard', 'squire_trio', 'arrow_rain'];
          const { engine: engElf } = createHeadlessEngine(ExpeditionEngine, svElf, 'elven_greatwood', 1);
          try {
            engElf.pendingSpawns = [];
            engElf.units = [];
            engElf.spawnPlayerCardUnits('elf_archer', 0, 210, 760, { ...getCardStatsAtLevel('elf_archer', 1), spawnCount: 1 }, true);
            engElf.spawnEnemyUnit(0, 'orc');
            const [archer, orc] = engElf.units;
            orc.maxHp = 2000; orc.hp = 2000; orc.armorPct = 0;
            engElf.rebuildUnitCaches();

            engElf.damageUnit(orc, 20, 0, 0, archer);
            check(
              orc.markStacks === 2 && orc.elfFirstMarkUsed === true && engElf.critsTriggeredThisRun === 0,
              `Elves Mastery Lv.3 1st hit must set markStacks=2 (got ${orc.markStacks}, crits=${engElf.critsTriggeredThisRun})`
            );
            engElf.damageUnit(orc, 20, 0, 0, archer);
            check(
              orc.markStacks === 0 && engElf.critsTriggeredThisRun === 1,
              `Elves Mastery Lv.3 2nd hit must trigger first Crit (got markStacks=${orc.markStacks}, crits=${engElf.critsTriggeredThisRun})`
            );
            // Subsequent unmarked cycle on same enemy returns to normal 1-mark pace
            engElf.damageUnit(orc, 20, 0, 0, archer);
            check(orc.markStacks === 1, `Elves Mastery Lv.3 must apply only once per enemy (expected markStacks=1, got ${orc.markStacks})`);
          } finally {
            engElf.destroy();
          }
        }

        // 2c. Spartans: Shield Wall link radius 95px -> 115px
        {
          const testSpartanRadius = (masteryLv) => {
            const svSp = createDefaultSave();
            svSp.factionMasteryLevels.solar = masteryLv;
            svSp.equippedDeck = ['spartan_hoplites', 'spartan_javelin', 'guard', 'squire_trio', 'arrow_rain'];
            const { engine: engSp } = createHeadlessEngine(ExpeditionEngine, svSp, 'elven_greatwood', 1);
            try {
              engSp.pendingSpawns = [];
              engSp.units = [];
              engSp.spawnPlayerCardUnits('spartan_hoplites', 0, 210, 760, { ...getCardStatsAtLevel('spartan_hoplites', 1), spawnCount: 2 }, true);
              const [s1, s2] = engSp.units;
              s1.x = 210; s1.y = 760;
              s2.x = 315; s2.y = 760; // 105px apart (>95, <=115)
              engSp.phalanxUpdateTimer = 0.01;
              engSp.rebuildUnitCaches();
              engSp.updateUnits(0.05);
              return s1.phalanxLinked;
            } finally {
              engSp.destroy();
            }
          };
          check(
            testSpartanRadius(1) === false && testSpartanRadius(3) === true,
            'Spartans Mastery Lv.3 must expand Shield Wall link radius from 95px to 115px (105px distance)'
          );
        }

        // 2d. Orcs: Rampage duration 4.5s -> 5.5s
        {
          const svOrc = createDefaultSave();
          svOrc.factionMasteryLevels.orcs = 3;
          svOrc.equippedDeck = ['orc_brute', 'goblin_swarm', 'guard', 'squire_trio', 'arrow_rain'];
          const { engine: engOrc } = createHeadlessEngine(ExpeditionEngine, svOrc, 'elven_greatwood', 1);
          try {
            engOrc.pendingSpawns = [];
            engOrc.units = [];
            engOrc.spawnPlayerCardUnits('orc_brute', 0, 210, 760, { ...getCardStatsAtLevel('orc_brute', 1), spawnCount: 1 }, true);
            engOrc.spawnEnemyUnit(0, 'goblin');
            const [brute, gob] = engOrc.units;
            gob.x = 220; gob.y = 760;
            engOrc.rebuildUnitCaches();
            engOrc.onUnitDefeated(gob);
            check(
              Math.abs(brute.rampageTimer - 5.5) < 1e-6,
              `Orcs Mastery Lv.3 Rampage duration expected 5.5s, got ${brute.rampageTimer}`
            );
          } finally {
            engOrc.destroy();
          }
        }

        // 2e. Wizards: spawn with 2 Ember Charges instead of 1
        {
          const svWiz = createDefaultSave();
          svWiz.factionMasteryLevels.pyre = 3;
          svWiz.equippedDeck = ['wiz_pyro', 'wiz_sparks', 'guard', 'squire_trio', 'arrow_rain'];
          const { engine: engWiz } = createHeadlessEngine(ExpeditionEngine, svWiz, 'elven_greatwood', 1);
          try {
            engWiz.spawnPlayerCardUnits('wiz_pyro', 0, 210, 760, { ...getCardStatsAtLevel('wiz_pyro', 1), spawnCount: 1 }, true);
            const pyro = engWiz.units[engWiz.units.length - 1];
            check(pyro.arcaneCharges === 2, `Wizards Mastery Lv.3 expected 2 starting Ember Charges, got ${pyro.arcaneCharges}`);
          } finally {
            engWiz.destroy();
          }
        }

        // 3. Lv.4 Prestige Card auto-unlock (parseAndMigrateSave + App.tsx wiring) & +15% Ascended roll bonus
        for (const fid of ALL_FACTION_IDS) {
          const pCard = PRESTIGE_HALL_CARDS[fid];
          check(
            Boolean(pCard && pCard === PRESTIGE_CARD_BY_FACTION[fid]),
            `PRESTIGE_HALL_CARDS.${fid} must match PRESTIGE_CARD_BY_FACTION`
          );
          const migLv3 = parseAndMigrateSave(JSON.stringify({ factionMasteryLevels: { [fid]: 3 } }));
          const migLv4 = parseAndMigrateSave(JSON.stringify({ factionMasteryLevels: { [fid]: 4 } }));
          check(
            !migLv3.unlockedCards.includes(pCard) && migLv4.unlockedCards.includes(pCard),
            `parseAndMigrateSave must keep ${pCard} locked at Hall Lv.3 and auto-unlock at Hall Lv.4`
          );
        }

        {
          const sv4 = createDefaultSave();
          sv4.factionMasteryLevels.crownward = 4;
          sv4.equippedDeck = ['guard', 'squire_trio', 'sun_knight', 'royal_cleric', 'arrow_rain'];
          const { engine: eng4 } = createHeadlessEngine(ExpeditionEngine, sv4, 'elven_greatwood', 1);
          const origRand = Math.random;
          try {
            // 10 Humans -> asc_human_holy_aura eligible (not newly crossed if pre-marked)
            eng4.ownedPerks.set('crownward_emblem', 2);
            eng4.ownedPerks.set('human_lance_impact', 8);
            eng4.prevEligibleAscendedIds = new Set(['asc_human_holy_aura']);
            // Base chance = 0.30; Lv.4 Mastery adds +0.15 => 0.45. Roll 0.40 succeeds with Lv.4!
            Math.random = () => 0.4;
            eng4.rollPerkChoices(false, false);
            check(
              eng4.perkChoices.some((c) => c.perk.id === 'asc_human_holy_aura'),
              'Mastery Lv.4 must grant +15% Ascended roll chance (0.30 -> 0.45, roll 0.40 succeeds)'
            );
          } finally {
            Math.random = origRand;
            eng4.destroy();
          }

          // Lv.5 Grand Banner: 2 cards -> no emblem; 3 cards -> +1 emblem (count 3 -> 4, tier 4)
          const sv5Two = createDefaultSave();
          sv5Two.factionMasteryLevels.crownward = 5;
          sv5Two.equippedDeck = ['guard', 'squire_trio', 'elf_sprites', 'elf_archer', 'elf_dancer'];
          const { engine: eng5Two } = createHeadlessEngine(ExpeditionEngine, sv5Two, 'elven_greatwood', 1);
          try {
            const syn = eng5Two.getActiveSynergies().find((s) => s.factionId === 'crownward');
            check(
              syn && syn.count === 2 && syn.tier === 2,
              `Mastery Lv.5 with only 2 faction cards must NOT grant +1 emblem (got ${JSON.stringify(syn)})`
            );
          } finally {
            eng5Two.destroy();
          }

          const sv5Three = createDefaultSave();
          sv5Three.factionMasteryLevels.crownward = 5;
          sv5Three.equippedDeck = ['guard', 'squire_trio', 'sun_knight', 'elf_sprites', 'elf_archer'];
          const { engine: eng5Three } = createHeadlessEngine(ExpeditionEngine, sv5Three, 'elven_greatwood', 1);
          try {
            const syn = eng5Three.getActiveSynergies().find((s) => s.factionId === 'crownward');
            check(
              syn && syn.count === 4 && syn.tier === 4,
              `Mastery Lv.5 with 3 faction cards must grant +1 permanent emblem (count 4, tier 4), got ${JSON.stringify(syn)}`
            );
          } finally {
            eng5Three.destroy();
          }
        }
      });

      // =======================================================================
      // Probe R50: Pass 4 Track F — All 12 Boss Relics (Lv.1-3), Pity & Slots
      // =======================================================================
      await runProbe('Probe R50: Pass 4 All 12 Boss Relics Runtime, Pity & Keep Lv.4 Slots', async () => {
        check(
          RELIC_DEFS.length === 12 &&
            getMaxEquippedRelics(3) === 2 &&
            getMaxEquippedRelics(4) === 3 &&
            getRelicDropChance(10) === 0.19 &&
            getRelicDropChance(100) === 0.64,
          'Relic defs, Keep Lv.4 2->3 slot cap, or drop chance formula mismatch'
        );

        // 1. Unequipped owned relic must have 0 effect
        {
          const svUnequip = createDefaultSave();
          svUnequip.ownedRelics = { relic_arcane_conduit: 3 };
          svUnequip.equippedRelics = [];
          const { engine } = createHeadlessEngine(ExpeditionEngine, svUnequip, 'elven_greatwood', 1);
          try {
            check(
              Math.abs(engine.getManaRegenRate() - 0.682) < 1e-6,
              `Unequipped relic_arcane_conduit must not boost mana regen (got ${engine.getManaRegenRate()})`
            );
          } finally {
            engine.destroy();
          }
        }

        // 2. Elven Relics: Dewdrop Vial, Oak Heartwood, Starleaf Quiver
        {
          const sv = createDefaultSave();
          sv.ownedRelics = {
            relic_dewdrop_vial: 3, // 3%/s ally regen
            relic_oak_heartwood: 2, // +20% keepMaxHp, 0.9%/s keep regen
            relic_starleaf_quiver: 2, // +18% atkSpd, +14% range
          };
          sv.equippedRelics = ['relic_dewdrop_vial', 'relic_oak_heartwood', 'relic_starleaf_quiver'];
          const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
          try {
            check(
              engine.keepMaxHp === Math.round(1150 * 1.2),
              `Oak Heartwood Lv.2 expected keepMaxHp=${Math.round(1150 * 1.2)}, got ${engine.keepMaxHp}`
            );
            engine.pendingSpawns = [];
            engine.units = [];
            engine.spawnEnemyUnit(1, 'orc');
            engine.units[0].hp = 99999; engine.units[0].stunTimer = 999;

            const arcStats = getCardStatsAtLevel('elf_archer', 1);
            engine.spawnPlayerCardUnits('elf_archer', 0, 210, 760, { ...arcStats, spawnCount: 1 }, true);
            const archer = engine.units.find((u) => u.cardId === 'elf_archer');
            check(
              archer.attackRange === Math.round(arcStats.attackRange * 1.14) &&
                Math.abs(archer.attackCooldown - arcStats.attackCooldown / 1.18) < 1e-6,
              `Starleaf Quiver Lv.2 expected range=${Math.round(arcStats.attackRange * 1.14)} & atkCd=${(arcStats.attackCooldown / 1.18).toFixed(3)}, got range=${archer.attackRange}, cd=${archer.attackCooldown}`
            );

            archer.hp = Math.round(archer.maxHp * 0.5);
            const archerHpBefore = archer.hp;
            engine.keepHp = Math.round(engine.keepMaxHp * 0.5);
            const keepHpBefore = engine.keepHp;
            engine.updateSimulation(1.0);
            check(
              Math.abs((archer.hp - archerHpBefore) - archer.maxHp * 0.03) < 0.25 &&
                Math.abs((engine.keepHp - keepHpBefore) - engine.keepMaxHp * 0.009) < 0.25,
              `Dewdrop Vial Lv.3 (+3%/s) & Oak Heartwood Lv.2 (+0.9%/s) regen mismatch`
            );
          } finally {
            engine.destroy();
          }
        }

        // 3. Spartan Relics: Sunforged Horn, Bronze Aegis, Solar Lens
        {
          const sv = createDefaultSave();
          sv.ownedRelics = {
            relic_sunforged_horn: 3, // +2.0 starting mana, +30% speed <= 5s
            relic_bronze_aegis: 3, // melee +20% armor (0.65 cap), +24% maxHp
            relic_solar_lens: 2, // +24% Spell/Skill dmg + Shatter 2.5s
          };
          sv.equippedRelics = ['relic_sunforged_horn', 'relic_bronze_aegis', 'relic_solar_lens'];
          const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
          try {
            check(
              Math.abs(engine.getStartingMana() - 5.0) < 1e-6 && Math.abs(engine.mana - 5.0) < 1e-6,
              `Sunforged Horn Lv.3 expected starting mana 5.0, got ${engine.mana}`
            );

            // Horn speed <=5s vs >5s
            const gStats = getCardStatsAtLevel('guard', 1);
            engine.spawnPlayerCardUnits('guard', 0, 210, 900, { ...gStats, spawnCount: 1 }, true);
            const guard = engine.units.find((u) => u.cardId === 'guard');
            check(
              guard.maxHp === Math.round(gStats.hp * 1.24) &&
                Math.abs(guard.armorPct - 0.2) < 1e-6,
              `Bronze Aegis Lv.3 expected guard hp=${Math.round(gStats.hp * 1.24)} & armor=0.2, got hp=${guard.maxHp}, armor=${guard.armorPct}`
            );
            // Bronze Aegis armor cap at 0.65
            engine.spawnPlayerCardUnits('guard', 0, 210, 900, { ...gStats, armorPct: 0.55, spawnCount: 1 }, true);
            const cappedGuard = engine.units[engine.units.length - 1];
            check(Math.abs(cappedGuard.armorPct - 0.65) < 1e-6, `Bronze Aegis armor must cap at 0.65, got ${cappedGuard.armorPct}`);

            const y0 = guard.y;
            engine.waveElapsed = 1.0;
            engine.moveUnitToward(guard, 210, 200, 0.2, 1);
            const distFast = y0 - guard.y;
            const y1 = guard.y;
            engine.waveElapsed = 6.0;
            engine.moveUnitToward(guard, 210, 200, 0.2, 1);
            const distNorm = y1 - guard.y;
            check(
              Math.abs(distFast / Math.max(0.001, distNorm) - 1.3) < 0.01,
              `Sunforged Horn Lv.3 expected 1.30x speed <=5s vs >5s, got ${(distFast / Math.max(0.001, distNorm)).toFixed(3)}`
            );

            // Solar Lens Spell & Skill dmg + Shatter
            engine.pendingSpawns = [];
            engine.units = [];
            engine.spawnEnemyUnit(0, 'orc');
            const foe = engine.units[0];
            foe.x = 210; foe.y = 600; foe.maxHp = 2000; foe.hp = 2000; foe.armorPct = 0;
            engine.rebuildUnitCaches();
            engine.castSpellCard('arrow_rain', 210, 600, getCardStatsAtLevel('arrow_rain', 1));
            const expSpell = Math.round(getCardStatsAtLevel('arrow_rain', 1).damage * 1.24);
            check(
              2000 - foe.hp === expSpell && foe.shatterTimer >= 2.49,
              `Solar Lens Lv.2 Spell expected ${expSpell} dmg & >=2.5s shatter, got dmg=${2000 - foe.hp}, shatter=${foe.shatterTimer}`
            );

            foe.hp = 2000; foe.shatterTimer = 0;
            engine.skill1Cd = 0;
            engine.triggerSkill1();
            // Skill hits with shatterTimer applied & +24% dmg (95 * 1.24 = 118)
            check(
              2000 - foe.hp === Math.round(95 * 1.24) && foe.shatterTimer >= 2.49,
              `Solar Lens Lv.2 Hero Skill expected ${Math.round(95 * 1.24)} dmg & shatter, got dmg=${2000 - foe.hp}, shatter=${foe.shatterTimer}`
            );
          } finally {
            engine.destroy();
          }
        }

        // 4. Orc Relics: Marsh Powderhorn, Iron War Drum, Goblin Satchel (Gems untouched!)
        {
          const sv = createDefaultSave();
          sv.ownedRelics = {
            relic_marsh_powderhorn: 3, // +38% Siege Damage
            relic_iron_war_drum: 2, // +28% Haste 3.5s on Boss or 8th KO
            relic_goblin_satchel: 2, // +22% Coins/Wood/Stone ONLY (Gems untouched)
          };
          sv.equippedRelics = ['relic_marsh_powderhorn', 'relic_iron_war_drum', 'relic_goblin_satchel'];
          const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 10);
          try {
            if (engine.phase === 'perk_draft') engine.pickPerk(engine.perkChoices[0].perk.id);
            const gStats = getCardStatsAtLevel('guard', 1);
            engine.spawnPlayerCardUnits('guard', 0, 210, 760, { ...gStats, spawnCount: 1 }, true);
            const guard = engine.units.find((u) => u.cardId === 'guard');
            check(
              Math.abs(guard.gateDmgMult - 1.38) < 1e-6,
              `Marsh Powderhorn Lv.3 expected gateDmgMult=1.38, got ${guard.gateDmgMult}`
            );

            // Ranged unit real attack -> projectile -> impact against Enemy Guard Tower & Enemy Gate (0-relic vs Lv.3 Marsh Powderhorn 1.38x)
            const measureRangedStructureLoss = (equipPowderhorn) => {
              const svR = createDefaultSave();
              if (equipPowderhorn) {
                svR.ownedRelics = { relic_marsh_powderhorn: 3 };
                svR.equippedRelics = ['relic_marsh_powderhorn'];
              }
              const { engine: engR } = createHeadlessEngine(ExpeditionEngine, svR, 'elven_greatwood', 10);
              try {
                if (engR.phase === 'perk_draft') engR.pickPerk(engR.perkChoices[0].perk.id);
                engR.ownedPerks.clear();
                engR.pendingSpawns = [];
                engR.units = [];
                engR.projectiles = [];
                const arcStats = getCardStatsAtLevel('elf_archer', 1);
                const tower = engR.enemyTowers.find((t) => t.hp > 0);
                check(Boolean(tower), 'Wave 10 must have a living Enemy Guard Tower');
                engR.spawnPlayerCardUnits('elf_archer', tower.lane, tower.x, tower.y + 140, { ...arcStats, spawnCount: 1 }, true);
                const archer = engR.units.find((u) => u.cardId === 'elf_archer');
                archer.targetUnitId = null;
                archer.targetCacheId = null;
                archer.targetKeg = false;
                archer.targetPlayerBuildingId = null;

                // 1. Ranged shot vs Enemy Guard Tower
                const towerHp0 = tower.hp;
                archer.targetTowerId = tower.id;
                archer.targetBuilding = false;
                engR.executeUnitAttack(archer);
                engR.updateProjectiles(1.0);
                const towerLoss = towerHp0 - tower.hp;

                // 2. Ranged shot vs Enemy Gate
                const gateHp0 = engR.gateHp;
                archer.targetTowerId = null;
                archer.targetBuilding = true;
                archer.y = 280;
                engR.executeUnitAttack(archer);
                engR.updateProjectiles(1.0);
                const gateLoss = gateHp0 - engR.gateHp;

                return { baseDmg: archer.damage, gateDmgMult: archer.gateDmgMult, towerLoss, gateLoss };
              } finally {
                engR.destroy();
              }
            };
            const baseStruct = measureRangedStructureLoss(false);
            const hornStruct = measureRangedStructureLoss(true);
            check(
              baseStruct.towerLoss === baseStruct.baseDmg &&
                baseStruct.gateLoss === baseStruct.baseDmg &&
                hornStruct.towerLoss === Math.round(hornStruct.baseDmg * 1.38) &&
                hornStruct.gateLoss === Math.round(hornStruct.baseDmg * 1.38) &&
                Math.abs(hornStruct.towerLoss / baseStruct.towerLoss - 1.38) < 0.02 &&
                Math.abs(hornStruct.gateLoss / baseStruct.gateLoss - 1.38) < 0.02,
              `Ranged Marsh Powderhorn Lv.3 (1.38x) vs Guard Tower & Enemy Gate mismatch: base=${JSON.stringify(baseStruct)}, powderhorn=${JSON.stringify(hornStruct)}`
            );

            // Iron War Drum: 7 normal KOs -> no haste; 8th normal KO -> drumHasteTimer = 3.5 (+28% haste)
            for (let k = 0; k < 7; k++) {
              engine.spawnEnemyUnit(0, 'goblin');
              engine.onUnitDefeated(engine.units[engine.units.length - 1]);
            }
            check((guard.drumHasteTimer ?? 0) === 0, 'Iron War Drum must wait until 8th non-boss KO');
            engine.spawnEnemyUnit(0, 'goblin');
            engine.onUnitDefeated(engine.units[engine.units.length - 1]);
            check(
              Math.abs((guard.drumHasteTimer ?? 0) - 3.5) < 1e-6,
              `Iron War Drum must grant 3.5s drumHasteTimer on 8th enemy KO, got ${guard.drumHasteTimer}`
            );

            // Goblin Satchel Lv.2 (+22% Coins/Wood/Stone, Gems untouched)
            engine.pendingSpawns = [];
            engine.units = [];
            const origRand = Math.random;
            Math.random = () => 0.99; // miss relic drop
            try {
              engine.onWaveCleared(false);
            } finally {
              Math.random = origRand;
            }
            const w10 = generateLaneWave('elven_greatwood', 10);
            const expGems = w10.waveReward.gems + (w10.bossChestReward?.gems ?? 0);
            const expCoins = Math.round(w10.waveReward.coins * 1.22) + Math.round((w10.bossChestReward?.coins ?? 0) * 1.22);
            check(
              engine.harvested.gems === expGems && engine.harvested.coins === expCoins,
              `Goblin Satchel Lv.2 must boost Coins/Wood/Stone (+22%) while leaving Gems untouched (expected coins=${expCoins}, gems=${expGems}; got coins=${engine.harvested.coins}, gems=${engine.harvested.gems})`
            );
          } finally {
            engine.destroy();
          }
        }

        // 5. Wizard Relics: Ember Hourglass, Arcane Conduit, Phoenix Feather (once-per-run + checkpoint persistence)
        {
          const sv = createDefaultSave();
          sv.ownedRelics = {
            relic_ember_hourglass: 3, // -28% maxCD, -1.2s per spell
            relic_arcane_conduit: 2, // +18% mana regen
            relic_phoenix_feather: 2, // revive 38% keepMaxHp + 2.5s stun
          };
          sv.equippedRelics = ['relic_ember_hourglass', 'relic_arcane_conduit', 'relic_phoenix_feather'];
          const checkpoints5 = [];
          let res5 = null;
          const eng = new ExpeditionEngine(
            createMockCanvas(1280, 900),
            'elven_greatwood',
            1,
            sv,
            {
              onHudUpdate: () => {},
              onWaveCheckpoint: (cp) => checkpoints5.push(cp),
              onRunComplete: (res) => { res5 = res; },
            }
          );
          try {
            check(
              Math.abs(eng.skill1MaxCd - 11.0 * 0.72) < 1e-6 &&
                Math.abs(eng.getManaRegenRate() - 0.682 * 1.18) < 1e-6,
              `Ember Hourglass Lv.3 (cd=${eng.skill1MaxCd}) & Arcane Conduit Lv.2 (regen=${eng.getManaRegenRate()}) mismatch`
            );

            eng.skill1Cd = 5.0;
            eng.castSpellCard('arrow_rain', 210, 600, getCardStatsAtLevel('arrow_rain', 1));
            check(
              Math.abs(eng.skill1Cd - 3.8) < 1e-6,
              `Ember Hourglass Lv.3 spell cast must trim 1.2s off skill1Cd (5.0 -> 3.8), got ${eng.skill1Cd}`
            );

            // Trigger Phoenix Feather Keep KO prevention
            eng.pendingSpawns = [];
            eng.units = [];
            eng.spawnEnemyUnit(0, 'orc');
            const foe = eng.units[0];
            foe.maxHp = 2000; foe.hp = 2000; foe.armorPct = 0; foe.stunTimer = 0;
            eng.keepHp = 10;
            eng.damageKeep(100);
            check(eng.keepHp === 0, 'Keep HP should drop to 0 right before updateSimulation Phoenix Feather check');
            eng.updateSimulation(0.05);
            const expReviveHp = Math.round(eng.keepMaxHp * 0.38);
            check(
              eng.phoenixFeatherUsed === true &&
                eng.keepHp === expReviveHp &&
                eng.phase === 'wave' &&
                foe.stunTimer >= 2.4 &&
                foe.hp < 2000 &&
                foe.kbVy < 0,
              `Phoenix Feather Lv.2 must revive Keep to 38% (${expReviveHp}), stun enemies 2.5s, knockback & burst (got hp=${eng.keepHp}, used=${eng.phoenixFeatherUsed}, stun=${foe.stunTimer})`
            );

            // Clear wave 1 -> checkpoint must persist phoenixFeatherUsed: true
            eng.units = [];
            eng.onWaveCleared(false);
            check(
              checkpoints5.length === 1 && checkpoints5[0].phoenixFeatherUsed === true,
              'Checkpoint after Phoenix revive must persist phoenixFeatherUsed === true'
            );

            // Resuming with phoenixFeatherUsed: true must NOT allow a 2nd revive
            const engRes = new ExpeditionEngine(
              createMockCanvas(1280, 900),
              'elven_greatwood',
              2,
              sv,
              {
                onHudUpdate: () => {},
                onWaveCheckpoint: () => {},
                onRunComplete: (r) => { res5 = r; },
              },
              checkpoints5[0]
            );
            try {
              engRes.keepHp = 0;
              engRes.updateSimulation(0.05);
              check(
                engRes.phase === 'defeat' && res5?.victory === false,
                `Resumed run with phoenixFeatherUsed=true must NOT trigger a 2nd Phoenix revive (phase=${engRes.phase})`
              );
            } finally {
              engRes.destroy();
            }
          } finally {
            eng.destroy();
          }
        }

        // 6. Boss Relic Drop Pity Counter (dry Boss -> +1, pity >= 4 -> 100% drop & reset to 0)
        {
          const svDry = createDefaultSave();
          svDry.relicPityCounter = 2;
          const dryCheckpoints = [];
          const engDry = new ExpeditionEngine(
            createMockCanvas(1280, 900),
            'elven_greatwood',
            10,
            svDry,
            {
              onHudUpdate: () => {},
              onWaveCheckpoint: (_cp, _cl, _b, _d, pity) => dryCheckpoints.push(pity),
              onRunComplete: () => {},
            }
          );
          const origRand = Math.random;
          try {
            if (engDry.phase === 'perk_draft') engDry.pickPerk(engDry.perkChoices[0].perk.id);
            Math.random = () => 0.99; // miss (0.99 > 0.19)
            engDry.pendingSpawns = [];
            engDry.units = [];
            engDry.onWaveCleared(false);
            check(
              engDry.bossChest?.relicFoundId === null &&
                engDry.relicPityCounter === 3 &&
                dryCheckpoints[0] === 3,
              `Dry Boss clear with pity=2 must increment pity to 3 (got chest=${engDry.bossChest?.relicFoundId}, pity=${engDry.relicPityCounter})`
            );
          } finally {
            Math.random = origRand;
            engDry.destroy();
          }

          // Pity >= 4 guarantees unowned world Relic drop & resets pity to 0
          const svPity4 = createDefaultSave();
          svPity4.relicPityCounter = 4;
          const foundEvents = [];
          const pityCheckpoints = [];
          let resPity = null;
          const engPity = new ExpeditionEngine(
            createMockCanvas(1280, 900),
            'spartan_sun_gorge',
            20,
            svPity4,
            {
              onHudUpdate: () => {},
              onWaveCheckpoint: (_cp, _cl, _b, _d, pity) => pityCheckpoints.push(pity),
              onRunComplete: (res) => { resPity = res; },
              onRelicFound: (id, lv, isNew, nextPity) => foundEvents.push({ id, lv, isNew, nextPity }),
            }
          );
          try {
            if (engPity.phase === 'perk_draft') engPity.pickPerk(engPity.perkChoices[0].perk.id);
            Math.random = () => 0.99; // would miss normally, but pity >= 4 guarantees drop!
            engPity.pendingSpawns = [];
            engPity.units = [];
            engPity.onWaveCleared(false);
            const spartanIds = new Set(getRelicsForWorld('spartan_sun_gorge').map((r) => r.id));
            check(
              foundEvents.length === 1 &&
                spartanIds.has(foundEvents[0].id) &&
                foundEvents[0].lv === 1 &&
                foundEvents[0].isNew === true &&
                foundEvents[0].nextPity === 0 &&
                engPity.bossChest?.relicFoundId === foundEvents[0].id &&
                engPity.relicPityCounter === 0 &&
                pityCheckpoints[0] === 0,
              `Pity >= 4 must guarantee world Boss Relic drop & reset pity to 0 (events=${JSON.stringify(foundEvents)})`
            );
            engPity.cashOutAndReturn();
            check(
              resPity?.relicsFound?.includes(foundEvents[0].id) && resPity?.relicPityCounter === 0,
              'ExpeditionResult must report discovered relicsFound and relicPityCounter=0'
            );
          } finally {
            Math.random = origRand;
            engPity.destroy();
          }
        }
      });

      // =======================================================================
      // Probe R51: Pass 4 SaveDataV1 Migration, Reset Progress & R40 Parity Check
      // =======================================================================
      await runProbe('Probe R51: Pass 4 Save Migration, Clean Reset & Default Parity Guard', async () => {
        const def = createDefaultSave();
        check(
          ALL_FACTION_IDS.every((fid) => def.factionMasteryLevels[fid] === 1) &&
            Object.keys(def.ownedRelics).length === 0 &&
            def.equippedRelics.length === 0 &&
            def.relicPityCounter === 0 &&
            ALL_RELIC_IDS.length === 12 &&
            VALID_RELIC_IDS.size === 12,
          'createDefaultSave() Pass 4 defaults mismatch'
        );

        // Migration clamping & validation
        const mig = parseAndMigrateSave(
          JSON.stringify({
            version: 1,
            castleLevels: { keep: 3 }, // maxEquippedRelics(3) === 2
            factionMasteryLevels: {
              crownward: 99,
              sylvan: 0,
              solar: 3.9,
              orcs: 'bad',
              pyre: -2,
            },
            ownedRelics: {
              relic_dewdrop_vial: 5,
              relic_oak_heartwood: 0,
              relic_starleaf_quiver: 2,
              relic_sunforged_horn: 1,
              fake_relic_id: 3,
            },
            equippedRelics: [
              'relic_dewdrop_vial',
              'relic_dewdrop_vial', // duplicate
              'relic_bronze_aegis', // unowned
              'relic_starleaf_quiver',
              'relic_sunforged_horn', // exceeds Keep Lv.3 cap of 2
            ],
            relicPityCounter: -5,
          })
        );
        check(
          mig.factionMasteryLevels.crownward === 5 &&
            mig.factionMasteryLevels.sylvan === 1 &&
            mig.factionMasteryLevels.solar === 3 &&
            mig.factionMasteryLevels.orcs === 1 &&
            mig.factionMasteryLevels.pyre === 1,
          `factionMasteryLevels migration clamping failed: ${JSON.stringify(mig.factionMasteryLevels)}`
        );
        check(
          mig.ownedRelics.relic_dewdrop_vial === 3 &&
            mig.ownedRelics.relic_oak_heartwood === 1 &&
            mig.ownedRelics.relic_starleaf_quiver === 2 &&
            !('fake_relic_id' in mig.ownedRelics),
          `ownedRelics migration validation/clamping failed: ${JSON.stringify(mig.ownedRelics)}`
        );
        check(
          JSON.stringify(mig.equippedRelics) ===
            JSON.stringify(['relic_dewdrop_vial', 'relic_starleaf_quiver']) &&
            mig.relicPityCounter === 0,
          `equippedRelics cap/dedup/ownership migration failed: ${JSON.stringify(mig.equippedRelics)}, pity=${mig.relicPityCounter}`
        );

        // Keep Lv.4 expands cap to 3
        const migKeep4 = parseAndMigrateSave(
          JSON.stringify({
            castleLevels: { keep: 4 },
            ownedRelics: {
              relic_dewdrop_vial: 1,
              relic_starleaf_quiver: 1,
              relic_sunforged_horn: 1,
            },
            equippedRelics: ['relic_dewdrop_vial', 'relic_starleaf_quiver', 'relic_sunforged_horn'],
            relicPityCounter: 4,
          })
        );
        check(
          migKeep4.equippedRelics.length === 3 && migKeep4.relicPityCounter === 4,
          `Keep Lv.4 must preserve 3 equippedRelics & pityCounter=4, got ${JSON.stringify(migKeep4.equippedRelics)}`
        );

        // App.tsx Reset Progress clean reset check (uses ...createDefaultSave() resetting mastery, relics, pity)
        const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
        check(
          appSrc.includes('...createDefaultSave()') &&
            appSrc.includes('setSelectedFactionHall(null)') &&
            appSrc.includes('discoveredAscendedIds: []'),
          'App.tsx handleResetProgress must reset Pass 4 mastery/relics/pity via ...createDefaultSave() and clear selectedFactionHall'
        );
      });

      // =======================================================================
      // Probe R52: Pass 5 — 5 Prestige Units Runtime & Sprite Validation
      // =======================================================================
      await runProbe('Probe R52: 5 Prestige Units Runtime & Sprite Validation', async () => {
        // 1. Sprite integrity, zero VP8L, zero magenta, lazy-load exclusion
        const prestigeSheetSpecs = [
          { key: 'unit_arbalest_walk', w: 768, h: 128, frames: 6 },
          { key: 'unit_arbalest_attack', w: 768, h: 192, frames: 4 },
          { key: 'elf_shadow_archer_walk', w: 768, h: 128, frames: 6 },
          { key: 'elf_shadow_archer_attack', w: 768, h: 192, frames: 4 },
          { key: 'spartan_oracle_walk', w: 768, h: 128, frames: 6 },
          { key: 'spartan_oracle_attack', w: 768, h: 192, frames: 4 },
          { key: 'orc_bombardier_walk', w: 768, h: 128, frames: 6 },
          { key: 'orc_bombardier_attack', w: 768, h: 192, frames: 4 },
          { key: 'wiz_arcanist_walk', w: 768, h: 128, frames: 6 },
          { key: 'wiz_arcanist_attack', w: 768, h: 192, frames: 4 },
        ];
        const bootKeys = new Set(getBootCriticalKeys(createDefaultSave()));
        for (const spec of prestigeSheetSpecs) {
          check(!bootKeys.has(spec.key), `Boot critical keys must exclude Prestige sheet ${spec.key}`);
          const buf = await fs.readFile(path.join(ROOT_DIR, 'public/sprites', `${spec.key}.webp`));
          check(!buf.includes(Buffer.from('VP8L')), `${spec.key}.webp must be lossy VP8/VP8X (no VP8L)`);
          const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          check(info.width === spec.w && info.height === spec.h, `${spec.key} expected ${spec.w}x${spec.h}, got ${info.width}x${info.height}`);
          const fw = Math.floor(info.width / spec.frames);
          const counts = new Array(spec.frames).fill(0);
          let magenta = 0;
          for (let y = 0; y < info.height; y++) {
            for (let x = 0; x < info.width; x++) {
              const p = (y * info.width + x) * 4;
              if (data[p + 3] > 20) counts[Math.min(spec.frames - 1, Math.floor(x / fw))]++;
              if (data[p + 3] > 10 && data[p] > 100 && data[p + 2] > 100 && data[p + 1] < Math.min(data[p], data[p + 2]) - 35) magenta++;
            }
          }
          check(counts.every((c) => c >= 50) && magenta === 0, `${spec.key} frame alpha or magenta check failed (counts=${JSON.stringify(counts)}, magenta=${magenta})`);
        }

        // 2. Archetype & attack sound routing
        check(
          getCardSummonArchetype('human_arbalest') === 'ranged' &&
            getCardSummonArchetype('elf_shadow_archer') === 'ranged' &&
            getCardSummonArchetype('spartan_oracle') === 'ranged' &&
            getCardSummonArchetype('orc_bombardier') === 'siege' &&
            getCardSummonArchetype('wiz_arcanist') === 'arcane',
          'getCardSummonArchetype mismatch for Prestige cards'
        );
        const sfxCheck = (cardId, expAttack, expDamage) => {
          const s = getUnitAttackSound({
            team: 'player',
            unitKind: 'archer',
            cardId,
            isRanged: true,
            isHealer: false,
            isSapper: false,
            isBoss: false,
            faction: CARD_DEFS[cardId].faction,
          });
          check(s.attack === expAttack && s.damage === expDamage, `getUnitAttackSound(${cardId}) expected ${expAttack}/${expDamage}, got ${JSON.stringify(s)}`);
        };
        sfxCheck('human_arbalest', 'crossbow', 'pierce');
        sfxCheck('elf_shadow_archer', 'bow', 'pierce');
        sfxCheck('spartan_oracle', 'javelin', 'arcane');
        sfxCheck('orc_bombardier', 'boulder', 'explosive');
        sfxCheck('wiz_arcanist', 'arcane', 'arcane');

        // 3. human_arbalest: piercing_bolt + knockback + mid-flight attacker death safety
        {
          const sv = createDefaultSave();
          sv.equippedDeck = ['human_arbalest', 'guard', 'squire_trio', 'arrow_rain', 'frost_nova'];
          const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
          try {
            engine.pendingSpawns = [];
            engine.units = [];
            engine.projectiles = [];
            engine.spawnPlayerCardUnits('human_arbalest', 0, 210, 760, { ...getCardStatsAtLevel('human_arbalest', 1), spawnCount: 1 }, true);
            engine.spawnEnemyUnit(0, 'orc');
            engine.spawnEnemyUnit(0, 'orc');
            const [arb, foe1, foe2] = engine.units;
            foe1.x = 210; foe1.y = 650; foe1.maxHp = 2000; foe1.hp = 2000; foe1.armorPct = 0; foe1.kbVy = 0;
            foe2.x = 210; foe2.y = 600; foe2.maxHp = 2000; foe2.hp = 2000; foe2.armorPct = 0;
            arb.targetUnitId = foe1.id;
            engine.rebuildUnitCaches();
            engine.executeUnitAttack(arb);
            check(engine.projectiles[0]?.style === 'piercing_bolt' && engine.projectiles[0]?.isPiercing === true, 'human_arbalest must fire piercing_bolt');
            arb.hp = 0;
            engine.units = [foe1, foe2];
            engine.rebuildUnitCaches();
            engine.updateProjectiles(1.5);
            check(
              2000 - foe1.hp === arb.damage &&
                foe1.kbVy < 0 &&
                2000 - foe2.hp === Math.round(arb.damage * 0.8),
              `human_arbalest piercing + KB failed: foe1Dmg=${2000 - foe1.hp}, kbVy=${foe1.kbVy}, foe2Dmg=${2000 - foe2.hp}`
            );
          } finally {
            engine.destroy();
          }
        }

        // 4. elf_shadow_archer: emerald_arrow, 25% slow (2.0s), +1/+2 Marks on primary & pierced even on mid-flight death
        {
          const sv = createDefaultSave();
          sv.cardLevels.elf_shadow_archer = 3;
          sv.equippedDeck = ['elf_shadow_archer', 'guard', 'squire_trio', 'arrow_rain', 'frost_nova'];
          const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
          try {
            engine.pendingSpawns = [];
            engine.units = [];
            engine.projectiles = [];
            engine.spawnPlayerCardUnits('elf_shadow_archer', 0, 210, 760, { ...getCardStatsAtLevel('elf_shadow_archer', 3), spawnCount: 1 }, true);
            engine.spawnEnemyUnit(0, 'orc');
            engine.spawnEnemyUnit(0, 'orc');
            const [sa, foe1, foe2] = engine.units;
            foe1.x = 210; foe1.y = 650; foe1.maxHp = 2000; foe1.hp = 2000; foe1.armorPct = 0;
            foe2.x = 210; foe2.y = 600; foe2.maxHp = 2000; foe2.hp = 2000; foe2.armorPct = 0;
            sa.targetUnitId = foe1.id;
            engine.rebuildUnitCaches();
            engine.executeUnitAttack(sa);
            check(
              engine.projectiles[0]?.style === 'emerald_arrow' &&
                engine.projectiles[0]?.bonusMarks === 1 &&
                engine.projectiles[0]?.slowFactor === 0.25,
              'elf_shadow_archer Lv.3 must fire emerald_arrow with slowFactor=0.25 & bonusMarks=1'
            );
            sa.hp = 0;
            engine.units = [foe1, foe2];
            engine.rebuildUnitCaches();
            engine.updateProjectiles(1.5);
            check(
              foe1.markStacks === 2 &&
                foe2.markStacks === 2 &&
                foe1.slowFactor >= 0.25 &&
                foe1.slowTimer >= 1.9 &&
                foe2.slowFactor >= 0.25 &&
                foe2.slowTimer >= 1.9,
              `elf_shadow_archer Lv.3 slow/mark pierce failed: m1=${foe1.markStacks}, m2=${foe2.markStacks}, s1=${foe1.slowFactor}/${foe1.slowTimer}, s2=${foe2.slowFactor}/${foe2.slowTimer}`
            );
          } finally {
            engine.destroy();
          }
        }

        // 5. spartan_oracle: 145px Shield Wall link, Shatter on sunbolt, Lv.3 +15% Haste pulse
        {
          const sv = createDefaultSave();
          sv.cardLevels.spartan_oracle = 3;
          sv.equippedDeck = ['spartan_oracle', 'spartan_hoplites', 'guard', 'squire_trio', 'arrow_rain'];
          const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
          try {
            engine.pendingSpawns = [];
            engine.units = [];
            engine.projectiles = [];
            engine.spawnPlayerCardUnits('spartan_oracle', 0, 210, 760, { ...getCardStatsAtLevel('spartan_oracle', 3), spawnCount: 1 }, true);
            engine.spawnPlayerCardUnits('guard', 0, 340, 760, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
            engine.spawnEnemyUnit(0, 'orc');
            const [oracle, guardAlly, foe] = engine.units;
            foe.x = 210; foe.y = 650; foe.maxHp = 2000; foe.hp = 2000; foe.armorPct = 0;
            engine.phalanxUpdateTimer = 0.01;
            engine.rebuildUnitCaches();
            engine.updateUnits(0.05);
            check(oracle.phalanxLinked === true, 'spartan_oracle must link Shield Wall at 130px (<= 145px)');

            oracle.targetUnitId = foe.id;
            engine.executeUnitAttack(oracle);
            check(
              engine.projectiles[0]?.style === 'sunbolt' &&
                engine.projectiles[0]?.appliesShatter === true &&
                Math.abs(guardAlly.oracleHasteTimer - 2.0) < 0.01,
              `spartan_oracle Lv.3 must fire sunbolt w/ shatter & pulse 2.0s oracleHasteTimer (got ${guardAlly.oracleHasteTimer})`
            );
            oracle.hp = 0;
            engine.units = [guardAlly, foe];
            engine.rebuildUnitCaches();
            engine.updateProjectiles(1.5);
            check(foe.shatterTimer >= 3.9, `spartan_oracle sunbolt must apply Shatter even after mid-flight death (got ${foe.shatterTimer})`);
          } finally {
            engine.destroy();
          }
        }

        // 6. orc_bombardier: boulder splash + radial KB + Lv.5 1.25x Tower/Gate damage
        {
          const sv = createDefaultSave();
          sv.cardLevels.orc_bombardier = 5;
          sv.equippedDeck = ['orc_bombardier', 'guard', 'squire_trio', 'arrow_rain', 'frost_nova'];
          const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 10);
          try {
            if (engine.phase === 'perk_draft') engine.pickPerk(engine.perkChoices[0].perk.id);
            engine.ownedPerks.clear();
            engine.pendingSpawns = [];
            engine.units = [];
            engine.projectiles = [];
            const stats5 = getCardStatsAtLevel('orc_bombardier', 5);
            engine.spawnPlayerCardUnits('orc_bombardier', 0, 210, 520, { ...stats5, spawnCount: 1 }, true);
            engine.spawnEnemyUnit(0, 'orc');
            engine.spawnEnemyUnit(0, 'orc');
            const [bomb, foe1, foe2] = engine.units;
            const tower = engine.enemyTowers[0];
            foe1.x = tower.x; foe1.y = tower.y + 40; foe1.maxHp = 2000; foe1.hp = 2000; foe1.armorPct = 0; foe1.kbVy = 0;
            foe2.x = tower.x + 60; foe2.y = tower.y + 40; foe2.maxHp = 2000; foe2.hp = 2000; foe2.armorPct = 0; foe2.kbVx = 0;
            const towerHp0 = tower.hp;
            bomb.targetUnitId = foe1.id;
            engine.rebuildUnitCaches();
            engine.executeUnitAttack(bomb);
            check(
              engine.projectiles[0]?.style === 'boulder' &&
                engine.projectiles[0]?.splashRadius === Math.round(76 * 1.25) &&
                engine.projectiles[0]?.gateDmgMult === 1.25,
              'orc_bombardier Lv.5 boulder projectile snapshot mismatch'
            );
            engine.updateProjectiles(1.5);
            const expSplashTower = Math.round(stats5.damage * 0.65 * 1.25);
            check(
              2000 - foe1.hp === stats5.damage &&
                2000 - foe2.hp === Math.round(stats5.damage * 0.65) &&
                foe2.kbVx > 0 &&
                towerHp0 - tower.hp === expSplashTower,
              `orc_bombardier splash/KB/tower failed: f1=${2000 - foe1.hp}, f2=${2000 - foe2.hp}, kbVx=${foe2.kbVx}, towerLoss=${towerHp0 - tower.hp} (exp ${expSplashTower})`
            );
          } finally {
            engine.destroy();
          }
        }

        // 7. wiz_arcanist: +20% vs burning + chain (1 Lv.1 / 2 Lv.3+) through applyMitigatedProcDamage even on mid-flight death
        {
          const sv = createDefaultSave();
          sv.cardLevels.wiz_arcanist = 5;
          sv.equippedDeck = ['wiz_arcanist', 'guard', 'squire_trio', 'arrow_rain', 'frost_nova'];
          const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
          try {
            engine.pendingSpawns = [];
            engine.units = [];
            engine.projectiles = [];
            const stats5 = getCardStatsAtLevel('wiz_arcanist', 5);
            engine.spawnPlayerCardUnits('wiz_arcanist', 0, 210, 760, { ...stats5, spawnCount: 1 }, true);
            engine.spawnEnemyUnit(0, 'orc');
            engine.spawnEnemyUnit(0, 'orc');
            engine.spawnEnemyUnit(0, 'orc');
            const [arc, pri, n1, n2] = engine.units;
            pri.x = 210; pri.y = 650; pri.maxHp = 2000; pri.hp = 2000; pri.armorPct = 0; pri.burnTimer = 2.0; pri.burnDps = 0;
            n1.x = 260; n1.y = 650; n1.maxHp = 2000; n1.hp = 2000; n1.armorPct = 0.5; n1.shieldHp = 500; n1.maxShieldHp = 500;
            n2.x = 290; n2.y = 650; n2.maxHp = 2000; n2.hp = 2000; n2.armorPct = 0; n2.shieldHp = 0;
            arc.targetUnitId = pri.id;
            engine.rebuildUnitCaches();
            engine.executeUnitAttack(arc);
            check(
              engine.projectiles[0]?.style === 'arcane_bolt' &&
                engine.projectiles[0]?.chainCount === 2 &&
                engine.projectiles[0]?.chainDmgMult === 0.61 &&
                engine.projectiles[0]?.bonusVsBurnMult === 1.2,
              'wiz_arcanist Lv.5 projectile snapshot mismatch'
            );
            arc.hp = 0;
            engine.units = [pri, n1, n2];
            engine.rebuildUnitCaches();
            engine.updateProjectiles(1.5);
            const expPri = stats5.damage * 1.2;
            const expChainRaw = Math.round(stats5.damage * 0.61);
            check(
              Math.abs((2000 - pri.hp) - expPri) < 0.01 &&
                Math.abs((500 - n1.shieldHp) - expChainRaw * 0.5) < 0.01 &&
                n1.hp === 2000 &&
                Math.abs((2000 - n2.hp) - expChainRaw) < 0.01,
              `wiz_arcanist +20% burn & mitigated 2-chain failed: priLoss=${2000 - pri.hp}/${expPri}, n1ShieldAbs=${500 - n1.shieldHp}/${expChainRaw * 0.5}, n2Loss=${2000 - n2.hp}/${expChainRaw}`
            );
          } finally {
            engine.destroy();
          }
        }
      });

      // =======================================================================
      // Probe R53: Pass 5 R2 — Charge-Only Stun, Swarms & Effective HP Telemetry
      // =======================================================================
      await runProbe('Probe R53: R2 Charge-Only Stun, Swarms & Effective HP Telemetry', async () => {
        // 1. Charge-only stunners stun ONLY on 1st connected hit (isChargeHit), never on 2nd hit or target switch
        for (const [cid, lv, expStun] of [
          ['sun_knight', 3, 0.8],
          ['elf_stag', 3, 0.7],
          ['spartan_chariot', 5, 0.9],
        ]) {
          const sv = createDefaultSave();
          sv.cardLevels[cid] = lv;
          sv.equippedDeck = [cid, 'guard', 'squire_trio', 'arrow_rain', 'frost_nova'];
          const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
          try {
            engine.pendingSpawns = [];
            engine.units = [];
            engine.spawnPlayerCardUnits(cid, 0, 210, 760, { ...getCardStatsAtLevel(cid, lv), spawnCount: 1 }, true);
            engine.spawnEnemyUnit(0, 'orc');
            engine.spawnEnemyUnit(0, 'orc');
            const [charger, foeA, foeB] = engine.units;
            foeA.maxHp = 5000; foeA.hp = 5000; foeA.stunTimer = 0;
            foeB.maxHp = 5000; foeB.hp = 5000; foeB.stunTimer = 0;
            charger.targetUnitId = foeA.id;
            engine.rebuildUnitCaches();

            check(charger.chargeReady === true && charger.stunOnHit === 0 && charger.chargeStunDur === expStun, `${cid} Lv.${lv} chargeStunDur=${charger.chargeStunDur}`);
            engine.executeUnitAttack(charger);
            check(charger.chargeReady === false && Math.abs(foeA.stunTimer - expStun) < 1e-6, `${cid} 1st hit must stun ${expStun}s & consume chargeReady (got ${foeA.stunTimer})`);

            foeA.stunTimer = 0;
            engine.executeUnitAttack(charger);
            check(foeA.stunTimer === 0, `${cid} 2nd hit on same target must apply 0 stun (got ${foeA.stunTimer})`);

            charger.targetUnitId = foeB.id;
            engine.executeUnitAttack(charger);
            check(foeB.stunTimer === 0, `${cid} target switch must NOT re-arm charge stun (got ${foeB.stunTimer})`);
          } finally {
            engine.destroy();
          }
        }

        // 1b. spartan_chariot Lv.5 natural AI Gate & Guard Tower charge impact splash + 0.9s stun (hit 1 only)
        {
          const sv = createDefaultSave();
          sv.unlockedCards.push('spartan_chariot');
          sv.cardLevels.spartan_chariot = 5;
          sv.equippedDeck = ['spartan_chariot', 'guard', 'squire_trio', 'arrow_rain', 'frost_nova'];
          const chariotStats = getCardStatsAtLevel('spartan_chariot', 5);

          // Enemy Gate natural AI combat
          {
            const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
            try {
              engine.units = [];
              engine.playerUnits.length = 0;
              engine.enemyUnits.length = 0;
              engine.unitById.clear();
              engine.pendingSpawns = [{ spawnAt: 9999, lane: 0, enemyType: 'goblin', warned: false }];
              engine.monarchAtkCd = 9999;
              engine.gateMaxHp = 5000;
              engine.gateHp = 5000;

              engine.spawnPlayerCardUnits('spartan_chariot', 0, 210, 412, chariotStats, true);
              const chariot = engine.playerUnits[0];
              chariot.y = 250;
              chariot.attackCd = 0;
              engine.spawnEnemyUnit(0, 'orc');
              const foe = engine.enemyUnits[0];
              foe.x = 210; foe.y = 225; foe.hp = 5000; foe.maxHp = 5000; foe.speed = 0; foe.damage = 0;

              for (let i = 0; i < 100 && engine.gateHp === 5000; i++) engine.updateSimulation(0.02);
              const hit1GateDmg = 5000 - engine.gateHp;
              const expHit1Gate = Math.round(chariotStats.damage * 1.8 * chariotStats.gateDmgMult);
              check(
                chariot.chargeReady === false &&
                  hit1GateDmg === expHit1Gate &&
                  foe.hp < 5000 &&
                  Math.abs(foe.stunTimer - 0.9) < 0.05,
                `spartan_chariot Lv.5 Gate charge hit 1: chargeReady=${chariot.chargeReady}, gateDmg=${hit1GateDmg} (exp ${expHit1Gate}), foeStun=${foe.stunTimer}`
              );

              foe.stunTimer = 0;
              const gateAfter1 = engine.gateHp;
              for (let i = 0; i < 120 && engine.gateHp === gateAfter1; i++) engine.updateSimulation(0.02);
              const hit2GateDmg = gateAfter1 - engine.gateHp;
              const expHit2Gate = Math.round(chariotStats.damage * chariotStats.gateDmgMult);
              check(
                hit2GateDmg === expHit2Gate && foe.stunTimer === 0,
                `spartan_chariot Lv.5 Gate hit 2: gateDmg=${hit2GateDmg} (exp ${expHit2Gate}), foeStun=${foe.stunTimer}`
              );
            } finally {
              engine.destroy();
            }
          }

          // Enemy Guard Tower natural AI combat (Wave 10)
          {
            const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 10);
            try {
              engine.ownedPerks.clear();
              engine.units = [];
              engine.playerUnits.length = 0;
              engine.enemyUnits.length = 0;
              engine.unitById.clear();
              engine.pendingSpawns = [{ spawnAt: 9999, lane: 0, enemyType: 'goblin', warned: false }];
              engine.monarchAtkCd = 9999;

              const tower = engine.enemyTowers[0];
              tower.hp = 5000; tower.maxHp = 5000; tower.damage = 0;
              engine.spawnPlayerCardUnits('spartan_chariot', tower.lane, tower.x, tower.y + 45, chariotStats, true);
              const chariot = engine.playerUnits[0];
              chariot.x = tower.x; chariot.y = tower.y + 45;
              chariot.attackCd = 0;
              engine.spawnEnemyUnit(tower.lane, 'orc');
              const foe = engine.enemyUnits[0];
              foe.x = tower.x + 20; foe.y = tower.y + 20; foe.hp = 5000; foe.maxHp = 5000; foe.speed = 0; foe.damage = 0;

              for (let i = 0; i < 100 && tower.hp === 5000; i++) engine.updateSimulation(0.02);
              const hit1TowerDmg = 5000 - tower.hp;
              const expHit1Tower = Math.round(chariotStats.damage * 1.8 * chariotStats.gateDmgMult);
              check(
                chariot.chargeReady === false &&
                  hit1TowerDmg === expHit1Tower &&
                  foe.hp < 5000 &&
                  Math.abs(foe.stunTimer - 0.9) < 0.05,
                `spartan_chariot Lv.5 Tower charge hit 1: chargeReady=${chariot.chargeReady}, towerDmg=${hit1TowerDmg} (exp ${expHit1Tower}), foeStun=${foe.stunTimer}`
              );

              foe.stunTimer = 0;
              const towerAfter1 = tower.hp;
              for (let i = 0; i < 120 && tower.hp === towerAfter1; i++) engine.updateSimulation(0.02);
              const hit2TowerDmg = towerAfter1 - tower.hp;
              const expHit2Tower = Math.round(chariotStats.damage * chariotStats.gateDmgMult);
              check(
                hit2TowerDmg === expHit2Tower && foe.stunTimer === 0,
                `spartan_chariot Lv.5 Tower hit 2: towerDmg=${hit2TowerDmg} (exp ${expHit2Tower}), foeStun=${foe.stunTimer}`
              );
            } finally {
              engine.destroy();
            }
          }
        }

        // 2. Every-slam Titans stun on 1st, 2nd, and target-switched slams
        for (const [cid, expStun] of [
          ['warlord', 0.7],
          ['elf_treant', 0.6],
          ['wiz_golem', 0.6],
          ['wiz_phoenix', 0.7],
        ]) {
          const sv = createDefaultSave();
          sv.cardLevels[cid] = 3;
          sv.equippedDeck = [cid, 'guard', 'squire_trio', 'arrow_rain', 'frost_nova'];
          const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
          try {
            engine.pendingSpawns = [];
            engine.units = [];
            engine.spawnPlayerCardUnits(cid, 0, 210, 760, { ...getCardStatsAtLevel(cid, 3), spawnCount: 1 }, true);
            engine.spawnEnemyUnit(0, 'orc');
            engine.spawnEnemyUnit(0, 'orc');
            const [titan, foeA, foeB] = engine.units;
            foeA.maxHp = 5000; foeA.hp = 5000; foeA.stunTimer = 0;
            foeB.maxHp = 5000; foeB.hp = 5000; foeB.stunTimer = 0;
            titan.targetUnitId = foeA.id;
            engine.rebuildUnitCaches();

            engine.executeUnitAttack(titan);
            check(Math.abs(foeA.stunTimer - expStun) < 1e-6, `${cid} Titan 1st slam expected ${expStun}s stun`);
            foeA.stunTimer = 0;
            engine.executeUnitAttack(titan);
            check(Math.abs(foeA.stunTimer - expStun) < 1e-6, `${cid} Titan 2nd slam expected ${expStun}s stun`);
            titan.targetUnitId = foeB.id;
            engine.executeUnitAttack(titan);
            check(Math.abs(foeB.stunTimer - expStun) < 1e-6, `${cid} Titan target-switched slam expected ${expStun}s stun`);
          } finally {
            engine.destroy();
          }
        }

        // 3. 4 2-Mana swarms (4 base / 5 Lv.3 / isSwarm eligible)
        for (const sid of ['squire_trio', 'goblin_swarm', 'elf_sprites', 'wiz_sparks']) {
          const def = CARD_DEFS[sid];
          check(
            def.manaCost === 2 &&
              def.spawnCount === 4 &&
              getCardStatsAtLevel(sid, 1).spawnCount === 4 &&
              getCardStatsAtLevel(sid, 3).spawnCount === 5,
            `Swarm ${sid} expected 2 Mana, 4 base / 5 Lv.3`
          );
        }

        // 4. CastleHUD.tsx telemetry: sapper_duo Blast DMG + Effective HP / Armor %
        const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
        check(
          castleHudSrc.includes("const isSapper = Boolean(def.isSapper);") &&
            castleHudSrc.includes("dmgLabel: isSapper ? 'Blast DMG' : isHealer ? 'Heal' : 'DMG'") &&
            castleHudSrc.includes("dpsLabel: isSapper ? 'Blast' : isHealer ? 'HPS' : 'DPS'") &&
            castleHudSrc.includes('Math.round(totalHp / (1 - armorPct))') &&
            castleHudSrc.includes('effHpPerMana') &&
            castleHudSrc.includes('shop-armor-chip') &&
            castleHudSrc.includes("label: 'Armor'") &&
            castleHudSrc.includes("label: 'Eff. HP'"),
          'CastleHUD.tsx missing sapper_duo Blast DMG or Effective HP / Armor % telemetry contracts'
        );
        const guardLv5 = getCardStatsAtLevel('guard', 5);
        const guardTotalHp = guardLv5.hp * guardLv5.spawnCount;
        const guardEffHp = Math.round(guardTotalHp / (1 - guardLv5.armorPct));
        check(
          guardLv5.armorPct === 0.25 && guardEffHp > guardTotalHp,
          `guard Lv.5 Effective HP check failed: totalHp=${guardTotalHp}, armorPct=${guardLv5.armorPct}, effHp=${guardEffHp}`
        );
      });

      // =======================================================================
      // Probe R54: Pass 5 R3 — Rebalanced (2)/(4)/(6) Synergies & 50% Cross-Faction Sharing
      // =======================================================================
      await runProbe('Probe R54: Rebalanced (2)/(4)/(6) Synergies & 50% Cross-Faction Sharing', async () => {
        // 1. Humans (crownward): (2)=8% Humans only, (4)=20%/10%, (6)=32%/16%
        for (const [emblemCnt, expHumanPct, expNonHumanPct] of [
          [0, 0.08, 0],
          [2, 0.2, 0.1],
          [4, 0.32, 0.16],
        ]) {
          const sv = createDefaultSave();
          sv.equippedDeck = ['guard', 'squire_trio', 'elf_archer', 'orc_brute', 'wiz_pyro'];
          const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
          try {
            engine.pendingSpawns = [];
            engine.units = [];
            if (emblemCnt > 0) engine.ownedPerks.set('crownward_emblem', emblemCnt);
            engine.spawnPlayerCardUnits('guard', 0, 210, 760, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
            engine.spawnPlayerCardUnits('elf_archer', 0, 210, 760, { ...getCardStatsAtLevel('elf_archer', 1), spawnCount: 1 }, true);
            const [hU, eU] = engine.units;
            check(
              hU.maxShieldHp === Math.round(hU.maxHp * expHumanPct) &&
                eU.maxShieldHp === Math.round(eU.maxHp * expNonHumanPct),
              `Humans tier (emblem=${emblemCnt}) expected shield ${expHumanPct * 100}%/${expNonHumanPct * 100}%, got ${hU.maxShieldHp}/${hU.maxHp} & ${eU.maxShieldHp}/${eU.maxHp}`
            );
          } finally {
            engine.destroy();
          }
        }

        // 2. Elves (sylvan): (2)=145% Elves only (non-Elf 0 marks/crits), (4)=210%/155%, (6)=280%/190%
        for (const [emblemCnt, expElfMult, expNonElfMult] of [
          [0, 1.45, null],
          [2, 2.1, 1.55],
          [4, 2.8, 1.9],
        ]) {
          const sv = createDefaultSave();
          sv.equippedDeck = ['elf_archer', 'elf_sprites', 'guard', 'orc_brute', 'wiz_pyro'];
          const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
          try {
            engine.pendingSpawns = [];
            engine.units = [];
            if (emblemCnt > 0) engine.ownedPerks.set('elf_emblem', emblemCnt);
            engine.spawnPlayerCardUnits('elf_archer', 0, 210, 760, { ...getCardStatsAtLevel('elf_archer', 1), spawnCount: 1 }, true);
            engine.spawnPlayerCardUnits('guard', 0, 210, 760, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
            engine.spawnEnemyUnit(0, 'orc');
            engine.spawnEnemyUnit(0, 'orc');
            const [eU, gU, foe1, foe2] = engine.units;
            foe1.maxHp = 5000; foe1.hp = 5000; foe1.armorPct = 0; foe1.markStacks = 2;
            foe2.maxHp = 5000; foe2.hp = 5000; foe2.armorPct = 0; foe2.markStacks = 2;
            engine.damageUnit(foe1, 100, 0, 0, eU);
            check(
              Math.abs((5000 - foe1.hp) - 100 * expElfMult) < 0.01,
              `Elves tier (emblem=${emblemCnt}) Elf crit expected ${100 * expElfMult}, got ${5000 - foe1.hp}`
            );
            engine.damageUnit(foe2, 100, 0, 0, gU);
            const expNonElfDmg = expNonElfMult === null ? 100 : 100 * expNonElfMult;
            check(
              Math.abs((5000 - foe2.hp) - expNonElfDmg) < 0.01 &&
                (expNonElfMult !== null || foe2.markStacks === 2),
              `Elves tier (emblem=${emblemCnt}) non-Elf hit expected ${expNonElfDmg}, got ${5000 - foe2.hp} (marks=${foe2.markStacks})`
            );
          } finally {
            engine.destroy();
          }
        }

        // 3. Spartans (solar): (2)=+10%/0% unlinked, (4)=+24%/+12%, (6)=+38%/+19%
        for (const [emblemCnt, expSpBonus, expNonSpBonus, expNonLinked] of [
          [0, 0.1, 0, false],
          [2, 0.24, 0.12, true],
          [4, 0.38, 0.19, true],
        ]) {
          const sv = createDefaultSave();
          sv.equippedDeck = ['spartan_hoplites', 'spartan_javelin', 'guard', 'elf_archer', 'wiz_pyro'];
          const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
          try {
            engine.pendingSpawns = [];
            engine.units = [];
            if (emblemCnt > 0) engine.ownedPerks.set('spartan_emblem', emblemCnt);
            engine.spawnPlayerCardUnits('spartan_hoplites', 0, 210, 760, { ...getCardStatsAtLevel('spartan_hoplites', 1), spawnCount: 1 }, true);
            engine.spawnPlayerCardUnits('guard', 0, 240, 760, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
            engine.spawnEnemyUnit(0, 'orc');
            engine.spawnEnemyUnit(0, 'orc');
            const [spU, gU, foe1, foe2] = engine.units;
            engine.phalanxUpdateTimer = 0.01;
            engine.rebuildUnitCaches();
            engine.updateUnits(0.05);
            check(
              spU.phalanxLinked === true && gU.phalanxLinked === expNonLinked,
              `Spartan link (emblem=${emblemCnt}) expected sp=true/non=${expNonLinked}, got ${spU.phalanxLinked}/${gU.phalanxLinked}`
            );
            foe1.maxHp = 5000; foe1.hp = 5000; foe1.armorPct = 0;
            foe2.maxHp = 5000; foe2.hp = 5000; foe2.armorPct = 0;
            engine.damageUnit(foe1, 100, 0, 0, spU);
            engine.damageUnit(foe2, 100, 0, 0, gU);
            check(
              Math.abs((5000 - foe1.hp) - 100 * (1 + expSpBonus)) < 0.01 &&
                Math.abs((5000 - foe2.hp) - 100 * (1 + expNonSpBonus)) < 0.01,
              `Spartan DMG (emblem=${emblemCnt}) expected ${100 * (1 + expSpBonus)}/${100 * (1 + expNonSpBonus)}, got ${5000 - foe1.hp}/${5000 - foe2.hp}`
            );
            spU.maxHp = 5000; spU.hp = 5000; spU.armorPct = 0; spU.shieldHp = 0; spU.firstHitShield = false;
            gU.maxHp = 5000; gU.hp = 5000; gU.armorPct = 0; gU.shieldHp = 0; gU.firstHitShield = false;
            engine.damageUnit(spU, 100);
            engine.damageUnit(gU, 100);
            check(
              Math.abs((5000 - spU.hp) - 100 * (1 - expSpBonus)) < 0.01 &&
                Math.abs((5000 - gU.hp) - 100 * (1 - expNonSpBonus)) < 0.01,
              `Spartan Armor (emblem=${emblemCnt}) expected taken ${100 * (1 - expSpBonus)}/${100 * (1 - expNonSpBonus)}, got ${5000 - spU.hp}/${5000 - gU.hp}`
            );
          } finally {
            engine.destroy();
          }
        }

        // 4. Orcs (orcs): speed/dmg helpers + Tier 2 Orc-only vs Tier 4/6 50% shared
        check(
          getRampageSpeedPerStack(2, true) === 0.1 &&
            getRampageSpeedPerStack(4, true) === 0.22 &&
            getRampageSpeedPerStack(6, true) === 0.34 &&
            getRampageSpeedPerStack(2, false) === 0 &&
            getRampageSpeedPerStack(4, false) === 0.11 &&
            getRampageSpeedPerStack(6, false) === 0.17,
          'getRampageSpeedPerStack helper mismatch'
        );
        {
          const svT4 = createDefaultSave();
          svT4.equippedDeck = ['orc_brute', 'goblin_swarm', 'guard', 'elf_archer', 'wiz_pyro'];
          const { engine } = createHeadlessEngine(ExpeditionEngine, svT4, 'elven_greatwood', 1);
          try {
            engine.pendingSpawns = [];
            engine.units = [];
            engine.ownedPerks.set('orc_emblem', 2); // Tier 4
            engine.spawnPlayerCardUnits('orc_brute', 0, 210, 760, { ...getCardStatsAtLevel('orc_brute', 1), spawnCount: 1 }, true);
            engine.spawnPlayerCardUnits('guard', 0, 210, 780, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
            engine.spawnEnemyUnit(0, 'goblin');
            const [orcU, gU, gob] = engine.units;
            gob.x = 210; gob.y = 750;
            engine.rebuildUnitCaches();
            engine.onUnitDefeated(gob);
            engine.onUnitDefeated(gob); // 2 stacks
            check(
              orcU.rampageStacks === 2 && gU.rampageStacks === 2,
              `Orcs Tier 4 must grant Rampage stacks to both Orc and non-Orc allies (orc=${orcU.rampageStacks}, guard=${gU.rampageStacks})`
            );
            engine.spawnEnemyUnit(0, 'orc');
            engine.spawnEnemyUnit(0, 'orc');
            const f1 = engine.units[engine.units.length - 2];
            const f2 = engine.units[engine.units.length - 1];
            f1.maxHp = 5000; f1.hp = 5000; f1.armorPct = 0;
            f2.maxHp = 5000; f2.hp = 5000; f2.armorPct = 0;
            engine.damageUnit(f1, 100, 0, 0, orcU); // +20% (2 * 10%)
            engine.damageUnit(f2, 100, 0, 0, gU); // +10% (2 * 5%)
            check(
              Math.abs((5000 - f1.hp) - 120) < 0.01 && Math.abs((5000 - f2.hp) - 110) < 0.01,
              `Orcs Tier 4 2-stack dmg expected 120 (Orc) / 110 (non-Orc), got ${5000 - f1.hp} / ${5000 - f2.hp}`
            );
          } finally {
            engine.destroy();
          }
        }

        // 5. Wizards (pyre): (2)=0.4 mana/0 aura, (4)=1.0 mana/4s +12%+Ignite, (6)=1.2 mana/5s +22%+Ignite
        for (const [emblemCnt, expRefund, expDur, expMult] of [
          [0, 0.4, 0, 1.0],
          [2, 1.0, 4.0, 1.12],
          [4, 1.2, 5.0, 1.22],
        ]) {
          const sv = createDefaultSave();
          sv.equippedDeck = ['wiz_pyro', 'wiz_sparks', 'arrow_rain', 'guard', 'elf_archer'];
          const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
          try {
            engine.pendingSpawns = [];
            engine.units = [];
            if (emblemCnt > 0) engine.ownedPerks.set('wizard_emblem', emblemCnt);
            engine.hand = ['arrow_rain', 'guard', 'elf_archer', 'wiz_pyro'];
            engine.mana = 5.0;
            const cost = engine.getEffectiveManaCost('arrow_rain', 0);
            engine.tryDeployCardAt(0, 210, 600);
            const actualRefund = Number((engine.mana - (5.0 - cost)).toFixed(3));
            check(
              Math.abs(actualRefund - expRefund) < 0.01 &&
                Math.abs(engine.spellfireNonWizBuffTimer - expDur) < 0.01,
              `Wizards (emblem=${emblemCnt}) expected refund=${expRefund} & aura=${expDur}s, got refund=${actualRefund} & aura=${engine.spellfireNonWizBuffTimer}`
            );

            engine.spawnPlayerCardUnits('guard', 0, 210, 760, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
            engine.spawnEnemyUnit(0, 'orc');
            const gU = engine.units.find((u) => u.cardId === 'guard');
            const foe = engine.units.find((u) => u.team === 'enemy');
            foe.maxHp = 5000; foe.hp = 5000; foe.armorPct = 0; foe.burnTimer = 0;
            engine.damageUnit(foe, 100, 0, 0, gU);
            check(
              Math.abs((5000 - foe.hp) - 100 * expMult) < 0.01 &&
                (expDur === 0 ? foe.burnTimer === 0 : foe.burnTimer >= 2.9),
              `Wizards aura (emblem=${emblemCnt}) non-Wizard hit expected ${100 * expMult} & burn (${expDur > 0}), got ${5000 - foe.hp} & burn=${foe.burnTimer}`
            );
          } finally {
            engine.destroy();
          }
        }
      });
    } finally {
      restoreGlobals();
    }
  } finally {
    await vite.close();
  }

  console.log('\n========================================');
  console.log(`Regression Probes: ${totalChecks - failedChecks}/${totalChecks} passed`);
  if (failedChecks > 0) {
    console.error(`Failed (${failedChecks}):`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exitCode = 1;
  } else {
    console.log('ALL GATE 2 REGRESSION PROBES PASSED');
  }
}

main().catch((err) => {
  console.error('Fatal regression probe error:', err);
  process.exit(1);
});
