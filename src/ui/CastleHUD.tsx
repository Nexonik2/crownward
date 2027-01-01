import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import {
  ARCHETYPE_SYNERGY_DEFS,
  ArchetypeId,
  ASCENDED_PERK_DEFS,
  canAwakenCard,
  CARD_AWAKENING_COST,
  CARD_DEFS,
  CardDef,
  CardPrimaryRole,
  CASTLE_BUILDINGS,
  COMMANDER_DEFS,
  computeArchetypeSynergies,
  computeDeckSynergies,
  EXPEDITIONS,
  FACTION_DEFS,
  FACTION_MASTERY_DEFS,
  formatCompactNumber,
  getCardStatsAtLevel,
  getCardUpgradeCostWithDiscount,
  getCastleBuildingSpriteKey,
  getCheckpointBaselineSummary,
  getEffectiveCardDisplay,
  getRelicDefById,
  getRelicsForWorld,
  isBuildingUnlocked,
  isCardAwakened,
  isWorldUnlocked,
  PRESTIGE_HALL_CARDS,
  RELIC_DEFS,
  RelicDef,
  RESOURCE_META,
  ROLE_META,
  ROYAL_BLESSINGS,
  ROYAL_KITS,
  ROYAL_TRADER_OFFERS,
  TRAIT_META,
  WORLD_ORDER,
} from '../game/data';
import { drawMonarchWithWeapon, drawReadyCommanderSprite } from '../game/monarchRenderer';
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
  getMaxEquippedRelics,
  getRequiredDeckSize,
  MAX_DECK_SIZE,
  MonarchGender,
  RelicId,
  ResourceKey,
  Resources,
  RoyalKitId,
  SaveDataV1,
  SavedRunCheckpoint,
} from '../game/saveSchema';
import { spriteRegistry, WORLD_THUMB_KEYS } from '../game/sprites';
import { renderHighlightedDecreeDesc } from './decreeKeywords';
import { CardPortrait, CommanderPortrait } from './Portraits';
import { FactionManaBadge } from './FactionManaBadge';
import { GameIcon, WebpGameIconId } from './GameIcon';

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

const CommanderSpotlightPreview: React.FC<{
  commanderId: CommanderId;
  gender: MonarchGender;
  kitId: RoyalKitId;
}> = ({ commanderId, gender, kitId }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevCommanderRef = useRef<CommanderId>(commanderId);
  const prevGenderRef = useRef<MonarchGender>(gender);
  const prevKitRef = useRef<RoyalKitId>(kitId);
  const dropSwapTimerRef = useRef(0);
  const kitSwapTimerRef = useRef(0);
  const cmdDef = COMMANDER_DEFS[commanderId];
  const readyKey = commanderId === 'monarch' ? `${gender}_${kitId}_ready` : cmdDef.readySpriteKey;
  const [readyLoaded, setReadyLoaded] = useState<boolean>(() => {
    if (commanderId === 'monarch') return true;
    const img = readyKey ? spriteRegistry.get(readyKey) : undefined;
    return Boolean(img && img.width > 0 && img.height > 0);
  });

  useEffect(() => {
    if (commanderId === 'monarch') {
      setReadyLoaded(true);
      return;
    }
    const img = readyKey ? spriteRegistry.get(readyKey) : undefined;
    if (img && img.width > 0 && img.height > 0) {
      setReadyLoaded(true);
      return;
    }
    setReadyLoaded(false);
    if (!readyKey) return;
    let cancelled = false;
    void spriteRegistry.preloadKeys([readyKey]).then(() => {
      if (cancelled) return;
      const loaded = spriteRegistry.get(readyKey);
      if (loaded && loaded.width > 0 && loaded.height > 0) {
        setReadyLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [commanderId, readyKey]);

  useEffect(() => {
    const cmdChanged = prevCommanderRef.current !== commanderId;
    const genderChanged = prevGenderRef.current !== gender;
    const kitChanged = prevKitRef.current !== kitId;
    prevCommanderRef.current = commanderId;
    prevGenderRef.current = gender;
    prevKitRef.current = kitId;

    if (cmdChanged || (commanderId === 'monarch' && genderChanged)) {
      dropSwapTimerRef.current = 0.28;
      kitSwapTimerRef.current = 0;
    } else if (commanderId === 'monarch' && kitChanged) {
      kitSwapTimerRef.current = 0.32;
    }
  }, [commanderId, gender, kitId]);

  useEffect(() => {
    if (commanderId !== 'monarch' && !readyLoaded) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    const accentGlow =
      commanderId === 'monarch'
        ? 'rgba(255, 213, 79, 0.22)'
        : `${FACTION_DEFS[cmdDef.factionId].accentColor}38`;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;
      if (dropSwapTimerRef.current > 0) {
        dropSwapTimerRef.current = Math.max(0, dropSwapTimerRef.current - dt);
      }
      if (kitSwapTimerRef.current > 0) {
        kitSwapTimerRef.current = Math.max(0, kitSwapTimerRef.current - dt);
      }

      const w = canvas.width;
      const h = canvas.height;
      const anchorX = w * 0.48;
      const footY = h * 0.87;
      ctx.clearRect(0, 0, w, h);

      const bgGrad = ctx.createRadialGradient(w / 2, h * 0.65, 8, w / 2, h * 0.55, w * 0.55);
      bgGrad.addColorStop(0, accentGlow);
      bgGrad.addColorStop(1, 'rgba(22, 18, 22, 0)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      let dropOffsetY = 0;
      let squashX = 1;
      let squashY = 1;
      let shimmerProgress = 0;

      const gTimer = dropSwapTimerRef.current;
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

      if (commanderId === 'monarch') {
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
      } else if (readyKey) {
        const readySprite = spriteRegistry.get(readyKey);
        if (readySprite && readySprite.width > 0 && readySprite.height > 0) {
          const sfx = cmdDef.keepAttack?.sfx;
          const recoilStyle =
            sfx === 'heavy_slash' || sfx === 'boulder'
              ? 'heavy'
              : sfx === 'arcane' || sfx === 'fire'
              ? 'caster'
              : 'crossbow';
          drawReadyCommanderSprite(ctx, readySprite, {
            cacheKey: readyKey,
            x: anchorX,
            footY,
            drawSize: 84,
            facingLeft: false,
            elapsed,
            attackProgress: 0,
            shadowScale: 1.35,
            dropOffsetY,
            squashX,
            squashY,
            shimmerProgress,
            recoilStyle,
          });
        }
      }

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
  }, [commanderId, gender, kitId, readyLoaded, readyKey, cmdDef]);

  if (commanderId !== 'monarch' && !readyLoaded) {
    return (
      <div className="hero-spotlight-portrait-box">
        <CommanderPortrait commanderId={commanderId} size={84} />
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      width={160}
      height={128}
      className="commander-spotlight-canvas"
      aria-label={
        commanderId === 'monarch'
          ? `${gender} holding ${ROYAL_KITS[kitId].name}`
          : cmdDef.name
      }
    />
  );
};

interface CastleHUDProps {
  save: SaveDataV1;
  selectedBuilding: CastleBuildingId | null;
  selectedLockedFaction?: FactionId | null;
  selectedFactionHall?: FactionId | null;
  openCardsFactionReq?: { faction: FactionId; nonce: number } | null;
  audioMuted?: boolean;
  musicMuted?: boolean;
  sfxMuted?: boolean;
  musicVolume?: number;
  sfxVolume?: number;
  ytAudioEnabled?: boolean;
  canFullscreen?: boolean;
  isFullscreen?: boolean;
  startingExpedition?: boolean;
  onToggleFullscreen?: () => void;
  onToggleAudio?: () => void;
  onToggleMusicMuted?: () => void;
  onToggleSfxMuted?: () => void;
  onSetMusicVolume?: (v: number) => void;
  onSetSfxVolume?: (v: number) => void;
  onDismissCastleHint?: () => void;
  onCompleteTutorial?: () => void;
  onOpenHowToPlay?: () => void;
  onRequestResetProgress?: () => void;
  onOpenCardsModal?: () => void;
  onOpenArmoryModal?: () => void;
  onToggleGender: (gender: MonarchGender) => void;
  onUpgradeBuilding: (id: CastleBuildingId) => void;
  onSelectFactionHall?: (factionId: FactionId | null) => void;
  onUpgradeFactionMastery?: (factionId: FactionId) => void;
  onTradeResource?: (offerId: string, multiplier: 1 | 5) => void;
  onEquipRelic?: (relicId: string) => void;
  onUpgradeRelic?: (relicId: string) => void;
  onSelectKit: (kitId: RoyalKitId) => void;
  onToggleBlessing: (blessingId: string) => void;
  onSelectCommander: (commanderId: CommanderId) => void;
  onUnlockCard: (cardId: CardId) => void;
  onUpgradeCard: (cardId: CardId) => void;
  onAwakenCard?: (cardId: CardId) => void;
  onSwitchCardAspect?: (cardId: CardId, aspect: 'A' | 'B') => void;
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

const WORLD_BIOME_THEME: Record<
  ExpeditionId,
  { accent: string; tint: string; border: string }
> = {
  elven_greatwood: {
    accent: '#34d399',
    tint: 'rgba(26, 118, 82, 0.34)',
    border: 'rgba(52, 211, 153, 0.72)',
  },
  spartan_sun_gorge: {
    accent: '#f5b942',
    tint: 'rgba(155, 96, 22, 0.34)',
    border: 'rgba(245, 185, 66, 0.72)',
  },
  orc_war_marsh: {
    accent: '#c8523b',
    tint: 'rgba(128, 44, 30, 0.38)',
    border: 'rgba(200, 82, 59, 0.75)',
  },
  wizard_ember_spire: {
    accent: '#b388ff',
    tint: 'rgba(84, 48, 156, 0.36)',
    border: 'rgba(179, 136, 255, 0.75)',
  },
};

type DeckFilterTab = 'all' | 'deck' | FactionId;
type RoleFilter = 'all' | CardPrimaryRole;
type CardViewMode = 'simple' | 'stats';
type CardSortBy = 'default' | 'mana_asc' | 'dps_desc' | 'hp_desc' | 'upgradeable';
type TableSortKey =
  | 'name'
  | 'mana'
  | 'hp'
  | 'armor'
  | 'effHp'
  | 'dps'
  | 'dmg'
  | 'atkSpd'
  | 'speed'
  | 'range';

const ROLE_FILTER_OPTIONS: Array<{ id: RoleFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'tank', label: 'Tank' },
  { id: 'swarm', label: 'Swarm' },
  { id: 'ranged', label: 'Ranged' },
  { id: 'striker', label: 'Striker' },
  { id: 'support', label: 'Support' },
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

function getCardRoleCategory(cardId: CardId): CardPrimaryRole {
  return CARD_DEFS[cardId].primaryRole;
}

function getCardRoleIcon(def: CardDef): WebpGameIconId {
  return ROLE_META[def.primaryRole].icon;
}

export function getShortRoleLabel(def: CardDef): string {
  return def.roleTag.replace(/\s*×\d+\s*$/, '').trim();
}

function getDynamicRoleTag(def: CardDef, spawnCount: number): string {
  if (def.kind === 'unit' && /×\d+\s*$/.test(def.roleTag)) {
    return def.roleTag.replace(/×\d+\s*$/, `×${spawnCount}`);
  }
  return def.roleTag;
}

function formatCommanderActiveDesc(desc: string, abilityName: string): string {
  const trimmed = desc.trim();
  const escaped = abilityName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const onCastRe = new RegExp(`^${escaped}\\s*\\(On Cast\\):\\s*`, 'i');
  if (onCastRe.test(trimmed)) {
    return trimmed.replace(onCastRe, 'On Cast: ');
  }
  const plainRe = new RegExp(`^${escaped}:\\s*`, 'i');
  if (plainRe.test(trimmed)) {
    return trimmed.replace(plainRe, '');
  }
  return trimmed;
}

interface CardTelemetry {
  stats: ReturnType<typeof getCardStatsAtLevel>;
  isCombatActive: boolean;
  isNonCombatBuilding: boolean;
  isHealer: boolean;
  isSapper: boolean;
  unitCount: number;
  totalHp: number;
  totalDmg: number;
  perModelHp: number;
  perModelDmg: number;
  dmgLabel: string;
  dpsLabel: string;
  atkSpd: number | null;
  dps: number | null;
  dpsSortValue: number;
  hpSortValue: number;
  armorPct: number;
  effectiveHp: number;
  effHpPerMana: number | null;
  hpPerMana: number | null;
  dpsPerMana: number | null;
  speedNum: number | null;
  rangeNum: number | null;
  hpDisplay: string;
  dmgDisplay: string;
  atkSpdDisplay: string;
  dpsDisplay: string;
  armorDisplay: string;
  effHpDisplay: string;
  speedDisplay: string;
  rangeDisplay: string;
  hpPerManaDisplay: string;
  dpsPerManaDisplay: string;
}

const RELIC_CATALYST_MAP = new Map<
  string,
  { cardId: CardId; baseName: string; ascendedName: string }
>(
  ALL_CARD_IDS.flatMap((cid) => {
    const def = CARD_DEFS[cid];
    if (!def.ascended) return [];
    return [
      [
        def.ascended.pairedRelicId,
        {
          cardId: cid,
          baseName: def.name,
          ascendedName: def.ascended.name,
        },
      ] as const,
    ];
  })
);

function getCardTelemetry(
  cardId: CardId,
  level: number,
  opts?: { awakened?: boolean; aspect?: 'A' | 'B' }
): CardTelemetry {
  const def = CARD_DEFS[cardId];
  const baseStats = getCardStatsAtLevel(cardId, level);
  const awakened = Boolean(opts?.awakened && def.ascended);
  const stats = awakened
    ? {
        ...baseStats,
        hp: Math.round(baseStats.hp * 1.14),
        damage: Math.round(baseStats.damage * 1.12),
      }
    : baseStats;
  const isSapper = Boolean(def.isSapper);
  const isNonCombatBuilding =
    def.kind === 'building' &&
    (def.buildingKind === 'spawner' || def.buildingKind === 'manawell');
  const isCombatActive =
    !isSapper &&
    (def.kind === 'unit' || (def.kind === 'building' && !isNonCombatBuilding)) &&
    stats.attackCooldown > 0;
  const isHealer = Boolean(def.isHealer);
  const atkSpd = isCombatActive ? 1 / stats.attackCooldown : null;
  const unitCount = def.kind === 'unit' ? stats.spawnCount : 1;
  const totalHp = def.kind === 'spell' ? 0 : stats.hp * unitCount;
  const totalDmg = isNonCombatBuilding ? 0 : stats.damage * unitCount;
  const dps =
    isCombatActive && atkSpd !== null
      ? (stats.damage / stats.attackCooldown) * unitCount
      : null;
  const armorPct = def.kind === 'spell' ? 0 : Math.max(0, Math.min(0.65, stats.armorPct));
  const effectiveHp =
    def.kind === 'spell'
      ? 0
      : armorPct > 0
      ? Math.round(totalHp / (1 - armorPct))
      : totalHp;
  const effHpPerMana =
    def.kind === 'spell' ? null : effectiveHp / Math.max(1, def.manaCost);
  const dpsSortValue = isSapper ? totalDmg : dps ?? 0;
  const hpSortValue = armorPct > 0 ? effectiveHp : totalHp;
  const hpPerMana =
    def.kind === 'spell'
      ? null
      : (armorPct > 0 ? effectiveHp : totalHp) / Math.max(1, def.manaCost);
  const dpsPerMana = isSapper
    ? null
    : dps !== null
    ? dps / Math.max(1, def.manaCost)
    : null;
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
    isHealer,
    isSapper,
    unitCount,
    totalHp,
    totalDmg,
    perModelHp: stats.hp,
    perModelDmg: stats.damage,
    dmgLabel: isSapper ? 'Blast DMG' : isHealer ? 'Heal' : 'DMG',
    dpsLabel: isSapper ? 'Blast' : isHealer ? 'HPS' : 'DPS',
    atkSpd,
    dps,
    dpsSortValue,
    hpSortValue,
    armorPct,
    effectiveHp,
    effHpPerMana,
    hpPerMana,
    dpsPerMana,
    speedNum,
    rangeNum,
    hpDisplay: def.kind === 'spell' ? '—' : String(totalHp),
    dmgDisplay: isNonCombatBuilding ? '—' : String(totalDmg),
    atkSpdDisplay: atkSpd !== null ? `${atkSpd.toFixed(2)}/s` : '—',
    dpsDisplay: isSapper
      ? String(totalDmg)
      : dps !== null
      ? String(Math.round(dps))
      : '—',
    armorDisplay: armorPct > 0 ? `${Math.round(armorPct * 100)}%` : '—',
    effHpDisplay: def.kind === 'spell' ? '—' : String(effectiveHp),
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
  selectedFactionHall = null,
  openCardsFactionReq,
  audioMuted,
  musicMuted,
  sfxMuted,
  musicVolume,
  sfxVolume,
  ytAudioEnabled = true,
  canFullscreen = false,
  isFullscreen = false,
  startingExpedition = false,
  onToggleFullscreen,
  onToggleAudio,
  onToggleMusicMuted,
  onToggleSfxMuted,
  onSetMusicVolume,
  onSetSfxVolume,
  onDismissCastleHint,
  onCompleteTutorial,
  onOpenHowToPlay,
  onRequestResetProgress,
  onOpenCardsModal,
  onOpenArmoryModal,
  onToggleGender,
  onUpgradeBuilding,
  onSelectFactionHall,
  onUpgradeFactionMastery,
  onTradeResource,
  onEquipRelic,
  onUpgradeRelic,
  onSelectKit,
  onToggleBlessing,
  onSelectCommander,
  onUnlockCard,
  onUpgradeCard,
  onAwakenCard,
  onSwitchCardAspect,
  onToggleDeckCard,
  onAutoFillDeck,
  onStartExpedition,
  onDismissLockedFaction,
  onConsumeOpenCardsReq,
  onSelectBuilding,
}) => {
  const [modal, setModal] = useState<'none' | 'armory' | 'cards' | 'expeditions' | 'museum'>('none');
  const [museumTab, setMuseumTab] = useState<'relics' | 'codex'>('relics');
  const [treasuryTab, setTreasuryTab] = useState<'upgrade' | 'trader'>('upgrade');
  const [openDockSynergyFaction, setOpenDockSynergyFaction] = useState<FactionId | null>(null);
  const [openDockArchetype, setOpenDockArchetype] = useState<ArchetypeId | null>(null);
  const [audioPopoverOpen, setAudioPopoverOpen] = useState(false);
  const audioWrapRef = useRef<HTMLDivElement | null>(null);
  const lastHandledCardsReqNonceRef = useRef<number>(0);
  const [deckFilterTab, setDeckFilterTab] = useState<DeckFilterTab>('all');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [viewMode, setViewMode] = useState<CardViewMode>('simple');
  const [sortBy, setSortBy] = useState<CardSortBy>('default');
  const [tableSort, setTableSort] = useState<{ key: TableSortKey; dir: 'asc' | 'desc' } | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState<CardId[]>([]);
  const [cardInfoId, setCardInfoId] = useState<CardId | null>(null);
  const [selectedWorldId, setSelectedWorldId] = useState<ExpeditionId | null>(null);
  const [selectedMuseumRelicId, setSelectedMuseumRelicId] = useState<RelicId | null>(null);
  const [selectedCodexPerkId, setSelectedCodexPerkId] = useState<string | null>(null);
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
    setTreasuryTab('upgrade');
  }, [selectedBuilding, selectedFactionHall]);

  useEffect(() => {
    if (modal !== 'cards') {
      setCompareMode(false);
      setCompareIds([]);
      setCardInfoId(null);
      setTableSort(null);
      setOpenDockSynergyFaction(null);
      setOpenDockArchetype(null);
    }
    if (modal !== 'expeditions' || selectedWorldId === null) {
      setShowWaveStarsInfo(false);
    }
    if (modal !== 'museum') {
      setSelectedMuseumRelicId(null);
      setSelectedCodexPerkId(null);
    }
  }, [modal, selectedWorldId]);

  useEffect(() => {
    if (!openDockSynergyFaction && !openDockArchetype) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target?.closest('.mini-deck-synergies, .dock-synergy-popover')) {
        setOpenDockSynergyFaction(null);
        setOpenDockArchetype(null);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [openDockSynergyFaction, openDockArchetype]);

  useEffect(() => {
    if (modal === 'none') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (cardInfoId !== null) {
        setCardInfoId(null);
        return;
      }
      if (openDockSynergyFaction !== null || openDockArchetype !== null) {
        setOpenDockSynergyFaction(null);
        setOpenDockArchetype(null);
        return;
      }
      if (showWaveStarsInfo) {
        setShowWaveStarsInfo(false);
        return;
      }
      if (selectedMuseumRelicId !== null) {
        setSelectedMuseumRelicId(null);
        return;
      }
      if (selectedCodexPerkId !== null) {
        setSelectedCodexPerkId(null);
        return;
      }
      setSelectedWorldId(null);
      setModal('none');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    modal,
    cardInfoId,
    openDockSynergyFaction,
    openDockArchetype,
    showWaveStarsInfo,
    selectedMuseumRelicId,
    selectedCodexPerkId,
  ]);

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
  const effectiveMusicVolume =
    !ytAudioEnabled
      ? 0
      : musicVolume ?? (effectiveMusicMuted ? 0 : save.musicVolume ?? 1);
  const effectiveSfxVolume =
    !ytAudioEnabled
      ? 0
      : sfxVolume ?? (effectiveSfxMuted ? 0 : save.sfxVolume ?? 1);
  const musicPct = Math.round(Math.max(0, Math.min(1, effectiveMusicVolume)) * 100);
  const sfxPct = Math.round(Math.max(0, Math.min(1, effectiveSfxVolume)) * 100);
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
    if (lv >= 5 || lv >= maxCardLevelByWC) {
      return canAwakenCard(cardId, save).eligible;
    }
    const cost = getCardUpgradeCostWithDiscount(cardId, lv, save);
    return (
      Boolean(cost) &&
      save.resources.coins >= cost!.coins &&
      save.resources.gems >= cost!.gems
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
  const ownedRelicsMap = save.ownedRelics ?? {};
  const equippedRelicsList = save.equippedRelics ?? [];
  const maxEquippedRelics = getMaxEquippedRelics(save.castleLevels.keep);
  const ownedRelicIds = Object.keys(ownedRelicsMap);
  const hasActionableMuseum =
    (equippedRelicsList.length < maxEquippedRelics &&
      ownedRelicIds.some((id) => !equippedRelicsList.includes(id))) ||
    RELIC_DEFS.some((relic) => {
      const lv = ownedRelicsMap[relic.id] ?? 0;
      if (lv <= 0 || lv >= relic.maxLevel) return false;
      const cost = relic.upgradeCosts[lv - 1];
      return Boolean(cost && canAfford(save.resources, cost));
    });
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
              aria-label="Settings & Guide"
              title="Settings & Guide"
            >
              <GameIcon id="gear" size={18} />
            </button>
            {audioPopoverOpen && (
              <>
                <div
                  className="castle-audio-backdrop"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setAudioPopoverOpen(false)}
                />
                <div className="castle-audio-popover card-panel" role="dialog" aria-label="Settings & Guide">
                  <div className="castle-audio-popover-header">
                    <div className="castle-audio-popover-title">Settings &amp; Guide</div>
                    <button
                      type="button"
                      className="btn btn-icon btn-close castle-audio-close"
                      aria-label="Close settings"
                      onClick={() => {
                        soundEngine.playUiTap('modal_close');
                        setAudioPopoverOpen(false);
                      }}
                    >
                      ✕
                    </button>
                  </div>
                  <div className="audio-slider-row">
                    <button
                      type="button"
                      className={`btn btn-icon audio-mute-btn ${effectiveMusicMuted ? 'is-muted' : 'btn-primary'}`}
                      aria-pressed={!effectiveMusicMuted}
                      aria-label={effectiveMusicMuted ? 'Unmute Music' : 'Mute Music'}
                      disabled={!ytAudioEnabled}
                      onClick={() => handleMusicToggle?.()}
                    >
                      <GameIcon id={effectiveMusicMuted ? 'audio_off' : 'audio_on'} size={15} />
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
                      onChange={(e) => onSetMusicVolume?.(Number(e.target.value) / 100)}
                    />
                    <span className="audio-slider-pct">
                      {!ytAudioEnabled ? 'YT Off' : `${musicPct}%`}
                    </span>
                  </div>
                  <div className="audio-slider-row">
                    <button
                      type="button"
                      className={`btn btn-icon audio-mute-btn ${effectiveSfxMuted ? 'is-muted' : 'btn-primary'}`}
                      aria-pressed={!effectiveSfxMuted}
                      aria-label={effectiveSfxMuted ? 'Unmute SFX' : 'Mute SFX'}
                      disabled={!ytAudioEnabled}
                      onClick={() => handleSfxToggle?.()}
                    >
                      <GameIcon id={effectiveSfxMuted ? 'audio_off' : 'audio_on'} size={15} />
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
                      onChange={(e) => onSetSfxVolume?.(Number(e.target.value) / 100)}
                    />
                    <span className="audio-slider-pct">
                      {!ytAudioEnabled ? 'YT Off' : `${sfxPct}%`}
                    </span>
                  </div>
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
                {selectedBuilding === 'treasury' && (
                  <div className="segmented-toggle treasury-drawer-tabs" role="tablist" aria-label="Royal Treasury views">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={treasuryTab === 'upgrade'}
                      className={`seg-btn ${treasuryTab === 'upgrade' ? 'active' : ''}`}
                      onClick={() => {
                        soundEngine.playUiTap('tab');
                        setTreasuryTab('upgrade');
                      }}
                    >
                      Upgrade
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={treasuryTab === 'trader'}
                      className={`seg-btn ${treasuryTab === 'trader' ? 'active' : ''}`}
                      onClick={() => {
                        soundEngine.playUiTap('tab');
                        setTreasuryTab('trader');
                      }}
                    >
                      Royal Trader
                    </button>
                  </div>
                )}

                {selectedBuilding === 'treasury' && treasuryTab === 'trader' ? (
                  <div className="royal-trader-panel">
                    <div className="muted-text" style={{ fontSize: 11.5, marginBottom: 6 }}>
                      Exchange surplus materials at the Royal Treasury.
                    </div>
                    <div className="royal-trader-list">
                      {ROYAL_TRADER_OFFERS.map((offer) => {
                        const have = save.resources[offer.costKey];
                        const canTrade1 = have >= offer.costAmount;
                        const canTrade5 = have >= offer.costAmount * 5;
                        return (
                          <div key={offer.id} className="royal-trader-row">
                            <div className="royal-trader-info">
                              <div className="royal-trader-label">{offer.label}</div>
                              <div className="royal-trader-exchange">
                                <span
                                  className={`cost-chip trader-chip ${canTrade1 ? '' : 'missing'}`}
                                  title={`${offer.costAmount.toLocaleString()} ${RESOURCE_META[offer.costKey].label} (Have ${have.toLocaleString()})`}
                                >
                                  <GameIcon id={RESOURCE_META[offer.costKey].icon} size={13} />
                                  <span>{offer.costAmount.toLocaleString()}</span>
                                </span>
                                <span className="trader-arrow" aria-hidden="true">→</span>
                                <span
                                  className="cost-chip trader-chip gain"
                                  title={`+${offer.gainAmount.toLocaleString()} ${RESOURCE_META[offer.gainKey].label}`}
                                >
                                  <GameIcon id={RESOURCE_META[offer.gainKey].icon} size={13} />
                                  <span>+{offer.gainAmount.toLocaleString()}</span>
                                </span>
                              </div>
                            </div>
                            <div className="royal-trader-btns">
                              <button
                                type="button"
                                className="btn btn-primary trader-trade-btn"
                                disabled={!canTrade1}
                                title={`Trade ${offer.costAmount.toLocaleString()} ${RESOURCE_META[offer.costKey].label} for ${offer.gainAmount.toLocaleString()} ${RESOURCE_META[offer.gainKey].label}`}
                                onClick={() => onTradeResource?.(offer.id, 1)}
                              >
                                1×
                              </button>
                              <button
                                type="button"
                                className="btn btn-green trader-trade-btn"
                                disabled={!canTrade5}
                                title={`Trade ${(offer.costAmount * 5).toLocaleString()} ${RESOURCE_META[offer.costKey].label} for ${(offer.gainAmount * 5).toLocaleString()} ${RESOURCE_META[offer.gainKey].label}`}
                                onClick={() => onTradeResource?.(offer.id, 5)}
                              >
                                5×
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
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
                                  title={`${RESOURCE_META[k].label}: ${save.resources[k].toLocaleString()} / ${bNextCost[k].toLocaleString()}`}
                                >
                                  <GameIcon id={RESOURCE_META[k].icon} size={15} /> {bNextCost[k].toLocaleString()}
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
                                onSelectFactionHall?.(null);
                                setSelectedWorldId(null);
                                setModal('expeditions');
                              }}
                            >
                              <span className="deficit-need-group">
                                <span>Need</span>
                                {missingResources.map((m) => (
                                  <span key={m.key} className="deficit-res-item">
                                    <GameIcon id={RESOURCE_META[m.key].icon} size={14} /> {m.missing.toLocaleString()}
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

                    {selectedBuilding === 'keep' && (
                      <button
                        type="button"
                        className="btn btn-primary keep-museum-cta"
                        onClick={() => {
                          soundEngine.playUiTap('modal_open');
                          setMuseumTab('relics');
                          setModal('museum');
                        }}
                      >
                        <GameIcon id="trophy" size={16} />
                        <span>Open Royal Museum</span>
                      </button>
                    )}

                    {selectedBuilding === 'spire' && (
                      <div className="spire-blessings-box">
                        <div className="spire-blessings-count">
                          <GameIcon id="spark" size={14} />
                          <span>
                            Equipped Blessings:{' '}
                            <strong>
                              {save.equippedBlessings.length}/{maxBlessingSlots}
                            </strong>
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary spire-blessings-cta"
                          onClick={() => {
                            soundEngine.playUiTap('modal_open');
                            onOpenArmoryModal?.();
                            setModal('armory');
                            requestAnimationFrame(() => {
                              requestAnimationFrame(() => {
                                document
                                  .getElementById('commanders-blessings-section')
                                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              });
                            });
                          }}
                        >
                          <GameIcon id="spark" size={15} />
                          <span>Manage Arcane Blessings</span>
                        </button>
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
              </>
            )}
          </div>
        ) : selectedFactionHall ? (() => {
          const fDefHall = FACTION_DEFS[selectedFactionHall];
          const masteryDef = FACTION_MASTERY_DEFS[selectedFactionHall];
          const masteryLv = save.factionMasteryLevels?.[selectedFactionHall] ?? 1;
          const nextCost =
            masteryLv < masteryDef.maxLevel ? masteryDef.upgradeCosts[masteryLv - 1] : null;
          const affordable = nextCost ? canAfford(save.resources, nextCost) : false;
          const factionAscended = ASCENDED_PERK_DEFS.filter(
            (p) => p.factionId === selectedFactionHall || p.secondaryFactionId === selectedFactionHall
          );
          const discoveredSet = new Set(save.discoveredAscendedIds ?? []);
          const prestigeCardId = PRESTIGE_HALL_CARDS[selectedFactionHall];
          const prestigeDef = CARD_DEFS[prestigeCardId];
          const prestigeUnlocked =
            masteryLv >= 4 || save.unlockedCards.includes(prestigeCardId);

          return (
            <div className={`card-panel building-drawer faction-hall-drawer faction-frame-${selectedFactionHall} pointer-auto`}>
              <div className="building-header">
                <div
                  className="faction-hall-icon-box"
                  style={{ borderColor: fDefHall.accentColor }}
                >
                  <GameIcon id={fDefHall.icon} size={32} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h3 className="title-serif" style={{ fontSize: 16, color: fDefHall.textColor }}>
                    {masteryDef.hallName}
                  </h3>
                  <div className="muted-text">
                    Mastery Lv.{masteryLv}/{masteryDef.maxLevel} · {masteryDef.passiveName}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-icon btn-close"
                  onClick={() => {
                    soundEngine.playUiTap('modal_close');
                    onSelectFactionHall?.(null);
                  }}
                  aria-label="Close faction hall details"
                >
                  ✕
                </button>
              </div>

              <div className="faction-hall-scroll">
                <div className="muted-text" style={{ color: '#f5e8c9', marginBottom: 6 }}>
                  {stripLevelPrefix(masteryDef.levelDescriptions[masteryLv - 1])}
                </div>

                {nextCost ? (
                  <div className="faction-hall-upgrade-box">
                    <div className="muted-text" style={{ color: '#9ee8b5', fontSize: 11.5 }}>
                      Next (Lv.{masteryLv + 1}): {stripLevelPrefix(masteryDef.levelDescriptions[masteryLv])}
                    </div>
                    <div className="cost-row">
                      {(['coins', 'wood', 'stone', 'gems'] as ResourceKey[])
                        .filter((k) => nextCost[k] > 0)
                        .map((k) => {
                          const enough = save.resources[k] >= nextCost[k];
                          return (
                            <span
                              key={k}
                              className={`cost-chip ${enough ? '' : 'missing'}`}
                              title={`${RESOURCE_META[k].label}: ${save.resources[k].toLocaleString()} / ${nextCost[k].toLocaleString()}`}
                            >
                              <GameIcon id={RESOURCE_META[k].icon} size={14} /> {nextCost[k].toLocaleString()}
                            </span>
                          );
                        })}
                    </div>
                    <button
                      type="button"
                      className="btn btn-green"
                      disabled={!affordable}
                      onClick={() => onUpgradeFactionMastery?.(selectedFactionHall)}
                    >
                      Upgrade to Lv.{masteryLv + 1}
                    </button>
                  </div>
                ) : (
                  <div className="hud-pill gold faction-hall-max-badge">
                    ★ MAX LEVEL (Lv.5/5)
                  </div>
                )}

                <div className="faction-hall-section-title">Mastery Roadmap (Lv.1–5)</div>
                <div className="building-tiers-list">
                  {masteryDef.levelDescriptions.map((desc, idx) => {
                    const tier = idx + 1;
                    const stateClass =
                      tier === masteryLv
                        ? 'tier-current'
                        : tier < masteryLv
                        ? 'tier-unlocked'
                        : 'tier-locked';
                    const statusIcon =
                      tier === masteryLv ? (
                        '★'
                      ) : tier < masteryLv ? (
                        '✓'
                      ) : (
                        <GameIcon id="lock" size={11} />
                      );
                    return (
                      <div key={tier} className={`building-tier-row ${stateClass}`}>
                        <span className="tier-badge">
                          {statusIcon} Lv.{tier}
                        </span>
                        <span className="tier-text">{stripLevelPrefix(desc)}</span>
                      </div>
                    );
                  })}
                </div>

                {prestigeDef && (
                  <div
                    className={`castle-hall-prestige-preview faction-frame-${selectedFactionHall} ${
                      prestigeUnlocked ? 'is-unlocked' : ''
                    }`}
                  >
                    <CardPortrait cardId={prestigeCardId} size={40} />
                    <div className="castle-hall-prestige-info">
                      <div className="castle-hall-prestige-name">{prestigeDef.name}</div>
                      <div className="muted-text" style={{ fontSize: 11 }}>
                        {prestigeDef.manaCost} Mana · {prestigeDef.roleTag}
                      </div>
                    </div>
                    <span
                      className={`castle-hall-prestige-status ${
                        prestigeUnlocked ? 'is-unlocked' : ''
                      }`}
                    >
                      {prestigeUnlocked ? '✓ UNLOCKED' : 'UNLOCKS AT LV.4'}
                    </span>
                  </div>
                )}

                <div className="faction-hall-section-title">
                  Ascended Discovery Checklist ({factionAscended.filter((p) => discoveredSet.has(p.id)).length}/{factionAscended.length})
                </div>
                <div className="faction-ascended-checklist">
                  {factionAscended.map((perk) => {
                    const discovered = discoveredSet.has(perk.id);
                    return (
                      <div
                        key={perk.id}
                        className={`faction-ascended-item ${discovered ? 'is-discovered' : ''}`}
                      >
                        <GameIcon id={perk.icon} size={16} />
                        <div className="faction-ascended-copy">
                          <div className="faction-ascended-top">
                            <strong>{perk.name}</strong>
                            <span className="faction-ascended-combo">{perk.comboLabel}</span>
                          </div>
                          <div className="muted-text" style={{ fontSize: 10.5 }}>
                            {discovered ? renderHighlightedDecreeDesc(perk.desc) : 'Undiscovered — reach tree points in battle'}
                          </div>
                        </div>
                        <span className={`faction-ascended-status ${discovered ? 'is-done' : ''}`}>
                          {discovered ? '✓' : '—'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary faction-hall-cards-btn"
                onClick={() => {
                  soundEngine.playUiTap('modal_open');
                  setDeckFilterTab(selectedFactionHall);
                  onSelectFactionHall?.(null);
                  onOpenCardsModal?.();
                  setModal('cards');
                }}
              >
                <GameIcon id="cards" size={16} />
                <span>View {fDefHall.name} Cards</span>
              </button>
            </div>
          );
        })() : selectedLockedFaction ? (() => {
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
                {startingExpedition ? 'Preparing...' : 'Start Wave 1 Battle →'}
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
              onSelectFactionHall?.(null);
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
              onSelectFactionHall?.(null);
              onOpenArmoryModal?.();
              setModal('armory');
            }}
          >
            <GameIcon id="swords" size={18} /> Heroes
            {hasActionableArmory && (
              <span className="dock-action-pip" aria-label="New armory gear available" />
            )}
          </button>
          <button
            className="btn dock-btn-rel"
            disabled={Boolean(startingExpedition)}
            onClick={() => {
              soundEngine.playUiTap('modal_open');
              onDismissLockedFaction?.();
              onSelectFactionHall?.(null);
              setMuseumTab('relics');
              setModal('museum');
            }}
          >
            <GameIcon id="trophy" size={18} /> Museum
            {hasActionableMuseum && (
              <span className="dock-action-pip" aria-label="Relic slot or upgrade available" />
            )}
          </button>
          <button
            className={`btn btn-primary dock-btn-rel ${isFirstBattle ? 'is-ftue-pulse' : ''}`}
            disabled={Boolean(startingExpedition)}
            onClick={() => {
              onDismissLockedFaction?.();
              onSelectFactionHall?.(null);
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

      {/* Unified Commanders & Arcane Blessings Modal */}
      {modal === 'armory' && (() => {
        const activeCmd = COMMANDER_DEFS[save.equippedCommander];
        const activeFaction = FACTION_DEFS[activeCmd.factionId];
        const equippedKit = ROYAL_KITS[save.equippedKit];
        const activeSkillName =
          activeCmd.id === 'monarch' ? equippedKit.skillName : activeCmd.activeName;
        const activeSkillCd =
          activeCmd.id === 'monarch' ? equippedKit.skillCooldown : activeCmd.activeCooldown;
        const activeSkillDesc =
          activeCmd.id === 'monarch' ? equippedKit.skillDesc : activeCmd.activeDesc;

        const effectiveForgeLv = forgeUnlocked ? save.castleLevels.forge : 1;
        const forgeDmgMult =
          effectiveForgeLv >= 5
            ? 1.55
            : effectiveForgeLv === 4
            ? 1.38
            : effectiveForgeLv === 3
            ? 1.24
            : effectiveForgeLv === 2
            ? 1.12
            : 1;
        const forgeRateMult = effectiveForgeLv >= 5 ? 1.18 : 1;
        const blessingRateMult = save.equippedBlessings.includes('windstride_crest') ? 1.15 : 1;
        const totalRateMult = forgeRateMult * blessingRateMult;
        const keepAttackName =
          activeCmd.id === 'monarch'
            ? equippedKit.name
            : activeCmd.keepAttack?.name ?? equippedKit.name;
        const baseKeepDmg =
          activeCmd.id === 'monarch'
            ? equippedKit.attackDamage
            : activeCmd.keepAttack?.damage ?? equippedKit.attackDamage;
        const baseKeepCd =
          activeCmd.id === 'monarch'
            ? equippedKit.attackCooldown
            : activeCmd.keepAttack?.cooldown ?? equippedKit.attackCooldown;
        const scaledKeepDmg = Math.round(baseKeepDmg * forgeDmgMult);
        const scaledKeepCd = Math.max(0.28, baseKeepCd / totalRateMult);
        const scaledKeepRate = (1 / scaledKeepCd).toFixed(2);
        const keepAttackAccent =
          activeCmd.id === 'monarch' ? equippedKit.accentColor : activeFaction.textColor;

        return (
          <div
            className="modal-backdrop"
            onClick={() => {
              soundEngine.playUiTap('modal_close');
              setModal('none');
            }}
          >
            <div
              className="modal-card"
              style={{ maxWidth: 880 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <h2 className="title-serif">Commanders</h2>
                <button
                  className="btn btn-icon btn-close"
                  onClick={() => {
                    soundEngine.playUiTap('modal_close');
                    setModal('none');
                  }}
                  aria-label="Close Commanders"
                >
                  ✕
                </button>
              </div>

              <div className="modal-scroll-body">
                <div className="heroes-view-stack">
                  {/* Active Commander Spotlight */}
                  <div className={`hero-spotlight-card faction-frame-${activeCmd.factionId}`}>
                    <div className="hero-spotlight-visual">
                      <CommanderSpotlightPreview
                        commanderId={save.equippedCommander}
                        gender={save.monarchGender}
                        kitId={save.equippedKit}
                      />
                    </div>

                    <div className="hero-spotlight-info">
                      <div className="hero-spotlight-top">
                        <div style={{ minWidth: 0 }}>
                          <div className="hero-spotlight-badges">
                            <span
                              className="hero-faction-badge"
                              style={{
                                borderColor: activeFaction.accentColor,
                                color: activeFaction.textColor,
                              }}
                            >
                              <GameIcon id={activeFaction.icon} size={13} />
                              <span>{activeFaction.name}</span>
                            </span>
                            <span className="hero-equipped-pill">Active Commander</span>
                          </div>
                          <h3
                            className="title-serif"
                            style={{ color: activeFaction.textColor, marginTop: 4 }}
                          >
                            {activeCmd.id === 'monarch'
                              ? save.monarchGender === 'queen'
                                ? 'Queen'
                                : 'King'
                              : activeCmd.name}
                          </h3>
                          <div className="muted-text" style={{ fontSize: 12 }}>
                            {activeCmd.subfactionName}
                          </div>
                        </div>
                      </div>

                      {save.equippedCommander === 'monarch' && (
                        <>
                          <div className="hero-gender-row">
                            <button
                              type="button"
                              className={`btn ${save.monarchGender === 'king' ? 'btn-primary' : ''}`}
                              onClick={() => onToggleGender('king')}
                            >
                              <GameIcon id="crown" size={15} /> King
                            </button>
                            <button
                              type="button"
                              className={`btn ${save.monarchGender === 'queen' ? 'btn-primary' : ''}`}
                              onClick={() => onToggleGender('queen')}
                            >
                              <GameIcon id="crown" size={15} /> Queen
                            </button>
                          </div>

                          <div className="hero-weapon-selector" role="group" aria-label="Royal Weapon">
                            {(Object.keys(ROYAL_KITS) as RoyalKitId[]).map((kitId) => {
                              const kit = ROYAL_KITS[kitId];
                              const unlocked =
                                (kit.unlockForgeLevel <= 1 || forgeUnlocked) &&
                                save.castleLevels.forge >= kit.unlockForgeLevel;
                              const equipped = save.equippedKit === kitId;
                              const kitScaledDmg = Math.round(kit.attackDamage * forgeDmgMult);
                              const kitScaledRate = (
                                1 / Math.max(0.28, kit.attackCooldown / totalRateMult)
                              ).toFixed(2);
                              return (
                                <button
                                  key={kitId}
                                  type="button"
                                  className={`btn hero-weapon-btn ${
                                    equipped ? 'btn-primary is-equipped' : ''
                                  } ${!unlocked ? 'is-locked' : ''}`}
                                  disabled={!unlocked}
                                  title={
                                    unlocked
                                      ? `${kit.name} · ${kit.subtitle} (${kitScaledDmg} DMG · ${kitScaledRate}/s)`
                                      : !forgeUnlocked
                                      ? `Unlocks at Keep Lv.${CASTLE_BUILDINGS.forge.requiredKeepLevel}`
                                      : `Requires Royal Forge Lv.${kit.unlockForgeLevel}`
                                  }
                                  onClick={() => onSelectKit(kitId)}
                                >
                                  <span
                                    className="hero-weapon-btn-name"
                                    style={{ color: equipped ? '#fff9e6' : kit.accentColor }}
                                  >
                                    {kit.name}
                                  </span>
                                  <span className="hero-weapon-btn-meta">
                                    {unlocked ? (
                                      `${kit.skillShortLabel} · ${kitScaledDmg} DMG`
                                    ) : (
                                      <>
                                        <GameIcon id="lock" size={11} />{' '}
                                        {!forgeUnlocked
                                          ? `Keep Lv.${CASTLE_BUILDINGS.forge.requiredKeepLevel}`
                                          : `Forge Lv.${kit.unlockForgeLevel}`}
                                      </>
                                    )}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}

                      <div className="hero-forge-summary hero-keep-attack-summary">
                        <span>
                          Keep Auto-Attack:{' '}
                          <strong style={{ color: keepAttackAccent }}>{keepAttackName}</strong>
                        </span>
                        <span className="hero-keep-attack-stats">
                          <strong>{scaledKeepDmg}</strong> DMG · <strong>{scaledKeepRate}/s</strong>
                          {effectiveForgeLv > 1 && (
                            <span className="muted-text"> · Forge Lv.{effectiveForgeLv}</span>
                          )}
                        </span>
                      </div>

                      <div className="hero-skills-grid">
                        <div className="hero-skill-box">
                          <div className="hero-skill-box-head">
                            <span>Passive</span>
                          </div>
                          <div className="muted-text" style={{ fontSize: 12 }}>
                            {renderHighlightedDecreeDesc(activeCmd.passiveDesc)}
                          </div>
                        </div>
                        <div className="hero-skill-box is-active">
                          <div className="hero-skill-box-head">
                            <span>Active</span>
                            <span className="armory-info-cd-chip">{activeSkillCd}s</span>
                          </div>
                          <div className="muted-text" style={{ fontSize: 12 }}>
                            {renderHighlightedDecreeDesc(
                              formatCommanderActiveDesc(activeSkillDesc, activeSkillName)
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* All 10 Commanders Roster */}
                  <div className="heroes-roster-head">
                    <h4 style={{ margin: 0 }}>
                      All Commanders ({save.unlockedCommanders.length}/{ALL_COMMANDER_IDS.length})
                    </h4>
                    <span className="muted-text" style={{ fontSize: 11.5 }}>
                      Commanders grant 0 trait count toward 2/4/6 synergies
                    </span>
                  </div>

                  <div className="grid-2 heroes-roster-grid">
                    {ALL_COMMANDER_IDS.map((cmdId) => {
                      const cmd = COMMANDER_DEFS[cmdId];
                      const cmdFaction = FACTION_DEFS[cmd.factionId];
                      const unlocked =
                        cmd.implemented && save.unlockedCommanders.includes(cmd.id);
                      const equipped = save.equippedCommander === cmd.id;
                      const cmdCooldown =
                        cmd.id === 'monarch' ? equippedKit.skillCooldown : cmd.activeCooldown;
                      const cmdActiveName =
                        cmd.id === 'monarch' ? equippedKit.skillName : cmd.activeName;
                      const cmdActiveDesc =
                        cmd.id === 'monarch' ? equippedKit.skillDesc : cmd.activeDesc;

                      return (
                        <div
                          key={cmd.id}
                          className={`commander-card faction-frame-${cmd.factionId} ${
                            equipped ? 'active' : ''
                          } ${!unlocked ? 'locked-commander' : ''}`}
                        >
                          <div className="commander-card-head">
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 9,
                                minWidth: 0,
                              }}
                            >
                              <CommanderPortrait commanderId={cmd.id} size={44} />
                              <div style={{ minWidth: 0 }}>
                                <strong
                                  style={{
                                    color: cmdFaction.textColor,
                                    fontSize: 13.5,
                                    display: 'block',
                                  }}
                                >
                                  {cmd.name}
                                </strong>
                                <div className="commander-card-sub">
                                  <span
                                    className="commander-faction-chip"
                                    style={{ color: cmdFaction.textColor }}
                                  >
                                    <GameIcon id={cmdFaction.icon} size={11} />{' '}
                                    {cmdFaction.name}
                                  </span>
                                  <span>· {cmd.subfactionName}</span>
                                </div>
                              </div>
                            </div>
                            {unlocked ? (
                              <button
                                type="button"
                                className={`btn ${equipped ? 'btn-primary' : ''}`}
                                style={{
                                  padding: '6px 12px',
                                  fontSize: 12,
                                  minHeight: 36,
                                  flexShrink: 0,
                                }}
                                onClick={() => onSelectCommander(cmd.id)}
                              >
                                {equipped ? 'Equipped' : 'Equip'}
                              </button>
                            ) : (
                              <span className="cost-chip" style={{ fontSize: 10.5, flexShrink: 0 }}>
                                <GameIcon id="lock" size={11} /> Locked
                              </span>
                            )}
                          </div>

                          {!unlocked && (
                            <div className="commander-unlock-banner">
                              <GameIcon id="lock" size={12} />
                              <span>Unlock: {cmd.unlockHint}</span>
                            </div>
                          )}
                          <div className="muted-text" style={{ fontSize: 11.5 }}>
                            <strong style={{ color: '#f3e5c7' }}>Passive:</strong>{' '}
                            {renderHighlightedDecreeDesc(cmd.passiveDesc)}
                          </div>
                          <div className="muted-text" style={{ fontSize: 11.5 }}>
                            <strong style={{ color: '#ffe082' }}>
                              Active ({cmdCooldown}s):
                            </strong>{' '}
                            {renderHighlightedDecreeDesc(
                              formatCommanderActiveDesc(cmdActiveDesc, cmdActiveName)
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Arcane Blessings Section */}
                  <div id="commanders-blessings-section" className="blessings-section-panel">
                    <div className="heroes-roster-head">
                      <h4 style={{ margin: 0 }}>
                        Arcane Blessings ({save.equippedBlessings.length}/{maxBlessingSlots})
                      </h4>
                      <span className="muted-text" style={{ fontSize: 11.5 }}>
                        {!spireUnlocked
                          ? `Arcane Spire unlocks at Keep Lv.${CASTLE_BUILDINGS.spire.requiredKeepLevel}`
                          : `Spire Lv.${save.castleLevels.spire} · Passive Keep & Commander buffs`}
                      </span>
                    </div>

                    <div className="grid-2">
                      {ROYAL_BLESSINGS.map((b) => {
                        const unlocked =
                          spireUnlocked && save.castleLevels.spire >= b.unlockSpireLevel;
                        const active = save.equippedBlessings.includes(b.id);
                        return (
                          <div
                            key={b.id}
                            className={`select-card blessing-item-card ${active ? 'active' : ''}`}
                          >
                            <div className="blessing-item-head">
                              <strong
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 6,
                                  minWidth: 0,
                                }}
                              >
                                <GameIcon id={b.icon} size={18} /> <span>{b.name}</span>
                              </strong>
                              {!unlocked && (
                                <span className="blessing-lock-badge">
                                  <GameIcon id="lock" size={12} />{' '}
                                  {!spireUnlocked
                                    ? `Keep Lv.${CASTLE_BUILDINGS.spire.requiredKeepLevel}`
                                    : `Spire Lv.${b.unlockSpireLevel}`}
                                </span>
                              )}
                            </div>
                            <div className="muted-text blessing-item-desc">
                              {renderHighlightedDecreeDesc(b.desc)}
                            </div>
                            <div className="blessing-item-footer">
                              {unlocked ? (
                                <button
                                  type="button"
                                  className={`btn ${active ? 'btn-primary' : ''}`}
                                  disabled={
                                    !active && save.equippedBlessings.length >= maxBlessingSlots
                                  }
                                  onClick={() => onToggleBlessing(b.id)}
                                >
                                  {active ? 'Active' : 'Equip'}
                                </button>
                              ) : (
                                <span className="muted-text" style={{ fontSize: 11.5 }}>
                                  Requires Arcane Spire Lv.{b.unlockSpireLevel}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Cards & Deckbuilder Modal */}
      {modal === 'cards' && (() => {
        const closeCardsModal = () => {
          setCompareMode(false);
          setCompareIds([]);
          setCardInfoId(null);
          setOpenDockSynergyFaction(null);
          setOpenDockArchetype(null);
          setModal('none');
        };
        const activeSynergies = computeDeckSynergies(save.equippedDeck);
        const archetypeSynergies = computeArchetypeSynergies(save.equippedDeck).filter(
          (s) => s.count >= 2
        );
        const activeCmd = COMMANDER_DEFS[save.equippedCommander];
        const activeCmdFaction = FACTION_DEFS[activeCmd.factionId];
        const hallFactionId: FactionId =
          deckFilterTab !== 'all' && deckFilterTab !== 'deck'
            ? deckFilterTab
            : activeCmd.factionId;
        const fDef = FACTION_DEFS[hallFactionId];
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
          const effA = getEffectiveCardDisplay(a, save);
          const effB = getEffectiveCardDisplay(b, save);
          const telA = getCardTelemetry(a, lvA, { awakened: effA.isAwakened, aspect: effA.aspect });
          const telB = getCardTelemetry(b, lvB, { awakened: effB.isAwakened, aspect: effB.aspect });

          if (tableSort) {
            if (tableSort.key === 'name') {
              const cmp = effA.name.localeCompare(effB.name);
              return tableSort.dir === 'asc' ? cmp : -cmp;
            }
            const getMetric = (def: typeof defA, tel: CardTelemetry): number | null => {
              switch (tableSort.key) {
                case 'mana':
                  return def.manaCost;
                case 'hp':
                  return def.kind === 'spell' ? null : tel.totalHp;
                case 'armor':
                  return def.kind === 'spell' || tel.armorPct <= 0 ? null : tel.armorPct;
                case 'effHp':
                  return def.kind === 'spell' ? null : tel.effectiveHp;
                case 'dps':
                  return tel.isSapper ? tel.totalDmg : tel.dps;
                case 'dmg':
                  return tel.isNonCombatBuilding ? null : tel.totalDmg;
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
              const nCost = lv < 5 ? getCardUpgradeCostWithDiscount(id, lv, save) : null;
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

        const isViewingLockedFaction =
          deckFilterTab !== 'all' &&
          deckFilterTab !== 'deck' &&
          !save.unlockedFactions.includes(deckFilterTab);

        const openDockSyn = openDockSynergyFaction
          ? activeSynergies.find((s) => s.factionId === openDockSynergyFaction) ?? null
          : null;
        const openDockArch = openDockArchetype
          ? archetypeSynergies.find((s) => s.archetypeId === openDockArchetype) ?? null
          : null;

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
                  <h2 className="title-serif">Cards &amp; Deckbuilder</h2>
                  <div className="deck-header-meta">
                    <span>
                      Deck: <strong>{save.equippedDeck.length}/{MAX_DECK_SIZE}</strong>
                    </span>
                    {isDeckIncomplete && (
                      <span className="deck-incomplete-pill">
                        Add {missingDeckCards} more to battle
                      </span>
                    )}
                    <button
                      type="button"
                      className="deck-cmd-pill deck-hero-jump-btn"
                      title="Switch or customize Hero"
                      onClick={() => {
                        soundEngine.playUiTap('tab');
                        onOpenArmoryModal?.();
                        setModal('armory');
                      }}
                    >
                      <CommanderPortrait commanderId={save.equippedCommander} size={18} />
                      <span>{activeCmd.name}</span>
                      <span className="deck-hero-jump-caret" style={{ color: activeCmdFaction.textColor }}>
                        Heroes ›
                      </span>
                    </button>
                    <div className="deck-header-resources">
                      <span
                        className="deck-res-pill"
                        title={`${RESOURCE_META.coins.label}: ${save.resources.coins.toLocaleString()}`}
                      >
                        <GameIcon id={RESOURCE_META.coins.icon} size={14} />
                        <span>{formatCompactNumber(save.resources.coins)}</span>
                      </span>
                      <span
                        className="deck-res-pill"
                        title={`${RESOURCE_META.gems.label}: ${save.resources.gems.toLocaleString()}`}
                      >
                        <GameIcon id={RESOURCE_META.gems.icon} size={14} />
                        <span>{formatCompactNumber(save.resources.gems)}</span>
                      </span>
                    </div>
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
                    const cFaction = FACTION_DEFS[cDef.faction];
                    const eff = getEffectiveCardDisplay(cid, save);
                    return (
                      <button
                        key={cid}
                        type="button"
                        className={`mini-deck-slot filled faction-frame-${cDef.faction} ${
                          eff.isAwakened ? 'is-awakened' : ''
                        }`}
                        style={{ '--slot-accent': cFaction.accentColor } as React.CSSProperties}
                        title={`Tap to unequip ${eff.name}`}
                        aria-label={`Unequip ${eff.name}`}
                        onClick={() => onToggleDeckCard(cid)}
                      >
                        <span className="mini-deck-mana-badge" title={`Mana Cost: ${cDef.manaCost}`}>
                          <FactionManaBadge faction={cDef.faction} cost={cDef.manaCost} size={20} />
                        </span>
                        <div className="mini-deck-portrait">
                          <CardPortrait cardId={cid} size={42} fluid awakened={eff.isAwakened} />
                        </div>
                        <span className="mini-deck-name">
                          {eff.isAwakened ? `✦ ${eff.name}` : eff.name}
                        </span>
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
                    {activeSynergies.length === 0 && archetypeSynergies.length === 0 ? (
                      <span className="muted-text" style={{ fontSize: 11.5 }}>
                        Add cards to activate 2/4/6 synergies
                      </span>
                    ) : (
                      <>
                        {activeSynergies.map((syn) => {
                          const sd = FACTION_DEFS[syn.factionId];
                          const isOpen = openDockSynergyFaction === syn.factionId;
                          return (
                            <button
                              key={syn.factionId}
                              type="button"
                              aria-expanded={isOpen}
                              className={`synergy-pill faction-${syn.factionId} tier-${syn.tier} ${isOpen ? 'is-open' : ''}`}
                              style={
                                {
                                  '--syn-accent': sd.accentColor,
                                  '--syn-text': sd.textColor,
                                } as React.CSSProperties
                              }
                              onClick={() => {
                                soundEngine.playUiTap('tab');
                                setOpenDockArchetype(null);
                                setOpenDockSynergyFaction((cur) =>
                                  cur === syn.factionId ? null : syn.factionId
                                );
                              }}
                            >
                              <GameIcon id={sd.icon} size={13} />
                              <span>{sd.traitName} {syn.count}/6</span>
                              {syn.tier > 0 && <strong className="synergy-tier-tag">({syn.tier})</strong>}
                            </button>
                          );
                        })}
                        {archetypeSynergies.map((syn) => {
                          const ad = ARCHETYPE_SYNERGY_DEFS[syn.archetypeId];
                          const isOpen = openDockArchetype === syn.archetypeId;
                          return (
                            <button
                              key={`arch-${syn.archetypeId}`}
                              type="button"
                              aria-expanded={isOpen}
                              className={`synergy-pill archetype-pill ${syn.active ? 'is-active' : 'is-near'} ${isOpen ? 'is-open' : ''}`}
                              style={
                                {
                                  '--syn-accent': ad.accentColor,
                                  '--syn-text': ad.accentColor,
                                } as React.CSSProperties
                              }
                              onClick={() => {
                                soundEngine.playUiTap('tab');
                                setOpenDockSynergyFaction(null);
                                setOpenDockArchetype((cur) =>
                                  cur === syn.archetypeId ? null : syn.archetypeId
                                );
                              }}
                            >
                              <GameIcon id={ad.icon} size={13} />
                              <span>
                                {ad.roleLabel} {syn.count}/{syn.threshold}
                              </span>
                              {syn.active && <strong className="synergy-tier-tag">✓</strong>}
                            </button>
                          );
                        })}
                      </>
                    )}
                  </div>
                </div>

                {openDockSyn && (() => {
                  const sd = FACTION_DEFS[openDockSyn.factionId];
                  return (
                    <div
                      className={`dock-synergy-popover faction-frame-${openDockSyn.factionId}`}
                      role="dialog"
                      aria-label={`${sd.name} synergy tiers`}
                    >
                      <div className="dock-synergy-popover-head">
                        <strong style={{ color: sd.textColor, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <GameIcon id={sd.icon} size={14} /> {sd.name} · {sd.traitName} ({openDockSyn.count}/6)
                        </strong>
                        <button
                          type="button"
                          className="btn btn-icon btn-close dock-synergy-close"
                          aria-label="Close synergy details"
                          onClick={() => setOpenDockSynergyFaction(null)}
                        >
                          ✕
                        </button>
                      </div>
                      <div className="trait-tiers-row">
                        <div className={`trait-tier-chip ${openDockSyn.tier >= 2 ? 'is-active' : ''}`}>
                          <strong>(2)</strong> {renderHighlightedDecreeDesc(sd.tier2Desc)}
                        </div>
                        <div className={`trait-tier-chip ${openDockSyn.tier >= 4 ? 'is-active' : ''}`}>
                          <strong>(4)</strong> {renderHighlightedDecreeDesc(sd.tier4Desc)}
                        </div>
                        <div className={`trait-tier-chip capstone ${openDockSyn.tier >= 6 ? 'is-active' : ''}`}>
                          <strong>(6)</strong> {renderHighlightedDecreeDesc(sd.tier6Desc)}
                        </div>
                      </div>
                    </div>
                  );
                })()}
                {openDockArch && (() => {
                  const ad = ARCHETYPE_SYNERGY_DEFS[openDockArch.archetypeId];
                  return (
                    <div
                      className="dock-synergy-popover archetype-popover"
                      style={{ borderColor: ad.accentColor }}
                      role="dialog"
                      aria-label={`${ad.name} archetype synergy`}
                    >
                      <div className="dock-synergy-popover-head">
                        <strong style={{ color: ad.accentColor, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <GameIcon id={ad.icon} size={14} /> {ad.name} · {ad.roleLabel} ({openDockArch.count}/{openDockArch.threshold})
                        </strong>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span
                            className={`archetype-status-badge ${openDockArch.active ? 'is-active' : ''}`}
                          >
                            {openDockArch.active
                              ? 'Active'
                              : `Need ${openDockArch.threshold - openDockArch.count} more`}
                          </span>
                          <button
                            type="button"
                            className="btn btn-icon btn-close dock-synergy-close"
                            aria-label="Close archetype synergy details"
                            onClick={() => setOpenDockArchetype(null)}
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                      <div className="muted-text" style={{ fontSize: 12, color: '#f3e5c7' }}>
                        {renderHighlightedDecreeDesc(ad.desc)}
                      </div>
                    </div>
                  );
                })()}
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
                    const effA = getEffectiveCardDisplay(idA, save);
                    const telA = getCardTelemetry(idA, lvA, {
                      awakened: effA.isAwakened,
                      aspect: effA.aspect,
                    });
                    const defB = idB ? CARD_DEFS[idB] : null;
                    const lvB = idB ? (save.cardLevels[idB] ?? 1) : 1;
                    const effB = idB ? getEffectiveCardDisplay(idB, save) : null;
                    const telB =
                      idB && effB
                        ? getCardTelemetry(idB, lvB, {
                            awakened: effB.isAwakened,
                            aspect: effB.aspect,
                          })
                        : null;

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

                    const dmgRowLabel =
                      telA.isSapper || telB?.isSapper
                        ? 'Blast DMG'
                        : telA.isHealer && (!telB || telB.isHealer)
                        ? 'Heal'
                        : telA.isHealer || telB?.isHealer
                        ? 'DMG/Heal'
                        : 'DMG';
                    const dpsRowLabel =
                      telA.isSapper || telB?.isSapper
                        ? 'DPS/Blast'
                        : telA.isHealer && (!telB || telB.isHealer)
                        ? 'HPS'
                        : telA.isHealer || telB?.isHealer
                        ? 'DPS/HPS'
                        : 'DPS';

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
                            ? formatDelta(telA.totalHp, telB.totalHp)
                            : null,
                      },
                      {
                        label: 'Armor %',
                        valA: telA.armorDisplay,
                        valB: telB ? telB.armorDisplay : '—',
                        delta:
                          defA.kind !== 'spell' &&
                          defB &&
                          telB &&
                          defB.kind !== 'spell' &&
                          (telA.armorPct > 0 || telB.armorPct > 0)
                            ? formatDelta(
                                Math.round(telA.armorPct * 100),
                                Math.round(telB.armorPct * 100),
                                false,
                                0,
                                '%'
                              )
                            : null,
                      },
                      {
                        label: 'Eff. HP',
                        valA: telA.effHpDisplay,
                        valB: telB ? telB.effHpDisplay : '—',
                        delta:
                          defA.kind !== 'spell' && defB && telB && defB.kind !== 'spell'
                            ? formatDelta(telA.effectiveHp, telB.effectiveHp)
                            : null,
                      },
                      {
                        label: 'HP/Mana',
                        valA: telA.hpPerManaDisplay,
                        valB: telB ? telB.hpPerManaDisplay : '—',
                        delta:
                          defA.kind !== 'spell' && defB && telB && defB.kind !== 'spell'
                            ? formatDelta(telA.hpPerMana, telB.hpPerMana)
                            : null,
                      },
                      {
                        label: dmgRowLabel,
                        valA: telA.dmgDisplay,
                        valB: telB ? telB.dmgDisplay : '—',
                        delta:
                          !telA.isNonCombatBuilding && telB && !telB.isNonCombatBuilding
                            ? formatDelta(telA.totalDmg, telB.totalDmg)
                            : null,
                      },
                      {
                        label: 'Atk Spd',
                        valA: telA.atkSpdDisplay,
                        valB: telB ? telB.atkSpdDisplay : '—',
                        delta: telB ? formatDelta(telA.atkSpd, telB.atkSpd, false, 2, '/s') : null,
                      },
                      {
                        label: dpsRowLabel,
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
                            <CardPortrait cardId={idA} size={28} awakened={effA.isAwakened} />
                            <div className="compare-card-title">
                              <span className="compare-badge">A</span>
                              <strong>{effA.isAwakened ? `✦ ${effA.name}` : effA.name}</strong>
                              <span className="muted-text" style={{ fontSize: 10.5 }}>{lvA}★</span>
                            </div>
                          </div>
                          <div className="compare-card-head">
                            {defB && effB ? (
                              <>
                                <CardPortrait cardId={idB!} size={28} awakened={effB.isAwakened} />
                                <div className="compare-card-title">
                                  <span className="compare-badge b">B</span>
                                  <strong>{effB.isAwakened ? `✦ ${effB.name}` : effB.name}</strong>
                                  <span className="muted-text" style={{ fontSize: 10.5 }}>{lvB}★</span>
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
                          <div className="compare-stat-lbl">★★★ / ★★★★★</div>
                          <div className="compare-trait-cell">
                            <div className={`trait-line ${lvA >= 3 ? 'active' : ''}`}>★★★: {defA.lv3Trait}</div>
                            <div className={`trait-line ${lvA >= 5 ? 'active' : ''}`}>★★★★★: {defA.lv5Trait}</div>
                          </div>
                          <div className="compare-trait-cell">
                            {defB ? (
                              <>
                                <div className={`trait-line ${lvB >= 3 ? 'active' : ''}`}>★★★: {defB.lv3Trait}</div>
                                <div className={`trait-line ${lvB >= 5 ? 'active' : ''}`}>★★★★★: {defB.lv5Trait}</div>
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
                    const eff = getEffectiveCardDisplay(cardId, save);
                    const usingPlaceholder =
                      def.kind === 'unit' &&
                      !eff.isAwakened &&
                      Boolean(def.walkSpriteKey && !spriteRegistry.get(def.walkSpriteKey));
                    const level = save.cardLevels[cardId] ?? 1;
                    const inDeck = save.equippedDeck.includes(cardId);
                    const tel = getCardTelemetry(cardId, level, {
                      awakened: eff.isAwakened,
                      aspect: eff.aspect,
                    });
                    const { stats } = tel;
                    const nextCost = level < 5 ? getCardUpgradeCostWithDiscount(cardId, level, save) : null;
                    const unlockCost = def.unlockCost;
                    const wcLocked = level >= maxCardLevelByWC && level < 5;
                    const canAffordUpgrade =
                      Boolean(nextCost) &&
                      save.resources.coins >= nextCost!.coins &&
                      save.resources.gems >= nextCost!.gems;
                    const canUpgradeNow = unlocked && Boolean(nextCost) && !wcLocked && canAffordUpgrade;
                    const canAffordUnlock =
                      factionUnlocked &&
                      Boolean(unlockCost) &&
                      save.resources.coins >= unlockCost!.coins &&
                      save.resources.gems >= unlockCost!.gems;
                    const compareIdx = compareIds.indexOf(cardId);
                    const roleIconId = getCardRoleIcon(def);

                    return (
                      <div
                        key={cardId}
                        className={`shop-card faction-frame-${def.faction} ${inDeck ? 'in-deck' : ''} ${unlocked ? '' : 'locked-card'} ${compareIdx >= 0 ? 'in-compare' : ''} ${eff.isAwakened ? 'is-awakened' : ''}`}
                        style={{ '--card-faction-accent': cardFaction.accentColor } as React.CSSProperties}
                        onClick={() => setCardInfoId(cardId)}
                      >
                        <div className="shop-card-top">
                          <span className="shop-card-mana" title={`Mana Cost: ${def.manaCost}`}>
                            <FactionManaBadge faction={def.faction} cost={def.manaCost} size={28} />
                          </span>

                          <div className="shop-card-portrait-wrap">
                            {stats.spawnCount > 1 && (
                              <span className="shop-card-count-badge" title={`Spawns ${stats.spawnCount}`}>
                                ×{stats.spawnCount}
                              </span>
                            )}
                            <button
                              type="button"
                              className="shop-card-portrait-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                setCardInfoId(cardId);
                              }}
                              aria-label={`Inspect ${eff.name}`}
                            >
                              <CardPortrait cardId={cardId} size={110} fluid awakened={eff.isAwakened} />
                            </button>
                          </div>

                          <button
                            type="button"
                            className="shop-card-info-chip"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCardInfoId(cardId);
                            }}
                            aria-label={`Details for ${eff.name}`}
                          >
                            i
                          </button>
                        </div>

                        <div className="shop-card-title-row">
                          <strong className="shop-card-name">
                            {eff.isAwakened ? `✦ ${eff.name}` : eff.name}
                          </strong>
                        </div>

                        <div className="shop-card-stars-row">
                          {unlocked ? (
                            <span
                              className={`card-star-pips ${level === 5 ? 'is-max' : ''}`}
                              aria-label={`Level ${level} of 5`}
                              title={`Level ${level}/5`}
                            >
                              {'★'.repeat(level)}
                              {'☆'.repeat(5 - level)}
                            </span>
                          ) : (
                            <span className="shop-card-level is-locked">
                              <GameIcon id="lock" size={11} /> Locked
                            </span>
                          )}
                          {canUpgradeNow && (
                            <span
                              className="shop-card-upgrade-pip"
                              title="Upgrade available!"
                              aria-label="Upgrade available"
                            >
                              ↑
                            </span>
                          )}
                        </div>

                        <div className="shop-card-role-line">
                          {def.kind !== 'spell' && (
                            <span
                              className="shop-card-role-icon"
                              title={getDynamicRoleTag(def, tel.unitCount)}
                              aria-label={getDynamicRoleTag(def, tel.unitCount)}
                            >
                              <GameIcon id={roleIconId} size={13} />
                              <span>{getShortRoleLabel(def)}</span>
                            </span>
                          )}
                          {showInlineFaction && (
                            <span
                              className="shop-card-faction-inline"
                              style={{ color: cardFaction.textColor }}
                            >
                              <GameIcon id={cardFaction.icon} size={12} /> {cardFaction.name}
                            </span>
                          )}
                          {usingPlaceholder && (
                            <span className="muted-text" style={{ fontSize: 9.5 }}>Proxy</span>
                          )}
                        </div>

                        {/* Primary Stats Row (Combined Squad Stats, no trailing ×N) */}
                        {def.kind === 'unit' ? (
                          <div className="shop-card-stats">
                            <span className="shop-stat-item">
                              <GameIcon id="heart" size={13} /> {tel.hpDisplay}
                            </span>
                            {tel.isSapper ? (
                              <span className="shop-stat-item">
                                <GameIcon id="blast" size={13} /> {tel.dmgDisplay} Blast
                              </span>
                            ) : (
                              <span className="shop-stat-item">
                                <GameIcon id={def.isHealer ? 'heal_gold' : 'swords'} size={13} />{' '}
                                {tel.dpsDisplay} {tel.dpsLabel}
                              </span>
                            )}
                            {tel.armorPct > 0 && (
                              <span
                                className="shop-armor-chip"
                                title={`Armor: ${tel.armorDisplay} · Effective HP: ${tel.effHpDisplay}`}
                              >
                                <GameIcon id="shield" size={11} /> {Math.round(tel.armorPct * 100)}% Arm
                              </span>
                            )}
                          </div>
                        ) : def.kind === 'building' ? (
                          <div className="shop-card-stats">
                            <span className="shop-stat-item">
                              <GameIcon id="heart" size={13} /> {tel.hpDisplay}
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
                            {tel.armorPct > 0 && (
                              <span
                                className="shop-armor-chip"
                                title={`Armor: ${tel.armorDisplay} · Effective HP: ${tel.effHpDisplay}`}
                              >
                                <GameIcon id="shield" size={11} /> {Math.round(tel.armorPct * 100)}% Arm
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="shop-card-stats">
                            <span className="shop-stat-item">
                              <GameIcon id="blast" size={13} /> {tel.dmgDisplay}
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
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleCompareCard(cardId);
                            }}
                          >
                            {compareIdx === 0
                              ? '✓ Compare A'
                              : compareIdx === 1
                              ? '✓ Compare B'
                              : 'Compare'}
                          </button>
                        )}

                        {/* Action Row */}
                        <div className="shop-card-actions" onClick={(e) => e.stopPropagation()}>
                          {!unlocked && def.requiresHallLevel === 4 ? (
                            <div className="shop-card-locked-note">
                              <GameIcon id="lock" size={12} /> Unlocks at {FACTION_MASTERY_DEFS[def.faction].hallName} Lv.4
                            </div>
                          ) : !factionUnlocked ? (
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
                              <span>{unlockCost.coins.toLocaleString()}</span>
                              {unlockCost.gems > 0 && (
                                <>
                                  <GameIcon id={RESOURCE_META.gems.icon} size={13} />
                                  <span>{unlockCost.gems.toLocaleString()}</span>
                                </>
                              )}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className={`btn shop-card-equip-btn ${inDeck ? 'btn-primary' : ''}`}
                              disabled={!inDeck && save.equippedDeck.length >= MAX_DECK_SIZE}
                              onClick={() => onToggleDeckCard(cardId)}
                            >
                              {inDeck ? '✓ In Deck' : '+ Equip'}
                            </button>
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
                              { key: 'armor', label: 'Armor' },
                              { key: 'effHp', label: 'Eff. HP' },
                              { key: 'dps', label: 'DPS/HPS' },
                              { key: 'dmg', label: 'DMG/Heal' },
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
                          const eff = getEffectiveCardDisplay(cardId, save);
                          const level = save.cardLevels[cardId] ?? 1;
                          const inDeck = save.equippedDeck.includes(cardId);
                          const tel = getCardTelemetry(cardId, level, {
                            awakened: eff.isAwakened,
                            aspect: eff.aspect,
                          });
                          const nextCost = level < 5 ? getCardUpgradeCostWithDiscount(cardId, level, save) : null;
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
                          const roleIconId = getCardRoleIcon(def);

                          return (
                            <tr
                              key={cardId}
                              className={`${inDeck ? 'in-deck' : ''} ${unlocked ? '' : 'locked-row'} ${compareIdx >= 0 ? 'in-compare' : ''} ${eff.isAwakened ? 'is-awakened' : ''}`}
                              style={{ cursor: 'pointer' }}
                              onClick={() => setCardInfoId(cardId)}
                            >
                              <td>
                                <div className="stats-card-cell">
                                  <button
                                    type="button"
                                    className="stats-row-portrait-btn"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setCardInfoId(cardId);
                                    }}
                                    aria-label={`Inspect ${eff.name}`}
                                  >
                                    <CardPortrait cardId={cardId} size={50} awakened={eff.isAwakened} />
                                  </button>
                                  <div className="stats-card-info">
                                    <strong className="stats-card-name">
                                      {eff.isAwakened ? `✦ ${eff.name}` : eff.name}
                                      {tel.unitCount > 1 && (
                                        <span className="muted-text" style={{ fontSize: 10.5, marginLeft: 4 }}>
                                          ×{tel.unitCount}
                                        </span>
                                      )}
                                    </strong>
                                    <div className="stats-card-sub">
                                      <span className={`shop-card-level ${unlocked ? '' : 'is-locked'}`}>
                                        {unlocked ? (
                                          <span className={`card-star-pips ${level === 5 ? 'is-max' : ''}`}>
                                            {'★'.repeat(level)}
                                            {'☆'.repeat(5 - level)}
                                          </span>
                                        ) : (
                                          <>
                                            <GameIcon id="lock" size={10} /> Locked
                                          </>
                                        )}
                                      </span>
                                      <span
                                        className="shop-card-role-icon"
                                        title={getDynamicRoleTag(def, tel.unitCount)}
                                      >
                                        <GameIcon id={roleIconId} size={12} />{' '}
                                        {getDynamicRoleTag(def, tel.unitCount)}
                                      </span>
                                      {showInlineFaction && (
                                        <span
                                          className="shop-card-faction-inline"
                                          style={{ color: cardFaction.textColor }}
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
                              <td className="stats-num-cell">{tel.armorDisplay}</td>
                              <td className="stats-num-cell">{tel.effHpDisplay}</td>
                              <td className="stats-num-cell" title={tel.dpsLabel}>
                                {tel.dpsDisplay}
                                {tel.isHealer && tel.dps !== null && (
                                  <span className="stats-healer-tag"> HPS</span>
                                )}
                                {tel.isSapper && (
                                  <span className="stats-healer-tag"> Blast</span>
                                )}
                              </td>
                              <td className="stats-num-cell" title={tel.dmgLabel}>
                                {tel.dmgDisplay}
                                {tel.isHealer && (
                                  <span className="stats-healer-tag"> Heal</span>
                                )}
                                {tel.isSapper && (
                                  <span className="stats-healer-tag"> Blast</span>
                                )}
                              </td>
                              <td className="stats-num-cell">{tel.atkSpdDisplay}</td>
                              <td className="stats-num-cell">{tel.speedDisplay}</td>
                              <td className="stats-num-cell">{tel.rangeDisplay}</td>
                              <td onClick={(e) => e.stopPropagation()}>
                                <div className="stats-actions-cell">
                                  {!unlocked && def.requiresHallLevel === 4 ? (
                                    <span className="stats-locked-note">
                                      <GameIcon id="lock" size={11} /> Unlocks at {FACTION_MASTERY_DEFS[def.faction].hallName} Lv.4
                                    </span>
                                  ) : !factionUnlocked ? (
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
                                      Unlock {unlockCost.coins.toLocaleString()}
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
                                          {wcLocked ? `College Lv.${level}` : `Up ${nextCost.coins.toLocaleString()}`}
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
                      const eff = getEffectiveCardDisplay(cardId, save);
                      const level = save.cardLevels[cardId] ?? 1;
                      const inDeck = save.equippedDeck.includes(cardId);
                      const tel = getCardTelemetry(cardId, level, {
                        awakened: eff.isAwakened,
                        aspect: eff.aspect,
                      });
                      const { stats } = tel;
                      const nextCost = level < 5 ? getCardUpgradeCostWithDiscount(cardId, level, save) : null;
                      const unlockCost = def.unlockCost;
                      const wcLocked = level >= maxCardLevelByWC && level < 5;
                      const canAffordUpgrade =
                        Boolean(nextCost) &&
                        save.resources.coins >= nextCost!.coins &&
                        save.resources.gems >= nextCost!.gems;
                      const canUpgradeNow =
                        unlocked && Boolean(nextCost) && !wcLocked && canAffordUpgrade;
                      const canAffordUnlock =
                        factionUnlocked &&
                        Boolean(unlockCost) &&
                        save.resources.coins >= unlockCost!.coins &&
                        save.resources.gems >= unlockCost!.gems;
                      const compareIdx = compareIds.indexOf(cardId);
                      const roleIconId = getCardRoleIcon(def);

                      return (
                        <div
                          key={cardId}
                          className={`stats-mobile-card faction-frame-${def.faction} ${inDeck ? 'in-deck' : ''} ${unlocked ? '' : 'locked-card'} ${compareIdx >= 0 ? 'in-compare' : ''} ${eff.isAwakened ? 'is-awakened' : ''}`}
                          onClick={() => setCardInfoId(cardId)}
                        >
                          <div className="stats-mobile-head">
                            <div className="shop-card-portrait-wrap">
                              <span className="shop-card-mana" title={`Mana Cost: ${def.manaCost}`}>
                                <FactionManaBadge faction={def.faction} cost={def.manaCost} size={23} />
                              </span>
                              {stats.spawnCount > 1 && (
                                <span className="shop-card-count-badge">×{stats.spawnCount}</span>
                              )}
                              <button
                                type="button"
                                className="stats-mobile-portrait-btn"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCardInfoId(cardId);
                                }}
                                aria-label={`Inspect ${eff.name}`}
                              >
                                <CardPortrait cardId={cardId} size={60} awakened={eff.isAwakened} />
                              </button>
                            </div>

                            <div className="stats-mobile-title-block">
                              <div className="stats-mobile-name-row">
                                <strong className="shop-card-name">
                                  {eff.isAwakened ? `✦ ${eff.name}` : eff.name}
                                </strong>
                                {inDeck && (
                                  <span
                                    className="shop-card-equipped-badge is-inline"
                                    title="Equipped in Deck"
                                  >
                                    ✓
                                  </span>
                                )}
                                <span className={`shop-card-level ${unlocked ? '' : 'is-locked'}`}>
                                  {unlocked ? (
                                    <span className={`card-star-pips ${level === 5 ? 'is-max' : ''}`}>
                                      {'★'.repeat(level)}
                                      {'☆'.repeat(5 - level)}
                                    </span>
                                  ) : (
                                    <>
                                      <GameIcon id="lock" size={11} /> Locked
                                    </>
                                  )}
                                </span>
                                {canUpgradeNow && (
                                  <span className="shop-card-upgrade-pip" title="Upgrade available!">
                                    ↑
                                  </span>
                                )}
                              </div>
                              <div className="shop-card-role-line">
                                <span
                                  className="shop-card-role-icon"
                                  title={getDynamicRoleTag(def, tel.unitCount)}
                                >
                                  <GameIcon id={roleIconId} size={13} />{' '}
                                  {getDynamicRoleTag(def, tel.unitCount)}
                                </span>
                                {showInlineFaction && (
                                  <span
                                    className="shop-card-faction-inline"
                                    style={{ color: cardFaction.textColor }}
                                  >
                                    <GameIcon id={cardFaction.icon} size={12} /> {cardFaction.name}
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              className="shop-card-info-chip"
                              onClick={(e) => {
                                e.stopPropagation();
                                setCardInfoId(cardId);
                              }}
                              aria-label={`Details for ${def.name}`}
                            >
                              i
                            </button>
                          </div>

                          <div className="stats-mobile-strip">
                            <span>Mana <strong>{def.manaCost}</strong></span>
                            <span>HP <strong>{tel.hpDisplay}</strong></span>
                            <span>Armor <strong>{tel.armorDisplay}</strong></span>
                            <span>Eff. HP <strong>{tel.effHpDisplay}</strong></span>
                            <span>{tel.dpsLabel} <strong>{tel.dpsDisplay}</strong></span>
                            <span>{tel.dmgLabel} <strong>{tel.dmgDisplay}</strong></span>
                            <span>Atk Spd <strong>{tel.atkSpdDisplay}</strong></span>
                            <span>Speed <strong>{tel.speedDisplay}</strong></span>
                            <span>Range <strong>{tel.rangeDisplay}</strong></span>
                          </div>

                          <div className="stats-mobile-traits">
                            <span className={`trait-line ${level >= 3 ? 'active' : ''}`}>
                              ★★★: {def.lv3Trait}
                            </span>
                            <span className={`trait-line ${level >= 5 ? 'active' : ''}`}>
                              ★★★★★: {def.lv5Trait}
                            </span>
                          </div>

                          {compareMode && (
                            <button
                              type="button"
                              className={`btn shop-compare-btn ${compareIdx >= 0 ? 'btn-primary' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleCompareCard(cardId);
                              }}
                            >
                              {compareIdx === 0
                                ? '✓ Compare A'
                                : compareIdx === 1
                                ? '✓ Compare B'
                                : 'Compare'}
                            </button>
                          )}

                          <div className="shop-card-actions" onClick={(e) => e.stopPropagation()}>
                            {!unlocked && def.requiresHallLevel === 4 ? (
                              <div className="shop-card-locked-note">
                                <GameIcon id="lock" size={12} /> Unlocks at {FACTION_MASTERY_DEFS[def.faction].hallName} Lv.4
                              </div>
                            ) : !factionUnlocked ? (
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
                                <span>{unlockCost.coins.toLocaleString()}</span>
                                {unlockCost.gems > 0 && (
                                  <>
                                    <GameIcon id={RESOURCE_META.gems.icon} size={13} />
                                    <span>{unlockCost.gems.toLocaleString()}</span>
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
                                        <span>{nextCost.coins.toLocaleString()}</span>
                                        {nextCost.gems > 0 && (
                                          <>
                                            <GameIcon id={RESOURCE_META.gems.icon} size={12} />
                                            <span>{nextCost.gems.toLocaleString()}</span>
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

            {/* Redesigned 2-Column Card Detail & Upgrade Sheet */}
            {cardInfoId && (() => {
              const def = CARD_DEFS[cardInfoId];
              const cardFaction = FACTION_DEFS[def.faction];
              const factionUnlocked = save.unlockedFactions.includes(def.faction);
              const unlocked = factionUnlocked && save.unlockedCards.includes(cardInfoId);
              const level = save.cardLevels[cardInfoId] ?? 1;
              const isMaxLevel = level >= 5;
              const inDeck = save.equippedDeck.includes(cardInfoId);
              const eff = getEffectiveCardDisplay(cardInfoId, save);
              const tel = getCardTelemetry(cardInfoId, level, {
                awakened: eff.isAwakened,
                aspect: eff.aspect,
              });
              const nextTel = !isMaxLevel
                ? getCardTelemetry(cardInfoId, level + 1, {
                    awakened: eff.isAwakened,
                    aspect: eff.aspect,
                  })
                : null;
              const ascDef = def.ascended;
              const pairedRelic = ascDef ? getRelicDefById(ascDef.pairedRelicId) : undefined;
              const hasPairedRelic = ascDef ? ascDef.pairedRelicId in ownedRelicsMap : false;
              const awakenCheck = canAwakenCard(cardInfoId, save);
              const baseCost = !isMaxLevel ? def.upgradeCosts[level - 1] : null;
              const nextCost = !isMaxLevel
                ? getCardUpgradeCostWithDiscount(cardInfoId, level, save)
                : null;
              const isDiscounted = Boolean(baseCost && nextCost && nextCost.coins < baseCost.coins);
              const unlockCost = def.unlockCost;
              const wcLocked = level >= maxCardLevelByWC && !isMaxLevel;
              const canAffordUpgrade =
                Boolean(nextCost) &&
                save.resources.coins >= nextCost!.coins &&
                save.resources.gems >= nextCost!.gems;
              const canAffordUnlock =
                factionUnlocked &&
                Boolean(unlockCost) &&
                save.resources.coins >= unlockCost!.coins &&
                save.resources.gems >= unlockCost!.gems;
              const inCompare = compareIds.includes(cardInfoId);

              interface UpgradeRow {
                label: string;
                curVal: string;
                curSub?: string;
                nextVal?: string;
                nextSub?: string;
                deltaText?: string | null;
              }

              const fmtDelta = (
                curNum: number | null,
                nextNum: number | null,
                decimals = 0,
                suffix = ''
              ): string | null => {
                if (curNum === null || nextNum === null) return null;
                const diff = nextNum - curNum;
                if (diff <= (decimals > 0 ? 0.005 : 0)) return null;
                return `+${decimals > 0 ? diff.toFixed(decimals) : Math.round(diff)}${suffix}`;
              };

              const upgradeRows: UpgradeRow[] = [
                {
                  label: 'Mana',
                  curVal: String(def.manaCost),
                  nextVal: nextTel ? String(def.manaCost) : undefined,
                },
                ...(def.kind !== 'spell'
                  ? [
                      {
                        label: 'HP',
                        curVal: tel.hpDisplay,
                        curSub:
                          tel.unitCount > 1
                            ? `${tel.perModelHp} × ${tel.unitCount}`
                            : undefined,
                        nextVal: nextTel?.hpDisplay,
                        nextSub:
                          nextTel && nextTel.unitCount > 1
                            ? `${nextTel.perModelHp} × ${nextTel.unitCount}`
                            : undefined,
                        deltaText: nextTel ? fmtDelta(tel.totalHp, nextTel.totalHp) : null,
                      },
                      ...(tel.armorPct > 0 || (nextTel?.armorPct ?? 0) > 0
                        ? [
                            {
                              label: 'Armor',
                              curVal: tel.armorDisplay,
                              nextVal: nextTel?.armorDisplay,
                              deltaText: nextTel
                                ? fmtDelta(
                                    Math.round(tel.armorPct * 100),
                                    Math.round(nextTel.armorPct * 100),
                                    0,
                                    '%'
                                  )
                                : null,
                            },
                          ]
                        : []),
                      {
                        label: 'Eff. HP',
                        curVal: tel.effHpDisplay,
                        nextVal: nextTel?.effHpDisplay,
                        deltaText: nextTel
                          ? fmtDelta(tel.effectiveHp, nextTel.effectiveHp)
                          : null,
                      },
                    ]
                  : []),
                ...(!tel.isNonCombatBuilding
                  ? [
                      {
                        label: tel.dmgLabel,
                        curVal: tel.dmgDisplay,
                        curSub:
                          tel.unitCount > 1
                            ? `${tel.perModelDmg} × ${tel.unitCount}`
                            : undefined,
                        nextVal: nextTel?.dmgDisplay,
                        nextSub:
                          nextTel && nextTel.unitCount > 1
                            ? `${nextTel.perModelDmg} × ${nextTel.unitCount}`
                            : undefined,
                        deltaText: nextTel ? fmtDelta(tel.totalDmg, nextTel.totalDmg) : null,
                      },
                    ]
                  : []),
                ...(tel.dps !== null
                  ? [
                      {
                        label: tel.dpsLabel,
                        curVal: tel.dpsDisplay,
                        nextVal: nextTel?.dpsDisplay,
                        deltaText: nextTel ? fmtDelta(tel.dps, nextTel.dps) : null,
                      },
                    ]
                  : []),
                ...(tel.atkSpd !== null
                  ? [
                      {
                        label: 'Atk Spd',
                        curVal: tel.atkSpdDisplay,
                        nextVal: nextTel?.atkSpdDisplay,
                        deltaText: nextTel
                          ? fmtDelta(tel.atkSpd, nextTel.atkSpd, 2, '/s')
                          : null,
                      },
                    ]
                  : []),
                ...(tel.speedNum !== null
                  ? [
                      {
                        label: 'Speed',
                        curVal: tel.speedDisplay,
                        nextVal: nextTel?.speedDisplay,
                        deltaText: nextTel ? fmtDelta(tel.speedNum, nextTel.speedNum) : null,
                      },
                    ]
                  : []),
                ...(tel.rangeNum !== null
                  ? [
                      {
                        label: 'Range',
                        curVal: tel.rangeDisplay,
                        nextVal: nextTel?.rangeDisplay,
                        deltaText: nextTel
                          ? fmtDelta(
                              tel.rangeNum,
                              nextTel.rangeNum,
                              0,
                              def.kind === 'spell' ? 'px' : ''
                            )
                          : null,
                      },
                    ]
                  : []),
                ...(def.kind === 'unit'
                  ? [
                      {
                        label: 'Count',
                        curVal: `×${tel.unitCount}`,
                        nextVal: nextTel ? `×${nextTel.unitCount}` : undefined,
                        deltaText: nextTel ? fmtDelta(tel.unitCount, nextTel.unitCount) : null,
                      },
                    ]
                  : []),
                ...(def.kind === 'building'
                  ? [
                      {
                        label: 'Duration',
                        curVal: `${def.buildingDuration ?? 26}s`,
                        nextVal: nextTel ? `${def.buildingDuration ?? 26}s` : undefined,
                      },
                    ]
                  : []),
              ];

              return (
                <div
                  className="armory-info-backdrop"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCardInfoId(null);
                  }}
                >
                  <div
                    className={`armory-info-popup card-panel has-pinned-footer card-detail-popup faction-frame-${def.faction} ${
                      eff.isAwakened ? 'is-awakened' : ''
                    }`}
                    onClick={(e) => e.stopPropagation()}
                    role="dialog"
                    aria-modal="true"
                  >
                    <div className="popup-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <CardPortrait
                          cardId={cardInfoId}
                          size={52}
                          awakened={eff.isAwakened}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div className="card-detail-title-row">
                            <FactionManaBadge
                              faction={def.faction}
                              cost={def.manaCost}
                              size={26}
                              className="card-detail-mana-badge"
                            />
                            <h3 className="title-serif" style={{ color: 'var(--gold)' }}>
                              {eff.isAwakened ? `✦ ${eff.name}` : eff.name}
                            </h3>
                          </div>
                          <div className="card-detail-sub-row">
                            <span
                              className="card-detail-faction-chip"
                              style={{ color: cardFaction.textColor }}
                            >
                              <GameIcon id={cardFaction.icon} size={12} /> {cardFaction.name}
                            </span>
                            <span
                              className="card-detail-role-chip is-pill"
                              style={{
                                borderColor: ROLE_META[def.primaryRole].accentColor,
                                color: ROLE_META[def.primaryRole].accentColor,
                              }}
                            >
                              <GameIcon id={ROLE_META[def.primaryRole].icon} size={12} />{' '}
                              {getDynamicRoleTag(def, tel.unitCount)}
                            </span>
                            {unlocked ? (
                              <span
                                className={`card-star-pips ${isMaxLevel ? 'is-max' : ''}`}
                                aria-label={`Level ${level} of 5`}
                              >
                                {'★'.repeat(level)}
                                {'☆'.repeat(5 - level)}
                              </span>
                            ) : (
                              <>
                                <span className="card-star-pips is-locked-dim" aria-hidden="true">
                                  {'☆☆☆☆☆'}
                                </span>
                                <span className="shop-card-level is-locked">
                                  <GameIcon id="lock" size={11} /> Locked
                                </span>
                              </>
                            )}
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
                      {!unlocked && (
                        <div className="card-unlock-banner">
                          <GameIcon id="lock" size={13} />
                          <span>
                            {!factionUnlocked
                              ? `Unlocks with ${cardFaction.name} — ${cardFaction.unlockHint}`
                              : def.requiresHallLevel === 4
                              ? `Unlocks at ${FACTION_MASTERY_DEFS[def.faction].hallName} Lv.4`
                              : unlockCost
                              ? `Unlock in War College: ${unlockCost.coins.toLocaleString()} Coins${
                                  unlockCost.gems > 0
                                    ? ` · ${unlockCost.gems.toLocaleString()} Gems`
                                    : ''
                                }`
                              : 'Locked'}
                          </span>
                        </div>
                      )}
                      <div className="muted-text" style={{ color: '#f3e5c7', marginBottom: 10 }}>
                        {def.desc}
                      </div>

                      {def.traits && def.traits.length > 0 && (
                        <div className="card-detail-keyword-list" aria-label="Card traits">
                          {def.traits.map((traitKey) => {
                            const trait = TRAIT_META[traitKey];
                            return (
                              <div key={traitKey} className="card-detail-keyword-chip">
                                <span className="card-detail-keyword-badge">
                                  <GameIcon id={trait.icon} size={12} />
                                  <span>{trait.label}</span>
                                </span>
                                <span className="card-detail-keyword-desc">{trait.desc}</span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {isMaxLevel && (
                        <div className="card-max-level-badge">★★★★★ MAX</div>
                      )}

                      <table className={`card-upgrade-table ${isMaxLevel ? 'is-max-single' : ''}`}>
                        <thead>
                          <tr>
                            <th>Stat</th>
                            <th>{level}★</th>
                            {!isMaxLevel && <th>{level + 1}★</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {upgradeRows.map((r) => (
                            <tr key={r.label}>
                              <td className="upgrade-stat-lbl">{r.label}</td>
                              <td className="upgrade-stat-cur">
                                <span>{r.curVal}</span>
                                {r.curSub && <span className="stat-per-model">{r.curSub}</span>}
                              </td>
                              {!isMaxLevel && (
                                <td className="upgrade-stat-next">
                                  <div className="upgrade-next-val-wrap">
                                    <span>{r.nextVal}</span>
                                    {r.deltaText && (
                                      <span className="upgrade-stat-delta">({r.deltaText})</span>
                                    )}
                                  </div>
                                  {r.nextSub && <span className="stat-per-model">{r.nextSub}</span>}
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      <div className="card-detail-traits">
                        <div
                          className={`trait-line ${level >= 3 ? 'active' : ''} ${
                            level === 2 ? 'is-unlocks-next' : ''
                          }`}
                        >
                          <span>★★★: {def.lv3Trait}</span>
                          {level === 2 && (
                            <span className="trait-unlocks-next">Unlocks Next!</span>
                          )}
                        </div>
                        <div
                          className={`trait-line ${level >= 5 ? 'active' : ''} ${
                            level === 4 ? 'is-unlocks-next' : ''
                          }`}
                        >
                          <span>★★★★★: {def.lv5Trait}</span>
                          {level === 4 && (
                            <span className="trait-unlocks-next">Unlocks Next!</span>
                          )}
                        </div>
                      </div>

                      {ascDef && (
                        <div
                          className={`card-awakening-panel ${
                            eff.isAwakened ? 'is-awakened' : ''
                          }`}
                        >
                          <div className="card-awakening-header">
                            <CardPortrait cardId={cardInfoId} size={44} awakened />
                            <div className="card-awakening-title-block">
                              <div className="card-awakening-kicker">
                                {eff.isAwakened ? '✦ AWAKENED ASCENDED FORM' : '✦ ASCENDED AWAKENING'}
                              </div>
                              <strong className="card-awakening-name">{ascDef.name}</strong>
                              <div className="card-awakening-stats">+14% HP / +12% DMG</div>
                            </div>
                            <span
                              className={`card-awakening-status-chip ${
                                eff.isAwakened ? 'is-active' : ''
                              }`}
                            >
                              {eff.isAwakened ? 'Active' : 'Locked'}
                            </span>
                          </div>

                          {eff.isAwakened ? (
                            <div className="aspect-switcher-wrap">
                              <div className="aspect-switcher-label">
                                Active Aspect (Free 1-tap swap):
                              </div>
                              <div
                                className="aspect-switcher-row"
                                role="group"
                                aria-label="Ascended Aspect selector"
                              >
                                {[ascDef.aspectA, ascDef.aspectB].map((asp) => {
                                  const isActive = eff.aspect === asp.id;
                                  return (
                                    <button
                                      key={asp.id}
                                      type="button"
                                      aria-pressed={isActive}
                                      className={`aspect-choice-btn ${isActive ? 'is-active' : ''}`}
                                      onClick={() => onSwitchCardAspect?.(cardInfoId, asp.id)}
                                    >
                                      <div className="aspect-choice-top">
                                        <span className="aspect-choice-id">Aspect {asp.id}</span>
                                        <span className="aspect-choice-tag">{asp.shortTag}</span>
                                      </div>
                                      <strong className="aspect-choice-name">{asp.name}</strong>
                                      <span className="aspect-choice-desc">
                                        {renderHighlightedDecreeDesc(asp.desc)}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="awakening-gates-row">
                                <span
                                  className={`awakening-gate-chip ${
                                    hasPairedRelic ? 'is-met' : 'is-unmet'
                                  }`}
                                >
                                  <GameIcon id={pairedRelic?.icon ?? 'chest'} size={13} />
                                  <span>
                                    Relic: {pairedRelic?.name ?? ascDef.pairedRelicId}{' '}
                                    {hasPairedRelic ? '✓' : '· Unfound'}
                                  </span>
                                </span>
                                <span
                                  className={`awakening-gate-chip ${
                                    level >= 5 ? 'is-met' : 'is-unmet'
                                  }`}
                                >
                                  <span>
                                    {level >= 5 ? '5★ ✓' : `Requires 5★ (Now ${level}★)`}
                                  </span>
                                </span>
                              </div>

                              <div className="awakening-aspects-preview">
                                <div className="awakening-aspect-preview-line">
                                  <strong>Aspect A · {ascDef.aspectA.name}:</strong>{' '}
                                  {ascDef.aspectA.desc}
                                </div>
                                <div className="awakening-aspect-preview-line">
                                  <strong>Aspect B · {ascDef.aspectB.name}:</strong>{' '}
                                  {ascDef.aspectB.desc}
                                </div>
                              </div>

                              <button
                                type="button"
                                className="btn btn-primary awakening-cta-btn"
                                disabled={!awakenCheck.eligible}
                                title={awakenCheck.reason}
                                onClick={() => onAwakenCard?.(cardInfoId)}
                              >
                                {`Awaken · ${CARD_AWAKENING_COST.coins} Coins · ${CARD_AWAKENING_COST.wood} Wood · ${CARD_AWAKENING_COST.stone} Stone · ${CARD_AWAKENING_COST.gems} Gems`}
                              </button>
                              {!awakenCheck.eligible && awakenCheck.reason && (
                                <div className="awakening-reason-note">{awakenCheck.reason}</div>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="popup-footer card-detail-footer">
                      {!unlocked && def.requiresHallLevel === 4 ? (
                        <div className="shop-card-locked-note" style={{ flex: 1 }}>
                          <GameIcon id="lock" size={12} /> Unlocks at {FACTION_MASTERY_DEFS[def.faction].hallName} Lv.4
                        </div>
                      ) : !factionUnlocked ? (
                        <div className="shop-card-locked-note" style={{ flex: 1 }}>
                          <GameIcon id="lock" size={12} /> Unlock {cardFaction.name} first
                        </div>
                      ) : !unlocked && unlockCost ? (
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ flex: 1.3, minHeight: 44 }}
                          disabled={!canAffordUnlock}
                          onClick={() => onUnlockCard(cardInfoId)}
                        >
                          <span>Unlock ·</span>
                          <GameIcon id={RESOURCE_META.coins.icon} size={13} />
                          <span>{unlockCost.coins.toLocaleString()}</span>
                          {unlockCost.gems > 0 && (
                            <>
                              <GameIcon id={RESOURCE_META.gems.icon} size={13} />
                              <span>{unlockCost.gems.toLocaleString()}</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            className={`btn ${inDeck ? 'btn-primary' : ''}`}
                            style={{ flex: 1, minHeight: 44 }}
                            disabled={!inDeck && save.equippedDeck.length >= MAX_DECK_SIZE}
                            onClick={() => onToggleDeckCard(cardInfoId)}
                          >
                            {inDeck ? '✓ In Deck' : '+ Equip'}
                          </button>
                          {nextCost && (
                            <button
                              type="button"
                              className="btn btn-green"
                              style={{ flex: 1.3, minHeight: 44 }}
                              disabled={wcLocked || !canAffordUpgrade}
                              onClick={() => onUpgradeCard(cardInfoId)}
                            >
                              {wcLocked ? (
                                `Needs War College Lv.${level}`
                              ) : (
                                <>
                                  <span>Upgrade</span>
                                  <GameIcon id={RESOURCE_META.coins.icon} size={13} />
                                  <span>{nextCost.coins.toLocaleString()}</span>
                                  {isDiscounted && (
                                    <span
                                      className="card-discount-badge"
                                      title={`${FACTION_MASTERY_DEFS[def.faction].hallName} Lv.2+ (-15% Coins)`}
                                    >
                                      -15%
                                    </span>
                                  )}
                                  {nextCost.gems > 0 && (
                                    <>
                                      <GameIcon id={RESOURCE_META.gems.icon} size={13} />
                                      <span>{nextCost.gems.toLocaleString()}</span>
                                    </>
                                  )}
                                </>
                              )}
                            </button>
                          )}
                        </>
                      )}
                      <button
                        type="button"
                        className={`btn ${inCompare ? 'btn-primary' : ''}`}
                        style={{ flex: 0.9, minHeight: 44 }}
                        onClick={() => {
                          setCompareMode(true);
                          toggleCompareCard(cardInfoId);
                          setCardInfoId(null);
                        }}
                      >
                        {inCompare ? 'In Compare' : 'Compare'}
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
                            '--world-bg': `url(./sprites/${WORLD_THUMB_KEYS[expId]}.webp)`,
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

      {/* Royal Museum Modal (Boss Relics & Ascended Codex) */}
      {modal === 'museum' && (() => {
        const discoveredList = save.discoveredAscendedIds ?? [];
        const discoveredSet = new Set(discoveredList);
        const ownedRelicCount = RELIC_DEFS.filter((r) => (ownedRelicsMap[r.id] ?? 0) > 0).length;
        const pureAscended = ASCENDED_PERK_DEFS.filter((p) => !p.secondaryFactionId && p.factionId);
        const mixedAscended = ASCENDED_PERK_DEFS.filter((p) => p.secondaryFactionId || p.category === 'role');

        const universalRelics = RELIC_DEFS.filter((r) => r.worldId === 'any');
        const renderRelicTile = (relic: RelicDef) => {
          const lv = ownedRelicsMap[relic.id] ?? 0;
          const owned = lv > 0;
          const equipped = equippedRelicsList.includes(relic.id);
          const catalyst = RELIC_CATALYST_MAP.get(relic.id);
          const catalystAwakened = catalyst
            ? isCardAwakened(catalyst.cardId, save)
            : false;

          return (
            <button
              key={relic.id}
              type="button"
              className={`select-card museum-relic-tile perk-rarity-${relic.rarity} ${
                equipped ? 'active is-equipped' : ''
              } ${owned ? 'is-owned' : 'is-locked'}`}
              onClick={() => {
                soundEngine.playUiTap('tab');
                setSelectedMuseumRelicId(relic.id as RelicId);
              }}
            >
              {equipped && (
                <span className="museum-tile-equipped-badge" title="Equipped" aria-label="Equipped">
                  ✓
                </span>
              )}
              {catalyst && (
                <span
                  className={`museum-tile-catalyst-dot ${
                    catalystAwakened ? 'is-awakened' : owned ? 'is-owned' : ''
                  }`}
                  title={`Catalyst: ${catalyst.baseName} → ${catalyst.ascendedName}`}
                  aria-label="Awakening Catalyst"
                >
                  ✦
                </span>
              )}
              <div className={`relic-medallion perk-rarity-${relic.rarity}`}>
                <GameIcon id={relic.icon} size={36} />
              </div>
              <strong className="museum-tile-name">{relic.name}</strong>
              {owned ? (
                <span className="museum-relic-lv-badge">
                  Lv.{lv}/{relic.maxLevel}
                </span>
              ) : (
                <span className="museum-relic-lock-badge">
                  <GameIcon id="lock" size={11} /> Lock
                </span>
              )}
            </button>
          );
        };

        const detailRelic = selectedMuseumRelicId
          ? getRelicDefById(selectedMuseumRelicId) ?? null
          : null;
        const detailCodexPerk = selectedCodexPerkId
          ? ASCENDED_PERK_DEFS.find((p) => p.id === selectedCodexPerkId) ?? null
          : null;

        return (
          <div
            className="modal-backdrop"
            onClick={() => {
              soundEngine.playUiTap('modal_close');
              setSelectedMuseumRelicId(null);
              setSelectedCodexPerkId(null);
              setModal('none');
            }}
          >
            <div
              className="modal-card museum-modal"
              style={{ maxWidth: 900 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="Royal Museum"
            >
              <div className="modal-header museum-modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <GameIcon id="trophy" size={24} />
                  <div>
                    <h2 className="title-serif" style={{ margin: 0 }}>Royal Museum</h2>
                    <div className="muted-text" style={{ fontSize: 12 }}>
                      Boss Relics &amp; Ascended Decree Codex
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-icon btn-close"
                  onClick={() => {
                    soundEngine.playUiTap('modal_close');
                    setSelectedMuseumRelicId(null);
                    setSelectedCodexPerkId(null);
                    setModal('none');
                  }}
                  aria-label="Close Royal Museum"
                >
                  ✕
                </button>
              </div>

              <div className="modal-scroll-body">
                {museumTab === 'relics' ? (
                  <div className="museum-relics-view">
                    <div className="museum-status-banner">
                      <div className="museum-slots-pill">
                        <GameIcon id="crown" size={15} />
                        <span>
                          Slots: <strong>{equippedRelicsList.length}/{maxEquippedRelics}</strong>
                        </span>
                        {save.castleLevels.keep < 4 && (
                          <span className="museum-slot-note">(+1 at Keep Lv.4)</span>
                        )}
                      </div>
                    </div>

                    {WORLD_ORDER.map((worldId) => {
                      const exp = EXPEDITIONS[worldId];
                      const worldRelics = getRelicsForWorld(worldId).filter(
                        (r) => r.worldId === worldId
                      );
                      const theme = WORLD_BIOME_THEME[worldId];
                      return (
                        <div key={worldId} className="museum-world-group">
                          <div
                            className="museum-world-group-head"
                            style={{ borderColor: theme.border }}
                          >
                            <span style={{ color: theme.accent, fontWeight: 800 }}>
                              {exp.name}
                            </span>
                            <span className="muted-text" style={{ fontSize: 11.5 }}>
                              {worldRelics.filter((r) => (ownedRelicsMap[r.id] ?? 0) > 0).length}/{worldRelics.length} Found
                            </span>
                          </div>
                          <div className="museum-relics-grid">
                            {worldRelics.map((relic) => renderRelicTile(relic))}
                          </div>
                        </div>
                      );
                    })}

                    {universalRelics.length > 0 && (
                      <div className="museum-world-group">
                        <div
                          className="museum-world-group-head"
                          style={{ borderColor: 'rgba(255, 213, 79, 0.55)' }}
                        >
                          <span style={{ color: 'var(--gold)', fontWeight: 800 }}>
                            Universal Relics (All Worlds)
                          </span>
                          <span className="muted-text" style={{ fontSize: 11.5 }}>
                            {universalRelics.filter((r) => (ownedRelicsMap[r.id] ?? 0) > 0).length}/{universalRelics.length} Found
                          </span>
                        </div>
                        <div className="museum-relics-grid">
                          {universalRelics.map((relic) => renderRelicTile(relic))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="museum-codex-view">
                    <div className="museum-status-banner">
                      <div className="museum-slots-pill">
                        <GameIcon id="spark" size={15} />
                        <span>
                          Discovered: <strong>{discoveredList.length}/{ASCENDED_PERK_DEFS.length}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="museum-codex-section-head">
                      Pure Faction Ascended ({pureAscended.filter((p) => discoveredSet.has(p.id)).length}/{pureAscended.length})
                    </div>
                    <div className="museum-codex-grid">
                      {pureAscended.map((perk) => {
                        const discovered = discoveredSet.has(perk.id);
                        const fDefCodex = perk.factionId ? FACTION_DEFS[perk.factionId] : null;
                        return (
                          <button
                            key={perk.id}
                            type="button"
                            className={`select-card museum-codex-tile ${
                              fDefCodex ? `faction-frame-${fDefCodex.id}` : ''
                            } ${discovered ? 'is-discovered' : 'is-undiscovered'}`}
                            onClick={() => {
                              soundEngine.playUiTap('tab');
                              setSelectedCodexPerkId(perk.id);
                            }}
                          >
                            <div
                              className="museum-codex-emblem"
                              style={
                                fDefCodex
                                  ? { borderColor: fDefCodex.accentColor }
                                  : undefined
                              }
                            >
                              <GameIcon id={perk.icon} size={26} />
                            </div>
                            <strong
                              className="museum-tile-name"
                              style={{ color: fDefCodex ? fDefCodex.textColor : 'var(--gold)' }}
                            >
                              {perk.name}
                            </strong>
                            <span className="perk-combo-chip">{perk.comboLabel}</span>
                            <span className={`museum-codex-badge ${discovered ? 'is-done' : ''}`}>
                              {discovered ? '✓ Discovered' : 'Undiscovered'}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="museum-codex-section-head" style={{ marginTop: 14 }}>
                      Mixed &amp; Role Ascended ({mixedAscended.filter((p) => discoveredSet.has(p.id)).length}/{mixedAscended.length})
                    </div>
                    <div className="museum-codex-grid">
                      {mixedAscended.map((perk) => {
                        const discovered = discoveredSet.has(perk.id);
                        return (
                          <button
                            key={perk.id}
                            type="button"
                            className={`select-card museum-codex-tile ${
                              discovered ? 'is-discovered' : 'is-undiscovered'
                            }`}
                            onClick={() => {
                              soundEngine.playUiTap('tab');
                              setSelectedCodexPerkId(perk.id);
                            }}
                          >
                            <div className="museum-codex-emblem">
                              <GameIcon id={perk.icon} size={26} />
                            </div>
                            <strong className="museum-tile-name" style={{ color: 'var(--gold)' }}>
                              {perk.name}
                            </strong>
                            <span className="perk-combo-chip">{perk.comboLabel}</span>
                            <span className={`museum-codex-badge ${discovered ? 'is-done' : ''}`}>
                              {discovered ? '✓ Discovered' : 'Undiscovered'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="museum-tabs-bar" role="tablist" aria-label="Royal Museum sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={museumTab === 'relics'}
                  className={`btn ${museumTab === 'relics' ? 'btn-primary' : ''}`}
                  onClick={() => {
                    soundEngine.playUiTap('tab');
                    setSelectedMuseumRelicId(null);
                    setSelectedCodexPerkId(null);
                    setMuseumTab('relics');
                  }}
                >
                  <GameIcon id="chest" size={16} />
                  <span>Boss Relics ({ownedRelicCount}/{RELIC_DEFS.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={museumTab === 'codex'}
                  className={`btn ${museumTab === 'codex' ? 'btn-primary' : ''}`}
                  onClick={() => {
                    soundEngine.playUiTap('tab');
                    setSelectedMuseumRelicId(null);
                    setSelectedCodexPerkId(null);
                    setMuseumTab('codex');
                  }}
                >
                  <GameIcon id="scroll" size={16} />
                  <span>Ascended Codex ({discoveredList.length}/{ASCENDED_PERK_DEFS.length})</span>
                </button>
              </div>
            </div>

            {detailRelic && (() => {
              const lv = ownedRelicsMap[detailRelic.id] ?? 0;
              const owned = lv > 0;
              const equipped = equippedRelicsList.includes(detailRelic.id);
              const slotsFull = equippedRelicsList.length >= maxEquippedRelics;
              const nextCost =
                owned && lv < detailRelic.maxLevel ? detailRelic.upgradeCosts[lv - 1] : null;
              const canAffordUpgrade = nextCost
                ? canAfford(save.resources, nextCost)
                : false;
              const catalyst = RELIC_CATALYST_MAP.get(detailRelic.id);
              const catalystAwakened = catalyst
                ? isCardAwakened(catalyst.cardId, save)
                : false;

              return (
                <div
                  className="armory-info-backdrop"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedMuseumRelicId(null);
                  }}
                >
                  <div
                    className={`armory-info-popup card-panel has-pinned-footer perk-rarity-${detailRelic.rarity}`}
                    onClick={(e) => e.stopPropagation()}
                    role="dialog"
                    aria-modal="true"
                    aria-label={detailRelic.name}
                  >
                    <div className="popup-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                        <div className={`relic-medallion is-large perk-rarity-${detailRelic.rarity}`}>
                          <GameIcon id={detailRelic.icon} size={40} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <h3 className="title-serif" style={{ color: 'var(--gold)', margin: 0 }}>
                            {detailRelic.name}
                          </h3>
                          <div className="museum-relic-meta-row">
                            <span className={`museum-rarity-tag rarity-${detailRelic.rarity}`}>
                              {detailRelic.rarity}
                            </span>
                            {owned ? (
                              <span className="museum-relic-lv-badge">
                                Lv.{lv}/{detailRelic.maxLevel}
                              </span>
                            ) : (
                              <span className="museum-relic-lock-badge">
                                <GameIcon id="lock" size={11} /> Unfound
                              </span>
                            )}
                            {equipped && (
                              <span className="museum-equipped-tag">✓ Equipped</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-icon btn-close"
                        onClick={() => setSelectedMuseumRelicId(null)}
                        aria-label="Close relic details"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="popup-scroll-body">
                      {catalyst && (
                        <div
                          className={`museum-catalyst-badge ${
                            catalystAwakened ? 'is-awakened' : owned ? 'is-owned' : 'is-unfound'
                          }`}
                          style={{ marginBottom: 10 }}
                        >
                          <span className="museum-catalyst-text">
                            Catalyst: {catalyst.baseName} → {catalyst.ascendedName}
                          </span>
                          <span className="museum-catalyst-status">
                            {catalystAwakened
                              ? '✦ Awakened'
                              : owned
                              ? 'Owned'
                              : 'Unfound'}
                          </span>
                        </div>
                      )}

                      {owned ? (
                        <>
                          <div className="museum-relic-desc">
                            {renderHighlightedDecreeDesc(detailRelic.levelDescs[lv - 1])}
                          </div>
                          {nextCost && (
                            <>
                              <div className="museum-relic-next">
                                <strong>Lv.{lv + 1}:</strong>{' '}
                                {renderHighlightedDecreeDesc(detailRelic.levelDescs[lv])}
                              </div>
                              <div className="cost-row" style={{ marginTop: 10 }}>
                                {(['coins', 'wood', 'stone', 'gems'] as ResourceKey[])
                                  .filter((k) => nextCost[k] > 0)
                                  .map((k) => {
                                    const enough = save.resources[k] >= nextCost[k];
                                    return (
                                      <span
                                        key={k}
                                        className={`cost-chip ${enough ? '' : 'missing'}`}
                                        title={`${RESOURCE_META[k].label}: ${save.resources[k].toLocaleString()} / ${nextCost[k].toLocaleString()}`}
                                      >
                                        <GameIcon id={RESOURCE_META[k].icon} size={14} />{' '}
                                        {nextCost[k].toLocaleString()}
                                      </span>
                                    );
                                  })}
                              </div>
                            </>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="museum-relic-desc" style={{ opacity: 0.9 }}>
                            {renderHighlightedDecreeDesc(detailRelic.levelDescs[0])}
                          </div>
                          <div className="museum-relic-hint">
                            <GameIcon id="lock" size={14} />
                            <span>{detailRelic.unlockHint}</span>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="popup-footer card-detail-footer">
                      {owned ? (
                        <>
                          <button
                            type="button"
                            className={`btn ${equipped ? 'btn-primary' : ''}`}
                            style={{ flex: 1, minHeight: 44 }}
                            disabled={!equipped && slotsFull}
                            onClick={() => onEquipRelic?.(detailRelic.id)}
                          >
                            {equipped
                              ? 'Unequip'
                              : slotsFull
                              ? `Slots Full (${maxEquippedRelics}/${maxEquippedRelics})`
                              : 'Equip'}
                          </button>
                          {nextCost ? (
                            <button
                              type="button"
                              className="btn btn-green museum-relic-upgrade-btn"
                              style={{ minHeight: 44 }}
                              disabled={!canAffordUpgrade}
                              onClick={() => onUpgradeRelic?.(detailRelic.id)}
                            >
                              <span>Upgrade</span>
                              {(['coins', 'wood', 'stone', 'gems'] as ResourceKey[])
                                .filter((k) => nextCost[k] > 0)
                                .map((k) => (
                                  <span key={k} className="relic-cost-inline">
                                    <GameIcon id={RESOURCE_META[k].icon} size={12} />
                                    <span>{nextCost[k].toLocaleString()}</span>
                                  </span>
                                ))}
                            </button>
                          ) : (
                            <span className="cost-chip shop-card-max-chip">★ MAX</span>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          className="btn"
                          style={{ flex: 1, minHeight: 44 }}
                          onClick={() => setSelectedMuseumRelicId(null)}
                        >
                          Close
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {detailCodexPerk && (() => {
              const discovered = discoveredSet.has(detailCodexPerk.id);
              const f1 = detailCodexPerk.factionId ? FACTION_DEFS[detailCodexPerk.factionId] : null;
              const f2 = detailCodexPerk.secondaryFactionId
                ? FACTION_DEFS[detailCodexPerk.secondaryFactionId]
                : null;
              const frameClass =
                !detailCodexPerk.secondaryFactionId && f1 ? `faction-frame-${f1.id}` : '';
              return (
                <div
                  className="armory-info-backdrop"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedCodexPerkId(null);
                  }}
                >
                  <div
                    className={`armory-info-popup card-panel has-pinned-footer ${frameClass}`}
                    onClick={(e) => e.stopPropagation()}
                    role="dialog"
                    aria-modal="true"
                    aria-label={detailCodexPerk.name}
                  >
                    <div className="popup-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                        <div
                          className="museum-codex-emblem is-large"
                          style={
                            !detailCodexPerk.secondaryFactionId && f1
                              ? { borderColor: f1.accentColor }
                              : undefined
                          }
                        >
                          <GameIcon id={detailCodexPerk.icon} size={34} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <h3
                            className="title-serif"
                            style={{
                              color:
                                !detailCodexPerk.secondaryFactionId && f1
                                  ? f1.textColor
                                  : 'var(--gold)',
                              margin: 0,
                            }}
                          >
                            {detailCodexPerk.name}
                          </h3>
                          <div className="museum-relic-meta-row">
                            <span className="perk-combo-chip">{detailCodexPerk.comboLabel}</span>
                            {f1 && f2 ? (
                              <span className="muted-text" style={{ fontSize: 11.5 }}>
                                {f1.name} + {f2.name}
                              </span>
                            ) : f1 ? (
                              <span className="muted-text" style={{ fontSize: 11.5 }}>
                                {f1.name}
                              </span>
                            ) : (
                              <span className="muted-text" style={{ fontSize: 11.5 }}>
                                Role Capstone
                              </span>
                            )}
                            <span className={`museum-codex-badge ${discovered ? 'is-done' : ''}`}>
                              {discovered ? '✓ Discovered' : 'Undiscovered'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-icon btn-close"
                        onClick={() => setSelectedCodexPerkId(null)}
                        aria-label="Close ascended decree details"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="popup-scroll-body">
                      <div className="museum-relic-desc">
                        {renderHighlightedDecreeDesc(detailCodexPerk.desc)}
                      </div>
                      <div className="museum-relic-hint" style={{ marginTop: 12 }}>
                        <GameIcon id="spark" size={14} />
                        <span>
                          Reach {detailCodexPerk.comboLabel} points from Royal Decrees in battle to
                          unlock this Ascended draft.
                        </span>
                      </div>
                    </div>

                    <div className="popup-footer card-detail-footer">
                      <button
                        type="button"
                        className="btn"
                        style={{ flex: 1, minHeight: 44 }}
                        onClick={() => setSelectedCodexPerkId(null)}
                      >
                        Close
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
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
