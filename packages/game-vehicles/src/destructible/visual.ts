/**
 * What the player sees of the destruction model: hinged door and lid panels, the battery, tow hitch and mirrors that the zones do not draw,
 * bullet holes, lights out, tyres that melt and the parts that come off and fall.
 *
 * It only uses the kit (`kit._` helpers such as `fling`, `cutPanel`, `pivotOf`), so a part that comes off is flung with the same ballistic
 * animation the explosion uses, and a vehicle that is rebuilt (`reset`) gets a fresh set of meshes.
 */
import { DEFERRED_QUEUE_ID, drainDetached } from '@adatechnology/game-contracts'
import type { DeferredQueue, WorkerCoordinator } from '@adatechnology/game-contracts'
import type { BufferGeometry, InstancedMesh, Material, Matrix4, Mesh, MeshStandardMaterial, Object3D, Raycaster, Vector3 } from '../three-types'

import type { BuildContext, KitShared, SceneNode, Three } from '../types'
import type { SkinWork } from './types'
import type { DamageZone, VehicleContext, VehicleKit, VehicleLamp } from '../api'
import type { ZoneBox } from '../zone-core'
import type { PartDef, VehicleModel } from './model'
import { raycastIndexed, warmTriIndex } from '../tri-index'
import type { Box3 } from '../three-types'
import type { CreaseWork } from './crease-queue'
import { subdivideNear } from './subdivide-near'
import { trianglesOf } from './edge-probe'
import { DOOR_CARD_COLOR, DOOR_DEPTH, DOOR_EDGE_SIDES, DOOR_LINER_DARK, startDoorEdges } from './door-edges'
import type { DoorEdgeHost } from './door-edges'
import { CONSEQUENCE_UNITS_PER_STEP, CONSEQUENCE_WEIGHT } from './consequence-queue'
import type { ConsequenceQueue } from './consequence-queue'
import { closeDoorSkin, cutStripOverDoor, isDoorSeam, leaveDeepSkinOnBody, sideFaceBottom } from './door-open'
import { DoorSkinCache } from './door-skin-cache'
import { DOOR_TEAR_FRAMES, DoorTears } from './door-tear'
import type { ImpactLater } from '../impact-dent'
import type { DoorTearStats, LeafPose } from './door-tear'
import type { CachedDoorSkin, DoorSkinCacheStats, DoorSkinSpec } from './door-skin-cache'
export type { DoorSkinCacheStats } from './door-skin-cache'
export type { DoorTearStats } from './door-tear'
import { buildTrunkBay, TRUNK_CARPET_COLOR, TRUNK_CARPET_ROUGHNESS } from './trunk-bay'
import { LID_FACING, LID_OUTWARD } from './lid-opening'
import { measureLidOpening, rearPanesOf } from './lid-measure'
import type { LidBay, LidOpening, LidRegion } from './lid-opening'
import { holeMarkGeometry, holeMarkMaterial } from './hole-mark'
import type { MarkLook } from './hole-mark'
import { HOLE_MIN_MARK } from '../hole-shape'
import { pressDent, sheetMeshesAt, surfaceAlong } from './dent-at'
import type { DentSpec } from './dent-at'

/** A node the visuals move, hide or cut: most are meshes of the body, read as one (a group just has no geometry). */
type Obj = Mesh<BufferGeometry, MeshStandardMaterial> & SceneNode

/** Takes a part that came off in place of the ballistic fling: the part, the holder that carries its drawn meshes (in the effects group, at the centre of the part), and the throw it would have had. */
/** Takes a part that came off: true when it will look after the part (move and, in the end, remove it); false leaves it to the vehicle's own fling. */
export type PartSink = (part: PartDef, holder: Object3D, velocity: readonly [number, number, number], spin: readonly [number, number, number]) => boolean

export interface DetachOptions {
  /** `tool` drops the part gently, `break` throws it. */
  by: 'tool' | 'break'
  /** Impulse direction in `c.vehicle` coordinates (default: away from the vehicle centre). */
  away?: [number, number, number]
}

/** A mark lies this far off its panel, metres: enough for the depth buffer at a few metres, too little to read as standing off the panel at a grazing view. */
const HOLE_LIFT = 0.001
/** How many holes one instanced batch draws before a new batch starts (a door full of holes still draws as one). */
const HOLE_BATCH_CAPACITY = 64
/** What a door's cut keeps of the body: its skin and what lies within this of it (the card sits at `DOOR_DEPTH`); deeper is the body behind the door, metres. */
const DOOR_SKIN_DEPTH = 0.09
/** A part that goes with a lid lies this near its region, metres. */
const LID_FOLLOWER_NEAR = 0.03
/** The rubber seal along the trunk's sill: a lit dark grey, never black (the carpet's is `TRUNK_CARPET_COLOR`). */
const TRUNK_SEAL_COLOR = '#2a2b2d'
/** A part of the model within this of a door's zone and no larger than this, metres, is a part of the door (a pull, a knob, a speaker). */
const DOOR_TRIM_MARGIN = 0.03
const DOOR_TRIM_SIZE = 0.3
/** A part at the foot of a door this far inside its skin is on the floor, metres. */
const DOOR_FLOOR_DEPTH = 0.2
/** A piece of a door's skin narrower than this across its two longest sides, metres, is a crease or a line laid on the panel, not the panel. */
const DOOR_SHELL_PANEL = 0.1
/** The door card stands this far proud of the door's flat inner panel, metres. */
const DOOR_CARD_PROUD = 0.004
/** The tow hitch's receiver and swan neck: black powder-coated steel, under the rear skirt. */
const HITCH_BRACKET_COLOR = '#1d2024'
const DOOR_LINER_COLOR = '#5a5e64'
/** A strip that crosses a door opening: this thin (a belt moulding with its ledge), and within this of the door's height. */
const DOOR_STRIP_THIN = 0.13
const DOOR_STRIP_NEAR = 0.04
/** A crease drawn along the side is a ribbon up to this tall. */
const DOOR_STRIP_TALL = 0.22
/** The body's own shell is not a strip (a painted livery band is, at some 25 000); and up to this over the door's bottom is its sill. */
const DOOR_STRIP_VERTICES = 60000
const DOOR_SILL = 0.25
/** A strip reaching this far over a door, metres, is cut at its edge: any length of it left on the body stands across the opening. */
const DOOR_STRIP_OVER = 0.05
/** A part that hangs on a door reaches no further than this past the door's edges along the car, metres; longer, it is cut at the edges (a cabin's trim panel drawn per seat row, a livery stripe, a step rail). */
const DOOR_FIT_SLACK = 0.01
/** What a cut leaves over the door shorter than this, metres, stays on the body: a sliver of a part that is the next door's. */
const DOOR_FIT_MIN = 0.03
/** A door's cut goes this far past the lower edge of its pane, metres. */
const DOOR_TOP_OVER_PANE = 0.03
/** How far outside a lamp's box a glowing piece still belongs to that lamp, metres. */
const LAMP_BOX_MARGIN = 0.03
/** A material glows when its emissive colour is brighter than this (the sum of its channels) at an intensity over zero. */
const GLOW_MIN_EMISSIVE = 0.05
/** A lamp's mirror chrome (its reflector bowl, the bezel of a projector): this metallic, this smooth and this bright. Lit by the scene it reads as a lit lamp. */
const MIRROR_MIN_METALNESS = 0.8
const MIRROR_MAX_ROUGHNESS = 0.35
// linear colour, as three.js holds it (#b8bcbf, the kit chrome, is about 0.48)
const MIRROR_MIN_LIGHTNESS = 0.4
/** Above this many joules of hit points a pane is laminated in the model (a windshield, any pane of an armoured car). */
const LAMINATED_HP = 1000
/** A closed hood sits this far under the fenders, and this much of the drawn gap round it closes, metres. */
const HOOD_SINK = 0.002
const HOOD_GAP_CLOSED = 0.016
/** A door handle: from its door's free edge, and its size, metres. */
const DOOR_HANDLE_INSET = 0.12
const DOOR_HANDLE_MIN = 0.07
const DOOR_HANDLE_MAX = 0.24
const DOOR_HANDLE_THIN = 0.07
const DOOR_HANDLE_OUTSIDE = 0.15
/** A door without a handle drawn is taken at this share of its height, where the fleet's drawn handles are (just under the belt line: 0.81 to 0.94, median 0.84). */
const DOOR_GRIP_HEIGHT = 0.84
/** Seating a pane on the shell: how far past its edge to look, how far along its normal the shell may be, how many of its vertices to sample, how proud of the shell it stays, metres. */
const PANE_SEAT_OUT = 0.05
const PANE_SEAT_IN = -0.05
const PANE_SEAT_REACH = 0.14
const PANE_SEAT_SAMPLES = 24
const PANE_SEAT_LIFT = 0.004
const PANE_FRAME_NEAR = 0.07
const PANE_MIN_SLOPE = 0.01
const PANE_EDGE_BAND = 0.03
const PANE_REACH_STEP = 0.01
const PANE_REACH_MAX = 0.25
const COWL_UNDER_GLASS = 0.0
const COWL_NEAR_PANE = 0.08
/** Under a windshield: a plate is thinner than this; the dashboard is up to this tall. */
const COWL_PLATE = 0.06
const COWL_DASH = 0.5
/** Both run across the car and are deep front to back, unlike the frame of a side window. */
const COWL_DEEP = 0.3
/** A window frame lies within this of its pane and runs along most of it. */
const WINDOW_FRAME_NEAR = 0.06
const WINDOW_FRAME_SPAN = 0.6
const DASHBOARD_COLOR = '#121314'
/** The plate is cut in pieces this long, metres. */
const COWL_CUT_SUB = 0.1
/** How far past a pane's outline the faces are split for its cut, metres. */
const COWL_CUT_MARGIN = 0.08
/** The body under a pane deeper than this is cut away, metres. */
const SKIN_UNDER_PANE = 0.025
const SKIN_EDGE_KEPT = 0.06
/** A pane facing the side more than this is a side window. */
const SIDE_PANE_FACING = 0.6
const COWL_LONG = 0.8
/** The bars of a frame: few vertices and long; the band that takes their place. */
const PANE_BAR_VERTICES = 48
const PANE_BAR_LENGTH = 0.3
const PANE_BORDER = 0.03
const PANE_BORDER_LIFT = 0.003
type PaneSeat = { readonly normal: Vector3; readonly samples: Array<{ readonly at: Vector3; readonly by: number }> }
/** A mirror the model draws: small, and this near where the part stands, metres. */
const DRAWN_MIRROR_SIZE = 0.3
const DRAWN_MIRROR_REACH = 0.4
const DRAWN_MIRROR_MOUNT = 0.2
const MIRROR_GLASS_FIT = 0.76
const MIRROR_GLASS_PROUD = 0.001
const MIRROR_FACE_DEPTH = 0.012
/** A mirror's glass is a thin plate facing the rear, not any small chrome near it. */
const MIRROR_GLASS_THIN = 0.04
/** A wheel's radius when the model does not say, and the share of it that is the tyre's sidewall (a 65 profile). */
const DEFAULT_WHEEL_RADIUS = 0.3
const SIDEWALL_SHARE = 0.3
const MIRROR_GLASS_MIN = 0.05
/** A mirror shows what is behind it: darker than chrome, or it reads as a white square against the sky. */
const MIRROR_GLASS_COLOR = '#59636a'
function isGlowing(material: { emissive?: { r: number; g: number; b: number }; emissiveIntensity?: number }): boolean {
  const { emissive, emissiveIntensity } = material
  return !!emissive && (emissiveIntensity ?? 0) > 0 && emissive.r + emissive.g + emissive.b >= GLOW_MIN_EMISSIVE
}
/** Whether a mesh still draws a triangle: a cut can take every one away and leave a geometry with no position at all. */
function hasTriangles(mesh: Obj): boolean {
  return (mesh.geometry.attributes.position?.count ?? 0) >= 3
}
function isMirrorChrome(material: { metalness?: number; roughness?: number; color?: { r: number; g: number; b: number } }): boolean {
  const { metalness, roughness, color } = material
  return (metalness ?? 0) >= MIRROR_MIN_METALNESS && (roughness ?? 1) <= MIRROR_MAX_ROUGHNESS && !!color && (color.r + color.g + color.b) / 3 >= MIRROR_MIN_LIGHTNESS
}

export class VehicleVisuals implements CreaseWork {
  readonly kit: VehicleKit
  readonly c: VehicleContext
  readonly model: VehicleModel
  private readonly I: KitShared
  private readonly THREE: Three
  private readonly byId = new Map<string, PartDef>()
  /** Meshes created for parts the vehicle does not draw (battery, hitch, generated mirrors). */
  private readonly extra = new Map<string, Object3D[]>()
  /** Hinged panels created for the doors and the lid, by part id. */
  readonly plates = new Map<string, Object3D>()
  private readonly gone = new Set<string>()
  /** Where a part that comes off goes instead of the fling (a physics engine takes it as a body); null: the fling. */
  sink: PartSink | null = null
  private detaching: PartDef | null = null
  /**
   * The holder of each piece that came off (a door, a lid, a wheel), by the part it came from: the fling or the host's engine (`sink`) moves it out of the vehicle's node,
   * and it is drawn wherever it lies, so a ray still meets it there (CLAUDE.md §7: the shot hits what is drawn).
   */
  readonly thrown = new Map<Object3D, string>()
  /** Shows or hides the plate and the recess of a door or lid by its state (see `showWhenOpen`). */
  private readonly syncPlates = new Map<string, () => void>()
  /** Doors and lids whose own skin was cut from the body and hung on the hinge (true), or that had none to take and keep the plate (false). */
  private readonly skins = new Map<string, boolean>()
  /** The doors and lids a blast tears, cut after its dent and delivered in a fixed frame (`door-tear.ts`). */
  private readonly tears: DoorTears
  /** Frames the cut of a torn leaf takes (`DOOR_TEAR_FRAMES`); 0: the leaf is cut by the step that hangs its skin, on this thread, as before. */
  private readonly tearFrames: number
  /** What each leaf waiting for its cut does once its skin is hung: the throw (`detach`). */
  private readonly afterTear = new Map<string, { p: PartDef; piv: Object3D; go: () => void }>()
  /** The leaves torn since the last flush, whose cut is not yet submitted (`flushTears`). */
  private readonly wanted = new Set<string>()
  /** The leaves a snapshot step already queued will make jobs for (null: none queued). */
  private snapshotIds: Set<string> | null = null
  /** How high each door's cut reaches. */
  private readonly doorTops = new Map<string, number>()
  /**
   * The panes each door carries and the panes of the rear window, as the model built them, read once on the intact vehicle. What a leaf is does not
   * change with what happened to it: a door whose window was shot out is still cut up to its window line and still takes the window's frame and seals.
   * Read at the time of the cut instead (a broken pane is hidden, so it was not found), the door was cut at the top of its damage zone: a strip of
   * its skin stayed on the body across the opening and the frame of the window stood in the air.
   */
  private readonly leafGlass = new Map<string, Obj[]>()
  /** The box of those panes in the vehicle's space, as built: a broken pane's own box is that of what is left of it. */
  private readonly leafGlassBox = new Map<string, Box3>()
  private readonly paneBox = new Map<Obj, Box3>()
  private rearGlass: Obj[] = []
  /** The shut lines drawn on the body at a door's edges, by line: the doors whose edge it marks. Shown only while all of them are closed. */
  private readonly seams = new Map<Obj, Set<string>>()
  /** Doors and lids standing open now. */
  private readonly openNow = new Set<string>()
  /** How each lid opens (`lidOpeningOf`), measured once on the closed body. */
  private readonly lidOpenings = new Map<string, LidOpening>()
  private lightsOn = true
  /** Heavy body meshes whose triangle index is still to build (null once done). */
  private warming: Obj[] | null
  /** A panel was torn off since the last `pump`: that frame already paid for the cut, the smoothing starts on the next one. */
  private tornThisFrame = false
  /** A shared crease queue owns the smoothing: `pump` only closes the frame of the cut. */
  private queued = false
  /** A panel was torn and the queue has not asked yet: the first `pendingUnits(frame)` after it holds the work for that frame. */
  private holdArmed = false
  private holdFrame = -1
  /** Normal smoothing still running, by mesh: a mesh cut again gets a new task and the old one is dropped. */
  private readonly smoothing = new Map<Obj, { geo: BufferGeometry; step: (deadline: number, clock?: () => number) => boolean }>()
  /** The bullet holes of one carrier and material, drawn as one instanced batch each (a door full of holes still draws as one). */
  private readonly holes = new Map<string, InstancedMesh[]>()
  readonly hood: { id: string; open: number; sign: number } | null
  /** The doors' skins cut ahead of time by the workers (`door-skin-cache.ts`), when the car was given a coordinator. */
  private doorSkins: DoorSkinCache | null = null
  /** The coordinator the car is given, or the way to ask for it: a car built before its host attached (the scenery) takes it in `pump`. */
  private readonly workersOf: () => WorkerCoordinator | undefined

  constructor(kit: VehicleKit, c: VehicleContext, model: VehicleModel, workers?: WorkerCoordinator | (() => WorkerCoordinator | undefined), tearFrames: number = DOOR_TEAR_FRAMES) {
    this.workersOf = typeof workers === 'function' ? workers : () => workers
    this.tearFrames = tearFrames
    this.tears = new DoorTears({ THREE: kit.THREE, c, I: (kit as unknown as { _: KitShared })._, depth: DOOR_SKIN_DEPTH, panel: DOOR_SHELL_PANEL, doors: () => this.doorSpecs(), cardPlane: (z) => this.cardPlaneAt(z) }, this.workersOf, (mesh) => this.smoothing.delete(mesh as Obj), tearFrames)
    ;(c as { smoothLater?: (mesh: Obj) => void }).smoothLater = (mesh) => this.smoothLater(mesh)
    this.kit = kit
    this.c = c
    this.model = model
    this.I = (kit as unknown as { _: KitShared })._
    this.THREE = kit.THREE
    for (const p of model.parts) this.byId.set(p.id, p)
    c.root.updateMatrixWorld(true)
    this.hood = this.nameHood()
    this.seatPanes()
    this.seatDoorHandles()
    this.seatHood()
    this.warming = (c.deform as Obj[]).filter((msh) => msh.geometry && msh.geometry.attributes.position && msh.geometry.attributes.position.count >= 1500)
    if (!this.warming.length) this.warming = null
    const inverse = this.I.worldInverseOf(c)
    this.rearGlass = rearPanesOf(kit, c)
    for (const g of this.rearGlass) this.paneBox.set(g, (this.I.localBox(c, g, inverse) as Box3).clone())
    for (const p of model.parts) {
      const z = p.role === 'door' ? this.zone(p) : undefined
      if (!z) continue
      const panes = this.I.windowsOver(c, z, inverse) as Obj[]
      const box = new this.THREE.Box3()
      for (const g of panes) {
        const own = (this.I.localBox(c, g, inverse) as Box3).clone()
        this.paneBox.set(g, own)
        box.union(own)
      }
      this.leafGlass.set(z.id, panes)
      this.leafGlassBox.set(z.id, box)
    }
    for (const p of model.parts) {
      if (p.role === 'door' || p.role === 'lid') this.makePlate(p)
      else if (p.role === 'mirror' && !this.mirrorObjects(p).length) this.makeMirror(p)
      else if (p.role === 'battery' && p.mechanical) this.makeBattery(p)
      else if (p.role === 'hitch') this.makeHitch(p)
    }
    this.startDoorSkins()
  }

  /** Starts the doors' skin cache once the car has a coordinator (at once, or in a later `pump` when its host attached after it was built). */
  private startDoorSkins(): void {
    const workers = this.workersOf()
    if (workers) this.doorSkins = new DoorSkinCache({ THREE: this.THREE, c: this.c, I: this.I, depth: DOOR_SKIN_DEPTH, panel: DOOR_SHELL_PANEL, doors: () => this.doorSpecs() }, workers)
  }

  /**
   * The doors and lids whose skin is still on the body: a door with the rectangle its cut takes before the side's face is measured (`takeSkin`), a lid with the region
   * its opening cuts (`lidOpening`). The gate of a bed (a wall with two faces: a second cut takes the rest of the wall) is cut in the frame.
   */
  private doorSpecs(): DoorSkinSpec[] {
    const out: DoorSkinSpec[] = []
    for (const p of this.model.parts) {
      if ((p.role !== 'door' && p.role !== 'lid') || this.skins.has(p.id)) continue
      const z = this.zone(p)
      if (!z) continue
      if (p.role === 'door') {
        out.push({ id: p.id, zone: z, rect: this.doorRect(z) })
        continue
      }
      const region = this.lidOpening(p, z).region
      if (!region.wall) out.push({ id: p.id, zone: z, rect: [0, 0, 0, 0], lid: { shape: region.shape, outward: region.outward, facing: LID_FACING, bounds: region.bounds, sdf: region.sdf } })
    }
    return out
  }
  /** A door's cut, before the side's face under it is measured: in from its two edges, up from its bottom, up to the pane it carries. */
  private doorRect(z: DamageZone): [number, number, number, number] {
    const B = z.box
    // up to the pane it carries: no strip of shell stays across the opening over the door
    const glassBox = this.leafGlassBox.get(z.id) ?? new this.THREE.Box3()
    const top = glassBox.isEmpty() ? B.y1 - 0.02 : Math.max(B.y1 - 0.02, glassBox.min.y + DOOR_TOP_OVER_PANE)
    return [B.x0 + 0.03, B.x1 - 0.03, B.y0 + Math.min(0.08, (B.y1 - B.y0) * 0.1), top]
  }
  /** What the doors' skins cut ahead of time came to: answers ready, doors that took one, doors cut in the frame (and why), bytes held. Null with no coordinator. */
  doorSkinStats(): DoorSkinCacheStats | null {
    return this.doorSkins?.stats() ?? null
  }
  /** Lets go of what this car keeps for later (the doors' skins cut ahead of time). */
  dispose(): void {
    this.doorSkins?.dispose()
    this.tears.dispose()
    this.afterTear.clear()
  }
  /** The cuts of the torn doors and lids: made, hung, from where, dropped. */
  doorTearStats(): DoorTearStats {
    return this.tears.stats()
  }
  /**
   * What a blast's impact leaves to later (`kit.impact`'s `later`): the dent is recorded and made by the car's job (`door-tear.ts`), the stain and scratches wait in a step of
   * `queue`. Undefined with `tearFrames: 0`: the impact dents the body in the frame, as a bullet's does.
   */
  blastLater(queue: ConsequenceQueue): ImpactLater | undefined {
    if (this.tearFrames <= 0) return undefined
    return {
      dent: (spec) => this.tears.record(spec, this.leafPose()),
      surface: (run) => {
        const pose = this.leafPose()
        queue.push('surface', 'blast', CONSEQUENCE_WEIGHT.surface, () => this.atPose(pose, run), this.skinVertices())
      },
    }
  }
  /** Where the leaves on the car's body stand now (its doors, lid and hood on their hinges): what a blast found, for the steps that make its marks and its dent later. */
  private leafPose(): LeafPose {
    const leaves = new Set<Object3D>(this.plates.values())
    if (this.c.hood?.piv) leaves.add(this.c.hood.piv)
    return [...leaves]
      .filter((o) => o.parent === this.c.vehicle)
      .map((o) => ({ o, parent: this.c.vehicle, position: o.position.clone(), quaternion: o.quaternion.clone(), scale: o.scale.clone() }))
  }
  /**
   * Runs `run` with the leaves still on the body put back where `pose` has them, and then where they are: the stain and the scratches a blast leaves are made on the car as
   * the blast found it (a hood it pops open swings a few degrees by the step that makes them, and the step comes earlier or later with what else is queued).
   */
  private atPose(pose: LeafPose, run: () => void): void {
    const moved = pose.filter((l) => l.o.parent === l.parent && !(l.o.position.equals(l.position) && l.o.quaternion.equals(l.quaternion) && l.o.scale.equals(l.scale)))
    if (!moved.length) return run()
    // the leaf's matrix is set and its own transform left alone: a hinge read by its angle (`rotation`) keeps the very numbers it had
    const auto = moved.map((l) => l.o.matrixAutoUpdate)
    const local = moved.map((l) => l.o.matrix.clone())
    for (const l of moved) {
      l.o.matrixAutoUpdate = false
      l.o.matrix.compose(l.position, l.quaternion, l.scale)
    }
    this.c.root.updateMatrixWorld(true)
    try {
      run()
    } finally {
      moved.forEach((l, k) => {
        l.o.matrix.copy(local[k]!)
        l.o.matrixAutoUpdate = auto[k]!
      })
      this.c.root.updateMatrixWorld(true)
    }
  }
  /** The car's consequence queue, where `detach` queues a part torn outside any `deferInto` scope (set by `impl`; null: no queue, every tear is made at once). */
  tearQueue: (() => ConsequenceQueue) | null = null
  /** The named opt-out of `detach`'s deferral (`VehicleDestructibleOptions.tearsAtOnce`): a tear outside `deferInto` is made in the caller's frame, as before. */
  tearsAtOnce = false
  /** The test seam of `VehicleDestructibleOptions.skinProbe`: told each time the car's own thread does the work of hanging a skin. */
  skinProbe: ((work: SkinWork) => void) | null = null
  /** Where a blast's consequences wait (`impl.explosive`), and whether what is detached now goes there instead of happening at once. */
  private later: ConsequenceQueue | null = null
  private deferring = false
  /** Runs `run` with what it detaches queued in `queue` (in steps of `consequence-queue.ts`) instead of done at once. */
  deferInto(queue: ConsequenceQueue, run: () => void): void {
    const was = [this.later, this.deferring] as const
    this.later = queue
    this.deferring = true
    try {
      run()
    } finally {
      try {
        if (!was[1]) this.flushTears()
      } finally {
        ;[this.later, this.deferring] = was
      }
    }
  }
  /**
   * The leaves a blast (or the queue's steps after it) tore while consequences were queued: once the blast's dent is on the body, their cut is snapshotted and
   * submitted, and the step that hangs each skin is queued in its fixed frame; the throw follows it (`applyTear`). A leaf with no cut to wait for is cut by a step of its own.
   */
  private flushTears(): void {
    if ((!this.wanted.size && !this.tears.hasFresh()) || !this.later) return
    const q = this.later
    const ids = [...this.wanted]
    this.wanted.clear()
    if (this.tearFrames <= 0) {
      for (const id of ids) this.cutInStep(id)
      return
    }
    // the car is snapshotted once the steps this blast queued before it (the other parts it tears off, some of them cut the body) have run: a job made from a body they then change would be dropped
    if (this.snapshotIds) {
      for (const id of ids) this.snapshotIds.add(id)
      return
    }
    const at = q.lastStep()
    if (at <= q.now()) {
      this.snapshot(ids, q)
      return
    }
    this.snapshotIds = new Set(ids)
    q.pushFrom('snapshot', 'blast', at, CONSEQUENCE_WEIGHT.snapshot, () => {
      const waiting = [...(this.snapshotIds ?? [])]
      this.snapshotIds = null
      this.deferInto(q, () => this.snapshot(waiting, q))
    })
  }
  /** Snapshots the car for the recorded impacts and the leaves `ids` and queues what the job's frames hang. */
  private snapshot(ids: readonly string[], q: ConsequenceQueue): void {
    const dues = this.tears.schedule(ids, q, this.placeTear(q))
    for (const id of ids) if (!dues.has(id)) this.cutInStep(id)
  }
  /** A leaf with no cut to wait for is cut by a step of its own. */
  private cutInStep(id: string): void {
    const entry = this.afterTear.get(id)
    if (!entry) return
    this.afterTear.delete(id)
    this.skinStep(entry.p, entry.piv, entry.go)
  }
  /** Queues the step that hangs a leaf's skin in the first frame not before `earliest` with room, and answers it: the frame its cut is due. */
  private placeTear(q: ConsequenceQueue): (id: string, earliest: number, units: number, count: number) => number {
    return (id, earliest, units, count) => {
      const due: number = q.pushFrom('skin', id, earliest, units, () => this.deferInto(q, () => this.applyTear(id, due, q)), this.tears, count)
      return due
    }
  }
  /** Hangs the skin of a leaf whose cut is due now and queues its throw for the next step; a cut made stale by a dent in the meantime is made again from a new snapshot. */
  private applyTear(id: string, due: number, q: ConsequenceQueue): void {
    if (this.tears.dueOf(id) !== due) return
    const entry = this.afterTear.get(id)
    const piv = this.plates.get(id)
    if (!piv || piv.parent !== this.c.vehicle || this.skins.has(id)) {
      this.tears.cancel(id)
      return
    }
    if (this.tears.mustRedo(id)) {
      this.tears.schedule([id], q, this.placeTear(q), true)
      return
    }
    // the throw is queued before the skin's edges so the steps they take count against the step it holds
    this.afterTear.delete(id)
    if (entry) q.pushFrom('fling', id, q.now() + 1, CONSEQUENCE_WEIGHT.fling, entry.go)
    this.skins.set(id, this.takeSkin(id, piv, true))
  }
  /** The step that hangs a leaf's skin on this thread, cutting it there (no worker, or a leaf the cut ahead cannot take), and the throw after it. */
  private skinStep(p: PartDef, piv: Object3D, go: () => void): void {
    this.toLaterAfterJob(
      'skin',
      p.id,
      CONSEQUENCE_WEIGHT.skin,
      () => {
        if (!this.skins.has(p.id) && piv.parent === this.c.vehicle) this.skins.set(p.id, this.takeSkin(p.id, piv, true))
        this.toLater('fling', p.id, CONSEQUENCE_WEIGHT.fling, go)
      },
      true,
      this.skinVertices(),
    )
  }
  /** Vertices of the body's skin: what a step that takes, mends or measures the body walks (`consequence-cost.ts`). */
  private skinVertices(): number {
    return (this.c.deform ?? []).reduce((n, m) => n + (m.geometry.attributes.position?.count ?? 0), 0)
  }
  /** Queues a step; one that `defers` queues in its turn what it detaches (a skin queues its edges), any other does it then. `count`: what the step is handed to process. */
  private toLater(kind: keyof typeof CONSEQUENCE_WEIGHT, key: string, units: number, run: () => void, defers = false, count?: number): void {
    const q = this.later!
    q.push(kind, key, units, defers ? () => this.deferInto(q, run) : run, count)
  }
  /**
   * A step that cuts the body (a leaf the job has no spec for, a panel torn off): the job in flight photographed that body and dents and cuts it by the photograph, so the step
   * waits for the job's last change of the body (`settledAt`, asked again when it runs: a job made again moves it) and cuts the dented body, as a door's cut does. A cut inside the
   * window makes the job stale, and it is made again with its leaves hung a window later.
   */
  private toLaterAfterJob(kind: keyof typeof CONSEQUENCE_WEIGHT, key: string, units: number, run: () => void, defers = false, count?: number): void {
    const q = this.later!
    const go = (): void => {
      const at = this.tears.settledAt()
      if (at < q.now()) return run()
      q.pushFrom(kind, key, at + 1, units, defers ? () => this.deferInto(q, go) : go, undefined, count)
    }
    this.toLater(kind, key, units, go, defers, count)
  }
  /**
   * The edges, trim and strip of a door whose skin was just hung (with the hinge closed): at once, or, while consequences are queued, the scan of the
   * car in pieces of at most a step's budget, its rays a side a step, then the band, trim and strip; each with the hinge closed again.
   */
  private doorTail(id: string, piv: Object3D, z: DamageZone, top: number, objs: Obj[]): void {
    this.skinProbe?.('doorTail')
    const host: DoorEdgeHost = { THREE: this.THREE, c: this.c, paint: () => this.paint(), makeMaterial: (color, o) => this.I.makeMaterial(color, o) }
    const job = startDoorEdges(host, piv, z, this.doorTops.get(id) ?? top - 0.02, objs.some((o) => o.userData.doorShell))
    const strips = (only?: readonly Obj[]): void => this.cutStripsAcross(piv, z, this.I.worldInverseOf(this.c), only)
    if (!this.deferring) {
      for (const t of job.targets) job.scan(t)
      for (let side = 0; side < DOOR_EDGE_SIDES; side++) job.rays(side)
      job.finish()
      this.liftDoorTrim(objs, z)
      return strips()
    }
    const closed = (run: () => void) => (): void => {
      const q = piv.quaternion.clone()
      piv.quaternion.identity()
      this.c.root.updateMatrixWorld(true)
      try {
        run()
      } finally {
        piv.quaternion.copy(q)
        this.c.root.updateMatrixWorld(true)
      }
    }
    // the meshes in groups of at most a step's budget, by their triangles; the scan cuts a mesh larger than a step in pieces of a step
    type Piece<T> = { o: T; from: number; to: number }
    const inGroups = <T extends Object3D>(kind: 'edgeScan' | 'strips', list: readonly T[], run: (group: readonly Piece<T>[]) => void): void => {
      const units = (tris: number): number => Math.ceil((tris * CONSEQUENCE_WEIGHT[kind]) / 1000)
      const most = kind === 'edgeScan' ? Math.floor((CONSEQUENCE_UNITS_PER_STEP * 1000) / CONSEQUENCE_WEIGHT[kind]) : Infinity
      let group: Piece<T>[] = []
      let tris = 0
      const close = (): void => {
        const g = group
        if (g.length) this.toLater(kind, id, units(tris), closed(() => run(g)), false, tris)
        group = []
        tris = 0
      }
      for (const o of list) {
        const n = trianglesOf(o)
        for (let from = 0; from === 0 || from < n; from += most) {
          const m = Math.min(n - from, most)
          if (group.length && units(tris + m) > CONSEQUENCE_UNITS_PER_STEP) close()
          group.push({ o, from, to: from + most })
          tris += m
        }
      }
      close()
    }
    inGroups('edgeScan', job.targets, (g) => g.forEach((p) => job.scan(p.o, p.from, p.to)))
    const targetTris = job.targets.reduce((n, o) => n + trianglesOf(o), 0)
    for (let side = 0; side < DOOR_EDGE_SIDES; side++) this.toLater('edgeSide', id, CONSEQUENCE_WEIGHT.edgeSide, closed(() => job.rays(side)), false, targetTris)
    this.toLater('edgeBand', id, CONSEQUENCE_WEIGHT.edgeBand, closed(() => {
      job.finish()
      this.liftDoorTrim(objs, z)
    }))
    // the strips weigh what they look at: a mesh passed over at the first test costs nothing
    inGroups('strips', (this.c.vehicle.children as Obj[]).filter((o) => this.mayStrip(o, piv)), (g) => strips(g.map((p) => p.o)))
  }
  // ---- lookups -----------------------------------------------------------------------------------------------------------------------------
  private zone(p: PartDef): DamageZone | undefined {
    return p.zoneId ? this.kit.zonesOf(this.c).find((z) => z.id === p.zoneId) : undefined
  }
  private nameHood() {
    const c: BuildContext = this.c
    if (!c.hood) return null
    const z = this.kit.zonesOf(this.c).find((q) => q.type === 'hood')
    const id = z ? z.id : this.model.parts.find((p) => p.role === 'hood')?.id
    if (!id) return null
    c.hood.piv.name = id
    c.hood.piv.userData.plateOf = id
    return { id, open: c.hood.open as number, sign: (c.hood.sign || 1) as number }
  }
  private mirrorObjects(p: PartDef): Obj[] {
    const own = this.extra.get(p.id)
    if (own) return own as Obj[]
    const door = this.kit.zonesOf(this.c).find((z) => z.type === 'door' && p.tags.includes(z.side < 0 ? 'left' : 'right') && (z.mirrors ?? []).length)
    return door ? (door.mirrors as Obj[]).filter((o) => o.parent) : []
  }

  /** The objects that make a part, as they are now (empty when the part has no visible mesh or it has already come off). */
  objectsOf(partId: string): Object3D[] {
    const p = this.byId.get(partId)
    if (!p || this.gone.has(partId)) return []
    const z = this.zone(p)
    switch (p.role) {
      case 'door':
      case 'lid': {
        const g = this.plates.get(p.id)
        return g && g.parent ? [g] : []
      }
      case 'hood':
        return this.c.hood && this.hood?.id === p.id ? [this.c.hood.piv] : []
      case 'bumper':
        return z ? (z.owned as Obj[]).filter((o) => o.parent) : []
      case 'light':
        return this.lampsOf(p)
          .map((L) => L.group)
          .filter((g) => g && g.parent)
      case 'rim':
        return z ? (z.wheels as Obj[]).filter((o) => o.parent) : []
      case 'tyre': {
        const zz = this.zone(p)
        return zz ? (zz.wheels as Obj[]).flatMap((w) => (this.I.tireMeshes(w) as Obj[]).filter((m) => m.parent)) : []
      }
      case 'mirror':
        return this.mirrorObjects(p)
      default:
        return (this.extra.get(p.id) ?? []).filter((o) => o.parent) as Obj[]
    }
  }

  // ---- generated meshes --------------------------------------------------------------------------------------------------------------------
  private paint(): MeshStandardMaterial {
    return this.c.paint(this.c.meta.color || '#777777')
  }
  private box(w: number, h: number, d: number, mat: Material, x: number, y: number, z: number, parent?: Object3D): Mesh {
    const m = new this.THREE.Mesh(new this.THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    m.castShadow = true
    ;(parent ?? this.c.vehicle).add(m)
    return m
  }
  private surface(axis: 'x' | 'z', sign: number, B: ZoneBox, samples: Array<[number, number]>): number | null {
    // ray from outside towards the vehicle at a few points of the panel; the median hit is the skin
    const V3 = this.THREE.Vector3
    const hits: number[] = []
    const far = 3
    for (const [u, v] of samples) {
      const o = axis === 'z' ? new V3(u, v, sign * (Math.max(Math.abs(B.z0), Math.abs(B.z1)) + 1)) : new V3(sign * (Math.max(Math.abs(B.x0), Math.abs(B.x1)) + 1), u, v)
      const d = axis === 'z' ? new V3(0, 0, -sign) : new V3(-sign, 0, 0)
      const h = this.I.probe(this.c, o, d, far)
      if (h) hits.push(axis === 'z' ? h.p.z : h.p.x)
    }
    if (!hits.length) return null
    hits.sort((a, b) => a - b)
    return hits[Math.floor(hits.length / 2)]
  }
  /** A thin panel hinged on the door (front edge) or the lid (top edge), over a dark recess so the opening shows when it swings. */
  private makePlate(p: PartDef): void {
    const z = this.zone(p)
    if (!z) return
    const B = z.box
    const THREE = this.THREE
    // the inside of the opening under a swinging plate: the door card's grey, lit like the cabin, not a flat black slab
    const lining = this.I.makeMaterial(DOOR_CARD_COLOR, { roughness: 0.85 })
    const grid = (a0: number, a1: number, b0: number, b1: number): Array<[number, number]> => {
      const out: Array<[number, number]> = []
      for (const fa of [0.25, 0.5, 0.75]) for (const fb of [0.3, 0.7]) out.push([a0 + (a1 - a0) * fa, b0 + (b1 - b0) * fb])
      return out
    }
    if (p.role === 'door') {
      const s = z.side < 0 ? -1 : 1
      const sk = this.surface('z', s, B, grid(B.x0, B.x1, B.y0, B.y1))
      if (sk == null) return
      const len = B.x1 - B.x0 - 0.06
      const hgt = B.y1 - B.y0 - 0.1
      const hingeFront = z.hinge !== 'rear'
      const hx = hingeFront ? B.x1 - 0.03 : B.x0 + 0.03
      const cy = (B.y0 + B.y1) / 2
      const recess = this.box(len - 0.04, hgt - 0.04, 0.01, lining, (B.x0 + B.x1) / 2, cy, sk + s * 0.004)
      recess.userData.noFollow = true
      const piv = new THREE.Group()
      piv.name = p.id
      piv.userData.plateOf = p.id
      piv.position.set(hx, cy, sk + s * 0.016)
      piv.userData.rigid = true
      this.c.vehicle.add(piv)
      const panel = this.box(len, hgt, 0.022, this.paint(), hingeFront ? -len / 2 : len / 2, 0, 0, piv)
      this.plates.set(p.id, piv)
      this.extra.set(`recess_${p.id}`, [recess])
      this.showWhenOpen(p.id, piv, panel, recess)
    } else {
      // the lid is the rear panel: it hinges on its top edge and lifts away from the body
      const sk = this.surface('x', -1, B, grid(B.y0, B.y1, B.z0, B.z1))
      if (sk == null) return
      const wy = B.y1 - B.y0 - 0.1
      const wz = B.z1 - B.z0 - 0.1
      const recess = this.box(0.01, wy - 0.04, wz - 0.04, lining, sk + 0.004, (B.y0 + B.y1) / 2, 0)
      recess.userData.noFollow = true
      const piv = new THREE.Group()
      piv.name = p.id
      piv.userData.plateOf = p.id
      // a trunk lid hinges on the deck by the rear window, a tailgate on the roof, the gate of a bed at its floor: on the body, where the drawn leaf starts
      const hinge = this.lidOpening(p, z).hinge
      piv.position.set(hinge.x, hinge.y, 0)
      piv.userData.rigid = true
      this.c.vehicle.add(piv)
      const panel = this.box(0.022, wy, wz, this.paint(), sk - 0.016 - hinge.x, B.y1 - 0.05 - hinge.y - wy / 2, 0, piv)
      this.plates.set(p.id, piv)
      this.extra.set(`recess_${p.id}`, [recess])
      this.showWhenOpen(p.id, piv, panel, recess)
    }
  }
  /**
   * A closed door or lid is the body's own surface: the flat plate over it and the dark recess under it show only while it swings open or once it has come off, so the closed car
   * keeps the shape of its model instead of flat panels over its curved sides. Follows the hinge's rotation, whoever turns it (the clips of a host, `detach`).
   */
  private showWhenOpen(id: string, piv: Object3D, panel: Object3D, recess: Object3D): void {
    let busy = false
    const sync = (): void => {
      if (busy) return
      const r = piv.rotation
      const open = Math.abs(r.x) + Math.abs(r.y) + Math.abs(r.z) > 1e-3 || this.gone.has(id) || piv.parent !== this.c.vehicle
      // the first time it swings, or as it is torn off, the door takes its own skin, window and trim off the body: what opens or flies is the
      // door the model draws, and the opening it leaves is empty
      if (open && piv.parent === this.c.vehicle && !this.skins.has(id)) {
        busy = true
        try {
          this.skins.set(id, this.takeSkin(id, piv, this.gone.has(id)))
        } finally {
          busy = false
        }
      }
      // with its own skin hung on the hinge the opening shows the cabin; the flat plate and its recess stay for a model with no skin to take, and
      // the recess only while the plate swings on it: a door gone leaves no slab standing in its place
      panel.visible = open && !this.skins.get(id)
      recess.visible = open && !this.skins.get(id) && !this.gone.has(id)
      if (open) this.openNow.add(id)
      else this.openNow.delete(id)
      this.seams.forEach((doors, seam) => {
        if (doors.has(id)) seam.visible = ![...doors].some((door) => this.openNow.has(door))
      })
    }
    const euler = piv.rotation
    const quaternion = piv.quaternion
    const onEuler = euler._onChangeCallback
    const onQuaternion = quaternion._onChangeCallback
    euler._onChange(() => {
      onEuler()
      sync()
    })
    quaternion._onChange(() => {
      onQuaternion()
      sync()
    })
    this.syncPlates.set(id, sync)
    sync()
  }
  /**
   * Cuts the skin of a door or lid zone out of the body (as the damage's hanging door does) and hangs it, with the thin parts on it (trim, handle) and, for a door, the side
   * window over it, on the hinge. Done with the hinge closed, so every piece keeps its place; answers whether there was skin to take.
   */
  private takeSkin(id: string, piv: Object3D, torn = false): boolean {
    this.skinProbe?.('takeSkin')
    const p = this.byId.get(id)
    const z = p && this.zone(p)
    if (!p || !z) return false
    const I = this.I
    const B = z.box
    const q = piv.quaternion.clone()
    piv.quaternion.identity()
    this.c.root.updateMatrixWorld(true)
    const inv = I.worldInverseOf(this.c)
    let objs: Obj[] = []
    try {
      if (p.role === 'door') {
        objs = this.cutDoor(id, p, z, inv, piv, torn).objs
      } else {
        objs = this.cutLid(id, p, z, inv).objs
        // the luggage space under a lid that opens
        const bay = objs.length > 0 ? this.lidOpening(p, z).bay : null
        if (bay) this.trunkBay(bay)
      }
    } catch {
      objs = []
    }
    const deform: Mesh[] = this.c.deform ?? []
    for (const o of objs) {
      if (!o.parent || o === piv) continue
      piv.attach(o)
      o.traverse((x) => {
        x.userData.noFollow = true
      })
      const di = deform.indexOf(o)
      if (di >= 0) deform.splice(di, 1)
    }
    if (p.role === 'door' && objs.length > 0) this.doorTail(id, piv, z, B.y1, objs)
    piv.quaternion.copy(q)
    this.c.root.updateMatrixWorld(true)
    return objs.length > 0
  }
  /**
   * Cuts a lid's skin out of the body with what goes with it (the plate, emblem and handle the model draws on the leaf, the rear window of a tailgate and its frame), still
   * hanging on the vehicle: the pieces to hang on the hinge (`objs`) and, of them, the leaf's own sheet and shell (`skin`). The hinge closed.
   */
  private cutLid(id: string, p: PartDef, z: DamageZone, inv: Matrix4): { objs: Obj[]; skin: Obj[] } {
    this.skinProbe?.('cutLid')
    const I = this.I
    const opening = this.lidOpening(p, z)
    const region = opening.region
    // cut by the job a blast's dent made (`door-tear.ts`), ahead of time by the workers when the car is as the job read it; otherwise here, in this frame
    const cached = this.tears.take(id, inv, this.later?.now() ?? Number.MAX_SAFE_INTEGER) ?? this.doorSkins?.take(id, inv) ?? null
    const pcs = cached ? this.hangCutLid(cached) : this.cutZone(z, region)
    // the gate of a bed is a wall with two faces: its outer sheet is the leaf, and the rest of the wall leaves the body with it
    if (pcs.length && region.wall) this.cutZone(z, { ...region, outward: null }, false)
    if (!pcs.length) return { objs: [], skin: [] }
    // what the model draws on the leaf (plate, emblem, handle, the liner of a bed's wall) goes with it; what the wider box of the region holds beside it stays
    const reach: DamageZone = { ...z, box: region.bounds }
    const centre = new this.THREE.Vector3()
    const followers = (I.followersIn(this.c, reach, inv) as Obj[]).filter((o) => {
      I.localBoxBeforeDent(this.c, o, inv).getCenter(centre)
      return region.sdf(centre.x, centre.y, centre.z) < LID_FOLLOWER_NEAR
    })
    // a lid's skin is its top and its back: closed towards the inside of the trunk, forwards and down; a gate's is its back, closed forwards
    const shell = this.shellOf(pcs, z, inv, region.outward ?? LID_OUTWARD, undefined, cached?.shell)
    const panes = opening.takesRearGlass ? this.rearPanes() : []
    const seals = panes.map((g) => I.paneSeals.get(g) as Obj | undefined).filter((seal): seal is Obj => !!seal)
    const objs = [...pcs, ...shell, ...followers, ...panes, ...seals, ...this.framesAround(panes, inv).filter((o) => !followers.includes(o))]
    return { objs, skin: [...pcs, ...shell] }
  }
  /** What `cutZone` leaves after its cut, for a lid the workers cut: the body meshes it cut get their normals smoothed later; the piece cut out has them already. */
  private hangCutLid(cached: CachedDoorSkin): Obj[] {
    this.tornThisFrame = true
    this.holdArmed = true
    cached.dirty.forEach((msh) => {
      const g = msh.geometry
      if (g.userData.crease || !g.index) this.smoothLater(msh as Obj)
      else g.computeVertexNormals()
    })
    return cached.pieces as Obj[]
  }
  /**
   * Cuts a door's skin out of the body with what goes with it (window, seals, mirror, frame, trim), still hanging on the vehicle: the pieces to hang on the
   * hinge (`objs`) and, of them, the door's own sheet and shell (`skin`). The hinge closed.
   */
  private cutDoor(id: string, p: PartDef, z: DamageZone, inv: Matrix4, piv: Object3D, torn: boolean): { objs: Obj[]; skin: Obj[] } {
    this.skinProbe?.('cutDoor')
    const I = this.I
    const [u0, u1, v0, top] = this.doorRect(z)
    this.doorTops.set(id, top)
    // cut by the job a blast's dent made (`door-tear.ts`), ahead of time by the workers when the car is as the job read it; otherwise here, in this frame
    const cached = this.tears.take(id, inv, this.later?.now() ?? Number.MAX_SAFE_INTEGER) ?? this.doorSkins?.take(id, inv) ?? null
    let pcs: Obj[]
    let dirty: Set<Obj>
    if (cached) {
      pcs = cached.pieces as Obj[]
      dirty = cached.dirty as Set<Obj>
    } else {
      dirty = new Set<Obj>()
      // down to where the side turns under the car: the rocker below stays on the body, or the door's edge folds 20 cm deep under it
      const rect = [u0, u1, Math.max(v0, this.sideFaceBottom(z, inv)), top]
      pcs = (I.cutPanel(this.c, z, rect, true, dirty, { anyN: true }) as Array<{ mesh?: Obj }>).map((x) => x.mesh).filter((m): m is Obj => !!m)
    }
    // torn off by a blast, the body's normals are smoothed over the next frames, never all in the frame of the blast
    if (torn) this.mendLater(dirty)
    else this.mend(dirty)
    if (!pcs.length) return { objs: [], skin: [] }
    // the cut reaches into the body behind the door (a wheel house, the floor): that goes back to the body instead of hanging under the open door
    if (!cached) leaveDeepSkinOnBody(this.THREE, pcs, { toVehicle: inv, side: z.side < 0 ? -1 : 1, depth: DOOR_SKIN_DEPTH })
    const panes = this.leafGlass.get(z.id) ?? []
    const seals = panes.map((g) => I.paneSeals.get(g) as Obj | undefined).filter((s): s is Obj => !!s)
    const mirrors = this.mirrorsOn(z)
    const frames = this.framesAround(panes, inv)
    const thin = I.followersIn(this.c, z, inv) as Obj[]
    const followers = [...thin, ...this.doorTrimIn(z, inv).filter((o) => !thin.includes(o))]
      .filter((o) => !this.takeSeam(o, id, z, inv) && !this.inFloor(o, piv, z, inv))
      .map((o) => this.fitToDoor(o, z, inv))
      .filter((o): o is Obj => o !== null)
    // the channel at the end of the door's window stays on the body, hidden while the door stands open (the door's own frame closes its window)
    for (const channel of this.channelsOf(z, inv)) this.seams.set(channel, (this.seams.get(channel) ?? new Set<string>()).add(id))
    const shell = this.shellOf(pcs, z, inv, undefined, this.cardPlane(followers, z), cached?.shell)
    const objs = [...pcs, ...shell, ...followers.filter((o) => !o.userData.doorChannel), ...panes, ...seals, ...mirrors, ...frames.filter((o) => !o.userData.doorChannel)]
    return { objs, skin: [...pcs, ...shell] }
  }
  /** The skin closed into a door with depth: the fold all round its real edge, in the paint, and the inner panel behind it, in the door card's grey. */
  /** Where the body's side under a door stops being a face and turns in under the car (`sideFaceBottom`). */
  private sideFaceBottom(z: DamageZone, inv: Matrix4): number {
    return sideFaceBottom(this.THREE, { meshes: (this.c.deform ?? []) as Obj[], toVehicle: inv, box: z.box, side: z.side < 0 ? -1 : 1 })
  }
  private shellOf(skin: Obj[], z: DamageZone, inv: Matrix4, outward?: readonly [number, number, number], flat?: number, cached?: CachedDoorSkin['shell']): Obj[] {
    const paint = this.paint().clone()
    paint.side = this.THREE.DoubleSide
    const liner = this.I.makeMaterial(DOOR_CARD_COLOR, { roughness: 0.85 }).clone()
    liner.side = this.THREE.DoubleSide
    // the shell closes the panel itself: a crease or a line laid on it would get an inner panel and a fold of its own, a second door inside the door
    const panels = skin.filter((piece) => {
      const size = this.I.localBox(this.c, piece, inv).getSize(new this.THREE.Vector3())
      return [size.x, size.y, size.z].sort((a, b) => a - b)[1]! >= DOOR_SHELL_PANEL
    })
    for (const piece of panels) piece.userData.doorSkin = true
    // the corners and edges the workers measured, when they measured these same panels
    const shell = cached && cached.panels.length === skin.length && skin.every((piece, i) => panels.includes(piece) === cached.panels[i]) ? { shell: { positions: cached.positions, edges: cached.edges, built: cached.built } } : {}
    const meshes = closeDoorSkin(this.THREE, panels, { toVehicle: inv, side: z.side < 0 ? -1 : 1, paint, liner, ...(outward ? { outward } : {}), ...(flat !== undefined ? { flat } : {}), ...shell }) as Obj[]
    meshes.forEach((mesh, i) => {
      // closeDoorSkin gives the fold first, then the inner panel
      mesh.userData.doorShell = meshes.length === 2 && i === 0 ? 'fold' : 'inner'
      mesh.castShadow = false
      this.c.vehicle.add(mesh)
    })
    return meshes
  }
  /**
   * The trunk under a lid that opens: a tub lined in carpet (floor, sides, the front wall at the back seat) under the opening, and the rubber seal
   * along the sill, so the opening shows the luggage space and not the dark inside of the body.
   */
  private trunkBay(bay: LidBay): void {
    const carpet = this.I.makeMaterial(TRUNK_CARPET_COLOR, { roughness: TRUNK_CARPET_ROUGHNESS }).clone()
    const seal = this.I.makeMaterial(TRUNK_SEAL_COLOR, { roughness: 0.7 })
    for (const mesh of buildTrunkBay(this.THREE, { bay, carpet, seal })) this.c.vehicle.add(mesh)
  }
  /** The panes of the rear window, as built (`leafGlass`). */
  private rearPanes(): Obj[] {
    return this.rearGlass
  }
  /** How a lid opens (`measureLidOpening`), measured once on the closed body. */
  lidOpening(p: PartDef, z: DamageZone): LidOpening {
    let opening = this.lidOpenings.get(p.id)
    if (!opening) this.lidOpenings.set(p.id, (opening = measureLidOpening(this.THREE, this.I, this.kit, this.c, z)))
    return opening
  }

  /**
   * The small parts the model draws inside the door (the inner pull and its bezel, the lock knob, a speaker): they stand deeper than the thin
   * trim the followers take, but sit within the door, so they swing with it instead of staying in the air over the opening.
   */
  private doorTrimIn(z: DamageZone, inv: Matrix4): Obj[] {
    const B = z.box
    const THREE = this.THREE
    const deform = new Set<unknown>(this.c.deform ?? [])
    return (this.c.vehicle.children as Obj[]).filter((o) => {
      if (!o.isMesh || !o.visible || deform.has(o) || o.userData.decal || o.userData.glass || o.userData.noFollow || o.userData.cabin || this.c.wheels.includes(o)) return false
      const box = this.I.localBox(this.c, o, inv)
      if (box.isEmpty()) return false
      const centre = box.getCenter(new THREE.Vector3())
      const size = box.getSize(new THREE.Vector3())
      const inside = centre.x > B.x0 - DOOR_TRIM_MARGIN && centre.x < B.x1 + DOOR_TRIM_MARGIN && centre.y > B.y0 && centre.y < B.y1 && centre.z > B.z0 - DOOR_TRIM_MARGIN && centre.z < B.z1 + DOOR_TRIM_MARGIN
      return inside && Math.max(size.x, size.y, size.z) <= DOOR_TRIM_SIZE
    })
  }
  /**
   * A part that would hang on the door but reaches past its edges along the car (the cabin draws its trim panel per seat row, not per door;
   * a livery stripe or a step rail runs the length of the side) is cut at the door's edges, as a strip across the opening is: the part over
   * the door goes with it, the rest stays on the body. Hung whole it would stand out past the open door, in the air. Answers what goes with
   * the door, or null when only a sliver of the part is over it.
   */
  private fitToDoor(o: Obj, z: DamageZone, inv: Matrix4): Obj | null {
    if (!o.isMesh || o.userData.glass || !o.parent) return o
    const x0 = z.box.x0 + 0.03
    const x1 = z.box.x1 - 0.03
    const box = this.I.localBox(this.c, o, inv)
    if (box.isEmpty() || (box.min.x >= x0 - DOOR_FIT_SLACK && box.max.x <= x1 + DOOR_FIT_SLACK)) return o
    if (Math.min(box.max.x, x1) - Math.max(box.min.x, x0) < DOOR_FIT_MIN) return null
    const toVehicle = new this.THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)
    const over = cutStripOverDoor(this.kit, { strip: o, toVehicle, x0, x1 }) as Obj
    over.position.copy(o.position)
    over.quaternion.copy(o.quaternion)
    over.scale.copy(o.scale)
    over.castShadow = o.castShadow
    over.receiveShadow = o.receiveShadow
    o.parent.add(over)
    over.updateMatrixWorld(true)
    return over
  }
  /** A thin part at the foot of the opening, well inside the skin (a step, a sill trim, a rail on the floor), is the floor's: it does not swing with the door. */
  private inFloor(o: Obj, piv: Object3D, z: DamageZone, inv: Matrix4): boolean {
    const side = z.side < 0 ? -1 : 1
    const centre = this.I.localBox(this.c, o, inv).getCenter(new this.THREE.Vector3())
    const skin = side * (piv.position.z - side * 0.016)
    return centre.y < z.box.y0 + DOOR_SILL && side * centre.z < skin - DOOR_FLOOR_DEPTH
  }
  /** A shut line drawn at the door's edge stays on the body, hidden while a door it marks stands open; answers whether `o` is one. */
  private takeSeam(o: Obj, id: string, z: DamageZone, inv: Matrix4): boolean {
    const B = z.box
    const box = this.I.localBox(this.c, o, inv)
    const color = o.material?.color
    const dark = !!color && color.getHSL({ h: 0, s: 0, l: 0 }).l < DOOR_LINER_DARK
    if (!o.isMesh || !isDoorSeam(this.THREE, { box, zone: { x0: B.x0, x1: B.x1, y0: B.y0, y1: B.y1 }, side: z.side, dark, marked: !!o.userData.doorSeam })) return false
    const doors = this.seams.get(o) ?? new Set<string>()
    doors.add(id)
    this.seams.set(o, doors)
    return true
  }
  /** The frame the model draws round a door's window (a dark strip over the glass) goes with the door: left behind it hangs in the air over the opening. */
  private framesAround(panes: Obj[], inv: Matrix4): Obj[] {
    const THREE = this.THREE
    // around the pane as built: what is left of a broken pane has another box
    const boxes = panes.map((g) => (this.paneBox.get(g)?.clone() ?? this.I.localBox(this.c, g, inv)).expandByScalar(WINDOW_FRAME_NEAR))
    return (this.c.vehicle.children as Obj[]).filter((o) => {
      if (!o.isMesh || !o.visible || o.userData.glass || o.userData.decal || o.userData.cabin || this.c.deform?.includes(o)) return false
      const box = this.I.localBox(this.c, o, inv)
      if (box.isEmpty()) return false
      return boxes.some((b) => b.containsBox(box) && box.getSize(new THREE.Vector3()).x > b.getSize(new THREE.Vector3()).x * WINDOW_FRAME_SPAN)
    })
  }
  /** The channel the model draws where the door's window ends (`userData.doorChannel`): left showing with the door open it stands alone in the opening. */
  private channelsOf(z: DamageZone, inv: Matrix4): Obj[] {
    const B = z.box
    return (this.c.vehicle.children as Obj[]).filter((o) => {
      if (!o.isMesh || !o.visible || !o.userData.doorChannel) return false
      const centre = this.I.localBox(this.c, o, inv).getCenter(new this.THREE.Vector3())
      return Math.sign(centre.z) === Math.sign(z.side) && centre.x > B.x0 && centre.x < B.x1
    })
  }
  /**
   * Where the door card the cabin draws stands, along the door's outward direction, a hair behind its face: the door's inner panel is that flat
   * plane, so the card lies on it instead of crossing a panel that follows the curve of the skin. Undefined when the door carries no card.
   */
  private cardPlane(parts: Obj[], z: DamageZone): number | undefined {
    const side = z.side < 0 ? -1 : 1
    const inv = this.I.worldInverseOf(this.c)
    let plane: number | undefined
    for (const o of parts) {
      if (!this.isDoorCard(o, z, inv)) continue
      const box = this.I.localBox(this.c, o, inv)
      const face = side > 0 ? box.min.z : -box.max.z
      plane = Math.max(plane ?? -Infinity, face + DOOR_CARD_PROUD)
    }
    return plane
  }
  /** The panel the cabin draws inside the door, below the window line: wide, tall, thin and dark. */
  private isDoorCard(o: Obj, z: DamageZone, inv: Matrix4): boolean {
    if (!o.isMesh || o.userData.glass) return false
    const box = this.I.localBox(this.c, o, inv)
    const size = box.getSize(new this.THREE.Vector3())
    if (box.getCenter(new this.THREE.Vector3()).y > z.box.y1) return false
    return size.x > (z.box.x1 - z.box.x0) * 0.4 && size.y > (z.box.y1 - z.box.y0) * 0.3 && size.z < DOOR_DEPTH * 1.5 && o.material?.color?.getHSL({ h: 0, s: 0, l: 0 }).l < DOOR_LINER_DARK
  }
  /** Where `cardPlane` will find the card of a door that comes off now: of what the door's cut takes along (before the fit to the door), for the job that closes its shell. */
  private cardPlaneAt(z: DamageZone): number | undefined {
    const inv = this.I.worldInverseOf(this.c)
    const thin = this.I.followersIn(this.c, z, inv) as Obj[]
    return this.cardPlane([...thin, ...this.doorTrimIn(z, inv).filter((o) => !thin.includes(o))], z)
  }
  /** A front door carries the mirror drawn at its corner. */
  private mirrorsOn(z: DamageZone): Obj[] {
    if (!z.mirror) return []
    const own = ((z.mirrors ?? []) as Obj[]).filter((o) => o.parent)
    if (own.length) return own
    const part = this.model.parts.find((q) => q.role === 'mirror' && Math.sign(q.box.center[2]) === Math.sign(z.side))
    return part ? ((this.extra.get(part.id) ?? []).filter((o) => o.parent) as Obj[]) : []
  }
  /** The panel drawn inside the door is lit like the rest of a cabin, not a black slab from end to end. */
  private liftDoorTrim(objs: Obj[], z: DamageZone): void {
    const card = this.I.makeMaterial(DOOR_LINER_COLOR, { roughness: 0.85 })
    const inv = this.I.worldInverseOf(this.c)
    for (const o of objs) {
      // the frame round the window above the door is rubber, black on a real car: only the panel below the window line is the door's trim
      if (this.isDoorCard(o, z, inv)) o.material = card
    }
  }
  /** A long strip drawn along the side of the car (the chrome of the belt): the part over the door goes with the door, and nothing stays across the opening. */
  /** Whether a mesh may be a strip across a door: what `cutStripsAcross` looks at past its first test (the body's large sheets are not). */
  private mayStrip(o: Obj, piv: Object3D): boolean {
    const deform: Mesh[] = this.c.deform ?? []
    return !!o.isMesh && o.parent === this.c.vehicle && o !== piv && !o.userData.glass && !o.userData.decal && !o.userData.cabin && o.visible && !(deform.includes(o) && o.geometry.attributes.position.count > DOOR_STRIP_VERTICES)
  }
  private cutStripsAcross(piv: Object3D, z: DamageZone, inv: Matrix4, only?: readonly Obj[]): void {
    const THREE = this.THREE
    const B = z.box
    const x0 = B.x0 + 0.03
    const x1 = B.x1 - 0.03
    // the sill under the door stays on the body: it is the floor of the opening, not across it
    const y0 = B.y0 + DOOR_SILL
    // up to the top of the door's window: the trim along the window line goes with the door too
    const glass = this.leafGlassBox.get(z.id)
    const y1 = Math.max(B.y1, glass && !glass.isEmpty() ? glass.max.y : -Infinity) + DOOR_STRIP_NEAR
    const deform: Mesh[] = this.c.deform ?? []
    for (const o of only ?? [...(this.c.vehicle.children as Obj[])]) {
      if (!this.mayStrip(o, piv)) continue
      const box = this.I.localBox(this.c, o, inv)
      const size = box.getSize(new THREE.Vector3())
      const mid = box.getCenter(new THREE.Vector3())
      if (Math.sign(mid.z) !== Math.sign(z.side) || size.z > DOOR_STRIP_THIN || size.y > DOOR_STRIP_TALL || Math.min(box.max.x, x1) - Math.max(box.min.x, x0) < DOOR_STRIP_OVER || mid.y < y0 || mid.y > y1) continue
      const toVehicle = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)
      // the part over the door is the same strip, cut at the door's two edges, and it goes with the door; each cut is a plane across the strip,
      // exact without subdividing (and a painted livery keeps its texture)
      const over = cutStripOverDoor(this.kit, { strip: o, toVehicle, x0, x1 }) as Obj
      // a strip that lay all over the door goes with it whole: no mesh without triangles stays on the body
      if (!hasTriangles(o)) {
        o.parent?.remove(o)
        if (deform.includes(o)) deform.splice(deform.indexOf(o), 1)
        o.geometry.dispose()
      }
      if (!hasTriangles(over)) {
        over.geometry.dispose()
        continue
      }
      over.position.copy(o.position)
      over.quaternion.copy(o.quaternion)
      over.scale.copy(o.scale)
      this.c.vehicle.add(over)
      over.updateMatrixWorld(true)
      over.userData.noFollow = true
      piv.attach(over)
    }
  }
  private mend(dirty: Set<Obj>): void {
    dirty.forEach((msh) => {
      const g = msh.geometry
      if (g.userData.crease || !g.index) this.I.crease(g, 42)
      else g.computeVertexNormals()
      g.computeBoundingSphere()
      g.computeBoundingBox()
    })
  }
  /**
   * A windshield or rear window is drawn as a flat quad, and the body under its edge is curved: the pane and its frame stand off the shell or rise past the roof. Each one
   * comes to the shell along its own normal, by how far the shell is just outside each of its vertices.
   */
  private seatPanes(): void {
    const THREE = this.THREE
    const c = this.c
    c.root.updateMatrixWorld(true)
    const shell = (c.deform as Obj[]).filter((o) => o.isMesh && !o.userData.glass && c.paints?.has(o.material))
    if (!shell.length) return
    const ray = new THREE.Raycaster()
    // batched meshes leave the camera layer (createStaticBatcher), not the world: rays still find them
    ray.layers.enableAll()
    for (const pane of c.glass as Obj[]) {
      if (pane.userData.glass?.outline) continue
      const local = this.shellAround(pane, shell)
      if (!local) continue
      const seat = this.paneSeat(pane, [local], ray)
      if (!seat) continue
      // a pane drawn on the shell (`seated`) already follows it, foot and rubber included: moved, its foot stretched past its rubber and the
      // rubber stood proud over the glass, taking the rounds aimed at the pane
      if (!pane.userData.glass?.seated) {
        const near = (c.vehicle.children as Obj[]).filter((o) => o.isMesh && o !== pane && !o.userData.glass && !shell.includes(o) && this.onPane(o, pane, seat))
        for (const m of [pane, ...near]) this.movePane(m, seat)
        const past = this.shellPast(pane, [local], ray, seat.normal)
        if (past > 0) for (const m of [pane, ...near]) this.movePane(m, { normal: seat.normal, samples: [{ at: seat.samples[0]!.at, by: past }] })
        this.reachShellBelow(pane, local, ray, seat.normal)
        this.paneBorder(pane, near, seat)
      }
      this.keepUnderPane(pane, seat.normal)
      // the body's own skin left under the glass shows through it inside the car: only the strip the glass rests on stays
      // only a windshield or rear window has the body's skin under it; a side pane lies over the door, and the door must stay whole
      const across = new this.THREE.Vector3(0, 0, 1).transformDirection(this.c.vehicle.matrixWorld)
      if (Math.abs(seat.normal.dot(across)) < SIDE_PANE_FACING) for (const body of shell) if (body.parent === this.c.vehicle) this.cutUnderPane(body, pane, seat.normal, SKIN_UNDER_PANE, SKIN_EDGE_KEPT)
    }
  }
  /** Only the triangles of the shell around a pane, in world space: seating casts many rays and the whole hull has too many triangles for each. */
  private shellAround(pane: Obj, shell: Obj[]): Mesh | null {
    const THREE = this.THREE
    const box = new THREE.Box3().setFromObject(pane).expandByScalar(PANE_SEAT_REACH + PANE_SEAT_OUT)
    const out: number[] = []
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const d = new THREE.Vector3()
    const tri = new THREE.Box3()
    for (const mesh of shell) {
      const pos = mesh.geometry.attributes.position
      const idx = mesh.geometry.index
      const count = idx ? idx.count : pos.count
      const e = mesh.matrixWorld.elements
      const world = (v: Vector3, i: number): void => {
        const x = pos.getX(i)
        const y = pos.getY(i)
        const z = pos.getZ(i)
        v.set(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14])
      }
      for (let f = 0; f + 2 < count; f += 3) {
        world(a, idx ? idx.getX(f) : f)
        world(b, idx ? idx.getX(f + 1) : f + 1)
        world(d, idx ? idx.getX(f + 2) : f + 2)
        tri.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(d)
        if (tri.intersectsBox(box)) out.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z)
      }
    }
    if (!out.length) return null
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3))
    const proxy = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    proxy.updateMatrixWorld(true)
    return proxy
  }
  /** The outward normal of a pane and how far the shell is at each sampled point (world). */
  private paneSeat(pane: Obj, shell: Mesh[], ray: Raycaster): PaneSeat | null {
    const THREE = this.THREE
    const pos = pane.geometry.attributes.position
    const box = new THREE.Box3().setFromObject(pane)
    const centre = box.getCenter(new THREE.Vector3())
    const vehicleCentre = new THREE.Box3().setFromObject(this.c.root).getCenter(new THREE.Vector3())
    const tri = new THREE.Triangle()
    const normal = new THREE.Vector3()
    let largest = 0
    const idx = pane.geometry.index
    const count = idx ? idx.count : pos.count
    for (let f = 0; f + 2 < count; f += 3) {
      tri.a.fromBufferAttribute(pos, idx ? idx.getX(f) : f)
      tri.b.fromBufferAttribute(pos, idx ? idx.getX(f + 1) : f + 1)
      tri.c.fromBufferAttribute(pos, idx ? idx.getX(f + 2) : f + 2)
      if (tri.getArea() > largest) {
        largest = tri.getArea()
        tri.getNormal(normal)
      }
    }
    normal.transformDirection(pane.matrixWorld)
    if (normal.dot(centre.clone().sub(vehicleCentre)) < 0) normal.negate()
    const samples: PaneSeat['samples'] = []
    const seen = new Set<string>()
    const v = new THREE.Vector3()
    const step = Math.max(1, Math.floor(pos.count / PANE_SEAT_SAMPLES))
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(pane.matrixWorld)
      const key = `${Math.round(v.x * 100)},${Math.round(v.y * 100)},${Math.round(v.z * 100)}`
      if (seen.has(key)) continue
      seen.add(key)
      const away = v.clone().sub(centre)
      away.addScaledVector(normal, -away.dot(normal)).normalize()
      // the shell just outside the edge says where it lands; any shell still under the pane keeps it from sinking through
      let by = -Infinity
      for (const off of [PANE_SEAT_OUT, PANE_SEAT_IN, PANE_SEAT_IN * 3]) {
        const at = v.clone().addScaledVector(away, off)
        ray.set(at.addScaledVector(normal, PANE_SEAT_REACH), normal.clone().negate())
        ray.far = PANE_SEAT_REACH * 2
        const hit = raycastIndexed(THREE, ray, shell)[0]
        if (hit) by = Math.max(by, PANE_SEAT_REACH - hit.distance)
      }
      if (by > -Infinity) samples.push({ at: v.clone(), by })
    }
    return samples.length >= 3 ? { normal, samples } : null
  }
  /** The lower edge of a pane comes down to the shell: left short, the dashboard shows through the slit as a black bar under the glass. */
  private reachShellBelow(pane: Obj, shell: Mesh, ray: Raycaster, normal: Vector3): void {
    const THREE = this.THREE
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(this.c.root.getWorldQuaternion(new THREE.Quaternion()))
    down.addScaledVector(normal, -down.dot(normal))
    if (down.lengthSq() < PANE_MIN_SLOPE) return
    down.normalize()
    const g = pane.geometry
    const pos = g.attributes.position
    const v = new THREE.Vector3()
    let lowest = -Infinity
    for (let i = 0; i < pos.count; i++) lowest = Math.max(lowest, v.fromBufferAttribute(pos, i).applyMatrix4(pane.matrixWorld).dot(down))
    const edge: number[] = []
    const mid = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(pane.matrixWorld)
      if (v.dot(down) > lowest - PANE_EDGE_BAND) {
        edge.push(i)
        mid.add(v)
      }
    }
    if (!edge.length) return
    mid.divideScalar(edge.length)
    let reach = 0
    for (let d = PANE_REACH_STEP; d <= PANE_REACH_MAX; d += PANE_REACH_STEP) {
      const at = mid.clone().addScaledVector(down, d).addScaledVector(normal, PANE_SEAT_REACH)
      ray.set(at, normal.clone().negate())
      ray.far = PANE_SEAT_REACH * 2
      if (ray.intersectObject(shell, false)[0]) {
        reach = d + PANE_REACH_STEP
        break
      }
    }
    if (!reach) return
    const inverse = pane.matrixWorld.clone().invert()
    for (const i of edge) {
      v.fromBufferAttribute(pos, i).applyMatrix4(pane.matrixWorld).addScaledVector(down, reach).applyMatrix4(inverse)
      pos.setXYZ(i, v.x, v.y, v.z)
    }
    pos.needsUpdate = true
    g.computeBoundingBox()
    g.computeBoundingSphere()
  }
  /** The plate drawn right under a windshield stays only outside the glass, in the body's paint: under the glass it would show inside the cabin. */
  private keepUnderPane(pane: Obj, normal: Vector3): void {
    const THREE = this.THREE
    const paneBox = new THREE.Box3().setFromObject(pane).expandByScalar(COWL_NEAR_PANE)
    const pos = pane.geometry.attributes.position
    const centre = new THREE.Vector3()
    const v = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) centre.add(v.fromBufferAttribute(pos, i).applyMatrix4(pane.matrixWorld))
    centre.divideScalar(pos.count)
    const plane = centre.dot(normal)
    for (const o of this.c.vehicle.children as Obj[]) {
      if (!o.isMesh || o === pane || o.userData.glass || this.c.deform?.includes(o)) continue
      const box = new THREE.Box3().setFromObject(o)
      const size = box.getSize(new THREE.Vector3())
      if (o.geometry.attributes.position.count <= PANE_BAR_VERTICES || size.y > COWL_DASH || Math.max(size.x, size.z) < COWL_LONG || Math.min(size.x, size.z) < COWL_DEEP || !paneBox.intersectsBox(box)) continue
      // under the glass, not on top of the body in front of it
      if (box.getCenter(new THREE.Vector3()).dot(normal) - plane >= COWL_UNDER_GLASS) continue
      // under the glass: the panel in the body's paint and the dashboard behind in the cabin's grey, so the base of the glass reads as the car, not a black band
      // the dashboard behind is matte dark plastic: lit by the sky through the glass a glossy top reads as a grey band of the outside
      if (size.y >= COWL_PLATE) {
        o.material = this.I.makeMaterial(DASHBOARD_COLOR, { roughness: 1, metalness: 0 })
        continue
      }
      // the plate stays only outside, up to where the glass meets the body: under the glass it would run into the cabin
      o.material = this.paint()
      this.cutUnderPane(o, pane, normal)
    }
  }
  /** Cuts away the part of a mesh that lies under a pane (behind its plane, inside its outline seen along its normal). */
  private cutUnderPane(mesh: Obj, pane: Obj, normal: Vector3, behind = -Infinity, inset = 0): void {
    const THREE = this.THREE
    const outline = this.paneOutline(pane, normal)
    if (outline.length < 3) return
    const u = new THREE.Vector3(0, 1, 0).cross(normal)
    if (u.lengthSq() < 1e-4) u.set(1, 0, 0)
    u.normalize()
    const w = normal.clone().cross(u)
    const cx = outline.reduce((sum: number, p) => sum + p.dot(u), 0) / outline.length
    const cy = outline.reduce((sum: number, p) => sum + p.dot(w), 0) / outline.length
    // the strip under the edge of the glass stays: the pillars and the sill it rests on
    const poly = outline.map((p) => {
      const x = p.dot(u)
      const y = p.dot(w)
      const d = Math.hypot(x - cx, y - cy) || 1
      const k = Math.max(0, d - inset) / d
      return [cx + (x - cx) * k, cy + (y - cy) * k] as [number, number]
    })
    const plane = outline.reduce((sum: number, p) => sum + p.dot(normal), 0) / outline.length
    const inside = (x: number, y: number): boolean => {
      let hit = false
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i]!
        const [xj, yj] = poly[j]!
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
      }
      return hit
    }
    const v = new THREE.Vector3()
    const toWorld = mesh.matrixWorld
    mesh.updateMatrixWorld(true)
    // only the faces that reach the outline are split fine enough for the cut to follow it: the rest of the body keeps its own triangles
    const xs = poly.map((p) => p[0])
    const ys = poly.map((p) => p[1])
    const [x0, x1, y0, y1] = [Math.min(...xs) - COWL_CUT_MARGIN, Math.max(...xs) + COWL_CUT_MARGIN, Math.min(...ys) - COWL_CUT_MARGIN, Math.max(...ys) + COWL_CUT_MARGIN]
    subdivideNear(THREE, { mesh, maxLen: COWL_CUT_SUB, near: (corners) => {
      const us = corners.map((c) => c.dot(u))
      const ws = corners.map((c) => c.dot(w))
      return Math.max(...us) >= x0 && Math.min(...us) <= x1 && Math.max(...ws) >= y0 && Math.min(...ws) <= y1
    } })
    this.kit.cutMesh(
      mesh,
      [
        {
          sdf: (x: number, y: number, z: number): number => {
            v.set(x, y, z).applyMatrix4(toWorld)
            return inside(v.dot(u), v.dot(w)) && plane - v.dot(normal) > behind ? -1 : 1
          },
        },
      ],
      42,
      {},
    )
  }
  /** The straight bars drawn round a quad pane stand off its edges: they give way to a thin dark band that lies on the glass, as on a bonded windshield. */
  private paneBorder(pane: Obj, near: Obj[], seat: PaneSeat): void {
    const THREE = this.THREE
    const bars = near.filter((o) => {
      if (o.geometry.attributes.position.count > PANE_BAR_VERTICES) return false
      const size = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3())
      return Math.max(size.x, size.y, size.z) > PANE_BAR_LENGTH
    })
    if (!bars.length) return
    const outline = this.paneOutline(pane, seat.normal)
    if (outline.length < 3) return
    const centre = new THREE.Vector3()
    for (const p of outline) centre.add(p)
    centre.divideScalar(outline.length)
    const position: number[] = []
    const toVehicle = this.I.worldInverseOf(this.c)
    const put = (p: Vector3): void => {
      const q = p.clone().addScaledVector(seat.normal, PANE_BORDER_LIFT).applyMatrix4(toVehicle)
      position.push(q.x, q.y, q.z)
    }
    const inward = (p: Vector3): Vector3 => p.clone().add(centre.clone().sub(p).normalize().multiplyScalar(PANE_BORDER))
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length]!
      const c = inward(b)
      const d = inward(a)
      for (const p of [a, b, c, a, c, d]) put(p)
    })
    if (!position.length) return
    for (const o of bars) o.visible = false
    const band = new THREE.BufferGeometry()
    band.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    band.computeVertexNormals()
    const material = this.I.MATERIALS.dark.clone()
    material.side = THREE.DoubleSide
    const mesh = new THREE.Mesh(band, material)
    mesh.userData.noFollow = true
    mesh.castShadow = false
    mesh.raycast = () => {}
    this.c.vehicle.add(mesh)
  }
  /** The outline of a pane, the convex hull of its vertices seen along its normal, in world space. */
  private paneOutline(pane: Obj, normal: Vector3): Vector3[] {
    const THREE = this.THREE
    const pos = pane.geometry.attributes.position
    const u = new THREE.Vector3(0, 1, 0).cross(normal)
    if (u.lengthSq() < 1e-4) u.set(1, 0, 0)
    u.normalize()
    const w = normal.clone().cross(u)
    const points: Array<{ x: number; y: number; p: Vector3 }> = []
    for (let i = 0; i < pos.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(pane.matrixWorld)
      points.push({ x: p.dot(u), y: p.dot(w), p })
    }
    points.sort((a, b) => a.x - b.x || a.y - b.y)
    const cross = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
    const half = (list: typeof points): typeof points => {
      const out: typeof points = []
      for (const q of list) {
        while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, q) <= 0) out.pop()
        out.push(q)
      }
      out.pop()
      return out
    }
    return [...half(points), ...half([...points].reverse())].map((q) => q.p)
  }
  /** How far the shell still stands past a seated pane, over its triangles. */
  private shellPast(pane: Obj, shell: Mesh[], ray: Raycaster, normal: Vector3): number {
    const THREE = this.THREE
    const pos = pane.geometry.attributes.position
    const idx = pane.geometry.index
    const count = idx ? idx.count : pos.count
    const tri = new THREE.Triangle()
    const step = Math.max(1, Math.floor(count / 3 / PANE_SEAT_SAMPLES)) * 3
    let past = 0
    for (let f = 0; f + 2 < count; f += step) {
      tri.a.fromBufferAttribute(pos, idx ? idx.getX(f) : f)
      tri.b.fromBufferAttribute(pos, idx ? idx.getX(f + 1) : f + 1)
      tri.c.fromBufferAttribute(pos, idx ? idx.getX(f + 2) : f + 2)
      const mid = tri.getMidpoint(new THREE.Vector3()).applyMatrix4(pane.matrixWorld)
      ray.set(mid.addScaledVector(normal, PANE_SEAT_REACH), normal.clone().negate())
      ray.far = PANE_SEAT_REACH
      const hit = raycastIndexed(THREE, ray, shell)[0]
      if (hit) past = Math.max(past, PANE_SEAT_REACH - hit.distance + PANE_SEAT_LIFT)
    }
    return past
  }
  /** A frame or a seal drawn on the pane: small, and close to its plane. */
  private onPane(o: Obj, pane: Obj, seat: PaneSeat): boolean {
    const THREE = this.THREE
    const box = new THREE.Box3().setFromObject(o)
    if (box.isEmpty() || !new THREE.Box3().setFromObject(pane).expandByScalar(PANE_FRAME_NEAR).containsBox(box)) return false
    const at = box.getCenter(new THREE.Vector3())
    return Math.abs(at.clone().sub(seat.samples[0]!.at).dot(seat.normal)) < PANE_SEAT_REACH
  }
  private movePane(mesh: Obj, seat: PaneSeat): void {
    const THREE = this.THREE
    const g = mesh.geometry.clone()
    const pos = g.attributes.position
    const inverse = mesh.matrixWorld.clone().invert()
    const v = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld)
      let weight = 0
      let by = 0
      for (const s of seat.samples) {
        const w = 1 / (s.at.distanceToSquared(v) + 1e-4)
        weight += w
        by += s.by * w
      }
      v.addScaledVector(seat.normal, by / weight + PANE_SEAT_LIFT).applyMatrix4(inverse)
      pos.setXYZ(i, v.x, v.y, v.z)
    }
    pos.needsUpdate = true
    g.computeBoundingBox()
    g.computeBoundingSphere()
    mesh.geometry = g
  }
  /** A closed hood is flush with the fenders beside it: the height it was drawn with to keep clear of the hull goes, the hull has its hole. */
  private seatHood(): void {
    const hood = this.c.hood
    if (!hood?.lift) return
    const THREE = this.THREE
    const box = new THREE.Box3().setFromObject(hood.piv).getSize(new THREE.Vector3())
    for (const part of hood.piv.children as Obj[]) {
      part.position.y -= hood.lift + HOOD_SINK
      // most of the gap the drawing left round it closes: a thin shut line, not a dark outline that makes it read as a raised plate
      part.scale.multiply(new THREE.Vector3(1 + HOOD_GAP_CLOSED / Math.max(0.3, box.x), 1, 1 + HOOD_GAP_CLOSED / Math.max(0.3, box.z)))
    }
  }
  /** A handle is at the free edge of its door, the end away from the hinge. */
  private seatDoorHandles(): void {
    const THREE = this.THREE
    const c = this.c
    const inv = this.I.worldInverseOf(c)
    const bodyBox = new THREE.Box3()
    for (const o of c.deform as Obj[]) if (o.isMesh && !o.userData.glass && c.paints?.has(o.material)) bodyBox.union(this.I.localBox(c, o, inv))
    const outerHalf = Math.max(Math.abs(bodyBox.min.z), Math.abs(bodyBox.max.z))
    const grips: Record<string, [number, number, number]> = {}
    for (const p of this.model.parts) {
      if (p.role !== 'door') continue
      const z = this.zone(p)
      if (!z) continue
      const B = z.box
      const free = z.hinge === 'rear' ? B.x1 - DOOR_HANDLE_INSET : B.x0 + DOOR_HANDLE_INSET
      let handleY: number | null = null
      for (const o of c.vehicle.children as Obj[]) {
        if (!o.isMesh || o.material !== this.I.MATERIALS.chrome || o.userData.glass) continue
        const box = this.I.localBox(c, o, inv)
        const size = box.getSize(new THREE.Vector3())
        const at = box.getCenter(new THREE.Vector3())
        const isHandle = size.x > DOOR_HANDLE_MIN && size.x < DOOR_HANDLE_MAX && size.y < DOOR_HANDLE_THIN && size.z < DOOR_HANDLE_THIN
        if (!isHandle || Math.sign(at.z) !== Math.sign(z.side) || at.x < B.x0 || at.x > B.x1 || at.y < B.y0 || at.y > B.y1) continue
        // the pull inside the cabin stays where it is: only what stands at the outer side is the outer handle
        if (Math.abs(at.z) < outerHalf - DOOR_HANDLE_OUTSIDE) continue
        handleY = at.y
        const skin = this.surface('z', z.side < 0 ? -1 : 1, B, [[free, at.y]])
        o.position.x += free - at.x
        if (skin != null) o.position.z += skin + (z.side < 0 ? -1 : 1) * (size.z / 2) - at.z
      }
      // where a hand takes the door from outside, drawn handle or not (a flush one, a pull under the edge): at the free edge, on the skin, at the handle's height
      const gripY = handleY ?? B.y0 + (B.y1 - B.y0) * DOOR_GRIP_HEIGHT
      const outer = this.surface('z', z.side < 0 ? -1 : 1, B, [[free, gripY]]) ?? (z.side < 0 ? -outerHalf : outerHalf)
      grips[p.id] = [free, gripY, outer]
    }
    c.vehicle.userData.doorGrips = grips
    c.root.updateMatrixWorld(true)
  }
  /** The glass of a drawn mirror sits inside its rounded housing, without corners standing past it. */
  private seatMirrorGlass(glass: Obj, drawn: Obj[]): void {
    const g = glass.geometry.clone()
    g.computeBoundingBox()
    const mid = g.boundingBox!.getCenter(new this.THREE.Vector3())
    g.translate(-mid.x, -mid.y, -mid.z)
    g.scale(MIRROR_GLASS_FIT, MIRROR_GLASS_FIT, MIRROR_GLASS_FIT)
    g.translate(mid.x, mid.y, mid.z)
    glass.geometry = g
    // set into the housing's face, barely proud of it: the largest thing beside it is the housing
    const THREE = this.THREE
    const volumeOf = (o: Obj): number => {
      const size = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3())
      return size.x * size.y * size.z
    }
    const housing = drawn.filter((o) => o !== glass && o.isMesh && o.geometry).sort((a, b) => volumeOf(b) - volumeOf(a))[0]
    if (housing) {
      this.c.root.updateMatrixWorld(true)
      const inv = this.I.worldInverseOf(this.c)
      glass.updateMatrixWorld(true)
      const gb = this.I.localBox(this.c, glass, inv)
      const hb = this.I.localBox(this.c, housing, inv)
      // the rounded back of the housing is cut flat and the glass lies in that flat, so nothing stands out of the shape seen from the side
      const side = hb.getCenter(new THREE.Vector3()).x > gb.getCenter(new THREE.Vector3()).x ? -1 : 1
      const face = side < 0 ? hb.min.x + MIRROR_FACE_DEPTH : hb.max.x - MIRROR_FACE_DEPTH
      const shape = housing.geometry.clone()
      const pos = shape.attributes.position
      const toVehicle = new THREE.Matrix4().multiplyMatrices(inv, housing.matrixWorld)
      const back = toVehicle.clone().invert()
      const v = new THREE.Vector3()
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(toVehicle)
        if ((v.x - face) * side <= 0) continue
        v.x = face
        v.applyMatrix4(back)
        pos.setXYZ(i, v.x, v.y, v.z)
      }
      shape.computeVertexNormals()
      housing.geometry = shape
      const outer = side < 0 ? gb.min.x : gb.max.x
      glass.position.x += face + side * MIRROR_GLASS_PROUD - outer
    }
    glass.material = this.I.makeMaterial(MIRROR_GLASS_COLOR, { metalness: 0.95, roughness: 0.12 })
  }
  /** The mirror the model already draws around where the part says, if it draws one. */
  private drawnMirror(p: PartDef): Obj[] {
    const THREE = this.THREE
    const [cx, cy, cz] = p.box.center
    this.c.root.updateMatrixWorld(true)
    const inv = this.I.worldInverseOf(this.c)
    const small = (this.c.vehicle.children as Obj[]).flatMap((o) => {
      if (o.userData.glass || o.userData.decal || !(o.isMesh || o.isGroup) || !o.visible || this.c.deform?.includes(o)) return []
      const box = this.I.localBox(this.c, o, inv)
      if (box.isEmpty()) return []
      const size = box.getSize(new THREE.Vector3())
      return Math.max(size.x, size.y, size.z) < DRAWN_MIRROR_SIZE ? [{ o, at: box.getCenter(new THREE.Vector3()) }] : []
    })
    const housing = small.filter(({ at }) => Math.hypot(at.x - cx, at.y - cy, at.z - cz) < DRAWN_MIRROR_REACH && Math.abs(at.z) > Math.abs(cz) - DRAWN_MIRROR_REACH / 2)
    // its mount and its lamp stand against it
    return small.filter(({ at }) => housing.some((h) => h.at.distanceTo(at) < DRAWN_MIRROR_MOUNT)).map(({ o }) => o)
  }
  private makeMirror(p: PartDef): void {
    const drawn = this.drawnMirror(p)
    if (drawn.length) {
      for (const o of drawn) {
        if (!o.isMesh || o.material !== this.I.MATERIALS.chrome) continue
        const size = new this.THREE.Box3().setFromObject(o).getSize(new this.THREE.Vector3())
        // thin across its face whichever way the model stands
        const [thin, mid] = size.toArray().sort((a: number, b: number) => a - b)
        if (thin < MIRROR_GLASS_THIN && mid > MIRROR_GLASS_MIN) {
          this.seatMirrorGlass(o, drawn)
          o.userData.mirrorGlass = true
        }
      }
      this.extra.set(p.id, drawn)
      return
    }
    const [cx, cy, cz] = p.box.center
    const s = cz < 0 ? -1 : 1
    const mats = this.I.MATERIALS
    const g = new this.THREE.Group()
    g.name = `obj_${p.id}`
    g.position.set(cx, cy, cz)
    this.c.vehicle.add(g)
    // arm off the door, a housing wide outboard, and the glass on its rear face looking back along the car (the front is +x)
    this.box(0.05, 0.035, 0.05, mats.dark, 0, -0.04, -s * 0.06, g)
    const housing = this.box(0.08, 0.11, 0.125, mats.plastic ?? mats.dark, 0, 0, s * 0.0225, g)
    housing.userData.mirrorHousing = true
    const glass = this.box(0.006, 0.095, 0.115, mats.chrome ?? mats.dark, -0.043, 0, s * 0.0225, g)
    glass.userData.mirrorGlass = true
    g.userData.rigid = true
    this.extra.set(p.id, [g])
  }
  /** A round through the mirror shatters its glass: the shards drop out of the housing, which stays on with the hole. Returns whether there was glass to break. */
  shatterMirror(id: string): boolean {
    let broke = false
    for (const o of this.extra.get(id) ?? []) {
      o.traverse((m) => {
        if (!m.userData.mirrorGlass || !m.visible) return
        m.visible = false
        broke = true
      })
    }
    return broke
  }
  private makeBattery(p: PartDef): void {
    const mats = this.I.MATERIALS
    const g = new this.THREE.Group()
    g.position.set(...p.box.center)
    this.c.vehicle.add(g)
    this.box(p.box.size[0], p.box.size[1] * 0.85, p.box.size[2], this.I.makeMaterial('#2b2f33', { roughness: 0.6 }), 0, 0, 0, g)
    this.box(0.035, 0.04, 0.035, mats.chrome ?? mats.dark, -p.box.size[0] * 0.3, p.box.size[1] * 0.5, 0, g)
    this.box(0.035, 0.04, 0.035, this.I.makeMaterial('#b3261e', { roughness: 0.5 }), p.box.size[0] * 0.3, p.box.size[1] * 0.5, 0, g)
    g.userData.noFollow = true
    this.extra.set(p.id, [g])
  }
  private makeHitch(p: PartDef): void {
    const mats = this.I.MATERIALS
    const bracketMat = this.I.makeMaterial(HITCH_BRACKET_COLOR, { roughness: 0.55, metalness: 0.55 })
    const g = new this.THREE.Group()
    g.position.set(...p.box.center)
    this.c.vehicle.add(g)
    // Under-chassis receiver emerging from beneath the rear skirt, with a compact swan-neck rising to a 50 mm tow ball just clear of the bumper.
    this.box(0.16, 0.032, 0.044, bracketMat, 0.03, -0.048, 0, g)
    const neck = new this.THREE.Mesh(new this.THREE.CylinderGeometry(0.013, 0.015, 0.082, 10), bracketMat)
    neck.position.set(-0.042, -0.008, 0)
    neck.rotation.z = 0.22
    neck.castShadow = true
    g.add(neck)
    const collar = new this.THREE.Mesh(new this.THREE.CylinderGeometry(0.016, 0.018, 0.014, 12), mats.steel)
    collar.position.set(-0.052, 0.033, 0)
    collar.castShadow = true
    g.add(collar)
    const ball = new this.THREE.Mesh(new this.THREE.SphereGeometry(0.025, 14, 10), mats.chrome ?? mats.steel)
    ball.position.set(-0.052, 0.056, 0)
    ball.castShadow = true
    g.add(ball)
    g.userData.noFollow = true
    this.extra.set(p.id, [g])
  }

  // ---- marks -------------------------------------------------------------------------------------------------------------------------------
  /**
   * A bullet mark lying on the panel at `point` (`c.vehicle` coordinates), facing out along `normal`: its look and size come from `shape` (`bulletHoleShape`), its
   * long axis lies along `along` (the round's path) over the panel, and it is a child of the part's carrier so it goes where the panel goes.
   */
  holeDecal(point: [number, number, number], normal: [number, number, number], shape: MarkLook, part?: PartDef, along?: [number, number, number]): void {
    const THREE = this.THREE
    // a pane that broke has no surface left to carry the hole
    const pane = part?.role === 'glass' ? this.panesOf(part).find((g) => g.visible) : undefined
    if (part?.role === 'glass' && (!pane || pane.userData.glass?.broken)) return
    // a fitted mark is drawn at the size its rim was checked at: raised to the smallest mark, it hung off the panel the fitter kept it on
    const across = (shape.fitted ? shape.markDiameter : Math.max(HOLE_MIN_MARK, shape.markDiameter)) / 2
    const n = new THREE.Vector3(...normal).normalize()
    // the mark is on the panel, so it goes where the panel goes (a door that swings, a pane on it)
    const carrier = (part && (this.plates.get(part.id) ?? (part.id === this.hood?.id ? this.c.hood?.piv : undefined))) ?? (pane && pane.parent !== this.c.vehicle ? pane.parent : null)
    const parent = carrier ?? this.c.vehicle
    const material = holeMarkMaterial(this.kit, part?.material ?? 'steel', shape.style)
    const key = `${parent.uuid}|${material.uuid}`
    let batches = this.holes.get(key)
    let batch = batches?.[batches.length - 1]
    if (!batch || batch.count >= HOLE_BATCH_CAPACITY) {
      batch = this.holeBatch(material)
      parent.add(batch)
      if (!batches) {
        batches = []
        this.holes.set(key, batches)
      }
      batches.push(batch)
    }
    // the mark's axes on the panel: x along the round's path over it (a gouge's length), y across it, z out of the panel
    const u = new THREE.Vector3(...(along ?? [0, 0, 0])).addScaledVector(n, -new THREE.Vector3(...(along ?? [0, 0, 0])).dot(n))
    if (u.lengthSq() < 1e-8) u.crossVectors(n, Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0))
    u.normalize()
    const w = new THREE.Vector3().crossVectors(n, u)
    const at = new THREE.Vector3(...point).addScaledVector(n, HOLE_LIFT)
    const local = new THREE.Matrix4().makeBasis(u.multiplyScalar(across * shape.elongation), w.multiplyScalar(across), n).setPosition(at)
    parent.updateWorldMatrix(true, false)
    const instance = new THREE.Matrix4().copy(parent.matrixWorld).invert().multiply(this.c.vehicle.matrixWorld).multiply(local)
    batch.setMatrixAt(batch.count, instance)
    batch.count += 1
    batch.instanceMatrix.needsUpdate = true
  }
  /** A dent pressed into the sheet at `spec` (world): the sheet's meshes bend there and their normals smooth over the next frames; answers whether any sheet was met. */
  pressDent(spec: DentSpec): boolean {
    const changed = pressDent(this.THREE, sheetMeshesAt(this.THREE, this.c.vehicle, spec), spec)
    for (const mesh of changed) this.smoothLater(mesh as Obj)
    return changed.length > 0
  }
  /** The first drawn surface behind a point on a path (`c.vehicle` coordinates): a door's card behind its skin. */
  surfaceBehind(point: [number, number, number], dir: [number, number, number], reach: number): { point: [number, number, number]; normal: [number, number, number]; far: [number, number, number]; farNormal: [number, number, number] } | null {
    const V = this.THREE.Vector3
    const found = surfaceAlong(this.THREE, this.c.vehicle, { origin: this.c.vehicle.localToWorld(new V(...point)), direction: new V(...dir).transformDirection(this.c.vehicle.matrixWorld), reach })
    if (!found) return null
    const p = this.c.vehicle.worldToLocal(found.point)
    const far = this.c.vehicle.worldToLocal(found.far)
    const inverse = this.c.vehicle.matrixWorld.clone().invert()
    const n = found.normal.transformDirection(inverse)
    const fn = found.farNormal.transformDirection(inverse)
    return { point: [p.x, p.y, p.z], normal: [n.x, n.y, n.z], far: [far.x, far.y, far.z], farNormal: [fn.x, fn.y, fn.z] }
  }
  /** A new batch of marks of one material (a door full of holes still draws as one). */
  private holeBatch(material: Material): InstancedMesh {
    const batch = new this.THREE.InstancedMesh(holeMarkGeometry(this.THREE), material, HOLE_BATCH_CAPACITY)
    batch.count = 0
    batch.instanceMatrix.setUsage(this.THREE.DynamicDrawUsage)
    batch.castShadow = false
    batch.receiveShadow = false
    batch.userData.decal = true
    batch.userData.noFollow = true
    batch.renderOrder = 3
    batch.raycast = () => {}
    batch.frustumCulled = false
    return batch
  }
  /** The door or lid a hinge group stands for. */
  /** The part a separately drawn piece stands for (a mirror on the door, a battery under the hood), so a shot at it lands on that part. */
  extraIdOf(o: Object3D): string | undefined {
    for (const [id, objs] of this.extra) if (objs.includes(o)) return id
    return undefined
  }
  plateIdOf(o: Object3D): string | undefined {
    return o.userData.plateOf
  }
  spark(point: [number, number, number], dir: [number, number, number], count = 8): void {
    const V3 = this.THREE.Vector3
    this.I.burst(this.c, 'spark', this.c.toEffects(new V3(...point)), count, { dir: this.c.dirToEffects(new V3(...dir).negate()), speed: 2.5, spread: 1.4 })
  }

  // ---- states ------------------------------------------------------------------------------------------------------------------------------
  /** Headlights and taillights on or off (a dead battery or a missing alternator). */
  setLights(on: boolean): void {
    if (on === this.lightsOn) return
    this.lightsOn = on
    const dark = this.I.MATERIALS.bulbBroken
    for (const L of [...this.c.lights, ...(this.c.strayLamps ?? [])]) {
      if (L.broken || L.dark) continue
      for (const h of L.halo ?? []) h.visible = on
      for (const m of L.inner ?? []) {
        if (on) {
          if (m.userData.litMat) m.material = m.userData.litMat
        } else {
          if (!m.userData.litMat) m.userData.litMat = m.material
          m.material = dark
        }
      }
    }
  }
  /** The lens of a light is holed or cracked and stays; `pierced`: a round went through it to the bulb, and the lamp goes dark. */
  crackLight(p: PartDef, pierced: boolean): void {
    if (pierced) this.darkenGlowIn(p)
    for (const L of this.lampsOf(p)) this.kit.crackLight(this.c, L, new this.THREE.Vector3(p.box.center[0] > 0 ? -1 : 1, 0, 0), pierced)
  }
  /** The lamps of a light part: the ones its zone holds, or its own when no zone claims it (a fog lamp, a lit strip in the bumper). */
  private lampsOf(p: PartDef): VehicleLamp[] {
    return p.lamps ?? this.zone(p)?.lights ?? []
  }
  /** Everything of the lamp that glows goes dark: the fleet draws extra bulbs, reversing and amber strips in a lamp's place that the lamp's own list does not hold. */
  private darkenGlowIn(p: PartDef): void {
    const dark = this.I.MATERIALS.bulbBroken
    // without its bulb the lamp is a dark hollow: its mirror chrome, lit by the scene as brightly as by the bulb, goes dull as well
    const dull = this.I.MATERIALS.broken
    const [cx, cy, cz] = p.box.center
    const [sx, sy, sz] = p.box.size
    this.c.vehicle.updateMatrixWorld(true)
    this.c.vehicle.traverse((o: Object3D) => {
      const mesh = o as Obj
      if (!mesh.isMesh || mesh.userData.glass || mesh.userData.decal || mesh.material === dark || mesh.material === dull || Array.isArray(mesh.material)) return
      const glows = isGlowing(mesh.material)
      if (!glows && !isMirrorChrome(mesh.material)) return
      mesh.geometry.computeBoundingBox()
      const mid = this.c.vehicle.worldToLocal(mesh.localToWorld(mesh.geometry.boundingBox!.getCenter(new this.THREE.Vector3())))
      if (Math.abs(mid.x - cx) > sx / 2 + LAMP_BOX_MARGIN || Math.abs(mid.y - cy) > sy / 2 + LAMP_BOX_MARGIN || Math.abs(mid.z - cz) > sz / 2 + LAMP_BOX_MARGIN) return
      mesh.material = glows ? dark : dull
    })
  }
  /**
   * The lens of a light breaks and its unit stays (damaged) or goes (destroyed). In a blast's frame the lens, its rim and its bulb change in a step of the queue (the
   * rim is a walk over the lens's triangles, 2-9 ms on a van); nothing reads the lamp in that frame but the glow's own update, which sees it a few frames later.
   */
  breakLight(p: PartDef, gone: boolean): void {
    const run = (): void => {
      this.darkenGlowIn(p)
      for (const L of this.lampsOf(p)) {
        L.lensMaterial = p.material
        this.kit.breakLight(this.c, L, new this.THREE.Vector3(p.box.center[0] > 0 ? -1 : 1, 0, 0))
        if (gone) {
          if (L.group) L.group.visible = false
          L.broken = 'gone'
        }
      }
    }
    if (this.deferring) this.toLater('part', p.id, CONSEQUENCE_WEIGHT.part, run)
    else run()
    if (gone) this.gone.add(p.id)
  }
  /** Glass: cracks (laminated) or shatters (tempered); returns whether it broke. */
  hitGlass(p: PartDef, point: [number, number, number], dir: [number, number, number], force: number): boolean {
    const V3 = this.THREE.Vector3
    const list = this.panesOf(p).filter((g) => g.parent && g.visible)
    if (!list.length) return false
    const pt = new V3(...point)
    let best = list[0]
    let bd = Infinity
    for (const g of list) {
      g.geometry.computeBoundingBox()
      const bb = g.geometry.boundingBox!.clone().applyMatrix4(g.matrix)
      const d = bb.distanceToPoint(pt)
      if (d < bd) {
        bd = d
        best = g
      }
    }
    // the glass is what the model says it is: an armoured pane cracks round the hit and stays, whatever the drawing first called it
    if (p.hp > LAMINATED_HP && best.userData.glass) best.userData.glass.type = 'laminated'
    this.kit.hitGlass(this.c, best, pt, new V3(...dir), force)
    return !!best.userData.glass?.broken
  }
  private panesOf(p: PartDef): Obj[] {
    return (p.panes as Obj[] | undefined) ?? (this.zone(p)?.glass as Obj[] | undefined) ?? []
  }
  glassBreak(p: PartDef): void {
    const z = this.zone(p)
    if (!z) {
      for (const g of p.panes ?? []) if (g.parent && g.visible) this.kit.hitGlass(this.c, g, g.position.clone(), new this.THREE.Vector3(0, -1, 0), 0.6)
      this.gone.add(p.id)
      return
    }
    for (const g of z.glass as Obj[]) if (g.parent && g.visible) this.I.glassBand(this.c, z, g, 4)
    this.gone.add(p.id)
  }
  tyreFlat(p: PartDef, k: number): void {
    const z = this.zone(p)
    if (!z) return
    for (const w of z.wheels as Obj[]) if (w.parent) this.I.flattenTire(w, k)
  }
  /** A tyre driven flat until it tore apart: the rubber is gone and the bare rim shows. */
  tyreTornOff(p: PartDef): void {
    const z = this.zone(p)
    if (!z) return
    for (const w of z.wheels as Obj[]) {
      if (!w.parent || w.userData.tornOff) continue
      w.userData.tornOff = true
      for (const m of this.I.tireMeshes(w) as Obj[]) m.visible = false
      // the rim comes down onto the road by the height of the sidewall it lost
      w.position.y -= (w.userData.r ?? DEFAULT_WHEEL_RADIUS) * SIDEWALL_SHARE
    }
  }
  /** Burning rubber: the tyre sags and goes black as it melts. */
  tyreMelt(p: PartDef, melt: number): void {
    const z = this.zone(p)
    if (!z) return
    for (const w of z.wheels as Obj[]) {
      if (!w.parent) continue
      for (const m of this.I.tireMeshes(w) as Obj[]) {
        if (!m.userData.charred) {
          m.userData.charred = true
          m.material = this.I.BURNT_RUB
        }
      }
      this.I.flattenTire(w, Math.min(0.5, 0.12 + 0.38 * melt))
    }
  }
  /** Smooths the normals of a cut mesh a slice per frame (see `pump`); until then it draws with flat face normals. */
  private smoothLater(msh: Obj): void {
    this.smoothing.set(msh, this.I.creaseTask(msh.geometry, 42))
    this.tornThisFrame = true
    this.holdArmed = true
  }
  /** Spends at most `budgetMs` finishing the pending normal smoothing. Call once per frame. */
  pump(budgetMs = 2.5): void {
    if (this.doorSkins) this.doorSkins.watch()
    else this.startDoorSkins()
    if (this.tornThisFrame) {
      this.tornThisFrame = false
      return
    }
    if (this.queued) return
    if (!this.smoothing.size && !this.warming) return
    drainDetached(this.pumpQueue, budgetMs)
  }
  /** What `pump` drains when no shared queue owns the smoothing: the same steps, timed by `drainDetached`. */
  private readonly pumpQueue: DeferredQueue = {
    id: DEFERRED_QUEUE_ID.VEHICLE_CREASE,
    pending: () => this.smoothing.size + (this.warming ? 1 : 0),
    run: (deadline, clock) => {
      let ran = 0
      for (const [msh, task] of this.smoothing) {
        if (msh.geometry !== task.geo || task.step(deadline, clock)) this.smoothing.delete(msh)
        ran++
        if (clock() >= deadline) return ran
      }
      this.warmIndexes(deadline, clock)
      return ran + 1
    },
    flush: () => this.finishAll(),
  }
  setQueued(isQueued: boolean): void {
    this.queued = isQueued
  }
  /** Units the shared queue may run now: 0 in the frame of the cut (the first ask after it holds the work for that frame, or `pump` closes it when there is no frame). */
  pendingUnits(frame?: number): number {
    if (this.holdArmed && frame !== undefined) {
      this.holdArmed = false
      this.holdFrame = frame
    }
    if (frame !== undefined && frame === this.holdFrame) return 0
    if (frame === undefined && this.tornThisFrame) return 0
    return this.smoothing.size + (this.warming ? 1 : 0)
  }
  /** One slice of the pending work, for the shared queue. */
  runStep(deadline: number, clock?: () => number): boolean {
    const next = this.smoothing.entries().next()
    if (!next.done) {
      const [msh, task] = next.value
      if (msh.geometry !== task.geo || task.step(deadline, clock)) this.smoothing.delete(msh)
      return true
    }
    if (!this.warming) return false
    this.warmIndexes(deadline, clock)
    return true
  }
  finishAll(): void {
    while (this.runStep(Infinity));
  }
  /** Measures the triangles of the heavy body meshes once, a slice per frame, so the first panel torn off finds them ready (see `triIndexOf`). */
  private warmIndexes(deadline: number, clock?: () => number): void {
    if (!this.warming) return
    this.warming = this.warming.filter((msh) => !warmTriIndex(msh.geometry, deadline, clock))
    if (!this.warming.length) this.warming = null
  }
  /** Moves the panel of a lost zone out of the body (the kit's torn-off look). */
  tearOff(p: PartDef): void {
    if (this.deferring) return this.toLaterAfterJob('part', p.id, CONSEQUENCE_WEIGHT.part, () => this.tearOff(p))
    const z = this.zone(p)
    if (!z) return
    const dirty = new Set<Obj>()
    try {
      if (z.type === 'hood') this.I.hoodBand(this.c, z, 4, dirty)
      else this.I.panelBand(this.c, z, 4, dirty)
    } catch {
      // a zone with nothing to cut
    }
    this.mendLater(dirty)
    this.gone.add(p.id)
  }
  private mendLater(dirty: Set<Obj>): void {
    dirty.forEach((msh) => {
      const g = msh.geometry
      if (g.userData.crease || !g.index) this.smoothLater(msh)
      else g.computeVertexNormals()
      this.I.refreshBounds(g)
    })
  }

  // ---- parts coming off --------------------------------------------------------------------------------------------------------------------
  private outward(p: PartDef, away?: [number, number, number]): Vector3 {
    const V3 = this.THREE.Vector3
    if (away) return new V3(...away).normalize()
    const m = this.c.meta
    const cx = ((m.front ?? 1) + (m.rear ?? -1)) / 2
    const v = new V3(p.box.center[0] - cx, 0, p.box.center[2])
    if (v.lengthSq() < 1e-4) v.set(0, 0, 1)
    return v.normalize()
  }
  private fling(obj: Object3D, v: Vector3, w: Vector3, trail: number): void {
    const piece = this.I.fling(this.c, obj, v, w)
    if (!piece) return
    if (this.detaching) this.thrown.set(piece.o, this.detaching.id)
    if (!this.sink || !this.detaching) {
      piece.trail = trail
      return
    }
    if (!this.sink(this.detaching, piece.o, [v.x, v.y, v.z], [w.x, w.y, w.z])) {
      piece.trail = trail
      return
    }
    const flying = this.c.flying
    const at = flying ? flying.indexOf(piece) : -1
    if (flying && at >= 0) flying.splice(at, 1)
  }
  /** Brings a part off the vehicle and throws it. Returns whether something visible moved. */
  detach(p: PartDef, o: DetachOptions, orElse?: () => void): boolean {
    // whatever tore the part (a bullet, a blow, a crash, the fire, a blast), it passes the car's consequence queue: no caller reaches `takeSkin` in its own frame
    if (!this.deferring && !this.tearsAtOnce && this.tearQueue && !this.gone.has(p.id)) {
      let moved = false
      this.deferInto(this.tearQueue(), () => {
        moved = this.detach(p, o, orElse)
      })
      return moved
    }
    if (this.deferring && !this.gone.has(p.id)) {
      // a door or lid hangs its skin a step after the blast, its edges after that, and goes after them; any other part goes in a step of its own
      const piv = p.role === 'door' || p.role === 'lid' ? this.plates.get(p.id) : undefined
      const go = (): void => void this.detachNow(p, o, orElse)
      if (!piv || this.skins.has(p.id)) this.toLater('part', p.id, CONSEQUENCE_WEIGHT.part, () => this.detachNow(p, o, orElse))
      else if (piv.parent === this.c.vehicle) {
        // the leaf's cut waits for the flush at the end of the blast's frame, when its dent is on the body: its skin is hung in a fixed frame, and it goes after it
        this.afterTear.set(p.id, { p, piv, go })
        this.wanted.add(p.id)
      } else this.skinStep(p, piv, go)
      return true
    }
    return this.detachNow(p, o, orElse)
  }
  private detachNow(p: PartDef, o: DetachOptions, orElse?: () => void): boolean {
    this.detaching = p
    try {
      const moved = this.detachPart(p, o)
      if (!moved) orElse?.()
      return moved
    } finally {
      this.detaching = null
    }
  }
  private detachPart(p: PartDef, o: DetachOptions): boolean {
    if (this.gone.has(p.id)) return false
    const V3 = this.THREE.Vector3
    const c: BuildContext = this.c
    const out = this.outward(p, o.away)
    const gentle = o.by === 'tool'
    const speed = gentle ? 0.7 : 3.2
    const up = gentle ? 0.4 : 3.5
    const vel = (k = 1) => c.dirToEffects(new V3(out.x * speed * k, up * k, out.z * speed * k))
    const spin = () => new V3((gentle ? 0.3 : 4) * (out.z || 1), (gentle ? 0.2 : 2) * (out.x || 1), (gentle ? 0.3 : 5) * (out.x || -1))
    const trail = 0
    let moved = false
    this.gone.add(p.id)
    this.syncPlates.get(p.id)?.()
    switch (p.role) {
      case 'door':
      case 'lid':
      case 'mirror':
      case 'battery':
      case 'hitch':
      case 'light': {
        if (p.role === 'battery') {
          // out of the engine bay: the hood pops a little so it is seen leaving
          if (c.hood) c.hood.latch = Math.max(c.hood.latch, 0.35)
        }
        for (const obj of this.objectsOfGone(p)) {
          this.fling(obj, p.role === 'battery' ? c.dirToEffects(new V3(0.6, 4.2, out.z * 1.2)) : vel(), spin(), trail)
          moved = true
        }
        if (p.role === 'light') {
          for (const L of this.lampsOf(p)) {
            L.broken = L.broken || true
            for (const h of L.halo ?? []) h.visible = false
          }
        }
        break
      }
      case 'hood':
        if (c.hood && this.hood?.id === p.id) {
          this.fling(c.hood.piv, c.dirToEffects(new V3(1.2, 6.5, 0)), new V3(0, 0.5, 3), trail)
          c.hood = null
          c.parts.forEach((q) => {
            if (q.kind === 'hood') q.done = true
          })
          moved = true
        }
        break
      case 'bumper': {
        const z = this.zone(p)
        const objs = this.objectsOfGone(p)
        const todo = new Set<Object3D>()
        for (const obj of objs) todo.add(obj.parent && obj.parent !== c.vehicle && obj.parent.userData.rigid ? obj.parent : obj)
        if (!todo.size && z) for (const q of this.cutZone(z)) todo.add(q)
        for (const obj of todo) {
          const di = c.deform.indexOf(obj as Mesh)
          if (di >= 0) c.deform.splice(di, 1)
          this.fling(obj, vel(), spin(), trail)
          moved = true
        }
        break
      }
      case 'fender': {
        const z = this.zone(p)
        if (z) for (const q of this.cutZone(z)) {
          this.fling(q, vel(), spin(), trail)
          moved = true
        }
        break
      }
      case 'rim': {
        const z = this.zone(p)
        for (const w of this.objectsOfGone(p)) {
          const i = c.wheels.indexOf(w)
          if (i >= 0) c.wheels.splice(i, 1)
          c.parts.forEach((q) => {
            if (q.obj === w) q.done = true
          })
          c.spin = c.spin.filter((s) => s.o !== w)
          this.fling(w, c.dirToEffects(new V3(out.x * speed, up * 0.6, out.z * speed * 1.3)), new V3(0, 0, gentle ? 0.4 : 6 * (out.z || 1)), trail)
          this.sag(w)
          moved = true
        }
        // the tyre went with the rim unless it was already off
        const tp = this.model.parts.find((q) => q.role === 'tyre' && q.zoneId === p.zoneId)
        if (tp) this.gone.add(tp.id)
        void z
        break
      }
      case 'tyre': {
        const z = this.zone(p)
        const meshes = z ? (z.wheels as Obj[]).flatMap((w) => (this.I.tireMeshes(w) as Obj[]).filter((m) => m.parent)) : []
        if (meshes.length) {
          const w = meshes[0].parent!
          const g = new this.THREE.Group()
          w.add(g)
          for (const m of meshes) g.attach(m)
          this.fling(g, vel(), new V3(0, 0, gentle ? 0.5 : 8), trail)
          moved = true
        }
        break
      }
      default:
        break
    }
    return moved
  }
  /** Objects of a part that has just been marked gone (the lookup in `objectsOf` skips them). */
  private objectsOfGone(p: PartDef): Object3D[] {
    this.gone.delete(p.id)
    const r = this.objectsOf(p.id)
    this.gone.add(p.id)
    return r
  }
  private cutZone(z: DamageZone, region?: LidRegion, keep = true): Obj[] {
    const I = this.I
    const B = z.box
    const a = I.axisOf(z.dir)
    const ax = [0, 1, 2].filter((k) => k !== a)
    const u0 = I.boxLo(B, ax[0])
    const u1 = I.boxHi(B, ax[0])
    const v0 = I.boxLo(B, ax[1])
    const v1 = I.boxHi(B, ax[1])
    const mg = Math.min(0.05, (u1 - u0) * 0.08, (v1 - v0) * 0.08)
    const dirty = new Set<Obj>()
    let pcs: Array<{ mesh?: Obj }> = []
    const pieceTasks = new Map<Obj, { geo: BufferGeometry; step: (deadline: number, clock?: () => number) => boolean }>()
    try {
      pcs = I.cutPanel(this.c, z, [u0 + mg, u1 - mg, v0 + mg, v1 - mg], keep, dirty, { pieceTasks, ...(region ? { region: { sdf: region.sdf, bounds: region.bounds, outward: region.outward, facing: LID_FACING } } : {}) }) as Array<{ mesh?: Obj }>
    } catch {
      pcs = []
    }
    pieceTasks.forEach((task, mesh) => this.smoothing.set(mesh, task))
    this.tornThisFrame = true
    this.holdArmed = true
    dirty.forEach((msh) => {
      const g = msh.geometry
      if (g.userData.crease || !g.index) this.smoothLater(msh)
      else g.computeVertexNormals()
      I.refreshBounds(g)
    })
    return keep ? pcs.map((q) => q.mesh).filter((m): m is Obj => !!m) : []
  }
  /** The corner of a vehicle that lost a wheel settles on its brake: tilt and lower the body. */
  private sag(w: Object3D): void {
    const c: BuildContext = this.c
    const m = c.meta
    if (m.kind === 'plane' || m.kind === 'heli' || m.kind === 'boat') return
    const r = w.userData.r || 0.3
    const cx = ((m.front ?? 1) + (m.rear ?? -1)) / 2
    const dx = w.position.x - cx
    const dz = w.position.z
    const d = r * 0.8
    const clamp = (v: number) => Math.max(-0.25, Math.min(0.25, v))
    if (Math.abs(dx) > 0.2) c.vehicle.rotation.z += clamp(-d / (2 * dx))
    if (Math.abs(dz) > 0.2) c.vehicle.rotation.x += clamp(d / (2 * dz))
    c.vehicle.position.y -= d / 4
  }
}
