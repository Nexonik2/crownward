import path from 'node:path';

export async function runPass9Probes(ctx) {
  const {
    fs,
    ROOT_DIR,
    React,
    renderToStaticMarkup,
    check,
    runProbe,
    createHeadlessEngine,
    stepSim,
    createDefaultSave,
    parseAndMigrateSave,
    parseSavedRunCheckpoint,
    ALL_CARD_IDS,
    VALID_CURSE_IDS,
    CARD_DEFS,
    ROLE_META,
    TRAIT_META,
    getAffectedDeckCardsForPerk,
    getPerkDefById,
    renderHighlightedDecreeDesc,
    ARCHETYPE_ORDER,
    ARCHETYPE_SYNERGY_DEFS,
    computeArchetypeSynergies,
    ALCHEMIST_BUFF_DEFS,
    ALCHEMIST_DRAWBACK_DEFS,
    rollAlchemistOffersForCard,
    getFilteredDrawbacksForBuff,
    CURSE_DEFS,
    MAX_ACTIVE_CURSES,
    CURSE_WAVES,
    MAX_RELIC_DROP_CHANCE,
    getWaveActInfo,
    getRelicDropChance,
    generateLaneWave,
    getCardStatsAtLevel,
    getPerkDescAtLevel,
    ExpeditionEngine,
    soundEngine,
  } = ctx;

  function spawnFoeAt(engine, type, lane, x, y, opts) {
    engine.spawnEnemyUnit(lane, type, opts);
    const foe = engine.units[engine.units.length - 1];
    foe.x = x;
    foe.y = y;
    return foe;
  }

  // =======================================================================
  // Probe R71: Track 1 — Canonical Roles, Distinct Icons & Deck-Match Counter
  // =======================================================================
  await runProbe('Probe R71: Canonical Roles (40 Cards), 7 Icons, Engine Classification & Deck-Match Counter', async () => {
    // 1. All 40 cards classified into 7 canonical primaryRoles (7+4+9+6+3+6+5 = 40)
    const expectedRoleCounts = {
      tank: 7,
      swarm: 4,
      ranged: 9,
      striker: 6,
      support: 3,
      spell: 6,
      building: 5,
    };
    const actualCounts = {
      tank: 0,
      swarm: 0,
      ranged: 0,
      striker: 0,
      support: 0,
      spell: 0,
      building: 0,
    };
    for (const cid of ALL_CARD_IDS) {
      const def = CARD_DEFS[cid];
      check(Boolean(def && def.primaryRole in actualCounts), `Card ${cid} missing valid primaryRole: ${def?.primaryRole}`);
      if (def?.primaryRole in actualCounts) actualCounts[def.primaryRole]++;
      if (def && def.kind === 'unit' && def.spawnCount > 1) {
        check(
          def.roleTag.includes(`×${def.spawnCount}`),
          `Multi-spawn unit card ${cid} roleTag '${def.roleTag}' must preserve ×${def.spawnCount}`
        );
      }
      if (def?.traits) {
        for (const t of def.traits) {
          check(Boolean(TRAIT_META[t]), `Card ${cid} has unknown trait '${t}'`);
        }
      }
    }
    for (const [role, expCnt] of Object.entries(expectedRoleCounts)) {
      check(
        actualCounts[role] === expCnt,
        `Expected ${expCnt} cards for primaryRole '${role}', got ${actualCounts[role]}`
      );
    }

    // 2. 7 strictly distinct ROLE_META WebP icons
    const roleIcons = Object.values(ROLE_META).map((m) => m.icon);
    check(
      roleIcons.length === 7 && new Set(roleIcons).size === 7,
      `ROLE_META must map 7 distinct WebP icons, got ${JSON.stringify(roleIcons)}`
    );

    // 3. guard (tank) receives role_juggernaut; sapper_duo (striker) excluded from swarm & role_swarm_rush
    const sv = createDefaultSave();
    sv.equippedDeck = ['guard', 'sapper_duo', 'sun_knight', 'elf_archer', 'royal_cleric'];
    const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
    try {
      engine.ownedPerks.clear();
      engine.ownedPerks.set('role_juggernaut', 1);
      engine.ownedPerks.set('role_swarm_rush', 2);
      const guardStats = getCardStatsAtLevel('guard', 1);
      const sapperStats = getCardStatsAtLevel('sapper_duo', 1);
      engine.units = [];
      engine.spawnPlayerCardUnits('guard', 0, 210, 760, { ...guardStats, spawnCount: 1 }, true);
      engine.spawnPlayerCardUnits('sapper_duo', 0, 210, 760, { ...sapperStats, spawnCount: 1 }, true);
      const guardU = engine.units.find((u) => u.cardId === 'guard');
      const sapperU = engine.units.find((u) => u.cardId === 'sapper_duo');
      check(
        Boolean(guardU) && guardU.maxHp === Math.round(guardStats.hp * 1.18),
        `guard (primaryRole='tank') must receive role_juggernaut (+18% HP -> ${Math.round(guardStats.hp * 1.18)}, got ${guardU?.maxHp})`
      );
      check(
        Boolean(sapperU) &&
          Math.abs(sapperU.speed - sapperStats.speed) < 0.01 &&
          Math.abs(sapperU.attackCooldown - sapperStats.attackCooldown) < 0.001,
        `sapper_duo (primaryRole='striker') must NOT receive role_swarm_rush`
      );

      // rollPerkChoices must NOT offer role_swarm_rush for a deck with sapper_duo and 0 swarm cards
      for (let i = 0; i < 20; i++) {
        engine.ownedPerks.clear();
        engine.rollPerkChoices(false, false);
        check(
          !engine.perkChoices.some((c) => c.perk.id === 'role_swarm_rush'),
          'Deck with sapper_duo (striker) and no swarm cards must not roll role_swarm_rush'
        );
      }
    } finally {
      engine.destroy();
    }

    // 4. Shortened role boon descriptions
    check(getPerkDescAtLevel('role_swarm_rush', 1).startsWith('Swarm:'), `role_swarm_rush copy mismatch: ${getPerkDescAtLevel('role_swarm_rush', 1)}`);
    check(getPerkDescAtLevel('role_juggernaut', 1).startsWith('Tanks:'), `role_juggernaut copy mismatch: ${getPerkDescAtLevel('role_juggernaut', 1)}`);

    // 5. getAffectedDeckCardsForPerk accuracy
    const sampleDeck = [
      'guard',
      'squire_trio',
      'royal_cleric',
      'sun_knight',
      'elf_archer',
      'arrow_rain',
      'frost_nova',
      'human_shrine',
    ];
    const globalRes = getAffectedDeckCardsForPerk('mana_spring', sampleDeck, 'monarch');
    check(
      globalRes.isGlobal === true && globalRes.matchedCardIds.length === 0 && globalRes.totalDeckSize === 8,
      `mana_spring must be isGlobal=true with 0 matchedCardIds, got ${JSON.stringify(globalRes)}`
    );
    const tankRes = getAffectedDeckCardsForPerk('role_juggernaut', sampleDeck, 'monarch');
    check(
      !tankRes.isGlobal && JSON.stringify(tankRes.matchedCardIds) === JSON.stringify(['guard']),
      `role_juggernaut on sampleDeck must match ['guard'], got ${JSON.stringify(tankRes.matchedCardIds)}`
    );
    const spellMonarch = getAffectedDeckCardsForPerk('spell_surge', sampleDeck, 'monarch');
    const spellAurelia = getAffectedDeckCardsForPerk('spell_surge', sampleDeck, 'aurelia');
    check(
      JSON.stringify(spellMonarch.matchedCardIds) === JSON.stringify(['arrow_rain', 'frost_nova']) &&
        spellMonarch.commanderMatched === true &&
        !spellAurelia.commanderMatched,
      `spell_surge must match spells and set commanderMatched only for damaging-skill commanders`
    );

    // 6. UI / CSS assertions (Milestone 3)
    const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
    const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
    const cssSrc = await fs.readFile(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');

    check(
      expHudSrc.includes('battle-card-role-icon') &&
        expHudSrc.includes('ROLE_META[def.primaryRole]') &&
        /def\.kind\s*!==\s*['"]spell['"][\s\S]{0,200}battle-card-role-icon[\s\S]{0,120}size=\{14\}/.test(expHudSrc) &&
        /\.battle-card-role-icon\s*\{[^}]*top:\s*3px\s*;[^}]*right:\s*3px\s*;/.test(cssSrc),
      'ExpeditionHUD.tsx + styles.css must render 14px .battle-card-role-icon at top:3px;right:3px for non-spell cards'
    );
    check(
      /ROLE_FILTER_OPTIONS[\s\S]{0,420}'tank'[\s\S]{0,80}'swarm'[\s\S]{0,80}'ranged'[\s\S]{0,80}'striker'[\s\S]{0,80}'support'[\s\S]{0,80}'spell'[\s\S]{0,80}'building'/.test(castleHudSrc) &&
        castleHudSrc.includes('TRAIT_META') &&
        /className="shop-card-role-line"[\s\S]{0,80}def\.kind\s*!==\s*['"]spell['"]/.test(castleHudSrc),
      'CastleHUD.tsx must provide 7 canonical ROLE_FILTER_OPTIONS, omit Simple Grid role badge on spells, and render TRAIT_META chips in Detail Sheet'
    );
    check(
      expHudSrc.includes('perk-affected-pill') &&
        expHudSrc.includes('Keep / Global') &&
        expHudSrc.includes('getAffectedDeckCardsForPerk') &&
        /role="button"[\s\S]{0,120}className=\{`perk-card/.test(expHudSrc),
      'ExpeditionHUD.tsx must use non-nested <div role="button"> .perk-card with .perk-affected-pill breakdown'
    );
  });

  // =======================================================================
  // Probe R72: Track 2 — Spell Cost & Late-Wave Scaling Rebalance
  // =======================================================================
  await runProbe('Probe R72: Spell Cost/DMG Rebalance, Frost Shatter, Flare Haste & Fireball % Max HP Ember', async () => {
    const expectedSpells = {
      arrow_rain: { manaCost: 2, baseDamage: 84 },
      elf_volley: { manaCost: 2, baseDamage: 78 },
      barrel_roll: { manaCost: 2, baseDamage: 86 },
      frost_nova: { manaCost: 3, baseDamage: 84 },
      spartan_flare: { manaCost: 3, baseDamage: 98 },
      wiz_fireball: { manaCost: 3, baseDamage: 118 },
    };
    for (const [id, exp] of Object.entries(expectedSpells)) {
      const def = CARD_DEFS[id];
      check(
        def.manaCost === exp.manaCost && def.baseDamage === exp.baseDamage,
        `Spell ${id} expected mana=${exp.manaCost}, dmg=${exp.baseDamage}; got mana=${def.manaCost}, dmg=${def.baseDamage}`
      );
    }

    const sv = createDefaultSave();
    sv.equippedDeck = ['guard', 'frost_nova', 'spartan_flare', 'wiz_fireball', 'arrow_rain'];
    const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
    try {
      engine.ownedPerks.clear();

      // 1. frost_nova applies 4.0s Armor Shatter + Freeze
      engine.units = [];
      const orcTarget = spawnFoeAt(engine, 'orc', 0, 210, 620);
      const frostStats = getCardStatsAtLevel('frost_nova', 1);
      engine.castSpellCard('frost_nova', 210, 620, frostStats);
      check(
        orcTarget.shatterTimer >= 4.0 && orcTarget.stunTimer >= 2.4,
        `frost_nova must apply >=4.0s shatter (${orcTarget.shatterTimer}) and >=2.4s freeze (${orcTarget.stunTimer})`
      );

      // 2. spartan_flare applies +18% Haste (flareHasteTimer = 3.0s) to nearby allies
      engine.units = [];
      const guardStats = getCardStatsAtLevel('guard', 1);
      engine.spawnPlayerCardUnits('guard', 0, 210, 700, { ...guardStats, spawnCount: 1 }, true);
      const ally = engine.units.find((u) => u.team === 'player');
      const flareStats = getCardStatsAtLevel('spartan_flare', 1);
      engine.castSpellCard('spartan_flare', 210, 700, flareStats);
      check(
        Math.abs(ally.flareHasteTimer - 3.0) < 0.01,
        `spartan_flare must set ally.flareHasteTimer=3.0s, got ${ally.flareHasteTimer}`
      );
      // Verify flareHasteTimer multiplies attack rate by 1.18 via real updateUnits attack cycle
      const foe = spawnFoeAt(engine, 'orc', 0, 210, 670);
      ally.x = 210;
      ally.y = 685;
      ally.targetUnitId = foe.id;
      ally.state = 'attack';
      ally.attackElapsed = ally.attackDuration - 0.02;
      ally.attackHitDealt = false;
      engine.updateUnits(0.05);
      const expectedCd = Math.max(0.08, (ally.attackCooldown - ally.attackDuration * 0.65) / 1.18);
      check(
        Math.abs(ally.attackCd - expectedCd) < 0.02,
        `flareHasteTimer must speed up attackCd to ${expectedCd.toFixed(3)}, got ${ally.attackCd.toFixed(3)}`
      );

      // 3. wiz_fireball ember zone ticks flat + 2.2%/s on regular vs 1.1%/s on Boss
      engine.units = [];
      engine.bannerZones = [];
      const regFoe = spawnFoeAt(engine, 'orc', 0, 210, 600);
      const bossFoe = spawnFoeAt(engine, 'boss', 0, 215, 600);
      regFoe.maxHp = 10000;
      regFoe.hp = 10000;
      bossFoe.maxHp = 10000;
      bossFoe.hp = 10000;
      const fbStats = getCardStatsAtLevel('wiz_fireball', 1);
      engine.castSpellCard('wiz_fireball', 210, 600, fbStats);
      stepSim(engine, 1.3, 0.05); // finish 1.20s travel delay so ember zone spawns
      const emberZone = engine.bannerZones.find((bz) => bz.kind === 'ember');
      check(
        Boolean(emberZone) &&
          Math.abs((emberZone.maxHpPctPerSec ?? 0) - 0.022) < 1e-6 &&
          Math.abs((emberZone.bossMaxHpPctPerSec ?? 0) - 0.011) < 1e-6,
        `wiz_fireball must spawn ember BannerZone with 2.2%/s regular and 1.1%/s boss rates`
      );
      // Reset HPs and step 0.1s with pulseTimer=0.05 so exactly 1 ember pulse fires (burnTimer=0 to isolate pulse)
      regFoe.hp = 10000;
      regFoe.burnTimer = 0;
      bossFoe.hp = 10000;
      bossFoe.burnTimer = 0;
      if (emberZone) emberZone.pulseTimer = 0.05;
      stepSim(engine, 0.1, 0.05);
      const regDmg = 10000 - regFoe.hp;
      const bossDmg = 10000 - bossFoe.hp;
      check(
        regDmg > bossDmg + 50,
        `Ember pulse must deal higher %MaxHP damage to regular unit (${regDmg}) than Boss (${bossDmg})`
      );
    } finally {
      engine.destroy();
    }
  });

  // =======================================================================
  // Probe R73: Track 3 — Single-Tier Deck Archetype Synergies (All 6 Hooks)
  // =======================================================================
  await runProbe('Probe R73: Archetype Synergies Thresholds & All 6 Combat Hooks', async () => {
    check(ARCHETYPE_ORDER.length === 6, `Expected 6 archetypes, got ${ARCHETYPE_ORDER.length}`);

    // 1. Overwhelm (3x Swarm): +12% Move Speed + every 3rd Swarm card spawns +1 bonus unit
    const swarmDeck = ['squire_trio', 'elf_sprites', 'goblin_swarm', 'guard', 'arrow_rain'];
    const synSwarm = computeArchetypeSynergies(swarmDeck);
    check(
      synSwarm.find((s) => s.archetypeId === 'swarm')?.active === true &&
        ARCHETYPE_SYNERGY_DEFS.swarm.threshold === 3,
      `3 Swarm cards must activate Overwhelm (threshold 3)`
    );
    {
      const sv = createDefaultSave();
      sv.equippedDeck = swarmDeck;
      const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
      try {
        engine.mana = 10;
        engine.hand = ['squire_trio', 'elf_sprites', 'goblin_swarm', 'guard'];
        const sqStats = getCardStatsAtLevel('squire_trio', 1);
        engine.units = [];
        engine.tryDeployCardAt(0, 210, 900);
        const sqUnit = engine.units.find((u) => u.cardId === 'squire_trio');
        check(
          Boolean(sqUnit) && Math.abs(sqUnit.speed - sqStats.speed * 1.12) < 0.05,
          `Overwhelm must boost Swarm speed by +12% (${(sqStats.speed * 1.12).toFixed(2)}, got ${sqUnit?.speed?.toFixed(2)})`
        );
        engine.mana = 10;
        engine.tryDeployCardAt(1, 210, 900); // 2nd swarm
        const before3rd = engine.units.length;
        engine.mana = 10;
        const gobStats = getCardStatsAtLevel('goblin_swarm', 1);
        engine.tryDeployCardAt(2, 210, 900); // 3rd swarm -> +1 bonus unit
        const added = engine.units.length - before3rd;
        check(
          added === gobStats.spawnCount + 1,
          `3rd Swarm card with Overwhelm must spawn ${gobStats.spawnCount + 1} units, got ${added}`
        );
      } finally {
        engine.destroy();
      }
    }

    // 2. Fortress Grid (3x Building): +35% lifetime & 115px stun shockwave
    {
      const sv = createDefaultSave();
      sv.equippedDeck = ['human_shrine', 'elf_watchtower', 'spartan_turret', 'guard', 'squire_trio'];
      const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
      try {
        engine.units = [];
        const foe = spawnFoeAt(engine, 'orc', 0, 210, 880);
        const shrineStats = getCardStatsAtLevel('human_shrine', 1);
        engine.spawnPlayerBuilding('human_shrine', 0, 210, 930, shrineStats);
        const b = engine.buildings[0];
        const baseDur = CARD_DEFS.human_shrine.buildingDuration;
        check(
          Math.abs(b.duration - baseDur * 1.35) < 0.05 && foe.stunTimer >= 1.0,
          `Fortress Grid must scale building duration to ${baseDur * 1.35} (${b.duration}) and stun nearby foe (${foe.stunTimer})`
        );
      } finally {
        engine.destroy();
      }
    }

    // 3. Arcane Echo (3x Spell): Every 3rd spell cast refunds +1 Mana & trims 2.0s skill1Cd
    {
      const sv = createDefaultSave();
      sv.equippedDeck = ['arrow_rain', 'frost_nova', 'elf_volley', 'guard', 'squire_trio'];
      const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
      try {
        engine.skill1Cd = 6.0;
        engine.mana = 5.0;
        const st = getCardStatsAtLevel('arrow_rain', 1);
        engine.castSpellCard('arrow_rain', 210, 600, st);
        engine.castSpellCard('arrow_rain', 210, 600, st);
        const manaBefore3 = engine.mana;
        const cdBefore3 = engine.skill1Cd;
        engine.castSpellCard('arrow_rain', 210, 600, st);
        check(
          Math.abs(engine.mana - (manaBefore3 + 1)) < 1e-6 &&
            Math.abs(engine.skill1Cd - (cdBefore3 - 2.0)) < 1e-6,
          `3rd Spell with Arcane Echo must refund +1 Mana & trim 2.0s CD (mana ${manaBefore3}->${engine.mana}, cd ${cdBefore3}->${engine.skill1Cd})`
        );
      } finally {
        engine.destroy();
      }
    }

    // 4. Bulwark Line (4x Tank): +15% Armor (<= 0.65 cap) & 120px Taunt Pulse (-25% atk spd 2.5s)
    {
      const sv = createDefaultSave();
      sv.equippedDeck = ['guard', 'spartan_hoplites', 'spartan_captain', 'elf_treant', 'squire_trio'];
      const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
      try {
        engine.units = [];
        const foe = spawnFoeAt(engine, 'orc', 0, 210, 740);
        const gStats = getCardStatsAtLevel('guard', 1);
        engine.spawnPlayerCardUnits('guard', 0, 210, 780, { ...gStats, spawnCount: 1 }, true);
        const guardU = engine.units.find((u) => u.cardId === 'guard');
        check(
          Math.abs(guardU.armorPct - Math.min(0.65, gStats.armorPct + 0.15)) < 1e-6 &&
            Math.abs(foe.tauntAtkSlowTimer - 2.5) < 0.05,
          `Bulwark Line must add +15% armor (${guardU.armorPct}) and taunt nearby enemy (${foe.tauntAtkSlowTimer}s)`
        );
        foe.x = 210;
        foe.y = 755;
        foe.targetUnitId = guardU.id;
        foe.state = 'attack';
        foe.attackElapsed = foe.attackDuration - 0.02;
        foe.attackHitDealt = false;
        engine.updateUnits(0.05);
        const expectedTauntCd = Math.max(0.08, (foe.attackCooldown - foe.attackDuration * 0.65) / 0.75);
        check(
          Math.abs(foe.attackCd - expectedTauntCd) < 0.02,
          `Taunted enemy attackCd must slow by 25% (${expectedTauntCd.toFixed(2)}, got ${foe.attackCd.toFixed(2)})`
        );
      } finally {
        engine.destroy();
      }
    }

    // 5. Killzone Volley (4x Ranged): +15% Range & +20% Bonus DMG vs slowed/stunned/marked
    {
      const sv = createDefaultSave();
      sv.equippedDeck = ['elf_archer', 'spartan_javelin', 'crossbow', 'wiz_pyro', 'guard'];
      const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
      try {
        engine.units = [];
        const arcStats = getCardStatsAtLevel('elf_archer', 1);
        engine.spawnPlayerCardUnits('elf_archer', 0, 210, 820, { ...arcStats, spawnCount: 1 }, true);
        const arc = engine.units[0];
        check(
          arc.attackRange === Math.round(arcStats.attackRange * 1.15),
          `Killzone Volley must boost ranged attackRange to ${Math.round(arcStats.attackRange * 1.15)}, got ${arc.attackRange}`
        );
        const cleanFoe = spawnFoeAt(engine, 'orc', 0, 210, 720);
        const slowedFoe = spawnFoeAt(engine, 'orc', 0, 210, 710);
        slowedFoe.slowTimer = 3.0;
        cleanFoe.armorPct = 0;
        slowedFoe.armorPct = 0;
        const hpA = cleanFoe.hp;
        const hpB = slowedFoe.hp;
        arc.targetUnitId = cleanFoe.id;
        engine.executeUnitAttack(arc);
        arc.targetUnitId = slowedFoe.id;
        engine.executeUnitAttack(arc);
        stepSim(engine, 0.5, 0.05);
        const dmgClean = hpA - cleanFoe.hp;
        const dmgSlowed = hpB - slowedFoe.hp;
        check(
          dmgClean > 0 && Math.abs(dmgSlowed - dmgClean * 1.2) < 0.05,
          `Killzone Volley must deal +20% vs slowed foe (${dmgSlowed} vs clean ${dmgClean})`
        );
      } finally {
        engine.destroy();
      }
    }

    // 6. Blitz Assault (4x Striker): 3s speed surge (+20%), first hit +25% burst + KB, +25% vs Towers/Gates
    {
      const sv = createDefaultSave();
      sv.equippedDeck = ['sun_knight', 'elf_dancer', 'elf_stag', 'spartan_chariot', 'guard'];
      const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
      try {
        engine.units = [];
        const dStats = getCardStatsAtLevel('elf_dancer', 1);
        engine.spawnPlayerCardUnits('elf_dancer', 0, 210, 820, { ...dStats, spawnCount: 1 }, true);
        const dancer = engine.units[0];
        check(
          Math.abs(dancer.blitzSurgeTimer - 3.0) < 0.05 && dancer.blitzFirstHitReady === true,
          `Blitz Assault must grant 3.0s blitzSurgeTimer and blitzFirstHitReady`
        );
        const foe = spawnFoeAt(engine, 'orc', 0, 210, 790);
        foe.armorPct = 0;
        const foeHpBefore = foe.hp;
        dancer.targetUnitId = foe.id;
        engine.executeUnitAttack(dancer);
        const firstHitDmg = foeHpBefore - foe.hp;
        check(
          firstHitDmg === Math.round(dancer.damage * 1.25) && !dancer.blitzFirstHitReady && foe.kbVy < 0,
          `Blitz Assault first hit must deal +25% (${Math.round(dancer.damage * 1.25)}, got ${firstHitDmg}) + knockback`
        );
        // Siege +25% vs Enemy Gate
        engine.gateMaxHp = 5000;
        engine.gateHp = 5000;
        dancer.targetUnitId = null;
        dancer.targetBuilding = true;
        engine.executeUnitAttack(dancer);
        const gateDmg = 5000 - engine.gateHp;
        check(
          gateDmg === Math.round(dancer.damage * 1.25),
          `Blitz Assault must deal +25% vs Enemy Gate (${Math.round(dancer.damage * 1.25)}, got ${gateDmg})`
        );
      } finally {
        engine.destroy();
      }
    }

    // 7. UI checks (Milestone 3)
    const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
    const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
    check(
      castleHudSrc.includes('computeArchetypeSynergies') && castleHudSrc.includes('archetype-pill'),
      'CastleHUD.tsx must render Deckbuilder archetype synergy pills (count >= 2)'
    );
    check(
      expHudSrc.includes('activeArchetypes') && expHudSrc.includes('ARCHETYPE_SYNERGY_DEFS'),
      'ExpeditionHUD.tsx must render active Archetype pills in Battle synergy strip'
    );
  });

  // =======================================================================
  // Probe R74: Track 4 — Alchemist Lab, Stacking Curses & 5-Act Escalation
  // =======================================================================
  await runProbe('Probe R74: Alchemist Lab, Stacking Curses, Checkpoint Migration & 5-Act Escalation', async () => {
    // 1. Checkpoint migration: undefined on legacy, sanitized/capped when present
    const legacyCp = parseSavedRunCheckpoint({
      expeditionId: 'elven_greatwood',
      waveNumber: 12,
      startWave: 1,
      keepHp: 1200,
      keepMaxHp: 1200,
      ownedPerks: { mana_spring: 1 },
      harvested: { coins: 10, wood: 2, stone: 1, gems: 0 },
      runScore: 100,
      enemiesKilled: 12,
    });
    check(
      legacyCp !== null &&
        legacyCp.cardMutations === undefined &&
        legacyCp.activeCurses === undefined &&
        legacyCp.swiftClearManaBonus === undefined,
      'Legacy checkpoint without Pass 9 fields must preserve undefined optional fields'
    );

    const dirtyCp = parseSavedRunCheckpoint({
      expeditionId: 'elven_greatwood',
      waveNumber: 31,
      startWave: 1,
      keepHp: 1200,
      keepMaxHp: 1200,
      ownedPerks: {},
      harvested: { coins: 0, wood: 0, stone: 0, gems: 0 },
      cardMutations: [
        { cardId: 'guard', buffId: 'u_hp_55', drawbackId: 'd_u_spd_minus18', waveApplied: 10 },
        { cardId: 'guard', buffId: 'u_dmg_45', drawbackId: 'd_u_atkspd_minus20', waveApplied: 20 },
        { cardId: 'bogus_card', buffId: 'u_dmg_45', drawbackId: 'd_u_atkspd_minus20', waveApplied: 20 },
      ],
      activeCurses: [...VALID_CURSE_IDS, VALID_CURSE_IDS[0], 'bogus_curse'],
      swiftClearManaBonus: 99,
      runScore: 0,
      enemiesKilled: 0,
    });
    check(
      dirtyCp !== null &&
        dirtyCp.cardMutations?.length === 1 &&
        dirtyCp.cardMutations[0].buffId === 'u_dmg_45' &&
        dirtyCp.activeCurses?.length === 6 &&
        dirtyCp.swiftClearManaBonus === 5,
      `Dirty checkpoint sanitization failed: mut=${dirtyCp?.cardMutations?.length}, curses=${dirtyCp?.activeCurses?.length}, swift=${dirtyCp?.swiftClearManaBonus}`
    );

    // 2. rollAlchemistOffersForCard & conflictsWith filtering + 1-mana guard
    check(ALCHEMIST_BUFF_DEFS.length === 15 && ALCHEMIST_DRAWBACK_DEFS.length === 11, 'Alchemist modifier pool counts mismatch');
    const origSqMana = CARD_DEFS.squire_trio.manaCost;
    try {
      CARD_DEFS.squire_trio.manaCost = 1;
      for (let i = 0; i < 20; i++) {
        const sqRoll = rollAlchemistOffersForCard('squire_trio'); // 1 mana -> must exclude u_mana_minus1
        check(
          sqRoll.buffs.length === 3 &&
            !sqRoll.buffs.some((b) => b.id === 'u_mana_minus1'),
          '1-mana card must never roll u_mana_minus1'
        );
      }
    } finally {
      CARD_DEFS.squire_trio.manaCost = origSqMana;
    }
    const filteredUnit = getFilteredDrawbacksForBuff('guard', 'u_hp_55', ALCHEMIST_DRAWBACK_DEFS);
    check(
      !filteredUnit.some((d) => d.id === 'd_u_hp_minus22'),
      'u_hp_55 must filter out conflicting drawback d_u_hp_minus22'
    );

    // 3. W10 -> perk_draft -> lab_draft; W15 -> perk_draft -> curse_draft; W30 -> perk_draft -> lab_draft -> curse_draft
    {
      const sv = createDefaultSave();
      sv.equippedDeck = ['guard', 'squire_trio', 'arrow_rain', 'frost_nova', 'human_shrine'];
      const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 10);
      try {
        engine.waveNumber = 10;
        engine.rollPerkChoices(false, true);
        engine.isHeadstartDraft = false;
        engine.phase = 'perk_draft';
        engine.pickPerk(engine.perkChoices[0].perk.id);
        check(engine.phase === 'lab_draft', `W10 perk_draft must transition to lab_draft, got ${engine.phase}`);
        check(engine.labOffer?.step === 'pick_card' && engine.labOffer?.selectedCardId === null, 'Lab must start on pick_card with no preselected card');
        engine.selectAlchemistCard('guard');
        engine.advanceAlchemistStep();
        check(engine.labOffer?.step === 'pick_buff', 'advanceAlchemistStep must move pick_card -> pick_buff');
        engine.skipAlchemistLab();
        check(engine.phase === 'lab_draft' && engine.labOffer?.step === 'pick_buff', 'skipAlchemistLab must be ignored once past pick_card');
        const guardBuff = engine.labOffer.buffsByCard['guard'][0].id;
        engine.selectAlchemistBuff(guardBuff);
        engine.advanceAlchemistStep();
        check(engine.labOffer?.step === 'pick_drawback', 'advanceAlchemistStep must move pick_buff -> pick_drawback');
        engine.skipAlchemistLab();
        check(engine.phase === 'lab_draft' && engine.labOffer?.step === 'pick_drawback', 'skipAlchemistLab must be ignored on pick_drawback');
        const validDrawbacks = getFilteredDrawbacksForBuff('guard', guardBuff, engine.labOffer.drawbacksByCard['guard']);
        engine.selectAlchemistDrawback(validDrawbacks[0].id);
        engine.confirmAlchemistMutation();
        check(engine.phase === 'wave' && engine.waveNumber === 11, `Confirming W10 lab must begin W11, got ${engine.phase} W${engine.waveNumber}`);

        // W15 -> curse_draft
        engine.waveNumber = 15;
        engine.rollPerkChoices(true, false);
        engine.isHeadstartDraft = false;
        engine.phase = 'perk_draft';
        engine.pickPerk(engine.perkChoices[0].perk.id);
        check(engine.phase === 'curse_draft' && engine.curseChoices.length === 3, `W15 perk_draft must transition to curse_draft with 3 choices`);
        engine.pickCurse(engine.curseChoices[0].id);
        check(engine.activeCurses.length === 1 && engine.phase === 'wave' && engine.waveNumber === 16, 'Picking W15 curse must begin W16');

        // W30 -> lab_draft -> curse_draft -> W31
        engine.waveNumber = 30;
        engine.rollPerkChoices(false, true);
        engine.isHeadstartDraft = false;
        engine.phase = 'perk_draft';
        engine.pickPerk(engine.perkChoices[0].perk.id);
        check(engine.phase === 'lab_draft', `W30 perk_draft must open lab_draft first, got ${engine.phase}`);
        engine.skipAlchemistLab();
        check(engine.phase === 'curse_draft', `W30 lab_draft must transition to curse_draft, got ${engine.phase}`);
        engine.skipCurseDraft();
        check(engine.phase === 'wave' && engine.waveNumber === 31, `Skipping W30 curse must begin W31`);
      } finally {
        engine.destroy();
      }
    }

    // 4. Alchemist runtime modifiers: spell Keep HP cost clamped >= 1, back-half deploy (y >= 968), b_expire_guards vs eviction
    {
      const sv = createDefaultSave();
      sv.equippedDeck = ['guard', 'arrow_rain', 'frost_nova', 'human_shrine', 'elf_watchtower'];
      const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
      try {
        engine.ownedPerks.set('ambush_deployment', 10); // Forward deploy y >= 400 normally
        engine.cardMutationMap.set('human_shrine', {
          cardId: 'human_shrine',
          buffId: 'b_expire_guards',
          drawbackId: 'd_b_backhalf_only',
          waveApplied: 10,
        });
        check(
          engine.getDeployMinY('human_shrine') === 968 && engine.getDeployMinY('guard') === 400,
          `d_b_backhalf_only must enforce minY=968 despite ambush_deployment (got ${engine.getDeployMinY('human_shrine')})`
        );

        // b_expire_guards spawns 2 guards on natural expiry, NOT on 3rd-building eviction
        const shrineStats = getCardStatsAtLevel('human_shrine', 1);
        const towerStats = getCardStatsAtLevel('elf_watchtower', 1);
        engine.units = [];
        engine.buildings = [];
        engine.spawnPlayerBuilding('human_shrine', 0, 210, 1000, shrineStats);
        engine.spawnPlayerBuilding('elf_watchtower', 0, 210, 1020, towerStats);
        engine.spawnPlayerBuilding('elf_watchtower', 1, 630, 1020, towerStats); // evicts human_shrine
        check(
          engine.units.filter((u) => u.cardId === 'guard').length === 0,
          'Evicting 3rd building must NOT trigger b_expire_guards'
        );

        // Now let human_shrine expire naturally
        engine.buildings = [];
        engine.spawnPlayerBuilding('human_shrine', 0, 210, 1000, shrineStats);
        engine.buildings[0].hp = 1;
        engine.updateBuildings(1.0);
        check(
          engine.units.filter((u) => u.cardId === 'guard').length === 2,
          `Natural building expiry with b_expire_guards must spawn 2 Royal Guards, got ${engine.units.filter((u) => u.cardId === 'guard').length}`
        );

        // Spell drawback d_s_keep_hp3 clamped >= 1 + delayed frost_nova uses telegraph ring (zero arrows)
        engine.cardMutationMap.set('frost_nova', {
          cardId: 'frost_nova',
          buffId: 's_rad45_dmg35',
          drawbackId: 'd_s_keep_hp3',
          waveApplied: 10,
        });
        engine.keepHp = 10;
        engine.castSpellCard('frost_nova', 210, 600, getCardStatsAtLevel('frost_nova', 1));
        check(engine.keepHp >= 1 && engine.keepHp < 10, `d_s_keep_hp3 must reduce Keep HP from 10 while clamping >= 1 (got ${engine.keepHp})`);

        engine.cardMutationMap.set('frost_nova', {
          cardId: 'frost_nova',
          buffId: 's_rad45_dmg35',
          drawbackId: 'd_s_delay_06',
          waveApplied: 10,
        });
        engine.projectiles = [];
        engine.castSpellCard('frost_nova', 210, 600, getCardStatsAtLevel('frost_nova', 1));
        check(
          !engine.projectiles.some((p) => p.kind === 'arrow'),
          'Delayed frost_nova must NOT spawn falling arrow projectiles'
        );
      } finally {
        engine.destroy();
      }
    }

    // 5. Stacking Curses (cap 6, all 8 icons E-rated, loot +10%/stack across all 4 resources, relic +2%/stack cap 0.75)
    check(CURSE_DEFS.length === 8 && MAX_ACTIVE_CURSES === 6 && CURSE_WAVES.length === 6, 'Curse constants mismatch');
    for (const c of CURSE_DEFS) {
      check(c.icon === 'warning' || c.icon === 'flame', `Curse ${c.id} icon must be E-rated warning|flame, got ${c.icon}`);
    }
    check(getRelicDropChance(100) === 0.52, `1-arg getRelicDropChance(100) must stay 0.52, got ${getRelicDropChance(100)}`);
    check(
      Math.abs(getRelicDropChance(100, 6, true) - 0.72) < 1e-6 &&
        Math.abs(getRelicDropChance(100, 10, true) - MAX_RELIC_DROP_CHANCE) < 1e-6 &&
        getRelicDropChance(100, 10, true) <= 0.75,
      `Act V + 6 Curses must yield 0.72 and cap at 0.75, got ${getRelicDropChance(100, 6, true)} / ${getRelicDropChance(100, 10, true)}`
    );

    // Curse combat effects (swift march, iron hide, thorn brambles, volatile elites) & loot multiplier
    {
      const sv = createDefaultSave();
      const { engine: engNoCurse } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 10);
      const { engine: engWithCurse } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 10);
      try {
        engWithCurse.activeCurses = [
          'curse_swift_march',
          'curse_iron_hide',
          'curse_thorn_brambles',
          'curse_volatile_elites',
          'curse_heavy_coffers',
        ];
        engWithCurse.activeCurseSet = new Set(engWithCurse.activeCurses);

        // Compare loot with 0 vs 5 curses (+50%)
        engNoCurse.beginWave(10);
        engWithCurse.beginWave(10);
        engNoCurse.onWaveCleared(false);
        engWithCurse.onWaveCleared(false);
        check(
          engWithCurse.harvested.coins > engNoCurse.harvested.coins &&
            engWithCurse.harvested.gems > engNoCurse.harvested.gems,
          `5 Curses (+50% loot) must boost coins (${engWithCurse.harvested.coins} vs ${engNoCurse.harvested.coins}) and gems (${engWithCurse.harvested.gems} vs ${engNoCurse.harvested.gems})`
        );

        // Twin Vial (u_plus1_spawn) applies -20% HP & DMG per unit, Exposed Primer lasts 7.0s
        {
          const baseStats = getCardStatsAtLevel('guard', 1);
          engWithCurse.units = [];
          engWithCurse.cardMutationMap.delete('guard');
          engWithCurse.spawnPlayerCardUnits('guard', 0, 210, 760, { ...baseStats, spawnCount: 1 }, true);
          const unmut = engWithCurse.units[0];
          engWithCurse.units = [];
          engWithCurse.cardMutationMap.set('guard', {
            cardId: 'guard',
            buffId: 'u_plus1_spawn',
            drawbackId: 'd_u_open_dmg20',
            waveApplied: 10,
          });
          engWithCurse.spawnPlayerCardUnits('guard', 0, 210, 760, { ...baseStats, spawnCount: 2 }, true);
          const twinned = engWithCurse.units;
          engWithCurse.hand = ['guard'];
          let lastSnap = null;
          const prevCb = engWithCurse.callbacks.onHudUpdate;
          engWithCurse.callbacks.onHudUpdate = (s) => {
            lastSnap = s;
          };
          engWithCurse.pushHudSnapshot();
          engWithCurse.callbacks.onHudUpdate = prevCb;
          check(
            twinned.length === 2 &&
              twinned[0].maxHp === Math.round(unmut.maxHp * 0.8) &&
              twinned[0].damage === Math.round(unmut.damage * 0.8) &&
              twinned[0].mutationOpenVulnTimer === 7.0 &&
              engWithCurse.getEffectiveSpawnCount('guard') === baseStats.spawnCount + 1 &&
              lastSnap?.hand[0]?.spawnCount === baseStats.spawnCount + 1 &&
              lastSnap?.hand[0]?.spawnBoosted === true,
            `Twin Vial / Exposed Primer mismatch: len=${twinned.length} hp=${twinned[0]?.maxHp}/${Math.round(unmut.maxHp * 0.8)} dmg=${twinned[0]?.damage}/${Math.round(unmut.damage * 0.8)} vuln=${twinned[0]?.mutationOpenVulnTimer} effCount=${engWithCurse.getEffectiveSpawnCount('guard')} hudCount=${lastSnap?.hand[0]?.spawnCount}`
          );
          engWithCurse.cardMutationMap.delete('guard');
        }

        // Titan's Bastion uses canonical Tanks role (no 250+ HP text) + inline role icon round-trip
        {
          const bastion = getPerkDefById('asc_mix_titans_bastion');
          check(
            Boolean(bastion && bastion.desc.startsWith('Tanks (') && !bastion.desc.includes('250+')),
            `asc_mix_titans_bastion desc must use canonical Tanks label, got "${bastion?.desc}"`
          );
          const impact = getAffectedDeckCardsForPerk('asc_mix_titans_bastion', ['guard', 'squire_trio', 'elf_archer', 'orc_brute']);
          check(
            impact.matchedCardIds.includes('guard') &&
              impact.matchedCardIds.includes('orc_brute') &&
              !impact.matchedCardIds.includes('squire_trio'),
            `asc_mix_titans_bastion must match primaryRole === 'tank' cards only, got ${JSON.stringify(impact.matchedCardIds)}`
          );
          const sample = 'Tanks: +18% Max HP';
          const html = renderToStaticMarkup(React.createElement('div', null, renderHighlightedDecreeDesc(sample)));
          check(
            html.includes('icon_shield.webp') &&
              html.replace(/<[^>]+>/g, '') === sample,
            `renderHighlightedDecreeDesc must inject inline shield icon with exact text round-trip, got ${html}`
          );
        }

        // Ranged sightRange scales with effective attackRange (Eagle Eye Lv.8 targets enemy unit over further tower)
        {
          engWithCurse.ownedPerks.set('role_eagle_eye', 8);
          engWithCurse.units = [];
          engWithCurse.enemyTowers = [
            {
              id: 999001,
              lane: 0,
              x: 210,
              y: 440,
              radius: 28,
              hp: 500,
              maxHp: 500,
              damage: 10,
              attackCooldown: 1,
              attackCd: 1,
              range: 200,
              style: 'arrow',
              spriteKey: 'enemy_tower_sylvan',
              name: 'Tower',
              isPiercing: false,
              pierceMult: 0,
              splashRadius: 0,
              burnDpsPct: 0,
              burnDuration: 0,
              hitFlash: 0,
              muzzleFlash: 0,
            },
          ];
          const archStats = getCardStatsAtLevel('elf_archer', 1);
          engWithCurse.spawnPlayerCardUnits('elf_archer', 0, 210, 760, archStats, true);
          const arch = engWithCurse.units.find((u) => u.cardId === 'elf_archer');
          const foe = spawnFoeAt(engWithCurse, 'orc', 0, 210, 450); // 310px away (< tower at 320px)
          const picked = engWithCurse.findBestTargetUnit(arch);
          check(
            arch.sightRange >= arch.attackRange + 45 && picked && picked.id === foe.id,
            `Eagle Eye Lv.8 archer must scale sightRange (${arch.sightRange} >= ${arch.attackRange + 45}) and target foe at 310px`
          );
          engWithCurse.ownedPerks.delete('role_eagle_eye');
          engWithCurse.enemyTowers = [];
        }

        // curse_thorn_brambles reflects max(14, round(6% maxHp)) flat on 3rd melee hit, shield-first bypassing damageUnit
        engWithCurse.units = [];
        const gStats = getCardStatsAtLevel('guard', 1);
        engWithCurse.spawnPlayerCardUnits('guard', 0, 210, 760, { ...gStats, spawnCount: 1 }, true);
        const orcU = spawnFoeAt(engWithCurse, 'orc', 0, 210, 730);
        const guardU = engWithCurse.units.find((u) => u.team === 'player');
        const expectedThorn = Math.max(14, Math.round(guardU.maxHp * 0.06));
        guardU.shieldHp = 10;
        const hpBefore = guardU.hp;
        guardU.targetUnitId = orcU.id;
        for (let h = 0; h < 3; h++) {
          engWithCurse.executeUnitAttack(guardU);
        }
        const expectedHp = hpBefore - (expectedThorn - 10);
        check(
          guardU.shieldHp === 0 && guardU.hp === expectedHp,
          `Thorn Brambles 3rd hit (${expectedThorn} dmg vs 10 shield) must leave shield=0, hp=${expectedHp} (got shield=${guardU.shieldHp}, hp=${guardU.hp})`
        );

        // Hex Fiend spawning at 5 curses + KO rewards (+1.0 Mana & bonus coins)
        engWithCurse.beginWave(22);
        const fiendSpawns = engWithCurse.pendingSpawns.filter((p) => p.isHexFiend);
        check(
          fiendSpawns.length >= 1,
          `5 active curses (100% firstChance) must queue at least 1 Hex Fiend spawn on W22, got ${fiendSpawns.length}`
        );
        engWithCurse.units = [];
        engWithCurse.mana = 2.0;
        const coinsBefore = engWithCurse.harvested.coins;
        engWithCurse.spawnEnemyUnit(0, 'boss', { isHexFiend: true });
        const fiendU = engWithCurse.units.find((u) => u.isHexFiend);
        check(Boolean(fiendU && fiendU.name === 'Hex Fiend' && !fiendU.isBoss), 'spawnEnemyUnit(isHexFiend) must spawn non-boss Hex Fiend');
        engWithCurse.damageUnit(fiendU, 999999, 0, 0);
        stepSim(engWithCurse, 0.05, 0.05);
        check(
          Math.abs(engWithCurse.mana - 3.0) < 0.08 &&
            engWithCurse.harvested.coins >= coinsBefore + 18 + engWithCurse.waveNumber * 2,
          `Hex Fiend KO must award +1.0 Mana (got ${engWithCurse.mana.toFixed(2)}) and bonus coins (${engWithCurse.harvested.coins - coinsBefore})`
        );
      } finally {
        engNoCurse.destroy();
        engWithCurse.destroy();
      }
    }

    // 6. 5-Act Wave Escalation (Acts I-V, Act II Elites +0.8 Mana, Act III 0.75 cycle, Act IV visiting squads, Act V W85/W95 dual miniboss)
    check(
      getWaveActInfo(1).actNumber === 1 &&
        getWaveActInfo(25).actNumber === 2 &&
        getWaveActInfo(45).actNumber === 3 &&
        getWaveActInfo(45).arenaCycleMult === 0.75 &&
        getWaveActInfo(65).actNumber === 4 &&
        getWaveActInfo(65).visitingSquadRatio === 0.25 &&
        getWaveActInfo(90).actNumber === 5 &&
        Math.abs(getWaveActInfo(90).actRelicBonus - 0.08) < 1e-6,
      'getWaveActInfo boundaries for Acts I–V mismatch'
    );
    const w85 = generateLaneWave('elven_greatwood', 85);
    const bossClusters85 = w85.clusters.filter((c) => c.enemyType === 'boss');
    check(
      bossClusters85.length >= 2,
      `Act V W85 must spawn dual miniboss clusters, got ${bossClusters85.length}`
    );

    const { engine: engAct } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'elven_greatwood', 25);
    try {
      engAct.beginWave(25);
      engAct.mana = 3.0;
      engAct.units = [];
      const elite = spawnFoeAt(engAct, 'orc', 0, 210, 500, { isElite: true, eliteTrait: 'vanguard' });
      check(Boolean(elite && elite.isElite), 'Act II must support Elite enemies');
      engAct.damageUnit(elite, 999999, 0, 0);
      stepSim(engAct, 0.05, 0.05);
      check(
        Math.abs(engAct.mana - 3.8) < 0.08,
        `Defeating an Elite enemy must drop +0.8 Mana (3.0 -> 3.8, got ${engAct.mana.toFixed(2)})`
      );
    } finally {
      engAct.destroy();
    }

    // 7. UI checks (Milestone 3)
    const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
    const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
    check(
      expHudSrc.includes("phase === 'lab_draft'") &&
        expHudSrc.includes("phase === 'curse_draft'") &&
        appSrc.includes('onConfirmLabMutation') &&
        appSrc.includes('onPickCurse'),
      'ExpeditionHUD.tsx + App.tsx must render and wire lab_draft & curse_draft modals'
    );
  });

  // =======================================================================
  // Probe R75: Track 5 — Mana Surge Redesign & Swift Clear Bonus
  // =======================================================================
  await runProbe('Probe R75: Mana Surge Pressure-Gating & Swift Clear Bonus', async () => {
    // 1. Backward-compatible playOvertimeTick
    check(typeof soundEngine.playOvertimeTick === 'function', 'soundEngine.playOvertimeTick must remain exported');

    // 2. Pressure-gated Mana Surge trigger & 2.0s deactivation
    const { engine } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'elven_greatwood', 1);
    try {
      engine.beginWave(1);
      engine.waveElapsed = 32.1;
      engine.pendingSpawns = [];
      engine.enemyTowers = [];
      engine.units = [];
      // Only 2 enemies -> NOT under pressure (<4) -> Mana Surge must NOT fire
      spawnFoeAt(engine, 'goblin', 0, 210, 500);
      spawnFoeAt(engine, 'goblin', 1, 630, 500);
      engine.updateSimulation(0.05);
      check(
        !engine.overtimeActive && engine.getFrenzyReason() === '',
        `Mana Surge must NOT trigger with only 2 enemies and no towers`
      );

      // Add 2 more enemies (4 total) -> triggers Mana Surge
      spawnFoeAt(engine, 'goblin', 0, 210, 520);
      spawnFoeAt(engine, 'goblin', 1, 630, 520);
      engine.updateSimulation(0.05);
      check(
        engine.overtimeActive && engine.getFrenzyReason() === 'Mana Surge',
        `Mana Surge must trigger when enemies >= 4 at 32s (active=${engine.overtimeActive}, reason='${engine.getFrenzyReason()}')`
      );

      // Drop below 3 enemies -> stays active during 2.0s grace, then deactivates cleanly
      engine.units = engine.units.slice(0, 2);
      stepSim(engine, 1.0, 0.1);
      check(engine.overtimeActive === true, 'Mana Surge must stay active before 2.0s low-pressure grace completes');
      stepSim(engine, 1.2, 0.1);
      check(engine.overtimeActive === false, 'Mana Surge must deactivate after 2.0s continuous low pressure (<3 enemies, no towers)');

      // 3. Swift Clear (<24s on normal wave -> +0.5 Bonus Starting Mana next wave)
      engine.beginWave(1);
      engine.waveElapsed = 18.5;
      engine.onWaveCleared(false);
      check(
        Math.abs(engine.swiftClearManaBonus - 0.5) < 1e-6,
        `Clearing W1 in 18.5s must set swiftClearManaBonus=0.5, got ${engine.swiftClearManaBonus}`
      );
      engine.mana = 3.0;
      engine.beginWave(2);
      check(
        Math.abs(engine.mana - 3.5) < 0.05 && engine.swiftClearManaBonus === 0,
        `W2 starting mana must include +0.5 Swift Clear bonus (expected 3.5, got ${engine.mana}) and reset bonus`
      );

      // Miniboss (W5) or slow clear (>=24s) must NOT grant Swift Clear bonus
      engine.beginWave(2);
      engine.waveElapsed = 25.0;
      engine.onWaveCleared(false);
      check(engine.swiftClearManaBonus === 0, 'Wave >= 24s must not grant Swift Clear bonus');
    } finally {
      engine.destroy();
    }

    // 4. UI checks (Milestone 3)
    const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
    const studioSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/AssetStudio.tsx'), 'utf8');
    check(
      expHudSrc.includes('Mana Surge in') &&
        !expHudSrc.includes('Overtime Frenzy in') &&
        studioSrc.includes('Mana Surge 3') &&
        studioSrc.includes('Mana Surge'),
      'ExpeditionHUD.tsx + AssetStudio.tsx must use Mana Surge labels instead of Overtime Frenzy'
    );
  });
}
