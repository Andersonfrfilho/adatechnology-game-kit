/**
 * Destruction contract: the types a game module and a destruction world share. A module (vehicle, furniture, plant, house, weapon) describes
 * itself with these and never needs the default destruction world; the world, the renderer and the test room consume them.
 *
 * Units: metres, kilograms, seconds, joules, degrees Celsius.
 */

export type Vec3 = [number, number, number]
/** Quaternion `[x, y, z, w]`. */
export type Quat = [number, number, number, number]

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------------------------------------------------------------------------

/** snake_case material id, e.g. `steel`, `wood_soft`, `glass`, `concrete`. Part of the saved data contract. */
export type MaterialId = string

/** How a part comes apart when it fails. */
export type FractureStyle =
  /** glass, ceramic: sharp flat shards radiating from the impact */
  | 'shatter'
  /** concrete, brick, plaster: many small chunks plus dust */
  | 'crumble'
  /** wood: long splinters along the grain (`grain` axis of the part) */
  | 'splinter'
  /** fabric, leather, foliage, paper: torn into flat scraps */
  | 'tear'
  /** plastic, hard wood boards: a few large pieces */
  | 'snap'
  /** metal: never fractures; it dents, bends, gets holes and melts */
  | 'none'

/** Debris the renderer should emit for an event. */
export type DebrisKind = 'sparks' | 'splinters' | 'dust' | 'shards' | 'fibers' | 'leaves' | 'drips' | 'ash' | 'chips' | 'smoke' | 'steam'

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Objects: parts and joints
// ---------------------------------------------------------------------------------------------------------------------------------------------

export type PartShape =
  | { kind: 'box'; size: Vec3 }
  | { kind: 'cylinder'; radius: number; height: number }
  | { kind: 'sphere'; radius: number }
  /**
   * A thin slab with a convex outline (a right prism): the polygon `outline`, [x, z] points in the part's own x-z plane about its centre, either way round, stood
   * `height` thick along the part's y (from -height/2 to height/2). Turn the part to lay it in any plane: a cut piece of a sheet whose edge is not square to it.
   */
  | { kind: 'prism'; outline: ReadonlyArray<readonly [number, number]>; height: number }

/** Size of the box round a part's shape along its own axes (a cylinder stands along y; a prism's outline lies in x-z, its height along y). */
export const partShapeSize = (shape: PartShape): Vec3 => {
  if (shape.kind === 'box') return [shape.size[0], shape.size[1], shape.size[2]]
  if (shape.kind === 'cylinder') return [shape.radius * 2, shape.height, shape.radius * 2]
  if (shape.kind === 'prism') {
    const xs = shape.outline.map((p) => p[0]), zs = shape.outline.map((p) => p[1])
    return [Math.max(...xs) - Math.min(...xs), shape.height, Math.max(...zs) - Math.min(...zs)]
  }
  return [shape.radius * 2, shape.radius * 2, shape.radius * 2]
}

/** Area (m²) of a prism's outline, whichever way round it goes. */
export const outlineArea = (outline: ReadonlyArray<readonly [number, number]>): number => {
  let twice = 0
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!, b = outline[(i + 1) % outline.length]!
    twice += a[0] * b[1] - b[0] * a[1]
  }
  return Math.abs(twice) / 2
}

/** Whether the points go round a convex polygon of some area (either way), with no three in a line closing it to nothing. */
export const isConvexOutline = (outline: ReadonlyArray<readonly [number, number]>): boolean => {
  if (outline.length < 3 || !outline.every((p) => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))) return false
  let sign = 0, twice = 0
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!, b = outline[(i + 1) % outline.length]!, c = outline[(i + 2) % outline.length]!
    const turn = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
    if (turn !== 0) {
      if (sign !== 0 && Math.sign(turn) !== sign) return false
      sign = Math.sign(turn)
    }
    twice += a[0] * b[1] - b[0] * a[1]
  }
  return Math.abs(twice) > 1e-12
}

export type FluidKind = 'water' | 'fuel' | 'oil' | 'gas' | 'sap' | 'acid' | 'blood' | string

/** Seconds from a trigger to the blast: fixed, or `[min, max]` drawn from the world seed. */
export type ChainDelay = number | readonly [number, number]

/** How an explosive part is set off by what happens around it. See `PartSpec.explodes`. */
export interface ExplosionChain {
  shot?: ChainDelay
  fire?: ChainDelay
  explosion?: ChainDelay
  /** Fraction of the part's hit points a shot must have taken off before it sets the part off (default 0: any hit). */
  shotDamageFraction?: number
}

/** An opening of a wall, a frame or a grille (`PartSpec.apertures`). */
export interface PartAperture {
  /** Width and height of the opening along the part's two plane axes. */
  size: [number, number]
  /** Centre of the opening from the part's centre, along the same axes (default `[0, 0]`). */
  offset?: [number, number]
  /** Bars across the opening, spaced along plane axis `axis` (0 or 1) from its edge, every `spacing` metres, `width` metres thick. */
  bars?: { axis: 0 | 1; spacing: number; width: number }
}

/** Hands a thing needs to be carried: one leaves the other free, two take both. */
export type CarryHands = 1 | 2

export interface PartSpec {
  /** Unique inside the object. */
  id: string
  material: MaterialId
  /** Shape in object-local space, centred on `position`. Cylinders are along local +Y. */
  shape: PartShape
  position: Vec3
  /** Euler angles in radians, order XYZ (default none). */
  rotation?: Vec3
  /** Mass in kg (default density × volume × `fill`). */
  mass?: number
  /** Solid fraction of the shape, 0..1 (default 1). A hollow sheet-metal box is ~0.03, a drawer 0.1. */
  fill?: number
  /** Wall thickness in metres for penetration (default: smallest dimension of the shape × `fill`, at most the smallest dimension). */
  thickness?: number
  /** Hit points override (default mass × material.hpPerKg). */
  hp?: number
  /** Axis of the grain for `splinter` materials, in local space (default the longest axis). */
  grain?: 'x' | 'y' | 'z'
  /**
   * Openings through the part's thinnest axis (the window gaps of a wall, the glass area of a window frame, the bay of a grille): a ray that enters the
   * part inside one goes on, unless it meets one of its `bars`. In the part's two plane axes (x and y for a part thin along z, z and y for one thin along
   * x, x and z for one thin along y), metres, centred on the part's centre plus `offset`. Without them the whole box is solid.
   */
  apertures?: PartAperture[]
  /** Fluid inside the part; punctures make it leak (a `leak` event per hole, the level drops in `update`). */
  contains?: {
    fluid: FluidKind
    liters: number
    pressurized?: boolean
    /**
     * Dynamic viscosity of the fluid, mPa·s (water 1, shampoo about 5000): a thick liquid runs out of a hole slower, the flow turning laminar past about 800
     * (`holeRate`). Default 1.
     */
    viscosity?: number
    /**
     * Object-local direction the fluid leaves through a hole (the `leak` event's `direction`), for a fluid that does not spray back out of the hole
     * but runs down through it: the water on a roof membrane goes `[0, -1, 0]` into the floor below. Default: out of the hole (its normal).
     */
    outflow?: Vec3
  }
  /**
   * Loose dry contents of a hollow part (the flakes of a cereal box, flour, sugar, coffee): a hole through it lets out a puff of them, in `color`
   * (0xRRGGBB). The renderer draws the puff; nothing is lost from the part's mass.
   */
  powder?: { color: number }
  /** The part explodes when destroyed, or when its temperature passes `atC` (gas bottle, fuel tank, aerosol). */
  explodes?: {
    energy: number
    radius: number
    /** Inside this radius (metres) the blast is lethal to a body; from here to `radius` it only hurts, less with distance. Without it a body takes the energy falling off over `radius`. */
    lethalRadius?: number
    /** Kilograms of TNT equivalent of the burst: the blast wave that pushes bodies is read from it (`knockOf`). */
    tnt?: number
    atC?: number
    /**
     * Chain reaction: what sets the part off before it is destroyed and the seconds from that to the blast (a number, or `[min, max]` drawn
     * from the world seed). `shot`: a bullet hit; `fire`: the part gets to `atC` (default 300 °C) or burns; `explosion`: a blast reaches it.
     * Each part goes off once. Without `chain`, it explodes only when destroyed (or at `atC`).
     */
    chain?: ExplosionChain
    /** Id of the effect the host plays for the blast (`explosion_fuel_barrel`); without it the host picks a generic one by `energy` and `radius`. */
    effect?: string
  }
  /** Fixed to the world (a wall-mounted cabinet, a tree trunk in the ground). Groups that keep an anchored part stay in place. */
  anchored?: boolean
  /**
   * The part is taken off its object by hand and carried with this many hands (a book on its shelf: 1). Taking it (`take` of the destruction world)
   * opens at once the joints that hold it, all of which a hand must be able to undo (`resting`); it then comes off as a piece of its own. One hand
   * leaves the other free (the player stays armed); two need both. Without it the part is not taken by hand.
   */
  hands?: CarryHands
  /** Free tags the host can use (`door`, `wheel`, `screen`, `trunk`, `leaf`...). */
  tags?: string[]
  /**
   * The part is hosted by (embedded in, or clamped to) this part of the object, a pipe in a wall or a slab. Where a hole of the host (an `opening`, knocked-out
   * units, or the host itself lost) reaches the part's plane box the part shows (`PartState.exposed`, a `reveal` event) and its joint to the host opens, so what
   * the hole takes away of the host takes its stretch of the part with it. The part keeps what else joins it (the next stretch of a run), so a stretch between
   * two held ones hangs in the hole. A part wholly inside the host's box is sheltered by it: the blast and the shaking of joints leave it be until a hole reaches it.
   */
  hostedIn?: string
  /**
   * Structural role. Structural parts (any role but `none`) carry their own mass plus the load of the parts resting on them down to the anchored
   * parts, over the joints that `bears`. `foundation` implies `anchored`. `none` (and parts without `structure`) never carry load: a window, a door
   * or furniture is not part of the structure. Objects without any structural part behave as before.
   */
  structure?: {
    role: StructureRole
    capacity?: number
    rebar?: TensionRebar
    pile?: PileSpec
    /**
     * Longest free span, in metres, the part holds on the parts it stands on: a shelf on the sides of a bookcase, a plank across two trestles. When
     * a support goes and the ones left give it a longer span (one end hangs: the span of a cantilever is twice its overhang), the part falls with
     * what rests on it. Without it the part stays as long as any support is left.
     */
    maxSpan?: number
  }
  /**
   * Coats over the core, outermost first (plaster, tile, the paper of a drywall board). `thickness` of the part is the core only; each coat adds
   * `material.penetration x thickness` to what a bullet must get through, and a hit spalls the outer coat at the impact (`spall` event) before it
   * reaches the core.
   */
  layers?: readonly SurfaceLayer[]
  /** Steel inside a concrete part: when the part reaches 0 hp the concrete crumbles but the cage stays (`expose`, `PartState.stripped`). */
  reinforcement?: Reinforcement
  /** Masonry made of units (bricks, blocks, panels): fragments of a breach or a fracture are the size of one unit, laid in `bond`. */
  units?: PartUnits
  /**
   * The solids the part is made of, in its own space (the boards of a cabinet, the cushions and frame of a sofa, the courses of a brick barbecue), when it is more
   * than the one box of `shape`: when it breaks, its fragments are cut out of these solids, each from its own, never out of the air between them. Default: the whole `shape`.
   */
  solids?: readonly PartSolid[]
  /**
   * Opts the part into damage stages (`PartState.stage`, `stage` events). Through damage (through holes, blunt and explosive damage) within
   * `radius` metres of a point that adds up to `area` square metres opens the part: stage 2, the part stays with an opening.
   */
  breach?: PartBreach
  /**
   * The part is a tuned mass damper: a mass on springs and dashpots near the top of a building that moves against its sway (`wind`). Its `mass` is the
   * damper's mass and enters the load like any other part. Without `frequency` and `damping` the world tunes it to the building (Den Hartog).
   */
  damper?: TunedMassDamper
}

/** A tuned mass damper (`PartSpec.damper`). */
export interface TunedMassDamper {
  /** Natural frequency of the damper on its springs, in Hz (default: tuned to the first mode of the building by `wind.tuning`). */
  frequency?: number
  /** Damping ratio of the damper (default: the optimum for its mass ratio). */
  damping?: number
}

/**
 * A coat over a part's core. `faces` says on which side(s) of the part's thinnest axis it lies (`'+'` and `'-'` are the local +/- directions), or
 * `'all'` for a coat over every face of the part (the cover of a cushion, the skin of a ball).
 */
export interface SurfaceLayer {
  material: MaterialId
  /** Metres. */
  thickness: number
  faces: 'both' | '+' | '-' | 'all'
}

/** Rebar of a concrete part. Plates get two perpendicular grids at mid thickness, long members (columns, beams) bars along their length. */
export interface Reinforcement {
  material: MaterialId
  /** Metres between bars (0.18). */
  spacing: number
  /** Bar diameter in metres (0.007 to 0.010). */
  diameter: number
  /** Fraction of the part's structural capacity the bare cage keeps (default 0.15). */
  residualCapacity?: number
}

/**
 * Tension steel of a concrete beam, slab, roof or stair for the bending model (`DestructionOptions.structure.flexure`), when it is not taken from the
 * `reinforcement` cage. `ratio` is the steel area over the effective section of the tension face, `As / (b * d)` (NBR 6118: at least 0.15% for
 * C25-C30; beams 0.5-1.5%, slabs 0.2-0.6%). Unlike `reinforcement` it draws no bars and does not stage the part.
 */
export interface TensionRebar {
  /** `As / (b * d)` of the tension face, 0..0.04. */
  ratio: number
  /** Yield strength of the steel in MPa (default `flexure.rebarYieldMPa`, 500 = CA-50). */
  yieldMPa?: number
  /** Concrete cover to the bar in metres (default `flexure.cover`). */
  cover?: number
}

/**
 * Deep foundation under a `foundation` part (its pile cap): `count` concrete piles of `diameter` going `length` metres down from the bottom of the
 * part, laid out in a grid under it. They carry the load by end bearing at the tip and skin friction along the shaft, from the soil layers they go
 * through (`DestructibleSpec.soil`). Without it a foundation part is a shallow footing (pad, strip or raft) that bears on the soil under it.
 */
export interface PileSpec {
  /** Metres below the bottom of the part. */
  length: number
  /** Metres. */
  diameter: number
  /** Piles under the part (default 1). */
  count?: number
  /** `bored` (cast in place, the default) or `driven` (precast): how much of the soil's resistance the pile mobilises. */
  method?: 'bored' | 'driven'
}

/** One layer of soil, from the top down. `soil` is a soil class id (`clay_soft`, `sand_dense`, `rock`...); the last layer goes on forever. */
export interface SoilLayer {
  soil: string
  /** Metres (ignored on the last layer). */
  thickness?: number
}

/** The ground under an object. Settlement, tilt and bearing failure are computed only for objects that have one. */
export interface SoilProfile {
  layers: readonly SoilLayer[]
  /** Object-local height of the ground surface (default: the top of the highest foundation part). */
  surface?: number
  /** Width a footing has at least where a part rests on a foundation tagged `terrain` (default 0.6 m, the NBR 6122 minimum). */
  footingWidth?: number
}

/**
 * Ground taken away from under the world (a crater, a slab that gave way into a void, sand that slid): a disc in world space centred on `x`/`z`
 * where the ground is up to `depth` metres below where it was. Objects whose foundations bear on that disc settle, crack or lose their support.
 */
export interface GroundLoss {
  /** World metres. */
  x: number
  z: number
  /** Metres (horizontal radius of the disc). */
  radius: number
  /** Metres below the untouched surface at the deepest point. */
  depth: number
  /** Cubic metres of ground taken away. */
  removed?: number
  /** What took it away (`crater`, `slab`, `slide`...). */
  source?: string
}

/** Size of one masonry unit in the part's axes (`size[2]` is along the part's thinnest axis, clamped to it) and how rows are laid. */
/** One solid a part is made of (`PartSpec.solids`): a box in the part's own space, along its axes. */
export interface PartSolid {
  center: Vec3
  size: Vec3
}

export interface PartUnits {
  size: Vec3
  bond: 'running' | 'stack'
  mortar: MaterialId
}

export interface PartBreach {
  /** Square metres of through damage inside the breach radius that open the part (default 0.25). */
  area?: number
}

/**
 * Damage stage of a part with `breach`/`layers`/`units`/`reinforcement`: 0 intact, 1 marked (first hole or crack), 2 breached (an opening you can
 * pass through), 3 gone (fractured or collapsed).
 */
export type DamageStage = 0 | 1 | 2 | 3

/**
 * Role of a part in the structure of a building. `partition` is a non-load-bearing wall: it is supported by other parts and carries nothing, so
 * breaking it never drops anything.
 */
export type StructureRole = 'foundation' | 'column' | 'beam' | 'truss' | 'slab' | 'wall' | 'partition' | 'roof' | 'stair' | 'none'

/** How two parts are attached. Decides the default strength and the tool that undoes it. */
export type JointKind = 'screw' | 'bolt' | 'nail' | 'weld' | 'glue' | 'hinge' | 'slide' | 'clip' | 'tie' | 'mortar' | 'fused' | 'stem' | 'rebar' | 'resting'

/** A tool that can undo joints (`hand` means no tool). */
export type ToolKind = 'hand' | 'screwdriver' | 'wrench' | 'pry_bar' | 'saw' | 'cutting_torch' | 'knife' | 'hammer'

export interface JointSpec {
  /** Unique inside the object (default `${a}~${b}`). */
  id?: string
  a: string
  b: string
  kind: JointKind
  /** Joint hit points (default from `JOINT_DEFAULTS[kind].strength`). Impulses and hits next to the joint wear it down. */
  strength?: number
  /** Tools that undo it (default from `JOINT_DEFAULTS[kind].tools`). An empty list means it can only be broken. */
  tools?: ToolKind[]
  /** Seconds of tool work to undo it (default from `JOINT_DEFAULTS[kind].seconds`). */
  seconds?: number
  /**
   * The joint transfers load (default true when both parts have a structure role other than `none`, false otherwise). `'a_on_b'` means part `a`
   * rests on part `b` (load flows from `a` to `b` only), `'b_on_a'` the opposite. With `true` the load is shared with the neighbours closer to an
   * anchored part. A part that loses every support path to an anchored part collapses, even if it is still connected sideways to other parts.
   */
  bears?: boolean | 'a_on_b' | 'b_on_a'
  /**
   * The resting part needs this support (with `bears: 'a_on_b'` or `'b_on_a'`): it stands only while, for each key on its joints, at least one support
   * with that key still carries it. A rafter laid on the wall plate (`foot`) and on the ridge (`head`) comes down when either end loses all of its supports
   * instead of hanging from the other. A needed support bears by contact, so it carries while both parts stand even after the joint lets go (torn nails do
   * not lift a rafter off its plate). Joints without a key are extra supports. Default none: the part stands while any support path is left.
   */
  required?: string
  /**
   * Part `a` hangs from `b` only while `b` stands (is in an anchored group): if `b` is loose the joint lets go, so a wire clipped to a falling pole comes
   * down as a piece of its own instead of riding the pole (default false: a joint always joins its two parts in one group).
   */
  tears?: boolean
}

export interface DestructibleSpec {
  /** Display name (free text; translated by the host). */
  name?: string
  parts: PartSpec[]
  /**
   * Joints. When omitted, `inferJoints` is used: touching parts are joined with the kind that fits their materials
   * (see `JOINT_BY_MATERIALS`).
   */
  joints?: JointSpec[]
  /** Free tags (`furniture`, `vehicle`, `plant`, `structure`, `weapon`, `item`...). */
  tags?: string[]
  /**
   * The object is fixed where it is laid, never a loose body a host hands to its physics: it hangs on a wall (a range hood, a curtain rod), is set into the ground
   * (the legs of a swing) or is rooted (a tree). Its parts still break and come off as pieces. Default false.
   */
  fixed?: boolean
  /**
   * The ground the object stands on: a soil class id (one layer) or a profile. With it the foundations bear on the soil: the object settles, tilts
   * and, when the soil cannot carry it, sinks and tips over (`ObjectState.soil`, `settle` events). Without it the foundations are fixed as before.
   */
  soil?: string | SoilProfile
  /**
   * How this object takes the wind of the world (`DestructionOptions.wind`): where it stands and what shape it has. Each field replaces the world's for
   * this object. `false` keeps the object out of the wind. Without the world's `wind` it does nothing.
   */
  wind?: WindExposure | false
  /**
   * How the load of a part goes down to what it rests on. `nearest` (default): only to its supports closest to the ground. `all`: to every support its
   * joints lay it on (`bears: 'a_on_b'`), at any distance from the ground: a beam on the beam it frames into (NBR 6118 18.3.7), a slab on all four of its
   * edges (a two-way slab).
   */
  loadSharing?: 'nearest' | 'all'
}

/** What belongs to the place and the shape of one building in the wind (`DestructibleSpec.wind`; the world's `wind` has the same fields as defaults). */
export interface WindExposure {
  /** Roughness category of the terrain around it, `I` (sea, flat water) to `V` (city centre with tall buildings): NBR 6123 table 1. */
  terrain?: 'I' | 'II' | 'III' | 'IV' | 'V'
  /** Class by the largest dimension, `A` up to 20 m, `B` to 50 m, `C` above (`auto`: from the building). */
  class?: 'auto' | 'A' | 'B' | 'C'
  /** Topographic factor S1 (1: flat ground; a hill top is above 1). */
  topography?: number
  /** Statistical factor S3 (1: homes and offices; 1.1 for essential buildings). */
  statistical?: number
  /** Drag coefficient Ca of the whole building (1.3: windward 0.8 + leeward 0.5). */
  drag?: number
  /** Structural damping ratio of the first mode (0.016: reinforced concrete). */
  damping?: number
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Damage input
// ---------------------------------------------------------------------------------------------------------------------------------------------

export type DamageType =
  /** bullets and pellets: `energy`, `caliber`; makes holes, dents, cracks, ricochets */
  | 'ballistic'
  /** hammers, falls, thrown objects, vehicle impacts: `energy`, `radius` of contact */
  | 'blunt'
  /**
   * axes, knives, machetes: `energy`; cuts and splinters, opens fabric. A cut only goes through a slice of the part, so its cost follows the
   * cross-section, not the length: on a part longer than 1 m, slash damage is multiplied by its longest dimension in metres (at most 50).
   */
  | 'slash'
  /** blasts: `energy`, `radius`; damage and impulse fall off with distance, joints break, fragments fly */
  | 'explosive'
  /** open flame (lighter, molotov, flamethrower): `temperature`, `radius`, `duration`; ignites */
  | 'fire'
  /** heat without flame (cutting torch, hot plate): `temperature`, `radius`, `duration`; heats and melts */
  | 'heat'

/**
 * What stands between a blast and what it reaches (`blast.shelter`). Each part the line from the centre to the target crosses lets through
 * `exp(-resistance / k)` of the energy, with `resistance = hpPerKg * density * path * damageScale.shelter` (the hit points of the slab it crosses,
 * per square metre). Defaults: `k` 2800, `brokenTransmission` 0.5 (a brick wall of 20 cm lets 19%, a 4 cm wooden door 53%, 6 mm glass 83%).
 */
export interface ShelterOptions {
  /** Hit points per square metre at which a slab lets `1/e` (37%) through (default 2800). */
  k?: number
  /** Share of what a blocker held back that goes through anyway when the blocker is destroyed or breached by this same blast (default 0.5). */
  brokenTransmission?: number
  /** Shortest path through a part that counts as a crossing, in metres (default 0.005). */
  minPath?: number
}

/**
 * Fragments of a part a blast breaks, thrown as low-energy hits on what they reach (`blast.fragmentHits`). Each fragment hits with
 * `energyFactor * m * v^2 / 2` joules. Defaults: `max` 24, `energyFactor` 0.5, `hitType` blunt, `range` 6 m, `flightTime` 0.4 s, `spread` 10 deg, `aim` 40 deg.
 */
export interface FragmentHitOptions {
  /** Most fragment hits in one blast; the most energetic go first (default 24). */
  max?: number
  /** Share of the fragment's kinetic energy that lands as the hit (default 0.5). */
  energyFactor?: number
  /** `blunt` (default), or `ballistic` (the hit carries the fragment's mass in grams and a calibre from its size). */
  hitType?: 'blunt' | 'ballistic'
  /** Longest throw in metres (default 6); the throw is also limited to `speed * flightTime`. */
  range?: number
  /** Seconds of flight that set the throw range with the speed (default 0.4). */
  flightTime?: number
  /** Half angle in degrees of the seeded scatter around the aim (default 10). */
  spread?: number
  /** With `shelter`: fragments of a blocker whose line to a target is within this many degrees of their flight aim at that target (default 40). */
  aim?: number
}

/** Pressure of a blast in an enclosed volume (`blast.confinement`): `1 + gain * closed^power * clamp(radius / meanDistance, 0, 2)`, up to `max`. */
export interface ConfinementOptions {
  /** Seeded rays from the centre (default 26). */
  rays?: number
  /** The rays reach `radius * reach` (default 1.5). */
  reach?: number
  /** Default 1.5. */
  gain?: number
  /** Exponent on the closed share of the rays (default 2). */
  power?: number
  /** Largest multiplier (default 3). */
  max?: number
}

/**
 * Options of a blast, all off by default (the blast then behaves exactly as before): world defaults in `DestructionOptions.blast`, per call in
 * `world.explode(..., options)` and on the explosive `Hit`.
 */
export interface BlastOptions {
  /** Walls and other parts between the centre and the target take their share of the blast. `true` for the defaults. */
  shelter?: boolean | ShelterOptions
  /** Fragments of what the blast breaks fly on to hit what is behind. `true` for the defaults. */
  fragmentHits?: boolean | FragmentHitOptions
  /** A number is the multiplier itself (a room volume the host knows, skips the rays); `true` or options estimate it with rays. */
  confinement?: boolean | number | ConfinementOptions
  /** The charge (its TNT equivalent and its case): the wave is read from the first, the fragments thrown from the second. */
  charge?: BlastCharge
  /** Metres of soil over the charge (a buried mine, a camouflet): the soil takes most of the wave, so only a share of it reaches the structures. Read by `world.explode`. Unset or 0: open air, and a basement or a crater floor is not soil cover. The `explode` event still reports the full charge. */
  soilCover?: number
}

/**
 * The metal case of a charge that breaks into fragments (a grenade body, a pipe). The destruction world throws them: their number and masses follow Mott's distribution of the case
 * mass, their first speed Gurney's formula for the charge and case masses, and they fly as projectiles through the same path as a gun round.
 */
export interface BlastCasing {
  /** Kilograms of the case that breaks up. */
  readonly mass: number
  /** Material id of the case (a fragment's density and its hardness against what it hits are those of steel unless the world has another material by this id). */
  readonly material: string
  /** How many fragments the case breaks into (the Mott scale is `mass / (2 * fragments)`). */
  readonly fragments: number
  /** Kilograms of the explosive in the case (the charge `C` of Gurney's `M / C`). */
  readonly chargeMass: number
  /** Gurney velocity `sqrt(2E)` of the explosive in m/s (Composition B 2700, TNT 2440, C4 2680). */
  readonly gurneyVelocity: number
  /** `sphere` (default: a grenade, `v = sqrt(2E) / sqrt(M/C + 3/5)`) or `cylinder` (a pipe, `M/C + 1/2`). */
  readonly geometry?: 'sphere' | 'cylinder'
  /** Nose factor of its fragments in the modified NDRC formula against concrete (0.72 flat, 0.84 blunt and irregular, the default; 1.0 round; 1.14 very sharp). */
  readonly noseFactor?: number
}

/** The charge behind a blast, when the host knows it: its TNT equivalent for the blast wave, and its case for the fragments. */
export interface BlastCharge {
  /** Kilograms of TNT equivalent. Without it the charge is the blast `energy` by `0.24 kg / 200 kJ` (the arsenal's scale). */
  readonly tnt?: number
  /** Case that throws fragments. Without it the blast is the wave alone. */
  readonly casing?: BlastCasing
  /** Most fragment rays cast in one blast (default 256): a grenade breaks into hundreds of pieces, only the ones that can reach something are cast. */
  readonly maxRays?: number
  /** Objects the fragments pass through (the explosive's own body). */
  readonly ignore?: readonly string[]
  /** Kilograms of fuel the blast burns (the gas of a cylinder that bursts): its fireball (`fuelFireball`) is the heat of the blast instead of the charge's (`chargeFireball`). */
  readonly fuel?: number
}

/** What a blast did to one target (`HitResult.blast`). */
export interface BlastReport {
  /** Share of the blast that reaches the target, 0..1 (the most exposed part of an object; 1 without `shelter`). */
  shelter: number
  /** Share per part that took the blast, when `shelter` is on. */
  parts?: Record<string, number>
  /** Pressure multiplier applied to the blast energy (1 without `confinement`). */
  confinement: number
  /** Fragment hits that landed on this target. */
  fragmentHits: number
}

/**
 * How likely a round is to set flammable vapour or fuel alight when it hits a container of it, as the weapons module resolves them for the round
 * (core, jacket, incendiary or tracer composition, each with a configured chance). 0..1 each, per hit.
 */
export interface HitIgnition {
  /** Sparks from a hard core or jacket striking metal: counts only when the struck part is metal. */
  spark: number
  /** A flame the round carries (incendiary, tracer): counts whatever it hits. */
  flame: number
}

/** The ballistic fields of a `Hit` that come from the round and not from the shot geometry (see `shotExtras`). */
export type BallisticExtras = Pick<Hit, 'piercing' | 'penetration' | 'incendiary' | 'tracer' | 'ignition' | 'mass' | 'ammo'>

export interface Hit {
  type: DamageType
  /** Point of the hit (world space unless `space: 'local'`). For `explosive` it is the centre of the blast. */
  point: Vec3
  /** Direction the hit travels in (ballistic, blunt, slash). */
  direction?: Vec3
  /** Kinetic or blast energy in joules. */
  energy?: number
  /** Bullet diameter in millimetres (hole size). */
  caliber?: number
  /** Radius of effect in metres (blast radius, flame radius, blunt contact radius). */
  radius?: number
  /** `explosive` only: inside this radius (metres) a body takes the blast as lethal; between it and `radius` it is hurt, less with distance. */
  lethalRadius?: number
  /** `explosive` only: kilograms of TNT equivalent of the charge, for the blast wave on the parts (`waveWork`); without it `energy` stands for it at the arsenal's scale. */
  tnt?: number
  /** `explosive` only: `tnt` is the charge the blast was told (`BlastOptions.charge`), not the stand-in of its `energy` at the arsenal's scale. */
  hasCharge?: true
  /** `explosive` only: the fireball of the blast (`chargeFireball`, `fuelFireball`), whose heat is what the blast lights; without it, the fireball of the charge `energy` stands for. */
  fireball?: { readonly radius: number; readonly seconds: number; readonly flux: number }
  /** Source temperature for `fire` and `heat`. */
  temperature?: number
  /** Seconds the heat is applied for (a flamethrower calls `hit` every frame with `duration: dt`). */
  duration?: number
  /** `world` (default) or `local` to the object. */
  space?: 'world' | 'local'
  /** The normal of the surface at `point`, when the ray that found it knows it. */
  normal?: Vec3
  /** Who caused it (passed through to events). */
  source?: string
  /** Projectile mass in grams (ballistic): the penetration of a body needs it, the energy alone does not say how much a bullet pushes. */
  mass?: number
  /** 0..1, how much of the blow is an edge that cuts through (slash 0.85, blunt 0, explosive 1; a bullet carries its own). */
  cut?: number
  /** A blow struck by hand (a fist, a boot, a weapon in the hands), as a host's melee gives it: it leaves its own dent or cut where it lands; a crash or a ram does not (the body crumples by its own rules). */
  handHeld?: true
  /** A hand-held blow: which way the striking face moves across the surface (world, unit): a cut runs along it, a club's crease lies along it. */
  sweep?: Vec3
  /** A hand-held blow: the length of the line the weapon meets the surface along (a bat's barrel), metres; absent: a round face or an edge. */
  contactLength?: number
  /** A part the caller already resolved, by id (a crowd raycast against capsules); the impl then skips its own part search. */
  part?: string
  /**
   * Ballistic: how well the bullet cuts through for its energy, default 1 (a rifle FMJ). Soft lead (a slug, buckshot) deforms and goes through
   * less steel than its joules say, an armour-piercing core more: the energy that counts against the penetration of a hard material (metal, masonry) is `energy * piercing`; wood, glass and soft materials take the energy as it is.
   */
  piercing?: number
  /**
   * Ballistic: how far the projectile goes through, in millimetres, by material class (`steel`, `concrete`, `brick`, `wood`, or a material id). The world
   * takes the entry of the struck material (its `penetrationClass`, else its id, scaled by its `penetrationScale`) and the bullet goes through when it is
   * at least as thick as the part; a material with no entry falls back to the energy rule (`energy` and `piercing`). The engine reads no calibre
   * names: the weapons put the numbers here (`ammo.penetration` of `@adatechnology/game-weapons`, scaled by the energy left at the hit).
   */
  penetration?: Readonly<Record<string, number>>
  /** Ballistic: the kind of the round (`Shot.ammo`: `fmj`, `hp`, `ap`...): what opens in flesh and what goes straight through it. */
  ammo?: string
  /** Ballistic: the round carries an incendiary composition (it can light flammable vapour and fuel whatever it hits). */
  incendiary?: boolean
  /** Ballistic: the round is a tracer (a burning pyrotechnic in the base). */
  tracer?: boolean
  /** Ballistic: chances that the round lights flammable vapour or fuel (see `HitIgnition`). Absent: it never does. */
  ignition?: HitIgnition
  /** Explosive: pressure multiplier the host knows (a room volume); the energy is then `energy * confinement` and the ray estimate is skipped. */
  confinement?: number
  /** Explosive: per-call blast options (see `BlastOptions`). */
  blast?: BlastOptions
  /** Explosive hit on an impl: the share of the blast that reaches it after what stood between; `energy` is already reduced by it. Informational. */
  shelter?: number
  /**
   * Ballistic, a fragment of a case: how many real fragments this ray stands for (absent = 1). The world casts at most `maxRays` rays and lets each kept one stand for
   * the ones left out. The ray is still one piece where it lands: penetration, holes, exits, cracks and every other local effect are per piece and must not be scaled by
   * it. Only accumulated, health-like damage (hit points) may be multiplied by it. Finite and at least 1.
   */
  pieces?: number
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------------------------------------------------------------------------

export type PartStatus =
  | 'intact'
  | 'damaged'
  /** the part lost its support path to the ground and fell with its group (reported by a `collapse` event); it still exists as a piece */
  | 'collapsed'
  /** hp reached 0; the part fractured into fragments (it no longer exists as one piece) */
  | 'broken'
  /** melted into a puddle */
  | 'melted'
  /** burned to ash */
  | 'ashes'

/** A dent in local space of the part's object. */
export interface Dent {
  point: Vec3
  normal: Vec3
  radius: number
  depth: number
}

export interface Hole {
  point: Vec3
  normal: Vec3
  diameter: number
  /** The projectile went through. */
  through: boolean
  /** m: the diameter of the round that made it, when a round did (the hole of a brittle part is wider than the round). */
  caliber?: number
  /** m: how deep the round went into the part there: the path it crossed when it went through, else as far as the world let it in (its penetration). */
  penetration?: number
  /** An opening made on purpose (`DestructionWorld.vent`: a valve, a tap), not damage: `seal` closes it. */
  vent?: boolean
}

export interface Crack {
  point: Vec3
  normal: Vec3
  /** Length of the longest crack line in metres. */
  length: number
  /** Number of radial lines. */
  rays: number
  /**
   * A crack that runs one way through the mortar joints of a masonry wall, as differential settlement opens it: from `point` it climbs along `along`
   * (object-local unit vector in the wall's plane, about 45 degrees) in steps of one unit (`step`: run along the course, rise of one course, metres)
   * for `length` metres, and is `width` metres wide. It goes through the wall: `point` is on the face `normal` points out of, and it shows on the
   * other face too, `through` metres behind. Without it the crack is a star of `rays` lines from `point`.
   */
  stair?: { along: Vec3; step: [number, number]; width: number; through: number }
}

/**
 * How a part settled (`DestructionWorld.groundLoss`): the drop in metres at evenly spaced points from `from` to `to` (object-local; at least two
 * points), linearly in between and held past the ends.
 */
export interface PartSettlement {
  from: Vec3
  to: Vec3
  drop: number[]
  /**
   * How the part's section turned at each of those points (rotation vector, radians, object-local), when it did: a point beside the line goes down by the drop at its
   * place along it and by this turn times its distance from the line, so a board twisted along its length has one edge lower than the other and meets the board
   * beside it. Without it every point of a section goes down the same.
   */
  turn?: Vec3[]
}

export interface PartState {
  id: string
  material: MaterialId
  status: PartStatus
  hp: number
  maxHp: number
  /** Current mass (burning and melting reduce it). */
  mass: number
  temperature: number
  burning: boolean
  /** Burnable mass left, kg. */
  fuel: number
  /** 0..1, how charred the surface is. */
  char: number
  /** 0..1, how much of the part has melted. */
  melt: number
  dents: Dent[]
  holes: Hole[]
  cracks: Crack[]
  /** Fluid left, when the part `contains` one. */
  liters?: number
  /**
   * Structural parts only. Load in kg: own mass plus what rests on the part. `stress` = `load / capacity`; above 1 the part takes damage every
   * `update` (`min(0.6, 0.12 + 0.8 * (stress - 1))` of `maxHp` per second: about 7 s at stress 1.02, 2 s at 1.5, 1.7 s above 1.7), which can cascade. Capacity is `structure.capacity`, else `compressive * section` of the
   * material, where the section is the product of the two smallest dimensions (columns, beams, roofs, stairs, foundations x10), thickness times longest dimension (slabs) or
   * thickness times horizontal length (walls). Example: a 0.3 m concrete column carries 40 t, a 0.2 m brick wall 8 t per metre, a 0.1x0.2 m softwood beam 2 t.
   */
  load?: number
  stress?: number
  /** Damage stage; only present on parts that opted in (see `PartSpec.breach`). */
  stage?: DamageStage
  /**
   * Beams, slabs, roofs and stairs of a material with `strength.tensileMPa` only: bending moment at rest over the moment the section holds (the steel's
   * when it is reinforced and holds more than the concrete's cracking moment, else the cracking moment). `stress` is the largest of this and the
   * compression ratio.
   */
  flexure?: number
  /** Axial force the wind adds to a wall or column, in newtons (compression positive, tension negative; `DestructionOptions.wind`). */
  wind?: number
  /** The tension face cracked (a blast, an impact or the load bent it past the cracking moment): the concrete no longer carries tension, the steel does. */
  cracked?: boolean
  /** Reinforced part whose concrete is gone: only the rebar cage is left (capacity x `residualCapacity`); it is still part of the structure. */
  stripped?: boolean
  /** A part embedded in a host (`PartSpec.hostedIn`) that a hole of the host now reaches: it shows, whether it came off or hangs there. */
  exposed?: boolean
  /** Opening a breach left, in object-local space (stage 2). Raycasts and shots pass through it. */
  opening?: { center: Vec3; radius: number }
  /**
   * Where a charge at or near contact tore the steel of a reinforced part out of its opening (object-local space, a disc in the part's plane): its bars are cut
   * there, curled away from the blast (`side`: +1 when the charge was on the part's negative face along its thin axis, so the ends curl to the positive one),
   * and nothing hangs on them inside it. Without it the bars stand across the opening, bared.
   */
  torn?: { center: Vec3; radius: number; side: 1 | -1 }
  /**
   * Units (`PartSpec.units`) knocked out one by one by shots and blows, in the part's own axes (`chip` events). Raycasts and shots pass through them. Only
   * ever appended to (a unit out stays out), never edited: the world remembers what it measured from the list by its length and its last cell.
   */
  chipped?: Array<{ center: Vec3; size: Vec3 }>
  /** Index into `ObjectState.groups` of the piece this part belongs to (-1 when the part is broken, melted or ash). */
  group: number
  /** Metres the part went down because the ground under it was taken away (`DestructionWorld.groundLoss`), on average: draw it that much lower. */
  subsidence?: number
  /**
   * How it went down along its length (`subsidence` is the mean): draw each point of it lower by the drop at its place along `from`-`to`, which tilts
   * and bends it where one end went down more. A part that rests on a settled one (the wall on its ground beam) follows it with the same line.
   */
  settlement?: PartSettlement
  /** Radians a thin ductile plate (a pressed steel blade) was bent for good by heavy blunt blows (`MaterialDef.bending`); only present once it bent. */
  bend?: number
  /** Where the last blow folded the plate (`bend` set): drawn by rotating the part beyond that line, so a bent plate keeps its hinge in the state. */
  bendHinge?: BendHinge
}

/** The line a thin plate folds about and the way its free end goes, in local space of the part's object. */
export interface BendHinge {
  /** A point on the hinge line. */
  point: Vec3
  /** Unit direction of the hinge line (the rotation axis: from the free end towards the way it goes, `side` × the way it goes). */
  axis: Vec3
  /** Unit direction from the hinge towards the end that folds over (the shorter side of the blow). */
  side: Vec3
}

/** How the ground under an object is holding (`DestructibleSpec.soil`). */
export interface SoilState {
  /** Metres the foundations went down, at their centre of stiffness. */
  settlement: number
  /** Degrees the object leans from the vertical. */
  tilt: number
  /** Object-local horizontal unit vector the top leans toward (zero when it stands straight). */
  direction: Vec3
  /** Weight of the object over what its foundations can carry before the soil gives way (above 1 it sinks). */
  bearing: number
  /** Largest share of its capacity any foundation (a strip of a footing, a pile) is using, 0..1: at 1 the soil under it is yielding. */
  edge: number
  /** `stable`: at rest; `yielding`: the soil is giving way and the object is still moving; `toppled`: it tipped over. */
  status: 'stable' | 'yielding' | 'toppled'
  /**
   * The settled pose relative to the pose the host gave (`setTransform`), in object-local space: draw the object's parts under a node with this
   * transform. `ObjectState.position` and `rotation` already include it.
   */
  offset: { position: Vec3; rotation: Quat }
}

/** How a building is taking the wind (`DestructionOptions.wind`). */
export interface WindState {
  /** Basic speed of the wind in m/s. */
  speed: number
  /** Design pressure at the top, N/m². */
  pressure: number
  /** Design shear at the base, N (the sum of the forces on every storey). */
  shear: number
  /** Design overturning moment at the base, N m. */
  moment: number
  /** Top deflection under the design wind, metres. */
  deflection: number
  /** Top deflection over the height (the drift) and its limit (default 1/500). */
  drift: number
  limit: number
  /** Overturning moment over what the weight resists (above 1 the building tips over on its foundation). */
  overturn: number
  /** First-mode frequency in Hz. */
  frequency: number
  /** Top deflection under the mean wind, metres: how far the building leans while the wind blows. */
  lean: number
  /** Swing of the top about that lean now and its recent peak, metres, along the wind. */
  sway: number
  peak: number
  /** Tuned mass damper: mass over the modal mass and its travel against the top now, metres. */
  damper?: { ratio: number; travel: number }
  /** `ok`; `drift`: the drift is over its limit; `overturn`: the overturning moment passes what the weight resists. */
  status: 'ok' | 'drift' | 'overturn'
}

export interface JointState {
  id: string
  a: string
  b: string
  kind: JointKind
  hp: number
  maxHp: number
  /** 0..1 of tool work done towards undoing it. */
  progress: number
  /** Broken or undone. */
  open: boolean
  /** How it opened. */
  openedBy?: 'break' | 'tool' | 'part_lost'
  /** The spec's `JointSpec.tears`: `a` hangs from `b` only while `b` stands. */
  tears?: boolean
  /** Opened by a cut the steel still holds across (`yield` event): the hinge's point and lean (object frame) and the moment it holds, N·m. */
  yields?: { point: Vec3; toward: Vec3; moment: number }
}

export interface ObjectState {
  id: string
  name?: string
  position: Vec3
  rotation: Quat
  parts: PartState[]
  joints: JointState[]
  /**
   * Pieces: connected components of remaining parts over closed joints. Index 0 is the piece that keeps the object's id (the one with an
   * anchored part, else the heaviest). The others are loose pieces the renderer should make into separate bodies.
   */
  groups: string[][]
  /** Every part is broken, melted or ash. */
  destroyed: boolean
  /** Only objects with `DestructibleSpec.soil`: how the ground under it is holding. */
  soil?: SoilState
  /** Only structures in the wind of the world (`DestructionOptions.wind`): the load, the drift and the sway of the building. */
  wind?: WindState
  /** Only objects that are a living body (a character, an animal): the summary the crowd and the HUD read. */
  body?: { alive: boolean; vitality: number; missing: number; limp: boolean; crawl: boolean }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------------------------------------------------------------------------

/** A fragment for the renderer: an oriented box (or shard) with initial motion. Coordinates in world space. */
export interface Fragment {
  id: string
  part: string
  material: MaterialId
  shape: 'chunk' | 'shard' | 'splinter' | 'scrap' | 'slab'
  center: Vec3
  /** Full size of the fragment box. Shards are thin (`size[2]` is the thickness), splinters long along x. */
  size: Vec3
  rotation: Quat
  velocity: Vec3
  angularVelocity: Vec3
  mass: number
  /** Holes the part had where this fragment came from, in the fragment's own axes: the renderer keeps them on the debris. */
  marks?: readonly FragmentMark[]
  /** Cut from inside the part (a page of a book, not its cover): the renderer draws it in the material's inner colour. */
  inner?: boolean
  /** Whole units of a wall of laid units, come off at their joints (bricks, not a broken face): the renderer draws them in the unit's colour. */
  unit?: boolean
  /**
   * The fragment's own outline across its x and y, in shares of its size (-0.5 to 0.5), drawn through its z: a piece of a plate that broke along its cracks falls as
   * the piece it was, not as a box or a shard of any shape.
   */
  outline?: readonly (readonly [number, number])[]
}

export interface FragmentMark {
  /** Relative to the fragment's centre, in the fragment's axes. */
  point: Vec3
  normal: Vec3
  diameter: number
}

interface EventBase {
  object: string
  /** Seconds since the world was created. */
  time: number
  source?: string
  /** The kind of hit the event came out of (a shot, a blow, a cut, a blast...), when it came out of a hit; the sound of an impact is chosen by it. */
  blow?: DamageType
}

/**
 * The faces of a lump of concrete a bar grips (`expose` lumps) that are the member's own, as cast, in the lump's frame (round its `center`, turned by its `rotation`):
 * `sides`, the sides of its box that lie on a plane face of the member (a pillar's, a wall's: unit axes of the frame), and `tube`, the round faces of a hollow member it
 * lies across (a spun pole): a point on the tube's axis, the way the axis runs, and the radii of its inner and outer faces as drawn.
 */
export interface LumpCast {
  readonly sides?: readonly Vec3[]
  readonly tube?: { readonly axis: Vec3; readonly way: Vec3; readonly inner: number; readonly outer: number }
}

/** Points in events are in world space. */
export type DestructionEvent =
  | (EventBase & { type: 'damage'; part: string; amount: number; hp: number; damageType: DamageType })
  | (EventBase & { type: 'dent'; part: string; dent: Dent; worldPoint: Vec3 })
  /** A thin ductile plate bent by `angle` more radians about `hinge` (`PartState.bend` holds the total). */
  | (EventBase & { type: 'bend'; part: string; hinge: BendHinge; angle: number; worldPoint: Vec3 })
  /**
   * The steel still holds across a cut that let what stood above `part` go (the bars of a reinforced member, the strip left of a holed tube): a plastic hinge at `point`
   * (world) on `joint`, giving way under more than `moment` N·m, what it holds leaning `toward` (world, horizontal). Sent again with the moment that is left each time the
   * steel loses more (a bar shot through, another hole), and with 0 when nothing holds any more.
   */
  | (EventBase & { type: 'yield'; part: string; joint: string; point: Vec3; toward: Vec3; moment: number })
  /**
   * A cast member cut through parted in two at the height of the damage, not at a seam it was cast in: `part` keeps the side it stands on, the other side is the new
   * part `into` of the same object, from the plane through `point` (world) on, `normal` (world, unit) pointing from `part` into it. The meshes of `part` draw both: each is
   * cut at the plane, the side past it drawn by `into`. Sent before the `yield` and `detach` of the joint of the bars across the cut (`${part}~${into}`).
   */
  | (EventBase & { type: 'sever'; part: string; into: string; point: Vec3; normal: Vec3 })
  /** `powder`: the part's loose dry contents (`PartSpec.powder`), which puff out of the hole. */
  | (EventBase & { type: 'hole'; part: string; hole: Hole; worldPoint: Vec3; exitPoint?: Vec3; powder?: { color: number }; /** Joules the round still carries out of the part, when the part knows. */ energyLeft?: number; /** The surface normal at `worldPoint` in world space (facing the round), when the part knows its drawn surface. */ worldNormal?: Vec3; /** Which way the round was going, in world space (unit), when the part knows. */ direction?: Vec3 })
  | (EventBase & { type: 'crack'; part: string; crack: Crack; worldPoint: Vec3 })
  | (EventBase & { type: 'ricochet'; part: string; point: Vec3; direction: Vec3; energy: number })
  /** Bits thrown off a part; `material` is what they are made of when it is not the part's own (the plaster coat over a brick wall). */
  | (EventBase & { type: 'debris'; part: string; kind: DebrisKind; point: Vec3; normal: Vec3; count: number; speed: number; material?: MaterialId })
  | (EventBase & { type: 'fracture'; part: string; style: FractureStyle; fragments: Fragment[]; point: Vec3 })
  /**
   * A joint opened. In the world of `createDestruction` (`@adatechnology/game-destruction`), `groups` are the object's groups after the whole operation that opened it
   * (the `hit`, `explode` or `update` call), not right after this joint: that world solves its structure once per object per operation and gives every detach of the
   * operation at its end, in the order the joints opened, after the operation's other events (its `collapse` too). Other implementers of `DestructibleImpl` give it
   * per joint, with the groups of that moment: a vehicle (`game-vehicles`) its groups right after the joint, a character (`game-characters`) only the piece that came
   * off (`[[segment, ...fallen]]`). A consumer that must not depend on which reads the object's state when it handles the events.
   */
  | (EventBase & { type: 'detach'; joint: string; parts: [string, string]; by: 'break' | 'tool' | 'part_lost'; groups: string[][] })
  | (EventBase & { type: 'disassemble_progress'; joint: string; tool: ToolKind; progress: number })
  | (EventBase & { type: 'ignite'; part: string; point: Vec3 })
  | (EventBase & { type: 'extinguish'; part: string })
  | (EventBase & { type: 'burnout'; part: string; point: Vec3 })
  | (EventBase & { type: 'melt'; part: string; melt: number })
  | (EventBase & { type: 'drip'; part: string; point: Vec3; material: MaterialId })
  | (EventBase & { type: 'leak'; part: string; fluid: FluidKind; point: Vec3; direction: Vec3; rate: number; pressurized: boolean })
  | (EventBase & { type: 'explode'; part: string; point: Vec3; energy: number; radius: number; lethalRadius?: number; tnt?: number; effect?: string })
  /** An explosive part was set off by a bullet, fire or a nearby blast and will explode `delay` seconds from now (`explodes.chain`). */
  | (EventBase & { type: 'primed'; part: string; point: Vec3; trigger: 'shot' | 'fire' | 'explosion'; delay: number })
  /** A structural part is overloaded (`stress` > 1); throttled to once per 0.5 s per part. Brittle parts also `crack` at stress > 0.8. */
  | (EventBase & { type: 'stress'; part: string; stress: number; load: number })
  /**
   * The ground under an object moved (`DestructibleSpec.soil`): it settled or leans more, the soil started or stopped yielding, or it tipped over
   * (`status: 'toppled'`, followed by a `collapse` of everything). Throttled to once per 0.5 s while it moves. `direction` is in world space.
   */
  | (EventBase & { type: 'settle'; settlement: number; tilt: number; direction: Vec3; bearing: number; status: SoilState['status'] })
  /**
   * A building in the wind (`DestructionOptions.wind`) changed how it stands: the drift went over its limit or came back, the overturning moment passed
   * what the weight resists, or the sway of the top grew. Throttled to once per 0.5 s. `direction` is the wind's, in world space.
   */
  | (EventBase & { type: 'sway'; sway: number; peak: number; drift: number; overturn: number; frequency: number; direction: Vec3; status: WindState['status'] })
  /**
   * Ground was taken away under a part that bears on it (`DestructionWorld.groundLoss`): `share` (0..1) of its footprint lost its support and it went
   * down by `drop` metres in all (`PartState.subsidence`). `settled`: what is left of the ground carries it; `bridged`: a ground beam or a slab spans the
   * void and holds; `opened`: it broke over the void, the stretch over it went down into the hole and what stood only there lost its support, the rest
   * still bears on the ground; `unsupported`: it lost its support and what has no other load path falls (a `collapse` follows). `point` is over the
   * void, in world space.
   */
  | (EventBase & { type: 'subside'; part: string; drop: number; share: number; point: Vec3; status: 'settled' | 'bridged' | 'opened' | 'unsupported' })
  /** A group with structural parts lost every anchored part (an anchored part exists in the object): it falls. Reported once per group. */
  | (EventBase & { type: 'collapse'; parts: string[]; mass: number })
  /** The outer coat of a layered part came off at `point` (`layer` indexes `PartSpec.layers`; `area` in m²); `layer` -1 is a crater in the bare core (`MaterialHit.crater`). */
  /** `normal`: world outward normal of the face the coat came off when that face is across a thick axis (a part covered all round), and always the face a crater (`layer` -1) is in; without it the face is one across the thin axis, found from the drawn box. */
  /** `depth`: metres deep a crater (`layer` -1) a round left in the face of a reinforced part goes, when the world knows it. */
  | (EventBase & { type: 'spall'; part: string; layer: number; point: Vec3; area: number; normal?: Vec3; depth?: number })
  /**
   * A staged part changed stage. At stage 2 `opening` is where the breach is and `fragments` the unit-sized pieces that came out (the part is not
   * removed: draw the fragments and cut the opening, do not hide the part). Stage 3 follows a `fracture` or a `collapse`.
   */
  | (EventBase & { type: 'stage'; part: string; stage: DamageStage; opening?: { center: Vec3; radius: number }; fragments?: readonly Fragment[] })
  /**
   * One unit of a wall of units (`PartSpec.units`: a brick, a block) came out under shots or blows: `center` in world space, `size` in the part's own
   * axes and `rotation` the part's world rotation (the box of the unit that left), `fragments` the unit itself. The part stays: draw the gap, do not hide it.
   * With `torn`, nothing left the part but what a blow tore off its face (splinters of wood, lumps of MDF): the hole and the marks around it stay drawn.
   * With `units`, a blast knocked many units out at once: each one's box (`center` in world space, `size` in the part's axes, turned by `rotation`), and
   * `center` and `size` are the box around them all.
   * With `severed`, the part is cut through: nothing of it is left on the side of the plane through `point` (world space) that `normal` (world space) faces;
   * draw it cut there (the drawn part past the plane goes, the section is closed), as its solids are.
   */
  | (EventBase & { type: 'chip'; part: string; center: Vec3; size: Vec3; rotation: Quat; fragments: readonly Fragment[]; torn?: true; units?: readonly { center: Vec3; size: Vec3 }[]; severed?: { point: Vec3; normal: Vec3 } })
  /** A part embedded in `host` (`PartSpec.hostedIn`) lies in a hole of it now: it shows (once per part). */
  | (EventBase & { type: 'reveal'; part: string; host: string })
  /**
   * Rebar of a reinforced part is bare: segments in world space. Empty `bars` means the cage is gone. `lumps`: blocks of the part's concrete that broke out of it but
   * still grip a bar (`center` in world space, `size` in the part's axes, turned by `rotation`): drawn on the bars, they go where the cage goes. `block` is the part's block
   * the lump is known by (its broken faces are drawn the same from one `expose` to the next) and `bar` the piece of bar it grips, end to end, in world space. `cast`: the
   * faces of the lump that are the member's own, as cast (`LumpCast`); the rest of it is cracks.
   */
  | (EventBase & { type: 'expose'; part: string; bars: readonly [Vec3, Vec3][]; lumps?: readonly { center: Vec3; size: Vec3; rotation: Quat; block?: number; bar?: readonly [Vec3, Vec3]; cast?: LumpCast }[] })
  /** A living body changed: a wound, a broken or severed limb, a destroyed segment, a split torso, limp, crawl, stun or death. `below` lists the parts that fall with a severed one. */
  | (EventBase & {
      type: 'body'
      part?: string
      change: 'wound' | 'broken' | 'severed' | 'destroyed' | 'split' | 'limp' | 'crawl' | 'stunned' | 'killed'
      cause?: 'head' | 'vitality' | 'bleed' | 'explosion'
      below?: string[]
      exit?: Vec3
    })
  /** A blast with `shelter`, `fragmentHits` or `confinement` on: what it did (once per blast, after its damage). `energy` is the blast energy after confinement. */
  | (EventBase & {
      type: 'blast'
      point: Vec3
      energy: number
      radius: number
      confinement: number
      shelter: Array<{ object: string; part?: string; factor: number }>
      fragmentHits: number
    })
  /** A fragment of a part the blast broke hit something (`blast.fragmentHits`); the target's own events follow. */
  | (EventBase & {
      type: 'fragment_hit'
      from: { object: string; part: string }
      target: { object: string; part?: string }
      point: Vec3
      direction: Vec3
      energy: number
      mass: number
      speed: number
    })
  | (EventBase & { type: 'destroyed' })

export type DestructionEventType = DestructionEvent['type']

/** What a single `hit` did. */
export interface HitResult {
  object: string
  /** First part the hit landed on, if any. */
  part?: string
  /** World point where it landed. */
  point?: Vec3
  /**
   * The surface normal at the hit, facing the incoming projectile (toward the shooter), where the world traced it on the drawn surface
   * (`DestructibleImpl.surfaceRay`). Absent for a hit that did not trace the surface (a box-only hit, a blast), which is why it is optional.
   */
  normal?: Vec3
  /** Damage dealt in total (all parts). */
  damage: number
  /** Ballistic: the projectile came out the other side with `exitEnergy` left. */
  penetrated: boolean
  exitEnergy: number
  events: DestructionEvent[]
  /** Explosive hits with `shelter`, `fragmentHits` or `confinement` on: what the blast did to this target. */
  blast?: BlastReport
}

export interface RayHit {
  object: string
  part: string
  point: Vec3
  normal: Vec3
  distance: number
  /** The part hit is the ground an object stands on (tagged `terrain`, as the soil under a house): a tool that works the ground (a shovel) works it there. */
  terrain?: true
}
