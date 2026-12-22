import type JoltNS from 'jolt-physics/wasm-compat'

import { BodyLimitError, DEFAULT_MATERIAL, FIXED_LAYERS, LAYERS, LAYER_PAIRS } from '@adatechnology/game-physics'
import type {
  BodyDesc,
  BodyId,
  StandInBox,
  CharacterDesc,
  CharacterId,
  CharacterShape,
  FluidDesc,
  HeightRegion,
  JointDesc,
  JointId,
  MassProperties,
  Material,
  PhysicsWorld,
  QueryFilter,
  Quat,
  RagdollDesc,
  RagdollId,
  RayHit,
  Rolling,
  SensorEvent,
  ShapeDesc,
  SharedShapeId,
  Vec3,
  VehicleDesc,
  VehicleId,
  VehicleInput,
  WorldDesc,
} from '@adatechnology/game-physics'

import { readAwakeBounds } from './awake-bounds'
import { createCharacter } from './character'
import { updateHeights } from './heights'
import { BP_AGENT, DEFAULT_MAX_TURN_RATE, DEFAULT_SLEEP_AFTER, DEFAULT_SLEEP_SPEED, MAX_EDGE_SPEED, MAX_TURN_PER_STEP, BP_MOVING, BP_SENSOR, BP_STATIC, INERTIA_SCALE, NUM_BP, NUM_OBJECT_LAYERS, POINTS_PER_BODY, QUERY_BLIND_LAYERS, QUERY_LAYER, ROW_CAPACITY, WHEEL_BLIND_LAYERS, WHEEL_PROBE_LAYER, layerOf } from './constants'
import type { Jolt } from './constants'
import { SlabIndex, slabOf } from './seam'
import { Contacts } from './contact-rows'
import { makeListener } from './contacts'
import type { BodyEntry, JointEntry, JoltCharacter, RagdollEntry, VehicleEntry, WatchedContacts } from './entries'
import { earlySleeperOf, sleepEarly } from './early-sleep'
import type { EarlySleeper } from './early-sleep'
import { createStandIn } from './stand-ins'
import type { StandIn } from './stand-ins'
import { roll, touch, updateFriction } from './friction'
import { breakJoints, createGroup, createJoint, createRagdoll, jointAngles, releaseGroup, removeJoint, removeRagdoll } from './joints'
import { boundsCastAll, contactBodies, overlapShape, overlapSphere, penetration, rayAll, rayFirst, sphereCastAll } from './queries'
import { HullSet } from './hull-cache'
import { createRagdollCache, releaseRagdollCache } from './ragdoll-cache'
import { makeCentredShape, makeShape } from './shapes'
import { restoreState, saveState } from './state'
import { checkVec3Layout, vec3At } from './vec3'
import { SINGLE_THREAD } from './threading'
import type { JoltThreading } from './threading'
import type { JoltWorldHost } from './world-host'
import { SHORTEST_TURN_STEP, settleSweeps, turnSteps } from './sweep'
import { addChildShape, moveCentreOfMass, createSharedShape, releaseSharedShape, setChildShape } from './shared-shapes'
import { applyBuoyancy } from './buoyancy'
import { createVehicle, driveVehicle, rebuildVehicle, removeVehicle, settleVehicles, vehicleBody, vehicleWheels, wheelContacts } from './vehicles'
import { readContacts, watchContacts } from './watched-contacts'

const NO_HIT = (): void => undefined

/** The box around a body's shape, in its frame (from its origin): a hull's stand-in until its host names the boxes. */
const boundsBoxOf = (body: JoltNS.Body): readonly StandInBox[] => {
  const shape = body.GetShape()
  const bounds = shape.GetLocalBounds()
  // the shape's bounds are about its centre of mass; the body's pose is its origin
  const mass = shape.GetCenterOfMass()
  const centre = bounds.GetCenter()
  const extent = bounds.GetExtent()
  return [{ center: [centre.GetX() + mass.GetX(), centre.GetY() + mass.GetY(), centre.GetZ() + mass.GetZ()], half: [extent.GetX(), extent.GetY(), extent.GetZ()], rotation: [0, 0, 0, 1] }]
}

/**
 * The kit's physics contract over one Jolt `PhysicsSystem`. Its fields without `private` are the adapter's own: the files beside this one (contacts, friction,
 * joints, vehicles, queries, state) work on them; nothing outside the package does.
 */
export class JoltWorld implements PhysicsWorld, JoltWorldHost {
  readonly engine = 'jolt'
  readonly contacts = new Contacts()
  readonly sensorEvents: SensorEvent[] = []
  readonly brokenJoints: JointId[] = []
  readonly J: Jolt
  readonly iface: JoltNS.JoltInterface
  readonly system: JoltNS.PhysicsSystem
  readonly bi: JoltNS.BodyInterface
  readonly bodies = new Map<number, BodyEntry>()
  /** The same entries by the body's address in the wasm heap: what the contact listener is handed. */
  readonly byPointer = new Map<number, BodyEntry>()
  readonly joints = new Map<number, JointEntry>()
  readonly vehicles = new Map<number, VehicleEntry>()
  readonly ragdolls = new Map<number, RagdollEntry>()
  readonly characters = new Map<number, JoltCharacter>()
  nextCharacter = 1
  nextRagdoll = 1
  readonly groups: Array<JoltNS.GroupFilterTable | undefined> = []
  readonly freeGroups: number[] = []
  nextJoint = 1
  nextVehicle = 1
  readonly sharedShapes = new Map<number, JoltNS.Shape>()
  nextShared = 1
  readonly watched = new Map<number, WatchedContacts>()
  readonly fixedStep: number
  /** Time `step` has not run yet (less than one fixed step): saved with the state. */
  accumulator = 0
  readonly slipSpeed: number
  readonly sleepSpeed: number
  readonly sleepAfter: number
  readonly reportSpeed: number
  readonly maxContacts: number
  /** The kit's contact listener; null when the world runs with `contactCallbacks: 'none'` (Jolt's job threads cannot call JS). */
  readonly listener: JoltNS.ContactListenerJS | null
  readonly threading: JoltThreading
  private readonly onDispose: (() => void) | undefined
  // scratch objects, made once and destroyed in `dispose`
  readonly v1: JoltNS.Vec3
  readonly v2: JoltNS.Vec3
  readonly r1: JoltNS.RVec3
  readonly q1: JoltNS.Quat
  readonly ray: JoltNS.RRayCast
  readonly raySettings: JoltNS.RayCastSettings
  readonly rayCollector: JoltNS.CastRayAllHitCollisionCollector
  readonly rayClosest: JoltNS.CastRayClosestHitCollisionCollector
  readonly bpFilter: JoltNS.DefaultBroadPhaseLayerFilter
  readonly objFilter: JoltNS.DefaultObjectLayerFilter
  readonly bodyFilter: JoltNS.BodyFilter
  ignoreFilter: JoltNS.IgnoreMultipleBodiesFilter | null = null
  boundsCast: { readonly collector: JoltNS.CastShapeBodyCollectorJS; readonly cast: JoltNS.AABoxCast } | null = null
  readonly shapeFilter: JoltNS.ShapeFilter
  readonly layerFilters = new Map<number, JoltNS.ObjectLayerFilterJS>()
  readonly among: { filter: JoltNS.BodyFilterJS | null; set: ReadonlySet<BodyId>; self: number } = { filter: null, set: new Set(), self: -1 }
  readonly collideSettings: JoltNS.CollideShapeSettings
  readonly collideCollector: JoltNS.CollideShapeCollectorJS
  onCollide: (hit: JoltNS.CollideShapeResult) => void = NO_HIT
  readonly castSettings: JoltNS.ShapeCastSettings
  readonly castCollector: JoltNS.CastShapeCollectorJS
  readonly queryAt: JoltNS.RMat44
  onCast: (hit: JoltNS.ShapeCastResult) => void = NO_HIT
  readonly subShape: JoltNS.SubShapeID
  readonly sphereShapes = new Map<number, JoltNS.Shape>()
  readonly queryShapes = new Map<string, JoltNS.Shape>()
  readonly characterShapes = new Map<string, JoltNS.Shape>()
  readonly ragdollCache = createRagdollCache()
  /** The convex hulls of the shape of each body whose compound asks to reuse them (`ShapeDesc` compound `reuseHulls`), by body key: the next shape of the body takes what it can. */
  readonly hulls = new Map<number, HullSet>()
  private readonly objectFilter: JoltNS.ObjectLayerPairFilterTable
  private readonly bpInterface: JoltNS.BroadPhaseLayerInterfaceTable
  private readonly objVsBp: JoltNS.ObjectVsBroadPhaseLayerFilterTable
  private disposed = false
  private readonly asserts: JoltNS.AssertFailedHandlerJS
  /** The bodies each body touches now, with how many contacts each (added minus removed): `updateFriction` reads them, and a body with any is `touching`. */
  readonly partners = new Map<number, Map<number, number>>()
  /**
   * Off by default. On, `pairLog` holds the pairs of bodies (flat: key, key, key, key...) that touched at any point of the last frame: the ones touching when it began,
   * and every contact added during it (also one that was removed again before the frame ended). It is the contact graph an energy ruler cuts into islands.
   */
  trackPairs = false
  readonly pairLog: number[] = []
  readonly activeIds: JoltNS.BodyIDVector
  readonly ignored = new Set<number>()
  readonly slabs = new SlabIndex()
  /** Ignored pair keys by each body's low 16 bits: a removed body takes its pairs with it (Jolt hands its index to the next body made). */
  private readonly ignoredBy = new Map<number, Set<number>>()
  /** Contact points of the last step per body: up to `POINTS_PER_BODY` x y z, and how many. Kept for the bodies asked about (`contactPoints`). */
  readonly points = new Map<number, { xyz: Float32Array; n: number; step: number }>()
  stepCount = 0
  /** Bodies with rolling resistance (`BodyDesc.rolling`), by body key. */
  readonly rollers = new Map<number, Rolling>()
  /** The lowest contact point of each rolling body in the step it was recorded, by body key (`roll` turns it about it). */
  readonly feet = new Map<number, { x: number; y: number; z: number; rx: number; ry: number; rz: number; step: number; on: number; part: number; across: number }>()
  /** The bodies the kit asked to be swept (`BodyDesc.continuous`), by body key, and whether Jolt sweeps them now: only while they touch nothing that moves (`settleSweeps`). */
  readonly sweepers = new Map<number, boolean>()
  /** The bodies that sleep by their own rule (`BodyDesc.sleep`), by body key. */
  readonly earlySleepers = new Map<number, EarlySleeper>()
  /** The stand-in boxes of every hull (a body of layer `vehicle`), by the hull's id (`setStandIns`). */
  private readonly standIns = new Map<number, StandIn>()
  /** `WorldDesc.shortestTurnStep`. */
  readonly shortestTurnStep: number
  /** Jolt's share of an overlap it pushes out in a step (`perStep`), as the world was made with it. */
  private baumgarte = 0.2
  /** How far (m) a shape's default rounding may leave its sharp faces past it: the penetration slop (`shapeSettings`). */
  private roundingError = Infinity
  readonly gravity: number

  constructor(J: Jolt, desc: WorldDesc, threading: JoltThreading = SINGLE_THREAD, onDispose?: () => void) {
    this.J = J
    this.onDispose = onDispose
    this.threading = threading
    this.fixedStep = desc.fixedStep ?? 1 / 60
    this.shortestTurnStep = desc.shortestTurnStep ?? SHORTEST_TURN_STEP
    this.slipSpeed = desc.slipSpeed ?? 0.02
    this.sleepSpeed = desc.sleepSpeed ?? DEFAULT_SLEEP_SPEED
    this.sleepAfter = desc.sleepAfter ?? DEFAULT_SLEEP_AFTER
    this.reportSpeed = desc.contactReportSpeed ?? 0.5
    this.maxContacts = Math.min(ROW_CAPACITY, desc.maxContacts ?? ROW_CAPACITY)
    checkVec3Layout(J)
    const settings = new J.JoltSettings()
    this.bodyCapacity = desc.maxBodies ?? 16384
    settings.mMaxBodies = this.bodyCapacity
    // the single-threaded build has no job threads to give; the multithreaded one starts this many besides the caller's
    if (threading.build === 'multithread') settings.mMaxWorkerThreads = threading.workerThreads
    settings.mMaxBodyPairs = 32768
    settings.mMaxContactConstraints = 16384
    this.objectFilter = new J.ObjectLayerPairFilterTable(NUM_OBJECT_LAYERS)
    for (const [x, y] of LAYER_PAIRS) this.objectFilter.EnableCollision(layerOf(x), layerOf(y))
    for (let i = 0; i < LAYERS.length; i++) if (!QUERY_BLIND_LAYERS.includes(LAYERS[i]!)) this.objectFilter.EnableCollision(QUERY_LAYER, i)
    for (let i = 0; i < LAYERS.length; i++) if (!WHEEL_BLIND_LAYERS.includes(LAYERS[i]!)) this.objectFilter.EnableCollision(WHEEL_PROBE_LAYER, i)
    this.bpInterface = new J.BroadPhaseLayerInterfaceTable(NUM_OBJECT_LAYERS, NUM_BP)
    const bp = [new J.BroadPhaseLayer(BP_STATIC), new J.BroadPhaseLayer(BP_MOVING), new J.BroadPhaseLayer(BP_AGENT), new J.BroadPhaseLayer(BP_SENSOR)]
    for (const layer of LAYERS) {
      const which = FIXED_LAYERS.includes(layer) ? BP_STATIC : layer === 'agent' ? BP_AGENT : layer === 'sensor' ? BP_SENSOR : BP_MOVING
      this.bpInterface.MapObjectToBroadPhaseLayer(layerOf(layer), bp[which])
    }
    this.bpInterface.MapObjectToBroadPhaseLayer(QUERY_LAYER, bp[BP_MOVING])
    this.bpInterface.MapObjectToBroadPhaseLayer(WHEEL_PROBE_LAYER, bp[BP_MOVING])
    for (const b of bp) J.destroy(b)
    this.objVsBp = new J.ObjectVsBroadPhaseLayerFilterTable(this.bpInterface, NUM_BP, this.objectFilter, NUM_OBJECT_LAYERS)
    settings.mObjectLayerPairFilter = this.objectFilter
    settings.mBroadPhaseLayerInterface = this.bpInterface
    settings.mObjectVsBroadPhaseLayerFilter = this.objVsBp
    // the debug build reports its asserts here (the release build has none)
    const asserts = new J.AssertFailedHandlerJS()
    this.asserts = asserts
    asserts.OnAssertFailed = (expression: number, message: number, file: number, line: number) => {
      const text = (ptr: number): string => {
        let out = ''
        for (let i = ptr; ptr && J.HEAPU8[i] !== 0 && i < ptr + 400; i++) out += String.fromCharCode(J.HEAPU8[i])
        return out
      }
      throw new Error(`jolt assert ${text(expression)} ${text(message)} ${text(file)}:${line}`)
    }
    settings.mAssertFailedHandler = asserts
    this.iface = new J.JoltInterface(settings)
    J.destroy(settings)
    this.system = this.iface.GetPhysicsSystem()
    this.bi = this.system.GetBodyInterface()
    const g = desc.gravity ?? [0, -9.81, 0]
    this.gravity = Math.hypot(g[0], g[1], g[2])
    this.v1 = new J.Vec3(g[0], g[1], g[2])
    this.system.SetGravity(this.v1)
    const ps = this.system.GetPhysicsSettings()
    if (desc.sleepAfter !== undefined) ps.mTimeBeforeSleep = desc.sleepAfter
    if (desc.sleepSpeed !== undefined) ps.mPointVelocitySleepThreshold = desc.sleepSpeed
    if (desc.velocityIterations !== undefined) ps.mNumVelocitySteps = desc.velocityIterations
    if (desc.positionIterations !== undefined) ps.mNumPositionSteps = desc.positionIterations
    if (desc.penetrationSlop !== undefined) ps.mPenetrationSlop = desc.penetrationSlop
    if (desc.maxPushOut !== undefined) ps.mMaxPenetrationDistance = desc.maxPushOut
    this.system.SetPhysicsSettings(ps)
    this.baumgarte = ps.mBaumgarte
    this.roundingError = ps.mPenetrationSlop
    this.v2 = new J.Vec3(0, 0, 0)
    this.r1 = new J.RVec3(0, 0, 0)
    this.q1 = new J.Quat(0, 0, 0, 1)
    this.ray = new J.RRayCast()
    this.raySettings = new J.RayCastSettings()
    this.rayCollector = new J.CastRayAllHitCollisionCollector()
    this.rayClosest = new J.CastRayClosestHitCollisionCollector()
    this.bpFilter = new J.DefaultBroadPhaseLayerFilter(this.objVsBp, QUERY_LAYER)
    this.objFilter = new J.DefaultObjectLayerFilter(this.objectFilter, QUERY_LAYER)
    this.bodyFilter = new J.BodyFilter()
    this.shapeFilter = new J.ShapeFilter()
    this.collideSettings = new J.CollideShapeSettings()
    this.collideCollector = new J.CollideShapeCollectorJS()
    this.collideCollector.Reset = () => undefined
    this.collideCollector.OnBody = () => undefined
    this.collideCollector.AddHit = (pointer: number) => this.onCollide(J.wrapPointer(pointer, J.CollideShapeResult))
    this.castSettings = new J.ShapeCastSettings()
    this.castCollector = new J.CastShapeCollectorJS()
    this.castCollector.Reset = () => undefined
    this.castCollector.OnBody = () => undefined
    this.castCollector.AddHit = (pointer: number) => this.onCast(J.wrapPointer(pointer, J.ShapeCastResult))
    this.queryAt = J.RMat44.prototype.sIdentity()
    this.subShape = new J.SubShapeID()
    this.activeIds = new J.BodyIDVector()
    this.listener = threading.contactCallbacks === 'js' ? makeListener(this) : null
    if (this.listener) this.system.SetContactListener(this.listener)
  }

  makeShape(shape: ShapeDesc, centred = false, hulls?: HullSet): JoltNS.Shape {
    if (shape.kind === 'shared') {
      const held = this.sharedShapes.get(shape.id)
      if (!held) throw new Error(`game-physics-jolt: no shared shape ${shape.id}`)
      held.AddRef()
      return held
    }
    // [DEBUG-b7e1]
    const error = process.env.DBG_CAP === 'none' ? Infinity : this.roundingError
    return centred ? makeCentredShape(this.J, this.v2, shape, hulls, error) : makeShape(this.J, this.v2, shape, hulls, error)
  }

  // Bodies ------------------------------------------------------------------------------------------------------------------------------

  private settingsFor(desc: BodyDesc, shape: JoltNS.Shape): JoltNS.BodyCreationSettings {
    const J = this.J
    const r = desc.rotation ?? [0, 0, 0, 1]
    this.r1.Set(desc.position[0], desc.position[1], desc.position[2])
    this.q1.Set(r[0], r[1], r[2], r[3])
    const motion = desc.motion === 'static' ? J.EMotionType_Static : desc.motion === 'kinematic' ? J.EMotionType_Kinematic : J.EMotionType_Dynamic
    const layer = desc.layer ?? (desc.motion === 'static' ? 'static' : 'debris')
    const s = new J.BodyCreationSettings(shape, this.r1, this.q1, motion, layerOf(layer))
    const material = desc.material ?? DEFAULT_MATERIAL
    // Jolt mixes two bodies' friction by geometric mean, as the kit does (`mixFriction`): each body holds its own coefficient, static until it slides
    s.mFriction = material.frictionStatic
    s.mRestitution = material.restitution
    s.mUserData = desc.user
    if (desc.linearDamping !== undefined) s.mLinearDamping = desc.linearDamping
    if (desc.angularDamping !== undefined) s.mAngularDamping = desc.angularDamping
    if (desc.gravityFactor !== undefined) s.mGravityFactor = desc.gravityFactor
    if (desc.motion === 'dynamic') s.mMaxAngularVelocity = this.turnCapOf(shape)
    if (desc.continuous) s.mMotionQuality = J.EMotionQuality_LinearCast
    if (desc.allowSleep === false) s.mAllowSleeping = false
    if (desc.keepPartContacts) s.mUseManifoldReduction = false
    if (desc.motion !== 'static') s.mAllowDynamicOrKinematic = true
    if (layer === 'sensor') {
      s.mIsSensor = true
      s.mCollideKinematicVsNonDynamic = true
    }
    // the inertia goes in `INERTIA_SCALE` times too large and is put right after the body is made (`unscaleInertia`): Jolt falls back to a 1 m sphere's inertia
    // for any body whose principal moments are near zero (|I| < 1e-6 kg m^2: a 9 mm casing, a 1.5 cm chip), 10 000 times too much for a casing
    if (desc.motion === 'dynamic' && desc.mass !== undefined && desc.inertia) {
      s.mOverrideMassProperties = J.EOverrideMassProperties_MassAndInertiaProvided
      s.mMassPropertiesOverride.mMass = desc.mass
      this.v2.Set(desc.inertia[0] * INERTIA_SCALE, desc.inertia[1] * INERTIA_SCALE, desc.inertia[2] * INERTIA_SCALE)
      s.mMassPropertiesOverride.mInertia = J.Mat44.prototype.sScaleVec3(this.v2)
    } else if (desc.motion === 'dynamic' && desc.mass !== undefined) {
      // the shape's inertia is scaled to the mass given: to `INERTIA_SCALE` times it, then the mass alone is put back
      s.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia
      s.mMassPropertiesOverride.mMass = desc.mass * INERTIA_SCALE
    }
    if (desc.group) {
      const filter = this.groups[desc.group.id]
      if (filter) {
        const group = new J.CollisionGroup(filter, desc.group.id, desc.group.sub)
        s.mCollisionGroup = group
        J.destroy(group)
      }
    }
    if (desc.linearVelocity) s.mLinearVelocity.Set(desc.linearVelocity[0], desc.linearVelocity[1], desc.linearVelocity[2])
    if (desc.angularVelocity) s.mAngularVelocity.Set(desc.angularVelocity[0], desc.angularVelocity[1], desc.angularVelocity[2])
    return s
  }

  /** The fastest (rad/s) a body of this shape may turn: `MAX_EDGE_SPEED` over its radius (the reach of its bounds), never under Jolt's own cap nor over `MAX_TURN_PER_STEP` a fixed step. */
  private turnCapOf(shape: JoltNS.Shape): number {
    const extent = shape.GetLocalBounds().GetExtent()
    const radius = Math.hypot(extent.GetX(), extent.GetY(), extent.GetZ())
    const ceiling = Math.max(DEFAULT_MAX_TURN_RATE, MAX_TURN_PER_STEP / this.fixedStep)
    return Math.min(ceiling, Math.max(DEFAULT_MAX_TURN_RATE, MAX_EDGE_SPEED / Math.max(radius, 1e-6)))
  }

  /** Puts back the mass and inertia `settingsFor` gave `INERTIA_SCALE` times too large: same principal axes, the true moments. */
  private unscaleInertia(desc: BodyDesc, body: JoltNS.Body): void {
    if (desc.motion !== 'dynamic' || desc.mass === undefined) return
    const mp = body.GetMotionProperties()
    const d = mp.GetInverseInertiaDiagonal()
    this.v2.Set(d.GetX() * INERTIA_SCALE, d.GetY() * INERTIA_SCALE, d.GetZ() * INERTIA_SCALE)
    mp.SetInverseInertia(this.v2, mp.GetInertiaRotation())
    mp.SetInverseMass(1 / desc.mass)
  }

  private register(desc: BodyDesc, body: JoltNS.Body): BodyId {
    const id = body.GetID()
    const key = id.GetIndexAndSequenceNumber()
    if (desc.rolling && desc.motion === 'dynamic') this.rollers.set(key, desc.rolling)
    if (desc.continuous && desc.motion === 'dynamic') this.sweepers.set(key, true)
    const sleeper = earlySleeperOf(desc, body.GetShape().GetLocalBounds().GetExtent().Length())
    if (sleeper) this.earlySleepers.set(key, sleeper)
    if (desc.layer === 'vehicle' && desc.motion === 'dynamic') this.standIns.set(key, createStandIn(this, key as BodyId, boundsBoxOf(body), desc.user))
    const mp = desc.motion === 'dynamic' ? body.GetMotionProperties().GetInverseMass() : 0
    const entry: BodyEntry = {
      body,
      id: new this.J.BodyID(key),
      key,
      user: desc.user,
      layer: desc.layer ?? (desc.motion === 'static' ? 'static' : 'debris'),
      material: desc.material ?? DEFAULT_MATERIAL,
      invMass: mp,
      centred: desc.motion === 'dynamic' && desc.mass !== undefined && desc.centreAtOrigin === true,
      kitMass: desc.motion === 'dynamic' && desc.mass !== undefined ? { mass: desc.mass, ...(desc.inertia ? { inertia: desc.inertia } : {}) } : null,
      sliding: false,
      friction: (desc.material ?? DEFAULT_MATERIAL).frictionStatic,
      ...slabOf(desc),
    }
    this.slabs.add(entry)
    this.bodies.set(key, entry)
    this.byPointer.set(this.J.getPointer(body), entry)
    return key as BodyId
  }

  /** `CreateBody` hands back a null pointer when the engine is at its body limit. */
  private requireBody(body: JoltNS.Body): void {
    if (this.J.getPointer(body) === 0) throw new BodyLimitError(this.bodyCapacity)
  }

  createBody(desc: BodyDesc): BodyId {
    const hulls = desc.shape.kind === 'compound' && desc.shape.reuseHulls ? new HullSet() : undefined
    const shape = this.shapeWith(desc.shape, desc.centreAtOrigin === true && desc.motion === 'dynamic' && desc.mass !== undefined, hulls)
    const s = this.settingsFor(desc, shape)
    const body = this.bi.CreateBody(s)
    this.J.destroy(s)
    shape.Release()
    this.requireBody(body)
    this.unscaleInertia(desc, body)
    const key = this.register(desc, body)
    if (hulls) this.hulls.set(key, hulls)
    this.bi.AddBody(body.GetID(), desc.sleeping || desc.motion === 'static' ? this.J.EActivation_DontActivate : this.J.EActivation_Activate)
    this.makeStandIns([key])
    return key
  }

  /** The stand-in bodies of hulls just added: a body limit met here takes the hulls back out, so no hull is left without its boxes. */
  private makeStandIns(keys: readonly BodyId[]): void {
    try {
      for (const key of keys) this.standIns.get(key)?.make()
    } catch (error) {
      for (const key of keys) this.removeBody(key)
      throw error
    }
  }

  createBodies(descs: readonly BodyDesc[]): BodyId[] {
    const J = this.J
    if (descs.length === 0) return []
    // a Jolt array is the heap buffer the batch add reads (this build exports no malloc); a BodyID is one uint32
    const ids = new J.ArrayUint()
    ids.resize(descs.length)
    const base = J.getPointer(ids.data()) >> 2
    const out: BodyId[] = []
    try {
      for (let i = 0; i < descs.length; i++) {
        // [DEBUG-b7e1] DBG_CAP=dyn: the cap only on moving bodies; DBG_CAP=none: never
        const keep = this.roundingError
        if (process.env.DBG_CAP === 'none' || (process.env.DBG_CAP === 'dyn' && descs[i].motion === 'static')) this.roundingError = Infinity
        const shape = this.makeShape(descs[i].shape, descs[i].centreAtOrigin === true && descs[i].motion === 'dynamic' && descs[i].mass !== undefined)
        this.roundingError = keep
        const s = this.settingsFor(descs[i], shape)
        let body: JoltNS.Body
        try {
          body = this.bi.CreateBody(s)
          this.requireBody(body)
          this.unscaleInertia(descs[i], body)
        } finally {
          J.destroy(s)
          shape.Release()
        }
        out.push(this.register(descs[i], body))
        J.HEAPU32[base + i] = body.GetID().GetIndexAndSequenceNumber()
      }
    } catch (error) {
      // the bodies made so far are not in the world yet (no `RemoveBody`): they are destroyed, and the id array with them
      for (const id of out) this.discardUnadded(id)
      J.destroy(ids)
      throw error
    }
    const ref = J.wrapPointer(J.getPointer(ids.data()), J.BodyIDMemRef)
    const state = this.bi.AddBodiesPrepare(ref, descs.length)
    this.bi.AddBodiesFinalize(ref, descs.length, state, J.EActivation_DontActivate)
    J.destroy(ids)
    for (let i = 0; i < descs.length; i++) if (!descs[i].sleeping && descs[i].motion !== 'static') this.bi.ActivateBody(this.entry(out[i]).id)
    this.makeStandIns(out)
    return out
  }

  /** A body made by `createBodies` that never reached the world: destroyed without `RemoveBody`. */
  private discardUnadded(id: BodyId): void {
    const e = this.bodies.get(id)
    if (!e) return
    this.byPointer.delete(this.J.getPointer(e.body))
    this.bi.DestroyBody(e.id)
    this.J.destroy(e.id)
    this.forget(id)
  }

  removeBody(id: BodyId): void {
    const e = this.bodies.get(id)
    if (!e) return
    if (e.ragdoll !== undefined) throw new Error(`body ${id} belongs to ragdoll ${e.ragdoll}: it leaves with removeRagdoll`)
    if (e.character !== undefined) throw new Error(`body ${id} is the shadow of character ${e.character}: it leaves with removeCharacter`)
    this.byPointer.delete(this.J.getPointer(e.body))
    this.slabs.remove(e)
    this.bi.RemoveBody(e.id)
    this.bi.DestroyBody(e.id)
    this.J.destroy(e.id)
    this.forget(id)
  }

  /** The hulls of a body whose new shape is a compound that reuses them (made on first need); a shape that does not lets the last ones go. */
  private hullsFor(id: BodyId, shape: ShapeDesc): HullSet | undefined {
    if (shape.kind !== 'compound' || !shape.reuseHulls) {
      this.hulls.get(id)?.dispose()
      this.hulls.delete(id)
      return undefined
    }
    let held = this.hulls.get(id)
    if (!held) {
      held = new HullSet()
      this.hulls.set(id, held)
    }
    return held
  }

  /** The shape made, and the hulls it used kept for the body's next one (`hulls` undefined: none kept). */
  private shapeWith(shape: ShapeDesc, centred: boolean, hulls: HullSet | undefined): JoltNS.Shape {
    try {
      return this.makeShape(shape, centred, hulls)
    } finally {
      hulls?.finish()
    }
  }

  /** What the adapter keeps about a body that went (removed, or its ragdoll destroyed). */
  forget(id: number): void {
    this.hulls.get(id)?.dispose()
    this.hulls.delete(id)
    this.dropIgnoredOf(id)
    this.bodies.delete(id)
    this.partners.delete(id)
    this.points.delete(id)
    this.rollers.delete(id)
    this.feet.delete(id)
    this.sweepers.delete(id)
    this.earlySleepers.delete(id)
    this.standIns.get(id)?.dispose()
    this.standIns.delete(id)
  }

  /**
   * A new shape on the same body (what touches it keeps its cached contacts to warm start from). A dynamic body keeps the kit's mass (`mass`, else the one it
   * was made with), with its inertia from the new shape scaled to that mass (or the moments given), through the same small-inertia guard as `createBody`:
   * left to Jolt, the mass is the new shape's volume times 1000 kg/m^3 and a small piece's inertia becomes a 1 m sphere's.
   */
  setShape(id: BodyId, shape: ShapeDesc, mass?: { readonly mass: number; readonly inertia?: Vec3 }): void {
    const e = this.entry(id)
    const made = this.shapeWith(shape, e.centred, this.hullsFor(id, shape))
    e.mutable = undefined
    e.handles = undefined
    e.nextHandle = undefined
    const dynamic = e.body.IsDynamic()
    // a kinematic body (held in a hand) keeps the new mass too: it takes it when it is let go (`setMotion`)
    if (mass) e.kitMass = mass
    const kit = dynamic ? e.kitMass : null
    this.bi.SetShape(e.id, made, dynamic && !kit, this.J.EActivation_Activate)
    if (kit) this.putMass(e, made, kit)
    made.Release()
    this.standIns.get(id)?.refit(boundsBoxOf(e.body))
  }

  updateHeights(id: BodyId, region: HeightRegion, heights: ArrayLike<number>): boolean {
    return updateHeights(this, id, region, heights)
  }

  /** The kit's mass and moments on a body, with its new shape: made `INERTIA_SCALE` times too large for Jolt, then the true values put back (`unscaleInertia`). */
  private putMass(e: BodyEntry, shape: JoltNS.Shape, kit: { readonly mass: number; readonly inertia?: Vec3 }): void {
    const J = this.J
    const mp = e.body.GetMotionProperties()
    const props = new J.MassProperties()
    if (kit.inertia) {
      props.mMass = kit.mass * INERTIA_SCALE
      this.v2.Set(kit.inertia[0] * INERTIA_SCALE, kit.inertia[1] * INERTIA_SCALE, kit.inertia[2] * INERTIA_SCALE)
      props.mInertia = J.Mat44.prototype.sScaleVec3(this.v2)
    } else {
      const own = shape.GetMassProperties()
      props.mMass = own.mMass
      props.mInertia = own.mInertia
      props.ScaleToMass(kit.mass * INERTIA_SCALE)
    }
    mp.SetMassProperties(J.EAllowedDOFs_All, props)
    J.destroy(props)
    const d = mp.GetInverseInertiaDiagonal()
    this.v2.Set(d.GetX() * INERTIA_SCALE, d.GetY() * INERTIA_SCALE, d.GetZ() * INERTIA_SCALE)
    mp.SetInverseInertia(this.v2, mp.GetInertiaRotation())
    mp.SetInverseMass(1 / kit.mass)
    e.invMass = 1 / kit.mass
  }

  massOf(id: BodyId): number {
    return 1 / this.entry(id).body.GetMotionProperties().GetInverseMass()
  }

  /** A dynamic body's mass and its moments about its own axes (kg m^2), as Jolt holds them: for checks. */
  massProperties(id: BodyId): { mass: number; inertia: Vec3 } {
    const mp = this.entry(id).body.GetMotionProperties()
    const m = mp.GetLocalSpaceInverseInertia()
    return { mass: 1 / mp.GetInverseMass(), inertia: [1 / m.GetAxisX().GetX(), 1 / m.GetAxisY().GetY(), 1 / m.GetAxisZ().GetZ()] }
  }

  has(id: BodyId): boolean {
    return this.bodies.has(id)
  }

  entry(id: BodyId): BodyEntry {
    const e = this.bodies.get(id)
    if (!e) throw new Error(`game-physics-jolt: no body ${id}`)
    return e
  }

  /** Position and rotation in seven floats: two crossings into the wasm (GetPosition, GetRotation), the rest read from the heap. */
  readPose(id: BodyId, out: Float32Array | Float64Array, offset: number): void {
    const b = this.entry(id).body
    const heap = this.J.HEAPF32
    let at = vec3At(this.J, b.GetPosition())
    out[offset] = heap[at] as number
    out[offset + 1] = heap[at + 1] as number
    out[offset + 2] = heap[at + 2] as number
    at = vec3At(this.J, b.GetRotation())
    out[offset + 3] = heap[at] as number
    out[offset + 4] = heap[at + 1] as number
    out[offset + 5] = heap[at + 2] as number
    out[offset + 6] = heap[at + 3] as number
  }

  /** Linear and angular velocity in six floats: two crossings into the wasm, the rest read from the heap. */
  readVelocity(id: BodyId, out: Float32Array | Float64Array, offset: number): void {
    const b = this.entry(id).body
    const heap = this.J.HEAPF32
    let at = vec3At(this.J, b.GetLinearVelocity())
    out[offset] = heap[at] as number
    out[offset + 1] = heap[at + 1] as number
    out[offset + 2] = heap[at + 2] as number
    at = vec3At(this.J, b.GetAngularVelocity())
    out[offset + 3] = heap[at] as number
    out[offset + 4] = heap[at + 1] as number
    out[offset + 5] = heap[at + 2] as number
  }

  /** The ids of the awake rigid bodies, in one crossing, into `out` (its length is set to the count; reused, nothing allocated once it has grown). */
  readActiveBodies(out: BodyId[]): number {
    const ids = this.activeIds
    this.system.GetActiveBodies(this.J.EBodyType_RigidBody, ids)
    const n = ids.size()
    out.length = n
    for (let i = 0; i < n; i++) out[i] = ids.at(i).GetIndexAndSequenceNumber() as BodyId
    return n
  }

  setPose(id: BodyId, position: Vec3, rotation: Quat, wake: boolean): void {
    this.r1.Set(position[0], position[1], position[2])
    this.q1.Set(rotation[0], rotation[1], rotation[2], rotation[3])
    this.bi.SetPositionAndRotation(this.entry(id).id, this.r1, this.q1, wake ? this.J.EActivation_Activate : this.J.EActivation_DontActivate)
  }

  setVelocity(id: BodyId, linear: Vec3, angular: Vec3): void {
    this.v1.Set(linear[0], linear[1], linear[2])
    this.v2.Set(angular[0], angular[1], angular[2])
    this.bi.SetLinearAndAngularVelocity(this.entry(id).id, this.v1, this.v2)
  }

  moveKinematic(id: BodyId, position: Vec3, rotation: Quat, dt: number): void {
    this.r1.Set(position[0], position[1], position[2])
    this.q1.Set(rotation[0], rotation[1], rotation[2], rotation[3])
    this.bi.MoveKinematic(this.entry(id).id, this.r1, this.q1, dt)
  }

  addImpulse(id: BodyId, impulse: Vec3, point?: Vec3): void {
    const e = this.entry(id)
    this.v1.Set(impulse[0], impulse[1], impulse[2])
    if (point) {
      this.r1.Set(point[0], point[1], point[2])
      this.bi.AddImpulse(e.id, this.v1, this.r1)
    } else this.bi.AddImpulse(e.id, this.v1)
  }

  applyBuoyancy(id: BodyId, fluid: FluidDesc): boolean {
    return applyBuoyancy(this, id, fluid)
  }

  isSleeping(id: BodyId): boolean {
    return !this.entry(id).body.IsActive()
  }

  wake(id: BodyId): void {
    this.bi.ActivateBody(this.entry(id).id)
  }

  keepAwake(id: BodyId): void {
    this.bi.ResetSleepTimer(this.entry(id).id)
  }

  sleep(id: BodyId): void {
    this.bi.DeactivateBody(this.entry(id).id)
  }

  wakeInBox(min: Vec3, max: Vec3): void {
    const J = this.J
    const a = new J.Vec3(min[0], min[1], min[2])
    const b = new J.Vec3(max[0], max[1], max[2])
    const box = new J.AABox(a, b)
    this.bi.ActivateBodiesInAABox(box, this.bpFilter, this.objFilter)
    J.destroy(box)
    J.destroy(a)
    J.destroy(b)
  }

  setMaterial(id: BodyId, material: Material): void {
    const e = this.entry(id)
    e.material = material
    // the next step's `updateFriction` refines it against what the body touches
    e.friction = e.sliding ? material.frictionDynamic : material.frictionStatic
    this.bi.SetFriction(e.id, e.friction)
    this.bi.SetRestitution(e.id, material.restitution)
  }

  setRolling(id: BodyId, rolling: Rolling | undefined): void {
    this.entry(id)
    if (rolling) this.rollers.set(id, rolling)
    else this.rollers.delete(id)
  }

  setMotion(id: BodyId, motion: 'kinematic' | 'dynamic'): void {
    const e = this.entry(id)
    this.bi.SetMotionType(e.id, motion === 'kinematic' ? this.J.EMotionType_Kinematic : this.J.EMotionType_Dynamic, this.J.EActivation_Activate)
    if (motion === 'dynamic' && e.kitMass) this.putMass(e, e.body.GetShape(), e.kitMass)
  }

  setContinuous(id: BodyId, continuous: boolean): void {
    const e = this.entry(id)
    if (continuous) this.sweepers.set(e.key, true)
    else this.sweepers.delete(e.key)
    this.bi.SetMotionQuality(e.id, continuous ? this.J.EMotionQuality_LinearCast : this.J.EMotionQuality_Discrete)
  }

  contactPoints(id: BodyId, out: Float32Array): number {
    let p = this.points.get(id)
    if (!p) {
      // asked about from now on: recorded from the next step
      p = { xyz: new Float32Array(POINTS_PER_BODY * 3), n: 0, step: -1 }
      this.points.set(id, p)
      return 0
    }
    if (p.step !== this.stepCount) return 0
    const n = Math.min(p.n, out.length / 3)
    out.set(p.xyz.subarray(0, n * 3))
    return n
  }

  touching(id: BodyId): boolean {
    return this.partners.has(id)
  }

  touch(key: number, other: number, by: number): void {
    touch(this, key, other, by)
  }

  pairKey(a: number, b: number): number {
    // body keys are index + sequence in 32 bits; the low 16 bits of each are enough within one world of under 65536 bodies
    const x = a & 0xffff
    const y = b & 0xffff
    return x < y ? x * 65536 + y : y * 65536 + x
  }

  ignorePair(a: BodyId, b: BodyId, ignore: boolean): void {
    const key = this.pairKey(a, b)
    if (ignore === this.ignored.has(key)) return
    if (ignore) this.addIgnoredKey(key)
    else this.deleteIgnoredKey(key)
    // the body pair cache would keep the pair's contact: it is looked at again
    this.bi.InvalidateContactCache(this.entry(a).id)
  }

  ignoredWith(id: BodyId): readonly BodyId[] {
    const low = id & 0xffff
    return [...(this.ignoredBy.get(low) ?? [])].map((key) => (Math.floor(key / 65536) === low ? key % 65536 : Math.floor(key / 65536)) as BodyId)
  }

  /** Puts an ignored pair key in the set and in the per-body index (also what a saved state restores). */
  addIgnoredKey(key: number): void {
    this.ignored.add(key)
    for (const half of [Math.floor(key / 65536), key % 65536]) {
      let set = this.ignoredBy.get(half)
      if (!set) this.ignoredBy.set(half, (set = new Set()))
      set.add(key)
    }
  }

  private deleteIgnoredKey(key: number): void {
    this.ignored.delete(key)
    for (const half of [Math.floor(key / 65536), key % 65536]) this.ignoredBy.get(half)?.delete(key)
  }

  clearIgnored(): void {
    this.ignored.clear()
    this.ignoredBy.clear()
  }

  /** The pairs a gone body was in: its index is reused, and the next body made must not inherit a "do not collide" rule. */
  private dropIgnoredOf(key: number): void {
    const set = this.ignoredBy.get(key & 0xffff)
    if (!set) return
    for (const pair of [...set]) this.deleteIgnoredKey(pair)
  }

  readonly bodyCapacity: number

  get bodyCount(): number {
    return this.bodies.size
  }

  get activeCount(): number {
    return this.system.GetNumActiveBodies(this.J.EBodyType_RigidBody)
  }

  // Joints, ragdolls, vehicles, characters (`joints.ts`, `vehicles.ts`, `character.ts`) ---------------------------------------------------

  createGroup(subCount: number, disabledPairs: ReadonlyArray<readonly [number, number]>): number {
    return createGroup(this, subCount, disabledPairs)
  }

  releaseGroup(id: number): void {
    releaseGroup(this, id)
  }

  createJoint(desc: JointDesc): JointId {
    return createJoint(this, desc)
  }

  createRagdoll(desc: RagdollDesc): { readonly id: RagdollId; readonly bodies: readonly BodyId[]; readonly joints: readonly JointId[] } {
    return createRagdoll(this, desc)
  }

  removeRagdoll(id: RagdollId): void {
    removeRagdoll(this, id)
  }

  removeJoint(id: JointId): void {
    removeJoint(this, id)
  }

  jointExists(id: JointId): boolean {
    return this.joints.has(id)
  }

  jointAngles(id: JointId): { swing: number; twist: number; hinge: number } {
    return jointAngles(this, id)
  }

  setStandIns(hull: BodyId, boxes: readonly StandInBox[]): void {
    this.standIns.get(hull)?.setBoxes(boxes)
  }

  standInOf(hull: BodyId): BodyId | undefined {
    return this.standIns.get(hull)?.id()
  }

  createVehicle(desc: VehicleDesc): VehicleId {
    return createVehicle(this, desc)
  }

  driveVehicle(id: VehicleId, input: VehicleInput): void {
    driveVehicle(this, id, input)
  }

  vehicleBody(id: VehicleId): BodyId {
    return vehicleBody(this, id)
  }

  removeVehicle(id: VehicleId): void {
    removeVehicle(this, id)
  }

  wheelContacts(id: VehicleId): number {
    return wheelContacts(this, id)
  }

  rebuildVehicle(id: VehicleId, desc: VehicleDesc): void {
    rebuildVehicle(this, id, desc)
  }

  vehicleWheels(id: VehicleId, out: Float64Array): number {
    return vehicleWheels(this, id, out)
  }

  createSharedShape(shape: ShapeDesc): SharedShapeId {
    return createSharedShape(this, shape)
  }

  releaseSharedShape(id: SharedShapeId): void {
    releaseSharedShape(this, id)
  }

  setChildShape(id: BodyId, child: number, shape: ShapeDesc | null, pose?: { readonly position: Vec3; readonly rotation?: Quat }): void {
    setChildShape(this, id, child, shape, pose)
    this.standIns.get(id)?.refit(boundsBoxOf(this.entry(id).body))
  }

  addChildShape(id: BodyId, shape: ShapeDesc, pose: { readonly position: Vec3; readonly rotation?: Quat }, tag?: number): number {
    const handle = addChildShape(this, id, shape, pose, tag ?? -1)
    this.standIns.get(id)?.refit(boundsBoxOf(this.entry(id).body))
    return handle
  }

  setMassProperties(id: BodyId, properties: MassProperties): void {
    const e = this.entry(id)
    if (!e.body.IsDynamic()) throw new Error(`game-physics-jolt: body ${id} is not dynamic: it has no mass to set`)
    if (properties.centreOfMass) moveCentreOfMass(this, e, properties.centreOfMass)
    e.kitMass = properties.inertia ? { mass: properties.mass, inertia: properties.inertia } : { mass: properties.mass }
    this.putMass(e, e.body.GetShape(), e.kitMass)
    this.standIns.get(id)?.refit(boundsBoxOf(e.body))
  }

  setMotionQuality(id: BodyId, quality: 'discrete' | 'linearCast'): void {
    this.setContinuous(id, quality === 'linearCast')
  }

  watchContacts(id: BodyId, on: boolean): void {
    this.entry(id)
    watchContacts(this, id, on)
  }

  readContacts(id: BodyId, out: Float32Array): number {
    return readContacts(this, id, out)
  }

  createCharacter(desc: CharacterDesc): CharacterId {
    return createCharacter(this, desc)
  }

  moveCharacter(id: CharacterId, velocityX: number, velocityZ: number, dt: number): void {
    this.characters.get(id)?.move(velocityX, velocityZ, dt)
  }

  pushCharacter(id: CharacterId, impulse: Vec3): void {
    this.characters.get(id)?.push(impulse[0], impulse[1], impulse[2])
  }

  readCharacter(id: CharacterId, out: Float32Array | Float64Array, offset: number): void {
    this.characters.get(id)?.read(out, offset)
  }

  teleportCharacter(id: CharacterId, position: Vec3): void {
    this.characters.get(id)?.teleport(position[0], position[1], position[2])
  }

  characterSupported(id: CharacterId): boolean {
    return this.characters.get(id)?.supported() ?? false
  }

  setCharacterShape(id: CharacterId, shape: CharacterShape): boolean {
    return this.characters.get(id)?.setShape(shape.radius, shape.halfHeight) ?? false
  }

  characterBody(id: CharacterId): BodyId | undefined {
    return this.characters.get(id)?.shadow
  }

  readCharacterGround(id: CharacterId, out: Float32Array | Float64Array): boolean {
    return this.characters.get(id)?.ground(out) ?? false
  }

  removeCharacter(id: CharacterId): void {
    this.characters.get(id)?.dispose()
  }

  // Queries (`queries.ts`) ----------------------------------------------------------------------------------------------------------------

  rayAll(from: Vec3, direction: Vec3, length: number, out: RayHit[], filter?: QueryFilter): number {
    return rayAll(this, { from, direction, length }, out, filter)
  }

  rayFirst(from: Vec3, direction: Vec3, length: number, filter?: QueryFilter): RayHit | null {
    return rayFirst(this, { from, direction, length }, filter)
  }

  overlapSphere(center: Vec3, radius: number, out: BodyId[], filter?: QueryFilter): number {
    return overlapSphere(this, { center, radius }, out, filter)
  }

  overlapShape(shape: ShapeDesc, position: Vec3, rotation: Quat, out: BodyId[], filter?: QueryFilter): number {
    return overlapShape(this, { shape, position, rotation }, out, filter)
  }

  contactBodies(id: BodyId, out: BodyId[]): number {
    return contactBodies(this, id, out)
  }

  readAwakeBounds(out: Float64Array, skip?: ReadonlySet<BodyId>): number {
    return readAwakeBounds(this, out, skip)
  }

  penetration(id: BodyId, out: Float64Array, among?: ReadonlySet<BodyId>): number {
    return penetration(this, id, out, among)
  }

  sphereCastAll(from: Vec3, direction: Vec3, length: number, radius: number, out: RayHit[], filter?: QueryFilter): number {
    return sphereCastAll(this, { from, direction, length, radius }, out, filter)
  }

  boundsCastAll(from: Vec3, direction: Vec3, length: number, radius: number, out: BodyId[], filter?: QueryFilter): number {
    return boundsCastAll(this, { from, direction, length, radius }, out, filter)
  }

  // Step --------------------------------------------------------------------------------------------------------------------------------

  /** Runs every whole fixed step in `dt` (the rest waits for the next call). Contacts and sensor events are those of these steps. */
  step(dt: number): void {
    this.clearEvents()
    this.accumulator += dt
    while (this.accumulator >= this.fixedStep - 1e-9) {
      this.accumulator -= this.fixedStep
      this.stepFixed(this.fixedStep)
    }
  }

  /**
   * Jolt's push out of an overlap, set for steps of h / n (`n` 1 puts it back): each of its steps moves overlapping bodies apart by `mBaumgarte` times the overlap,
   * the overlap taken at most `maxPushOut`. Left as it is, a step cut in n pushed everything in the world out n times as fast (debris made inside a cabinet thrown
   * 0.4 m up, a branch cut off a tree thrown off it to break on the ground); a share of it in each, the push out is the same per second, cut or not.
   */
  private perStep(n: number): void {
    const ps = this.system.GetPhysicsSettings()
    ps.mBaumgarte = this.baumgarte / n
    this.system.SetPhysicsSettings(ps)
  }

  /** One step of `h` with no accumulator and no clearing: the loop's (`createPhysicsLoop`) calls this once per fixed step and `clearEvents` once per frame. */
  stepFixed(h: number): void {
    // the rolling resistance is a couple on the turning about the foot (`roll`): given before the step, from the contacts of the last one, so the step's contact carries
    // it to the foot; given after it, the speed read at the end of the step had not caught up with the spin taken yet
    if (this.rollers.size > 0) roll(this, h)
    this.stepCount++
    for (const standIn of this.standIns.values()) standIn.step(h)
    // which bodies are swept is settled once, for the fixed step: by step h, as without the cut (a cut step would let a body move n times faster along with
    // what carries it before it is swept again); Jolt then sweeps a swept body in each step it moves its cast share in
    if (this.sweepers.size > 0) settleSweeps(this, h)
    // cut while a body turns into a moving body it touches (`turnSteps`), as steps of their own: Jolt's collision steps (`Step(h, n)`) check whether a body may
    // sleep on the last one only and by its time, h / n, so a body at rest anywhere slept n times later
    const n = turnSteps(this, h, this.shortestTurnStep)
    if (n > 1) this.perStep(n)
    for (let i = 0; i < n; i++) this.iface.Step(h / n, 1)
    if (n > 1) this.perStep(1)
    // by fixed step, not by call (the result does not depend on how the caller cuts its time), on the solver's speeds
    updateFriction(this)
    if (this.earlySleepers.size > 0) sleepEarly(this, h)
    breakJoints(this, h)
    if (this.vehicles.size > 0) settleVehicles(this, h)
  }

  clearEvents(): void {
    this.contacts.count = 0
    this.contacts.dropped = 0
    this.sensorEvents.length = 0
    this.brokenJoints.length = 0
    if (!this.trackPairs) return
    this.pairLog.length = 0
    for (const [key, others] of this.partners) for (const other of others.keys()) if (key < other) this.pairLog.push(key, other)
  }

  saveState(): Uint8Array {
    return saveState(this)
  }

  restoreState(data: Uint8Array): boolean {
    if (!restoreState(this, data)) return false
    for (const standIn of this.standIns.values()) standIn.reset()
    return true
  }

  /** The whole wasm heap (bytes): fixed in this build, shared by every world. */
  memoryTotal(): number {
    return this.iface.sGetTotalMemory()
  }

  memoryInUse(): number {
    return this.iface.sGetTotalMemory() - this.iface.sGetFreeMemory()
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    const J = this.J
    for (const id of [...this.vehicles.keys()]) this.removeVehicle(id as VehicleId)
    for (const character of [...this.characters.values()]) character.dispose()
    for (const id of [...this.ragdolls.keys()]) this.removeRagdoll(id as RagdollId)
    for (const id of [...this.joints.keys()]) this.removeJoint(id as JointId)
    for (const id of [...this.bodies.keys()]) this.removeBody(id as BodyId)
    for (const s of this.sphereShapes.values()) s.Release()
    for (const s of this.queryShapes.values()) s.Release()
    for (const s of this.characterShapes.values()) s.Release()
    releaseRagdollCache(this)
    for (const s of this.sharedShapes.values()) s.Release()
    for (const g of this.groups) g?.Release()
    for (const f of this.layerFilters.values()) J.destroy(f)
    if (this.among.filter) {
      J.destroy(this.among.filter)
      this.among.filter = null
    }
    for (const o of [this.v1, this.v2, this.r1, this.q1, this.ray, this.raySettings, this.rayCollector, this.rayClosest, this.bpFilter, this.objFilter, this.bodyFilter, this.shapeFilter, this.collideSettings, this.collideCollector, this.castSettings, this.castCollector, this.queryAt, this.subShape, this.activeIds]) J.destroy(o)
    if (this.ignoreFilter) J.destroy(this.ignoreFilter)
    if (this.boundsCast) {
      J.destroy(this.boundsCast.collector)
      J.destroy(this.boundsCast.cast)
      this.boundsCast = null
    }
    J.destroy(this.iface)
    if (this.listener) J.destroy(this.listener)
    this.onDispose?.()
    J.destroy(this.asserts)
  }
}
