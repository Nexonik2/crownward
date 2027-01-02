export async function runPass5Pass6AscendedProbes(ctx) {
  const {
    fs,
    path,
    sharp,
    ROOT_DIR,
    check,
    runProbe,
    createMockCanvas,
    createMockContext2D,
    createHeadlessEngine,
    stepSim,
    createDefaultSave,
    parseAndMigrateSave,
    CARD_DEFS,
    CARD_AWAKENING_COST,
    canAwakenCard,
    getCardAspectChoice,
    getEffectiveCardDisplay,
    WORLD_ORDER,
    getRelicDropChance,
    FACTION_BATTLE_KEEP_ANCHORS,
    getBattleKeepSpriteKey,
    getCardStatsAtLevel,
    generateLaneWave,
    getLockedLaneForWave,
    ExpeditionEngine,
    engineMod,
    soundEngine,
    BUNDLED_SFX_FILES,
    MUSIC_LOOP_POINTS,
    computeMobileStructureVisualScale,
    getRampageSpeedPerStack,
    getBattleKeepDrawBox,
    getCommanderAnchorPos,
    getCardSummonArchetype,
    getUnitAttackSound,
    getBootCriticalKeys,
    drawAnimatedWalkSprite,
    drawAnimatedAttackSprite,
    getOutlinedStaticSprite,
    CastleDioramaEngine,
  } = ctx;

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

    // 1b. spartan_chariot Lv.5 natural AI Gate & Guard Tower charge impact splash + 0.9s stun (hit 1 only, full run-up)
    {
      const sv = createDefaultSave();
      sv.unlockedCards.push('spartan_chariot');
      sv.cardLevels.spartan_chariot = 5;
      sv.equippedDeck = ['spartan_chariot', 'guard', 'squire_trio', 'arrow_rain', 'frost_nova'];
      const chariotStats = getCardStatsAtLevel('spartan_chariot', 5);

      // Enemy Gate natural AI combat (full 220px run-up -> 2.0x DMG)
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
          chariot.chargeDistPx = 220;
          chariot.attackCd = 0;
          engine.spawnEnemyUnit(0, 'orc');
          const foe = engine.enemyUnits[0];
          foe.x = 210; foe.y = 225; foe.hp = 5000; foe.maxHp = 5000; foe.speed = 0; foe.damage = 0;

          for (let i = 0; i < 100 && engine.gateHp === 5000; i++) engine.updateSimulation(0.02);
          const hit1GateDmg = 5000 - engine.gateHp;
          const expHit1Gate = Math.round(chariotStats.damage * 2.0 * chariotStats.gateDmgMult);
          check(
            chariot.chargeReady === false &&
              chariot.chargeDistPx === 0 &&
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

      // Enemy Guard Tower natural AI combat (Wave 10, full 220px run-up -> 2.0x DMG)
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
          chariot.chargeDistPx = 220;
          chariot.attackCd = 0;
          engine.spawnEnemyUnit(tower.lane, 'orc');
          const foe = engine.enemyUnits[0];
          foe.x = tower.x + 20; foe.y = tower.y + 20; foe.hp = 5000; foe.maxHp = 5000; foe.speed = 0; foe.damage = 0;

          for (let i = 0; i < 100 && tower.hp === 5000; i++) engine.updateSimulation(0.02);
          const hit1TowerDmg = 5000 - tower.hp;
          const expHit1Tower = Math.round(chariotStats.damage * 2.0 * chariotStats.gateDmgMult);
          check(
            chariot.chargeReady === false &&
              chariot.chargeDistPx === 0 &&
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

      // 1c. Distance-scaled Charge (0px -> 1.0x vs 220px -> 2.0x + 1.6x KB), Mounted Gallop (+25% only on mounted), stun reset, and TRAIT_META.charge
      {
        const { TRAIT_META } = ctx;
        check(
          Boolean(TRAIT_META?.charge) &&
            CARD_DEFS.sun_knight.traits?.includes('charge') &&
            CARD_DEFS.elf_stag.traits?.includes('charge') &&
            CARD_DEFS.spartan_chariot.traits?.includes('charge'),
          'TRAIT_META.charge must exist and sun_knight, elf_stag, spartan_chariot must include charge trait'
        );
        check(
          CARD_DEFS.elf_stag.speed === 122 &&
            CARD_DEFS.spartan_chariot.speed === 112 &&
            CARD_DEFS.sun_knight.speed === 86 &&
            CARD_DEFS.elf_stag.isMounted === true &&
            CARD_DEFS.spartan_chariot.isMounted === true &&
            !CARD_DEFS.sun_knight.isMounted,
          'Mounted base speeds & isMounted flags mismatch (stag=122, chariot=112, sun_knight=86 unmounted)'
        );

        const svM = createDefaultSave();
        svM.equippedDeck = ['elf_stag', 'spartan_chariot', 'sun_knight', 'guard', 'arrow_rain'];
        const { engine } = createHeadlessEngine(ExpeditionEngine, svM, 'elven_greatwood', 1);
        try {
          engine.pendingSpawns = [];
          engine.units = [];
          engine.spawnPlayerCardUnits('elf_stag', 0, 210, 900, { ...getCardStatsAtLevel('elf_stag', 1), spawnCount: 1 }, true);
          engine.spawnPlayerCardUnits('sun_knight', 0, 210, 900, { ...getCardStatsAtLevel('sun_knight', 1), spawnCount: 1 }, true);
          const [stag, knight] = engine.units;
          engine.rebuildUnitCaches();

          // Mounted gallop: elf_stag at full chargeDistPx=220 moves 1.25x faster; sun_knight moves 1.0x
          stag.chargeDistPx = 220;
          knight.chargeDistPx = 220;
          const stagStartY = stag.y;
          const knightStartY = knight.y;
          engine.moveUnitToward(stag, 210, 200, 0.1, 1);
          engine.moveUnitToward(knight, 210, 200, 0.1, 1);
          const stagMoved = stagStartY - stag.y;
          const knightMoved = knightStartY - knight.y;
          check(
            Math.abs(stagMoved - stag.speed * 1.25 * 0.1) < 0.05 &&
              Math.abs(knightMoved - knight.speed * 1.0 * 0.1) < 0.05,
            `Gallop sprint mismatch: stagMoved=${stagMoved.toFixed(2)} (exp ${(stag.speed * 1.25 * 0.1).toFixed(2)}), knightMoved=${knightMoved.toFixed(2)} (exp ${(knight.speed * 0.1).toFixed(2)})`
          );

          // Stun resets chargeDistPx to 0 while keeping chargeReady=true
          stag.stunTimer = 0.5;
          engine.updateUnits(0.05);
          check(
            stag.chargeDistPx === 0 && stag.chargeReady === true,
            `Stun must reset chargeDistPx=0 while leaving chargeReady=true (got dist=${stag.chargeDistPx}, ready=${stag.chargeReady})`
          );

          // Point-blank (0px) hit = 1.0x DMG; full run-up (220px) hit = 2.0x DMG + 1.6x KB
          engine.spawnEnemyUnit(0, 'orc');
          engine.spawnEnemyUnit(0, 'orc');
          const foeA = engine.enemyUnits[0];
          const foeB = engine.enemyUnits[1];
          foeA.maxHp = 5000; foeA.hp = 5000; foeA.armorPct = 0; foeA.x = 210; foeA.y = 850; foeA.kbVx = 0; foeA.kbVy = 0;
          foeB.maxHp = 5000; foeB.hp = 5000; foeB.armorPct = 0; foeB.x = 380; foeB.y = 850; foeB.kbVx = 0; foeB.kbVy = 0;
          stag.stunTimer = 0; stag.chargeDistPx = 0; stag.chargeReady = true; stag.targetUnitId = foeA.id;
          knight.x = 380; knight.y = 900; knight.chargeDistPx = 220; knight.chargeReady = true; knight.targetUnitId = foeB.id;
          engine.executeUnitAttack(stag);
          engine.executeUnitAttack(knight);
          const stagPbDmg = 5000 - foeA.hp;
          const knightFullDmg = 5000 - foeB.hp;
          check(
            stagPbDmg === Math.round(stag.damage * 1.0) &&
              knightFullDmg === Math.round(knight.damage * 2.0),
            `Distance-scaled Charge mismatch: stagPbDmg=${stagPbDmg} (exp ${stag.damage}), knightFullDmg=${knightFullDmg} (exp ${knight.damage * 2})`
          );
          const kbMagFull = Math.hypot(foeB.kbVx, foeB.kbVy);
          const expectedKbFull = (knight.knockbackForce * 1.6) / Math.max(0.8, foeB.mass * 0.55);
          check(
            Math.abs(kbMagFull - expectedKbFull) < 1.5,
            `Full charge KB mismatch: got ${kbMagFull.toFixed(2)}, exp ${expectedKbFull.toFixed(2)}`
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

  // =======================================================================
  // Probe R55: Single Guard Tower Opposite-Lane Placement (W10..19)
  // =======================================================================
  await runProbe('Probe R55: Single Guard Tower Opposite-Lane Placement (W10..19)', async () => {
    for (const expId of WORLD_ORDER) {
      for (let w = 10; w <= 19; w++) {
        const wv = generateLaneWave(expId, w);
        const locked = getLockedLaneForWave(expId, w);
        const bossCluster = wv.clusters.find((c) => c.enemyType === 'boss');
        const gobCluster = wv.clusters.find((c) => c.enemyType === 'goblin');
        const mainLane = bossCluster ? bossCluster.lane : gobCluster ? gobCluster.lane : null;
        check(wv.towerLanes.length === 1, `${expId} W${w} must spawn exactly 1 Guard Tower, got ${JSON.stringify(wv.towerLanes)}`);
        if (locked !== null) {
          check(
            wv.towerLanes[0] === (locked === 0 ? 1 : 0),
            `${expId} W${w} tower must respect lockedLane=${locked}, got ${wv.towerLanes[0]}`
          );
        } else if (mainLane !== null) {
          const expectedOffLane = mainLane === 0 ? 1 : 0;
          check(
            wv.towerLanes[0] === expectedOffLane,
            `${expId} W${w} single tower must be on offLane=${expectedOffLane} (opposite mainLane=${mainLane}), got ${wv.towerLanes[0]}`
          );
        }
      }
    }
  });

  // =======================================================================
  // Probe R56: Faction Battle Keeps (224x224 DrawBox & Commander Anchor Pos)
  // =======================================================================
  await runProbe('Probe R56: Faction Battle Keeps (224x224 & Commander Anchor Pos)', async () => {
    const box1 = getBattleKeepDrawBox(1);
    check(box1.drawW === 224 && box1.drawH === 224, `getBattleKeepDrawBox(1) expected 224x224, got ${box1.drawW}x${box1.drawH}`);
    const boxMobile = getBattleKeepDrawBox(1.18);
    check(
      Math.abs(boxMobile.drawW - 224 * 1.18) < 1e-6 && Math.abs(boxMobile.drawH - 224 * 1.18) < 1e-6,
      `getBattleKeepDrawBox(1.18) scaling mismatch: ${boxMobile.drawW}x${boxMobile.drawH}`
    );

    for (const lv of [1, 2, 3, 4, 5]) {
      check(
        getBattleKeepSpriteKey(lv) === `battle_keep_lv${lv}` &&
          getBattleKeepSpriteKey(lv, 'crownward') === `battle_keep_lv${lv}`,
        `crownward keep sprite key mismatch at Lv.${lv}`
      );
      for (const scale of [1, 1.18]) {
        const box = getBattleKeepDrawBox(scale);
        const pos = getCommanderAnchorPos(lv, scale, 'crownward');
        check(
          Number.isFinite(pos.x) &&
            Number.isFinite(pos.footY) &&
            pos.x > box.drawX &&
            pos.x < box.drawX + box.drawW &&
            pos.footY > box.drawY &&
            pos.footY < box.drawY + box.drawH,
          `crownward Lv.${lv} (scale=${scale}) anchor (${pos.x.toFixed(1)}, ${pos.footY.toFixed(1)}) outside keep box`
        );
      }
    }

    for (const fid of ['sylvan', 'solar', 'orcs', 'pyre']) {
      check(Boolean(FACTION_BATTLE_KEEP_ANCHORS[fid]), `Missing FACTION_BATTLE_KEEP_ANCHORS.${fid}`);
      check(getBattleKeepSpriteKey(1, fid) === `battle_keep_${fid}`, `getBattleKeepSpriteKey(1, '${fid}') mismatch`);
      for (const scale of [1, 1.18]) {
        const box = getBattleKeepDrawBox(scale);
        const pos = getCommanderAnchorPos(1, scale, fid);
        check(
          Number.isFinite(pos.x) &&
            Number.isFinite(pos.footY) &&
            pos.x > box.drawX &&
            pos.x < box.drawX + box.drawW &&
            pos.footY > box.drawY &&
            pos.footY < box.drawY + box.drawH,
          `${fid} battle keep (scale=${scale}) anchor (${pos.x.toFixed(1)}, ${pos.footY.toFixed(1)}) outside keep box`
        );
      }
    }
  });

  // =======================================================================
  // Probe R57: AttackAnimStyle, Pooled VFX, Base-Anchored Recoil, Turret launchY & Victory Hops
  // =======================================================================
  await runProbe('Probe R57: AttackAnimStyle, Pooled VFX, Recoil, Turret launchY & Victory Hops', async () => {
    // 1. Animator AttackAnimStyle & idle breathing smoke test on mock CanvasRenderingContext2D
    const ctx = createMockCanvas(840, 1340).getContext('2d');
    const mockImg = { width: 768, height: 192, naturalWidth: 768, naturalHeight: 192 };
    const mockWalkImg = { width: 768, height: 128, naturalWidth: 768, naturalHeight: 128 };
    for (const style of ['melee', 'ranged', 'siege', 'caster']) {
      drawAnimatedAttackSprite(ctx, mockImg, 200, 400, 60, 0.42, { attackStyle: style });
    }
    drawAnimatedWalkSprite(ctx, mockWalkImg, 200, 400, 60, false, 0, { elapsed: 1.25, animSeed: 0.7 });

    // 2. Pooled VFX & probe compatibility
    const save = createDefaultSave();
    save.castleLevels.masons = 3;
    save.equippedCommander = 'lyra';
    save.unlockedFactions = ['crownward', 'sylvan'];
    save.unlockedCommanders = ['monarch', 'lyra'];
    const { engine } = createHeadlessEngine(ExpeditionEngine, save, 'elven_greatwood', 1);
    try {
      for (let i = 0; i < 60; i++) {
        engine.spawnRing(210, 600, 48, '#fff', 3, 0.25);
        engine.spawnStarburst(210, 600, 28, '#ffd54f', 4);
        engine.spawnDustBurst(210, 600, 6, '#d7ccc8');
      }
      check(engine.rings.length <= engine.maxActiveRings, `rings length (${engine.rings.length}) exceeded cap (${engine.maxActiveRings})`);
      check(engine.starbursts.length <= engine.maxActiveStarbursts, `starbursts length (${engine.starbursts.length}) exceeded cap (${engine.maxActiveStarbursts})`);
      check(engine.particles.length <= engine.maxActiveParticles, `particles length (${engine.particles.length}) exceeded cap (${engine.maxActiveParticles})`);
      engine.updateVfx(1.0);
      check(engine.ringPool.length > 0 && engine.particlePool.length > 0 && engine.starburstPool.length > 0, 'VFX pools must populate on eviction/expiry');

      // Compatibility with direct array clearing & step expiry
      engine.rings = [];
      engine.particles = [];
      engine.starbursts = [];
      engine.spawnRing(210, 600, 48, '#fff', 3, 0.05);
      engine.updateVfx(0.1);
      check(engine.rings.length === 0, 'Expired ring must leave this.rings clean');

      // 3. Turret launchY alignment & base-anchored Keep/turret recoil (never shifts Commander anchor)
      const cmdBefore = engine.getCommanderWorldPos();
      engine.pendingSpawns = [];
      engine.units = [];
      engine.spawnEnemyUnit(0, 'orc');
      const foe = engine.units[0];
      foe.x = engine.getLaneX(0, 1065);
      foe.y = 1000;
      foe.hp = 99999;
      foe.maxHp = 99999;
      engine.monarchAtkCd = 0;
      engine.turretCds = [0, 0];
      engine.projectiles = [];
      engine.updateCommanderAndTurrets(0.05);
      const cmdDuringRecoil = engine.getCommanderWorldPos();
      check(
        engine.keepRecoil > 0 &&
          engine.turretRecoil[0] > 0 &&
          cmdDuringRecoil.x === cmdBefore.x &&
          cmdDuringRecoil.footY === cmdBefore.footY,
        'Keep/turret recoil must trigger on shot without shifting getCommanderWorldPos()'
      );
      const turretBolt = engine.projectiles.find((p) => p.kind === 'turret_bolt');
      const s = computeMobileStructureVisualScale(engine.viewportW, engine.viewportH);
      const expectedLaunchY = 1094 - Math.round(108 * s * 0.68);
      check(
        Boolean(turretBolt) && turretBolt.startY === expectedLaunchY,
        `turret_bolt.startY expected ${expectedLaunchY}, got ${turretBolt?.startY}`
      );

      // 4. onWaveCleared() clears this.units and populates victoryHopUnits for cleared < 100, and beginWave() clears it
      engine.units = [];
      engine.spawnPlayerCardUnits('guard', 0, 210, 860, getCardStatsAtLevel('guard', 1), true);
      check(engine.units.length === 2, 'Expected 2 player guard units before onWaveCleared()');
      engine.waveNumber = 1;
      engine.onWaveCleared(false);
      check(
        engine.units.length === 0 && engine.victoryHopUnits.length === 2,
        `onWaveCleared() for W1 must wipe this.units (got ${engine.units.length}) and populate victoryHopUnits (got ${engine.victoryHopUnits.length})`
      );
      engine.beginWave(2);
      check(
        engine.victoryHopUnits.length === 0 && engine.keepRecoil === 0 && engine.turretRecoil[0] === 0 && engine.turretRecoil[1] === 0,
        'beginWave() must clear victoryHopUnits, keepRecoil, and turretRecoil'
      );

      // At cleared === 100, victoryHopUnits must remain empty (immediate finishRun)
      engine.units = [];
      engine.spawnPlayerCardUnits('guard', 0, 210, 860, getCardStatsAtLevel('guard', 1), true);
      engine.waveNumber = 100;
      engine.onWaveCleared(false);
      check(
        engine.units.length === 0 && engine.victoryHopUnits.length === 0,
        `onWaveCleared() for W100 must wipe this.units and keep victoryHopUnits empty (got ${engine.victoryHopUnits.length})`
      );
    } finally {
      engine.destroy();
    }
  });

  // =======================================================================
  // Probe R58: Post-Wave-20 Relic Drop Curve & Crown of Dawn (13th Relic)
  // =======================================================================
  await runProbe('Probe R58: Post-W20 Relic Drop Curve & Crown of Dawn Unified Multipliers', async () => {
    const expectedCurve = [
      [10, 0],
      [20, 0],
      [30, 0.03],
      [40, 0.05],
      [50, 0.14],
      [60, 0.2],
      [70, 0.28],
      [80, 0.36],
      [90, 0.44],
      [100, 0.52],
    ];
    for (const [w, p] of expectedCurve) {
      check(
        Math.abs(getRelicDropChance(w) - p) < 1e-9,
        `getRelicDropChance(${w}) expected ${p}, got ${getRelicDropChance(w)}`
      );
    }

    // 1. W10 & W20: 0% drop and 0 pity increment even with pity=4 and rand=0
    const origRand = Math.random;
    try {
      for (const wave of [10, 20]) {
        const sv = createDefaultSave();
        sv.relicPityCounter = 4;
        const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', wave);
        try {
          if (engine.phase === 'perk_draft') engine.pickPerk(engine.perkChoices[0].perk.id);
          Math.random = () => 0.0;
          engine.pendingSpawns = [];
          engine.units = [];
          engine.onWaveCleared(false);
          check(
            engine.bossChest?.relicFoundId === null && engine.relicPityCounter === 4,
            `Wave ${wave} Boss clear must yield 0 drops & 0 pity change (chest=${engine.bossChest?.relicFoundId}, pity=${engine.relicPityCounter})`
          );
        } finally {
          engine.destroy();
        }
      }

      // 2. W30 & W40: drop succeeds on lucky roll (0.01) & resets pity, while dry roll (0.99) does NOT increment pity
      for (const wave of [30, 40]) {
        const svDry = createDefaultSave();
        svDry.relicPityCounter = 2;
        const { engine: engDry } = createHeadlessEngine(ExpeditionEngine, svDry, 'orc_war_marsh', wave);
        try {
          if (engDry.phase === 'perk_draft') engDry.pickPerk(engDry.perkChoices[0].perk.id);
          Math.random = () => 0.99;
          engDry.pendingSpawns = [];
          engDry.units = [];
          engDry.onWaveCleared(false);
          check(
            engDry.bossChest?.relicFoundId === null && engDry.relicPityCounter === 2,
            `Dry W${wave} Boss must NOT increment pity (got ${engDry.relicPityCounter})`
          );
        } finally {
          engDry.destroy();
        }

        const svLucky = createDefaultSave();
        svLucky.relicPityCounter = 3;
        const { engine: engLucky } = createHeadlessEngine(ExpeditionEngine, svLucky, 'orc_war_marsh', wave);
        try {
          if (engLucky.phase === 'perk_draft') engLucky.pickPerk(engLucky.perkChoices[0].perk.id);
          Math.random = () => 0.01;
          engLucky.pendingSpawns = [];
          engLucky.units = [];
          engLucky.onWaveCleared(false);
          check(
            Boolean(engLucky.bossChest?.relicFoundId) && engLucky.relicPityCounter === 0,
            `Lucky W${wave} Boss (rand=0.01) must drop relic & reset pity to 0 (got chest=${engLucky.bossChest?.relicFoundId}, pity=${engLucky.relicPityCounter})`
          );
        } finally {
          engLucky.destroy();
        }
      }

      // 3. W50+: dry increments pity, pity >= 4 guarantees drop (incl. relic_crown_of_dawn)
      const svOnlyCrown = createDefaultSave();
      svOnlyCrown.relicPityCounter = 4;
      svOnlyCrown.ownedRelics = {
        relic_ember_hourglass: 1,
        relic_arcane_conduit: 1,
        relic_phoenix_feather: 1,
      };
      const { engine: engCrown } = createHeadlessEngine(ExpeditionEngine, svOnlyCrown, 'wizard_ember_spire', 60);
      try {
        if (engCrown.phase === 'perk_draft') engCrown.pickPerk(engCrown.perkChoices[0].perk.id);
        Math.random = () => 0.99;
        engCrown.pendingSpawns = [];
        engCrown.units = [];
        engCrown.onWaveCleared(false);
        check(
          engCrown.bossChest?.relicFoundId === 'relic_crown_of_dawn' && engCrown.relicPityCounter === 0,
          `W60 pity >= 4 with world relics owned must drop relic_crown_of_dawn (got ${engCrown.bossChest?.relicFoundId})`
        );
      } finally {
        engCrown.destroy();
      }
    } finally {
      Math.random = origRand;
    }

    // 4. relic_crown_of_dawn +8% / +14% / +22% unified Shield + Heal multiplier without double-multiplication
    for (const [lv, mult] of [
      [1, 1.08],
      [2, 1.14],
      [3, 1.22],
    ]) {
      const sv = createDefaultSave();
      sv.ownedRelics = { relic_crown_of_dawn: lv };
      sv.equippedRelics = ['relic_crown_of_dawn'];
      sv.equippedDeck = ['guard', 'royal_cleric', 'elf_archer', 'orc_brute', 'wiz_pyro'];
      const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
      try {
        engine.pendingSpawns = [];
        engine.units = [];
        engine.projectiles = [];
        // Spawn guard with Crownward (2) 8% Royal Shield
        const gStats = getCardStatsAtLevel('guard', 1);
        engine.spawnPlayerCardUnits('guard', 0, 210, 800, { ...gStats, spawnCount: 1 }, true);
        const g = engine.units[0];
        const expSpawnShield = Math.round(g.maxHp * 0.08 * mult);
        check(
          g.maxShieldHp === expSpawnShield && g.shieldHp === expSpawnShield,
          `Crown of Dawn Lv.${lv} spawn shield expected ${expSpawnShield}, got ${g.maxShieldHp}`
        );

        // Cleric heal_orb applies mult ONCE
        engine.spawnPlayerCardUnits('royal_cleric', 0, 210, 860, { ...getCardStatsAtLevel('royal_cleric', 1), spawnCount: 1 }, true);
        const cleric = engine.units[1];
        g.hp = 10;
        engine.rebuildUnitCaches();
        cleric.targetUnitId = g.id;
        engine.executeUnitAttack(cleric);
        engine.updateProjectiles(1.5);
        const expHeal = cleric.damage * mult;
        check(
          Math.abs((g.hp - 10) - expHeal) < 0.05,
          `Crown of Dawn Lv.${lv} Cleric heal expected +${expHeal.toFixed(2)} (no double-mult), got +${(g.hp - 10).toFixed(2)}`
        );
      } finally {
        engine.destroy();
      }
    }
  });

  // =======================================================================
  // Probe R59: SaveDataV1 Awakening Migration, Gating, Boot Preload & Aspect Swap
  // =======================================================================
  await runProbe('Probe R59: Save Migration, Awakening Gating, Boot Preload & Free Aspect Swap', async () => {
    // 1. Backward-compat save migration & sanitization
    const legacyRaw = JSON.stringify({
      version: 1,
      unlockedCards: ['guard', 'squire_trio', 'royal_cleric', 'arrow_rain', 'frost_nova'],
    });
    const migLegacy = parseAndMigrateSave(legacyRaw);
    check(
      Array.isArray(migLegacy.awakenedCards) &&
        migLegacy.awakenedCards.length === 0 &&
        migLegacy.cardAspectChoice &&
        Object.keys(migLegacy.cardAspectChoice).length === 0,
      'Legacy SaveDataV1 without awakenedCards/cardAspectChoice must migrate cleanly to [] / {}'
    );

    const dirtyMig = parseAndMigrateSave(
      JSON.stringify({
        unlockedCards: ['sun_knight', 'elf_archer', 'guard'],
        awakenedCards: ['sun_knight', 'sun_knight', 'guard', 'wiz_pyro', 'fake_id'],
        cardAspectChoice: { sun_knight: 'B', elf_archer: 'A', guard: 'Z', fake_id: 'B' },
      })
    );
    check(
      JSON.stringify(dirtyMig.awakenedCards) === JSON.stringify(['sun_knight']) &&
        dirtyMig.cardAspectChoice.sun_knight === 'B' &&
        dirtyMig.cardAspectChoice.elf_archer === 'A' &&
        dirtyMig.cardAspectChoice.guard === undefined &&
        dirtyMig.cardAspectChoice.fake_id === undefined,
      `Awakening migration sanitization mismatch: ${JSON.stringify({ awakenedCards: dirtyMig.awakenedCards, cardAspectChoice: dirtyMig.cardAspectChoice })}`
    );

    // 2. canAwakenCard gating (unlocked + Lv.5 + paired relic + 600/220/220/12)
    const sv = createDefaultSave();
    sv.unlockedCards.push('sun_knight', 'elf_archer');
    sv.cardLevels.sun_knight = 4;
    sv.ownedRelics = { relic_crown_of_dawn: 1 };
    sv.resources = { coins: 600, wood: 220, stone: 220, gems: 12 };
    check(!canAwakenCard('sun_knight', sv).eligible, 'canAwakenCard must fail below Lv.5');

    sv.cardLevels.sun_knight = 5;
    sv.ownedRelics = {};
    check(!canAwakenCard('sun_knight', sv).eligible, 'canAwakenCard must fail without paired relic');

    sv.ownedRelics = { relic_crown_of_dawn: 1 };
    sv.resources = { coins: 599, wood: 220, stone: 220, gems: 12 };
    check(!canAwakenCard('sun_knight', sv).eligible, 'canAwakenCard must fail with insufficient coins');

    sv.resources = { coins: 600, wood: 220, stone: 220, gems: 12 };
    check(canAwakenCard('sun_knight', sv).eligible === true, 'canAwakenCard must succeed when all gates are met');
    check(CARD_AWAKENING_COST.coins === 600 && CARD_AWAKENING_COST.wood === 220 && CARD_AWAKENING_COST.stone === 220 && CARD_AWAKENING_COST.gems === 12, 'CARD_AWAKENING_COST mismatch');

    // 3. getBootCriticalKeys / getTier1WarmupKeys gating of asc_* & free A/B aspect swapping
    const defaultBoot = getBootCriticalKeys(createDefaultSave());
    check(
      defaultBoot.every((k) => !k.startsWith('asc_')),
      `getBootCriticalKeys(createDefaultSave()) must exclude asc_* keys`
    );

    sv.awakenedCards = ['sun_knight'];
    sv.equippedDeck = ['sun_knight', 'guard', 'squire_trio', 'royal_cleric', 'arrow_rain'];
    const awakenedBoot = new Set(getBootCriticalKeys(sv));
    check(
      !awakenedBoot.has('asc_paladin_walk') && !awakenedBoot.has('asc_paladin_attack'),
      'getBootCriticalKeys must stay Citadel-only and exclude asc_* sprites'
    );
    const awakenedTier1 = new Set(ctx.getTier1WarmupKeys(sv));
    check(
      awakenedTier1.has('asc_paladin_walk') &&
        awakenedTier1.has('asc_paladin_attack') &&
        !awakenedTier1.has('asc_starleaf_walk'),
      'getTier1WarmupKeys must include asc_* sprites strictly for awakenedCards'
    );

    check(getCardAspectChoice('sun_knight', sv) === 'A', 'Default aspect choice must be A');
    sv.cardAspectChoice.sun_knight = 'B';
    check(
      getCardAspectChoice('sun_knight', sv) === 'B' &&
        getEffectiveCardDisplay('sun_knight', sv).name === 'Dawnlight Paladin' &&
        getEffectiveCardDisplay('sun_knight', sv).aspect === 'B',
      'Aspect B switch + getEffectiveCardDisplay mismatch'
    );
  });

  // =======================================================================
  // Probe R60: ExpeditionEngine Awakened Spawning & HandCardSnapshot (hand + nextCard)
  // =======================================================================
  await runProbe('Probe R60: ExpeditionEngine Awakened Spawning & Hand/NextCard Snapshots', async () => {
    const svBase = createDefaultSave();
    svBase.unlockedCards.push('sun_knight');
    svBase.cardLevels.sun_knight = 5;
    svBase.equippedDeck = ['sun_knight', 'guard', 'squire_trio', 'royal_cleric', 'arrow_rain'];

    const svAwk = createDefaultSave();
    svAwk.unlockedCards.push('sun_knight');
    svAwk.cardLevels.sun_knight = 5;
    svAwk.awakenedCards = ['sun_knight'];
    svAwk.cardAspectChoice = { sun_knight: 'B' };
    svAwk.equippedDeck = ['sun_knight', 'guard', 'squire_trio', 'royal_cleric', 'arrow_rain'];

    let latestSnap = null;
    const { engine: engBase } = createHeadlessEngine(ExpeditionEngine, svBase, 'elven_greatwood', 1);
    const engAwk = new ExpeditionEngine(
      createMockCanvas(1280, 900),
      'elven_greatwood',
      1,
      svAwk,
      {
        onHudUpdate: (s) => {
          latestSnap = s;
        },
        onWaveCheckpoint: () => {},
        onRunComplete: () => {},
      }
    );
    try {
      const stats = getCardStatsAtLevel('sun_knight', 5);
      engBase.pendingSpawns = [];
      engBase.units = [];
      engBase.spawnPlayerCardUnits('sun_knight', 0, 210, 800, { ...stats, spawnCount: 1 }, true);
      const uBase = engBase.units[0];

      engAwk.pendingSpawns = [];
      engAwk.units = [];
      engAwk.spawnPlayerCardUnits('sun_knight', 0, 210, 800, { ...stats, spawnCount: 1 }, true);
      const uAwk = engAwk.units[0];

      check(
        uAwk.isAwakened === true &&
          uAwk.ascendedAspect === 'B' &&
          uAwk.maxHp === Math.round(uBase.maxHp * 1.14) &&
          uAwk.damage === Math.round(uBase.damage * 1.12) &&
          uAwk.drawSize === uBase.drawSize + 6 &&
          uAwk.walkSpriteKey === 'asc_paladin_walk' &&
          uAwk.attackSpriteKey === 'asc_paladin_attack',
        `Awakened unit stat/sprite override mismatch: base=(${uBase.maxHp},${uBase.damage},${uBase.drawSize}) awk=(${uAwk.maxHp},${uAwk.damage},${uAwk.drawSize},${uAwk.walkSpriteKey})`
      );

      // Ensure HandCardSnapshot carries awakened & aspect on BOTH hand and nextCard
      engAwk.hand = ['sun_knight', 'guard', 'squire_trio', 'royal_cleric'];
      engAwk.deckQueue = ['arrow_rain'];
      engAwk.pushHudSnapshot();
      const handSun = latestSnap.hand.find((h) => h.cardId === 'sun_knight');
      const handGuard = latestSnap.hand.find((h) => h.cardId === 'guard');
      check(
        handSun?.awakened === true &&
          handSun?.aspect === 'B' &&
          handGuard?.awakened === false &&
          latestSnap.nextCard?.awakened === false,
        `HandCardSnapshot awakened/aspect mismatch on hand: ${JSON.stringify(latestSnap.hand)}`
      );

      // Rotate sun_knight into nextCard
      engAwk.hand = ['guard', 'squire_trio', 'royal_cleric', 'arrow_rain'];
      engAwk.deckQueue = ['sun_knight'];
      engAwk.pushHudSnapshot();
      check(
        latestSnap.nextCard?.cardId === 'sun_knight' &&
          latestSnap.nextCard?.awakened === true &&
          latestSnap.nextCard?.aspect === 'B',
        `HandCardSnapshot.nextCard awakened/aspect mismatch: ${JSON.stringify(latestSnap.nextCard)}`
      );
    } finally {
      engBase.destroy();
      engAwk.destroy();
    }
  });

  // =======================================================================
  // Probe R61: All 5 Flagship Ascended Aspect A & B Combat Mechanics
  // =======================================================================
  await runProbe('Probe R61: All 5 Flagship Ascended Aspect A & B Combat Mechanics', async () => {
    const makeAwkSave = (cardId, aspect) => {
      const sv = createDefaultSave();
      sv.unlockedCards.push(cardId);
      sv.cardLevels[cardId] = 5;
      sv.awakenedCards = [cardId];
      sv.cardAspectChoice = { [cardId]: aspect };
      sv.equippedDeck = [cardId, 'guard', 'squire_trio', 'royal_cleric', 'arrow_rain'];
      return sv;
    };

    // 1. sun_knight (Dawnlight Paladin): Aspect A Solar Cleave (+24 radius, +25% cleave, 2.5s burn) & Aspect B Aegis Bastion (+30% spawn shield + 12% AoE shield pulse on charge)
    {
      const svA = makeAwkSave('sun_knight', 'A');
      const { engine: engA } = createHeadlessEngine(ExpeditionEngine, svA, 'elven_greatwood', 1);
      try {
        engA.pendingSpawns = [];
        engA.units = [];
        const stats = getCardStatsAtLevel('sun_knight', 5);
        engA.spawnPlayerCardUnits('sun_knight', 0, 210, 760, { ...stats, spawnCount: 1 }, true);
        engA.spawnEnemyUnit(0, 'orc');
        engA.spawnEnemyUnit(0, 'orc');
        const [palA, pri, sec] = engA.units;
        pri.x = 210; pri.y = 720; pri.maxHp = 5000; pri.hp = 5000; pri.armorPct = 0;
        sec.x = 210 + stats.splashRadius + 16; sec.y = 720; sec.maxHp = 5000; sec.hp = 5000; sec.armorPct = 0;
        check(palA.splashRadius === stats.splashRadius + 24, `Paladin A splashRadius expected ${stats.splashRadius + 24}, got ${palA.splashRadius}`);
        palA.targetUnitId = pri.id;
        engA.rebuildUnitCaches();
        engA.executeUnitAttack(palA);
        const expCleave = Math.round(palA.damage * 0.65 * 1.25);
        check(
          pri.burnTimer >= 2.49 &&
            sec.burnTimer >= 2.49 &&
            5000 - sec.hp === expCleave,
          `Paladin Aspect A Solar Cleave failed: priBurn=${pri.burnTimer}, secBurn=${sec.burnTimer}, secDmg=${5000 - sec.hp} (exp ${expCleave})`
        );
      } finally {
        engA.destroy();
      }

      const svB = makeAwkSave('sun_knight', 'B');
      const { engine: engB } = createHeadlessEngine(ExpeditionEngine, svB, 'elven_greatwood', 1);
      try {
        engB.pendingSpawns = [];
        engB.units = [];
        const stats = getCardStatsAtLevel('sun_knight', 5);
        engB.spawnPlayerCardUnits('sun_knight', 0, 210, 760, { ...stats, spawnCount: 1 }, true);
        engB.spawnPlayerCardUnits('guard', 0, 260, 760, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
        engB.spawnEnemyUnit(0, 'orc');
        const [palB, ally, foe] = engB.units;
        ally.shieldHp = 0;
        foe.x = 210; foe.y = 720; foe.maxHp = 5000; foe.hp = 5000;
        check(palB.maxShieldHp >= Math.round(palB.maxHp * 0.3), `Paladin B must spawn with >=30% Royal Shield (${palB.maxShieldHp}/${palB.maxHp})`);
        palB.targetUnitId = foe.id;
        engB.rebuildUnitCaches();
        engB.executeUnitAttack(palB);
        const expPulse = Math.round(ally.maxHp * 0.12);
        check(
          ally.shieldHp === expPulse,
          `Paladin Aspect B Aegis Bastion charge pulse expected ally shield=${expPulse}, got ${ally.shieldHp}`
        );
      } finally {
        engB.destroy();
      }
    }

    // 2. elf_archer (Starleaf Ranger): Aspect A Twin-Shot Volley (+1 55% arrow) & Aspect B Piercing Starlance (pierceCap: 2 + +1 bonus Mark)
    {
      const svA = makeAwkSave('elf_archer', 'A');
      const { engine: engA } = createHeadlessEngine(ExpeditionEngine, svA, 'elven_greatwood', 1);
      try {
        engA.pendingSpawns = [];
        engA.units = [];
        engA.projectiles = [];
        engA.spawnPlayerCardUnits('elf_archer', 0, 210, 760, { ...getCardStatsAtLevel('elf_archer', 5), spawnCount: 1 }, true);
        engA.spawnEnemyUnit(0, 'orc');
        engA.spawnEnemyUnit(0, 'orc');
        const [arcA, f1, f2] = engA.units;
        f1.x = 210; f1.y = 650; f1.maxHp = 5000; f1.hp = 5000; f1.armorPct = 0;
        f2.x = 240; f2.y = 650; f2.maxHp = 5000; f2.hp = 5000; f2.armorPct = 0;
        arcA.targetUnitId = f1.id;
        engA.rebuildUnitCaches();
        engA.executeUnitAttack(arcA);
        check(
          engA.projectiles.length === 2 &&
            engA.projectiles[1].damage === Math.round(arcA.damage * 0.55),
          `Starleaf Aspect A must fire 2 arrows (2nd at 55% DMG=${Math.round(arcA.damage * 0.55)}), got count=${engA.projectiles.length}, dmg2=${engA.projectiles[1]?.damage}`
        );
      } finally {
        engA.destroy();
      }

      const svB = makeAwkSave('elf_archer', 'B');
      const { engine: engB } = createHeadlessEngine(ExpeditionEngine, svB, 'elven_greatwood', 1);
      try {
        engB.pendingSpawns = [];
        engB.units = [];
        engB.projectiles = [];
        engB.spawnPlayerCardUnits('elf_archer', 0, 210, 760, { ...getCardStatsAtLevel('elf_archer', 5), spawnCount: 1 }, true);
        engB.spawnEnemyUnit(0, 'orc');
        engB.spawnEnemyUnit(0, 'orc');
        engB.spawnEnemyUnit(0, 'orc');
        const [arcB, f1, f2, f3] = engB.units;
        f1.x = 210; f1.y = 660; f1.maxHp = 5000; f1.hp = 5000; f1.armorPct = 0;
        f2.x = 210; f2.y = 620; f2.maxHp = 5000; f2.hp = 5000; f2.armorPct = 0;
        f3.x = 210; f3.y = 590; f3.maxHp = 5000; f3.hp = 5000; f3.armorPct = 0;
        arcB.targetUnitId = f1.id;
        engB.rebuildUnitCaches();
        engB.executeUnitAttack(arcB);
        check(
          engB.projectiles[0]?.isPiercing === true &&
            engB.projectiles[0]?.pierceCap === 2 &&
            engB.projectiles[0]?.pierceMult === 0.7 &&
            engB.projectiles[0]?.bonusMarks === 1,
          `Starleaf Aspect B projectile snapshot mismatch: ${JSON.stringify(engB.projectiles[0])}`
        );
        engB.updateProjectiles(1.5);
        const expPierce = Math.round(arcB.damage * 0.7);
        check(
          5000 - f1.hp === arcB.damage &&
            5000 - f2.hp === expPierce &&
            5000 - f3.hp === expPierce &&
            f1.markStacks === 2,
          `Starleaf Aspect B pierceCap=2 failed: f1=${5000 - f1.hp}, f2=${5000 - f2.hp}, f3=${5000 - f3.hp}, marks=${f1.markStacks}`
        );
      } finally {
        engB.destroy();
      }
    }

    // 3. spartan_captain (Solar Strategos): Aspect A Sunburst Spear (every 3rd hit 95px 85% DMG + Shatter) & Aspect B Phalanx Bulwark (135px link +12% armor capped 0.65)
    {
      const svA = makeAwkSave('spartan_captain', 'A');
      const { engine: engA } = createHeadlessEngine(ExpeditionEngine, svA, 'elven_greatwood', 1);
      try {
        engA.pendingSpawns = [];
        engA.units = [];
        engA.spawnPlayerCardUnits('spartan_captain', 0, 210, 760, { ...getCardStatsAtLevel('spartan_captain', 5), spawnCount: 1 }, true);
        engA.spawnEnemyUnit(0, 'orc');
        engA.spawnEnemyUnit(0, 'orc');
        const [capA, f1, f2] = engA.units;
        f1.x = 210; f1.y = 720; f1.maxHp = 5000; f1.hp = 5000; f1.armorPct = 0;
        f2.x = 290; f2.y = 720; f2.maxHp = 5000; f2.hp = 5000; f2.armorPct = 0;
        capA.targetUnitId = f1.id;
        engA.rebuildUnitCaches();

        engA.executeUnitAttack(capA);
        engA.executeUnitAttack(capA);
        check(f2.hp === 5000 && f2.shatterTimer === 0, 'Sunburst Spear must NOT trigger on hits 1 or 2');
        engA.executeUnitAttack(capA);
        const expWave = Math.round(Math.round(capA.damage * 0.85) * 1.2);
        check(
          5000 - f2.hp === expWave && f2.shatterTimer >= 2.99,
          `Strategos Aspect A 3rd hit Sunburst Spear expected ${expWave} dmg & 3s shatter, got dmg=${5000 - f2.hp}, shatter=${f2.shatterTimer}`
        );
      } finally {
        engA.destroy();
      }

      const svB = makeAwkSave('spartan_captain', 'B');
      const { engine: engB } = createHeadlessEngine(ExpeditionEngine, svB, 'elven_greatwood', 1);
      try {
        engB.pendingSpawns = [];
        engB.units = [];
        engB.spawnPlayerCardUnits('spartan_captain', 0, 210, 760, { ...getCardStatsAtLevel('spartan_captain', 5), spawnCount: 1 }, true);
        engB.spawnPlayerCardUnits('spartan_hoplites', 0, 335, 760, { ...getCardStatsAtLevel('spartan_hoplites', 1), spawnCount: 1 }, true);
        const [capB, hop] = engB.units;
        engB.phalanxUpdateTimer = 0.01;
        engB.rebuildUnitCaches();
        engB.updateUnits(0.05);
        check(
          capB.phalanxLinked === true && hop.phalanxLinked === true,
          `Strategos Aspect B must link phalanx at 125px (<= 135px), got cap=${capB.phalanxLinked}, hop=${hop.phalanxLinked}`
        );
        const baseHopArmor = hop.armorPct;
        const effArmor = engB.getEffectiveArmor(hop);
        check(
          Math.abs(effArmor - Math.min(0.65, baseHopArmor + 0.12)) < 1e-6,
          `Strategos Aspect B Phalanx Bulwark expected +0.12 armor (${Math.min(0.65, baseHopArmor + 0.12)}), got ${effArmor}`
        );
      } finally {
        engB.destroy();
      }
    }

    // 4. orc_brute (Ironjaw Juggernaut): Aspect A Earthshaker Slam (3rd hit 88px 75% DMG + 0.6s stun + 1.4x KB) & Aspect B Bloodfury War-Chief (spawn Rampage=1 + non-stacking +12% AtkSpd aura)
    {
      const svA = makeAwkSave('orc_brute', 'A');
      const { engine: engA } = createHeadlessEngine(ExpeditionEngine, svA, 'elven_greatwood', 1);
      try {
        engA.pendingSpawns = [];
        engA.units = [];
        engA.spawnPlayerCardUnits('orc_brute', 0, 210, 760, { ...getCardStatsAtLevel('orc_brute', 5), spawnCount: 1 }, true);
        engA.spawnEnemyUnit(0, 'orc');
        engA.spawnEnemyUnit(0, 'orc');
        const [jugA, f1, f2] = engA.units;
        f1.x = 210; f1.y = 720; f1.maxHp = 5000; f1.hp = 5000; f1.armorPct = 0;
        f2.x = 295; f2.y = 720; f2.maxHp = 5000; f2.hp = 5000; f2.armorPct = 0; f2.stunTimer = 0; f2.kbVx = 0;
        jugA.targetUnitId = f1.id;
        engA.rebuildUnitCaches();

        engA.executeUnitAttack(jugA);
        engA.executeUnitAttack(jugA);
        check(f2.hp === 5000 && f2.stunTimer === 0, 'Earthshaker Slam must NOT trigger on hits 1 or 2');
        engA.executeUnitAttack(jugA);
        const expSlam = Math.round(jugA.damage * 0.75);
        check(
          5000 - f2.hp === expSlam && f2.stunTimer >= 0.59 && f2.kbVx > 0,
          `Juggernaut Aspect A Earthshaker Slam expected ${expSlam} dmg, >=0.6s stun & KB, got dmg=${5000 - f2.hp}, stun=${f2.stunTimer}, kbVx=${f2.kbVx}`
        );
      } finally {
        engA.destroy();
      }

      const svB = makeAwkSave('orc_brute', 'B');
      const { engine: engB } = createHeadlessEngine(ExpeditionEngine, svB, 'elven_greatwood', 1);
      const { engine: engB1 } = createHeadlessEngine(ExpeditionEngine, svB, 'elven_greatwood', 1);
      try {
        engB.pendingSpawns = [];
        engB.units = [];
        // Spawn 2 Ironjaw Juggernauts (Aspect B) + 1 crossbow ally within 135px
        engB.spawnPlayerCardUnits('orc_brute', 0, 210, 760, { ...getCardStatsAtLevel('orc_brute', 5), spawnCount: 1 }, true);
        engB.spawnPlayerCardUnits('orc_brute', 0, 220, 760, { ...getCardStatsAtLevel('orc_brute', 5), spawnCount: 1 }, true);
        engB.spawnPlayerCardUnits('crossbow', 0, 260, 760, { ...getCardStatsAtLevel('crossbow', 1), spawnCount: 1 }, true);
        const [jugB1, _jugB2, xbow] = engB.units;
        check(jugB1.rampageStacks === 1, `Juggernaut Aspect B must spawn with rampageStacks=1, got ${jugB1.rampageStacks}`);
        engB.phalanxUpdateTimer = 0.01;
        engB.rebuildUnitCaches();
        engB.updateUnits(0.05);
        check(
          (xbow.juggernautAuraTimer ?? 0) > 0,
          `Juggernaut Aspect B must refresh juggernautAuraTimer on nearby Orc ally`
        );
        // Non-stacking verification: compare 2 Juggernauts vs 1 Juggernaut attackCd on completion
        xbow.state = 'attack';
        xbow.attackElapsed = xbow.attackDuration;
        xbow.attackHitDealt = true;
        engB.updateUnits(0.01);
        const cdWithTwoJugs = xbow.attackCd;

        engB1.pendingSpawns = [];
        engB1.units = [];
        engB1.spawnPlayerCardUnits('orc_brute', 0, 210, 760, { ...getCardStatsAtLevel('orc_brute', 5), spawnCount: 1 }, true);
        engB1.spawnPlayerCardUnits('crossbow', 0, 260, 760, { ...getCardStatsAtLevel('crossbow', 1), spawnCount: 1 }, true);
        const [_j1, xbow1] = engB1.units;
        engB1.phalanxUpdateTimer = 0.01;
        engB1.rebuildUnitCaches();
        engB1.updateUnits(0.05);
        xbow1.state = 'attack';
        xbow1.attackElapsed = xbow1.attackDuration;
        xbow1.attackHitDealt = true;
        engB1.updateUnits(0.01);
        const cdWithOneJug = xbow1.attackCd;
        const expCdSingleAura = Math.max(0.08, (xbow.attackCooldown - xbow.attackDuration * 0.65) / 1.12);
        check(
          Math.abs(cdWithTwoJugs - cdWithOneJug) < 1e-6 &&
            Math.abs(cdWithTwoJugs - expCdSingleAura) < 1e-6,
          `Juggernaut Aspect B aura must NOT double-stack across 2 War-Chiefs (two=${cdWithTwoJugs.toFixed(4)}, one=${cdWithOneJug.toFixed(4)}, exp=${expCdSingleAura.toFixed(4)})`
        );
      } finally {
        engB.destroy();
        engB1.destroy();
      }
    }

    // 5. wiz_pyro (Archmage of the Pyre): Aspect A Chain Inferno (2 chains 50% DMG + 2.5s burn) & Aspect B Phoenix Nova (3-Orb isEmpoweredPyro 85px +12% ally heal + 3.5s burn)
    {
      const svA = makeAwkSave('wiz_pyro', 'A');
      const { engine: engA } = createHeadlessEngine(ExpeditionEngine, svA, 'elven_greatwood', 1);
      try {
        engA.pendingSpawns = [];
        engA.units = [];
        engA.projectiles = [];
        engA.spawnPlayerCardUnits('wiz_pyro', 0, 210, 760, { ...getCardStatsAtLevel('wiz_pyro', 5), spawnCount: 1 }, true);
        engA.spawnEnemyUnit(0, 'orc');
        engA.spawnEnemyUnit(0, 'orc');
        engA.spawnEnemyUnit(0, 'orc');
        const [pyroA, pri, n1, n2] = engA.units;
        pri.x = 210; pri.y = 660; pri.maxHp = 5000; pri.hp = 5000; pri.armorPct = 0;
        n1.x = 290; n1.y = 660; n1.maxHp = 5000; n1.hp = 5000; n1.armorPct = 0;
        n2.x = 310; n2.y = 660; n2.maxHp = 5000; n2.hp = 5000; n2.armorPct = 0;
        pyroA.targetUnitId = pri.id;
        engA.rebuildUnitCaches();
        engA.executeUnitAttack(pyroA);
        check(
          engA.projectiles[0]?.chainCount === 2 && engA.projectiles[0]?.chainDmgMult === 0.5,
          `Archmage Aspect A projectile must set chainCount=2, chainDmgMult=0.5`
        );
        engA.updateProjectiles(1.5);
        const expChain = Math.round(pyroA.damage * 0.5);
        check(
          5000 - n1.hp === expChain &&
            5000 - n2.hp === expChain &&
            pri.burnTimer >= 2.49 &&
            n1.burnTimer >= 2.49 &&
            n2.burnTimer >= 2.49,
          `Archmage Aspect A Chain Inferno failed: n1=${5000 - n1.hp}, n2=${5000 - n2.hp} (exp ${expChain}), burns=${pri.burnTimer}/${n1.burnTimer}/${n2.burnTimer}`
        );
      } finally {
        engA.destroy();
      }

      const svB = makeAwkSave('wiz_pyro', 'B');
      const { engine: engB } = createHeadlessEngine(ExpeditionEngine, svB, 'elven_greatwood', 1);
      try {
        engB.pendingSpawns = [];
        engB.units = [];
        engB.projectiles = [];
        engB.spawnPlayerCardUnits('wiz_pyro', 0, 210, 760, { ...getCardStatsAtLevel('wiz_pyro', 5), spawnCount: 1 }, true);
        engB.spawnPlayerCardUnits('guard', 0, 230, 670, { ...getCardStatsAtLevel('guard', 1), spawnCount: 1 }, true);
        engB.spawnEnemyUnit(0, 'orc');
        const [pyroB, ally, foe] = engB.units;
        ally.hp = 10;
        foe.x = 210; foe.y = 660; foe.maxHp = 5000; foe.hp = 5000; foe.armorPct = 0; foe.burnTimer = 0;
        pyroB.arcaneCharges = 3;
        pyroB.targetUnitId = foe.id;
        engB.rebuildUnitCaches();
        engB.executeUnitAttack(pyroB);
        check(
          engB.projectiles[0]?.isEmpoweredPyro === true,
          'Archmage Aspect B 3-Orb cast must stamp isEmpoweredPyro === true'
        );
        engB.updateProjectiles(1.5);
        const expHeal = ally.maxHp * 0.12;
        check(
          Math.abs((ally.hp - 10) - expHeal) < 0.05 && foe.burnTimer >= 3.49,
          `Archmage Aspect B Phoenix Nova expected ally heal=${expHeal.toFixed(2)} & foe burn>=3.5s, got heal=${(ally.hp - 10).toFixed(2)}, burn=${foe.burnTimer}`
        );
      } finally {
        engB.destroy();
      }
    }
  });

  // =======================================================================
  // Probe R62: Projectile Spell Travel Delays, Scaling Shadows, Synced Audio & 68-WAV Compliance
  // =======================================================================
  await runProbe('Probe R62: Projectile Spell Travel Delays, Scaling Shadows, Synced Audio & 68-WAV Compliance', async () => {
    const SPELL_TRAVEL_DELAYS = engineMod.SPELL_TRAVEL_DELAYS;
    check(
      SPELL_TRAVEL_DELAYS &&
        SPELL_TRAVEL_DELAYS.arrow_rain === 0.3 &&
        SPELL_TRAVEL_DELAYS.elf_volley === 0.35 &&
        SPELL_TRAVEL_DELAYS.barrel_roll === 0.55 &&
        SPELL_TRAVEL_DELAYS.wiz_fireball === 1.2 &&
        SPELL_TRAVEL_DELAYS.frost_nova === 0 &&
        SPELL_TRAVEL_DELAYS.spartan_flare === 0,
      `SPELL_TRAVEL_DELAYS mismatch: ${JSON.stringify(SPELL_TRAVEL_DELAYS)}`
    );

    const windups = [];
    const impacts = [];
    const savedWindup = soundEngine.playSpellWindup;
    const savedImpact = soundEngine.playSpellImpact;
    soundEngine.playSpellWindup = (cardId, speedScale) => windups.push({ cardId, speedScale });
    soundEngine.playSpellImpact = (cardId) => impacts.push(cardId);

    const sv = createDefaultSave();
    sv.equippedDeck = ['arrow_rain', 'elf_volley', 'barrel_roll', 'wiz_fireball', 'frost_nova', 'spartan_flare', 'guard', 'squire_trio'];
    const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
    try {
      const resetTestArena = () => {
        engine.pendingSpawns = [];
        engine.units = [];
        engine.projectiles = [];
        engine.pendingSpellImpacts = [];
        engine.pendingEchoSpells = [];
        engine.dropVfx = [];
        engine.bannerZones = [];
        engine.ownedPerks.clear();
        engine.spawnEnemyUnit(0, 'orc');
        const foe = engine.units[0];
        foe.x = 210;
        foe.y = 620;
        foe.maxHp = 5000;
        foe.hp = 5000;
        foe.armorPct = 0;
        foe.stunTimer = 999;
        foe.slowTimer = 0;
        foe.slowFactor = 0;
        foe.markStacks = 0;
        foe.burnTimer = 0;
        foe.burnDps = 0;
        foe.shatterTimer = 0;
        engine.rebuildUnitCaches();
        windups.length = 0;
        impacts.length = 0;
        return foe;
      };

      // (a) + (c) Zero premature damage at t=0.05s / mid-flight & delayed resolution for all 4 projectile spells
      const delayedCases = [
        {
          cardId: 'arrow_rain',
          delay: 0.3,
          verifyEffect: (foe) => {
            check(foe.slowTimer > 0 && foe.slowFactor > 0, `arrow_rain must apply slow on impact (timer=${foe.slowTimer}, factor=${foe.slowFactor})`);
          },
        },
        {
          cardId: 'elf_volley',
          delay: 0.35,
          verifyEffect: (foe) => {
            check(foe.markStacks >= 2, `elf_volley must apply markStacks >= 2 on impact (got ${foe.markStacks})`);
          },
        },
        {
          cardId: 'barrel_roll',
          delay: 0.55,
          verifyEffect: () => {
            const gobs = engine.units.filter((u) => u.team === 'player' && u.cardId === 'goblin_swarm');
            check(gobs.length >= 2, `barrel_roll must spawn Goblin Squad on impact (got ${gobs.length})`);
          },
        },
        {
          cardId: 'wiz_fireball',
          delay: 1.2,
          verifyEffect: (foe) => {
            const hasEmber = engine.bannerZones.some((bz) => bz.kind === 'ember');
            check(foe.burnTimer > 0 && foe.burnDps > 0 && hasEmber, `wiz_fireball must apply burn & ember bannerZone on impact (burn=${foe.burnTimer}/${foe.burnDps}, ember=${hasEmber})`);
          },
        },
      ];

      for (const tc of delayedCases) {
        const foe = resetTestArena();
        const stats = getCardStatsAtLevel(tc.cardId, 1);
        engine.castSpellCard(tc.cardId, 210, 620, stats);

        check(
          windups.some((w) => w.cardId === tc.cardId) && !impacts.includes(tc.cardId),
          `${tc.cardId}: playSpellWindup must fire on cast without premature playSpellImpact`
        );
        check(
          foe.hp === 5000 && engine.pendingSpellImpacts.length === 1,
          `${tc.cardId}: cast must queue pendingSpellImpacts with 0 instant damage (hp=${foe.hp})`
        );

        // t=0.05s check
        stepSim(engine, 0.05, 0.05);
        check(
          foe.hp === 5000 && !impacts.includes(tc.cardId),
          `${tc.cardId}: must deal 0 damage at t=0.05s (hp=${foe.hp})`
        );
        if (tc.cardId === 'barrel_roll') {
          check(
            engine.units.filter((u) => u.team === 'player').length === 0,
            'barrel_roll: must spawn 0 Goblin units at t=0.05s'
          );
        }

        // Mid-flight check (~50% of travel delay)
        const midExtra = Number(Math.max(0.05, Math.floor((tc.delay * 0.45) / 0.05) * 0.05).toFixed(2));
        if (0.05 + midExtra < tc.delay - 0.02) {
          stepSim(engine, midExtra, 0.05);
          check(
            foe.hp === 5000 && !impacts.includes(tc.cardId),
            `${tc.cardId}: must deal 0 premature damage mid-flight at ${(0.05 + midExtra).toFixed(2)}s/${tc.delay}s (hp=${foe.hp})`
          );
          if (tc.cardId === 'barrel_roll') {
            check(
              engine.units.filter((u) => u.team === 'player').length === 0,
              'barrel_roll: must spawn 0 Goblin units mid-flight'
            );
          }
        }

        // Step past remaining delay to resolve
        const remaining = tc.delay - (0.05 + (0.05 + midExtra < tc.delay - 0.02 ? midExtra : 0)) + 0.08;
        stepSim(engine, remaining, 0.05);
        const dmgDealt = 5000 - foe.hp;
        const dmgOk =
          tc.cardId === 'wiz_fireball'
            ? dmgDealt >= stats.damage && dmgDealt <= stats.damage + 15
            : dmgDealt === stats.damage;
        check(
          dmgOk &&
            impacts.filter((id) => id === tc.cardId).length === 1 &&
            engine.pendingSpellImpacts.length === 0,
          `${tc.cardId}: expected ${stats.damage} delayed damage & exactly 1 playSpellImpact after ${tc.delay}s (dmg=${dmgDealt}, impacts=${JSON.stringify(impacts)})`
        );
        tc.verifyEffect(foe);
      }

      // (b) Monotonic scaling shadow progression for wiz_fireball & barrel_roll + drawDropShadows execution
      const makeSpyCtx = () => {
        const base = createMockContext2D();
        let filterAccessed = false;
        const ellipseRadii = [];
        const proxy = new Proxy(base, {
          get(target, prop) {
            if (prop === 'filter') {
              filterAccessed = true;
            }
            if (prop === 'ellipse') {
              return (_x, _y, rx) => ellipseRadii.push(rx);
            }
            if (prop in target) return target[prop];
            return () => {};
          },
          set(target, prop, value) {
            if (prop === 'filter') {
              filterAccessed = true;
            }
            target[prop] = value;
            return true;
          },
        });
        return {
          ctx2d: proxy,
          getFilterAccessed: () => filterAccessed,
          ellipseRadii,
        };
      };

      for (const shadowCase of [
        { cardId: 'wiz_fireball', kind: 'meteor', steps: [0.2, 0.2, 0.2, 0.2] },
        { cardId: 'barrel_roll', kind: 'keg', steps: [0.1, 0.1, 0.1, 0.1] },
      ]) {
        resetTestArena();
        engine.castSpellCard(shadowCase.cardId, 210, 620, getCardStatsAtLevel(shadowCase.cardId, 1));
        const d0 = engine.dropVfx.find((d) => d.kind === shadowCase.kind);
        check(
          Boolean(d0 && d0.showShadow === true && d0.duration > 0),
          `${shadowCase.cardId}: must spawn dropVfx (${shadowCase.kind}) with showShadow=true`
        );
        const ratios = [];
        const spy = makeSpyCtx();
        for (const dtStep of shadowCase.steps) {
          stepSim(engine, dtStep, 0.05);
          const dNow = engine.dropVfx.find((d) => d.kind === shadowCase.kind);
          if (dNow) {
            ratios.push(dNow.elapsed / dNow.duration);
          }
          let drawThrew = null;
          try {
            engine.drawDropShadows(spy.ctx2d);
          } catch (err) {
            drawThrew = err;
          }
          check(drawThrew === null, `${shadowCase.cardId}: drawDropShadows threw: ${drawThrew}`);
        }
        const monotonicRatios =
          ratios.length === shadowCase.steps.length &&
          ratios.every((r, idx) => r > 0 && r < 1 && (idx === 0 || r > ratios[idx - 1]));
        const monotonicRadii =
          spy.ellipseRadii.length === shadowCase.steps.length &&
          spy.ellipseRadii.every((rx, idx) => idx === 0 || rx > spy.ellipseRadii[idx - 1]);
        check(
          monotonicRatios && monotonicRadii && !spy.getFilterAccessed(),
          `${shadowCase.cardId}: expected monotonic shadow progress & radius without ctx.filter (ratios=${JSON.stringify(ratios)}, radii=${JSON.stringify(spy.ellipseRadii)}, filter=${spy.getFilterAccessed()})`
        );
      }

      // (d) Instant (0.00s) resolution for frost_nova and spartan_flare
      {
        const foe = resetTestArena();
        const frostStats = getCardStatsAtLevel('frost_nova', 1);
        engine.castSpellCard('frost_nova', 210, 620, frostStats);
        check(
          5000 - foe.hp === frostStats.damage &&
            foe.stunTimer > 0 &&
            foe.slowTimer > 0 &&
            engine.pendingSpellImpacts.length === 0 &&
            impacts.includes('frost_nova'),
          `frost_nova must resolve instantly at 0.00s (dmg=${5000 - foe.hp}, stun=${foe.stunTimer}, slow=${foe.slowTimer})`
        );

        const foe2 = resetTestArena();
        const flareStats = getCardStatsAtLevel('spartan_flare', 1);
        engine.castSpellCard('spartan_flare', 210, 620, flareStats);
        check(
          5000 - foe2.hp === flareStats.damage &&
            foe2.stunTimer > 0 &&
            foe2.shatterTimer > 0 &&
            engine.pendingSpellImpacts.length === 0 &&
            impacts.includes('spartan_flare'),
          `spartan_flare must resolve instantly at 0.00s (dmg=${5000 - foe2.hp}, stun=${foe2.stunTimer}, shatter=${foe2.shatterTimer})`
        );
      }

      // (e) Clean wave-clear cancellation on onWaveCleared() and startWave() with zero leaked damage
      {
        resetTestArena();
        engine.castSpellCard('wiz_fireball', 210, 620, getCardStatsAtLevel('wiz_fireball', 1));
        engine.castSpellCard('barrel_roll', 210, 620, getCardStatsAtLevel('barrel_roll', 1));
        check(
          engine.pendingSpellImpacts.length === 2 && engine.dropVfx.length === 2,
          `Expected 2 queued impacts & dropVfx before onWaveCleared, got impacts=${engine.pendingSpellImpacts.length}, dropVfx=${engine.dropVfx.length}`
        );
        engine.onWaveCleared(false);
        check(
          engine.pendingSpellImpacts.length === 0 && engine.dropVfx.length === 0,
          `onWaveCleared() must clear pendingSpellImpacts & dropVfx (impacts=${engine.pendingSpellImpacts.length}, dropVfx=${engine.dropVfx.length})`
        );

        // Now queue again, call beginWave(2), spawn a fresh wave-2 enemy, and step 1.5s
        engine.phase = 'wave';
        engine.castSpellCard('wiz_fireball', 210, 620, getCardStatsAtLevel('wiz_fireball', 1));
        engine.castSpellCard('barrel_roll', 210, 620, getCardStatsAtLevel('barrel_roll', 1));
        engine.beginWave(2);
        check(
          engine.pendingSpellImpacts.length === 0 && engine.dropVfx.length === 0,
          `beginWave() must clear pendingSpellImpacts & dropVfx (impacts=${engine.pendingSpellImpacts.length}, dropVfx=${engine.dropVfx.length})`
        );
        engine.pendingSpawns = [];
        engine.units = [];
        engine.spawnEnemyUnit(0, 'orc');
        const w2Foe = engine.units[0];
        w2Foe.x = 210;
        w2Foe.y = 620;
        w2Foe.maxHp = 5000;
        w2Foe.hp = 5000;
        w2Foe.stunTimer = 999;
        engine.rebuildUnitCaches();
        impacts.length = 0;
        stepSim(engine, 1.5, 0.05);
        check(
          w2Foe.hp === 5000 && impacts.length === 0,
          `Cancelled wave-1 spells must leak 0 damage or impact SFX into wave 2 (hp=${w2Foe.hp}, impacts=${JSON.stringify(impacts)})`
        );
      }

      // (e2) Exact tick timing for asc_wiz_arcane_echo + wiz_fireball (echoed spell must not double-tick on spawn frame)
      {
        const foe = resetTestArena();
        engine.ownedPerks.set('asc_wiz_arcane_echo', 1);
        engine.castSpellCard('wiz_fireball', 210, 620, getCardStatsAtLevel('wiz_fireball', 1));
        // 24 ticks of 0.05s -> t = 1.20s: original impact resolves, echo fireball casts & stays at delay=1.20s
        for (let t = 0; t < 24; t++) stepSim(engine, 0.05, 0.05);
        check(
          impacts.length === 1 &&
            engine.pendingEchoSpells.length === 0 &&
            engine.pendingSpellImpacts.length === 1 &&
            engine.dropVfx.length === 1,
          `asc_wiz_arcane_echo + wiz_fireball at t=1.20s (24 ticks): expected 1 impact & queued echo (impacts=${impacts.length}, echo=${engine.pendingEchoSpells.length}, pending=${engine.pendingSpellImpacts.length}, dropVfx=${engine.dropVfx.length})`
        );
        // 23 more ticks -> t = 2.35s (47 ticks, 1.15s after echo cast): echoed fireball still in flight
        for (let t = 0; t < 23; t++) stepSim(engine, 0.05, 0.05);
        check(
          impacts.length === 1 &&
            engine.pendingSpellImpacts.length === 1 &&
            engine.dropVfx.length === 1,
          `asc_wiz_arcane_echo + wiz_fireball at t=2.35s (47 ticks): echoed fireball must still be in flight (impacts=${impacts.length}, pending=${engine.pendingSpellImpacts.length}, dropVfx=${engine.dropVfx.length})`
        );
        // 1 more tick -> t = 2.40s (48 ticks, 1.20s after echo cast): echoed fireball resolves
        stepSim(engine, 0.05, 0.05);
        check(
          impacts.length === 2 &&
            engine.pendingSpellImpacts.length === 0 &&
            engine.dropVfx.length === 0 &&
            foe.hp < 5000,
          `asc_wiz_arcane_echo + wiz_fireball at t=2.40s (48 ticks): echoed fireball must resolve (impacts=${impacts.length}, pending=${engine.pendingSpellImpacts.length}, dropVfx=${engine.dropVfx.length}, hp=${foe.hp})`
        );
      }
    } finally {
      soundEngine.playSpellWindup = savedWindup;
      soundEngine.playSpellImpact = savedImpact;
      engine.destroy();
    }

    // (f) Validate all 68 WAV files in public/audio/ on disk + 17 locked SHA-256 + UI size + tight durations
    const crypto = await import('node:crypto');
    const audioDir = path.join(ROOT_DIR, 'public/audio');
    const wavFiles = (await fs.readdir(audioDir)).filter((f) => /\.wav$/i.test(f)).sort();
    check(wavFiles.length === 68, `Expected exactly 68 .wav files in public/audio/, got ${wavFiles.length}`);

    for (const [key, relPath] of Object.entries(BUNDLED_SFX_FILES)) {
      const base = path.basename(String(relPath));
      check(wavFiles.includes(base), `BUNDLED_SFX_FILES.${key} (${base}) missing from public/audio/`);
    }

    const lockedSha256 = {
      'sfx_fanfare_victory.wav': '0afb8faff1f9aa061e623d3e5279bea175cf90093dd9d62f0bf569ed79c9fb3e',
      'sfx_fanfare_defeat.wav': 'f94d935be586958d21b85f70d316329d924f3bbce8463a8606763b3b123912b5',
      'sfx_horn_wave.wav': '47d46727591f725e3192a4e93a32a2d35445acbd54a40a2d82c8a4cd9f900b46',
      'sfx_horn_boss.wav': '4687cac5047f2a8f43da5baa1edfee93f031b173fa0483a6305cfc5b6a2fb0e4',
      'sfx_overtime_horn.wav': '103d336fdac7ab99836d1b405e3951ae5561432ee1d8425d0287e2f10dc74ee2',
      'sfx_jingle_boon.wav': 'aaea7551e98127f4122ca876e925bcf2308768b3f3ffb7cf66632ea57201bffb',
      'sfx_jingle_boon_rare.wav': '9e6bf92387832cfe6b64946f0ec1e07645fc79271a6a6d6690956226836ee7b0',
      'sfx_jingle_boon_heroic.wav': 'b99f4c2d57f52dc142e9d41758f3ebe870251f2d795c31825274de79d01f5681',
      'sfx_jingle_upgrade.wav': '4be423062dac0c4fcb2820fdeaa5af6a07aad316ef372df14c86cf9e46ed79d5',
      'sfx_chest_relic.wav': '28aee5d8804a4208b938945f47efc14cdbda7205356884d3725364ea69e9c0cd',
      'sfx_trade_coins.wav': '2ccb715f71e0e6fb0a781a98f358b359762ddffb0557a781d92776d3254106a6',
      'sfx_mana_ready.wav': '440a88ad7e159f486d657b27fe75ad93ac4cbc7b385cb4c058886e0fb7cfc176',
      'sfx_tower_collapse.wav': '90262c72c748fb839367992346beb47a95c5292afb84f2aa1c1e4c1bf0850fca',
      'sfx_sheep_baa.wav': 'fb20c52c5e83f3b117f591087b536ccd0cca2844531e9022a60c78f8b01ab6f8',
      'sfx_chicken_cluck.wav': '3fe66f47e577c8ffc4d5e955fdbae03a3344967375241ad9ea4d6ef96c5eea8c',
      'sfx_villager_poke.wav': 'da84e66b81e4e2d609a4f930f172ae45130821f61ec00b43b93f77789ec03fe0',
      'sfx_villager_poke_f.wav': '2b04bbec937163f981aa4a34ca366d8273e79f8e5879911fe2468889bec046b2',
    };

    const uiCompactFiles = new Set(['sfx_ui_click.wav', 'sfx_ui_deny.wav', 'sfx_scroll_open.wav']);
    const tightDurationFiles = new Set([
      'sfx_hit_wood.wav',
      'sfx_hit_stone.wav',
      'sfx_hit_armor.wav',
      'sfx_heavy_slam.wav',
      'sfx_attack_blunt.wav',
    ]);

    for (const file of wavFiles) {
      const buf = await fs.readFile(path.join(audioDir, file));
      if (file in lockedSha256) {
        const hash = crypto.createHash('sha256').update(buf).digest('hex');
        check(hash === lockedSha256[file], `Locked WAV ${file} SHA-256 mismatch: got ${hash}, expected ${lockedSha256[file]}`);
      }

      const riff = buf.toString('ascii', 0, 4);
      const wave = buf.toString('ascii', 8, 12);
      let fmt = 0;
      let channels = 0;
      let sampleRate = 0;
      let bitsPerSample = 0;
      let dataOffset = -1;
      let dataSize = 0;

      let off = 12;
      while (off + 8 <= buf.length) {
        const id = buf.toString('ascii', off, off + 4);
        const size = buf.readUInt32LE(off + 4);
        const body = off + 8;
        if (id === 'fmt ' && size >= 16 && body + 16 <= buf.length) {
          fmt = buf.readUInt16LE(body);
          channels = buf.readUInt16LE(body + 2);
          sampleRate = buf.readUInt32LE(body + 4);
          bitsPerSample = buf.readUInt16LE(body + 14);
        } else if (id === 'data') {
          dataOffset = body;
          dataSize = Math.min(size, buf.length - body);
        }
        off = body + size + (size % 2);
      }

      let peak = 0;
      if (dataOffset >= 0 && dataSize >= 2) {
        const numSamples = Math.floor(dataSize / 2);
        for (let i = 0; i < numSamples; i++) {
          const s = Math.abs(buf.readInt16LE(dataOffset + i * 2)) / 32768;
          if (s > peak) peak = s;
        }
      }
      const durationSec = dataSize > 0 && sampleRate > 0 ? dataSize / 2 / sampleRate : 0;

      check(
        riff === 'RIFF' &&
          wave === 'WAVE' &&
          fmt === 1 &&
          channels === 1 &&
          sampleRate === 22050 &&
          bitsPerSample === 16 &&
          peak >= 0.78 &&
          peak <= 0.9,
        `WAV ${file} compliance failed (riff=${riff}/${wave}, fmt=${fmt}, ch=${channels}, sr=${sampleRate}, bits=${bitsPerSample}, peak=${peak.toFixed(4)})`
      );

      if (uiCompactFiles.has(file)) {
        check(
          buf.length >= 5120 && buf.length <= 9216,
          `Core UI WAV ${file} expected size in [5120, 9216] bytes (<= 10 KiB), got ${buf.length}`
        );
      }
      if (tightDurationFiles.has(file)) {
        check(
          durationSec > 0 && durationSec <= 0.34,
          `Tight combat/impact WAV ${file} expected duration <= 0.34s, got ${durationSec.toFixed(4)}s`
        );
      }
    }
  });

  // =======================================================================
  // Probe R63: Beat-Locked Music Loop Points, Arrow/Starfall Early Sync & Lane Warning Dedup
  // =======================================================================
  await runProbe('Probe R63: Beat-Locked Music Loop Points, Arrow/Starfall Early Sync & Lane Warning Dedup', async () => {
    const modes = ['castle', 'crownward', 'sylvan', 'solar', 'orcs', 'pyre'];
    check(MUSIC_LOOP_POINTS && typeof MUSIC_LOOP_POINTS === 'object', 'MUSIC_LOOP_POINTS must be exported from audio.ts');
    for (const m of modes) {
      const cfg = MUSIC_LOOP_POINTS[m];
      check(
        Boolean(cfg) &&
          cfg.fadeSec > 0 &&
          cfg.startOffsetSec >= cfg.fadeSec &&
          cfg.endOffsetSec - cfg.startOffsetSec >= 35,
        `Invalid MUSIC_LOOP_POINTS[${m}]: ${JSON.stringify(cfg)}`
      );
    }

    // 1. Test prepareSeamlessMusicEntry(mock100s, 'sylvan')
    const sr = 22050;
    const totalSamples = sr * 100;
    const leadPad = Math.round(sr * 0.1);
    const tailPad = Math.round(sr * 0.1);
    const ch0 = new Float32Array(totalSamples);
    const ch1 = new Float32Array(totalSamples);
    for (let i = leadPad; i < totalSamples - tailPad; i++) {
      // Constant-phase sinusoid so loop seam correlation is ~+1.0 and RMS is flat
      const s = 0.2 * Math.sin((2 * Math.PI * 220 * i) / sr);
      ch0[i] = s;
      ch1[i] = s;
    }
    const syl = MUSIC_LOOP_POINTS.sylvan;
    const startIdx = Math.ceil(leadPad / 64) * 64;
    const loopStartIdx = startIdx + Math.round(sr * syl.startOffsetSec);
    const loopEndIdx = startIdx + Math.round(sr * syl.endOffsetSec);
    const fadeLen = Math.floor(sr * syl.fadeSec);
    const snapIntroSample = ch0[startIdx + 1000];
    const snapPreLoopSample = ch0[loopStartIdx - 1];
    const snapTailFadeStart = ch0[loopEndIdx - fadeLen - 1];

    const mock100s = {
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
        throw new Error('createBuffer must NOT be called');
      },
    };
    try {
      const entry = soundEngine.prepareSeamlessMusicEntry(mock100s, 'sylvan');
      check(createBufferCalls === 0, `Expected 0 createBuffer calls, got ${createBufferCalls}`);
      check(entry.buffer === mock100s, 'Must reuse raw AudioBuffer reference zero-copy');
      check(
        typeof entry.introStart === 'number' && entry.introStart >= 0 && entry.introStart < 0.2,
        `Expected introStart < 0.2s, got ${entry.introStart}`
      );
      const loopLen = entry.loopEnd - entry.loopStart;
      check(
        Math.abs(loopLen - (syl.endOffsetSec - syl.startOffsetSec)) < 0.01,
        `Expected loopLen ~${(syl.endOffsetSec - syl.startOffsetSec).toFixed(3)}s, got ${loopLen.toFixed(4)}s`
      );
      check(
        ch0[startIdx + 1000] === snapIntroSample && ch0[loopStartIdx - 1] === snapPreLoopSample,
        'First-pass region [introStart .. loopStart] must remain 100% untouched'
      );
      // Sample-exact continuity into loopStart and smooth start of tail fade
      const seamStep = Math.abs(ch0[loopEndIdx - 1] - ch0[loopStartIdx]);
      const fadeEntryStep = Math.abs(ch0[loopEndIdx - fadeLen] - snapTailFadeStart);
      check(
        seamStep < 0.05 && fadeEntryStep < 0.05,
        `Expected smooth seam/fade continuity (seamStep=${seamStep.toFixed(4)}, fadeEntryStep=${fadeEntryStep.toFixed(4)})`
      );
      // Flat RMS across crossfade vs before crossfade
      let preSq = 0;
      let fadeSq = 0;
      for (let i = 0; i < fadeLen; i += 8) {
        const p = ch0[loopStartIdx - fadeLen + i];
        const f = ch0[loopEndIdx - fadeLen + i];
        preSq += p * p;
        fadeSq += f * f;
      }
      const preRms = Math.sqrt(preSq / (fadeLen / 8));
      const fadeRms = Math.sqrt(fadeSq / (fadeLen / 8));
      check(
        Math.abs(fadeRms - preRms) / Math.max(1e-6, preRms) < 0.12,
        `Expected flat RMS across crossfade (pre=${preRms.toFixed(4)}, fade=${fadeRms.toFixed(4)})`
      );
    } finally {
      soundEngine.ctx = prevCtx;
    }

    // 2. Verify SPELL_IMPACT_SFX_LEAD, staggered volley durations, single impact SFX, and wave-clear cancel
    const leadMap = engineMod.SPELL_IMPACT_SFX_LEAD;
    check(
      Boolean(leadMap) && leadMap.arrow_rain === 0.13 && leadMap.elf_volley === 0.13,
      `SPELL_IMPACT_SFX_LEAD mismatch: ${JSON.stringify(leadMap)}`
    );

    const impacts = [];
    const savedImpact = soundEngine.playSpellImpact;
    const savedWindup = soundEngine.playSpellWindup;
    soundEngine.playSpellImpact = (cardId) => impacts.push(cardId);
    soundEngine.playSpellWindup = () => {};

    const sv = createDefaultSave();
    sv.equippedDeck = ['arrow_rain', 'elf_volley', 'guard', 'squire_trio', 'royal_cleric', 'frost_nova', 'barrel_roll', 'wiz_fireball'];
    const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
    try {
      for (const tc of [
        { cardId: 'arrow_rain', minDur: 0.16, maxDur: 0.42, beforeSfx: 0.15, afterSfx: 0.20, totalDelay: 0.30 },
        { cardId: 'elf_volley', minDur: 0.21, maxDur: 0.48, beforeSfx: 0.20, afterSfx: 0.25, totalDelay: 0.35 },
      ]) {
        engine.phase = 'wave';
        engine.pendingSpawns = [];
        engine.projectiles = [];
        engine.pendingSpellImpacts = [];
        engine.units = [];
        engine.spawnEnemyUnit(0, 'orc');
        const foe = engine.units[0];
        foe.x = 210;
        foe.y = 620;
        foe.maxHp = 5000;
        foe.hp = 5000;
        foe.stunTimer = 999;
        engine.rebuildUnitCaches();
        impacts.length = 0;

        engine.castSpellCard(tc.cardId, 210, 620, getCardStatsAtLevel(tc.cardId, 1));
        const durs = engine.projectiles.map((p) => p.duration);
        const minD = Math.min(...durs);
        const maxD = Math.max(...durs);
        check(
          engine.projectiles.length === 12 && minD >= tc.minDur && maxD >= tc.maxDur,
          `${tc.cardId}: expected 12 staggered projectiles spanning [${tc.minDur}, ${tc.maxDur}+], got n=${durs.length} [${minD.toFixed(3)}, ${maxD.toFixed(3)}]`
        );

        stepSim(engine, tc.beforeSfx, 0.05);
        check(
          impacts.length === 0 && foe.hp === 5000,
          `${tc.cardId}: impact SFX & damage must not fire by t=${tc.beforeSfx}s (impacts=${JSON.stringify(impacts)}, hp=${foe.hp})`
        );

        stepSim(engine, Number((tc.afterSfx - tc.beforeSfx).toFixed(2)), 0.05);
        check(
          impacts.filter((id) => id === tc.cardId).length === 1 && foe.hp === 5000,
          `${tc.cardId}: early impact SFX must fire once by t=${tc.afterSfx}s while damage still waits for t=${tc.totalDelay}s (impacts=${JSON.stringify(impacts)}, hp=${foe.hp})`
        );

        stepSim(engine, Number((tc.totalDelay - tc.afterSfx + 0.08).toFixed(2)), 0.05);
        check(
          impacts.filter((id) => id === tc.cardId).length === 1 && foe.hp < 5000,
          `${tc.cardId}: impact SFX must NOT double-fire when damage resolves (impacts=${JSON.stringify(impacts)}, hp=${foe.hp})`
        );

        // Cancelled before onset via onWaveCleared -> 0 impact SFX calls
        engine.pendingSpellImpacts = [];
        impacts.length = 0;
        engine.castSpellCard(tc.cardId, 210, 620, getCardStatsAtLevel(tc.cardId, 1));
        engine.onWaveCleared();
        stepSim(engine, 0.5, 0.05);
        check(
          impacts.length === 0,
          `${tc.cardId}: onWaveCleared must cancel pending early impact SFX (impacts=${JSON.stringify(impacts)})`
        );
      }

      // 3. Lane warning deduplication & priority retention
      engine.laneWarnings = [];
      engine.pushLaneWarning(0, '⚠ MINIBOSS', '#ffb74d', 2.2, 0);
      engine.pushLaneWarning(1, '⚠ MINIBOSS', '#ffb74d', 2.2, 0);
      engine.pushLaneWarning(0, '⚠ BOSS', '#ff5a52', 2.0, 3);
      engine.pushLaneWarning(1, '⚠ BRUTE', '#ffb74d', 2.0, 1);
      engine.pushLaneWarning(0, '⚠ BRUTE', '#ffb74d', 2.0, 1); // lower priority: must NOT overwrite BOSS
      check(
        engine.laneWarnings.length === 2,
        `Expected 2 deduplicated laneWarnings, got ${engine.laneWarnings.length}`
      );
      const l0 = engine.laneWarnings.find((w) => w.lane === 0);
      const l1 = engine.laneWarnings.find((w) => w.lane === 1);
      check(
        Boolean(l0 && l0.label === '⚠ BOSS') && Boolean(l1 && l1.label === '⚠ BRUTE'),
        `Expected lane0='⚠ BOSS', lane1='⚠ BRUTE', got ${JSON.stringify(engine.laneWarnings)}`
      );
    } finally {
      soundEngine.playSpellImpact = savedImpact;
      soundEngine.playSpellWindup = savedWindup;
      engine.destroy();
    }
  });

  // =======================================================================
  // Probe R64: Pass 7 UI, Royal Museum Gallery, Citadel Layering & Sprite/Recoil Polish
  // =======================================================================
  await runProbe('Probe R64: Pass 7 UI, Royal Museum, Citadel Layering & Sprite/Recoil Polish', async () => {
    const [castleHudSrc, cssSrc, castleSceneSrc, engineSrc, animSrc] = await Promise.all([
      fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8'),
      fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8'),
      fs.readFile(path.join(ROOT_DIR, 'src/game/castleScene.ts'), 'utf8'),
      fs.readFile(path.join(ROOT_DIR, 'src/game/expeditionEngine.ts'), 'utf8'),
      fs.readFile(path.join(ROOT_DIR, 'src/game/animator.ts'), 'utf8'),
    ]);

    // 1. Zero legacy card lv3Trait / lv5Trait copy across all 40 cards
    const forbiddenTraitTokens = ['Armor reduction', 'Heavy Bolts', 'Mortar', 'Spawns 5'];
    for (const [cid, def] of Object.entries(CARD_DEFS)) {
      for (const field of ['lv3Trait', 'lv5Trait']) {
        const val = String(def[field] ?? '');
        check(val.length > 0, `${cid}.${field} must be non-empty`);
        for (const tok of forbiddenTraitTokens) {
          check(!val.includes(tok), `${cid}.${field} ("${val}") must not contain legacy phrase "${tok}"`);
        }
      }
    }

    // 2. CastleHUD.tsx & styles.css contracts (FactionManaBadge in mini-deck, Coins/Gems in header, Museum Gallery/Hidden Pity/Bottom Tabs, Stars)
    const sliceBetween = (src, startMarker, endMarker) => {
      const s = src.indexOf(startMarker);
      if (s < 0) return '';
      const e = src.indexOf(endMarker, s);
      return e > s ? src.slice(s, e) : src.slice(s);
    };

    const miniSlotBlock = sliceBetween(castleHudSrc, 'mini-deck-slot filled', '</button>');
    check(
      miniSlotBlock.includes('mini-deck-mana-badge') &&
        miniSlotBlock.includes('<FactionManaBadge') &&
        !miniSlotBlock.includes('mini-deck-mana"') &&
        !miniSlotBlock.includes('faction-crest-micro'),
      'CastleHUD.tsx .mini-deck-slot.filled must use .mini-deck-mana-badge with <FactionManaBadge> and remove legacy .mini-deck-mana/.faction-crest-micro'
    );

    const deckHeaderMeta = sliceBetween(castleHudSrc, 'className="deck-header-meta"', 'className="modal-scroll-body"');
    check(
      deckHeaderMeta.includes('deck-header-resources') &&
        deckHeaderMeta.includes('RESOURCE_META.coins') &&
        deckHeaderMeta.includes('RESOURCE_META.gems') &&
        deckHeaderMeta.includes('formatCompactNumber') &&
        !deckHeaderMeta.includes('RESOURCE_META.wood') &&
        !deckHeaderMeta.includes('RESOURCE_META.stone'),
      'CastleHUD.tsx .deck-header-meta must display Coins & Gems (without Wood/Stone) using formatCompactNumber'
    );

    check(
      !castleHudSrc.includes('museum-pity-pill') &&
        !cssSrc.includes('museum-pity-pill') &&
        /cleared\s*>=\s*50\s*&&\s*this\.relicPityCounter\s*>=\s*4/.test(engineSrc),
      'UI must remove .museum-pity-pill while expeditionEngine.ts retains silent Wave 50+ 4-dry-boss pity'
    );

    const museumModalBlock = sliceBetween(castleHudSrc, 'className="modal-card museum-modal"', 'detailRelic &&');
    const scrollIdx = museumModalBlock.indexOf('className="modal-scroll-body"');
    const tabsIdx = museumModalBlock.indexOf('className="museum-tabs-bar"');
    check(
      scrollIdx > 0 && tabsIdx > scrollIdx && castleHudSrc.includes('selectedMuseumRelicId') && castleHudSrc.includes('selectedCodexPerkId'),
      'CastleHUD.tsx must place .museum-tabs-bar after .modal-scroll-body and track selectedMuseumRelicId / selectedCodexPerkId'
    );

    check(
      castleHudSrc.includes('<th>{level}★</th>') &&
        castleHudSrc.includes('{!isMaxLevel && <th>{level + 1}★</th>}') &&
        castleHudSrc.includes('★★★★★ MAX') &&
        castleHudSrc.includes('<span>★★★: {def.lv3Trait}</span>') &&
        castleHudSrc.includes('<span>★★★★★: {def.lv5Trait}</span>') &&
        castleHudSrc.includes("'5★ ✓'") &&
        castleHudSrc.includes('`Requires 5★ (Now ${level}★)`'),
      'CastleHUD.tsx card detail milestones/table/awakening gate must use Stars (★)'
    );

    // 2b. Gate 2 UI fixes: unclipped pinned-footer & short-landscape Faction Hall frames, plus canAwakenCard Stars reason
    check(
      /\.armory-info-popup\.has-pinned-footer\s*\{[^}]*overflow:\s*visible\s*;/.test(cssSrc) &&
        /\.popup-footer\s*\{[^}]*border-bottom-left-radius:\s*inherit\s*;[^}]*border-bottom-right-radius:\s*inherit\s*;/.test(cssSrc),
      'styles.css .armory-info-popup.has-pinned-footer must use overflow: visible and .popup-footer must inherit bottom radii'
    );
    check(
      /@media\s*\(\s*max-height:\s*540px\s*\)\s*\{[\s\S]*\.building-drawer\.faction-frame-orcs::before\s*\{[^}]*inset:\s*0\s*;[\s\S]*\.building-drawer\.faction-frame-sylvan::before\s*\{[^}]*top:\s*0\s*;[^}]*left:\s*0\s*;[^}]*right:\s*0\s*;[\s\S]*\.building-drawer\.faction-frame-sylvan::after\s*\{[^}]*bottom:\s*0\s*;[^}]*left:\s*0\s*;[^}]*right:\s*0\s*;/.test(cssSrc),
      'styles.css @media (max-height: 540px) must reset .building-drawer.faction-frame-orcs::before and .building-drawer.faction-frame-sylvan::before/after offsets to 0'
    );
    {
      const svAwkStar = createDefaultSave();
      svAwkStar.unlockedCards.push('sun_knight');
      svAwkStar.cardLevels.sun_knight = 4;
      svAwkStar.ownedRelics = { [CARD_DEFS.sun_knight.ascended.pairedRelicId]: 1 };
      svAwkStar.resources = { coins: 99999, wood: 99999, stone: 99999, gems: 99999 };
      const awkCheck = canAwakenCard('sun_knight', svAwkStar);
      check(
        awkCheck.eligible === false && awkCheck.reason === 'Requires 5★.',
        `canAwakenCard below 5★ expected reason 'Requires 5★.', got ${JSON.stringify(awkCheck)}`
      );
    }

    // 3. getOutlinedStaticSprite caching with inkAlpha/highlightAlpha & zero canvas state leak
    const origCreateElement = globalThis.document.createElement;
    const createdCtxs = [];
    globalThis.document.createElement = (tag) => {
      if (tag !== 'canvas') return origCreateElement(tag);
      const drawCalls = [];
      let gradientCalls = 0;
      const base = createMockContext2D();
      const ctx2d = new Proxy(base, {
        get(target, prop) {
          if (prop === 'drawImage') {
            return (...args) => drawCalls.push(args);
          }
          if (prop === 'createLinearGradient') {
            return (...args) => {
              gradientCalls++;
              return target.createLinearGradient(...args);
            };
          }
          if (prop in target) return target[prop];
          return () => {};
        },
        set(target, prop, value) {
          target[prop] = value;
          return true;
        },
      });
      createdCtxs.push({ ctx2d, drawCalls, getGradientCalls: () => gradientCalls });
      return {
        width: 256,
        height: 256,
        getContext: (kind) => (kind === '2d' ? ctx2d : null),
      };
    };
    try {
      const mockStaticImg = { complete: true, width: 128, height: 128 };
      const opts = { rimRadius: 0, inkRadius: 1.5, rimAlpha: 0, inkAlpha: 0.78, highlightAlpha: 0 };
      const e1 = getOutlinedStaticSprite(mockStaticImg, 'r64_building_probe', '#1a110e', opts);
      check(
        Boolean(e1 && e1.pad === 8 && e1.cellW === 144 && e1.cellH === 144),
        `getOutlinedStaticSprite returned invalid entry: ${JSON.stringify(e1)}`
      );
      const outRec = createdCtxs[0];
      check(
        Boolean(outRec) &&
          outRec.ctx2d.globalAlpha === 1.0 &&
          outRec.ctx2d.globalCompositeOperation === 'source-over' &&
          outRec.drawCalls.length === 9 &&
          outRec.getGradientCalls() === 0,
        `getOutlinedStaticSprite zero-rim/zero-highlight leak or extra passes: alpha=${outRec?.ctx2d.globalAlpha}, comp=${outRec?.ctx2d.globalCompositeOperation}, draws=${outRec?.drawCalls.length}, grads=${outRec?.getGradientCalls()}`
      );
      const beforeCount = createdCtxs.length;
      const e1Cached = getOutlinedStaticSprite(mockStaticImg, 'r64_building_probe', '#1a110e', opts);
      check(
        e1Cached === e1 && createdCtxs.length === beforeCount,
        'getOutlinedStaticSprite repeat call with identical opts must hit cache without allocating new canvas'
      );
      const eDiffInk = getOutlinedStaticSprite(mockStaticImg, 'r64_building_probe', '#1a110e', {
        ...opts,
        inkAlpha: 0.52,
      });
      const eDiffHi = getOutlinedStaticSprite(mockStaticImg, 'r64_building_probe', '#1a110e', {
        ...opts,
        highlightAlpha: 0.2,
      });
      check(
        Boolean(eDiffInk && eDiffInk !== e1 && eDiffHi && eDiffHi !== e1 && eDiffHi !== eDiffInk),
        'getOutlinedStaticSprite cache key must distinguish inkAlpha and highlightAlpha'
      );
    } finally {
      globalThis.document.createElement = origCreateElement;
    }

    // 4. drawClouds removed from castleScene.ts & expeditionEngine.ts
    check(
      !castleSceneSrc.includes('drawClouds') &&
        !engineSrc.includes('drawClouds') &&
        !engineSrc.includes('initClouds') &&
        !engineSrc.includes('private clouds'),
      'drawClouds / initClouds / clouds field must be completely removed from castleScene.ts and expeditionEngine.ts'
    );

    // 5. Villager/label layering order in castleScene.ts & backward 'recoil' style in animator.ts + expeditionEngine.ts
    check(
      /this\.drawDepthSortedWorld\(ctx\);\s*this\.drawLabelsOverlay\(ctx\);\s*this\.drawActorsOverlay\(ctx\);/.test(castleSceneSrc),
      'castleScene.ts render() must execute drawDepthSortedWorld -> drawLabelsOverlay -> drawActorsOverlay'
    );
    const svScene = createDefaultSave();
    const scene = new CastleDioramaEngine(createMockCanvas(1280, 900), svScene, {
      onSelectBuilding: () => {},
    });
    try {
      const order = [];
      const origWorld = scene.drawDepthSortedWorld.bind(scene);
      const origLabels = scene.drawLabelsOverlay.bind(scene);
      const origActors = scene.drawActorsOverlay.bind(scene);
      scene.drawDepthSortedWorld = (c) => {
        order.push('world');
        return origWorld(c);
      };
      scene.drawLabelsOverlay = (c) => {
        order.push('labels');
        return origLabels(c);
      };
      scene.drawActorsOverlay = (c) => {
        order.push('actors');
        return origActors(c);
      };
      scene.render();
      check(
        JSON.stringify(order) === JSON.stringify(['world', 'labels', 'actors']),
        `CastleDioramaEngine.render() runtime draw order expected ['world','labels','actors'], got ${JSON.stringify(order)}`
      );
    } finally {
      scene.destroy();
    }

    check(
      animSrc.includes("export type AttackAnimStyle = 'melee' | 'ranged' | 'siege' | 'caster' | 'recoil'") &&
        /if\s*\(\s*u\.cardId\s*===\s*'orc_bombardier'\s*\|\|\s*u\.cardId\s*===\s*'spartan_ballista'\s*\)\s*\{\s*return\s*'recoil'\s*;\s*\}/.test(engineSrc),
      'animator.ts & expeditionEngine.ts must define and route orc_bombardier & spartan_ballista to recoil AttackAnimStyle'
    );

    const makeTransformSpy = () => {
      const base = createMockContext2D();
      const translates = [];
      const rotates = [];
      const scales = [];
      const proxy = new Proxy(base, {
        get(target, prop) {
          if (prop === 'translate') return (tx, ty) => translates.push([tx, ty]);
          if (prop === 'rotate') return (r) => rotates.push(r);
          if (prop === 'scale') return (sx, sy) => scales.push([sx, sy]);
          if (prop in target) return target[prop];
          return () => {};
        },
        set(target, prop, val) {
          target[prop] = val;
          return true;
        },
      });
      return { proxy, translates, rotates, scales };
    };

    const mockAtkSheet = { width: 768, height: 192, naturalWidth: 768, naturalHeight: 192, complete: true };
    const spyRight = makeTransformSpy();
    drawAnimatedAttackSprite(spyRight.proxy, mockAtkSheet, 200, 400, 60, false, 0.42, { attackStyle: 'recoil' });
    check(
      spyRight.translates.some(([tx]) => tx === 186) &&
        spyRight.rotates.some((r) => r < -0.1) &&
        spyRight.scales.some(([sx, sy]) => sx > 1.1 && sy < 0.9),
      `recoil style facingRight at p=0.42 must translate backward (tx=186 < 200) with negative tilt & squash (translates=${JSON.stringify(spyRight.translates)}, rotates=${JSON.stringify(spyRight.rotates)}, scales=${JSON.stringify(spyRight.scales)})`
    );

    const spyLeft = makeTransformSpy();
    drawAnimatedAttackSprite(spyLeft.proxy, mockAtkSheet, 200, 400, 60, true, 0.42, { attackStyle: 'recoil' });
    check(
      spyLeft.translates.some(([tx]) => tx === 214),
      `recoil style facingLeft at p=0.42 must recoil backward opposite facing (tx=214 > 200), got ${JSON.stringify(spyLeft.translates)}`
    );

    // 6. Updated sprite sheets validation (dimensions, non-empty frames, body-height parity, 0 VP8L, 0 magenta/soft-pink)
    const { spriteRegistry } = ctx;
    const prevBombardier = spriteRegistry.images.get('orc_bombardier_attack');
    const prevBallista = spriteRegistry.images.get('spartan_ballista_attack');
    spriteRegistry.images.set('orc_bombardier_attack', mockAtkSheet);
    spriteRegistry.images.set('spartan_ballista_attack', mockAtkSheet);
    const svRecoil = createDefaultSave();
    svRecoil.equippedDeck = ['orc_bombardier', 'spartan_ballista', 'guard', 'squire_trio', 'arrow_rain'];
    const { engine: engRecoil } = createHeadlessEngine(ExpeditionEngine, svRecoil, 'elven_greatwood', 1);
    try {
      engRecoil.pendingSpawns = [];
      engRecoil.units = [];
      engRecoil.spawnPlayerCardUnits('orc_bombardier', 0, 210, 760, { ...getCardStatsAtLevel('orc_bombardier', 1), spawnCount: 1 }, true);
      engRecoil.spawnPlayerCardUnits('spartan_ballista', 0, 260, 760, { ...getCardStatsAtLevel('spartan_ballista', 1), spawnCount: 1 }, true);
      for (const u of engRecoil.units) {
        u.state = 'attack';
        u.attackDuration = 0.5;
        u.attackElapsed = 0.21; // p = 0.42 fire/recoil phase
        u.facingLeft = false;
      }
      engRecoil.rebuildUnitCaches();
      const engSpy = makeTransformSpy();
      engRecoil.drawUnits(engSpy.proxy);
      check(
        engSpy.translates.some(([tx]) => Math.abs(tx - (210 - 14)) < 1) &&
          engSpy.translates.some(([tx]) => Math.abs(tx - (260 - 14)) < 1),
        `ExpeditionEngine.drawUnits must apply backward recoil translate for orc_bombardier & spartan_ballista (translates=${JSON.stringify(engSpy.translates)})`
      );
    } finally {
      engRecoil.destroy();
      if (prevBombardier) spriteRegistry.images.set('orc_bombardier_attack', prevBombardier);
      else spriteRegistry.images.delete('orc_bombardier_attack');
      if (prevBallista) spriteRegistry.images.set('spartan_ballista_attack', prevBallista);
      else spriteRegistry.images.delete('spartan_ballista_attack');
    }

    const inspectSheet = async (relPath, expW, expH, frames, checkSoftPink = true) => {
      const buf = await fs.readFile(path.join(ROOT_DIR, relPath));
      check(!buf.includes(Buffer.from('VP8L')), `${relPath} must not contain VP8L lossless chunk`);
      const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      check(info.width === expW && info.height === expH, `${relPath} expected ${expW}x${expH}, got ${info.width}x${info.height}`);
      const fw = Math.floor(info.width / frames);
      const counts = new Array(frames).fill(0);
      const heights = new Array(frames).fill(0);
      let strictMag = 0;
      let softPink = 0;
      for (let f = 0; f < frames; f++) {
        let minY = info.height;
        let maxY = -1;
        for (let y = 0; y < info.height; y++) {
          for (let x = f * fw; x < (f + 1) * fw; x++) {
            const p = (y * info.width + x) * 4;
            const r = data[p];
            const g = data[p + 1];
            const b = data[p + 2];
            const a = data[p + 3];
            if (a > 20) {
              counts[f]++;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
            if (a > 10 && r > 100 && b > 100 && g < Math.min(r, b) - 35) strictMag++;
            if (a > 10 && r > 90 && b > 90 && g < Math.min(r, b) - 18) softPink++;
          }
        }
        heights[f] = maxY >= minY ? maxY - minY + 1 : 0;
      }
      check(counts.every((c) => c >= 50), `${relPath} has sparse/empty frame opaque counts: ${JSON.stringify(counts)}`);
      check(
        strictMag === 0 && (!checkSoftPink || softPink === 0),
        `${relPath} leaked magenta/soft-pink pixels (strict=${strictMag}, softPink=${softPink})`
      );
      return heights;
    };

    const median = (arr) => {
      const sorted = [...arr].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    };

    const archWalkH = await inspectSheet('public/sprites/asc_archmage_walk.webp', 768, 128, 6, false);
    const archAtkH = await inspectSheet('public/sprites/asc_archmage_attack.webp', 768, 192, 4, true);
    const arcWalkH = await inspectSheet('public/sprites/wiz_arcanist_walk.webp', 768, 128, 6, false);
    const arcAtkH = await inspectSheet('public/sprites/wiz_arcanist_attack.webp', 768, 192, 4, true);
    await inspectSheet('public/sprites/asc_juggernaut_walk.webp', 768, 128, 6, true);
    await inspectSheet('public/sprites/asc_starleaf_walk.webp', 768, 128, 6, true);
    const bombWalkH = await inspectSheet('public/sprites/orc_bombardier_walk.webp', 768, 128, 6, false);
    const bombAtkH = await inspectSheet('public/sprites/orc_bombardier_attack.webp', 768, 192, 4, true);
    const bombArchAtkH = await inspectSheet('asset-archive/sprites/orc_bombardier_attack.webp', 768, 192, 4, true);

    for (const [label, walkH, atkH] of [
      ['asc_archmage', archWalkH, archAtkH],
      ['wiz_arcanist', arcWalkH, arcAtkH],
      ['orc_bombardier', bombWalkH, bombAtkH],
    ]) {
      const medWalk = median(walkH);
      const medAtk = median(atkH);
      const ratio = medAtk / Math.max(1, medWalk);
      check(
        atkH.every((h) => h >= 85) && ratio >= 0.85 && ratio <= 1.25,
        `${label} walk/attack body-height parity out of range: walk=${JSON.stringify(walkH)} (med=${medWalk}), atk=${JSON.stringify(atkH)} (med=${medAtk}, ratio=${ratio.toFixed(2)})`
      );
    }
    check(
      JSON.stringify(bombAtkH) === JSON.stringify(bombArchAtkH),
      `asset-archive/sprites/orc_bombardier_attack.webp frame heights ${JSON.stringify(bombArchAtkH)} must match public/sprites/orc_bombardier_attack.webp ${JSON.stringify(bombAtkH)}`
    );
  });
}
