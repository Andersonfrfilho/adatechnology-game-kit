import { DRAIN_BORE, SHAFT_BOARD, SHAFT_ROOM, SLEEVE_CLEARANCE, drainRunOf, sleevesOf } from '@adatechnology/game-floorplan-structure';
import type { DrainShaft, PlumbingPoint } from '@adatechnology/game-floorplan-structure';
import { routingPlanOf } from '../construction-stages/installation-routes.js';
import { outsideBoxes } from '../house/solids.js';
import type { Aabb } from '../house/solids.js';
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
/** The room an opening leaves round its sleeve's collar, metres (§13: the concrete's faces never touch the pipe's). */
const OPENING_ROOM = 0.006;
/** How far a board cut round concrete or masonry goes into its box, metres: past the centimetre the box is rounded to, so never on a drawn face's plane. */
const CUT_BITE = 0.008;
/** How far over and under a slab its opening is cut, so that the slab as each stage casts it (seated on its beams) is open there, metres. */
const OPENING_REACH = 0.2;
/** How far the sides of a shaft's boxing go into the wall's render, metres. */
const SHAFT_BITE = 0.002;
const SHAFT_COLOR = 0xe6e2da;
/** The longest board of a shaft's boxing, metres: a gypsum sheet's width; the pipe inside it is cut to the same lengths. */
const SHAFT_PANEL = 1.2;
/** A bracket holding a boxed pipe to its wall or slab: its width along the run, its height (a wall's) or thickness (a hanger's), and how far its end goes in, metres. */
const BRACKET_WIDTH = 0.02;
const BRACKET_HEIGHT = 0.03;
const BRACKET_STRAP = 0.006;
const BRACKET_BITE = 0.004;
/** How far a wall's or a slab's built face may lie from where the run was planned against it, and how far over a ceiling run its slab may be, metres. */
const FACE_SLACK = 0.02;
const HANG_REACH = 0.25;
const WALL_ROLES = new Set(['wall', 'partition']);
const CUT_ROLES = new Set(['wall', 'partition', 'column', 'beam']);
const CLAMPED_ROLES = new Set(['wall', 'partition', 'column']);

export function installUtilitiesDrains(K: Kernel, shared: Shared): void {
  const { part, pipe, cylBase, cursor } = K;
  const sh = (...a: Parameters<Kernel['sh']>): ReturnType<Kernel['sh']> => K.sh(...a);

  /** What a run is: its id, the points it passes, its bore and colour, the group it is drawn in, the longest stretch it detaches in, and (a downpipe) the wall it is clamped to. */
  type Run = { readonly id: string; readonly points: readonly Vec3[]; readonly diameter: number; readonly color: Hex; readonly group: string; readonly limit: number; readonly clampedTo?: string; readonly clampEvery?: number; readonly shafts?: readonly DrainShaft[] };

  /** The boards of one length of a boxing, a piece of the house held by what it is fixed to (its wall, or the slab it hangs under), put up with the render. */
  function boxing(id: string, run: string, boxes: readonly Aabb[], holder: string, mass: number, group: string): void {
    const stage = cursor.stage;
    if (shared.ctx.constructionStages) cursor.stage = 'finishes';
    part('drain_shaft', [0, 0, 0], () => {
      for (const b of boxes) K.boxC('plain', (b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2, b[3] - b[0], b[4] - b[1], b[5] - b[2], SHAFT_COLOR);
    }, { id, run, mass, holder }, group);
    cursor.stage = stage;
  }

  /** A length of a shaft's boxing: a gypsum front and two sides against the wall, round one stretch of its pipe. */
  function shaftBoards(shaft: DrainShaft, bore: number, [low, high]: readonly [number, number]): Aabb[] {
    const alongU = shaft.axis === 'u';
    const along = alongU ? shaft.u : shaft.v, axis = alongU ? shaft.v : shaft.u;
    const half = bore / 2 + SHAFT_ROOM;
    const front = axis + shaft.side * half;
    // the sides end a hair inside the wall's face (§13: never on its plane)
    const back = shaft.face - shaft.side * SHAFT_BITE;
    const board = (a0: number, a1: number, c0: number, c1: number): Aabb =>
      alongU ? [a0, low + 0.002, Math.min(c0, c1), a1, high - 0.002, Math.max(c0, c1)] : [Math.min(c0, c1), low + 0.002, a0, Math.max(c0, c1), high - 0.002, a1];
    return [
      board(along - half - SHAFT_BOARD, along + half + SHAFT_BOARD, front, front + shaft.side * SHAFT_BOARD),
      ...[-1, 1].map((end) => board(along + end * half - (end < 0 ? SHAFT_BOARD : 0), along + end * half + (end > 0 ? SHAFT_BOARD : 0), back, front)),
    ];
  }

  /** The boxes of the house's concrete and masonry of some roles, shrunk so that a board cut round them ends inside them (§13: never on their plane). */
  const solidBoxes = (roles: ReadonlySet<string>): Aabb[] => Object.values(shared.ctx.structureIndex).filter((p) => roles.has(p.role))
    .map((p): Aabb => [p.aabb[0] + CUT_BITE, p.y0, p.aabb[1] + CUT_BITE, p.aabb[2] - CUT_BITE, p.y1, p.aabb[3] - CUT_BITE]);

  /** The wall a shaft stands against between two heights: the one its boxing and its brackets are fixed to. */
  function wallBehind(shaft: DrainShaft, [low, high]: readonly [number, number]): string | undefined {
    const alongU = shaft.axis === 'u';
    const along = alongU ? shaft.u : shaft.v;
    let best: { id: string; overlap: number } | undefined;
    for (const p of Object.values(shared.ctx.structureIndex)) {
      if (!WALL_ROLES.has(p.role)) continue;
      const [x0, z0, x1, z1] = p.aabb;
      const [a0, a1, face] = alongU ? [x0, x1, shaft.side > 0 ? z1 : z0] : [z0, z1, shaft.side > 0 ? x1 : x0];
      const overlap = Math.min(p.y1, high) - Math.max(p.y0, low);
      if (along >= a0 && along <= a1 && Math.abs(face - shaft.face) <= FACE_SLACK && overlap > 0 && (!best || overlap > best.overlap)) best = { id: p.id, overlap };
    }
    return best?.id;
  }

  /** The slab over a level stretch in the open. */
  function slabOver(x: number, y: number, z: number): { readonly id: string; readonly y0: number } | undefined {
    return Object.values(shared.ctx.structureIndex).find((p) => p.role === 'slab' && p.y0 > y && p.y0 - y < HANG_REACH && x >= p.aabb[0] && x <= p.aabb[2] && z >= p.aabb[1] && z <= p.aabb[3]);
  }

  /** True for a stretch that runs level in the open over the ground: a drain hung under a slab. */
  const hung = (a: Vec3, b: Vec3): boolean => Math.abs(a[1] - b[1]) < 1e-3 && a[1] > 0;

  /** The box of a level stretch in plan, `reach` off it all round, between two heights. */
  const round = (a: Vec3, b: Vec3, reach: number, y0: number, y1: number): Aabb => [Math.min(a[0], b[0]) - reach, y0, Math.min(a[2], b[2]) - reach, Math.max(a[0], b[0]) + reach, y1, Math.max(a[2], b[2]) + reach];

  /** The ceiling boxings of a house: what is round every pipe hung in it (no board crosses one) and what is already boxed (no board is laid twice). */
  type Ceiling = { readonly rooms: Aabb[]; readonly laid: Aabb[] };

  /** The boards round one level stretch under its slab: a bottom and, round the outline of the run, two sides up into the slab; clear of the walls. */
  function ceilingBoards(a: Vec3, b: Vec3, bore: number, slabY: number, ceiling: Ceiling): Aabb[] {
    const half = bore / 2 + SHAFT_ROOM, low = a[1] - half - SHAFT_BOARD, top = slabY + SHAFT_BITE;
    const envelope = round(a, b, half + SHAFT_BOARD, low, top);
    const taken = [...solidBoxes(CUT_ROLES), ...ceiling.laid];
    const bottom = outsideBoxes([envelope[0], low, envelope[2], envelope[3], a[1] - half, envelope[5]], taken);
    // what is left of a side against a wall is a sliver inside its render, never a board of its own
    const sides = outsideBoxes([envelope[0], a[1] - half, envelope[2], envelope[3], top, envelope[5]], [...taken, ...ceiling.rooms]).filter((s) => Math.min(s[3] - s[0], s[5] - s[2]) >= SHAFT_BOARD - 1e-6 && Math.max(s[3] - s[0], s[5] - s[2]) > SHAFT_BOARD + 1e-3);
    ceiling.laid.push(envelope);
    return [...bottom, ...sides];
  }

  /** The pieces of a run: each stretch between cuts (at each slab or wall it crosses, none longer than the limit) is a part of its own, held by the solid it lies in or by the stretch beside it, and joined to the stretches next to it. */
  function layRun(run: Run, ceiling: Ceiling = { rooms: [], laid: [] }): void {
    const spans = cutRun(run.points, run.shafts?.length ? Math.min(run.limit, SHAFT_PANEL) : run.limit, solidsOf(shared.ctx.structureIndex));
    if (!spans.length) return;
    const pieceId = (index: number): string => (spans.length > 1 ? `drain:${run.id}:${index}` : `drain:${run.id}`);
    const holders = run.clampedTo ? spans.map(() => run.clampedTo) : holdersOf(spans, pieceId);
    let hanging: string | undefined;
    spans.forEach((span: Span, index: number) => {
      const boxId = `shaft:${run.id}:${index}`, group = run.group;
      let boxed: string | undefined, fixedTo: string | undefined, bracket: (() => void) | undefined;
      // a stretch of a shaft is in its boxing, against its wall; a level one over the ground hangs in a boxing under its slab
      const shaft = !span.host && Math.abs(span.a[1] - span.b[1]) > 1e-3 ? run.shafts?.find((s) => [span.a, span.b].every((end) => Math.abs(end[0] - s.u) < 1e-3 && Math.abs(end[2] - s.v) < 1e-3)) : undefined;
      const middle = [0, 1, 2].map((k) => (span.a[k]! + span.b[k]!) / 2) as unknown as Vec3;
      const storey = shaft?.storeys.find((s) => middle[1] > s.y0 && middle[1] < s.y1);
      if (shaft && storey) {
        const heights = [Math.max(storey.y0, Math.min(span.a[1], span.b[1])), Math.min(storey.y1, Math.max(span.a[1], span.b[1]))] as const;
        fixedTo = wallBehind(shaft, heights);
        boxed = boxId;
        boxing(boxId, run.id, shaftBoards(shaft, run.diameter, heights), fixedTo ?? 'ground', pipeMass(run.diameter, heights[1] - heights[0]), `f${storey.floor}`);
        bracket = () => {
          const alongU = shaft.axis === 'u';
          const y = Math.max((heights[0] + heights[1]) / 2, heights[1] - CLAMP_DROP);
          const from = alongU ? shaft.v : shaft.u, to = shaft.face - shaft.side * BRACKET_BITE;
          K.boxC('plain', alongU ? shaft.u : (from + to) / 2, y, alongU ? (from + to) / 2 : shaft.v, alongU ? BRACKET_WIDTH : Math.abs(from - to), BRACKET_HEIGHT, alongU ? Math.abs(from - to) : BRACKET_WIDTH, sh(run.color, 0.7));
        };
      } else if (run.shafts && !span.host && hung(span.a, span.b)) {
        const slab = slabOver(middle[0], middle[1], middle[2]);
        if (slab) {
          fixedTo = slab.id;
          const boards = ceilingBoards(span.a, span.b, run.diameter, slab.y0, ceiling);
          if (boards.length) {
            boxing(boxId, run.id, boards, slab.id, pipeMass(run.diameter, span.length), group);
            hanging = boxId;
          }
          boxed = hanging;
          const alongX = Math.abs(span.a[0] - span.b[0]) > Math.abs(span.a[2] - span.b[2]);
          const rise = slab.y0 + BRACKET_BITE - middle[1];
          bracket = () => K.boxC('plain', middle[0], middle[1] + rise / 2, middle[2], alongX ? BRACKET_WIDTH : BRACKET_STRAP, rise, alongX ? BRACKET_STRAP : BRACKET_WIDTH, sh(run.color, 0.7));
        }
      } else if (run.shafts && !span.host && Math.abs(span.a[1] - span.b[1]) > 1e-3) {
        // the drop from a slab's opening into the run hung under it is inside that run's boxing
        const next = [index + 1, index - 1].find((k) => spans[k] && !spans[k]!.host && hung(spans[k]!.a, spans[k]!.b));
        const slab = next === undefined ? undefined : slabOver(middle[0], Math.min(span.a[1], span.b[1]), middle[2]);
        if (slab) { fixedTo = slab.id; boxed = `shaft:${run.id}:${next}`; }
      }
      const holder = fixedTo ?? holders[index] ?? 'ground';
      const hosted = run.clampedTo ?? boxed ?? span.host ?? undefined;
      const neighbours = [index - 1].filter((next) => next >= 0 && holder !== pieceId(next) && holders[next] !== pieceId(index)).map(pieceId);
      // (built by stage, a shaft's pipe is seen from the rough-in until the render boxes it in; in a finished house it is as hidden as one in a wall)
      const open = boxed !== undefined && shared.ctx.constructionStages;
      // a plumb stretch inside a wall is laid in a chase cut in its masonry, as the water and the conduits are: seen from the rough-in on
      const plumb = Math.hypot(span.a[0] - span.b[0], span.a[2] - span.b[2]) < 1e-3
      const role = shared.ctx.constructionStages && !run.clampedTo && plumb && span.host ? shared.ctx.structureIndex[span.host]?.role : undefined
      const embedded = role === 'wall' || role === 'partition' ? { embedded: true, bore: run.diameter, routes: [[[...span.a], [...span.b]]] } : open ? { embedded: true, bore: run.diameter } : {}
      const meta = { id: pieceId(index), run: run.id, hidden: hosted !== undefined && !run.clampedTo && !('embedded' in embedded), ...embedded, mass: pipeMass(run.diameter, span.length), holder, ...(hosted ? { hostedIn: hosted } : {}), chain: neighbours };
      const [from, to] = drawnEnds(span, spans[index - 1], spans[index + 1]);
      part('drain_pipe', [0, 0, 0], () => {
        pipe(from, to, run.diameter, run.color);
        bracket?.();
        if (run.clampEvery && Math.abs(span.a[1] - span.b[1]) > span.length * 0.9) cylBase('plain', span.a[0], span.a[1] - CLAMP_DROP, span.a[2], run.diameter * 0.62, CLAMP_HEIGHT, sh(run.color, 0.7));
      }, meta, group);
    });
  }

  /**
   * The sleeves a run goes through the concrete in: a collar standing out of each. The one in a slab lines the opening left in it and is part of every house; the
   * one in a beam shows from the rough-in until the render (only the house built in stages shows it).
   */
  function pipeSleeves(run: string, points: readonly Vec3[], bore: number, group: string): void {
    const stage = cursor.stage;
    if (shared.ctx.constructionStages) cursor.stage = 'installations';
    const built = routingPlanOf(shared.ctx.r as HouseRecord).parts ?? [];
    sleevesOf(built, points, bore).forEach((sleeve, index) => {
      const [x, top, z] = sleeve.at;
      const slab = built.some((p) => p.id === sleeve.part && p.role === 'slab');
      if (!slab && !shared.ctx.constructionStages) return;
      if (slab) {
        const half = sleeve.bore / 2 + OPENING_ROOM;
        shared.ctx.slabOpenings.push([x - half, sleeve.y0 - OPENING_REACH, z - half, x + half, sleeve.y1 + OPENING_REACH, z + half]);
      }
      part('pipe_sleeve', [0, 0, 0], () => pipe([x, top - COLLAR_DEPTH, z], [x, top + COLLAR, z], bore + SLEEVE_CLEARANCE * 2, SLEEVE_COLOR), { id: `sleeve:${run}:${index}`, run, sleeves: [sleeve], mass: pipeMass(bore, COLLAR_DEPTH), holder: slab && shared.ctx.structureIndex[sleeve.part] ? sleeve.part : 'ground', hostedIn: sleeve.part }, group);
    });
    cursor.stage = stage;
  }

  /** The sewer's drains of the finished house: each fixture's run inside the walls and slabs, hidden there until a hole opens where it runs. */
  function sewerDrains(): void {
    const H = (shared.ctx.r as HouseRecord).utilities?.plumbing;
    if (!H) return;
    const plan = routingPlanOf(shared.ctx.r as HouseRecord);
    const runs = H.points.flatMap((point) => {
      const bore = DRAIN_BORE[point.kind], laid = drainRunOf(plan, point);
      return laid && bore !== undefined ? [{ point, bore, laid }] : [];
    });
    // the room round every pipe hung under a slab, known before any board is laid
    const ceiling: Ceiling = { rooms: runs.flatMap(({ bore, laid }) => laid.points.slice(1).flatMap((b, i) => {
      const a = laid.points[i]!, half = bore / 2 + SHAFT_ROOM;
      return hung(a, b) ? [round(a, b, half, a[1] - half, a[1] + HANG_REACH)] : [];
    })), laid: [] };
    for (const { point, bore, laid } of runs) {
      const points = laid.points.map((p): Vec3 => [p[0], p[1], p[2]]);
      const id = `sewer_${point.id}`, group = `f${Math.max(0, point.floor)}`;
      layRun({ id, points, diameter: bore, color: SEWER_COLOR, group, limit: shared.ctx.segmentLimits.pipe, shafts: laid.shafts }, ceiling);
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
