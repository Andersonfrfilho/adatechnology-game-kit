import type { AnimationClipSpec } from './animation'
import type { AudioSink } from './audio'
import type { HostBodySounds } from './foley'
import type { BlastShoveOptions } from './blast-shove'
import type { BusySink } from './busy'
import type { ModuleBench, ModuleControl, ModuleLayer, ModuleMetric } from './bench'
import type { CarryHands, DestructibleSpec, GroundLoss, Vec3 } from './destruction'
import type { DestructibleImpl } from './impact'
import type { BodyGesture, ItemControls, ItemTool, KnobTurn } from './item-controls'
import type { EnvironmentBus } from './environment'
import type { HostSolid } from './footprint'
import type { RainCover } from './rain-cover'
import type { EffectSink } from './effects'
import type { HandPose, HandSeat, HandTargets, HandTargetSource, HeldTool, HoldFrame, MuzzleSource, ToolHand } from './hands'
import type { GaitId, SurfaceId } from './foley'
import type { ContainerSpec } from './fluids'
import type { DeferredQueue, DeferredQueueOptions, FramePhase } from './frame'
import type { SealSpec } from './seal'
import type { WorkerCoordinator } from './workers'

/** An item that holds a liquid (a cup, a bottle, a fuel tank). `part` is the destruction part that is the container; a hole in it makes it leak. */
export interface ModuleItemFluid {
  container: ContainerSpec
  part?: string
  /** Item uses offered while held (`drink`, `pour`...). */
  uses?: string[]
  offset?: Vec3
}

/**
 * How an item shows being washed (`TestableItem.wash`): `dirt` draws the food left on it (0 clean to 1 caked), `foam` the foam scrubbed onto it (0 none to 1
 * covered). The host keeps both numbers and calls these on each change; the item draws them on the root its `build` returned.
 */
export interface ModuleItemWash {
  dirt?(root: unknown, dirt: number): void
  foam?(root: unknown, amount: number): void
}

/**
 * What an item spends a little of at each use (a bottle of dish soap, a bar of soap, a tube of toothpaste), the same shape as `ConsumableSpec` of game-items: the
 * host keeps what is left per item and takes a dose at each use (`ItemControlsHost.takeDose`).
 */
export interface ModuleItemConsumable {
  readonly form: 'bar' | 'liquid' | 'paste'
  readonly unit: 'g' | 'ml'
  /** What it holds when new, in `unit`. */
  readonly amount: number
  /** What one use takes, in `unit`. */
  readonly dose: number
  /** Kilograms of the packaging with nothing left; 0 for a bar. */
  readonly emptyKg: number
  /** Kilograms per litre of a liquid or paste; water's 1 when missing. */
  readonly density?: number
}

/** A closed container the player opens before eating or drinking it (a food tin, a drink can): the seal, and how the item looks open. */
export interface ModuleItemSeal extends SealSpec {
  /** Draws the item opened: gets the root `build` returned (the cut lid of a tin, the mouth of a can). */
  open?: (root: unknown) => void
  /** Shows what is left in it once open: `share` of what it held (0 eaten up), after each bite or sip. */
  contents?: (root: unknown, share: number) => void
  /**
   * The use (an `ItemUseDef` id, such as `unscrew`) a by-hand seal is opened with: it plays before the first bite or sip, the other hand turning the part
   * during its `turn` keys, and the item opens at its `open` key. Without it a by-hand seal opens at once on the way to the mouth (a pull tab).
   */
  openUse?: string
  /** Draws the part being opened mid-way: `turned` radians round its axis, `lift` 0..1 of the way off (a screw cap leaving its thread). */
  turn?: (root: unknown, state: { readonly turned: number; readonly lift: number }) => void
}

/**
 * What the item does in the hand when used and it holds no liquid (a pill taken, an apple eaten, a bandage put on, soap rubbed in): the hand use played (a `HandUseDef` id
 * of game-items, such as `eat_food`), whether it is spent at the end, and what it gives, already worked out by the catalogue (game-items `resolveUse`).
 */
export interface ModuleItemUse {
  readonly clip: string
  readonly consumes: boolean
  /** The effect the host applies at the end (`consume_nutrition`, `heal`, `stop_bleeding`, `clean_wound`, `wash`...), with its numbers. */
  readonly effect?: { readonly id: string; readonly params?: Readonly<Record<string, unknown>>; readonly satiety?: number; readonly hydration?: number }
}

/** A place on an item where a body sits or lies (a chair, a sofa cushion, a bed), in the item's own frame, the same shape as a `game-interactables` seat. */
export interface ItemSeat {
  id: string
  pose: 'sit' | 'lie'
  /**
   * The point of the surface the body rests on, under the hips (sit: the top of the cushion, the H-point) or under the pelvis (lie: the top of the mattress).
   * The host's body puts its own hip joint above it by its own build, so a seat never needs to know who sits on it.
   */
  pos: Vec3
  /** Facing of the body, relative to the item. */
  ry: number
  /** How far the backrest leans back from upright, radians (a car seat): the seated body leans back with it. Default 0, upright. */
  recline?: number
  /** Eye height above `pos`. Default 0.62 sitting, 0.18 lying. */
  eye?: number
  /** Where the body stands when it gets up. */
  exit: Vec3
  /** A point the body passes on its way to the seat (the doorway of a cabin): it walks to it first, then to the seat, instead of straight through what lies between. Default: straight. */
  entry?: Vec3
}

/**
 * A ladder on an item that a body climbs (the ladder out of a swimming pool, a loft ladder), in the item's own frame. The climber faces the ladder from `foot`, puts the feet
 * on the rungs in turn and the hands on the rails, and gets off at `exit` on top; the host drives the climb (`createLadderClimb` of game-player).
 */
export interface ItemLadder {
  id: string
  /** Where the climber's feet stand at the foot of the ladder, facing it (the floor of the pool under the water). */
  foot: Vec3
  /** The middle of each rung or tread between the rails, lowest first: the feet go on them in turn. */
  rungs: readonly Vec3[]
  /** Half the distance between the rails (the hands take them at this distance either side of the middle). */
  railHalfWidth: number
  /** The middle of the top of the rails (the bend over the edge): the highest hold of the hands. */
  grip: Vec3
  /** Where the feet stand once off the ladder on top (the deck past the edge). */
  exit: Vec3
}

/** A picture of an item for catalogues and inventories: a hand-made `svg`, or `render` to have the host draw the 3D model (camera angles in radians, `wear` 0 new, 1 worn, 2 ruined). */
export interface Thumbnail {
  svg?: string
  render?: true | { yaw?: number; pitch?: number; distance?: number; wear?: 0 | 1 | 2 }
}

/**
 * What an item sounds like when the hand works it, as names of sound sets the host knows (the kit's are `LEAF_FOLEY_SETS` and `PICKUP_CLASSES` of game-audio).
 * Everything is optional: without it the host picks by the material of the part.
 */
export interface ItemSounds {
  /** How it sounds picked up: `metal`, `plastic`, `glass`, `paper`, `fabric`, `wood`, `food`. Default: by its heaviest material. */
  handling?: string
  /** The sound set of each leaf worked by hand, by part id, `*` for every other leaf: `car_door`, `car_trunk`, `fridge`, `microwave`, `drawer`, `wood_door`, `metal_door`. */
  leaves?: Readonly<Record<string, string>>
  /** The sound id of opening its seal (`can_open`, `bottle_open`). Default: a metal seal is a can, any other a screw cap. */
  open?: string
  /** The sound id of each use while it is held (`drink`: `drink_gulp`, `eat`: `eat_chew`), played over and over while the use lasts. */
  uses?: Readonly<Record<string, string>>
}

/** One thing a module can put in the test room (or any viewer): a toy car, a chair, a pistol on a table. */
export interface TestableItem {
  /** snake_case id, unique inside the module. */
  id: string
  /** Display name, already translated for the locale passed to `TestableModule.items`. */
  name: string
  /**
   * Builds the 3D object: `THREE` is the host's three.js namespace, the result is its `Object3D` (origin at the centre of the footprint, on the
   * floor, front facing +z). The contracts package does not depend on three.js, so both are `unknown` here; the host narrows them.
   */
  build: (THREE: unknown) => unknown
  /** Destruction spec for the default destruction world. A module that owns its destruction gives `impl` instead (or as well). */
  spec?: DestructibleSpec | ((root: unknown) => DestructibleSpec)
  /** The module's own destruction: parts, hits and state are its business. The world hosts it next to its own objects. `id` is the object id the host gives it: `DestructibleImpl.id` must be that id. */
  impl?: (root: unknown, id: string) => DestructibleImpl
  fluid?: ModuleItemFluid
  /** The item stands on its base (a cup, a bottle, a jar, a plate; `standsUpright` of game-items): a hand carries it upright, its +y along the thumb. */
  upright?: boolean
  /** A long bar held in two hands (a broom, a spear): how far along it (m) the support hand closes from the working one (`ItemDef.supportGrip`). */
  supportGripDistance?: number
  /** The item is a sealed container: it is opened first (with a tool or by hand), and a breach may spoil it (`SealSpec`). */
  seal?: ModuleItemSeal
  /** The item is used up in the hand without a liquid (eaten, taken, applied): the hand use and what it gives. */
  use?: ModuleItemUse
  /** How the item shows being washed (`ModuleItemWash`): the food left on it and the foam scrubbed onto it. */
  wash?: ModuleItemWash
  /**
   * The goods catalogue id the item stands for (`cup` for the items module's `item_cup`): the host finds the item by it when a piece hands one over or a use asks
   * for one, so two items whose names end the same (`coffee_cup`, `target_steel_plate`) are never taken for it.
   */
  catalogId?: string
  /** What one use spends of it (`ModuleItemConsumable`): dish soap out of the bottle at each wash. Absent: using it spends nothing (a sponge). */
  consumable?: ModuleItemConsumable
  /**
   * What the object does beyond being opened, taken, pushed or sat on (a TV, a tap, a washing machine, a bin): the module's own controls of the object the host
   * built from `build` (`root`) under `objectId`. The host lists them in its action menu and advances them every frame. Absent: the object has none.
   */
  controls?: (root: unknown, objectId: string) => ItemControls
  /** The item is also a weapon the player can equip: an id of the arsenal in use. */
  weapon?: string
  /** What the item works as for an object's uses (a plunger for a clogged toilet): the host hands it on with the hand (`ControlledHand.tools`). */
  tools?: readonly ItemTool[]
  /** What the item is in the catalog (weight, size, volume), for a bag to weigh and fit it; without it the host measures the built object. */
  physical?: { weightKg: number; size: readonly [number, number, number]; litres?: number }
  /** Use animations this item brings (a pistol `reload` moves `mag`; a car door `open` rotates `door_l`). */
  animations?: AnimationClipSpec[]
  /** Can be grabbed and thrown. */
  movable?: boolean
  /** A big piece that stands on the floor (a sofa, a wardrobe, a fridge) and can be pushed by leaning on it. Default false: what goes in the hand is grabbed, never pushed. */
  pushable?: boolean
  /** A thing on wheels (a shopping cart, a wheelbarrow): taken by its handle and pushed along, never lifted off the floor. It is pushable, and `grab` starts the push. */
  wheeled?: boolean
  /** Where a body sits or lies on it: the host can seat the player there. */
  seats?: readonly ItemSeat[]
  /** Ladders on it a body climbs (`ItemLadder`, in the item's frame): the host lets the player climb them. */
  ladders?: readonly ItemLadder[]
  /**
   * The ground the item is set into, in its own frame (a swimming pool dug into the lot): the host's terrain opens each pit under it where it is laid, so nothing of the
   * floor is drawn over it, and fills it again when the item goes.
   */
  pits?: readonly GroundExcavation[]
  /** What it sounds like in the hand (picked up, opened, used) and the sound set of its doors and lids. */
  sounds?: ItemSounds
  /** Building it takes a noticeable time (a vehicle, a district): the host's catalogue shows its loading indicator while it spawns one. `true`, or the text to show. */
  slow?: boolean | string
  /**
   * A picture of the item for menus, search results and the label of the aimed item: the URL of an image (an SVG silhouette is drawn in the text colour, so give it one colour with
   * the tones as opacity) or the SVG markup itself (starts with `<svg`). Optional: an item without one shows its name only.
   * The room draws it as a CSS mask, so a URL on another origin needs CORS headers (or must be same-origin), and the host must trust the URL: it is loaded as given, not sanitized.
   */
  thumbnail?: string
  /** Author and licence of the thumbnail, shown as the tooltip of the picture in the inspector (e.g. `Skoll, CC BY 3.0`). */
  thumbnailCredit?: string
}

/** A scripted check a module brings: the host calls `run` with its own context (the test room passes a `ScenarioContext`). */
export interface ModuleScenario<Context = unknown> {
  id: string
  name: string
  run(context: Context): void | Promise<void>
}

/** Where one item goes when the host sets the module's area up. */
export interface AreaPlacement {
  /** Id of an item of the module. */
  item: string
  /** World position of the item origin (centre of the footprint, on the floor). */
  position: Vec3
  rotationY?: number
  /** Things placed on it rest on its top (a counter, a shelf board): half size on x and z around `position`, and the height of the top. */
  surface?: { halfSize: [number, number]; height: number }
  /** Starts still: no physics until it is grabbed, hit or pushed. For props laid side by side that would otherwise nudge each other off. */
  asleep?: boolean
  /**
   * Held where it is put, with no physics of its own, whatever the item says: a piece hung on a wall (a wall cabinet the catalogue lets fall when it stands
   * free). It still takes hits and breaks; what breaks off it falls.
   */
  fixed?: boolean
  /** Starts this dirty, 0 clean to 1 caked: a plate left in the sink with food on it (`TestableItem.wash`). */
  dirt?: number
}

/** A rectangle of the floor made of something else: `rect` is `[x0, z0, x1, z1]` in world metres, `surface` a ground profile id of the host. */
export interface GroundZone {
  readonly rect: readonly [number, number, number, number]
  readonly surface: string
  /** Sign a renderer lays on the front edge of the zone (the side of +z). */
  readonly label?: string
  /**
   * Height of the zone's ground in metres over the untouched surface (0 when not given: the zone does not move the ground). The floor, what is dug in it and the host's
   * physics all read this one value. The cell the zone ends in holds the slope down to its neighbour, so a step is as wide as the host's terrain cell.
   */
  readonly level?: number
  /** Level at the far end of the `along` axis (`level` at the near one, the rectangle's least coordinate), falling linearly between: a ramp. Needs `level`. */
  readonly levelTo?: number
  /** Axis the level falls along; the rectangle's longer side when not given. */
  readonly along?: 'x' | 'z'
}

/**
 * Ground dug away on purpose (a trench, a footing's pit, a box's pit): a real hole in the floor, to `depth` metres under the untouched surface. A trench whose
 * bed falls along it gives `toDepth` at the far end of its `along` axis (`depth` at the near one, the rectangle's least coordinate).
 */
export interface GroundExcavation {
  readonly rect: readonly [number, number, number, number]
  readonly depth: number
  readonly toDepth?: number
  readonly along?: 'x' | 'z'
  /**
   * Water the pit holds (a swimming pool): `level` metres under the untouched surface, of `liquid` (a fluids id, default `water`). The host's ground answers it as water (a body
   * wades in it, a blow splashes on it); the piece that lines the pit draws it.
   */
  readonly water?: { readonly level: number; readonly liquid?: string }
}

/** What the floor is made of. `surface` is a ground profile id (`lawn`, `road`, `concrete_slab`, `tile_floor`...); a host that does not know it uses its default. */
export interface GroundLayout {
  readonly surface: string
  /** Later zones over earlier ones. */
  readonly zones?: readonly GroundZone[]
  /** What is dug in the ground (a construction's open trenches and pits): the host's terrain opens them, and closes them when a later layout leaves them out. */
  readonly excavations?: readonly GroundExcavation[]
}

/** How the host sets the module's area up: what goes where, and where the camera starts. */
export interface ModuleArea {
  placements: AreaPlacement[]
  /** `stands`: the player is put there and sees from the eyes of their own body, with what it holds; left out, the camera stays at `eye` itself until they move, without a body that is not at that height. */
  view?: { eye: Vec3; target: Vec3; stands?: boolean }
}

/**
 * What the player did with the tool in hand, as the host reports it. A tool event names the `hand` whose tool it is when the player holds one in each (`HostTool.offHand`): `L` for the
 * left; absent is the right, the hand of a tool held alone. A `tool` event with `hand: 'L'` puts the left hand's tool in it, and one with an empty `weapon` lets the left hand go. Hosts emit what they support; modules ignore what they do not need. The
 * names are of a tool's cycle, not of a firearm: a nail gun, a chainsaw or a hose has modes, faults and a safety too.
 */
/**
 * Seconds from the start of a blow at which its strike starts, its impact lands and its recovery begins: the events of the body clip it plays (`clipPhases` of game-characters-people);
 * `end`, when the body knows it, the second it is back on its guard (the clip's end), which a fighter's next blow chains from (`createStrikeChain` of game-player).
 */
export type BlowPhases = { readonly strike: number; readonly impact: number; readonly recover: number; readonly end?: number }

/** Whose arms a reach is tried on (`ModuleHost.trialReach`): the ones drawn in the view, or the body's. */
export type ReachTrialOf = 'drawn' | 'body'

/** Where a tried reach brings each hand (`ModuleHost.trialReach`), and, from a body, where its shoulder joints are in that pose (world space): a blow tried at its impact swings about them. */
export type ReachTrial = Readonly<Partial<Record<ToolHand, HandPose>>> & {
  readonly shoulders?: Readonly<Partial<Record<ToolHand, Vec3>>>
  /** The chest in that pose, world space (`HoldFrame.chest`): a blow tried at a moment of it (`HandStrike.at`) lends the frame its hands ride then. */
  readonly chest?: HandPose
  /** Where the first person's eye is in that pose, world space: it goes with a blow's turn and step only in part, so the chest does not say it. Absent, it stays where it is. */
  readonly eye?: Vec3
  /** The middle of the head in that pose, world space: the ball of `BodyClearance` a tool keeps out of, which turns and nods on the chest through a blow. Absent, it stays where it is on the chest. */
  readonly head?: Vec3
  /** Where each elbow went round the line from its shoulder to its wrist in that reach (radians, `HandStrike.swivel`). Absent, arms that do not say. */
  readonly swivel?: Readonly<Partial<Record<ToolHand, number>>>
}

export type HostEvent =
  /** The tool is put in hand; `duration` is the seconds the rule takes to ready it (absent: no draw time). */
  | { type: 'tool'; weapon: string; duration?: number; hand?: ToolHand }
  /** `shots` are projectiles (a shotgun shell is many), `rounds` the cartridges spent (a burst is several). */
  | {
      type: 'shot'
      weapon: string
      shots: number
      recoil: [number, number]
      rounds?: number
      mode?: string
      suppressed?: boolean
      /**
       * Where the muzzle is in the world and where it points, for a shot the viewer sees from outside (another player, the third-person camera). A module
       * then shows the shooter's flash and casing through `host.effects`. Absent for the player's own shot, which the weapon in the hands already draws.
       */
      origin?: Vec3
      direction?: Vec3
      hand?: ToolHand
    }
  /** The trigger was pulled, the round was spent and nothing left the tool (a dud cartridge): no projectile, no recoil. */
  | { type: 'misfire'; weapon: string; hand?: ToolHand }
  /** `kind` is how the rule reloads (`tactical`, `empty`, `one_by_one`); `duration` the seconds of the whole reload, on `start`. */
  | { type: 'reload'; weapon: string; phase: 'start' | 'end'; kind?: string; duration?: number; /** On `start` of a reload round by round: how many go in. */ rounds?: number; hand?: ToolHand }
  | { type: 'empty'; weapon: string; hand?: ToolHand }
  | { type: 'mode'; weapon: string; mode: string; hand?: ToolHand }
  | { type: 'fault'; weapon: string; fault: string; hand?: ToolHand }
  | { type: 'clear'; weapon: string; fault: string; phase: 'start' | 'end'; duration?: number; hand?: ToolHand }
  | { type: 'safety'; weapon: string; on: boolean; hand?: ToolHand }
  /** The hammer of a revolver is thumbed back (`cocked`) for a single-action shot, or let down by hand. */
  | { type: 'hammer'; weapon: string; cocked: boolean; hand?: ToolHand }
  /** The action works between shots (a pump, a bolt); `duration` is the seconds of the cycle, on `start`. */
  | { type: 'cycle'; weapon: string; phase: 'start' | 'end'; duration?: number; hand?: ToolHand }
  /**
   * The tool in hand makes one of its motions (a shovel's `dig` or `swing`, an axe's chop): the module that draws it moves it through it for `duration`
   * seconds, the hands on it following, in the first-person view and on the body alike. A blow played with a body clip carries that clip's `phases`, so the tool strikes on the body's beat.
   */
  | { type: 'motion'; weapon: string; motion: string; duration: number; hand?: ToolHand; phases?: BlowPhases }
  /** A step of a longer phase (a reload's magazine out, magazine in, charge), at the moment the rule reaches it. */
  | { type: 'stage'; weapon: string; stage: string; hand?: ToolHand }
  /** One more round went into the tool while it loads round by round. */
  | { type: 'feed'; weapon: string; hand?: ToolHand }
  /**
   * A throwable with a timer fuse is cooked: the trigger pulls the pin (`start`, `fuse` is the whole fuse), releasing throws it with what is left of
   * the fuse (`throw`), and holding past the fuse sets it off in the hand (`burst`, `fuse` 0). One lit by hand (a molotov's rag) first has `light` (the off hand lights it, `fuse` the
   * seconds that takes) and `start` when it catches; let go before that, `out`: the lighting stops and nothing is thrown.
   */
  | { type: 'cook'; weapon: string; phase: 'light' | 'out' | 'start' | 'throw' | 'burst'; fuse: number; hand?: ToolHand }
  /** An accessory went on (`fit`), came off (`remove`) or broke (`break`) at `mount`; `duration` is the seconds the work takes, on `fit` and `remove`. */
  | { type: 'attachment'; weapon: string; action: 'fit' | 'remove' | 'break'; attachment: string; mount: string; duration?: number; hand?: ToolHand }
  /** A light or a laser was turned on or off. */
  | { type: 'toggle'; weapon: string; attachment: string; on: boolean; hand?: ToolHand }
  /** The stock was folded or slid in (`collapsed`) or opened (`extended`); `kind` is how it moves (`fold`, `retract`), `duration` the seconds it takes. */
  | { type: 'stock'; weapon: string; state: 'collapsed' | 'extended'; kind?: string; duration?: number; hand?: ToolHand }
  /** The weapon in hand changed between the main weapon and the one under its barrel (`on`: the under-barrel one is in use); `duration` is the seconds of the switch. */
  | { type: 'underbarrel'; weapon: string; on: boolean; duration?: number; hand?: ToolHand }
  /**
   * Something blew up: a thrown or launched explosive, a charge, or a part of the world (a fuel barrel); `source` is the weapon or the object, `cause` what set it off.
   * `explosive` is the id of the explosive when there is one (`m67`, `c4`, `fuel_barrel`): the host picks the blast by it.
   */
  | {
      type: 'explosion'
      source: string
      point: Vec3
      energy: number
      radius: number
      cause: string
      explosive?: string
      /** Kilograms of TNT equivalent of the charge, when the explosive says it: the blast wave that pushes bodies is read from it (`knockOf`). */
      tnt?: number
      /** Inside this radius (metres) the blast is lethal to a body it reaches. */
      lethalRadius?: number
    }
  /**
   * With a tool in each hand, the tool of `hand` is put away against the body (`on`) to free that hand for the other tool, or taken back in hand; `duration` is the seconds the move takes.
   */
  | { type: 'stow'; weapon: string; on: boolean; duration?: number; hand?: ToolHand }
  /**
   * A weapon put away on the body (`on`) in the place that takes it (`slot`: `hip` a holster, `back` across the back, `sling` hanging on its sling; `ground` tossed to the floor)
   * while the hands do something else, or taken back in hand. A module that draws weapons draws it there (`ModuleHost.bodySlot`) until it comes back. With `seconds` the move is
   * seen: the weapon goes from `from` (the weapon hand on its grip as it leaves the hand) to the slot in that time, the hand on it, and comes back the same way.
   */
  | { type: 'holster'; weapon: string; slot: string; on: boolean; from?: HandPose; seconds?: number }
  /** The player crouched or stood up, or the camera mode changed; read the new state with `host.player()`. */
  | { type: 'player' }
  /**
   * A foot of the player's body touched the ground, at the frame the body's walk puts it down (the host's avatar, or the host's own stride without one):
   * `surface` is what is under it. A module that owns the footsteps (their sound and their noise) steps on this instead of its own timer.
   */
  | { type: 'footfall'; foot: 'left' | 'right'; surface: SurfaceId; gait: GaitId; position: Vec3 }

/** The tool in hand as the host sees it. */
export interface HostTool {
  weapon: string
  category: string
  ammo: number
  capacity: number
  reserve: number
  reloading: boolean
  /** A round is in the chamber; false with the tool empty or its stroke still owed. Absent for a tool with no chamber. */
  chambered?: boolean
  mode?: string
  /** The fault the tool is stuck with, if any. */
  fault?: string
  safety?: boolean
  /** 0..1 */
  heat?: number
  /** What is on the tool (factory parts included): the accessory, where it sits, and whether a light or laser is on. */
  attachments?: readonly HostToolAttachment[]
  /** Where the stock is, for a tool with one that folds or slides. */
  stock?: 'collapsed' | 'extended'
  /** True while a suppressor is on: the shot sound is the muffled one. */
  suppressed?: boolean
  /** True while the trigger and the reload go to the launcher under the barrel. */
  underbarrelActive?: boolean
  /**
   * True while the tool is put away against the body (tucked in the belt, under the arm) to free its hand for the tool in the other hand: a magazine changed with the free hand, with a
   * tool in each hand. It does not fire then; the host says when it goes and comes back with a `stow` event.
   */
  stowed?: boolean
  /** Kg: the tool with what is on it. */
  mass?: number
  /** Seconds to bring the tool to the sights, with what is on it. */
  aimSeconds?: number
  /** The hands a melee weapon is swung in (`WeaponState.hands`): 1 holds a two-handed tool in the working hand alone, at the base of its handle. Absent for anything else. */
  hands?: 1 | 2
  /** How far a throw is wound up or a bow drawn while its button is held, 0..1 (hold to charge): the body shows it. Absent when nothing is charging. */
  charge?: number
  /** How far a double-action pull has gone, 0..1 at the shot (a revolver turns its cylinder and draws its hammer back by it); absent with none on its way. */
  pulling?: number
  /**
   * The tool in the left hand when the player holds one in each (a pistol in each hand): its own rounds, reload and state. Absent with one tool, which is in the right hand. A tool
   * in each hand is held out, never brought to the eye: the second button pulls the left one's trigger instead.
   */
  offHand?: HostTool
}

export interface HostToolAttachment {
  readonly id: string
  readonly mount: string
  readonly integral?: boolean
  readonly on?: boolean
}

/** What a module asks of the tool in hand (accessories, stock, the launcher under the barrel, how it is held). The work takes the seconds the rule gives it and shows as host events. */
export type ToolCommand =
  | { readonly type: 'fit'; readonly attachment: string; readonly mount?: string }
  | { readonly type: 'remove'; readonly attachment: string }
  | { readonly type: 'toggle'; readonly attachment: string }
  | { readonly type: 'stock'; readonly state: 'collapsed' | 'extended' }
  | { readonly type: 'underbarrel'; readonly on: boolean }
  /** The action was worked by hand: the round in the chamber left the tool. */
  | { readonly type: 'rack' }
  /** The bolt was left behind by hand, in the notch of its handle (true), or let go home from there (false). */
  | { readonly type: 'hold_open'; readonly on: boolean }
  | { readonly type: 'stance'; readonly aiming?: boolean; readonly supported?: boolean; /** One hand on it, the other free or busy. */ readonly oneHanded?: boolean; /** How far off the aim an arm that shakes sends the rounds, degrees. */ readonly unsteadyDeg?: number; /** Whose tool; default the right hand's. */ readonly hand?: ToolHand }
  /** The hand lets go of its tool: a reload under way stops where it got to. */
  | { readonly type: 'let_go'; readonly hand?: ToolHand }

/** `ok`, or why nothing happened (the rule's refusal: `no_mount`, `interface`, `occupied`, `busy`...); `seconds` is how long the work takes. */
export interface ToolCommandResult {
  readonly ok: boolean
  readonly reason?: string
  readonly seconds?: number
}

/** The player as the host sees it. Generic: any game with someone walking around in a world has these. */
export interface PlayerState {
  /** World position of the player's feet, metres. */
  readonly position: Vec3
  /** Radians around the vertical axis; 0 looks down -z. */
  readonly yaw: number
  /** Radians up (positive) or down (negative). */
  readonly pitch: number
  readonly crouching: boolean
  /** Horizontal speed in metres per second. */
  readonly speed: number
  readonly running: boolean
  /** The radius (metres) of the body the player walks in, when the host's physics gives it one: what a module's bodies meet. */
  readonly radius?: number
  /** How the camera follows the player (`first`, `shoulder`...); the ids are the host's. */
  readonly cameraMode: string
  /**
   * The hand the host has taken off the tool for a gesture of its own now (a take from the floor, a control worked): a bow's drawing hand away, the bow hangs from its bow hand at
   * the side. Absent or null, both hands are the tool's.
   */
  readonly handAway?: ToolHand | null
}

/** An item a module's object hands over to the player (a pair of jeans taken out of a wardrobe), for `ModuleHost.takeInHand`. */
export interface HostTakenItem {
  /** Catalogue id of the item (`ItemDef.id` of the goods catalogue): the host keeps one catalogue entry per id. */
  readonly itemId: string
  /** Its name, already translated. */
  readonly name: string
  /** Where it was taken from, world space: the host makes it an object there and the hand closes on it. */
  readonly position: Vec3
  /** Draws it with the host's `THREE` (origin at the centre of its footprint, on its base), as `TestableItem.build`. */
  readonly build: (THREE: unknown) => unknown
  /** What it weighs and measures (as `TestableItem.physical`); without it the host measures the drawing. */
  readonly physical?: { readonly weightKg: number; readonly size: readonly [number, number, number] }
  /** Hands it is carried with (the hands and holster rule decides what the weapon does). */
  readonly hands: CarryHands
}

/** A gesture of the player's hand on something a module moves itself (`ModuleHost.gesture`): a light switch, a gate's latch, a curtain, a drawer's pull. */
export interface HostGesture {
  readonly gesture: BodyGesture
  /** World point the hand goes to, now (asked every frame while the hand travels). */
  at(): Vec3
  /** The hand got there: the module works the thing now. */
  onAct(): void
  /** How the knob of a `turn` turns, world space (`KnobTurn`), asked as the gesture starts (the knob's way before it is worked): the hand turns with it. Absent, a quarter turn of the hand. */
  turn?(): KnobTurn | null
  /** World point the other hand is braced on, flat, while this one works (the face an arrow is pulled out of); absent, the other hand keeps what it does. */
  brace?(): Vec3
  /** World point the hand carries what it took to once the act is done (the quiver); absent, the hand comes back to rest. */
  carryTo?(): Vec3
  /** The hand's pose (world space) from the act's start while it holds the thing, then null once it let go of it where it is kept or the gesture stopped: the thing goes with the hand. */
  carry?(hand: HandPose | null): void
  /**
   * The line of a shaft the hand closes round (an arrow taken by its middle), world space, a unit vector, asked every frame: the hand comes to it turned so that the shaft runs
   * through its fist (`HAND_FIST`, the hollow on `at`). Absent, the hand comes to `at` as the gesture turns it.
   */
  shaft?(): Vec3
  /** What the hand holds now (an engine-side host's three.js object), null while it holds nothing: the fingers close on it as on any held thing. */
  held?(): unknown
  /**
   * The line what the hand carries is put on where it is carried (an arrow onto a bowstring), world space, a unit vector, asked every frame: the hand arrives a fist round that line, its
   * hollow (`HAND_FIST`) on `carryTo`, the hand's z (`HandPose`: toward the little finger) this way, so that what it holds comes out the right way round. Null or absent, the hand
   * arrives turned as it rests.
   */
  carryAlong?(): Vec3 | null
}

/** A leaf a module moves itself, for the host's hand (`ModuleHost.reachFor`). */
export interface HostReach {
  /** World point of the handle now. */
  handle(): Vec3
  /** World point of the hinge of a turning leaf: the host stands the player beside the free edge, clear of the swing. Left out, the player stands in front of the handle. */
  hinge?(): Vec3
  /** How long the hand stays on the handle after the grip, seconds (the module's swing). */
  readonly seconds: number
  /** The leaf comes toward the body (true) or goes away (false). Default true. */
  readonly pull?: boolean
  /** Locked or barred: the hand only shakes it. */
  readonly locked?: boolean
  /** The hand is on the handle. */
  onGrip?(): void
  /** How long the body may walk to the handle, seconds. Default the host's short step to a handle already at hand (a module that sends the body to a door from across its area gives more). */
  readonly walkSeconds?: number
  /** The body could not get to where the handle is taken from (something in the way, or the walk ran out): nothing was gripped. Without it the host grips from where the body stopped. */
  onMiss?(): void
}

export interface FrameOptions {
  /** Default `lateSimulate`, which is where every `onFrame` runs without options. */
  readonly phase?: Exclude<FramePhase, 'render'>
  /** Lower runs first inside the phase; ties keep the order of registration. Default 0. */
  readonly order?: number
}

/**
 * An extra view the host draws over its own, for a module that needs to see from somewhere else at the same time: a rear-view mirror, a side mirror, a reversing camera, a security
 * monitor. The host renders the scene from `camera` into `rect` after the main view, every frame, until the returned function is called.
 */
export interface ModuleView {
  /** A three.js camera the module moves itself every frame. Its aspect is set by the host to the rect's. */
  camera: unknown
  /** Where on the screen, as fractions of the canvas from its top-left corner (0..1). */
  rect: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
  /** Draws it left-right flipped, as a mirror shows the world. */
  mirror?: boolean
  /** Rounds the corners of the frame (a fraction of the shorter side, 0..0.5); 0 or absent is a plain rectangle. */
  rounded?: number
  /** Short label the host may print on the frame. */
  label?: string
  /** Renders it at this fraction of the canvas resolution (default 0.5): a mirror does not need full detail. */
  resolution?: number
}

export interface HostGraphics {
  hordeDetail(): 'auto' | number
  onChange(listener: () => void): () => void
  report(key: string, value: number): void
}

/**
 * What the host lends a module that brings its own presentation (a weapon in the hands, sounds, ejected casings). `THREE`, `scene` and `camera`
 * are the host's three.js namespace, scene and camera: `unknown` here because the contracts do not depend on three.js.
 */
/** A picture the host keeps small in a corner of the screen and opens large on a click (a photo of the real thing, with its author and licence). Texts are already translated. */
export interface CornerImage {
  readonly url: string
  readonly alt: string
  /** Author and licence, shown on hover and in the large view. */
  readonly credit?: string
  /** The page the picture comes from, linked in the large view. */
  readonly page?: string
}

/** A piece on the floor a module's bodies bump into (`ModuleHost.movables`): its box on the floor plane and its top, world metres. */
export type HostMovable = { readonly objectId: string; readonly minX: number; readonly minZ: number; readonly maxX: number; readonly maxZ: number; readonly top: number }

/** What a module's bodies do to a movable piece over `dt` seconds (`ModuleHost.shove`): the sum of their forces (newtons) along `direction` (unit, on the floor) and how many push. */
export type HostShove = { readonly direction: readonly [number, number]; readonly forceN: number; readonly pushers: number; readonly dt: number }

export interface ModuleHost {
  THREE: unknown
  scene: unknown
  camera: unknown
  locale: string
  /**
   * The player's working hand, their choice: 'R' for a right-handed player, 'L' for a left-handed one. Every animation of the hands has both versions and a module plays
   * the one of this hand (the weapon held left-handed, the item used in the left hand). A host that does not ask leaves it out: right-handed.
   */
  dominantHand?(): 'R' | 'L'
  /** Height of whatever things rest on at (x, z): the floor, a table, a counter. */
  groundAt(x: number, z: number): number
  /** Material id of the floor at (x, z) (`concrete`, `soil`, `wood_hard`...): what a dropped case or a footstep lands on. Optional; undefined where the host does not know. */
  surfaceAt?(x: number, z: number): string | undefined
  /** Replaces the floor layout of the host's terrain (zones of grass, road, paving, water...) when a module changes its lot or area. */
  setGround?(layout: GroundLayout): void
  /**
   * Follow the bowls the ground takes (a blast, a round): where, how wide and, as `depth`, how far under the untouched surface its floor is now. What lies buried under it (a house's
   * pipes) reads what the bowl reached. Returns the unsubscribe function. A host without a terrain leaves it out.
   */
  onCrater?(listener: (crater: GroundLoss) => void): () => void
  /** Runs a liquid out of a point of the world (a broken pipe) until the returned function is called. A host without liquids leaves it out. */
  addTap?(tap: HostTap): () => void
  /**
   * Puts a liquid of the host's liquids in an object the module draws and moves itself (the fuel in a molotov's bottle in the hand): the host draws it in `object` (a
   * three.js `Object3D`, its +Y the vessel's up and its origin the inner bottom centre) and keeps it on the object's pose every frame, so it levels as the object tilts.
   * The returned function takes it out. A host without liquids leaves it out.
   */
  holdLiquid?(object: unknown, liquid: HostLiquid): () => void
  tool(): HostTool
  /** The player now: where, which way, crouching, how fast and how the camera follows. A `player` event tells when crouching or the camera mode changes. */
  player(): PlayerState
  /** Follow the player's tool events. Returns the unsubscribe function. */
  on(listener: (event: HostEvent) => void): () => void
  /** Run every simulated frame with the frame's seconds (in the given phase, `lateSimulate` by default). Returns the unsubscribe function. */
  onFrame(update: (dt: number) => void, options?: FrameOptions): () => void
  /** Registers a deferred queue with the host's frame budget. Returns the function that takes it out. A host without a budget leaves it out. */
  defer?(queue: DeferredQueue, options: DeferredQueueOptions): () => void
  /**
   * Follow the host clearing its area (`clear()`, opening an area, running scenarios): everything the module put in the world on its own (not as items) is to be taken away or put back. Returns the
   * unsubscribe function. A host that never clears leaves it out.
   */
  onClear?(listener: () => void): () => void
  /**
   * Follow the host going back to its seeded start (before each scenario): the module's own random streams, seed counters and clocks are to go back to where
   * they began, so a scenario does the same whatever ran before it. Returns the unsubscribe function. A host that never resets leaves it out.
   */
  onReset?(listener: () => void): () => void
  /** Shows a picture small in a corner of the screen (opens large on a click), or takes it down with `null`. A host with no screen leaves it out. */
  cornerImage?(image: CornerImage | null): void
  /** Write a line to the host's behaviour log; `type` is the kind of entry (default `module_note`), so a module can log what a filter looks for (`sound`). */
  log(text: string, data?: Record<string, unknown>, type?: string): void
  /**
   * The player's graphics settings, for what a module draws on its own (a horde): `hordeDetail` is `auto` (the module's renderer adapts by itself) or the share of
   * its level-of-detail budget the player fixed, 0.1 to 1. `onChange` tells when it changes; `report` says what an adapting renderer draws now, so the settings
   * screen can show it (`hordeDetail`: the share in use). A host without graphics settings leaves it out.
   */
  graphics?: HostGraphics
  /**
   * Sets what the host lets a module tune on its tools, keyed by the id of the module's own control (`ModuleControl.id`) with the id of the option as the value; the tool in hand changes at once and the
   * ones taken later start that way. A host applies the ids it knows and ignores the rest. The test room knows `condition` (how worn the tools are) and `ammo_quality` (how good what they load is).
   */
  configureTool?(settings: Readonly<Record<string, string>>): void
  /** A paving the module laid on the ground (a sidewalk's slabs): its height at (x, z), 0 where none stands. The scorch and dirt marks lie on it. Returns how to take it away. */
  addPaving?(height: (x: number, z: number) => number): () => void
  /**
   * Adds a place the walking player cannot enter: `blocked(x, z, radius)` answers for a disc of the player's `radius` centred on the world point (x, z). A module with walls of its own (a house) uses it so the
   * player stops at them; the function is asked on every step, so it may follow a door that opens. Returns the function that takes it away. A host without a walking player leaves it out.
   * `solids` is the same obstacle as fixed boxes (asked every step, so it follows a door too): a host whose physics world holds bodies makes them bodies, so shots, debris, rays, vehicles and blasts meet
   * the obstacle as the player does, and the player is then stopped by the body, not by `blocked`; a host without such a world stops the player by `blocked`.
   * `from` is where the walker stands as it asks for a step: a blocker that moves (a person) can hold a walker that already touches it from going deeper and let every other step go; left out, nobody walks.
   */
  addBlocker?(blocked: (x: number, z: number, radius: number, from?: readonly [number, number]) => boolean, solids?: () => readonly HostSolid[]): () => void
  /**
   * Puts an item of the host's catalogue (from any loaded module, by its id) in the world as part of the scenery: it stays through the clears and the openings of areas, and shots, blows, blasts
   * and fire hit it like any item (a module's lamp rig standing on a real car of the fleet). Scenarios that start from a seeded world run without it, and it comes back after them. `rotationY` turns it about the vertical axis. Returns null while no loaded module has the item; `remove`
   * takes it away. A host without a catalogue leaves it out.
   * `carried`: the module holds it on the player's body (a shield) and moves its `root` before the physics steps (the `input` phase): it has no weight of its own, never stops the player or what the player fires, and stops all else. `other`: on another body's, where it stops what the player fires as well.
   * `letGo`: no hand holds it any more, and it falls like any item. `takeUp`: a hand has it again, as it is (its holes too).
   */
  addObject?(itemId: string, place: { readonly position: Vec3; readonly rotationY?: number; readonly carried?: boolean | 'other' }): { readonly objectId: string; readonly root: unknown; letGo?(): void; takeUp?(): void; remove(): void } | null
  /**
   * Lends the host the place of the hands for the tool in the module's hands (a weapon's grip and handguard): the host that draws the player's arms reads `source` every frame, after the
   * frame hooks have run, and puts the hands there. Pass null (or call the returned function) to let go. A host without arms leaves it out. `seat` is told where the hands ended
   * (`HandSeat`), so a tool rigid in the hand goes with a hand the arm could not bring all the way; the host then reads `source` again for the other hand. `held` answers the tool each hand holds as drawn
   * (`HeldTool`): the host's hands close their fingers and thumbs on it.
   */
  setHandTargets?(source: HandTargetSource | null, seat?: HandSeat, held?: HeldTool): () => void
  /**
   * Where the host's arms would bring each hand for `targets` now (world space, `HandPose`), the arms left as they were: on the target, or short of it or turned from it where the arm
   * stops as a person's does. A module asks it before the host reaches, so the tool it moves asks the hands only for what the arms give (a blow in two hands turns its tool by what
   * the working wrist cannot, instead of being turned by the host's `seat` after it, which swings the far end off the other hand). Null while the host's arms follow their own pose;
   * a host without arms leaves it out. `who`: `drawn` (default) the arms the player sees (the body's in the third person, the view's own in the first), `body` always the body's
   * (where a blow lands is decided on the body, so the hit is the same in both views).
   */
  trialReach?(targets: HandTargets, who?: ReachTrialOf): ReachTrial | null
  /** The phases of the body's attack clip `clipId` (`ATTACK_CLIPS` id), as the `motion` event of a blow of it carries them, before any blow asks it; null for a clip the body doesn't know. */
  strikePhases?(clipId: string): BlowPhases | null
  /**
   * Lends the host the muzzle of the tool the module draws in the hands: the host reads `source` at each shot and puts the tracer (and, unless the module draws one, the flash) there, at the
   * muzzle of the model and not at a guess in front of the eye. Pass null (or call the returned function) to let go. A host that draws no shot effects leaves it out.
   */
  setMuzzleSource?(source: MuzzleSource | null): () => void
  /**
   * The field of view, degrees vertical, the host draws `FIRST_PERSON_LAYER` with in first person (the lens of the tool in the hands); null goes back to the view's own. A host that draws
   * no first-person layer leaves it out.
   */
  setViewmodelFov?(degrees: number | null): void
  /** How much of the crosshair is seen, 0..1: a module whose weapon is aimed by its own sights puts it out while they are at the eye. A host without a crosshair leaves it out. */
  setCrosshair?(share: number): void
  /**
   * How far the shoulder view has come in for an aimed weapon, 0 (the wide view) to 1 (close over the shoulder): a module calls it while its weapon is brought to the eye. It changes nothing
   * in first person; a host with no shoulder view leaves it out.
   */
  setShoulderAim?(share: number): void
  /** Asked as a reload of `weapon` begins: whether it is filled all at once (a revolver with its speed loader) even where it can be loaded round by round. Null: as the rule has it. */
  setFullReload?(asks: ((weapon: string) => boolean) | null): void
  /** Asked as a reload or the putting on of an accessory begins, and as each round of a reload goes in: how many times slower than the weapon's own it goes (a body lying on its belly). Null: as the rule has it. */
  setBeltPace?(asks: ((work: 'reload' | 'accessory') => number) | null): void
  /**
   * Where the player's body holds a tool now (world space), in every view (the weapon is the body's own): `position` is the pocket of the right shoulder a stock rests on, `quaternion` turns
   * to the aim (-z the aim, x right, y up, as a camera). A module draws the tool there at its real size. Null for a host with no body (the module puts the same pocket under the camera's eye);
   * a host without a body leaves it out. With `hand: 'L'` it is the pocket of the left shoulder (the same frame mirrored), where a tool in the left hand is held. `reach` is the length
   * of that arm, so a module holds the tool where this body's hand gets to (a shorter arm holds it nearer).
   */
  holdFrame?(hand?: ToolHand): HoldFrame | null
  /**
   * Where the line of the aim (the crosshair) meets the world now, world space: the eye's ray in first person, the shoulder view's in third; a point at the host's reach along it when it
   * meets nothing. A module turns the bore of the tool in the hands onto it, so the barrel points at what the crosshair is on in every view and at every pitch (two guns converge on it).
   * A host with no crosshair leaves it out: the bore then stays parallel to the aim.
   */
  aimTarget?(): Vec3 | null
  /**
   * Where a place on the player's body that takes a weapon put away is now (world space; `hip`, `back`), or where the ammunition is carried (`pouchChest`: the plate carrier's magazine row,
   * `pouchBelt`: the pistol-magazine pouch on the belt, `pouchBag`: the dump bag at the hip; the top of what the pouch holds, where the hand closes on it): its origin just off the cloth,
   * `quaternion` the body's turn (+z its front, -x the weapon side, y up). `anchorR` and `anchorL` are the corners of the mouth, on the face: where an archer's draw hand brings the
   * string (the anchor), turned with the head. Null for a host with no body or a body without that place.
   */
  bodySlot?(slot: string): HandPose | null
  /**
   * Puts the player's hand on a leaf the module moves itself (a door of a house): the host plays the reach to `handle()`, calls `onGrip` when the hand is on it (the module then turns
   * the handle and swings the leaf), keeps the hand on `handle()` for `seconds` as it moves, and takes it back; the body pulls or pushes (`pull`) or shakes a locked one (`locked`).
   * `handle` answers the world point of the handle every frame. A host without a body leaves it out (the module then moves the leaf at once).
   */
  reachFor?(reach: HostReach): void
  /**
   * Plays a gesture of the player's hand (the free one, or the one that holds the thing for a `put_in` or a `pour`; CLAUDE.md §18) to `at()`, calls `onAct` when the hand is
   * there and takes it back. False when nothing was done: the hands are busy (another gesture, a push), no hand can (both hold something) or the body is down; the host has
   * told the player why, and the module does not work the thing. A host without a body leaves it out (the module then works the thing at once). A host with a body plays it with
   * `createGestureHands` of game-player.
   */
  gesture?(gesture: HostGesture): boolean
  /**
   * Puts in the player's hand an item a module's object hands over (a pair of jeans taken out of a wardrobe): the host makes it an object of the world at `position` and the hand
   * closes on it as on anything picked up, with its `hands` (one leaves the weapon in the other hand). Returns whether the hand took it. A host without hands leaves it out (the item
   * is then only gone from the object).
   */
  takeInHand?(item: HostTakenItem): boolean
  /** Asks the tool in hand to do something (see `ToolCommand`). A host without accessories leaves it out. */
  command?(command: ToolCommand): ToolCommandResult
  /**
   * Draws an extra view over the host's own (mirrors, a reversing camera). Returns the function that takes it away. A host that cannot draw more than one view leaves it out.
   */
  addView?(view: ModuleView): () => void
  /**
   * Takes over the main view with the module's camera (a vehicle's chase, cockpit or hood camera) until it is called again with null. The player's own camera comes back then. A host
   * that keeps its camera to itself leaves it out.
   */
  setViewCamera?(camera: unknown | null): void
  /**
   * Holds the walking player where it stands (true) or lets it walk again (false): the movement keys then belong to the module (a vehicle the player drives). Mouse look,
   * the panels and the room's other keys keep working. A host without a walking player leaves it out.
   */
  holdPlayer?(held: boolean): void
  /** True while a module holds the player (`holdPlayer(true)`): the keys then belong to that module, and another module's own keys (a weapon's accessories) stay out of its way. */
  playerHeld?(): boolean
  /**
   * The host's one way to sit or lie: a module that has seats of its own (the furniture of a house) hands them here, and the host poses the body, holds the walk,
   * limits the look and gets the player up at the seat's exit, animated. A host without a seated player leaves it out.
   */
  seating?: HostSeating
  /**
   * The ladders a module's own objects bring (the ladder of a house's swimming pool), in world space: the host lets the player climb them as it does an item's
   * (`TestableItem.ladders`). Each call replaces what the module handed before; an empty list takes them away. A host without a climbing body leaves it out.
   */
  setLadders?(ladders: readonly ItemLadder[]): void
  /** Lent only to a module that declares controls, layers or metrics. */
  bench?: ModuleBench
  /** The host's shared sound engine; a module that makes sound uses it when lent and stays silent (or brings its own) when not. */
  audio?: AudioSink
  /** The host's sounds of the bodies (swings and hits of blows), for a module whose bodies strike. A host without it leaves those silent. */
  bodySounds?: HostBodySounds
  /** The host's weather, light and ground; a module that reacts to rain, wind or night reads it. */
  environment?: EnvironmentBus
  /** What is roofed over in the host: houses, sheds and the like add their covers here, and the rain keeps off what they cover. A host that does not know leaves it out. */
  rainCover?: RainCover
  /** The host's effects (smoke, sparks, blast, impacts): a module asks for them by id instead of drawing its own. Absent when the host has none. */
  effects?: EffectSink
  /** The most loose bodies a module may keep alive at once (ejected casings, dropped magazines), read at each spawn: the host's one budget. Absent when the host keeps no budget of its own. */
  particleLimit?: () => number | undefined
  /** The host's light budget (`LightBudget` of `@adatechnology/game-render-three`; `unknown` here because the contracts do not depend on three.js): the one owner of point and spot lights. Read it with `isLightBudget`. Absent when the host has none. */
  lights?: unknown
  /** The host's pools of geometries and materials (`RenderPools` of `@adatechnology/game-render-three`; `unknown` here because the contracts do not depend on three.js): what an effect asks for instead of making its own, so its shader programs stay linked. Read it with `isRenderPools`. Absent when the host has none. */
  pools?: unknown
  /** The host's physics services (`PhysicsServices` of `@adatechnology/game-physics`; `unknown` here because the contracts do not depend on it): the loop and world a module makes its bodies in. Read it with `isPhysicsServices`. Absent when the host steps its pieces with its own solver. */
  physics?: unknown
  /** The host's worker coordinator, for a module that hands heavy work to workers (CLAUDE.md §14). Absent when the host has none. */
  workers?: WorkerCoordinator
  /**
   * The numbers of the shove a blast gives to a body. A module that moves bodies of its own (people, vehicles) answers the `explosion` host event with `blastShove(event, body, host.blastShove)`
   * so that it throws things the way the host throws its loose items. Absent when the host keeps the defaults.
   */
  blastShove?: BlastShoveOptions
  /**
   * The share (0..1) of a blast at `point` that reaches `target` through the cover between them (walls, cars, furniture of the host's world): what a module passes as
   * `BlastSource.reach` to `blastShove`, so a body behind a wall is not thrown like one in the open. `ignore` lists world objects that never block (the explosive).
   * Absent when the host has no world: the whole blast reaches.
   */
  blastReach?(point: Vec3, target: Vec3, ignore?: readonly string[]): number
  /**
   * The pieces standing on the floor that a body of the module's own (an agent of a horde, an NPC) bumps into and may shove (`TestableItem.pushable`): their boxes on the
   * floor plane, world metres, read each frame (a shoved piece moved). A host without movable furniture leaves it out.
   */
  movables?(): readonly HostMovable[]
  /**
   * Bodies of the module lean on movable `objectId` (`HostShove`): the host moves it as far as the summed force beats its friction and nothing is in the way, the way the player
   * pushes it, carrying what rests on it. Answers the metres it moved this time (0: too heavy, or blocked). A host without movable furniture leaves it out.
   */
  shove?(objectId: string, push: HostShove): number
  /** The host's loading indicator: a module with a slow job of its own (building a house, laying a district) shows it through this instead of freezing the page. Absent when the host has none. */
  loading?: BusySink
}

/** Something a module draws that the player can sit or lie on (`HostSeating.sit`): its object, drawn in the host's scene, and its seats in the object's own frame. */
export interface HostSeatHolder {
  /** Unique among what the host seats on. */
  readonly objectId: string
  /** The drawn object (a three.js `Object3D`; `unknown` here because the contracts do not depend on three.js): the seats turn and move with it. */
  readonly root: unknown
  readonly seats: readonly ItemSeat[]
}

/** The seat the player is on (`HostSeating.current`). */
export interface HostSeatState {
  readonly objectId: string
  readonly seatId: string
  readonly pose: ItemSeat['pose']
  /** How far into the seat the body is: 0 on its feet, 1 seated (sitting down and getting up go between). Absent: seated. */
  readonly progress?: number
}

/** The host's seating (`ModuleHost.seating`): one mechanic for every seat, the host's own items and a module's alike. */
export interface HostSeating {
  /**
   * Seats the player on `seatId` of `holder`. `onStand` is called once when the player gets up (a key, the host, the object gone), so the module lets go of its own record.
   * False when the seat is unknown or the player cannot sit now.
   */
  sit(holder: HostSeatHolder, seatId: string, onStand?: () => void): boolean
  /** Gets the player up at the seat's exit; false when not seated or the exit is blocked. */
  stand(): boolean
  /** The seat the player is on, or null. */
  readonly current: HostSeatState | null
}

/** A liquid in an object a module draws (`ModuleHost.holdLiquid`): the container the host's liquids keep for it. */
export interface HostLiquid {
  readonly container: ContainerSpec
}

/** A liquid running out of a fixed point (`ModuleHost.addTap`): the host's liquids (`game-fluids` ids: `water`, `sewage`...) at `rate` litres per second. */
export interface HostTap {
  readonly id: string
  readonly position: Vec3
  /** Where it leaves, normalised (default straight down). */
  readonly direction?: Vec3
  readonly liquid: string
  readonly rate: number
}

/** What a module hands the test room: its items and, optionally, scenarios that exercise them, its area and its own presentation. */
export interface TestableModule<Context = unknown> {
  /** snake_case id of the module. */
  id: string
  name: string
  /** Catalogue tab the items go under. */
  group: string
  items(locale: string): TestableItem[]
  /** The picture of each tool the module brings to the hotbar and the tool menu, by arsenal id (an image URL or inline `<svg…>`): also of a tool no item stands for (a fist, a generic gun). */
  toolThumbnails?(): Readonly<Record<string, string>>
  scenarios?(locale: string): Array<ModuleScenario<Context>>
  /** How to set the area up when the host opens the module's group. Without it the host lays the items in rows. */
  area?(locale: string): ModuleArea
  /** The bench: what the viewer can set (controls), turn on or off (layers) and watch (metrics). Names already translated for `locale`. */
  controls?(locale: string): ModuleControl[]
  layers?(locale: string): ModuleLayer[]
  metrics?(locale: string): ModuleMetric[]
  /** The floor of the module's area, laid when the host opens it. Without it the host keeps its default floor. */
  ground?: GroundLayout
  /** Called once when the module is loaded, with what the host lends. Returns the function that undoes it. */
  attach?(host: ModuleHost): () => void
}
