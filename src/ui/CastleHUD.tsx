import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import {
  CARD_DEFS,
  CASTLE_BUILDINGS,
  COMMANDER_DEFS,
  computeDeckSynergies,
  EXPEDITIONS,
  FACTION_DEFS,
  formatCompactNumber,
  getCardStatsAtLevel,
  getCastleBuildingSpriteKey,
  getCheckpointBaselineSummary,
  isBuildingUnlocked,
  isWorldUnlocked,
  RESOURCE_META,
  ROYAL_BLESSINGS,
  ROYAL_KITS,
  WORLD_ORDER,
} from '../game/data';
import { drawMonarchWithWeapon } from '../game/monarchRenderer';
import {
  ALL_CARD_IDS,
  ALL_COMMANDER_IDS,
  ALL_FACTION_IDS,
  CardId,
  CastleBuildingId,
  CommanderId,
  computeKingdomScore,
  ExpeditionId,
  FactionId,
  getRequiredDeckSize,
  MAX_DECK_SIZE,
  MonarchGender,
  ResourceKey,
  Resources,
  RoyalKitId,
  SaveDataV1,
  SavedRunCheckpoint,
} from '../game/saveSchema';
import { spriteRegistry } from '../game/sprites';
import { renderHighlightedDecreeDesc } from './decreeKeywords';
import { CardPortrait, CommanderPortrait } from './ExpeditionHUD';
import { GameIcon } from './GameIcon';

const MONARCH_BOOT_SPARKLE_SPECS = [
  { angle: -Math.PI * 0.92, dist: 24, size: 2.6, color: '#ffd54f' },
  { angle: -Math.PI * 0.78, dist: 31, size: 2.1, color: '#fff3b0' },
  { angle: -Math.PI * 0.64, dist: 22, size: 2.4, color: '#ffd54f' },
  { angle: -Math.PI * 0.5, dist: 27, size: 2.8, color: '#fff3b0' },
  { angle: -Math.PI * 0.36, dist: 23, size: 2.2, color: '#ffd54f' },
  { angle: -Math.PI * 0.22, dist: 30, size: 2.5, color: '#fff3b0' },
  { angle: -Math.PI * 0.08, dist: 25, size: 2.1, color: '#ffd54f' },
  { angle: Math.PI * 0.06, dist: 19, size: 1.9, color: '#fff3b0' },
  { angle: Math.PI * 0.94, dist: 19, size: 1.9, color: '#ffd54f' },
];

const KIT_SWAP_MOTE_SPECS = [
  { angle: -Math.PI * 0.85, dist: 42, size: 2.6, color: '#ffd54f' },
  { angle: -Math.PI * 0.62, dist: 46, size: 2.2, color: '#fff3b0' },
  { angle: -Math.PI * 0.38, dist: 45, size: 2.7, color: '#ffd54f' },
  { angle: -Math.PI * 0.14, dist: 40, size: 2.1, color: '#fff3b0' },
  { angle: Math.PI * 0.12, dist: 38, size: 2.3, color: '#ffd54f' },
  { angle: Math.PI * 0.42, dist: 34, size: 2.0, color: '#fff3b0' },
  { angle: Math.PI * 0.72, dist: 36, size: 2.4, color: '#ffd54f' },
  { angle: Math.PI * 0.96, dist: 39, size: 2.2, color: '#fff3b0' },
];

const MonarchArmoryPreview: React.FC<{ gender: MonarchGender; kitId: RoyalKitId }> = ({
  gender,
  kitId,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevGenderRef = useRef<MonarchGender>(gender);
  const prevKitRef = useRef<RoyalKitId>(kitId);
  const genderSwapTimerRef = useRef(0);
  const kitSwapTimerRef = useRef(0);

  useEffect(() => {
    const genderChanged = prevGenderRef.current !== gender;
    const kitChanged = prevKitRef.current !== kitId;
    prevGenderRef.current = gender;
    prevKitRef.current = kitId;

    if (genderChanged) {
      genderSwapTimerRef.current = 0.28;
      kitSwapTimerRef.current = 0;
    } else if (kitChanged) {
      kitSwapTimerRef.current = 0.32;
    }
  }, [gender, kitId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;
      if (genderSwapTimerRef.current > 0) {
        genderSwapTimerRef.current = Math.max(0, genderSwapTimerRef.current - dt);
      }
      if (kitSwapTimerRef.current > 0) {
        kitSwapTimerRef.current = Math.max(0, kitSwapTimerRef.current - dt);
      }

      const w = canvas.width;
      const h = canvas.height;
      const anchorX = w * 0.45;
      const footY = h * 0.87;
      ctx.clearRect(0, 0, w, h);

      const bgGrad = ctx.createRadialGradient(w / 2, h * 0.65, 8, w / 2, h * 0.55, w * 0.55);
      bgGrad.addColorStop(0, 'rgba(255, 213, 79, 0.22)');
      bgGrad.addColorStop(1, 'rgba(22, 18, 22, 0)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      let dropOffsetY = 0;
      let squashX = 1;
      let squashY = 1;
      let shimmerProgress = 0;

      const gTimer = genderSwapTimerRef.current;
      const kTimer = kitSwapTimerRef.current;

      if (gTimer > 0) {
        const p = 1 - gTimer / 0.28;
        if (p < 0.52) {
          const t = p / 0.52;
          dropOffsetY = -36 * (1 - t * t);
          const stretch = 0.08 * t;
          squashX = 1 - stretch * 0.6;
          squashY = 1 + stretch;
        } else {
          const u = (p - 0.52) / 0.48;
          dropOffsetY = -Math.abs(Math.sin(u * Math.PI)) * (1 - u) * 4;
          const sq = Math.sin(u * Math.PI * 1.5) * (1 - u) * 0.18;
          squashX = 1 + sq;
          squashY = 1 - sq * 0.9;
        }
      } else if (kTimer > 0) {
        const p = 1 - kTimer / 0.32;
        const pop = Math.sin(p * Math.PI) * 0.1;
        squashX = 1 + pop;
        squashY = 1 + pop;
        shimmerProgress = p;
      }

      drawMonarchWithWeapon(ctx, {
        gender,
        kitId,
        x: anchorX,
        footY,
        drawSize: 84,
        facingLeft: false,
        anim: { phase: 0, isMoving: false },
        elapsed,
        attackProgress: 0,
        shadowScale: 1.35,
        dropOffsetY,
        squashX,
        squashY,
        shimmerProgress,
      });

      if (gTimer > 0) {
        const p = 1 - gTimer / 0.28;
        if (p >= 0.42) {
          const sp = Math.min(1, (p - 0.42) / 0.58);
          const alpha = Math.max(0, 1 - sp);
          ctx.save();
          for (const mote of MONARCH_BOOT_SPARKLE_SPECS) {
            const dist = mote.dist * (0.25 + sp * 0.85);
            const sx = anchorX + Math.cos(mote.angle) * dist;
            const sy = footY - 2 + Math.sin(mote.angle) * dist * 0.62 - sp * 6;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = mote.color;
            ctx.beginPath();
            ctx.arc(sx, sy, mote.size * (1 - sp * 0.35), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      } else if (kTimer > 0) {
        const p = 1 - kTimer / 0.32;
        const alpha = Math.sin(p * Math.PI);
        if (alpha > 0.02) {
          ctx.save();
          const midY = footY - 40;
          for (const mote of KIT_SWAP_MOTE_SPECS) {
            const dist = mote.dist * (0.35 + p * 0.75);
            const sx = anchorX + Math.cos(mote.angle) * dist;
            const sy = midY + Math.sin(mote.angle) * dist * 0.85 - p * 8;
            ctx.globalAlpha = alpha * 0.9;
            ctx.fillStyle = mote.color;
            ctx.beginPath();
            ctx.arc(sx, sy, mote.size * (1 - p * 0.25), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [gender, kitId]);

  return (
    <canvas
      ref={canvasRef}
      width={160}
      height={128}
      className="armory-preview-canvas"
      aria-label={`${gender} holding ${ROYAL_KITS[kitId].name}`}
    />
  );
};

interface CastleHUDProps {
  save: SaveDataV1;
  selectedBuilding: CastleBuildingId | null;
  selectedLockedFaction?: FactionId | null;
  openCardsFactionReq?: { faction: FactionId; nonce: number } | null;
  audioMuted?: boolean;
  musicMuted?: boolean;
  sfxMuted?: boolean;
  canFullscreen?: boolean;
  isFullscreen?: boolean;
  startingExpedition?: boolean;
  onToggleFullscreen?: () => void;
  onToggleAudio?: () => void;
  onToggleMusicMuted?: () => void;
  onToggleSfxMuted?: () => void;
  onDismissCastleHint?: () => void;
  onCompleteTutorial?: () => void;
  onOpenHowToPlay?: () => void;
  onRequestResetProgress?: () => void;
  onOpenCardsModal?: () => void;
  onOpenArmoryModal?: () => void;
  onToggleGender: (gender: MonarchGender) => void;
  onUpgradeBuilding: (id: CastleBuildingId) => void;
  onSelectKit: (kitId: RoyalKitId) => void;
  onToggleBlessing: (blessingId: string) => void;
  onSelectCommander: (commanderId: CommanderId) => void;
  onUnlockCard: (cardId: CardId) => void;
  onUpgradeCard: (cardId: CardId) => void;
  onToggleDeckCard: (cardId: CardId) => void;
  onAutoFillDeck: () => void;
  onStartExpedition: (
    id: ExpeditionId,
    startWave: number,
    resumeCheckpoint?: SavedRunCheckpoint | null
  ) => void;
  onDismissLockedFaction?: () => void;
  onConsumeOpenCardsReq?: () => void;
  onSelectBuilding: (id: CastleBuildingId | null) => void;
}

function canAfford(res: Resources, cost: Resources): boolean {
  return (
    res.coins >= cost.coins &&
    res.wood >= cost.wood &&
    res.stone >= cost.stone &&
    res.gems >= cost.gems
  );
}

const WAVE_START_OPTIONS = [1, 10, 20, 30, 40, 50, 60, 70, 80, 90];

const BLESSING_CARD_PREVIEWS: Record<string, string> = {
  royal_purse: '+1.5 Starting Mana every wave',
  windstride_crest: '+15% Commander Attack Speed · -15% Skill Cooldown',
  masonry_ward: '+20% Keep Max HP · 15% Damage Reduction',
  crown_tithe: '+20% Castle Loot on runs',
};

const WORLD_BIOME_THEME: Record<
  ExpeditionId,
  { accent: string; tint: string; border: string }
> = {
  elven_greatwood: {
    accent: '#4fd18a',
    tint: 'rgba(38, 120, 68, 0.32)',
    border: 'rgba(79, 209, 138, 0.72)',
  },
  spartan_sun_gorge: {
    accent: '#f59e0b',
    tint: 'rgba(155, 96, 22, 0.32)',
    border: 'rgba(245, 158, 11, 0.72)',
  },
  orc_war_marsh: {
    accent: '#9be066',
    tint: 'rgba(74, 102, 34, 0.36)',
    border: 'rgba(155, 224, 102, 0.72)',
  },
  wizard_ember_spire: {
    accent: '#60a5fa',
    tint: 'rgba(48, 86, 168, 0.36)',
    border: 'rgba(96, 165, 250, 0.75)',
  },
};

type DeckFilterTab = 'all' | 'deck' | FactionId;
type RoleFilter = 'all' | 'tank' | 'ranged' | 'swarm' | 'spell' | 'building';
type CardViewMode = 'simple' | 'stats';
type CardSortBy = 'default' | 'mana_asc' | 'dps_desc' | 'hp_desc' | 'upgradeable';
type TableSortKey = 'name' | 'mana' | 'hp' | 'dps' | 'dmg' | 'atkSpd' | 'speed' | 'range';

const ROLE_FILTER_OPTIONS: Array<{ id: RoleFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'tank', label: 'Tank' },
  { id: 'ranged', label: 'Ranged' },
  { id: 'swarm', label: 'Swarm' },
  { id: 'spell', label: 'Spell' },
  { id: 'building', label: 'Bldg' },
];

const DECK_FILTER_TABS: Array<{ id: DeckFilterTab; label: string; factionId?: FactionId }> = [
  { id: 'all', label: 'All' },
  { id: 'deck', label: 'In Deck' },
  ...ALL_FACTION_IDS.map((fid) => ({
    id: fid as DeckFilterTab,
    label: FACTION_DEFS[fid].name,
    factionId: fid,
  })),
];

function getCardRoleCategory(cardId: CardId): Exclude<RoleFilter, 'all'> {
  const def = CARD_DEFS[cardId];
  if (def.kind === 'spell') return 'spell';
  if (def.kind === 'building') return 'building';
  if (def.isRanged) return 'ranged';
  if (def.spawnCount >= 2 && def.baseHp < 150) return 'swarm';
  return 'tank';
}

interface CardTelemetry {
  stats: ReturnType<typeof getCardStatsAtLevel>;
  isCombatActive: boolean;
  isNonCombatBuilding: boolean;
  atkSpd: number | null;
  dps: number | null;
  dpsSortValue: number;
  hpSortValue: number;
  hpPerMana: number | null;
  dpsPerMana: number | null;
  speedNum: number | null;
  rangeNum: number | null;
  hpDisplay: string;
  dmgDisplay: string;
  atkSpdDisplay: string;
  dpsDisplay: string;
  speedDisplay: string;
  rangeDisplay: string;
  hpPerManaDisplay: string;
  dpsPerManaDisplay: string;
}

function getCardTelemetry(cardId: CardId, level: number): CardTelemetry {
  const def = CARD_DEFS[cardId];
  const stats = getCardStatsAtLevel(cardId, level);
  const isNonCombatBuilding =
    def.kind === 'building' &&
    (def.buildingKind === 'spawner' || def.buildingKind === 'manawell');
  const isCombatActive =
    (def.kind === 'unit' || (def.kind === 'building' && !isNonCombatBuilding)) &&
    stats.attackCooldown > 0;
  const atkSpd = isCombatActive ? 1 / stats.attackCooldown : null;
  const unitCount = def.kind === 'unit' ? stats.spawnCount : 1;
  const dps =
    isCombatActive && atkSpd !== null
      ? (stats.damage / stats.attackCooldown) * unitCount
      : null;
  const dpsSortValue = dps ?? 0;
  const hpSortValue = def.kind === 'spell' ? 0 : stats.hp;
  const totalHp = def.kind === 'spell' ? 0 : stats.hp * unitCount;
  const hpPerMana = def.kind === 'spell' ? null : totalHp / Math.max(1, def.manaCost);
  const dpsPerMana = dps !== null ? dps / Math.max(1, def.manaCost) : null;
  const speedNum = def.kind === 'unit' && stats.speed > 0 ? stats.speed : null;
  const rangeNum =
    def.kind === 'spell'
      ? stats.spellRadius
      : stats.attackRange > 0
      ? stats.attackRange
      : null;

  return {
    stats,
    isCombatActive,
    isNonCombatBuilding,
    atkSpd,
    dps,
    dpsSortValue,
    hpSortValue,
    hpPerMana,
    dpsPerMana,
    speedNum,
    rangeNum,
    hpDisplay: def.kind === 'spell' ? '—' : String(stats.hp),
    dmgDisplay: isNonCombatBuilding ? '—' : String(stats.damage),
    atkSpdDisplay: atkSpd !== null ? `${atkSpd.toFixed(2)}/s` : '—',
    dpsDisplay: dps !== null ? String(Math.round(dps)) : '—',
    speedDisplay: speedNum !== null ? String(speedNum) : '—',
    rangeDisplay:
      def.kind === 'spell'
        ? `${stats.spellRadius}px`
        : rangeNum !== null
        ? String(rangeNum)
        : '—',
    hpPerManaDisplay: hpPerMana !== null ? hpPerMana.toFixed(0) : '—',
    dpsPerManaDisplay: dpsPerMana !== null ? dpsPerMana.toFixed(1) : '—',
  };
}

function stripLevelPrefix(desc: string): string {
  return desc.replace(/^Lv\.?\s*\d+\s*:\s*/i, '');
}

export const CastleHUD: React.FC<CastleHUDProps> = ({
  save,
  selectedBuilding,
  selectedLockedFaction = null,
  openCardsFactionReq,
  audioMuted,
  musicMuted,
  sfxMuted,
  canFullscreen = false,
  isFullscreen = false,
  startingExpedition = false,
  onToggleFullscreen,
  onToggleAudio,
  onToggleMusicMuted,
  onToggleSfxMuted,
  onDismissCastleHint,
  onCompleteTutorial,
  onOpenHowToPlay,
  onRequestResetProgress,
  onOpenCardsModal,
  onOpenArmoryModal,
  onToggleGender,
  onUpgradeBuilding,
  onSelectKit,
  onToggleBlessing,
  onSelectCommander,
  onUnlockCard,
  onUpgradeCard,
  onToggleDeckCard,
  onAutoFillDeck,
  onStartExpedition,
  onDismissLockedFaction,
  onConsumeOpenCardsReq,
  onSelectBuilding,
}) => {
  const [modal, setModal] = useState<'none' | 'armory' | 'cards' | 'expeditions'>('none');
  const [audioPopoverOpen, setAudioPopoverOpen] = useState(false);
  const audioWrapRef = useRef<HTMLDivElement | null>(null);
  const lastHandledCardsReqNonceRef = useRef<number>(0);
  const [deckFilterTab, setDeckFilterTab] = useState<DeckFilterTab>('all');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [viewMode, setViewMode] = useState<CardViewMode>('simple');
  const [sortBy, setSortBy] = useState<CardSortBy>('default');
  const [tableSort, setTableSort] = useState<{ key: TableSortKey; dir: 'asc' | 'desc' } | null>(null);
  const [hallStripExpanded, setHallStripExpanded] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState<CardId[]>([]);
  const [cardInfoId, setCardInfoId] = useState<CardId | null>(null);
  const [selectedWorldId, setSelectedWorldId] = useState<ExpeditionId | null>(null);
  const [armoryInfo, setArmoryInfo] = useState<
    { kind: 'kit'; id: RoyalKitId } | { kind: 'blessing'; id: string } | null
  >(null);
  const [showWaveStarsInfo, setShowWaveStarsInfo] = useState(false);
  const [showIncompleteDeckPrompt, setShowIncompleteDeckPrompt] = useState(false);
  const [showAllLevels, setShowAllLevels] = useState(false);
  const requiredDeckSize = getRequiredDeckSize(save.unlockedCards.length);
  const missingDeckCards = Math.max(0, requiredDeckSize - save.equippedDeck.length);
  const isDeckIncomplete = missingDeckCards > 0;
  const worldsScrollRef = useRef<HTMLDivElement | null>(null);
  const [selectedStartWaves, setSelectedStartWaves] = useState<Record<ExpeditionId, number>>({
    elven_greatwood: 1,
    spartan_sun_gorge: 1,
    orc_war_marsh: 1,
    wizard_ember_spire: 1,
  });

  const maxCardLevelByWC = Math.min(5, save.castleLevels.warCollege + 1);

  useEffect(() => {
    setShowAllLevels(false);
  }, [selectedBuilding]);

  useEffect(() => {
    if (modal !== 'armory') {
      setArmoryInfo(null);
    }
    if (modal !== 'cards') {
      setHallStripExpanded(false);
      setCompareMode(false);
      setCompareIds([]);
      setCardInfoId(null);
      setTableSort(null);
    }
    if (modal !== 'expeditions' || selectedWorldId === null) {
      setShowWaveStarsInfo(false);
    }
  }, [modal, selectedWorldId]);

  useEffect(() => {
    if (modal === 'none') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (armoryInfo !== null) {
        setArmoryInfo(null);
        return;
      }
      if (cardInfoId !== null) {
        setCardInfoId(null);
        return;
      }
      if (showWaveStarsInfo) {
        setShowWaveStarsInfo(false);
        return;
      }
      setSelectedWorldId(null);
      setModal('none');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modal, armoryInfo, cardInfoId, showWaveStarsInfo]);

  useEffect(() => {
    if (!audioPopoverOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (audioWrapRef.current && !audioWrapRef.current.contains(e.target as Node)) {
        setAudioPopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAudioPopoverOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [audioPopoverOpen]);

  useEffect(() => {
    if (modal !== 'none') setAudioPopoverOpen(false);
  }, [modal]);

  useEffect(() => {
    if (!openCardsFactionReq) return;
    if (openCardsFactionReq.nonce === lastHandledCardsReqNonceRef.current) return;
    lastHandledCardsReqNonceRef.current = openCardsFactionReq.nonce;
    onDismissLockedFaction?.();
    setDeckFilterTab(openCardsFactionReq.faction);
    onOpenCardsModal?.();
    setModal('cards');
    onConsumeOpenCardsReq?.();
  }, [openCardsFactionReq, onDismissLockedFaction, onConsumeOpenCardsReq, onOpenCardsModal]);

  useEffect(() => {
    if (modal !== 'expeditions' || selectedWorldId !== null) return;
    const rafId = requestAnimationFrame(() => {
      const el = worldsScrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
    return () => cancelAnimationFrame(rafId);
  }, [modal, selectedWorldId]);

  const kingdomScore = computeKingdomScore(save);
  const bDef = selectedBuilding ? CASTLE_BUILDINGS[selectedBuilding] : null;
  const bUnlocked = selectedBuilding ? isBuildingUnlocked(selectedBuilding, save) : true;
  const bLevel = selectedBuilding ? save.castleLevels[selectedBuilding] : 1;
  const bNextCost =
    bDef && bUnlocked && bLevel < bDef.maxLevel ? bDef.upgradeCosts[bLevel - 1] : null;
  const bAffordable = bNextCost ? canAfford(save.resources, bNextCost) : false;

  const forgeUnlocked = isBuildingUnlocked('forge', save);
  const spireUnlocked = isBuildingUnlocked('spire', save);
  const maxBlessingSlots =
    !spireUnlocked
      ? 0
      : save.castleLevels.spire >= 4
      ? 3
      : save.castleLevels.spire >= 3
      ? 2
      : save.castleLevels.spire >= 2
      ? 1
      : 0;

  const effectiveMusicMuted =
    musicMuted ?? audioMuted ?? save.userMusicMuted ?? save.userAudioMuted;
  const effectiveSfxMuted =
    sfxMuted ?? audioMuted ?? save.userSfxMuted ?? save.userAudioMuted;
  const anyAudioMuted = effectiveMusicMuted && effectiveSfxMuted;
  const handleMusicToggle = onToggleMusicMuted ?? onToggleAudio;
  const handleSfxToggle = onToggleSfxMuted ?? onToggleAudio;

  const hasActionableCard = ALL_CARD_IDS.some((cardId) => {
    const def = CARD_DEFS[cardId];
    if (!save.unlockedFactions.includes(def.faction)) return false;
    const unlocked = save.unlockedCards.includes(cardId);
    if (!unlocked) {
      return (
        Boolean(def.unlockCost) &&
        save.resources.coins >= def.unlockCost!.coins &&
        save.resources.gems >= def.unlockCost!.gems
      );
    }
    const lv = save.cardLevels[cardId] ?? 1;
    if (lv >= 5 || lv >= maxCardLevelByWC) return false;
    const cost = def.upgradeCosts[lv - 1];
    return (
      Boolean(cost) &&
      save.resources.coins >= cost.coins &&
      save.resources.gems >= cost.gems
    );
  });

  const equippedKitLv = ROYAL_KITS[save.equippedKit].unlockForgeLevel;
  const hasHigherUnlockedKit =
    forgeUnlocked &&
    (Object.keys(ROYAL_KITS) as RoyalKitId[]).some(
      (k) =>
        save.castleLevels.forge >= ROYAL_KITS[k].unlockForgeLevel &&
        ROYAL_KITS[k].unlockForgeLevel > equippedKitLv
    );
  const hasEmptyBlessingSlot =
    spireUnlocked &&
    save.equippedBlessings.length < maxBlessingSlots &&
    ROYAL_BLESSINGS.some(
      (b) =>
        save.castleLevels.spire >= b.unlockSpireLevel &&
        !save.equippedBlessings.includes(b.id)
    );
  const hasActionableArmory = hasHigherUnlockedKit || hasEmptyBlessingSlot;
  const isFirstBattle = save.stats.runsCompleted === 0;

  return (
    <div className="hud-overlay">
      {/* Top Resource & Status Bar */}
      <div className="top-bar">
        <div className="pill-group pointer-auto">
          {(['coins', 'wood', 'stone', 'gems'] as ResourceKey[]).map((key) => (
            <div
              key={key}
              className="hud-pill"
              title={`${RESOURCE_META[key].label}: ${save.resources[key].toLocaleString()}`}
            >
              <GameIcon id={RESOURCE_META[key].icon} size={18} />
              <span>{formatCompactNumber(save.resources[key])}</span>
            </div>
          ))}
        </div>

        <div className="pill-group castle-top-right pointer-auto">
          <div
            className="hud-pill gold"
            title={`Kingdom Leaderboard Score: ${kingdomScore.toLocaleString()}`}
          >
            <GameIcon id="trophy" size={18} />
            <span className="score-label">Score</span>
            <span>{formatCompactNumber(kingdomScore)}</span>
          </div>
          <div className="castle-audio-wrap" ref={audioWrapRef}>
            <button
              type="button"
              className={`btn btn-icon castle-audio-btn ${audioPopoverOpen ? 'is-open' : ''}`}
              onClick={() => {
                soundEngine.playUiTap('tab');
                setAudioPopoverOpen((v) => !v);
              }}
              aria-expanded={audioPopoverOpen}
              aria-label="Audio settings"
              title="Audio settings"
            >
              <GameIcon id={anyAudioMuted ? 'audio_off' : 'audio_on'} size={18} />
            </button>
            {audioPopoverOpen && (
              <>
                <div
                  className="castle-audio-backdrop"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setAudioPopoverOpen(false)}
                />
                <div className="castle-audio-popover card-panel" role="dialog" aria-label="Audio settings">
                  <div className="castle-audio-popover-header">
                    <div className="castle-audio-popover-title">Audio &amp; Guide</div>
                    <button
                      type="button"
                      className="btn btn-icon btn-close castle-audio-close"
                      aria-label="Close audio settings"
                      onClick={() => {
                        soundEngine.playUiTap('modal_close');
                        setAudioPopoverOpen(false);
                      }}
                    >
                      ✕
                    </button>
                  </div>
                  <button
                    type="button"
                    className={`btn castle-audio-toggle-row ${effectiveMusicMuted ? 'is-muted' : 'btn-primary'}`}
                    aria-pressed={!effectiveMusicMuted}
                    onClick={() => handleMusicToggle?.()}
                  >
                    <span className="castle-audio-toggle-label">
                      <GameIcon id={effectiveMusicMuted ? 'audio_off' : 'audio_on'} size={15} />
                      <span>Music</span>
                    </span>
                    <span className="castle-audio-state">{effectiveMusicMuted ? 'Muted' : 'On'}</span>
                  </button>
                  <button
                    type="button"
                    className={`btn castle-audio-toggle-row ${effectiveSfxMuted ? 'is-muted' : 'btn-primary'}`}
                    aria-pressed={!effectiveSfxMuted}
                    onClick={() => handleSfxToggle?.()}
                  >
                    <span className="castle-audio-toggle-label">
                      <GameIcon id={effectiveSfxMuted ? 'audio_off' : 'audio_on'} size={15} />
                      <span>SFX</span>
                    </span>
                    <span className="castle-audio-state">{effectiveSfxMuted ? 'Muted' : 'On'}</span>
                  </button>
                  <div className="castle-audio-divider" aria-hidden="true" />
                  <button
                    type="button"
                    className="btn castle-audio-toggle-row"
                    onClick={() => {
                      setAudioPopoverOpen(false);
                      onOpenHowToPlay?.();
                    }}
                  >
                    <span className="castle-audio-toggle-label">
                      <GameIcon id="scroll" size={15} />
                      <span>How to Play</span>
                    </span>
                    <span className="castle-audio-state">›</span>
                  </button>
                  {onRequestResetProgress && (
                    <button
                      type="button"
                      className="btn castle-audio-toggle-row castle-audio-reset-row"
                      onClick={() => {
                        soundEngine.playUiTap('tab');
                        setAudioPopoverOpen(false);
                        onRequestResetProgress();
                      }}
                    >
                      <span className="castle-audio-toggle-label">
                        <GameIcon id="warning" size={15} />
                        <span>Reset Progress</span>
                      </span>
                      <span className="castle-audio-state">›</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
          {canFullscreen && (
            <button
              type="button"
              className="btn btn-icon castle-audio-btn"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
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
            </button>
          )}
        </div>
      </div>

      {/* Bottom Selected Building Drawer + Primary Action Buttons */}
      <div className="castle-bottom-row">
        {bDef && selectedBuilding ? (
          <div className="card-panel building-drawer pointer-auto">
            <div className="building-header">
              <img
                src={`./sprites/${getCastleBuildingSpriteKey(selectedBuilding, bLevel)}.webp`}
                alt={bDef.name}
                className="building-thumb"
              />
              <div style={{ flex: 1 }}>
                <h3 className="title-serif" style={{ fontSize: 16 }}>
                  {bDef.name} {bUnlocked ? `· Lv.${bLevel}/${bDef.maxLevel}` : '· Locked'}
                </h3>
                <div className="muted-text">{bDef.shortRole}</div>
              </div>
              <button
                className="btn btn-icon btn-close"
                onClick={() => {
                  soundEngine.playUiTap('modal_close');
                  onSelectBuilding(null);
                }}
                aria-label="Close building details"
              >
                ✕
              </button>
            </div>

            {!bUnlocked ? (
              <>
                <div className="muted-text" style={{ color: '#f5e8c9', marginBottom: 8 }}>
                  {stripLevelPrefix(bDef.levelDescriptions[0])}
                </div>
                <div className="cost-row" style={{ margin: '0 0 10px' }}>
                  <span
                    className="cost-chip"
                    style={{
                      color: '#ffe082',
                      borderColor: 'rgba(255, 213, 79, 0.45)',
                      background: 'rgba(255, 213, 79, 0.08)',
                    }}
                  >
                    <GameIcon id="lock" size={14} /> Unlocks at Royal Keep Lv.{bDef.requiredKeepLevel} (Current: Lv.{save.castleLevels.keep})
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  onClick={() => {
                    soundEngine.playUiTap('tab');
                    onSelectBuilding('keep');
                  }}
                >
                  <GameIcon id="keep" size={16} /> Upgrade Keep to Lv.{bDef.requiredKeepLevel}
                </button>
              </>
            ) : (
              <>
                <div className="muted-text" style={{ color: '#f5e8c9', marginBottom: 4 }}>
                  {stripLevelPrefix(bDef.levelDescriptions[bLevel - 1])}
                </div>

                {bNextCost ? (
                  <>
                    <div className="muted-text" style={{ color: '#9ee8b5', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <img
                        src={`./sprites/${getCastleBuildingSpriteKey(selectedBuilding, bLevel + 1)}.webp`}
                        alt="Next tier preview"
                        style={{ width: 26, height: 26, objectFit: 'contain', borderRadius: 6, background: 'rgba(255,255,255,0.06)' }}
                      />
                      <span>Next: {stripLevelPrefix(bDef.levelDescriptions[bLevel])}</span>
                    </div>
                    <div className="cost-row">
                      {(['coins', 'wood', 'stone', 'gems'] as ResourceKey[])
                        .filter((k) => bNextCost[k] > 0)
                        .map((k) => {
                          const enough = save.resources[k] >= bNextCost[k];
                          return (
                            <span
                              key={k}
                              className={`cost-chip ${enough ? '' : 'missing'}`}
                            >
                              <GameIcon id={RESOURCE_META[k].icon} size={15} /> {bNextCost[k]}
                            </span>
                          );
                        })}
                    </div>
                    {bAffordable ? (
                      <button
                        className="btn btn-green"
                        style={{ width: '100%' }}
                        onClick={() => onUpgradeBuilding(selectedBuilding)}
                      >
                        Upgrade
                      </button>
                    ) : (() => {
                      const missingResources = (['coins', 'wood', 'stone', 'gems'] as ResourceKey[])
                        .map((k) => ({ key: k, missing: Math.max(0, bNextCost[k] - save.resources[k]) }))
                        .filter((m) => m.missing > 0);
                      return (
                        <button
                          type="button"
                          className="btn btn-deficit-cta"
                          onClick={() => {
                            onDismissLockedFaction?.();
                            setSelectedWorldId(null);
                            setModal('expeditions');
                          }}
                        >
                          <span className="deficit-need-group">
                            <span>Need</span>
                            {missingResources.map((m) => (
                              <span key={m.key} className="deficit-res-item">
                                <GameIcon id={RESOURCE_META[m.key].icon} size={14} /> {m.missing}
                              </span>
                            ))}
                          </span>
                          <span className="deficit-play-pill">
                            <span>Play Battle</span>
                            <svg
                              className="cta-arrow-icon"
                              viewBox="0 0 18 14"
                              width="16"
                              height="13"
                              aria-hidden="true"
                            >
                              <path
                                d="M1.8 3.1 5.4 7l-3.6 3.9M6.2 7h9.2M11.6 2.8 15.8 7l-4.2 4.2"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.1"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </span>
                        </button>
                      );
                    })()}
                  </>
                ) : (
                  <div className="hud-pill gold" style={{ marginTop: 6 }}>
                    ★ Max Citadel Tier Reached
                  </div>
                )}

                <button
                  type="button"
                  className="building-tiers-toggle"
                  onClick={() => setShowAllLevels((prev) => !prev)}
                >
                  <span>{showAllLevels ? 'Hide All Levels (1–5)' : 'View All Levels (1–5)'}</span>
                  <span>{showAllLevels ? '▴' : '▾'}</span>
                </button>

                {showAllLevels && (
                  <div className="building-tiers-list">
                    {bDef.levelDescriptions.map((desc, idx) => {
                      const tier = idx + 1;
                      const stateClass =
                        tier === bLevel
                          ? 'tier-current'
                          : tier < bLevel
                          ? 'tier-unlocked'
                          : 'tier-locked';
                      const statusIcon =
                        tier === bLevel ? (
                          '★'
                        ) : tier < bLevel ? (
                          '✓'
                        ) : (
                          <GameIcon id="lock" size={11} />
                        );
                      const cleanDesc = stripLevelPrefix(desc);
                      return (
                        <div key={tier} className={`building-tier-row ${stateClass}`}>
                          <span className="tier-badge">
                            {statusIcon} Lv.{tier}
                          </span>
                          <span className="tier-text">{cleanDesc}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        ) : selectedLockedFaction ? (() => {
          const lockedDef = FACTION_DEFS[selectedLockedFaction];
          return (
            <div className="card-panel building-drawer pointer-auto">
              <div className="building-header">
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 10,
                    background: 'rgba(255, 255, 255, 0.06)',
                    border: `1.5px solid ${lockedDef.accentColor}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <GameIcon id={lockedDef.icon} size={36} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h3 className="title-serif" style={{ fontSize: 16, color: lockedDef.accentColor }}>
                    {lockedDef.name} Hall
                  </h3>
                  <div className="muted-text">Locked Faction · {lockedDef.traitName}</div>
                </div>
                <button
                  type="button"
                  className="btn btn-icon btn-close"
                  onClick={() => onDismissLockedFaction?.()}
                  aria-label="Close locked faction details"
                >
                  ✕
                </button>
              </div>

              <div className="muted-text" style={{ color: '#f5e8c9', marginBottom: 8 }}>
                {renderHighlightedDecreeDesc(lockedDef.tier2Desc)}
              </div>

              <div className="cost-row" style={{ margin: '0 0 10px' }}>
                <span
                  className="cost-chip"
                  style={{
                    color: '#ffe082',
                    borderColor: 'rgba(255, 213, 79, 0.45)',
                    background: 'rgba(255, 213, 79, 0.08)',
                  }}
                >
                  <GameIcon id="lock" size={14} /> {lockedDef.unlockHint}
                </span>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%' }}
                onClick={() => {
                  onDismissLockedFaction?.();
                  setSelectedWorldId(null);
                  setModal('expeditions');
                }}
              >
                Open Worlds
              </button>
            </div>
          );
        })() : !save.tutorialCompleted ? (
          <div className="card-panel tutorial-coach-card pointer-auto" role="status">
            <div className="tutorial-coach-header">
              <span className="tutorial-step-badge">QUICK TUTORIAL · 1/4</span>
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
            <div className="tutorial-coach-body">
              <GameIcon id="crown" size={20} />
              <div className="tutorial-coach-copy">
                <div className="tutorial-coach-title">Defend Your Keep &amp; Smash the Gate!</div>
                <div className="tutorial-coach-sub">
                  Deploy troops in battle, claim Royal Decrees, and upgrade your Castle between runs.
                </div>
              </div>
            </div>
            <div className="tutorial-coach-actions">
              <button
                type="button"
                className="btn btn-primary tutorial-start-btn"
                disabled={Boolean(startingExpedition)}
                onClick={() => {
                  onDismissLockedFaction?.();
                  if (isDeckIncomplete) {
                    soundEngine.playDeny();
                    setShowIncompleteDeckPrompt(true);
                    return;
                  }
                  onStartExpedition('elven_greatwood', 1, null);
                }}
              >
                Start Wave 1 Battle →
              </button>
              <button
                type="button"
                className="btn tutorial-guide-btn"
                onClick={() => onOpenHowToPlay?.()}
              >
                How to Play
              </button>
            </div>
          </div>
        ) : !save.castleHintDismissed ? (
          <div className="hud-pill castle-hint-pill pointer-auto" role="status">
            <GameIcon id="keep" size={16} />
            <span>Tap any Castle building to inspect &amp; upgrade</span>
            <button
              type="button"
              className="castle-hint-dismiss"
              aria-label="Dismiss hint"
              onClick={() => {
                soundEngine.playUiTap('modal_close');
                onDismissCastleHint?.();
              }}
            >
              ✕
            </button>
          </div>
        ) : null}

        <div className="castle-actions-dock pointer-auto">
          <button
            className={`btn dock-btn-rel ${isDeckIncomplete ? 'is-deck-incomplete' : ''}`}
            disabled={Boolean(startingExpedition)}
            onClick={() => {
              soundEngine.playUiTap('modal_open');
              onDismissLockedFaction?.();
              onOpenCardsModal?.();
              setModal('cards');
            }}
          >
            <GameIcon id="cards" size={18} /> Cards ({save.equippedDeck.length}/8)
            {hasActionableCard && (
              <span className="dock-action-pip" aria-label="Actionable card upgrade or unlock" />
            )}
          </button>
          <button
            className="btn dock-btn-rel"
            disabled={Boolean(startingExpedition)}
            onClick={() => {
              soundEngine.playUiTap('modal_open');
              onDismissLockedFaction?.();
              onOpenArmoryModal?.();
              setModal('armory');
            }}
          >
            <GameIcon id="swords" size={18} /> Armory
            {hasActionableArmory && (
              <span className="dock-action-pip" aria-label="New armory gear available" />
            )}
          </button>
          <button
            className={`btn btn-primary dock-btn-rel ${isFirstBattle ? 'is-ftue-pulse' : ''}`}
            disabled={Boolean(startingExpedition)}
            onClick={() => {
              onDismissLockedFaction?.();
              if (isDeckIncomplete) {
                soundEngine.playDeny();
                setShowIncompleteDeckPrompt(true);
                return;
              }
              soundEngine.playUiTap('modal_open');
              setSelectedWorldId(null);
              setModal('expeditions');
            }}
          >
            <GameIcon id="map" size={18} /> Battle
            {isFirstBattle && <span className="ftue-battle-badge">First Battle!</span>}
          </button>
        </div>
      </div>

      {/* Royal Armory Modal */}
      {modal === 'armory' && (
        <div
          className="modal-backdrop"
          onClick={() => {
            soundEngine.playUiTap('modal_close');
            setModal('none');
          }}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="title-serif">Royal Armory & Blessings</h2>
              <button
                className="btn btn-icon btn-close"
                onClick={() => {
                  soundEngine.playUiTap('modal_close');
                  setModal('none');
                }}
                aria-label="Close Royal Armory"
              >
                ✕
              </button>
            </div>

            <div className="modal-scroll-body">
              <div className="armory-preview-row">
                <MonarchArmoryPreview gender={save.monarchGender} kitId={save.equippedKit} />
                <div className="armory-preview-meta">
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      className={`btn ${save.monarchGender === 'king' ? 'btn-primary' : ''}`}
                      onClick={() => onToggleGender('king')}
                    >
                      <GameIcon id="crown" size={16} /> King
                    </button>
                    <button
                      className={`btn ${save.monarchGender === 'queen' ? 'btn-primary' : ''}`}
                      onClick={() => onToggleGender('queen')}
                    >
                      <GameIcon id="crown" size={16} /> Queen
                    </button>
                  </div>
                  <div className="muted-text">
                    Equipped:{' '}
                    <strong style={{ color: ROYAL_KITS[save.equippedKit].accentColor }}>
                      {ROYAL_KITS[save.equippedKit].name}
                    </strong>
                  </div>
                </div>
              </div>

              <h4 style={{ margin: '0 0 4px' }}>Royal Weapon Kits</h4>
              <div className="muted-text" style={{ fontSize: 12, marginBottom: 8 }}>
                Kit Skill is used as your Active Skill when <strong style={{ color: 'var(--parchment)' }}>Royal Monarch</strong> is equipped. Other Commanders use their own Active Skill while still firing your Forge weapon from the Keep.
              </div>
              <div className="grid-3" style={{ marginBottom: 16 }}>
                {(Object.keys(ROYAL_KITS) as RoyalKitId[]).map((kitId) => {
                  const kit = ROYAL_KITS[kitId];
                  const unlocked =
                    (kit.unlockForgeLevel <= 1 || forgeUnlocked) &&
                    save.castleLevels.forge >= kit.unlockForgeLevel;
                  const equipped = save.equippedKit === kitId;
                  return (
                    <div
                      key={kitId}
                      className={`select-card armory-item-card ${equipped ? 'active' : ''}`}
                    >
                      <div className="armory-item-header">
                        <strong style={{ color: kit.accentColor }}>{kit.name}</strong>
                        <button
                          type="button"
                          className="btn btn-icon btn-info-icon"
                          onClick={() => setArmoryInfo({ kind: 'kit', id: kitId })}
                          aria-label={`Details for ${kit.name}`}
                        >
                          i
                        </button>
                      </div>
                      <div className="muted-text armory-item-sub">{kit.subtitle}</div>
                      <div className="armory-stat-chips">
                        <span className="armory-stat-chip">DMG {kit.attackDamage}</span>
                        <span className="armory-stat-chip">Range {kit.attackRange}</span>
                        <span className="armory-stat-chip">Keep +{kit.hpBonus} HP</span>
                      </div>
                      <div className="armory-skill-badge">
                        Skill: <strong>{kit.skillName}</strong> · {kit.skillCooldown}s
                      </div>
                      <div className="armory-item-footer">
                        {unlocked ? (
                          <button
                            type="button"
                            className={`btn ${equipped ? 'btn-primary' : ''}`}
                            onClick={() => onSelectKit(kitId)}
                          >
                            {equipped ? 'Equipped' : 'Equip'}
                          </button>
                        ) : (
                          <div className="muted-text armory-lock-badge">
                            <GameIcon id="lock" size={13} />{' '}
                            {!forgeUnlocked
                              ? `Unlocks at Keep Lv.${CASTLE_BUILDINGS.forge.requiredKeepLevel}`
                              : `Forge Lv.${kit.unlockForgeLevel}`}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <h4 style={{ margin: '0 0 8px' }}>
                Arcane Blessings ({save.equippedBlessings.length}/{maxBlessingSlots})
              </h4>
              <div className="grid-2">
                {ROYAL_BLESSINGS.map((b) => {
                  const unlocked = spireUnlocked && save.castleLevels.spire >= b.unlockSpireLevel;
                  const active = save.equippedBlessings.includes(b.id);
                  return (
                    <div key={b.id} className={`select-card armory-item-card ${active ? 'active' : ''}`}>
                      <div className="armory-item-header">
                        <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                          <GameIcon id={b.icon} size={18} /> <span>{b.name}</span>
                        </strong>
                        <button
                          type="button"
                          className="btn btn-icon btn-info-icon"
                          onClick={() => setArmoryInfo({ kind: 'blessing', id: b.id })}
                          aria-label={`Details for ${b.name}`}
                        >
                          i
                        </button>
                      </div>
                      <div className="muted-text armory-blessing-preview">
                        {BLESSING_CARD_PREVIEWS[b.id] ?? b.desc}
                      </div>
                      <div className="armory-item-footer">
                        {unlocked ? (
                          <button
                            type="button"
                            className={`btn ${active ? 'btn-primary' : ''}`}
                            disabled={!active && save.equippedBlessings.length >= maxBlessingSlots}
                            onClick={() => onToggleBlessing(b.id)}
                          >
                            {active ? 'Active' : 'Equip'}
                          </button>
                        ) : (
                          <div className="muted-text armory-lock-badge">
                            <GameIcon id="lock" size={13} />{' '}
                            {!spireUnlocked
                              ? `Unlocks at Keep Lv.${CASTLE_BUILDINGS.spire.requiredKeepLevel}`
                              : `Spire Lv.${b.unlockSpireLevel}`}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {armoryInfo && (
            <div
              className="armory-info-backdrop"
              onClick={(e) => {
                e.stopPropagation();
                setArmoryInfo(null);
              }}
            >
              <div
                className="armory-info-popup card-panel"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
              >
                {armoryInfo.kind === 'kit' ? (() => {
                  const kit = ROYAL_KITS[armoryInfo.id];
                  const unlocked =
                    (kit.unlockForgeLevel <= 1 || forgeUnlocked) &&
                    save.castleLevels.forge >= kit.unlockForgeLevel;
                  return (
                    <>
                      <div className="modal-header" style={{ marginBottom: 0 }}>
                        <h3 className="title-serif" style={{ color: kit.accentColor }}>
                          {kit.name}
                        </h3>
                        <button
                          type="button"
                          className="btn btn-icon btn-close"
                          onClick={() => setArmoryInfo(null)}
                          aria-label="Close item details"
                        >
                          ✕
                        </button>
                      </div>
                      <div className="muted-text">{kit.subtitle}</div>
                      {!unlocked && (
                        <div className="armory-info-lock-badge">
                          <GameIcon id="lock" size={14} />{' '}
                          {!forgeUnlocked
                            ? `Unlocks at Keep Lv.${CASTLE_BUILDINGS.forge.requiredKeepLevel} (Royal Forge)`
                            : `Requires Royal Forge Lv.${kit.unlockForgeLevel}`}
                        </div>
                      )}
                      <div className="armory-stat-grid">
                        <div className="armory-stat-tile">
                          <span className="armory-stat-label">Damage</span>
                          <strong className="armory-stat-value">{kit.attackDamage}</strong>
                        </div>
                        <div className="armory-stat-tile">
                          <span className="armory-stat-label">Range</span>
                          <strong className="armory-stat-value">{kit.attackRange}</strong>
                        </div>
                        <div className="armory-stat-tile">
                          <span className="armory-stat-label">Fire Rate</span>
                          <strong className="armory-stat-value">{(1 / kit.attackCooldown).toFixed(2)}/s</strong>
                        </div>
                        <div className="armory-stat-tile">
                          <span className="armory-stat-label">Keep HP</span>
                          <strong className="armory-stat-value">+{kit.hpBonus}</strong>
                        </div>
                      </div>
                      <div className="armory-info-skill">
                        <div className="armory-info-skill-head">
                          <strong style={{ color: '#ffe8a3' }}>
                            Active Skill: {kit.skillName}
                          </strong>
                          <span className="armory-info-cd-chip">{kit.skillCooldown}s</span>
                        </div>
                        <div className="muted-text" style={{ color: '#f3e5c7' }}>
                          {renderHighlightedDecreeDesc(kit.skillDesc)}
                        </div>
                      </div>
                      <div className="muted-text armory-info-footnote">
                        Equipped on Keep Commander; activates as Hero Skill when Royal Monarch leads.
                      </div>
                    </>
                  );
                })() : (() => {
                  const b = ROYAL_BLESSINGS.find((item) => item.id === armoryInfo.id);
                  if (!b) return null;
                  const unlocked = spireUnlocked && save.castleLevels.spire >= b.unlockSpireLevel;
                  return (
                    <>
                      <div className="modal-header" style={{ marginBottom: 0 }}>
                        <h3
                          className="title-serif"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}
                        >
                          <GameIcon id={b.icon} size={20} /> {b.name}
                        </h3>
                        <button
                          type="button"
                          className="btn btn-icon btn-close"
                          onClick={() => setArmoryInfo(null)}
                          aria-label="Close item details"
                        >
                          ✕
                        </button>
                      </div>
                      <div className="muted-text" style={{ color: '#f3e5c7' }}>
                        {renderHighlightedDecreeDesc(b.desc)}
                      </div>
                      <div className="cost-row" style={{ margin: 0 }}>
                        <span className="cost-chip">
                          <GameIcon id={unlocked ? 'spark' : 'lock'} size={14} />{' '}
                          {!spireUnlocked
                            ? `Unlocks at Keep Lv.${CASTLE_BUILDINGS.spire.requiredKeepLevel} (Arcane Spire Lv.${b.unlockSpireLevel})`
                            : `Unlocks at Arcane Spire Lv.${b.unlockSpireLevel}`}
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Faction Halls, Commanders & Deckbuilder Modal */}
      {modal === 'cards' && (() => {
        const closeCardsModal = () => {
          setHallStripExpanded(false);
          setCompareMode(false);
          setCompareIds([]);
          setCardInfoId(null);
          setModal('none');
        };
        const activeSynergies = computeDeckSynergies(save.equippedDeck);
        const activeCmd = COMMANDER_DEFS[save.equippedCommander];
        const equippedKit = ROYAL_KITS[save.equippedKit];
        const hallFactionId: FactionId =
          deckFilterTab !== 'all' && deckFilterTab !== 'deck'
            ? deckFilterTab
            : activeCmd.factionId;
        const fDef = FACTION_DEFS[hallFactionId];
        const fCommanders = ALL_COMMANDER_IDS.map((id) => COMMANDER_DEFS[id]).filter(
          (c) => c.factionId === hallFactionId
        );
        const avgMana =
          save.equippedDeck.length > 0
            ? save.equippedDeck.reduce((sum, id) => sum + CARD_DEFS[id].manaCost, 0) /
              save.equippedDeck.length
            : 0;

        const filteredCards = ALL_CARD_IDS.filter((cardId) => {
          const def = CARD_DEFS[cardId];
          if (deckFilterTab === 'deck' && !save.equippedDeck.includes(cardId)) return false;
          if (
            deckFilterTab !== 'all' &&
            deckFilterTab !== 'deck' &&
            def.faction !== deckFilterTab
          ) {
            return false;
          }
          if (roleFilter !== 'all' && getCardRoleCategory(cardId) !== roleFilter) {
            return false;
          }
          return true;
        });

        const sortedCards = [...filteredCards].sort((a, b) => {
          const defA = CARD_DEFS[a];
          const defB = CARD_DEFS[b];
          const lvA = save.cardLevels[a] ?? 1;
          const lvB = save.cardLevels[b] ?? 1;
          const telA = getCardTelemetry(a, lvA);
          const telB = getCardTelemetry(b, lvB);

          if (tableSort) {
            if (tableSort.key === 'name') {
              const cmp = defA.name.localeCompare(defB.name);
              return tableSort.dir === 'asc' ? cmp : -cmp;
            }
            const getMetric = (def: typeof defA, tel: CardTelemetry): number | null => {
              switch (tableSort.key) {
                case 'mana':
                  return def.manaCost;
                case 'hp':
                  return def.kind === 'spell' ? null : tel.stats.hp;
                case 'dps':
                  return tel.dps;
                case 'dmg':
                  return tel.isNonCombatBuilding ? null : tel.stats.damage;
                case 'atkSpd':
                  return tel.atkSpd;
                case 'speed':
                  return tel.speedNum;
                case 'range':
                  return tel.rangeNum;
                default:
                  return null;
              }
            };
            const valA = getMetric(defA, telA);
            const valB = getMetric(defB, telB);
            if (valA === null && valB === null) return 0;
            if (valA === null) return 1;
            if (valB === null) return -1;
            return tableSort.dir === 'asc' ? valA - valB : valB - valA;
          }

          if (sortBy === 'default') return 0;
          if (sortBy === 'mana_asc') {
            return defA.manaCost - defB.manaCost;
          }
          if (sortBy === 'dps_desc') {
            return telB.dpsSortValue - telA.dpsSortValue;
          }
          if (sortBy === 'hp_desc') {
            return telB.hpSortValue - telA.hpSortValue;
          }
          if (sortBy === 'upgradeable') {
            const rankFor = (id: CardId) => {
              const d = CARD_DEFS[id];
              const fOk = save.unlockedFactions.includes(d.faction);
              const uOk = fOk && save.unlockedCards.includes(id);
              const lv = save.cardLevels[id] ?? 1;
              const nCost = lv < 5 ? d.upgradeCosts[lv - 1] : null;
              const wcOk = lv < maxCardLevelByWC;
              const canUp =
                uOk &&
                Boolean(nCost) &&
                wcOk &&
                save.resources.coins >= nCost!.coins &&
                save.resources.gems >= nCost!.gems;
              if (canUp) return 0;
              const canUnl =
                fOk &&
                !uOk &&
                Boolean(d.unlockCost) &&
                save.resources.coins >= d.unlockCost!.coins &&
                save.resources.gems >= d.unlockCost!.gems;
              if (canUnl) return 1;
              if (uOk && lv < 5) return 2;
              return 3;
            };
            return rankFor(a) - rankFor(b);
          }
          return 0;
        });

        const handleTableSort = (key: TableSortKey) => {
          const nextDir: 'asc' | 'desc' =
            tableSort && tableSort.key === key
              ? tableSort.dir === 'asc'
                ? 'desc'
                : 'asc'
              : key === 'name' || key === 'mana'
              ? 'asc'
              : 'desc';
          setTableSort({ key, dir: nextDir });
          if (key === 'mana' && nextDir === 'asc') setSortBy('mana_asc');
          else if (key === 'dps' && nextDir === 'desc') setSortBy('dps_desc');
          else if (key === 'hp' && nextDir === 'desc') setSortBy('hp_desc');
          else setSortBy('default');
        };

        const showInlineFaction = deckFilterTab === 'all' || deckFilterTab === 'deck';

        const toggleCompareCard = (cardId: CardId) => {
          setCompareIds((prev) => {
            if (prev.includes(cardId)) return prev.filter((id) => id !== cardId);
            if (prev.length >= 2) return [prev[1], cardId];
            return [...prev, cardId];
          });
        };

        const activeCmdSkillName =
          activeCmd.id === 'monarch' ? equippedKit.skillName : activeCmd.activeName;
        const activeCmdCd =
          activeCmd.id === 'monarch' ? equippedKit.skillCooldown : activeCmd.activeCooldown;

        const isViewingLockedFaction =
          deckFilterTab !== 'all' &&
          deckFilterTab !== 'deck' &&
          !save.unlockedFactions.includes(deckFilterTab);

        return (
          <div
            className="modal-backdrop"
            onClick={() => {
              soundEngine.playUiTap('modal_close');
              closeCardsModal();
            }}
          >
            <div
              className="modal-card deckbuilder-modal"
              style={{ maxWidth: 920 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <div style={{ minWidth: 0 }}>
                  <h2 className="title-serif">Cards & Deckbuilder</h2>
                  <div className="deck-header-meta">
                    <span>
                      Deck: <strong>{save.equippedDeck.length}/{MAX_DECK_SIZE}</strong>
                    </span>
                    {isDeckIncomplete && (
                      <span className="deck-incomplete-pill">
                        Add {missingDeckCards} more to battle
                      </span>
                    )}
                    <span className="deck-cmd-pill">
                      <CommanderPortrait commanderId={save.equippedCommander} size={18} />
                      <span>{activeCmd.name}</span>
                    </span>
                    <span className="muted-text" style={{ fontSize: 11.5 }}>
                      Commanders don't count toward 2/4/6 synergies
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-icon btn-close"
                  onClick={() => {
                    soundEngine.playUiTap('modal_close');
                    closeCardsModal();
                  }}
                  aria-label="Close Cards and Deckbuilder"
                >
                  ✕
                </button>
              </div>

              <div className="modal-scroll-body">
              {/* Pinned 8-Slot Mini Deck Dock */}
              <div className="mini-deck-dock">
                <div className="mini-deck-slots">
                  {Array.from({ length: 8 }, (_, idx) => {
                    const cid = save.equippedDeck[idx];
                    if (!cid) {
                      return (
                        <div
                          key={`empty-${idx}`}
                          className="mini-deck-slot empty"
                          aria-label="Empty deck slot"
                        >
                          <span>+</span>
                        </div>
                      );
                    }
                    const cDef = CARD_DEFS[cid];
                    return (
                      <button
                        key={cid}
                        type="button"
                        className="mini-deck-slot filled"
                        style={{ '--slot-accent': cDef.accentColor } as React.CSSProperties}
                        title={`Tap to unequip ${cDef.name}`}
                        aria-label={`Unequip ${cDef.name}`}
                        onClick={() => onToggleDeckCard(cid)}
                      >
                        <span className="mini-deck-mana">{cDef.manaCost}</span>
                        <div className="mini-deck-portrait">
                          <CardPortrait cardId={cid} size={42} fluid />
                        </div>
                        <span className="mini-deck-name">{cDef.name}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="mini-deck-summary">
                  <span className="mini-deck-avg-pill">
                    <GameIcon id="mana" size={13} /> Avg Mana: <strong>{avgMana.toFixed(1)}</strong>
                  </span>
                  {isDeckIncomplete && (
                    <button
                      type="button"
                      className="btn btn-green deck-autofill-btn"
                      onClick={onAutoFillDeck}
                    >
                      Auto-Fill ({requiredDeckSize}/{requiredDeckSize})
                    </button>
                  )}
                  <div className="mini-deck-synergies">
                    {activeSynergies.length === 0 ? (
                      <span className="muted-text" style={{ fontSize: 11.5 }}>
                        Add cards to activate 2/4/6 synergies
                      </span>
                    ) : (
                      activeSynergies.map((syn) => {
                        const sd = FACTION_DEFS[syn.factionId];
                        return (
                          <span
                            key={syn.factionId}
                            className={`synergy-pill tier-${syn.tier}`}
                            title={
                              syn.tier === 6
                                ? sd.tier6Desc
                                : syn.tier === 4
                                ? sd.tier4Desc
                                : syn.tier === 2
                                ? sd.tier2Desc
                                : `Need ${2 - syn.count} more for (2)`
                            }
                          >
                            <GameIcon id={sd.icon} size={13} /> {sd.traitName} {syn.count}/6
                            {syn.tier > 0 && <strong> ({syn.tier})</strong>}
                          </span>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Collapsible Faction Synergy & Commander Strip */}
              <div className="hall-strip" style={{ borderColor: fDef.accentColor }}>
                <div className="hall-strip-header">
                  <div className="hall-strip-summary">
                    <CommanderPortrait commanderId={save.equippedCommander} size={28} />
                    <div className="hall-strip-summary-text">
                      <span className="hall-strip-cmd-line">
                        <strong>{activeCmd.name}</strong> · {activeCmdSkillName} ({activeCmdCd}s CD)
                      </span>
                      <span className="muted-text" style={{ fontSize: 11 }}>
                        <strong style={{ color: fDef.accentColor }}>{fDef.name}</strong>:{' '}
                        {fDef.traitName} — {renderHighlightedDecreeDesc(fDef.tier2Desc)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn hall-strip-toggle"
                    aria-expanded={hallStripExpanded}
                    onClick={() => setHallStripExpanded((prev) => !prev)}
                  >
                    {hallStripExpanded ? 'Hide ▴' : 'Commanders & Traits ▾'}
                  </button>
                </div>

                {hallStripExpanded && (
                  <div className="hall-strip-body">
                    <div className="faction-trait-panel" style={{ borderColor: fDef.accentColor, marginBottom: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                        <strong style={{ color: fDef.accentColor, fontSize: 13.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <GameIcon id={fDef.icon} size={15} /> {fDef.name} —{' '}
                          <GameIcon id={fDef.traitIcon} size={14} /> {fDef.traitName}
                        </strong>
                        <span className="muted-text" style={{ fontSize: 11 }}>
                          Complexity: {'★'.repeat(fDef.complexity)}{'☆'.repeat(5 - fDef.complexity)} · {fDef.unlockHint}
                        </span>
                      </div>
                      <div className="trait-tiers-row">
                        <div className="trait-tier-chip"><strong>(2)</strong> {renderHighlightedDecreeDesc(fDef.tier2Desc)}</div>
                        <div className="trait-tier-chip"><strong>(4)</strong> {renderHighlightedDecreeDesc(fDef.tier4Desc)}</div>
                        <div className="trait-tier-chip capstone"><strong>(6)</strong> {renderHighlightedDecreeDesc(fDef.tier6Desc)}</div>
                      </div>
                    </div>

                    <div className="grid-2">
                      {fCommanders.map((cmd) => {
                        const unlocked = cmd.implemented && save.unlockedCommanders.includes(cmd.id);
                        const equipped = save.equippedCommander === cmd.id;
                        const cmdCooldown =
                          cmd.id === 'monarch' ? equippedKit.skillCooldown : cmd.activeCooldown;
                        const cmdActiveDesc =
                          cmd.id === 'monarch'
                            ? `[${equippedKit.skillName}] ${equippedKit.skillDesc}`
                            : cmd.activeDesc;
                        return (
                          <div
                            key={cmd.id}
                            className={`commander-card ${equipped ? 'active' : ''}`}
                            style={{ borderColor: equipped ? cmd.accentColor : undefined }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                                <CommanderPortrait commanderId={cmd.id} size={40} />
                                <div style={{ minWidth: 0 }}>
                                  <strong style={{ color: cmd.accentColor, fontSize: 13.5, display: 'block' }}>
                                    {cmd.name}
                                  </strong>
                                  <div className="muted-text" style={{ fontSize: 11 }}>{cmd.subfactionName}</div>
                                </div>
                              </div>
                              {unlocked ? (
                                <button
                                  type="button"
                                  className={`btn ${equipped ? 'btn-primary' : ''}`}
                                  style={{ padding: '5px 11px', fontSize: 11.5, minHeight: 34 }}
                                  onClick={() => onSelectCommander(cmd.id)}
                                >
                                  {equipped ? 'Equipped' : 'Equip'}
                                </button>
                              ) : (
                                <span className="cost-chip" style={{ fontSize: 10.5 }}>
                                  <GameIcon id="lock" size={11} /> Locked
                                </span>
                              )}
                            </div>
                            <div className="muted-text" style={{ fontSize: 11.5 }}>
                              <strong style={{ color: '#f3e5c7' }}>Passive ({cmd.passiveName}):</strong>{' '}
                              {renderHighlightedDecreeDesc(cmd.passiveDesc)}
                            </div>
                            <div className="muted-text" style={{ fontSize: 11.5 }}>
                              <strong style={{ color: '#ffe082' }}>Active ({cmd.activeName}, {cmdCooldown}s):</strong>{' '}
                              {renderHighlightedDecreeDesc(cmdActiveDesc)}
                            </div>
                            {!unlocked && (
                              <div className="muted-text" style={{ fontSize: 10.5, color: '#ffab91' }}>
                                Unlock: {cmd.unlockHint}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Scrollable Primary Filter Tabs */}
              <div className="deck-filter-tabs" role="tablist" aria-label="Card faction filters">
                {DECK_FILTER_TABS.map((tab) => {
                  const active = deckFilterTab === tab.id;
                  const fIcon = tab.factionId ? FACTION_DEFS[tab.factionId].icon : null;
                  const fLocked =
                    tab.factionId ? !save.unlockedFactions.includes(tab.factionId) : false;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`btn faction-tab ${active ? 'btn-primary' : ''} ${fLocked ? 'soon' : ''}`}
                      onClick={() => {
                        soundEngine.playUiTap('tab');
                        setDeckFilterTab(tab.id);
                      }}
                    >
                      {fIcon && <GameIcon id={fIcon} size={14} />}
                      <span>{tab.label}</span>
                      {fLocked && <GameIcon id="lock" size={11} />}
                    </button>
                  );
                })}
              </div>

              {/* Role Filter Chips & View / Compare / Sort Controls */}
              <div className="deck-toolbar">
                <div className="role-filter-row" role="group" aria-label="Card role filters">
                  {ROLE_FILTER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`role-chip ${roleFilter === opt.id ? 'active' : ''}`}
                      onClick={() => {
                        soundEngine.playUiTap('tab');
                        setRoleFilter(opt.id);
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="deck-controls-row">
                  <div className="segmented-toggle" role="group" aria-label="Card view mode">
                    <button
                      type="button"
                      className={`seg-btn ${viewMode === 'simple' ? 'active' : ''}`}
                      onClick={() => {
                        soundEngine.playUiTap('tab');
                        setViewMode('simple');
                      }}
                    >
                      Simple
                    </button>
                    <button
                      type="button"
                      className={`seg-btn ${viewMode === 'stats' ? 'active' : ''}`}
                      onClick={() => {
                        soundEngine.playUiTap('tab');
                        setViewMode('stats');
                      }}
                    >
                      Stats
                    </button>
                  </div>

                  <button
                    type="button"
                    className={`btn deck-compare-toggle ${compareMode ? 'btn-primary' : ''}`}
                    aria-pressed={compareMode}
                    onClick={() => {
                      soundEngine.playUiTap('tab');
                      setCompareMode((prev) => !prev);
                    }}
                  >
                    Compare{compareIds.length > 0 ? ` (${compareIds.length}/2)` : ''}
                  </button>

                  <select
                    className="deck-sort-select"
                    aria-label="Sort cards"
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value as CardSortBy);
                      setTableSort(null);
                    }}
                  >
                    <option value="default">Sort: Default</option>
                    <option value="mana_asc">Sort: Mana ↑</option>
                    <option value="dps_desc">Sort: DPS ↓</option>
                    <option value="hp_desc">Sort: HP ↓</option>
                    <option value="upgradeable">Sort: Upgradeable</option>
                  </select>
                </div>
              </div>

              {/* 2-Card Side-by-Side Comparison Drawer */}
              {(compareMode || compareIds.length > 0) && (
                <div className="compare-drawer">
                  <div className="compare-drawer-header">
                    <strong>
                      Side-by-Side Compare ({compareIds.length}/2)
                    </strong>
                    <button
                      type="button"
                      className="btn compare-clear-btn"
                      onClick={() => {
                        setCompareIds([]);
                        setCompareMode(false);
                      }}
                    >
                      Clear
                    </button>
                  </div>

                  {compareIds.length === 0 ? (
                    <div className="muted-text" style={{ fontSize: 12 }}>
                      Tap <strong>Compare</strong> on any 2 cards below to compare their stats side-by-side.
                    </div>
                  ) : (() => {
                    const idA = compareIds[0];
                    const idB = compareIds[1] ?? null;
                    const defA = CARD_DEFS[idA];
                    const lvA = save.cardLevels[idA] ?? 1;
                    const telA = getCardTelemetry(idA, lvA);
                    const defB = idB ? CARD_DEFS[idB] : null;
                    const lvB = idB ? (save.cardLevels[idB] ?? 1) : 1;
                    const telB = idB ? getCardTelemetry(idB, lvB) : null;

                    const formatDelta = (
                      valA: number | null,
                      valB: number | null,
                      lowerBetter = false,
                      decimals = 0,
                      suffix = ''
                    ) => {
                      if (valA === null || valB === null) return null;
                      const diff = valA - valB;
                      if (Math.abs(diff) < (decimals > 0 ? 0.05 : 0.5)) return null;
                      const good = lowerBetter ? diff < 0 : diff > 0;
                      const sign = diff > 0 ? '+' : '';
                      const numStr = decimals > 0 ? diff.toFixed(decimals) : String(Math.round(diff));
                      return (
                        <span className={`compare-delta ${good ? 'pos' : 'neg'}`}>
                          {sign}{numStr}{suffix}
                        </span>
                      );
                    };

                    const rows: Array<{
                      label: string;
                      valA: string;
                      valB: string;
                      delta: React.ReactNode;
                    }> = [
                      {
                        label: 'Mana',
                        valA: String(defA.manaCost),
                        valB: defB ? String(defB.manaCost) : '—',
                        delta: defB ? formatDelta(defA.manaCost, defB.manaCost, true) : null,
                      },
                      {
                        label: 'HP',
                        valA: telA.hpDisplay,
                        valB: telB ? telB.hpDisplay : '—',
                        delta:
                          defA.kind !== 'spell' && defB && telB && defB.kind !== 'spell'
                            ? formatDelta(telA.stats.hp, telB.stats.hp)
                            : null,
                      },
                      {
                        label: 'DMG',
                        valA: telA.dmgDisplay,
                        valB: telB ? telB.dmgDisplay : '—',
                        delta:
                          !telA.isNonCombatBuilding && telB && !telB.isNonCombatBuilding
                            ? formatDelta(telA.stats.damage, telB.stats.damage)
                            : null,
                      },
                      {
                        label: 'Atk Spd',
                        valA: telA.atkSpdDisplay,
                        valB: telB ? telB.atkSpdDisplay : '—',
                        delta: telB ? formatDelta(telA.atkSpd, telB.atkSpd, false, 2, '/s') : null,
                      },
                      {
                        label: 'DPS',
                        valA: telA.dpsDisplay,
                        valB: telB ? telB.dpsDisplay : '—',
                        delta: telB ? formatDelta(telA.dps, telB.dps) : null,
                      },
                      {
                        label: 'Speed',
                        valA: telA.speedDisplay,
                        valB: telB ? telB.speedDisplay : '—',
                        delta: telB ? formatDelta(telA.speedNum, telB.speedNum) : null,
                      },
                      {
                        label: 'Range',
                        valA: telA.rangeDisplay,
                        valB: telB ? telB.rangeDisplay : '—',
                        delta: telB ? formatDelta(telA.rangeNum, telB.rangeNum) : null,
                      },
                      {
                        label: 'Count',
                        valA: defA.kind === 'unit' ? `×${telA.stats.spawnCount}` : '1',
                        valB: defB ? (defB.kind === 'unit' ? `×${telB!.stats.spawnCount}` : '1') : '—',
                        delta: null,
                      },
                    ];

                    return (
                      <div className="compare-table">
                        <div className="compare-head-row">
                          <div className="compare-stat-lbl">Stat</div>
                          <div className="compare-card-head">
                            <CardPortrait cardId={idA} size={28} />
                            <div className="compare-card-title">
                              <span className="compare-badge">A</span>
                              <strong>{defA.name}</strong>
                              <span className="muted-text" style={{ fontSize: 10.5 }}>Lv.{lvA}</span>
                            </div>
                          </div>
                          <div className="compare-card-head">
                            {defB ? (
                              <>
                                <CardPortrait cardId={idB!} size={28} />
                                <div className="compare-card-title">
                                  <span className="compare-badge b">B</span>
                                  <strong>{defB.name}</strong>
                                  <span className="muted-text" style={{ fontSize: 10.5 }}>Lv.{lvB}</span>
                                </div>
                              </>
                            ) : (
                              <span className="muted-text" style={{ fontSize: 11.5 }}>
                                Pick 2nd card…
                              </span>
                            )}
                          </div>
                        </div>

                        {rows.map((r) => (
                          <div key={r.label} className="compare-row">
                            <div className="compare-stat-lbl">{r.label}</div>
                            <div className="compare-val">
                              <span>{r.valA}</span>
                              {r.delta}
                            </div>
                            <div className="compare-val">{r.valB}</div>
                          </div>
                        ))}

                        <div className="compare-traits-row">
                          <div className="compare-stat-lbl">Lv.3 / Lv.5</div>
                          <div className="compare-trait-cell">
                            <div className={`trait-line ${lvA >= 3 ? 'active' : ''}`}>Lv.3: {defA.lv3Trait}</div>
                            <div className={`trait-line ${lvA >= 5 ? 'active' : ''}`}>Lv.5: {defA.lv5Trait}</div>
                          </div>
                          <div className="compare-trait-cell">
                            {defB ? (
                              <>
                                <div className={`trait-line ${lvB >= 3 ? 'active' : ''}`}>Lv.3: {defB.lv3Trait}</div>
                                <div className={`trait-line ${lvB >= 5 ? 'active' : ''}`}>Lv.5: {defB.lv5Trait}</div>
                              </>
                            ) : (
                              <span className="muted-text" style={{ fontSize: 11 }}>—</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Faction Locked Notice */}
              {isViewingLockedFaction && (
                <div className="boss-chest-banner" style={{ marginBottom: 10 }}>
                  <div className="muted-text" style={{ color: '#ffe082', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <GameIcon id="lock" size={13} /> Faction Locked — {fDef.unlockHint}
                  </div>
                </div>
              )}

              {/* Cards Collection: Simple Grid vs Responsive Stats View */}
              {sortedCards.length === 0 ? (
                <div className="coming-soon-panel">
                  <strong>No cards match this filter</strong>
                  <div className="muted-text">Try switching role or faction tabs above.</div>
                </div>
              ) : viewMode === 'simple' ? (
                <div className="card-shop-grid">
                  {sortedCards.map((cardId) => {
                    const def = CARD_DEFS[cardId];
                    const cardFaction = FACTION_DEFS[def.faction];
                    const factionUnlocked = save.unlockedFactions.includes(def.faction);
                    const unlocked = factionUnlocked && save.unlockedCards.includes(cardId);
                    const usingPlaceholder =
                      def.kind === 'unit' &&
                      Boolean(def.walkSpriteKey && !spriteRegistry.get(def.walkSpriteKey));
                    const level = save.cardLevels[cardId] ?? 1;
                    const inDeck = save.equippedDeck.includes(cardId);
                    const tel = getCardTelemetry(cardId, level);
                    const { stats } = tel;
                    const nextCost = level < 5 ? def.upgradeCosts[level - 1] : null;
                    const unlockCost = def.unlockCost;
                    const wcLocked = level >= maxCardLevelByWC && level < 5;
                    const canAffordUpgrade =
                      Boolean(nextCost) &&
                      save.resources.coins >= nextCost!.coins &&
                      save.resources.gems >= nextCost!.gems;
                    const canAffordUnlock =
                      factionUnlocked &&
                      Boolean(unlockCost) &&
                      save.resources.coins >= unlockCost!.coins &&
                      save.resources.gems >= unlockCost!.gems;
                    const compareIdx = compareIds.indexOf(cardId);

                    return (
                      <div
                        key={cardId}
                        className={`shop-card ${inDeck ? 'in-deck' : ''} ${unlocked ? '' : 'locked-card'} ${compareIdx >= 0 ? 'in-compare' : ''}`}
                        style={{ '--card-faction-accent': cardFaction.accentColor } as React.CSSProperties}
                      >
                        <div className="shop-card-top">
                          <div className="shop-card-portrait-wrap">
                            <span className="shop-card-mana" title={`Mana Cost: ${def.manaCost}`}>
                              {def.manaCost}
                            </span>
                            <button
                              type="button"
                              className="shop-card-portrait-btn"
                              onClick={() => setCardInfoId(cardId)}
                              aria-label={`Inspect ${def.name}`}
                            >
                              <CardPortrait cardId={cardId} size={84} fluid />
                            </button>
                          </div>

                          <button
                            type="button"
                            className="shop-card-info-chip"
                            onClick={() => setCardInfoId(cardId)}
                            aria-label={`Details for ${def.name}`}
                          >
                            i
                          </button>
                        </div>

                        <div className="shop-card-title-row">
                          <strong className="shop-card-name">{def.name}</strong>
                          <span className={`shop-card-level ${unlocked ? '' : 'is-locked'}`}>
                            {unlocked ? (
                              `Lv.${level}/5`
                            ) : (
                              <>
                                <GameIcon id="lock" size={11} /> Locked
                              </>
                            )}
                          </span>
                        </div>

                        <div className="shop-card-role-line">
                          <span className="shop-card-role">{def.roleTag}</span>
                          {showInlineFaction && (
                            <span
                              className="shop-card-faction-inline"
                              style={{ color: cardFaction.accentColor }}
                            >
                              <GameIcon id={cardFaction.icon} size={12} /> {cardFaction.name}
                            </span>
                          )}
                          {usingPlaceholder && (
                            <span className="muted-text" style={{ fontSize: 9.5 }}>Proxy</span>
                          )}
                        </div>

                        {/* Primary Stats Row */}
                        {def.kind === 'unit' ? (
                          <div className="shop-card-stats">
                            <span className="shop-stat-item">
                              <GameIcon id="heart" size={13} /> {stats.hp}
                            </span>
                            <span className="shop-stat-item">
                              <GameIcon id="swords" size={13} /> {tel.dpsDisplay} DPS
                            </span>
                            {stats.spawnCount > 1 && (
                              <span className="shop-stat-count">×{stats.spawnCount}</span>
                            )}
                          </div>
                        ) : def.kind === 'building' ? (
                          <div className="shop-card-stats">
                            <span className="shop-stat-item">
                              <GameIcon id="heart" size={13} /> {stats.hp}
                            </span>
                            <span className="shop-stat-item">
                              <GameIcon id="hourglass" size={13} /> {def.buildingDuration ?? 26}s
                            </span>
                            {tel.dps !== null ? (
                              <span className="shop-stat-item">
                                <GameIcon id="swords" size={13} /> {tel.dpsDisplay} DPS
                              </span>
                            ) : (
                              <span className="shop-stat-item">
                                <GameIcon id="bolt" size={13} /> {def.buildingPulseInterval ?? 2}s
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="shop-card-stats">
                            <span className="shop-stat-item">
                              <GameIcon id="blast" size={13} /> {stats.damage}
                            </span>
                            <span className="shop-stat-item">
                              <GameIcon id="radius" size={13} /> {stats.spellRadius}px
                            </span>
                          </div>
                        )}

                        {/* Compare Quick Toggle */}
                        {compareMode && (
                          <button
                            type="button"
                            className={`btn shop-compare-btn ${compareIdx >= 0 ? 'btn-primary' : ''}`}
                            onClick={() => toggleCompareCard(cardId)}
                          >
                            {compareIdx === 0
                              ? '✓ Compare A'
                              : compareIdx === 1
                              ? '✓ Compare B'
                              : 'Compare'}
                          </button>
                        )}

                        {/* Action Row */}
                        <div className="shop-card-actions">
                          {!factionUnlocked ? (
                            <div className="shop-card-locked-note">
                              <GameIcon id="lock" size={12} /> Unlock {cardFaction.name} first
                            </div>
                          ) : !unlocked && unlockCost ? (
                            <button
                              type="button"
                              className="btn btn-primary shop-card-cta-full"
                              disabled={!canAffordUnlock}
                              onClick={() => onUnlockCard(cardId)}
                            >
                              <span>Unlock ·</span>
                              <GameIcon id={RESOURCE_META.coins.icon} size={13} />
                              <span>{unlockCost.coins}</span>
                              {unlockCost.gems > 0 && (
                                <>
                                  <GameIcon id={RESOURCE_META.gems.icon} size={13} />
                                  <span>{unlockCost.gems}</span>
                                </>
                              )}
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                className={`btn shop-card-equip-btn ${inDeck ? 'btn-primary' : ''}`}
                                disabled={!inDeck && save.equippedDeck.length >= MAX_DECK_SIZE}
                                onClick={() => onToggleDeckCard(cardId)}
                              >
                                {inDeck ? '✓ In Deck' : '+ Equip'}
                              </button>
                              {nextCost ? (
                                <button
                                  type="button"
                                  className="btn btn-green shop-card-upgrade-btn"
                                  disabled={wcLocked || !canAffordUpgrade}
                                  onClick={() => onUpgradeCard(cardId)}
                                >
                                  {wcLocked ? (
                                    `College Lv.${level}`
                                  ) : (
                                    <>
                                      <span>Upgrade</span>
                                      <GameIcon id={RESOURCE_META.coins.icon} size={12} />
                                      <span>{nextCost.coins}</span>
                                      {nextCost.gems > 0 && (
                                        <>
                                          <GameIcon id={RESOURCE_META.gems.icon} size={12} />
                                          <span>{nextCost.gems}</span>
                                        </>
                                      )}
                                    </>
                                  )}
                                </button>
                              ) : (
                                <span className="cost-chip shop-card-max-chip">
                                  ★ MAX
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <>
                  {/* Desktop Stats Table (>= 720px) */}
                  <div className="stats-table-wrap">
                    <table className="stats-table">
                      <thead>
                        <tr>
                          {(
                            [
                              { key: 'name', label: 'Card' },
                              { key: 'mana', label: 'Mana' },
                              { key: 'hp', label: 'HP' },
                              { key: 'dps', label: 'DPS' },
                              { key: 'dmg', label: 'DMG' },
                              { key: 'atkSpd', label: 'Atk Spd' },
                              { key: 'speed', label: 'Speed' },
                              { key: 'range', label: 'Range' },
                            ] as Array<{ key: TableSortKey; label: string }>
                          ).map((col) => {
                            const isActive = tableSort?.key === col.key;
                            const arrow = isActive
                              ? tableSort.dir === 'asc'
                                ? ' ▲'
                                : ' ▼'
                              : '';
                            return (
                              <th key={col.key}>
                                <button
                                  type="button"
                                  className={`stats-sort-btn ${isActive ? 'active' : ''}`}
                                  onClick={() => handleTableSort(col.key)}
                                >
                                  <span>{col.label}</span>
                                  {arrow && <span className="stats-sort-arrow">{arrow}</span>}
                                </button>
                              </th>
                            );
                          })}
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedCards.map((cardId) => {
                          const def = CARD_DEFS[cardId];
                          const cardFaction = FACTION_DEFS[def.faction];
                          const factionUnlocked = save.unlockedFactions.includes(def.faction);
                          const unlocked = factionUnlocked && save.unlockedCards.includes(cardId);
                          const level = save.cardLevels[cardId] ?? 1;
                          const inDeck = save.equippedDeck.includes(cardId);
                          const tel = getCardTelemetry(cardId, level);
                          const nextCost = level < 5 ? def.upgradeCosts[level - 1] : null;
                          const unlockCost = def.unlockCost;
                          const wcLocked = level >= maxCardLevelByWC && level < 5;
                          const canAffordUpgrade =
                            Boolean(nextCost) &&
                            save.resources.coins >= nextCost!.coins &&
                            save.resources.gems >= nextCost!.gems;
                          const canAffordUnlock =
                            factionUnlocked &&
                            Boolean(unlockCost) &&
                            save.resources.coins >= unlockCost!.coins &&
                            save.resources.gems >= unlockCost!.gems;
                          const compareIdx = compareIds.indexOf(cardId);

                          return (
                            <tr
                              key={cardId}
                              className={`${inDeck ? 'in-deck' : ''} ${unlocked ? '' : 'locked-row'} ${compareIdx >= 0 ? 'in-compare' : ''}`}
                            >
                              <td>
                                <div className="stats-card-cell">
                                  <button
                                    type="button"
                                    className="stats-row-portrait-btn"
                                    onClick={() => setCardInfoId(cardId)}
                                    aria-label={`Inspect ${def.name}`}
                                  >
                                    <CardPortrait cardId={cardId} size={50} />
                                  </button>
                                  <div className="stats-card-info">
                                    <strong className="stats-card-name">{def.name}</strong>
                                    <div className="stats-card-sub">
                                      <span className={`shop-card-level ${unlocked ? '' : 'is-locked'}`}>
                                        {unlocked ? (
                                          `Lv.${level}/5`
                                        ) : (
                                          <>
                                            <GameIcon id="lock" size={10} /> Locked
                                          </>
                                        )}
                                      </span>
                                      <span>· {def.roleTag}</span>
                                      {showInlineFaction && (
                                        <span
                                          className="shop-card-faction-inline"
                                          style={{ color: cardFaction.accentColor }}
                                        >
                                          <GameIcon id={cardFaction.icon} size={11} /> {cardFaction.name}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="stats-num-cell">
                                <span className="stats-mana-pill">{def.manaCost}</span>
                              </td>
                              <td className="stats-num-cell">{tel.hpDisplay}</td>
                              <td className="stats-num-cell">{tel.dpsDisplay}</td>
                              <td className="stats-num-cell">{tel.dmgDisplay}</td>
                              <td className="stats-num-cell">{tel.atkSpdDisplay}</td>
                              <td className="stats-num-cell">{tel.speedDisplay}</td>
                              <td className="stats-num-cell">{tel.rangeDisplay}</td>
                              <td>
                                <div className="stats-actions-cell">
                                  {!factionUnlocked ? (
                                    <span className="stats-locked-note">
                                      <GameIcon id="lock" size={11} /> {cardFaction.name}
                                    </span>
                                  ) : !unlocked && unlockCost ? (
                                    <button
                                      type="button"
                                      className="btn btn-primary stats-action-btn"
                                      disabled={!canAffordUnlock}
                                      onClick={() => onUnlockCard(cardId)}
                                    >
                                      Unlock {unlockCost.coins}
                                    </button>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        className={`btn stats-action-btn ${inDeck ? 'btn-primary' : ''}`}
                                        disabled={!inDeck && save.equippedDeck.length >= MAX_DECK_SIZE}
                                        onClick={() => onToggleDeckCard(cardId)}
                                      >
                                        {inDeck ? 'In Deck' : 'Equip'}
                                      </button>
                                      {nextCost ? (
                                        <button
                                          type="button"
                                          className="btn btn-green stats-action-btn"
                                          disabled={wcLocked || !canAffordUpgrade}
                                          onClick={() => onUpgradeCard(cardId)}
                                        >
                                          {wcLocked ? `College Lv.${level}` : `Up ${nextCost.coins}`}
                                        </button>
                                      ) : (
                                        <span className="cost-chip shop-card-max-chip">★ MAX</span>
                                      )}
                                    </>
                                  )}
                                  {compareMode && (
                                    <button
                                      type="button"
                                      className={`btn stats-action-btn ${compareIdx >= 0 ? 'btn-primary' : ''}`}
                                      onClick={() => toggleCompareCard(cardId)}
                                    >
                                      {compareIdx === 0 ? '✓ A' : compareIdx === 1 ? '✓ B' : 'Cmp'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="shop-card-info-chip"
                                    onClick={() => setCardInfoId(cardId)}
                                    aria-label={`Details for ${def.name}`}
                                  >
                                    i
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Horizontal Stats Cards (< 720px) */}
                  <div className="stats-mobile-list">
                    {sortedCards.map((cardId) => {
                      const def = CARD_DEFS[cardId];
                      const cardFaction = FACTION_DEFS[def.faction];
                      const factionUnlocked = save.unlockedFactions.includes(def.faction);
                      const unlocked = factionUnlocked && save.unlockedCards.includes(cardId);
                      const level = save.cardLevels[cardId] ?? 1;
                      const inDeck = save.equippedDeck.includes(cardId);
                      const tel = getCardTelemetry(cardId, level);
                      const nextCost = level < 5 ? def.upgradeCosts[level - 1] : null;
                      const unlockCost = def.unlockCost;
                      const wcLocked = level >= maxCardLevelByWC && level < 5;
                      const canAffordUpgrade =
                        Boolean(nextCost) &&
                        save.resources.coins >= nextCost!.coins &&
                        save.resources.gems >= nextCost!.gems;
                      const canAffordUnlock =
                        factionUnlocked &&
                        Boolean(unlockCost) &&
                        save.resources.coins >= unlockCost!.coins &&
                        save.resources.gems >= unlockCost!.gems;
                      const compareIdx = compareIds.indexOf(cardId);

                      return (
                        <div
                          key={cardId}
                          className={`stats-mobile-card ${inDeck ? 'in-deck' : ''} ${unlocked ? '' : 'locked-card'} ${compareIdx >= 0 ? 'in-compare' : ''}`}
                        >
                          <div className="stats-mobile-head">
                            <div className="shop-card-portrait-wrap">
                              <span className="shop-card-mana" title={`Mana Cost: ${def.manaCost}`}>
                                {def.manaCost}
                              </span>
                              <button
                                type="button"
                                className="stats-mobile-portrait-btn"
                                onClick={() => setCardInfoId(cardId)}
                                aria-label={`Inspect ${def.name}`}
                              >
                                <CardPortrait cardId={cardId} size={60} />
                              </button>
                            </div>

                            <div className="stats-mobile-title-block">
                              <div className="stats-mobile-name-row">
                                <strong className="shop-card-name">{def.name}</strong>
                                <span className={`shop-card-level ${unlocked ? '' : 'is-locked'}`}>
                                  {unlocked ? (
                                    `Lv.${level}/5`
                                  ) : (
                                    <>
                                      <GameIcon id="lock" size={11} /> Locked
                                    </>
                                  )}
                                </span>
                              </div>
                              <div className="shop-card-role-line">
                                <span className="shop-card-role">{def.roleTag}</span>
                                {showInlineFaction && (
                                  <span
                                    className="shop-card-faction-inline"
                                    style={{ color: cardFaction.accentColor }}
                                  >
                                    <GameIcon id={cardFaction.icon} size={12} /> {cardFaction.name}
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              className="shop-card-info-chip"
                              onClick={() => setCardInfoId(cardId)}
                              aria-label={`Details for ${def.name}`}
                            >
                              i
                            </button>
                          </div>

                          <div className="stats-mobile-strip">
                            <span>Mana <strong>{def.manaCost}</strong></span>
                            <span>HP <strong>{tel.hpDisplay}</strong></span>
                            <span>DPS <strong>{tel.dpsDisplay}</strong></span>
                            <span>DMG <strong>{tel.dmgDisplay}</strong></span>
                            <span>Atk Spd <strong>{tel.atkSpdDisplay}</strong></span>
                            <span>Speed <strong>{tel.speedDisplay}</strong></span>
                            <span>Range <strong>{tel.rangeDisplay}</strong></span>
                          </div>

                          <div className="stats-mobile-traits">
                            <span className={`trait-line ${level >= 3 ? 'active' : ''}`}>
                              Lv.3: {def.lv3Trait}
                            </span>
                            <span className={`trait-line ${level >= 5 ? 'active' : ''}`}>
                              Lv.5: {def.lv5Trait}
                            </span>
                          </div>

                          {compareMode && (
                            <button
                              type="button"
                              className={`btn shop-compare-btn ${compareIdx >= 0 ? 'btn-primary' : ''}`}
                              onClick={() => toggleCompareCard(cardId)}
                            >
                              {compareIdx === 0
                                ? '✓ Compare A'
                                : compareIdx === 1
                                ? '✓ Compare B'
                                : 'Compare'}
                            </button>
                          )}

                          <div className="shop-card-actions">
                            {!factionUnlocked ? (
                              <div className="shop-card-locked-note">
                                <GameIcon id="lock" size={12} /> Unlock {cardFaction.name} first
                              </div>
                            ) : !unlocked && unlockCost ? (
                              <button
                                type="button"
                                className="btn btn-primary shop-card-cta-full"
                                disabled={!canAffordUnlock}
                                onClick={() => onUnlockCard(cardId)}
                              >
                                <span>Unlock ·</span>
                                <GameIcon id={RESOURCE_META.coins.icon} size={13} />
                                <span>{unlockCost.coins}</span>
                                {unlockCost.gems > 0 && (
                                  <>
                                    <GameIcon id={RESOURCE_META.gems.icon} size={13} />
                                    <span>{unlockCost.gems}</span>
                                  </>
                                )}
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className={`btn shop-card-equip-btn ${inDeck ? 'btn-primary' : ''}`}
                                  disabled={!inDeck && save.equippedDeck.length >= MAX_DECK_SIZE}
                                  onClick={() => onToggleDeckCard(cardId)}
                                >
                                  {inDeck ? '✓ In Deck' : '+ Equip'}
                                </button>
                                {nextCost ? (
                                  <button
                                    type="button"
                                    className="btn btn-green shop-card-upgrade-btn"
                                    disabled={wcLocked || !canAffordUpgrade}
                                    onClick={() => onUpgradeCard(cardId)}
                                  >
                                    {wcLocked ? (
                                      `College Lv.${level}`
                                    ) : (
                                      <>
                                        <span>Upgrade</span>
                                        <GameIcon id={RESOURCE_META.coins.icon} size={12} />
                                        <span>{nextCost.coins}</span>
                                        {nextCost.gems > 0 && (
                                          <>
                                            <GameIcon id={RESOURCE_META.gems.icon} size={12} />
                                            <span>{nextCost.gems}</span>
                                          </>
                                        )}
                                      </>
                                    )}
                                  </button>
                                ) : (
                                  <span className="cost-chip shop-card-max-chip">★ MAX</span>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
              </div>
            </div>

            {/* Card "i" Detail Popup rendered outside .modal-card */}
            {cardInfoId && (() => {
              const def = CARD_DEFS[cardInfoId];
              const cardFaction = FACTION_DEFS[def.faction];
              const factionUnlocked = save.unlockedFactions.includes(def.faction);
              const unlocked = factionUnlocked && save.unlockedCards.includes(cardInfoId);
              const level = save.cardLevels[cardInfoId] ?? 1;
              const tel = getCardTelemetry(cardInfoId, level);
              const { stats } = tel;
              const inCompare = compareIds.includes(cardInfoId);

              return (
                <div
                  className="armory-info-backdrop"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCardInfoId(null);
                  }}
                >
                  <div
                    className="armory-info-popup card-panel has-pinned-footer"
                    onClick={(e) => e.stopPropagation()}
                    role="dialog"
                    aria-modal="true"
                  >
                    <div className="popup-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <CardPortrait cardId={cardInfoId} size={48} />
                        <div style={{ minWidth: 0 }}>
                          <h3 className="title-serif" style={{ color: 'var(--gold)' }}>
                            {def.name}
                          </h3>
                          <div className="muted-text" style={{ fontSize: 12 }}>
                            {cardFaction.name} · {def.roleTag} ·{' '}
                            {unlocked ? `Lv.${level}/5` : 'Locked'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-icon btn-close"
                        onClick={() => setCardInfoId(null)}
                        aria-label="Close card details"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="popup-scroll-body">
                      <div className="muted-text" style={{ color: '#f3e5c7', marginBottom: 10 }}>
                        {def.desc}
                      </div>

                      <div className="cost-row" style={{ marginTop: 0, marginBottom: 10 }}>
                        <span className="cost-chip">
                          <GameIcon id="mana" size={13} /> {def.manaCost} Mana
                        </span>
                        <span className="cost-chip">HP {tel.hpDisplay}</span>
                        <span className="cost-chip">DMG {tel.dmgDisplay}</span>
                        <span className="cost-chip">DPS {tel.dpsDisplay}</span>
                        <span className="cost-chip">Atk Spd {tel.atkSpdDisplay}</span>
                        <span className="cost-chip">Speed {tel.speedDisplay}</span>
                        <span className="cost-chip">Range {tel.rangeDisplay}</span>
                        {def.kind === 'unit' && (
                          <span className="cost-chip">Count ×{stats.spawnCount}</span>
                        )}
                        {def.kind === 'building' && (
                          <span className="cost-chip">Duration {def.buildingDuration ?? 26}s</span>
                        )}
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        <div className={`trait-line ${level >= 3 ? 'active' : ''}`}>
                          Lv.3: {def.lv3Trait}
                        </div>
                        <div className={`trait-line ${level >= 5 ? 'active' : ''}`}>
                          Lv.5: {def.lv5Trait}
                        </div>
                      </div>
                    </div>

                    <div className="popup-footer">
                      <button
                        type="button"
                        className={`btn ${inCompare ? 'btn-primary' : ''}`}
                        style={{ flex: 1, minHeight: 44 }}
                        onClick={() => {
                          setCompareMode(true);
                          toggleCompareCard(cardInfoId);
                          setCardInfoId(null);
                        }}
                      >
                        {inCompare ? 'Remove from Compare' : 'Add to Compare'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        );
      })()}

      {/* 2-Step Vertical World Ladder & Wave Picker Modal */}
      {modal === 'expeditions' && (() => {
        const closeWorlds = () => {
          setShowWaveStarsInfo(false);
          setSelectedWorldId(null);
          setModal('none');
        };
        const selectedExp = selectedWorldId ? EXPEDITIONS[selectedWorldId] : null;
        const selectedBestWave = selectedWorldId ? (save.expeditionBestWave[selectedWorldId] ?? 0) : 0;
        const chosenWave = selectedWorldId ? (selectedStartWaves[selectedWorldId] ?? 1) : 1;
        const selectedCheckpointSummary =
          selectedWorldId && chosenWave >= 10
            ? getCheckpointBaselineSummary(chosenWave)
            : null;
        const resumable =
          selectedWorldId && save.activeRun && save.activeRun.expeditionId === selectedWorldId
            ? save.activeRun
            : null;
        const formatMult = (m: number) => m.toFixed(2).replace(/\.?0+$/, '');
        const gateBadgeLabelByFaction: Partial<Record<FactionId, string>> = {
          sylvan: 'Elven Gate',
          solar: 'Spartan Gate',
          orcs: 'Orc Gate',
          pyre: 'Wizard Gate',
          crownward: 'Human Gate',
        };

        return (
          <div
            className="modal-backdrop"
            onClick={() => {
              if (startingExpedition) return;
              soundEngine.playUiTap('modal_close');
              closeWorlds();
            }}
          >
            <div
              className={`modal-card ${selectedExp ? 'world-wave-modal' : ''}`}
              style={
                selectedExp
                  ? ({
                      maxWidth: 820,
                      '--world-bg': `url(./sprites/${selectedExp.layout.bgSpriteKey}.webp)`,
                    } as React.CSSProperties)
                  : { maxWidth: 820 }
              }
              onClick={(e) => e.stopPropagation()}
            >
              <div className={`modal-header ${!selectedExp ? 'worlds-modal-header' : ''}`}>
                {selectedExp ? (
                  <div className="wave-header-left">
                    <div>
                      <h2 className="title-serif">{selectedExp.name}</h2>
                      <div className="muted-text">Best Wave: {selectedBestWave} / 100</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-icon btn-info-icon"
                      onClick={() => {
                        soundEngine.playUiTap('modal_open');
                        setShowWaveStarsInfo(true);
                      }}
                      aria-label="Star milestone details"
                      title="Star milestones"
                    >
                      i
                    </button>
                  </div>
                ) : (
                  <div>
                    <h2 className="title-serif">Worlds</h2>
                  </div>
                )}
                <button
                  className="btn btn-icon btn-close"
                  disabled={Boolean(startingExpedition)}
                  onClick={() => {
                    soundEngine.playUiTap('modal_close');
                    closeWorlds();
                  }}
                  aria-label="Close Worlds"
                >
                  ✕
                </button>
              </div>

              <div className="modal-scroll-body" ref={worldsScrollRef}>
              {selectedWorldId === null ? (
                <div className="world-ladder">
                  {[...WORLD_ORDER].reverse().map((expId) => {
                    const exp = EXPEDITIONS[expId];
                    const theme = WORLD_BIOME_THEME[expId];
                    const enemyFaction = FACTION_DEFS[exp.enemyFactionId];
                    const gateBadgeLabel =
                      gateBadgeLabelByFaction[exp.enemyFactionId] ?? `${enemyFaction.name} Gate`;
                    const unlocked = isWorldUnlocked(expId, save.expeditionBestWave);
                    const bestWave = save.expeditionBestWave[expId] ?? 0;
                    const clearedStars = save.expeditionStars[expId] ?? 0;

                    return (
                      <button
                        key={expId}
                        type="button"
                        className={`world-ladder-card ${unlocked ? 'unlocked' : 'locked'}`}
                        disabled={!unlocked}
                        style={
                          {
                            '--world-bg': `url(./sprites/${exp.layout.bgSpriteKey}.webp)`,
                            '--world-accent': theme.accent,
                            '--world-tint': theme.tint,
                            '--world-border': theme.border,
                          } as React.CSSProperties
                        }
                        onClick={() => {
                          soundEngine.playUiTap('tab');
                          setSelectedWorldId(expId);
                        }}
                      >
                        <div className="world-ladder-overlay">
                          <div className="world-ladder-main">
                            <img
                              src={`./sprites/${exp.spriteKey}.webp`}
                              alt={exp.name}
                              className="world-biome-thumb"
                            />
                            <div className="world-ladder-text">
                              <div className="world-ladder-badges">
                                <span
                                  className="world-num-badge"
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                >
                                  <GameIcon id={enemyFaction.icon} size={13} />
                                  <span>{gateBadgeLabel}</span>
                                </span>
                                <span className="world-loot-badge">{formatMult(exp.lootMultiplier)}× Loot</span>
                              </div>
                              <strong style={{ color: 'var(--gold)', fontSize: 16 }}>
                                {exp.name}
                              </strong>
                              <div className="muted-text" style={{ fontSize: 12 }}>
                                {exp.subtitle}
                              </div>
                            </div>
                          </div>

                          <div className="world-ladder-meta">
                            {unlocked ? (
                              <>
                                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#fff6e0' }}>
                                  Best Wave: {bestWave} / 100
                                </div>
                                <div style={{ fontSize: 13, color: 'var(--gold)', letterSpacing: 1 }}>
                                  {'★'.repeat(clearedStars)}
                                  {'☆'.repeat(3 - clearedStars)}
                                </div>
                                <span className="world-play-chip">Play</span>
                              </>
                            ) : (
                              <div className="world-locked-stack">
                                <div className="world-locked-chip">
                                  <GameIcon id="lock" size={18} />
                                  <span>Locked</span>
                                </div>
                                <div className="world-locked-hint">Reach Wave 20 on world below</div>
                              </div>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : selectedExp && selectedWorldId ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div className="wave-grid-label">Select Starting Wave</div>
                    {/* 2x5 Wave Grid (1 + Checkpoints 10..90) */}
                    <div className="checkpoint-grid">
                      {WAVE_START_OPTIONS.map((w) => {
                        const unlocked = w === 1 || selectedBestWave >= w;
                        const selected = chosenWave === w;
                        return (
                          <button
                            key={w}
                            type="button"
                            aria-pressed={selected}
                            className={`btn checkpoint-cell ${unlocked ? 'unlocked' : ''} ${
                              selected ? 'selected' : ''
                            }`}
                            disabled={!unlocked}
                            onClick={() => {
                              soundEngine.playUiTap('tab');
                              setSelectedStartWaves((prev) => ({ ...prev, [selectedWorldId]: w }));
                            }}
                          >
                            {unlocked ? (
                              w
                            ) : (
                              <>
                                <GameIcon id="lock" size={14} />
                                <span>{w}</span>
                              </>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {selectedCheckpointSummary && (
                      <div className="checkpoint-shortcut-note">
                        Headstart Baseline: <strong>{selectedCheckpointSummary.label}</strong>
                      </div>
                    )}
                  </div>
              ) : null}
              </div>

              {selectedExp && selectedWorldId && (
                <div className="modal-footer">
                  <div className="wave-picker-actions">
                    <button
                      type="button"
                      className="btn btn-worlds-back"
                      disabled={Boolean(startingExpedition)}
                      onClick={() => {
                        soundEngine.playUiTap('tab');
                        setShowWaveStarsInfo(false);
                        setSelectedWorldId(null);
                      }}
                    >
                      ‹ All Worlds
                    </button>
                    {resumable && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={Boolean(startingExpedition)}
                        onClick={() => {
                          if (startingExpedition) return;
                          if (isDeckIncomplete) {
                            soundEngine.playDeny();
                            closeWorlds();
                            setShowIncompleteDeckPrompt(true);
                            return;
                          }
                          onStartExpedition(
                            selectedWorldId,
                            resumable.waveNumber,
                            resumable
                          );
                        }}
                      >
                        {startingExpedition
                          ? 'Preparing...'
                          : `Resume (Wave: ${resumable.waveNumber})`}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-green"
                      disabled={Boolean(startingExpedition)}
                      onClick={() => {
                        if (startingExpedition) return;
                        if (isDeckIncomplete) {
                          soundEngine.playDeny();
                          closeWorlds();
                          setShowIncompleteDeckPrompt(true);
                          return;
                        }
                        onStartExpedition(selectedWorldId, chosenWave, null);
                      }}
                    >
                      {startingExpedition ? 'Preparing...' : `Start (Wave: ${chosenWave})`}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {showWaveStarsInfo && selectedExp && (
              <div
                className="armory-info-backdrop"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowWaveStarsInfo(false);
                }}
              >
                <div
                  className="armory-info-popup card-panel"
                  onClick={(e) => e.stopPropagation()}
                  role="dialog"
                  aria-modal="true"
                >
                  <div className="modal-header" style={{ marginBottom: 10 }}>
                    <h3 className="title-serif" style={{ color: 'var(--gold)' }}>
                      Star Milestones
                    </h3>
                    <button
                      type="button"
                      className="btn btn-icon btn-close"
                      onClick={() => setShowWaveStarsInfo(false)}
                      aria-label="Close star milestones"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="wave-stars-list">
                    <div className={`wave-star-row ${selectedBestWave >= 20 ? 'earned' : ''}`}>
                      <span className="wave-star-glyph">★</span>
                      <div>
                        <strong>Wave 20</strong>
                        <div className="muted-text">
                          {selectedWorldId === 'wizard_ember_spire'
                            ? '+250 Kingdom Score'
                            : 'Unlocks next World · +250 Score'}
                        </div>
                      </div>
                    </div>
                    <div className={`wave-star-row ${selectedBestWave >= 50 ? 'earned' : ''}`}>
                      <span className="wave-star-glyph">★★</span>
                      <div>
                        <strong>Wave 50</strong>
                        <div className="muted-text">+250 Kingdom Score</div>
                      </div>
                    </div>
                    <div className={`wave-star-row ${selectedBestWave >= 100 ? 'earned' : ''}`}>
                      <span className="wave-star-glyph">★★★</span>
                      <div>
                        <strong>Wave 100</strong>
                        <div className="muted-text">World Clear · +250 Kingdom Score</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Incomplete Deck Gate Prompt (7A) */}
      {showIncompleteDeckPrompt && (
        <div
          className="modal-backdrop"
          onClick={() => {
            soundEngine.playUiTap('modal_close');
            setShowIncompleteDeckPrompt(false);
          }}
        >
          <div
            className="modal-card incomplete-deck-modal"
            style={{ maxWidth: 420 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="modal-header">
              <h2 className="title-serif" style={{ fontSize: 20 }}>
                Deck Incomplete ({save.equippedDeck.length}/{requiredDeckSize})
              </h2>
              <button
                type="button"
                className="btn btn-icon btn-close"
                aria-label="Close Incomplete Deck prompt"
                onClick={() => {
                  soundEngine.playUiTap('modal_close');
                  setShowIncompleteDeckPrompt(false);
                }}
              >
                ✕
              </button>
            </div>
            <div className="modal-scroll-body">
              <p className="muted-text" style={{ fontSize: 13.5, lineHeight: 1.5, margin: 0 }}>
                Add <strong>{missingDeckCards}</strong> more unlocked{' '}
                {missingDeckCards === 1 ? 'card' : 'cards'} to fill your deck before entering
                battle. You can pick them manually in the Deckbuilder or auto-fill now.
              </p>
            </div>
            <div className="modal-footer incomplete-deck-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  soundEngine.playUiTap('modal_open');
                  setShowIncompleteDeckPrompt(false);
                  onOpenCardsModal?.();
                  setModal('cards');
                }}
              >
                Open Deckbuilder
              </button>
              <button
                type="button"
                className="btn btn-green"
                onClick={() => {
                  onAutoFillDeck();
                  setShowIncompleteDeckPrompt(false);
                  setSelectedWorldId(null);
                  setModal('expeditions');
                }}
              >
                Auto-Fill ({requiredDeckSize}/{requiredDeckSize})
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  soundEngine.playUiTap('modal_close');
                  setShowIncompleteDeckPrompt(false);
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
