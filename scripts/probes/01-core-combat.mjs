export async function runCoreCombatProbes(ctx) {
  const {
    fs,
    path,
    React,
    renderToStaticMarkup,
    sharp,
    ROOT_DIR,
    check,
    advise,
    runProbe,
    createMockCanvas,
    createHeadlessEngine,
    stepSim,
    spritesMod,
    createDefaultSave,
    parseAndMigrateSave,
    CARD_DEFS,
    PERK_DEFS,
    EXPEDITIONS,
    WORLD_ORDER,
    FACTION_DEFS,
    COMMANDER_DEFS,
    BATTLE_KEEP_PLATFORM_ANCHORS,
    getBattleKeepSpriteKey,
    getPerkDescAtLevel,
    getCardStatsAtLevel,
    ExpeditionEngine,
    KEEP_FOOTPRINT,
    DEPLOY_MAX_Y,
    isInsideKeepFootprint,
    computeUnitSpawnPositions,
    getCommanderAnchorPos,
    SPRITE_KEYS,
    getBootCriticalKeys,
    tokenizeDecreeDesc,
    renderHighlightedDecreeDesc,
    soundEngine,
    CastleDioramaEngine,
  } = ctx;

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

      // Cast wiz_fireball & arrow_rain directly on gate at t=0.1s and step 1.25s (t=1.35s, pre-boss)
      e10.castSpellCard('wiz_fireball', 420, 180, getCardStatsAtLevel('wiz_fireball', 1));
      e10.castSpellCard('arrow_rain', 420, 180, getCardStatsAtLevel('arrow_rain', 1));
      stepSim(e10, 1.25, 0.05);
      check(e10.gateHp === maxGate10, `W10 at t=1.35s: spells directly on gate must deal 0 gate damage (${e10.gateHp}/${maxGate10})`);

      // Advance past 1.4s so boss spawns (t=2.1s)
      stepSim(e10, 0.75, 0.05);
      const bossesAlive = e10.units.filter((u) => u.team === 'enemy' && u.isBoss && u.hp > 0);
      check(bossesAlive.length === 1, `W10 at t=2.1s: expected 1 live boss, got ${bossesAlive.length}`);
      check(e10.isEnemyGateImmune() === true, 'W10 while boss alive: gate must be immune');

      e10.damageGate(300);
      e10.castSpellCard('wiz_fireball', 420, 180, getCardStatsAtLevel('wiz_fireball', 1));
      stepSim(e10, 1.25, 0.05);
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
      stepSim(e10, 1.25, 0.05);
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

    // R3: Battle Keep sprites, SPRITE_KEYS (244), 4 world thumbs, deleted TD sprites, retained turrets & anchors, Prestige sheets lazy-loaded
    check(SPRITE_KEYS.length === 244, `Expected exact SPRITE_KEYS.length === 244, got ${SPRITE_KEYS.length}`);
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

}
