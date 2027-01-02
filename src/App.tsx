import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isOutlinedSheetCached,
  prewarmOutlinedSheetsAsync,
} from './game/animator';
import { soundEngine } from './game/audio';
import {
  CastleDioramaEngine,
  prewarmCastleBaseShadowsAsync,
} from './game/castleScene';
import {
  canAwakenCard,
  CARD_AWAKENING_COST,
  CARD_DEFS,
  CASTLE_BUILDINGS,
  COMMANDER_DEFS,
  EXPEDITIONS,
  FACTION_DEFS,
  FACTION_MASTERY_DEFS,
  getAlchemistModifierById,
  getBattleKeepSpriteKey,
  getCardUpgradeCostWithDiscount,
  getCurseDefById,
  getExpeditionMilestoneUnlocks,
  getNewBuildingsUnlockedAtKeepLevel,
  isBuildingUnlocked,
  isCardAwakened,
  isWorldUnlocked,
  PRESTIGE_HALL_CARDS,
  RELIC_DEFS,
  ROYAL_TRADER_OFFERS,
  WORLD_ORDER,
} from './game/data';
import { collectArenaOutlineSpecs } from './game/arenaPrewarm';
import type {
  ExpeditionCallbacks,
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
  getMaxEquippedRelics,
  getRequiredDeckSize,
  getStarsForWave,
  MAX_DECK_SIZE,
  MonarchGender,
  Resources,
  RoyalKitId,
  SaveDataV1,
  SavedRunCheckpoint,
  STARTER_FACTIONS,
} from './game/saveSchema';
import {
  FACTION_TURRET_SPRITE_KEYS,
  getBootCanvasKeys,
  getBootCriticalKeys,
  getBootDomKeys,
  getBuildingTierKey,
  getFactionSpriteKeys,
  getPrimaryBattlefrontId,
  getTier1WarmupKeys,
  SPRITE_KEYS,
  spriteRegistry,
  WORLD_THUMB_KEYS,
} from './game/sprites';
import { ytPlayables } from './platform/ytPlayables';
import { CastleHUD } from './ui/CastleHUD';
import { CardPortrait, CommanderPortrait } from './ui/Portraits';
import { HowToPlayModal } from './ui/HowToPlayModal';
import { renderHighlightedDecreeDesc } from './ui/decreeKeywords';
import { GameIcon, GameIconId } from './ui/GameIcon';

interface RunUnlockAccum {
  worlds: ExpeditionId[];
  factions: FactionId[];
  commanders: CommanderId[];
  cards: CardId[];
}

function hasAnyUnlocks(u: RunUnlockAccum): boolean {
  return (
    u.worlds.length > 0 ||
    u.factions.length > 0 ||
    u.commanders.length > 0 ||
    u.cards.length > 0
  );
}

function canAffordCost(res: Resources, cost: Resources): boolean {
  return (
    res.coins >= cost.coins &&
    res.wood >= cost.wood &&
    res.stone >= cost.stone &&
    res.gems >= cost.gems
  );
}

const BUILDING_ICON_MAP: Record<CastleBuildingId, GameIconId> = {
  keep: 'keep',
  forge: 'swords',
  masons: 'shield',
  warCollege: 'cards',
  treasury: 'coins',
  spire: 'spark',
};

function computeSmartNextStep(
  save: SaveDataV1
): { title: string; subtitle: string; icon: GameIconId } | null {
  const buildingOrder: CastleBuildingId[] = [
    'keep',
    'warCollege',
    'forge',
    'treasury',
    'masons',
    'spire',
  ];
  for (const id of buildingOrder) {
    if (!isBuildingUnlocked(id, save)) continue;
    const def = CASTLE_BUILDINGS[id];
    const lv = save.castleLevels[id] ?? 1;
    if (lv >= def.maxLevel) continue;
    const cost = def.upgradeCosts[lv - 1];
    if (!cost || !canAffordCost(save.resources, cost)) continue;
    const nextLv = lv + 1;
    let subtitle = def.shortRole;
    if (id === 'keep') {
      if (nextLv === 2) {
        subtitle = 'Unlocks Royal Treasury, Royal Forge & Uncommon Decrees (+15% Keep HP)';
      } else if (nextLv === 3) {
        subtitle = "Unlocks Masons' Guild, Arcane Spire & Rare Decrees (+30% Keep HP)";
      } else if (nextLv === 4) {
        subtitle = 'Unlocks Epic Decrees & +50% Keep HP (+1.5 Mana)';
      } else if (nextLv === 5) {
        subtitle = 'Unlocks Heroic Decrees & +75% Keep HP (+2.0 Mana)';
      }
    }
    return {
      title: `Upgrade ${def.name} to Lv.${nextLv}`,
      subtitle,
      icon: BUILDING_ICON_MAP[id],
    };
  }

  for (const cardId of ALL_CARD_IDS) {
    const def = CARD_DEFS[cardId];
    if (!save.unlockedFactions.includes(def.faction)) continue;
    if (save.unlockedCards.includes(cardId)) continue;
    if (!def.unlockCost) continue;
    if (
      save.resources.coins >= def.unlockCost.coins &&
      save.resources.gems >= def.unlockCost.gems
    ) {
      return {
        title: `Unlock ${def.name} in War College`,
        subtitle: `${FACTION_DEFS[def.faction].name} · ${def.manaCost} Mana ${def.roleTag}`,
        icon: 'cards',
      };
    }
  }

  const maxCardLvByWC = Math.min(5, (save.castleLevels.warCollege ?? 1) + 1);
  const upgradeCandidates = [
    ...save.equippedDeck,
    ...save.unlockedCards.filter((id) => !save.equippedDeck.includes(id)),
  ];
  for (const cardId of upgradeCandidates) {
    const def = CARD_DEFS[cardId];
    const lv = save.cardLevels[cardId] ?? 1;
    if (lv >= 5 || lv >= maxCardLvByWC) continue;
    const cost = getCardUpgradeCostWithDiscount(cardId, lv, save);
    if (!cost) continue;
    if (save.resources.coins >= cost.coins && save.resources.gems >= cost.gems) {
      return {
        title: `Upgrade ${def.name} to Lv.${lv + 1}`,
        subtitle: `${FACTION_DEFS[def.faction].name} · Stronger stats in your deck`,
        icon: 'cards',
      };
    }
  }

  return null;
}

let expeditionEnginePromise: Promise<typeof import('./game/expeditionEngine')> | null = null;
function loadExpeditionEngine() {
  if (!expeditionEnginePromise) {
    expeditionEnginePromise = import('./game/expeditionEngine');
  }
  return expeditionEnginePromise;
}

let expeditionHudPromise: Promise<typeof import('./ui/ExpeditionHUD')> | null = null;
function loadExpeditionHud() {
  if (!expeditionHudPromise) {
    expeditionHudPromise = import('./ui/ExpeditionHUD');
  }
  return expeditionHudPromise;
}

function loadExpeditionModules() {
  return Promise.all([loadExpeditionEngine(), loadExpeditionHud()]);
}

const LazyExpeditionHUD = React.lazy(() =>
  loadExpeditionHud().then((m) => ({ default: m.ExpeditionHUD }))
);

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

function waitAnimationFrames(count: number): Promise<void> {
  return new Promise((resolve) => {
    let remaining = Math.max(1, count);
    const step = () => {
      remaining--;
      if (remaining <= 0) {
        resolve();
      } else if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(step);
      } else {
        setTimeout(step, 16);
      }
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(step);
    } else {
      setTimeout(step, 16);
    }
  });
}

function prefersReducedMotionEnabled(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

const GameApp: React.FC = () => {
  const [bootReady, setBootReady] = useState(false);
  const [bootProgress, setBootProgress] = useState(0);
  const [bootStageLabel, setBootStageLabel] = useState('Loading Citadel & Troops...');
  const [sceneFadeVisible, setSceneFadeVisible] = useState(false);
  const [save, setSave] = useState<SaveDataV1>(() => createDefaultSave());
  const [ytAudioEnabled, setYtAudioEnabled] = useState(true);
  const [systemPaused, setSystemPaused] = useState(false);
  const [tabHidden, setTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.hidden) : false
  );
  const [userPaused, setUserPaused] = useState(false);
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showDevPanel, setShowDevPanel] = useState(false);

  const [scene, setScene] = useState<'castle' | 'expedition'>('castle');
  const [selectedBuilding, setSelectedBuilding] = useState<CastleBuildingId | null>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? null : 'keep'
  );
  const [selectedFactionHall, setSelectedFactionHall] = useState<FactionId | null>(null);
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
  const lastSfxPreviewAtRef = useRef(0);
  const unlockedPrestigeTriggeredRef = useRef<Set<CardId>>(new Set());

  const startingExpeditionRef = useRef(false);
  const [startingExpedition, setStartingExpedition] = useState(false);

  const runNewUnlocksRef = useRef<RunUnlockAccum>({
    worlds: [],
    factions: [],
    commanders: [],
    cards: [],
  });
  const [unlockModalData, setUnlockModalData] = useState<RunUnlockAccum | null>(null);

  const prevUnlockedFactionsRef = useRef<Set<FactionId> | null>(null);
  const prevUnlockedWorldsRef = useRef<Set<ExpeditionId> | null>(null);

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

  // Boot lifecycle: firstFrameReady -> loadData -> boot-critical sprites -> audio -> shadows & outlines -> .scene-fade-overlay reveal -> idle unpacker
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
      setBootStageLabel('Loading Citadel & Troops...');
      const loadedSave = await ytPlayables.initAndLoadSave();
      if (cancelled) return;

      let canvasRatio = 0;
      let domRatio = 0;
      let audioRatio = 0;
      const syncParallelProgress = () => {
        if (cancelled) return;
        const weighted = canvasRatio * 0.45 + domRatio * 0.25 + audioRatio * 0.3;
        setBootProgress(Math.min(78, Math.round(weighted * 78)));
      };

      await Promise.all([
        spriteRegistry.preloadKeys(
          getBootCanvasKeys(loadedSave),
          (ratio) => {
            canvasRatio = ratio;
            syncParallelProgress();
          },
          { decode: true }
        ),
        spriteRegistry.preloadKeys(
          getBootDomKeys(loadedSave),
          (ratio) => {
            domRatio = ratio;
            syncParallelProgress();
          },
          { decode: false }
        ),
        soundEngine.preloadAudioForBoot((ratio) => {
          audioRatio = ratio;
          syncParallelProgress();
        }),
      ]);
      if (cancelled) return;

      setBootStageLabel('Forging Shields & Shadows...');
      setBootProgress(78);
      await prewarmCastleBaseShadowsAsync(loadedSave, (ratio) => {
        if (!cancelled) setBootProgress(78 + Math.round(ratio * 17));
      });
      if (cancelled) return;

      setBootStageLabel('Opening Citadel Gates...');
      setBootProgress(100);
      await waitAnimationFrames(1);
      if (cancelled) return;

      const audioOn = ytPlayables.isAudioEnabled();
      setYtAudioEnabled(audioOn);
      soundEngine.setYtAudioEnabled(audioOn);
      soundEngine.setUserMusicVolume(loadedSave.musicVolume);
      soundEngine.setUserSfxVolume(loadedSave.sfxVolume);
      setSave(loadedSave);
      ytPlayables.sendScore(computeKingdomScore(loadedSave));

      setSceneFadeVisible(!prefersReducedMotionEnabled());
      setBootReady(true);
      ytPlayables.signalGameReady();

      // Post-boot Tier 1 background warm-up (non-blocking)
      soundEngine.startPostBootIdlePreload();
      void loadExpeditionModules();

      void (async () => {
        const primaryWorldId = getPrimaryBattlefrontId(loadedSave);
        const tier1Keys = getTier1WarmupKeys(loadedSave);
        await spriteRegistry.preloadKeys(tier1Keys, undefined, {
          concurrency: 4,
          decode: false,
        });
        if (cancelled) return;

        const outlineSpecs = collectArenaOutlineSpecs(primaryWorldId, loadedSave);
        await prewarmOutlinedSheetsAsync(outlineSpecs);
        if (cancelled) return;

        const warmedSet = new Set<string>([
          ...getBootCriticalKeys(loadedSave),
          ...tier1Keys,
        ]);
        const remaining = SPRITE_KEYS.filter((k) => !warmedSet.has(k));
        if (remaining.length > 0) {
          spriteRegistry.enqueueIdlePreload(remaining, { decode: false });
        }
      })();

      await waitAnimationFrames(2);
      if (cancelled) return;

      setSceneFadeVisible(false);
    })();

    return () => {
      cancelled = true;
      unsubAudio();
      unsubPause();
    };
  }, []);

  // Auto-pause idle background asset unpacking during active combat waves
  useEffect(() => {
    spriteRegistry.setIdlePreloadPaused(
      scene === 'expedition' && expeditionHud?.phase === 'wave'
    );
  }, [scene, expeditionHud?.phase]);

  // Keep split Music & SFX volume state synced to soundEngine on save changes
  useEffect(() => {
    if (!bootReady) return;
    soundEngine.setUserMusicVolume(save.musicVolume);
    soundEngine.setUserSfxVolume(save.sfxVolume);
  }, [bootReady, save.musicVolume, save.sfxVolume]);

  // Tier 2: preload newly unlocked faction & world sprites in background when unlocked
  useEffect(() => {
    if (!bootReady) return;
    const curFactions = new Set(save.unlockedFactions);
    if (prevUnlockedFactionsRef.current) {
      for (const fid of curFactions) {
        if (!prevUnlockedFactionsRef.current.has(fid)) {
          void spriteRegistry.preloadKeys(getFactionSpriteKeys(fid));
        }
      }
    }
    prevUnlockedFactionsRef.current = curFactions;

    const curWorlds = new Set(
      WORLD_ORDER.filter((expId) => isWorldUnlocked(expId, save.expeditionBestWave))
    );
    if (prevUnlockedWorldsRef.current) {
      for (const expId of curWorlds) {
        if (!prevUnlockedWorldsRef.current.has(expId)) {
          void spriteRegistry.preloadWorld(expId, save);
        }
      }
    }
    prevUnlockedWorldsRef.current = curWorlds;
  }, [bootReady, save]);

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
        if (startingExpeditionRef.current) return;
        soundEngine.playClick();
        setSelectedLockedFaction(null);
        setSelectedFactionHall(null);
        setSelectedBuilding(id);
        if (id !== null && !saveRef.current.castleHintDismissed) {
          persistSave((prev) =>
            prev.castleHintDismissed ? prev : { ...prev, castleHintDismissed: true }
          );
        }
      },
      onSelectFactionMonument: (factionId) => {
        if (startingExpeditionRef.current) return;
        soundEngine.playClick();
        if (saveRef.current.unlockedFactions.includes(factionId)) {
          setSelectedBuilding(null);
          castleEngineRef.current?.setSelectedBuilding(null);
          setSelectedLockedFaction(null);
          setSelectedFactionHall(factionId);
        } else {
          setSelectedBuilding(null);
          setSelectedFactionHall(null);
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

    let cancelled = false;
    let engine: ExpeditionEngine | null = null;
    spriteRegistry.evictInactiveWorldBgs(activeExpedition.id);
    setExpeditionResult(null);
    const expCallbacks: ExpeditionCallbacks = {
      onHudUpdate: (snap) => setExpeditionHud(snap),
      onAscendedDiscovered: (perkId: string) => {
        persistSave((prev) => {
          if (prev.discoveredAscendedIds.includes(perkId)) return prev;
          return {
            ...prev,
            discoveredAscendedIds: [...prev.discoveredAscendedIds, perkId],
          };
        });
      },
      onRelicFound: (relicId, level, _isNew, nextPityCounter) => {
        soundEngine.playRelicDrop();
        persistSave((prev) => ({
          ...prev,
          ownedRelics: {
            ...prev.ownedRelics,
            [relicId]: level,
          },
          relicPityCounter: nextPityCounter,
        }));
      },
      onWaveCheckpoint: (checkpoint, clearedWave, _isBossWave, unbankedDelta, relicPityCounter) => {
          const delta = unbankedDelta ?? { coins: 0, wood: 0, stone: 0, gems: 0 };
          const curSave = saveRef.current;
          const prevBest = curSave.expeditionBestWave[checkpoint.expeditionId] ?? 0;
          const nextBestForAccum = Math.max(prevBest, clearedWave);
          const grantsForAccum = getExpeditionMilestoneUnlocks(
            checkpoint.expeditionId,
            nextBestForAccum,
            curSave.stats
          );
          const acc = runNewUnlocksRef.current;
          const worldIdx = WORLD_ORDER.indexOf(checkpoint.expeditionId);
          if (worldIdx >= 0 && worldIdx + 1 < WORLD_ORDER.length) {
            const nextWorld = WORLD_ORDER[worldIdx + 1];
            if (
              !isWorldUnlocked(nextWorld, curSave.expeditionBestWave) &&
              nextBestForAccum >= 20 &&
              !acc.worlds.includes(nextWorld)
            ) {
              acc.worlds.push(nextWorld);
            }
          }
          for (const fid of grantsForAccum.factions) {
            if (!curSave.unlockedFactions.includes(fid) && !acc.factions.includes(fid)) {
              acc.factions.push(fid);
            }
          }
          for (const cid of grantsForAccum.commanders) {
            if (!curSave.unlockedCommanders.includes(cid) && !acc.commanders.includes(cid)) {
              acc.commanders.push(cid);
            }
          }
          for (const cardId of grantsForAccum.cards) {
            if (!curSave.unlockedCards.includes(cardId) && !acc.cards.includes(cardId)) {
              acc.cards.push(cardId);
            }
          }

          persistSave((prev) => {
            const nextBest = Math.max(
              prev.expeditionBestWave[checkpoint.expeditionId] ?? 0,
              clearedWave
            );
            const nextStars = Math.max(
              prev.expeditionStars[checkpoint.expeditionId] ?? 0,
              getStarsForWave(nextBest)
            );
            const grants = getExpeditionMilestoneUnlocks(
              checkpoint.expeditionId,
              nextBest,
              prev.stats
            );
            const nextCmds = new Set<CommanderId>(prev.unlockedCommanders);
            const nextFactions = new Set<FactionId>(prev.unlockedFactions);
            const nextCards = new Set<CardId>(prev.unlockedCards);
            for (const fid of grants.factions) nextFactions.add(fid);
            for (const cid of grants.commanders) nextCmds.add(cid);
            for (const cardId of grants.cards) nextCards.add(cardId);
            return {
              ...prev,
              resources: {
                coins: prev.resources.coins + delta.coins,
                wood: prev.resources.wood + delta.wood,
                stone: prev.resources.stone + delta.stone,
                gems: prev.resources.gems + delta.gems,
              },
              relicPityCounter: relicPityCounter ?? prev.relicPityCounter,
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

          const curSave = saveRef.current;
          const prevBest = curSave.expeditionBestWave[result.expeditionId] ?? 0;
          const nextBestForAccum = Math.max(prevBest, result.bestWaveReached);
          const nextStatsForAccum = {
            gatesBroken: curSave.stats.gatesBroken + result.gatesBroken,
            spellsCast: curSave.stats.spellsCast + result.spellsCast,
            critsTriggered: curSave.stats.critsTriggered + result.critsTriggered,
          };
          const grantsForAccum = getExpeditionMilestoneUnlocks(
            result.expeditionId,
            nextBestForAccum,
            nextStatsForAccum
          );
          const acc = runNewUnlocksRef.current;
          const worldIdx = WORLD_ORDER.indexOf(result.expeditionId);
          if (worldIdx >= 0 && worldIdx + 1 < WORLD_ORDER.length) {
            const nextWorld = WORLD_ORDER[worldIdx + 1];
            if (
              !isWorldUnlocked(nextWorld, curSave.expeditionBestWave) &&
              nextBestForAccum >= 20 &&
              !acc.worlds.includes(nextWorld)
            ) {
              acc.worlds.push(nextWorld);
            }
          }
          for (const fid of grantsForAccum.factions) {
            if (!curSave.unlockedFactions.includes(fid) && !acc.factions.includes(fid)) {
              acc.factions.push(fid);
            }
          }
          for (const cid of grantsForAccum.commanders) {
            if (!curSave.unlockedCommanders.includes(cid) && !acc.commanders.includes(cid)) {
              acc.commanders.push(cid);
            }
          }
          for (const cardId of grantsForAccum.cards) {
            if (!curSave.unlockedCards.includes(cardId) && !acc.cards.includes(cardId)) {
              acc.cards.push(cardId);
            }
          }

          persistSave((prev) => {
            const prevBestWave = prev.expeditionBestWave[result.expeditionId] ?? 0;
            const nextBest = Math.max(prevBestWave, result.bestWaveReached);
            const nextStars = Math.max(
              prev.expeditionStars[result.expeditionId] ?? 0,
              getStarsForWave(nextBest)
            );
            const nextGatesBroken = prev.stats.gatesBroken + result.gatesBroken;
            const nextSpellsCast = prev.stats.spellsCast + result.spellsCast;
            const nextCrits = prev.stats.critsTriggered + result.critsTriggered;
            const grants = getExpeditionMilestoneUnlocks(result.expeditionId, nextBest, {
              gatesBroken: nextGatesBroken,
              spellsCast: nextSpellsCast,
              critsTriggered: nextCrits,
            });
            const nextCmds = new Set<CommanderId>(prev.unlockedCommanders);
            const nextFactions = new Set<FactionId>(prev.unlockedFactions);
            const nextCards = new Set<CardId>(prev.unlockedCards);
            for (const fid of grants.factions) nextFactions.add(fid);
            for (const cid of grants.commanders) nextCmds.add(cid);
            for (const cardId of grants.cards) nextCards.add(cardId);
            const credit =
              result.unbankedDelta !== undefined ? result.unbankedDelta : result.harvested;
            return {
              ...prev,
              resources: {
                coins: prev.resources.coins + credit.coins,
                wood: prev.resources.wood + credit.wood,
                stone: prev.resources.stone + credit.stone,
                gems: prev.resources.gems + credit.gems,
              },
              relicPityCounter: result.relicPityCounter ?? prev.relicPityCounter,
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
              tutorialCompleted: true,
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

          if (hasAnyUnlocks(acc)) {
            setUnlockModalData({
              worlds: [...acc.worlds],
              factions: [...acc.factions],
              commanders: [...acc.commanders],
              cards: [...acc.cards],
            });
            const hasMilestoneUnlock =
              acc.worlds.length > 0 || acc.factions.length > 0 || acc.commanders.length > 0;
            runNewUnlocksRef.current = { worlds: [], factions: [], commanders: [], cards: [] };
            if (hasMilestoneUnlock) {
              soundEngine.playMilestoneUnlock();
            } else {
              soundEngine.playCardUnlock();
            }
          }
        },
    };
    void (async () => {
      const { ExpeditionEngine: ExpeditionEngineCtor } = await loadExpeditionEngine();
      if (cancelled || !expCanvasRef.current) return;
      engine = new ExpeditionEngineCtor(
        expCanvasRef.current,
        activeExpedition.id,
        activeExpedition.startWave,
        save,
        expCallbacks,
        activeExpedition.resumeCheckpoint
      );
      expEngineRef.current = engine;
    })();

    return () => {
      cancelled = true;
      engine?.destroy();
      expEngineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bootReady, scene, activeExpedition]);

  const handleToggleAudio = useCallback(() => {
    const cur = saveRef.current;
    const nextMuted = !(cur.userMusicMuted && cur.userSfxMuted);
    soundEngine.setUserMusicMuted(nextMuted);
    soundEngine.setUserSfxMuted(nextMuted);
    const nextMusicVol = soundEngine.getUserMusicVolume();
    const nextSfxVol = soundEngine.getUserSfxVolume();
    if (!nextMuted) {
      soundEngine.unlock();
      soundEngine.playClick();
    }
    persistSave((prev) => ({
      ...prev,
      musicVolume: nextMusicVol,
      sfxVolume: nextSfxVol,
      userAudioMuted: nextMuted,
      userMusicMuted: nextMuted,
      userSfxMuted: nextMuted,
    }));
  }, [persistSave]);

  const handleToggleMusicMuted = useCallback(() => {
    const cur = saveRef.current;
    const nextMusicMuted = !cur.userMusicMuted;
    soundEngine.setUserMusicMuted(nextMusicMuted);
    const nextMusicVol = soundEngine.getUserMusicVolume();
    if (!nextMusicMuted || !cur.userSfxMuted) {
      soundEngine.unlock();
    }
    if (!cur.userSfxMuted) {
      soundEngine.playClick();
    }
    persistSave((prev) => ({
      ...prev,
      musicVolume: nextMusicVol,
      userMusicMuted: nextMusicMuted,
      userAudioMuted: nextMusicMuted && prev.userSfxMuted,
    }));
  }, [persistSave]);

  const handleToggleSfxMuted = useCallback(() => {
    const cur = saveRef.current;
    const nextSfxMuted = !cur.userSfxMuted;
    soundEngine.setUserSfxMuted(nextSfxMuted);
    const nextSfxVol = soundEngine.getUserSfxVolume();
    if (!nextSfxMuted) {
      soundEngine.unlock();
      soundEngine.playClick();
    }
    persistSave((prev) => ({
      ...prev,
      sfxVolume: nextSfxVol,
      userSfxMuted: nextSfxMuted,
      userAudioMuted: prev.userMusicMuted && nextSfxMuted,
    }));
  }, [persistSave]);

  const handleSetMusicVolume = useCallback(
    (rawVol: number) => {
      const clamped = Number.isFinite(rawVol) ? Math.max(0, Math.min(1, rawVol)) : 1;
      if (clamped > 0.001) {
        soundEngine.unlock();
      }
      soundEngine.setUserMusicVolume(clamped);
      const nextMusicMuted = clamped <= 0.001;
      persistSave((prev) => ({
        ...prev,
        musicVolume: clamped,
        userMusicMuted: nextMusicMuted,
        userAudioMuted: nextMusicMuted && prev.userSfxMuted,
      }));
    },
    [persistSave]
  );

  const handleSetSfxVolume = useCallback(
    (rawVol: number) => {
      const clamped = Number.isFinite(rawVol) ? Math.max(0, Math.min(1, rawVol)) : 1;
      if (clamped > 0.001) {
        soundEngine.unlock();
      }
      soundEngine.setUserSfxVolume(clamped);
      if (clamped > 0.001) {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now - lastSfxPreviewAtRef.current >= 120) {
          lastSfxPreviewAtRef.current = now;
          soundEngine.playUiTap('click');
        }
      }
      const nextSfxMuted = clamped <= 0.001;
      persistSave((prev) => ({
        ...prev,
        sfxVolume: clamped,
        userSfxMuted: nextSfxMuted,
        userAudioMuted: prev.userMusicMuted && nextSfxMuted,
      }));
    },
    [persistSave]
  );

  const handleDismissCastleHint = useCallback(() => {
    persistSave((prev) =>
      prev.castleHintDismissed ? prev : { ...prev, castleHintDismissed: true }
    );
  }, [persistSave]);

  const handleCompleteTutorial = useCallback(() => {
    persistSave((prev) =>
      prev.tutorialCompleted ? prev : { ...prev, tutorialCompleted: true }
    );
  }, [persistSave]);

  const handleReplayTutorial = useCallback(() => {
    soundEngine.playUiTap('tab');
    setSelectedBuilding(null);
    setSelectedFactionHall(null);
    setSelectedLockedFaction(null);
    persistSave((prev) => ({
      ...prev,
      tutorialCompleted: false,
    }));
  }, [persistSave]);

  const handleOpenHowToPlay = useCallback(() => {
    soundEngine.playUiTap('modal_open');
    setShowHowToPlay(true);
  }, []);

  const handleResetProgress = useCallback(() => {
    soundEngine.playUiTap('modal_close');
    setShowResetConfirm(false);
    setShowHowToPlay(false);
    setUnlockModalData(null);
    setSelectedBuilding(null);
    setSelectedFactionHall(null);
    setSelectedLockedFaction(null);
    setOpenCardsFactionReq(null);
    unlockedPrestigeTriggeredRef.current.clear();
    runNewUnlocksRef.current = { worlds: [], factions: [], commanders: [], cards: [] };
    prevUnlockedFactionsRef.current = new Set(STARTER_FACTIONS);
    prevUnlockedWorldsRef.current = new Set(['elven_greatwood']);
    persistSave((prev) => ({
      ...createDefaultSave(),
      userMusicMuted: prev.userMusicMuted,
      userSfxMuted: prev.userSfxMuted,
      userAudioMuted: prev.userAudioMuted,
      musicVolume: prev.musicVolume,
      sfxVolume: prev.sfxVolume,
      discoveredAscendedIds: [],
    }));
  }, [persistSave]);

  useEffect(() => {
    if (!showResetConfirm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowResetConfirm(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showResetConfirm]);

  const handleOpenCardsModal = useCallback(() => {
    const cur = saveRef.current;
    const keys: string[] = [];
    for (const fid of cur.unlockedFactions) {
      keys.push(...getFactionSpriteKeys(fid));
    }
    for (const cardId of cur.unlockedCards) {
      const def = CARD_DEFS[cardId];
      if (!def) continue;
      if (def.walkSpriteKey) keys.push(def.walkSpriteKey);
      if (def.attackSpriteKey) keys.push(def.attackSpriteKey);
      if (def.spellSpriteKey) keys.push(def.spellSpriteKey);
      if (def.buildingSpriteKey) keys.push(def.buildingSpriteKey);
    }
    for (const cardId of cur.awakenedCards ?? []) {
      const asc = CARD_DEFS[cardId]?.ascended;
      if (asc) {
        keys.push(asc.walkSpriteKey, asc.attackSpriteKey);
      }
    }
    for (const cmdId of cur.unlockedCommanders) {
      const cmd = COMMANDER_DEFS[cmdId];
      if (cmd?.portraitSpriteKey) keys.push(cmd.portraitSpriteKey);
      if (cmd?.readySpriteKey) keys.push(cmd.readySpriteKey);
    }
    void spriteRegistry.preloadKeys(keys);
  }, []);

  const handleOpenArmoryModal = useCallback(() => {
    const cur = saveRef.current;
    const keys: string[] = [
      `${cur.monarchGender}_walk`,
      `${cur.monarchGender}_crossbow_ready`,
      `${cur.monarchGender}_longbow_ready`,
      `${cur.monarchGender}_warstaff_ready`,
      'weapon_crossbow',
      'weapon_longbow',
      'weapon_warstaff',
      'weapon_quiver',
    ];
    for (const cmdId of cur.unlockedCommanders) {
      const cmd = COMMANDER_DEFS[cmdId];
      if (cmd?.portraitSpriteKey) keys.push(cmd.portraitSpriteKey);
      if (cmd?.readySpriteKey) keys.push(cmd.readySpriteKey);
    }
    void spriteRegistry.preloadKeys(keys);
  }, []);

  const handleToggleGender = (gender: MonarchGender) => {
    soundEngine.playArmoryEquip('monarch');
    persistSave((prev) => ({ ...prev, monarchGender: gender }));
  };

  const handleUpgradeBuilding = (id: CastleBuildingId) => {
    const cur = saveRef.current;
    if (!isBuildingUnlocked(id, cur)) {
      soundEngine.playDeny();
      return;
    }
    const def = CASTLE_BUILDINGS[id];
    const lv = cur.castleLevels[id];
    if (lv >= def.maxLevel) {
      soundEngine.playDeny();
      return;
    }
    const cost = def.upgradeCosts[lv - 1];
    if (
      cur.resources.coins < cost.coins ||
      cur.resources.wood < cost.wood ||
      cur.resources.stone < cost.stone ||
      cur.resources.gems < cost.gems
    ) {
      soundEngine.playDeny();
      return;
    }
    const nextLv = lv + 1;
    const newlyUnlocked =
      id === 'keep' ? getNewBuildingsUnlockedAtKeepLevel(lv, nextLv) : [];
    soundEngine.playBuildingUpgrade(
      newlyUnlocked.length > 0 ? def.maxLevel : nextLv,
      def.maxLevel
    );
    castleEngineRef.current?.triggerUpgradeBurst(id);

    const preloadList: string[] = [getBuildingTierKey(id, nextLv)];
    if (id === 'keep') {
      preloadList.push(getBattleKeepSpriteKey(nextLv));
      for (const unlockedId of newlyUnlocked) {
        castleEngineRef.current?.triggerUpgradeBurst(unlockedId);
        preloadList.push(
          getBuildingTierKey(unlockedId, cur.castleLevels[unlockedId] ?? 1)
        );
      }
    } else if (id === 'masons' && nextLv >= 2) {
      preloadList.push('tower_archer_lv2', 'tower_archer_lv3');
    }
    void spriteRegistry.preloadKeys(preloadList);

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
    const cur = saveRef.current;
    const spireUnlocked = isBuildingUnlocked('spire', cur);
    const maxSlots = !spireUnlocked
      ? 0
      : cur.castleLevels.spire >= 4
      ? 3
      : cur.castleLevels.spire >= 3
      ? 2
      : cur.castleLevels.spire >= 2
      ? 1
      : 0;
    const currentlyHas = cur.equippedBlessings.includes(blessingId);
    if (currentlyHas) {
      soundEngine.playUiTap('deck_remove');
    } else if (cur.equippedBlessings.length >= maxSlots) {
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
    const cur = saveRef.current;
    const lv = cur.cardLevels[cardId] ?? 1;
    const maxByWC = Math.min(5, cur.castleLevels.warCollege + 1);
    if (lv >= 5 || lv >= maxByWC) {
      soundEngine.playDeny();
      return;
    }
    const cost = getCardUpgradeCostWithDiscount(cardId, lv, cur);
    if (!cost) return;
    if (cur.resources.coins < cost.coins || cur.resources.gems < cost.gems) {
      soundEngine.playDeny();
      return;
    }
    soundEngine.playCardUpgrade(lv + 1, CARD_DEFS[cardId].faction);
    persistSave((prev) => {
      const prevLv = prev.cardLevels[cardId] ?? 1;
      const prevMaxByWC = Math.min(5, prev.castleLevels.warCollege + 1);
      if (prevLv >= 5 || prevLv >= prevMaxByWC) return prev;
      const prevCost = getCardUpgradeCostWithDiscount(cardId, prevLv, prev);
      if (
        !prevCost ||
        prev.resources.coins < prevCost.coins ||
        prev.resources.gems < prevCost.gems
      ) {
        return prev;
      }
      return {
        ...prev,
        resources: {
          ...prev.resources,
          coins: prev.resources.coins - prevCost.coins,
          gems: prev.resources.gems - prevCost.gems,
        },
        cardLevels: {
          ...prev.cardLevels,
          [cardId]: Math.min(5, prevLv + 1),
        },
      };
    });
  };

  const handleAwakenCard = useCallback(
    (cardId: CardId) => {
      const cur = saveRef.current;
      const check = canAwakenCard(cardId, cur);
      const def = CARD_DEFS[cardId];
      const asc = def?.ascended;
      if (!check.eligible || !asc) {
        soundEngine.playDeny();
        return;
      }
      soundEngine.playAscendedAwaken();
      void spriteRegistry.preloadKeys([asc.walkSpriteKey, asc.attackSpriteKey]);
      persistSave((prev) => {
        if (!canAwakenCard(cardId, prev).eligible) return prev;
        return {
          ...prev,
          resources: {
            coins: prev.resources.coins - CARD_AWAKENING_COST.coins,
            wood: prev.resources.wood - CARD_AWAKENING_COST.wood,
            stone: prev.resources.stone - CARD_AWAKENING_COST.stone,
            gems: prev.resources.gems - CARD_AWAKENING_COST.gems,
          },
          awakenedCards: prev.awakenedCards.includes(cardId)
            ? prev.awakenedCards
            : [...prev.awakenedCards, cardId],
          cardAspectChoice: {
            ...prev.cardAspectChoice,
            [cardId]: prev.cardAspectChoice[cardId] ?? 'A',
          },
        };
      });
    },
    [persistSave]
  );

  const handleSwitchCardAspect = useCallback(
    (cardId: CardId, aspect: 'A' | 'B') => {
      const cur = saveRef.current;
      if (!isCardAwakened(cardId, cur)) {
        soundEngine.playDeny();
        return;
      }
      if ((cur.cardAspectChoice[cardId] ?? 'A') === aspect) {
        soundEngine.playUiTap('tab');
        return;
      }
      soundEngine.playArmoryEquip('blessing');
      persistSave((prev) => {
        if (!isCardAwakened(cardId, prev)) return prev;
        return {
          ...prev,
          cardAspectChoice: {
            ...prev.cardAspectChoice,
            [cardId]: aspect,
          },
        };
      });
    },
    [persistSave]
  );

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

  const handleUpgradeFactionMastery = useCallback(
    (factionId: FactionId) => {
      const cur = saveRef.current;
      if (!cur.unlockedFactions.includes(factionId)) {
        soundEngine.playDeny();
        return;
      }
      const lv = cur.factionMasteryLevels[factionId] ?? 1;
      if (lv >= 5) {
        soundEngine.playDeny();
        return;
      }
      const cost = FACTION_MASTERY_DEFS[factionId].upgradeCosts[lv - 1];
      if (!cost || !canAffordCost(cur.resources, cost)) {
        soundEngine.playDeny();
        return;
      }
      const nextLv = lv + 1;
      const prestigeCardId = PRESTIGE_HALL_CARDS[factionId];
      const unlocksPrestige =
        lv < 4 &&
        nextLv >= 4 &&
        !unlockedPrestigeTriggeredRef.current.has(prestigeCardId);
      if (unlocksPrestige) {
        unlockedPrestigeTriggeredRef.current.add(prestigeCardId);
      } else {
        soundEngine.previewSfxSample('jingle_upgrade', 0.74);
      }

      persistSave((prev) => {
        const curLv = prev.factionMasteryLevels[factionId] ?? 1;
        if (!prev.unlockedFactions.includes(factionId) || curLv >= 5) return prev;
        const curCost = FACTION_MASTERY_DEFS[factionId].upgradeCosts[curLv - 1];
        if (!curCost || !canAffordCost(prev.resources, curCost)) return prev;
        const upgradedLv = curLv + 1;
        const pCard = PRESTIGE_HALL_CARDS[factionId];
        let nextUnlockedCards = prev.unlockedCards;
        let nextEquippedDeck = prev.equippedDeck;
        if (curLv < 4 && upgradedLv >= 4) {
          if (!prev.unlockedCards.includes(pCard)) {
            nextUnlockedCards = [...prev.unlockedCards, pCard];
          }
          if (
            prev.equippedDeck.length < MAX_DECK_SIZE &&
            !prev.equippedDeck.includes(pCard)
          ) {
            nextEquippedDeck = [...prev.equippedDeck, pCard];
          }
        }
        return {
          ...prev,
          resources: {
            coins: prev.resources.coins - curCost.coins,
            wood: prev.resources.wood - curCost.wood,
            stone: prev.resources.stone - curCost.stone,
            gems: prev.resources.gems - curCost.gems,
          },
          factionMasteryLevels: {
            ...prev.factionMasteryLevels,
            [factionId]: upgradedLv,
          },
          unlockedCards: nextUnlockedCards,
          equippedDeck: nextEquippedDeck,
        };
      });

      if (unlocksPrestige) {
        const pDef = CARD_DEFS[prestigeCardId];
        if (pDef) {
          const keysToWarm: string[] = [];
          if (pDef.walkSpriteKey) keysToWarm.push(pDef.walkSpriteKey);
          if (pDef.attackSpriteKey) keysToWarm.push(pDef.attackSpriteKey);
          if (keysToWarm.length > 0) void spriteRegistry.preloadKeys(keysToWarm);
        }
        setUnlockModalData({
          worlds: [],
          factions: [],
          commanders: [],
          cards: [prestigeCardId],
        });
        soundEngine.playCardUnlock();
      }
    },
    [persistSave]
  );

  const handleTradeResource = useCallback(
    (offerId: string, multiplier: 1 | 5) => {
      const cur = saveRef.current;
      if (!isBuildingUnlocked('treasury', cur)) {
        soundEngine.playDeny();
        return;
      }
      if (multiplier !== 1 && multiplier !== 5) {
        soundEngine.playDeny();
        return;
      }
      const offer = ROYAL_TRADER_OFFERS.find((o) => o.id === offerId);
      if (!offer || cur.resources[offer.costKey] < offer.costAmount * multiplier) {
        soundEngine.playDeny();
        return;
      }
      soundEngine.playTradeSuccess();
      persistSave((prev) => {
        if (!isBuildingUnlocked('treasury', prev)) return prev;
        if (prev.resources[offer.costKey] < offer.costAmount * multiplier) return prev;
        return {
          ...prev,
          resources: {
            ...prev.resources,
            [offer.costKey]: prev.resources[offer.costKey] - offer.costAmount * multiplier,
            [offer.gainKey]: prev.resources[offer.gainKey] + offer.gainAmount * multiplier,
          },
        };
      });
    },
    [persistSave]
  );

  const handleEquipRelic = useCallback(
    (relicId: string) => {
      const cur = saveRef.current;
      if (!(relicId in cur.ownedRelics)) {
        soundEngine.playDeny();
        return;
      }
      const isEquipped = cur.equippedRelics.includes(relicId);
      const maxSlots = getMaxEquippedRelics(cur.castleLevels.keep);
      if (!isEquipped && cur.equippedRelics.length >= maxSlots) {
        soundEngine.playDeny();
        return;
      }
      soundEngine.playClick();
      persistSave((prev) => {
        if (!(relicId in prev.ownedRelics)) return prev;
        if (prev.equippedRelics.includes(relicId)) {
          return {
            ...prev,
            equippedRelics: prev.equippedRelics.filter((id) => id !== relicId),
          };
        }
        const cap = getMaxEquippedRelics(prev.castleLevels.keep);
        if (prev.equippedRelics.length >= cap) return prev;
        return {
          ...prev,
          equippedRelics: [...prev.equippedRelics, relicId],
        };
      });
    },
    [persistSave]
  );

  const handleUpgradeRelic = useCallback(
    (relicId: string) => {
      const cur = saveRef.current;
      const lv = cur.ownedRelics[relicId] ?? 0;
      if (lv < 1 || lv >= 3) {
        soundEngine.playDeny();
        return;
      }
      const def = RELIC_DEFS.find((r) => r.id === relicId);
      const cost = def?.upgradeCosts[lv - 1];
      if (!cost || !canAffordCost(cur.resources, cost)) {
        soundEngine.playDeny();
        return;
      }
      soundEngine.playRelicUpgrade(lv + 1);
      persistSave((prev) => {
        const curLv = prev.ownedRelics[relicId] ?? 0;
        if (curLv < 1 || curLv >= 3) return prev;
        const rDef = RELIC_DEFS.find((r) => r.id === relicId);
        const curCost = rDef?.upgradeCosts[curLv - 1];
        if (!curCost || !canAffordCost(prev.resources, curCost)) return prev;
        return {
          ...prev,
          resources: {
            coins: prev.resources.coins - curCost.coins,
            wood: prev.resources.wood - curCost.wood,
            stone: prev.resources.stone - curCost.stone,
            gems: prev.resources.gems - curCost.gems,
          },
          ownedRelics: {
            ...prev.ownedRelics,
            [relicId]: curLv + 1,
          },
        };
      });
    },
    [persistSave]
  );

  const handleConsumeOpenCardsReq = useCallback(() => {
    setOpenCardsFactionReq(null);
  }, []);

  const handleStartExpedition = async (
    id: ExpeditionId,
    startWave: number,
    resumeCheckpoint: SavedRunCheckpoint | null = null
  ) => {
    if (startingExpeditionRef.current) return;
    const curSave = saveRef.current;
    if (curSave.equippedDeck.length < getRequiredDeckSize(curSave.unlockedCards.length)) {
      soundEngine.playDeny();
      return;
    }
    startingExpeditionRef.current = true;
    setStartingExpedition(true);
    try {
      const extraBattleKeys: string[] = [];
      for (const cid of curSave.equippedDeck) {
        const def = CARD_DEFS[cid];
        if (!def) continue;
        if (def.walkSpriteKey) extraBattleKeys.push(def.walkSpriteKey);
        if (def.attackSpriteKey) extraBattleKeys.push(def.attackSpriteKey);
        if (def.spellSpriteKey) extraBattleKeys.push(def.spellSpriteKey);
        if (def.buildingSpriteKey) extraBattleKeys.push(def.buildingSpriteKey);
        if (def.fallbackWalkKey) extraBattleKeys.push(def.fallbackWalkKey);
        if (def.fallbackAttackKey) extraBattleKeys.push(def.fallbackAttackKey);
        if (def.buildingFallbackSpriteKey) extraBattleKeys.push(def.buildingFallbackSpriteKey);
        if (curSave.awakenedCards?.includes(cid) && def.ascended) {
          extraBattleKeys.push(def.ascended.walkSpriteKey, def.ascended.attackSpriteKey);
        }
      }
      const activeCmd = COMMANDER_DEFS[curSave.equippedCommander];
      if (curSave.equippedCommander === 'monarch') {
        extraBattleKeys.push(`${curSave.monarchGender}_${curSave.equippedKit}_ready`);
      } else if (activeCmd?.readySpriteKey) {
        extraBattleKeys.push(activeCmd.readySpriteKey);
      }
      const cmdFaction = activeCmd?.factionId;
      if (
        (curSave.castleLevels.masons ?? 1) >= 2 &&
        cmdFaction &&
        cmdFaction !== 'crownward' &&
        FACTION_TURRET_SPRITE_KEYS[cmdFaction]
      ) {
        extraBattleKeys.push(FACTION_TURRET_SPRITE_KEYS[cmdFaction]!);
      }

      const missingExtraKeys = extraBattleKeys.filter((k) => !spriteRegistry.has(k));
      const outlineSpecs = collectArenaOutlineSpecs(id, curSave);
      const needsWorldWarm =
        !spriteRegistry.isWorldPreloaded(id, curSave) ||
        missingExtraKeys.length > 0 ||
        outlineSpecs.some((s) => !isOutlinedSheetCached(s.spriteKey, s.team, s.frameCount));

      if (needsWorldWarm) {
        const reduced = prefersReducedMotionEnabled();
        setSceneFadeVisible(true);

        const warmWork = async () => {
          const warmTasks: Promise<void>[] = [loadExpeditionModules().then(() => {})];
          if (!spriteRegistry.isWorldPreloaded(id, curSave)) {
            warmTasks.push(spriteRegistry.preloadWorld(id, curSave));
          }
          if (missingExtraKeys.length > 0) {
            warmTasks.push(spriteRegistry.preloadKeys(missingExtraKeys));
          }
          await Promise.race([
            Promise.all(warmTasks),
            new Promise<void>((resolve) => setTimeout(resolve, 2500)),
          ]);
          await loadExpeditionModules();
          spriteRegistry.evictInactiveWorldBgs(id);
          await prewarmOutlinedSheetsAsync(outlineSpecs);
        };

        await Promise.all([
          reduced ? Promise.resolve() : new Promise<void>((r) => setTimeout(r, 220)),
          warmWork(),
        ]);

        runNewUnlocksRef.current = { worlds: [], factions: [], commanders: [], cards: [] };
        setUnlockModalData(null);
        soundEngine.playWaveStart();
        setSelectedLockedFaction(null);
        setSelectedFactionHall(null);
        setOpenCardsFactionReq(null);
        setUserPaused(false);
        setActiveExpedition({ id, startWave, resumeCheckpoint });
        setScene('expedition');

        await waitAnimationFrames(1);
        setSceneFadeVisible(false);
      } else {
        await loadExpeditionModules();
        spriteRegistry.evictInactiveWorldBgs(id);
        runNewUnlocksRef.current = { worlds: [], factions: [], commanders: [], cards: [] };
        setUnlockModalData(null);
        soundEngine.playWaveStart();
        setSelectedLockedFaction(null);
        setSelectedFactionHall(null);
        setOpenCardsFactionReq(null);
        setUserPaused(false);
        setActiveExpedition({ id, startWave, resumeCheckpoint });
        setScene('expedition');
      }
    } finally {
      startingExpeditionRef.current = false;
      setStartingExpedition(false);
    }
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
    const pendingUnlocks = runNewUnlocksRef.current;
    if (hasAnyUnlocks(pendingUnlocks)) {
      setUnlockModalData({
        worlds: [...pendingUnlocks.worlds],
        factions: [...pendingUnlocks.factions],
        commanders: [...pendingUnlocks.commanders],
        cards: [...pendingUnlocks.cards],
      });
      const hasMilestoneUnlock =
        pendingUnlocks.worlds.length > 0 ||
        pendingUnlocks.factions.length > 0 ||
        pendingUnlocks.commanders.length > 0;
      runNewUnlocksRef.current = { worlds: [], factions: [], commanders: [], cards: [] };
      if (hasMilestoneUnlock) {
        soundEngine.playMilestoneUnlock();
      } else {
        soundEngine.playCardUnlock();
      }
    }
  };

  const smartNextStep = useMemo(() => computeSmartNextStep(save), [save]);

  if (!bootReady) {
    return (
      <div className="boot-screen">
        <GameIcon id="crown" size={48} />
        <h1 className="title-serif" style={{ fontSize: 32 }}>
          CROWNWARD
        </h1>
        <div className="muted-text boot-stage-label">{bootStageLabel}</div>
        <div className="boot-bar">
          <div className="boot-bar-fill" style={{ width: `${bootProgress}%` }} />
        </div>
      </div>
    );
  }

  const effectiveMusicMuted = save.userMusicMuted || !ytAudioEnabled;
  const effectiveSfxMuted = save.userSfxMuted || !ytAudioEnabled;
  const effectiveMuted = effectiveMusicMuted && effectiveSfxMuted;
  const effectiveMusicVolume = ytAudioEnabled ? save.musicVolume : 0;
  const effectiveSfxVolume = ytAudioEnabled ? save.sfxVolume : 0;

  return (
    <div className="game-shell">
      {scene === 'castle' ? (
        <>
          <canvas key="castle-canvas" ref={castleCanvasRef} className="game-canvas" />
          <CastleHUD
            save={save}
            selectedBuilding={selectedBuilding}
            selectedFactionHall={selectedFactionHall}
            selectedLockedFaction={selectedLockedFaction}
            openCardsFactionReq={openCardsFactionReq}
            audioMuted={effectiveMuted}
            musicMuted={effectiveMusicMuted}
            sfxMuted={effectiveSfxMuted}
            musicVolume={effectiveMusicVolume}
            sfxVolume={effectiveSfxVolume}
            ytAudioEnabled={ytAudioEnabled}
            canFullscreen={canFullscreen}
            isFullscreen={isFullscreen}
            startingExpedition={startingExpedition}
            onToggleFullscreen={handleToggleFullscreen}
            onToggleAudio={handleToggleAudio}
            onToggleMusicMuted={handleToggleMusicMuted}
            onToggleSfxMuted={handleToggleSfxMuted}
            onSetMusicVolume={handleSetMusicVolume}
            onSetSfxVolume={handleSetSfxVolume}
            onDismissCastleHint={handleDismissCastleHint}
            onCompleteTutorial={handleCompleteTutorial}
            onOpenHowToPlay={handleOpenHowToPlay}
            onRequestResetProgress={() => setShowResetConfirm(true)}
            onOpenCardsModal={handleOpenCardsModal}
            onOpenArmoryModal={handleOpenArmoryModal}
            onToggleGender={handleToggleGender}
            onUpgradeBuilding={handleUpgradeBuilding}
            onSelectKit={handleSelectKit}
            onToggleBlessing={handleToggleBlessing}
            onSelectCommander={handleSelectCommander}
            onUnlockCard={handleUnlockCard}
            onUpgradeCard={handleUpgradeCard}
            onAwakenCard={handleAwakenCard}
            onSwitchCardAspect={handleSwitchCardAspect}
            onToggleDeckCard={handleToggleDeckCard}
            onAutoFillDeck={handleAutoFillDeck}
            onStartExpedition={handleStartExpedition}
            onDismissLockedFaction={handleDismissLockedFaction}
            onConsumeOpenCardsReq={handleConsumeOpenCardsReq}
            onSelectFactionHall={(fid) => {
              setSelectedFactionHall(fid);
              if (fid) {
                setSelectedBuilding(null);
                castleEngineRef.current?.setSelectedBuilding(null);
                setSelectedLockedFaction(null);
              }
            }}
            onUpgradeFactionMastery={handleUpgradeFactionMastery}
            onTradeResource={handleTradeResource}
            onEquipRelic={handleEquipRelic}
            onUpgradeRelic={handleUpgradeRelic}
            onSelectBuilding={(id) => {
              if (startingExpeditionRef.current) return;
              setSelectedLockedFaction(null);
              setSelectedFactionHall(null);
              setSelectedBuilding(id);
              castleEngineRef.current?.setSelectedBuilding(id);
              if (id !== null && !saveRef.current.castleHintDismissed) {
                persistSave((prev) =>
                  prev.castleHintDismissed ? prev : { ...prev, castleHintDismissed: true }
                );
              }
            }}
          />
        </>
      ) : (
        <>
          <canvas key="expedition-canvas" ref={expCanvasRef} className="game-canvas" />
          {expeditionHud && (
            <Suspense fallback={null}>
              <LazyExpeditionHUD
                hud={expeditionHud}
                equippedDeck={save.equippedDeck}
                audioMuted={effectiveMuted}
                canFullscreen={canFullscreen}
                isFullscreen={isFullscreen}
                onToggleFullscreen={handleToggleFullscreen}
                finalResult={expeditionResult}
                smartNextStep={smartNextStep}
                tutorialActive={!save.tutorialCompleted}
                onCompleteTutorial={handleCompleteTutorial}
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
                onPickPerk={(id) => {
                  expEngineRef.current?.pickPerk(id);
                  if (!saveRef.current.tutorialCompleted) handleCompleteTutorial();
                }}
                onSelectLabCard={(cid) => expEngineRef.current?.selectAlchemistCard(cid)}
                onAdvanceLabStep={() => expEngineRef.current?.advanceAlchemistStep()}
                onSelectLabBuff={(bid) => expEngineRef.current?.selectAlchemistBuff(bid)}
                onSelectLabDrawback={(did) => expEngineRef.current?.selectAlchemistDrawback(did)}
                onConfirmLabMutation={(cid, bid, did) =>
                  expEngineRef.current?.confirmAlchemistMutation(cid, bid, did)
                }
                onSkipLab={() => expEngineRef.current?.skipAlchemistLab()}
                onPickCurse={(cid) => expEngineRef.current?.pickCurse(cid)}
                onSkipCurse={() => expEngineRef.current?.skipCurseDraft()}
                onCashOut={() => expEngineRef.current?.cashOutAndReturn()}
                onReturnToCastle={handleReturnToCastle}
              />
            </Suspense>
          )}
        </>
      )}

      {/* Lightweight GPU-composited Scene Fade Overlay */}
      <div
        className={`scene-fade-overlay ${sceneFadeVisible ? 'is-visible' : ''}`}
        aria-hidden="true"
      />

      {/* Celebratory "New Unlock!" Modal */}
      {unlockModalData && (() => {
        const totalUnlockCount =
          unlockModalData.worlds.length +
          unlockModalData.factions.length +
          unlockModalData.commanders.length +
          unlockModalData.cards.length;
        const isSingleUnlock = totalUnlockCount === 1;
        const featureWorldSpan =
          unlockModalData.worlds.length === 1 &&
          totalUnlockCount >= 3 &&
          totalUnlockCount % 2 === 1;

        return (
          <div
            className="modal-backdrop"
            style={{ zIndex: 60 }}
            onClick={() => {
              soundEngine.playUiTap('modal_close');
              setUnlockModalData(null);
            }}
          >
            <div
              className={
                isSingleUnlock
                  ? 'modal-card unlock-modal-card is-single'
                  : 'modal-card unlock-modal-card'
              }
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="New Unlock"
            >
              <div className="modal-header unlock-modal-header">
                <div className="unlock-modal-title-wrap">
                  <h2 className="title-serif unlock-modal-title">
                    <GameIcon id="unlock" size={24} /> New Unlock!
                  </h2>
                  {totalUnlockCount > 1 && (
                    <span className="unlock-count-pill">{totalUnlockCount} Unlocked</span>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-icon btn-close"
                  aria-label="Close New Unlock celebration"
                  onClick={() => {
                    soundEngine.playUiTap('modal_close');
                    setUnlockModalData(null);
                  }}
                >
                  ✕
                </button>
              </div>

              <div className="modal-scroll-body">
                <div className="unlock-grid">
                  {unlockModalData.worlds.map((worldId) => {
                    const exp = EXPEDITIONS[worldId];
                    return (
                      <div
                        key={worldId}
                        className={
                          featureWorldSpan
                            ? 'unlock-tile is-world is-featured-span'
                            : 'unlock-tile is-world'
                        }
                        style={{ '--unlock-accent': '#60a5fa' } as React.CSSProperties}
                      >
                        <div className="unlock-tile-media is-world">
                          <img
                            src={`./sprites/${WORLD_THUMB_KEYS[worldId]}.webp`}
                            alt={exp.name}
                            className="unlock-world-thumb"
                            draggable={false}
                          />
                        </div>
                        <div className="unlock-tile-body">
                          <div className="unlock-tile-kicker">New Battlefront Unlocked</div>
                          <strong className="unlock-tile-title">
                            World {exp.worldNumber} · {exp.name}
                          </strong>
                          <div className="unlock-tile-meta">{exp.subtitle}</div>
                        </div>
                      </div>
                    );
                  })}

                  {unlockModalData.factions.map((fid) => {
                    const faction = FACTION_DEFS[fid];
                    return (
                      <div
                        key={fid}
                        className="unlock-tile is-faction"
                        style={{ '--unlock-accent': faction.accentColor } as React.CSSProperties}
                      >
                        <div className="unlock-tile-media is-faction">
                          <GameIcon id={faction.icon} size={34} />
                        </div>
                        <div className="unlock-tile-body">
                          <div className="unlock-tile-kicker">New Faction &amp; Citadel Hall</div>
                          <strong className="unlock-tile-title">{faction.name}</strong>
                          <div className="unlock-tile-meta">Trait: {faction.traitName}</div>
                        </div>
                      </div>
                    );
                  })}

                  {unlockModalData.commanders.map((cid) => {
                    const cmd = COMMANDER_DEFS[cid];
                    return (
                      <div
                        key={cid}
                        className="unlock-tile is-commander"
                        style={{ '--unlock-accent': cmd.accentColor } as React.CSSProperties}
                      >
                        <div className="unlock-tile-media is-portrait">
                          <CommanderPortrait commanderId={cid} size={56} />
                        </div>
                        <div className="unlock-tile-body">
                          <div className="unlock-tile-kicker">New Commander</div>
                          <strong className="unlock-tile-title">{cmd.name}</strong>
                          <div className="unlock-tile-meta">
                            {FACTION_DEFS[cmd.factionId].name} · {cmd.activeName}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {unlockModalData.cards.map((cardId) => {
                    const card = CARD_DEFS[cardId];
                    return (
                      <div
                        key={cardId}
                        className="unlock-tile is-card"
                        style={{ '--unlock-accent': card.accentColor } as React.CSSProperties}
                      >
                        <div className="unlock-tile-media is-card">
                          <CardPortrait cardId={cardId} size={56} fluid />
                        </div>
                        <div className="unlock-tile-body">
                          <div className="unlock-tile-kicker">
                            {card.requiresHallLevel === 4 ? 'Prestige Card Unlocked' : 'New Starter Card'}
                          </div>
                          <strong className="unlock-tile-title">{card.name}</strong>
                          <div className="unlock-tile-meta">
                            {FACTION_DEFS[card.faction].name} · {card.manaCost} Mana {card.roleTag}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="modal-footer unlock-modal-footer">
                <button
                  type="button"
                  className="btn btn-primary unlock-modal-cta"
                  onClick={() => {
                    soundEngine.playUiTap('modal_close');
                    setUnlockModalData(null);
                  }}
                >
                  Awesome!
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* User or System Pause Overlay */}
      {(userPaused || systemPaused) && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (!systemPaused) {
              setUserPaused(false);
              expEngineRef.current?.setUserPaused(false);
            }
          }}
        >
          <div
            className="modal-card"
            style={{ maxWidth: 360, textAlign: 'center' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-scroll-body">
              <h2 className="title-serif" style={{ marginBottom: 8 }}>
                {systemPaused ? 'Game Paused' : 'Expedition Paused'}
              </h2>
              <p className="muted-text" style={{ marginBottom: 12 }}>
                {systemPaused
                  ? 'Waiting for YouTube Playables resume signal.'
                  : 'Your castle and battlefield await your command.'}
              </p>
              {scene === 'expedition' && !systemPaused && (
                <p
                  className="muted-text"
                  style={{ marginBottom: 10, color: 'var(--gold)', fontSize: 12.5 }}
                >
                  Wave loot auto-banked to Royal Treasury
                </p>
              )}
              {!systemPaused && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {scene === 'expedition' && expeditionHud && (
                    <div className="pause-skill-summary">
                      <CommanderPortrait commanderId={expeditionHud.commanderId} size={36} />
                      <div className="pause-skill-summary-copy">
                        <div className="pause-skill-summary-top">
                          <strong>
                            {expeditionHud.commanderName} · {expeditionHud.skill1Name}
                          </strong>
                          <span className="pause-skill-cd-pill">
                            {expeditionHud.skill1MaxCd.toFixed(1)}s CD · Free
                          </span>
                        </div>
                        <div className="pause-skill-summary-desc">
                          {renderHighlightedDecreeDesc(expeditionHud.skill1Desc)}
                        </div>
                      </div>
                    </div>
                  )}
                  {scene === 'expedition' &&
                    expeditionHud &&
                    expeditionHud.cardMutations &&
                    expeditionHud.cardMutations.length > 0 && (
                      <div className="pause-run-summary-box">
                        <div className="pause-run-summary-head">
                          <strong>
                            Mutated Cards ({expeditionHud.cardMutations.length})
                          </strong>
                          <span className="pause-run-summary-tag is-lab">Alchemist Lab</span>
                        </div>
                        <div className="pause-run-summary-list">
                          {expeditionHud.cardMutations.map((mut) => {
                            const card = CARD_DEFS[mut.cardId];
                            const buff = getAlchemistModifierById(mut.buffId);
                            const drawback = getAlchemistModifierById(mut.drawbackId);
                            return (
                              <div key={mut.cardId} className="pause-run-summary-row">
                                <strong>{card?.name ?? mut.cardId}:</strong>{' '}
                                <span className="pause-mut-buff">
                                  {buff?.shortDesc ?? mut.buffId}
                                </span>{' '}
                                ·{' '}
                                <span className="pause-mut-drawback">
                                  {drawback?.shortDesc ?? mut.drawbackId}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  {scene === 'expedition' &&
                    expeditionHud &&
                    expeditionHud.activeCurses &&
                    expeditionHud.activeCurses.length > 0 && (
                      <div className="pause-run-summary-box">
                        <div className="pause-run-summary-head">
                          <strong>
                            Active Curses ({expeditionHud.activeCurses.length}/6)
                          </strong>
                          <span className="pause-run-summary-tag is-curse">
                            +{expeditionHud.curseLootBonusPct}% Loot · +{expeditionHud.curseRelicBonusPct}% Relic
                          </span>
                        </div>
                        <div className="pause-run-summary-list">
                          {expeditionHud.activeCurses.map((cid) => {
                            const curse = getCurseDefById(cid);
                            if (!curse) return null;
                            return (
                              <div key={cid} className="pause-run-summary-row">
                                <GameIcon id={curse.icon} size={12} />{' '}
                                <strong>{curse.name}:</strong> {curse.shortDesc}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  {(() => {
                    const musicPct = Math.round(
                      Math.max(0, Math.min(1, effectiveMusicVolume)) * 100
                    );
                    const sfxPct = Math.round(
                      Math.max(0, Math.min(1, effectiveSfxVolume)) * 100
                    );
                    return (
                      <div className="pause-audio-sliders">
                        <div className="audio-slider-row">
                          <button
                            type="button"
                            className={`btn btn-icon audio-mute-btn ${
                              effectiveMusicMuted ? 'is-muted' : 'btn-primary'
                            }`}
                            aria-pressed={!effectiveMusicMuted}
                            aria-label={effectiveMusicMuted ? 'Unmute Music' : 'Mute Music'}
                            disabled={!ytAudioEnabled}
                            onClick={handleToggleMusicMuted}
                          >
                            <GameIcon
                              id={effectiveMusicMuted ? 'audio_off' : 'audio_on'}
                              size={16}
                            />
                          </button>
                          <span className="audio-slider-label">Music</span>
                          <input
                            type="range"
                            className="audio-range-slider"
                            min={0}
                            max={100}
                            step={5}
                            value={musicPct}
                            disabled={!ytAudioEnabled}
                            aria-label="Music volume"
                            onChange={(e) => handleSetMusicVolume(Number(e.target.value) / 100)}
                          />
                          <span className="audio-slider-pct">
                            {!ytAudioEnabled ? 'YT Off' : `${musicPct}%`}
                          </span>
                        </div>
                        <div className="audio-slider-row">
                          <button
                            type="button"
                            className={`btn btn-icon audio-mute-btn ${
                              effectiveSfxMuted ? 'is-muted' : 'btn-primary'
                            }`}
                            aria-pressed={!effectiveSfxMuted}
                            aria-label={effectiveSfxMuted ? 'Unmute SFX' : 'Mute SFX'}
                            disabled={!ytAudioEnabled}
                            onClick={handleToggleSfxMuted}
                          >
                            <GameIcon
                              id={effectiveSfxMuted ? 'audio_off' : 'audio_on'}
                              size={16}
                            />
                          </button>
                          <span className="audio-slider-label">SFX</span>
                          <input
                            type="range"
                            className="audio-range-slider"
                            min={0}
                            max={100}
                            step={5}
                            value={sfxPct}
                            disabled={!ytAudioEnabled}
                            aria-label="SFX volume"
                            onChange={(e) => handleSetSfxVolume(Number(e.target.value) / 100)}
                          />
                          <span className="audio-slider-pct">
                            {!ytAudioEnabled ? 'YT Off' : `${sfxPct}%`}
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                  {canFullscreen && (
                    <button
                      type="button"
                      className="btn"
                      onClick={handleToggleFullscreen}
                    >
                      <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                        {isFullscreen ? (
                          <path
                            d="M7 3v4H3M13 3v4h4M7 17v-4H3M13 17v-4h4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.1"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ) : (
                          <path
                            d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.1"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}
                      </svg>
                      <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn"
                    onClick={handleOpenHowToPlay}
                  >
                    <GameIcon id="scroll" size={16} />
                    <span>How to Play</span>
                  </button>
                </div>
              )}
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

      {/* Shared How to Play Visual Quick Guide */}
      {showHowToPlay && (
        <HowToPlayModal
          canReplayTutorial={scene === 'castle' && save.tutorialCompleted}
          onReplayTutorial={handleReplayTutorial}
          onClose={() => {
            soundEngine.playUiTap('modal_close');
            setShowHowToPlay(false);
          }}
        />
      )}

      {/* 2-Step Reset Progress Confirmation Modal */}
      {showResetConfirm && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 64 }}
          onClick={() => {
            soundEngine.playUiTap('modal_close');
            setShowResetConfirm(false);
          }}
        >
          <div
            className="modal-card reset-confirm-card"
            style={{ maxWidth: 390 }}
            role="dialog"
            aria-modal="true"
            aria-label="Reset Progress"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2
                className="title-serif"
                style={{
                  color: '#fca5a5',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <GameIcon id="warning" size={22} /> Reset Progress?
              </h2>
              <button
                type="button"
                className="btn btn-icon btn-close"
                aria-label="Cancel reset progress"
                onClick={() => {
                  soundEngine.playUiTap('modal_close');
                  setShowResetConfirm(false);
                }}
              >
                ✕
              </button>
            </div>
            <div className="modal-scroll-body">
              <p className="muted-text" style={{ color: 'var(--parchment)', lineHeight: 1.45 }}>
                This resets your Castle buildings, unlocked Cards, Worlds, resources, and restarts
                the Quick Tutorial from scratch. Your audio mute settings are kept.
              </p>
            </div>
            <div className="modal-footer howto-modal-footer">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  soundEngine.playUiTap('modal_close');
                  setShowResetConfirm(false);
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleResetProgress}
              >
                Reset Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dev-only YouTube Playables SDK Test Harness */}
      {import.meta.env.DEV && (
        <>
          <button
            className={
              scene === 'expedition'
                ? 'btn btn-icon dev-yt-btn is-battle'
                : 'btn btn-icon dev-yt-btn is-castle'
            }
            onClick={() => setShowDevPanel((v) => !v)}
          >
            YT SDK
          </button>
          {showDevPanel && (
            <div
              className={
                scene === 'expedition' ? 'dev-drawer is-battle' : 'dev-drawer is-castle'
              }
            >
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
