import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BOSS_WALK_ANIM,
  DEFAULT_VILLAGER_WALK_ANIM,
  drawAnimatedAttackSprite,
  drawAnimatedWalkSprite,
  MIN_BOSS_WALK_CYCLES_PER_SEC,
  MIN_WALK_CYCLES_PER_SEC,
  SOLDIER_WALK_ANIM,
} from '../game/animator';
import { AudioDebugEntry, MusicMode, SfxSampleKey, soundEngine } from '../game/audio';
import {
  BATTLE_KEEP_PLATFORM_ANCHORS,
  CARD_DEFS,
  CASTLE_BUILDINGS,
  COMMANDER_DEFS,
  ENEMY_TOWER_DEFS,
  EXPEDITIONS,
  FACTION_BATTLE_KEEP_ANCHORS,
  FACTION_DEFS,
  getBattleKeepSpriteKey,
  getCardStatsAtLevel,
  getCastleBuildingSpriteKey,
  getEnemyGateSpriteKey,
  ROYAL_KITS,
  WORLD_ORDER,
} from '../game/data';
import { getBattleKeepDrawBox, getCommanderAnchorPos } from '../game/expeditionEngine';
import { drawMonarchWithWeapon, drawReadyCommanderSprite } from '../game/monarchRenderer';
import {
  ALL_CARD_IDS,
  ALL_COMMANDER_IDS,
  ALL_FACTION_IDS,
  CardId,
  CommanderId,
  ExpeditionId,
  FactionId,
  MonarchGender,
  RoyalKitId,
} from '../game/saveSchema';
import {
  getEffectiveFrameTransform,
  getSpriteOffsets,
  pruneEmptyOffsets,
  setRuntimeSpriteOffsets,
  SpriteOffsetMap,
} from '../game/spriteOffsets';
import { FACTION_TURRET_SPRITE_KEYS, spriteRegistry } from '../game/sprites';
import { CardPortrait, CommanderPortrait } from './Portraits';

type StudioTab =
  | 'units'
  | 'heroes'
  | 'commanders'
  | 'spells'
  | 'buildings'
  | 'gates'
  | 'props'
  | 'audio';
type AnimMode = 'walk' | 'attack' | 'loop' | 'side-by-side';
type SheetAction = 'walk' | 'attack';
type BackdropMode = 'arena' | 'dark' | 'checker';
type HeroScale = 1 | 1.5 | 2;

const MONARCH_GENDERS: MonarchGender[] = ['king', 'queen'];
const ROYAL_KIT_IDS: RoyalKitId[] = ['crossbow', 'longbow', 'warstaff'];
const GATE_TIERS: ReadonlyArray<{
  id: 'standard' | 'miniboss' | 'boss';
  label: string;
  waveHint: string;
  waveNumber: number;
  badgeBg: string;
  badgeColor: string;
}> = [
  {
    id: 'standard',
    label: 'Standard Gate',
    waveHint: 'Waves 1–4, 6–9…',
    waveNumber: 1,
    badgeBg: 'rgba(59, 130, 246, 0.2)',
    badgeColor: '#93c5fd',
  },
  {
    id: 'miniboss',
    label: 'Miniboss Gate',
    waveHint: 'Waves 5, 15, 25…',
    waveNumber: 5,
    badgeBg: 'rgba(245, 158, 11, 0.22)',
    badgeColor: '#fcd34d',
  },
  {
    id: 'boss',
    label: 'Boss Fortress',
    waveHint: 'Waves 10, 20, 30…',
    waveNumber: 10,
    badgeBg: 'rgba(239, 68, 68, 0.22)',
    badgeColor: '#fca5a5',
  },
];

const PROP_SPRITE_LIST: ReadonlyArray<{ key: string; label: string; note: string }> = [
  { key: 'prop_cache_mana', label: 'Mana Crystal Cache', note: 'Breakable arena cache (mana burst)' },
  { key: 'prop_cache_crate', label: 'Supply Crate Cache', note: 'Breakable arena cache (gold drop)' },
  { key: 'prop_cache_drum', label: 'War Drum Cache', note: 'Breakable arena cache (haste rally)' },
  { key: 'prop_banner_dawn', label: 'Dawn Banner', note: 'Paladin Aurelia consecrated banner zone' },
  { key: 'prop_keg', label: 'Powder Keg', note: 'Barrel Roll & Keg Barrage drop VFX' },
  { key: 'prop_meteor', label: 'Comet / Meteor', note: 'Comet Strike & Meteor Shower drop VFX' },
  { key: 'prop_tree', label: 'Pine Tree', note: 'Arena scenic prop (fallback)' },
  { key: 'prop_bush', label: 'Shrub / Bush', note: 'Arena scenic prop (fallback)' },
  { key: 'prop_rock', label: 'Boulder / Rock', note: 'Arena scenic prop (fallback)' },
  { key: 'prop_ruin', label: 'Stone Ruin', note: 'Arena scenic prop (fallback)' },
  { key: 'prop_crystal', label: 'Arcane Crystal', note: 'Arena scenic prop (fallback)' },
  { key: 'prop_frame_pine', label: 'Frame: Pine Cluster', note: 'Elven Greatwood gate flank prop' },
  { key: 'prop_frame_shrub_rock', label: 'Frame: Shrub & Rock', note: 'Elven Greatwood gate/keep base prop' },
  { key: 'prop_frame_ivy_ruin', label: 'Frame: Ivy Pillar', note: 'Orc War-Marsh gate flank prop' },
  { key: 'prop_frame_marsh_fern', label: 'Frame: Marsh Rubble', note: 'Orc War-Marsh gate/keep base prop' },
  { key: 'prop_frame_quarry_cliff', label: 'Frame: Quarry Cliff', note: 'Spartan Sun-Gorge gate flank prop' },
  { key: 'prop_frame_quarry_rubble', label: 'Frame: Quarry Rubble', note: 'Spartan Sun-Gorge gate/keep base prop' },
  { key: 'prop_frame_crystal_outcrop', label: 'Frame: Crystal Outcrop', note: 'Wizard Ember-Spire gate flank prop' },
  { key: 'prop_frame_crystal_rubble', label: 'Frame: Crystal Rubble', note: 'Wizard Ember-Spire gate/keep base prop' },
  { key: 'prop_barricade_sylvan', label: 'Barricade: Sylvan Logs', note: 'Elven Greatwood W1–2 locked bridge barricade' },
  { key: 'prop_barricade_solar', label: 'Barricade: Spartan Shields', note: 'Spartan Sun-Gorge W1 locked bridge barricade' },
  { key: 'prop_marsh_mire', label: 'Hazard: Marsh Mire', note: 'Orc War-Marsh slow mud patch decal' },
  { key: 'prop_leyline_rune', label: 'Rune: Arcane Leyline', note: 'Wizard Ember-Spire Haste/Ward rune pad' },
];

const CITADEL_NPC_LIST: ReadonlyArray<{
  key: string;
  label: string;
  note: string;
  drawSize: number;
  sfxKey: SfxSampleKey;
  pokeKind: 'villager' | 'villager_female' | 'sheep' | 'chicken';
}> = [
  {
    key: 'npc_villager_a_walk',
    label: 'Town Villager (Male)',
    note: 'Citadel cobblestone walker & doorway visitor (6f)',
    drawSize: 40,
    sfxKey: 'villager_poke',
    pokeKind: 'villager',
  },
  {
    key: 'npc_villager_b_walk',
    label: 'Town Villager (Female)',
    note: 'Citadel cobblestone walker & doorway visitor (6f)',
    drawSize: 40,
    sfxKey: 'villager_poke_f',
    pokeKind: 'villager_female',
  },
  {
    key: 'npc_sheep_walk',
    label: 'Meadow Sheep',
    note: 'Grazing meadow critter · tap poke & gentle drag (6f)',
    drawSize: 42,
    sfxKey: 'sheep_baa',
    pokeKind: 'sheep',
  },
  {
    key: 'npc_chicken_walk',
    label: 'Meadow Chicken',
    note: 'Scuttling meadow critter · tap poke & gentle drag (6f)',
    drawSize: 34,
    sfxKey: 'chicken_cluck',
    pokeKind: 'chicken',
  },
];

const UNIT_CARD_IDS: CardId[] = ALL_CARD_IDS.filter((id) => CARD_DEFS[id].kind === 'unit');
const ASCENDED_STUDIO_LIST: ReadonlyArray<{
  id: 'asc_paladin' | 'asc_starleaf' | 'asc_strategos' | 'asc_juggernaut' | 'asc_archmage';
  cardId: CardId;
}> = [
  { id: 'asc_paladin', cardId: 'sun_knight' },
  { id: 'asc_starleaf', cardId: 'elf_archer' },
  { id: 'asc_strategos', cardId: 'spartan_captain' },
  { id: 'asc_juggernaut', cardId: 'orc_brute' },
  { id: 'asc_archmage', cardId: 'wiz_pyro' },
];
type AscendedStudioId = (typeof ASCENDED_STUDIO_LIST)[number]['id'];
type StudioUnitKey = CardId | AscendedStudioId;
const ASCENDED_STUDIO_BY_ID: Record<
  AscendedStudioId,
  (typeof ASCENDED_STUDIO_LIST)[number]
> = Object.fromEntries(ASCENDED_STUDIO_LIST.map((u) => [u.id, u])) as Record<
  AscendedStudioId,
  (typeof ASCENDED_STUDIO_LIST)[number]
>;
const SPELL_CARD_IDS: CardId[] = ALL_CARD_IDS.filter((id) => CARD_DEFS[id].kind === 'spell');
const BUILDING_CARD_IDS: CardId[] = ALL_CARD_IDS.filter((id) => CARD_DEFS[id].kind === 'building');
const EXPEDITION_IDS: ExpeditionId[] = WORLD_ORDER;
const BUILDING_LIST = Object.values(CASTLE_BUILDINGS);

const SPEEDS = [0.25, 0.5, 1, 1.5, 2] as const;
const ZOOMS = [1, 2, 3, 4] as const;

function hasCustomOffset(map: SpriteOffsetMap, spriteKey?: string): boolean {
  if (!spriteKey) return false;
  const cfg = map[spriteKey];
  if (!cfg) return false;
  if ((cfg.dx ?? 0) !== 0 || (cfg.dy ?? 0) !== 0) return true;
  if (typeof cfg.scale === 'number' && cfg.scale !== 1) return true;
  return Boolean(cfg.frames && Object.keys(cfg.frames).length > 0);
}

function cloneMap(map: SpriteOffsetMap): SpriteOffsetMap {
  return JSON.parse(JSON.stringify(map)) as SpriteOffsetMap;
}

function getFrameCount(spriteKey?: string, fallback = 6): number {
  if (!spriteKey) return fallback;
  const img = spriteRegistry.get(spriteKey);
  if (!img || img.height <= 0) return fallback;
  return Math.max(1, Math.round(img.width / img.height));
}

const panelStyle: React.CSSProperties = {
  background: '#1b202b',
  border: '1px solid #2e3646',
  borderRadius: 10,
  padding: 12,
};

const btnStyle = (active = false): React.CSSProperties => ({
  background: active ? '#3b82f6' : '#252c3b',
  color: active ? '#ffffff' : '#dce2f0',
  border: `1px solid ${active ? '#60a5fa' : '#3a4458'}`,
  borderRadius: 6,
  padding: '5px 10px',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
});

const smallNudgeBtn: React.CSSProperties = {
  background: '#252c3b',
  color: '#e6ecf7',
  border: '1px solid #3a4458',
  borderRadius: 4,
  padding: '2px 7px',
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer',
};

function drawHeroBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  footY: number,
  mode: BackdropMode
): void {
  if (mode === 'arena') {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#365836');
    sky.addColorStop(0.66, '#4c7542');
    sky.addColorStop(0.67, '#6b5a42');
    sky.addColorStop(1, '#4c3e2c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, footY - 12, w, 24);
  } else if (mode === 'checker') {
    const cell = 16;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        ctx.fillStyle = ((x / cell + y / cell) & 1) === 0 ? '#2b313e' : '#3a4252';
        ctx.fillRect(x, y, cell, cell);
      }
    }
  } else {
    ctx.fillStyle = '#141821';
    ctx.fillRect(0, 0, w, h);
  }
}

const MonarchPreviewCard: React.FC<{
  gender: MonarchGender;
  kitId: RoyalKitId;
  backdrop: BackdropMode;
  facingLeft: boolean;
  scale: HeroScale;
  globalFlourishNonce: number;
}> = ({ gender, kitId, backdrop, facingLeft, scale, globalFlourishNonce }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const attackProgRef = useRef(0);
  const elapsedRef = useRef(0);
  const kit = ROYAL_KITS[kitId];
  const readyKey = `${gender}_${kitId}_ready`;
  const hasReadySprite = Boolean(spriteRegistry.get(readyKey));

  useEffect(() => {
    if (globalFlourishNonce > 0) {
      attackProgRef.current = 1;
    }
  }, [globalFlourishNonce]);

  useEffect(() => {
    let raf = 0;
    let lastTs = performance.now();

    const tick = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      elapsedRef.current += dt;
      if (attackProgRef.current > 0) {
        attackProgRef.current = Math.max(0, attackProgRef.current - dt / 0.42);
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const w = canvas.width;
        const h = canvas.height;
        const cx = Math.round(w / 2);
        const footY = Math.round(h * 0.82);
        ctx.clearRect(0, 0, w, h);
        drawHeroBackdrop(ctx, w, h, footY, backdrop);

        // Subtle command ring matching battle Keep Commander stance
        ctx.strokeStyle = 'rgba(255, 213, 79, 0.45)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(cx, footY, 26 * Math.min(1.4, scale), 10 * Math.min(1.4, scale), 0, 0, Math.PI * 2);
        ctx.stroke();

        drawMonarchWithWeapon(ctx, {
          gender,
          kitId,
          x: cx,
          footY,
          drawSize: 66 * scale,
          facingLeft,
          anim: { phase: 0, isMoving: false },
          elapsed: elapsedRef.current,
          attackProgress: attackProgRef.current,
          shadowScale: 1.45,
        });
      }

      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [gender, kitId, backdrop, facingLeft, scale]);

  const triggerLocalFlourish = () => {
    attackProgRef.current = 1;
  };

  return (
    <div
      onClick={triggerLocalFlourish}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerLocalFlourish();
        }
      }}
      style={{
        ...panelStyle,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        cursor: 'pointer',
        borderColor: `${kit.accentColor}66`,
      }}
      title="Click card to trigger attack flourish"
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div>
          <div style={{ fontWeight: 800, color: '#fbbf24', fontSize: 13.5 }}>
            {gender === 'king' ? 'King' : 'Queen'} · {kit.name}
          </div>
          <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
            {readyKey} · Skill: {kit.skillName}
          </div>
        </div>
        <span
          style={{
            fontSize: 10,
            fontWeight: 700,
            padding: '2px 7px',
            borderRadius: 99,
            whiteSpace: 'nowrap',
            background: hasReadySprite ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)',
            color: hasReadySprite ? '#6ee7b7' : '#fcd34d',
          }}
        >
          {hasReadySprite ? 'Ready Sprite' : 'Modular Fallback'}
        </span>
      </div>

      <canvas
        ref={canvasRef}
        width={260}
        height={210}
        style={{
          width: '100%',
          height: 'auto',
          borderRadius: 8,
          border: '1px solid #333e54',
          display: 'block',
        }}
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#94a3b8' }}>
        <span>{kit.subtitle}</span>
        <span style={{ color: '#93c5fd', fontWeight: 600 }}>Click to flourish</span>
      </div>
    </div>
  );
};

const CommanderReadyPreviewCard: React.FC<{
  commanderId: Exclude<CommanderId, 'monarch'>;
  backdrop: BackdropMode;
  facingLeft: boolean;
  scale: HeroScale;
  globalFlourishNonce: number;
}> = ({ commanderId, backdrop, facingLeft, scale, globalFlourishNonce }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const attackProgRef = useRef(0);
  const elapsedRef = useRef(0);
  const cmd = COMMANDER_DEFS[commanderId];
  const faction = FACTION_DEFS[cmd.factionId];
  const readyKey = cmd.readySpriteKey ?? `cmd_${commanderId}_ready`;
  const hasReadySprite = Boolean(spriteRegistry.get(readyKey));

  useEffect(() => {
    if (globalFlourishNonce > 0) {
      attackProgRef.current = 1;
    }
  }, [globalFlourishNonce]);

  useEffect(() => {
    let raf = 0;
    let lastTs = performance.now();

    const tick = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      elapsedRef.current += dt;
      if (attackProgRef.current > 0) {
        attackProgRef.current = Math.max(0, attackProgRef.current - dt / 0.42);
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const w = canvas.width;
        const h = canvas.height;
        const cx = Math.round(w / 2);
        const footY = Math.round(h * 0.82);
        ctx.clearRect(0, 0, w, h);
        drawHeroBackdrop(ctx, w, h, footY, backdrop);

        ctx.strokeStyle = 'rgba(255, 213, 79, 0.45)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(cx, footY, 26 * Math.min(1.4, scale), 10 * Math.min(1.4, scale), 0, 0, Math.PI * 2);
        ctx.stroke();

        const readyImg = spriteRegistry.get(readyKey);
        if (readyImg && readyImg.width > 0 && readyImg.height > 0) {
          const sfx = cmd.keepAttack?.sfx;
          const recoilStyle =
            sfx === 'heavy_slash' || sfx === 'boulder'
              ? 'heavy'
              : sfx === 'arcane' || sfx === 'fire'
              ? 'caster'
              : 'crossbow';
          drawReadyCommanderSprite(ctx, readyImg, {
            cacheKey: readyKey,
            x: cx,
            footY,
            drawSize: 66 * scale,
            facingLeft,
            elapsed: elapsedRef.current,
            attackProgress: attackProgRef.current,
            shadowScale: 1.45,
            recoilStyle,
          });
        }
      }

      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [readyKey, cmd, backdrop, facingLeft, scale]);

  const triggerLocalFlourish = () => {
    attackProgRef.current = 1;
  };

  return (
    <div
      onClick={triggerLocalFlourish}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerLocalFlourish();
        }
      }}
      style={{
        ...panelStyle,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        cursor: 'pointer',
        borderColor: `${cmd.accentColor}66`,
      }}
      title="Click card to trigger attack flourish"
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div>
          <div style={{ fontWeight: 800, color: cmd.accentColor, fontSize: 13.5 }}>
            {cmd.name} · {cmd.keepAttack?.name ?? 'Keep Shot'}
          </div>
          <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
            {readyKey} · {faction.name}
          </div>
        </div>
        <span
          style={{
            fontSize: 10,
            fontWeight: 700,
            padding: '2px 7px',
            borderRadius: 99,
            whiteSpace: 'nowrap',
            background: hasReadySprite ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)',
            color: hasReadySprite ? '#6ee7b7' : '#fcd34d',
          }}
        >
          {hasReadySprite ? 'Ready Sprite' : 'Pending'}
        </span>
      </div>

      <canvas
        ref={canvasRef}
        width={260}
        height={210}
        style={{
          width: '100%',
          height: 'auto',
          borderRadius: 8,
          border: '1px solid #333e54',
          display: 'block',
        }}
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#94a3b8' }}>
        <span>
          {cmd.keepAttack ? `${cmd.keepAttack.damage} DMG · ${cmd.keepAttack.cooldown.toFixed(2)}s` : cmd.activeName}
        </span>
        <span style={{ color: '#93c5fd', fontWeight: 600 }}>Click to flourish</span>
      </div>
    </div>
  );
};

const FACTION_BATTLE_KEEPS: ReadonlyArray<{
  faction: Exclude<FactionId, 'crownward'>;
  spriteKey: 'battle_keep_sylvan' | 'battle_keep_solar' | 'battle_keep_orcs' | 'battle_keep_pyre';
}> = [
  { faction: 'sylvan', spriteKey: 'battle_keep_sylvan' },
  { faction: 'solar', spriteKey: 'battle_keep_solar' },
  { faction: 'orcs', spriteKey: 'battle_keep_orcs' },
  { faction: 'pyre', spriteKey: 'battle_keep_pyre' },
];

const BattleKeepPreviewCard: React.FC<{
  keepLevel: 1 | 2 | 3 | 4 | 5;
  commanderFaction?: FactionId;
  backdrop: 'checker' | 'arena';
}> = ({ keepLevel, commanderFaction, backdrop }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keepKey = getBattleKeepSpriteKey(keepLevel, commanderFaction);
  const isFactionKeep = Boolean(commanderFaction && commanderFaction !== 'crownward');
  const anchor =
    (isFactionKeep && commanderFaction
      ? FACTION_BATTLE_KEEP_ANCHORS[commanderFaction]
      : undefined) ?? BATTLE_KEEP_PLATFORM_ANCHORS[keepLevel];
  const keepImg = spriteRegistry.get(keepKey);
  const cardTitle =
    isFactionKeep && commanderFaction
      ? `${FACTION_DEFS[commanderFaction].name} Keep`
      : `Keep Lv.${keepLevel}`;
  const titleColor =
    isFactionKeep && commanderFaction
      ? FACTION_DEFS[commanderFaction].accentColor
      : '#fbbf24';

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let raf = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const elapsed = (now - start) / 1000;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (backdrop === 'checker') {
        const cell = 14;
        for (let y = 0; y < h; y += cell) {
          for (let x = 0; x < w; x += cell) {
            ctx.fillStyle = ((x / cell + y / cell) & 1) === 0 ? '#2b313e' : '#3a4252';
            ctx.fillRect(x, y, cell, cell);
          }
        }
      } else {
        ctx.fillStyle = '#486d39';
        ctx.fillRect(0, 0, w, h);
      }

      const worldBox = getBattleKeepDrawBox(1);
      const drawW = 224;
      const drawH = 224;
      const drawX = Math.round((w - drawW) / 2);
      const drawY = Math.round(h - drawH - 10);

      const img = spriteRegistry.get(keepKey);
      if (img && img.width > 0) {
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
      }

      const worldAnchor = getCommanderAnchorPos(keepLevel, 1, commanderFaction);
      const cmdX = drawX + (worldAnchor.x - worldBox.drawX);
      const cmdFootY = drawY + (worldAnchor.footY - worldBox.drawY);

      ctx.strokeStyle = 'rgba(255, 213, 79, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(cmdX, cmdFootY, 30, 12, 0, 0, Math.PI * 2);
      ctx.stroke();

      drawMonarchWithWeapon(ctx, {
        gender: 'king',
        kitId: 'crossbow',
        x: cmdX,
        footY: cmdFootY,
        drawSize: 66,
        facingLeft: false,
        anim: { phase: 0, isMoving: false },
        elapsed,
        attackProgress: 0,
        shadowScale: 1.25,
      });

      raf = window.requestAnimationFrame(draw);
    };

    raf = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(raf);
  }, [keepKey, keepLevel, commanderFaction, backdrop]);

  return (
    <div
      style={{
        background: '#141821',
        border: '1px solid #2b3344',
        borderRadius: 8,
        padding: 10,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <strong style={{ color: titleColor, fontSize: 12.5 }}>{cardTitle}</strong>
        <span
          style={{
            fontSize: 10,
            fontWeight: 700,
            padding: '1px 7px',
            borderRadius: 99,
            background: keepImg ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)',
            color: keepImg ? '#6ee7b7' : '#fcd34d',
          }}
        >
          {keepImg ? 'Loaded' : 'Missing'}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        width={240}
        height={244}
        style={{
          width: '100%',
          height: 'auto',
          borderRadius: 8,
          border: '1px solid #2b3344',
          display: 'block',
        }}
      />
      <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 6 }}>
        <code>{keepKey}</code> · anchor ({anchor.normX}, {anchor.normFootY})
      </div>
    </div>
  );
};

const NpcWalkPreviewCard: React.FC<{
  npc: (typeof CITADEL_NPC_LIST)[number];
  backdrop: BackdropMode;
}> = ({ npc, backdrop }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const img = spriteRegistry.get(npc.key);

  useEffect(() => {
    let raf = 0;
    let lastTs = performance.now();
    let phase = 0;

    const tick = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      phase = (phase + dt * 1.15) % 1;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const w = canvas.width;
        const h = canvas.height;
        const cx = Math.round(w / 2);
        const footY = Math.round(h * 0.78);
        ctx.clearRect(0, 0, w, h);
        drawHeroBackdrop(ctx, w, h, footY, backdrop);

        const loaded = spriteRegistry.get(npc.key);
        if (loaded) {
          drawAnimatedWalkSprite(
            ctx,
            loaded,
            cx,
            footY,
            npc.drawSize * 2.1,
            false,
            { phase, isMoving: true },
            DEFAULT_VILLAGER_WALK_ANIM,
            { spriteKey: npc.key }
          );
        }
      }
      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [npc.key, npc.drawSize, backdrop]);

  return (
    <div
      style={{
        background: '#141821',
        border: '1px solid #2b3344',
        borderRadius: 10,
        padding: 10,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div>
          <strong style={{ color: '#fbbf24', fontSize: 13.5 }}>{npc.label}</strong>
          <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
            <code>{npc.key}</code>
          </div>
        </div>
        <span
          style={{
            fontSize: 10,
            fontWeight: 700,
            padding: '2px 7px',
            borderRadius: 99,
            whiteSpace: 'nowrap',
            background: img ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)',
            color: img ? '#6ee7b7' : '#fcd34d',
          }}
        >
          {img ? 'Loaded' : 'Missing'}
        </span>
      </div>

      <canvas
        ref={canvasRef}
        width={220}
        height={160}
        style={{
          width: '100%',
          height: 'auto',
          borderRadius: 8,
          border: '1px solid #2b3344',
          display: 'block',
        }}
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 11, color: '#94a3b8' }}>{npc.note}</span>
        <button
          type="button"
          style={{ ...btnStyle(false), padding: '4px 8px', fontSize: 11 }}
          onClick={() => {
            soundEngine.setUserSfxMuted(false);
            soundEngine.unlock();
            soundEngine.playCritterPoke(npc.pokeKind);
          }}
        >
          🔊 Poke
        </button>
      </div>
    </div>
  );
};

const AssetStudio: React.FC = () => {
  const [tab, setTab] = useState<StudioTab>('units');
  const [factionFilter, setFactionFilter] = useState<'all' | FactionId>('all');
  const [selectedUnitId, setSelectedUnitId] = useState<StudioUnitKey>(UNIT_CARD_IDS[0]);
  const [animMode, setAnimMode] = useState<AnimMode>('walk');
  const [activeSheet, setActiveSheet] = useState<SheetAction>('walk');

  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState<number>(1);
  const [walkCadence, setWalkCadence] = useState<'legacy' | 'medium' | 'current'>('current');
  const [zoom, setZoom] = useState<number>(3);
  const [flipFacing, setFlipFacing] = useState(false);
  const [showCrosshair, setShowCrosshair] = useState(true);
  const [onionSkin, setOnionSkin] = useState(false);
  const [secondaryMotion, setSecondaryMotion] = useState(true);
  const [backdrop, setBackdrop] = useState<BackdropMode>('arena');

  const [heroBackdrop, setHeroBackdrop] = useState<BackdropMode>('arena');
  const [heroFacingLeft, setHeroFacingLeft] = useState(false);
  const [heroScale, setHeroScale] = useState<HeroScale>(1.5);
  const [heroFlourishNonce, setHeroFlourishNonce] = useState(0);

  const [pausedFrame, setPausedFrame] = useState(0);
  const [liveFrame, setLiveFrame] = useState(0);
  const [gateBackdrop, setGateBackdrop] = useState<'arena' | 'checker'>('checker');
  const [propBackdrop, setPropBackdrop] = useState<'arena' | 'checker'>('checker');
  const [activeMusicPreview, setActiveMusicPreview] = useState<string | null>(null);
  const [studioMusicMuted, setStudioMusicMuted] = useState(true);
  const [studioAllMuted, setStudioAllMuted] = useState(false);
  const [audioTopic, setAudioTopic] = useState<
    'all' | 'wave' | 'boons' | 'citadel' | 'cards' | 'spells' | 'attacks' | 'hits' | 'raw'
  >('all');
  const [cardUpgradePreviewFaction, setCardUpgradePreviewFaction] = useState<FactionId | 'neutral'>('neutral');
  const [audioCatalog, setAudioCatalog] = useState<AudioDebugEntry[]>(() =>
    soundEngine.getAudioDebugCatalog()
  );
  const [audioProbing, setAudioProbing] = useState(false);

  const [offsets, setOffsets] = useState<SpriteOffsetMap>(() => cloneMap(getSpriteOffsets()));
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    JSON.stringify(pruneEmptyOffsets(getSpriteOffsets()))
  );
  const [saveBanner, setSaveBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animClockRef = useRef(0);
  const lastTsRef = useRef(0);

  const filteredUnits = useMemo(() => {
    if (factionFilter === 'all') return UNIT_CARD_IDS;
    return UNIT_CARD_IDS.filter((id) => CARD_DEFS[id].faction === factionFilter);
  }, [factionFilter]);

  const filteredAscended = useMemo(() => {
    if (factionFilter === 'all') return ASCENDED_STUDIO_LIST;
    return ASCENDED_STUDIO_LIST.filter(
      (item) => CARD_DEFS[item.cardId].faction === factionFilter
    );
  }, [factionFilter]);

  const allFilteredUnitKeys = useMemo<StudioUnitKey[]>(
    () => [...filteredUnits, ...filteredAscended.map((u) => u.id)],
    [filteredUnits, filteredAscended]
  );

  const ascEntry =
    selectedUnitId in ASCENDED_STUDIO_BY_ID
      ? ASCENDED_STUDIO_BY_ID[selectedUnitId as AscendedStudioId]
      : null;
  const resolvedCardId: CardId = ascEntry ? ascEntry.cardId : (selectedUnitId as CardId);
  const baseUnitDef = CARD_DEFS[resolvedCardId];
  const isAscendedUnit = Boolean(ascEntry && baseUnitDef.ascended);
  const unitDef = isAscendedUnit && baseUnitDef.ascended
    ? {
        ...baseUnitDef,
        name: baseUnitDef.ascended.name,
        drawSize: baseUnitDef.drawSize + 6,
        walkSpriteKey: baseUnitDef.ascended.walkSpriteKey,
        attackSpriteKey: baseUnitDef.ascended.attackSpriteKey,
      }
    : baseUnitDef;
  const walkKey = unitDef.walkSpriteKey;
  const attackKey = unitDef.attackSpriteKey;
  const editingKey = activeSheet === 'walk' ? walkKey : attackKey;
  const activeFrameCount = useMemo(
    () => getFrameCount(editingKey, activeSheet === 'walk' ? 6 : 4),
    [editingKey, activeSheet]
  );

  const isDirty = useMemo(
    () => JSON.stringify(pruneEmptyOffsets(offsets)) !== savedSnapshot,
    [offsets, savedSnapshot]
  );

  // Sync activeSheet when switching between single Walk / Attack modes
  useEffect(() => {
    if (animMode === 'walk') setActiveSheet('walk');
    else if (animMode === 'attack') setActiveSheet('attack');
  }, [animMode]);

  // Clamp pausedFrame when frame count changes
  useEffect(() => {
    setPausedFrame((f) => Math.min(f, Math.max(0, activeFrameCount - 1)));
  }, [activeFrameCount]);

  // Keep runtime offsets synced for live 60fps canvas rendering
  const updateOffsets = useCallback((updater: (prev: SpriteOffsetMap) => SpriteOffsetMap) => {
    setOffsets((prev) => {
      const next = pruneEmptyOffsets(updater(cloneMap(prev)));
      setRuntimeSpriteOffsets(next);
      return next;
    });
  }, []);

  const currentSheetCfg = editingKey ? offsets[editingKey] ?? {} : {};
  const currentFrameIdx = isPlaying ? liveFrame : pausedFrame;
  const currentFrameCfg = currentSheetCfg.frames?.[String(pausedFrame)] ?? { dx: 0, dy: 0 };

  const adjustSheet = useCallback(
    (patch: { dx?: number; dy?: number; scale?: number }) => {
      if (!editingKey) return;
      updateOffsets((prev) => {
        const cur = prev[editingKey] ?? {};
        prev[editingKey] = {
          ...cur,
          dx: patch.dx !== undefined ? Math.round(patch.dx * 10) / 10 : cur.dx,
          dy: patch.dy !== undefined ? Math.round(patch.dy * 10) / 10 : cur.dy,
          scale:
            patch.scale !== undefined
              ? Math.max(0.5, Math.min(2, Math.round(patch.scale * 100) / 100))
              : cur.scale,
        };
        return prev;
      });
    },
    [editingKey, updateOffsets]
  );

  const adjustFrame = useCallback(
    (frameIdx: number, patch: { dx?: number; dy?: number }) => {
      if (!editingKey) return;
      updateOffsets((prev) => {
        const cur = prev[editingKey] ?? {};
        const frames = { ...(cur.frames ?? {}) };
        const key = String(frameIdx);
        const existing = frames[key] ?? { dx: 0, dy: 0 };
        const nextDx = patch.dx !== undefined ? Math.round(patch.dx * 10) / 10 : existing.dx;
        const nextDy = patch.dy !== undefined ? Math.round(patch.dy * 10) / 10 : existing.dy;
        if (nextDx === 0 && nextDy === 0) {
          delete frames[key];
        } else {
          frames[key] = { dx: nextDx, dy: nextDy };
        }
        prev[editingKey] = { ...cur, frames };
        return prev;
      });
    },
    [editingKey, updateOffsets]
  );

  const resetFrame = useCallback(() => {
    if (!editingKey) return;
    adjustFrame(pausedFrame, { dx: 0, dy: 0 });
  }, [editingKey, pausedFrame, adjustFrame]);

  const resetSheet = useCallback(() => {
    if (!editingKey) return;
    updateOffsets((prev) => {
      delete prev[editingKey];
      return prev;
    });
  }, [editingKey, updateOffsets]);

  const handleSaveToProject = useCallback(async () => {
    const clean = pruneEmptyOffsets(offsets);
    try {
      const res = await fetch('/__studio/save-offsets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(clean),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; path?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setSavedSnapshot(JSON.stringify(clean));
      setSaveBanner({
        kind: 'ok',
        text: `Saved to ${json.path ?? 'src/game/spriteOffsets.json'}!`,
      });
      window.setTimeout(() => setSaveBanner(null), 3500);
    } catch (err) {
      setSaveBanner({
        kind: 'err',
        text: `Save failed: ${err instanceof Error ? err.message : String(err)} (use Copy JSON)`,
      });
    }
  }, [offsets]);

  const handleCopyJson = useCallback(async () => {
    const text = JSON.stringify(pruneEmptyOffsets(offsets), null, 2);
    try {
      await navigator.clipboard.writeText(text);
      setSaveBanner({ kind: 'ok', text: 'Copied spriteOffsets JSON to clipboard.' });
      window.setTimeout(() => setSaveBanner(null), 2500);
    } catch {
      setSaveBanner({ kind: 'err', text: 'Clipboard unavailable in this browser context.' });
    }
  }, [offsets]);

  const handleCopyReviewNote = useCallback(async () => {
    if (!editingKey) return;
    const eff = getEffectiveFrameTransform(editingKey, pausedFrame);
    const note = `[${editingKey} | Frame ${pausedFrame} | sheet(${currentSheetCfg.dx ?? 0},${currentSheetCfg.dy ?? 0},x${currentSheetCfg.scale ?? 1}) frame(${currentFrameCfg.dx},${currentFrameCfg.dy}) eff(${eff.dx},${eff.dy})] - `;
    try {
      await navigator.clipboard.writeText(note);
      setSaveBanner({ kind: 'ok', text: `Copied note: ${note}` });
      window.setTimeout(() => setSaveBanner(null), 3000);
    } catch {
      setSaveBanner({ kind: 'err', text: 'Clipboard unavailable.' });
    }
  }, [editingKey, pausedFrame, currentSheetCfg, currentFrameCfg]);

  // Default music off inside Audio tab so auditioning SFX never triggers background music
  useEffect(() => {
    if (tab !== 'audio') return;
    soundEngine.setMusicMuted(true);
    setStudioMusicMuted(true);
    setActiveMusicPreview(null);
    let active = true;
    setAudioProbing(true);
    void soundEngine.probeAudioSamples().then((catalog) => {
      if (!active) return;
      setAudioCatalog(catalog);
      setAudioProbing(false);
    });
    return () => {
      active = false;
      soundEngine.setMusicMuted(true);
    };
  }, [tab]);

  // Step frame helper (auto-pauses)
  const stepFrame = useCallback(
    (delta: number) => {
      setIsPlaying(false);
      setPausedFrame((prev) => (prev + delta + activeFrameCount) % activeFrameCount);
    },
    [activeFrameCount]
  );

  // Keyboard shortcuts
  useEffect(() => {
    if (tab !== 'units') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => {
          if (p) setPausedFrame(liveFrame);
          return !p;
        });
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        stepFrame(-1);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        stepFrame(1);
      } else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
        e.preventDefault();
        const idx = allFilteredUnitKeys.indexOf(selectedUnitId);
        if (idx === -1 || allFilteredUnitKeys.length === 0) return;
        const nextIdx =
          e.code === 'ArrowDown'
            ? (idx + 1) % allFilteredUnitKeys.length
            : (idx - 1 + allFilteredUnitKeys.length) % allFilteredUnitKeys.length;
        setSelectedUnitId(allFilteredUnitKeys[nextIdx]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tab, stepFrame, liveFrame, allFilteredUnitKeys, selectedUnitId]);

  // Main Animation Stage Canvas Loop using the REAL game animator functions
  useEffect(() => {
    if (tab !== 'units') return;
    let raf = 0;
    lastTsRef.current = performance.now();

    const drawBackdrop = (ctx: CanvasRenderingContext2D, w: number, h: number, footY: number) => {
      if (backdrop === 'arena') {
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#365836');
        sky.addColorStop(0.66, '#4c7542');
        sky.addColorStop(0.67, '#6b5a42');
        sky.addColorStop(1, '#4c3e2c');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(0, footY - 12, w, 24);
      } else if (backdrop === 'checker') {
        const cell = 16;
        for (let y = 0; y < h; y += cell) {
          for (let x = 0; x < w; x += cell) {
            ctx.fillStyle = ((x / cell + y / cell) & 1) === 0 ? '#2b313e' : '#3a4252';
            ctx.fillRect(x, y, cell, cell);
          }
        }
      } else {
        ctx.fillStyle = '#141821';
        ctx.fillRect(0, 0, w, h);
      }
    };

    const drawGuides = (ctx: CanvasRenderingContext2D, cx: number, footY: number, w: number, h: number) => {
      ctx.save();
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.45)';
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, footY);
      ctx.lineTo(w, footY);
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, h);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(cx, footY, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const renderFrame = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0, (ts - lastTsRef.current) / 1000));
      lastTsRef.current = ts;
      if (isPlaying) animClockRef.current += dt * speed;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const w = canvas.width;
        const h = canvas.height;
        const footY = Math.round(h * 0.72);
        const drawSize = unitDef.drawSize * zoom * 0.85;
        const walkCfg = unitDef.isBoss ? BOSS_WALK_ANIM : SOLDIER_WALK_ANIM;
        const walkImg = walkKey ? spriteRegistry.get(walkKey) : undefined;
        const atkImg = attackKey ? spriteRegistry.get(attackKey) : undefined;

        ctx.clearRect(0, 0, w, h);
        drawBackdrop(ctx, w, h, footY);

        const optsBase = { disableSecondaryMotion: !secondaryMotion, shadowScale: unitDef.isBoss ? 1.5 : 1 };

        const drawSingleWalk = (cx: number, phase: number, forcedIdx?: number) => {
          if (!walkImg) return;
          const wfCount = getFrameCount(walkKey, 6);
          const curIdx = forcedIdx ?? Math.floor(phase * wfCount) % wfCount;
          if (onionSkin) {
            const prevIdx = (curIdx - 1 + wfCount) % wfCount;
            ctx.save();
            ctx.globalAlpha = 0.28;
            drawAnimatedWalkSprite(ctx, walkImg, cx, footY, drawSize, flipFacing, { phase, isMoving: true }, walkCfg, {
              ...optsBase,
              spriteKey: walkKey,
              forcedFrameIdx: prevIdx,
              disableSecondaryMotion: true,
            });
            ctx.restore();
          }
          drawAnimatedWalkSprite(ctx, walkImg, cx, footY, drawSize, flipFacing, { phase, isMoving: true }, walkCfg, {
            ...optsBase,
            spriteKey: walkKey,
            forcedFrameIdx: forcedIdx,
          });
          if (activeSheet === 'walk') setLiveFrame((prev) => (prev === curIdx ? prev : curIdx));
        };

        const drawSingleAttack = (cx: number, prog: number, forcedIdx?: number) => {
          if (!atkImg) return;
          const afCount = getFrameCount(attackKey, 4);
          let autoIdx = 0;
          if (prog < 0.32) autoIdx = 0;
          else if (prog < 0.48) autoIdx = Math.min(afCount - 1, 1);
          else if (prog < 0.74) autoIdx = Math.min(afCount - 1, 2);
          else autoIdx = Math.min(afCount - 1, 3);
          const curIdx = forcedIdx ?? autoIdx;
          if (onionSkin) {
            const prevIdx = (curIdx - 1 + afCount) % afCount;
            ctx.save();
            ctx.globalAlpha = 0.28;
            drawAnimatedAttackSprite(ctx, atkImg, cx, footY, drawSize, flipFacing, prog, {
              ...optsBase,
              spriteKey: attackKey,
              forcedFrameIdx: prevIdx,
              disableSecondaryMotion: true,
            });
            ctx.restore();
          }
          drawAnimatedAttackSprite(ctx, atkImg, cx, footY, drawSize, flipFacing, prog, {
            ...optsBase,
            spriteKey: attackKey,
            forcedFrameIdx: forcedIdx,
          });
          if (activeSheet === 'attack') setLiveFrame((prev) => (prev === curIdx ? prev : curIdx));
        };

        const unitMoveSpeed = Math.max(10, unitDef.speed || (unitDef.isBoss ? 44 : 66));
        const baseCycles = unitMoveSpeed / (unitDef.isBoss ? BOSS_WALK_ANIM.pixelsPerCycle : SOLDIER_WALK_ANIM.pixelsPerCycle);
        const legacyCycles = unitMoveSpeed / (unitDef.isBoss ? 86 : 56);
        const walkCyclesPerSec =
          walkCadence === 'legacy'
            ? legacyCycles
            : walkCadence === 'medium'
            ? Math.max(baseCycles, unitDef.isBoss ? 0.95 : 1.25)
            : Math.max(baseCycles, unitDef.isBoss ? MIN_BOSS_WALK_CYCLES_PER_SEC : MIN_WALK_CYCLES_PER_SEC);
        const walkDuration = 1 / Math.max(0.2, walkCyclesPerSec);
        const atkDuration = Math.max(0.55, unitDef.attackCooldown);

        if (animMode === 'walk') {
          const cx = w / 2;
          if (showCrosshair) drawGuides(ctx, cx, footY, w, h);
          const phase = (animClockRef.current / walkDuration) % 1;
          drawSingleWalk(cx, phase, isPlaying ? undefined : pausedFrame);
        } else if (animMode === 'attack') {
          const cx = w / 2;
          if (showCrosshair) drawGuides(ctx, cx, footY, w, h);
          const prog = (animClockRef.current / atkDuration) % 1;
          drawSingleAttack(cx, prog, isPlaying ? undefined : pausedFrame);
        } else if (animMode === 'loop') {
          const cx = w / 2;
          if (showCrosshair) drawGuides(ctx, cx, footY, w, h);
          const total = walkDuration + atkDuration;
          const t = animClockRef.current % total;
          if (t < walkDuration) {
            const phase = t / walkDuration;
            drawSingleWalk(cx, phase, !isPlaying && activeSheet === 'walk' ? pausedFrame : undefined);
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(12, 12, 108, 22);
            ctx.fillStyle = '#93c5fd';
            ctx.font = 'bold 11px system-ui, sans-serif';
            ctx.fillText('PHASE: WALK', 20, 27);
          } else {
            const prog = (t - walkDuration) / atkDuration;
            drawSingleAttack(cx, prog, !isPlaying && activeSheet === 'attack' ? pausedFrame : undefined);
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(12, 12, 118, 22);
            ctx.fillStyle = '#fca5a5';
            ctx.font = 'bold 11px system-ui, sans-serif';
            ctx.fillText('PHASE: ATTACK', 20, 27);
          }
        } else {
          const leftCx = Math.round(w * 0.28);
          const rightCx = Math.round(w * 0.72);
          if (showCrosshair) {
            drawGuides(ctx, leftCx, footY, w, h);
            drawGuides(ctx, rightCx, footY, w, h);
          }
          const wPhase = (animClockRef.current / walkDuration) % 1;
          const aProg = (animClockRef.current / atkDuration) % 1;
          drawSingleWalk(leftCx, wPhase, !isPlaying && activeSheet === 'walk' ? pausedFrame : undefined);
          drawSingleAttack(rightCx, aProg, !isPlaying && activeSheet === 'attack' ? pausedFrame : undefined);
          ctx.fillStyle = '#dce2f0';
          ctx.font = 'bold 12px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('WALK (6f)', leftCx, 24);
          ctx.fillText('ATTACK (4f)', rightCx, 24);
          ctx.textAlign = 'left';
        }
      }

      raf = window.requestAnimationFrame(renderFrame);
    };

    raf = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(raf);
  }, [
    tab,
    unitDef,
    walkKey,
    attackKey,
    animMode,
    activeSheet,
    isPlaying,
    pausedFrame,
    speed,
    walkCadence,
    zoom,
    flipFacing,
    showCrosshair,
    onionSkin,
    secondaryMotion,
    backdrop,
  ]);

  const lv1Stats = getCardStatsAtLevel(resolvedCardId, 1);

  return (
    <div
      style={{
        minHeight: '100vh',
        width: '100%',
        background: '#12151c',
        color: '#f3f5fa',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        boxSizing: 'border-box',
      }}
    >
      {/* Top Header */}
      <header
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '10px 16px',
          background: '#181d27',
          borderBottom: '1px solid #2c3547',
          position: 'sticky',
          top: 0,
          zIndex: 20,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 16, color: '#fbbf24' }}>🎨 Crownward Asset Studio</strong>
          <nav style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(
              [
                ['units', `Units & NPCs (${UNIT_CARD_IDS.length} + ${ASCENDED_STUDIO_LIST.length} Asc + ${CITADEL_NPC_LIST.length})`],
                ['heroes', `Hero Previews (6 + ${ALL_COMMANDER_IDS.length})`],
                ['commanders', `Commanders (${ALL_COMMANDER_IDS.length})`],
                ['spells', `Spells (${SPELL_CARD_IDS.length})`],
                ['buildings', 'Buildings (6×5 + 5)'],
                ['gates', `Enemy Gates (${EXPEDITION_IDS.length * GATE_TIERS.length})`],
                ['props', `Props (${PROP_SPRITE_LIST.length})`],
                ['audio', 'Audio (6 Music + SFX)'],
              ] as Array<[StudioTab, string]>
            ).map(([tId, label]) => (
              <button key={tId} style={btnStyle(tab === tId)} onClick={() => setTab(tId)}>
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {isDirty && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '3px 8px',
                borderRadius: 99,
                background: 'rgba(245, 158, 11, 0.2)',
                color: '#fcd34d',
                border: '1px solid rgba(245, 158, 11, 0.5)',
              }}
            >
              ● Unsaved Offsets
            </span>
          )}
          <button
            style={btnStyle(false)}
            onClick={() => {
              window.location.href = '/';
            }}
          >
            ← Back to Game
          </button>
        </div>
      </header>

      {saveBanner && (
        <div
          style={{
            margin: '10px 16px 0',
            padding: '8px 12px',
            borderRadius: 8,
            fontSize: 12.5,
            fontWeight: 600,
            background: saveBanner.kind === 'ok' ? 'rgba(16,185,129,0.18)' : 'rgba(239,68,68,0.18)',
            border: `1px solid ${saveBanner.kind === 'ok' ? '#10b981' : '#ef4444'}`,
            color: saveBanner.kind === 'ok' ? '#6ee7b7' : '#fca5a5',
          }}
        >
          {saveBanner.text}
        </div>
      )}

      <main style={{ padding: 14, maxWidth: 1600, margin: '0 auto' }}>
        {/* ================= UNITS TAB ================= */}
        {tab === 'units' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="studio-units-grid">
            {/* Left Sidebar: Unit Roster */}
            <aside className="studio-units-sidebar" style={{ ...panelStyle, minWidth: 0 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 10 }}>
                <button
                  style={{ ...btnStyle(factionFilter === 'all'), padding: '3px 8px', fontSize: 11 }}
                  onClick={() => setFactionFilter('all')}
                >
                  All
                </button>
                {ALL_FACTION_IDS.map((fid) => (
                  <button
                    key={fid}
                    style={{ ...btnStyle(factionFilter === fid), padding: '3px 8px', fontSize: 11 }}
                    onClick={() => setFactionFilter(fid)}
                  >
                    {FACTION_DEFS[fid].name}
                  </button>
                ))}
              </div>
              <div className="studio-units-list">
                {filteredUnits.map((id) => {
                  const def = CARD_DEFS[id];
                  const active = id === selectedUnitId;
                  const modified =
                    hasCustomOffset(offsets, def.walkSpriteKey) ||
                    hasCustomOffset(offsets, def.attackSpriteKey);
                  return (
                    <button
                      key={id}
                      onClick={() => setSelectedUnitId(id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '6px 8px',
                        borderRadius: 8,
                        background: active ? '#26344d' : '#151923',
                        border: `1px solid ${active ? '#60a5fa' : '#2a3242'}`,
                        color: '#eef2f9',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <CardPortrait cardId={id} size={32} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {def.name}
                        </div>
                        <div style={{ fontSize: 10.5, color: FACTION_DEFS[def.faction].accentColor }}>
                          {FACTION_DEFS[def.faction].name} · {def.roleTag}
                        </div>
                      </div>
                      {modified && (
                        <span title="Has custom offsets" style={{ color: '#fbbf24', fontSize: 11 }}>
                          ●
                        </span>
                      )}
                    </button>
                  );
                })}
                {filteredAscended.length > 0 && (
                  <>
                    <div
                      style={{
                        marginTop: 8,
                        paddingTop: 8,
                        borderTop: '1px solid #2c3547',
                        fontSize: 10.5,
                        fontWeight: 800,
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                        color: '#fbbf24',
                      }}
                    >
                      ✦ Flagship Ascended ({filteredAscended.length})
                    </div>
                    {filteredAscended.map(({ id, cardId }) => {
                      const baseDef = CARD_DEFS[cardId];
                      const asc = baseDef.ascended!;
                      const active = id === selectedUnitId;
                      const modified =
                        hasCustomOffset(offsets, asc.walkSpriteKey) ||
                        hasCustomOffset(offsets, asc.attackSpriteKey);
                      return (
                        <button
                          key={id}
                          onClick={() => setSelectedUnitId(id)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '6px 8px',
                            borderRadius: 8,
                            background: active ? '#3b2f16' : '#1b1711',
                            border: `1px solid ${active ? '#fbbf24' : '#574520'}`,
                            color: '#fef3c7',
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                        >
                          <CardPortrait cardId={cardId} size={32} awakened />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: 12.5,
                                fontWeight: 700,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                color: '#fde68a',
                              }}
                            >
                              ✦ {asc.name}
                            </div>
                            <div style={{ fontSize: 10.5, color: FACTION_DEFS[baseDef.faction].accentColor }}>
                              {id} · {baseDef.name}
                            </div>
                          </div>
                          {modified && (
                            <span title="Has custom offsets" style={{ color: '#fbbf24', fontSize: 11 }}>
                              ●
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </>
                )}
              </div>
            </aside>

            {/* Center Stage: Live Animator Canvas + Filmstrip */}
            <section style={{ ...panelStyle, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
              <canvas
                ref={canvasRef}
                width={680}
                height={380}
                style={{
                  width: '100%',
                  height: 'auto',
                  borderRadius: 8,
                  border: '1px solid #333e54',
                  display: 'block',
                }}
              />

              {/* Animation Mode Selector */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(
                    [
                      ['walk', 'Walk (6f)'],
                      ['attack', 'Attack (4f)'],
                      ['loop', 'Walk → Attack Loop'],
                      ['side-by-side', 'Side-by-Side'],
                    ] as Array<[AnimMode, string]>
                  ).map(([m, label]) => (
                    <button key={m} style={btnStyle(animMode === m)} onClick={() => setAnimMode(m)}>
                      {label}
                    </button>
                  ))}
                </div>
                <span style={{ fontSize: 11, color: '#94a3b8' }}>
                  Sheet: <strong style={{ color: '#e2e8f0' }}>{editingKey}</strong> · Frame{' '}
                  <strong style={{ color: '#fbbf24' }}>{currentFrameIdx}</strong>/{activeFrameCount - 1}
                </span>
              </div>

              {/* Playback Controls */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                <button
                  style={btnStyle(!isPlaying)}
                  onClick={() => {
                    if (isPlaying) setPausedFrame(liveFrame);
                    setIsPlaying((p) => !p);
                  }}
                >
                  {isPlaying ? '⏸ Pause (Space)' : '▶ Play (Space)'}
                </button>
                <button style={btnStyle(false)} onClick={() => stepFrame(-1)}>
                  ◀ Prev (←)
                </button>
                <button style={btnStyle(false)} onClick={() => stepFrame(1)}>
                  Next (→) ▶
                </button>

                <span style={{ fontSize: 11, color: '#94a3b8', marginLeft: 4 }}>Speed:</span>
                {SPEEDS.map((s) => (
                  <button
                    key={s}
                    style={{ ...btnStyle(speed === s), padding: '4px 7px', fontSize: 11 }}
                    onClick={() => setSpeed(s)}
                  >
                    {s}×
                  </button>
                ))}

                <span style={{ fontSize: 11, color: '#94a3b8', marginLeft: 4 }}>Walk Cycle:</span>
                {(
                  [
                    ['legacy', 'Legacy'],
                    ['medium', 'Medium'],
                    ['current', 'Current'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    style={{ ...btnStyle(walkCadence === mode), padding: '4px 7px', fontSize: 11 }}
                    onClick={() => setWalkCadence(mode)}
                  >
                    {label}
                  </button>
                ))}
                {(() => {
                  const mv = Math.max(10, unitDef.speed || (unitDef.isBoss ? 44 : 66));
                  const baseC = mv / (unitDef.isBoss ? BOSS_WALK_ANIM.pixelsPerCycle : SOLDIER_WALK_ANIM.pixelsPerCycle);
                  const legacyC = mv / (unitDef.isBoss ? 86 : 56);
                  const cps =
                    walkCadence === 'legacy'
                      ? legacyC
                      : walkCadence === 'medium'
                      ? Math.max(baseC, unitDef.isBoss ? 0.95 : 1.25)
                      : Math.max(baseC, unitDef.isBoss ? MIN_BOSS_WALK_CYCLES_PER_SEC : MIN_WALK_CYCLES_PER_SEC);
                  const effFps = cps * getFrameCount(walkKey, 6) * speed;
                  return (
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: effFps < 6 ? '#fca5a5' : effFps < 8 ? '#fde047' : '#86efac',
                        background: 'rgba(15, 23, 42, 0.75)',
                        border: '1px solid rgba(148, 163, 184, 0.35)',
                        borderRadius: 6,
                        padding: '3px 7px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {effFps.toFixed(1)} FPS
                    </span>
                  );
                })()}

                <span style={{ fontSize: 11, color: '#94a3b8', marginLeft: 4 }}>Zoom:</span>
                {ZOOMS.map((z) => (
                  <button
                    key={z}
                    style={{ ...btnStyle(zoom === z), padding: '4px 7px', fontSize: 11 }}
                    onClick={() => setZoom(z)}
                  >
                    {z}×
                  </button>
                ))}
              </div>

              {/* Visual Toggles */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                <button style={btnStyle(flipFacing)} onClick={() => setFlipFacing((v) => !v)}>
                  ⇄ Flip Facing
                </button>
                <button style={btnStyle(showCrosshair)} onClick={() => setShowCrosshair((v) => !v)}>
                  ✛ Ground & Anchor
                </button>
                <button style={btnStyle(onionSkin)} onClick={() => setOnionSkin((v) => !v)}>
                  ◐ Onion Skin
                </button>
                <button style={btnStyle(secondaryMotion)} onClick={() => setSecondaryMotion((v) => !v)}>
                  Bounce/Lunge: {secondaryMotion ? 'ON' : 'OFF'}
                </button>
                <span style={{ fontSize: 11, color: '#94a3b8', marginLeft: 4 }}>BG:</span>
                {(['arena', 'dark', 'checker'] as BackdropMode[]).map((bg) => (
                  <button
                    key={bg}
                    style={{ ...btnStyle(backdrop === bg), padding: '4px 7px', fontSize: 11 }}
                    onClick={() => setBackdrop(bg)}
                  >
                    {bg}
                  </button>
                ))}
              </div>

              {/* Clickable Per-Frame Filmstrip */}
              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 6 }}>
                  Filmstrip — click any frame to pause & align ({activeSheet.toUpperCase()} sheet)
                </div>
                <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
                  {Array.from({ length: activeFrameCount }).map((_, idx) => {
                    const selected = !isPlaying && pausedFrame === idx;
                    const frameOff = currentSheetCfg.frames?.[String(idx)];
                    const hasFOff = Boolean(frameOff && (frameOff.dx !== 0 || frameOff.dy !== 0));
                    const bgPosX =
                      activeFrameCount > 1 ? `${(idx / (activeFrameCount - 1)) * 100}%` : '0%';
                    return (
                      <button
                        key={idx}
                        onClick={() => {
                          setIsPlaying(false);
                          setPausedFrame(idx);
                        }}
                        style={{
                          padding: 4,
                          borderRadius: 8,
                          background: '#222836',
                          border: `2px solid ${selected ? '#fbbf24' : hasFOff ? '#38bdf8' : '#323c52'}`,
                          cursor: 'pointer',
                          flexShrink: 0,
                          color: '#e2e8f0',
                        }}
                      >
                        <div
                          style={{
                            width: 68,
                            height: 68,
                            backgroundImage: editingKey ? `url(./sprites/${editingKey}.webp)` : undefined,
                            backgroundSize: `${activeFrameCount * 100}% 100%`,
                            backgroundPosition: `${bgPosX} 100%`,
                            backgroundRepeat: 'no-repeat',
                            borderRadius: 4,
                            backgroundColor: '#151923',
                          }}
                        />
                        <div style={{ fontSize: 10.5, fontWeight: 700, marginTop: 3 }}>
                          #{idx} {hasFOff ? '●' : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Right Panel: Alignment Offsets + Card Previews */}
            <aside style={{ ...panelStyle, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  style={{ ...btnStyle(activeSheet === 'walk'), flex: 1 }}
                  onClick={() => setActiveSheet('walk')}
                >
                  Edit Walk
                </button>
                <button
                  style={{ ...btnStyle(activeSheet === 'attack'), flex: 1 }}
                  onClick={() => setActiveSheet('attack')}
                >
                  Edit Attack
                </button>
              </div>

              {/* Sheet-level controls */}
              <div style={{ background: '#141821', padding: 10, borderRadius: 8, border: '1px solid #2b3344' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#93c5fd', marginBottom: 8 }}>
                  Sheet Alignment ({editingKey})
                </div>
                <div style={{ fontSize: 10.5, color: '#8ea0bc', marginBottom: 8 }}>
                  Units: <code>px @ cell</code> (mirrors horizontally when flipped)
                </div>

                {/* Sheet dx */}
                <label style={{ display: 'block', fontSize: 11.5, marginBottom: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                    <span>dx (forward/back)</span>
                    <strong>{currentSheetCfg.dx ?? 0}</strong>
                  </div>
                  <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <button style={smallNudgeBtn} onClick={() => adjustSheet({ dx: (currentSheetCfg.dx ?? 0) - 5 })}>-5</button>
                    <button style={smallNudgeBtn} onClick={() => adjustSheet({ dx: (currentSheetCfg.dx ?? 0) - 1 })}>-1</button>
                    <input
                      type="range"
                      min={-40}
                      max={40}
                      step={1}
                      value={currentSheetCfg.dx ?? 0}
                      onChange={(e) => adjustSheet({ dx: Number(e.target.value) })}
                      style={{ flex: 1 }}
                    />
                    <button style={smallNudgeBtn} onClick={() => adjustSheet({ dx: (currentSheetCfg.dx ?? 0) + 1 })}>+1</button>
                    <button style={smallNudgeBtn} onClick={() => adjustSheet({ dx: (currentSheetCfg.dx ?? 0) + 5 })}>+5</button>
                  </div>
                </label>

                {/* Sheet dy */}
                <label style={{ display: 'block', fontSize: 11.5, marginBottom: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                    <span>dy (up/down)</span>
                    <strong>{currentSheetCfg.dy ?? 0}</strong>
                  </div>
                  <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <button style={smallNudgeBtn} onClick={() => adjustSheet({ dy: (currentSheetCfg.dy ?? 0) - 5 })}>-5</button>
                    <button style={smallNudgeBtn} onClick={() => adjustSheet({ dy: (currentSheetCfg.dy ?? 0) - 1 })}>-1</button>
                    <input
                      type="range"
                      min={-40}
                      max={40}
                      step={1}
                      value={currentSheetCfg.dy ?? 0}
                      onChange={(e) => adjustSheet({ dy: Number(e.target.value) })}
                      style={{ flex: 1 }}
                    />
                    <button style={smallNudgeBtn} onClick={() => adjustSheet({ dy: (currentSheetCfg.dy ?? 0) + 1 })}>+1</button>
                    <button style={smallNudgeBtn} onClick={() => adjustSheet({ dy: (currentSheetCfg.dy ?? 0) + 5 })}>+5</button>
                  </div>
                </label>

                {/* Sheet scale */}
                <label style={{ display: 'block', fontSize: 11.5 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                    <span>scale</span>
                    <strong>{(currentSheetCfg.scale ?? 1).toFixed(2)}×</strong>
                  </div>
                  <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <button style={smallNudgeBtn} onClick={() => adjustSheet({ scale: (currentSheetCfg.scale ?? 1) - 0.02 })}>-</button>
                    <input
                      type="range"
                      min={0.6}
                      max={1.6}
                      step={0.01}
                      value={currentSheetCfg.scale ?? 1}
                      onChange={(e) => adjustSheet({ scale: Number(e.target.value) })}
                      style={{ flex: 1 }}
                    />
                    <button style={smallNudgeBtn} onClick={() => adjustSheet({ scale: (currentSheetCfg.scale ?? 1) + 0.02 })}>+</button>
                  </div>
                </label>
              </div>

              {/* Per-frame controls */}
              <div style={{ background: '#141821', padding: 10, borderRadius: 8, border: '1px solid #3a465f' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#fbbf24', marginBottom: 8 }}>
                  Frame #{pausedFrame} Offset (paused target)
                </div>

                <label style={{ display: 'block', fontSize: 11.5, marginBottom: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                    <span>frame dx</span>
                    <strong>{currentFrameCfg.dx}</strong>
                  </div>
                  <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <button style={smallNudgeBtn} onClick={() => adjustFrame(pausedFrame, { dx: currentFrameCfg.dx - 1 })}>-1</button>
                    <input
                      type="range"
                      min={-30}
                      max={30}
                      step={1}
                      value={currentFrameCfg.dx}
                      onChange={(e) => adjustFrame(pausedFrame, { dx: Number(e.target.value) })}
                      style={{ flex: 1 }}
                    />
                    <button style={smallNudgeBtn} onClick={() => adjustFrame(pausedFrame, { dx: currentFrameCfg.dx + 1 })}>+1</button>
                  </div>
                </label>

                <label style={{ display: 'block', fontSize: 11.5 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                    <span>frame dy</span>
                    <strong>{currentFrameCfg.dy}</strong>
                  </div>
                  <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <button style={smallNudgeBtn} onClick={() => adjustFrame(pausedFrame, { dy: currentFrameCfg.dy - 1 })}>-1</button>
                    <input
                      type="range"
                      min={-30}
                      max={30}
                      step={1}
                      value={currentFrameCfg.dy}
                      onChange={(e) => adjustFrame(pausedFrame, { dy: Number(e.target.value) })}
                      style={{ flex: 1 }}
                    />
                    <button style={smallNudgeBtn} onClick={() => adjustFrame(pausedFrame, { dy: currentFrameCfg.dy + 1 })}>+1</button>
                  </div>
                </label>
              </div>

              {/* Save / Reset / Review Actions */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <button
                  style={{ ...btnStyle(true), gridColumn: '1 / -1', padding: '8px 10px', fontSize: 13 }}
                  onClick={handleSaveToProject}
                >
                  💾 Save to Project (spriteOffsets.json)
                </button>
                <button style={btnStyle(false)} onClick={resetFrame}>Reset Frame</button>
                <button style={btnStyle(false)} onClick={resetSheet}>Reset Sheet</button>
                <button style={btnStyle(false)} onClick={handleCopyJson}>Copy JSON</button>
                <button style={btnStyle(false)} onClick={handleCopyReviewNote}>📋 Copy Note</button>
              </div>

              {/* Live Card Previews */}
              <div style={{ borderTop: '1px solid #2b3344', paddingTop: 10 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: '#cbd5e1', marginBottom: 8 }}>
                  Live Card Previews
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
                  {/* Battle Hand Card */}
                  <div
                    style={{
                      width: 86,
                      background: '#202634',
                      border: `2px solid ${unitDef.accentColor}`,
                      borderRadius: 10,
                      padding: 6,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 3,
                      position: 'relative',
                      flexShrink: 0,
                    }}
                  >
                    <span
                      style={{
                        position: 'absolute',
                        top: -6,
                        right: -6,
                        background: '#2563eb',
                        color: '#fff',
                        borderRadius: 99,
                        padding: '1px 6px',
                        fontSize: 10.5,
                        fontWeight: 800,
                      }}
                    >
                      {unitDef.manaCost}
                    </span>
                    <CardPortrait cardId={resolvedCardId} size={50} awakened={isAscendedUnit} />
                    <span style={{ fontSize: 10.5, fontWeight: 700 }}>{unitDef.name.split(' ')[0]}</span>
                    <span style={{ fontSize: 9, color: '#94a3b8' }}>{unitDef.roleTag}</span>
                  </div>

                  {/* War College Shop Card */}
                  <div
                    style={{
                      flex: 1,
                      background: '#171c26',
                      border: `1px solid ${isAscendedUnit ? '#fbbf24' : '#334059'}`,
                      borderRadius: 10,
                      padding: 8,
                      fontSize: 10.5,
                      color: '#cbd5e1',
                    }}
                  >
                    <div style={{ fontWeight: 800, color: '#fbbf24', marginBottom: 2 }}>
                      {isAscendedUnit ? `✦ ${unitDef.name}` : unitDef.name}
                    </div>
                    <div style={{ color: '#94a3b8', marginBottom: 4 }}>
                      Lv.1 ❤️ {lv1Stats.hp} · ⚔️ {lv1Stats.damage}
                    </div>
                    <div style={{ fontSize: 10, color: '#93c5fd' }}>Lv.3: {unitDef.lv3Trait}</div>
                    <div style={{ fontSize: 10, color: '#a7f3d0' }}>Lv.5: {unitDef.lv5Trait}</div>
                  </div>
                </div>
                {editingKey && (
                  <div style={{ marginTop: 8 }}>
                    <div style={{ fontSize: 10, color: '#64748b', marginBottom: 3 }}>Raw Sheet ({editingKey}.webp)</div>
                    <img
                      src={`./sprites/${editingKey}.webp`}
                      alt={editingKey}
                      style={{
                        width: '100%',
                        background: '#0f131a',
                        borderRadius: 6,
                        border: '1px solid #2b3344',
                        display: 'block',
                      }}
                    />
                  </div>
                )}
              </div>
            </aside>
            </div>

            <section style={panelStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <strong style={{ color: '#fbbf24', fontSize: 14.5 }}>
                    Citadel NPCs &amp; Critters ({CITADEL_NPC_LIST.length})
                  </strong>
                  <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
                    6-frame walk sheets rendered via <code>drawAnimatedWalkSprite</code> (<code>npc_villager_a_walk</code>, <code>npc_villager_b_walk</code>, <code>npc_sheep_walk</code>, <code>npc_chicken_walk</code>)
                  </div>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 12 }}>
                {CITADEL_NPC_LIST.map((npc) => (
                  <NpcWalkPreviewCard key={npc.key} npc={npc} backdrop={backdrop} />
                ))}
              </div>
            </section>
          </div>
        )}

        {/* ================= HERO PREVIEWS TAB ================= */}
        {tab === 'heroes' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Section 1: Monarchs × Royal Weapons (2 × 3 Matrix) */}
            <section style={panelStyle}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  marginBottom: 12,
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, color: '#fbbf24', fontSize: 15 }}>
                    Section 1 — King &amp; Queen × Royal Weapons (2 × 3 Matrix)
                  </div>
                  <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
                    Live <code>drawMonarchWithWeapon</code> canvas renderer with idle breathing &amp; attack flourish decay
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                  <span style={{ fontSize: 11, color: '#94a3b8' }}>Backdrop:</span>
                  {(['arena', 'dark', 'checker'] as BackdropMode[]).map((bg) => (
                    <button
                      key={bg}
                      style={{ ...btnStyle(heroBackdrop === bg), padding: '4px 8px', fontSize: 11 }}
                      onClick={() => setHeroBackdrop(bg)}
                    >
                      {bg}
                    </button>
                  ))}

                  <span style={{ fontSize: 11, color: '#94a3b8', marginLeft: 4 }}>Facing:</span>
                  <button
                    style={{ ...btnStyle(!heroFacingLeft), padding: '4px 8px', fontSize: 11 }}
                    onClick={() => setHeroFacingLeft(false)}
                  >
                    Right
                  </button>
                  <button
                    style={{ ...btnStyle(heroFacingLeft), padding: '4px 8px', fontSize: 11 }}
                    onClick={() => setHeroFacingLeft(true)}
                  >
                    Flip Left
                  </button>

                  <span style={{ fontSize: 11, color: '#94a3b8', marginLeft: 4 }}>Scale:</span>
                  {(
                    [
                      [1, '1× Battle'],
                      [1.5, '1.5× Armory'],
                      [2, '2× Detail'],
                    ] as Array<[HeroScale, string]>
                  ).map(([sVal, sLabel]) => (
                    <button
                      key={sVal}
                      style={{ ...btnStyle(heroScale === sVal), padding: '4px 8px', fontSize: 11 }}
                      onClick={() => setHeroScale(sVal)}
                    >
                      {sLabel}
                    </button>
                  ))}

                  <button
                    style={{ ...btnStyle(true), background: '#d97706', borderColor: '#fbbf24', marginLeft: 4 }}
                    onClick={() => setHeroFlourishNonce((n) => n + 1)}
                  >
                    ⚔ Trigger Attack Flourish
                  </button>
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
                  gap: 12,
                }}
              >
                {MONARCH_GENDERS.flatMap((gender) =>
                  ROYAL_KIT_IDS.map((kitId) => (
                    <MonarchPreviewCard
                      key={`${gender}_${kitId}`}
                      gender={gender}
                      kitId={kitId}
                      backdrop={heroBackdrop}
                      facingLeft={heroFacingLeft}
                      scale={heroScale}
                      globalFlourishNonce={heroFlourishNonce}
                    />
                  ))
                )}
              </div>
            </section>

            {/* Section 2: 9 Non-Monarch Commander Standing Sprites */}
            <section style={panelStyle}>
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontWeight: 800, color: '#fbbf24', fontSize: 15 }}>
                  Section 2 — 9 Commander Standing Sprites (cmd_*_ready)
                </div>
                <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
                  Live <code>drawReadyCommanderSprite</code> canvas renderer with Royal Gold rim outline, idle breathing &amp; Keep attack recoil
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
                  gap: 12,
                }}
              >
                {ALL_COMMANDER_IDS.filter(
                  (cid): cid is Exclude<CommanderId, 'monarch'> => cid !== 'monarch'
                ).map((cid) => (
                  <CommanderReadyPreviewCard
                    key={cid}
                    commanderId={cid}
                    backdrop={heroBackdrop}
                    facingLeft={heroFacingLeft}
                    scale={heroScale}
                    globalFlourishNonce={heroFlourishNonce}
                  />
                ))}
              </div>
            </section>

            {/* Section 3: All 10 Faction Commanders */}
            <section style={panelStyle}>
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontWeight: 800, color: '#fbbf24', fontSize: 15 }}>
                  Section 3 — All 10 Faction Commanders (5 Factions)
                </div>
                <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
                  Painted 72px Commander portraits, in-battle active skill button previews, sprite key status, and abilities
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
                  gap: 12,
                }}
              >
                {ALL_COMMANDER_IDS.map((cid) => {
                  const cmd = COMMANDER_DEFS[cid];
                  const faction = FACTION_DEFS[cmd.factionId];
                  const hasArt = Boolean(cmd.portraitSpriteKey && spriteRegistry.get(cmd.portraitSpriteKey));
                  return (
                    <div
                      key={cid}
                      style={{
                        background: '#141821',
                        border: `1px solid ${cmd.accentColor}55`,
                        borderRadius: 10,
                        padding: 12,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <CommanderPortrait commanderId={cid} size={72} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 800, color: cmd.accentColor, fontSize: 14 }}>
                            {cmd.name}
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center', marginTop: 2 }}>
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: 99,
                                background: `${faction.accentColor}26`,
                                color: faction.accentColor,
                                border: `1px solid ${faction.accentColor}55`,
                              }}
                            >
                              {faction.name}
                            </span>
                            <span style={{ fontSize: 11, color: '#94a3b8' }}>{cmd.subfactionName}</span>
                          </div>
                          <span
                            style={{
                              display: 'inline-block',
                              marginTop: 4,
                              fontSize: 10,
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: 99,
                              background: hasArt ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)',
                              color: hasArt ? '#6ee7b7' : '#fcd34d',
                            }}
                          >
                            {hasArt ? `Loaded (${cmd.portraitSpriteKey})` : `Fallback (${cmd.portraitSpriteKey ?? 'none'})`}
                          </span>
                        </div>
                        <div
                          style={{
                            width: 62,
                            height: 62,
                            borderRadius: 12,
                            border: `2px solid ${cmd.accentColor}`,
                            background: '#222836',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 2,
                            flexShrink: 0,
                          }}
                          title="In-battle Active Skill button preview"
                        >
                          <CommanderPortrait commanderId={cid} size={32} />
                          <span style={{ fontSize: 9, color: '#e2e8f0', fontWeight: 700 }}>
                            {cmd.activeShortLabel}
                          </span>
                          <span style={{ fontSize: 8.5, color: '#94a3b8' }}>{cmd.activeCooldown}s</span>
                        </div>
                      </div>
                      <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                        <strong>Passive ({cmd.passiveName}):</strong> {cmd.passiveDesc}
                      </div>
                      <div style={{ fontSize: 11.5, color: '#fde68a' }}>
                        <strong>Active ({cmd.activeName}, {cmd.activeCooldown}s):</strong> {cmd.activeDesc}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ================= COMMANDERS TAB ================= */}
        {tab === 'commanders' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 12 }}>
            {ALL_COMMANDER_IDS.map((cid) => {
              const cmd = COMMANDER_DEFS[cid];
              const hasArt = Boolean(cmd.portraitSpriteKey && spriteRegistry.get(cmd.portraitSpriteKey));
              return (
                <div key={cid} style={{ ...panelStyle, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <CommanderPortrait commanderId={cid} size={58} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 800, color: cmd.accentColor, fontSize: 14 }}>{cmd.name}</div>
                      <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
                        {FACTION_DEFS[cmd.factionId].name} · {cmd.subfactionName}
                      </div>
                      <span
                        style={{
                          display: 'inline-block',
                          marginTop: 4,
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: 99,
                          background: hasArt ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)',
                          color: hasArt ? '#6ee7b7' : '#fcd34d',
                        }}
                      >
                        {hasArt ? 'Painted Portrait Loaded' : 'Emoji Fallback (Pending Art)'}
                      </span>
                    </div>
                    <div
                      style={{
                        width: 58,
                        height: 58,
                        borderRadius: 12,
                        border: `2px solid ${cmd.accentColor}`,
                        background: '#222836',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 2,
                      }}
                      title="In-battle Active Skill button preview"
                    >
                      <CommanderPortrait commanderId={cid} size={32} />
                      <span style={{ fontSize: 9, color: '#e2e8f0' }}>{cmd.activeShortLabel}</span>
                    </div>
                  </div>
                  <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                    <strong>Passive ({cmd.passiveName}):</strong> {cmd.passiveDesc}
                  </div>
                  <div style={{ fontSize: 11.5, color: '#fde68a' }}>
                    <strong>Active ({cmd.activeName}, {cmd.activeCooldown}s):</strong> {cmd.activeDesc}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ================= SPELLS TAB ================= */}
        {tab === 'spells' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 12 }}>
            {SPELL_CARD_IDS.map((sid) => {
              const def = CARD_DEFS[sid];
              return (
                <div key={sid} style={{ ...panelStyle, display: 'flex', gap: 12, alignItems: 'center' }}>
                  <div
                    style={{
                      width: 90,
                      padding: 6,
                      borderRadius: 10,
                      border: `2px solid ${def.accentColor}`,
                      background: '#141821',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 4,
                      flexShrink: 0,
                    }}
                  >
                    <CardPortrait cardId={sid} size={64} />
                    <span style={{ fontSize: 10, fontWeight: 700 }}>💧{def.manaCost} {def.roleTag}</span>
                  </div>
                  <div>
                    <div style={{ fontWeight: 800, color: '#fbbf24', fontSize: 14 }}>{def.name}</div>
                    <div style={{ fontSize: 11, color: FACTION_DEFS[def.faction].accentColor, marginBottom: 4 }}>
                      {FACTION_DEFS[def.faction].name} · {def.spellSpriteKey}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#cbd5e1', marginBottom: 4 }}>{def.desc}</div>
                    <div style={{ fontSize: 10.5, color: '#93c5fd' }}>Lv.3: {def.lv3Trait}</div>
                    <div style={{ fontSize: 10.5, color: '#a7f3d0' }}>Lv.5: {def.lv5Trait}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ================= BUILDINGS TAB ================= */}
        {tab === 'buildings' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={panelStyle}>
              <div style={{ fontWeight: 800, color: '#fbbf24', fontSize: 14, marginBottom: 8 }}>
                5 Deployable Faction Building Cards
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 10 }}>
                {BUILDING_CARD_IDS.map((bid) => {
                  const def = CARD_DEFS[bid];
                  const hasCustom = Boolean(def.buildingSpriteKey && spriteRegistry.get(def.buildingSpriteKey));
                  return (
                    <div
                      key={bid}
                      style={{
                        background: '#141821',
                        border: '1px solid #2b3344',
                        borderRadius: 8,
                        padding: 10,
                        display: 'flex',
                        gap: 10,
                        alignItems: 'center',
                      }}
                    >
                      <CardPortrait cardId={bid} size={56} />
                      <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                        <strong style={{ color: def.accentColor, fontSize: 13 }}>{def.name}</strong>
                        <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
                          {FACTION_DEFS[def.faction].name} · {def.manaCost}💧 · {def.buildingDuration}s
                        </div>
                        <div style={{ fontSize: 10, color: hasCustom ? '#6ee7b7' : '#fcd34d', marginTop: 2 }}>
                          {hasCustom ? 'Custom Art' : `Fallback: ${def.buildingFallbackSpriteKey}`}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            {BUILDING_LIST.map((b) => (
              <div key={b.id} style={panelStyle}>
                <div style={{ fontWeight: 800, color: '#fbbf24', fontSize: 14, marginBottom: 8 }}>
                  {b.name} <span style={{ color: '#94a3b8', fontWeight: 400, fontSize: 12 }}>({b.spriteKey}_lv1..5)</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 130px), 1fr))', gap: 10 }}>
                  {[1, 2, 3, 4, 5].map((lv) => {
                    const key = getCastleBuildingSpriteKey(b.id, lv);
                    return (
                      <div
                        key={lv}
                        style={{
                          background: '#141821',
                          border: '1px solid #2b3344',
                          borderRadius: 8,
                          padding: 8,
                          textAlign: 'center',
                        }}
                      >
                        <img
                          src={`./sprites/${key}.webp`}
                          alt={key}
                          style={{ width: '100%', maxHeight: 130, objectFit: 'contain' }}
                        />
                        <div style={{ fontSize: 11.5, fontWeight: 700, marginTop: 4, color: '#cbd5e1' }}>
                          Lv.{lv}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ================= ENEMY GATES TAB ================= */}
        {tab === 'gates' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: '#94a3b8' }}>Backdrop:</span>
                <button style={btnStyle(gateBackdrop === 'checker')} onClick={() => setGateBackdrop('checker')}>
                  Checker
                </button>
                <button style={btnStyle(gateBackdrop === 'arena')} onClick={() => setGateBackdrop('arena')}>
                  Arena
                </button>
              </div>
              <span style={{ fontSize: 11.5, color: '#94a3b8' }}>
                Showing {5 + FACTION_BATTLE_KEEPS.length} Battle Keeps · 6 Flanking Keep Turrets · {EXPEDITION_IDS.length} Enemy Guard Towers · {EXPEDITION_IDS.length * GATE_TIERS.length} Gates
              </span>
            </div>

            <section style={panelStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ color: '#fbbf24', fontSize: 14.5 }}>
                  Flanking Keep Turrets (4 Faction + 2 Crownward · Masons&apos; Guild Lv.2+)
                </strong>
                <span style={{ fontSize: 11, color: '#94a3b8' }}>
                  256×256 via <code>FACTION_TURRET_SPRITE_KEYS</code> &amp; <code>tower_archer_lv2/3</code>
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: 12 }}>
                {[
                  { key: 'tower_archer_lv2', label: 'Crownward Lv.2–3', faction: 'crownward' as FactionId },
                  { key: 'tower_archer_lv3', label: 'Crownward Lv.4–5', faction: 'crownward' as FactionId },
                  ...(['sylvan', 'solar', 'orcs', 'pyre'] as const).map((fid) => ({
                    key: FACTION_TURRET_SPRITE_KEYS[fid]!,
                    label: `${FACTION_DEFS[fid].name} Turret`,
                    faction: fid,
                  })),
                ].map((turret) => {
                  const img = spriteRegistry.get(turret.key);
                  return (
                    <div
                      key={turret.key}
                      style={{
                        background: '#141821',
                        border: '1px solid #2b3344',
                        borderRadius: 8,
                        padding: 10,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <strong style={{ color: FACTION_DEFS[turret.faction].accentColor, fontSize: 13 }}>
                          {turret.label}
                        </strong>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: 99,
                            background: img ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)',
                            color: img ? '#6ee7b7' : '#fcd34d',
                          }}
                        >
                          {img ? 'Loaded' : 'Missing'}
                        </span>
                      </div>
                      <div
                        style={{
                          height: 136,
                          borderRadius: 8,
                          border: '1px solid #2b3344',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background:
                            gateBackdrop === 'checker'
                              ? 'repeating-conic-gradient(#2b313e 0% 25%, #3a4252 0% 50%) 50% / 20px 20px'
                              : '#486d39',
                        }}
                      >
                        {img ? (
                          <img
                            src={`./sprites/${turret.key}.webp`}
                            alt={turret.label}
                            style={{ maxWidth: '88%', maxHeight: 120, objectFit: 'contain' }}
                          />
                        ) : (
                          <span style={{ fontSize: 11, color: '#94a3b8' }}>Pending {turret.key}.webp</span>
                        )}
                      </div>
                      <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
                        <code>{turret.key}</code>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section style={panelStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ color: '#fbbf24', fontSize: 14.5 }}>
                  Enemy Guard Towers (4 Biomes · Wave 10+ / Dual-Lane Wave 20+)
                </strong>
                <span style={{ fontSize: 11, color: '#94a3b8' }}>
                  256×256 via <code>ENEMY_TOWER_DEFS</code>
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 12 }}>
                {EXPEDITION_IDS.map((eid) => {
                  const exp = EXPEDITIONS[eid];
                  const tower = ENEMY_TOWER_DEFS[eid];
                  const img = spriteRegistry.get(tower.spriteKey);
                  return (
                    <div
                      key={tower.id}
                      style={{
                        background: '#141821',
                        border: '1px solid #2b3344',
                        borderRadius: 8,
                        padding: 10,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <div>
                          <strong style={{ color: '#fbbf24', fontSize: 13.5 }}>{tower.name}</strong>
                          <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
                            World {exp.worldNumber} · {exp.name}
                          </div>
                          <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
                            Key: <code>{tower.spriteKey}</code>
                          </div>
                        </div>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: 99,
                            whiteSpace: 'nowrap',
                            background: img ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)',
                            color: img ? '#6ee7b7' : '#fcd34d',
                          }}
                        >
                          {img ? 'Loaded' : 'Fallback'}
                        </span>
                      </div>
                      <div
                        style={{
                          height: 146,
                          borderRadius: 8,
                          border: '1px solid #2b3344',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background:
                            gateBackdrop === 'checker'
                              ? 'repeating-conic-gradient(#2b313e 0% 25%, #3a4252 0% 50%) 50% / 20px 20px'
                              : exp.palette.ground,
                        }}
                      >
                        {img ? (
                          <img
                            src={`./sprites/${tower.spriteKey}.webp`}
                            alt={tower.name}
                            style={{ maxWidth: '88%', maxHeight: 128, objectFit: 'contain' }}
                          />
                        ) : (
                          <div
                            style={{
                              padding: '8px 12px',
                              borderRadius: 8,
                              background: 'rgba(20, 24, 33, 0.85)',
                              border: '1px dashed #64748b',
                              fontSize: 11,
                              color: '#cbd5e1',
                              fontWeight: 600,
                              textAlign: 'center',
                            }}
                          >
                            Fallback ({tower.spriteKey}.webp)
                          </div>
                        )}
                      </div>
                      <div style={{ fontSize: 11, color: '#cbd5e1', display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <div>
                          <strong style={{ color: '#93c5fd' }}>{tower.traitSummary}</strong> · Style:{' '}
                          <code>{tower.style}</code>
                        </div>
                        <div style={{ color: '#94a3b8' }}>
                          HP {tower.hpMult.toFixed(2)}× · DMG {tower.dmgMult.toFixed(2)}× · CD {tower.attackCooldown.toFixed(2)}s · Range {tower.range}
                        </div>
                        {(tower.isPiercing || tower.splashRadius || tower.burnDpsPct) && (
                          <div style={{ color: '#fde68a', fontSize: 10.5 }}>
                            {tower.isPiercing && `Pierces (2nd hit ${Math.round((tower.pierceMult ?? 0.55) * 100)}%)`}
                            {tower.splashRadius && `Splash ${tower.splashRadius}px`}
                            {tower.burnDpsPct &&
                              `Burn ${Math.round(tower.burnDpsPct * 100)}% dmg/s for ${tower.burnDuration ?? 2}s`}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section style={panelStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ color: '#fbbf24', fontSize: 14.5 }}>
                  Battle Keeps (lv1..5 + 4 Faction Keeps) + Commander Platform Anchor
                </strong>
                <span style={{ fontSize: 11, color: '#94a3b8' }}>
                  224×224 Keep + 66px Commander via <code>BATTLE_KEEP_PLATFORM_ANCHORS</code> &amp; <code>FACTION_BATTLE_KEEP_ANCHORS</code>
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 12 }}>
                {([1, 2, 3, 4, 5] as const).map((lv) => (
                  <BattleKeepPreviewCard key={lv} keepLevel={lv} backdrop={gateBackdrop} />
                ))}
                {FACTION_BATTLE_KEEPS.map(({ faction, spriteKey }) => (
                  <BattleKeepPreviewCard
                    key={spriteKey}
                    keepLevel={4}
                    commanderFaction={faction}
                    backdrop={gateBackdrop}
                  />
                ))}
              </div>
            </section>

            {EXPEDITION_IDS.map((eid) => {
              const exp = EXPEDITIONS[eid];
              return (
                <section key={eid} style={panelStyle}>
                  <div style={{ marginBottom: 10 }}>
                    <strong style={{ color: '#fbbf24', fontSize: 14.5 }}>
                      World {exp.worldNumber} — {exp.name}
                    </strong>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: 12 }}>
                    {GATE_TIERS.map((tier) => {
                      const key = getEnemyGateSpriteKey(eid, tier.waveNumber);
                      const img = key ? spriteRegistry.get(key) : undefined;
                      return (
                        <div
                          key={`${eid}_${tier.id}`}
                          style={{
                            background: '#141821',
                            border: '1px solid #2b3344',
                            borderRadius: 8,
                            padding: 10,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span
                                  style={{
                                    fontSize: 10,
                                    fontWeight: 800,
                                    padding: '2px 7px',
                                    borderRadius: 99,
                                    background: tier.badgeBg,
                                    color: tier.badgeColor,
                                  }}
                                >
                                  {tier.label}
                                </span>
                                <span style={{ fontSize: 11, color: '#cbd5e1', fontWeight: 600 }}>
                                  {tier.waveHint}
                                </span>
                              </div>
                              <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 3 }}>
                                Key: <code>{key ?? 'none'}</code>
                              </div>
                            </div>
                            <span
                              style={{
                                fontSize: 10.5,
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: 99,
                                whiteSpace: 'nowrap',
                                background: img ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)',
                                color: img ? '#6ee7b7' : '#fcd34d',
                              }}
                            >
                              {img ? 'Loaded' : 'Fallback'}
                            </span>
                          </div>
                          <div
                            style={{
                              height: 150,
                              borderRadius: 8,
                              border: '1px solid #2b3344',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background:
                                gateBackdrop === 'checker'
                                  ? 'repeating-conic-gradient(#2b313e 0% 25%, #3a4252 0% 50%) 50% / 20px 20px'
                                  : exp.palette.ground,
                            }}
                          >
                            {img ? (
                              <img src={`./sprites/${key}.webp`} alt={key} style={{ maxWidth: '94%', maxHeight: 132 }} />
                            ) : (
                              <div
                                style={{
                                  width: '78%',
                                  height: 68,
                                  borderRadius: 10,
                                  background: '#3a323b',
                                  border: '3px solid #1b141a',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: 12,
                                  color: '#e2e8f0',
                                  fontWeight: 700,
                                }}
                              >
                                Procedural Stone Gate Fallback
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
        {/* ================= PROPS TAB ================= */}
        {tab === 'props' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: '#94a3b8' }}>Backdrop:</span>
              <button style={btnStyle(propBackdrop === 'checker')} onClick={() => setPropBackdrop('checker')}>
                Checker
              </button>
              <button style={btnStyle(propBackdrop === 'arena')} onClick={() => setPropBackdrop('arena')}>
                Arena
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', gap: 12 }}>
              {PROP_SPRITE_LIST.map((prop) => {
                const img = spriteRegistry.get(prop.key);
                return (
                  <div key={prop.key} style={panelStyle}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
                      <div>
                        <strong style={{ color: '#fbbf24', fontSize: 13.5 }}>{prop.label}</strong>
                        <div style={{ fontSize: 10.5, color: '#94a3b8' }}>{prop.key}</div>
                      </div>
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 99,
                          background: img ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)',
                          color: img ? '#6ee7b7' : '#fcd34d',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {img ? 'Loaded' : 'Pending'}
                      </span>
                    </div>
                    <div
                      style={{
                        height: 132,
                        borderRadius: 8,
                        border: '1px solid #2b3344',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background:
                          propBackdrop === 'checker'
                            ? 'repeating-conic-gradient(#2b313e 0% 25%, #3a4252 0% 50%) 50% / 20px 20px'
                            : 'linear-gradient(180deg, #365836 0%, #4c7542 66%, #6b5a42 67%, #4c3e2c 100%)',
                      }}
                    >
                      {img ? (
                        <img
                          src={`./sprites/${prop.key}.webp`}
                          alt={prop.key}
                          style={{ maxWidth: '88%', maxHeight: 112, objectFit: 'contain' }}
                        />
                      ) : (
                        <div
                          style={{
                            padding: '8px 12px',
                            borderRadius: 8,
                            background: 'rgba(20, 24, 33, 0.85)',
                            border: '1px dashed #64748b',
                            fontSize: 11,
                            color: '#cbd5e1',
                            fontWeight: 600,
                            textAlign: 'center',
                          }}
                        >
                          Pending Art ({prop.key}.webp)
                        </div>
                      )}
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 8 }}>{prop.note}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= AUDIO TAB ================= */}
        {tab === 'audio' && (() => {
          const previewSfx = (playFn: () => void) => {
            soundEngine.setUserSfxMuted(false);
            if (!studioMusicMuted) {
              soundEngine.setUserMusicMuted(false);
            }
            soundEngine.setMusicMuted(studioMusicMuted);
            setStudioAllMuted(false);
            soundEngine.unlock();
            playFn();
          };
          const showTopic = (id: typeof audioTopic) =>
            audioTopic === 'all' || audioTopic === id;
          const renderButtons = (
            items: Array<[string, () => void]>,
            glyph: string
          ) => (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {items.map(([label, playFn]) => (
                <button
                  key={label}
                  style={{ ...btnStyle(false), padding: '7px 11px' }}
                  onClick={() => previewSfx(playFn)}
                >
                  {glyph} {label}
                </button>
              ))}
            </div>
          );
          const subLabelStyle: React.CSSProperties = {
            fontSize: 11,
            fontWeight: 700,
            color: '#94a3b8',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            marginBottom: 6,
          };
          const sfxEntries = audioCatalog.filter((e) => e.kind === 'sfx');
          const rawGroups: Array<{ title: string; entries: AudioDebugEntry[] }> = [
            { title: 'Attacks', entries: sfxEntries.filter((e) => e.key.startsWith('attack_')) },
            {
              title: 'On-Hit & Impacts',
              entries: sfxEntries.filter(
                (e) =>
                  e.key === 'hit' ||
                  e.key.startsWith('hit_') ||
                  e.key === 'shield_break' ||
                  e.key === 'heavy_slam'
              ),
            },
            {
              title: 'Spells & Combat Effects',
              entries: sfxEntries.filter(
                (e) =>
                  e.key.startsWith('spell_') ||
                  ['deploy_spell', 'frost', 'fireball', 'heal', 'crit'].includes(e.key)
              ),
            },
            {
              title: 'Summons & Deploy',
              entries: sfxEntries.filter(
                (e) =>
                  (e.key.startsWith('deploy_') && e.key !== 'deploy_spell') ||
                  e.key.startsWith('summon_') ||
                  e.key === 'card_place'
              ),
            },
            {
              title: 'Caches & Deaths',
              entries: sfxEntries.filter(
                (e) =>
                  e.key.startsWith('cache_') ||
                  e.key.startsWith('death_') ||
                  e.key.startsWith('ko_')
              ),
            },
            {
              title: 'Critters & Villagers',
              entries: sfxEntries.filter((e) =>
                ['sheep_baa', 'chicken_cluck', 'villager_poke', 'villager_poke_f'].includes(e.key)
              ),
            },
            {
              title: 'Wave & Battle Flow',
              entries: sfxEntries.filter((e) =>
                [
                  'fanfare_victory',
                  'fanfare_defeat',
                  'horn_wave',
                  'horn_boss',
                  'overtime_horn',
                  'tower_collapse',
                ].includes(e.key)
              ),
            },
            {
              title: 'UI, Loot & Jingles',
              entries: sfxEntries.filter(
                (e) =>
                  e.key.startsWith('ui_') ||
                  e.key.startsWith('jingle_') ||
                  [
                    'scroll_open',
                    'chest_relic',
                    'trade_coins',
                    'mana_ready',
                  ].includes(e.key)
              ),
            },
          ];

          const topicPills: Array<[typeof audioTopic, string]> = [
            ['all', 'All Topics'],
            ['wave', 'Wave & Outcome'],
            ['boons', 'Boons & Loot'],
            ['citadel', 'Citadel & Armory'],
            ['cards', 'Cards & Summons'],
            ['spells', 'Spells (6)'],
            ['attacks', 'Weapon Attacks'],
            ['hits', 'On-Hit & Procs'],
            ['raw', `Raw .wav Samples (${sfxEntries.length})`],
          ];

          return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={panelStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <div style={{ fontWeight: 800, color: '#fbbf24', fontSize: 14 }}>
                  Faction Music &amp; Bundled CC0 SFX (.wav / .mp3 or Procedural Fallback)
                </div>
                <span style={{ fontSize: 11, color: audioProbing ? '#93c5fd' : '#94a3b8' }}>
                  {audioProbing
                    ? 'Probing ./audio/...'
                    : `${audioCatalog.filter((e) => e.loadedSample).length}/${audioCatalog.length} samples loaded`}
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: '#94a3b8', marginBottom: 10 }}>
                Background music starts <strong>muted</strong> here so SFX previews stay isolated. Click any music track to audition it, or click <strong>Stop Music</strong> anytime.
              </div>
              <div
                style={{
                  fontSize: 11.5,
                  color: '#fde68a',
                  background: 'rgba(245, 158, 11, 0.12)',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                  borderRadius: 8,
                  padding: '7px 10px',
                  marginBottom: 10,
                }}
              >
                <strong>Pass 6B Synced Audio (68 .wavs):</strong> Synced projectile spell windups &amp; impacts across 6 new spell WAVs (<code>spell_comet_incoming</code>, <code>spell_arrow_rain</code>, <code>spell_volley_whoosh</code>, <code>spell_starfall</code>, <code>spell_solar_flare</code>, <code>spell_barrel_roll</code>), rebuilt 51 combat/spell/world WAVs with unified DSP mastering, and preserved all 17 locked stingers &amp; critters (plus 6 music tracks = 74 total samples).
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {audioCatalog
                  .filter((e) => e.kind === 'music')
                  .map((e) => {
                    const extLabel = e.dropInPath.endsWith('.wav') ? '.wav' : '.mp3';
                    const isPlayingTrack = !studioMusicMuted && activeMusicPreview === e.key;
                    return (
                      <button
                        key={e.key}
                        style={{ ...btnStyle(isPlayingTrack), display: 'inline-flex', alignItems: 'center', gap: 6 }}
                        onClick={() => {
                          soundEngine.setUserMusicMuted(false);
                          soundEngine.setUserSfxMuted(false);
                          setStudioAllMuted(false);
                          soundEngine.setMusicMuted(false);
                          setStudioMusicMuted(false);
                          soundEngine.unlock();
                          soundEngine.setMusicMode(e.key as MusicMode);
                          setActiveMusicPreview(e.key);
                        }}
                      >
                        <span>▶ {e.label}</span>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '1px 6px',
                            borderRadius: 99,
                            background: e.loadedSample ? 'rgba(16,185,129,0.22)' : 'rgba(148,163,184,0.18)',
                            color: e.loadedSample ? '#6ee7b7' : '#cbd5e1',
                          }}
                        >
                          {e.loadedSample ? extLabel : '(synth)'}
                        </span>
                      </button>
                    );
                  })}
                <button
                  style={btnStyle(studioMusicMuted)}
                  onClick={() => {
                    soundEngine.setMusicMuted(true);
                    setStudioMusicMuted(true);
                    setActiveMusicPreview(null);
                  }}
                >
                  🔇 Stop Music
                </button>
                <button
                  style={btnStyle(studioAllMuted)}
                  onClick={() => {
                    const next = !studioAllMuted;
                    setStudioAllMuted(next);
                    soundEngine.setUserMuted(next);
                    if (!next) {
                      soundEngine.setMusicMuted(studioMusicMuted);
                      soundEngine.unlock();
                    } else {
                      setActiveMusicPreview(null);
                    }
                  }}
                >
                  {studioAllMuted ? '🔊 Unmute All' : '🔇 Mute All'}
                </button>
              </div>
            </div>

            {/* Topic Filter Pill Bar */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {topicPills.map(([id, label]) => (
                <button
                  key={id}
                  style={{ ...btnStyle(audioTopic === id), padding: '6px 11px', fontSize: 12 }}
                  onClick={() => setAudioTopic(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            {showTopic('wave') && (
              <div style={panelStyle}>
                <div style={{ fontWeight: 800, color: '#fbbf24', fontSize: 14, marginBottom: 8 }}>
                  Wave &amp; Battle Flow (9)
                </div>
                {renderButtons(
                  [
                    ['Wave Start', () => soundEngine.playWaveStart()],
                    ['Miniboss Horn', () => soundEngine.playBossWaveStart(false)],
                    ['Boss Entrance', () => soundEngine.playBossWaveStart(true)],
                    ['Mana Surge 3', () => soundEngine.playOvertimeTick(3)],
                    ['Mana Surge 2', () => soundEngine.playOvertimeTick(2)],
                    ['Mana Surge 1', () => soundEngine.playOvertimeTick(1)],
                    ['Mana Surge', () => soundEngine.playOvertimeTick(0)],
                    ['Victory Fanfare', () => soundEngine.playVictory()],
                    ['Defeat', () => soundEngine.playDefeat()],
                  ],
                  '🎺'
                )}
              </div>
            )}

            {showTopic('boons') && (
              <div style={panelStyle}>
                <div style={{ fontWeight: 800, color: '#fbbf24', fontSize: 14, marginBottom: 4 }}>
                  Boons, Relics &amp; Siege Plunder (11)
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 8 }}>
                  Ambush 10/10, Ascended Discovery/Awaken &amp; Milestones all share the unified <code>jingle_boon_heroic</code> reward fanfare.
                </div>
                {renderButtons(
                  [
                    ['Boon Draft Open', () => soundEngine.playBoonDraftOpen(false, false)],
                    ['Boon: Common', () => soundEngine.playBoonPick('common')],
                    ['Boon: Uncommon', () => soundEngine.playBoonPick('uncommon')],
                    ['Boon: Rare', () => soundEngine.playBoonPick('rare')],
                    ['Boon: Epic', () => soundEngine.playBoonPick('epic')],
                    ['Heroic Reward (Unified)', () => soundEngine.playBoonPick('heroic')],
                    ['Overflow Grant', () => soundEngine.playBoonPick('common', { isOverflowGrant: true })],
                    ['Relic Drop', () => soundEngine.playRelicDrop()],
                    ['Siege Plunder', () => soundEngine.playPlunderDrop(false)],
                    ['Gem Plunder', () => soundEngine.playPlunderDrop(true)],
                    ['Tower Destroy', () => soundEngine.playTowerDestroy(true)],
                  ],
                  '🏆'
                )}
              </div>
            )}

            {showTopic('citadel') && (() => {
              const selectedFaction =
                cardUpgradePreviewFaction === 'neutral' ? undefined : cardUpgradePreviewFaction;
              return (
                <div style={{ ...panelStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontWeight: 800, color: '#fbbf24', fontSize: 14 }}>
                    Citadel, Armory &amp; Critters (15)
                  </div>
                  {renderButtons(
                    [
                      ['Bldg Upgrade (Lv.2–3)', () => soundEngine.playBuildingUpgrade(2, 5)],
                      ['Bldg Upgrade (Lv.4)', () => soundEngine.playBuildingUpgrade(4, 5)],
                      ['Bldg Lv.5 MAX', () => soundEngine.playBuildingUpgrade(5, 5)],
                      ['Card Unlock (Merged)', () => soundEngine.playCardUnlock()],
                      ['Relic Upgrade (Merged)', () => soundEngine.playRelicUpgrade(2)],
                      ['Relic Lv.3 MAX', () => soundEngine.playRelicUpgrade(3)],
                      ['Royal Trader', () => soundEngine.playTradeSuccess()],
                      ['Equip Weapon', () => soundEngine.playArmoryEquip('weapon')],
                      ['Equip Blessing', () => soundEngine.playArmoryEquip('blessing')],
                      ['Equip Commander', () => soundEngine.playArmoryEquip('commander', 'solar')],
                      ['Switch King / Queen', () => soundEngine.playArmoryEquip('monarch')],
                      ['Sheep Baa', () => soundEngine.playCritterPoke('sheep')],
                      ['Chicken Cluck', () => soundEngine.playCritterPoke('chicken')],
                      ['Villager Poke (Male)', () => soundEngine.playCritterPoke('villager')],
                      ['Villager Poke (Female)', () => soundEngine.playCritterPoke('villager_female')],
                    ],
                    '🏰'
                  )}
                  <div style={{ borderTop: '1px solid #334155', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={subLabelStyle}>
                      Card Upgrade Preview (3) — choose faction, then preview upgrade level
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {(
                        [
                          ['neutral', 'Neutral'],
                          ['crownward', 'Humans'],
                          ['sylvan', 'Elves'],
                          ['solar', 'Spartans'],
                          ['orcs', 'Orcs'],
                          ['pyre', 'Wizards'],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          style={{ ...btnStyle(cardUpgradePreviewFaction === id), padding: '4px 10px', fontSize: 12 }}
                          onClick={() => setCardUpgradePreviewFaction(id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {renderButtons(
                      [
                        ['Card Upgrade (Lv.2 / Lv.4)', () => soundEngine.playCardUpgrade(2, selectedFaction)],
                        ['Card Lv.3 Perk (Merged)', () => soundEngine.playCardUpgrade(3, selectedFaction)],
                        ['Card Lv.5 MAX', () => soundEngine.playCardUpgrade(5, selectedFaction)],
                      ],
                      '⚔️'
                    )}
                  </div>
                </div>
              );
            })()}

            {showTopic('cards') && (
              <div style={{ ...panelStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontWeight: 800, color: '#fbbf24', fontSize: 14 }}>
                  Card Hand UX &amp; Unit Summons (13)
                </div>
                <div>
                  <div style={subLabelStyle}>Hand UX (4)</div>
                  {renderButtons(
                    [
                      ['Card Pickup', () => soundEngine.playCardPickup()],
                      ['Card Cancel', () => soundEngine.playCardCancel()],
                      ['Deny / No Mana', () => soundEngine.playDeny()],
                      ['Mana Full Ping', () => soundEngine.playManaFull()],
                    ],
                    '🃏'
                  )}
                </div>
                <div>
                  <div style={subLabelStyle}>Archetype &amp; Building Summons (9)</div>
                  {renderButtons(
                    [
                      ['Tank (Humans)', () => soundEngine.playUnitSummon('crownward', 'tank')],
                      ['Swarm (Orcs)', () => soundEngine.playUnitSummon('orcs', 'swarm')],
                      ['Ranged (Elves)', () => soundEngine.playUnitSummon('sylvan', 'ranged')],
                      ['Cavalry (Spartans)', () => soundEngine.playUnitSummon('solar', 'cavalry')],
                      ['Siege (Orcs)', () => soundEngine.playUnitSummon('orcs', 'siege')],
                      ['Arcane (Wizards)', () => soundEngine.playUnitSummon('pyre', 'arcane')],
                      ['Healer (Humans)', () => soundEngine.playUnitSummon('crownward', 'healer')],
                      ['Building Summon', () => soundEngine.playBuildingSummon('crownward')],
                      ['Spawner Tick', () => soundEngine.playSpawnerTick('orcs')],
                    ],
                    '🛡'
                  )}
                </div>
              </div>
            )}

            {showTopic('spells') && (
              <div style={panelStyle}>
                <div style={{ fontWeight: 800, color: '#fbbf24', fontSize: 14, marginBottom: 8 }}>
                  Spells (6)
                </div>
                {renderButtons(
                  [
                    ['Arrow Rain (0.17s→0.30s)', () => soundEngine.playSpellCast('arrow_rain')],
                    ['Frost Nova (Instant)', () => soundEngine.playSpellCast('frost_nova')],
                    ['Barrel Roll (0.55s)', () => soundEngine.playSpellCast('barrel_roll')],
                    ['Starfall (0.22s→0.35s)', () => soundEngine.playSpellCast('elf_volley')],
                    ['Solar Flare (Instant)', () => soundEngine.playSpellCast('spartan_flare')],
                    ['Comet Strike (1.20s)', () => soundEngine.playSpellCast('wiz_fireball')],
                  ],
                  '✨'
                )}
                <div style={{ ...subLabelStyle, marginTop: 10 }}>Commander Active Skills (12)</div>
                {renderButtons(
                  [
                    ['King/Queen · Siege Volley', () => soundEngine.playCommanderSkill('monarch', 'crossbow')],
                    ['King/Queen · Arrow Rain', () => soundEngine.playCommanderSkill('monarch', 'longbow')],
                    ['King/Queen · Frost Nova', () => soundEngine.playCommanderSkill('monarch', 'warstaff')],
                    ['Aurelia · Dawn Banner', () => soundEngine.playCommanderSkill('aurelia')],
                    ['Lyra · Starfall Volley', () => soundEngine.playCommanderSkill('lyra')],
                    ['Oakheart · Living Canopy', () => soundEngine.playCommanderSkill('oakheart')],
                    ['Leos · Shield Wall', () => soundEngine.playCommanderSkill('leos')],
                    ['Solon · Solar Beam', () => soundEngine.playCommanderSkill('solon')],
                    ['Grimgut · Battle Horn', () => soundEngine.playCommanderSkill('grimgut')],
                    ['Tinkerspark · Keg Barrage', () => soundEngine.playCommanderSkill('tinkerspark')],
                    ['Ignis · Meteor Shower', () => soundEngine.playCommanderSkill('ignis')],
                    ['Vex · Time Warp', () => soundEngine.playCommanderSkill('vex')],
                  ],
                  '⚡'
                )}
              </div>
            )}

            {showTopic('attacks') && (
              <div style={{ ...panelStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontWeight: 800, color: '#fbbf24', fontSize: 14 }}>
                  Weapon Attacks (12)
                </div>
                <div>
                  <div style={subLabelStyle}>Melee (5)</div>
                  {renderButtons(
                    [
                      ['Sword', () => soundEngine.playUnitAttack('sword', true)],
                      ['Heavy Slash', () => soundEngine.playUnitAttack('heavy_slash', true)],
                      ['Spear', () => soundEngine.playUnitAttack('spear', true)],
                      ['Blunt', () => soundEngine.playUnitAttack('blunt', true)],
                      ['Heavy Slam', () => soundEngine.playUnitAttack('heavy_slam', true)],
                    ],
                    '⚔'
                  )}
                </div>
                <div>
                  <div style={subLabelStyle}>Ranged &amp; Magic (7)</div>
                  {renderButtons(
                    [
                      ['Bow', () => soundEngine.playUnitAttack('bow', true)],
                      ['Crossbow', () => soundEngine.playUnitAttack('crossbow', true)],
                      ['Javelin', () => soundEngine.playUnitAttack('javelin', true)],
                      ['Fire', () => soundEngine.playUnitAttack('fire', true)],
                      ['Arcane', () => soundEngine.playUnitAttack('arcane', true)],
                      ['Heal Orb', () => soundEngine.playUnitAttack('heal_orb', true)],
                      ['Boulder', () => soundEngine.playUnitAttack('boulder', false)],
                    ],
                    '🏹'
                  )}
                </div>
              </div>
            )}

            {showTopic('hits') && (
              <div style={{ ...panelStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontWeight: 800, color: '#fbbf24', fontSize: 14 }}>
                  On-Hit Materials, Procs &amp; Combat KOs (19)
                </div>
                <div>
                  <div style={subLabelStyle}>Flesh Hits (4)</div>
                  {renderButtons(
                    [
                      ['Slash', () => soundEngine.playCombatHit('slash', 'flesh')],
                      ['Pierce', () => soundEngine.playCombatHit('pierce', 'flesh')],
                      ['Fire', () => soundEngine.playCombatHit('fire', 'flesh')],
                      ['Arcane', () => soundEngine.playCombatHit('arcane', 'flesh')],
                    ],
                    '💥'
                  )}
                </div>
                <div>
                  <div style={subLabelStyle}>Armor &amp; Structures (6)</div>
                  {renderButtons(
                    [
                      ['Heavy Armor Clang', () => soundEngine.playCombatHit('slash', 'armor')],
                      ['Stone (Tower/Gate)', () => soundEngine.playCombatHit('blunt', 'stone', { heavy: true })],
                      ['Stone (Keep)', () => soundEngine.playCombatHit('blunt', 'stone', { heavy: true, isAllyTarget: true })],
                      ['Wood (Cache)', () => soundEngine.playCombatHit('slash', 'wood')],
                      ['Shield Block', () => soundEngine.playCombatHit('slash', 'shield', { isAllyTarget: true })],
                      ['Boss Immune', () => soundEngine.playCombatHit('slash', 'immune')],
                    ],
                    '🪨'
                  )}
                </div>
                <div>
                  <div style={subLabelStyle}>Status Procs (2)</div>
                  {renderButtons(
                    [
                      ['Ignite', () => soundEngine.playIgnite()],
                      ['Armor Shatter', () => soundEngine.playShatter()],
                    ],
                    '🔥'
                  )}
                </div>
                <div>
                  <div style={subLabelStyle}>Arena Caches (3)</div>
                  {renderButtons(
                    [
                      ['Mana Crystal', () => soundEngine.playCacheBreak('mana')],
                      ['Supply Crate', () => soundEngine.playCacheBreak('crate')],
                      ['War Drum', () => soundEngine.playCacheBreak('drum')],
                    ],
                    '📦'
                  )}
                </div>
                <div>
                  <div style={subLabelStyle}>Combat KOs (4)</div>
                  {renderButtons(
                    [
                      ['KO: Regular Enemy', () => soundEngine.playEnemyDeath(false)],
                      ['KO: Goblin / Swarm', () => soundEngine.previewSfxSample('ko_goblin', 0.56)],
                      ['KO: Orc Brute', () => soundEngine.previewSfxSample('ko_brute', 0.64)],
                      ['KO: Boss Giant', () => soundEngine.playEnemyDeath(true)],
                    ],
                    '💫'
                  )}
                </div>
              </div>
            )}

            {showTopic('raw') && (
              <div style={{ ...panelStyle, display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ fontWeight: 800, color: '#fbbf24', fontSize: 14 }}>
                  All Bundled CC0 .wav Samples ({sfxEntries.length})
                </div>
                {rawGroups.map((group) => (
                  <div key={group.title}>
                    <div style={subLabelStyle}>
                      {group.title} ({group.entries.length})
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 8 }}>
                      {group.entries.map((e) => {
                        const extLabel = e.dropInPath.endsWith('.wav') ? '.wav' : '.mp3';
                        return (
                          <button
                            key={e.key}
                            style={{
                              ...btnStyle(false),
                              textAlign: 'left',
                              padding: '8px 10px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                            }}
                            onClick={() =>
                              previewSfx(() => soundEngine.previewSfxSample(e.key as SfxSampleKey))
                            }
                          >
                            <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden', gap: 2 }}>
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                🔊 {e.label}
                              </span>
                              <span
                                style={{
                                  fontSize: 10.5,
                                  fontFamily: 'monospace',
                                  color: '#94a3b8',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {e.key}
                              </span>
                            </span>
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: 99,
                                flexShrink: 0,
                                background: e.loadedSample ? 'rgba(16,185,129,0.22)' : 'rgba(148,163,184,0.18)',
                                color: e.loadedSample ? '#6ee7b7' : '#cbd5e1',
                              }}
                            >
                              {e.loadedSample ? extLabel : '(synth)'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          );
        })()}
      </main>
    </div>
  );
};

export default AssetStudio;
