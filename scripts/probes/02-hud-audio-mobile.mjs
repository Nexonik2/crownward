export async function runHudAudioMobileProbes(ctx) {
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
    dataMod,
    STARTER_FACTIONS,
    STARTER_COMMANDERS,
    STARTER_CARDS,
    createDefaultSave,
    parseAndMigrateSave,
    getRequiredDeckSize,
    MAX_DECK_SIZE,
    CARD_DEFS,
    CASTLE_BUILDINGS,
    ENEMY_DEFS,
    PERK_DEFS,
    ALL_PERK_DEFS,
    OVERFLOW_GRANT_PERKS,
    MAX_PERK_LEVEL,
    EXPEDITIONS,
    WORLD_ORDER,
    ENEMY_TOWER_DEFS,
    FACTION_DEFS,
    COMMANDER_DEFS,
    ROYAL_BLESSINGS,
    ROYAL_KITS,
    BIOME_ENEMY_PROFILES,
    isBuildingUnlocked,
    getNewBuildingsUnlockedAtKeepLevel,
    getExpeditionMilestoneUnlocks,
    getCardStatsAtLevel,
    generateLaneWave,
    getCheckpointBaselineSummary,
    getLockedLaneForWave,
    ExpeditionEngine,
    computeMobileUnitVisualScale,
    computeMobileStructureVisualScale,
    getCardSummonArchetype,
    getUnitAttackSound,
    SPRITE_KEYS,
    spriteRegistry,
    getBootCriticalKeys,
    getWorldSpriteKeys,
    getFactionSpriteKeys,
    getBuildingTierKey,
    tokenizeDecreeDesc,
    renderHighlightedDecreeDesc,
    soundEngine,
    BUNDLED_SFX_FILES,
    BUNDLED_MUSIC_FILES,
    CastleDioramaEngine,
  } = ctx;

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
      !castleHudSrc.includes('heroesSubView') &&
        !castleHudSrc.includes('armoryInfo') &&
        !castleHudSrc.includes('armory-stat-chips') &&
        !castleHudSrc.includes('armory-stat-grid') &&
        !castleHudSrc.includes('attackFlourishRef') &&
        castleHudSrc.includes('CommanderSpotlightPreview') &&
        castleHudSrc.includes('hero-weapon-selector') &&
        castleHudSrc.includes('hero-keep-attack-summary') &&
        castleHudSrc.includes('commanders-blessings-section') &&
        castleHudSrc.includes('spire-blessings-cta'),
      'CastleHUD.tsx failed Pass 8 unified Commanders modal, inline Royal Weapon selector, or Arcane Blessings invariants'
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
          const bossCluster = wv.clusters.find((c) => c.enemyType === 'boss');
          const locked = getLockedLaneForWave(expId, w);
          const expSingleLane =
            locked !== null ? (locked === 0 ? 1 : 0) : bossCluster ? (bossCluster.lane === 0 ? 1 : 0) : wv.towerLanes[0];
          check(
            wv.towerLanes.length === 1 && wv.towerLanes[0] === expSingleLane,
            `${expId} W10 towerLanes expected single offLane/non-locked tower [${expSingleLane}], got ${JSON.stringify(wv.towerLanes)}`
          );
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
      stepSim(engSp, 0.35, 0.05);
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
    // 1. Catalog parity (68 bundled WAVs incl. 6 synced spell_* keys, villager_poke_f, tower_collapse & consolidated Pass 6A+ stingers)
    const bundledKeys = Object.keys(BUNDLED_SFX_FILES);
    const catalogSfx = soundEngine.getAudioDebugCatalog().filter((e) => e.kind === 'sfx');
    check(bundledKeys.length === 68, `Expected 68 BUNDLED_SFX_FILES keys, got ${bundledKeys.length}`);
    check(catalogSfx.length === 68, `Expected 68 SFX catalog entries, got ${catalogSfx.length}`);
    for (const newKey of [
      'card_place',
      'scroll_open',
      'ko_goblin',
      'ko_brute',
      'sheep_baa',
      'chicken_cluck',
      'villager_poke',
      'villager_poke_f',
      'tower_collapse',
      'spell_comet_incoming',
      'spell_arrow_rain',
      'spell_volley_whoosh',
      'spell_starfall',
      'spell_solar_flare',
      'spell_barrel_roll',
    ]) {
      check(
        newKey in BUNDLED_SFX_FILES,
        `Missing foley/critter/spell key '${newKey}' in BUNDLED_SFX_FILES`
      );
    }
    for (const retiredKey of ['jingle_ascended', 'building_max', 'coin_plunder']) {
      check(!(retiredKey in BUNDLED_SFX_FILES), `Retired SFX key '${retiredKey}' should be removed`);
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
      ['playBoonPick common', () => soundEngine.playBoonPick('common')],
      ['playBoonPick uncommon', () => soundEngine.playBoonPick('uncommon')],
      ['playBoonPick rare', () => soundEngine.playBoonPick('rare')],
      ['playBoonPick epic', () => soundEngine.playBoonPick('epic')],
      ['playBoonPick heroic', () => soundEngine.playBoonPick('heroic')],
      ['playCritterPoke female', () => soundEngine.playCritterPoke('villager_female')],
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
      ['playSpellWindup', () => soundEngine.playSpellWindup('wiz_fireball', 1)],
      ['playSpellImpact', () => soundEngine.playSpellImpact('wiz_fireball')],
      ['playSpellCast', () => soundEngine.playSpellCast('frost_nova')],
      ['playSpellCast wiz_fireball', () => soundEngine.playSpellCast('wiz_fireball')],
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
    const spellWindups = [];
    const spellImpacts = [];
    const cardDeploys = [];
    const unitSummons = [];
    const combatHits = [];
    const boonPicks = [];
    const savedMethods = {
      playSpellCast: soundEngine.playSpellCast,
      playSpellWindup: soundEngine.playSpellWindup,
      playSpellImpact: soundEngine.playSpellImpact,
      playCardDeploy: soundEngine.playCardDeploy,
      playUnitSummon: soundEngine.playUnitSummon,
      playCombatHit: soundEngine.playCombatHit,
      playBoonPick: soundEngine.playBoonPick,
    };
    soundEngine.playSpellWindup = (cardId, speedScale) => spellWindups.push({ cardId, speedScale });
    soundEngine.playSpellImpact = (cardId) => spellImpacts.push(cardId);
    soundEngine.playCardDeploy = (faction, kind) => cardDeploys.push([faction, kind]);
    soundEngine.playUnitSummon = (faction, archetype) => unitSummons.push([faction, archetype]);
    soundEngine.playCombatHit = (dmg, mat, opts) => combatHits.push({ dmg, mat, opts });
    soundEngine.playBoonPick = (rarity, opts) => boonPicks.push({ rarity, opts });

    const { engine: engSfx } = createHeadlessEngine(ExpeditionEngine, createDefaultSave(), 'elven_greatwood', 10);
    try {
      // 4a. Spells fire playSpellWindup on cast & playSpellImpact on resolve ONLY (zero double-deploy)
      engSfx.mana = 10;
      engSfx.hand = ['frost_nova', 'wiz_fireball', 'arrow_rain', 'guard'];
      check(engSfx.tryDeployCardAt(0, 420, 420) === true, 'frost_nova deploy failed');
      check(
        spellWindups.some((w) => w.cardId === 'frost_nova') && spellImpacts.includes('frost_nova'),
        `frost_nova must fire playSpellWindup & immediate playSpellImpact, got windups=${JSON.stringify(spellWindups)}, impacts=${JSON.stringify(spellImpacts)}`
      );

      engSfx.mana = 10;
      engSfx.hand[0] = 'wiz_fireball';
      check(engSfx.tryDeployCardAt(0, 420, 420) === true, 'wiz_fireball deploy failed');
      check(
        spellWindups.some((w) => w.cardId === 'wiz_fireball') && !spellImpacts.includes('wiz_fireball'),
        `wiz_fireball must fire playSpellWindup immediately and defer playSpellImpact, got windups=${JSON.stringify(spellWindups)}, impacts=${JSON.stringify(spellImpacts)}`
      );
      stepSim(engSfx, 1.25, 0.05);
      check(
        spellImpacts.includes('wiz_fireball'),
        `wiz_fireball must fire playSpellImpact after 1.25s travel delay, got ${JSON.stringify(spellImpacts)}`
      );

      engSfx.mana = 10;
      engSfx.hand[0] = 'arrow_rain';
      check(engSfx.tryDeployCardAt(0, 420, 420) === true, 'arrow_rain deploy failed');
      check(
        spellWindups.some((w) => w.cardId === 'arrow_rain') && !spellImpacts.includes('arrow_rain'),
        `arrow_rain must fire playSpellWindup immediately and defer playSpellImpact, got windups=${JSON.stringify(spellWindups)}, impacts=${JSON.stringify(spellImpacts)}`
      );
      stepSim(engSfx, 0.35, 0.05);
      check(
        spellImpacts.includes('arrow_rain'),
        `arrow_rain must fire playSpellImpact after 0.35s travel delay, got ${JSON.stringify(spellImpacts)}`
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
      expHudSrc.includes('battle-card-role-icon') &&
        expHudSrc.includes('ROLE_META[def.primaryRole]') &&
        /def\.kind\s*!==\s*['"]spell['"][\s\S]{0,200}battle-card-role-icon[\s\S]{0,120}size=\{14\}/.test(expHudSrc) &&
        /\.battle-card-role-icon\s*\{[^}]*top:\s*3px\s*;[^}]*right:\s*3px\s*;/.test(cssSrc) &&
        !/\.battle-card-role-icon\s*\{[^}]*display:\s*none/.test(cssSrc) &&
        !/\.battle-card-badge:not\(\.is-count\)\s*\{\s*display:\s*none\s*;/.test(cssSrc) &&
        expHudSrc.includes('battle-card-badge is-count') &&
        /\.battle-card-badge\.is-count\s*\{[^}]*bottom:\s*2px\s*;[^}]*right:\s*2px\s*;/.test(cssSrc) &&
        /@media\s*\(\s*max-width:\s*559px\s*\)\s*\{[\s\S]*?\.battle-card-name\s*\{[^}]*-webkit-line-clamp:\s*2/.test(cssSrc),
      'Battle hand must render 14px .battle-card-role-icon top-right for troops & buildings (omitted for spells) across all viewports, keep .battle-card-badge.is-count at bottom:2px;right:2px;, and allow 2-line .battle-card-name'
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

    // 5. Track 3: Citadel-only Tier 0 boot keys (24..28) + Tier 1 warmup keys
    const bootKeys = getBootCriticalKeys(createDefaultSave());
    check(
      bootKeys.length >= 24 &&
        bootKeys.length <= 28 &&
        bootKeys.includes('bg_citadel_hub') &&
        bootKeys.includes('npc_sheep_walk') &&
        bootKeys.includes('npc_chicken_walk') &&
        bootKeys.includes('castle_keep_lv1') &&
        bootKeys.includes('castle_warcollege_lv1') &&
        bootKeys.includes('bldg_human_shrine') &&
        bootKeys.includes('icon_coins') &&
        bootKeys.includes('cmd_monarch') &&
        !bootKeys.includes('icon_dawn_cross') &&
        !bootKeys.includes('thumb_elven_greatwood') &&
        !bootKeys.includes('gate_sylvan') &&
        !bootKeys.includes('bg_elven_greatwood') &&
        !bootKeys.includes('castle_forge_lv1') &&
        !bootKeys.includes('castle_treasury_lv1') &&
        !bootKeys.includes('castle_masons_lv1') &&
        !bootKeys.includes('castle_spire_lv1') &&
        !bootKeys.includes('bldg_orc_hut') &&
        !bootKeys.includes('bg_orc_war_marsh'),
      `Tier 0 getBootCriticalKeys mismatch: len=${bootKeys.length}, expected 24..28 Citadel Frame-1 assets only`
    );
    const tier1Keys = ctx.getTier1WarmupKeys(createDefaultSave());
    check(
      tier1Keys.includes('bg_elven_greatwood') &&
        tier1Keys.includes('thumb_elven_greatwood') &&
        tier1Keys.includes('thumb_wizard_ember_spire') &&
        tier1Keys.includes('gate_sylvan') &&
        tier1Keys.includes('icon_dawn_cross') &&
        tier1Keys.includes('unit_guard_walk') &&
        !tier1Keys.includes('bg_orc_war_marsh'),
      'Tier 1 getTier1WarmupKeys mismatch: must include primary world, thumbs, all icons, and equipped deck sprites'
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
      const codeOnly = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
      if (/ctx\.filter\b/.test(codeOnly)) filterMatches.push(path.relative(ROOT_DIR, f));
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

}
