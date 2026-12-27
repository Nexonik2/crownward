import {
  advanceWalkState,
  DEFAULT_VILLAGER_WALK_ANIM,
  drawAnimatedWalkSprite,
  Point2D,
  WalkAnimState,
} from './animator';
import { CASTLE_BUILDINGS, getCastleBuildingSpriteKey } from './data';
import buildingMetricsJson from './buildingMetrics.json';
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
  crownward: { x: 250, y: 884, spriteKey: 'bldg_human_shrine', label: 'Humans', accentColor: '#4aa8ff', iconKey: 'icon_crown' },
  orcs: { x: 591, y: 883, spriteKey: 'bldg_orc_hut', label: 'Orcs', accentColor: '#6ec44f', iconKey: 'icon_axe' },
  sylvan: { x: 142, y: 1072, spriteKey: 'bldg_elf_watchtower', label: 'Elves', accentColor: '#4fd18a', iconKey: 'icon_leaf' },
  solar: { x: 421, y: 1095, spriteKey: 'bldg_spartan_turret', label: 'Spartans', accentColor: '#f5b942', iconKey: 'icon_sun' },
  pyre: { x: 704, y: 1072, spriteKey: 'bldg_wiz_manawell', label: 'Wizards', accentColor: '#ff7b3b', iconKey: 'icon_flame' },
};

const SHADOW_PAD = 10;

export type RoadNodeId =
  | 'keep_steps'
  | 'spire_plaza'
  | 'forge_plaza'
  | 'terrace_w_mid'
  | 'terrace_e_mid'
  | 'wing_nw_mid'
  | 'wing_ne_mid'
  | 'diag_nw_mid'
  | 'diag_ne_mid'
  | 'warCollege_w'
  | 'warCollege_e'
  | 'warCollege_plaza'
  | 'treasury_w'
  | 'treasury_plaza'
  | 'treasury_e'
  | 'masons_w'
  | 'masons_e'
  | 'masons_plaza'
  | 'outer_w_mid'
  | 'outer_e_mid'
  | 'diag_cw_mid'
  | 'diag_orc_mid'
  | 'crownward_e'
  | 'crownward_plaza'
  | 'orcs_w'
  | 'orcs_plaza'
  | 'inner_sw_mid'
  | 'inner_se_mid'
  | 'mid_cw_sol'
  | 'mid_orc_sol'
  | 'sylvan_w'
  | 'sylvan_e'
  | 'sylvan_plaza'
  | 'solar_w'
  | 'solar_e'
  | 'solar_plaza'
  | 'pyre_w'
  | 'pyre_e'
  | 'pyre_plaza'
  | 'south_arc_w'
  | 'south_arc_e'
  | 'door_keep'
  | 'door_spire'
  | 'door_forge'
  | 'door_warCollege'
  | 'door_treasury'
  | 'door_masons'
  | 'door_crownward'
  | 'door_orcs'
  | 'door_sylvan'
  | 'door_solar'
  | 'door_pyre'
  | 'south_gate';

const ROAD_NODES: Record<RoadNodeId, Point2D> = {
  // Public Road Junction Nodes (outside all Lv.1-5 building/monument footprints)
  keep_steps: { x: 420, y: 392 },
  spire_plaza: { x: 156, y: 376 },
  forge_plaza: { x: 684, y: 376 },
  terrace_w_mid: { x: 260, y: 378 },
  terrace_e_mid: { x: 580, y: 378 },
  wing_nw_mid: { x: 102, y: 490 },
  wing_ne_mid: { x: 738, y: 490 },
  diag_nw_mid: { x: 305, y: 515 },
  diag_ne_mid: { x: 535, y: 515 },
  warCollege_w: { x: 98, y: 662 },
  warCollege_e: { x: 264, y: 656 },
  warCollege_plaza: { x: 182, y: 666 },
  treasury_w: { x: 300, y: 728 },
  treasury_plaza: { x: 420, y: 732 },
  treasury_e: { x: 540, y: 728 },
  masons_w: { x: 574, y: 660 },
  masons_e: { x: 744, y: 662 },
  masons_plaza: { x: 658, y: 672 },
  outer_w_mid: { x: 84, y: 880 },
  outer_e_mid: { x: 758, y: 880 },
  diag_cw_mid: { x: 335, y: 815 },
  diag_orc_mid: { x: 505, y: 815 },
  crownward_e: { x: 306, y: 912 },
  crownward_plaza: { x: 250, y: 916 },
  orcs_w: { x: 534, y: 912 },
  orcs_plaza: { x: 591, y: 916 },
  inner_sw_mid: { x: 202, y: 1015 },
  inner_se_mid: { x: 640, y: 1015 },
  mid_cw_sol: { x: 335, y: 1015 },
  mid_orc_sol: { x: 506, y: 1015 },
  sylvan_w: { x: 82, y: 1094 },
  sylvan_e: { x: 196, y: 1098 },
  sylvan_plaza: { x: 142, y: 1102 },
  solar_w: { x: 364, y: 1126 },
  solar_e: { x: 478, y: 1126 },
  solar_plaza: { x: 421, y: 1134 },
  pyre_w: { x: 648, y: 1098 },
  pyre_e: { x: 762, y: 1094 },
  pyre_plaza: { x: 704, y: 1102 },
  south_arc_w: { x: 275, y: 1152 },
  south_arc_e: { x: 566, y: 1152 },
  // 12 Leaf Doorway / Gate Destination Nodes
  door_keep: { x: 420, y: 344 },
  door_spire: { x: 160, y: 352 },
  door_forge: { x: 680, y: 352 },
  door_warCollege: { x: 182, y: 638 },
  door_treasury: { x: 420, y: 706 },
  door_masons: { x: 658, y: 638 },
  door_crownward: { x: 250, y: 898 },
  door_orcs: { x: 591, y: 898 },
  door_sylvan: { x: 142, y: 1082 },
  door_solar: { x: 421, y: 1110 },
  door_pyre: { x: 704, y: 1082 },
  south_gate: { x: 420, y: 1295 },
};

const ROAD_EDGE_PAIRS: Array<[RoadNodeId, RoadNodeId]> = [
  ['keep_steps', 'terrace_w_mid'],
  ['terrace_w_mid', 'spire_plaza'],
  ['keep_steps', 'terrace_e_mid'],
  ['terrace_e_mid', 'forge_plaza'],
  ['spire_plaza', 'wing_nw_mid'],
  ['wing_nw_mid', 'warCollege_w'],
  ['warCollege_w', 'warCollege_plaza'],
  ['forge_plaza', 'wing_ne_mid'],
  ['wing_ne_mid', 'masons_e'],
  ['masons_e', 'masons_plaza'],
  ['keep_steps', 'diag_nw_mid'],
  ['diag_nw_mid', 'warCollege_e'],
  ['warCollege_e', 'warCollege_plaza'],
  ['keep_steps', 'diag_ne_mid'],
  ['diag_ne_mid', 'masons_w'],
  ['masons_w', 'masons_plaza'],
  ['warCollege_plaza', 'treasury_w'],
  ['treasury_w', 'treasury_plaza'],
  ['treasury_plaza', 'treasury_e'],
  ['treasury_e', 'masons_plaza'],
  ['warCollege_w', 'outer_w_mid'],
  ['outer_w_mid', 'sylvan_w'],
  ['sylvan_w', 'sylvan_plaza'],
  ['masons_e', 'outer_e_mid'],
  ['outer_e_mid', 'pyre_e'],
  ['pyre_e', 'pyre_plaza'],
  ['treasury_plaza', 'diag_cw_mid'],
  ['diag_cw_mid', 'crownward_e'],
  ['crownward_e', 'crownward_plaza'],
  ['treasury_plaza', 'diag_orc_mid'],
  ['diag_orc_mid', 'orcs_w'],
  ['orcs_w', 'orcs_plaza'],
  ['crownward_plaza', 'inner_sw_mid'],
  ['inner_sw_mid', 'sylvan_e'],
  ['sylvan_e', 'sylvan_plaza'],
  ['orcs_plaza', 'inner_se_mid'],
  ['inner_se_mid', 'pyre_w'],
  ['pyre_w', 'pyre_plaza'],
  ['crownward_plaza', 'mid_cw_sol'],
  ['mid_cw_sol', 'solar_w'],
  ['solar_w', 'solar_plaza'],
  ['orcs_plaza', 'mid_orc_sol'],
  ['mid_orc_sol', 'solar_e'],
  ['solar_e', 'solar_plaza'],
  ['sylvan_plaza', 'south_arc_w'],
  ['south_arc_w', 'solar_plaza'],
  ['solar_plaza', 'south_arc_e'],
  ['south_arc_e', 'pyre_plaza'],
  // Doorways & South Gate (strictly leaf nodes)
  ['door_keep', 'keep_steps'],
  ['door_spire', 'spire_plaza'],
  ['door_forge', 'forge_plaza'],
  ['door_warCollege', 'warCollege_plaza'],
  ['door_treasury', 'treasury_plaza'],
  ['door_masons', 'masons_plaza'],
  ['door_crownward', 'crownward_plaza'],
  ['door_orcs', 'orcs_plaza'],
  ['door_sylvan', 'sylvan_plaza'],
  ['door_solar', 'solar_plaza'],
  ['door_pyre', 'pyre_plaza'],
  ['south_gate', 'solar_plaza'],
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

const ALL_DESTINATION_NODES: RoadNodeId[] = [
  'door_keep',
  'door_spire',
  'door_forge',
  'door_warCollege',
  'door_treasury',
  'door_masons',
  'door_crownward',
  'door_orcs',
  'door_sylvan',
  'door_solar',
  'door_pyre',
  'south_gate',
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
}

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
  private baseShadowCache = new Map<string, HTMLCanvasElement>();
  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private paused = false;

  private readonly worldW = 840;
  private readonly worldH = 1340;

  private camX = 420;
  private camY = 670;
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
  private sparks: UpgradeSpark[] = [];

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
    this.bindEvents();
    this.handleResize();
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private getUnlockedDestinations(): RoadNodeId[] {
    return ALL_DESTINATION_NODES.filter((id) => {
      const fid = DOOR_FACTION_MAP[id];
      return !fid || this.save.unlockedFactions.includes(fid);
    });
  }

  private pickNextUnlockedDestination(excludeId: RoadNodeId): RoadNodeId {
    const candidates = this.getUnlockedDestinations().filter((id) => id !== excludeId);
    if (candidates.length === 0) return excludeId;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  private initVillagers(): void {
    const specs: Array<{
      spriteKey: 'npc_villager_a_walk' | 'npc_villager_b_walk';
      speedPx: number;
      phase: number;
      startNode: RoadNodeId;
      progressFrac: number;
    }> = [
      { spriteKey: 'npc_villager_a_walk', speedPx: 48, phase: 0.0, startNode: 'door_keep', progressFrac: 0.28 },
      { spriteKey: 'npc_villager_b_walk', speedPx: 45, phase: 0.35, startNode: 'door_treasury', progressFrac: 0.45 },
      { spriteKey: 'npc_villager_a_walk', speedPx: 46, phase: 0.65, startNode: 'south_gate', progressFrac: 0.22 },
      { spriteKey: 'npc_villager_b_walk', speedPx: 43, phase: 0.8, startNode: 'door_warCollege', progressFrac: 0.58 },
    ];

    this.npcs = specs.map((spec) => {
      const targetNodeId = this.pickNextUnlockedDestination(spec.startNode);
      const routeNodeIds = findRoadPath(spec.startNode, targetNodeId);
      const route = routeNodeIds.map((id) => ROAD_NODES[id]);
      const routeTotalLen = computeRouteLength(route);
      const routeDist = routeTotalLen * spec.progressFrac;
      const sample = sampleOpenPathByDistance(route, routeDist);

      return {
        spriteKey: spec.spriteKey,
        state: 'walking',
        currentNodeId: spec.startNode,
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
      };
    });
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

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.canvas.style.cursor = 'default';
    window.removeEventListener('resize', this.handleResize);
    if (typeof window !== 'undefined' && window.visualViewport) {
      window.visualViewport.removeEventListener('resize', this.handleResize);
    }
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    if (typeof window !== 'undefined' && window.visualViewport) {
      window.visualViewport.addEventListener('resize', this.handleResize);
    }
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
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

  private getMobileBuildingScale(): number {
    return this.getCssViewport().cssW < 640 ? 1.14 : 1.0;
  }

  private computeCamera(): void {
    const vw = this.canvas.width;
    const vh = this.canvas.height;
    const { cssW } = this.getCssViewport();

    if (cssW < 640) {
      this.zoom = Math.min(vw / 740, vh / 1060);
      const visH = vh / Math.max(0.001, this.zoom);
      const maxPanY = Math.max(0, (1190 - visH) * 0.5);
      this.panOffsetX = 0;
      this.panOffsetY = Math.max(-maxPanY, Math.min(maxPanY, this.panOffsetY));
      this.camX = this.worldW / 2;
      this.camY = 655 + this.panOffsetY;
      return;
    }

    this.zoom = Math.min(vw / 840, vh / 1340);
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
      const nextCost = lv < def.maxLevel ? def.upgradeCosts[lv - 1] : null;
      const affordable = nextCost ? canAfford(this.save.resources, nextCost) : false;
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
    const pillHalfW = Math.max(108, Math.round(mFont * 9), 44 / cssZoom) / 2;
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

  private onPointerDown = (e: PointerEvent): void => {
    if (e.isPrimary === false || this.activePointerId !== null) return;
    this.activePointerId = e.pointerId ?? 0;
    if (e.pointerType === 'touch') {
      this.hoveredBuilding = null;
      this.hoveredMonument = null;
    }
    this.isDragging = true;
    this.dragMoved = false;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.panStartX = this.panOffsetX;
    this.panStartY = this.panOffsetY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch') {
      const world = this.screenToWorld(e.clientX, e.clientY);
      const bHit = this.hitTestBuilding(world.x, world.y);
      const mHit = this.hitTestFactionMonument(world.x, world.y);
      if (bHit && (!mHit || bHit.dist <= mHit.dist)) {
        this.hoveredBuilding = bHit.id;
        this.hoveredMonument = null;
      } else if (mHit) {
        this.hoveredBuilding = null;
        this.hoveredMonument = mHit.id;
      } else {
        this.hoveredBuilding = null;
        this.hoveredMonument = null;
      }
      this.canvas.style.cursor = this.hoveredBuilding || this.hoveredMonument ? 'pointer' : 'default';
    }

    if (!this.isDragging || (e.pointerId ?? 0) !== this.activePointerId) return;
    const dx = e.clientX - this.dragStartX;
    const dy = e.clientY - this.dragStartY;
    if (Math.hypot(dx, dy) > 20) {
      this.dragMoved = true;
      const { cssW, dpr } = this.getCssViewport();
      if (cssW < 640) {
        const visH = this.canvas.height / Math.max(0.001, this.zoom);
        const maxPanY = Math.max(0, (1190 - visH) * 0.5);
        this.panOffsetX = 0;
        this.panOffsetY = Math.max(
          -maxPanY,
          Math.min(maxPanY, this.panStartY - (dy * dpr) / this.zoom)
        );
      } else {
        this.panOffsetX = this.panStartX - (dx * dpr) / this.zoom;
        this.panOffsetY = this.panStartY - (dy * dpr) / this.zoom;
      }
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isDragging || (e.pointerId ?? 0) !== this.activePointerId) return;
    this.isDragging = false;
    this.activePointerId = null;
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
      this.isDragging = false;
      this.dragMoved = false;
      this.activePointerId = null;
    }
  };

  public step(dt: number): void {
    if (dt <= 0) return;
    this.elapsed += dt;

    for (const npc of this.npcs) {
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
    this.drawDepthSortedWorld(ctx);
    this.drawLabelsOverlay(ctx);
    this.drawUpgradeSparks(ctx);
    this.drawClouds(ctx);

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

    // Seamless mirrored meadow continuation above y=0 or below y=1340 on tall portrait viewports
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

  private drawDepthSortedWorld(ctx: CanvasRenderingContext2D): void {
    type DrawItem = { y: number; draw: () => void };
    const items: DrawItem[] = [];

    // 1. Peaceful walking medieval townsfolk NPCs along painted cobblestone paths
    for (const npc of this.npcs) {
      if (npc.state === 'inside') continue;
      items.push({
        y: npc.y + 12,
        draw: () => {
          const anchorY = npc.y + 13 + npc.yOffset;
          ctx.save();
          ctx.globalAlpha = npc.alpha;
          ctx.translate(npc.x, anchorY);
          ctx.scale(npc.scale, npc.scale);
          ctx.translate(-npc.x, -anchorY);

          const sheet = spriteRegistry.get(npc.spriteKey);
          if (sheet && sheet.width >= DEFAULT_VILLAGER_WALK_ANIM.frameCount) {
            drawAnimatedWalkSprite(
              ctx,
              sheet,
              npc.x,
              anchorY,
              46,
              npc.facingLeft,
              npc.anim,
              DEFAULT_VILLAGER_WALK_ANIM
            );
          } else {
            const bob = Math.sin(this.elapsed * 9) * 2;
            ctx.fillStyle = '#48a868';
            ctx.strokeStyle = '#2a1d17';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(npc.x, npc.y + npc.yOffset + bob, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }

          ctx.restore();
        },
      });
    }

    // 3. All 6 Castle Buildings
    const ids = Object.keys(CASTLE_BUILDINGS) as CastleBuildingId[];
    for (const id of ids) {
      const def = CASTLE_BUILDINGS[id];
      const { y } = def.courtyardPos;
      items.push({
        y: y + (id === 'keep' ? 18 : 12),
        draw: () => this.drawSingleBuilding(ctx, id),
      });
    }

    // 4. All 5 Faction Halls / Locked Empty Stone Pads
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
    let drawnHeight = targetBaseWidth;
    let footY = y + targetBaseWidth * 0.1;
    if (sprite && sprite.width > 0) {
      const metric = getBuildingMetric(m.spriteKey, sprite.width);
      const scale = targetBaseWidth / metric.baseFootprintPx;
      const dw = sprite.width * scale;
      const dh = sprite.height * scale;
      drawnHeight = dh;
      const cxNorm = metric.baseCenterNormX ?? metric.anchorNormX;
      const cyNorm = metric.baseCenterNormY ?? Math.max(0.5, metric.anchorNormFootY - 0.08);
      const drawX = x - dw * cxNorm;
      const drawY = y - dh * cyNorm;
      footY = drawY + dh * metric.anchorNormFootY;

      const shadowCanvas = this.getBaseShadowCanvas(sprite, m.spriteKey);
      if (shadowCanvas) {
        const padWorldX = SHADOW_PAD * (dw / sprite.width);
        const padWorldY = SHADOW_PAD * (dh / sprite.height);
        ctx.save();
        ctx.globalAlpha = 0.34;
        ctx.drawImage(
          shadowCanvas,
          drawX + 5 - padWorldX,
          drawY + 3 - padWorldY,
          dw + padWorldX * 2,
          dh + padWorldY * 2
        );
        ctx.restore();
      }

      if (isHovered) {
        this.drawSilhouetteGlow(ctx, sprite, m.spriteKey, m.accentColor, drawX, drawY, dw, dh, 4.5, 0.65);
        this.drawSilhouetteGlow(ctx, sprite, m.spriteKey, '#fff8e7', drawX, drawY, dw, dh, 2.0, 0.4);
      }
      ctx.drawImage(sprite, drawX, drawY, dw, dh);
    } else {
      ctx.fillStyle = m.accentColor;
      ctx.strokeStyle = '#2a1d17';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y - 26, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Subtle orbiting/floating faction mote near top of monument
    const moteAng = this.elapsed * 1.9 + x * 0.02;
    const moteX = x + Math.cos(moteAng) * 18;
    const moteY = footY - drawnHeight * 0.72 + Math.sin(moteAng * 1.4) * 5;
    ctx.save();
    ctx.fillStyle = m.accentColor;
    ctx.globalAlpha = 0.28 + Math.sin(this.elapsed * 4.2 + y) * 0.12;
    ctx.beginPath();
    ctx.arc(moteX, moteY, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff8e7';
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(moteX, moteY, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawSingleBuilding(ctx: CanvasRenderingContext2D, id: CastleBuildingId): void {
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
    let drawnHeight = targetBaseWidth;
    let footY = y + targetBaseWidth * 0.1;
    if (sprite && sprite.width > 0) {
      const metric = getBuildingMetric(spriteKey, sprite.width);
      const scale = targetBaseWidth / metric.baseFootprintPx;
      const dw = sprite.width * scale;
      const dh = sprite.height * scale;
      drawnHeight = dh;
      const cxNorm = metric.baseCenterNormX ?? metric.anchorNormX;
      const cyNorm = metric.baseCenterNormY ?? Math.max(0.5, metric.anchorNormFootY - 0.08);
      const drawX = x - dw * cxNorm;
      const drawY = y - dh * cyNorm;
      footY = drawY + dh * metric.anchorNormFootY;

      const shadowCanvas = this.getBaseShadowCanvas(sprite, spriteKey);
      if (shadowCanvas) {
        const padWorldX = SHADOW_PAD * (dw / sprite.width);
        const padWorldY = SHADOW_PAD * (dh / sprite.height);
        ctx.save();
        ctx.globalAlpha = 0.34;
        ctx.drawImage(
          shadowCanvas,
          drawX + 5 - padWorldX,
          drawY + 3 - padWorldY,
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

      ctx.drawImage(sprite, drawX, drawY, dw, dh);
    } else {
      ctx.fillStyle = '#d4b483';
      ctx.fillRect(x - targetBaseWidth * 0.35, y - 72, targetBaseWidth * 0.7, 72);
    }

    if (id === 'spire' && lv >= 2) {
      const orbY = footY - drawnHeight * 0.74 + Math.sin(this.elapsed * 3.5) * 5;
      ctx.fillStyle = 'rgba(97, 200, 255, 0.35)';
      ctx.beginPath();
      ctx.arc(x, orbY, 14 + lv * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (id === 'forge' && lv >= 2) {
      const spark = (this.elapsed * 24) % 24;
      ctx.fillStyle = `rgba(255, 168, 64, ${1 - spark / 24})`;
      ctx.beginPath();
      ctx.arc(x + 18, footY - drawnHeight * 0.68 - spark, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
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

  private getBaseShadowCanvas(
    sprite: HTMLImageElement,
    spriteKey: string
  ): HTMLCanvasElement | null {
    if (typeof document === 'undefined' || sprite.width <= 0 || sprite.height <= 0) {
      return null;
    }
    const cached = this.baseShadowCache.get(spriteKey);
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

    this.baseShadowCache.set(spriteKey, outCanvas);
    return outCanvas;
  }

  private getBuildingPillY(id: CastleBuildingId, lv: number): number {
    const def = CASTLE_BUILDINGS[id];
    const { y } = def.courtyardPos;
    const isKeep = id === 'keep';
    const mobileScale = this.getMobileBuildingScale();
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
      const { x } = def.courtyardPos;
      const isSelected = this.selectedBuilding === id;
      const nextCost = lv < def.maxLevel ? def.upgradeCosts[lv - 1] : null;
      const affordable = nextCost ? canAfford(this.save.resources, nextCost) : false;

      ctx.font = `bold ${bFont}px system-ui, sans-serif`;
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

      ctx.font = `bold ${mFont}px system-ui, sans-serif`;
      const iconImg = spriteRegistry.get(m.iconKey);
      const hasIcon = Boolean(iconImg && iconImg.width > 0);
      const gap = hasIcon ? 5 : 0;
      const textW = ctx.measureText(m.label).width;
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
      ctx.fillText(m.label, startX + (hasIcon ? iconSize + gap : 0), pillY + mPillH / 2 + 0.5);
    }
  }

  private drawClouds(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    for (let i = 0; i < 5; i++) {
      const cx = ((this.elapsed * (9 + i * 3) + i * 540) % 2700) - 900;
      const cy = 95 + i * 245;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 105, 32, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 52, cy - 10, 68, 26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
