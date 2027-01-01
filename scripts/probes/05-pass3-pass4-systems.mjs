export async function runPass3Pass4SystemsProbes(ctx) {
  const {
    fs,
    path,
    React,
    renderToStaticMarkup,
    ROOT_DIR,
    vite,
    check,
    runProbe,
    createMockContext2D,
    createMockCanvas,
    createHeadlessEngine,
    stepSim,
    ALL_FACTION_IDS,
    ALL_CARD_IDS,
    createDefaultSave,
    parseAndMigrateSave,
    ALL_ASCENDED_PERK_IDS,
    PRESTIGE_CARD_BY_FACTION,
    ALL_RELIC_IDS,
    VALID_RELIC_IDS,
    getMaxEquippedRelics,
    CARD_DEFS,
    CASTLE_BUILDINGS,
    PERK_DEFS,
    ASCENDED_PERK_DEFS,
    ALL_PERK_DEFS,
    PERK_TREE_TAGS,
    getPerkDefById,
    computeTreePoints,
    FACTION_MASTERY_DEFS,
    PRESTIGE_HALL_CARDS,
    getCardUpgradeCostWithDiscount,
    RELIC_DEFS,
    getRelicDropChance,
    getRelicsForWorld,
    ROYAL_TRADER_OFFERS,
    isBuildingUnlocked,
    getPerkDescAtLevel,
    getCardStatsAtLevel,
    generateLaneWave,
    formatCompactNumber,
    ExpeditionEngine,
    spriteRegistry,
    tokenizeDecreeDesc,
    renderHighlightedDecreeDesc,
    soundEngine,
    getGroundShadowStamp,
    getTeamRingStamp,
    getShieldBubbleStamp,
    prewarmOutlinedSheet,
    getOutlinedStaticSprite,
    FactionManaBadge,
    getShortRoleLabel,
  } = ctx;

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
    check(getShortRoleLabel(CARD_DEFS.sun_knight) === 'Striker', `sun_knight role expected 'Striker', got '${getShortRoleLabel(CARD_DEFS.sun_knight)}'`);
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
      engFrenzy.overtimeActive = true;
      check(
        Math.abs(engFrenzy.getManaRegenRate() - 0.682 * 1.9) < 1e-6 &&
          engFrenzy.getFrenzyReason() === 'Mana Surge + Royal Frenzy',
        `Mana Surge + Royal Frenzy additive mismatch: rate=${engFrenzy.getManaRegenRate()}, reason='${engFrenzy.getFrenzyReason()}'`
      );

      engFrenzy.overtimeActive = false;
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
      stepSim(engHooks, 1.6, 0.05);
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
            idleFetchCount === 69 &&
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
        stepSim(engine, 0.35, 0.05);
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
  // Probe R50: Pass 4 Track F — All 13 Boss Relics (Lv.1-3), Pity & Slots
  // =======================================================================
  await runProbe('Probe R50: Pass 4 All 13 Boss Relics Runtime, Pity & Keep Lv.4 Slots', async () => {
    check(
      RELIC_DEFS.length === 13 &&
        getMaxEquippedRelics(3) === 2 &&
        getMaxEquippedRelics(4) === 3 &&
        getRelicDropChance(10) === 0 &&
        getRelicDropChance(100) === 0.52,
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
        stepSim(engine, 0.35, 0.05);
        const expSpell = Math.round(getCardStatsAtLevel('arrow_rain', 1).damage * 1.24);
        check(
          2000 - foe.hp === expSpell && foe.shatterTimer >= 2.39,
          `Solar Lens Lv.2 Spell expected ${expSpell} dmg & >=2.39s shatter after 0.35s step, got dmg=${2000 - foe.hp}, shatter=${foe.shatterTimer}`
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

    // 6. Boss Relic Drop Pity Counter (W10/W20 zero-drop & zero-pity, W30/W40 no pity increment, W50+ pity increment & guarantee)
    {
      // W20 with pity=4 and Math.random=0 must STILL yield 0 drops and 0 pity change
      const svW20 = createDefaultSave();
      svW20.relicPityCounter = 4;
      const cpW20 = [];
      const engW20 = new ExpeditionEngine(
        createMockCanvas(1280, 900),
        'elven_greatwood',
        20,
        svW20,
        {
          onHudUpdate: () => {},
          onWaveCheckpoint: (_cp, _cl, _b, _d, pity) => cpW20.push(pity),
          onRunComplete: () => {},
        }
      );
      const origRand = Math.random;
      try {
        if (engW20.phase === 'perk_draft') engW20.pickPerk(engW20.perkChoices[0].perk.id);
        Math.random = () => 0.0;
        engW20.pendingSpawns = [];
        engW20.units = [];
        engW20.onWaveCleared(false);
        check(
          engW20.bossChest?.relicFoundId === null &&
            engW20.relicPityCounter === 4 &&
            cpW20[0] === 4,
          `W20 Boss clear must yield 0 drops and preserve pity=4 (got chest=${engW20.bossChest?.relicFoundId}, pity=${engW20.relicPityCounter})`
        );
      } finally {
        Math.random = origRand;
        engW20.destroy();
      }

      // W30 dry Boss must NOT increment pity; W30 lucky roll (0.01 < 0.03) drops & resets pity
      const svW30 = createDefaultSave();
      svW30.relicPityCounter = 2;
      const engW30 = new ExpeditionEngine(
        createMockCanvas(1280, 900),
        'elven_greatwood',
        30,
        svW30,
        {
          onHudUpdate: () => {},
          onWaveCheckpoint: () => {},
          onRunComplete: () => {},
        }
      );
      try {
        if (engW30.phase === 'perk_draft') engW30.pickPerk(engW30.perkChoices[0].perk.id);
        Math.random = () => 0.99;
        engW30.pendingSpawns = [];
        engW30.units = [];
        engW30.onWaveCleared(false);
        check(
          engW30.bossChest?.relicFoundId === null && engW30.relicPityCounter === 2,
          `Dry W30 Boss must NOT increment pity (expected 2, got ${engW30.relicPityCounter})`
        );
      } finally {
        Math.random = origRand;
        engW30.destroy();
      }

      // W50 dry Boss increments pity (2 -> 3)
      const svDry = createDefaultSave();
      svDry.relicPityCounter = 2;
      const dryCheckpoints = [];
      const engDry = new ExpeditionEngine(
        createMockCanvas(1280, 900),
        'elven_greatwood',
        50,
        svDry,
        {
          onHudUpdate: () => {},
          onWaveCheckpoint: (_cp, _cl, _b, _d, pity) => dryCheckpoints.push(pity),
          onRunComplete: () => {},
        }
      );
      try {
        if (engDry.phase === 'perk_draft') engDry.pickPerk(engDry.perkChoices[0].perk.id);
        Math.random = () => 0.99; // miss (0.99 > 0.14)
        engDry.pendingSpawns = [];
        engDry.units = [];
        engDry.onWaveCleared(false);
        check(
          engDry.bossChest?.relicFoundId === null &&
            engDry.relicPityCounter === 3 &&
            dryCheckpoints[0] === 3,
          `Dry W50 Boss clear with pity=2 must increment pity to 3 (got chest=${engDry.bossChest?.relicFoundId}, pity=${engDry.relicPityCounter})`
        );
      } finally {
        Math.random = origRand;
        engDry.destroy();
      }

      // W50+ with pity >= 4 guarantees unowned world Relic drop & resets pity to 0
      const svPity4 = createDefaultSave();
      svPity4.relicPityCounter = 4;
      const foundEvents = [];
      const pityCheckpoints = [];
      let resPity = null;
      const engPity = new ExpeditionEngine(
        createMockCanvas(1280, 900),
        'spartan_sun_gorge',
        50,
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
        Math.random = () => 0.99; // would miss normally, but pity >= 4 at W50 guarantees drop!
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
          `W50 pity >= 4 must guarantee world Boss Relic drop & reset pity to 0 (events=${JSON.stringify(foundEvents)})`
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
        ALL_RELIC_IDS.length === 13 &&
        VALID_RELIC_IDS.size === 13 &&
        Array.isArray(def.awakenedCards) &&
        def.awakenedCards.length === 0 &&
        Object.keys(def.cardAspectChoice).length === 0,
      'createDefaultSave() Pass 4/6B defaults mismatch'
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

}
