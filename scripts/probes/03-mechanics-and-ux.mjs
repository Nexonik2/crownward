export async function runMechanicsUxProbes(ctx) {
  const {
    fs,
    path,
    sharp,
    ROOT_DIR,
    check,
    advise,
    runProbe,
    createMockCanvas,
    createHeadlessEngine,
    stepSim,
    engineMod,
    kwMod,
    castleSceneMod,
    spritesMod,
    animMod,
    ALL_FACTION_IDS,
    ALL_COMMANDER_IDS,
    ALL_CARD_IDS,
    createDefaultSave,
    parseAndMigrateSave,
    CARD_DEFS,
    CASTLE_BUILDINGS,
    EXPEDITIONS,
    WORLD_ORDER,
    FACTION_DEFS,
    COMMANDER_DEFS,
    ROYAL_KITS,
    getCardStatsAtLevel,
    generateLaneWave,
    formatCompactNumber,
    getLockedLaneForWave,
    ExpeditionEngine,
    SPRITE_KEYS,
    spriteRegistry,
    getBootCriticalKeys,
    getWorldSpriteKeys,
    soundEngine,
    BOOT_CORE_SFX_KEYS,
    CastleDioramaEngine,
    prewarmOutlinedSheet,
  } = ctx;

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

        // Unmute SFX -> immediate UI SFX + trickle-decode completion (no 68-clip synchronous storm)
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
            soundEngine.sfxBuffers.size < 68,
          `unlock() must decode UI SFX immediately without launching a 68-clip synchronous storm (size=${soundEngine.sfxBuffers.size})`
        );
        for (let wait = 0; wait < 140 && soundEngine.sfxBuffers.size < 68; wait++) {
          await new Promise((r) => setTimeout(r, 25));
        }
        check(
          sfxFetchCount === 68 &&
            soundEngine.sfxBuffers.size === 68 &&
            peakFetchConcurrency >= 1 &&
            peakFetchConcurrency <= 4,
          `SFX trickle preload concurrency expected in [1, 4] across 68 samples, got peak=${peakFetchConcurrency}, count=${sfxFetchCount}, size=${soundEngine.sfxBuffers.size}`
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
          `Expected generation 1 to launch only the 3 immediate UI SFX workers (no 68-clip storm), got ${releaseGen1.length}`
        );

        // Rapid mute -> unmute mid-preload: spawns generation 2 while generation 1 is exiting
        soundEngine.setUserSfxMuted(true);
        fetchPhase = 2;
        soundEngine.setUserSfxMuted(false);

        // Wait for generation 2 trickle-decode to finish the 65 combat samples, then release stalled generation 1 UI SFX promises
        for (let w = 0; w < 140 && soundEngine.sfxBuffers.size < 65; w++) {
          await new Promise((r) => setTimeout(r, 25));
        }
        for (const rel of releaseGen1) rel();
        for (let w = 0; w < 20 && soundEngine.sfxBuffers.size < 68; w++) {
          await new Promise((r) => setTimeout(r, 25));
        }

        check(
          soundEngine.sfxBuffers.size === 68 && soundEngine.sfxPreloaded === true,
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

    const bootKeys = getBootCriticalKeys(createDefaultSave());
    const bootIcons = bootKeys.filter((k) => k.startsWith('icon_'));
    const tier1Icons = ctx.getTier1WarmupKeys(createDefaultSave()).filter((k) => k.startsWith('icon_'));
    const deferredIcons = spritesMod.getDeferredUiIconKeys();
    check(
      bootKeys.length >= 24 &&
        bootKeys.length <= 28 &&
        bootIcons.length >= 16 &&
        bootIcons.length <= 20 &&
        bootIcons.includes('icon_coins') &&
        bootIcons.includes('icon_gear') &&
        tier1Icons.length === 48 &&
        tier1Icons.includes('icon_dawn_cross') &&
        deferredIcons.length === 0,
      `Citadel boot & Tier 1 icon check mismatch: bootTotal=${bootKeys.length} bootIcons=${bootIcons.length} tier1Icons=${tier1Icons.length} deferred=${deferredIcons.length}`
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

}
