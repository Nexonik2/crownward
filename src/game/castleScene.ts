import {
  advanceWalkState,
  DEFAULT_VILLAGER_WALK_ANIM,
  drawAnimatedWalkSprite,
  getOutlinedStaticSprite,
  Point2D,
  WalkAnimState,
} from './animator';
import { CASTLE_BUILDINGS, getCastleBuildingSpriteKey, isBuildingUnlocked } from './data';
import buildingMetricsJson from './buildingMetrics.json';
import { soundEngine } from './audio';
import { ALL_FACTION_IDS, CastleBuildingId, FactionId, Resources, SaveDataV1 } from './saveSchema';
import { spriteRegistry } from './sprites';

interface BuildingSpriteMetric {
  width: number;
  height: number;
  bboxWidth: number;
  bboxHeight: number;
  baseFootprintPx: number;
  anchorNormX: number;
  anchorNormFootY: number;
  baseCenterNormX?: number;
  baseCenterNormY?: number;
}

const BUILDING_METRICS = buildingMetricsJson as Record<string, BuildingSpriteMetric>;

function getBuildingMetric(key: string, spriteWidth: number): BuildingSpriteMetric {
  const m = BUILDING_METRICS[key];
  if (m && m.baseFootprintPx > 0 && m.width > 0 && m.height > 0) {
    return m;
  }
  return {
    width: spriteWidth,
    height: spriteWidth,
    bboxWidth: spriteWidth * 0.7,
    bboxHeight: spriteWidth * 0.7,
    baseFootprintPx: Math.max(1, spriteWidth * 0.66),
    anchorNormX: 0.5,
    anchorNormFootY: 0.97,
  };
}

export interface CastleSceneCallbacks {
  onSelectBuilding: (id: CastleBuildingId | null) => void;
  onSelectFactionMonument?: (factionId: FactionId) => void;
}

interface FactionMonumentDef {
  x: number;
  y: number;
  spriteKey: string;
  label: string;
  accentColor: string;
  iconKey: string;
}

const FACTION_MONUMENTS: Record<FactionId, FactionMonumentDef> = {
  crownward: { x: 645, y: 475, spriteKey: 'bldg_human_shrine', label: 'Humans', accentColor: '#4aa8ff', iconKey: 'icon_crown' },
  sylvan: { x: 165, y: 1245, spriteKey: 'bldg_elf_watchtower', label: 'Elves', accentColor: '#34d399', iconKey: 'icon_leaf' },
  solar: { x: 445, y: 1210, spriteKey: 'bldg_spartan_turret', label: 'Spartans', accentColor: '#f5b942', iconKey: 'icon_sun' },
  orcs: { x: 685, y: 1265, spriteKey: 'bldg_orc_hut', label: 'Orcs', accentColor: '#c8523b', iconKey: 'icon_axe' },
  pyre: { x: 315, y: 1415, spriteKey: 'bldg_wiz_manawell', label: 'Wizards', accentColor: '#b388ff', iconKey: 'icon_flame' },
};

interface FlagWaveRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  ampScale?: number;
  tightBottom?: boolean;
}

const FLAG_WAVE_RECTS: Partial<Record<string, FlagWaveRect>> = {
  castle_keep_lv1: { u0: 0.5117, v0: 0.2461, u1: 0.6094, v1: 0.3008 },
  castle_keep_lv2: { u0: 0.5156, v0: 0.2031, u1: 0.6211, v1: 0.2773 },
  castle_keep_lv3: { u0: 0.5117, v0: 0.1211, u1: 0.625, v1: 0.1719, ampScale: 0.72, tightBottom: true },
  castle_keep_lv4: { u0: 0.5391, v0: 0.0625, u1: 0.6328, v1: 0.1289 },
  castle_keep_lv5: { u0: 0.5313, v0: 0.1133, u1: 0.6289, v1: 0.1875 },
  castle_warcollege_lv1: { u0: 0.5117, v0: 0.4023, u1: 0.6172, v1: 0.4492, ampScale: 0.7, tightBottom: true },
  castle_warcollege_lv2: { u0: 0.6133, v0: 0.3359, u1: 0.7109, v1: 0.3906 },
  castle_warcollege_lv3: { u0: 0.625, v0: 0.2852, u1: 0.7305, v1: 0.3477 },
  castle_warcollege_lv4: { u0: 0.6328, v0: 0.2344, u1: 0.7422, v1: 0.3008 },
  castle_warcollege_lv5: { u0: 0.5195, v0: 0.1836, u1: 0.6172, v1: 0.2305 },
  bldg_orc_hut: { u0: 0.7109, v0: 0.3281, u1: 0.8516, v1: 0.4609 },
};

const SHADOW_PAD = 10;
const SHARED_BASE_SHADOW_CACHE = new Map<string, HTMLCanvasElement>();

function buildOrGetBaseShadowCanvas(
  sprite: HTMLImageElement,
  spriteKey: string
): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || sprite.width <= 0 || sprite.height <= 0) {
    return null;
  }
  const cached = SHARED_BASE_SHADOW_CACHE.get(spriteKey);
  if (cached) return cached;

  const cutoffY = Math.round(sprite.height * 0.66);
  const sliceH = Math.max(1, sprite.height - cutoffY);

  const sliceCanvas = document.createElement('canvas');
  sliceCanvas.width = sprite.width;
  sliceCanvas.height = sliceH;
  const sCtx = sliceCanvas.getContext('2d');
  if (!sCtx) return null;

  sCtx.drawImage(sprite, 0, cutoffY, sprite.width, sliceH, 0, 0, sprite.width, sliceH);

  // Feather out any horizontal cut seam along the top 14px of the base slice
  const fadeH = Math.min(14, sliceH);
  sCtx.globalCompositeOperation = 'destination-in';
  const fadeGrad = sCtx.createLinearGradient(0, 0, 0, fadeH);
  fadeGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  fadeGrad.addColorStop(1, 'rgba(0, 0, 0, 1)');
  sCtx.fillStyle = fadeGrad;
  sCtx.fillRect(0, 0, sprite.width, sliceH);

  // Fill with warm espresso shadow hue
  sCtx.globalCompositeOperation = 'source-in';
  sCtx.fillStyle = '#140d08';
  sCtx.fillRect(0, 0, sprite.width, sliceH);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = sprite.width + SHADOW_PAD * 2;
  outCanvas.height = sprite.height + SHADOW_PAD * 2;
  const oCtx = outCanvas.getContext('2d');
  if (!oCtx) return null;

  const dstX = SHADOW_PAD;
  const dstY = SHADOW_PAD + cutoffY;

  // Deterministic multi-pass radial soft-drawing (8 directions x 2 rings + center)
  const rings = [
    { r: 3.2, alpha: 0.08 },
    { r: 1.5, alpha: 0.14 },
  ];
  for (const ring of rings) {
    oCtx.globalAlpha = ring.alpha;
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      oCtx.drawImage(
        sliceCanvas,
        dstX + Math.cos(ang) * ring.r,
        dstY + Math.sin(ang) * ring.r
      );
    }
  }
  oCtx.globalAlpha = 0.45;
  oCtx.drawImage(sliceCanvas, dstX, dstY);

  SHARED_BASE_SHADOW_CACHE.set(spriteKey, outCanvas);
  return outCanvas;
}

export function prewarmCastleBaseShadows(save: SaveDataV1): void {
  if (typeof document === 'undefined') return;
  for (const id of Object.keys(CASTLE_BUILDINGS) as CastleBuildingId[]) {
    if (!isBuildingUnlocked(id, save)) continue;
    const key = getCastleBuildingSpriteKey(id, save.castleLevels[id] ?? 1);
    const sprite = spriteRegistry.get(key);
    if (sprite) buildOrGetBaseShadowCanvas(sprite, key);
  }
  for (const factionId of save.unlockedFactions) {
    const monument = FACTION_MONUMENTS[factionId];
    if (!monument) continue;
    const sprite = spriteRegistry.get(monument.spriteKey);
    if (sprite) buildOrGetBaseShadowCanvas(sprite, monument.spriteKey);
  }
}

function yieldShadowFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 16);
    }
  });
}

export async function prewarmCastleBaseShadowsAsync(
  save: SaveDataV1,
  onProgress?: (ratio: number) => void,
  budgetMs = 6
): Promise<void> {
  if (typeof document === 'undefined') {
    onProgress?.(1);
    return;
  }
  const keys: string[] = [];
  for (const id of Object.keys(CASTLE_BUILDINGS) as CastleBuildingId[]) {
    if (!isBuildingUnlocked(id, save)) continue;
    keys.push(getCastleBuildingSpriteKey(id, save.castleLevels[id] ?? 1));
  }
  for (const factionId of save.unlockedFactions) {
    const monument = FACTION_MONUMENTS[factionId];
    if (monument) keys.push(monument.spriteKey);
  }
  const total = keys.length;
  if (total === 0) {
    onProgress?.(1);
    return;
  }

  let sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  for (let i = 0; i < total; i++) {
    const key = keys[i];
    if (!SHARED_BASE_SHADOW_CACHE.has(key)) {
      const sprite = spriteRegistry.get(key);
      if (sprite) buildOrGetBaseShadowCanvas(sprite, key);
    }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - sliceStart >= budgetMs && i + 1 < total) {
      onProgress?.((i + 1) / total);
      await yieldShadowFrame();
      sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    }
  }
  onProgress?.(1);
}

export type RoadNodeId =
  | 'keep_steps'
  | 'upper_plaza'
  | 'terrace_w_mid'
  | 'terrace_e_mid'
  | 'warCollege_e'
  | 'warCollege_plaza'
  | 'crownward_w'
  | 'crownward_plaza'
  | 'center_upper'
  | 'west_mid_upper'
  | 'east_mid_upper'
  | 'mid_plaza'
  | 'mid_west_link'
  | 'mid_east_link'
  | 'treasury_w'
  | 'treasury_e'
  | 'treasury_plaza'
  | 'forge_w'
  | 'forge_e'
  | 'forge_plaza'
  | 'center_meadow_w'
  | 'west_mid_lower'
  | 'east_mid_lower'
  | 'lower_plaza'
  | 'masons_w'
  | 'masons_e'
  | 'masons_plaza'
  | 'spire_w'
  | 'spire_e'
  | 'spire_plaza'
  | 'sylvan_nw'
  | 'sylvan_w'
  | 'sylvan_e'
  | 'sylvan_plaza'
  | 'solar_n'
  | 'solar_w'
  | 'solar_e'
  | 'solar_plaza'
  | 'orcs_n'
  | 'orcs_w'
  | 'orcs_plaza'
  | 'pyre_nw'
  | 'pyre_ne'
  | 'pyre_plaza'
  | 'south_arc_e'
  | 'south_gate_plaza'
  | 'door_keep'
  | 'door_warCollege'
  | 'door_crownward'
  | 'door_treasury'
  | 'door_forge'
  | 'door_masons'
  | 'door_spire'
  | 'door_sylvan'
  | 'door_solar'
  | 'door_orcs'
  | 'door_pyre'
  | 'south_gate';

const ROAD_NODES: Record<RoadNodeId, Point2D> = {
  // Public Road Junction Nodes (strictly outside all Lv.1-5 building/monument footprints)
  keep_steps: { x: 420, y: 392 },
  upper_plaza: { x: 395, y: 442 },
  terrace_w_mid: { x: 285, y: 448 },
  terrace_e_mid: { x: 535, y: 452 },
  warCollege_e: { x: 285, y: 540 },
  warCollege_plaza: { x: 185, y: 558 },
  crownward_w: { x: 555, y: 530 },
  crownward_plaza: { x: 645, y: 548 },
  center_upper: { x: 420, y: 565 },
  west_mid_upper: { x: 158, y: 635 },
  east_mid_upper: { x: 662, y: 622 },
  mid_plaza: { x: 420, y: 688 },
  mid_west_link: { x: 332, y: 718 },
  mid_east_link: { x: 525, y: 706 },
  treasury_w: { x: 152, y: 735 },
  treasury_e: { x: 332, y: 815 },
  treasury_plaza: { x: 240, y: 825 },
  forge_w: { x: 525, y: 805 },
  forge_e: { x: 715, y: 735 },
  forge_plaza: { x: 625, y: 815 },
  center_meadow_w: { x: 385, y: 820 },
  west_mid_lower: { x: 192, y: 888 },
  east_mid_lower: { x: 638, y: 885 },
  lower_plaza: { x: 405, y: 945 },
  masons_w: { x: 125, y: 995 },
  masons_e: { x: 312, y: 1015 },
  masons_plaza: { x: 215, y: 1088 },
  spire_w: { x: 510, y: 990 },
  spire_e: { x: 705, y: 985 },
  spire_plaza: { x: 610, y: 1072 },
  sylvan_nw: { x: 108, y: 1158 },
  sylvan_w: { x: 102, y: 1238 },
  sylvan_e: { x: 252, y: 1242 },
  sylvan_plaza: { x: 165, y: 1308 },
  solar_n: { x: 432, y: 1085 },
  solar_w: { x: 355, y: 1228 },
  solar_e: { x: 540, y: 1250 },
  solar_plaza: { x: 445, y: 1280 },
  orcs_n: { x: 655, y: 1165 },
  orcs_w: { x: 580, y: 1255 },
  orcs_plaza: { x: 685, y: 1326 },
  pyre_nw: { x: 222, y: 1378 },
  pyre_ne: { x: 395, y: 1358 },
  pyre_plaza: { x: 315, y: 1475 },
  south_arc_e: { x: 595, y: 1425 },
  south_gate_plaza: { x: 438, y: 1485 },
  // 12 Leaf Doorway / Gate Destination Nodes
  door_keep: { x: 420, y: 332 },
  door_warCollege: { x: 185, y: 520 },
  door_crownward: { x: 645, y: 508 },
  door_treasury: { x: 240, y: 798 },
  door_forge: { x: 625, y: 785 },
  door_masons: { x: 215, y: 1058 },
  door_spire: { x: 610, y: 1042 },
  door_sylvan: { x: 165, y: 1276 },
  door_solar: { x: 445, y: 1246 },
  door_orcs: { x: 685, y: 1296 },
  door_pyre: { x: 315, y: 1446 },
  south_gate: { x: 430, y: 1565 },
};

const ROAD_EDGE_PAIRS: Array<[RoadNodeId, RoadNodeId]> = [
  // Upper Terrace
  ['keep_steps', 'upper_plaza'],
  ['upper_plaza', 'terrace_w_mid'],
  ['terrace_w_mid', 'warCollege_e'],
  ['warCollege_e', 'warCollege_plaza'],
  ['upper_plaza', 'terrace_e_mid'],
  ['terrace_e_mid', 'crownward_w'],
  ['crownward_w', 'crownward_plaza'],
  // Central S-curve boulevard & Mid-Village
  ['upper_plaza', 'center_upper'],
  ['center_upper', 'mid_plaza'],
  ['warCollege_plaza', 'west_mid_upper'],
  ['west_mid_upper', 'treasury_w'],
  ['treasury_w', 'treasury_plaza'],
  ['mid_plaza', 'mid_west_link'],
  ['mid_west_link', 'treasury_e'],
  ['treasury_e', 'treasury_plaza'],
  ['crownward_plaza', 'east_mid_upper'],
  ['east_mid_upper', 'forge_e'],
  ['forge_e', 'forge_plaza'],
  ['mid_plaza', 'mid_east_link'],
  ['mid_east_link', 'forge_w'],
  ['forge_w', 'forge_plaza'],
  // Lower-Mid Village
  ['mid_plaza', 'center_meadow_w'],
  ['center_meadow_w', 'lower_plaza'],
  ['treasury_plaza', 'west_mid_lower'],
  ['west_mid_lower', 'masons_w'],
  ['masons_w', 'masons_plaza'],
  ['masons_plaza', 'masons_e'],
  ['masons_e', 'lower_plaza'],
  ['forge_plaza', 'east_mid_lower'],
  ['east_mid_lower', 'spire_e'],
  ['spire_e', 'spire_plaza'],
  ['spire_plaza', 'spire_w'],
  ['spire_w', 'lower_plaza'],
  // South Village & Meadows
  ['masons_plaza', 'sylvan_nw'],
  ['sylvan_nw', 'sylvan_w'],
  ['sylvan_w', 'sylvan_plaza'],
  ['lower_plaza', 'solar_n'],
  ['solar_n', 'solar_w'],
  ['solar_w', 'solar_plaza'],
  ['sylvan_plaza', 'sylvan_e'],
  ['sylvan_e', 'solar_w'],
  ['spire_plaza', 'orcs_n'],
  ['orcs_n', 'orcs_w'],
  ['orcs_w', 'orcs_plaza'],
  ['solar_plaza', 'solar_e'],
  ['solar_e', 'orcs_w'],
  ['sylvan_plaza', 'pyre_nw'],
  ['pyre_nw', 'pyre_plaza'],
  ['solar_plaza', 'pyre_ne'],
  ['pyre_ne', 'pyre_plaza'],
  ['pyre_plaza', 'south_gate_plaza'],
  ['orcs_plaza', 'south_arc_e'],
  ['south_arc_e', 'south_gate_plaza'],
  // 12 Doorways & South Gate (strictly leaf nodes)
  ['door_keep', 'keep_steps'],
  ['door_warCollege', 'warCollege_plaza'],
  ['door_crownward', 'crownward_plaza'],
  ['door_treasury', 'treasury_plaza'],
  ['door_forge', 'forge_plaza'],
  ['door_masons', 'masons_plaza'],
  ['door_spire', 'spire_plaza'],
  ['door_sylvan', 'sylvan_plaza'],
  ['door_solar', 'solar_plaza'],
  ['door_orcs', 'orcs_plaza'],
  ['door_pyre', 'pyre_plaza'],
  ['south_gate', 'south_gate_plaza'],
];

const ROAD_ADJ: Record<RoadNodeId, Array<{ id: RoadNodeId; dist: number }>> = (() => {
  const adj = {} as Record<RoadNodeId, Array<{ id: RoadNodeId; dist: number }>>;
  for (const key of Object.keys(ROAD_NODES) as RoadNodeId[]) {
    adj[key] = [];
  }
  for (const [a, b] of ROAD_EDGE_PAIRS) {
    const pa = ROAD_NODES[a];
    const pb = ROAD_NODES[b];
    const dist = Math.hypot(pb.x - pa.x, pb.y - pa.y);
    adj[a].push({ id: b, dist });
    adj[b].push({ id: a, dist });
  }
  return adj;
})();

const DOOR_FACTION_MAP: Partial<Record<RoadNodeId, FactionId>> = {
  door_crownward: 'crownward',
  door_orcs: 'orcs',
  door_sylvan: 'sylvan',
  door_solar: 'solar',
  door_pyre: 'pyre',
};

const DOOR_BUILDING_MAP: Partial<Record<RoadNodeId, CastleBuildingId>> = {
  door_keep: 'keep',
  door_warCollege: 'warCollege',
  door_treasury: 'treasury',
  door_forge: 'forge',
  door_masons: 'masons',
  door_spire: 'spire',
};

const ALL_DESTINATION_NODES: RoadNodeId[] = [
  'door_keep',
  'door_warCollege',
  'door_crownward',
  'door_treasury',
  'door_forge',
  'door_masons',
  'door_spire',
  'door_sylvan',
  'door_solar',
  'door_orcs',
  'door_pyre',
  'south_gate',
];

const CRITTER_WALK_ANIM = {
  ...DEFAULT_VILLAGER_WALK_ANIM,
  pixelsPerCycle: 36,
  bouncePx: 3.4,
  swayRad: 0.07,
  squashAmp: 0.09,
};

interface MeadowPocket {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

const MEADOW_POCKETS: MeadowPocket[] = [
  { x: 545, y: 585, rx: 64, ry: 34 },
  { x: 110, y: 610, rx: 40, ry: 44 },
  { x: 305, y: 890, rx: 46, ry: 36 },
  { x: 525, y: 865, rx: 50, ry: 38 },
  { x: 105, y: 1410, rx: 48, ry: 42 },
  { x: 595, y: 1435, rx: 64, ry: 42 },
];

function findRoadPath(fromId: RoadNodeId, toId: RoadNodeId): RoadNodeId[] {
  if (fromId === toId) return [fromId];
  const dist = new Map<RoadNodeId, number>();
  const prev = new Map<RoadNodeId, RoadNodeId>();
  const visited = new Set<RoadNodeId>();
  const queue: RoadNodeId[] = [fromId];
  dist.set(fromId, 0);

  while (queue.length > 0) {
    let bestIdx = 0;
    let bestD = dist.get(queue[0]) ?? Infinity;
    for (let i = 1; i < queue.length; i++) {
      const d = dist.get(queue[i]) ?? Infinity;
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    const u = queue.splice(bestIdx, 1)[0];
    if (visited.has(u)) continue;
    visited.add(u);
    if (u === toId) break;

    for (const edge of ROAD_ADJ[u]) {
      if (visited.has(edge.id)) continue;
      const alt = bestD + edge.dist;
      if (alt < (dist.get(edge.id) ?? Infinity)) {
        dist.set(edge.id, alt);
        prev.set(edge.id, u);
        queue.push(edge.id);
      }
    }
  }

  const path: RoadNodeId[] = [];
  let cur: RoadNodeId | undefined = toId;
  while (cur !== undefined) {
    path.push(cur);
    if (cur === fromId) break;
    cur = prev.get(cur);
  }
  path.reverse();
  if (path[0] !== fromId) return [fromId, toId];
  return path;
}

function computeRouteLength(route: Point2D[]): number {
  let total = 0;
  for (let i = 0; i < route.length - 1; i++) {
    total += Math.hypot(route[i + 1].x - route[i].x, route[i + 1].y - route[i].y);
  }
  return total;
}

function sampleOpenPathByDistance(
  route: Point2D[],
  distanceTravelled: number
): { x: number; y: number; dirX: number; dirY: number } {
  const n = route.length;
  if (n === 0) return { x: 0, y: 0, dirX: 1, dirY: 0 };
  if (n === 1) return { x: route[0].x, y: route[0].y, dirX: 1, dirY: 0 };

  let rem = Math.max(0, distanceTravelled);
  for (let i = 0; i < n - 1; i++) {
    const a = route[i];
    const b = route[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (rem <= len || i === n - 2) {
      const clampedRem = Math.min(len, rem);
      const t = len > 0.001 ? clampedRem / len : 0;
      const inv = len > 0.001 ? 1 / len : 1;
      return {
        x: a.x + dx * t,
        y: a.y + dy * t,
        dirX: dx * inv,
        dirY: dy * inv,
      };
    }
    rem -= len;
  }

  const last = route[n - 1];
  const prev = route[n - 2];
  const dx = last.x - prev.x;
  const dy = last.y - prev.y;
  const len = Math.hypot(dx, dy);
  const inv = len > 0.001 ? 1 / len : 1;
  return { x: last.x, y: last.y, dirX: dx * inv, dirY: dy * inv };
}

function canAfford(res: Resources, cost: Resources): boolean {
  return (
    res.coins >= cost.coins &&
    res.wood >= cost.wood &&
    res.stone >= cost.stone &&
    res.gems >= cost.gems
  );
}

export type VillagerState = 'walking' | 'entering' | 'inside' | 'exiting';

export interface VillagerStateSnapshot {
  spriteKey: 'npc_villager_a_walk' | 'npc_villager_b_walk';
  state: VillagerState;
  currentNodeId: RoadNodeId;
  targetNodeId: RoadNodeId;
  routeNodeIds: RoadNodeId[];
  x: number;
  y: number;
  alpha: number;
  scale: number;
  yOffset: number;
}

export type CritterSpecies = 'sheep' | 'chicken';
export type CritterState = 'grazing' | 'wandering' | 'returning';

export interface CritterStateSnapshot {
  species: CritterSpecies;
  spriteKey: 'npc_sheep_walk' | 'npc_chicken_walk';
  state: CritterState;
  x: number;
  y: number;
  isHeld: boolean;
  hopTimer: number;
}

interface KingdomNpc {
  spriteKey: 'npc_villager_a_walk' | 'npc_villager_b_walk';
  state: VillagerState;
  currentNodeId: RoadNodeId;
  targetNodeId: RoadNodeId;
  routeNodeIds: RoadNodeId[];
  route: Point2D[];
  routeDist: number;
  routeTotalLen: number;
  x: number;
  y: number;
  facingLeft: boolean;
  speedPx: number;
  stateTimer: number;
  alpha: number;
  scale: number;
  yOffset: number;
  anim: WalkAnimState;
  isHeld: boolean;
  liftY: number;
  hopTimer: number;
  landingTimer: number;
  landingStartLift: number;
}

interface MeadowCritter {
  species: CritterSpecies;
  spriteKey: 'npc_sheep_walk' | 'npc_chicken_walk';
  drawSize: number;
  pocket: MeadowPocket;
  state: CritterState;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facingLeft: boolean;
  speedPx: number;
  stateTimer: number;
  anim: WalkAnimState;
  isHeld: boolean;
  liftY: number;
  hopTimer: number;
  landingTimer: number;
  landingStartLift: number;
}

interface ComicBubble {
  x: number;
  y: number;
  symbol: '!' | '♪' | '♥';
  color: string;
  life: number;
  maxLife: number;
}

interface DustPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
}

type HeldNpcTarget =
  | { kind: 'villager'; npc: KingdomNpc }
  | { kind: 'sheep' | 'chicken'; critter: MeadowCritter };

interface UpgradeSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export class CastleDioramaEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private save: SaveDataV1;
  private callbacks: CastleSceneCallbacks;
  private selectedBuilding: CastleBuildingId | null = null;
  private hoveredBuilding: CastleBuildingId | null = null;
  private hoveredMonument: FactionId | null = null;
  private glowMaskCache = new Map<string, HTMLCanvasElement>();
  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private paused = false;

  private readonly worldW = 840;
  private readonly worldH = 1620;

  private camX = 420;
  private camY = 810;
  private zoom = 1;
  private panOffsetX = 0;
  private panOffsetY = 0;

  private activePointerId: number | null = null;
  private isDragging = false;
  private dragMoved = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private panStartX = 0;
  private panStartY = 0;

  private npcs: KingdomNpc[] = [];
  private critters: MeadowCritter[] = [];
  private bubbles: ComicBubble[] = [];
  private dustPuffs: DustPuff[] = [];
  private sparks: UpgradeSpark[] = [];

  private heldNpc: HeldNpcTarget | null = null;
  private heldNpcDragging = false;
  private heldOffsetX = 0;
  private heldOffsetY = 0;
  private hoveredNpc = false;

  constructor(
    canvas: HTMLCanvasElement,
    initialSave: SaveDataV1,
    callbacks: CastleSceneCallbacks
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not initialize 2D context');
    this.ctx = context;
    this.save = initialSave;
    this.callbacks = callbacks;

    this.initVillagers();
    this.initCritters();
    this.bindEvents();
    this.handleResize();
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private getUnlockedDestinations(): RoadNodeId[] {
    return ALL_DESTINATION_NODES.filter((id) => {
      const bid = DOOR_BUILDING_MAP[id];
      if (bid && !isBuildingUnlocked(bid, this.save)) return false;
      const fid = DOOR_FACTION_MAP[id];
      if (fid && !this.save.unlockedFactions.includes(fid)) return false;
      return true;
    });
  }

  private getUnlockedRoadNodes(): RoadNodeId[] {
    const unlockedDoors = new Set(this.getUnlockedDestinations());
    return (Object.keys(ROAD_NODES) as RoadNodeId[]).filter((id) => {
      if (id.startsWith('door_') || id === 'south_gate') {
        return unlockedDoors.has(id);
      }
      return true;
    });
  }

  private findNearestUnlockedRoadNode(wx: number, wy: number): RoadNodeId {
    const candidates = this.getUnlockedRoadNodes();
    let bestId: RoadNodeId = 'upper_plaza';
    let bestDist = Infinity;
    for (const id of candidates) {
      const p = ROAD_NODES[id];
      const d = Math.hypot(wx - p.x, wy - p.y);
      if (d < bestDist) {
        bestDist = d;
        bestId = id;
      }
    }
    return bestId;
  }

  private pickNextUnlockedDestination(excludeId: RoadNodeId): RoadNodeId {
    const candidates = this.getUnlockedDestinations().filter((id) => id !== excludeId);
    if (candidates.length === 0) return excludeId;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  private initVillagers(): void {
    const unlockedList = this.getUnlockedDestinations();
    const unlockedSet = new Set(unlockedList);
    const fallbackNode: RoadNodeId = unlockedList[0] ?? 'door_keep';

    const specs: Array<{
      spriteKey: 'npc_villager_a_walk' | 'npc_villager_b_walk';
      speedPx: number;
      phase: number;
      startNode: RoadNodeId;
      progressFrac: number;
    }> = [
      { spriteKey: 'npc_villager_a_walk', speedPx: 48, phase: 0.0, startNode: 'door_keep', progressFrac: 0.28 },
      { spriteKey: 'npc_villager_b_walk', speedPx: 45, phase: 0.35, startNode: 'door_crownward', progressFrac: 0.45 },
      { spriteKey: 'npc_villager_a_walk', speedPx: 46, phase: 0.65, startNode: 'south_gate', progressFrac: 0.22 },
      { spriteKey: 'npc_villager_b_walk', speedPx: 43, phase: 0.8, startNode: 'door_warCollege', progressFrac: 0.58 },
    ];

    this.npcs = specs.map((spec, idx) => {
      const startNode = unlockedSet.has(spec.startNode)
        ? spec.startNode
        : unlockedList[idx % Math.max(1, unlockedList.length)] ?? fallbackNode;
      const targetNodeId = this.pickNextUnlockedDestination(startNode);
      const routeNodeIds = findRoadPath(startNode, targetNodeId);
      const route = routeNodeIds.map((id) => ROAD_NODES[id]);
      const routeTotalLen = computeRouteLength(route);
      const routeDist = routeTotalLen * spec.progressFrac;
      const sample = sampleOpenPathByDistance(route, routeDist);

      return {
        spriteKey: spec.spriteKey,
        state: 'walking',
        currentNodeId: startNode,
        targetNodeId,
        routeNodeIds,
        route,
        routeDist,
        routeTotalLen,
        x: sample.x,
        y: sample.y,
        facingLeft: sample.dirX < 0,
        speedPx: spec.speedPx,
        stateTimer: 0,
        alpha: 1,
        scale: 1,
        yOffset: 0,
        anim: { phase: spec.phase, isMoving: true },
        isHeld: false,
        liftY: 0,
        hopTimer: 0,
        landingTimer: 0,
        landingStartLift: 0,
      };
    });
  }

  private pickPointInPocket(pocket: MeadowPocket): Point2D {
    const ang = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * 0.78;
    return {
      x: pocket.x + Math.cos(ang) * pocket.rx * r,
      y: pocket.y + Math.sin(ang) * pocket.ry * r,
    };
  }

  private findNearestMeadowPocket(wx: number, wy: number): MeadowPocket {
    let best = MEADOW_POCKETS[0];
    let bestDist = Infinity;
    for (const p of MEADOW_POCKETS) {
      const d = Math.hypot(wx - p.x, wy - p.y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  private initCritters(): void {
    const specs: Array<{
      species: CritterSpecies;
      pocketIdx: number;
      offsetX: number;
      offsetY: number;
      phase: number;
      facingLeft: boolean;
    }> = [
      { species: 'sheep', pocketIdx: 0, offsetX: -14, offsetY: -4, phase: 0.1, facingLeft: false },
      { species: 'sheep', pocketIdx: 3, offsetX: 12, offsetY: 6, phase: 0.45, facingLeft: true },
      { species: 'sheep', pocketIdx: 5, offsetX: -10, offsetY: 4, phase: 0.72, facingLeft: false },
      { species: 'chicken', pocketIdx: 1, offsetX: 6, offsetY: -6, phase: 0.25, facingLeft: true },
      { species: 'chicken', pocketIdx: 2, offsetX: -8, offsetY: 8, phase: 0.58, facingLeft: false },
      { species: 'chicken', pocketIdx: 4, offsetX: 10, offsetY: -4, phase: 0.88, facingLeft: true },
    ];

    this.critters = specs.map((spec, idx) => {
      const pocket = MEADOW_POCKETS[spec.pocketIdx] ?? MEADOW_POCKETS[0];
      const startX = pocket.x + spec.offsetX;
      const startY = pocket.y + spec.offsetY;
      const isSheep = spec.species === 'sheep';
      return {
        species: spec.species,
        spriteKey: isSheep ? 'npc_sheep_walk' : 'npc_chicken_walk',
        drawSize: isSheep ? 42 : 30,
        pocket,
        state: idx % 2 === 0 ? 'grazing' : 'wandering',
        x: startX,
        y: startY,
        targetX: startX + (spec.facingLeft ? -22 : 22),
        targetY: startY + (idx % 2 === 0 ? 8 : -8),
        facingLeft: spec.facingLeft,
        speedPx: isSheep ? 26 : 34,
        stateTimer: 1.2 + idx * 0.4,
        anim: { phase: spec.phase, isMoving: idx % 2 !== 0 },
        isHeld: false,
        liftY: 0,
        hopTimer: 0,
        landingTimer: 0,
        landingStartLift: 0,
      };
    });
  }

  public getCritterStates(): CritterStateSnapshot[] {
    return this.critters.map((c) => ({
      species: c.species,
      spriteKey: c.spriteKey,
      state: c.state,
      x: c.x,
      y: c.y,
      isHeld: c.isHeld,
      hopTimer: c.hopTimer,
    }));
  }

  public getVillagerStates(): VillagerStateSnapshot[] {
    return this.npcs.map((npc) => ({
      spriteKey: npc.spriteKey,
      state: npc.state,
      currentNodeId: npc.currentNodeId,
      targetNodeId: npc.targetNodeId,
      routeNodeIds: [...npc.routeNodeIds],
      x: npc.x,
      y: npc.y,
      alpha: npc.alpha,
      scale: npc.scale,
      yOffset: npc.yOffset,
    }));
  }

  public updateSave(nextSave: SaveDataV1): void {
    this.save = nextSave;
  }

  public setSelectedBuilding(id: CastleBuildingId | null): void {
    this.selectedBuilding = id;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public triggerUpgradeBurst(id: CastleBuildingId): void {
    const pos = CASTLE_BUILDINGS[id].courtyardPos;
    const colors = ['#ffd54f', '#fff3b0', '#5ee083', '#61c8ff'];
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 45 + Math.random() * 95;
      this.sparks.push({
        x: pos.x,
        y: pos.y - 10,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.65 - 45,
        life: 0.65,
        maxLife: 0.65,
        color: colors[i % colors.length],
        size: 4 + Math.random() * 3.5,
      });
    }
  }

  private resetInterruptedPointer(): void {
    if (this.heldNpc) {
      if (this.heldNpcDragging) {
        this.releaseHeldNpc(true);
      } else {
        const ent = this.heldNpc.kind === 'villager' ? this.heldNpc.npc : this.heldNpc.critter;
        ent.isHeld = false;
        this.heldNpc = null;
        this.heldNpcDragging = false;
      }
    }
    this.activePointerId = null;
    this.isDragging = false;
    this.dragMoved = false;
    this.canvas.style.cursor = 'default';
  }

  private onWindowBlur = (): void => {
    this.resetInterruptedPointer();
  };

  private onVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.hidden) {
      this.resetInterruptedPointer();
    }
  };

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.resetInterruptedPointer();
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('resize', this.handleResize);
      if (window.visualViewport && typeof window.visualViewport.removeEventListener === 'function') {
        window.visualViewport.removeEventListener('resize', this.handleResize);
      }
      window.removeEventListener('pointermove', this.onPointerMove);
      window.removeEventListener('pointerup', this.onPointerUp);
      window.removeEventListener('pointercancel', this.onPointerCancel);
      window.removeEventListener('blur', this.onWindowBlur);
    }
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (typeof this.canvas?.removeEventListener === 'function') {
      this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    }
  }

  private bindEvents(): void {
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', this.handleResize);
      if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
        window.visualViewport.addEventListener('resize', this.handleResize);
      }
      window.addEventListener('pointermove', this.onPointerMove);
      window.addEventListener('pointerup', this.onPointerUp);
      window.addEventListener('pointercancel', this.onPointerCancel);
      window.addEventListener('blur', this.onWindowBlur);
    }
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (typeof this.canvas?.addEventListener === 'function') {
      this.canvas.addEventListener('pointerdown', this.onPointerDown);
    }
  }

  private handleResize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    if (typeof this.ctx.setTransform === 'function') {
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
  };

  private getCssViewport(): { cssW: number; cssH: number; dpr: number } {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width || this.canvas.width || 1);
    const cssH = Math.max(1, rect.height || this.canvas.height || 1);
    const dpr = Math.max(1, this.canvas.width / cssW);
    return { cssW, cssH, dpr };
  }

  private isCompactViewport(): boolean {
    const { cssW, cssH } = this.getCssViewport();
    return cssW < 640 || cssH < 560;
  }

  private getMobileBuildingScale(): number {
    return this.isCompactViewport() ? 1.14 : 1.0;
  }

  private computeCamera(): void {
    const vw = this.canvas.width;
    const vh = this.canvas.height;
    const { cssW, cssH } = this.getCssViewport();

    if (cssW < 640) {
      this.zoom = Math.min(vw / 740, vh / 1060);
      const visH = vh / Math.max(0.001, this.zoom);
      const minCamY = visH * 0.5;
      const maxCamY = Math.max(minCamY, this.worldH - visH * 0.5);
      const maxPanY = Math.max(0, maxCamY - minCamY);
      this.panOffsetX = 0;
      this.panOffsetY = Math.max(0, Math.min(maxPanY, this.panOffsetY));
      this.camX = this.worldW / 2;
      this.camY = minCamY + this.panOffsetY;
      return;
    }

    if (cssH < 560) {
      this.zoom = Math.min(vw / 820, vh / 620);
      const visH = vh / Math.max(0.001, this.zoom);
      const minCamY = visH * 0.5;
      const maxCamY = Math.max(minCamY, this.worldH - visH * 0.5);
      const maxPanY = Math.max(0, maxCamY - minCamY);
      this.panOffsetX = 0;
      this.panOffsetY = Math.max(0, Math.min(maxPanY, this.panOffsetY));
      this.camX = this.worldW / 2;
      this.camY = minCamY + this.panOffsetY;
      return;
    }

    this.zoom = Math.min(vw / 840, vh / 1620);
    this.panOffsetX = 0;
    this.panOffsetY = 0;

    this.camX = this.worldW / 2;
    this.camY = this.worldH / 2;
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = this.canvas.width / Math.max(1, rect.width);
    const sx = (clientX - rect.left) * dpr;
    const sy = (clientY - rect.top) * dpr;
    const wx = (sx - this.canvas.width / 2) / this.zoom + this.camX;
    const wy = (sy - this.canvas.height / 2) / this.zoom + this.camY;
    return { x: wx, y: wy };
  }

  public getEffectiveCssZoom(): number {
    const { dpr } = this.getCssViewport();
    return Math.max(0.1, this.zoom / dpr);
  }

  public getBadgeCenter(id: CastleBuildingId): { bx: number; by: number } {
    const pos = CASTLE_BUILDINGS[id].courtyardPos;
    const isKeep = id === 'keep';
    return {
      bx: pos.x + (isKeep ? 58 : 48),
      by: pos.y - (isKeep ? 64 : 52),
    };
  }

  private hitTestBuilding(wx: number, wy: number): { id: CastleBuildingId; dist: number } | null {
    const cssZoom = this.getEffectiveCssZoom();
    const minCssRadius = 24 / cssZoom;
    const ids = Object.keys(CASTLE_BUILDINGS) as CastleBuildingId[];
    let bestId: CastleBuildingId | null = null;
    let bestDist = Infinity;

    for (const id of ids) {
      const def = CASTLE_BUILDINGS[id];
      const pos = def.courtyardPos;
      const isKeep = id === 'keep';
      const bodyR = Math.max(isKeep ? 104 : 90, minCssRadius);
      const dBody = Math.hypot(wx - pos.x, wy - pos.y);
      const distToBody = dBody <= bodyR ? dBody : Infinity;

      const lv = this.save.castleLevels[id];
      const unlocked = isBuildingUnlocked(id, this.save);
      const nextCost = unlocked && lv < def.maxLevel ? def.upgradeCosts[lv - 1] : null;
      const affordable = unlocked && nextCost ? canAfford(this.save.resources, nextCost) : false;
      let distToBadge = Infinity;
      if (affordable) {
        const { bx, by } = this.getBadgeCenter(id);
        const badgeR = Math.max(46, minCssRadius);
        const dBadge = Math.hypot(wx - bx, wy - by);
        if (dBadge <= badgeR) {
          distToBadge = dBadge;
        }
      }

      const bFont = Math.max(13, Math.min(20, Math.round(11 / cssZoom)));
      const bPillH = Math.max(24, Math.round(bFont * 1.72));
      const pillY = this.getBuildingPillY(id, lv);
      const pillCx = pos.x;
      const pillCy = pillY + bPillH / 2;
      const pillHalfW = Math.max(140, Math.round(bFont * 11), 46 / cssZoom) / 2;
      const pillHalfH = Math.max(bPillH, 46 / cssZoom) / 2;
      let distToPill = Infinity;
      if (
        Math.abs(wx - pillCx) <= pillHalfW &&
        Math.abs(wy - pillCy) <= pillHalfH
      ) {
        distToPill = Math.hypot(wx - pillCx, wy - pillCy);
      }

      const dist = Math.min(distToBody, distToBadge, distToPill);
      if (dist < bestDist) {
        bestDist = dist;
        bestId = id;
      }
    }
    return bestId !== null ? { id: bestId, dist: bestDist } : null;
  }

  private hitTestFactionMonument(wx: number, wy: number): { id: FactionId; dist: number } | null {
    const cssZoom = this.getEffectiveCssZoom();
    const minCssRadius = 24 / cssZoom;
    const unlockedMonR = Math.max(72, minCssRadius);
    const lockedPadR = Math.max(60, minCssRadius);
    const mFont = Math.max(12, Math.min(18, Math.round(10 / cssZoom)));
    const mPillH = Math.max(22, Math.round(mFont * 1.75));
    const iconSize = Math.max(14, Math.round(mFont * 1.15));
    const pillHalfH = Math.max(mPillH, 44 / cssZoom) / 2;

    let bestId: FactionId | null = null;
    let bestDist = Infinity;
    for (const fid of ALL_FACTION_IDS) {
      const m = FACTION_MONUMENTS[fid];
      if (!m) continue;
      const isUnlocked = this.save.unlockedFactions.includes(fid);
      const hitR = isUnlocked ? unlockedMonR : lockedPadR;
      const dBody = Math.hypot(wx - m.x, wy - m.y);
      const distToBody = dBody <= hitR ? dBody : Infinity;

      let distToPill = Infinity;
      if (isUnlocked) {
        const masteryLv = this.save.factionMasteryLevels?.[fid] ?? 1;
        const label = masteryLv > 1 ? `${m.label} Lv.${masteryLv}` : m.label;
        let measuredPillW = Math.max(128, Math.round(mFont * 10.5));
        if (typeof this.ctx?.measureText === 'function') {
          this.ctx.font = `bold ${mFont}px system-ui, sans-serif`;
          const textW = this.ctx.measureText(label).width;
          const iconImg = spriteRegistry.get(m.iconKey);
          const hasIcon = Boolean(iconImg && iconImg.width > 0);
          const contentW = (hasIcon ? iconSize + 5 : 0) + textW;
          measuredPillW = Math.max(measuredPillW, contentW + Math.round(mFont * 1.3));
        }
        const pillHalfW = Math.max(measuredPillW, 44 / cssZoom) / 2;
        const pillCy = this.getMonumentPillY(fid) + mPillH / 2;
        if (
          Math.abs(wx - m.x) <= pillHalfW &&
          Math.abs(wy - pillCy) <= pillHalfH
        ) {
          distToPill = Math.hypot(wx - m.x, wy - pillCy);
        }
      }

      const dist = Math.min(distToBody, distToPill);
      if (dist < bestDist) {
        bestDist = dist;
        bestId = fid;
      }
    }
    return bestId !== null ? { id: bestId, dist: bestDist } : null;
  }

  private hitTestInteractiveNpc(wx: number, wy: number): HeldNpcTarget | null {
    const hitR = 28;
    let bestTarget: HeldNpcTarget | null = null;
    let bestDist = Infinity;

    for (const c of this.critters) {
      const cy = c.y - c.liftY * 0.5;
      const d = Math.hypot(wx - c.x, wy - cy);
      if (d <= hitR && d < bestDist) {
        bestDist = d;
        bestTarget = { kind: c.species, critter: c };
      }
    }

    for (const npc of this.npcs) {
      if (npc.state === 'inside' || npc.alpha < 0.25) continue;
      const ny = npc.y + npc.yOffset - npc.liftY * 0.5;
      const d = Math.hypot(wx - npc.x, wy - ny);
      if (d <= hitR && d < bestDist) {
        bestDist = d;
        bestTarget = { kind: 'villager', npc };
      }
    }

    return bestTarget;
  }

  private spawnComicBubble(x: number, y: number, kind: 'sheep' | 'chicken' | 'villager'): void {
    const symbols: Array<'!' | '♪' | '♥'> = ['!', '♪', '♥'];
    const symbol = symbols[Math.floor(Math.random() * symbols.length)];
    const color =
      symbol === '♥' ? '#e54858' : symbol === '♪' ? '#2c7be5' : kind === 'villager' ? '#e67e22' : '#d97706';
    this.bubbles.push({
      x,
      y,
      symbol,
      color,
      life: 0.85,
      maxLife: 0.85,
    });
  }

  private spawnDustPuff(x: number, y: number): void {
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 24 + Math.random() * 34;
      this.dustPuffs.push({
        x: x + Math.cos(ang) * 4,
        y: y + Math.sin(ang) * 2,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.45 - 12,
        radius: 5 + Math.random() * 4,
        life: 0.36,
        maxLife: 0.36,
      });
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.isPrimary === false) return;
    const pid = e.pointerId ?? 0;
    if (this.activePointerId !== null) {
      if (this.activePointerId === pid) return;
      this.resetInterruptedPointer();
    }
    this.activePointerId = pid;
    if (e.pointerType === 'touch') {
      this.hoveredBuilding = null;
      this.hoveredMonument = null;
      this.hoveredNpc = false;
    }
    this.isDragging = true;
    this.dragMoved = false;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.panStartX = this.panOffsetX;
    this.panStartY = this.panOffsetY;

    const world = this.screenToWorld(e.clientX, e.clientY);
    const bHit = this.hitTestBuilding(world.x, world.y);
    const mHit = this.hitTestFactionMonument(world.x, world.y);
    if (!bHit && !mHit) {
      const npcHit = this.hitTestInteractiveNpc(world.x, world.y);
      if (npcHit) {
        const entity = npcHit.kind === 'villager' ? npcHit.npc : npcHit.critter;
        this.heldNpc = npcHit;
        this.heldNpcDragging = false;
        this.heldOffsetX = entity.x - world.x;
        this.heldOffsetY = entity.y - world.y;
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch' && !this.heldNpcDragging) {
      const world = this.screenToWorld(e.clientX, e.clientY);
      const bHit = this.hitTestBuilding(world.x, world.y);
      const mHit = this.hitTestFactionMonument(world.x, world.y);
      if (bHit && (!mHit || bHit.dist <= mHit.dist)) {
        this.hoveredBuilding = bHit.id;
        this.hoveredMonument = null;
        this.hoveredNpc = false;
      } else if (mHit) {
        this.hoveredBuilding = null;
        this.hoveredMonument = mHit.id;
        this.hoveredNpc = false;
      } else {
        this.hoveredBuilding = null;
        this.hoveredMonument = null;
        this.hoveredNpc = this.hitTestInteractiveNpc(world.x, world.y) !== null;
      }
      this.canvas.style.cursor =
        this.hoveredBuilding || this.hoveredMonument
          ? 'pointer'
          : this.hoveredNpc
          ? 'grab'
          : 'default';
    }

    if (!this.isDragging || (e.pointerId ?? 0) !== this.activePointerId) return;
    const dx = e.clientX - this.dragStartX;
    const dy = e.clientY - this.dragStartY;
    const dragDist = Math.hypot(dx, dy);

    if (this.heldNpc) {
      const entity = this.heldNpc.kind === 'villager' ? this.heldNpc.npc : this.heldNpc.critter;
      if (!this.heldNpcDragging && dragDist > 14) {
        this.heldNpcDragging = true;
        this.dragMoved = true;
        entity.isHeld = true;
        entity.liftY = 26;
        entity.landingTimer = 0;
        entity.hopTimer = 0;
        entity.anim.isMoving = true;
        if (this.heldNpc.kind === 'villager') {
          this.heldNpc.npc.state = 'walking';
          this.heldNpc.npc.alpha = 1;
          this.heldNpc.npc.scale = 1;
          this.heldNpc.npc.yOffset = 0;
        }
        this.canvas.style.cursor = 'grabbing';
        soundEngine.playCritterPoke(
          this.heldNpc.kind === 'villager' && this.heldNpc.npc.spriteKey === 'npc_villager_b_walk'
            ? 'villager_female'
            : this.heldNpc.kind
        );
      }
      if (this.heldNpcDragging) {
        const world = this.screenToWorld(e.clientX, e.clientY);
        const prevX = entity.x;
        entity.x = Math.max(40, Math.min(this.worldW - 40, world.x + this.heldOffsetX));
        entity.y = Math.max(120, Math.min(this.worldH - 40, world.y + this.heldOffsetY));
        if (Math.abs(entity.x - prevX) > 1.5) {
          entity.facingLeft = entity.x < prevX;
        }
      }
      return;
    }

    if (dragDist > 20) {
      this.dragMoved = true;
      const { dpr } = this.getCssViewport();
      if (this.isCompactViewport()) {
        const visH = this.canvas.height / Math.max(0.001, this.zoom);
        const minCamY = visH * 0.5;
        const maxCamY = Math.max(minCamY, this.worldH - visH * 0.5);
        const maxPanY = Math.max(0, maxCamY - minCamY);
        this.panOffsetX = 0;
        this.panOffsetY = Math.max(
          0,
          Math.min(maxPanY, this.panStartY - (dy * dpr) / this.zoom)
        );
      } else {
        this.panOffsetX = this.panStartX - (dx * dpr) / this.zoom;
        this.panOffsetY = this.panStartY - (dy * dpr) / this.zoom;
      }
    }
  };

  private releaseHeldNpc(wasDragged: boolean): void {
    const held = this.heldNpc;
    this.heldNpc = null;
    this.heldNpcDragging = false;
    if (!held) return;

    const entity = held.kind === 'villager' ? held.npc : held.critter;
    entity.isHeld = false;

    if (!wasDragged) {
      entity.hopTimer = 0.42;
      this.spawnComicBubble(entity.x, entity.y - 34, held.kind);
      soundEngine.playCritterPoke(
        held.kind === 'villager' && held.npc.spriteKey === 'npc_villager_b_walk'
          ? 'villager_female'
          : held.kind
      );
      return;
    }

    entity.landingStartLift = Math.max(18, entity.liftY);
    entity.landingTimer = 0.36;
    entity.liftY = 0;
    this.spawnDustPuff(entity.x, entity.y + 8);
    this.canvas.style.cursor = 'default';

    if (held.kind === 'villager') {
      const npc = held.npc;
      const unlockedDoors = this.getUnlockedDestinations().filter((id) => id.startsWith('door_'));
      let bestDoor: RoadNodeId | null = null;
      let bestDoorDist = 55;
      for (const doorId of unlockedDoors) {
        const dp = ROAD_NODES[doorId];
        const d = Math.hypot(npc.x - dp.x, npc.y - dp.y);
        if (d <= bestDoorDist) {
          bestDoorDist = d;
          bestDoor = doorId;
        }
      }

      if (bestDoor) {
        npc.currentNodeId = bestDoor;
        npc.targetNodeId = bestDoor;
        npc.routeNodeIds = [bestDoor];
        npc.route = [ROAD_NODES[bestDoor]];
        npc.routeDist = 0;
        npc.routeTotalLen = 0;
        npc.state = 'entering';
        npc.stateTimer = 0.35;
        npc.anim.isMoving = false;
        npc.facingLeft = ROAD_NODES[bestDoor].x < npc.x;
        return;
      }

      const nearestNode = this.findNearestUnlockedRoadNode(npc.x, npc.y);
      const nextDest = this.pickNextUnlockedDestination(nearestNode);
      const pathIds = findRoadPath(nearestNode, nextDest);
      npc.currentNodeId = nearestNode;
      npc.targetNodeId = nextDest;
      npc.routeNodeIds = pathIds;
      npc.route = [{ x: npc.x, y: npc.y }, ...pathIds.map((id) => ROAD_NODES[id])];
      npc.routeDist = 0;
      npc.routeTotalLen = computeRouteLength(npc.route);
      npc.state = 'walking';
      npc.alpha = 1;
      npc.scale = 1;
      npc.yOffset = 0;
      npc.anim.isMoving = true;
    } else {
      const critter = held.critter;
      const nearestPocket = this.findNearestMeadowPocket(critter.x, critter.y);
      critter.pocket = nearestPocket;
      const dest = this.pickPointInPocket(nearestPocket);
      critter.targetX = dest.x;
      critter.targetY = dest.y;
      critter.state = 'returning';
      critter.anim.isMoving = true;
      critter.facingLeft = dest.x < critter.x;
    }
  }

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isDragging || (e.pointerId ?? 0) !== this.activePointerId) return;
    this.isDragging = false;
    this.activePointerId = null;

    if (this.heldNpc) {
      const wasDragged = this.heldNpcDragging;
      this.releaseHeldNpc(wasDragged);
      return;
    }

    if (!this.dragMoved) {
      const world = this.screenToWorld(e.clientX, e.clientY);
      const bHit = this.hitTestBuilding(world.x, world.y);
      const mHit = this.hitTestFactionMonument(world.x, world.y);
      if (bHit && (!mHit || bHit.dist <= mHit.dist)) {
        this.selectedBuilding = bHit.id;
        this.callbacks.onSelectBuilding(bHit.id);
      } else if (mHit) {
        this.callbacks.onSelectFactionMonument?.(mHit.id);
      } else {
        this.selectedBuilding = null;
        this.callbacks.onSelectBuilding(null);
      }
    }
  };

  private onPointerCancel = (e: PointerEvent): void => {
    if ((e.pointerId ?? 0) === this.activePointerId) {
      this.resetInterruptedPointer();
    }
  };

  public step(dt: number): void {
    if (dt <= 0) return;
    this.elapsed += dt;

    for (const npc of this.npcs) {
      if (npc.hopTimer > 0) npc.hopTimer = Math.max(0, npc.hopTimer - dt);
      if (npc.landingTimer > 0) npc.landingTimer = Math.max(0, npc.landingTimer - dt);

      if (npc.isHeld) {
        advanceWalkState(npc.anim, 110 * dt, DEFAULT_VILLAGER_WALK_ANIM);
        continue;
      }

      if (npc.state === 'walking') {
        const distMoved = npc.speedPx * dt;
        npc.routeDist += distMoved;
        advanceWalkState(npc.anim, distMoved, DEFAULT_VILLAGER_WALK_ANIM);
        npc.alpha = 1;
        npc.scale = 1;
        npc.yOffset = 0;

        if (npc.routeDist >= npc.routeTotalLen) {
          npc.routeDist = npc.routeTotalLen;
          const endPos = sampleOpenPathByDistance(npc.route, npc.routeTotalLen);
          npc.x = endPos.x;
          npc.y = endPos.y;
          npc.currentNodeId = npc.targetNodeId;
          npc.state = 'entering';
          npc.stateTimer = 0.35;
          npc.anim.isMoving = false;
        } else {
          const pos = sampleOpenPathByDistance(npc.route, npc.routeDist);
          npc.x = pos.x;
          npc.y = pos.y;
          if (Math.abs(pos.dirX) > 0.05) {
            npc.facingLeft = pos.dirX < 0;
          }
        }
      } else if (npc.state === 'entering') {
        const doorPt = ROAD_NODES[npc.currentNodeId];
        if (doorPt) {
          const lerp = Math.min(1, dt * 12);
          npc.x += (doorPt.x - npc.x) * lerp;
          npc.y += (doorPt.y - npc.y) * lerp;
        }
        npc.stateTimer -= dt;
        const p = Math.min(1, Math.max(0, 1 - npc.stateTimer / 0.35));
        npc.alpha = 1 - p;
        npc.scale = 1 - 0.16 * p;
        npc.yOffset = -6 * p;
        if (npc.stateTimer <= 0) {
          npc.state = 'inside';
          npc.stateTimer = 2.5 + Math.random() * 3.5;
          npc.alpha = 0;
          npc.scale = 0.84;
          npc.yOffset = -6;
        }
      } else if (npc.state === 'inside') {
        npc.stateTimer -= dt;
        npc.alpha = 0;
        if (npc.stateTimer <= 0) {
          const nextId = this.pickNextUnlockedDestination(npc.currentNodeId);
          const routeNodeIds = findRoadPath(npc.currentNodeId, nextId);
          const route = routeNodeIds.map((id) => ROAD_NODES[id]);
          npc.routeNodeIds = routeNodeIds;
          npc.route = route;
          npc.routeTotalLen = computeRouteLength(route);
          npc.targetNodeId = nextId;
          npc.routeDist = 0;
          const startPos = sampleOpenPathByDistance(route, 0);
          npc.x = startPos.x;
          npc.y = startPos.y;
          if (Math.abs(startPos.dirX) > 0.05) {
            npc.facingLeft = startPos.dirX < 0;
          }
          npc.state = 'exiting';
          npc.stateTimer = 0.35;
          npc.alpha = 0;
          npc.scale = 0.84;
          npc.yOffset = -6;
        }
      } else if (npc.state === 'exiting') {
        npc.stateTimer -= dt;
        const p = Math.min(1, Math.max(0, 1 - npc.stateTimer / 0.35));
        npc.alpha = p;
        npc.scale = 0.84 + 0.16 * p;
        npc.yOffset = -6 * (1 - p);
        if (npc.stateTimer <= 0) {
          npc.state = 'walking';
          npc.alpha = 1;
          npc.scale = 1;
          npc.yOffset = 0;
          npc.anim.isMoving = true;
        }
      }
    }

    for (const c of this.critters) {
      if (c.hopTimer > 0) c.hopTimer = Math.max(0, c.hopTimer - dt);
      if (c.landingTimer > 0) c.landingTimer = Math.max(0, c.landingTimer - dt);

      if (c.isHeld) {
        advanceWalkState(c.anim, 95 * dt, CRITTER_WALK_ANIM);
        continue;
      }

      if (c.state === 'grazing') {
        c.anim.isMoving = false;
        c.stateTimer -= dt;
        if (c.stateTimer <= 0) {
          const dest = this.pickPointInPocket(c.pocket);
          c.targetX = dest.x;
          c.targetY = dest.y;
          c.state = 'wandering';
          c.anim.isMoving = true;
          if (Math.abs(dest.x - c.x) > 1.5) {
            c.facingLeft = dest.x < c.x;
          }
        }
      } else {
        const speed = c.state === 'returning' ? 68 : c.speedPx;
        const dx = c.targetX - c.x;
        const dy = c.targetY - c.y;
        const dist = Math.hypot(dx, dy);
        const stepDist = speed * dt;
        if (dist <= Math.max(2, stepDist)) {
          c.x = c.targetX;
          c.y = c.targetY;
          c.state = 'grazing';
          c.stateTimer = 1.4 + Math.random() * 2.2;
          c.anim.isMoving = false;
        } else {
          const inv = 1 / dist;
          c.x += dx * inv * stepDist;
          c.y += dy * inv * stepDist;
          if (Math.abs(dx * inv) > 0.05) {
            c.facingLeft = dx < 0;
          }
          advanceWalkState(c.anim, stepDist, CRITTER_WALK_ANIM);
        }
      }
    }

    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.life -= dt;
      b.y -= 26 * dt;
      if (b.life <= 0) this.bubbles.splice(i, 1);
    }

    for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
      const dp = this.dustPuffs[i];
      dp.life -= dt;
      dp.x += dp.vx * dt;
      dp.y += dp.vy * dt;
      dp.vx *= 0.92;
      dp.vy *= 0.92;
      if (dp.life <= 0) this.dustPuffs.splice(i, 1);
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 60 * dt;
      if (sp.life <= 0) this.sparks.splice(i, 1);
    }
  }

  private loop = (now: number): void => {
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0, rawDt));

    if (!this.paused) {
      this.step(dt);
    }

    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private render(): void {
    const ctx = this.ctx;
    this.handleResize();
    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.computeCamera();

    // Lush sunlit meadow fallback fill while backdrop loads
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#4e833f');
    grad.addColorStop(1, '#3b6830');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.camX, -this.camY);

    this.drawPaintedBackdrop(ctx);
    this.drawDustPuffs(ctx);
    this.drawDepthSortedWorld(ctx);
    this.drawLabelsOverlay(ctx);
    this.drawActorsOverlay(ctx);
    this.drawComicBubbles(ctx);
    this.drawUpgradeSparks(ctx);

    ctx.restore();
  }

  private drawPaintedBackdrop(ctx: CanvasRenderingContext2D): void {
    const bgImg = spriteRegistry.get('bg_citadel_hub');
    if (!bgImg || bgImg.width <= 0 || bgImg.height <= 0) return;

    const aspect = bgImg.width / Math.max(1, bgImg.height);
    const drawW = this.worldH * aspect;
    const drawX = (this.worldW - drawW) * 0.5;
    const visH = this.canvas.height / Math.max(0.001, this.zoom);
    const visTop = this.camY - visH * 0.5;
    const visBottom = this.camY + visH * 0.5;

    // Seamless mirrored meadow continuation above y=0 or below worldH (1620) on tall viewports
    if (visTop < 0) {
      const stripH = Math.ceil(-visTop) + 4;
      const srcStrip = Math.min(120, bgImg.height);
      ctx.save();
      ctx.scale(1, -1);
      ctx.drawImage(bgImg, 0, 0, bgImg.width, srcStrip, drawX, 0, drawW, stripH);
      ctx.restore();
      ctx.fillStyle = 'rgba(54, 96, 42, 0.22)';
      ctx.fillRect(drawX - 40, visTop - 4, drawW + 80, stripH + 4);
    }
    if (visBottom > this.worldH) {
      const stripH = Math.ceil(visBottom - this.worldH) + 4;
      const srcStrip = Math.min(120, bgImg.height);
      const srcY = bgImg.height - srcStrip;
      ctx.save();
      ctx.translate(0, this.worldH * 2);
      ctx.scale(1, -1);
      ctx.drawImage(bgImg, 0, srcY, bgImg.width, srcStrip, drawX, this.worldH - stripH, drawW, stripH);
      ctx.restore();
      ctx.fillStyle = 'rgba(46, 84, 36, 0.24)';
      ctx.fillRect(drawX - 40, this.worldH, drawW + 80, stripH + 4);
    }

    ctx.drawImage(bgImg, drawX, 0, drawW, this.worldH);

    // Gentle outer-edge meadow fade for ultrawide monitors (> 16:9)
    const fadeW = 110;
    const leftEdgeFade = ctx.createLinearGradient(drawX, 0, drawX + fadeW, 0);
    leftEdgeFade.addColorStop(0, '#477a3b');
    leftEdgeFade.addColorStop(1, 'rgba(71, 122, 59, 0)');
    ctx.fillStyle = leftEdgeFade;
    ctx.fillRect(drawX - 2, visTop - 10, fadeW + 4, visBottom - visTop + 20);

    const rightEdgeFade = ctx.createLinearGradient(drawX + drawW, 0, drawX + drawW - fadeW, 0);
    rightEdgeFade.addColorStop(0, '#477a3b');
    rightEdgeFade.addColorStop(1, 'rgba(71, 122, 59, 0)');
    ctx.fillStyle = rightEdgeFade;
    ctx.fillRect(drawX + drawW - fadeW - 2, visTop - 10, fadeW + 4, visBottom - visTop + 20);
  }

  private drawInteractiveActor(
    ctx: CanvasRenderingContext2D,
    params: {
      x: number;
      y: number;
      yOffset: number;
      alpha: number;
      scale: number;
      drawSize: number;
      spriteKey: string;
      facingLeft: boolean;
      anim: WalkAnimState;
      walkCfg: typeof DEFAULT_VILLAGER_WALK_ANIM;
      isHeld: boolean;
      liftY: number;
      hopTimer: number;
      landingTimer: number;
      landingStartLift: number;
      fallbackColor: string;
    }
  ): void {
    const {
      x,
      y,
      yOffset,
      alpha,
      scale,
      drawSize,
      spriteKey,
      facingLeft,
      anim,
      walkCfg,
      isHeld,
      liftY,
      hopTimer,
      landingTimer,
      landingStartLift,
      fallbackColor,
    } = params;

    let totalLift = isHeld ? liftY : 0;
    let sx = scale;
    let sy = scale;
    let wiggleRot = 0;

    if (hopTimer > 0) {
      const p = 1 - hopTimer / 0.42;
      totalLift += Math.sin(p * Math.PI) * 18;
      const squash = p < 0.18 ? -0.18 * (1 - p / 0.18) : Math.sin(p * Math.PI) * 0.14;
      sx *= 1 - squash;
      sy *= 1 + squash;
    }

    if (landingTimer > 0) {
      const p = 1 - landingTimer / 0.36;
      if (p < 0.35) {
        const dropFrac = p / 0.35;
        totalLift += landingStartLift * (1 - dropFrac) * (1 - dropFrac);
      } else {
        const bounceP = (p - 0.35) / 0.65;
        const squash = Math.sin(bounceP * Math.PI * 1.5) * (1 - bounceP) * 0.24;
        sx *= 1 + squash;
        sy *= 1 - squash * 0.9;
      }
    }

    if (isHeld) {
      wiggleRot = Math.sin(this.elapsed * 18) * 0.14;
      sx *= 1.04;
      sy *= 1.04;
    }

    const groundY = y + 13 + yOffset;
    if (totalLift > 1) {
      const shadowScale = Math.max(0.45, 1 - totalLift / 75);
      ctx.save();
      ctx.globalAlpha = alpha * 0.26;
      ctx.fillStyle = '#1a120c';
      ctx.beginPath();
      ctx.ellipse(x + 5, groundY + 2, 13 * shadowScale, 5.5 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const anchorY = groundY - totalLift;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, anchorY);
    ctx.rotate(wiggleRot);
    ctx.scale(sx, sy);
    ctx.translate(-x, -anchorY);

    const sheet = spriteRegistry.get(spriteKey);
    if (sheet && sheet.width >= walkCfg.frameCount) {
      drawAnimatedWalkSprite(
        ctx,
        sheet,
        x,
        anchorY,
        drawSize,
        facingLeft,
        anim,
        walkCfg,
        totalLift > 1 ? { shadowScale: 0, disableSecondaryMotion: isHeld } : undefined
      );
    } else {
      const bob = anim.isMoving ? Math.sin(this.elapsed * 9) * 2 : 0;
      ctx.fillStyle = fallbackColor;
      ctx.strokeStyle = '#2a1d17';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(x, y + yOffset - totalLift + bob, Math.max(6, drawSize * 0.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawActorsOverlay(ctx: CanvasRenderingContext2D): void {
    type ActorDrawItem = { y: number; draw: () => void };
    const items: ActorDrawItem[] = [];

    // 1. Peaceful walking medieval townsfolk NPCs along painted cobblestone paths
    for (const npc of this.npcs) {
      if (npc.state === 'inside') continue;
      items.push({
        y: npc.isHeld ? 99999 : npc.y + 12,
        draw: () =>
          this.drawInteractiveActor(ctx, {
            x: npc.x,
            y: npc.y,
            yOffset: npc.yOffset,
            alpha: npc.alpha,
            scale: npc.scale,
            drawSize: 46,
            spriteKey: npc.spriteKey,
            facingLeft: npc.facingLeft,
            anim: npc.anim,
            walkCfg: DEFAULT_VILLAGER_WALK_ANIM,
            isHeld: npc.isHeld,
            liftY: npc.liftY,
            hopTimer: npc.hopTimer,
            landingTimer: npc.landingTimer,
            landingStartLift: npc.landingStartLift,
            fallbackColor: '#48a868',
          }),
      });
    }

    // 2. Meadow Sheep & Chickens
    for (const c of this.critters) {
      items.push({
        y: c.isHeld ? 99999 : c.y + 10,
        draw: () =>
          this.drawInteractiveActor(ctx, {
            x: c.x,
            y: c.y,
            yOffset: 0,
            alpha: 1,
            scale: 1,
            drawSize: c.drawSize,
            spriteKey: c.spriteKey,
            facingLeft: c.facingLeft,
            anim: c.anim,
            walkCfg: CRITTER_WALK_ANIM,
            isHeld: c.isHeld,
            liftY: c.liftY,
            hopTimer: c.hopTimer,
            landingTimer: c.landingTimer,
            landingStartLift: c.landingStartLift,
            fallbackColor: c.species === 'sheep' ? '#f7f4ec' : '#f4c552',
          }),
      });
    }

    items.sort((a, b) => a.y - b.y);
    for (const item of items) {
      item.draw();
    }
  }

  private drawDepthSortedWorld(ctx: CanvasRenderingContext2D): void {
    type DrawItem = { y: number; draw: () => void };
    const items: DrawItem[] = [];

    // 1. All 6 Castle Buildings
    const ids = Object.keys(CASTLE_BUILDINGS) as CastleBuildingId[];
    for (const id of ids) {
      const def = CASTLE_BUILDINGS[id];
      const { y } = def.courtyardPos;
      items.push({
        y: y + (id === 'keep' ? 18 : 12),
        draw: () => this.drawSingleBuilding(ctx, id),
      });
    }

    // 2. All 5 Faction Halls / Locked Empty Stone Pads
    for (const fid of ALL_FACTION_IDS) {
      const m = FACTION_MONUMENTS[fid];
      if (!m) continue;
      const isUnlocked = this.save.unlockedFactions.includes(fid);
      items.push({
        y: m.y + 10,
        draw: () =>
          isUnlocked
            ? this.drawFactionMonument(ctx, fid)
            : this.drawLockedFactionPad(ctx, fid),
      });
    }

    items.sort((a, b) => a.y - b.y);
    for (const item of items) {
      item.draw();
    }
  }

  private getGlowMaskCanvas(
    sprite: HTMLImageElement,
    spriteKey: string,
    color: string
  ): HTMLCanvasElement | null {
    if (typeof document === 'undefined' || sprite.width <= 0 || sprite.height <= 0) {
      return null;
    }
    const cacheKey = `${spriteKey}:${color}`;
    const cached = this.glowMaskCache.get(cacheKey);
    if (cached) return cached;

    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = sprite.width;
    maskCanvas.height = sprite.height;
    const mCtx = maskCanvas.getContext('2d');
    if (!mCtx) return null;

    mCtx.drawImage(sprite, 0, 0);
    mCtx.globalCompositeOperation = 'source-in';
    mCtx.fillStyle = color;
    mCtx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);

    this.glowMaskCache.set(cacheKey, maskCanvas);
    return maskCanvas;
  }

  private drawSilhouetteGlow(
    ctx: CanvasRenderingContext2D,
    sprite: HTMLImageElement,
    spriteKey: string,
    color: string,
    drawX: number,
    drawY: number,
    dw: number,
    dh: number,
    radius: number,
    alpha: number
  ): void {
    const mask = this.getGlowMaskCanvas(sprite, spriteKey, color);
    if (!mask) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      ctx.drawImage(
        mask,
        drawX + Math.cos(ang) * radius,
        drawY + Math.sin(ang) * radius,
        dw,
        dh
      );
    }
    ctx.restore();
  }

  private drawLockedFactionPad(ctx: CanvasRenderingContext2D, factionId: FactionId): void {
    const m = FACTION_MONUMENTS[factionId];
    if (!m) return;
    const isHovered = this.hoveredMonument === factionId;
    const crestSize = 42;
    const crestCx = m.x;
    const crestCy = m.y - 2;
    const iconImg = spriteRegistry.get(m.iconKey);

    if (iconImg && iconImg.width > 0) {
      if (isHovered) {
        this.drawSilhouetteGlow(
          ctx,
          iconImg,
          m.iconKey,
          m.accentColor,
          crestCx - crestSize / 2,
          crestCy - crestSize / 2,
          crestSize,
          crestSize,
          3.0,
          0.45
        );
      }
      ctx.save();
      ctx.globalAlpha = isHovered ? 0.58 : 0.40;
      ctx.drawImage(
        iconImg,
        crestCx - crestSize / 2,
        crestCy - crestSize / 2,
        crestSize,
        crestSize
      );
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalAlpha = isHovered ? 0.58 : 0.40;
      ctx.fillStyle = m.accentColor;
      ctx.beginPath();
      ctx.arc(crestCx, crestCy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const lockX = m.x + 16;
    const lockY = m.y + 12;
    ctx.save();
    ctx.fillStyle = 'rgba(20, 16, 18, 0.88)';
    ctx.beginPath();
    ctx.arc(lockX, lockY, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isHovered ? m.accentColor : 'rgba(255, 248, 231, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const lockImg = spriteRegistry.get('icon_lock');
    if (lockImg && lockImg.width > 0) {
      ctx.drawImage(lockImg, lockX - 8, lockY - 8, 16, 16);
    }
    ctx.restore();
  }

  private drawFactionMonument(ctx: CanvasRenderingContext2D, factionId: FactionId): void {
    const m = FACTION_MONUMENTS[factionId];
    if (!m) return;
    const isHovered = this.hoveredMonument === factionId;
    const { x, y } = m;
    const mobileScale = this.getMobileBuildingScale();
    const targetBaseWidth = (isHovered ? 92 : 86) * mobileScale;

    // Structural-base-centered monument sprite with shape-matched base shadow & silhouette glow on hover
    const sprite = spriteRegistry.get(m.spriteKey);
    let drawX = x - targetBaseWidth * 0.5;
    let drawY = y - targetBaseWidth * 0.9;
    let drawnWidth = targetBaseWidth;
    let drawnHeight = targetBaseWidth;
    if (sprite && sprite.width > 0) {
      const metric = getBuildingMetric(m.spriteKey, sprite.width);
      const scale = targetBaseWidth / metric.baseFootprintPx;
      const dw = sprite.width * scale;
      const dh = sprite.height * scale;
      drawnWidth = dw;
      drawnHeight = dh;
      const cxNorm = metric.baseCenterNormX ?? metric.anchorNormX;
      const cyNorm = metric.baseCenterNormY ?? Math.max(0.5, metric.anchorNormFootY - 0.08);
      drawX = x - dw * cxNorm;
      drawY = y - dh * cyNorm;

      const shadowCanvas = this.getBaseShadowCanvas(sprite, m.spriteKey);
      if (shadowCanvas) {
        const padWorldX = SHADOW_PAD * (dw / sprite.width);
        const padWorldY = SHADOW_PAD * (dh / sprite.height);
        ctx.save();
        ctx.globalAlpha = 0.40;
        ctx.drawImage(
          shadowCanvas,
          drawX + 6 - padWorldX,
          drawY + 4 - padWorldY,
          dw + padWorldX * 2,
          dh + padWorldY * 2
        );
        ctx.restore();
      }

      if (isHovered) {
        this.drawSilhouetteGlow(ctx, sprite, m.spriteKey, m.accentColor, drawX, drawY, dw, dh, 4.5, 0.65);
        this.drawSilhouetteGlow(ctx, sprite, m.spriteKey, '#fff8e7', drawX, drawY, dw, dh, 2.0, 0.4);
      }
      const outlined = getOutlinedStaticSprite(sprite, m.spriteKey, '#1a110e', {
        rimRadius: 0,
        inkRadius: 1.5,
        rimAlpha: 0,
        inkAlpha: 0.78,
        highlightAlpha: 0,
      });
      const flagRect = FLAG_WAVE_RECTS[m.spriteKey];
      if (outlined) {
        this.drawSpriteWithWavingFlag(
          ctx,
          outlined.canvas,
          sprite.width,
          sprite.height,
          outlined.pad,
          drawX,
          drawY,
          dw,
          dh,
          flagRect,
          x * 0.03
        );
      } else {
        this.drawSpriteWithWavingFlag(
          ctx,
          sprite,
          sprite.width,
          sprite.height,
          0,
          drawX,
          drawY,
          dw,
          dh,
          flagRect,
          x * 0.03
        );
      }
    } else {
      ctx.fillStyle = m.accentColor;
      ctx.strokeStyle = '#2a1d17';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y - 26, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    this.drawFactionMonumentAmbientVfx(ctx, factionId, drawX, drawY, drawnWidth, drawnHeight);
  }

  private drawLockedBuildingPad(ctx: CanvasRenderingContext2D, id: CastleBuildingId): void {
    const def = CASTLE_BUILDINGS[id];
    const { x, y } = def.courtyardPos;
    const isSelected = this.selectedBuilding === id;
    const isHovered = this.hoveredBuilding === id;
    const mobileScale = this.getMobileBuildingScale();
    const rx = 56 * mobileScale;
    const ry = 32 * mobileScale;

    ctx.save();
    // Stone construction-site foundation pad
    ctx.fillStyle = 'rgba(20, 14, 10, 0.32)';
    ctx.beginPath();
    ctx.ellipse(x + 3, y + 6, rx + 5, ry + 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isSelected ? '#b3a182' : '#9c8c71';
    ctx.strokeStyle = isSelected ? '#ffd54f' : isHovered ? '#fff3b0' : '#3a2a1e';
    ctx.lineWidth = isSelected ? 3.5 : isHovered ? 2.8 : 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = 'rgba(72, 56, 38, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, rx * 0.78, ry * 0.76, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Medallion + icon_lock
    const badgeR = 19 * mobileScale;
    ctx.fillStyle = 'rgba(22, 18, 22, 0.9)';
    ctx.beginPath();
    ctx.arc(x, y - 4, badgeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isSelected ? '#ffd54f' : 'rgba(255, 224, 150, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const lockImg = spriteRegistry.get('icon_lock');
    if (lockImg && lockImg.width > 0) {
      const sz = 24 * mobileScale;
      ctx.drawImage(lockImg, x - sz / 2, y - 4 - sz / 2, sz, sz);
    }
    ctx.restore();
  }

  private drawSingleBuilding(ctx: CanvasRenderingContext2D, id: CastleBuildingId): void {
    if (!isBuildingUnlocked(id, this.save)) {
      this.drawLockedBuildingPad(ctx, id);
      return;
    }
    const def = CASTLE_BUILDINGS[id];
    const lv = this.save.castleLevels[id];
    const { x, y } = def.courtyardPos;
    const isSelected = this.selectedBuilding === id;
    const isHovered = this.hoveredBuilding === id;

    const isKeep = id === 'keep';
    const mobileScale = this.getMobileBuildingScale();
    const targetBaseWidth = (isKeep ? 148 + (lv - 1) * 9 : 112 + (lv - 1) * 5.5) * mobileScale;

    const spriteKey = getCastleBuildingSpriteKey(id, lv);
    const sprite = spriteRegistry.get(spriteKey);
    let drawX = x - targetBaseWidth * 0.35;
    let drawY = y - 72;
    let drawnWidth = targetBaseWidth * 0.7;
    let drawnHeight = 72;
    if (sprite && sprite.width > 0) {
      const metric = getBuildingMetric(spriteKey, sprite.width);
      const scale = targetBaseWidth / metric.baseFootprintPx;
      const dw = sprite.width * scale;
      const dh = sprite.height * scale;
      drawnWidth = dw;
      drawnHeight = dh;
      const cxNorm = metric.baseCenterNormX ?? metric.anchorNormX;
      const cyNorm = metric.baseCenterNormY ?? Math.max(0.5, metric.anchorNormFootY - 0.08);
      drawX = x - dw * cxNorm;
      drawY = y - dh * cyNorm;

      const shadowCanvas = this.getBaseShadowCanvas(sprite, spriteKey);
      if (shadowCanvas) {
        const padWorldX = SHADOW_PAD * (dw / sprite.width);
        const padWorldY = SHADOW_PAD * (dh / sprite.height);
        ctx.save();
        ctx.globalAlpha = 0.40;
        ctx.drawImage(
          shadowCanvas,
          drawX + 6 - padWorldX,
          drawY + 4 - padWorldY,
          dw + padWorldX * 2,
          dh + padWorldY * 2
        );
        ctx.restore();
      }

      if (isSelected) {
        const breath = Math.sin(this.elapsed * 4.5);
        this.drawSilhouetteGlow(
          ctx,
          sprite,
          spriteKey,
          '#ffd54f',
          drawX,
          drawY,
          dw,
          dh,
          5.5 + breath * 1.5,
          0.55 + breath * 0.15
        );
        this.drawSilhouetteGlow(
          ctx,
          sprite,
          spriteKey,
          '#fff3b0',
          drawX,
          drawY,
          dw,
          dh,
          2.6,
          0.85
        );
      } else if (isHovered) {
        this.drawSilhouetteGlow(
          ctx,
          sprite,
          spriteKey,
          '#fff3b0',
          drawX,
          drawY,
          dw,
          dh,
          3.5,
          0.45
        );
      }

      const outlined = getOutlinedStaticSprite(sprite, spriteKey, '#1a110e', {
        rimRadius: 0,
        inkRadius: 1.5,
        rimAlpha: 0,
        inkAlpha: 0.78,
        highlightAlpha: 0,
      });
      const flagRect = FLAG_WAVE_RECTS[spriteKey];
      if (outlined) {
        this.drawSpriteWithWavingFlag(
          ctx,
          outlined.canvas,
          sprite.width,
          sprite.height,
          outlined.pad,
          drawX,
          drawY,
          dw,
          dh,
          flagRect,
          x * 0.02 + y * 0.01
        );
      } else {
        this.drawSpriteWithWavingFlag(
          ctx,
          sprite,
          sprite.width,
          sprite.height,
          0,
          drawX,
          drawY,
          dw,
          dh,
          flagRect,
          x * 0.02 + y * 0.01
        );
      }
    } else {
      ctx.fillStyle = '#d4b483';
      ctx.fillRect(drawX, drawY, drawnWidth, drawnHeight);
    }

    this.drawBuildingAmbientVfx(ctx, id, lv, drawX, drawY, drawnWidth, drawnHeight);
  }

  private drawUpgradeSparks(ctx: CanvasRenderingContext2D): void {
    for (const sp of this.sparks) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, sp.life / sp.maxLife);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawBuildingAmbientVfx(
    ctx: CanvasRenderingContext2D,
    id: CastleBuildingId,
    lv: number,
    drawX: number,
    drawY: number,
    dw: number,
    dh: number
  ): void {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const tierIdx = Math.min(4, Math.max(0, lv - 1));
    ctx.save();
    if (id === 'forge') {
      const chimneyAnchors: readonly [number, number][] = [
        [0.33, 0.47],
        [0.324, 0.438],
        [0.316, 0.422],
        [0.303, 0.383],
        [0.297, 0.344],
      ];
      const [cu, cv] = chimneyAnchors[tierIdx];
      const chimneyX = drawX + dw * cu;
      const chimneyY = drawY + dh * cv;

      for (let i = 0; i < 4; i++) {
        const phase = (this.elapsed * 0.38 + i * 0.25) % 1;
        const px = chimneyX + phase * 14 + Math.sin(this.elapsed * 2.1 + i * 1.9) * 4;
        const py = chimneyY - phase * (34 + lv * 3.5);
        const r = 5.5 + phase * 8.5;
        ctx.globalAlpha = (1 - phase) * Math.min(0.84, 0.68 + tierIdx * 0.04);
        ctx.fillStyle = '#cfc6ba';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(118, 108, 98, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      const emberCount = lv >= 2 ? 5 : 3;
      for (let i = 0; i < emberCount; i++) {
        const phase = (this.elapsed * 0.72 + i * (1 / emberCount)) % 1;
        const ex = chimneyX + phase * 8 + Math.cos(this.elapsed * 3.6 + i * 2.1) * 6;
        const ey = chimneyY - 2 - phase * (28 + lv * 3.5);
        ctx.fillStyle = i % 2 === 0 ? '#ff9c2a' : '#ffd86b';
        ctx.globalAlpha = (1 - phase) * 0.92;
        ctx.beginPath();
        ctx.arc(ex, ey, 2.4 + (i % 2) * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'spire') {
      const crystalVs = [0.347, 0.302, 0.301, 0.279, 0.192];
      const crystalX = drawX + dw * 0.5;
      const crystalY = drawY + dh * crystalVs[tierIdx];
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 3.2);
      ctx.fillStyle = '#61c8ff';
      ctx.globalAlpha = (lv >= 2 ? 0.24 : 0.16) + pulse * 0.1;
      ctx.beginPath();
      ctx.arc(crystalX, crystalY, (lv >= 2 ? 12 + lv * 1.4 : 10) + pulse * 3, 0, Math.PI * 2);
      ctx.fill();

      const moteCount = lv >= 2 ? 3 : 2;
      for (let i = 0; i < moteCount; i++) {
        const ang = this.elapsed * (1.7 + i * 0.25) + (i * Math.PI * 2) / moteCount;
        const mx = crystalX + Math.cos(ang) * (15 + lv * 1.4);
        const my = crystalY + Math.sin(ang * 1.35) * 6.5;
        ctx.fillStyle = '#8be4ff';
        ctx.globalAlpha = 0.36;
        ctx.beginPath();
        ctx.arc(mx, my, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#eefaff';
        ctx.globalAlpha = 0.92;
        ctx.beginPath();
        ctx.arc(mx, my, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'treasury') {
      const crownVs = [0.44, 0.41, 0.38, 0.3, 0.26];
      const cycleA = (this.elapsed * 0.68) % 1.4;
      if (cycleA < 1.0) {
        this.drawStarGlint(
          ctx,
          drawX + dw * 0.5,
          drawY + dh * crownVs[tierIdx],
          4.2 + Math.sin(cycleA * Math.PI) * 5.2,
          '#fff6c4',
          0.35 + Math.sin(cycleA * Math.PI) * 0.65
        );
      }
      const cycleB = (this.elapsed * 0.68 + 0.7) % 1.6;
      if (cycleB < 1.0) {
        const useRight = Math.floor((this.elapsed * 0.68 + 0.7) / 1.6) % 2 === 1;
        const gx = drawX + dw * (useRight ? 0.6 : 0.3);
        const gy = drawY + dh * (useRight ? 0.78 : 0.79);
        this.drawStarGlint(
          ctx,
          gx,
          gy,
          3.2 + Math.sin(cycleB * Math.PI) * 4.4,
          '#ffe680',
          0.3 + Math.sin(cycleB * Math.PI) * 0.65
        );
      }
    } else if (id === 'keep') {
      // Main blue flag waves via FLAG_WAVE_RECTS; keep subtle warm flickering window/torch glow only
      const flicker = 0.5 + 0.5 * Math.sin(this.elapsed * 5.4);
      const glowPts: readonly [number, number][] =
        lv >= 4
          ? [
              [0.336, 0.724],
              [0.42, 0.63],
            ]
          : [[0.58, 0.74]];
      for (const [gu, gv] of glowPts) {
        const gx = drawX + dw * gu;
        const gy = drawY + dh * gv;
        ctx.fillStyle = '#ffbe55';
        ctx.globalAlpha = 0.14 + flicker * 0.12;
        ctx.beginPath();
        ctx.arc(gx, gy, 7.5 + flicker * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'warCollege') {
      // Main crimson flag waves via FLAG_WAVE_RECTS; add crisp periodic glint on front shield crest
      const cycle = (this.elapsed * 0.52 + 0.4) % 2.1;
      if (cycle < 1.0) {
        const glint = Math.sin(cycle * Math.PI);
        this.drawStarGlint(
          ctx,
          drawX + dw * 0.38,
          drawY + dh * 0.67,
          3.8 + glint * 4.6,
          '#ffea9e',
          0.28 + glint * 0.68
        );
      }
    } else if (id === 'masons') {
      const dustX = drawX + dw * 0.64;
      const dustY = drawY + dh * 0.65;
      for (let i = 0; i < 3; i++) {
        const phase = (this.elapsed * 0.42 + i * 0.33) % 1;
        const dx = dustX + Math.sin(this.elapsed * 1.9 + i * 2.4) * 6;
        const dy = dustY - phase * 24;
        const r = 3.2 + phase * 3.0;
        ctx.globalAlpha = (1 - phase) * 0.65;
        ctx.fillStyle = '#ece0cb';
        ctx.beginPath();
        ctx.arc(dx, dy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(168, 151, 126, 0.55)';
        ctx.lineWidth = 1.0;
        ctx.stroke();
      }
      const lanternPulse = 0.5 + 0.5 * Math.sin(this.elapsed * 4.1);
      ctx.fillStyle = '#ffcb6b';
      ctx.globalAlpha = 0.16 + lanternPulse * 0.12;
      ctx.beginPath();
      ctx.arc(drawX + dw * 0.44, drawY + dh * 0.75, 7 + lanternPulse * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawStarGlint(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    arm: number,
    color: string,
    alpha: number
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha * 0.35;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, arm * 0.85, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - arm);
    ctx.lineTo(x + arm * 0.24, y - arm * 0.24);
    ctx.lineTo(x + arm, y);
    ctx.lineTo(x + arm * 0.24, y + arm * 0.24);
    ctx.lineTo(x, y + arm);
    ctx.lineTo(x - arm * 0.24, y + arm * 0.24);
    ctx.lineTo(x - arm, y);
    ctx.lineTo(x - arm * 0.24, y - arm * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawSpriteWithWavingFlag(
    ctx: CanvasRenderingContext2D,
    source: HTMLImageElement | HTMLCanvasElement,
    spriteW: number,
    spriteH: number,
    pad: number,
    drawX: number,
    drawY: number,
    dw: number,
    dh: number,
    flagRect: FlagWaveRect | undefined,
    phaseSeed: number
  ): void {
    const sxToW = dw / spriteW;
    const syToW = dh / spriteH;
    const padX = pad * sxToW;
    const padY = pad * syToW;
    const destX = drawX - padX;
    const destY = drawY - padY;
    const destW = dw + padX * 2;
    const destH = dh + padY * 2;

    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!flagRect || reduceMotion) {
      ctx.drawImage(source, destX, destY, destW, destH);
      return;
    }

    const srcX0 = Math.max(0, pad + flagRect.u0 * spriteW);
    const srcX1 = Math.min(source.width, pad + flagRect.u1 * spriteW + pad + 3);
    const srcY0 = Math.max(0, pad + flagRect.v0 * spriteH - (pad + 2));
    const srcY1 = Math.min(
      source.height,
      pad + flagRect.v1 * spriteH + (flagRect.tightBottom ? 0 : pad + 2)
    );
    const holeX = destX + srcX0 * sxToW;
    const holeY = destY + srcY0 * syToW;
    const holeW = (srcX1 - srcX0) * sxToW;
    const holeH = (srcY1 - srcY0) * syToW;

    ctx.save();
    ctx.beginPath();
    ctx.rect(destX, destY, destW, destH);
    ctx.rect(holeX, holeY, holeW, holeH);
    ctx.clip('evenodd');
    ctx.drawImage(source, destX, destY, destW, destH);
    ctx.restore();

    const slices = 7;
    const sliceSrcW = (srcX1 - srcX0) / slices;
    const fh = (flagRect.v1 - flagRect.v0) * dh;
    const amp = Math.max(2.0, fh * 0.24) * (flagRect.ampScale ?? 1);
    for (let i = 0; i < slices; i++) {
      const t = (i + 0.5) / slices;
      const sx = srcX0 + i * sliceSrcW;
      const dx = destX + sx * sxToW;
      const sliceDw = sliceSrcW * sxToW;
      const rawWave = Math.sin(this.elapsed * 5.2 + phaseSeed - t * 3.8) * t * amp;
      const waveY = flagRect.tightBottom ? Math.min(0.6, rawWave) : rawWave;
      ctx.drawImage(
        source,
        sx,
        srcY0,
        sliceSrcW,
        srcY1 - srcY0,
        dx,
        holeY + waveY,
        sliceDw + 0.6,
        holeH
      );
    }
  }

  private drawFactionMonumentAmbientVfx(
    ctx: CanvasRenderingContext2D,
    factionId: FactionId,
    drawX: number,
    drawY: number,
    dw: number,
    dh: number
  ): void {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    ctx.save();
    if (factionId === 'crownward') {
      // Sun-burst shimmer + 4-point star glint on the golden roof sun-crest (zero orbiting dots)
      const cx = drawX + dw * 0.535;
      const cy = drawY + dh * 0.274;
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 2.8);
      ctx.fillStyle = '#ffd86b';
      ctx.globalAlpha = 0.16 + pulse * 0.12;
      ctx.beginPath();
      ctx.arc(cx, cy, 11 + pulse * 3, 0, Math.PI * 2);
      ctx.fill();
      this.drawStarGlint(ctx, cx, cy, 4.8 + pulse * 4.4, '#fff6c4', 0.4 + pulse * 0.58);
    } else if (factionId === 'sylvan') {
      // 3 gently drifting emerald leaves from the canopy + warm hanging lantern glow (zero orbiting dots)
      for (let i = 0; i < 3; i++) {
        const phase = (this.elapsed * 0.24 + i * 0.33) % 1;
        const lx =
          drawX +
          dw * (0.38 + i * 0.13) +
          Math.sin(this.elapsed * 1.9 + i * 2.4) * 9;
        const ly = drawY + dh * (0.28 + phase * 0.38);
        const rot = Math.sin(this.elapsed * 2.5 + i * 1.7) * 0.65 + phase * 1.8;
        const alpha = phase < 0.15 ? phase / 0.15 : (1 - phase) / 0.85;

        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(rot);
        ctx.globalAlpha = Math.max(0, alpha * 0.92);
        ctx.fillStyle = i % 2 === 0 ? '#5ee08e' : '#2fa85e';
        ctx.strokeStyle = '#1f4a2a';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-4.8, 0);
        ctx.quadraticCurveTo(0, -3.6, 4.8, 0);
        ctx.quadraticCurveTo(0, 3.6, -4.8, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      const lanternPulse = 0.5 + 0.5 * Math.sin(this.elapsed * 3.6);
      ctx.fillStyle = '#ffca62';
      ctx.globalAlpha = 0.22 + lanternPulse * 0.14;
      ctx.beginPath();
      ctx.arc(drawX + dw * 0.297, drawY + dh * 0.656, 7.5 + lanternPulse * 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (factionId === 'solar') {
      // Pulsing golden solar lens glow + subtle rotating cross-glint (zero orbiting dots)
      const cx = drawX + dw * 0.596;
      const cy = drawY + dh * 0.315;
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 3.4);
      ctx.fillStyle = '#ffd04d';
      ctx.globalAlpha = 0.22 + pulse * 0.15;
      ctx.beginPath();
      ctx.arc(cx, cy, 12 + pulse * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.elapsed * 0.55);
      this.drawStarGlint(ctx, 0, 0, 5.2 + pulse * 4.5, '#fff5bd', 0.42 + pulse * 0.52);
      ctx.restore();
    } else if (factionId === 'orcs') {
      // 3 rising charcoal-gray cartoon smoke puffs from stovepipe (flag waves via FLAG_WAVE_RECTS; zero orbiting dots)
      const pipeX = drawX + dw * 0.297;
      const pipeY = drawY + dh * 0.44;
      for (let i = 0; i < 3; i++) {
        const phase = (this.elapsed * 0.42 + i * 0.33) % 1;
        const px = pipeX + phase * 10 + Math.sin(this.elapsed * 2.3 + i * 2.0) * 3.5;
        const py = pipeY - phase * 28;
        const r = 4.6 + phase * 6.8;
        ctx.globalAlpha = (1 - phase) * 0.7;
        ctx.fillStyle = '#bfb6aa';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(111, 101, 92, 0.55)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    } else if (factionId === 'pyre') {
      // Wizards Mana Well: glowing cyan/violet arcane motes around floating crystal + gentle pool shimmer
      const cx = drawX + dw * 0.495;
      const cy = drawY + dh * 0.338;
      const poolPulse = 0.5 + 0.5 * Math.sin(this.elapsed * 2.6);
      ctx.fillStyle = '#53c8ff';
      ctx.globalAlpha = 0.14 + poolPulse * 0.1;
      ctx.beginPath();
      ctx.arc(cx, drawY + dh * 0.54, 15 + poolPulse * 3, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 2; i++) {
        const ang = this.elapsed * (1.75 - i * 0.45) + i * Math.PI;
        const mx = cx + Math.cos(ang) * (16 + i * 4);
        const my = cy + Math.sin(ang * 1.3) * 6;
        ctx.fillStyle = i === 0 ? '#69d2ff' : '#b388ff';
        ctx.globalAlpha = 0.34;
        ctx.beginPath();
        ctx.arc(mx, my, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f5f0ff';
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.arc(mx, my, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private getBaseShadowCanvas(
    sprite: HTMLImageElement,
    spriteKey: string
  ): HTMLCanvasElement | null {
    return buildOrGetBaseShadowCanvas(sprite, spriteKey);
  }

  private getBuildingPillY(id: CastleBuildingId, lv: number): number {
    const def = CASTLE_BUILDINGS[id];
    const { y } = def.courtyardPos;
    const mobileScale = this.getMobileBuildingScale();
    if (!isBuildingUnlocked(id, this.save)) {
      return y + 38 * mobileScale;
    }
    const isKeep = id === 'keep';
    const targetBaseWidth = (isKeep ? 148 + (lv - 1) * 9 : 112 + (lv - 1) * 5.5) * mobileScale;
    const spriteKey = getCastleBuildingSpriteKey(id, lv);
    const metric = getBuildingMetric(spriteKey, 256);
    const scale = targetBaseWidth / metric.baseFootprintPx;
    const dh = metric.height * scale;
    const cyNorm = metric.baseCenterNormY ?? Math.max(0.5, metric.anchorNormFootY - 0.08);
    const drawY = y - dh * cyNorm;
    const footY = drawY + dh * metric.anchorNormFootY;
    return Math.max(y + (isKeep ? 48 : 42) * mobileScale, footY + 6);
  }

  private getMonumentPillY(factionId: FactionId): number {
    const m = FACTION_MONUMENTS[factionId];
    if (!m) return 0;
    const mobileScale = this.getMobileBuildingScale();
    const targetBaseWidth = 86 * mobileScale;
    const metric = getBuildingMetric(m.spriteKey, 256);
    const scale = targetBaseWidth / metric.baseFootprintPx;
    const dh = metric.height * scale;
    const cyNorm = metric.baseCenterNormY ?? Math.max(0.5, metric.anchorNormFootY - 0.08);
    const drawY = m.y - dh * cyNorm;
    const footY = drawY + dh * metric.anchorNormFootY;
    return Math.max(m.y + 42 * mobileScale, footY + 6);
  }

  private drawLabelsOverlay(ctx: CanvasRenderingContext2D): void {
    const cssZoom = this.getEffectiveCssZoom();
    const visLeft = this.camX - (this.canvas.width / 2) / Math.max(0.001, this.zoom);
    const visRight = this.camX + (this.canvas.width / 2) / Math.max(0.001, this.zoom);
    const edgePad = 6 / cssZoom;
    const bFont = Math.max(13, Math.min(20, Math.round(11 / cssZoom)));
    const bPillH = Math.max(24, Math.round(bFont * 1.72));
    const bPadX = Math.round(bFont * 1.35);
    const mFont = Math.max(12, Math.min(18, Math.round(10 / cssZoom)));
    const mPillH = Math.max(22, Math.round(mFont * 1.75));
    const iconSize = Math.max(14, Math.round(mFont * 1.15));

    const ids = Object.keys(CASTLE_BUILDINGS) as CastleBuildingId[];
    for (const id of ids) {
      const def = CASTLE_BUILDINGS[id];
      const lv = this.save.castleLevels[id];
      const unlocked = isBuildingUnlocked(id, this.save);
      const { x } = def.courtyardPos;
      const isSelected = this.selectedBuilding === id;
      const nextCost = unlocked && lv < def.maxLevel ? def.upgradeCosts[lv - 1] : null;
      const affordable = unlocked && nextCost ? canAfford(this.save.resources, nextCost) : false;

      ctx.font = `bold ${bFont}px system-ui, sans-serif`;
      if (unlocked) {
        const label = `${def.name} Lv.${lv}`;
        const textW = ctx.measureText(label).width;
        const pillW = textW + bPadX;
        const pillX = Math.max(
          visLeft + edgePad,
          Math.min(visRight - edgePad - pillW, x - pillW / 2)
        );
        const pillY = this.getBuildingPillY(id, lv);

        ctx.fillStyle = isSelected ? 'rgba(42, 30, 18, 0.94)' : 'rgba(24, 22, 28, 0.82)';
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, bPillH, bPillH / 2);
        ctx.fill();
        ctx.strokeStyle = isSelected ? '#ffd54f' : 'rgba(255,255,255,0.2)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#fff8e7';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, pillX + pillW / 2, pillY + bPillH / 2 + 0.5);
      } else {
        const label = `Keep Lv.${def.requiredKeepLevel}`;
        const lockImg = spriteRegistry.get('icon_lock');
        const hasLock = Boolean(lockImg && lockImg.width > 0);
        const lockSz = Math.max(13, Math.round(bFont * 1.05));
        const gap = hasLock ? 4 : 0;
        const textW = ctx.measureText(label).width;
        const contentW = (hasLock ? lockSz : 0) + gap + textW;
        const pillW = contentW + bPadX;
        const pillX = Math.max(
          visLeft + edgePad,
          Math.min(visRight - edgePad - pillW, x - pillW / 2)
        );
        const pillY = this.getBuildingPillY(id, lv);

        ctx.fillStyle = isSelected ? 'rgba(42, 30, 18, 0.94)' : 'rgba(20, 18, 22, 0.86)';
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, bPillH, bPillH / 2);
        ctx.fill();
        ctx.strokeStyle = isSelected ? '#ffd54f' : 'rgba(245, 194, 92, 0.42)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        const startX = pillX + (pillW - contentW) / 2;
        if (hasLock && lockImg) {
          ctx.drawImage(lockImg, startX, pillY + (bPillH - lockSz) / 2, lockSz, lockSz);
        }
        ctx.fillStyle = '#f3d9a4';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          label,
          startX + (hasLock ? lockSz + gap : 0),
          pillY + bPillH / 2 + 0.5
        );
      }

      if (affordable) {
        const bounce = Math.sin(this.elapsed * 5.5) * 4;
        const { bx, by: baseBy } = this.getBadgeCenter(id);
        const by = baseBy + bounce;
        ctx.fillStyle = '#2fd66c';
        ctx.beginPath();
        ctx.arc(bx, by, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0e3d1e';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 18px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('▲', bx, by + 1);
      }
    }

    for (const fid of ALL_FACTION_IDS) {
      if (!this.save.unlockedFactions.includes(fid)) continue;
      const m = FACTION_MONUMENTS[fid];
      if (!m) continue;
      const isHovered = this.hoveredMonument === fid;
      const masteryLv = this.save.factionMasteryLevels?.[fid] ?? 1;
      const label = masteryLv > 1 ? `${m.label} Lv.${masteryLv}` : m.label;

      ctx.font = `bold ${mFont}px system-ui, sans-serif`;
      const iconImg = spriteRegistry.get(m.iconKey);
      const hasIcon = Boolean(iconImg && iconImg.width > 0);
      const gap = hasIcon ? 5 : 0;
      const textW = ctx.measureText(label).width;
      const contentW = (hasIcon ? iconSize : 0) + gap + textW;
      const pillW = contentW + Math.round(mFont * 1.3);
      const pillX = Math.max(
        visLeft + edgePad,
        Math.min(visRight - edgePad - pillW, m.x - pillW / 2)
      );
      const pillY = this.getMonumentPillY(fid);

      ctx.fillStyle = isHovered ? 'rgba(34, 28, 24, 0.95)' : 'rgba(20, 18, 24, 0.86)';
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, mPillH, mPillH / 2);
      ctx.fill();
      ctx.strokeStyle = m.accentColor;
      ctx.lineWidth = isHovered ? 2.2 : 1.5;
      ctx.stroke();

      const startX = pillX + (pillW - contentW) / 2;
      if (hasIcon && iconImg) {
        ctx.drawImage(iconImg, startX, pillY + (mPillH - iconSize) / 2, iconSize, iconSize);
      }
      ctx.fillStyle = '#fff8e7';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, startX + (hasIcon ? iconSize + gap : 0), pillY + mPillH / 2 + 0.5);
    }
  }

  private drawDustPuffs(ctx: CanvasRenderingContext2D): void {
    for (const dp of this.dustPuffs) {
      const t = Math.max(0, dp.life / dp.maxLife);
      ctx.save();
      ctx.globalAlpha = t * 0.55;
      ctx.fillStyle = '#ebe1cc';
      ctx.beginPath();
      ctx.arc(dp.x, dp.y, dp.radius * (1.35 - t * 0.35), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawComicBubbles(ctx: CanvasRenderingContext2D): void {
    for (const b of this.bubbles) {
      const p = 1 - b.life / b.maxLife;
      const alpha = p < 0.2 ? p / 0.2 : Math.max(0, (1 - p) / 0.8);
      const popScale = p < 0.18 ? 0.7 + (p / 0.18) * 0.42 : 1.0;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(b.x, b.y);
      ctx.scale(popScale, popScale);

      ctx.fillStyle = '#fff8e7';
      ctx.strokeStyle = '#2a1d17';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-13, -13, 26, 22, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = b.color;
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.symbol, 0, -1.5);
      ctx.restore();
    }
  }
}
