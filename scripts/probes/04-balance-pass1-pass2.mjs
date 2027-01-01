export async function runBalancePass1Pass2Probes(ctx) {
  const {
    fs,
    path,
    ROOT_DIR,
    check,
    advise,
    runProbe,
    createMockCanvas,
    createHeadlessEngine,
    stepSim,
    createDefaultSave,
    CARD_DEFS,
    CASTLE_BUILDINGS,
    FACTION_DEFS,
    getPerkDescAtLevel,
    getCardStatsAtLevel,
    PERK_RARITY_ORDER,
    getMaxDecreeRarityForKeepLevel,
    clampDecreeRarity,
    ExpeditionEngine,
    computeMobileUnitVisualScale,
    computeMobileStructureVisualScale,
    getBattleLayoutMode,
    isCompactBattleViewport,
    getRampageDmgPerStack,
    CastleDioramaEngine,
  } = ctx;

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
  // Probe R32: Pass 1 + Pass 9 — Canonical primaryRole Swarm/Tank & Slot 3 Non-Double Faction
  // =======================================================================
  await runProbe('Probe R32: Canonical primaryRole (swarm/tank), guard role_juggernaut & Slot 3 Non-Double Faction', async () => {
    const swarmCards = Object.values(CARD_DEFS)
      .filter((d) => d.primaryRole === 'swarm')
      .map((d) => d.id)
      .sort();
    check(
      JSON.stringify(swarmCards) === JSON.stringify(['elf_sprites', 'goblin_swarm', 'squire_trio', 'wiz_sparks']),
      `primaryRole === 'swarm' expected ['elf_sprites','goblin_swarm','squire_trio','wiz_sparks'], got ${JSON.stringify(swarmCards)}`
    );
    check(
      CARD_DEFS.sapper_duo.primaryRole === 'striker' && CARD_DEFS.guard.primaryRole === 'tank',
      `sapper_duo must be 'striker' (got ${CARD_DEFS.sapper_duo.primaryRole}) and guard must be 'tank' (got ${CARD_DEFS.guard.primaryRole})`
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
          'Deck without primaryRole === swarm must not be offered role_swarm_rush'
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

      // Verify role_swarm_rush applies +10%/lv atkSpd & +8%/lv moveSpd ONLY to primaryRole === 'swarm' cards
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

      // Verify role_juggernaut applies +18%/lv Max HP to guard (primaryRole === 'tank') and NOT sun_knight (primaryRole === 'striker')
      engine.ownedPerks.clear();
      engine.ownedPerks.set('role_juggernaut', 1); // +18% Max HP
      const guardStats = getCardStatsAtLevel('guard', 1);
      engine.units = [];
      engine.spawnPlayerCardUnits('guard', 0, 210, 760, { ...guardStats, spawnCount: 1 }, true);
      engine.spawnPlayerCardUnits('sun_knight', 0, 210, 760, { ...sunStats, spawnCount: 1 }, true);
      const guardU = engine.units[0];
      const sunU2 = engine.units[1];
      check(
        guardU.maxHp === Math.round(guardStats.hp * 1.18) && sunU2.maxHp === sunStats.hp,
        `role_juggernaut Lv1 must buff guard (${guardU.maxHp} vs ${Math.round(guardStats.hp * 1.18)}) and leave striker sun_knight (${sunU2.maxHp} vs ${sunStats.hp}) unchanged`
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
          engine.enemyTowers = [];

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

}
