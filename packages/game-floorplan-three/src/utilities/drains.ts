import { DRAIN_BORE, SHAFT_BOARD, SHAFT_ROOM, SLEEVE_CLEARANCE, drainRunOf, sleevesOf } from '@adatechnology/game-floorplan-structure';
import type { DrainShaft, PlumbingPoint } from '@adatechnology/game-floorplan-structure';
import { routingPlanOf } from '../construction-stages/installation-routes.js';
import type { RoutingPlan } from '../construction-stages/installation-routes.js';
import type { Hex, HouseRecord, Kernel, KernelUtilitiesDrains, Shared } from '../kernel-types.js';
import { cutRun, drawnEnds, holdersOf, solidsOf } from './segments.js';
import type { Span, Vec3 } from './segments.js';
import { pipeMass } from './water.js';

/** Where one fixture's drain runs in the house (the planner's, `drainRunOf`). */
export const drainRoute = (plan: RoutingPlan, point: PlumbingPoint): Vec3[] | null => drainRunOf(plan, point)?.points.map((p): Vec3 => [p[0], p[1], p[2]]) ?? null;

/** The white PVC of the sewer's drains (the colour the rough-in stage lays it in). */
const SEWER_COLOR = 0xe8e4dc;
/** The nearest wall or pillar a downpipe is clamped to lies within this of it, metres. */
const CLAMP_REACH = 0.3;
/** The clamp ring of a downpipe's stretch: its top this far under the stretch's top end (never on the end's plane), its height, metres. It shares the pipe's mesh: no draw call of its own. */
const CLAMP_DROP = 0.06;
const CLAMP_HEIGHT = 0.03;
/** A sleeve through a beam: its collar over the beam's top, and how far down into it it is drawn, metres. */
const COLLAR = 0.005;
const COLLAR_DEPTH = 0.02;
const SLEEVE_COLOR = 0x9a9a94;
/** How far the sides of a shaft's boxing go into the wall's render, metres. */
const SHAFT_BITE = 0.002;
const SHAFT_COLOR = 0xe6e2da;
/** The longest board of a shaft's boxing, metres: a gypsum sheet's width; the pipe inside it is cut to the same lengths. */
const SHAFT_PANEL = 1.2;
const CLAMPED_ROLES = new Set(['wall', 'partition', 'column']);

export function installUtilitiesDrains(K: Kernel, shared: Shared): void {
  const { part, pipe, cylBase, cursor } = K;
  const sh = (...a: Parameters<Kernel['sh']>): ReturnType<Kernel['sh']> => K.sh(...a);

  /** What a run is: its id, the points it passes, its bore and colour, the group it is drawn in, the longest stretch it detaches in, and (a downpipe) the wall it is clamped to. */
  type Run = { readonly id: string; readonly points: readonly Vec3[]; readonly diameter: number; readonly color: Hex; readonly group: string; readonly limit: number; readonly clampedTo?: string; readonly clampEvery?: number; readonly shafts?: readonly DrainShaft[] };

  /** A length of a shaft's boxing: a gypsum front and two sides against the wall, round one stretch of its pipe, put up with the render. */
  function boxShaft(id: string, run: string, shaft: DrainShaft, bore: number, floor: number, [low, high]: readonly [number, number]): void {
    const stage = cursor.stage;
    if (shared.ctx.constructionStages) cursor.stage = 'finishes';
    const alongU = shaft.axis === 'u';
    const along = alongU ? shaft.u : shaft.v, axis = alongU ? shaft.v : shaft.u;
    const half = bore / 2 + SHAFT_ROOM;
    const front = axis + shaft.side * half;
    // the sides end a hair inside the wall's face (§13: never on its plane)
    const back = shaft.face - shaft.side * SHAFT_BITE;
    const depth = Math.abs(front - back);
    const height = high - low - 0.004, y = low + 0.002 + height / 2;
    const board = (a: number, across: number, length: number, deep: number): void => {
      K.boxC('plain', alongU ? a : across, y, alongU ? across : a, alongU ? length : deep, height, alongU ? deep : length, SHAFT_COLOR);
    };
    part('drain_shaft', [0, 0, 0], () => {
      board(along, front + shaft.side * (SHAFT_BOARD / 2), half * 2 + SHAFT_BOARD * 2, SHAFT_BOARD);
      for (const end of [-1, 1]) board(along + end * (half + SHAFT_BOARD / 2), (back + front) / 2, SHAFT_BOARD, depth);
    }, { id, run, mass: pipeMass(bore, height), holder: 'ground' }, `f${floor}`);
    cursor.stage = stage;
  }

  /** The pieces of a run: each stretch between cuts (at each slab or wall it crosses, none longer than the limit) is a part of its own, held by the solid it lies in or by the stretch beside it, and joined to the stretches next to it. */
  function layRun(run: Run): void {
    const spans = cutRun(run.points, run.shafts?.length ? Math.min(run.limit, SHAFT_PANEL) : run.limit, solidsOf(shared.ctx.structureIndex));
    if (!spans.length) return;
    const pieceId = (index: number): string => (spans.length > 1 ? `drain:${run.id}:${index}` : `drain:${run.id}`);
    const holders = run.clampedTo ? spans.map(() => run.clampedTo) : holdersOf(spans, pieceId);
    spans.forEach((span: Span, index: number) => {
      // a stretch of a shaft is in its boxing: held by it and hidden in it
      const shaft = !span.host && Math.abs(span.a[1] - span.b[1]) > 1e-3 ? run.shafts?.find((s) => [span.a, span.b].every((end) => Math.abs(end[0] - s.u) < 1e-3 && Math.abs(end[2] - s.v) < 1e-3)) : undefined;
      const storey = shaft?.storeys.find((s) => (span.a[1] + span.b[1]) / 2 > s.y0 && (span.a[1] + span.b[1]) / 2 < s.y1);
      const boxing = storey ? `shaft:${run.id}:${index}` : undefined;
      if (shaft && storey) boxShaft(boxing!, run.id, shaft, run.diameter, storey.floor, [Math.max(storey.y0, Math.min(span.a[1], span.b[1])), Math.min(storey.y1, Math.max(span.a[1], span.b[1]))]);
      const holder = boxing ?? holders[index] ?? 'ground';
      const hosted = run.clampedTo ?? boxing ?? span.host ?? undefined;
      const neighbours = [index - 1].filter((next) => next >= 0 && holder !== pieceId(next) && holders[next] !== pieceId(index)).map(pieceId);
      // (built by stage, a shaft's pipe is seen from the rough-in until the render boxes it in; in a finished house it is as hidden as one in a wall)
      const open = boxing !== undefined && shared.ctx.constructionStages;
      // a plumb stretch inside a wall is laid in a chase cut in its masonry, as the water and the conduits are: seen from the rough-in on
      const plumb = Math.hypot(span.a[0] - span.b[0], span.a[2] - span.b[2]) < 1e-3
      const role = shared.ctx.constructionStages && !run.clampedTo && plumb && span.host ? shared.ctx.structureIndex[span.host]?.role : undefined
      const embedded = role === 'wall' || role === 'partition' ? { embedded: true, bore: run.diameter, routes: [[[...span.a], [...span.b]]] } : open ? { embedded: true, bore: run.diameter } : {}
      const meta = { id: pieceId(index), run: run.id, hidden: hosted !== undefined && !run.clampedTo && !('embedded' in embedded), ...embedded, mass: pipeMass(run.diameter, span.length), holder, ...(hosted ? { hostedIn: hosted } : {}), chain: neighbours };
      const [from, to] = drawnEnds(span, spans[index - 1], spans[index + 1]);
      part('drain_pipe', [0, 0, 0], () => {
        pipe(from, to, run.diameter, run.color);
        if (run.clampEvery && Math.abs(span.a[1] - span.b[1]) > span.length * 0.9) cylBase('plain', span.a[0], span.a[1] - CLAMP_DROP, span.a[2], run.diameter * 0.62, CLAMP_HEIGHT, sh(run.color, 0.7));
      }, meta, run.group);
    });
  }

  /** The sleeves a run goes through the beams in: a collar standing out of each, there from the rough-in until the render (only the house built in stages shows them). */
  function pipeSleeves(run: string, points: readonly Vec3[], bore: number, group: string): void {
    if (!shared.ctx.constructionStages) return;
    const stage = cursor.stage;
    cursor.stage = 'installations';
    sleevesOf(routingPlanOf(shared.ctx.r as HouseRecord).parts ?? [], points, bore).forEach((sleeve, index) => {
      const [x, top, z] = sleeve.at;
      part('pipe_sleeve', [0, 0, 0], () => pipe([x, top - COLLAR_DEPTH, z], [x, top + COLLAR, z], bore + SLEEVE_CLEARANCE * 2, SLEEVE_COLOR), { id: `sleeve:${run}:${index}`, run, sleeves: [sleeve], mass: pipeMass(bore, COLLAR_DEPTH), holder: 'ground', hostedIn: sleeve.part }, group);
    });
    cursor.stage = stage;
  }

  /** The sewer's drains of the finished house: each fixture's run inside the walls and slabs, hidden there until a hole opens where it runs. */
  function sewerDrains(): void {
    const H = (shared.ctx.r as HouseRecord).utilities?.plumbing;
    if (!H) return;
    const plan = routingPlanOf(shared.ctx.r as HouseRecord);
    for (const point of H.points) {
      const bore = DRAIN_BORE[point.kind];
      const laid = drainRunOf(plan, point);
      if (!laid || bore === undefined) continue;
      const points = laid.points.map((p): Vec3 => [p[0], p[1], p[2]]);
      const id = `sewer_${point.id}`, group = `f${Math.max(0, point.floor)}`;
      layRun({ id, points, diameter: bore, color: SEWER_COLOR, group, limit: shared.ctx.segmentLimits.pipe, shafts: laid.shafts });
      pipeSleeves(id, points, bore, group);
    }
  }

  /** The wall or pillar a downpipe at (x, z) runs down: the nearest of its storey's whose box the pipe's axis is within reach of. */
  function wallOf(x: number, z: number, y: number): string | undefined {
    let best: { id: string; distance: number } | undefined;
    for (const part of Object.values(shared.ctx.structureIndex)) {
      if (!CLAMPED_ROLES.has(part.role) || y < part.y0 || y > part.y1) continue;
      const distance = Math.hypot(Math.max(part.aabb[0] - x, 0, x - part.aabb[2]), Math.max(part.aabb[1] - z, 0, z - part.aabb[3]));
      if (distance <= CLAMP_REACH && (!best || distance < best.distance)) best = { id: part.id, distance };
    }
    return best?.id;
  }

  /** The round downpipes the gutters hung: the run down the wall and the shoe, in stretches between clamps, each held by the wall it is clamped to. */
  function downpipes(): void {
    const runs = shared.ctx.gutterInfo?.runs ?? [];
    // the downpipes go up with the gutters they hang from, once the roof is on: never before it
    const stage = cursor.stage;
    if (shared.ctx.constructionStages) cursor.stage = 'roof';
    runs.forEach((run, index) => {
      const top = run.points[0]!;
      const points = run.points.map((p): Vec3 => [p[0]!, p[1]!, p[2]!]);
      const clampedTo = wallOf(top[0]!, top[2]!, top[1]! - 0.5);
      const limit = Number.isFinite(shared.ctx.segmentLimits.pipe) ? Math.min(shared.ctx.segmentLimits.pipe, run.clampEvery) : Infinity;
      layRun({ id: `downpipe_${index}`, points, diameter: run.radius * 2, color: run.color, group: `f${run.f}`, limit, ...(clampedTo ? { clampedTo } : {}), clampEvery: run.clampEvery });
    });
    cursor.stage = stage;
  }

  /** The sleeves of the gas line, where the planner's route goes through a ground beam (plan points [x, z, y]). */
  function gasSleeves(): void {
    for (const item of (shared.ctx.r as HouseRecord).items ?? []) {
      const gas = item.pipe as { readonly route?: readonly (readonly number[])[]; readonly diameterMm?: number } | undefined;
      if (!gas?.route || !gas.diameterMm) continue;
      pipeSleeves(`gas_${item.id}`, gas.route.map((p): Vec3 => [p[0]!, p[2]!, p[1]!]), gas.diameterMm / 1000, 'lot');
    }
  }

  /** Both networks of the finished house; the team's scene (every `visor*` flag) draws neither. */
  function drainPipes(): void {
    if (shared.ctx.visorScene) return;
    sewerDrains();
    gasSleeves();
    downpipes();
  }

  const defined: KernelUtilitiesDrains = { drainPipes };
  Object.assign(K, defined);
}
