/** The public face of `createVehicleDestructible` (`impl.ts`): its options, what it reports and what it answers. */
import type { Object3D } from '../three-types'
import type { AnimationClipSpec, DestructibleImpl, Vec3, WorkerCoordinator } from '@adatechnology/game-contracts'
import type { IgnitionRules } from '@adatechnology/game-contracts'
import type { ArmourLevel, ArmourLevelId } from './armour'
import type { CreaseQueue } from './crease-queue'
import type { ConsequenceQueue } from './consequence-queue'
import type { VehicleModel } from './model'
import type { VehicleContext } from '../api'
import type { DoorSkinCacheStats, DoorTearStats, PartSink } from './visual'
import type { SurfaceReadCounts } from '../surface-snapshot'

export interface VehicleDestructibleOptions {
  /** Object id the host gives (`DestructibleImpl.id`). Default: the vehicle key. */
  id?: string
  /** Display name. Default: the vehicle name. */
  name?: string
  /** Object whose space `describe()` answers in (the wrapper the host placed the vehicle in). Default: `c.root`. */
  frame?: unknown
  /** Tow hitch: the option wins over the spec flag, the spec flag over the seeded choice. */
  hitch?: boolean
  /** Do not create or move any mesh (logic only, for servers and tests that need no scene). */
  headless?: boolean
  /**
   * Draw a puddle of its own under each leak (default true). A host whose fluid world lays what leaks (the `leak` event carries the part, the fluid, the hole
   * and the rate) passes false, so the liquid shows once, as much as came out, instead of a drawing of a fixed size on top of it.
   */
  puddles?: boolean
  /** Extra seed for the choices that are random in the real world (which way a broken steering pulls). */
  seed?: number
  /** How full the fuel tank starts, 0 to 1 (default 1). A nearly empty tank leaks little and lights easily (see `ignition`). */
  fuel?: number
  /**
   * What lights the fuel that leaks from a pierced tank: a plain bullet only leaks; a spark of a hard round on steel, an incendiary or tracer
   * round, a fire within `fireNear.radius` (a burning part or a burning fuel stain) or a blast lights it, and then the usual fire and explosion
   * follow. The chance of the round is in `Hit.ignition`; this is the target side (how full the tank is, what the wall is, the fire near).
   * Defaults and meaning of every number: `IgnitionRules` of `@adatechnology/game-contracts`.
   */
  ignition?: Partial<IgnitionRules>
  /** Armour level of this vehicle (`IIIA` civilian, `III` against rifles), or null for none. Default: its spec. */
  armour?: ArmourLevelId | null
  /** Replaces or extends the armour table. */
  armourLevels?: Partial<Record<ArmourLevelId, ArmourLevel>>
  /**
   * One queue that smooths the normals of cut panels for every vehicle that shares it (`createCreaseQueue()`), run by a frame budget. Without it, or while
   * nobody registered the queue with a budget, each vehicle smooths in its own `update` (2.5 ms a frame), as always.
   */
  creaseQueue?: CreaseQueue
  /** The game's coordinator (CLAUDE.md §14): with workers, each door's skin is cut ahead of time (`vehicles.door-skin`), not in the frame it swings or tears. */
  workers?: WorkerCoordinator | (() => WorkerCoordinator | undefined)
  /**
   * Frames between a blast and the first torn door or lid hanging its skin and leaving (default `DOOR_TEAR_FRAMES`, 13: the job kind's 12 frames and one): their skin is cut after the blast's dent, by a
   * worker when there is one and by the same kernel on the main thread when not (CLAUDE.md §14), and delivered in that fixed frame, one leaf a frame after the other in
   * the order of their ids. 0: the cut is done on the main thread by the step that hangs the skin, as it was before the workers did it.
   */
  tearFrames?: number
  /**
   * The named opt-out of the deferral of tears: a part torn off by a bullet, a blow, a crash or the fire is hung out, cut and thrown in the frame of the call that tore it, as
   * every tear did before 2026-12-11. By default every tear goes through the car's consequence queue (`consequences()`), whoever causes it. Nothing in the kit uses this:
   * it is for a host that must see the part gone in the same frame (an editor) and for the guard of the fleet (`tear-deferral`), which turns it on to prove it can fail.
   */
  tearsAtOnce?: boolean
  /** A test seam: told each time this thread does the work of hanging a door's or lid's skin (`takeSkin` and its cuts), so a test can see which frame did it. */
  skinProbe?: (work: SkinWork) => void
  /**
   * `surfaceRay` tests every triangle through `Raycaster.intersectObjects` of three.js instead of the triangle index. The hits are the same
   * (tests/surface-ray-exact of the fleet compares the two); this is the reference path for those tests, slower by far on a heavy model.
   */
  bruteForceRays?: boolean
  /** When given, `surfaceRay` adds up here what each ray read (tree walks, meshes, boxes and triangles): the fleet's guard on the cost of the smoke of a fire. */
  surfaceCounts?: SurfaceReadCounts
}

/** What the vehicle can do now, from the state of its hidden mechanics. */
export interface VehicleStatus {
  /** Battery, alternator, engine and fuel are in order. */
  canStart: boolean
  /** Headlights and taillights are powered (battery and alternator in order). */
  lightsOn: boolean
  /** Engine runs and the gearbox transmits. */
  canDrive: boolean
  /** 1 is normal; worn or missing brakes make the stopping distance this many times longer. */
  brakeFactor: number
  /** -1..1: the sideways pull of a damaged steering or flat tyres (negative is left). */
  steerPull: number
  flatTyres: string[]
  detached: string[]
  leaking: string[]
  burning: string[]
  exploded: boolean
  fuelLiters: number
}

/** The work of hanging a leaf's skin that costs a frame (`VehicleDestructibleOptions.skinProbe`). */
export type SkinWork = 'takeSkin' | 'cutDoor' | 'cutLid' | 'doorTail'

export interface VehicleDestructible extends DestructibleImpl {
  readonly vehicle: VehicleContext
  readonly model: VehicleModel
  /** Display name of a part (from the kit locale). */
  partName(partId: string): string
  /** The meshes and groups that draw the part now (none when it has no mesh of its own, came off or is not drawn: the body shell is the vehicle's merged meshes). */
  objectsOf(partId: string): Object3D[]
  status(): VehicleStatus
  /** Open and close clips for the doors, the hood and the trunk lid the vehicle has. */
  animations(): AnimationClipSpec[]
  /** World position of a part's centre. */
  partWorldCenter(partId: string): Vec3
  /** Rolls the vehicle over (the roof, the glass and the fluids are hurt when it lands). */
  rollover(side?: number): void
  /** Part ids that are no longer attached to the main body. */
  detachedParts(): string[]
  /** The doors' skins cut ahead of time (`VehicleDestructibleOptions.workers`): doors that took one, doors cut in the frame and why, bytes held. Null without workers or headless. */
  doorSkinCache(): DoorSkinCacheStats | null
  /** The cuts of the doors and lids a blast tears off (`tearFrames`): jobs made, cuts hung and by whom, cuts dropped as stale, leaves waiting. Null headless. */
  doorTears(): DoorTearStats | null
  /**
   * The blasts whose torn doors were decided before their dent (`doorsTornBy`), the doors they tore off, and the doors decided wrong (torn but not
   * decided, or decided but not torn): 0 when the forecast plays the blast as it goes.
   */
  tearForecast(): { readonly blasts: number; readonly doors: number; readonly wrong: number }
  /** The steps a blast left to show after its own frame (a door's skin, edges and throw), run one fixed step at a time by `update`. */
  consequences(): ConsequenceQueue
  /** What the damage leaves for driving: each tyre's health where it stands, the brakes, the engine and the shocks (0 gone .. 1 whole). */
  driveReport(): DriveReport
  /**
   * The engine ran for `seconds` at `load` (0 idle .. 1 full throttle): without coolant it heats up, steams and seizes in a few minutes;
   * without oil it wears and seizes. Call it while the vehicle is driven. Answers the engine temperature, °C.
   */
  runEngine(seconds: number, load: number): number
  /**
   * The vehicle rolled `meters` at `speed` m/s: a flat tyre wears through and tears off (a run-flat insert on an armoured vehicle carries it far
   * at up to 80 km/h), then the bare rim grinds on the road throwing sparks. Answers how many rims are on the road.
   */
  rollFlat(meters: number, speed: number): number
  /** Pushes the drawn body in by `depth` metres around `point` (world), along `direction`: the crumple of a crash. Drawing only. */
  crumple(point: Vec3, direction: Vec3, depth: number): void
  /** Takes the parts that come off in place of the ballistic fling (a physics engine makes them bodies); `null` gives the fling back. Does nothing on a headless vehicle. */
  setPartSink(sink: PartSink | null): void
}

export type DriveReport = {
  /** `rim`: the tyre is torn off and the bare rim is on the road. */
  readonly tyres: ReadonlyArray<{ readonly x: number; readonly z: number; readonly health: number; readonly rim: boolean }>
  readonly brakes: number
  readonly engine: number
  readonly suspension: number
}
