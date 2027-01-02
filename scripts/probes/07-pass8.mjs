export async function runPass8Probes(ctx) {
  const {
    fs,
    path,
    sharp,
    ROOT_DIR,
    check,
    advise,
    runProbe,
    createHeadlessEngine,
    stepSim,
    createDefaultSave,
    ALL_COMMANDER_IDS,
    CARD_DEFS,
    CASTLE_BUILDINGS,
    COMMANDER_DEFS,
    ROYAL_KITS,
    ExpeditionEngine,
    SPRITE_KEYS,
    getBootCriticalKeys,
    getBootCanvasKeys,
    getBootDomKeys,
    getTier1WarmupKeys,
    getWorldSpriteKeys,
    getFactionSpriteKeys,
    FACTION_TURRET_SPRITE_KEYS,
    BOOT_CORE_SFX_KEYS,
  } = ctx;

  // =========================================================================
  // Probe R65: Pass 8 — 13 New Sprites Hygiene, Foot-Anchor & Archive Parity
  // =========================================================================
  await runProbe('Probe R65: Pass 8 13 New Sprites Hygiene, Foot-Anchor & Archive Parity', async () => {
    check(SPRITE_KEYS.length === 257, `SPRITE_KEYS.length expected 257, got ${SPRITE_KEYS.length}`);

    const nonMonarchCmds = ALL_COMMANDER_IDS.filter((id) => id !== 'monarch');
    check(nonMonarchCmds.length === 9, `Expected 9 non-Monarch commanders, got ${nonMonarchCmds.length}`);

    for (const cmdId of nonMonarchCmds) {
      const key = `cmd_${cmdId}_ready`;
      check(SPRITE_KEYS.includes(key), `SPRITE_KEYS missing ${key}`);
      const pubPath = path.join(ROOT_DIR, 'public/sprites', `${key}.webp`);
      const arcPath = path.join(ROOT_DIR, 'asset-archive/sprites', `${key}.webp`);
      const pubBuf = await fs.readFile(pubPath).catch(() => null);
      const arcBuf = await fs.readFile(arcPath).catch(() => null);
      if (!check(Boolean(pubBuf && pubBuf.length > 0), `Missing or empty public/sprites/${key}.webp`)) continue;
      check(Boolean(arcBuf && arcBuf.length > 0), `Missing or empty asset-archive/sprites/${key}.webp`);
      check(!pubBuf.includes(Buffer.from('VP8L')), `${key}.webp must not contain VP8L lossless chunk`);

      const { data, info } = await sharp(pubBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      check(info.width === 256 && info.height === 256, `${key}.webp expected 256x256, got ${info.width}x${info.height}`);

      let opaque = 0;
      let lower28Opaque = 0;
      let sumX = 0;
      let maxY = -1;
      let strictMag = 0;
      let softPink = 0;
      const lowerStart = Math.floor(info.height * 0.72); // >= 184

      for (let y = 0; y < info.height; y++) {
        for (let x = 0; x < info.width; x++) {
          const p = (y * info.width + x) * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          const a = data[p + 3];
          if (a > 20) {
            opaque++;
            sumX += x;
            if (y > maxY) maxY = y;
            if (y >= lowerStart) lower28Opaque++;
          }
          if (a > 10 && r > 100 && b > 100 && g < Math.min(r, b) - 35) strictMag++;
          if (a > 10 && (a < 235 || r > 130) && r > 90 && b > 90 && g < Math.min(r, b) - 18) softPink++;
        }
      }

      const comX = opaque > 0 ? sumX / opaque : -1;
      check(
        opaque >= 800 && lower28Opaque >= 50 && maxY >= 215 && comX >= 70 && comX <= 186,
        `${key}.webp geometry out of bounds (opaque=${opaque}, lower28=${lower28Opaque}, maxY=${maxY}, comX=${comX.toFixed(1)})`
      );
      check(
        strictMag === 0 && softPink === 0,
        `${key}.webp leaked magenta/soft-pink pixels (strict=${strictMag}, softPink=${softPink})`
      );
    }

    for (const fid of ['sylvan', 'solar', 'orcs', 'pyre']) {
      const key = `tower_turret_${fid}`;
      check(FACTION_TURRET_SPRITE_KEYS[fid] === key, `FACTION_TURRET_SPRITE_KEYS.${fid} expected ${key}, got ${FACTION_TURRET_SPRITE_KEYS[fid]}`);
      check(SPRITE_KEYS.includes(key), `SPRITE_KEYS missing ${key}`);

      const pubPath = path.join(ROOT_DIR, 'public/sprites', `${key}.webp`);
      const arcPath = path.join(ROOT_DIR, 'asset-archive/sprites', `${key}.webp`);
      const pubBuf = await fs.readFile(pubPath).catch(() => null);
      const arcBuf = await fs.readFile(arcPath).catch(() => null);
      if (!check(Boolean(pubBuf && pubBuf.length > 0), `Missing or empty public/sprites/${key}.webp`)) continue;
      check(Boolean(arcBuf && arcBuf.length > 0), `Missing or empty asset-archive/sprites/${key}.webp`);
      check(!pubBuf.includes(Buffer.from('VP8L')), `${key}.webp must not contain VP8L lossless chunk`);

      const { data, info } = await sharp(pubBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      check(info.width === 256 && info.height === 256, `${key}.webp expected 256x256, got ${info.width}x${info.height}`);

      let opaque = 0;
      let strictMag = 0;
      let softPink = 0;
      for (let i = 0; i < info.width * info.height; i++) {
        const p = i * 4;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const a = data[p + 3];
        if (a > 20) opaque++;
        if (a > 10 && r > 100 && b > 100 && g < Math.min(r, b) - 35) strictMag++;
        if (a > 10 && r > 90 && b > 90 && g < Math.min(r, b) - 18) softPink++;
      }
      check(opaque >= 800, `${key}.webp has insufficient opaque pixels (${opaque})`);
      check(
        strictMag === 0 && softPink === 0,
        `${key}.webp leaked magenta/soft-pink pixels (strict=${strictMag}, softPink=${softPink})`
      );
    }
  });

  // =========================================================================
  // Probe R66: Pass 8 — 9 Signature Keep Attacks, Effects & Scaling
  // =========================================================================
  await runProbe('Probe R66: Pass 8 9 Signature Keep Attacks, Effects & Forge/Windstride Scaling', async () => {
    check(
      COMMANDER_DEFS.monarch.readySpriteKey === undefined &&
        COMMANDER_DEFS.monarch.keepAttack === undefined,
      'COMMANDER_DEFS.monarch must omit readySpriteKey and keepAttack (delegated to ROYAL_KITS)'
    );

    const expectedCmdIds = ['aurelia', 'lyra', 'oakheart', 'leos', 'solon', 'grimgut', 'tinkerspark', 'ignis', 'vex'];
    for (const cmdId of expectedCmdIds) {
      const cmd = COMMANDER_DEFS[cmdId];
      check(
        cmd.readySpriteKey === `cmd_${cmdId}_ready` && Boolean(cmd.keepAttack),
        `COMMANDER_DEFS.${cmdId} must define readySpriteKey and keepAttack`
      );
      const ka = cmd.keepAttack;
      const dps = ka.damage / ka.cooldown;
      check(
        dps >= 40 && dps <= 49,
        `COMMANDER_DEFS.${cmdId}.keepAttack DPS (${dps.toFixed(2)}) outside ~42-47 balance band`
      );

      const sv = createDefaultSave();
      sv.unlockedCommanders = [...ALL_COMMANDER_IDS];
      sv.equippedCommander = cmdId;
      sv.castleLevels.forge = 1;
      sv.castleLevels.masons = 1;

      const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
      try {
        engine.units = [];
        engine.playerUnits = [];
        engine.enemyUnits = [];
        engine.projectiles = [];
        engine.pendingClusters = [];
        engine.unitCachesDirty = true;
        engine.monarchAtkCd = 0;

        const makeTestEnemy = (id, x, y) => ({
          id,
          team: 'enemy',
          lane: 0,
          x,
          y,
          hp: 1500,
          maxHp: 1500,
          shieldHp: 0,
          maxShieldHp: 0,
          speed: 0,
          damage: 5,
          attackRange: 30,
          sightRange: 100,
          attackCooldown: 2,
          attackCd: 2,
          radius: 14,
          drawSize: 48,
          mass: 1,
          armorPct: 0,
          hitFlash: 0,
          kbVx: 0,
          kbVy: 0,
          outOfCombatTimer: 0,
          slowTimer: 0,
          slowFactor: 0,
          burnTimer: 0,
          burnDps: 0,
          stunTimer: 0,
          shatterTimer: 0,
          markStacks: 0,
          isRanged: false,
          walkSpriteKey: 'enemy_goblin_walk',
          attackSpriteKey: 'enemy_goblin_attack',
          anim: { phase: 0, isMoving: false },
          attackAnim: 0,
          attackFired: false,
          facingLeft: false,
          aliveSec: 1,
        });

        const primary = makeTestEnemy(9001, 420, 1000);
        const nearSplash = makeTestEnemy(9002, 444, 1000); // 24px away (inside 36px & 45px)
        const farNoSplash = makeTestEnemy(9003, 510, 1000); // 90px away (outside splashRadius + radius)
        engine.units.push(primary, nearSplash, farNoSplash);
        engine.unitCachesDirty = true;

        engine.updateSimulation(0.05);
        check(
          engine.projectiles.length === 1 &&
            engine.projectiles[0].style === ka.projectileStyle &&
            engine.projectiles[0].damage === ka.damage,
          `${cmdId} Keep attack projectile mismatch: got ${JSON.stringify(engine.projectiles[0])}`
        );

        stepSim(engine, 0.9, 0.05);
        check(primary.hp < 1500, `${cmdId} Keep projectile must damage primary enemy (hp=${primary.hp})`);
        check(farNoSplash.hp === 1500, `${cmdId} Keep projectile must not hit far enemy at 90px (hp=${farNoSplash.hp})`);

        if (cmdId === 'oakheart') {
          check(
            primary.slowTimer > 0 && Math.abs(primary.slowFactor - 0.25) < 1e-6,
            `oakheart Thornwood Bolt must apply 25% slow (slowTimer=${primary.slowTimer}, slowFactor=${primary.slowFactor})`
          );
        } else if (cmdId === 'leos') {
          check(primary.y < 1000, `leos Bronze Javelin must knock back primary enemy upward (y=${primary.y})`);
        } else if (cmdId === 'solon') {
          check(primary.shatterTimer > 0, `solon Sunforge Bolt must apply Shatter Armor (shatterTimer=${primary.shatterTimer})`);
        } else if (cmdId === 'grimgut') {
          check(
            nearSplash.hp < 1500 && (nearSplash.y < 1000 || nearSplash.x > 444) && primary.y < 1000,
            `grimgut Ironjaw Throwing Axe must cleave 36px and knock back primary & splash enemies (nearHp=${nearSplash.hp}, nearPos=(${nearSplash.x.toFixed(1)},${nearSplash.y.toFixed(1)}), priY=${primary.y.toFixed(1)})`
          );
        } else if (cmdId === 'tinkerspark') {
          check(
            nearSplash.hp < 1500,
            `tinkerspark Scrap Shot must splash enemies within 45px (nearHp=${nearSplash.hp})`
          );
        } else if (cmdId === 'ignis') {
          check(
            primary.burnTimer > 0 && primary.burnDps === Math.round(ka.damage * 0.2),
            `ignis Pyre Firebolt must apply 20% burnDps (${Math.round(ka.damage * 0.2)}), got burnTimer=${primary.burnTimer} burnDps=${primary.burnDps}`
          );
        } else if (cmdId === 'vex') {
          check(
            primary.slowTimer > 0 && Math.abs(primary.slowFactor - 0.35) < 1e-6,
            `vex Chrono Bolt must apply 35% slow (slowTimer=${primary.slowTimer}, slowFactor=${primary.slowFactor})`
          );
        }
      } finally {
        engine.destroy();
      }
    }

    // Royal Forge Lv.1..5 damage scaling & Lv.5 + Windstride Crest fire rate scaling on non-Monarch
    const forgeMults = [1.0, 1.12, 1.24, 1.38, 1.55];
    for (let flv = 1; flv <= 5; flv++) {
      const sv = createDefaultSave();
      sv.unlockedCommanders = ['monarch', 'grimgut'];
      sv.equippedCommander = 'grimgut';
      sv.castleLevels.keep = 3;
      sv.castleLevels.forge = flv;
      sv.castleLevels.masons = 1;
      sv.equippedBlessings = flv === 5 ? ['windstride_crest'] : [];

      const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
      try {
        engine.units = [];
        engine.projectiles = [];
        engine.pendingClusters = [];
        engine.monarchAtkCd = 0;
        engine.units.push({
          id: 9100 + flv,
          team: 'enemy',
          lane: 0,
          x: 420,
          y: 1000,
          hp: 2000,
          maxHp: 2000,
          shieldHp: 0,
          maxShieldHp: 0,
          speed: 0,
          damage: 5,
          attackRange: 30,
          sightRange: 100,
          attackCooldown: 2,
          attackCd: 2,
          radius: 14,
          drawSize: 48,
          mass: 1,
          armorPct: 0,
          hitFlash: 0,
          kbVx: 0,
          kbVy: 0,
          outOfCombatTimer: 0,
          slowTimer: 0,
          slowFactor: 0,
          burnTimer: 0,
          burnDps: 0,
          stunTimer: 0,
          shatterTimer: 0,
          markStacks: 0,
          isRanged: false,
          walkSpriteKey: 'enemy_goblin_walk',
          attackSpriteKey: 'enemy_goblin_attack',
          anim: { phase: 0, isMoving: false },
          attackAnim: 0,
          attackFired: false,
          facingLeft: false,
          aliveSec: 1,
        });
        engine.unitCachesDirty = true;
        engine.updateSimulation(0.05);

        const expectedDmg = Math.round(COMMANDER_DEFS.grimgut.keepAttack.damage * forgeMults[flv - 1]);
        const rateMult = (flv === 5 ? 1.18 : 1) * (flv === 5 ? 1.15 : 1);
        const expectedCd = Math.max(0.28, COMMANDER_DEFS.grimgut.keepAttack.cooldown / rateMult);
        check(
          engine.projectiles.length === 1 && engine.projectiles[0].damage === expectedDmg,
          `Forge Lv.${flv} Grimgut Keep DMG expected ${expectedDmg}, got ${engine.projectiles[0]?.damage}`
        );
        check(
          Math.abs(engine.monarchAtkCd - expectedCd) < 1e-4,
          `Forge Lv.${flv} Grimgut cooldown expected ${expectedCd.toFixed(4)}, got ${engine.monarchAtkCd.toFixed(4)}`
        );
      } finally {
        engine.destroy();
      }
    }
  });

  // =========================================================================
  // Probe R67: Pass 8 — Faction Side Turrets (Zero Balance Drift + Visuals)
  // =========================================================================
  await runProbe('Probe R67: Pass 8 Faction Side Turrets (Zero Balance Drift + Visual Match)', async () => {
    const cases = [
      { cmdId: 'monarch', faction: 'crownward', expectedStyle: 'arrow' },
      { cmdId: 'lyra', faction: 'sylvan', expectedStyle: 'emerald_arrow' },
      { cmdId: 'leos', faction: 'solar', expectedStyle: 'sunbolt' },
      { cmdId: 'grimgut', faction: 'orcs', expectedStyle: 'boulder' },
      { cmdId: 'ignis', faction: 'pyre', expectedStyle: 'ember_bolt' },
    ];

    for (const masonsLv of [2, 5]) {
      const dmgMult = masonsLv >= 5 ? 1.9 : 1.0;
      const expectedDmg = Math.round(16 * dmgMult);

      for (const c of cases) {
        const sv = createDefaultSave();
        sv.unlockedCommanders = [...ALL_COMMANDER_IDS];
        sv.equippedCommander = c.cmdId;
        sv.castleLevels.keep = 3;
        sv.castleLevels.masons = masonsLv;

        const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
        try {
          engine.units = [];
          engine.projectiles = [];
          engine.pendingClusters = [];
          engine.monarchAtkCd = 99;
          engine.turretCds = [0, 99];

          const tx = engine.getLaneX(0, 1065);
          engine.units.push({
            id: 9200,
            team: 'enemy',
            lane: 0,
            x: tx,
            y: 900, // 165px away (< 275 range)
            hp: 1000,
            maxHp: 1000,
            shieldHp: 0,
            maxShieldHp: 0,
            speed: 0,
            damage: 5,
            attackRange: 30,
            sightRange: 100,
            attackCooldown: 2,
            attackCd: 2,
            radius: 14,
            drawSize: 48,
            mass: 1,
            armorPct: 0,
            hitFlash: 0,
            kbVx: 0,
            kbVy: 0,
            outOfCombatTimer: 0,
            slowTimer: 0,
            slowFactor: 0,
            burnTimer: 0,
            burnDps: 0,
            stunTimer: 0,
            shatterTimer: 0,
            markStacks: 0,
            isRanged: false,
            walkSpriteKey: 'enemy_goblin_walk',
            attackSpriteKey: 'enemy_goblin_attack',
            anim: { phase: 0, isMoving: false },
            attackAnim: 0,
            attackFired: false,
            facingLeft: false,
            aliveSec: 1,
          });
          engine.unitCachesDirty = true;
          engine.updateSimulation(0.05);

          const p = engine.projectiles[0];
          check(
            engine.projectiles.length === 1 &&
              p.kind === 'turret_bolt' &&
              p.style === c.expectedStyle &&
              p.damage === expectedDmg &&
              p.splashRadius === 0 &&
              (p.burnDps ?? 0) === 0 &&
              Math.abs(engine.turretCds[0] - 0.85) < 1e-4,
            `Masons Lv.${masonsLv} ${c.faction} turret mismatch: ${JSON.stringify(p)}, cd=${engine.turretCds[0]}`
          );
        } finally {
          engine.destroy();
        }
      }
    }
  });

  // =========================================================================
  // Probe R68: Pass 8 — Retired Armory, Inline Royal Weapon & Blessings in Commanders
  // =========================================================================
  await runProbe('Probe R68: Pass 8 Retired Armory, Inline Royal Weapon & Blessings in Commanders', async () => {
    for (const [kitId, kit] of Object.entries(ROYAL_KITS)) {
      check(
        !('hpBonus' in kit) && !('moveSpeed' in kit) && !('attackRange' in kit),
        `ROYAL_KITS.${kitId} must retire dead fields hpBonus, moveSpeed, and attackRange`
      );
    }
    check(
      CASTLE_BUILDINGS.forge.shortRole === 'Commander Damage & Royal Weapons' &&
        CASTLE_BUILDINGS.forge.levelDescriptions[1].includes('Keep Commander damage'),
      'CASTLE_BUILDINGS.forge copy must reflect all Keep Commanders scaling'
    );

    const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
    const monarchRenSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/monarchRenderer.ts'), 'utf8');
    const studioSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/AssetStudio.tsx'), 'utf8');

    check(
      !castleHudSrc.includes('heroesSubView') &&
        !castleHudSrc.includes('armoryInfo') &&
        !castleHudSrc.includes('btn-back-heroes') &&
        !castleHudSrc.includes('armory-stat-chips') &&
        !castleHudSrc.includes('armory-stat-grid') &&
        !castleHudSrc.includes('Keep +{kit.hpBonus}') &&
        !castleHudSrc.includes('Range {kit.attackRange}'),
      'CastleHUD.tsx must completely retire Armory sub-view and dead stat fields'
    );
    check(
      castleHudSrc.includes('CommanderSpotlightPreview') &&
        castleHudSrc.includes('drawReadyCommanderSprite') &&
        castleHudSrc.includes("save.equippedCommander === 'monarch'") &&
        castleHudSrc.includes('hero-weapon-selector') &&
        castleHudSrc.includes('hero-keep-attack-summary') &&
        castleHudSrc.includes('id="commanders-blessings-section"') &&
        castleHudSrc.includes('spire-blessings-cta') &&
        castleHudSrc.includes('Manage Arcane Blessings'),
      'CastleHUD.tsx must wire unified Commanders modal, inline Royal Weapon selector, and Arcane Blessings'
    );
    check(
      monarchRenSrc.includes('export function drawReadyCommanderSprite') &&
        /function drawReadyMonarchSprite[\s\S]{0,400}drawReadyCommanderSprite\s*\(/.test(monarchRenSrc),
      'monarchRenderer.ts must export drawReadyCommanderSprite and delegate drawReadyMonarchSprite to it'
    );
    check(
      studioSrc.includes('drawReadyCommanderSprite') &&
        studioSrc.includes('FACTION_TURRET_SPRITE_KEYS'),
      'AssetStudio.tsx must preview cmd_*_ready sprites via drawReadyCommanderSprite and FACTION_TURRET_SPRITE_KEYS'
    );
  });

  // =========================================================================
  // Probe R69: Pass 8 — Track 3 Boot Speedup & Battle Code-Splitting
  // =========================================================================
  await runProbe('Probe R69: Pass 8 Track 3 Boot Speedup & Battle Code-Splitting', async () => {
    const htmlSrc = await fs.readFile(path.join(ROOT_DIR, 'index.html'), 'utf8');
    const appSrc = await fs.readFile(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
    const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
    const portraitsSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/Portraits.tsx'), 'utf8');
    const engineSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/expeditionEngine.ts'), 'utf8');

    const preIdx = htmlSrc.indexOf('https://www.youtube.com');
    const sdkIdx = htmlSrc.indexOf('https://www.youtube.com/game_api/v1');
    check(
      preIdx > 0 && sdkIdx > preIdx && htmlSrc.includes('rel="preconnect"'),
      'index.html must place <link rel="preconnect" href="https://www.youtube.com" crossorigin /> before YouTube Playables SDK script'
    );

    const defSave = createDefaultSave();
    const bootKeys = getBootCriticalKeys(defSave);
    const canvasKeys = getBootCanvasKeys(defSave);
    const domKeys = getBootDomKeys(defSave);
    const tier1Keys = getTier1WarmupKeys(defSave);
    check(
      bootKeys.length >= 24 &&
        bootKeys.length <= 28 &&
        canvasKeys.length + domKeys.length >= bootKeys.length,
      `getBootCriticalKeys(default) expected 24..28 Citadel keys, got ${bootKeys.length} (canvas=${canvasKeys.length}, dom=${domKeys.length})`
    );
    check(
      !bootKeys.some((k) => k.startsWith('bg_') && k !== 'bg_citadel_hub') &&
        !bootKeys.some((k) => k.startsWith('thumb_')) &&
        !bootKeys.some((k) => k.startsWith('gate_')) &&
        !bootKeys.some((k) => k.endsWith('_ready')) &&
        !bootKeys.some((k) => k.startsWith('tower_turret_')) &&
        !bootKeys.some((k) => k.startsWith('asc_')),
      `getBootCriticalKeys(default) leaked non-Citadel assets: ${JSON.stringify(bootKeys)}`
    );
    check(BOOT_CORE_SFX_KEYS.length === 4, `BOOT_CORE_SFX_KEYS.length expected 4, got ${BOOT_CORE_SFX_KEYS.length}`);

    // Tier 1 & world helpers include Pass 8 sprites
    const svSylvan = createDefaultSave();
    svSylvan.unlockedCommanders = ['monarch', 'lyra'];
    svSylvan.equippedCommander = 'lyra';
    svSylvan.castleLevels.masons = 2;
    const sylvanWorldKeys = getWorldSpriteKeys('elven_greatwood', svSylvan);
    check(
      sylvanWorldKeys.includes('cmd_lyra_ready') && sylvanWorldKeys.includes('tower_turret_sylvan'),
      'getWorldSpriteKeys must include active Commander readySpriteKey and faction turret when Masons >= 2'
    );
    check(
      getFactionSpriteKeys('sylvan').includes('cmd_lyra_ready') &&
        getFactionSpriteKeys('sylvan').includes('tower_turret_sylvan'),
      'getFactionSpriteKeys(sylvan) must include cmd_lyra_ready and tower_turret_sylvan'
    );
    check(
      tier1Keys.includes('bg_elven_greatwood') && tier1Keys.includes('king_crossbow_ready'),
      'getTier1WarmupKeys must cover primary battlefront and equipped Commander ready sprite'
    );

    // Code-splitting & zero static expeditionEngine leakage
    const staticEngineImportRe = /^\s*import\s+(?!type\b)[^;]*expeditionEngine/m;
    check(
      !staticEngineImportRe.test(appSrc),
      'App.tsx must use import type ONLY for expeditionEngine (no static value import)'
    );
    check(
      !staticEngineImportRe.test(expHudSrc),
      'ExpeditionHUD.tsx must use import type ONLY for expeditionEngine (no static value import)'
    );
    check(
      appSrc.includes("import('./game/expeditionEngine')") &&
        appSrc.includes("import('./ui/ExpeditionHUD')") &&
        appSrc.includes('loadExpeditionModules') &&
        appSrc.includes('let cancelled = false;'),
      'App.tsx must dynamically import expeditionEngine & ExpeditionHUD with cancellation guard'
    );
    check(
      portraitsSrc.includes('export const CardPortrait') &&
        portraitsSrc.includes('export const CommanderPortrait') &&
        expHudSrc.includes("export { CardPortrait, CommanderPortrait } from './Portraits'") &&
        engineSrc.includes("export { collectArenaOutlineSpecs, type ArenaOutlineSpec } from './arenaPrewarm'"),
      'Portraits.tsx & arenaPrewarm.ts extraction and re-exports must be intact'
    );

    // Check dist/ bundle split if dist/ exists
    const distAssetsDir = path.join(ROOT_DIR, 'dist/assets');
    const distAssets = await fs.readdir(distAssetsDir).catch(() => []);
    if (check(distAssets.length > 0, 'dist/assets/ must exist (run npm run build first)')) {
      const entryJs = distAssets.find((f) => /^index-.*\.js$/.test(f));
      const engineChunk = distAssets.find((f) => /^expeditionEngine-.*\.js$/.test(f));
      const hudChunk = distAssets.find((f) => /^ExpeditionHUD-.*\.js$/.test(f));
      const studioChunk = distAssets.find((f) => /AssetStudio/i.test(f));
      check(Boolean(entryJs), `Missing dist/assets/index-*.js in ${JSON.stringify(distAssets)}`);
      check(Boolean(engineChunk), `Missing async expeditionEngine-*.js chunk in ${JSON.stringify(distAssets)}`);
      check(Boolean(hudChunk), `Missing async ExpeditionHUD-*.js chunk in ${JSON.stringify(distAssets)}`);
      check(!studioChunk, `AssetStudio chunk leaked into dist/assets/: ${studioChunk}`);
      if (entryJs) {
        const entryStat = await fs.stat(path.join(distAssetsDir, entryJs));
        advise(`Entry JS bundle ${entryJs}: ${(entryStat.size / 1024).toFixed(2)} kB (${entryStat.size} bytes; Pass 7 baseline 904,509 bytes)`);
        check(
          entryStat.size < 780_000,
          `Initial entry JS (${entryStat.size} bytes) must be significantly smaller than 904,509-byte Pass 7 baseline`
        );
      }
    }
  });

  // =========================================================================
  // Probe R70: Commander Active VFX & SFX Upgrade + UI/Citadel Polish
  // =========================================================================
  await runProbe('Probe R70: Commander Active VFX & SFX Upgrade + UI/Citadel Polish', async () => {
    const { soundEngine, dataMod } = ctx;
    const { FACTION_DEFS, getWorldUnlockRequirement } = dataMod ?? {};

    // 1. Verify soundEngine.playCommanderSkill covers all 12 Commander active kits using bundled WAV keys
    const expectedSfxPrimary = [
      ['monarch', 'crossbow', 'attack_crossbow'],
      ['monarch', 'longbow', 'spell_volley_whoosh'],
      ['monarch', 'warstaff', 'frost'],
      ['aurelia', undefined, 'deploy_crownward'],
      ['lyra', undefined, 'spell_volley_whoosh'],
      ['oakheart', undefined, 'deploy_sylvan'],
      ['leos', undefined, 'deploy_solar'],
      ['solon', undefined, 'spell_solar_flare'],
      ['grimgut', undefined, 'horn_boss'],
      ['tinkerspark', undefined, 'spell_barrel_roll'],
      ['ignis', undefined, 'spell_comet_incoming'],
      ['vex', undefined, 'deploy_pyre'],
    ];

    const audioDir = path.join(ROOT_DIR, 'public/audio');
    const wavFiles = new Set(
      (await fs.readdir(audioDir)).filter((f) => f.endsWith('.wav')).map((f) => f.replace(/\.wav$/, ''))
    );
    check(wavFiles.size === 68, `Expected 68 bundled WAVs, found ${wavFiles.size}`);

    const origPlaySample = soundEngine.playSampleOrFallback;
    const calls = [];
    soundEngine.playSampleOrFallback = (key, gain, fallback, opts) => {
      calls.push({ key, gain, opts });
    };
    try {
      for (const [cmdId, kitId, expectedPrimaryKey] of expectedSfxPrimary) {
        calls.length = 0;
        let threw = null;
        try {
          soundEngine.playCommanderSkill(cmdId, kitId);
        } catch (err) {
          threw = err;
        }
        check(!threw, `playCommanderSkill(${cmdId}, ${kitId}) threw: ${threw}`);
        check(
          calls.length >= 2 && calls[0].key === expectedPrimaryKey,
          `playCommanderSkill(${cmdId}, ${kitId}) expected primary '${expectedPrimaryKey}' with >=2 layers, got ${JSON.stringify(calls.map((c) => c.key))}`
        );
      }
      // Verify audio.ts maps every played key to an actual bundled WAV (no nonexistent keys)
      const audioSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/audio.ts'), 'utf8');
      for (const [cmdId, kitId] of expectedSfxPrimary) {
        calls.length = 0;
        soundEngine.playCommanderSkill(cmdId, kitId);
        for (const c of calls) {
          check(
            audioSrc.includes(`| '${c.key}'`),
            `SFX sample key '${c.key}' (used by ${cmdId}/${kitId ?? '-'}) must be in SfxSampleKey union in audio.ts`
          );
          const manifestMatch = audioSrc.match(new RegExp(`\\b${c.key}:\\s*['"]([^'"]+\\.wav)['"]`));
          check(
            Boolean(manifestMatch) && wavFiles.has(manifestMatch[1].replace(/^.*\//, '').replace(/\.wav$/, '')),
            `SFX sample key '${c.key}' must map to an existing bundled .wav file in public/audio/`
          );
        }
      }
    } finally {
      soundEngine.playSampleOrFallback = origPlaySample;
    }

    // 2. Headless triggerSkill1() VFX assertions across all 12 kits
    const makeEnemy = (id, x, y) => ({
      id,
      team: 'enemy',
      lane: x < 420 ? 0 : 1,
      x,
      y,
      hp: 1200,
      maxHp: 1200,
      shieldHp: 0,
      maxShieldHp: 0,
      speed: 0,
      damage: 5,
      attackRange: 30,
      sightRange: 100,
      attackCooldown: 2,
      attackCd: 2,
      radius: 14,
      drawSize: 48,
      mass: 1,
      armorPct: 0,
      hitFlash: 0,
      kbVx: 0,
      kbVy: 0,
      outOfCombatTimer: 0,
      slowTimer: 0,
      slowFactor: 0,
      burnTimer: 0,
      burnDps: 0,
      stunTimer: 0,
      shatterTimer: 0,
      markStacks: 0,
      isRanged: false,
      walkSpriteKey: 'enemy_goblin_walk',
      attackSpriteKey: 'enemy_goblin_attack',
      anim: { phase: 0, isMoving: false },
      attackAnim: 0,
      attackFired: false,
      facingLeft: false,
      aliveSec: 1,
    });

    const makeAlly = (id, x, y) => ({
      ...makeEnemy(id, x, y),
      team: 'player',
      hp: 200,
      maxHp: 400,
      hasteTimer: 0,
    });

    const skillCases = [
      ['solon', undefined],
      ['aurelia', undefined],
      ['lyra', undefined],
      ['monarch', 'longbow'],
      ['monarch', 'warstaff'],
      ['monarch', 'crossbow'],
      ['oakheart', undefined],
      ['leos', undefined],
      ['vex', undefined],
      ['grimgut', undefined],
      ['tinkerspark', undefined],
      ['ignis', undefined],
    ];

    for (const [cmdId, kitId] of skillCases) {
      const sv = createDefaultSave();
      sv.unlockedCommanders = [...ALL_COMMANDER_IDS];
      sv.equippedCommander = cmdId;
      if (kitId) sv.equippedKit = kitId;
      const { engine } = createHeadlessEngine(ExpeditionEngine, sv, 'elven_greatwood', 1);
      try {
        engine.phase = 'wave';
        engine.skill1Cd = 0;
        engine.units = [makeEnemy(9501, 210, 560), makeEnemy(9502, 240, 580), makeAlly(9503, 220, 820)];
        engine.projectiles = [];
        engine.rings = [];
        engine.dropVfx = [];
        engine.frostShards = [];
        engine.commanderBeamVfx = [];
        engine.commanderWaveVfx = [];
        engine.canopyLeaves = [];
        engine.bannerZones = [];
        engine.rebuildUnitCaches();

        engine.triggerSkill1();

        if (cmdId === 'solon') {
          check(
            engine.commanderBeamVfx.length === 1 && engine.commanderBeamVfx[0].bottomY >= 1000,
            'Solon must push full-lane vertical beam (bottomY >= 1000) into commanderBeamVfx'
          );
          check(engine.units[0].hp < 1200, 'Solon must still deal immediate damage');
        } else if (cmdId === 'aurelia') {
          check(
            engine.commanderBeamVfx.length === 1 && engine.bannerZones.length === 1,
            'Aurelia must push descending dawn pillar and bannerZone'
          );
        } else if (cmdId === 'lyra') {
          const stars = engine.projectiles.filter((p) => p.style === 'star_bolt');
          check(stars.length >= 12 && engine.units[0].markStacks >= 2, `Lyra must spawn >=12 star_bolt arrows & apply marks (stars=${stars.length}, marks=${engine.units[0].markStacks})`);
        } else if (cmdId === 'monarch' && kitId === 'longbow') {
          const arrows = engine.projectiles.filter((p) => p.style === 'arrow');
          check(arrows.length >= 14 && engine.units[0].slowTimer > 0, `Monarch longbow must spawn >=14 arrows & slow (arrows=${arrows.length})`);
        } else if (cmdId === 'monarch' && kitId === 'warstaff') {
          check(
            engine.projectiles.some((p) => p.style === 'arcane_bolt') && engine.frostShards.length > 0,
            'Monarch warstaff must spawn visual arcane_bolt lance and frostShards'
          );
        } else if (cmdId === 'monarch' && kitId === 'crossbow') {
          const bolts = engine.projectiles.filter((p) => p.style === 'piercing_bolt');
          check(bolts.length === 5 && engine.units[0].stunTimer > 0, 'Monarch crossbow must fire 5 piercing bolts and stun');
        } else if (cmdId === 'oakheart') {
          check(engine.canopyLeaves.length >= 14 && engine.units[2].hp > 200, 'Oakheart must spawn >=14 canopyLeaves and heal allies');
        } else if (cmdId === 'leos') {
          check(engine.commanderWaveVfx.length === 1 && engine.shieldWallTimer > 0, 'Leos must push commanderWaveVfx and set shieldWallTimer > 0');
        } else if (cmdId === 'vex') {
          check(engine.timeWarpTimer === 3.0 && engine.units[0].stunTimer >= 3.0, 'Vex must set timeWarpTimer=3.0 and stun enemies');
        } else if (cmdId === 'grimgut') {
          check(engine.hornHasteTimer === 5.0 && engine.rings.length >= 3, `Grimgut must set hornHasteTimer=5.0 and spawn >=3 shockwave rings (rings=${engine.rings.length})`);
        } else if (cmdId === 'tinkerspark') {
          check(engine.dropVfx.filter((d) => d.kind === 'keg').length === 3, 'Tinkerspark must spawn 3 keg dropVfx');
        } else if (cmdId === 'ignis') {
          check(engine.dropVfx.filter((d) => d.kind === 'meteor').length === 3, 'Ignis must spawn 3 meteor dropVfx');
        }

        // Verify wave reset clears transient commander VFX arrays
        engine.beginWave(1);
        check(
          engine.commanderBeamVfx.length === 0 &&
            engine.commanderWaveVfx.length === 0 &&
            engine.canopyLeaves.length === 0,
          `${cmdId} wave reset must clear commanderBeamVfx, commanderWaveVfx, and canopyLeaves`
        );
      } finally {
        engine.destroy();
      }
    }

    // 3. UI & Citadel polish contracts from preceding pass
    const dataSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/data.ts'), 'utf8');
    const castleHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/CastleHUD.tsx'), 'utf8');
    const expHudSrc = await fs.readFile(path.join(ROOT_DIR, 'src/ui/ExpeditionHUD.tsx'), 'utf8');
    const castleSceneSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/castleScene.ts'), 'utf8');
    const engineSrc = await fs.readFile(path.join(ROOT_DIR, 'src/game/expeditionEngine.ts'), 'utf8');

    check(!/Wave 20\s*★/.test(dataSrc), 'src/game/data.ts must contain zero "Wave 20 ★" strings');
    if (FACTION_DEFS && getWorldUnlockRequirement) {
      check(!String(getWorldUnlockRequirement('spartan_sun_gorge')).includes('★'), 'getWorldUnlockRequirement must omit ★');
    }
    check(castleHudSrc.includes('getDynamicRoleTag'), 'CastleHUD.tsx must define/use getDynamicRoleTag');
    check(
      expHudSrc.includes('item.spawnCount') &&
        engineSrc.includes('getEffectiveSpawnCount') &&
        engineSrc.includes('getCardStatsAtLevel(cardId, this.save.cardLevels[cardId] ?? 1).spawnCount'),
      'ExpeditionHUD.tsx must display engine getEffectiveSpawnCount (getCardStatsAtLevel + Twin Vial)'
    );
    check(
      castleSceneSrc.includes('FLAG_WAVE_RECTS') && castleSceneSrc.includes('drawSpriteWithWavingFlag'),
      'castleScene.ts must define FLAG_WAVE_RECTS and drawSpriteWithWavingFlag'
    );
    check(
      engineSrc.includes('drawCommanderSkillVfx') && !engineSrc.includes('ctx.filter'),
      'expeditionEngine.ts must render drawCommanderSkillVfx with zero ctx.filter usage'
    );
  });
}
