import React, { useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import {
  ALL_PERK_DEFS,
  ARCHETYPE_SYNERGY_DEFS,
  ArchetypeId,
  AscendedPerkDef,
  CARD_DEFS,
  COMMANDER_DEFS,
  FACTION_DEFS,
  getAffectedDeckCardsForPerk,
  getAlchemistModifierById,
  getCheckpointBaselineSummary,
  getCurseDefById,
  getFilteredDrawbacksForBuff,
  getHexFiendSpawnPlan,
  getLevelBandRarity,
  getMaxDecreeRarityForKeepLevel,
  getPerkDescAtLevel,
  getRelicDefById,
  PERK_RARITY_ORDER,
  PerkDef,
  PerkRarity,
  RESOURCE_META,
  ROLE_META,
} from '../game/data';
import type {
  ExpeditionHudSnapshot,
  ExpeditionResult,
  PerkChoiceWithImpact,
} from '../game/expeditionEngine';
import { CardId, FactionId, ResourceKey } from '../game/saveSchema';
import { renderHighlightedDecreeDesc } from './decreeKeywords';
import { FactionManaBadge } from './FactionManaBadge';
import { GameIcon, GameIconId } from './GameIcon';
import { CardPortrait, CommanderPortrait } from './Portraits';

const PERK_BY_ID: Record<string, PerkDef> = Object.fromEntries(
  ALL_PERK_DEFS.map((p) => [p.id, p])
);

const BoonLevelBar: React.FC<{
  current: number;
  next: number;
  max: number;
  threshold?: number;
  compact?: boolean;
  footerRight?: React.ReactNode;
  showGainChip?: boolean;
}> = ({ current, next, max, threshold, compact = false, footerRight, showGainChip = true }) => {
  const safeMax = Math.max(1, Math.min(15, max));
  const safeCur = Math.max(0, Math.min(safeMax, current));
  const safeNext = Math.max(safeCur, Math.min(safeMax, next));
  const gain = safeNext - safeCur;
  const thresholdActive = threshold !== undefined && safeCur >= threshold;
  const thresholdUnlocks =
    threshold !== undefined && safeCur < threshold && safeNext >= threshold;
  const levelNode =
    gain > 0 ? (
      <span className="boon-progress-text">
        <span className="boon-lv-cur">Lv.{safeCur}</span>
        <svg
          className="boon-level-arrow"
          viewBox="0 0 16 12"
          width="14"
          height="11"
          aria-hidden="true"
        >
          <path
            d="M2.2 2.2 6.6 6 2.2 9.8M8.2 2.2 12.6 6 8.2 9.8"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="boon-lv-next">{safeNext}</span>
        <span className="boon-lv-max">/ {safeMax}</span>
      </span>
    ) : (
      <span className="boon-progress-text">
        <span className="boon-lv-cur">Lv.{safeCur}</span>
        <span className="boon-lv-max">/ {safeMax}</span>
      </span>
    );

  const thresholdChip =
    threshold !== undefined ? (
      <span
        className={`boon-threshold-badge ${
          thresholdActive
            ? 'is-active'
            : thresholdUnlocks
            ? 'is-unlocking'
            : 'is-locked'
        }`}
      >
        {thresholdActive
          ? 'Active'
          : thresholdUnlocks
          ? `Unlocks ${threshold}/${threshold}!`
          : `Locked · ${safeNext}/${threshold}`}
      </span>
    ) : null;

  const pips = (
    <div
      className={`boon-pips ${threshold !== undefined ? 'is-threshold' : ''}`}
      style={{ '--pip-count': safeMax } as React.CSSProperties}
      aria-label={`Level ${safeNext} of ${safeMax}`}
    >
      {Array.from({ length: safeMax }, (_, i) => {
        const cls = i < safeCur ? 'filled' : i < safeNext ? 'preview' : 'empty';
        return <span key={i} className={`boon-pip ${cls}`} />;
      })}
    </div>
  );

  if (footerRight !== undefined || showGainChip === false) {
    return (
      <div className={`boon-progress-block ${compact ? 'compact' : ''}`}>
        {pips}
        <div className="boon-progress-footer">
          {levelNode}
          {footerRight ??
            thresholdChip ??
            (showGainChip && gain > 0 ? <span className="boon-gain-chip">+{gain}</span> : null)}
        </div>
      </div>
    );
  }

  return (
    <div className={`boon-progress-block ${compact ? 'compact' : ''}`}>
      <div className="boon-progress-header">
        {levelNode}
        {thresholdChip ?? (showGainChip && gain > 0 && <span className="boon-gain-chip">+{gain}</span>)}
      </div>
      {pips}
    </div>
  );
};

export { CardPortrait, CommanderPortrait } from './Portraits';

interface ExpeditionHUDProps {
  hud: ExpeditionHudSnapshot;
  equippedDeck?: readonly CardId[];
  audioMuted?: boolean;
  canFullscreen?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  finalResult: ExpeditionResult | null;
  smartNextStep?: { title: string; subtitle: string; icon: GameIconId } | null;
  tutorialActive?: boolean;
  onCompleteTutorial?: () => void;
  onToggleAudio?: () => void;
  onTogglePause: () => void;
  onToggleSpeed: () => void;
  onSelectHandCard: (idx: number | null) => void;
  onBeginCardDrag: (idx: number, clientX: number, clientY: number) => void;
  onUpdateCardDrag: (clientX: number, clientY: number) => void;
  onEndCardDrag: (clientX: number, clientY: number) => void;
  onCancelCardDrag: () => void;
  onSkill1: () => void;
  onPickPerk: (perkId: string) => void;
  onSelectLabCard?: (cardId: CardId) => void;
  onAdvanceLabStep?: () => void;
  onSelectLabBuff?: (buffId: string) => void;
  onSelectLabDrawback?: (drawbackId: string) => void;
  onConfirmLabMutation?: (cardId?: CardId, buffId?: string, drawbackId?: string) => void;
  onSkipLab?: () => void;
  onPickCurse?: (curseId: string) => void;
  onSkipCurse?: () => void;
  onCashOut: () => void;
  onReturnToCastle: () => void;
}

export const ExpeditionHUD: React.FC<ExpeditionHUDProps> = ({
  hud,
  equippedDeck,
  finalResult,
  smartNextStep = null,
  tutorialActive = false,
  onCompleteTutorial,
  onTogglePause,
  onToggleSpeed,
  onSelectHandCard,
  onBeginCardDrag,
  onUpdateCardDrag,
  onEndCardDrag,
  onCancelCardDrag,
  onSkill1,
  onPickPerk,
  onSelectLabCard,
  onAdvanceLabStep,
  onSelectLabBuff,
  onSelectLabDrawback,
  onConfirmLabMutation,
  onSkipLab,
  onPickCurse,
  onSkipCurse,
  onCashOut,
  onReturnToCastle,
}) => {
  const [decreesOpen, setDecreesOpen] = useState(false);
  const [waveIntelOpen, setWaveIntelOpen] = useState(false);
  const [waveIntelHover, setWaveIntelHover] = useState(false);
  const [selectedPerkId, setSelectedPerkId] = useState<string | null>(null);
  const [openAffectedPerkId, setOpenAffectedPerkId] = useState<string | null>(null);
  const [hoverAffectedPerkId, setHoverAffectedPerkId] = useState<string | null>(null);
  const [selectedCurseId, setSelectedCurseId] = useState<string | null>(null);
  const [openSynergyFaction, setOpenSynergyFaction] = useState<FactionId | null>(null);
  const [hoverSynergyFaction, setHoverSynergyFaction] = useState<FactionId | null>(null);
  const [openArchetypeId, setOpenArchetypeId] = useState<ArchetypeId | null>(null);
  const [hoverArchetypeId, setHoverArchetypeId] = useState<ArchetypeId | null>(null);
  const [skillHoverOpen, setSkillHoverOpen] = useState(false);
  const [skillTouchTipOpen, setSkillTouchTipOpen] = useState(false);
  const skillWrapRef = useRef<HTMLDivElement | null>(null);
  const layoutModeRef = useRef(hud.layoutMode);
  layoutModeRef.current = hud.layoutMode;
  const skillHoldTimerRef = useRef<number | null>(null);
  const skillHoldRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const suppressNextSkillClickRef = useRef(false);
  const dragRef = useRef<{
    idx: number;
    pointerId: number;
    pointerType: string;
    startX: number;
    startY: number;
    isDragging: boolean;
  } | null>(null);

  const activeSynergyFaction = openSynergyFaction ?? hoverSynergyFaction;
  const activeArchetypeId = openArchetypeId ?? hoverArchetypeId;
  const isWaveIntelVisible = hud.phase === 'wave' && (waveIntelOpen || waveIntelHover);

  useEffect(() => {
    setSelectedPerkId(null);
    setOpenAffectedPerkId(null);
    setHoverAffectedPerkId(null);
    setSelectedCurseId(null);
  }, [hud.phase, hud.waveNumber, hud.isHeadstartDraft]);

  useEffect(() => {
    if (!openAffectedPerkId) return;
    const handleOutsidePointer = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target?.closest('.perk-affected-pill, .perk-affected-popover')) {
        setOpenAffectedPerkId(null);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenAffectedPerkId(null);
    };
    window.addEventListener('pointerdown', handleOutsidePointer);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointer);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [openAffectedPerkId]);

  useEffect(() => {
    if (!isWaveIntelVisible) return;
    const handleOutsidePointer = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target?.closest('.wave-intel-btn, .wave-intel-popover')) {
        setWaveIntelOpen(false);
        setWaveIntelHover(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setWaveIntelOpen(false);
        setWaveIntelHover(false);
      }
    };
    window.addEventListener('pointerdown', handleOutsidePointer);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointer);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isWaveIntelVisible]);

  useEffect(() => {
    if (!activeSynergyFaction && !activeArchetypeId) return;
    const handleOutsidePointer = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target?.closest('.synergy-hud-pill, .synergy-tooltip-popover')) {
        setOpenSynergyFaction(null);
        setHoverSynergyFaction(null);
        setOpenArchetypeId(null);
        setHoverArchetypeId(null);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenSynergyFaction(null);
        setHoverSynergyFaction(null);
        setOpenArchetypeId(null);
        setHoverArchetypeId(null);
      }
    };
    window.addEventListener('pointerdown', handleOutsidePointer);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointer);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [activeSynergyFaction, activeArchetypeId]);

  useEffect(() => {
    if (hud.phase !== 'wave') {
      if (dragRef.current) {
        dragRef.current = null;
        onCancelCardDrag();
      }
      setWaveIntelOpen(false);
      setWaveIntelHover(false);
      setSkillHoverOpen(false);
      setSkillTouchTipOpen(false);
      skillHoldRef.current = null;
      if (skillHoldTimerRef.current !== null) {
        window.clearTimeout(skillHoldTimerRef.current);
        skillHoldTimerRef.current = null;
      }
    }
  }, [hud.phase, onCancelCardDrag]);

  useEffect(() => {
    return () => {
      if (skillHoldTimerRef.current !== null) {
        window.clearTimeout(skillHoldTimerRef.current);
        skillHoldTimerRef.current = null;
      }
    };
  }, []);

  const skillTipOpen = skillHoverOpen || skillTouchTipOpen;

  useEffect(() => {
    if (!skillTipOpen) return;
    const handleOutsidePointer = (e: PointerEvent) => {
      if (skillWrapRef.current && !skillWrapRef.current.contains(e.target as Node)) {
        setSkillTouchTipOpen(false);
        setSkillHoverOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSkillTouchTipOpen(false);
        setSkillHoverOpen(false);
      }
    };
    window.addEventListener('pointerdown', handleOutsidePointer);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointer);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [skillTipOpen]);

  // Global pointer tracking for crisp drag-to-lane card placement with tap fallback
  useEffect(() => {
    const TOUCH_AIM_OFFSET_Y = 44;
    const getAimCoords = (e: PointerEvent, pointerType: string): { x: number; y: number } => {
      if (pointerType === 'touch') {
        if (layoutModeRef.current === 'landscape-dock') {
          return { x: e.clientX - 24, y: e.clientY - 18 };
        }
        return { x: e.clientX, y: e.clientY - TOUCH_AIM_OFFSET_Y };
      }
      return { x: e.clientX, y: e.clientY };
    };
    const onMove = (e: PointerEvent) => {
      const state = dragRef.current;
      if (!state || e.pointerId !== state.pointerId) return;
      const dist = Math.hypot(e.clientX - state.startX, e.clientY - state.startY);
      const aim = getAimCoords(e, state.pointerType);
      if (!state.isDragging && dist >= 10) {
        state.isDragging = true;
        onBeginCardDrag(state.idx, aim.x, aim.y);
      } else if (state.isDragging) {
        onUpdateCardDrag(aim.x, aim.y);
      }
    };
    const onUp = (e: PointerEvent) => {
      const state = dragRef.current;
      if (!state || e.pointerId !== state.pointerId) return;
      dragRef.current = null;
      if (state.isDragging) {
        const aim = getAimCoords(e, state.pointerType);
        onEndCardDrag(aim.x, aim.y);
      } else {
        onSelectHandCard(state.idx);
      }
    };
    const onCancel = (e: PointerEvent) => {
      const state = dragRef.current;
      if (!state || e.pointerId !== state.pointerId) return;
      dragRef.current = null;
      onCancelCardDrag();
    };
    const onBlurOrHide = () => {
      if (dragRef.current !== null) {
        dragRef.current = null;
        onCancelCardDrag();
      }
    };
    const onVisChange = () => {
      if (document.hidden) onBlurOrHide();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onBlurOrHide);
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onBlurOrHide);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [onBeginCardDrag, onUpdateCardDrag, onEndCardDrag, onCancelCardDrag, onSelectHandCard]);

  useEffect(() => {
    if (hud.phase !== 'wave' && dragRef.current !== null) {
      dragRef.current = null;
      onCancelCardDrag();
    }
  }, [hud.phase, onCancelCardDrag]);

  const pickedPerks = useMemo(
    () =>
      hud.ownedPerks
        .map((entry) => {
          const perk = PERK_BY_ID[entry.id];
          return perk
            ? {
                perk,
                level: entry.level,
                maxLevel: entry.maxLevel,
                bandRarity: getLevelBandRarity(entry.level),
              }
            : null;
        })
        .filter(
          (
            item
          ): item is {
            perk: PerkDef;
            level: number;
            maxLevel: number;
            bandRarity: ReturnType<typeof getLevelBandRarity>;
          } => Boolean(item)
        ),
    [hud.ownedPerks]
  );

  const selectedPerkChoice = useMemo(
    () => hud.perkChoices.find((c) => c.perk.id === selectedPerkId) ?? null,
    [hud.perkChoices, selectedPerkId]
  );

  const effectiveDeck = useMemo<CardId[]>(() => {
    if (equippedDeck && equippedDeck.length > 0) return [...equippedDeck];
    const seen = new Set<CardId>();
    const out: CardId[] = [];
    for (const h of hud.hand) {
      if (!seen.has(h.cardId)) {
        seen.add(h.cardId);
        out.push(h.cardId);
      }
    }
    if (hud.nextCard && !seen.has(hud.nextCard.cardId)) {
      out.push(hud.nextCard.cardId);
    }
    return out;
  }, [equippedDeck, hud.hand, hud.nextCard]);

  const mutatedCardIds = useMemo(
    () => new Set<CardId>((hud.cardMutations ?? []).map((m) => m.cardId)),
    [hud.cardMutations]
  );

  const manaPct = Math.max(0, Math.min(100, (hud.mana / hud.maxMana) * 100));
  const manaInt = Math.floor(hud.mana);
  const tier2PlusSynergies = useMemo(
    () => hud.activeSynergies.filter((s) => s.tier >= 2),
    [hud.activeSynergies]
  );
  const activeArchetypes = useMemo(
    () => (hud.activeArchetypes ?? []).filter((s) => s.active),
    [hud.activeArchetypes]
  );
  const activeSynergy = activeSynergyFaction
    ? tier2PlusSynergies.find((s) => s.factionId === activeSynergyFaction) ?? null
    : null;
  const activeArchetype = activeArchetypeId
    ? activeArchetypes.find((s) => s.archetypeId === activeArchetypeId) ?? null
    : null;
  const dockTutorialInTray = hud.layoutMode === 'landscape-dock';
  const tutorialHintBanner =
    tutorialActive && hud.showDeployHint ? (
      <div className="deploy-hint-banner is-tutorial-step" role="status">
        <span className="tutorial-step-badge">2/4 · DEPLOY</span>
        <span className="tutorial-hint-text">
          Drag a glowing card onto the open Left Lane (or tap card → tap lane)
        </span>
        <button
          type="button"
          className="tutorial-skip-btn"
          onClick={() => {
            soundEngine.playUiTap('modal_close');
            onCompleteTutorial?.();
          }}
        >
          Skip
        </button>
      </div>
    ) : tutorialActive && hud.showSkillHint && !hud.showDeployHint ? (
      <div className="deploy-hint-banner is-tutorial-step is-skill-step" role="status">
        <span className="tutorial-step-badge">3/4 · FREE SKILL</span>
        <span className="tutorial-hint-text">
          Tap {hud.skill1ShortLabel} (0 Mana) — auto-aims at the biggest enemy pack!
        </span>
        <button
          type="button"
          className="tutorial-skip-btn"
          onClick={() => {
            soundEngine.playUiTap('modal_close');
            onCompleteTutorial?.();
          }}
        >
          Skip
        </button>
      </div>
    ) : null;

  return (
    <div className="hud-overlay expedition-hud" data-layout={hud.layoutMode}>
      <div className="hud-top-area">
        {/* Top Status Bar */}
        <div className="top-bar battle-top-bar">
          <div className="pill-group battle-top-left pointer-auto">
            <button
              type="button"
              className={`hud-pill wave-intel-btn ${hud.isBoss ? 'boss-pill' : hud.isMiniboss ? 'gold' : ''} ${
                isWaveIntelVisible ? 'is-open' : ''
              }`}
              aria-expanded={isWaveIntelVisible}
              aria-label={`Wave ${hud.waveNumber} of 100 intel`}
              onPointerEnter={(e) => {
                if (e.pointerType !== 'touch') setWaveIntelHover(true);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType !== 'touch') setWaveIntelHover(false);
              }}
              onFocus={() => setWaveIntelHover(true)}
              onBlur={() => setWaveIntelHover(false)}
              onClick={() => {
                setWaveIntelHover(false);
                setWaveIntelOpen((v) => {
                  const next = !v;
                  soundEngine.playUiTap(next ? 'modal_open' : 'modal_close');
                  if (next) {
                    setDecreesOpen(false);
                    setOpenSynergyFaction(null);
                    setHoverSynergyFaction(null);
                    setOpenArchetypeId(null);
                    setHoverArchetypeId(null);
                  }
                  return next;
                });
              }}
            >
              <GameIcon id={hud.isBoss ? 'boss' : hud.isMiniboss ? 'swords' : 'wave'} size={17} />
              <span>Wave {hud.waveNumber}/100</span>
              <span className="star-mini">
                {'★'.repeat(hud.starsEarned)}
                {'☆'.repeat(3 - hud.starsEarned)}
              </span>
            </button>

            <div
              className="hud-pill wave-progress-pill"
              data-enemies-to-spawn={hud.enemiesToSpawn}
              title={`Enemies remaining: ${hud.enemiesRemaining} (Left to spawn: ${hud.enemiesToSpawn}) — or break the Enemy Gate to clear early!`}
            >
              <GameIcon id="swords" size={14} />
              <div className="wave-progress-track">
                <div
                  className="wave-progress-fill"
                  style={{ width: `${Math.round(hud.waveProgress * 100)}%` }}
                />
              </div>
              <span>{hud.enemiesRemaining} left</span>
            </div>
          </div>

          <div className="pill-group battle-top-right pointer-auto">
            <button
              className={`btn btn-icon ${hud.battleSpeed === 2 ? 'btn-primary' : ''}`}
              onClick={onToggleSpeed}
              title="Toggle Battle Speed"
            >
              {hud.battleSpeed}×
            </button>
            <button
              className={`btn btn-icon ${decreesOpen ? 'btn-primary' : ''}`}
              onClick={() =>
                setDecreesOpen((v) => {
                  const next = !v;
                  soundEngine.playUiTap(next ? 'modal_open' : 'modal_close');
                  if (next) {
                    setWaveIntelOpen(false);
                    setWaveIntelHover(false);
                    setOpenSynergyFaction(null);
                    setHoverSynergyFaction(null);
                    setOpenArchetypeId(null);
                    setHoverArchetypeId(null);
                  }
                  return next;
                })
              }
              title="View Active Decrees"
            >
              <GameIcon id="scroll" size={16} /> <span>{pickedPerks.length}</span>
            </button>
            <button className="btn btn-icon" onClick={onTogglePause} title="Pause">
              <GameIcon id="pause" size={15} />
            </button>
          </div>
        </div>

        {/* Synergy Pills tucked along vertical side-rails (left on desktop; split left/right on mobile, clear of Enemy Gate) */}
        {(tier2PlusSynergies.length > 0 || activeArchetypes.length > 0) && (
          <div className="battle-synergy-strip">
            {tier2PlusSynergies.length > 0 && (
              <div className="synergy-rail synergy-rail-factions">
                {tier2PlusSynergies.map((syn) => {
                  const fd = FACTION_DEFS[syn.factionId];
                  const isOpen = activeSynergy?.factionId === syn.factionId;
                  return (
                    <button
                      key={syn.factionId}
                      type="button"
                      className={`hud-pill synergy-hud-pill pointer-auto faction-${syn.factionId} tier-${syn.tier}`}
                      style={
                        {
                          '--syn-accent': fd.accentColor,
                          '--syn-text': fd.textColor,
                        } as React.CSSProperties
                      }
                      aria-expanded={isOpen}
                      aria-label={`${fd.traitName} (${syn.count}/6)`}
                      onPointerEnter={(e) => {
                        if (e.pointerType !== 'touch') setHoverSynergyFaction(syn.factionId);
                      }}
                      onPointerLeave={(e) => {
                        if (e.pointerType !== 'touch') {
                          setHoverSynergyFaction((cur) => (cur === syn.factionId ? null : cur));
                        }
                      }}
                      onFocus={() => setHoverSynergyFaction(syn.factionId)}
                      onBlur={() =>
                        setHoverSynergyFaction((cur) => (cur === syn.factionId ? null : cur))
                      }
                      onClick={() => {
                        setHoverSynergyFaction(null);
                        setOpenArchetypeId(null);
                        setHoverArchetypeId(null);
                        setOpenSynergyFaction((cur) => {
                          const next = cur === syn.factionId ? null : syn.factionId;
                          if (next !== null) {
                            setWaveIntelOpen(false);
                            setWaveIntelHover(false);
                            setDecreesOpen(false);
                          }
                          return next;
                        });
                      }}
                    >
                      <GameIcon id={fd.icon} size={14} />
                      <span className="synergy-full-label">
                        {fd.traitName} ({syn.tier})
                      </span>
                      <span className="synergy-compact-label">{syn.count}/6</span>
                    </button>
                  );
                })}
              </div>
            )}
            {activeArchetypes.length > 0 && (
              <div className="synergy-rail synergy-rail-archetypes">
                {activeArchetypes.map((syn) => {
                  const ad = ARCHETYPE_SYNERGY_DEFS[syn.archetypeId];
                  const isOpen = activeArchetype?.archetypeId === syn.archetypeId;
                  return (
                    <button
                      key={`arch-${syn.archetypeId}`}
                      type="button"
                      className={`hud-pill synergy-hud-pill archetype-hud-pill pointer-auto ${
                        isOpen ? 'is-open' : ''
                      }`}
                      style={
                        {
                          '--syn-accent': ad.accentColor,
                          '--syn-text': ad.accentColor,
                        } as React.CSSProperties
                      }
                      aria-expanded={isOpen}
                      aria-label={`${ad.name} (${syn.count}/${syn.threshold})`}
                      onPointerEnter={(e) => {
                        if (e.pointerType !== 'touch') setHoverArchetypeId(syn.archetypeId);
                      }}
                      onPointerLeave={(e) => {
                        if (e.pointerType !== 'touch') {
                          setHoverArchetypeId((cur) => (cur === syn.archetypeId ? null : cur));
                        }
                      }}
                      onFocus={() => setHoverArchetypeId(syn.archetypeId)}
                      onBlur={() =>
                        setHoverArchetypeId((cur) => (cur === syn.archetypeId ? null : cur))
                      }
                      onClick={() => {
                        setHoverArchetypeId(null);
                        setOpenSynergyFaction(null);
                        setHoverSynergyFaction(null);
                        setOpenArchetypeId((cur) => {
                          const next = cur === syn.archetypeId ? null : syn.archetypeId;
                          if (next !== null) {
                            setWaveIntelOpen(false);
                            setWaveIntelHover(false);
                            setDecreesOpen(false);
                          }
                          return next;
                        });
                      }}
                    >
                      <GameIcon id={ad.icon} size={14} />
                      <span className="synergy-full-label">
                        {ad.name} ({syn.count}/{syn.threshold})
                      </span>
                      <span className="synergy-compact-label">
                        {syn.count}/{syn.threshold}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Wave Intel Popover */}
        {isWaveIntelVisible && hud.waveScaling && (() => {
          const ws = hud.waveScaling;
          return (
            <div className="wave-intel-popover pointer-auto card-panel" role="tooltip">
              <div className="wave-intel-header">
                <strong className="wave-intel-title">
                  <GameIcon id={hud.isBoss ? 'boss' : hud.isMiniboss ? 'swords' : 'wave'} size={15} />
                  <span>
                    Wave {hud.waveNumber} / 100
                    {hud.isBoss ? ' · Boss' : hud.isMiniboss ? ' · Miniboss' : ''}
                  </span>
                </strong>
              </div>
              {hud.waveAct && (
                <div className="wave-intel-act-row">
                  <span className="wave-intel-act-badge">{hud.waveAct.name}</span>
                  <span className="wave-intel-act-summary">{hud.waveAct.summary}</span>
                </div>
              )}
              <div className="wave-intel-stats">
                Enemy <strong>HP {ws.hpScale.toFixed(2)}×</strong> ·{' '}
                <strong>DMG {ws.dmgScale.toFixed(2)}×</strong> ·{' '}
                <strong>Speed +{ws.speedBonusPct}%</strong>
              </div>
              {ws.heavyArmorPct > 0 && (
                <div className="wave-intel-armor">
                  Heavy Armor <strong>{ws.heavyArmorPct}%</strong>
                </div>
              )}
              {hud.activeCurses && hud.activeCurses.length > 0 && (
                <div className="wave-intel-curses">
                  <div className="wave-intel-curses-head">
                    <strong>Active Curses ({hud.activeCurses.length}/6)</strong>
                    <span>
                      +{hud.curseLootBonusPct}% Loot · +{hud.curseRelicBonusPct}% Relic
                    </span>
                  </div>
                  {(() => {
                    const fp = getHexFiendSpawnPlan(hud.activeCurses.length);
                    return (
                      <div className="muted-text" style={{ fontSize: 10.5, color: '#e9d5ff' }}>
                        Hex Fiend Ambush: {Math.round(fp.firstChance * 100)}%
                        {fp.secondChance > 0
                          ? ` (+${Math.round(fp.secondChance * 100)}% 2nd)`
                          : ''}
                      </div>
                    );
                  })()}
                  <div className="wave-intel-curses-list">
                    {hud.activeCurses.map((cid) => {
                      const curse = getCurseDefById(cid);
                      if (!curse) return null;
                      return (
                        <span key={cid} className="wave-intel-curse-chip" title={curse.shortDesc}>
                          <GameIcon id={curse.icon} size={11} />
                          <span>{curse.name}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
              {ws.biomeTraitName && (
                <div className="wave-intel-biome-trait">
                  <strong>{ws.biomeTraitName}:</strong> {ws.biomeTraitDesc}
                </div>
              )}
              {ws.arenaMechanicName && (
                <div className="wave-intel-arena-mechanic">
                  <strong>Arena · {ws.arenaMechanicName}:</strong> {ws.arenaMechanicDesc}
                </div>
              )}
              {ws.biomeEnemies && ws.biomeEnemies.length > 0 && (
                <div className="wave-intel-roster" aria-label="Biome Enemy Roster">
                  {ws.biomeEnemies.map((enemy) => (
                    <span key={`${enemy.role}-${enemy.name}`} className="wave-intel-enemy-chip">
                      <span
                        className="card-sprite-portrait wave-intel-enemy-icon"
                        style={{
                          width: 22,
                          height: 22,
                          backgroundImage: `url(./sprites/${enemy.walkSpriteKey}.webp)`,
                        }}
                        aria-hidden="true"
                      />
                      <span>{enemy.name}</span>
                    </span>
                  ))}
                </div>
              )}
              <div className="wave-intel-towers">
                {ws.towerCount > 0 ? (
                  <>
                    Guard Towers:{' '}
                    <strong>
                      {ws.activeTowerCount}/{ws.towerCount} {ws.towerName}
                    </strong>{' '}
                    ({ws.towerTrait})
                  </>
                ) : (
                  'Guard Towers unlock at Wave 10'
                )}
              </div>
              <div className="wave-intel-tip">
                Tip: Break Towers/Gate for bonus Siege Plunder
              </div>
            </div>
          );
        })()}

        {/* Active Synergy Tier / Archetype Tooltip */}
        {activeSynergy && (() => {
          const fd = FACTION_DEFS[activeSynergy.factionId];
          const tierDesc =
            activeSynergy.tier >= 6
              ? fd.tier6Desc
              : activeSynergy.tier >= 4
              ? fd.tier4Desc
              : fd.tier2Desc;
          return (
            <div className="synergy-tooltip-popover pointer-auto card-panel" role="tooltip">
              <div className="synergy-tooltip-title" style={{ color: fd.textColor }}>
                <GameIcon id={fd.icon} size={15} />
                <span>
                  {fd.name} · {fd.traitName} ({activeSynergy.tier})
                </span>
              </div>
              <div className="synergy-tooltip-desc">
                {renderHighlightedDecreeDesc(tierDesc)}
              </div>
            </div>
          );
        })()}
        {!activeSynergy && activeArchetype && (() => {
          const ad = ARCHETYPE_SYNERGY_DEFS[activeArchetype.archetypeId];
          return (
            <div className="synergy-tooltip-popover pointer-auto card-panel" role="tooltip">
              <div className="synergy-tooltip-title" style={{ color: ad.accentColor }}>
                <GameIcon id={ad.icon} size={15} />
                <span>
                  {ad.name} · {ad.roleLabel} ({activeArchetype.count}/{activeArchetype.threshold})
                </span>
              </div>
              <div className="synergy-tooltip-desc">
                {renderHighlightedDecreeDesc(ad.desc)}
              </div>
            </div>
          );
        })()}

        {/* Active Decrees Popover */}
        {decreesOpen && (() => {
          const discoveredAscendedCount =
            (hud as ExpeditionHudSnapshot & { discoveredAscendedCount?: number })
              .discoveredAscendedCount ?? 0;
          return (
            <div className="decrees-popover pointer-auto card-panel">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  marginBottom: 8,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                    minWidth: 0,
                  }}
                >
                  <strong style={{ color: 'var(--gold)' }}>Active Royal Decrees</strong>
                  <span
                    className="ascended-discovered-pill"
                    title="Ascended Decrees Discovered"
                  >
                    ✦ Discovered {discoveredAscendedCount}/18
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-icon btn-close"
                  aria-label="Close Active Decrees"
                  onClick={() => setDecreesOpen(false)}
                >
                  ✕
                </button>
              </div>
              {pickedPerks.length === 0 ? (
                <div className="muted-text">No decrees claimed yet. Clear a wave to draft one!</div>
              ) : (
                <div className="decrees-list">
                  {pickedPerks.map(({ perk, level, maxLevel, bandRarity }) => {
                    const isAsc = Boolean((perk as Partial<AscendedPerkDef>).isAscended);
                    return (
                      <div key={perk.id} className={`decree-row ${isAsc ? 'is-ascended' : ''}`}>
                        <span className={`rarity-badge rarity-${bandRarity}`}>
                          <GameIcon id={perk.icon} size={14} /> {isAsc ? 'ascended' : bandRarity}
                        </span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 12.5 }}>
                            {isAsc ? `✦ ${perk.name}` : perk.name}
                          </div>
                          <BoonLevelBar
                            current={level}
                            next={level}
                            max={maxLevel}
                            threshold={perk.activationThreshold}
                            compact
                          />
                          <div className="muted-text decree-row-desc" style={{ fontSize: 11.5 }}>
                            {renderHighlightedDecreeDesc(getPerkDescAtLevel(perk.id, level, 0))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* Boss / Miniboss Wave Entrance Banner */}
        {hud.phase === 'wave' && hud.waveBanner && (
          <div
            className={`wave-entrance-banner ${
              hud.waveBanner.kind === 'boss' ? 'is-boss' : 'is-miniboss'
            }`}
          >
            <div className="wave-entrance-title">
              <GameIcon id={hud.waveBanner.kind === 'boss' ? 'boss' : 'swords'} size={22} />{' '}
              <span>{hud.waveBanner.title}</span>
            </div>
            <div className="wave-entrance-sub">{hud.waveBanner.subtitle}</div>
          </div>
        )}

        {/* Both Lanes Open Banner */}
        {hud.phase === 'wave' && hud.lanesOpenedBanner && (
          <div className="lanes-opened-banner" role="status">
            <div className="lanes-opened-title">
              <GameIcon id="swords" size={18} />
              <span>{hud.lanesOpenedBanner.title}</span>
            </div>
            <div className="lanes-opened-sub">{hud.lanesOpenedBanner.subtitle}</div>
          </div>
        )}

        {hud.phase === 'wave' && hud.overtimeCountdown !== null && (
          <div className="overtime-countdown-pill">
            <GameIcon id="bolt" size={15} />
            <span>Mana Surge in</span>
            <strong>{hud.overtimeCountdown}</strong>
          </div>
        )}

        {hud.phase === 'wave_clear' && hud.waveClearedBanner && (
          <div className="wave-cleared-banner">
            <div className="wave-cleared-title">
              <GameIcon id={hud.waveClearedBanner.gateBreaker ? 'gate' : 'trophy'} size={22} />
              <span>WAVE {hud.waveClearedBanner.waveNumber} CLEARED!</span>
            </div>
            <div className="wave-cleared-sub">
              {hud.waveClearedBanner.gateBreaker
                ? 'Gate Broken! +25% Bonus Loot'
                : 'Preparing Royal Decrees...'}
            </div>
          </div>
        )}
      </div>

      {/* Hoisted Tutorial Hint Banner (outside .battle-bottom-tray backdrop-filter) */}
      {hud.phase === 'wave' && !dockTutorialInTray && tutorialHintBanner}

      {/* Bottom Clash-Style Hand & Mana Tray */}
      {hud.phase === 'wave' && (
        <div className="battle-bottom-tray pointer-auto">
          {dockTutorialInTray && tutorialHintBanner}
          {/* Mana Bar Row */}
          <div
            className={`mana-bar-wrap ${hud.mana >= hud.maxMana - 0.01 ? 'is-full' : ''}`}
            data-max-mana={hud.maxMana}
          >
            <div className="mana-orb" title={`Mana: ${hud.mana.toFixed(1)} / ${hud.maxMana}`}>
              <GameIcon id="mana" size={16} />
              <strong>{manaInt}</strong>
            </div>
            <div className="mana-track">
              <div
                className={`mana-fill ${hud.frenzyActive ? 'frenzy' : ''}`}
                style={{ width: `${manaPct}%` }}
              />
              <div className="mana-segments">
                {Array.from({ length: Math.max(1, Math.round(hud.maxMana)) }, (_, i) => (
                  <span key={i} className="mana-seg" />
                ))}
              </div>
              {hud.frenzyActive && (
                <div className="mana-frenzy-tag" title={hud.frenzyReason}>
                  <GameIcon id="bolt" size={12} />
                  <span className="mana-frenzy-full">{hud.frenzyReason.toUpperCase()}</span>
                  <span className="mana-frenzy-short">
                    {hud.frenzyReason.toLowerCase().includes('mana surge') ? 'SURGE' : 'FRENZY'}
                  </span>
                </div>
              )}
            </div>
            {hud.nextCard && (() => {
              const nextDef = CARD_DEFS[hud.nextCard.cardId];
              const nextAwakened = Boolean(hud.nextCard.awakened && nextDef.ascended);
              const nextMutated = mutatedCardIds.has(hud.nextCard.cardId);
              const nextDisplayName =
                nextAwakened && nextDef.ascended ? nextDef.ascended.name : nextDef.name;
              return (
                <div
                  className={`next-card-box ${nextAwakened ? 'is-awakened' : ''} ${
                    nextMutated ? 'is-mutated' : ''
                  }`}
                  title={`Next: ${nextDisplayName}`}
                >
                  <span className="next-label">NEXT</span>
                  <span className="next-card-portrait-wrap">
                    <CardPortrait
                      cardId={hud.nextCard.cardId}
                      size={30}
                      awakened={nextAwakened}
                    />
                    {nextMutated && (
                      <span className="mutation-pip is-mini" title="Alchemist Mutated" aria-label="Mutated">
                        ✦
                      </span>
                    )}
                  </span>
                </div>
              );
            })()}
          </div>

          {/* 4-Card Cycling Hand + Commander Skill */}
          <div className="hand-and-skill-row">
            <div className="card-hand-row">
              {(() => {
                const firstAffordableIdx = hud.hand.findIndex((h) => h.affordable);
                return hud.hand.map((item, idx) => {
                  const def = CARD_DEFS[item.cardId];
                  const isAwakened = Boolean(item.awakened && def.ascended);
                  const isMutated = mutatedCardIds.has(item.cardId);
                  const displayName =
                    isAwakened && def.ascended ? def.ascended.name : def.name;
                  const isSelected = hud.selectedHandIndex === idx;
                  const isDragging = hud.draggingHandIndex === idx;
                  const isTutorialFocus =
                    tutorialActive &&
                    hud.showDeployHint &&
                    hud.selectedHandIndex === null &&
                    hud.draggingHandIndex === null &&
                    idx === firstAffordableIdx;
                  const spawnCount = item.spawnCount;
                  const roleMeta = ROLE_META[def.primaryRole];
                  return (
                    <button
                      key={`${item.cardId}-${idx}`}
                      type="button"
                      className={`battle-card faction-frame-${def.faction} ${item.affordable ? 'affordable' : 'locked'} ${
                        isSelected ? 'selected' : ''
                      } ${isDragging ? 'dragging' : ''} ${
                        isTutorialFocus ? 'is-tutorial-focus' : ''
                      } ${isAwakened ? 'is-awakened' : ''} ${isMutated ? 'is-mutated' : ''}`}
                      style={{ '--card-accent': FACTION_DEFS[def.faction].accentColor } as React.CSSProperties}
                      onPointerDown={(e) => {
                        if (e.isPrimary === false || dragRef.current !== null) return;
                        if (!item.affordable) {
                          soundEngine.playDeny();
                          return;
                        }
                        e.preventDefault();
                        dragRef.current = {
                          idx,
                          pointerId: e.pointerId,
                          pointerType: e.pointerType,
                          startX: e.clientX,
                          startY: e.clientY,
                          isDragging: false,
                        };
                      }}
                    >
                      <span className="battle-card-cost" title={`Mana Cost: ${item.manaCost}`}>
                        <FactionManaBadge
                          faction={def.faction}
                          cost={item.manaCost}
                          size={hud.layoutMode === 'landscape-dock' ? 19 : 23}
                        />
                      </span>
                      {def.kind !== 'spell' && (
                        <span className="battle-card-role-icon" title={roleMeta.label}>
                          <GameIcon id={roleMeta.icon} size={14} />
                        </span>
                      )}
                      <div className="battle-card-portrait-wrap">
                        <CardPortrait
                          cardId={item.cardId}
                          size={72}
                          fluid
                          awakened={isAwakened}
                        />
                        {spawnCount > 1 && (
                          <span
                            className={
                              item.spawnBoosted
                                ? 'battle-card-badge is-count is-mutated-count'
                                : 'battle-card-badge is-count'
                            }
                            title={
                              item.spawnBoosted
                                ? `Twin Vial: ×${spawnCount} (-20% HP & DMG each)`
                                : undefined
                            }
                          >
                            ×{spawnCount}
                          </span>
                        )}
                        {isMutated && (
                          <span
                            className="mutation-pip"
                            title="Alchemist Mutated"
                            aria-label="Mutated"
                          >
                            ✦
                          </span>
                        )}
                      </div>
                      <span className="battle-card-name">
                        {isAwakened ? `✦ ${displayName}` : displayName}
                      </span>
                    </button>
                  );
                });
              })()}
            </div>

            {(() => {
              const onCooldown = hud.skill1Cd > 0;
              const chargePct =
                onCooldown && hud.skill1MaxCd > 0
                  ? Math.max(0, Math.min(100, (1 - hud.skill1Cd / hud.skill1MaxCd) * 100))
                  : 100;
              const clearHoldTimer = () => {
                if (skillHoldTimerRef.current !== null) {
                  window.clearTimeout(skillHoldTimerRef.current);
                  skillHoldTimerRef.current = null;
                }
              };
              return (
                <div className="commander-skill-wrap" ref={skillWrapRef}>
                  {hud.showSkillHint && !skillTipOpen && (
                    <div className="skill-hint-pill" role="status">
                      Tap Hero Skill (Free)!
                    </div>
                  )}
                  {skillTipOpen && (
                    <div className="skill-tooltip-popover" role="tooltip">
                      <div className="skill-tooltip-title">
                        {hud.commanderName} · {hud.skill1Name}
                      </div>
                      <div className="skill-tooltip-meta">
                        Tap (Space/Q) — Auto-aims densest enemies · 0 Mana
                      </div>
                      <div className="skill-tooltip-desc">
                        {renderHighlightedDecreeDesc(hud.skill1Desc)}
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    className={`btn commander-skill-btn ${onCooldown ? 'on-cooldown' : 'btn-primary is-ready'} ${
                      tutorialActive && hud.showSkillHint ? 'is-tutorial-focus' : ''
                    }`}
                    aria-disabled={onCooldown}
                    aria-label={`${hud.commanderName}: ${hud.skill1Name} — Auto-aims, 0 Mana`}
                    style={
                      {
                        '--charge-pct': `${chargePct.toFixed(1)}%`,
                      } as React.CSSProperties
                    }
                    onPointerEnter={(e) => {
                      if (e.pointerType !== 'touch') setSkillHoverOpen(true);
                    }}
                    onPointerLeave={(e) => {
                      clearHoldTimer();
                      if (e.pointerType !== 'touch') setSkillHoverOpen(false);
                    }}
                    onFocus={(e) => {
                      if (e.currentTarget.matches(':focus-visible')) {
                        setSkillHoverOpen(true);
                      }
                    }}
                    onBlur={() => setSkillHoverOpen(false)}
                    onPointerDown={(e) => {
                      if (e.isPrimary === false) return;
                      clearHoldTimer();
                      suppressNextSkillClickRef.current = false;
                      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
                        skillHoldRef.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
                        skillHoldTimerRef.current = window.setTimeout(() => {
                          suppressNextSkillClickRef.current = true;
                          setSkillTouchTipOpen(true);
                          skillHoldTimerRef.current = null;
                        }, 450);
                      } else {
                        skillHoldRef.current = null;
                      }
                    }}
                    onPointerMove={(e) => {
                      const hold = skillHoldRef.current;
                      if (!hold || e.pointerId !== hold.pointerId) return;
                      if (Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 12) {
                        clearHoldTimer();
                        skillHoldRef.current = null;
                      }
                    }}
                    onPointerUp={(e) => {
                      if (!skillHoldRef.current || e.pointerId === skillHoldRef.current.pointerId) {
                        clearHoldTimer();
                        skillHoldRef.current = null;
                      }
                    }}
                    onPointerCancel={(e) => {
                      if (!skillHoldRef.current || e.pointerId === skillHoldRef.current.pointerId) {
                        clearHoldTimer();
                        skillHoldRef.current = null;
                      }
                    }}
                    onClick={() => {
                      if (suppressNextSkillClickRef.current) {
                        suppressNextSkillClickRef.current = false;
                        return;
                      }
                      setSkillTouchTipOpen(false);
                      setSkillHoverOpen(false);
                      if (!onCooldown) onSkill1();
                    }}
                  >
                    <div className="skill-charge-bg" aria-hidden="true">
                      <div className="skill-charge-fill" />
                    </div>
                    <span className="skill-free-pill">FREE · AUTO</span>
                    <div className="skill-portrait-box">
                      <CommanderPortrait commanderId={hud.commanderId} size={30} />
                      {onCooldown && (
                        <div className="skill-cd-sweep">
                          <span className="skill-cd">{hud.skill1Cd.toFixed(1)}s</span>
                        </div>
                      )}
                    </div>
                    <span className="skill-short-label">{hud.skill1ShortLabel}</span>
                  </button>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Between-Wave Decree Draft + Optional Boss War Chest Modal */}
      {hud.phase === 'perk_draft' && hud.perkChoices.length > 0 && (
        <div className="modal-backdrop">
          <div className="modal-card perk-modal-card">
            <div className="modal-scroll-body">
              <div className="perk-modal-header">
                <div className="wave-clear-title-row">
                  <h2 className="title-serif" style={{ fontSize: 22 }}>
                    {hud.isHeadstartDraft
                      ? `Wave ${hud.waveNumber} Headstart!`
                      : `Wave ${hud.waveNumber} Cleared!`}
                  </h2>
                  {hud.lastWaveHarvest?.gateBreaker && !hud.isHeadstartDraft && (
                    <span className="harvest-chip gold">
                      <GameIcon id="gate" size={15} /> Gate Breaker!
                    </span>
                  )}
                </div>
                {hud.isHeadstartDraft && (() => {
                  const baseline = getCheckpointBaselineSummary(hud.waveNumber);
                  return (
                    <>
                      <div className="muted-text">
                        Checkpoint perks applied! Pick a bonus decree to begin:
                      </div>
                      {baseline && (
                        <div className="checkpoint-shortcut-note">
                          Starting Baseline: <strong>{baseline.label}</strong>
                        </div>
                      )}
                    </>
                  );
                })()}
                {hud.lastWaveHarvest &&
                  !hud.isHeadstartDraft &&
                  (['coins', 'wood', 'stone', 'gems'] as ResourceKey[]).some(
                    (k) => hud.lastWaveHarvest!.resources[k] > 0
                  ) && (
                    <div className="wave-harvest-strip">
                      <span className="wave-rewards-label">
                        Wave {hud.waveNumber} Rewards:
                      </span>
                      {(['coins', 'wood', 'stone', 'gems'] as ResourceKey[])
                        .filter((k) => hud.lastWaveHarvest!.resources[k] > 0)
                        .map((k) => (
                          <span key={k} className="harvest-chip">
                            <GameIcon id={RESOURCE_META[k].icon} size={15} />+{hud.lastWaveHarvest!.resources[k]}
                          </span>
                        ))}
                    </div>
                  )}
                {hud.keepLevel < 5 && (() => {
                  const currentRarity: PerkRarity = PERK_RARITY_ORDER.includes(hud.maxDecreeRarity)
                    ? hud.maxDecreeRarity
                    : getMaxDecreeRarityForKeepLevel(hud.keepLevel);
                  const nextRarity = getMaxDecreeRarityForKeepLevel(hud.keepLevel + 1);
                  const currentLabel =
                    currentRarity.charAt(0).toUpperCase() + currentRarity.slice(1);
                  const nextLabel = nextRarity.charAt(0).toUpperCase() + nextRarity.slice(1);
                  return (
                    <div className="decree-rarity-cap-notice">
                      Max Decree Rarity: {currentLabel} · Upgrade Royal Keep to unlock {nextLabel}
                    </div>
                  );
                })()}
              </div>

              {hud.bossChest && (() => {
                const foundRelic = hud.bossChest.relicFoundId
                  ? getRelicDefById(hud.bossChest.relicFoundId)
                  : undefined;
                return (
                  <div className="boss-chest-banner">
                    <div className="boss-chest-top-row">
                      <div className="boss-chest-title">
                        <GameIcon id="chest" size={16} />
                        <span>Wave {hud.bossChest.waveNumber} War Chest</span>
                      </div>
                      <span className="boss-chest-claimed-badge">✓ AUTO-CLAIMED</span>
                    </div>
                    <div className="wave-harvest-strip boss-chest-chips">
                      {(['coins', 'wood', 'stone', 'gems'] as ResourceKey[])
                        .filter((k) => hud.bossChest!.resources[k] > 0)
                        .map((k) => (
                          <span key={k} className="harvest-chip gold">
                            <GameIcon id={RESOURCE_META[k].icon} size={13} />+{hud.bossChest!.resources[k]}
                          </span>
                        ))}
                      {foundRelic && (
                        <span
                          className={`harvest-chip gold relic-discovered-chip rarity-${foundRelic.rarity}`}
                        >
                          <GameIcon id={foundRelic.icon} size={14} />
                          <span>RELIC DISCOVERED! {foundRelic.name}</span>
                        </span>
                      )}
                    </div>
                    <div className="boss-chest-sub">
                      {hud.bossChest.checkpointNewlyUnlocked
                        ? `Wave ${hud.bossChest.waveNumber} checkpoint unlocked · Wave loot auto-banked to Royal Treasury.`
                        : 'Wave loot auto-banked to Royal Treasury · Push onward or Cash Out.'}
                    </div>
                  </div>
                );
              })()}

              {tutorialActive && !hud.isHeadstartDraft && (
                <div className="tutorial-decree-tip" role="status">
                  <span className="tutorial-step-badge">4/4 · DECREES</span>
                  <span className="tutorial-hint-text">
                    Pick 1 permanent upgrade for this run. Reach Wave 20 to unlock new Worlds &amp; Factions!
                  </span>
                  <button
                    type="button"
                    className="tutorial-skip-btn"
                    onClick={() => {
                      soundEngine.playUiTap('modal_close');
                      onCompleteTutorial?.();
                    }}
                  >
                    Skip
                  </button>
                </div>
              )}

              <div className="decree-section-divider" role="heading" aria-level={3}>
                <span>CHOOSE 1 ROYAL DECREE</span>
              </div>

              <div className="perk-grid">
                {hud.perkChoices.map((choice) => {
                  const {
                    perk,
                    rolledRarity,
                    currentLevel,
                    nextLevel,
                    levelDesc,
                  } = choice;
                  const ascChoice = choice as PerkChoiceWithImpact & {
                    isAscended?: boolean;
                    isNewDiscovery?: boolean;
                    ascendedComboLabel?: string;
                  };
                  const ascPerk = perk as Partial<AscendedPerkDef>;
                  const isAscended = Boolean(ascChoice.isAscended ?? ascPerk.isAscended);
                  const isNewDiscovery = Boolean(ascChoice.isNewDiscovery);
                  const ascendedComboLabel = ascChoice.ascendedComboLabel ?? ascPerk.comboLabel;
                  const isSelected = selectedPerkId === perk.id;
                  const isGrant = Boolean(perk.isRepeatableFallback);
                  const threshold = perk.activationThreshold;
                  const unlocksNow =
                    threshold !== undefined && currentLevel < threshold && nextLevel >= threshold;
                  const inlineTag = isGrant
                    ? 'Instant'
                    : unlocksNow
                    ? 'Unlocks!'
                    : threshold !== undefined
                    ? `Locked · ${nextLevel}/${threshold}`
                    : currentLevel === 0
                    ? 'New'
                    : `+${Math.max(1, nextLevel - currentLevel)}`;
                  const tagClass = isGrant
                    ? 'is-instant'
                    : unlocksNow
                    ? 'is-unlock'
                    : threshold !== undefined
                    ? 'is-threshold-locked'
                    : currentLevel === 0
                    ? 'is-new'
                    : 'is-upgrade';
                  const impact = getAffectedDeckCardsForPerk(
                    perk.id,
                    effectiveDeck,
                    hud.commanderId
                  );
                  const affectedLabel = impact.isGlobal
                    ? 'Keep / Global'
                    : impact.matchedCardIds.length === 0 && impact.commanderMatched
                    ? 'Commander Skill'
                    : impact.matchedCardIds.length > 0 && impact.commanderMatched
                    ? `Affects ${impact.matchedCardIds.length}/${impact.totalDeckSize} + Skill`
                    : `Affects ${impact.matchedCardIds.length}/${impact.totalDeckSize} cards`;
                  const isBreakdownVisible =
                    openAffectedPerkId === perk.id || hoverAffectedPerkId === perk.id;
                  const affectedPillBtn = (
                    <button
                      type="button"
                      className={`perk-affected-pill ${impact.isGlobal ? 'is-global' : ''} ${
                        openAffectedPerkId === perk.id ? 'is-open' : ''
                      }`}
                      aria-expanded={isBreakdownVisible}
                      onPointerEnter={(e) => {
                        if (e.pointerType !== 'touch') setHoverAffectedPerkId(perk.id);
                      }}
                      onPointerLeave={(e) => {
                        if (e.pointerType !== 'touch') {
                          setHoverAffectedPerkId((cur) => (cur === perk.id ? null : cur));
                        }
                      }}
                      onFocus={() => setHoverAffectedPerkId(perk.id)}
                      onBlur={() =>
                        setHoverAffectedPerkId((cur) => (cur === perk.id ? null : cur))
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        soundEngine.playUiTap('tab');
                        setHoverAffectedPerkId(null);
                        setOpenAffectedPerkId((cur) => (cur === perk.id ? null : perk.id));
                      }}
                      onDoubleClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      {affectedLabel}
                    </button>
                  );
                  return (
                    <div
                      key={perk.id}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      className={`perk-card perk-rarity-${rolledRarity} ${
                        isSelected ? 'perk-selected' : ''
                      } ${isAscended ? 'is-ascended' : ''} ${
                        isNewDiscovery ? 'is-new-discovery' : ''
                      }`}
                      onClick={() => {
                        soundEngine.playUiTap('tab');
                        setSelectedPerkId(perk.id);
                      }}
                      onDoubleClick={() => onPickPerk(perk.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          soundEngine.playUiTap('tab');
                          setSelectedPerkId(perk.id);
                        }
                      }}
                    >
                      {isAscended && <span className="ascended-sheen-layer" aria-hidden="true" />}
                      <span className="perk-watermark" aria-hidden="true">
                        <GameIcon id={perk.icon} size={82} />
                      </span>
                      <div className="perk-title-row">
                        <span className="perk-title">{perk.name}</span>
                        {isAscended && (
                          <span
                            className={`perk-ascended-badge ${
                              isNewDiscovery ? 'is-new' : ''
                            }`}
                          >
                            {isNewDiscovery ? '✦ NEW DISCOVERY!' : '✦ ASCENDED'}
                          </span>
                        )}
                        {isAscended && ascendedComboLabel && (
                          <span className="perk-combo-chip">
                            {renderHighlightedDecreeDesc(ascendedComboLabel)}
                          </span>
                        )}
                        {!isAscended && (
                          <span className={`perk-inline-tag ${tagClass}`}>{inlineTag}</span>
                        )}
                      </div>
                      <div className="perk-desc-panel" style={{ flexDirection: 'column', gap: 6 }}>
                        <div className="perk-desc">{renderHighlightedDecreeDesc(levelDesc)}</div>
                        {threshold !== undefined && (
                          <div
                            className={`boon-threshold-note ${
                              unlocksNow ? 'is-unlocking' : 'is-locked'
                            }`}
                          >
                            {unlocksNow
                              ? `Reaches ${threshold}/${threshold} — Forward Deployment Activates!`
                              : `Charge ${currentLevel} → ${nextLevel}/${threshold} (No effect until ${threshold}/${threshold})`}
                          </div>
                        )}
                      </div>
                      {isGrant ? (
                        <div className="boon-grant-footer">
                          <span className="boon-grant-chip">Instant Grant</span>
                          {affectedPillBtn}
                        </div>
                      ) : (
                        <BoonLevelBar
                          current={currentLevel}
                          next={nextLevel}
                          max={perk.maxLevel}
                          threshold={threshold}
                          footerRight={affectedPillBtn}
                          showGainChip={false}
                        />
                      )}
                      {isBreakdownVisible && (
                        <div
                          className="perk-affected-popover"
                          role="tooltip"
                          onClick={(e) => e.stopPropagation()}
                          onDoubleClick={(e) => e.stopPropagation()}
                        >
                          {impact.isGlobal ? (
                            <span className="perk-affected-empty">
                              Applies globally to Keep, Mana, or Wave Economy.
                            </span>
                          ) : impact.matchedCardIds.length === 0 && !impact.commanderMatched ? (
                            <span className="perk-affected-empty">
                              No cards in current deck match this decree.
                            </span>
                          ) : (
                            <div className="perk-affected-chips">
                              {impact.matchedCardIds.map((cid) => (
                                <span key={cid} className="perk-affected-card-chip">
                                  {CARD_DEFS[cid]?.name ?? cid}
                                </span>
                              ))}
                              {impact.commanderMatched && (
                                <span className="perk-affected-card-chip is-commander">
                                  {COMMANDER_DEFS[hud.commanderId]?.name ?? hud.commanderName} Skill
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="modal-footer perk-confirm-footer">
              {hud.bossChest ? (
                <button type="button" className="btn btn-primary" onClick={onCashOut}>
                  <GameIcon id="keep" size={16} /> Cash Out
                </button>
              ) : (
                <div className="muted-text" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {selectedPerkChoice
                    ? 'Tap "Claim & Fight" to confirm'
                    : 'Tap a Decree card above to select'}
                </div>
              )}
              <button
                type="button"
                className="btn btn-green"
                disabled={!selectedPerkChoice}
                onClick={() => {
                  if (selectedPerkChoice) onPickPerk(selectedPerkChoice.perk.id);
                }}
              >
                {selectedPerkChoice ? 'Claim & Fight' : 'Pick a Decree'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Royal Alchemist Lab Modal — 3-Step Blind Commitment Flow (W10, W20, ...) */}
      {hud.phase === 'lab_draft' && hud.labOffer && (() => {
        const offer = hud.labOffer;
        const step = offer.step ?? 'pick_card';
        const deckCards =
          effectiveDeck.length > 0
            ? effectiveDeck
            : (Object.keys(offer.buffsByCard) as CardId[]);
        const selectedCardId = offer.selectedCardId ?? null;
        const selectedDef = selectedCardId ? CARD_DEFS[selectedCardId] : null;
        const buffs = selectedCardId ? offer.buffsByCard[selectedCardId] ?? [] : [];
        const rawDrawbacks = selectedCardId ? offer.drawbacksByCard[selectedCardId] ?? [] : [];
        const filteredDrawbacks =
          selectedCardId && offer.selectedBuffId
            ? getFilteredDrawbacksForBuff(selectedCardId, offer.selectedBuffId, rawDrawbacks)
            : rawDrawbacks;
        const selectedBuff = offer.selectedBuffId
          ? getAlchemistModifierById(offer.selectedBuffId)
          : undefined;
        const selectedDrawback = offer.selectedDrawbackId
          ? getAlchemistModifierById(offer.selectedDrawbackId)
          : undefined;
        const existingMut = selectedCardId
          ? (hud.cardMutations ?? []).find((m) => m.cardId === selectedCardId)
          : undefined;
        const canConfirm = Boolean(
          selectedCardId && offer.selectedBuffId && offer.selectedDrawbackId
        );

        return (
          <div className="modal-backdrop">
            <div className="modal-card lab-modal-card" role="dialog" aria-modal="true" aria-label="Royal Alchemist Lab">
              <div className="modal-header lab-modal-header" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
                <div>
                  <h2 className="title-serif" style={{ margin: 0, color: '#fde047' }}>
                    Royal Alchemist Lab
                  </h2>
                  <div className="muted-text" style={{ fontSize: 12 }}>
                    {step === 'pick_card'
                      ? `Wave ${hud.waveNumber} Cleared — Pick a card to mutate (or Skip). Rolls stay hidden until locked in.`
                      : step === 'pick_buff'
                      ? 'Card locked in — choose 1 Buff before revealing Drawbacks.'
                      : 'Choose 1 Drawback to finish mutating your card.'}
                  </div>
                </div>
                <div className="lab-stepper" aria-label="Lab step progress">
                  <span
                    className={`lab-step-pill ${
                      step === 'pick_card' ? 'is-active' : 'is-done'
                    }`}
                  >
                    1. Card
                  </span>
                  <span
                    className={`lab-step-pill ${
                      step === 'pick_buff'
                        ? 'is-active'
                        : step === 'pick_drawback'
                        ? 'is-done'
                        : ''
                    }`}
                  >
                    2. Buff
                  </span>
                  <span
                    className={`lab-step-pill ${
                      step === 'pick_drawback' ? 'is-active' : ''
                    }`}
                  >
                    3. Drawback
                  </span>
                </div>
              </div>

              <div className="modal-scroll-body lab-modal-body">
                {step === 'pick_card' && (
                  <>
                    <div className="lab-card-strip" role="listbox" aria-label="Select card to mutate">
                      {deckCards.map((cid) => {
                        const def = CARD_DEFS[cid];
                        if (!def) return null;
                        const isSel = selectedCardId === cid;
                        const isMut = mutatedCardIds.has(cid);
                        return (
                          <button
                            key={cid}
                            type="button"
                            role="option"
                            aria-selected={isSel}
                            className={`lab-card-btn faction-frame-${def.faction} ${
                              isSel ? 'is-selected' : ''
                            } ${isMut ? 'is-mutated' : ''}`}
                            onClick={() => {
                              soundEngine.playUiTap('tab');
                              onSelectLabCard?.(cid);
                            }}
                          >
                            <div className="lab-card-portrait-box">
                              <CardPortrait cardId={cid} size={42} />
                              {isMut && (
                                <span className="mutation-pip is-mini" title="Already Mutated">
                                  ✦
                                </span>
                              )}
                            </div>
                            <span className="lab-card-name">{def.name}</span>
                            {isMut && <span className="lab-remutate-tag">Re-mutate</span>}
                          </button>
                        );
                      })}
                    </div>

                    {selectedDef ? (
                      <div className="lab-selected-banner">
                        <strong>
                          {selectedDef.name} ({ROLE_META[selectedDef.primaryRole].label})
                        </strong>
                        {existingMut ? (
                          <span className="lab-existing-note">
                            Replaces existing mutation (
                            {getAlchemistModifierById(existingMut.buffId)?.name ?? existingMut.buffId})
                          </span>
                        ) : (
                          <span className="muted-text" style={{ fontSize: 11 }}>
                            Locking in commits to 1 Buff &amp; 1 Drawback
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="lab-selected-banner">
                        <span className="muted-text">
                          Select a deck card above to commit, or Skip this Lab visit.
                        </span>
                      </div>
                    )}
                  </>
                )}

                {step === 'pick_buff' && selectedCardId && selectedDef && (
                  <div className="lab-single-col">
                    <div className="lab-locked-summary">
                      <CardPortrait cardId={selectedCardId} size={42} />
                      <div className="lab-locked-card-meta">
                        <strong>{selectedDef.name}</strong>
                        <span>{ROLE_META[selectedDef.primaryRole].label} · Locked In</span>
                      </div>
                    </div>
                    <div className="lab-mod-col-title is-buff">Choose 1 Buff</div>
                    <div className="lab-single-grid">
                      {buffs.map((b) => {
                        const active = offer.selectedBuffId === b.id;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            aria-pressed={active}
                            className={`lab-mod-btn is-buff ${active ? 'is-selected' : ''}`}
                            onClick={() => {
                              soundEngine.playUiTap('tab');
                              onSelectLabBuff?.(b.id);
                            }}
                          >
                            <GameIcon id={b.icon} size={20} />
                            <div className="lab-mod-copy">
                              <strong>{b.name}</strong>
                              <span>{b.shortDesc}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {step === 'pick_drawback' && selectedCardId && selectedDef && (
                  <div className="lab-single-col">
                    <div className="lab-locked-summary">
                      <CardPortrait cardId={selectedCardId} size={42} />
                      <div className="lab-locked-card-meta">
                        <strong>{selectedDef.name}</strong>
                        <span>{ROLE_META[selectedDef.primaryRole].label} · Final Step</span>
                      </div>
                      {selectedBuff && (
                        <span className="lab-chosen-buff-chip">
                          <GameIcon id={selectedBuff.icon} size={14} />
                          <span>{selectedBuff.name}</span>
                        </span>
                      )}
                    </div>
                    <div className="lab-mod-col-title is-drawback">Choose 1 Drawback</div>
                    <div className="lab-single-grid">
                      {filteredDrawbacks.map((d) => {
                        const active = offer.selectedDrawbackId === d.id;
                        return (
                          <button
                            key={d.id}
                            type="button"
                            aria-pressed={active}
                            className={`lab-mod-btn is-drawback ${active ? 'is-selected' : ''}`}
                            onClick={() => {
                              soundEngine.playUiTap('tab');
                              onSelectLabDrawback?.(d.id);
                            }}
                          >
                            <GameIcon id={d.icon} size={20} />
                            <div className="lab-mod-copy">
                              <strong>{d.name}</strong>
                              <span>{d.shortDesc}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="modal-footer perk-confirm-footer">
                {step === 'pick_card' ? (
                  <>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        soundEngine.playUiTap('modal_close');
                        onSkipLab?.();
                      }}
                    >
                      Skip
                    </button>
                    <div className="lab-footer-preview">
                      {selectedDef ? (
                        <span>
                          Selected: <strong>{selectedDef.name}</strong>
                        </span>
                      ) : (
                        <span className="muted-text">Pick a card or Skip</span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={!selectedCardId}
                      onClick={() => onAdvanceLabStep?.()}
                    >
                      Lock In Card →
                    </button>
                  </>
                ) : step === 'pick_buff' ? (
                  <>
                    <div className="lab-footer-preview" style={{ textAlign: 'left' }}>
                      {selectedBuff ? (
                        <span>
                          Buff: <strong style={{ color: '#86efac' }}>{selectedBuff.name}</strong>
                        </span>
                      ) : (
                        <span className="muted-text">Select 1 Buff to continue</span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={!selectedBuff}
                      onClick={() => onAdvanceLabStep?.()}
                    >
                      Continue to Drawback →
                    </button>
                  </>
                ) : (
                  <>
                    <div className="lab-footer-preview" style={{ textAlign: 'left' }}>
                      {selectedBuff && selectedDrawback ? (
                        <span>
                          <strong>{selectedBuff.name}</strong> +{' '}
                          <span style={{ color: '#fca5a5' }}>{selectedDrawback.name}</span>
                        </span>
                      ) : (
                        <span className="muted-text">Select 1 Drawback to finish</span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-green"
                      disabled={!canConfirm}
                      onClick={() => {
                        if (selectedCardId && offer.selectedBuffId && offer.selectedDrawbackId) {
                          onConfirmLabMutation?.(
                            selectedCardId,
                            offer.selectedBuffId,
                            offer.selectedDrawbackId
                          );
                        }
                      }}
                    >
                      Apply Mutation
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Stacking Run Curses / Royal Trials Modal (W15, W30, W45, W60, W75, W90) */}
      {hud.phase === 'curse_draft' && hud.curseChoices.length > 0 && (
        <div className="modal-backdrop">
          <div className="modal-card curse-modal-card" role="dialog" aria-modal="true" aria-label="Royal Trials">
            <div className="modal-header curse-modal-header">
              <div>
                <h2 className="title-serif" style={{ margin: 0, color: '#fbbf24' }}>
                  Royal Trials · Optional Curse
                </h2>
                <div className="muted-text" style={{ fontSize: 12 }}>
                  Wave {hud.waveNumber} Cleared — Accept a Curse for lasting run rewards
                </div>
              </div>
              <span className="curse-count-pill">
                Active Curses: {hud.activeCurses.length}/6
              </span>
            </div>

            <div className="modal-scroll-body curse-modal-body">
              <div className="curse-upside-banner">
                <GameIcon id="chest" size={16} />
                <span>
                  Each Curse grants <strong>+10% Run Loot</strong> (Coins, Wood, Stone, Gems) &amp;{' '}
                  <strong>+2% Relic Discovery</strong> (Current:{' '}
                  <strong>+{hud.curseLootBonusPct}% Loot</strong> ·{' '}
                  <strong>+{hud.curseRelicBonusPct}% Relic</strong>).{' '}
                  {(() => {
                    const nextPlan = getHexFiendSpawnPlan(hud.activeCurses.length + 1);
                    return (
                      <span style={{ color: '#e9d5ff' }}>
                        Hex Fiend ambush: <strong>{Math.round(nextPlan.firstChance * 100)}%</strong>
                        {nextPlan.secondChance > 0
                          ? ` (+${Math.round(nextPlan.secondChance * 100)}% 2nd)`
                          : ''}
                        /wave.
                      </span>
                    );
                  })()}
                </span>
              </div>

              <div className="curse-grid">
                {hud.curseChoices.map((curse) => {
                  const isSelected = selectedCurseId === curse.id;
                  return (
                    <button
                      key={curse.id}
                      type="button"
                      aria-pressed={isSelected}
                      className={`curse-card ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => {
                        soundEngine.playUiTap('tab');
                        setSelectedCurseId(curse.id);
                      }}
                      onDoubleClick={() => onPickCurse?.(curse.id)}
                    >
                      <div className="curse-card-head">
                        <span className="curse-icon-badge">
                          <GameIcon id={curse.icon} size={20} />
                        </span>
                        <strong className="curse-card-title">{curse.name}</strong>
                      </div>
                      <div className="curse-card-desc">{curse.shortDesc}</div>
                      <div className="curse-card-upside">+10% Loot · +2% Relic</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="modal-footer perk-confirm-footer">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  soundEngine.playUiTap('modal_close');
                  onSkipCurse?.();
                }}
              >
                Skip
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!selectedCurseId}
                onClick={() => {
                  if (selectedCurseId) onPickCurse?.(selectedCurseId);
                }}
              >
                {selectedCurseId ? 'Accept Curse' : 'Pick or Skip'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Run Complete Summary Modal */}
      {finalResult && (hud.phase === 'victory' || hud.phase === 'defeat') && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 460, textAlign: 'center' }}>
            <div className="modal-scroll-body">
              <h2 className="title-serif" style={{ fontSize: 26, marginBottom: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                {finalResult.victory ? (
                  <>
                    <GameIcon id="crown" size={26} /> Wave 100 Conquered!
                  </>
                ) : finalResult.cashedOut ? (
                  <>
                    <GameIcon id="keep" size={26} /> Loot Banked!
                  </>
                ) : (
                  <>
                    <GameIcon id="shield" size={26} /> Royal Keep Fallen
                  </>
                )}
              </h2>
              <p className="muted-text" style={{ marginTop: 0 }}>
                {finalResult.cashedOut
                  ? `Extracted safely after clearing ${finalResult.wavesCleared} wave(s) on ${hud.expeditionName}.`
                  : `Cleared ${finalResult.wavesCleared} wave(s) · Best Wave: ${finalResult.bestWaveReached} (${'★'.repeat(finalResult.starsEarned)}${'☆'.repeat(3 - finalResult.starsEarned)})`}
              </p>

              {finalResult.checkpointsUnlocked.length > 0 && (
                <div className="surplus-bonus-note" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, justifyContent: 'center' }}>
                  <GameIcon id="unlock" size={16} />
                  <span>
                    Unlocked Checkpoint{finalResult.checkpointsUnlocked.length > 1 ? 's' : ''}:{' '}
                    <strong>
                      {finalResult.checkpointsUnlocked.map((w) => `Wave ${w}`).join(', ')}
                    </strong>
                  </span>
                </div>
              )}

              {finalResult.relicsFound && finalResult.relicsFound.length > 0 && (
                <div
                  className="cost-row relic-discovered-row"
                  style={{ justifyContent: 'center', margin: '10px 0 4px', flexWrap: 'wrap', gap: 6 }}
                >
                  {finalResult.relicsFound.map((relicId) => {
                    const relic = getRelicDefById(relicId);
                    if (!relic) return null;
                    return (
                      <span
                        key={relicId}
                        className={`harvest-chip gold relic-discovered-chip rarity-${relic.rarity}`}
                      >
                        <GameIcon id={relic.icon} size={15} />
                        <span>RELIC DISCOVERED! {relic.name}</span>
                      </span>
                    );
                  })}
                </div>
              )}

              <div className="cost-row" style={{ justifyContent: 'center', margin: '14px 0' }}>
                {(['coins', 'wood', 'stone', 'gems'] as ResourceKey[]).map((k) => (
                  <span key={k} className="hud-pill">
                    <GameIcon id={RESOURCE_META[k].icon} size={18} /> +{finalResult.harvested[k]}
                  </span>
                ))}
              </div>

              <div className="muted-text" style={{ marginBottom: 4 }}>
                Run Score: <strong style={{ color: 'var(--gold)' }}>{finalResult.runScore}</strong> ·
                Enemies Defeated: <strong>{finalResult.enemiesKilled}</strong>
              </div>

              {smartNextStep && (
                <div className="smart-next-step-card">
                  <div className="smart-next-step-badge">Smart Next Step</div>
                  <div className="smart-next-step-row">
                    <GameIcon id={smartNextStep.icon} size={22} />
                    <div className="smart-next-step-copy">
                      <strong>{smartNextStep.title}</strong>
                      <span>{smartNextStep.subtitle}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button
                className="btn btn-primary"
                style={{ width: '100%', padding: '12px 16px' }}
                onClick={onReturnToCastle}
              >
                Back to Castle
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
