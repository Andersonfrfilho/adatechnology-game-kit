/**
 * Public types of @adatechnology/game-test-room.
 *
 * A self-contained test room any team can drop into its viewer: a floor with a target wall, shelves and a table, a first-person player
 * (pointer lock, WASD) with an orbit fallback, a catalogue of the host's objects, and tools. The player can spawn objects, grab them, carry,
 * drop and throw them (a thrown or dropped object takes and deals blunt damage), shoot them with real calibres, hit, cut, burn, melt, blow up
 * and take them apart joint by joint, inspect the state of every part, and use items that hold liquids (fill a cup, drink a coffee, pour, spill, shoot a jerrycan and watch it leak).
 * Every action and result goes to a behaviour log shown on screen in plain words and exportable as JSON / NDJSON, and scripted scenarios run
 * from buttons (or headless in tests) and write pass/fail checks to the same log, so people and agents can verify the behaviour.
 */
import type { BlastPacingOptions, KitLoading as RoomLoading, KitWorldGraphicsOptions } from '@adatechnology/game-kit-defaults/world'
import type { LightBudget } from '@adatechnology/game-render-three'
import type { BodyVitalsState } from '@adatechnology/game-player'
import type * as THREE_NS from 'three'
import type { AudioEngine } from '@adatechnology/game-audio'
import type { BlastOptions, DestructibleSpec, DestructionEvent, DestructionOptions, DestructionWorld, Vec3 } from '@adatechnology/game-destruction'
import type { DoorUseRules, FurniturePushRules } from '@adatechnology/game-player'
import type { RoomDoorState } from './door-open'
import type { RoomPushState } from './furniture-push'
import type { BlastDebrisOptions, DestructionRenderer, ExplosionWorkOptions, GroundWorkerPort, JitWarmUpOptions, FragmentLifeRule, PiecePhysics, Quality, SettledBatchOptions, SoundDetail, SpecFromObjectOptions } from '@adatechnology/game-destruction-three'
import type { GraphicsController } from '@adatechnology/game-graphics'
import type { GraphicsScreen } from '@adatechnology/game-graphics/screen'
import type { Arsenal, TriggerResult, WeaponDef, WeaponState } from '@adatechnology/game-weapons'
import type { SpriteKindDef, VfxWorld } from '@adatechnology/game-vfx'
import type { Terrain, TerrainBudget } from '@adatechnology/game-terrain'
import type { EffectSink, GroundExcavation, GroundLayout, ItemLadder, Knock, VesselShape, WorkerCoordinator } from '@adatechnology/game-contracts'
import type { SchedulerStats } from '@adatechnology/game-runtime'
import type { Material, Rolling, ShapeDesc } from '@adatechnology/game-physics'
import type { FilmBridge, FluidRenderer } from '@adatechnology/game-fluids-three'
import type { ContainerSpec, FluidWorld, ItemUseDef, LiquidDef, SurfaceSpec } from '@adatechnology/game-fluids'
import type { HandUseDef } from '@adatechnology/game-items'
import type { RoomSeat } from './seating'
import type { ToolCondition } from './shovel'
import type { BagResult, InventorySnapshot } from './inventory-types'
import type { AnimationClipSpec, BlastImpulseOptions, BodyFoamAmounts, BlastShoveOptions, BusyOptions, BusyTask, ControlValue, DestructibleImpl, EnvironmentBus, HandPose, HandTargets, RainCover, ItemControls, ItemSeat, ItemSounds, ItemTool, ModuleControl, ModuleItemConsumable, ModuleItemSeal, ModuleItemUse, ModuleItemWash, ModuleLayer, TestableModule, WarmUpProbes } from '@adatechnology/game-contracts'

export type { InspectInfo } from './ui'
import type { InspectInfo } from './ui'
/** What `strikeCombo` takes: the shape of `StrikeCombo` of game-characters-people, restated so the room does not depend on it. */
export type StrikeComboOption = {
  readonly id: string
  readonly name?: Readonly<Record<string, string>>
  readonly tools: readonly string[]
  readonly steps: ReadonlyArray<{ readonly clip: string; readonly hand?: 'left' | 'right' }>
  readonly reset: number
}
export type { RoomAvatar, RoomBodyHit, RoomAvatarGaits, RoomAvatarProne, RoomAvatarState, RoomFirstPersonState, RoomReachView, CameraMode, KickLeg, PunchHand, ThirdPersonOptions } from './avatar'
import type { CameraMode, KickLeg, PunchHand, RoomAvatar, RoomAvatarState, RoomBodyHit, ThirdPersonOptions } from './avatar'
import type { TestTable, TestTableOptions } from './test-table'

export type ThreeNamespace = typeof THREE_NS

/** The pieces a broken arrow goes into (game-weapons-three `splitArrowModel`). */
export type ArrowPiecesOf = (model: THREE_NS.Object3D, breakAt: number, pointOff: boolean) => {
  readonly front: { readonly model: THREE_NS.Object3D; readonly length: number }
  readonly back: { readonly model: THREE_NS.Object3D; readonly length: number }
  readonly point: { readonly model: THREE_NS.Object3D; readonly length: number } | null
} | null

/** The size of a catalogue item's model, metres: `w` along x, `d` along z, `h` up. */
export interface ItemSize {
  readonly w: number
  readonly d: number
  readonly h: number
}

/** One entry of the catalogue: something the host can build. */
export interface TestRoomItem {
  /** snake_case id. */
  id: string
  /** Display name (already translated by the host). */
  name: string
  /** Catalogue tab (free text: e.g. `Furniture`, `Vehicles`, `Plants`, `House`, `Weapons and items`). */
  group: string
  /** Build the three.js object, origin at the centre of its footprint on the floor, front facing +z. */
  build: (THREE: ThreeNamespace) => THREE_NS.Object3D
  /** Destruction spec. Default: `specFromObject3D` on the built object with `specOptions`. A function gets the built root. */
  spec?: DestructibleSpec | ((root: THREE_NS.Object3D) => DestructibleSpec)
  specOptions?: SpecFromObjectOptions
  /** Can be grabbed and thrown (default: total mass <= `maxCarryKg`). Vehicles and trees are usually `false`. */
  movable?: boolean
  /** A big piece that stands on the floor (a sofa, a wardrobe, a fridge) and can be pushed by leaning on it (`TestableItem.pushable`). Default false. */
  pushable?: boolean
  /** A thing on wheels (a shopping cart, a wheelbarrow): taken by its handle and pushed along, never lifted off the floor. It is pushable, and `grab` starts the push. */
  wheeled?: boolean
  /** Short note shown in the inspector. */
  note?: string
  /** Building it takes a noticeable time (a vehicle): the catalogue shows the loading indicator while it spawns one. `true`, or the text to show. */
  slow?: boolean | string
  /**
   * The item holds a liquid (a cup of coffee, a bottle, a jerrycan, a fuel tank). `part` is the destruction part that is the container (a
   * bullet hole in it makes it leak). `uses` are the item uses offered while it is held (`drink`, `pour`...; defaults from `ITEM_USES`).
   */
  fluid?: { container: ContainerSpec; part?: string; uses?: string[]; offset?: Vec3 }
  /**
   * The item is a sealed container (`ModuleItemSeal`): a use that empties it (`eat`, `drink`, `pour`) opens it first, by hand or with one of `openWith` (an item
   * within reach or a weapon of the loadout), and refuses while it needs a tool there is not; a hole through it or a leak spoils it for eating and drinking.
   */
  seal?: ModuleItemSeal
  /** It stands on its base (a cup, a bottle, a jar): the hands carry it upright (`TestableItem.upright`). */
  upright?: boolean
  /** How far along a long bar (m) the support hand closes from the working one (`TestableItem.supportGripDistance`). */
  supportGripDistance?: number
  /** Used up in the hand without a liquid (eaten, taken, applied, `ModuleItemUse`): F plays its hand use and the effect is applied at the end. */
  use?: ModuleItemUse
  /** How it shows being washed: the food left on it and the foam scrubbed onto it (`TestableItem.wash`). */
  wash?: ModuleItemWash
  /** What one use spends of it (`TestableItem.consumable`): the room keeps what is left. */
  consumable?: ModuleItemConsumable
  /** The goods catalogue id it stands for (`TestableItem.catalogId`). */
  catalogId?: string
  /** The item is also a weapon the player can equip from the catalogue (e.g. a crowbar, a knife, a pistol on the table). */
  weapon?: string
  /** What the item works as for an object's uses (a plunger for a clogged toilet): handed on with the hand (`ControlledHand.tools`). */
  tools?: readonly ItemTool[]
  /** Its catalog weight, size and volume: the bag weighs and fits it by these, not by the bounding box of the drawn object. */
  physical?: { weightKg: number; size: Vec3; litres?: number }
  /**
   * The item's own destruction (a `DestructibleImpl` of a game module). The room registers it in the world (`world.register`) instead of
   * building a default object from `spec`; `id` is the object id the room gives it and `DestructibleImpl.id` must be that id. Impl items are not movable.
   */
  impl?: (root: THREE_NS.Object3D, id: string) => DestructibleImpl
  /** Use animations the item brings (see `TestRoom.playAnimation`). Part poses move the child of the built object named after the part id. */
  animations?: AnimationClipSpec[]
  /** What the object does beyond being opened, taken, pushed or sat on (`TestableItem.controls`): listed in the action menu and offered to E. */
  controls?: (root: THREE_NS.Object3D, objectId: string) => ItemControls
  /** Where the player can sit or lie on it (see `TestRoom.sit`). */
  seats?: readonly ItemSeat[]
  /** The pits it is set into, in its own frame (`TestableItem.pits`, a pool): the room digs them into its ground where the item is laid. */
  pits?: readonly GroundExcavation[]
  /** Ladders on it, in its own frame (`TestableItem.ladders`): the body climbs them (`ladder-climbing`). */
  ladders?: readonly ItemLadder[]
  /** What it sounds like in the hand and the sound set of its doors and lids (`TestableItem.sounds`). */
  sounds?: ItemSounds
  /** Picture for the catalogue, the search results and the aimed-item label: an image URL or inline `<svg…>` markup (see `TestableItem.thumbnail`). */
  thumbnail?: string
  /** Author and licence of the thumbnail, shown as the tooltip of the picture in the inspector. */
  thumbnailCredit?: string
}

/**
 * One piece of destructible scenery of the arena (the target wall, the table, the shelf, or any piece the host adds): a spec, where it stands and how it is drawn.
 * Keyed by arena object id in `TestRoomOptions.scenery`.
 */
/** What draws a scenery object's own damage on it (`SceneryObject.follow`). */
export interface SceneryFollower {
  restore?(): void
  dispose?(): void
  update?(): void
  blocks?(x: number, z: number, radius: number, y0: number, y1: number): boolean
  /** Whether the world object `objectId` (the object, or a piece that came loose of it) is answered for by `blocks` instead of by its drawn boxes. */
  owns?(objectId: string): boolean
}

export interface SceneryObject {
  /** What the destruction world is given. */
  spec: DestructibleSpec
  /** World position of the spec's origin. Required for a new id; for a default id it defaults to the object it replaces. */
  position?: Vec3
  /** Turn about the vertical axis, radians (default 0). */
  rotationY?: number
  /** Colour per part id, then per material id, for the default drawing (`buildFromSpec`). */
  colors?: Record<string, number>
  /**
   * Draws the object: a group whose meshes are named by part id (and carry `userData.destructionPart`), in the space of the spec. Without it the room
   * draws one plain mesh per part with `buildFromSpec`.
   */
  build?: (THREE: ThreeNamespace) => THREE_NS.Object3D
  /**
   * Lets the drawing follow the object in the destruction world, for what the room's destruction renderer cannot draw on it (a house wall redraws its
   * courses without the bricks that shots knock out). Called once the object is in the world as `objectId`; the room calls `restore` when it resets the
   * object and `dispose` when it removes it. `update` (optional) is called every frame, after the renderer's: where the follower paints what it deferred.
   * `blocks` (optional) says whether what it draws now stops a body at the world point (x, z) between heights `y0` and `y1`: the player then walks by it (through
   * a breach in a wall, over the bricks left low) instead of by the object's footprint.
   */
  follow?: (root: THREE_NS.Object3D, world: DestructionWorld, objectId: string) => SceneryFollower | null | void
  /**
   * Throwaway meshes of what the object draws later on demand (the breach of a wall: its shell and its bare bricks), drawn once at load so their shader programs are
   * built then and not at the first shot or blast of play (`WarmUpProbes` of game-contracts).
   */
  warmUpProbes?: (THREE: ThreeNamespace) => WarmUpProbes
  /** Name shown in the inspector and the log (default the translated name of a default id, else the id). */
  label?: string
  /**
   * A top that loose things rest on (and liquids pool on) while that part stands: the part id and the height of its upper face in the spec's space.
   * The rectangle is the part's footprint. Without it nothing rests on the object.
   */
  top?: { part: string; y: number; parts?: readonly string[] }
  /**
   * Where a water tap of the piece pours (a sink, a tub), in the spec's space: the room's tap (its stream and its HUD button) pours there, and the piece's own model is the tap. The first piece with a `spout` wins over the table tap.
   */
  spout?: Vec3
  /**
   * Stands free on the floor (a bookcase, a wardrobe), not fixed to the room: a blast, or shots whose push is enough to move its mass (a shotgun,
   * not a pistol), make it a piece and shove it. Default false: the scenery stays put.
   */
  free?: boolean
  /** Can also be pushed by leaning on it (needs `free`). Default false. */
  pushable?: boolean
}

/** What the room asks when something thrown, set down or loosed needs a model: the tool in the hand, the explosive it carries (an id of the arsenal) and how it is used (`arrow`: the round a bow or a crossbow looses). */
export interface ProjectileQuery {
  weapon: string
  explosive?: string
  kind: 'grenade' | 'molotov' | 'rocket' | 'charge' | 'arrow'
}

/** A model for a projectile: the object, and the axis along its length (default +y, what the room's own primitives use; a rocket points that axis along its flight). */
export interface ProjectileModel {
  model: THREE_NS.Object3D
  axis?: Vec3
  /** An arrow's nock: metres from the origin back along `axis` to where a string takes it (its drawing may reach past it, the cap the string sits in). Absent, the far end of the drawing. */
  nock?: number
  /** What the engine makes of it when the room steps its pieces with one: the collider of the model (centred on it), its mass and how it rolls. Without it the room flies the projectile itself. */
  body?: ProjectileBody
  /** The vessel it is (a molotov's bottle): the mark at its inner bottom centre and its inner shape, where what the explosive is filled with (`ExplosiveDef.contents`) is drawn. */
  vessel?: { readonly object: THREE_NS.Object3D; readonly shape: VesselShape }
}

/** The body of a thrown projectile in the physics engine. */
export interface ProjectileBody {
  readonly shape: ShapeDesc
  readonly mass: number
  readonly material: Material
  readonly rolling: Rolling
  readonly user: number
}

/** The room's tap (a stream of water): how it is drawn and where the water leaves it. */
export interface SceneryTap {
  /** Draws the tap in its own space (the origin where it stands). */
  build: (THREE: ThreeNamespace) => THREE_NS.Object3D
  /** Where the water leaves the spout, in the space of the model. */
  spout: Vec3
  /** World position of the model's origin. Default: standing on the `table` top, with the spout over its right half (no table, no tap). */
  position?: Vec3
  /** Turn about the vertical axis, radians (default 0). */
  rotationY?: number
}

/** What the room needs of first-person arms: a root it puts in the scene, and the pose of each frame (the eye, the hand targets of the tool and the stance, how fast the body moves). */
export interface RoomFirstPersonArms {
  readonly root: THREE_NS.Object3D
  update(dt: number, state: { camera: THREE_NS.Object3D; targets?: HandTargets | null; stance?: string; speed?: number; running?: boolean; crouch?: boolean; foam?: BodyFoamAmounts; body?: { shoulder(side: 'R' | 'L'): THREE_NS.Vector3 } | null }): void
  /**
   * Where `update` would draw each hand for these targets (`FirstPersonArms.trial`), world space: the room lends it to the tools as the arms the player sees
   * (`ModuleHost.trialReach(targets, 'drawn')` in the first person). `body`: the body's shoulders in the pose tried (a blow tried at `HandStrike.at`); absent, the last update's.
   */
  trial?(targets: HandTargets, camera: THREE_NS.Object3D, body?: { shoulder(side: 'R' | 'L'): THREE_NS.Vector3 } | null): Readonly<Record<'R' | 'L', HandPose>>
  /** How near and how far from its shoulder (the body's, in a blow) this arm delivers the palm (`FirstPersonArms.shell`): the room intersects it with the body's (`HoldFrame.shell`). */
  shell?(side: 'R' | 'L'): { readonly near: number; readonly far: number }
  /** Plays a strike of the arms in the view (a punch, a shove, a kick's foot: `createFirstPersonArms` with `clips`), the same id the body plays; false when it has none of that id. */
  play?(clipId: string, options?: { leg?: 'left' | 'right'; hand?: 'left' | 'right' }): boolean
  /** Where a hand is drawn now, in the space of `root` (the `HandPose` frame): a strike's clip may have it off the tool, and the room seats the tool in it (`HandSeat`). */
  handPose?(side: 'R' | 'L'): { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }
  /** Closes a hand's fingers on the thing seated in it, each until it touches (`FirstPersonArms.grasp`), as the body's (`RoomAvatar.grasp`). */
  grasp?(side: 'R' | 'L', held: THREE_NS.Object3D | null): void
  /** Changes the colours the arms and legs of the view wear (`FirstPersonArms.dress`): a garment put on shows on the sleeve, the trousers, the shoes and the hands. */
  dress?(colors: { readonly skin?: number | null; readonly sleeve?: number | null; readonly cuff?: number | null; readonly trouser?: number | null; readonly shoe?: number | null }): void
  dispose(): void
}

/** The room's graphics settings (`TestRoomOptions.graphics`): the world host's (`KitWorldGraphicsOptions`). */
export type RoomGraphicsOptions = KitWorldGraphicsOptions

export interface TestRoomOptions {
  /** The player's working hand, their choice (`ModuleHost.dominantHand`): 'L' plays every hand animation left-handed. Default 'R'. */
  dominantHand?: 'R' | 'L'
  THREE: ThreeNamespace
  /** What steps the loose pieces (`RendererOptions.physics`): a `PhysicsLoop` the room steps once per frame before drawing, a world the host steps itself. Required (`createRoomPhysics()` makes a loop); left out, the room throws `RoomPhysicsRequiredError`. */
  physics: PiecePhysics
  /** The coordinator modules hand heavy work to (`ModuleHost.workers`); the room's own world still runs with none. Default none. */
  workers?: WorkerCoordinator
  /** Element the bench fills (canvas + HUD). */
  container: HTMLElement
  /** `en` (default) or `pt-BR`. */
  locale?: string
  catalog: TestRoomItem[]
  /** Weapons and tools in the hotbar: ids of the arsenal (default `DEFAULT_LOADOUT` with each generic gun swapped for the real weapon that stands for it, `realLoadout`), plus extra definitions merged into the arsenal. */
  loadout?: string[]
  weapons?: WeaponDef[]
  /** An existing arsenal (default `createArsenal({ locale })`). */
  arsenal?: Arsenal
  /** Fluids: an existing world, extra liquids, item uses, and surfaces (the arena floor and the table are added automatically). */
  fluids?: FluidWorld
  liquids?: LiquidDef[]
  itemUses?: ItemUseDef[]
  /** Uses of an item without a liquid, by `TestRoomItem.use.clip` (eat with the hand, take a pill...), added to `HAND_USES` of game-items. */
  handUses?: HandUseDef[]
  surfaces?: SurfaceSpec[]
  /** Extra scripted checks offered as buttons (the built-in `SCENARIOS` are always there). */
  scenarios?: TestRoomScenario[]
  /** Use the host's renderer/scene/camera instead of making its own (then the host calls `bench.update(dt)` every frame). */
  renderer?: THREE_NS.WebGLRenderer
  scene?: THREE_NS.Scene
  camera?: THREE_NS.PerspectiveCamera
  /** World options (seed, extra materials). Or pass an existing world. */
  world?: DestructionWorld
  worldOptions?: DestructionOptions
  quality?: Quality
  /**
   * The player's graphics settings (`game-graphics`): a Gráficos button opens the screen (presets Automático, Baixa, Média, Alta, Ultra and each option), the
   * choice is kept in the browser, the first load runs a short calibration on the loading indicator and the automatic mode moves what is left on auto. Only on a
   * renderer the room makes. Default off (the fixed look of `quality`).
   */
  graphics?: boolean | RoomGraphicsOptions
  /** What the floor is made of until an area is opened: the area lays its own (`TestableModule.ground`), or a concrete slab. Default a concrete slab. */
  ground?: GroundLayout
  /** Limits of the floor's marks, thrown pieces and redraws per frame. */
  terrainBudget?: Partial<TerrainBudget>
  /** Heaviest object the player can carry (default 60 kg). */
  maxCarryKg?: number
  /** Arena half size in metres (default 14). */
  arenaSize?: number
  /**
   * The destructible scenery of the arena, by object id. The defaults are `target_wall` (a brick wall of panels 11 m ahead of the start), `table` (with the
   * water tap beside it) and `shelf`. A key that matches a default replaces it (the position defaults to the replaced one), `null` removes it, a new key adds
   * a piece (its `position` is required). The player cannot walk through any of them: the collider is the footprint of the spec's parts.
   */
  scenery?: Record<string, SceneryObject | null>
  /** The tap of the room. Omitted: a tap drawn from primitives on a post beside the table; an object: that model (see `SceneryTap`); `null`: no tap. */
  tap?: SceneryTap | null
  /**
   * The model of something thrown (a grenade, a molotov, a rocket) or set down (a charge). The room only knows the arsenal's ids, so the host's weapons package
   * supplies the real model; where it answers nothing the room draws a plain primitive (a sphere, a cylinder, a box).
   */
  projectileModel?: (query: ProjectileQuery) => ProjectileModel | null | undefined
  /** The pieces a broken arrow goes into (game-weapons-three `splitArrowModel`): the model the host flew, where its shaft broke (share of its length from the point) and whether the point came off. Absent, a broken arrow lies whole. */
  arrowPieces?: ArrowPiecesOf
  /** Keys (`KeyboardEvent.code`) that crouch (a tap stays crouched until the next tap, a longer press crouches while held); default `['KeyC']`. Ctrl is left out on purpose: Ctrl+W closes the tab. */
  crouch?: { keys?: string[] }
  /** Spawn these catalogue ids on start, in a row in front of the player. */
  initial?: string[]
  /** Open on one catalogue group (`furniture`, `structure`, `weapons`…): see `TestRoom.openArea`. */
  area?: string
  /** Called for every destruction event (to log, play sounds, sync over LAN). Fluid events reach the log too. */
  onEvent?: (event: DestructionEvent) => void
  /** Every sound key the room plays, with its detail: the more specific keys of an impact, the named explosion, a leak's seconds (`SoundDetail` of game-destruction-three). */
  onSound?: (key: string, point: Vec3, volume: number, detail?: SoundDetail) => void
  /**
   * The sound engine of the room (@adatechnology/game-audio): the destruction renderer's sound keys play on it, and modules get it as `host.audio`.
   * Default: a new engine of the room's own (it makes no AudioContext until the first sound); `false` for a silent room.
   */
  audio?: AudioEngine | false
  /** Where the kit's recorded sound files (game-audio `assets/sfx/`) are served, for the room's engine (default `./sfx/`); `null` plays the recipes only. */
  samplesBaseUrl?: string | null
  /** The fitted copies of the recordings (`registerFittedSounds` of game-audio/fitted) in place of the older recipes of the same ids (default true). */
  fittedSounds?: boolean
  /**
   * Where the owner's own sounds are served (`sfx:user` of game-audio writes them to `.sfx-local/`, kept out of git), default `./sfx-local/`; `null`
   * leaves them out. They load after the kit's: a sound the kit lacks plays the owner's file, and one the kit has keeps the kit's in front.
   */
  userSamplesBaseUrl?: string | null
  /** The environment store modules get as `host.environment` (the weather module writes it, the others read it). Default: a new one with a calm dry day. */
  environment?: EnvironmentBus
  /** Show the built-in HUD and panels (default true). */
  ui?: boolean
  /**
   * Count the work each system of a frame asks for (rays of the destruction world, physics queries, rays into three.js meshes, triangles tested) on the `perf`
   * channel: every second's line says it per frame and for the systems that ask most, a slow frame what its systems asked for. The counters are put on those
   * methods only when this is on (the room page's `?perf=work`), and taken off with the room: off, nothing is wrapped. Default false.
   */
  perfWork?: boolean
  /** The player's body (see `TestRoom.setAvatar`). */
  avatar?: RoomAvatar
  /**
   * Arms drawn for the first-person view (the viewmodel arms, `createFirstPersonArms` of game-characters-three fits it): in first person the room hides the body's arms from the eye, draws
   * these on `FIRST_PERSON_LAYER` with the tool in the hands, and brings their hands to the tool's grips. Absent: the body's arms are the ones seen.
   */
  firstPersonArms?: RoomFirstPersonArms
  /** The view the room starts in (default `first`; the V key and `TestRoom.setCameraMode` change it). */
  cameraMode?: CameraMode
  /**
   * The strike clip each melee tool plays before its blow lands, by tool id. The blow (`meleeUse`, with the aim read again) falls at the clip's impact second, which
   * the avatar's `strike` answers; a tool that is not here, or an avatar that cannot play the clip, strikes at the click. Default `{ fists: 'punch_right', shove: 'shove_two_hands', kick: 'front_kick' }`.
   */
  strikeClips?: Readonly<Record<string, string>>
  /** The numbers of pushing furniture (`FurniturePushRules` of game-player): the player's force, the friction by material, the hold time, the speed. */
  push?: Partial<FurniturePushRules>
  /** The numbers of opening by hand (`DoorUseRules` of game-player): how long the hand takes to the handle, how fast a leaf of each mass swings. */
  doors?: Partial<DoorUseRules>
  /** Which leg the kick uses: `alternate` (default) swaps at each kick starting with the right, or always `left` or `right`. */
  kickLeg?: KickLeg
  /** Metres above the feet the kick looks for a target from (level, the way the player faces; the nearest hit wins), so it finds what stands low in front; default every 10 cm from 0.25 to 0.85 m (shin to hip). */
  kickHeights?: readonly number[]
  /** Keys (`KeyboardEvent.code`) that kick with the arsenal's `kick` tool, whatever tool is in hand; default `['KeyK']` (Shift+V kicks too). */
  kick?: { keys?: string[] }
  /** Keys (`KeyboardEvent.code`) that thumb the hammer of a revolver back for a single-action shot, or let it down; default `['Comma']`. */
  hammer?: { keys?: string[] }
  /** Keys (`KeyboardEvent.code`) that put the weapons in the hands away (a pistol in its holster, a long gun on its sling, any other on the floor) and, pressed again, draw them back; default `['KeyJ']`. */
  stow?: { keys?: string[] }
  /** Keys (`KeyboardEvent.code`) that sit on the seat aimed at or get up (hold: lie down, where the seat allows); default `['KeyL']`; `holdSeconds` is how long a press must last to lie down (default 0.45). */
  seat?: { keys?: string[]; holdSeconds?: number }
  /** The menu of everything that can be done with the aimed piece (sit, lie, open, pick up, push, put in the bag, equip), a number or a click does it. `keys` open it (default `['KeyU']`); `false`: no menu. */
  actionMenu?: false | { keys?: string[] }
  /** The weapon picker: every weapon of the arsenal by group (firearms, melee, explosives, tools) and category, a click equips it and adds it to the hotbar. `keys` open it (default `['Backquote']`, the key left of 1); `false`: no picker. */
  toolMenu?: false | { keys?: string[] }
  /** The bag (I opens its list, P puts what is aimed at into it, O stores the hand): a 30 L backpack of 20 slots by default, weight limit `maxCarryKg`. `false`: no bag keys and no list. */
  inventory?: false | { litres?: number; slots?: number; inside?: readonly [number, number, number] }
  /**
   * The places on the body that take a weapon when an interaction wants its hands (`rules.hands.slots` of game-weapons: `hip` a holster, `back` across the back, `sling` a long
   * gun's own sling): a weapon with none that fits drops to the floor (`planHands` of game-player). Every list but the empty one gets the sling (the gun brings it): a rifle hangs on
   * it until H brings it back. Default `['hip', 'belt', 'sling']`.
   */
  bodySlots?: readonly string[]
  /** Which hand throws the one-handed strikes (`punchTools`): `alternate` (default) swaps at each punch starting with the right, or always `left` or `right`. */
  punchHand?: PunchHand
  /** The tools whose strike is thrown with one hand, so `punchHand` picks it (default `['hand', 'fists', 'brass_knuckles']`); the shove and the kick are not. */
  punchTools?: readonly string[]
  /**
   * A strike combo the player has (an ability, such as `PUNCH_COMBO` of game-characters-people): while it is on (N, the combo button or `setStrikeCombo`), each blow of its
   * `tools` plays its next step (`{ clip, hand }`) and a pause longer than `reset` seconds starts it over; while it is off the tools strike as usual. Default none.
   */
  strikeCombo?: StrikeComboOption
  /** Start with the combo on. Default false. */
  strikeComboOn?: boolean
  /** The first-person stance of the arms by tool id, for the tools that hold nothing the module places (default `{ fists: 'fists' }`; any other tool holds, or is `relaxed` with nothing to hold). */
  handStances?: Readonly<Record<string, string>>
  /** The over-the-shoulder view of the `third` mode: distance, shoulder, height, wall probes. Defaults are the team game's. */
  thirdPerson?: ThirdPersonOptions
  /**
   * Milliseconds of every frame the deferred queues (sound voices, destruction events, breach paint, vehicle crease) share. Default 8, the biggest budget the loose
   * queues had; 4 is the library default of `@adatechnology/game-runtime`, for a room whose `maxFramesWaiting` stays under 15 (see `frameStats()`).
   */
  frameBudgetMs?: number
  /** Frame deadline in ms for the deferred queues (they get what is left of it after the frame's other work). Default: the player's FPS cap, else 1000 / 60. */
  frameTargetMs?: number
  /**
   * Spread a blast with a casing (a fragmentation grenade) over frames with the world held (spec 018 D2): the flash at once, its fragment rays a fixed count per frame
   * and its wave a fixed number of parts per frame, then its structural events a fixed weight per frame, the fixed steps held meanwhile (`holdFixed`). A blast set off
   * outside a fixed step (`blastAt`) leaves the bytes the one-shot blast leaves. One set off inside a fixed step (a fuse) begins at the end of that step's simulation,
   * after its world update and physics step: the same point, its events one tick later than without pacing (spec 018 D2). Off by default (every blast in the frame
   * it goes off, as before).
   */
  blastPacing?: BlastPacingOptions | false
  /** Room counters the bench panel shows and `TestRoom.metrics()` returns (default all); `false` for none. */
  metrics?: readonly RoomMetricId[] | false
  /**
   * How long what breaks off stays on screen. `fragmentLife`: seconds a resting fragment (a chip, a shard, a chunk) stays before it fades, 0 = forever, or a rule per
   * fragment from its material, size and object (default 12 s); `maxFragments`: how many live at once, the oldest fades first (default 160). `particles` tunes the
   * sprites (dust, smoke, chips, sparks...) by kind, e.g. `{ dust: { life: [10, 30] } }` (seconds, min and max). Loose pieces (what breaks off whole: a door, a leg,
   * a slab) stay as part of the map, with collision.
   */
  /** Slots of the room's light budget (default 16 point and 4 spot). Each light is paid per pixel, lit or not, so a weak GPU gets fewer; changing them recompiles every lit program, so they are fixed at load. */
  lightSizes?: { readonly point?: number; readonly spot?: number }
  /** Drawn frames the GPU may be behind before the room holds a draw back (`createFramePacer`, default 2). */
  framesInFlight?: number
  debris?: {
    fragmentLife?: number | FragmentLifeRule
    maxFragments?: number
    particles?: Readonly<Record<string, Partial<SpriteKindDef> | null>>
    /** Milliseconds of destruction events the renderer applies per frame; the rest wait for the next frames (default 8). `Infinity` applies every event in the frame it happens, which a test comparing counts needs. */
    eventBudgetMs?: number
    /** The most loose bodies (ejected casings, dropped magazines) modules may keep alive at once, lent as `ModuleHost.particleLimit` (default 900). */
    particleLimit?: number
    /** Loose pieces simulated at once (`RendererOptions.maxAwakePieces` of game-destruction-three; default no limit; `SUGGESTED_MAX_AWAKE_PIECES` is 24). */
    maxAwakePieces?: number
    /** Fragments moving at once (`RendererOptions.maxAwakeFragments`; default no limit; `SUGGESTED_MAX_AWAKE_FRAGMENTS` is 64). */
    maxAwakeFragments?: number
    /** How the debris at rest is drawn in batches (`RendererOptions.settledBatches`; default on with its defaults); `false` draws every debris mesh on its own. */
    settledBatches?: SettledBatchOptions | false
    /** What a blast does to its debris (`RendererOptions.blastDebris`: wake in batches by the measured step cost, how many pieces enter physics, far and old debris); omitted, off. `{}` takes the defaults; the player is the camera. */
    blast?: BlastDebrisOptions
    /** Lay the engine's ground under each part of a loose piece, not under the box of the whole piece (`RendererOptions.tilesUnderParts`; default off). */
    tilesUnderParts?: boolean
    /** Where the engine's ground tiles are made, on the fixed schedule (`RendererOptions.groundWorker`, e.g. `createWorkerGroundPort`); the renderer owns it once handed. Default none. */
    groundWorker?: GroundWorkerPort
    /** The game's worker coordinator for the fixed colliders measured from what is drawn (`RendererOptions.workers`, `destruction.static-colliders`). Default none: measured here. */
    workers?: WorkerCoordinator
    /** The coordinator a broken tube's drawing is made in (`RendererOptions.tubeWorkers`, `shapes.tube`). Default none: built at the end of the batch. */
    tubeWorkers?: WorkerCoordinator
    /** The destruction renderer's JIT warm-up (`RendererOptions.jitWarmUp`; default on): `false` turns it off, `{ engine }` heats the engine the room's physics runs on. */
    jitWarmUp?: boolean | JitWarmUpOptions
    /** The explosion's deferred work in a frame budget of work units, nearest the player first (`RendererOptions.workBudget`; the player is the camera); omitted, off: the clock cuts it as before. */
    workBudget?: ExplosionWorkOptions
  }
  /** Blast options every explosion of the room starts with (`shelter`, `fragmentHits`, `confinement`; default all off). The HUD toggles them and `TestRoom.setBlast` changes them. */
  blast?: BlastOptions
  /**
   * The numbers of the shove an explosion gives to what is around it: loose items, furniture, and the bodies of the modules (people), which read them from `ModuleHost.blastShove`.
   * Default: the SDK's (`DEFAULT_BLAST_SHOVE` of game-contracts: 2 % of the energy becomes speed, 20 m/s at most, falloff `(1 - d / r)^2`).
   */
  /** The body the blast wave pushes (the player's area, the charge read from a blast without one): `knockOf` of `game-contracts`. Default `DEFAULT_BLAST_IMPULSE`. */
  blastImpulse?: BlastImpulseOptions
  blastShove?: BlastShoveOptions
  /** Mass of the player's body in kg: how far a blast throws it and whether it knocks it down (default 70, the `bodyMass` of 1.75 m). */
  playerMass?: number
  /**
   * Module bench state. `state` maps a module id to its encoded state, restored when that module is first loaded (a module reloaded
   * keeps its live state instead) before its first changes are sent; ids are per module, so two modules may share a control id.
   * `onChange` gets the encoded state of a module whenever it changes (a page keeps it in its URL). The room never touches `location`.
   */
  bench?: { readonly state?: Readonly<Record<string, string>>; readonly onChange?: (moduleId: string, encoded: string) => void }
  /**
   * The test table (`room.testTable`): a `scenery` piece with a `top` (default id `test_table`) the room lays a group of the catalogue on, a page at a time, to try each item with a
   * shot, a punch, a knife, a flame or a blast. Without that piece the table lays nothing; `false` leaves the panel out too.
   */
  testTable?: TestTableOptions | false
}

/** Counters the room measures itself. `fps` and `frame_ms` use the real frame time, so slow motion does not change them. */
export type RoomMetricId =
  | 'fps' | 'frame_ms' | 'draw_calls' | 'triangles' | 'objects' | 'fragments' | 'particles' | 'decals'
  /** Of the last blast, once the room's blast options are on: the share that reached the most sheltered target (%), the pressure multiplier, the fragment hits. */
  | 'blast_shelter' | 'blast_confinement' | 'blast_fragments'
  /** Memory: geometries and textures alive on the GPU (three's `renderer.info.memory`), the JS heap in MB where the browser tells it. */
  | 'geometries' | 'textures' | 'heap_mb'

/** A module control as the room holds it: the declaration with the module's patches applied, and its value (none for an action). */
export type BenchControl = ModuleControl & { readonly disabled: boolean; readonly value?: ControlValue }

export type BenchLayer = ModuleLayer & { readonly on: boolean }

/** The bench of a loaded module, driven from outside the panel (tests, scripts, a page that keeps the state in its URL). */
export interface BenchHandle {
  controls(): BenchControl[]
  layers(): BenchLayer[]
  value(id: string): ControlValue | undefined
  layer(id: string): boolean
  /** Numbers are clamped and snapped to the step. False for an unknown id, a wrong type, an option not offered or a disabled control. */
  set(id: string, value: ControlValue): boolean
  setLayer(id: string, on: boolean): boolean
  act(id: string): boolean
  /** `id=value;id=value`, the format `TestRoomOptions.bench.state[moduleId]` reads back. */
  encode(): string
}

export interface SpawnedObject {
  objectId: string
  itemId: string
  root: THREE_NS.Object3D
  movable: boolean
}

/**
 * What a player body needs to walk freely in the third person (owner, 2026-12-20): the keys and the way they ask to go, the view to turn, and the body's facing. Without a heading the body
 * faces where the view looks; with one (`setBodyHeading`) it faces `yaw` (the view's convention: 0 looks down -z, positive to the left) in the third person, and, while `free`, walks at the
 * gait's full speed whichever way it goes (its slower backward and sideways gaits are for a body that backs away facing the view).
 */
export interface RoomViewControl {
  readonly keys: ReadonlySet<string>
  /** Where the keys ask to go on the floor: a unit `[x, z]` in the world, or `[0, 0]`. */
  readonly walkIntent: readonly [number, number]
  readonly yaw: number
  readonly pitch: number
  readonly thirdPerson: boolean
  /** Crouched (the keys or a module's): a crouched run is not a run. */
  readonly crouching: boolean
  /** A firearm is the tool in hand (or a module forces the armed arms): the body then follows the view, the aim is the view's. */
  readonly armed: boolean
  /**
   * Turns the view by radians that do not come back on their own (`Player.turnBy`). The room's own moves of the view (a shove, a weapon's recoil) are a hand's to the recentring: they
   * end it, which is accepted.
   */
  turnBy(pitch: number, yaw: number): void
  /** Moves the player `dx`, `dz` metres (world, over the floor) at once, stopped by what is in the way as a walk is: the place of a body getting up goes where its hips went. Nothing while seated. */
  moveBy(dx: number, dz: number): void
  /** Where `moveBy` would take a player standing at `from` (x, z), nothing moved: a way of several steps is looked at before it is taken. */
  wayOf(from: readonly [number, number], dx: number, dz: number): readonly [number, number]
  /** The body's heading each frame (null: the view's), or null to take it off; with `only`, null takes off only that heading (a later one stays). */
  setBodyHeading(heading: (() => { readonly yaw: number; readonly free: boolean } | null) | null, only?: () => { readonly yaw: number; readonly free: boolean } | null): void
}

export interface TestRoom {
  /** The room's sound engine, or `null` in a silent room. */
  readonly audio: AudioEngine | null
  /** The environment store lent to modules as `host.environment`. */
  readonly environment: EnvironmentBus
  /** What is roofed over in the room, lent to modules as `host.rainCover`. */
  readonly rainCover: RainCover
  readonly world: DestructionWorld
  readonly renderer: DestructionRenderer
  readonly scene: THREE_NS.Scene
  readonly camera: THREE_NS.PerspectiveCamera
  /** The room's light budget (what `host.lights` lends): the one owner of its point and spot lights. */
  readonly lights?: LightBudget
  /** The WebGL renderer the room draws with, for tools that read what the GPU got (the `light_slots` phase of `perf.mjs` reads the uniforms of a lit material). */
  readonly webgl?: THREE_NS.WebGLRenderer
  /** The test table: lays the catalogue on the `test_table` piece a page at a time and runs the trials (shot, punch, knife, fire, blast) on one item. */
  readonly testTable: TestTable
  /** Width (x), depth (z) and height of a catalogue item's model at rotation 0, metres; null for an id the catalogue does not have. Built once per item and kept. */
  measure(itemId: string): ItemSize | null
  /** Spawn a catalogue item at a world position (default in front of the player). */
  spawn(itemId: string, position?: Vec3, rotationY?: number): SpawnedObject
  /** Remove every spawned object, fragment and particle. */
  clear(): void
  /** Repair every spawned object in place. */
  resetAll(): void
  readonly arsenal: Arsenal
  readonly fluids: FluidWorld
  /** The running film of the liquids (blood, fuel, oil): `splat` throws drops into it (a wound), `setWeather` is the rain hook. */
  readonly film: FilmBridge
  /** The room's one effects world (what `host.effects` draws into): the weather moves its wind. */
  readonly vfx: VfxWorld
  /**
   * The room's effect sink, the same one modules get as `host.effects`: an effect asked for by request (`play({ id, at, ... })`). Give this, not `vfx`, to whatever is
   * built before the module loads and wants an `EffectSink` (the vehicle kit's `effects`): `vfx.play` takes an id and a point, so a request there plays nothing.
   */
  readonly effects: EffectSink
  /** Equip a weapon or tool of the loadout (or any arsenal id); the left hand lets go of its own, unless `keepOff`. */
  setTool(weaponId: string, options?: { readonly keepOff?: boolean }): void
  /**
   * What damage did to the tool with this arsenal id (`toolConditionOf` reads it from the destruction state of its object); undefined gives it back whole. A tool
   * with a snapped handle cannot be swung or dug with (the room says why), and a bent blade takes a smaller bite of earth.
   */
  setToolCondition(weaponId: string, condition: ToolCondition | undefined): void
  readonly tool: WeaponState
  /**
   * Puts one of a weapon in the left hand beside the tool in hand (a pistol in each hand: the left mouse button fires the right one, the right button the left one, and neither aims).
   * With the right hand bare the first button fires it.
   * False, and nothing changes, when the arsenal's `rules.dualWield` does not take the weapon or the tool in hand; `null` lets the left hand go; taken again it has the rounds it was left with. `setTool` also lets it go.
   */
  setOffTool(weaponId: string | null): boolean
  /** The tool in the left hand (its own rounds and reload), or null with one tool. */
  readonly offTool: WeaponState | null
  /** `use` for the tool in the left hand, as the right mouse button does with a tool in each hand; `cooldown` with nothing there. */
  useOff(hold?: number): UseStatus
  /** The R key: reloads the tool in hand and, with one in each hand, the left one after the right one (one hand holds the other weapon meanwhile). */
  reload(): void
  /** Play an item use on the held item (`drink`, `pour`...). Returns false when nothing is held or the use does not apply. */
  useItem(useId: string): boolean
  /** Takes a garment the body wears off (its object id or item id): it comes back as an item lying in front of the player. */
  takeOff(id: string): boolean
  /** The item ids of what the body wears, in the order put on. */
  readonly worn: readonly string[]
  /**
   * Use the current tool once from the camera (tests and scripted demos), as the click does: bare hands punch (or let go of what they hold). `hold` seconds for continuous tools.
   * Answers what the trigger said: `ok` when the tool did something; `drawing` when the draw is not over for the trigger yet (the frame that ends the draw is the trigger's
   * too, so `tool.phase` turns null one frame before the first pull can go: a script waits a frame and pulls again), `cooldown`, `empty`, `reloading`... otherwise.
   */
  use(hold?: number): UseStatus
  /** Where the player's feet are. */
  readonly playerPosition: Vec3
  /** Whether the player is in free flight / noclip mode (bypasses gravity and colliders). */
  readonly flying: boolean
  toggleFly(): boolean
  setFly(enabled: boolean): void
  /** The knock of a blast on the player while it lasts (thrown, down, getting up), or null on its feet. */
  readonly playerKnock: Readonly<Knock> | null
  /** Grab what the camera looks at (or drop what is held). */
  grab(): boolean
  /** How the working hand holds the thing seated in it (`gripOfItem`: where the thing is in the hand's frame), null when nothing is seated in a hand. */
  heldGrip(): { readonly quaternion: readonly [number, number, number, number]; readonly position: readonly [number, number, number] } | null
  /**
   * Sits the player on a seat an item brings (`TestRoomItem.seats`): on `objectId` (default: what the camera looks at, within 3.2 m), on `seatId` (default: the seat nearest the
   * player). Seated, the keys do not walk and the view stays near the seat's facing; a walk key or a jump gets up. Null when there is no seat there.
   */
  sit(objectId?: string, seatId?: string): RoomSeat | null
  /** Gets up at the seat's exit; false when not seated or something stands on the exit. */
  stand(): boolean
  /** The seat the player is on, or null. */
  readonly seat: RoomSeat | null
  /**
   * Pushing furniture, as holding E against it does: `begin` leans on what the camera looks at (false: nothing within reach to lean on), `setWalk` walks by script (world `[x, z]`, unit; null: the keys), `end`
   * lets go, and `state` says the phase (`grip` while the hold timer fills, `push`, `strain`), the timer and what stops it (`too_heavy`, `obstacle`).
   */
  readonly push: {
    begin(): boolean
    end(): boolean
    setWalk(walk: readonly [number, number] | null): void
    readonly state: RoomPushState | null
  }
  /** Throw what is held at `speed` m/s (default 9). */
  throwHeld(speed?: number): boolean
  /** Point the camera (scripted demos and tests). */
  look(position: Vec3, target: Vec3): void
  /** Stand the player there looking at the target, seen from their own eyes: a game that starts or resumes. `look` keeps the camera at the point asked for, and hides a body whose eyes are elsewhere. */
  placePlayer(position: Vec3, target: Vec3): void
  /** Object and part the camera looks at, with its state, for the inspector. */
  inspect(): { objectId: string; partId: string; itemId: string } | null
  /** Everything the inspector panel shows for the aimed part (state, joints and the tools that undo them), or null. */
  inspectInfo(): InspectInfo | null
  spawned(): SpawnedObject[]
  /** Advance one frame, and throw what a system threw in it. `live: true` feeds `dt` to the scheduler's clock as a display frame does (whole ticks, a remainder carried, the frame cap) instead of the exact frame a script wants. The host that owns the loop must call it every frame: the deferred queues lent to the room's budget (sound voices, destruction events) drain only inside a frame. */
  update(dt: number, options?: { readonly live?: boolean; readonly frameStartMs?: number }): void
  /** Advance frames until the tool in hand has no phase left (the draw `setTool` plays, a reload, a cycle) or `maxSeconds` pass; plus one frame so the next pull is not inside the phase; returns the seconds waited. */
  waitUntilReady(maxSeconds?: number): number
  /** `footfall`: a foot of the player's body touched the ground (`{ foot, gait, time }`), the moment its footstep sounds. */
  on(type: 'spawn' | 'tool' | 'grab' | 'throw' | 'event' | 'camera' | 'footfall', fn: (data: unknown) => void): () => void
  /** Tilt the held item by `rad` radians around its own x axis (hold Z in the room). Pouring and spilling follow from the tilt. */
  tilt(rad: number): void
  /** Open or close the tap over the table (default: toggle). Returns whether it is open. */
  toggleTap(on?: boolean): boolean
  /** The blast options the room's explosions use now, and a way to change them (each key replaces the old one; `undefined` clears it). */
  blast(): BlastOptions
  setBlast(options: BlastOptions): void
  /** Sets the explosive `explosive` (an id of the arsenal: `m67`, `c4`, `m79_40mm`...) off at `point` at once, as the tool in hand would; false for an unknown explosive. */
  blastAt(explosive: string, point: Vec3): boolean
  /** Stop the simulation (time, physics, animations, tools, walks): the UI, the camera and the log stay live. `step` and `update` do nothing until `resume`. Scenarios run unpaused. */
  pause(): void
  resume(): void
  readonly paused: boolean
  /** Walk the player in a straight line to the floor position `to` (x and z; y is ignored) over `seconds` of simulated time, during the next `step()` / frames. Colliders still block. 0 seconds moves at once. */
  walk(to: Vec3, seconds: number): void
  /** 0.25x simulation speed. */
  setSlowMotion(on: boolean): void
  /** Run the simulation 10x per frame (fire, melting and drying take a tenth of the time). */
  setFastForward(on: boolean): void
  /** Turn the strike combo (`strikeCombo`) on or off (N and the combo button do the same); nothing without a combo. */
  setStrikeCombo(on: boolean): void
  /** Whether the strike combo is on; null when the room has none. */
  readonly strikeCombo: boolean | null
  /** Kick with the arsenal's `kick` tool, whatever tool is in hand (K, Shift+V and the kick button do the same); false when there is none or it is not ready yet. */
  kick(): boolean
  /** Equip a weapon by id, adding it to the hotbar when it is not there. Same as selecting a catalogue item with `TestRoomItem.weapon`. */
  equip(weaponId: string): void
  /** Opens or closes the weapon picker (no argument: toggles); answers whether it is open. Always false without the panels (`ui: false`) or with `toolMenu: false`. */
  toggleToolMenu(open?: boolean): boolean
  /** The bag: slots and the hand with each item's name, weight, volume and damage in words, the totals and the limits. */
  inventory(): InventorySnapshot
  /** Opens or closes the bag list (I does the same; no argument: toggles); answers whether it is open. Always false with `inventory: false`. */
  openInventory(open?: boolean): boolean
  /** Puts the object aimed at (within reach) into the bag with all its damage; refusals (too_heavy, too_bulky, bag_full...) are said and logged. */
  pickToBag(): BagResult
  /** Stores what is in the hand (a tool picked up from the world, or the piece held) in the bag. */
  storeHeld(): BagResult
  /** Takes a bag slot into the hand with the same damage (items that are a `weapon` only). */
  equipSlot(slotId: number): BagResult
  /** Puts a bag slot back into the world at the feet, damage and all. */
  dropSlot(slotId: number): BagResult
  /**
   * Set the room up to test one catalogue group or loaded module (by its group or id): clear it and open the catalogue on that tab. A module
   * that brings an `area` is laid out by it; any other group is laid in rows (small items in front, fixed big ones behind). Unknown: nothing.
   */
  /** The floor: what it is made of, how deep it was dug, its marks and thrown pieces. */
  readonly terrain: Terrain
  openArea(group: string): SpawnedObject[]
  /** The loaded modules (`loadModule`): id, name, catalogue group and whether it lays an area of its own. */
  modules(): Array<{ id: string; name: string; group?: string; hasArea: boolean }>
  /**
   * `openArea` with the loading indicator: shows "Opening <area>…", waits for it to be painted and then lays the area an item at a time, awaiting `between` (default one turn of
   * the event loop) after each: an area with hundreds of items, or a fleet of vehicles of a second each, would otherwise hold the page (and a test's worker) frozen for as long.
   * Resolves with the spawned objects. Use it where a person or a runner waits for the result (a page that opens an area on load, a test); scenarios call `openArea`, which is synchronous.
   */
  openAreaAsync(group: string, between?: (itemId: string) => Promise<void>): Promise<SpawnedObject[]>
  /** The loading indicator of the room: `begin`, `busy`, `state`, `on` (see `RoomLoading`); modules get it as `ModuleHost.loading`. */
  readonly loading: RoomLoading
  /** The player's graphics settings (`options.graphics`): presets, options, the automatic mode, the calibration; null without them. */
  readonly graphics: GraphicsController | null
  /** The graphics screen (open, close, toggle); null without settings or without the panels. */
  readonly graphicsScreen: GraphicsScreen | null
  /** `loading.busy`: shows the indicator, waits for it to be painted, runs `work` and takes it down. The way to run a slow, synchronous job. */
  busy<T>(label: string, work: (task: BusyTask) => T | Promise<T>, options?: BusyOptions): Promise<T>
  /** The scenarios the panel offers: the built-in `SCENARIOS` in the room locale plus `TestRoomOptions.scenarios`. */
  readonly scenarios: TestRoomScenario[]
  /** The liquid renderer of `@adatechnology/game-fluids-three` (containers, streams, stains). */
  readonly fluidRenderer: FluidRenderer
  /** The behaviour log (see `TestRoomLog`). */
  readonly log: TestRoomLog
  /** Run scripted checks (no input needed; works headless in tests and from the browser console). */
  runScenarios(scenarios?: TestRoomScenario[]): Promise<ScenarioReport>
  /**
   * Load a module that follows the `TestableModule` contract of `@adatechnology/game-contracts`: its items join the catalogue under `module.group`,
   * its scenarios become buttons, and the contract checks run now (`checkDestructible` for every item with an `impl`, `checkAnimation` for every
   * clip) writing a check line (pass or fail) per result to the log. Loading the same module twice replaces its items and scenarios.
   */
  loadModule(module: TestableModule<ScenarioContext>): ModuleReport
  /**
   * `loadModule` a step at a time: awaits `between(itemId)` before each item is built and checked, so a page can show a bar and paint between the items of a heavy module (a
   * fleet of vehicles). Same report as `loadModule`.
   */
  loadModuleAsync(module: TestableModule<ScenarioContext>, between: (itemId: string) => Promise<void>): Promise<ModuleReport>
  /**
   * Compiles the shader programs that the first hit, decal or effect would otherwise compile in the middle of a frame, then draws a throw-away blast (its particle materials
   * and lights make the materials recompile the first time they appear) and a fire and clears them, so a loading screen can pay those first-frame costs. Nothing of it stays
   * in the world, the log or the sound. Call it once the lights of the scene are set (a module that adds lights changes the programs).
   */
  warmUp(): void
  /** `warmUp` spread over tasks: what a loading screen awaits, so the browser never sees the page stop answering while the programs link. */
  warmUpAsync(): Promise<void>
  /** Animations of the aimed (or held) item: what the animations panel shows. */
  animations(): AnimationInfo | null
  /**
   * Play an animation clip of an item (default the held, else the aimed one). Returns false when there is no such item or clip. Poses are
   * offsets from the rest pose, interpolated linearly; the item keeps the last pose. Events are logged (and `sound` events reach `onSound`).
   */
  playAnimation(clipId: string, objectId?: string): boolean
  /**
   * Opens or closes a leaf (a door, a lid, a drawer: a part an `open_*` clip of the item moves) as the hand does with E: the hand goes to the handle, the leaf swings at the speed of
   * its mass and stops at what is in its way; a locked leaf only rattles. Default part: the first leaf of the object. Answers false when the object has no such leaf.
   */
  useLeaf(objectId: string, part?: string): boolean
  /** How open a leaf is, 0 closed to 1 open (default part: the first leaf). */
  leafOpening(objectId: string, part?: string): number
  /** The parts of an object that open by hand. */
  leaves(objectId: string): string[]
  /** Locks (or unlocks) a leaf, or every leaf of the object when `part` is left out: E then only rattles it. */
  lockLeaf(objectId: string, locked?: boolean, part?: string): void
  /** The leaf being worked by hand now, or null. */
  readonly door: RoomDoorState | null
  /** The bench of a loaded module (default the active one: the module of the last `openArea`, else the last loaded with a bench), or null. */
  bench(moduleId?: string): BenchHandle | null
  /**
   * Show a body for the player (or none with null). The room adds `root` to the scene, puts it at the player's feet with the player's yaw every
   * frame and calls `update` with the speed of the player's movement, Shift, the crouch/down set by `setAvatarState`, whether a firearm is in hand
   * and the camera pitch. Hidden in first person, shown in third. In third person the carried item follows `avatar.hand('R')`. The previous
   * avatar is taken out of the scene, not disposed.
   */
  setAvatar(avatar: RoomAvatar | null): void
  readonly avatar: RoomAvatar | null
  /**
   * A blow landed on the player's body (a module's body striking it): in the first person the view jolts along it (the head snapped `PLAYER_JOLT` degrees by its strength, back in a quarter of a
   * second), the edge of the screen flashes, the body plays its hit reaction (`RoomAvatar.hitBy`, in both views), and it is counted (`playerHits`) and logged.
   */
  strikePlayer(hit: RoomBodyHit): void
  /** The body sounds asked for (swings, hits, jumps, falls), oldest first, the last 64: what the checks count. */
  readonly bodySoundsPlayed: readonly string[]
  /** The blows the player's body took (`strikePlayer`), the last one, and the jolt of the view now (degrees). */
  readonly playerHits: { readonly count: number; readonly last: RoomBodyHit | null; readonly jolt: number }
  /**
   * A module's body laid the player out (a knockout in a fight): the view falls to the floor where the player stands (`Knock` of game-contracts, floored where it stands), stays there
   * `lieSeconds` and gets up; the controller does not walk meanwhile. With `blackout` the screen goes dark while it lies (the player passed out) and comes back as it gets up.
   * `away` is the horizontal way it is thrown (world): pushed back it lies on its back looking up, pushed from behind on its face.
   */
  knockOutPlayer(knock: RoomPlayerKnock): void
  /** The body `knockOutPlayer` laid down is on its feet before `lieSeconds` were over (struck as it got up): the view and the keys are the player's again, and a shove carries it. */
  standPlayer(): void
  /** The player knocked out now (`knockOutPlayer`): how dark the screen is (0 to 1) and whether the view is down; null on its feet. */
  readonly playerKnockout: { readonly blackout: number; readonly down: boolean } | null
  /**
   * A module's body shoved the player and the player keeps its feet (a stumble): the player is carried `distance` metres along `away` over `seconds` (eased, stopped by what is in the way), the
   * view snaps back and sways (`strength` 0 to 1: `SHOVE_JOLT`, 0 leaves the view alone: a step of the body's own; in the first person only unless `view` is `always`), and the controller does not walk meanwhile. A shove that fells the player is `knockOutPlayer` (without `blackout`).
   */
  shovePlayer(shove: RoomPlayerShove): void
  /** The shoves of modules the player took (`shovePlayer`): how many, and the one carrying the player now (seconds into it of its length) or null. */
  readonly playerShoves: { readonly count: number; readonly now: { readonly seconds: number; readonly of: number } | null }
  /** Adds a line to the key help (F1 or ?) for what a page adds to the room's keys (its digits, its buttons): answers the function that takes it off. */
  addKeyHelp(text: string): () => void
  /** Crouch and knocked-down state a player module drives (merged over what is set; the room fills the rest). `armed` forces the armed arms (`null`: follow the tool in hand again). */
  setAvatarState(state: { crouch?: boolean; down?: boolean; armed?: boolean | null }): void
  /** What the first-person arms were last given: the stance, how far the trigger finger is curled (0 extended to 1 pulled) and the targets. Read it on each shot to see the finger. */
  handState(): { stance: string; triggerFinger: number | null; targets: HandTargets | null }
  /** Draws the room from another camera (a debug view: the player's camera, the arms and the tool stay as they are) until it is given null. Look at the arms from the side or at a hand from 25 cm. */
  setDebugCamera(view: { position: Vec3; target: Vec3; fov?: number } | null): void
  /** What the avatar was last given. */
  avatarState(): RoomAvatarState
  /** The hands on the things taken: the working hand's (`both` when the thing takes two, `interactionHandsFor`) and the other hand's own thing, null with none. */
  handsHeld(): { readonly working: 'R' | 'L' | 'both' | null; readonly other: 'R' | 'L' | null }
  /** The room's body (game-player `createBodyVitals`): health, hunger, thirst, bleeding and wounds, live (a test may set them; the HUD and the item uses read them). */
  body(): BodyVitalsState
  /** `first` (the camera is the eye) or `third` (over the shoulder). V toggles it when a body is set. Logged as a `camera` action. */
  setCameraMode(mode: CameraMode): void
  /** Changes the over-the-shoulder view from now on (`TestRoomOptions.thirdPerson`): a page that keeps the camera's height when the body crouches sets `crouchUp` to `up`. */
  setThirdPerson(options: ThirdPersonOptions): void
  /** The over-the-shoulder view as it is now (`setThirdPerson`). */
  readonly thirdPerson: Readonly<Required<ThirdPersonOptions>>
  readonly cameraMode: CameraMode
  /** The view and the body's facing for a body that turns away from the view in the third person (`RoomViewControl`): a page hands it to the mannequin's play mode. */
  readonly viewControl: RoomViewControl
  /** Room counters and the active module's metrics, read now. */
  /**
   * Shakes the camera for the render that follows, by the shake of the effects world, and answers the function that puts it back. The room's own loop
   * wraps its render in it; a host that renders by itself calls it around its own `render`.
   */
  applyCamera(): () => void
  metrics(): { room: Partial<Record<RoomMetricId, number>>; module: Record<string, number | string> }
  /** What the frame scheduler measured: ms per phase of the last frame, substeps, and per deferred queue the work waiting, run, forced and the most frames anything waited. */
  frameStats?(): SchedulerStats
  dispose(): void
}

/** What `TestRoom.loadModule` did. */
export interface ModuleReport {
  module: string
  /** Catalogue ids added. */
  items: string[]
  /** Scenario ids added. */
  scenarios: string[]
  /** Every contract check passed. */
  ok: boolean
  /** Each failed check, in words. */
  problems: string[]
}

export interface AnimationInfo {
  objectId: string
  itemId: string
  name: string
  clips: Array<{ id: string; duration: number }>
  /** Clip playing now, if any. */
  playing: string | null
}

/**
 * One line of the behaviour log. Every destruction event becomes one entry with the material, the part status and the numbers that matter, plus
 * the player's actions (spawn, tool use, grab, drop, throw, disassemble) so a reader (a person or an agent) can check the behaviour is right.
 */
export interface LogEntry {
  /** Monotonic index. */
  seq: number
  /** Bench time in seconds. */
  t: number
  /**
   * `action` = something the player or a script did; `event` = a destruction event; `check` = a scenario assertion; `perf` = how the frame went (a summary
   * per second, slow frames with the systems that took the time, long tasks, page errors, a lost WebGL context, the session's id).
   */
  channel: 'action' | 'event' | 'check' | 'perf'
  /** Event or action type (`dent`, `hole`, `fracture`, `ignite`, `spawn`, `shoot`, `grab`, `throw`, `disassemble`...). */
  type: string
  objectId?: string
  itemId?: string
  part?: string
  material?: string
  /** Part status and numbers after the event (hp, maxHp, temperature, char, melt, liters, group count). */
  state?: Record<string, number | string | boolean>
  /** Everything else (energy, caliber, depth, diameter, fragment count, joint, tool, pass/fail...). */
  data?: Record<string, unknown>
  /** One human line in the bench locale, e.g. "Cadeira › perna_1 (madeira macia): amassado 4 mm, hp 38/60". */
  text: string
}

export interface TestRoomLog {
  entries(filter?: { channel?: LogEntry['channel']; type?: string; objectId?: string }): LogEntry[]
  clear(): void
  /** JSON array of entries. */
  toJSON(): string
  /** One JSON object per line (easy to grep and diff). */
  toNDJSON(): string
  /** Plain text lines (the on-screen panel). */
  toText(): string
  /**
   * Download the log as a file (`.ndjson` by default). In a claude.ai Artifact page (a `globalThis.claude.use('downloads')` that resolves) it asks the
   * viewer through the `downloads` capability (`ndjson` is saved as `.ndjson.txt`, the allowlist has no `.ndjson`); if the viewer declines, an
   * `export_cancelled` action line is logged. Elsewhere it uses a blob link.
   */
  download(format?: 'json' | 'ndjson' | 'txt'): Promise<void>
  /** Counts per event type and per material (quick summary for checks). */
  summary(): { byType: Record<string, number>; byMaterial: Record<string, number>; objects: number; destroyed: number }
  /** Listener for new entries and for in-place updates of coalesced ones (`updated` true, same entry object). */
  on(fn: (entry: LogEntry, updated: boolean) => void): () => void
  /** Write a line (hosts and scenarios add their own). `seq` and `t` (room time) are filled in. */
  add(entry: NewLogEntry): LogEntry
  /**
   * Write a line, or update in place the last line written with the same `key` when it was touched less than `windowS` seconds ago (default 1).
   * Used for noisy sequences: melting, dripping, taking something apart.
   */
  coalesce(key: string, entry: NewLogEntry, windowS?: number): LogEntry
}

/** What `TestRoomLog.add` takes. */
export type NewLogEntry = Omit<LogEntry, 'seq' | 't'> & { t?: number }

/** A scripted check: spawn things, act, then assert on the log and the world state. */
export interface TestRoomScenario {
  id: string
  /** Shown in the report (already translated). */
  name: string
  run: (ctx: ScenarioContext) => void | Promise<void>
}

export interface ScenarioContext {
  room: TestRoom
  /** Advance the simulation by `seconds` in fixed steps (no rendering needed). */
  step(seconds: number): void
  /** Record a pass/fail line in the log (`channel: 'check'`). */
  expect(condition: boolean, label: string, data?: Record<string, unknown>): void
}

export interface ScenarioReport {
  passed: number
  failed: number
  results: Array<{ id: string; name: string; ok: boolean; checks: Array<{ label: string; ok: boolean }> }>
}

export type { DestructionEvent, Vec3 }
export type { RoomPushEvent, RoomPushState } from './furniture-push'
export type {
  AnimationClipSpec,
  ItemAnimationContract,
  DestructibleImpl,
  TestableModule,
  TestableItem,
  ModuleScenario,
} from '@adatechnology/game-contracts'

export type { RoomSeat } from './seating'

/** What the trigger answered to `TestRoom.use`: the status of the weapons package's trigger. */
export type UseStatus = TriggerResult['status']


/** A knockout of the player by a module's body (`TestRoom.knockOutPlayer`): the way it is thrown (world, horizontal), the seconds the view lies on the floor, and whether the screen goes dark. */
/** A shove of the player by a module's body that does not fell it (`TestRoom.shovePlayer`): the way it carries the player (world, horizontal), how far (metres) and for how long (seconds), how hard (0 to 1). */
/**
 * A shove of the player (`shovePlayer`). `view` says through which camera the view snaps and sways: `first` (the default) only while the camera is the eye, since over the shoulder the body itself
 * shows the push (its stumble, its jolt) and a camera that shakes or turns with it turns the body too; `always` in both; `none` keeps only the physical movement. `planted`: the keys do not walk
 * while it lasts (a blow struck with the feet on the floor).
 */
export type RoomPlayerShove = { readonly away: readonly [number, number, number]; readonly distance: number; readonly seconds: number; readonly strength: number; readonly view?: 'first' | 'always' | 'none'; readonly planted?: boolean }
export type RoomPlayerKnock = { readonly away: readonly [number, number, number]; readonly lieSeconds: number; readonly blackout?: boolean; /** The knockout on now lasts `lieSeconds` more at least: the same one, not told again. Nothing with the player on its feet. */ readonly longer?: boolean }
