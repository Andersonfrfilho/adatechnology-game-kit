/* eslint-disable @typescript-eslint/no-unused-vars -- port of the team's closure: dead locals and shapes stay as delivered */
import { MATERIALS, assemblyPart, getAssembly } from '@adatechnology/game-destruction';
import { partShapeSize } from '@adatechnology/game-contracts';
import { CAGED_ROLES, DENSITY, MEMBER_CAGE, cageResidualCapacity, toDestructibleSpec, withWindowApertures } from '@adatechnology/game-floorplan-structure';
import type * as THREE_NS from 'three';
import type { DestructibleSpecOptions, Opening, Sleeve, StructurePart, Support } from '@adatechnology/game-floorplan-structure';
import type { PartAperture, PartSpec } from '@adatechnology/game-contracts';
import type { HoldOn, HouseRecord, Kernel, PieceAperture, PieceRecord, Shared } from '../kernel-types.js';
import type { HouseStructure, HouseStructurePart, HouseSupport, StructureMeshItem } from './types.js';
import { HOLD_TOUCH, groundJointStrength, standsOnGround } from './hold.js';
import { panelViewOf } from './panels.js';
import type { TimberBar } from '../construction-stages/roof-framing-stage.js';

/** Roles of the house's parts a piece hangs on (`holdOn: 'wall'`); the lot's walls (pieces tagged `wall`) hold too. */
const WALL_ROLES = new Set(['wall', 'partition', 'column']);
/** What a piece hangs on when no wall is in reach: a beam or a slab over it. */
const SPAN_ROLES = new Set(['beam', 'slab']);
/** What a fitting hung from the ceiling may hang from. */
const OVERHEAD_ROLES = new Set(['slab', 'beam', 'roof']);
/** Steel gauge of a gate leaf (m): the sheet and the wall of its frame tube. Without it a leaf reads as a solid block as deep as its box, which no round gets through. */
const GATE_STEEL = 0.0015
/** Metres between a hung piece and what holds it (a gate leaf's hinge pin, a mailbox door in its box): no farther than that. */
const HOLD_REACH = 0.2;
/** A shower's door hangs on its enclosure, fixed to the bathroom wall at most this far from the door. */
const SHOWER_DOOR_REACH = 1;
/** Metres from a frame a patch's tiles on another roof plane may lie and still rest on it (as the structure lays a patch on the frames it touches). */
const PORTION_REACH = 0.05;
/** Metres of the slab a piece drawn as one face (a gable end) is: a prism of its outline, never the box round it. */
const FACE_THICKNESS = 0.02;
/** The line a piece is drawn round and how far out (a cap), or the middle line of a sawn timber with its section (`TimberBar`). */
type PieceBar = { readonly from: readonly number[]; readonly to: readonly number[]; readonly radius: number } | TimberBar;
/** Points a side a roof patch samples the drawn roof at, to lay itself on the tiles (`onDrawnRoof`). */
const DRAWN_SAMPLES = 5;
/** The finishes the house lays as a coat of plaster (a rendered face, its roughcast): a masonry or concrete part drawn with one is covered with it. */
const COAT_FINISHES = new Set(['plaster', 'roughcast']);
/** The assembly whose coat a rendered face is (the house's plastered brick wall): one coat for the walls and for the pillars, beams and slabs drawn rendered like them. */
const RENDERED_ASSEMBLY = 'brick_wall_plastered';
const MASONRY = new Set(MATERIALS.filter(m => m.tags?.includes('masonry')).map(m => m.id));

export function installDestructionPieces(K: Kernel, shared: Shared): void {
  const { THREE, floorAtY, pieceRecord } = K;
      // ====================== destruction: house.structure and the adapter to the game-destruction SDK (cfg.destruction) ======================
      // The meshes carry userData.destructionMaterial / destructionPart / structuralRole (and destructionParts + ranges on merged meshes).
      // house.structure describes the pieces; house.destruction registers the house in the `cfg.destruction` world (createDestruction) on first need and listens to its
      // events: fracture hides the piece and releases shards, collapse brings the piece down, leak empties the water tank. Whoever steps the world (world.update(dt)) is the app.
  shared.destructionSeq = 0;
  const FRAGMENT_COLOR: Record<string, number> = { brick: 0xa8553a, concrete: 0x9a9a96, plaster: 0xd8d4c8, ceramic: 0xb4623e, glass: 0xaecfd8, tempered_glass: 0xaecfd8, wood_soft: 0xb08a58, wood_hard: 0x7a5434, plywood: 0xb89a6a, mdf: 0xb89a6a, steel: 0x8a8e92, aluminium: 0xb8bcc0, plastic: 0x2f6aa8, copper: 0xb87333, stone: 0x8a8a84, fabric: 0xcfc4a8 };
  const FRAGMENT_GEO = new THREE.BoxGeometry(1, 1, 1), FRAGMENT_MAT: Record<string, THREE_NS.MeshLambertMaterial> = {};
  const fragmentMaterial = (m: string) => FRAGMENT_MAT[m] || (FRAGMENT_MAT[m] = new THREE.MeshLambertMaterial({ color: FRAGMENT_COLOR[m] != null ? FRAGMENT_COLOR[m] : 0x8a8a84 }));
  function markGroups(r: HouseRecord, root: THREE_NS.Group, parts: Record<string, unknown>) { // pieces that are loose groups (doors, water tank, gas cylinder, pipes in the wall, gates, panels): userData on the meshes + record
        const tagObject = (id: string, objs: (THREE_NS.Object3D | null | undefined)[], mat: string, role: string | null, extra: Record<string, unknown>) => {
          objs = objs.filter(Boolean); if (!objs.length) return; const pc = pieceRecord(id, mat, role, extra); shared.ctx.pieceObjects.set(id, objs as THREE_NS.Object3D[]);
          for (const o of objs as THREE_NS.Object3D[]) o.traverse(m => { if (!(m as THREE_NS.Mesh).isMesh) return; const u = m.userData; u.destructionPart = id; u.destructionMaterial = mat; if (role) u.structuralRole = role; if (pc.contains) u.destructionContains = pc.contains; if (pc.explodes) u.destructionExplodes = pc.explodes; });
        };
        for (const fo of shared.ctx.leaves) { const pr = r.doors.find(p => p.id === fo.id); tagObject('door:' + fo.id, fo.gs, fo.type === 'steel' ? 'steel' : (pr && pr.exterior) ? 'wood_hard' : 'mdf', null, { floor: fo.floor, mass: fo.type === 'steel' ? 60 : 18, tags: ['door'] }); }
        const cap = r.utilities!.plumbing ? +r.utilities!.plumbing.capacityL || 0 : 0;
        for (const [id, g] of Object.entries(shared.ctx.parts || {})) {
          const tp = g.userData.part;
          if (tp === 'water_tank') { const e = shared.ctx.structureIndex.water_tank, L = cap || (g.userData.volume ? Math.round(g.userData.volume * 1000) : 0); tagObject('water_tank', [g], 'plastic', e ? e.role : null, { floor: e ? e.floor : 0, contains: L ? { fluid: 'water', liters: L } : undefined, mass: e ? e.mass : 25, thickness: 0.004, fill: 0.05, tags: ['tank'] }); }
          else if (tp === 'gas_cylinder') tagObject(id, [g], 'steel', null, { holdOn: 'floor', holdJoint: 'resting', mass: 11, form: 'cylinder', thickness: 0.003, fill: 0.03, contains: { fluid: 'gas', liters: 13, pressurized: true }, explodes: { energy: 120000, radius: 5, atC: 300 }, tags: ['gas_bottle'] });
          else if (tp === 'wall_pipe') tagObject(id, [g], 'plastic', null, { mass: g.userData.mass ?? 3, tags: ['pipe'], ...(g.userData.holder ? { holder: g.userData.holder } : {}), ...(g.userData.chain ? { chain: g.userData.chain } : {}), ...(g.userData.hostedIn ? { hostedIn: g.userData.hostedIn } : {}) });
          else if (tp === 'drain_pipe') tagObject(id, [g], 'plastic', null, { mass: g.userData.mass ?? 1, tags: ['pipe', 'drain'], run: g.userData.run, holder: g.userData.holder, chain: g.userData.chain, ...(g.userData.hostedIn ? { hostedIn: g.userData.hostedIn } : {}) });
          else if (tp === 'pipe_sleeve') tagObject(id, [g], 'plastic', null, { mass: g.userData.mass ?? 1, tags: ['pipe'], run: g.userData.run, sleeves: g.userData.sleeves, holder: g.userData.holder, hostedIn: g.userData.hostedIn });
          else if (tp === 'drain_shaft') tagObject(id, [g], 'plaster', null, { mass: g.userData.mass ?? 8, tags: ['shaft'], holder: g.userData.holder });
          else if (tp === 'shower_door') tagObject(id, [g], 'tempered_glass', null, { holdOn: 'wall', holdJoint: 'hinge', holdReach: SHOWER_DOOR_REACH, mass: 25 });
          else if (tp === 'gate_leaf' || tp === 'mailbox_door') tagObject(id, [g], 'steel', null, { holdOn: 'wall', holdJoint: 'hinge', mass: 30, thickness: GATE_STEEL });
        }
        for (const def of shared.inter.defs.values()) { if (!def.outer) continue;
          // a gate's leaf hangs on what `lot/gates` says it needs (the Visor's on the wall beside it); a part of its opener is fixed to its pillar
          const hung = def.gate && shared.ctx.gateHangs?.get(def.gate.id);
          if (def.kind === 'linkage') tagObject(def.name, [def.outer], 'steel', null, { holder: def.holder, holdJoint: 'hinge', mass: 4, tags: ['gate_opener'] });
          else if (/^gate/.test(def.kind)) tagObject(def.name, [def.outer], 'steel', null, { ...(hung ? { hungOn: hung } : { holdOn: 'wall' }), holdJoint: def.kind === 'gate_sliding' ? 'slide' : 'hinge', mass: 80, thickness: GATE_STEEL, tags: ['gate'] }); else if (def.kind === 'swing' || def.kind === 'drawer') tagObject(def.name, [def.outer], 'mdf', null, { holdOn: 'floor', holdJoint: def.kind === 'drawer' ? 'slide' : 'hinge', mass: 6 }); }
      }
  /**
   * A patch of a pitched roof's covering laid where the house draws its tiles: the structure lays it on its own slope (its pitch, from the plate), and the
   * house's covers rise from their own eave at their own pitch, hipped or gabled (`roofRects`, `roofHeightAt`). The patch keeps its slab (thickness, mass) and
   * is fitted to the drawn planes over its plan: its top is the tiles, so a ray, a blast or a fragment meets it there. A patch with no cover over most of its
   * plan keeps the structure's slope.
   */
  function onDrawnRoof(sp: PartSpec, pc: HouseStructurePart): PartSpec {
    // (a covering's patch only: a rafter laid on its slope is under the tiles, never fitted onto them)
    if (!pc.slope || pc.role !== 'roof' || sp.shape.kind !== 'box') return sp;
    const [u0, v0, u1, v1] = pc.aabb, n = DRAWN_SAMPLES, inset = 0.01, samples: [number, number, number][] = [];
    // (only the covers of its own storey: a lower storey's cover under the patch is not where its tiles are)
    const heightAt = (u: number, v: number): number | null => K.roofHeightAt(u, v, pc.floor);
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
      const u = u0 + inset + ((u1 - u0 - 2 * inset) * i) / (n - 1), v = v0 + inset + ((v1 - v0 - 2 * inset) * k) / (n - 1), y = heightAt(u, v);
      if (y != null) samples.push([u, y, v]);
    }
    if (samples.length < (n * n) / 2) return sp;
    // the plane y = c + a (u - cu) + b (v - cv) through the drawn heights (least squares), and how far the drawn planes stand off it (a hip or valley inside the patch)
    // (about the samples' own middle: a patch reaching past the eave has no drawn height there)
    const cu = samples.reduce((t, s) => t + s[0], 0) / samples.length, cv = samples.reduce((t, s) => t + s[2], 0) / samples.length;
    let suu = 0, suv = 0, svv = 0, suy = 0, svy = 0, sy = 0;
    for (const [u, y, v] of samples) { const du = u - cu, dv = v - cv; suu += du * du; suv += du * dv; svv += dv * dv; suy += du * y; svy += dv * y; sy += y; }
    const c = sy / samples.length, det = suu * svv - suv * suv;
    const a = det > 1e-12 ? (suy * svv - svy * suv) / det : 0, b = det > 1e-12 ? (svy * suu - suy * suv) / det : 0;
    let low = Infinity, high = -Infinity;
    for (const [u, y, v] of samples) { const r = y - (c + a * (u - cu) + b * (v - cv)); low = Math.min(low, r); high = Math.max(high, r); }
    const normal = new THREE.Vector3(-a, 1, -b).normalize(), cos = normal.y, slab = Math.min(...sp.shape.size);
    // across the slope: from the lowest drawn plane to the highest one plus the covering laid on it
    const bottom = low * cos, top = high * cos + slab;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal), inverse = q.clone().invert();
    const centre = new THREE.Vector3(cu, c, cv).addScaledVector(normal, (bottom + top) / 2);
    let halfX = 0, halfZ = 0;
    for (const [u, v] of [[u0, v0], [u1, v0], [u0, v1], [u1, v1]] as const) {
      const local = new THREE.Vector3(u, c + a * (u - cu) + b * (v - cv), v).sub(centre).applyQuaternion(inverse);
      halfX = Math.max(halfX, Math.abs(local.x)); halfZ = Math.max(halfZ, Math.abs(local.z));
    }
    const euler = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    return { ...sp, shape: { kind: 'box', size: [2 * halfX, top - bottom, 2 * halfZ] }, position: [centre.x, centre.y, centre.z], rotation: [euler.x, euler.y, euler.z] };
  }
  /**
   * A piece drawn round a line (a ridge cap: the square bar inside it) or a stretch of sawn timber (its section, `across` level): a box turned along the line, so
   * none of its box is air nor the box round a sloping line.
   */
  function alongBar(sp: PartSpec, bar: PieceBar): PartSpec {
    const a = new THREE.Vector3(bar.from[0], bar.from[1], bar.from[2]), b = new THREE.Vector3(bar.to[0], bar.to[1], bar.to[2]), run = b.clone().sub(a), length = run.length();
    run.normalize();
    const centre = a.add(b).multiplyScalar(0.5);
    if (!('across' in bar)) {
      const euler = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), run), 'XYZ');
      const side = bar.radius * Math.SQRT2;
      return { ...sp, shape: { kind: 'box', size: [side, length, side] }, position: [centre.x, centre.y, centre.z], rotation: [euler.x, euler.y, euler.z] };
    }
    // the timber's own axes: across it (level), along it, and square to both (its depth)
    const across = new THREE.Vector3(bar.across[0], bar.across[1], bar.across[2]).normalize(), deep = new THREE.Vector3().crossVectors(across, run).normalize();
    const euler = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, run, deep), 'XYZ');
    return { ...sp, shape: { kind: 'box', size: [bar.width, length, bar.depth] }, position: [centre.x, centre.y, centre.z], rotation: [euler.x, euler.y, euler.z] };
  }
  /**
   * A patch's tiles on one drawn roof plane (`roofPortions`) as the slab they are: a prism whose outline is that plane's polygon cut to the patch, laid on the
   * plane, the covering's thickness over it. A ray, a blast or a fragment meets it on its tiles and nowhere else: never over the other plane past a hip.
   */
  function onDrawnPlane(sp: PartSpec, pts: readonly (readonly number[])[], slab: number): PartSpec {
    const n = pts.length;
    // the plane's normal from the whole polygon (Newell, as the tiles are drawn), up
    let nx = 0, ny = 0, nz = 0; for (let i = 0; i < n; i++) { const p = pts[i]!, q = pts[(i + 1) % n]!; nx += (p[1]! - q[1]!) * (p[2]! + q[2]!); ny += (p[2]! - q[2]!) * (p[0]! + q[0]!); nz += (p[0]! - q[0]!) * (p[1]! + q[1]!); }
    const up = new THREE.Vector3(nx, ny, nz).normalize(); if (up.y < 0) up.negate();
    // across the slope along the eave (level), up the slope, and the plane's normal as the prism's y
    const along = new THREE.Vector3().crossVectors(up, new THREE.Vector3(0, 1, 0)); if (along.lengthSq() < 1e-12) along.set(1, 0, 0); along.normalize();
    const rising = new THREE.Vector3().crossVectors(along, up);
    const o = pts[0]!, d = new THREE.Vector3(), flat: [number, number][] = [];
    for (const p of pts) { d.set(p[0]! - o[0]!, p[1]! - o[1]!, p[2]! - o[2]!); const x = d.dot(along), z = d.dot(rising), last = flat[flat.length - 1]; if (!last || Math.hypot(x - last[0], z - last[1]) > 1e-6) flat.push([x, z]); }
    if (flat.length > 1 && Math.hypot(flat[0]![0] - flat[flat.length - 1]![0], flat[0]![1] - flat[flat.length - 1]![1]) <= 1e-6) flat.pop();
    const xs = flat.map(p => p[0]), zs = flat.map(p => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const centre = new THREE.Vector3(o[0], o[1], o[2]).addScaledVector(along, cx).addScaledVector(rising, cz).addScaledVector(up, slab / 2);
    const euler = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, up, rising), 'XYZ');
    return { ...sp, shape: { kind: 'prism', outline: flat.map(([x, z]) => [x - cx, z - cz] as [number, number]), height: slab }, position: [centre.x, centre.y, centre.z], rotation: [euler.x, euler.y, euler.z] };
  }
  /** The opening a piece declares in plan coordinates (the glass of a frame, the bay of a grille) as the `aperture` of its part, about the part's centre. */
  function apertureOf(sp: PartSpec, ap: PieceAperture | undefined): PartAperture | null {
    if (!ap || sp.shape.kind !== 'box') return null;
    const size = sp.shape.size, depth = ap.alongU ? 2 : 0;
    // the part is thinnest across the window, or the world would read the opening on another face
    if (size[depth] > Math.min(size[ap.alongU ? 0 : 2], size[1])) return null;
    const out: PartAperture = { size: [ap.b - ap.a, ap.y1 - ap.y0], offset: [(ap.a + ap.b) / 2 - sp.position[ap.alongU ? 0 : 2], (ap.y0 + ap.y1) / 2 - sp.position[1]] };
    if (ap.bars) out.bars = { axis: 0, spacing: ap.bars.spacing, width: ap.bars.width };
    return out;
  }

  /**
   * The patches of a slope whose tiles the house draws on more than one roof plane (a hip or a valley crosses them, `roofPortions`): the tiles on each other plane
   * are a patch of their own, of the same covering, weighing its share of the patch's tiles by area and resting on the frames under it that held the patch. The
   * patch keeps the plane with the most of its tiles (its box stays the structure's, its weight is its share).
   */
  function portionParts(byId: Map<string, HouseStructurePart>, supports: HouseSupport[], meshes: Map<string, StructureMeshItem[]>): HouseStructurePart[] {
    const out: HouseStructurePart[] = [];
    for (const [id, list] of shared.ctx.roofPortions ?? []) {
      const patch = byId.get(id); if (!patch || !patch.slope || list.length < 2) continue;
      const total = list.reduce((t, p) => t + p.area, 0), mass = patch.mass, held = supports.filter(a => a.part === id);
      // the covering's own depth over the slope, plumb (the patch spans its row of the slope and this)
      const run = patch.slope.axis === 'v' ? patch.aabb[3] - patch.aabb[1] : patch.aabb[2] - patch.aabb[0], laid = Math.max(0, patch.y1 - patch.y0 - run * Math.tan((patch.slope.pitch * Math.PI) / 180));
      for (const portion of list) {
        const share = portion.area / total;
        const outline = portion.pts.map(q => [q[0]!, q[2]!] as [number, number]);
        if (portion.record.id === id) { patch.mass = Math.max(0.1, mass * share); patch.outline = outline; continue; }
        const xs = portion.pts.map(q => q[0]), ys = portion.pts.map(q => q[1]), zs = portion.pts.map(q => q[2]);
        const part = Object.assign({}, patch, { id: portion.record.id, aabb: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], y0: Math.min(...ys), y1: Math.max(...ys) + laid, mass: Math.max(0.1, mass * share), outline, meshes: (meshes.get(portion.record.id) || []).length }) as HouseStructurePart;
        // the frames under it of those that held the patch (all of them when none is under it alone)
        const under = held.filter(a => { const on = byId.get(a.on); return !!on && on.aabb[0] <= part.aabb[2] + PORTION_REACH && part.aabb[0] <= on.aabb[2] + PORTION_REACH && on.aabb[1] <= part.aabb[3] + PORTION_REACH && part.aabb[1] <= on.aabb[3] + PORTION_REACH; });
        for (const a of under.length ? under : held) supports.push(Object.assign({}, a, { part: part.id }));
        out.push(part);
      }
    }
    return out;
  }

  function assembleStructure(r0: HouseRecord, root: THREE_NS.Group): HouseStructure {
        const E0 = r0.structure || { parts: [], supports: [], levels: [], elevation: 0 }, meshes = new Map<string, StructureMeshItem[]>(), add = (id: string, it: StructureMeshItem) => { let l = meshes.get(id); if (!l) meshes.set(id, l = []); l.push(it); };
        // a door, drawer or gate left open is measured shut, where its hinge or slide holds it (as the gates are measured, interaction/fittings)
        const opened = [...shared.inter.defs.values()].filter(def => def.t !== 0 && def.inner).map(def => ({ def, t: def.t }));
        for (const { def } of opened) { def.t = 0; K.applyPiece(def); }
        root.updateMatrixWorld(true);
        // the node each moving piece turns or slides by, as it stands now that the piece is measured: when it moves, its part in the world goes with it (`HouseDestruction.pose`)
        const rest = new Map<string, { node: THREE_NS.Object3D; rest: THREE_NS.Matrix4 }>(), restOf = (id: string, node: THREE_NS.Object3D | null | undefined): void => { if (node && shared.ctx.pieceObjects.has(id)) rest.set(id, { node, rest: shared.ctx.unitInverse.clone().multiply(node.matrixWorld) }); };
        for (const fo of shared.ctx.leaves) restOf('door:' + fo.id, fo.gs[0] as THREE_NS.Object3D | undefined);
        for (const def of shared.inter.defs.values()) if (def.outer && def.inner) restOf(def.name, def.inner);
        shared.ctx.pieceRest = rest;
        root.traverse(o0 => { const o = o0 as THREE_NS.Mesh; if (o.isMesh && o.userData.ranges) { const nv = o.geometry.attributes.position.count; for (const f of o.userData.ranges) add(f.id, { mesh: o, v0: f.v0, v1: f.v1, i0: f.i0, i1: f.i1, whole: f.v0 === 0 && f.v1 === nv }); } });
        for (const [id, objs] of shared.ctx.pieceObjects) for (const o of objs) add(id, { obj: o });
        const box3 = (id: string) => { const b = new THREE.Box3(), v = new THREE.Vector3();
          for (const it of meshes.get(id) || []) {
            if (it.obj) { const bb = new THREE.Box3().setFromObject(it.obj); if (!bb.isEmpty()) for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) b.expandByPoint(v.set(x, y, z).applyMatrix4(shared.ctx.unitInverse)); }
            else { const P = it.mesh.geometry.attributes.position.array; for (let k = it.v0; k < it.v1; k++) b.expandByPoint(v.set(P[k * 3], P[k * 3 + 1], P[k * 3 + 2])); }
          }
          return b.isEmpty() ? null : [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z]; };
        const parts: HouseStructurePart[] = [], byId = new Map<string, HouseStructurePart>(), supports: HouseSupport[] = E0.supports.map((a: Support) => Object.assign({}, a));
        for (const e of E0.parts) { const p = Object.assign({}, e, { meshes: (meshes.get(e.id) || []).length, extra: false }) as HouseStructurePart, pc = shared.ctx.pieces.get(e.id); if (pc) for (const k of ['contains', 'explodes', 'tags', 'form', 'thickness', 'fill']) if (pc[k] != null && p[k] == null) p[k] = pc[k]; parts.push(p); byId.set(p.id, p); }
        for (const p of portionParts(byId, supports, meshes)) { parts.push(p); byId.set(p.id, p); }
        const base = parts.length, view = shared.ctx.panelView || panelViewOf(null, false), panelIds = new Set(view.panels.map(e => e.id)); // the panels are pieces of the structure, not of the plan
        for (const [id, pc] of shared.ctx.pieces) { // tagged pieces that do not come from the plan: windows, doors, tank, pipes, wiring, cylinder, walls
          if (byId.has(id) || panelIds.has(id) || !meshes.has(id)) continue;
          const b = box3(id); if (!b) continue; const vol = Math.max(1e-6, (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]));
          // what needs its supports (`hungOn`) or is one of them (`carries`) takes part in the load path: only a structural part waits for a required support
          const p: HouseStructurePart = { id, role: pc.hungOn || pc.carries ? 'beam' : 'none', material: pc.mat, aabb: [b[0], b[2], b[3], b[5]], y0: b[1], y1: b[4], floor: pc.floor != null ? pc.floor : floorAtY(b[1] + 0.1), mass: pc.mass != null ? pc.mass : Math.max(0.5, vol * (DENSITY[pc.mat] || 800) * (pc.fill != null ? pc.fill as number : 0.15)), meshes: meshes.get(id)!.length, extra: true } as HouseStructurePart;
          for (const k of ['contains', 'explodes', 'tags', 'form', 'thickness', 'fill', 'units', 'aperture', 'sleeves', 'holder', 'hungOn', 'carries', 'holdOn', 'holdJoint', 'holdReach', 'restsOn', 'embedment', 'hostedIn', 'chain', 'tears', 'face', 'bar', 'fixedTo', 'groundFallback']) if (pc[k] != null) p[k] = pc[k];
          parts.push(p); byId.set(id, p);
        }
        for (const { def, t } of opened) { def.t = t; K.applyPiece(def); }
        if (opened.length) root.updateMatrixWorld(true);
        const inside = (p: HouseStructurePart, q: HouseStructurePart, m: number) => { const cx = (p.aabb[0] + p.aabb[2]) / 2, cz = (p.aabb[1] + p.aabb[3]) / 2, cy = (p.y0 + p.y1) / 2; return cx >= q.aabb[0] - m && cx <= q.aabb[2] + m && cz >= q.aabb[1] - m && cz <= q.aabb[3] + m && cy >= q.y0 - m && cy <= q.y1 + m; };
        const touches = (p: HouseStructurePart, q: HouseStructurePart, m: number) => p.aabb[0] <= q.aabb[2] + m && q.aabb[0] <= p.aabb[2] + m && p.aabb[1] <= q.aabb[3] + m && q.aabb[1] <= p.aabb[3] + m && p.y0 <= q.y1 + m && q.y0 <= p.y1 + m;
        // what holds a piece the house adds, as its maker declared it (`holdOn`): the floor under it (the highest slab, ground beam or slab beam whose top is at or
        // below its foot, over its centre; a stair only when the foot is on its top), or the wall beside it (the house's walls and pillars and the lot's walls, else a
        // beam or slab) within `holdReach`. With nothing there, the ground holds what stands on it (the ground floor, a foot on the terrain); anything else is `unheld`.
        const isFloor = (q: HouseStructurePart, foot: number): boolean => {
          if (q.y1 > foot + HOLD_TOUCH) return false;
          if (q.role === 'slab') return true;
          if (q.role === 'beam') return q.beamKind === 'ground_beam' || q.slab !== undefined;
          return q.role === 'stair' && foot - q.y1 <= HOLD_TOUCH;
        };
        const floorUnder = (p: HouseStructurePart): HouseStructurePart | null => {
          const cx = (p.aabb[0] + p.aabb[2]) / 2, cz = (p.aabb[1] + p.aabb[3]) / 2; let best: HouseStructurePart | null = null;
          for (const q of parts.slice(0, base)) { if (!isFloor(q, p.y0) || cx < q.aabb[0] - HOLD_TOUCH || cx > q.aabb[2] + HOLD_TOUCH || cz < q.aabb[1] - HOLD_TOUCH || cz > q.aabb[3] + HOLD_TOUCH) continue; if (!best || q.y1 > best.y1 || (q.y1 === best.y1 && q.id < best.id)) best = q; }
          return best; };
        const gapOf = (p: HouseStructurePart, q: HouseStructurePart) => Math.hypot(Math.max(0, q.aabb[0] - p.aabb[2], p.aabb[0] - q.aabb[2]), Math.max(0, q.y0 - p.y1, p.y0 - q.y1), Math.max(0, q.aabb[1] - p.aabb[3], p.aabb[1] - q.aabb[3]));
        const centreGapOf = (p: HouseStructurePart, q: HouseStructurePart) => Math.hypot((p.aabb[0] + p.aabb[2] - q.aabb[0] - q.aabb[2]) / 2, (p.y0 + p.y1 - q.y0 - q.y1) / 2, (p.aabb[1] + p.aabb[3] - q.aabb[1] - q.aabb[3]) / 2);
        // a wall, pillar or lot wall first; a beam or slab only when none is in reach (a conduit along the ceiling, not a shower door under it); the nearest, then the
        // nearest centre, then the id: the same house always gets the same joints
        const wallBeside = (p: HouseStructurePart, reach: number): HouseStructurePart | null => {
          for (const roles of [WALL_ROLES, SPAN_ROLES]) {
            let best: HouseStructurePart | null = null, bd = Infinity, bc = Infinity;
            for (const q of parts) {
              if (q === p || !(q.extra ? roles === WALL_ROLES && Array.isArray(q.tags) && q.tags.includes('wall') : roles.has(q.role))) continue;
              const d = gapOf(p, q); if (d > reach) continue;
              const c = centreGapOf(p, q);
              if (d < bd || (d === bd && (c < bc || (c === bc && best !== null && q.id < best.id)))) { best = q; bd = d; bc = c; }
            }
            if (best) return best;
          }
          return null; };
        // a fitting hung from the ceiling (a lamp) hangs from the first member over its middle: the slab (the panel of it when the slabs are cut in panels), a beam
        // (a ceiling joist), or the roof whose ceiling it is under (a pitched roof's box reaches down to its eaves, so it counts once it spans the lamp's top). A
        // rendered ceiling under it is no part of the structure: the lamp's box is screwed through it to what holds it, however far up that is (a pendant in a
        // double-height room hangs from the roof). With nothing over it, the beam or wall in reach, as `holdOn: 'wall'`
        const replaced = new Set(view.replaced), overhead = [...parts.slice(0, base).filter(q => OVERHEAD_ROLES.has(q.role) && !replaced.has(q.id)), ...view.panels as HouseStructurePart[]];
        const ceilingOver = (p: HouseStructurePart, reach: number): HouseStructurePart | null => {
          const cx = (p.aabb[0] + p.aabb[2]) / 2, cz = (p.aabb[1] + p.aabb[3]) / 2; let best: HouseStructurePart | null = null;
          for (const q of overhead) { if (q.y1 < p.y1 || cx < q.aabb[0] || cx > q.aabb[2] || cz < q.aabb[1] || cz > q.aabb[3]) continue; const d = Math.max(0, q.y0 - p.y1), bd = best ? Math.max(0, best.y0 - p.y1) : Infinity; if (d < bd || (d === bd && best !== null && q.id < best.id)) best = q; }
          return best ?? wallBeside(p, reach); };
        // an outbuilding's walls are drawn but are no part of the structure: they stand on the ground, so what hangs on them (its conduits) is held by the ground
        const inOutbuilding = (p: HouseStructurePart, reach: number): boolean => (shared.ctx.outbuildingList ?? []).some(e => p.aabb[0] <= e.aabb[2] + reach && e.aabb[0] <= p.aabb[2] + reach && p.aabb[1] <= e.aabb[3] + reach && e.aabb[1] <= p.aabb[3] + reach && p.y0 <= e.ceiling + reach);
        // the ground floor stands on the ground; above it, only a foot at or in the terrain (or a wall of an outbuilding) sets it in the ground
        const onGround = (p: HouseStructurePart, how: HoldOn): boolean => (how === 'floor' ? p.floor === 0 : inOutbuilding(p, p.holdReach ?? HOLD_REACH)) || standsOnGround(p);
        // set in the ground: as strong as the base it has buried there (drawn below the terrain or declared), else the joint's own
        const toGround = (p: HouseStructurePart): HouseSupport => { const joint = p.holdJoint ?? 'clip', strength = groundJointStrength(p, joint); return { part: p.id, on: 'ground', joint, bears: false, extra: true, ...(strength !== undefined ? { strength } : {}) }; };
        const unheld: string[] = [];
        const fixedTo = (p: HouseStructurePart): string[] => (Array.isArray(p.fixedTo) ? p.fixedTo as string[] : []).filter(on => byId.has(on));
        for (const p of parts.slice(base)) { // what is fitted into a wall or slab falls with it (a joint that does not carry)
          // a slab of the sidewalk rests on the ground it is cast on
          if (/^sidewalk:/.test(p.id)) { supports.push({ part: p.id, on: 'ground', joint: 'mortar', extra: true }); continue; }
          // a stretch of a wiring or pipe run hangs from what holds it: the solid it lies in, or the stretch beside it that is held
          // (the stretches of one run are also joined to the one before it: one that a hole frees from its host still hangs by them)
          const chained = (Array.isArray(p.chain) ? p.chain as string[] : []).filter(next => byId.has(next));
          for (const next of chained) supports.push({ part: p.id, on: next, joint: 'glue', bears: false, extra: true });
          if (Array.isArray(p.hungOn)) {
            const needed = p.hungOn as string[];
            for (const on of needed) if (byId.has(on)) supports.push({ part: p.id, on, joint: p.holdJoint ?? 'clip', required: on, extra: true });
            if (!needed.every(on => byId.has(on))) unheld.push(p.id);
            continue;
          }
          // (one that carries others bears on the ground: it is a step of their load path, not only tied to it)
          if (p.holder === 'ground') { const { bears, ...tie } = toGround(p); supports.push(p.carries ? tie : { ...tie, bears }); continue; }
          if (typeof p.holder === 'string' && (byId.has(p.holder) || panelIds.has(p.holder))) { supports.push({ part: p.id, on: p.holder, joint: p.holdJoint ?? 'clip', bears: false, extra: true, ...(p.tears ? { tears: true as const } : {}) }); continue; }
          // a holder that was never built (a pole the kit draws, one left out) holds nothing: reported, never a loose piece at the start
          if (typeof p.holder === 'string') { unheld.push(p.id); continue; }
          // held by the pieces it rests on (a batten on its rafters), as its maker found them
          const rests = (Array.isArray(p.restsOn) ? p.restsOn as string[] : []).filter(on => byId.has(on));
          for (const on of rests) supports.push({ part: p.id, on, joint: p.holdJoint ?? 'clip', bears: false, extra: true });
          if (rests.length) continue;
          // held where it stands or hangs; with nothing there, the ground when it stands on it (a mailbox on its own post), else it is reported (`unheld`)
          if (p.holdOn) {
            const on = p.holdOn === 'floor' ? floorUnder(p) : p.holdOn === 'ceiling' ? ceilingOver(p, p.holdReach ?? HOLD_REACH) : wallBeside(p, p.holdReach ?? HOLD_REACH);
            if (on) supports.push({ part: p.id, on: on.id, joint: p.holdJoint ?? 'clip', bears: false, extra: true });
            else if (onGround(p, p.holdOn) || p.groundFallback === true) supports.push(toGround(p)); // (`groundFallback`: what its maker screws to a wall, where the plan put none in reach, stands on the ground instead of coming loose at load)
            // with none of those, what its maker says it is fixed to (`fixedTo`)
            else if (fixedTo(p).length) for (const to of fixedTo(p)) supports.push({ part: p.id, on: to, joint: p.holdJoint ?? 'clip', bears: false, extra: true });
            // a stretch of a run with nothing of its own in reach hangs by the stretch before it
            else if (!chained.length) unheld.push(p.id);
            continue;
          }
          if (!/^(window|window_pane|door|jamb|pipe|water_tank|baseboard)/.test(p.id)) continue;
          const target = /^water_tank/.test(p.id) ? ['slab'] : ['wall', 'partition'];
          let m: HouseStructurePart | null = null, md = 1e9; for (const q of parts.slice(0, base)) { if (!target.includes(q.role) || !inside(p, q, 0.2)) continue; const d = Math.hypot((p.aabb[0] + p.aabb[2] - q.aabb[0] - q.aabb[2]) / 2, (p.aabb[1] + p.aabb[3] - q.aabb[1] - q.aabb[3]) / 2); if (d < md) { md = d; m = q; } }
          // a door frame (its jamb and the door in it) stands in the opening, between the walls beside it and under the lintel: its centre is in no wall, so it
          // is held by the wall, pillar or lintel its box meets
          if (!m && /^(window|door|jamb)/.test(p.id)) for (const q of parts.slice(0, base)) {
            if (!['wall', 'partition', 'column', 'beam'].includes(q.role) || !touches(p, q, 0.02)) continue;
            const d = Math.hypot((p.aabb[0] + p.aabb[2] - q.aabb[0] - q.aabb[2]) / 2, (p.y0 + p.y1 - q.y0 - q.y1) / 2, (p.aabb[1] + p.aabb[3] - q.aabb[1] - q.aabb[3]) / 2); if (d < md) { md = d; m = q; }
          }
          // a tile of the baseboard is set in tile adhesive on the wall: glued, it comes off with the wall
          if (m) supports.push({ part: p.id, on: m.id, joint: /^(window|jamb|baseboard)/.test(p.id) ? 'glue' : 'clip', bears: false, extra: true });
          // a window or door of a building whose walls are drawn but are no part of the structure (an outbuilding) is held by that wall, which stands on the
          // ground: tied to the ground, it stays in its wall instead of coming loose as a free piece at the first split of the house
          else if (/^(window|door|jamb)/.test(p.id)) supports.push({ part: p.id, on: 'ground', joint: /^door/.test(p.id) ? 'clip' : 'glue', bears: false, extra: true });
          // a pipe run out of any wall (a riser up to the tank) is clamped to the slab or beam it goes into
          else if (/^pipe/.test(p.id)) { const on = wallBeside(p, HOLD_TOUCH); if (on) supports.push({ part: p.id, on: on.id, joint: 'clip', bears: false, extra: true }); }
        }
        // The spec is made from the pieces of the plan (the slabs whole), and the structure cuts them into panels; the house is then bound to the panels: a floor, a
        // ceiling and a roof slab are drawn tile by tile in the panel they lie on (house/floors), and the slab they were cut from is not a piece any more.
        const specParts = parts.slice(), specSupports = supports.slice();
        if (view.panels.length) {
          const gone = new Set(view.replaced);
          parts.splice(0, parts.length, ...parts.filter(p => !gone.has(p.id)));
          for (const id of gone) byId.delete(id);
          for (const e of view.panels) { const p = Object.assign({}, e, { meshes: (meshes.get(e.id) || []).length, extra: false }) as HouseStructurePart, pc = shared.ctx.pieces.get(e.id); if (pc) for (const k of ['contains', 'explodes', 'tags', 'form', 'thickness', 'fill']) if (pc[k] != null && p[k] == null) p[k] = pc[k]; parts.push(p); byId.set(p.id, p); }
          supports.splice(0, supports.length, ...supports.filter(s => !gone.has(s.part) && !gone.has(s.on)), ...view.supports.filter(s => byId.has(s.part) && (byId.has(s.on) || s.on === 'ground')).map(a => Object.assign({}, a)));
        }
        /** Whether the house draws `id` with a coat of plaster (`COAT_FINISHES`): its own ranges, or for a pillar with none those of the wall it is drawn in (`drawnIn`). Merged meshes are named `group/finish[/piece]`. */
        const drawnRendered = (id: string): boolean => {
          const own = meshes.get(id), items = own?.length ? own : meshes.get(shared.ctx.drawnIn?.get(id) ?? '') ?? [];
          return items.some(it => !!it.mesh && COAT_FINISHES.has(it.mesh.name.split('/')[1] ?? ''));
        };
        const structure: HouseStructure = {
          ...E0, system: (r0.construction && r0.construction.system) || 'masonry', parts, supports, unheld, levels: (E0.levels || []).slice(), elevation: E0.elevation || 0, byId,
          meshesOf: (id: string) => meshes.get(id) || [],
          // raycast hit (object + faceIndex) -> piece id: merged mesh by its ranges, single-piece mesh (or loose group) by userData
          pieceId(obj: THREE_NS.Object3D | null, face?: number | null) { for (let n: THREE_NS.Object3D | null = obj; n; n = n.parent) { const u = n.userData; if (!u) continue; if (u.ranges && face != null) { const ix = face * 3; for (const f of u.ranges) if (ix >= f.i0 && ix < f.i1) return f.id; } if (u.destructionPart) return u.destructionPart; } return null; },
          // One part per wall, as the house draws them (a mesh range per wall): the panels of `wallDetail: 'panels'` would name parts the meshes do not have.
          // A masonry wall keeps its assembly (layers, units, rebar, breach) on the same box, so its stage 2 can open the courses; `o.wallDetail` still overrides.
          spec: (o?: DestructibleSpecOptions | null) => {
            const spec = toDestructibleSpec({ ...structure, parts: specParts, supports: specSupports } as unknown as Parameters<typeof toDestructibleSpec>[0], { wallDetail: 'coarse', ...o });
            if (o && o.wallDetail && o.wallDetail !== 'coarse') return spec;
            // a slab's part is open round each sleeve cast in it, across it (x and z of a part thin along y)
            spec.parts = spec.parts.map(sp => {
              const openings = parts.filter(p => p.id.startsWith('sleeve:') && p.hostedIn === sp.id).flatMap(p => (p.sleeves as readonly Sleeve[] | undefined) ?? [])
                .map((s): PartAperture => ({ size: [s.bore, s.bore], offset: [s.at[0] - sp.position[0], s.at[2] - sp.position[2]] }));
              return openings.length ? { ...sp, apertures: [...(sp.apertures ?? []), ...openings] } : sp;
            });
            // what a part holds, what makes it explode and how thin its wall is (the water tank, the gas cylinder) comes from the piece; the structure package's spec does not carry it
            // each patch of a slope on its drawn plane, as thick as the covering the structure lays (a patch on more than one plane is cut along them: `portionParts`)
            const drawnPlanes = new Map<string, { pts: readonly (readonly number[])[]; patch: string }>();
            for (const [patch, list] of shared.ctx.roofPortions ?? []) for (const portion of list) drawnPlanes.set(portion.record.id, { pts: portion.pts, patch });
            const slabOf = new Map(spec.parts.filter(sp => sp.shape.kind === 'box' && drawnPlanes.get(sp.id)?.patch === sp.id).map(sp => [sp.id, Math.min(...partShapeSize(sp.shape))]));
            spec.parts = spec.parts.map(sp => {
              const pc0 = byId.get(sp.id); if (!pc0) return sp;
              const extra: Record<string, unknown> = {}; for (const k of ['contains', 'explodes', 'thickness', 'fill', 'tags', 'hostedIn']) if (pc0[k] != null && (sp as unknown as Record<string, unknown>)[k] == null) extra[k] = pc0[k];
              const aperture = apertureOf(sp, pc0.aperture as PieceAperture | undefined); if (aperture) extra.apertures = [aperture];
              const plane = pc0.slope ? drawnPlanes.get(sp.id) : undefined, slab = plane ? slabOf.get(plane.patch) : undefined;
              const face = pc0.face as readonly (readonly number[])[] | undefined;
              const bar = pc0.bar as PieceBar | undefined;
              const laid = bar ? alongBar(sp, bar) : face ? onDrawnPlane(sp, face, FACE_THICKNESS) : plane && slab !== undefined ? onDrawnPlane(sp, plane.pts, slab) : onDrawnRoof(sp, pc0);
              return Object.keys(extra).length ? { ...laid, ...extra } : laid;
            });
            spec.parts = spec.parts.map(sp => {
              const pc = byId.get(sp.id) || (sp.structure ? { role: sp.structure.role, material: sp.material } as HouseStructurePart : null); if (!pc || pc.unit) return sp; // what the structure adds to the plan (beams and pillars of the slab panels) is reinforced concrete like the rest
              // Concrete slabs, beams, pillars and stairs are not walls: they keep their box and take the rebar of reinforced concrete (the renderer draws the cage when the concrete spalls).
              if (pc.role !== 'wall' && pc.role !== 'partition') {
                const def = getAssembly((pc.assembly as string) || (pc.material === 'concrete' && ['slab', 'beam', 'column', 'stair'].includes(pc.role) ? 'reinforced_concrete' : ''));
                // the bare cage of a pillar carries what its bars carry (a pillar under a light bond beam stands on its cage when a blast takes its concrete)
                // a pillar's or a beam's longitudinal bars are those of the structure's cage (10 mm at least), thicker than the 8 mm mesh of a wall or slab
                const bars = def && def.reinforcement ? (pc.role === 'column' || pc.role === 'beam' ? { ...def.reinforcement, diameter: Math.max(def.reinforcement.diameter, MEMBER_CAGE.diameter) } : def.reinforcement) : null;
                const cage = bars ? (pc.role === 'column' && sp.shape.kind === 'box' ? { ...bars, residualCapacity: cageResidualCapacity(sp.shape.size, bars, sp.structure?.capacity) } : { ...bars }) : null;
                const out = cage && !sp.reinforcement ? { ...sp, reinforcement: cage } : sp;
                // a concrete beam, pillar or slab is made of blocks a shot or a blow knocks out where it lands, showing its bars there (MEMBER_CAGE and CAGED_ROLES of the structure package)
                if (out.reinforcement && !out.units && pc.material === 'concrete' && CAGED_ROLES.has(pc.role) && sp.shape.kind === 'box') {
                  return { ...out, units: { size: [MEMBER_CAGE.unit, MEMBER_CAGE.unit, Math.min(...sp.shape.size)], bond: 'stack', mortar: 'concrete' } };
                }
                return out;
              }
              if (!pc.assembly) return sp;
              const [u0, v0, u1, v1] = pc.aabb, alongU = u1 - u0 >= v1 - v0;
              try {
                return assemblyPart(pc.assembly, { id: pc.id, width: alongU ? u1 - u0 : v1 - v0, height: pc.y1 - pc.y0, position: sp.position, ...(alongU ? {} : { rotation: [0, Math.PI / 2, 0] }), ...(sp.structure ? { structure: sp.structure } : {}), extra: { mass: sp.mass } });
              } catch (e) { return sp; } // an assembly the registry does not know stays a plain box
            });
            // a masonry or concrete part drawn rendered is covered with that coat in the destruction world too, as the walls are by their assembly: a shot takes the plaster
            // off before it reaches the concrete or the brick (bugs-rua R34: the gate's pillars, the pillars in the walls, the bond beams and a balcony slab broke as bare
            // concrete under the plaster drawn on them)
            const coat = getAssembly(RENDERED_ASSEMBLY)?.layers?.find(l => l.material === 'plaster');
            if (coat) spec.parts = spec.parts.map(sp => sp.layers?.length || sp.material === coat.material || !MASONRY.has(sp.material) || !drawnRendered(sp.id) ? sp : { ...sp, layers: [{ ...coat, faces: 'all' as const }] });
            // a wall drawn with its assembly is turned along v: its window gaps are put again in its own frame
            const walls = new Set(((E0 as { openings?: Opening[] }).openings ?? []).map(op => op.wall));
            return withWindowApertures({ ...spec, parts: spec.parts.map(sp => (walls.has(sp.id) && sp.apertures ? (({ apertures: _gone, ...rest }) => rest)(sp) : sp)) }, (E0 as { openings?: Opening[] }).openings ?? []);
          },
        };
        return structure;
      }
  Object.assign(K, { FRAGMENT_COLOR, FRAGMENT_GEO, FRAGMENT_MAT, fragmentMaterial, markGroups, assembleStructure });
}
