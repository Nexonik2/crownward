import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './game/audio';
import { CastleDioramaEngine } from './game/castleScene';
import { CARD_DEFS, CASTLE_BUILDINGS, COMMANDER_DEFS } from './game/data';
import {
  ExpeditionEngine,
  ExpeditionHudSnapshot,
  ExpeditionResult,
} from './game/expeditionEngine';
import {
  ALL_CARD_IDS,
  ALL_COMMANDER_IDS,
  ALL_FACTION_IDS,
  CardId,
  CastleBuildingId,
  CommanderId,
  computeKingdomScore,
  createDefaultSave,
  ExpeditionId,
  FactionId,
  getRequiredDeckSize,
  getStarsForWave,
  MAX_DECK_SIZE,
  MonarchGender,
  RoyalKitId,
  SaveDataV1,
  SavedRunCheckpoint,
} from './game/saveSchema';
import { spriteRegistry } from './game/sprites';
import { ytPlayables } from './platform/ytPlayables';
import { CastleHUD } from './ui/CastleHUD';
import { ExpeditionHUD } from './ui/ExpeditionHUD';
import { GameIcon } from './ui/GameIcon';

const LazyAssetStudio = import.meta.env.DEV
  ? React.lazy(() => import('./ui/AssetStudio'))
  : null;

const StudioRouteShell: React.FC = () => {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    document.documentElement.classList.add('studio-mode');
    soundEngine.setMusicMuted(true);
    if (window.location.pathname.endsWith('/studio/')) {
      window.history.replaceState(null, '', '/studio');
    }
    let cancelled = false;
    void spriteRegistry.preloadAll().then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
      soundEngine.setMusicMuted(false);
      document.documentElement.classList.remove('studio-mode');
    };
  }, []);

  if (!ready || !LazyAssetStudio) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#12151c',
          color: '#fbbf24',
          fontFamily: 'system-ui, sans-serif',
          fontWeight: 700,
        }}
      >
        Loading Crownward Asset Studio...
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#12151c',
            color: '#93c5fd',
            fontFamily: 'system-ui, sans-serif',
          }}
        >
          Mounting Studio...
        </div>
      }
    >
      <LazyAssetStudio />
    </Suspense>
  );
};

const GameApp: React.FC = () => {
  const [bootReady, setBootReady] = useState(false);
  const [bootProgress, setBootProgress] = useState(0);
  const [save, setSave] = useState<SaveDataV1>(() => createDefaultSave());
  const [ytAudioEnabled, setYtAudioEnabled] = useState(true);
  const [systemPaused, setSystemPaused] = useState(false);
  const [tabHidden, setTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.hidden) : false
  );
  const [userPaused, setUserPaused] = useState(false);
  const [showDevPanel, setShowDevPanel] = useState(false);

  const [scene, setScene] = useState<'castle' | 'expedition'>('castle');
  const [selectedBuilding, setSelectedBuilding] = useState<CastleBuildingId | null>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? null : 'keep'
  );
  const [selectedLockedFaction, setSelectedLockedFaction] = useState<FactionId | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const canFullscreen =
    !ytPlayables.inPlayablesEnv &&
    typeof document !== 'undefined' &&
    Boolean(document.fullscreenEnabled && document.documentElement?.requestFullscreen);
  const [openCardsFactionReq, setOpenCardsFactionReq] = useState<{
    faction: FactionId;
    nonce: number;
  } | null>(null);
  const saveRef = useRef<SaveDataV1>(save);
  saveRef.current = save;

  const [activeExpedition, setActiveExpedition] = useState<{
    id: ExpeditionId;
    startWave: number;
    resumeCheckpoint: SavedRunCheckpoint | null;
  } | null>(null);
  const [expeditionHud, setExpeditionHud] = useState<ExpeditionHudSnapshot | null>(null);
  const [expeditionResult, setExpeditionResult] = useState<ExpeditionResult | null>(null);

  const castleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const castleEngineRef = useRef<CastleDioramaEngine | null>(null);

  const expCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const expEngineRef = useRef<ExpeditionEngine | null>(null);

  // Boot lifecycle: firstFrameReady -> loadData + preloadSprites -> gameReady
  useEffect(() => {
    ytPlayables.signalFirstFrameReady();

    const unsubAudio = ytPlayables.onAudioChange((enabled) => {
      setYtAudioEnabled(enabled);
      soundEngine.setYtAudioEnabled(enabled);
    });
    const unsubPause = ytPlayables.onPauseChange((paused) => {
      setSystemPaused(paused);
      soundEngine.setPaused(paused);
    });

    let cancelled = false;
    void (async () => {
      const [loadedSave] = await Promise.all([
        ytPlayables.initAndLoadSave(),
        spriteRegistry.preloadAll((ratio) => {
          if (!cancelled) setBootProgress(Math.round(ratio * 100));
        }),
      ]);
      if (cancelled) return;

      const audioOn = ytPlayables.isAudioEnabled();
      setYtAudioEnabled(audioOn);
      soundEngine.setYtAudioEnabled(audioOn);
      soundEngine.setUserMuted(loadedSave.userAudioMuted);
      setSave(loadedSave);
      ytPlayables.sendScore(computeKingdomScore(loadedSave));
      setBootReady(true);
      ytPlayables.signalGameReady();
    })();

    return () => {
      cancelled = true;
      unsubAudio();
      unsubPause();
    };
  }, []);

  // Unlock Web Audio on first user interaction
  useEffect(() => {
    const unlock = () => soundEngine.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    if (!canFullscreen) return;
    const syncFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    syncFs();
    document.addEventListener('fullscreenchange', syncFs);
    return () => document.removeEventListener('fullscreenchange', syncFs);
  }, [canFullscreen]);

  const handleToggleFullscreen = useCallback(() => {
    if (!canFullscreen) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    }
  }, [canFullscreen]);

  const persistSave = useCallback((updater: (prev: SaveDataV1) => SaveDataV1) => {
    setSave((prev) => {
      const next = updater(prev);
      void ytPlayables.saveProgress(next);
      ytPlayables.sendScore(computeKingdomScore(next));
      return next;
    });
  }, []);

  // Manage Castle Diorama Canvas Engine
  useEffect(() => {
    if (!bootReady || scene !== 'castle' || !castleCanvasRef.current) return;

    const engine = new CastleDioramaEngine(castleCanvasRef.current, save, {
      onSelectBuilding: (id) => {
        soundEngine.playClick();
        setSelectedLockedFaction(null);
        setSelectedBuilding(id);
      },
      onSelectFactionMonument: (factionId) => {
        soundEngine.playClick();
        if (saveRef.current.unlockedFactions.includes(factionId)) {
          setSelectedLockedFaction(null);
          setOpenCardsFactionReq((prev) => ({
            faction: factionId,
            nonce: (prev?.nonce ?? 0) + 1,
          }));
        } else {
          setSelectedBuilding(null);
          setSelectedLockedFaction(factionId);
        }
      },
    });
    castleEngineRef.current = engine;
    engine.setSelectedBuilding(selectedBuilding);
    return () => {
      engine.destroy();
      castleEngineRef.current = null;
    };
    // Intentionally recreate only when switching back to castle scene
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bootReady, scene]);

  useEffect(() => {
    castleEngineRef.current?.updateSave(save);
  }, [save]);

  useEffect(() => {
    castleEngineRef.current?.setSelectedBuilding(selectedBuilding);
  }, [selectedBuilding]);

  useEffect(() => {
    const onVis = () => setTabHidden(Boolean(document.hidden));
    const onHide = () => setTabHidden(true);
    const onShow = () => setTabHidden(Boolean(document.hidden));
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onHide);
    window.addEventListener('pageshow', onShow);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('pageshow', onShow);
    };
  }, []);

  useEffect(() => {
    const effectiveSystemPaused = systemPaused || tabHidden;
    castleEngineRef.current?.setPaused(effectiveSystemPaused);
    expEngineRef.current?.setSystemPaused(effectiveSystemPaused);
    soundEngine.setPaused(effectiveSystemPaused || userPaused);
  }, [systemPaused, tabHidden, userPaused]);

  // Manage Expedition Canvas Engine
  useEffect(() => {
    if (!bootReady || scene !== 'expedition' || !activeExpedition || !expCanvasRef.current) {
      return;
    }

    setExpeditionResult(null);
    const engine = new ExpeditionEngine(
      expCanvasRef.current,
      activeExpedition.id,
      activeExpedition.startWave,
      save,
      {
        onHudUpdate: (snap) => setExpeditionHud(snap),
        onWaveCheckpoint: (checkpoint, clearedWave) => {
          persistSave((prev) => {
            const nextBest = Math.max(prev.expeditionBestWave[checkpoint.expeditionId] ?? 0, clearedWave);
            const nextStars = Math.max(
              prev.expeditionStars[checkpoint.expeditionId] ?? 0,
              getStarsForWave(nextBest)
            );
            const nextCmds = new Set<CommanderId>(prev.unlockedCommanders);
            const nextFactions = new Set<FactionId>(prev.unlockedFactions);
            const nextCards = new Set<CardId>(prev.unlockedCards);
            if (nextBest >= 20) nextCmds.add('aurelia');
            if (checkpoint.expeditionId === 'elven_greatwood' && nextBest >= 20) {
              nextFactions.add('sylvan');
              nextCmds.add('lyra');
              nextCards.add('elf_sprites');
              nextCards.add('elf_archer');
            }
            if (checkpoint.expeditionId === 'spartan_sun_gorge' && nextBest >= 20) {
              nextFactions.add('solar');
              nextCmds.add('leos');
              nextCards.add('spartan_hoplites');
              nextCards.add('spartan_javelin');
            }
            if (checkpoint.expeditionId === 'spartan_sun_gorge' && nextBest >= 30) {
              nextCmds.add('tinkerspark');
            }
            if (checkpoint.expeditionId === 'orc_war_marsh' && nextBest >= 20) {
              nextFactions.add('pyre');
              nextCmds.add('ignis');
              nextCards.add('wiz_sparks');
              nextCards.add('wiz_pyro');
            }
            if (checkpoint.expeditionId === 'orc_war_marsh' && nextBest >= 30) {
              nextCmds.add('oakheart');
            }
            if (checkpoint.expeditionId === 'wizard_ember_spire' && nextBest >= 30) {
              nextCmds.add('solon');
              nextCmds.add('vex');
            }
            return {
              ...prev,
              expeditionBestWave: {
                ...prev.expeditionBestWave,
                [checkpoint.expeditionId]: nextBest,
              },
              expeditionStars: {
                ...prev.expeditionStars,
                [checkpoint.expeditionId]: nextStars,
              },
              unlockedFactions: Array.from(nextFactions),
              unlockedCommanders: Array.from(nextCmds),
              unlockedCards: Array.from(nextCards),
              activeRun: checkpoint,
            };
          });
        },
        onRunComplete: (result) => {
          setExpeditionResult(result);
          persistSave((prev) => {
            const prevBest = prev.expeditionBestWave[result.expeditionId] ?? 0;
            const nextBest = Math.max(prevBest, result.bestWaveReached);
            const nextStars = Math.max(
              prev.expeditionStars[result.expeditionId] ?? 0,
              getStarsForWave(nextBest)
            );
            const nextGatesBroken = prev.stats.gatesBroken + result.gatesBroken;
            const nextSpellsCast = prev.stats.spellsCast + result.spellsCast;
            const nextCrits = prev.stats.critsTriggered + result.critsTriggered;
            const nextCmds = new Set<CommanderId>(prev.unlockedCommanders);
            const nextFactions = new Set<FactionId>(prev.unlockedFactions);
            const nextCards = new Set<CardId>(prev.unlockedCards);
            if (nextBest >= 20) nextCmds.add('aurelia');
            if (result.expeditionId === 'elven_greatwood' && nextBest >= 20) {
              nextFactions.add('sylvan');
              nextCmds.add('lyra');
              nextCards.add('elf_sprites');
              nextCards.add('elf_archer');
            }
            if (result.expeditionId === 'spartan_sun_gorge' && nextBest >= 20) {
              nextFactions.add('solar');
              nextCmds.add('leos');
              nextCards.add('spartan_hoplites');
              nextCards.add('spartan_javelin');
            }
            if (result.expeditionId === 'orc_war_marsh' && nextBest >= 20) {
              nextFactions.add('pyre');
              nextCmds.add('ignis');
              nextCards.add('wiz_sparks');
              nextCards.add('wiz_pyro');
            }
            if (nextGatesBroken >= 25 || (result.expeditionId === 'spartan_sun_gorge' && nextBest >= 30)) {
              nextCmds.add('tinkerspark');
            }
            if (nextCrits >= 400 || (result.expeditionId === 'orc_war_marsh' && nextBest >= 30)) {
              nextCmds.add('oakheart');
            }
            if (nextSpellsCast >= 150 || (result.expeditionId === 'wizard_ember_spire' && nextBest >= 30)) {
              nextCmds.add('vex');
              nextCmds.add('solon');
            }
            return {
              ...prev,
              resources: {
                coins: prev.resources.coins + result.harvested.coins,
                wood: prev.resources.wood + result.harvested.wood,
                stone: prev.resources.stone + result.harvested.stone,
                gems: prev.resources.gems + result.harvested.gems,
              },
              expeditionBestWave: {
                ...prev.expeditionBestWave,
                [result.expeditionId]: nextBest,
              },
              expeditionStars: {
                ...prev.expeditionStars,
                [result.expeditionId]: nextStars,
              },
              unlockedFactions: Array.from(nextFactions),
              unlockedCommanders: Array.from(nextCmds),
              unlockedCards: Array.from(nextCards),
              activeRun: null,
              stats: {
                runsCompleted: prev.stats.runsCompleted + 1,
                totalWavesCleared: prev.stats.totalWavesCleared + result.wavesCleared,
                totalEnemiesDefeated: prev.stats.totalEnemiesDefeated + result.enemiesKilled,
                gatesBroken: nextGatesBroken,
                spellsCast: nextSpellsCast,
                critsTriggered: nextCrits,
                bestRunScore: Math.max(prev.stats.bestRunScore, result.runScore),
                cumulativeExpeditionScore:
                  prev.stats.cumulativeExpeditionScore + result.runScore,
              },
            };
          });
        },
      },
      activeExpedition.resumeCheckpoint
    );
    expEngineRef.current = engine;

    return () => {
      engine.destroy();
      expEngineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bootReady, scene, activeExpedition]);

  const handleToggleAudio = () => {
    const nextMuted = !save.userAudioMuted;
    soundEngine.setUserMuted(nextMuted);
    if (!nextMuted) {
      soundEngine.unlock();
      soundEngine.playClick();
    }
    persistSave((prev) => ({ ...prev, userAudioMuted: nextMuted }));
  };

  const handleToggleGender = (gender: MonarchGender) => {
    soundEngine.playArmoryEquip('monarch');
    persistSave((prev) => ({ ...prev, monarchGender: gender }));
  };

  const handleUpgradeBuilding = (id: CastleBuildingId) => {
    const def = CASTLE_BUILDINGS[id];
    const lv = save.castleLevels[id];
    if (lv >= def.maxLevel) {
      soundEngine.playDeny();
      return;
    }
    const cost = def.upgradeCosts[lv - 1];
    if (
      save.resources.coins < cost.coins ||
      save.resources.wood < cost.wood ||
      save.resources.stone < cost.stone ||
      save.resources.gems < cost.gems
    ) {
      soundEngine.playDeny();
      return;
    }
    soundEngine.playBuildingUpgrade(lv + 1, def.maxLevel);
    castleEngineRef.current?.triggerUpgradeBurst(id);
    persistSave((prev) => ({
      ...prev,
      resources: {
        coins: prev.resources.coins - cost.coins,
        wood: prev.resources.wood - cost.wood,
        stone: prev.resources.stone - cost.stone,
        gems: prev.resources.gems - cost.gems,
      },
      castleLevels: {
        ...prev.castleLevels,
        [id]: prev.castleLevels[id] + 1,
      },
    }));
  };

  const handleSelectKit = (kitId: RoyalKitId) => {
    soundEngine.playArmoryEquip('weapon');
    persistSave((prev) => ({ ...prev, equippedKit: kitId }));
  };

  const handleToggleBlessing = (blessingId: string) => {
    const maxSlots =
      save.castleLevels.spire >= 4
        ? 3
        : save.castleLevels.spire >= 3
        ? 2
        : save.castleLevels.spire >= 2
        ? 1
        : 0;
    const currentlyHas = save.equippedBlessings.includes(blessingId);
    if (currentlyHas) {
      soundEngine.playUiTap('deck_remove');
    } else if (save.equippedBlessings.length >= maxSlots) {
      soundEngine.playDeny();
      return;
    } else {
      soundEngine.playArmoryEquip('blessing');
    }
    persistSave((prev) => {
      const has = prev.equippedBlessings.includes(blessingId);
      if (has) {
        return {
          ...prev,
          equippedBlessings: prev.equippedBlessings.filter((b) => b !== blessingId),
        };
      }
      if (prev.equippedBlessings.length >= maxSlots) return prev;
      return {
        ...prev,
        equippedBlessings: [...prev.equippedBlessings, blessingId],
      };
    });
  };

  const handleSelectCommander = (commanderId: CommanderId) => {
    if (!save.unlockedCommanders.includes(commanderId)) {
      soundEngine.playDeny();
      return;
    }
    soundEngine.playArmoryEquip('commander', COMMANDER_DEFS[commanderId].factionId);
    persistSave((prev) => ({ ...prev, equippedCommander: commanderId }));
  };

  const handleUnlockCard = (cardId: CardId) => {
    const def = CARD_DEFS[cardId];
    if (!def.unlockCost) return;
    if (save.unlockedCards.includes(cardId)) return;
    if (
      save.resources.coins < def.unlockCost.coins ||
      save.resources.gems < def.unlockCost.gems
    ) {
      soundEngine.playDeny();
      return;
    }
    soundEngine.playCardUnlock();
    persistSave((prev) => ({
      ...prev,
      resources: {
        ...prev.resources,
        coins: prev.resources.coins - def.unlockCost!.coins,
        gems: prev.resources.gems - def.unlockCost!.gems,
      },
      unlockedCards: prev.unlockedCards.includes(cardId)
        ? prev.unlockedCards
        : [...prev.unlockedCards, cardId],
      equippedDeck:
        prev.equippedDeck.length < 8 && !prev.equippedDeck.includes(cardId)
          ? [...prev.equippedDeck, cardId]
          : prev.equippedDeck,
    }));
  };

  const handleUpgradeCard = (cardId: CardId) => {
    const def = CARD_DEFS[cardId];
    const lv = save.cardLevels[cardId] ?? 1;
    const maxByWC = Math.min(5, save.castleLevels.warCollege + 1);
    if (lv >= 5 || lv >= maxByWC) {
      soundEngine.playDeny();
      return;
    }
    const cost = def.upgradeCosts[lv - 1];
    if (!cost) return;
    if (save.resources.coins < cost.coins || save.resources.gems < cost.gems) {
      soundEngine.playDeny();
      return;
    }
    soundEngine.playCardUpgrade(lv + 1);
    persistSave((prev) => ({
      ...prev,
      resources: {
        ...prev.resources,
        coins: prev.resources.coins - cost.coins,
        gems: prev.resources.gems - cost.gems,
      },
      cardLevels: {
        ...prev.cardLevels,
        [cardId]: Math.min(5, (prev.cardLevels[cardId] ?? 1) + 1),
      },
    }));
  };

  const handleToggleDeckCard = (cardId: CardId) => {
    if (!save.unlockedCards.includes(cardId)) {
      soundEngine.playDeny();
      return;
    }
    const currentlyHas = save.equippedDeck.includes(cardId);
    if (currentlyHas) {
      soundEngine.playUiTap('deck_remove');
    } else {
      if (save.equippedDeck.length >= MAX_DECK_SIZE) {
        soundEngine.playDeny();
        return;
      }
      soundEngine.playUiTap('deck_add');
    }
    persistSave((prev) => {
      const has = prev.equippedDeck.includes(cardId);
      if (has) {
        return {
          ...prev,
          equippedDeck: prev.equippedDeck.filter((id) => id !== cardId),
        };
      }
      if (prev.equippedDeck.length >= MAX_DECK_SIZE) return prev;
      return {
        ...prev,
        equippedDeck: [...prev.equippedDeck, cardId],
      };
    });
  };

  const handleAutoFillDeck = () => {
    soundEngine.playUiTap('deck_add');
    persistSave((prev) => {
      const required = getRequiredDeckSize(prev.unlockedCards.length);
      if (prev.equippedDeck.length >= required) return prev;
      const nextDeck = [...prev.equippedDeck];
      const existingFactions = new Set(nextDeck.map((id) => CARD_DEFS[id].faction));
      const candidates = ALL_CARD_IDS.filter(
        (id) => prev.unlockedCards.includes(id) && !nextDeck.includes(id)
      );
      candidates.sort((a, b) => {
        const aSyn = existingFactions.has(CARD_DEFS[a].faction) ? 1 : 0;
        const bSyn = existingFactions.has(CARD_DEFS[b].faction) ? 1 : 0;
        if (bSyn !== aSyn) return bSyn - aSyn;
        const aLv = prev.cardLevels[a] ?? 1;
        const bLv = prev.cardLevels[b] ?? 1;
        if (bLv !== aLv) return bLv - aLv;
        return ALL_CARD_IDS.indexOf(a) - ALL_CARD_IDS.indexOf(b);
      });
      for (const cid of candidates) {
        if (nextDeck.length >= required) break;
        nextDeck.push(cid);
      }
      return { ...prev, equippedDeck: nextDeck };
    });
  };

  const handleDismissLockedFaction = useCallback(() => {
    setSelectedLockedFaction(null);
  }, []);

  const handleConsumeOpenCardsReq = useCallback(() => {
    setOpenCardsFactionReq(null);
  }, []);

  const handleStartExpedition = (
    id: ExpeditionId,
    startWave: number,
    resumeCheckpoint: SavedRunCheckpoint | null = null
  ) => {
    if (save.equippedDeck.length < getRequiredDeckSize(save.unlockedCards.length)) {
      soundEngine.playDeny();
      return;
    }
    soundEngine.playWaveStart();
    setSelectedLockedFaction(null);
    setOpenCardsFactionReq(null);
    setUserPaused(false);
    setActiveExpedition({ id, startWave, resumeCheckpoint });
    setScene('expedition');
  };

  const handleReturnToCastle = () => {
    soundEngine.playClick();
    soundEngine.setMusicMode('castle');
    setUserPaused(false);
    setOpenCardsFactionReq(null);
    setExpeditionHud(null);
    setExpeditionResult(null);
    setActiveExpedition(null);
    setScene('castle');
  };

  if (!bootReady) {
    return (
      <div className="boot-screen">
        <GameIcon id="crown" size={48} />
        <h1 className="title-serif" style={{ fontSize: 32 }}>
          CROWNWARD
        </h1>
        <div className="muted-text">Raising the Royal Bastion...</div>
        <div className="boot-bar">
          <div className="boot-bar-fill" style={{ width: `${bootProgress}%` }} />
        </div>
      </div>
    );
  }

  const effectiveMuted = save.userAudioMuted || !ytAudioEnabled;

  return (
    <div className="game-shell">
      {scene === 'castle' ? (
        <>
          <canvas key="castle-canvas" ref={castleCanvasRef} className="game-canvas" />
          <CastleHUD
            save={save}
            selectedBuilding={selectedBuilding}
            selectedLockedFaction={selectedLockedFaction}
            openCardsFactionReq={openCardsFactionReq}
            audioMuted={effectiveMuted}
            canFullscreen={canFullscreen}
            isFullscreen={isFullscreen}
            onToggleFullscreen={handleToggleFullscreen}
            onToggleAudio={handleToggleAudio}
            onToggleGender={handleToggleGender}
            onUpgradeBuilding={handleUpgradeBuilding}
            onSelectKit={handleSelectKit}
            onToggleBlessing={handleToggleBlessing}
            onSelectCommander={handleSelectCommander}
            onUnlockCard={handleUnlockCard}
            onUpgradeCard={handleUpgradeCard}
            onToggleDeckCard={handleToggleDeckCard}
            onAutoFillDeck={handleAutoFillDeck}
            onStartExpedition={handleStartExpedition}
            onDismissLockedFaction={handleDismissLockedFaction}
            onConsumeOpenCardsReq={handleConsumeOpenCardsReq}
            onSelectBuilding={(id) => {
              setSelectedLockedFaction(null);
              setSelectedBuilding(id);
              castleEngineRef.current?.setSelectedBuilding(id);
            }}
          />
        </>
      ) : (
        <>
          <canvas key="expedition-canvas" ref={expCanvasRef} className="game-canvas" />
          {expeditionHud && (
            <ExpeditionHUD
              hud={expeditionHud}
              audioMuted={effectiveMuted}
              canFullscreen={canFullscreen}
              isFullscreen={isFullscreen}
              onToggleFullscreen={handleToggleFullscreen}
              finalResult={expeditionResult}
              onToggleAudio={handleToggleAudio}
              onTogglePause={() => {
                const next = !userPaused;
                setUserPaused(next);
                expEngineRef.current?.setUserPaused(next);
              }}
              onToggleSpeed={() => {
                const nextSpeed = expeditionHud.battleSpeed === 1 ? 2 : 1;
                expEngineRef.current?.setBattleSpeed(nextSpeed);
              }}
              onSelectHandCard={(idx) => expEngineRef.current?.selectHandCard(idx)}
              onBeginCardDrag={(idx, x, y) => expEngineRef.current?.beginCardDrag(idx, x, y)}
              onUpdateCardDrag={(x, y) => expEngineRef.current?.updateCardDrag(x, y)}
              onEndCardDrag={(x, y) => expEngineRef.current?.endCardDrag(x, y)}
              onCancelCardDrag={() => expEngineRef.current?.cancelCardDrag()}
              onSkill1={() => expEngineRef.current?.triggerSkill1()}
              onPickPerk={(id) => expEngineRef.current?.pickPerk(id)}
              onCashOut={() => expEngineRef.current?.cashOutAndReturn()}
              onReturnToCastle={handleReturnToCastle}
            />
          )}
        </>
      )}

      {/* User or System Pause Overlay */}
      {(userPaused || systemPaused) && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 360, textAlign: 'center' }}>
            <div className="modal-scroll-body">
              <h2 className="title-serif" style={{ marginBottom: 8 }}>
                {systemPaused ? 'Game Paused' : 'Expedition Paused'}
              </h2>
              <p className="muted-text" style={{ marginBottom: 4 }}>
                {systemPaused
                  ? 'Waiting for YouTube Playables resume signal.'
                  : 'Your castle and battlefield await your command.'}
              </p>
            </div>
            {!systemPaused && (
              <div className="modal-footer" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    setUserPaused(false);
                    expEngineRef.current?.setUserPaused(false);
                  }}
                >
                  Resume
                </button>
                {scene === 'expedition' && (
                  <button className="btn btn-danger" onClick={handleReturnToCastle}>
                    Back to Castle
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Dev-only YouTube Playables SDK Test Harness */}
      {import.meta.env.DEV && (
        <>
          <button
            className="btn btn-icon"
            style={{
              position: 'absolute',
              top: 56,
              right: 12,
              padding: '3px 7px',
              zIndex: 20,
              fontSize: 9.5,
              opacity: 0.5,
            }}
            onClick={() => setShowDevPanel((v) => !v)}
          >
            YT SDK
          </button>
          {showDevPanel && (
            <div className="dev-drawer">
              <strong>YT Playables Test</strong>
              <button
                className="btn"
                onClick={() => window.__CROWNWARD_YT_DEV__?.simulatePause()}
              >
                Simulate Pause
              </button>
              <button
                className="btn"
                onClick={() => window.__CROWNWARD_YT_DEV__?.simulateResume()}
              >
                Simulate Resume
              </button>
              <button
                className="btn"
                onClick={() =>
                  window.__CROWNWARD_YT_DEV__?.simulateAudioChange(!ytAudioEnabled)
                }
              >
                Toggle YT Audio ({ytAudioEnabled ? 'ON' : 'OFF'})
              </button>
              <button
                className="btn"
                onClick={() => {
                  window.location.href = '/studio';
                }}
              >
                <GameIcon id="palette" size={14} /> Open /studio
              </button>
              <button
                className="btn"
                onClick={() => {
                  persistSave((prev) => ({
                    ...prev,
                    resources: {
                      coins: prev.resources.coins + 200,
                      wood: prev.resources.wood + 120,
                      stone: prev.resources.stone + 120,
                      gems: prev.resources.gems + 10,
                    },
                  }));
                }}
              >
                +Dev Resources
              </button>
              <button
                className="btn"
                onClick={() => {
                  persistSave((prev) => ({
                    ...prev,
                    expeditionBestWave: {
                      elven_greatwood: Math.max(prev.expeditionBestWave.elven_greatwood, 20),
                      spartan_sun_gorge: Math.max(prev.expeditionBestWave.spartan_sun_gorge, 20),
                      orc_war_marsh: Math.max(prev.expeditionBestWave.orc_war_marsh, 20),
                      wizard_ember_spire: Math.max(prev.expeditionBestWave.wizard_ember_spire, 10),
                    },
                    expeditionStars: {
                      elven_greatwood: Math.max(prev.expeditionStars.elven_greatwood, 1),
                      spartan_sun_gorge: Math.max(prev.expeditionStars.spartan_sun_gorge, 1),
                      orc_war_marsh: Math.max(prev.expeditionStars.orc_war_marsh, 1),
                      wizard_ember_spire: prev.expeditionStars.wizard_ember_spire,
                    },
                    unlockedFactions: [...ALL_FACTION_IDS],
                    unlockedCommanders: [...ALL_COMMANDER_IDS],
                    unlockedCards: [...ALL_CARD_IDS],
                  }));
                }}
              >
                +Unlock All Factions
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export const App: React.FC = () => {
  const isStudioRoute =
    import.meta.env.DEV &&
    (window.location.pathname.replace(/\/+$/, '').endsWith('/studio') ||
      new URLSearchParams(window.location.search).has('studio'));

  if (isStudioRoute) {
    return <StudioRouteShell />;
  }
  return <GameApp />;
};
