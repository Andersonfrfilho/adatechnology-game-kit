/**
 * Contract of @adatechnology/game-interactables.
 *
 * The package is a renderer-agnostic runtime for interactive world objects: movable parts (doors, drawers, lids, knobs, flaps),
 * containers with pickable items, a logical power grid (meter, circuits, sockets, switches, devices), fuel (gas bottles, charcoal),
 * a logical water network (tanks feeding taps, showers, tanks and flushes), seats and beds, soft volumes that sway instead of blocking,
 * effect emitters (smoke, fire, steam, water, sparks), mirror surfaces and damage.
 *
 * Content packs (for example @adatechnology/game-interactables-household) describe objects as `ObjectSpec` data; the host adds them
 * to a `World`, calls `update(dt)` every frame and draws whatever the world reports. Coordinates in a spec are local to the object
 * (front = +z, origin at the center of the footprint on the floor, meters). `World` converts them with the object's `Transform`.
 */

import type { BodyGesture, CarryHands, ItemTool, KnobTurn, Thumbnail } from '@adatechnology/game-contracts'
import type { BasinDrain, BasinDrainSave } from './basin-drain'
import type { PartPhysics } from './part-physics'

export type Vec3 = [number, number, number]

/** Placement of an object in the host's space. Rotation is around +y (radians). */
export interface Transform {
  x: number
  y: number
  z: number
  ry: number
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Movable parts
// ---------------------------------------------------------------------------------------------------------------------------------

/**
 * How a part moves between t = 0 (closed / off) and t = 1 (open / on).
 * - `hinge`: rotate `angle` radians around `axis` through the pivot (doors, lids, flaps, oven door).
 * - `slide`: translate `distance` meters along `axis` (drawers, sliding panels, gate leaves, curtains).
 * - `scale`: scale along `axis` from 1 to `scale` (blinds being raised, curtains bunching).
 * - `rocker`: small rotation like `hinge`, snaps (switches).
 * - `knob`: rotation like `hinge`, for stove knobs and valves.
 * - `spin`: turns round `axis` through the pivot for as long as a device that names it runs (`DeviceSpec.turns`: a washing machine's drum, a microwave's
 *   turntable); no hand toggles it and its t stays 0.
 */
export type MotionKind = 'hinge' | 'slide' | 'scale' | 'rocker' | 'knob' | 'spin'

export interface Motion {
  kind: MotionKind
  /** Axis in the part's local frame. Default [0, 1, 0]. */
  axis?: Vec3
  /** Radians, for hinge / rocker / knob. */
  angle?: number
  /** Meters, for slide. */
  distance?: number
  /** Final scale factor, for scale. */
  scale?: number
  /** Units of t per second. Default 2.5 (0.4 s to fully open). */
  speed?: number
}

/** A rectangle on the floor plane in object-local coordinates: [x0, z0, x1, z1]. */
export type Rect = [number, number, number, number]

export interface PartSpec {
  /** Unique inside the object, snake_case or kebab-case (`door`, `drawer_2`, `lid`). */
  id: string
  /** Pivot in object-local coordinates (hinge line, slide origin). */
  pivot: Vec3
  /** Extra rotation of the part frame around +y, radians. */
  ry?: number
  motion: Motion
  /** Initial t. Default 0. */
  t0?: number
  /**
   * Floor area swept by the part when it goes from t = 0 to t = 1, in object-local coordinates.
   * Hosts use it with `fitSweep` so a door never opens through a wall.
   */
  sweep?: Rect
  /**
   * Closed-pose bounding box of the part's geometry, object-local: [x0, y0, z0, x1, y1, z1]. When present, `fitSweep` moves this
   * whole slab (thickness, hinge offset, any hinge axis, slides) instead of testing the thin `sweep` rectangle.
   */
  bounds?: [number, number, number, number, number, number]
  /** The part only moves while this part is at t >= 0.5 (an inner drawer behind a door). */
  requires?: string
  /** Label key used by the default interaction (see `InteractionSpec.label`). */
  label?: string
  /**
   * Parts of one object that share a group move together: `setPart` or a toggle on any member sets the target of all of them
   * (blind slats, the two panels of a curtain).
   */
  group?: string
  /**
   * Destruction tags for the shared destruction SDK (`@adatechnology/game-destruction`). Plain ids that match the SDK's material and joint
   * kinds; this package has no dependency on it. The host maps the tags to its destruction parts.
   */
  destruction?: PartDestruction
}

/** Joint kinds of the destruction SDK (`JointKind`). */
export type DestructionJoint = 'screw' | 'bolt' | 'nail' | 'weld' | 'glue' | 'hinge' | 'slide' | 'clip' | 'tie' | 'mortar' | 'fused' | 'stem' | 'rebar'

/** What a part is made of and how it is attached. Field names and shapes mirror the SDK's `PartSpec`. */
export interface PartDestruction {
  /** SDK material id (`steel`, `wood_soft`, `mdf`, `glass`, `ceramic`, `plastic`, `fabric`...). */
  material: string
  /** How the part is attached to the rest of the object. */
  joint?: DestructionJoint | (string & {})
  /** What the part is (`door`, `drawer`, `leg`, `top`, `glass`, `shelf`, `lid`, `panel`, `handle`, `knob`...). */
  piece?: string
  /** The part explodes when destroyed, or when its temperature passes `atC` (energy in joules, radius in metres). */
  explodes?: { energy: number; radius: number; atC?: number }
  /** Fluid inside the part; `fluid` is an SDK `FluidKind` (`water`, `fuel`, `oil`, `gas`...). */
  contains?: { fluid: string; liters: number; pressurized?: boolean }
  /**
   * Steel cast inside a concrete body (a concrete pole, a precast post): the SDK material of the bars, metres between them and their diameter. A host gives the
   * concrete its cage (`PartSpec.reinforcement` of the destruction SDK), so a hit chips the concrete off where it lands, the bars show there and bend under the load.
   */
  reinforcement?: { material: string; spacing: number; diameter: number }
  /**
   * Masonry laid in units (a brick barbecue, a fireplace): the size of one unit (length, height, depth in metres), its bond and the SDK material of the joints. A host
   * gives the masonry its units (`PartSpec.units` of the destruction SDK), so a hit knocks bricks out where it lands and the part breaks into bricks and rubble, not into blocks.
   */
  units?: { size: [number, number, number]; bond: 'running' | 'stack'; mortar: string }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Containers and items
// ---------------------------------------------------------------------------------------------------------------------------------

/** One stack of items. `type` is an id from the content pack's item catalog. */
export interface ItemStack {
  type: string
  qty: number
  /** Free per-instance data (letter text key, expiry, condition...). */
  data?: Record<string, unknown>
}

export interface ItemDef {
  id: string
  category: string
  /** Bounding size [w, h, d] in meters, used to place the item on a slot and to check it fits. */
  size: Vec3
  /** kg per unit. */
  weight: number
  /** Max units per stack. Default 1. */
  stack?: number
  /** Can the player take it. Default true. */
  pickable?: boolean
  /** Locale key of the display name. Default `item.<id>`. */
  name?: string
  /** Hint for the host's renderer: which simple shape to draw (`can`, `box`, `bottle`, `jar`, `bag`, `cloth`, `paper`, `tool`...). */
  shape?: string
  color?: number
  /** Picture for catalogues and inventories. */
  thumbnail?: Thumbnail
}

export type ItemCatalog = Record<string, ItemDef>

/** A spot where one stack sits, in object-local coordinates (bottom center of the stack). */
export interface SlotSpec {
  /** Where the item stands: the middle of its base. */
  pos: Vec3
  /** Largest item [w, h, d] the slot holds, as it lies in the slot. */
  max: Vec3
  /** The slot moves with this part (a drawer or a door shelf). */
  part?: string
  /** The item lies on its side, its height along `x` or `z` (a toothbrush or a tube laid on a counter); left out, it stands up. */
  lay?: 'x' | 'z'
  /**
   * The destruction parts the stack rests on (the board under it, the drawer it rides in), measured by the object's assembly. The stack stays in the slot only
   * while one of them is whole and still part of the object; once none is, the host lets it fall as a loose item. Left out, the host measures it from what is drawn.
   */
  on?: string[]
}

export interface ContainerSpec {
  id: string
  /** Part that must be open (t >= 0.5) to see and take items. Omit for open shelves. */
  access?: string
  /** Inner volume, object-local: center and half sizes. Used for previews and to keep items inside. */
  volume: { center: Vec3; half: Vec3 }
  slots: SlotSpec[]
  /** Loot table id used when no explicit contents are given. */
  loot?: string
  /** Explicit contents, slot by slot (null = empty). Wins over `loot`. */
  contents?: Array<ItemStack | null>
}

export interface LootEntry {
  type: string
  /** Relative weight. */
  weight: number
  /** Quantity range [min, max]. Default [1, 1]. */
  qty?: [number, number]
}

export interface LootTable {
  /** Chance that a slot is filled, 0..1. */
  fill: number
  entries: LootEntry[]
}

export type LootTables = Record<string, LootTable>

// ---------------------------------------------------------------------------------------------------------------------------------
// Power, fuel, water
// ---------------------------------------------------------------------------------------------------------------------------------

/** A wall socket. `circuit` refers to a circuit id of the building (see `World.power`). */
export interface SocketSpec {
  id: string
  pos: Vec3
  circuit?: string
}

/** A light switch. Switches toggle devices of kind `lamp` by id (ids are world-wide, `objectId:deviceId` or plain ids). */
export interface SwitchSpec {
  id: string
  /** Rocker part that moves. */
  part?: string
  controls: string[]
}

export type DeviceKind = 'lamp' | 'appliance' | 'screen' | 'pump' | 'heater'

export interface DeviceSpec {
  id: string
  kind: DeviceKind
  watts: number
  /** Needs a powered socket or circuit to run. Default true. */
  electric?: boolean
  /** Socket id it is plugged into (world-wide id) or `auto` to plug into the nearest free socket within 2 m. */
  socket?: string | 'auto'
  /** Hard-wired to a circuit instead of a socket (ceiling lamps, shower heater). */
  circuit?: string
  /** Where the plug sits on the object (local), so the host can draw the cord to the socket. */
  plug?: Vec3
  /** Part that shows the on state (power button, knob). */
  part?: string
  /** Starts on. Default false. */
  on?: boolean
  /** For screens: number of channels the host can draw. */
  channels?: number
  /**
   * Id of a fixture of the same object that flows while this device is on and powered (a washing machine's water inlet).
   * The fixture is driven by the device: it gets no interaction of its own.
   */
  fixture?: string
  /** For screens: the lit face, object-local (its centre, width and height; it faces +z), where a host draws the picture of the channel. */
  display?: { center: Vec3; w: number; h: number }
  /** A `spin` part of the same object that turns while this device runs and is powered (a washing machine's drum), at `rpm` turns a minute. */
  turns?: { part: string; rpm: number }
  /** Id of the loop sound heard at the object while this device runs and is powered (`washer_wash`, `fridge_hum`); a host that does not know it stays silent. */
  hum?: string
}

export interface FuelSourceSpec {
  id: string
  kind: 'gas' | 'charcoal' | 'wood'
  /** kg. */
  capacity: number
  /** kg at start. Default = capacity. */
  level?: number
  /** Valve part (gas bottle regulator). */
  valve?: string
}

/** Something that burns fuel when on: stove burner, oven, barbecue bed. */
export interface BurnerSpec {
  id: string
  pos: Vec3
  /** Knob / valve part. */
  part?: string
  /** Fuel source id (local to the object, or world-wide `objectId:sourceId`, or `auto` = nearest gas bottle within 2 m). */
  fuel: string
  /** kg per second at full flame. */
  rate: number
  /** Needs a lighter/match first (charcoal). Gas burners light from the knob. Default false. */
  needsIgnition?: boolean
}

/** Logical water network: tanks feed fixtures. Pipes are not simulated, only the link. */
export interface TankSpec {
  id: string
  /** Liters. */
  capacity: number
  level?: number
  /** Inlet that refills from rain, in m^2 of collecting area. 0 = none. */
  rainArea?: number
}

export type FixtureKind = 'tap' | 'shower' | 'utility_sink' | 'flush' | 'hose' | 'filter'

export interface FixtureSpec {
  id: string
  kind: FixtureKind
  /** Where water comes out, object-local, and its direction. */
  outlet: Vec3
  dir?: Vec3
  /** Liters per minute when fully open. A flush uses `volume` once instead. */
  flow?: number
  volume?: number
  /** Valve / handle part. */
  part?: string
  /** Tank id (world-wide) or `auto` = the building's default tank. */
  tank?: string | 'auto'
  /** Needs power too (electric shower heats; still flows cold without power). */
  heater?: string
  /** A flush washes this basin (`BasinSpec.id`) clean once its water runs. */
  cleans?: string
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Seats, soft volumes, emitters, mirrors, colliders, damage
// ---------------------------------------------------------------------------------------------------------------------------------

export type SeatPose = 'sit' | 'lie'

export interface SeatSpec {
  id: string
  pose: SeatPose
  /** The point of the surface the body rests on, object-local: the top of the cushion under the hips (sit) or of the mattress under the pelvis (lie). The body sets its own joints above it. */
  pos: Vec3
  /** Facing of the actor, relative to the object. */
  ry: number
  /** Eye height above `pos` for the camera. Default 0.62 sit, 0.18 lie. */
  eye?: number
  /** Where the actor stands when leaving, object-local. */
  exit: Vec3
}

/**
 * A soft volume never blocks. When an actor pushes through it, it swings like a pendulum (damped spring) and settles back.
 * Panels (shower doors) can also be pushed open if `part` is given: the push drives the part's t.
 */
export interface SoftSpec {
  id: string
  kind: 'cloth' | 'curtain' | 'panel' | 'foliage' | 'strip'
  /** Top anchor line center, object-local. */
  anchor: Vec3
  /** [w, h, d] of the hanging volume below the anchor. */
  size: Vec3
  /** Spring stiffness (1/s^2) and damping (1/s). Defaults 30 and 4. */
  stiffness?: number
  damping?: number
  /** Max swing, radians. Default 0.7. */
  maxAngle?: number
  /** Wind response 0..1. Default 1 for cloth, 0 for panels. */
  wind?: number
  part?: string
}

export type EmitterKind = 'smoke' | 'fire' | 'steam' | 'water' | 'spark' | 'flame'

/** An effect the host should draw while `when` holds. The world reports active emitters with their intensity 0..1. */
export interface EmitterSpec {
  id: string
  kind: EmitterKind
  pos: Vec3
  dir?: Vec3
  /** What drives it: a burner, fixture, device or fuel source id of the same object. */
  source: string
  /** Size hint in meters. */
  size?: number
  /** How far (m) a water stream falls before it hits something (a basin, a bowl). Default: until the floor. */
  reach?: number
  /**
   * The bowl the stream lands in (a sink's basin, a toilet bowl): its walls rise `depth` metres above where the stream lands and stand `radius` metres from it. What
   * splashes stays in it, as the walls catch it. Default: open floor.
   */
  bowl?: EmitterBowl
}

/** The walls round where a water stream lands (`EmitterSpec.bowl`). */
export interface EmitterBowl {
  radius: number
  depth: number
}

/**
 * The inside of a bowl that holds water (a sink's basin, a laundry tub, a toilet bowl), object-local: the box from the middle of its floor's corner (`from`, the
 * lowest corner) to the rim (`to`). The host lays the liquid of the piece in it and lets the streams of its taps land on its floor.
 */
export interface BasinSpec {
  id: string
  from: Vec3
  to: Vec3
  /** `'round'` for a round bowl (a toilet's): the liquid is the upright cylinder inside the box, as wide as its narrower side. Default `'box'`. */
  shape?: 'box' | 'round'
  /** What a body leaves in it (a toilet's): the `relieve` uses soil it, the flush that `cleans` it washes it. */
  soils?: boolean
  /** The trap under it (a toilet's siphon): its water stands at the weir, a flush primes the siphon that pulls it and what lies in it down, and what does not pass clogs it. */
  drain?: DrainSpec
}

/**
 * A basin's trap (`BasinSpec.drain`), as a real toilet's: the still water stands at the top of its weir; water over the weir runs down it, and once it rises
 * `prime` metres over it the siphon primes and pulls the bowl down until air breaks it. What lies in the bowl goes with the siphon's water: a thing whose second
 * size is wider than the trap lodges in it, and more soft waste than one flush carries packs in it. Either clogs it, and water then rises instead of going.
 */
export interface DrainSpec {
  /** Metres over the basin's floor (`from[1]`) where the still water stands: the top of the weir. */
  weir: number
  /** Diameter of the trap's narrowest passage, metres (about 0.05 in a Brazilian toilet). */
  trap: number
  /** Kg of soft waste (feces, paper) one flush carries through the trap; more at once packs in it. */
  carries: number
  /** Litres a second the primed siphon pulls through a clear trap. */
  siphon: number
  /** Metres over the weir the water must rise to prime the siphon. */
  prime: number
  /** Seconds the cistern takes to fill again after a flush; a flush before that gives only the water it has. */
  refill: number
}

/** A bowl of food or water (a dog's), filled from the hand. Object-local: the middle of its floor, the inside radius and depth. */
export interface BowlSpec {
  id: string
  holds: 'food' | 'water'
  /** Catalogue ids of what fills a food bowl (`dog_food`); a water bowl takes any water the hand pours. */
  accepts?: string[]
  /** kg of food or litres of water it holds full. */
  capacity: number
  /** At start. Default 0 (empty). */
  level?: number
  center: Vec3
  radius: number
  depth: number
}

/**
 * Something the object does with the player's hand or on its own time, beyond its parts, devices, fixtures and burners (`ObjectSpec.uses`). `label` is a locale key.
 * - `program`: the device runs on its own for `seconds` (a wash, a spin-dry), then stops; started with the `access` part closed (a washing machine's door).
 * - `put_in`: what the hand holds goes into the container, when its access is open and the thing fits its inside.
 * - `empty`: everything in the container goes out (a bin taken to the street).
 * - `fill`: the bowl is filled from the hand (food it accepts, or water poured).
 * - `relieve`: a body leaves `kind` in the basin (a toilet), which a flush washes away.
 * - `plunge`: the plunger in the hand (`tool`, what the hand's item works as: `ControlledHand.tools`) works the basin's clogged trap from `stand` for `seconds`.
 */
export type UseSpec =
  | { id: string; do: 'program'; device: string; seconds: number; label: string; access?: string }
  | { id: string; do: 'put_in'; container: string; label: string }
  /** The thing in the hand that goes on a burner (cookware: a pot, a pan) is set on it. Every burner offers it (`usesOf`): no builder declares it. */
  | { id: string; do: 'put_on'; burner: string; label: string }
  | { id: string; do: 'empty'; container: string; label: string }
  | { id: string; do: 'fill'; bowl: string; label: string }
  | {
      id: string
      do: 'relieve'
      basin: string
      kind: 'urine' | 'feces'
      label: string
      /** Seconds the body takes. Default 8. */
      seconds?: number
      /** The lid part, raised for any use. */
      cover?: string
      /** The seat ring part, raised to pee standing and lowered to sit. */
      ring?: string
      /** The seat (`SeatSpec.id`) a seated use sits on. */
      seat?: string
      /** Object-local point under the feet of a body peeing standing. */
      stand?: Vec3
    }
  | { id: string; do: 'plunge'; basin: string; label: string; tool: ItemTool; seconds: number; stand: Vec3 }
  | WashUseSpec
  | DrinkUseSpec

/**
 * What a use needs at hand (`WashUseSpec.needs`, `DrinkUseSpec.needs`): each entry is one thing it needs, a catalogue id or a list of ids any of which does (`['cup',
 * 'wine_glass']`). The host finds it in the hand or within reach (`ItemControlsHost.itemAt`).
 */
export type UseNeed = string | readonly string[]

/** The dishes a sink washes (`WashUseSpec.dishes`): the catalogue ids that are dishes, the basin they lie dirty in, and where they go clean (the drainboard). */
export interface WashDishesSpec {
  readonly ids: readonly string[]
  readonly basin: string
  /** Object-local spots on the drainboard, one per dish washed in turn (the last is reused when there are more dishes). */
  readonly rack: readonly Vec3[]
}

/**
 * Washing at a fixture (`do: 'wash'`): the fixture's water is opened (`opensFixture`), a dose is taken out of the consumable it needs (`dose`: detergent, soap), the
 * thing is scrubbed into foam with the hand use `clip`, the running water rinses the foam off (as fast as the fixture runs) and the fixture is closed again. `surface`
 * is what is washed: a part of the body (`hands`, `hair`, `body`, `mouth`) or, with `dishes`, each dirty dish in the basin, which ends clean on the rack.
 */
export interface WashUseSpec {
  readonly id: string
  readonly do: 'wash'
  readonly fixture: string
  readonly surface: string
  readonly clip: string
  readonly label: string
  readonly needs?: readonly UseNeed[]
  /** The need a dose is taken out of (an index into `needs`), and how much (the item's usual dose when left out). */
  readonly dose?: { readonly need: number; readonly amount?: number }
  /** The use opens the fixture itself and closes it at the end. Default true. False: the water is the player's to open and close (a shower), the use never shuts it. */
  readonly opensFixture?: boolean
  /** The use is only offered while the fixture runs (`needs_running` otherwise): washing under a shower already on. */
  readonly requiresFlowing?: boolean
  readonly dishes?: WashDishesSpec
  /** Seconds of scrubbing per thing washed. Default `WASH_SCRUB_SECONDS`. */
  readonly scrubSeconds?: number
  /**
   * The hand use the rinse plays while the water takes the foam off a thing held in the hands (a dish under the tap), and its length in seconds: played as the rinse
   * starts and again each time it ends, until the thing is clean. Left out, the rinse has no hold of its own (the scrubbing clip already rinses, as washing the hands).
   */
  readonly rinse?: { readonly clip: string; readonly seconds: number }
}

/**
 * Drinking at a fixture (`do: 'drink'`), one of two ways:
 * - `from: 'vessel'`: with the vessel the player holds (whatever the host says holds liquid, `ItemControlsHost.vesselAt`; one on the counter is taken first, as anything
 *   is): the fixture is opened, the vessel held under it fills nearly full (`fillClip`), the fixture is closed and the vessel is drunk from (`clip`).
 * - `from: 'hands'`: with both hands free: the fixture is opened, the body bends over it and drinks the water caught in its cupped hands (`clip`), the rest running off
 *   through the fingers, and the fixture is closed.
 */
export interface DrinkUseSpec {
  readonly id: string
  readonly do: 'drink'
  readonly from: 'vessel' | 'hands'
  readonly fixture: string
  readonly clip: string
  readonly label: string
  /** The hand use while the vessel fills. Default `fill_cup`. */
  readonly fillClip?: string
  /** Default true. */
  readonly opensFixture?: boolean
  /** Litres drunk at most (what is left stays in the vessel). Default `DRINK_LITRES`, or `DRINK_HANDS_LITRES` from the hands. */
  readonly litres?: number
}

/**
 * A body relieving itself in a toilet's basin (`UseSpec` `relieve`). A man pees standing at `stand` facing the bowl, with the lid (`cover`) and the seat ring
 * (`ring`) raised; a woman pees, and anyone poos, sitting on `seat` with the lid up and the ring down. What it leaves lands in the basin as the body ends.
 */
export type RelieveUseSpec = Extract<UseSpec, { do: 'relieve' }>

export interface MirrorSpec {
  id: string
  center: Vec3
  /** Normal in object-local coordinates (the side the mirror faces). */
  normal: Vec3
  w: number
  h: number
  /** Moves with this part (mirror on a wardrobe door). */
  part?: string
}

/** Solid box collider, object-local. Soft things are never colliders. */
export interface ColliderSpec {
  id: string
  center: Vec3
  half: Vec3
  ry?: number
  /** Collider follows this part (a door): off while the part is at t > 0.5 when `offWhenOpen`. */
  part?: string
  offWhenOpen?: boolean
}

export type DamageKind = 'glass' | 'wood' | 'water' | 'metal' | 'masonry' | 'gas' | 'fabric' | 'plastic'

/**
 * @deprecated Damage now goes through the destruction SDK (`@adatechnology/game-destruction`); tag parts with `PartSpec.destruction` and
 * `ObjectSpec.destruction`. `DamageSpec` and `world.damage` keep working but get no new features.
 */
export interface DamageSpec {
  /** Part id, fuel source id, tank id or `self` for the whole object. */
  target: string
  kind: DamageKind
  hp: number
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Interactions
// ---------------------------------------------------------------------------------------------------------------------------------

/** What an interaction does. The world executes it. */
export type Action =
  | { do: 'toggle_part'; part: string }
  | { do: 'open_container'; container: string }
  | { do: 'take'; container: string; slot?: number }
  | { do: 'toggle_device'; device: string }
  | { do: 'cycle_device'; device: string }
  | { do: 'toggle_switch'; switch: string }
  /** Flips the building circuit `circuit` (see `World.power.setBreaker`). `part` is a rocker of the same object that mirrors the state (t = 1 when on); while that part is gated (`PartSpec.requires`, e.g. a closed panel door) the action is refused. `name` is shown in the prompt instead of the circuit id. */
  | { do: 'toggle_breaker'; circuit: string; part?: string; name?: string }
  /** Flips the building's main breaker (the service entrance's, after the meter: `World.power.setMain`): off, nothing of the building has power. `part` is a rocker that mirrors it (t = 1 when on), refused while gated (a closed meter box door). */
  | { do: 'toggle_main'; part?: string }
  | { do: 'toggle_fixture'; fixture: string }
  | { do: 'toggle_burner'; burner: string }
  | { do: 'ignite'; burner: string }
  | { do: 'toggle_fuel'; fuel: string }
  | { do: 'sit'; seat: string }
  | { do: 'read'; container: string; slot: number }

export interface InteractionSpec {
  id: string
  /** Object-local point the player aims at. */
  pos: Vec3
  /** Reach radius, meters. Default 1.2. */
  radius?: number
  action: Action
  /**
   * Locale key of the prompt, resolved with the current state: the world looks up `<label>.on` / `<label>.off` (or `.open` / `.closed`)
   * and falls back to `<label>`. Example keys: `prompt.door`, `prompt.drawer`, `prompt.stove_knob`.
   */
  label: string
  /** The interaction is available only while this part of this object (world-wide object id) is open (`t >= 0.5`). */
  requires?: { object: string; part: string }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Object spec (what content packs produce)
// ---------------------------------------------------------------------------------------------------------------------------------

export interface ObjectSpec {
  /** Type id from the content pack (`fridge`, `wardrobe`, `stove`...). */
  type: string
  parts?: PartSpec[]
  containers?: ContainerSpec[]
  sockets?: SocketSpec[]
  switches?: SwitchSpec[]
  devices?: DeviceSpec[]
  fuels?: FuelSourceSpec[]
  burners?: BurnerSpec[]
  tanks?: TankSpec[]
  fixtures?: FixtureSpec[]
  seats?: SeatSpec[]
  soft?: SoftSpec[]
  emitters?: EmitterSpec[]
  /** What holds water in it (a sink's basin, a toilet bowl). */
  basins?: BasinSpec[]
  /** Bowls of food or water filled from the hand. */
  bowls?: BowlSpec[]
  /** What the object does with the hand or on its own time (see `UseSpec`). */
  uses?: UseSpec[]
  mirrors?: MirrorSpec[]
  colliders?: ColliderSpec[]
  /** @deprecated Use the destruction SDK; see `DamageSpec`. */
  damage?: DamageSpec[]
  /**
   * Default destruction tags of the static body (everything that is not a movable part). `explodes` and `contains` describe the body itself
   * (a gas bottle has no movable part that holds the gas).
   */
  destruction?: Omit<PartDestruction, 'piece'>
  interactions?: InteractionSpec[]
  /** Visible wires / conduits / cords (object-local polylines) the host draws as thin tubes. */
  wires?: Array<{
    id: string
    kind: 'drop' | 'conduit' | 'cord' | 'cable'
    points: Vec3[]
    radius?: number
    /**
     * A wire strung between two points (a drop from a pole to a house): it hangs as a span of its strung length (`solveSpan`) between where its ends are, and snaps
     * past its material's strength. `material`: the conductor's (a game-destruction material with `tension`); `section`: the cross-section that carries the pull, m².
     */
    span?: { material: string; section: number }
  }>
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Runtime
// ---------------------------------------------------------------------------------------------------------------------------------

export type InteractablesLocale = 'en' | 'pt-BR'

/** Locale table: key -> text. `{n}` style placeholders are filled from `vars`. */
export type Strings = Record<string, string>

/** The part of `DestructionWorld` the engine uses. A result with an `events` array of `{ type, part }` lets `damage` report `destroyed`. */
export interface DestructionDelegate {
  hitPart(objectId: string, partId: string, hit: { type: string; point: [number, number, number]; energy: number; source?: string }): unknown
}

export interface WorldOptions {
  locale?: InteractablesLocale | string
  /** Extra strings per locale, merged over the built-in ones (content packs pass theirs here). */
  strings?: Partial<Record<InteractablesLocale, Strings>>
  items?: ItemCatalog
  loot?: LootTables
  /** Seed for loot and any random detail. Same seed + same adds = same world. */
  seed?: number | string
  /** Grid power at start. Default true. */
  grid?: boolean
  /** Rain intensity mm/h at start (fills tanks with `rainArea`). Default 0. */
  rain?: number
  /** Wind vector [x, z] m/s for cloth. Default [0, 0]. */
  wind?: [number, number]
  /**
   * External water network. When given, fixtures draw water through it instead of the world's own tanks: `draw` gets the
   * world-wide fixture id (`objectId:fixtureId`) and the liters wanted for this step and returns the liters actually delivered
   * (0 = dry: the host should show only a drip). Lets a building SDK own the tank, leaks and refills.
   */
  waterSupply?: { draw(fixture: string, liters: number): number }
  /**
   * Destruction delegate, duck-typed to `DestructionWorld.hitPart` of `@adatechnology/game-destruction` (no dependency on it). When given,
   * `world.damage(objectId, target, amount, kind)` forwards to `destruction.hitPart(objectId, target, hit)` and the world stops its own hp
   * bookkeeping (`DamageSpec` is ignored; `world.hp` returns null). The host registers the object in the destruction world under the same id.
   * The hit is `{ type, point (world space), energy: amount, source: 'interactables' }`: `type` is `explosive` for `gas`, `slash` for `fabric`,
   * `blunt` otherwise. Without it the deprecated behaviour is unchanged.
   */
  destruction?: DestructionDelegate
  /**
   * A physics engine for the movable parts and soft volumes (`createEnginePartPhysics`): the parts it takes move by joints (limits, friction, a push moves them, an impact
   * can break them) and `t` is read back from them. Without it, or for a part it declines, `t` steps at `Motion.speed` as before.
   */
  partPhysics?: PartPhysics
  /** Called for every event. */
  onEvent?: (event: WorldEvent) => void
  /** Return false to cancel an interaction (locked, needs a tool, tutorial...). */
  canInteract?: (interaction: Interactable, actor: string) => boolean | void
  /** Each stack in an open container offers a `take` of its own at its slot (`interactables()`, `target`, `act`). Default true; false leaves only the declared interactions. */
  takeContents?: boolean
}

export type WorldEvent =
  | { type: 'part'; object: string; part: string; t: number; target: number }
  /** The joint of a part broke (an impact over its limit, with a physics engine): it is a loose body of the engine now, and `t` stays where it was. */
  | { type: 'broke'; object: string; part: string }
  | { type: 'pickup'; object: string; container: string; slot: number; stack: ItemStack; actor: string }
  | { type: 'device'; object: string; device: string; on: boolean; powered: boolean; channel?: number }
  | { type: 'switch'; object: string; switch: string; on: boolean }
  | { type: 'fixture'; object: string; fixture: string; on: boolean; flowing: boolean }
  | { type: 'burner'; object: string; burner: string; on: boolean; lit: boolean }
  | { type: 'seat'; object: string; seat: string; actor: string; seated: boolean }
  | { type: 'damage'; object: string; target: string; hp: number; destroyed: boolean }
  | { type: 'explosion'; object: string; pos: Vec3; radius: number }
  | { type: 'leak'; object: string; target: string; pos: Vec3 }
  | { type: 'message'; key: string; text: string }
  | { type: 'power'; grid: boolean; main: boolean }
  /** A container without an access part was opened (open shelf): the host may show its contents. */
  | { type: 'container'; object: string; container: string; open: boolean }

/** World-space interaction, compatible with hosts that list `{id, tipo, pos, raio, rotulo, agir()}`. */
export interface Interactable {
  /** `objectId:interactionId`. */
  id: string
  object: string
  kind: Action['do']
  /** What the body does to work it (`GESTURE_OF_ACTION`; CLAUDE.md §18): absent when the host does it with a move of its own (a leaf, a seat, a take). */
  gesture?: BodyGesture
  /** How the knob of a `turn` goes when this is worked now (axis in the world, the angle from where it stands to where the toggle sends it): the hand turns with it. */
  turn?: KnobTurn
  pos: Vec3
  radius: number
  /** Current localized prompt as one phrase (`verb` + `object`). It never contains a key hint such as "E:"; the host adds its own. */
  label: string
  /** Localized action word only, e.g. "Open" / "Abrir". */
  verb: string
  /** Localized thing the verb applies to, e.g. "the fridge" / "a geladeira" (falls back to the object type name). Named `noun` because `object` is the owning object's id. */
  noun: string
  /** Hands the thing taken needs (an item inside a piece of furniture: 1, the other hand stays free), as a destruction part taken by hand. Only on `take` of a contained item. */
  hands?: CarryHands
  /** The catalogue id of the item a `take` of a contained stack hands over (`jeans`), for the host to put it in the hand. Only on `take` of a contained item. */
  itemType?: string
  /** False when the interaction cannot be used right now (see `reason`). `world.target` skips these unless `includeUnavailable`. */
  available: boolean
  /** Locale key explaining why it is unavailable (`requires_open`, `no_power`, `locked`, `already_lit`, `needs_ignition`, `turn_on_first`); `world.t(reason)` is the text. */
  reason?: string
  act(actor?: string): boolean
}

/** Options of `world.target`. */
export interface TargetOptions {
  /** Meters from the eye (default 1.8). */
  reach?: number
  /** Half angle of the view cone, radians (default 0.45). */
  cone?: number
  /** Only candidates for which this returns true are considered. */
  filter?: (interactable: Interactable) => boolean
  /** Only candidates whose `kind` is in this list are considered. */
  kinds?: Action['do'][]
  /** Also consider interactions that are not available right now (default false). */
  includeUnavailable?: boolean
}

/** Options of `world.colliders`. */
export interface ColliderOptions {
  /** Union overlapping or adjacent boxes of the same object into fewer OBBs (never loses coverage). Default false. */
  merge?: boolean
  /** Largest gap between two boxes, meters, that still counts as adjacent when merging (default 0.02). */
  gap?: number
  /** Extra volume a merge may add, as a fraction of the real union (default 0.1). */
  slack?: number
}

/** World-space solid collider (OBB on the floor plane plus a height range). */
export interface WorldCollider {
  id: string
  object: string
  cx: number
  cz: number
  hw: number
  hd: number
  ry: number
  y0: number
  y1: number
}

export interface ActiveEmitter {
  id: string
  object: string
  kind: EmitterKind
  pos: Vec3
  dir: Vec3
  size: number
  /** Meters a water stream falls before it hits something; omitted = until the floor. */
  reach?: number
  /** The bowl it lands in (`EmitterSpec.bowl`); omitted = open floor. */
  bowl?: EmitterBowl
  /** 0..1. */
  intensity: number
}

export interface SeatResult {
  /** World-space eye position and facing for the camera. */
  eye: Vec3
  yaw: number
  pose: SeatPose
}

export interface WorldObject {
  id: string
  spec: ObjectSpec
  transform: Transform
  /** Part t values right now (0..1). */
  parts: Record<string, number>
}

export interface World {
  /** Adds an object. `id` must be unique; returns it. */
  add(id: string, spec: ObjectSpec, transform: Transform): WorldObject
  remove(id: string): void
  get(id: string): WorldObject | undefined
  objects(): WorldObject[]

  /** Advance animations, sway, fuel, water and effects by `dt` seconds. */
  update(dt: number): void

  /** Every interaction in world space, with current labels. */
  interactables(): Interactable[]
  /** Best interaction for an eye looking along yaw/pitch (radians, yaw 0 = -z), within reach. */
  target(eye: { x: number; y: number; z: number; yaw: number; pitch: number }, options?: TargetOptions): Interactable | null
  act(interactableId: string, actor?: string): boolean

  /** Parts */
  partT(objectId: string, partId: string): number
  setPart(objectId: string, partId: string, target: number, instant?: boolean): void

  /**
   * Turn a device on or off without an interaction (same effects and events as the toggle: part, `device` event, `no_power` message).
   * Nothing happens (false) for an unknown device; setting the state it already has is a quiet `true`.
   */
  setDevice(objectId: string, deviceId: string, on: boolean): boolean
  /** Same for a fixture (tap, shower, flush). */
  setFixture(objectId: string, fixtureId: string, on: boolean): boolean
  /** Same for a burner; turning on a burner that needs ignition lights it (needs fuel). */
  setBurner(objectId: string, burnerId: string, on: boolean): boolean
  /**
   * Largest t in [0, 1] whose swept area stays clear. `blocked(x, z)` gets world coordinates. The world clamps the part to it.
   * Call once after adding objects next to walls.
   */
  fitSweep(objectId: string, partId: string, blocked: (x: number, z: number) => boolean): number

  /** Containers */
  contents(objectId: string, containerId: string): Array<ItemStack | null>
  accessible(objectId: string, containerId: string): boolean
  take(objectId: string, containerId: string, slot: number, actor?: string): ItemStack | null
  put(objectId: string, containerId: string, stack: ItemStack): number | null
  /** World-space position of a slot right now (follows drawers and doors). */
  slotPosition(objectId: string, containerId: string, slot: number): Vec3

  /** Power */
  power: {
    grid: boolean
    setGrid(on: boolean): void
    /** The building's main breaker (the service entrance's, after the meter): off, no device of the building is powered whatever the grid and the circuits. Default on. */
    readonly main: boolean
    setMain(on: boolean): void
    setBreaker(circuit: string, on: boolean): void
    breaker(circuit: string): boolean
    isPowered(objectId: string, deviceId: string): boolean
    isOn(objectId: string, deviceId: string): boolean
    /** Socket a device ended up plugged into (`objectId:socketId`) or null. */
    pluggedInto(objectId: string, deviceId: string): string | null
    channel(objectId: string, deviceId: string): number
  }

  /** Fuel */
  fuelLevel(objectId: string, fuelId: string): number
  isLit(objectId: string, burnerId: string): boolean

  /** Water */
  water: {
    /** Default tank of the building (used by fixtures with `tank: 'auto'`). World-wide id `objectId:tankId`. */
    setDefaultTank(tankId: string | null): void
    level(tankId: string): number
    refill(tankId: string, liters: number): number
    setRain(mmPerHour: number): void
    isFlowing(objectId: string, fixtureId: string): boolean
  }

  /** Seats */
  sit(objectId: string, seatId: string, actor?: string): SeatResult | null
  stand(actor?: string): Vec3 | null
  seatOf(actor?: string): { object: string; seat: string } | null

  /** Soft volumes: an actor at `pos` with `radius` moving at `vel` pushes nearby soft volumes. Never blocks. */
  push(pos: Vec3, radius: number, vel: Vec3): void
  /** Current swing of a soft volume: rotation around the anchor line, radians, x (front/back) and z (sideways). */
  sway(objectId: string, softId: string): { ax: number; az: number }
  setWind(x: number, z: number): void

  /** Effects the host should draw now. */
  emitters(): ActiveEmitter[]

  /** Mirrors facing `eye` within `maxDistance`, nearest first (world ids `objectId:mirrorId`). */
  mirrors(eye: Vec3, maxDistance?: number, count?: number): Array<{ id: string; center: Vec3; normal: Vec3; w: number; h: number; distance: number }>

  /** Solid colliders in world space (OBB on the floor plane plus height range). Soft volumes never appear here. */
  colliders(options?: ColliderOptions): WorldCollider[]

  /** Damage */
  /** @deprecated Use the destruction SDK (`@adatechnology/game-destruction`). */
  damage(objectId: string, target: string, amount: number, kind?: string): { hp: number; destroyed: boolean } | null
  hp(objectId: string, target: string): number | null

  /** Localized text. */
  t(key: string, vars?: Record<string, string | number>): string
  setLocale(locale: string): void

  /** The water of a basin with a trap (`BasinSpec.drain`, a toilet's bowl) of an object: the world keeps it, so a save keeps the clog and what is in the bowl. */
  drain(objectId: string, basin: string): BasinDrain | undefined

  /** Plain JSON state (parts, contents, power, fuel, water, seats, the basins' drains) for saves and LAN sync. */
  serialize(): WorldState
  load(state: WorldState): void
}

export interface WorldState {
  version: 1
  objects: Record<string, { parts: Record<string, number>; contents: Record<string, Array<ItemStack | null>>; devices: Record<string, { on: boolean; channel: number }>; fuels: Record<string, { level: number; open: boolean }>; burners: Record<string, { on: boolean; lit: boolean }>; tanks: Record<string, number>; fixtures: Record<string, boolean>; hp: Record<string, number>; drains?: Record<string, BasinDrainSave> }>
  grid: boolean
  /** The main breaker (`World.power.main`); absent in a state saved before it existed, read as on. */
  main?: boolean
  breakers: Record<string, boolean>
  seats: Record<string, { object: string; seat: string }>
  defaultTank: string | null
}
