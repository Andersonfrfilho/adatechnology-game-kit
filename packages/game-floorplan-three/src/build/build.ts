/* eslint-disable @typescript-eslint/no-unused-vars -- port of the team's closure: dead locals and shapes stay as delivered */
import { markKitOrigin } from '@adatechnology/game-contracts';
import type { GroundExcavation } from '@adatechnology/game-contracts';
import { isMesh } from '@adatechnology/game-shapes-three';

import { panelViewOf } from '../destruction/panels.js';
import { DEFAULT_SEGMENT_LIMITS } from '../utilities/segments.js';
import { applyConstructionLevel, CONSTRUCTION_LEVEL_MAX } from '../construction-stages/apply-level.js';
import type { ApplyConstructionLevelOptions } from '../construction-stages/apply-level.js';
import { partStagesOf, stageLoosePieces } from '../construction-stages/split-pieces.js';
import type { HouseLoosePiece } from '../adapter-shapes.js';
import { buildBlueprintStage } from '../construction-stages/blueprint.js';
import { buildInstallationsStage, buriedSewerOf } from '../construction-stages/installations-stage.js';
import { openExcavations } from '../construction-stages/excavations.js';
import { lotGroundWorks } from '../lot/ground-works.js';
import { routeConduits, routingPlanOf } from '../construction-stages/installation-routes.js';
import type { RoutableElectrical } from '../construction-stages/installation-routes.js';
import { buildStructuralStageGroups } from '../construction-stages/structural-stages.js';
import type { EmbeddedRun } from '../construction-stages/structural-stages.js';
import { ROOF_TIMBER_MATERIAL, bareBoxesOf, buildRoofFramingStage } from '../construction-stages/roof-framing-stage.js';

/**
 * Metres a stretch of the roof's timber that rests on no other timber (the wall plate on its wall) reaches for the wall under it: it lies on it. The rest of the frame
 * is held by the timber it rests on (`RoofTimberPiece.rests`), never by a wall metres away.
 */
const ROOF_TIMBER_REACH = 0.3;
import { gutterKeepOut } from '../roof/gutters.js';
import { createHouseShadowBatches } from '../house/shadow-batches.js';
import { WALL_BOX, wallBehindOf, wallBoxExtent } from '../utilities/wall-box.js';
import type { Aabb } from '../house/solids.js';

import type * as THREE_NS from 'three';
import { isLotPart } from '@adatechnology/game-floorplan-structure';
import type { Outbuilding, Structure } from '@adatechnology/game-floorplan-structure';
import type { ApartmentBuilding, BoxCollider, DoorLeaf, Eye, HouseInstance, HouseRecord, InteractionTarget, InteractivePiece, Kernel, KernelBuildBuild, KitTargetOptions, LightRequest, Rect, Shared } from '../kernel-types.js';
import type { BuildOptions, Damageable, House, HouseFurnitureCollider, HouseInteractable, HousePart, HousePoint, HouseTargetOptions } from '../types.js';

/** A point in world coordinates. */
type Point = HousePoint;
/** A piece of furniture as a public collider (rotated box). */
type FurnitureCollider = HouseFurnitureCollider;
/** Roof planes of the plan. */
type BuildContextPanes = Shared['ctx']['panes'];
/** Options of the house's target and interact. */
type TargetOptions = HouseTargetOptions;

/** The house built by construction stage lays its conduits as an electrician does, embedded (see construction-stages/installation-routes); the plan stays as generated. */
function withLaidConduits(r: HouseRecord, stages: boolean): HouseRecord {
  const E = r.utilities?.electrical;
  if (!stages || !E || !E.conduits?.length) return r;
  const lamps = new Map<string, { u: number; v: number; y: number }>();
  // a light's run ends at its box, set in its room's ceiling (an outbuilding's is lower than the storey's)
  const roomCeiling = (it: { room?: string | null; floor: number }): number | undefined => r.rooms.find((c) => c.id === it.room)?.ceiling ?? r.floors[Math.max(0, it.floor)]?.ceiling;
  for (const it of r.items) if (it.type === 'ceiling_light') lamps.set(it.id, { u: it.x, v: it.z, y: (r.floors[Math.max(0, it.floor)]?.y0 ?? 0) + (roomCeiling(it) ?? it.y ?? 2.7) });
  // in the construction stages every conduit is laid as the water is: cut into the bare masonry in the rough-in, embedded once the walls are plastered
  const embedded = { ...E, conduits: E.conduits.map((c) => ({ ...c, exposed: false })) };
  // a feed to a building in the yard keeps clear of the sewer laid in the same yard
  const conduits = routeConduits({ ...routingPlanOf(r), buried: buriedSewerOf(r) }, embedded as unknown as RoutableElectrical, lamps) as unknown as typeof E.conduits;
  return { ...r, utilities: { ...r.utilities, electrical: { ...E, exposed: false, conduits } } };
}

/** Radius of the runs in the walls when the part does not say: a 20 mm conduit, a 25 mm water pipe. */
const RUN_RADIUS = { wall_conduit: 0.01, wall_pipe: 0.0125, gas_pipe: 0.0075 } as const

/** The stretches of the conduits, water pipes and sewer drains that go plumb up or down (inside a wall) and of the gas line, in plan: where the masonry gets a chase. */
function embeddedRunsOf(house: THREE_NS.Object3D): EmbeddedRun[] {
  const out: EmbeddedRun[] = []
  house.traverse((o) => {
    const part = o.userData.part as string | undefined
    const drain = part === 'drain_pipe' && o.userData.embedded === true
    const gas = part === 'gas_pipe'
    if (part !== 'wall_conduit' && part !== 'wall_pipe' && !drain && !gas) return
    const radius = drain ? (o.userData.bore as number) / 2 : RUN_RADIUS[part as keyof typeof RUN_RADIUS]
    // a conduit keeps its plan points [u, v, y]; a pipe its routes in the house's frame [u, y, v]
    const routes = part === 'wall_conduit' ? [((o.userData.points ?? []) as number[][]).map((p) => [p[0]!, p[2]!, p[1]!])] : ((o.userData.routes ?? []) as number[][][])
    for (const route of routes) for (let i = 0; i + 1 < route.length; i++) {
      const a = route[i]!, b = route[i + 1]!
      // the gas line also runs level in the wall and goes through it
      if (gas && Math.abs(a[1]! - b[1]!) < 1e-3) { out.push({ u: a[0]!, v: a[2]!, end: { u: b[0]!, v: b[2]! }, y0: a[1]! - radius, y1: a[1]! + radius, radius }); continue; }
      if (Math.hypot(a[0]! - b[0]!, a[2]! - b[2]!) > 1e-3 || Math.abs(a[1]! - b[1]!) < (gas ? 1e-3 : 0.05)) continue
      out.push({ u: a[0]!, v: a[2]!, y0: Math.min(a[1]!, b[1]!), y1: Math.max(a[1]!, b[1]!), radius });
    }
  });
  return out;
}

/** The water tank's box in the house's frame (what the roof's timber is cut around: a tank in the attic stands between the purlins, never pierced by them). */
function atticKeepOut(THREE: Kernel['THREE'], house: THREE_NS.Object3D, parts: readonly HousePart[]): Aabb[] {
  house.updateMatrixWorld(true);
  const toHouse = new THREE.Matrix4().copy(house.matrixWorld).invert();
  const out: Aabb[] = [];
  const groups: THREE_NS.Object3D[] = parts.filter((p) => p.type === 'water_tank' && p.group).map((p) => p.group as THREE_NS.Object3D);
  house.traverse((o) => { if (o.name === 'attic_tank') groups.push(o); }); // (and the platform it stands on)
  for (const group of groups) {
    const box = new THREE.Box3().setFromObject(group).applyMatrix4(toHouse);
    if (!box.isEmpty()) out.push([box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z]);
  }
  return out;
}

/** What a box's chase leaves round it, metres: no face of the box within a millimetre of a brick's or the mortar's. */
const BOX_CHASE_CLEAR = 0.003

/**
 * The 4x2 boxes of the switches and outlets as runs for the masonry: each is cut into the wall in a chase as wide as the box (its half width as the run's
 * radius) and as high, a few millimetres round it, so no unit's end or mortar fill ends on a side of the box.
 */
function wallBoxRunsOf(r: HouseRecord, shifts: ReadonlyMap<object, readonly [number, number]> = new Map()): EmbeddedRun[] {
  const E = r.utilities?.electrical;
  if (!E) return [];
  return [...(E.switches || []), ...(E.outlets || [])].map((t): EmbeddedRun => {
    const point = { u: t.u, v: t.v, y: t.y, frontU: t.frontU || 0, frontV: t.frontV || 0 }, box = wallBoxExtent(point, wallBehindOf(r.walls, { ...point, floor: t.floor }));
    const y0 = r.floors[Math.max(0, Math.min(r.floors.length - 1, t.floor))]?.y0 ?? 0;
    const [du, dv] = shifts.get(t) ?? [0, 0];
    return { u: (box.u0 + box.u1) / 2 + du, v: (box.v0 + box.v1) / 2 + dv, y0: y0 + box.y0 - BOX_CHASE_CLEAR, y1: y0 + box.y1 + BOX_CHASE_CLEAR, radius: WALL_BOX.along / 2, box: true };
  }).concat(E.panel ? [panelRunOf(E.panel)] : []);
}

/** How far behind its plan point the breaker panel's back is, and how far over the plan's height it stands (`electricalStructure`), metres. */
const PANEL_RECESS = 0.015, PANEL_LIFT = 0.003;

/** The breaker panel as a box set in its wall: the masonry is cut round it as it is round an outlet's box (a log or a brick never ends on its top or bottom). */
function panelRunOf(P: NonNullable<NonNullable<NonNullable<HouseRecord['utilities']>['electrical']>['panel']>): EmbeddedRun {
  const w = P.w || 0.3, h = P.h || 0.4;
  return { u: P.u - Math.sign(P.frontU || 0) * PANEL_RECESS, v: P.v - Math.sign(P.frontV || 0) * PANEL_RECESS, y0: P.y - h / 2 + PANEL_LIFT - BOX_CHASE_CLEAR, y1: P.y + h / 2 + PANEL_LIFT + BOX_CHASE_CLEAR, radius: w / 2, depth: 0 };
}

export function installBuildBuild(K: Kernel, shared: Shared): void {
  const { THREE, cfg, rectsOf, invalidateShadow, colliderChanged, VERSION, CARS, EPS, LIGHTS, MIRRORS, Y0, animateClotheslines, animateDoors, animateInteractive, applyLeaf, applyOutbuildings, applyPart, applyPiece, assembleInteractive, baseboardAndSidewalk, buildStairs, building, carModel, chooseMirror, closeScene, collideAt, createWater, cursor, doorText, doors, electricalStructure, elevator, floorsAndSlabs, gatesInteractive, houseItems, ivAssemble, ivBuild, ivDispose, ivParts, ivPublish, ivUpdate, lightOn, linkDoorLeaves, mailboxInteractive, lidsInteractive, walkInInteractive, newInteractiveState, newMirrorState, outbuildings, paths, perimeter, placeSwitches, roofs, roomAt, solar, targetOf, terrain, toggleDoor, toggleLight, walls, waterPipes, drainPipes, windows, props, TYPES, IVK, VEG, vegMaterials, markGroups, assembleStructure, pieceRecord, createHouseDestruction, newState, enter, tagDamage } = K;
  function build(r0: HouseRecord, options?: BuildOptions): House {
        const opts: BuildOptions = options || {};
        const r = withLaidConduits(applyOutbuildings(r0), !!(opts.constructionStages || opts.constructionLevel != null)); // R43: the outbuilding (res.outbuildings) enters the plan the SDK draws as a room, walls, door, windows and items; res.r stays the original plan
        const t0 = performance.now();
        // the lot's wall parts go into the world only where this renderer draws them: not in the Visor's scene, nor when the game brings its own wall (§12)
        const planStructure = r0.structure as Structure | undefined;
        const visorOptions = opts.gutters === 'visor' && opts.eave === 'visor' && opts.wallCorners === 'visor' && opts.ceilings === 'visor';
        const houseStructure = planStructure && { ...planStructure, parts: planStructure.parts.filter((p) => !isLotPart(p)), supports: planStructure.supports.filter((s) => !s.part.startsWith('lot_')) };
        const drawsLot = !opts.noPerimeter && !visorOptions && !!r0.lot;
        const drawnStructure = drawsLot ? planStructure : houseStructure;
        const h: HouseInstance = { ctx: { mv: props, types: TYPES } as HouseInstance['ctx'], inter: newInteractiveState(), state: opts.state || newState(), mirrors: newMirrorState(), quality: opts.quality === 'game' || opts.quality === 'high' ? opts.quality : (cfg.quality === 'game' ? 'game' : 'high'), lodCurrent: 0, lodMin: 0 } as Omit<HouseInstance, 'houseGroup'> as HouseInstance; /* the groups come at the end of the build */
        enter(h);
        cursor.accs.clear(); LIGHTS.length = 0;
        const pr: NonNullable<BuildOptions['building']> & { showIt?: boolean } = opts.building || {};
        shared.ctx.r = r; shared.ctx.colors = r.colors as unknown as Record<string, number>; shared.ctx.cut = !!opts.cut; shared.ctx.night = !!opts.night; shared.ctx.labels = []; shared.ctx.colliders = []; shared.ctx.stairs = []; shared.ctx.noTerrain = opts.terrain === false; shared.ctx.noGroundSurfaces = opts.groundSurfaces === false; shared.ctx.serviceFrom = opts.serviceFrom ?? null;
        shared.ctx.roomById = {}; for (const c of r.rooms) shared.ctx.roomById[c.id] = c;
        shared.ctx.pieces = new Map(); shared.ctx.pieceObjects = new Map(); shared.ctx.structureIndex = {}; for (const e of houseStructure?.parts || []) shared.ctx.structureIndex[e.id] = e; shared.ctx.lotStructure = { parts: (drawsLot ? planStructure?.parts.filter(isLotPart) : undefined) ?? [], supports: planStructure?.supports ?? [] }; { const view = shared.ctx.panelView = panelViewOf(houseStructure, !!cfg.destruction); shared.ctx.panelsOf = new Map(); for (const id of view.replaced) delete shared.ctx.structureIndex[id]; for (const e of view.panels) { shared.ctx.structureIndex[e.id] = e; const l = shared.ctx.panelsOf.get(e.slab as string); if (l) l.push(e); else shared.ctx.panelsOf.set(e.slab as string, [e]); } } shared.ctx.panes = (r0.roof as { panes?: BuildContextPanes } | undefined)?.panes || []; shared.ctx.noPiece = false;
        cursor.separate = opts.pieces === 'meshes'; cursor.pc = null; shared.ctx.showPillars = opts.pillars !== 'hidden'; shared.ctx.baseboardBand = opts.baseboard === 'band'; shared.ctx.fittedWindows = opts.windows !== 'visor'; shared.ctx.windowFrame = opts.windowFrame; shared.ctx.segmentLimits = { ...DEFAULT_SEGMENT_LIMITS, ...opts.segmentLimits }; shared.ctx.visorGutters = opts.gutters === 'visor'; shared.ctx.visorEave = opts.eave === 'visor'; shared.ctx.visorCorners = opts.wallCorners === 'visor'; shared.ctx.visorCeilings = opts.ceilings === 'visor'; shared.ctx.visorScene = shared.ctx.visorGutters && shared.ctx.visorEave && shared.ctx.visorCorners && shared.ctx.visorCeilings; shared.ctx.occupied = []; shared.ctx.slabOpenings = []; shared.ctx.floorFinishes = []; shared.ctx.paving = []; shared.ctx.baseboards = []; shared.ctx.blockLaid = undefined; shared.ctx.unitGround = undefined; shared.ctx.lotWalls = []; shared.ctx.drawnIn = new Map(); shared.ctx.wallBoxShifts = new Map(); shared.ctx.railBoxes = [];
        shared.ctx.apartment = r.template === 'apartment_modern'; shared.ctx.pa = Math.max(3, Math.min(20, pr.floors != null ? pr.floors : 5)); shared.ctx.pf = Math.max(1, Math.min(shared.ctx.pa, pr.floor != null ? pr.floor : 3)); shared.ctx.pu = Math.max(0, pr.unit != null ? pr.unit : 0);
        shared.ctx.showBuilding = shared.ctx.apartment && (pr.showIt == null ? true : !!pr.showIt);
        shared.ctx.limits = { x0: -2, z0: -2, x1: r.w + 2, z1: r.d + 2 };
        shared.ctx.veg = VEG ? { G: VEG.G, S: VEG.S, mats: vegMaterials, groups: new Map(), ok: new Map(), sizes: new Map(), opts: shared.quality === 'game' ? { quality: 'game' } : { quality: 'high', lod: 0, triangleBudget: 60000 } } : null; shared.ctx.vegInfo = null;
        shared.ctx.itemBounds = opts.itemBounds ? [] : undefined; shared.ctx.cordPaths = opts.itemBounds ? [] : undefined;
        const cs = !!(opts.constructionStages || opts.constructionLevel != null);
        shared.ctx.constructionStages = cs;
        if (Y0(0) > 0 && !shared.ctx.visorScene) shared.ctx.unitGround = Y0(0); // (a unit standing in its block)
        const st = (s: string | undefined): void => { cursor.stage = cs ? s : undefined; };
        st(undefined); terrain();
        if (r.lot) { st('perimeter'); if (!opts.noPerimeter) { perimeter(); gatesInteractive(); } paths(); } // GAME HOOK (stage 2): opts.noPerimeter:true does not draw the lot wall/fence/gates (the game has its own destructible wall on the Jardim Aurora lots)
        st('finishes'); walls(); baseboardAndSidewalk(); shared.ctx.wallColliders = shared.ctx.colliders.length;
        st('openings'); doors(); windows();
        st('finishes'); floorsAndSlabs(); outbuildings(); buildStairs(); elevator();
        const water = createWater(r, h.state);
        shared.ctx.iv = null; h.IV = null;
        st('furniture');
        if (IVK) { try { h.IV = shared.ctx.iv = ivBuild(h, water); } catch (e) { console.warn('interactables', e); shared.ctx.iv = h.IV = null; } } // interactables kit: plans, draws and wires (see 75)
        st('furniture'); const noModel = houseItems();
        st('installations'); placeSwitches(); waterPipes(); electricalStructure();
        st('roof'); roofs(); solar(); st('installations'); drainPipes();
        st(undefined);
        if (shared.ctx.showBuilding) building();
        for (const c of r.rooms) { if (c.type === 'void') continue; const [a, b, c2, d] = rectsOf(c)[0] as Rect; shared.ctx.labels.push({ pos: new THREE.Vector3((a + c2) / 2, Y0(c.floor) + 1.1, (b + d) / 2), text: c.name as string, group: 'f' + c.floor, type: 'room', floor: c.floor }); }
        const mirrorsCopy = MIRRORS.map((E, i) => Object.assign({ i }, E)), gs = closeScene(shared.mats);
        for (const fo of shared.ctx.leaves) { // door leaves: loose groups with the origin at the hinge, inside the floor group
          const parent = gs['f' + fo.floor] || (gs['f' + fo.floor] = new THREE.Group()); fo.gs = [];
          for (const gd of fo.groups) { const g = gs[gd.name]; if (!g) continue; delete gs[gd.name]; g.position.fromArray(gd.pos); if (cs) g.userData.constructionStage = 'openings'; parent.add(g); fo.gs.push(g); }
          applyLeaf(fo);
        }
        if (shared.ctx.iv) ivAssemble(shared.ctx.iv, gs);
        assembleInteractive(gs); linkDoorLeaves(); mailboxInteractive(); lidsInteractive(); walkInInteractive();
        // the thin parts of a gate's opener cast no shadow: less drawing in the sun pass
        for (const def of shared.inter.defs.values()) if (def.kind === 'linkage') def.outer?.traverse((o) => { o.castShadow = false; });
        if (cs) {
          for (const def of shared.inter.defs.values()) { if (def.outer && !def.outer.userData.constructionStage) def.outer.userData.constructionStage = /^(gate|linkage)/.test(def.kind) ? 'perimeter' : 'furniture'; }
          for (const g of Object.values(gs)) for (const c of g.children) if (!c.userData.constructionStage) c.userData.constructionStage = 'furniture';
        }
        const root = markKitOrigin(new THREE.Group(), { owner: 'game-floorplan-three', kind: 'structure', id: r.template }), house = new THREE.Group(); root.name = 'house3d'; root.add(house); shared.mirrors.house = house;
        if (shared.ctx.apartment) { const units = (r.building as ApartmentBuilding).units, u = units[Math.min(shared.ctx.pu, units.length - 1)] as ApartmentBuilding['units'][number]; house.position.set(u.u, shared.ctx.showBuilding ? 0 : -(r.floors[0] as { y0: number }).y0, u.v); house.rotation.y = u.ry; shared.ctx.unitRy = u.ry; }
        house.updateMatrixWorld(true); shared.ctx.unitInverse = house.matrixWorld.clone().invert();
        for (const [k, g] of Object.entries(gs)) { g.name = k; (k === 'floor' || k === 'building' ? root : house).add(g); }
        let currentConstructionLevel = CONSTRUCTION_LEVEL_MAX;
        // the loose pieces split off the house (the cylinder standing free in its shelter) follow the stage of the parts they came from
        let partStages: Map<string, string> | null = null, stageOptsNow: ApplyConstructionLevelOptions = {}, piecesStaged = -1;
        const stageHeld = new Set<HouseLoosePiece>();
        h.groups = gs; h.root = root; h.house = house; h.houseGroup = house;
        shared.ctx.noModel = noModel;
        shared.ctx.lights = LIGHTS.filter(l => l.type !== 'lantern' && l.type !== 'candles' || shared.ctx.night).map((l): LightRequest => ({ ...l })); // real lights requested by the builders (at night)
        shared.ctx.animateDoorsOn = shared.ctx.animateDoorsOn || false;

        // ---- public colliders: walls/doors/walls of the lot/gates (aabb) and furniture (obb) ----
        for (const c of shared.ctx.colliders) { c.aabb = [c.x0, c.z0, c.x1, c.z1]; if (c.type === 'wall') c.damageable = tagDamage('masonry'); }
        const colliders: (BoxCollider | FurnitureCollider)[] = (shared.ctx.colliders as (BoxCollider | FurnitureCollider)[]).concat(shared.inter.objs.map((o): FurnitureCollider => ({ type: 'furniture', f: o.f, obb: { cx: o.cx, cz: o.cz, hw: o.hw, hd: o.hd, c: o.c, s: o.s }, item: o.type, off: false, ...(o.h !== undefined ? { h: o.h } : {}) })));

        // ---- parts (id -> {group, type, opens(t), damageable}) ----
        const parts: Record<string, HousePart> = {}, setOpen = (def: InteractivePiece, t: number): void => { def.target = t; def.t = t; shared.partState.set(def.name, t); if (def.col) { def.col.off = t > 0.5; colliderChanged(def.col); } applyPiece(def); shared.inter.anim.delete(def); invalidateShadow(); };
        const mark = (o: THREE_NS.Object3D | null | undefined, id: string): void => { if (o) o.userData.partId = id; };
        const PART_DAMAGE: Record<string, string> = { water_tank: 'water', shower_door: 'glass', gate_leaf: 'metal', mailbox_door: 'metal', mirror: 'glass', cooking_gas_cylinder: 'gas' };
        for (const [id, g] of Object.entries(shared.ctx.parts || {})) {
          const tp: string = g.userData.part, dn = PART_DAMAGE[tp]; if (dn) g.userData.damageable = tagDamage(dn);
          mark(g, id);
          if (tp === 'wall_pipe' || tp === 'drain_pipe') { parts[id] = { id, type: tp, group: g, damageable: null, hidden: true, run: g.userData.run, to: g.userData.to, opens: (t: number) => { g.visible = t > 0.5; invalidateShadow(); }, get t() { return g.visible ? 1 : 0; }, meta: g.userData }; continue; } // R69: pipe inside the wall: hidden until the destruction stage reveals it (opens(1))
          parts[id] = { id, type: tp, group: g, damageable: g.userData.damageable || null, opens: (t: number) => { applyPart(g, t); invalidateShadow(); }, get t() { return g.userData.t || 0; }, meta: g.userData };
        }
        for (const fo of shared.ctx.leaves) {
          const id = 'door:' + fo.id, dn = tagDamage(fo.type === 'steel' ? 'metal' : 'wood'); fo.damageable = dn; for (const g of fo.gs) mark(g, id);
          parts[id] = { id, type: fo.type === 'steel' ? 'garage_door' : 'door', group: fo.gs[0] || null, groups: fo.gs, floor: fo.floor, damageable: dn, opens: (t: number) => { fo.open = t > 0.5; fo.t = t; fo.phase = null; if (fo.col) { fo.col.off = fo.open; colliderChanged(fo.col); } shared.doorState.set(fo.id, fo.open); applyLeaf(fo); invalidateShadow(); }, get t() { return fo.t; }, leaf: fo };
        }
        for (const def of shared.inter.defs.values()) {
          if (!def.outer || def.kind === 'linkage') continue; const cab = def.kind === 'swing' || def.kind === 'drawer', gate = /^gate/.test(def.kind);
          const dn = cab ? tagDamage('wood') : gate ? tagDamage('metal') : null; if (dn) def.damageable = dn;
          mark(def.outer, def.name); parts[def.name] = { id: def.name, type: gate ? 'gate' : def.kind, group: def.outer, internal: def.inner, damageable: dn, opens: (t: number) => setOpen(def, t), get t() { return def.t; }, def };
        }
        if (shared.ctx.iv) ivParts(shared.ctx.iv, parts, tagDamage);
        const cars: { i: number; k: string; seed: number; pos: number[]; ry: number; scale: number; parts: string[] }[] = []; // lot/garage cars: the fleet's damageables (boxes in the car space) become virtual parts in the house space
        CARS.forEach((C, i) => {
          const mod = carModel(C.k, C.seed); if (!mod) return;
          const s = Math.min(1, C.d / mod.L, Math.max(0.5, C.w - 0.05) / mod.W), co = Math.cos(C.ry || 0), si = Math.sin(C.ry || 0), ids: string[] = [];
          (mod.damageables || []).forEach((d, j) => {
            const b = d.box; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
            for (const px of [b.min.x, b.max.x]) for (const pz of [b.min.z, b.max.z]) { const lx = (px - mod.off[0]) * s, lz = (pz - mod.off[2]) * s, wx = C.x + lx * co + lz * si, wz = C.z - lx * si + lz * co; x0 = Math.min(x0, wx); x1 = Math.max(x1, wx); z0 = Math.min(z0, wz); z1 = Math.max(z1, wz); }
            y0 = C.y + (b.min.y - mod.off[1]) * s; y1 = C.y + (b.max.y - mod.off[1]) * s;
            const id = 'car:' + i + ':' + d.zone + ':' + j; ids.push(id);
            parts[id] = { id, type: 'car', part: d.part, side: d.side, zone: d.zone, group: null, virtual: true, floor: -1, car: i, aabb: [x0, y0, z0, x1, y1, z1], damageable: tagDamage(d.type as string), opens: () => { }, t: 0 };
          });
          cars.push({ i, k: C.k, seed: C.seed, pos: [C.x, C.y, C.z], ry: C.ry || 0, scale: s, parts: ids });
        });
        const wallAt = (f: number, axis: string, L: number): HouseRecord['walls'][number] | undefined => r.walls.find(w => w.floor === f && w.axis === axis && Math.abs((axis === 'u' ? w.v0 : w.u0) - L) < EPS);
        for (const j of r.windows) { // windows live inside the wall geometry (virtual): a box for the shot test; the separate glass joins at the damage stage
          const alongU = j.axis === 'u', y0 = Y0(j.floor), a = j.at - j.width / 2, b = j.at + j.width / 2, w = wallAt(j.floor, j.axis, j.pos), th = w ? w.thickness || 0.15 : 0.15, L = j.pos, id = 'window:' + j.id;
          const jy0 = j.y0 as number, jy1 = j.y1 as number; /* the plan sets every window's sill and head */
          parts[id] = { id, type: 'window', group: null, virtual: true, floor: j.floor, aabb: alongU ? [a, y0 + jy0, L - th / 2, b, y0 + jy1, L + th / 2] : [L - th / 2, y0 + jy0, a, L + th / 2, y0 + jy1, b], damageable: tagDamage('glass'), opens: () => { }, t: 0 };
        }
        for (const E of mirrorsCopy) { const id = 'mirror:' + E.i, ex = Math.abs(Math.cos(E.ry)) * E.w / 2 + 0.03, ez = Math.abs(Math.sin(E.ry)) * E.w / 2 + 0.03; parts[id] = { id, type: 'mirror', group: null, virtual: true, floor: E.floor, room: E.room, pos: [E.x, E.y, E.z], aabb: [E.x - ex, E.y - E.h / 2, E.z - ez, E.x + ex, E.y + E.h / 2, E.z + ez], damageable: tagDamage('glass'), opens: () => { }, t: 0 }; }

        // ---- interactables ----
        const interactables: HouseInteractable[] = [], usedMap = new Map<string, number>();
        const actOn = (e: HouseInteractable, a?: InteractionTarget): boolean => { enter(h); if (cfg.onInteract && cfg.onInteract(e, a) === false) return false; shared.inter.target = a || { target: e.ref, text: e.label, action: e._action }; e._action(); return true; };
        for (const fo of shared.ctx.leaves) { const e: HouseInteractable = { id: 'door:' + fo.id, type: fo.type === 'steel' ? 'garage_door' : 'door', floor: fo.floor, pos: [fo.cx, Y0(fo.floor) + 1.0, fo.cz], radius: 1.7, get label() { return doorText(fo); }, ref: fo, _action: () => toggleDoor(fo) }; e.act = () => actOn(e); interactables.push(e); }
        for (const it of shared.inter.items) { const k = it.type + ':' + it.id, n = usedMap.get(k) || 0; usedMap.set(k, n + 1); const e: HouseInteractable = { id: n ? k + '#' + n : k, type: it.type, floor: it.floor, pos: it.anchor.slice(), radius: it.range, angle: it.angle, get label() { return it.text(); }, ref: it, _action: it.action }; e.act = () => actOn(e); interactables.push(e); it.pub = e; }
        for (const fo of shared.ctx.leaves) fo.pub = interactables.find(e => e.ref === fo);

        // ---- LOD / draw statistics ----
        const lodObjects: THREE_NS.Object3D[] = [];
        for (const def of shared.inter.defs.values()) if (def.outer && /^(light|drawer|swing|curtain|light_switch|handle)$/.test(def.kind)) lodObjects.push(def.outer);
        for (const [id, g] of Object.entries(shared.ctx.parts || {})) if (/^(handle|shower_door|drain_pipe)$/.test(g.userData.part) && g.visible !== false) lodObjects.push(g);
        if (shared.ctx.iv) { for (const E of shared.ctx.iv.roots) lodObjects.push(E.root); }
        const countDraw = () => { let n = 0, t = 0; root.traverseVisible(o => { if (isMesh(o)) { n++; t += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } }); return { n, t: Math.round(t) }; };
        const s0 = countDraw(); for (const o of lodObjects) o.visible = false; const s1 = countDraw(); for (const o of lodObjects) o.visible = true;
        const budget = opts.drawCallBudget != null ? opts.drawCallBudget : cfg.drawCallBudget;
        const stats = { quality: h.quality, drawCalls: s0.n, drawCallsLOD1: s1.n, triangles: s0.t, trianglesLod1: s1.t, budget: budget || null, overBudget: !!budget && s0.n > budget, tBuild: performance.now() - t0 };
        shared.ctx.tBuild = stats.tBuild;
        const applyLod = (level: number): void => { const n = Math.max(0, Math.min(2, level | 0)); if (n === h.lodCurrent) return; h.lodCurrent = n; for (const o of lodObjects) o.visible = n < 1; root.visible = n < 2; if (h.destruction) h.destruction.breach.setLod(n); invalidateShadow(); };
        h.lodMin = stats.overBudget ? 1 : 0; if (h.lodMin) applyLod(h.lodMin);
        const bb = new THREE.Box3().setFromObject(house), localCenter = bb.getCenter(new THREE.Vector3());
        const center = () => { house.updateMatrixWorld(); return house.localToWorld(localCenter.clone()); };
        const distance = (focus: THREE_NS.Vector3 | { x: number; y: number; z: number }): number => center().distanceTo(focus instanceof THREE.Vector3 ? focus : new THREE.Vector3(focus.x, focus.y, focus.z));

        // ---- destruction: tags the loose groups, describes the structure and prepares the world adapter (cfg.destruction) ----
        // the stage groups go up first: the roof's timber is pieces of the house (each stretch of it breaks where the hit lands), and the structure takes them in
        if (cs) {
          const bp = buildBlueprintStage(THREE, K.DOC as Document | null, r, rectsOf);
          // the installations first: the bed is laid round their trenches, the masonry with the chases of the runs inside it
          const instGroup = buildInstallationsStage(THREE, { ...r, structure: houseStructure } as typeof r, shared.ctx.gutterInfo?.drains ?? [], shared.ctx.paving ?? []);
          const stGroups = buildStructuralStageGroups(THREE, houseStructure, (r.outbuildings || []) as readonly Outbuilding[], [...embeddedRunsOf(house), ...wallBoxRunsOf(r, shared.ctx.wallBoxShifts)], shared.ctx.blockLaid ?? [], (instGroup.userData.excavations as readonly GroundExcavation[] | undefined)?.map((e) => e.rect), shared.ctx.slabOpenings);
          // (its rafters clear of the faces of the slabs' edges they pass, finished or bare (the roof goes on before the render), its timbers cut around the water tank standing in the attic and the gutters hung on the eaves)
          const roofFraming = buildRoofFramingStage(THREE, shared.ctx.roofRects || [], undefined, [...(shared.ctx.occupied ?? []), ...bareBoxesOf(THREE, [stGroups.frame, stGroups.masonry])], [...atticKeepOut(THREE, house, Object.values(parts)), ...gutterKeepOut(shared.ctx.gutterInfo?.gutters ?? [])], (t) => { pieceRecord(t.id, ROOF_TIMBER_MATERIAL, null, { holdOn: t.kind === 'post' ? 'floor' : 'wall', holdReach: ROOF_TIMBER_REACH, holdJoint: 'nail', restsOn: t.rests, mass: t.mass, tags: ['roof_timber', t.kind], ...(t.chain.length ? { chain: t.chain } : {}), ...(t.bar ? { bar: t.bar } : {}) }); });
          const yardBoxes = instGroup.userData.yardBoxes as THREE_NS.Group | undefined; // a plan with no drains digs no sewer
          for (const sg of [bp, stGroups.foundation, stGroups.starterBars, stGroups.frame, stGroups.masonry, instGroup, ...(yardBoxes ? [yardBoxes] : []), roofFraming]) {
            gs[sg.name] = sg;
            house.add(sg);
          }
        }
        markGroups(r, root, parts);
        const structure = assembleStructure({ ...r0, structure: drawnStructure } as typeof r0, root), destruction = createHouseDestruction(root, house, structure, parts, colliders, water); h.destruction = destruction; shared.ctx.posePiece = (id: string) => destruction.pose(id); destruction.breach.setLod(h.lodCurrent);
        if (cs) {
          currentConstructionLevel = applyConstructionLevel(house, opts.constructionLevel ?? CONSTRUCTION_LEVEL_MAX);
          partStages = partStagesOf(house);
        }
        // legacy damage: `house.damage(id, point, type, amount)` still subtracts the damageable's hp (the game reads `hp`) and calls cfg.onDamage, and now also
        // becomes a hit in the core when there is a world (cfg.destruction): the piece really breaks, hides its mesh and drops what it carries. Once fractured, hp is zeroed.
        const stagePieces = (): void => {
          const R = destruction.renderer;
          if (!partStages || !R?.pieces) return;
          const list = R.pieces();
          piecesStaged = list.length;
          stageLoosePieces(list, partStages, currentConstructionLevel, stageOptsNow, stageHeld);
        };
        const strikePiece = (id: string, point: Point | null | undefined, type: string | undefined, amount: number | undefined, d: Damageable | { hpMax: number }, before: number): void => {
          if (!destruction.world) return;
          const pid = id && structure.byId.has(id) ? id : (parts[id] && parts[id].type === 'water_tank' && structure.byId.has('water_tank') ? 'water_tank' : null); if (!pid) return;
          destruction.strike(pid, point, type, amount, d);
          if (destruction.active && (d as Damageable).hp <= 0 && before > 0) { const ps = destruction.piece(pid); if (ps && ps.status !== 'broken') destruction.strike(pid, point, 'strike', 1e6, { hpMax: 1 }); }
        };
        const fire = (id: string, point?: Point | null, type?: string, amount?: number): { part: HousePart; hp: number; destroyed: boolean } | null => {
          const p = parts[id]; if (!p || !p.damageable) return null; const d = p.damageable, before = d.hp;
          d.hp = Math.max(0, d.hp - (amount != null ? amount : 1));
          if (p.type === 'water_tank' && d.hp < before && !destruction.world) water.leak(water.capacity * (1 - d.hp / d.hpMax) / 30); // R69: a shot at the tank opens a leak (empties in 30 s with the tank fully destroyed)
          if (destruction.world) strikePiece(id, point, type, amount, d, before);
          if (cfg.onDamage) cfg.onDamage(p, point, type || 'bullet');
          return { part: p, hp: d.hp, destroyed: d.hp <= 0 && before > 0 };
        };
        // walls: the wall collider carries `piece` (segment id); the game subtracts its hp and calls colliderDamage so the core receives the hit
        const colliderDamage = (c: { damageable?: Damageable; piece?: string } | null | undefined, point?: Point | null, type?: string, amount?: number): { hp: number; destroyed: boolean } | null => {
          if (!c || !c.damageable) return null; const d = c.damageable, before = d.hp; d.hp = Math.max(0, d.hp - (amount != null ? amount : 1));
          if (destruction.world && c.piece) strikePiece(c.piece, point, type, amount, d, before);
          if (cfg.onDamage) cfg.onDamage({ type: 'wall', damageable: d, collider: c }, point, type || 'bullet');
          return { hp: d.hp, destroyed: d.hp <= 0 && before > 0 };
        };

        // the still meshes cast from a few shadow-only batches; what changes casts its own shadow again (house/shadow-batches.ts)
        const shadowBatches = cfg.shadowBatches === false ? null : createHouseShadowBatches(THREE, root, { queue: cfg.shadowQueue });
        // the pits the lot's pieces are set into (a pool) and their ladders, in the world: the host's terrain digs the one, its player climbs the other
        const lotWorks = (): ReturnType<typeof lotGroundWorks> => (shared.ctx.visorScene ? { pits: [], ladders: [], solids: [] } : lotGroundWorks({ THREE, lot: gs.lot, pieces: r.items as unknown as Parameters<typeof lotGroundWorks>[0]['pieces'] }));
        const res: House = {
          version: VERSION, r: r0, name: r.name, quality: h.quality, group: root, house, groups: gs,
          floors: r.floors.map((a, i) => gs['f' + i] || new THREE.Group()), ceilings: r.floors.map((a, i) => gs['t' + i] || null), roof: gs.roof || null, lot: gs.lot || null, ground: gs.ground || null, building: gs.building || null,
          waterTank: r.waterTank ? (() => { const pt = Object.values(parts).find(p => p.type === 'water_tank') || null; return { part: pt, group: pt ? pt.group : null, pos: shared.ctx.waterTankPos || null, plant: r.waterTank }; })() : null,
          colliders, parts, cars, interactables, doors: shared.ctx.leaves, stairs: shared.ctx.stairs, labels: shared.ctx.labels, noModel,
          lights: (() => { const by: Record<string, LightRequest[]> = {}; for (const l of shared.ctx.lights) { const k = String(l.roomId != null ? l.roomId : l.room); (by[k] || (by[k] = [])).push(l); } return { list: shared.ctx.lights, byRoom: by }; })(),
          limits: shared.ctx.limits, apartment: shared.ctx.apartment, showBuilding: shared.ctx.showBuilding, buildingConfig: { floors: shared.ctx.pa, floor: shared.ctx.pf, unit: shared.ctx.pu }, unitRy: shared.ctx.unitRy || 0, night: shared.ctx.night, cut: shared.ctx.cut,
          interactives: h.IV ? ivPublish(h) : null,
          state: h.state, stats, vegetation: shared.ctx.vegInfo || null, solar: shared.ctx.solarInfo || null, water, electrical: shared.ctx.electricalInfo || null, gutters: shared.ctx.gutterInfo || null,
          // per frame: doors, parts, wind-blown laundry and (with a focus) distance LOD; dt in seconds, time in ms (rAF); focus = {x,y,z} in world coordinates
          update(dt: number, time?: number, focus?: { x: number; y: number; z: number }) {
            enter(h); if (partStages && currentConstructionLevel < CONSTRUCTION_LEVEL_MAX && destruction.renderer?.pieces && destruction.renderer.pieces().length !== piecesStaged) stagePieces(); animateDoors(dt); animateInteractive(dt); water.step(dt); if (destruction.active || destruction.statistics().falling || destruction.statistics().fragments) destruction.animate(dt); if (h.IV) ivUpdate(h, dt, time, focus); if (time != null) animateClotheslines(time); if (shared.vegMaterials) { shared.vegMaterials.update((time != null ? time : performance.now()) / 1000); shared.vegMaterials.setActors(focus ? [{ x: focus.x, y: focus.y, z: focus.z, radius: 0.9 }] : []); }
            if (focus && cfg.lod !== false) { const L = Object.assign({ interior: 45, hide: 220 }, cfg.lod), d = distance(focus), at = h.lodCurrent; let n = d > L.hide ? 2 : d > L.interior ? 1 : 0; if (n < at) n = d < (at === 2 ? L.hide : L.interior) * 0.92 ? n : at; applyLod(Math.max(n, h.lodMin)); }
            shadowBatches?.update();
          },
          show(options?: { floor?: number; cut?: boolean; lot?: boolean }) { // visibility per floor: {floor: -1 all, cut: bool, lot: bool}
            enter(h); const o = options || {}; const rr = shared.ctx.r, nA = rr.floors.length, a = o.floor == null ? -1 : o.floor, sel = a >= nA ? -1 : a, cut = !!o.cut;
            const hidden = new Set<THREE_NS.Group>();
            for (const [k, g] of Object.entries(gs)) {
              if (k.startsWith('stage:')) continue;
              let v = true;
              if (k[0] === 'f') v = sel < 0 || +k.slice(1) <= sel;
              else if (k[0] === 't') v = !cut && (sel < 0 || +k.slice(1) < sel);
              else if (k === 'roof') v = !cut && sel < 0 && (!shared.ctx.apartment || !shared.ctx.showBuilding || shared.ctx.pf === shared.ctx.pa);
              else if (k === 'attic_tank') v = (cut || sel >= 0) && (sel < 0 || nA - 1 <= sel); // attic water tank: only with the roof cut
              else if (k === 'lot') v = o.lot == null ? true : !!o.lot;
              g.visible = v;
              if (!v) hidden.add(g);
            }
            destruction.view(hidden);
            if (cs && currentConstructionLevel < CONSTRUCTION_LEVEL_MAX) {
              stageOptsNow = { roofLayer: !cut && sel < 0, lotLayer: o.lot !== false };
              applyConstructionLevel(house, currentConstructionLevel, stageOptsNow);
              stagePieces();
            }
          },
          setConstructionLevel(level: number, stageOpts?: { waterLayer?: boolean; roofLayer?: boolean; lotLayer?: boolean }) {
            enter(h);
            stageOptsNow = stageOpts ?? {};
            currentConstructionLevel = applyConstructionLevel(house, level, stageOpts);
            stagePieces();
            invalidateShadow();
            return currentConstructionLevel;
          },
          get constructionLevel() { return currentConstructionLevel; },
          excavations() { return [...(cs ? openExcavations(THREE, house) : []), ...lotWorks().pits]; },
          ladders() { return lotWorks().ladders; },
          groundSolids() { return lotWorks().solids; },
          target(o: Eye, opt?: TargetOptions) { enter(h); return targetOf(o, opt); },
          interact(o: Eye, opt?: TargetOptions) { enter(h); const a = targetOf(o, opt); if (!a) return false; return actOn(a.target && a.target.pub ? a.target.pub as HouseInteractable : { id: a.target && a.target.id || a.text, type: a.target && a.target.kit ? a.target.type as string : 'door', label: a.text, ref: a.target, _action: a.action, floor: 0, pos: [], radius: 0 } as HouseInteractable, a); },
          message() { return shared.inter.msg && performance.now() < shared.inter.msg.until ? shared.inter.msg.text : null; },
          toggleDoor(fo: DoorLeaf | string) { enter(h); toggleDoor((typeof fo === 'string' ? shared.ctx.leaves.find(f => f.id === fo) : fo) as DoorLeaf); },
          lightOn(roomId: string) { enter(h); return lightOn(roomId); },
          toggleLight(roomId: string) { enter(h); toggleLight(roomId); },
          collide(x: number, z: number, floor: number, opt?: { radius?: number; from?: readonly number[] }) { enter(h); return collideAt(x, z, floor, opt); },
          roomAt(f: number, u: number, v: number) { enter(h); return roomAt(f, u, v); },
          y0(f: number) { enter(h); return Y0(f); },
          chooseMirror(camera: THREE_NS.Camera) { enter(h); chooseMirror(camera); },
          // manual LOD: 0 full; 1 without the small interior pieces (lamps, drawers, furniture doors, curtains, switches, handles); 2 house hidden
          setLod(n: number) { enter(h); applyLod(Math.max(n, h.lodMin)); }, get lod() { return h.lodCurrent; },
          center, distance,
          // damage: the game calls it when a shot/fire hits a part; the SDK subtracts hp and notifies cfg.onDamage(part, point, type). Draws no damage (stage 3).
          damage: fire, colliderDamage,
          structure, destruction,
          partOf(obj: THREE_NS.Object3D | null | undefined): HousePart | null { for (let n: THREE_NS.Object3D | null | undefined = obj; n; n = n.parent) { const id = n.userData && n.userData.partId; if (id && parts[id]) return parts[id]; const pc = n.userData && n.userData.piece; if (pc && parts[pc.name]) return parts[pc.name]; } return null; },
          partAt(p: Point, tolerance?: number): HousePart | null { const tol = tolerance || 0.05; let m: HousePart | null = null; for (const k in parts) { const part = parts[k] as HousePart, a = part.aabb; if (a && p.x >= a[0] - tol && p.x <= a[3] + tol && p.y >= a[1] - tol && p.y <= a[4] + tol && p.z >= a[2] - tol && p.z <= (a[5] as number) + tol) { m = part; break; } } return m; },
          dispose() { enter(h); shadowBatches?.dispose(); destruction.deactivate(); if (h.IV) ivDispose(h);  root.traverse(o => { if (isMesh(o) && o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); if (o.type === 'Reflector' && 'dispose' in o && typeof o.dispose === 'function') o.dispose(); }); root.removeFromParent(); },
          internal: { h, ctx: shared.ctx, inter: shared.inter, partState: shared.partState, doorState: shared.doorState, mirrors: shared.mirrors },
        };
        return res;
      }
  const defined: KernelBuildBuild = { build };
  Object.assign(K, defined);
}
