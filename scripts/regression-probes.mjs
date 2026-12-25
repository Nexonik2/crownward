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

      const { createDefaultSave, parseAndMigrateSave } = saveMod;
      const {
        CARD_DEFS,
        PERK_DEFS,
        EXPEDITIONS,
        WORLD_ORDER,
        FACTION_DEFS,
        COMMANDER_DEFS,
        ROYAL_BLESSINGS,
        ROYAL_KITS,
        BATTLE_KEEP_PLATFORM_ANCHORS,
        getBattleKeepSpriteKey,
        getPerkDescAtLevel,
        getCardStatsAtLevel,
      } = dataMod;
      const {
        ExpeditionEngine,
        KEEP_FOOTPRINT,
        DEPLOY_MAX_Y,
        isInsideKeepFootprint,
        computeUnitSpawnPositions,
        getCommanderAnchorPos,
      } = engineMod;
      const { SPRITE_KEYS } = spritesMod;
      const { tokenizeDecreeDesc, renderHighlightedDecreeDesc } = kwMod;
      const { soundEngine } = audioMod;
      const { CastleDioramaEngine } = castleSceneMod;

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

        // Wave 5: Miniboss must NOT grant gate immunity
        const save5 = createDefaultSave();
        const { engine: e5, getHud: hud5 } = createHeadlessEngine(ExpeditionEngine, save5, 'elven_greatwood', 5);
        try {
          check(e5.currentWave.isMiniboss === true && e5.currentWave.isBoss === false, 'W5 must be miniboss, not boss');
          check(e5.isEnemyGateImmune() === false, 'W5 miniboss gate must NOT be immune at t=0');
          check(hud5().gateImmune === false, 'W5 HUD gateImmune must be false');
          const before = e5.gateHp;
          e5.damageGate(100);
          check(e5.gateHp === before - 100, `W5 miniboss gate must take normal damage (${before} -> ${e5.gateHp})`);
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
        const { engine } = createHeadlessEngine(ExpeditionEngine, save3, 'elven_greatwood', 1);
        try {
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
          // Verify Knight squad stats
          const guardStats = getCardStatsAtLevel('guard', 1);
          const sunStats = getCardStatsAtLevel('sun_knight', 1);
          check(guardStats.spawnCount === 2 && guardStats.hp === 175 && guardStats.damage === 18, `Guard Lv1 stats unexpected: ${JSON.stringify(guardStats)}`);
          check(sunStats.spawnCount === 3 && sunStats.hp === 205 && sunStats.damage === 24, `Sun Knight Lv1 stats unexpected: ${JSON.stringify(sunStats)}`);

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
          ['Wizards', 'entity'],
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
              { text: 'Royal Shields', category: 'defense' },
              { text: 'Royal Shield', category: 'defense' },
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
        check(files.length >= 20, `Expected >= 20 .wav files in public/audio/, got ${files.length}`);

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
          check(Math.abs(cssZoom - 430 / 840) < 0.01, `At 430x860 dpr=1, getEffectiveCssZoom() expected ${(430 / 840).toFixed(4)}, got ${cssZoom}`);

          const worldToClient = (wx, wy) => ({
            clientX: (wx - diorama.camX) * cssZoom + 430 / 2,
            clientY: (wy - diorama.camY) * cssZoom + 860 / 2,
          });
          const dispatchTap = (x1, y1, x2 = x1, y2 = y1) => {
            for (const fn of canvasListeners.get('pointerdown') ?? []) fn({ clientX: x1, clientY: y1 });
            for (const fn of winListeners.get('pointermove') ?? []) fn({ clientX: x2, clientY: y2 });
            for (const fn of winListeners.get('pointerup') ?? []) fn({ clientX: x2, clientY: y2 });
          };

          // Tap near edge of affordable forge upgrade badge (+20 CSS px -> 40 world px < 48 world px floor)
          const forgeBadge = diorama.getBadgeCenter('forge');
          const badgeEdge = worldToClient(forgeBadge.bx + 40, forgeBadge.by);
          dispatchTap(badgeEdge.clientX, badgeEdge.clientY);
          check(
            selectedBuildings[selectedBuildings.length - 1] === 'forge',
            `Tapping 20 CSS px from forge upgrade badge must select 'forge', got ${selectedBuildings[selectedBuildings.length - 1]}`
          );

          // Tap with 15 CSS px finger drift (<= 20 px threshold) must still register selection
          const keepCenter = worldToClient(420, 276);
          dispatchTap(keepCenter.clientX, keepCenter.clientY, keepCenter.clientX + 15, keepCenter.clientY);
          check(
            selectedBuildings[selectedBuildings.length - 1] === 'keep',
            `Tap with 15 CSS px mobile drift must still select 'keep', got ${selectedBuildings[selectedBuildings.length - 1]}`
          );

          // Tap Crownward monument at calibrated (250, 884)
          const monPt = worldToClient(250, 884);
          dispatchTap(monPt.clientX, monPt.clientY);
          check(
            selectedMonuments[selectedMonuments.length - 1] === 'crownward',
            `Tapping Crownward monument must select 'crownward', got ${selectedMonuments[selectedMonuments.length - 1]}`
          );

          // Tap locked empty Faction Hall stone pads at 430x860 — must fire onSelectFactionMonument without selecting a building
          const lockedPadCoords = [
            ['orcs', 591, 883],
            ['sylvan', 142, 1072],
            ['solar', 421, 1095],
            ['pyre', 704, 1072],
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

        // R3: Battle Keep sprites, SPRITE_KEYS (206), deleted TD sprites, retained turrets & anchors
        check(SPRITE_KEYS.length === 206, `Expected exact SPRITE_KEYS.length === 206, got ${SPRITE_KEYS.length}`);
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
          check(Math.abs(engBase.getStartingMana() - 5.0) < 0.001, `Baseline getStartingMana() expected 5.0, got ${engBase.getStartingMana()}`);
          check(Math.abs(engPurse.getStartingMana() - 6.5) < 0.001, `Royal Purse getStartingMana() expected 6.5, got ${engPurse.getStartingMana()}`);
          check(Math.abs(hudPurse().mana - 6.5) < 0.01, `Royal Purse Wave 1 initial mana expected 6.5, got ${hudPurse().mana}`);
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

          // Play one card while >= 3 enemies remain
          const unitIdx = engSkill.hand.findIndex((id) => CARD_DEFS[id].kind === 'unit');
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
          check(meta.width === 2380 && meta.height === 1340, `bg_citadel_hub.webp expected 2380x1340, got ${meta.width}x${meta.height}`);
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
        advise(`Validated bg_citadel_hub.webp (2380x1340), buildingMetrics.json (35 entries), 35 building .webp sprites (0 magenta), and retired SVG cleanup`);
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
