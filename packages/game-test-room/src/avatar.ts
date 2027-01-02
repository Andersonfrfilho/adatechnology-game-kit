/**
 * The player's body in the room and the third-person camera. Generic: the room knows an avatar only by this interface (a body from any package
 * that fits it, such as `createPlayerAvatar` of `@adatechnology/game-characters-three`), and no character code is imported here.
 */
import type * as THREE_NS from 'three'
import type { Vec3 } from '@adatechnology/game-destruction'
import type { ArmShell, BlowPhases, BodyClearance, BodyFoamAmounts, HandPose, HandTargets, ReachTrial } from '@adatechnology/game-contracts'
import { meleeStrikeClips } from '@adatechnology/game-weapons'

export interface RoomAvatarItemUse {
  readonly id: string
  readonly position: readonly [number, number, number]
  readonly rotation: readonly [number, number, number]
  /** How closed the other hand is when it works on the item (turning a cap off); the room brings it there with `reach`. */
  readonly gripL?: number
  /** Which arms a hand use takes (`HandUseDef.body` of game-items): the item to the mouth, or both hands together. Left out, the body goes by `id`. */
  readonly body?: 'mouth' | 'two_hands' | 'hand' | 'reach' | 'body' | 'scalp'
  /** The hand that holds the item, when it is the left one: the arms take the mirror image of the use. */
  readonly hand?: 'L'
}

/**
 * The speeds a body walks, runs and walks crouched at, m/s (`RoomAvatar.gaits`), and, left out when it goes at the same speed every way, the share of them it goes backwards and sideways at (walking and
 * running): a body goes slower back and to the side than forward, by the gait of its own clips. The room slows the player by the direction of the keys against the view: straight ahead is 1, straight
 * back `backward`, straight across `sideways`, a diagonal in between (the speed envelope is an ellipse through those, `directionFactorOf`).
 */
export type RoomAvatarGaits = {
  readonly walk: number
  readonly run: number
  readonly crouchWalk: number
  readonly backward?: { readonly walk: number; readonly run: number }
  readonly sideways?: { readonly walk: number; readonly run: number }
}

/**
 * The share of the gait's speed the player goes at when the keys ask `forward` (W minus S) and `right` (D minus A): 1 for a body without direction factors, and else the ellipse through 1 ahead, `backward`
 * behind and `sideways` across (`1 / hypot(forward / ahead, right / across)` on the unit direction). Crouched, the room's own speed stands.
 */
export const directionFactorOf = (gaits: RoomAvatarGaits | null, running: boolean, forward: number, right: number): number => {
  if (!gaits || (!gaits.backward && !gaits.sideways) || (!forward && !right)) return 1
  const kind = running ? 'run' : 'walk'
  const length = Math.hypot(forward, right)
  const ahead = forward < 0 ? (gaits.backward?.[kind] ?? 1) : 1
  const across = gaits.sideways?.[kind] ?? 1
  return 1 / Math.hypot(forward / length / ahead, right / length / across)
}

/** The body on the floor (`RoomAvatar.prone`): what the room walks it and sees it with. */
export interface RoomAvatarProne {
  /** The ground speed it is walked at, m/s (0 stands still). */
  readonly speed: number
  /** The eye's height over the feet lying, metres. */
  readonly eye: number
  /** How far down the body is, 0 on its feet to 1 lying: the eye goes from where the room has it standing (or crouched) to `eye` by it. */
  readonly depth: number
  /** The crouch the room holds meanwhile and after (the body's own choice: the first press of a double press of the crouch key toggled it, the body gives that back). */
  readonly crouched: boolean
  /** How far the view may pitch from there (radians, positive up); left out, as far as on its feet. */
  readonly pitch?: { readonly down: number; readonly up: number }
}

/** A low wall a body may go over in one move: how high its top is over the feet and how thick it is, metres. */
export type RoomVaultWall = { readonly height: number; readonly depth: number }
/** How a body goes over it: how far ahead of the body's place the wall's face is at the start of the move (m), the seconds played from a body `ahead` metres from the face, and how far its place has gone at `time` (m). */
export type RoomVault = {
  readonly front: number
  span(ahead: number): { readonly from: number; readonly to: number }
  along(time: number): number
}

/** What the room tells the avatar every frame. */
export interface RoomAvatarState {
  /** Ground speed of the player, m/s (from the movement of the feet, jumps ignored). */
  speed: number
  /** Shift held. */
  running: boolean
  /** The feet are off the floor: a jump or a fall (not a ladder, not flying). An avatar plays its jump and its landing by it; left out, on the floor. */
  airborne?: boolean
  crouch: boolean
  /** Crouched where there is no room to go down on a knee and turn on it (`RoomAvatar.kneelsAt`): it squats. */
  tight?: boolean
  /** Whether there is room on the floor within `radius` of (x, z): the body keeps the feet of its gait out of the walls beside it. */
  hasRoom?: (x: number, z: number, radius: number) => boolean
  /** How deep the body squats for a hand reaching low, 0 standing to 1 the deepest (`REACH.squat` of game-player). */
  squat?: number
  /** How far the body is risen on its toes, metres (a hand reaching above the head). */
  rise?: number
  down: boolean
  /** Which way the body falls while `down`: true face down, false on its back; left out, the avatar picks. A blast falls it the way it pushed. */
  fallForward?: boolean
  /** A firearm is the tool in hand. */
  armed: boolean
  /** Camera pitch, radians, positive looking up (the room's own convention). */
  pitch: number
  /** The pitch is moved by a paced driver (a reach's nod, `HandWork.nodding`): the body draws the trunk's bow over it as it is (`AvatarUpdate.pitchPaced`). */
  pitchPaced?: boolean
  /** Whether the player is carrying an item in hand. */
  holding?: boolean
  /** Active scripted item use (`drink`, `sip`, `chug`, `pour`, `open`, `close`, `tilt`). */
  itemUse?: RoomAvatarItemUse | null
  /** Hands on a piece of furniture: `grip` while the hold timer fills (`progress`), `push` walking with it, `strain` straining against what does not give. */
  push?: { readonly phase: 'grip' | 'push' | 'strain'; readonly progress: number } | null
  /** On a seat: the pose, the height of what the body rests on above the feet, and how far into the seat it is (0 on its feet, 1 seated). */
  seat?: { readonly pose: 'sit' | 'lie'; readonly surface: number; readonly progress?: number; readonly recline?: number } | null
  /** On a ladder (`ladder-climbing`): rungs climbed so far, with the fraction of the next, and 0 to 1 of the whole climb. */
  climb?: { readonly stride: number; readonly progress: number } | null
  /** Going over a low wall (`RoomAvatar.vault`): which wall, and the seconds into the body's move. */
  vault?: { readonly wall: RoomVaultWall; readonly time: number } | null
  /** In the water: the strokes swum and how fast, 0 floating still to 1 at a crawl. */
  swim?: { readonly stroke: number; readonly moving: number } | null
  /** Using a fixture standing (a toilet peed in standing, a plunger worked): the pose, the seconds since it began and 0 to 1 of its length. */
  fixture?: { readonly pose: 'relieve_stand' | 'plunge'; readonly time: number; readonly progress: number } | null
  /** A hand on a door, lid or drawer: `reach` to the handle, `swing` with it (`pull` toward the body or pushed away), `push` (the leaf going away shoved on once the handle is out of reach), `release`, `rattle` on a locked one; `height` of the hand over the feet, metres. */
  door?: { readonly phase: 'reach' | 'swing' | 'push' | 'release' | 'rattle'; readonly progress: number; readonly height: number; readonly pull: boolean } | null
  /** The world's time scale (slow motion): the body walks in real time, its strikes play at the world's pace, with the tools they swing and the blows they land. */
  clipRate?: number
  /** Foam on each place of the body while washing (`bodyFoamOf` of game-contracts), 0..1. */
  foam?: BodyFoamAmounts
}

/** What the room tells the first-person arms every frame, after the modules have placed the tool in the hands. */
export interface RoomFirstPersonState {
  /** The player's eye: the arms are drawn in its space. */
  camera: THREE_NS.Object3D
  /** Where the tool in the hands asks them to be (world space): the module's, else the carried item's, else null. */
  targets: HandTargets | null
  /** `hold` when something is held (targets), else the rest stance of the tool in hand (`relaxed`, `fists`...; `RoomOptions.handStances`). */
  stance: string
  /** How far the index finger of the shooting hand is curled, 0 extended along the frame to 1 pulled on the trigger; null when no tool asks for it. */
  triggerFinger: number | null
  speed: number
  running: boolean
  crouch: boolean
  /** The distance along a ray (world space) to the first thing in the room, or null: what the arms use to stop at a wall or a wardrobe. */
  contact(origin: [number, number, number], direction: [number, number, number], maxDistance: number): number | null
}

/** The places of the body a module asks for (`ModuleHost.bodySlot`): where a weapon is put away (`hip`, `belt`, `back`, `sling`) and where the ammunition is carried (`pouchChest`, `pouchBelt`, `pouchBag`, the arrows' `quiver`), and the corners of the mouth an archer anchors the string at (`anchorR`, `anchorL`). */
export type RoomBodySlot = 'hip' | 'belt' | 'back' | 'sling' | 'pouchChest' | 'pouchBelt' | 'pouchBag' | 'quiver' | 'anchorR' | 'anchorL'

const ROOM_BODY_SLOTS: ReadonlySet<string> = new Set<RoomBodySlot>(['hip', 'belt', 'back', 'sling', 'pouchChest', 'pouchBelt', 'pouchBag', 'quiver', 'anchorR', 'anchorL'])

export const isRoomBodySlot = (name: string): name is RoomBodySlot => ROOM_BODY_SLOTS.has(name)

/**
 * A blow that landed on the player's body (`TestRoom.strikePlayer`): the way it went (world, a unit vector: from the striker's shoulder to its fist), how hard (0 a touch to 1 a full blow) and where
 * it landed (`face`, `jaw`, `chin`, `chest`, `stomach`, `ribsL`, `ribsR`...; left out, the face). `fold`: the blow folds the body over it (one to the stomach): the head drops with the trunk instead
 * of snapping along the blow, so the first-person view jolts down.
 */
export interface RoomBodyHit {
  readonly direction: readonly [number, number, number]
  readonly strength: number
  readonly place?: string
  readonly fold?: boolean
}

/** A body the room can show. The room puts `root` at the player's feet turned to where the player looks: the body's front is +z (as the catalogue items'), so `rotation.y` is the player's yaw plus pi. */
export interface RoomAvatar {
  root: THREE_NS.Object3D
  /** The body's sex: the room tells the objects the body uses (how a toilet is used). */
  readonly sex?: 'male' | 'female'
  update(dt: number, state: RoomAvatarState): void
  /** A socket at a hand: the carried item follows `hand('R')` in third person. */
  hand?(side: 'R' | 'L'): THREE_NS.Object3D
  /** The joint of a shoulder: in third person the room rests a long gun's stock in the pocket just inside the right one (`ModuleHost.holdFrame`). */
  shoulder?(side: 'R' | 'L'): THREE_NS.Object3D
  /**
   * The joint of a shoulder as the body is drawn now, a reach's slide of the shoulder blade toward a far hand in (`shoulder` leaves it out: a reach is planned from the posed
   * one): the first-person arms take the body's shoulders through a blow from it, so the hands land where the body's do. Absent, `shoulder`.
   */
  drawnShoulder?(side: 'R' | 'L'): THREE_NS.Object3D
  /** The chest the shoulders hang from: the room lends it with `holdFrame` (`HoldFrame.chest`), the frame a blow's hands ride. */
  chest?(): THREE_NS.Object3D
  /** Where that arm delivers the palm in a blow, about its shoulder in the chest's frame (`ArmShell`): the room lends it with `holdFrame` (`HoldFrame.shell`). */
  armShell?(side: 'R' | 'L'): ArmShell
  /** The head and the trunk a blow's tool keeps out of, in the chest's frame (`BodyClearance`): the room lends it with `holdFrame` (`HoldFrame.clearance`). */
  clearance?(): BodyClearance
  /** That arm's length from the shoulder joint to the middle of the palm, stretched (world metres): the room lends it with `holdFrame` so a tool is held where this body's hand gets to. */
  armLength?(side: 'R' | 'L'): number
  /** How near and how far from the shoulder joint that arm delivers the palm in a blow (`HoldFrame.strike`): exactly where its reach stops the hand. */
  reachEnvelope?(side: 'R' | 'L', query: { readonly view?: boolean; readonly strike?: boolean }): { readonly near: number; readonly far: number; readonly step?: number }
  /** A place on the body that takes a weapon put away (`hip`, `back`): the room answers `ModuleHost.bodySlot` from it. */
  slot?(name: RoomBodySlot): THREE_NS.Object3D
  /** What the body wears (`PlayerAvatar.outfit` of game-characters-three): a garment is drawn on the parts it covers and rides the bones. */
  readonly outfit?: {
    wear(garment: { readonly id: string; readonly slots: readonly ('torso' | 'arms' | 'legs' | 'feet' | 'head' | 'eyes' | 'hands' | 'back')[]; readonly color: number; readonly model?: THREE_NS.Object3D; readonly sleeves?: 'short' | 'long'; readonly fit?: 'helmet' }): void
    takeOff(id: string): boolean
    readonly worn: readonly string[]
  }
  /**
   * Where the body's eyes are after its pose (world space), sampled before `reach`: with it the room draws the body in both views, puts the first-person camera there (pulled back out of
   * walls) and shoots, aims and reaches from there in both views. Without it the room keeps the player's own eye.
   */
  eye?(out?: THREE_NS.Vector3): THREE_NS.Vector3
  /** Optional stabilized eye for the live view. Scripted views still align the body using its anatomical eye. */
  viewEye?(out?: THREE_NS.Vector3): THREE_NS.Vector3
  /**
   * The eye drawn back to no more than `ahead` metres in front of the body's middle, as the body would draw it (the neck straightening first): the room asks
   * for it when something stands closer to the middle than the eye. Without it the room slides the eye straight back toward the middle at its height.
   */
  eyeWithin?(ahead: number, out?: THREE_NS.Vector3): THREE_NS.Vector3
  /**
   * How far the view may pitch while this body is set, radians from the level (`down` below it, `up` above it): the body's own anatomy (the neck, the head and the eyes), so the view
   * never goes where the body would show its inside. The room keeps `player.pitch` within it (a seat's own limits still rule while seated). Left out, the room's default (about 86 degrees each way).
   */
  pitchRange?(): { readonly down: number; readonly up: number }
  /**
   * True when this body draws its own arms in the first-person view (its arms are seen from its eyes and play its blows): the room then never draws the page's first-person arms
   * (`RoomOptions.firstPersonArms`) while it is worn, so no second pair of arms plays a blow over the body's. Left out, the page's arms are the ones of the view.
   */
  readonly ownArms?: boolean
  /** Hides the head and neck from `camera` while the view is `first` (shadows, mirrors and other cameras keep seeing them). */
  setView?(mode: CameraMode, camera: THREE_NS.Object3D | null, options?: { readonly arms?: boolean }): void
  /**
   * Plays the strike `clipId` (on the body, in both views) and answers the seconds until its impact, or null when this avatar has no such clip. The room then waits that long
   * before the blow lands (`strikeClips`); an avatar without `strike`, or one that answers null, gets the blow at the click.
   */
  strike?(clipId: string, options?: { leg?: 'left' | 'right'; hand?: 'left' | 'right' }): number | null
  /** The body is playing a `strike` now: a view a script asked for goes with its eyes meanwhile. Left out, such a view stays where it was asked. */
  striking?(): boolean
  /**
   * Raises (`on`) or lowers the body's bare-handed guard: the room's right button held with nothing in the hands and no weapon or tool (bare hands) raises it while held, instead of grabbing.
   * Answers whether the body took it (false: the right button grabs as without it). Left out, the right button grabs.
   */
  guard?(on: boolean): boolean
  /** A blow landed on the body (`TestRoom.strikePlayer`): the body plays its hit reaction (a flinch, a hand to the place hit), in both views. */
  hitBy?(hit: RoomBodyHit): void
  /**
   * The ground speeds this body's own gaits cover with the feet on the floor (m/s): the walk, the run (Shift) and the crouched walk. While the body is set, the player walks at
   * them instead of the room's own, so the walk key walks and Shift runs. Left out (or null), the room's speeds.
   */
  gaits?(): RoomAvatarGaits | null
  /**
   * The body lies face down (a crawl on the belly), or is going down or getting up: null on its feet; left out, the body never lies by its own choice. While it answers, the player neither runs, jumps
   * nor toggles the crouch with the keys (the body's own keys do). Limitation: the player's capsule is the standing one (it collides as on its feet, and a lying head can go into a wall); a lying capsule is a task of its own.
   */
  prone?(): RoomAvatarProne | null
  /**
   * How this body goes over a low wall in one move, or null when it cannot (too high, too thick, too short an arm): the jump key in front of one then plays it (`RoomAvatarState.vault`). Left out, or null, the room
   * climbs the wall as any edge.
   */
  vault?(wall: RoomVaultWall): RoomVault | null
  /** The elevation the body's head faces (radians from the level, positive up): a fall turns the first-person view there. Left out, a fall tips the view up or down by its way. */
  headElevation?(): number
  /**
   * The body is on its way to the floor in a fall, on it or getting up from it (never lying down by choice): the first-person view follows `headElevation` while it is, also in a fall the room knows
   * nothing of (one that ends face down, the player's from there). Without `headElevation` it turns nothing.
   */
  falling?(): boolean
  /**
   * Called after each `update`: a body whose place on the floor is not under its feet any more (it goes down on a knee, and turns on it) asks its player to go there. `move` takes the player, stopped by what
   * is in the way, and answers how far it went; the body stays with it.
   */
  settlePlace?(move: (dx: number, dz: number) => readonly [number, number]): void
  /** Crouching now would put the body on a knee: where on the floor (world), and how far round it the feet reach as it turns. The room walks it out of what is nearer first. Null: it would not. */
  kneelsAt?(): { readonly x: number; readonly z: number; readonly radius: number } | null
  /**
   * The strike, impact and recover seconds of a strike clip, from its events: the room sends them with the tool's `motion`, so the tool strikes on the body's beat. With its `end` (the body
   * back on its guard) a press of the punch while a blow plays is kept and throws the next one at that blow's contact (`opensAtOf` of game-player, window 1 by default), not at the end of its way back.
   */
  strikePhases?(clipId: string): BlowPhases | null
  /**
   * The side that leads in the body's fighting guard: `L` orthodox (a right-handed fighter), `R` southpaw (a left-handed one). The room throws the steps of a strike combo (written for the
   * orthodox guard) with the other hand for a southpaw, so the jab is always the lead hand's. Left out, orthodox.
   */
  lead?(): 'L' | 'R'
  /**
   * The foot the body put down since the last call (its walk cycle reached a heel strike), or null. The room asks after each `update` and sends the footfall to the
   * modules (`HostEvent` `footfall`), so the step is heard on the frame the foot is seen on the ground. Without it the room counts strides by distance.
   */
  footfall?(): 'left' | 'right' | null
  /**
   * Brings the body's hands to the tool in them (`HandTargets`, world space: the module's). The room calls it in both views every frame, after the modules have placed the tool and
   * before the render, with `view` (the eye's camera, and `contact` to keep the hands out of walls) in both views. An avatar without it keeps the hands where its own pose puts them.
   */
  reach?(targets: HandTargets | null, view?: RoomReachView): void
  /**
   * Where a hand ended after `reach` (world space, `HandPose`): on its target, short of it or turned from it where the arm stops as a person's does, or where a strike's clip has it; null
   * for a hand `reach` was not asked to bring. The room tells the module (`HandSeat`), so the tool rigid in that hand goes with it.
   */
  reached?(side: 'R' | 'L'): HandPose | null
  /** The body as drawn has come to the pose it was given (the joints ease after it): a hand worked from the body waits for it. Without it the body is drawn as posed. */
  posed?(): boolean
  /**
   * Where `reach(targets, view)` would bring each hand now, with the arms put back after: the room lends it to the modules (`ModuleHost.trialReach`), so a tool asks the hands only for
   * what the arms give before the room reaches. Null where `reach` would leave the arms to the pose. An avatar without it leaves the module to the room's `seat`.
   */
  trialReach?(targets: HandTargets, view?: RoomReachView): ReachTrial | null
  /**
   * `read` on the body as its `update` left it: after the room's reach, the body is put back to its pose before that reach for the call and then to the reached one. The room
   * reads its hold frames through it, so a module asking after the reach (a deferred job) reads what it would before. A body without it is read as it is.
   */
  whileUpdated?<T>(read: () => T): T
  /**
   * Closes the fingers of a hand on the thing the room seated in it (`held`, world space): each finger until it touches the drawn surface. The room calls it after it seats a held
   * thing in the hand `reached` answered, in both views; null leaves the fingers as `reach` closed them. An avatar without it keeps the closure of `HandTargets.grip`.
   */
  grasp?(side: 'R' | 'L', held: THREE_NS.Object3D | null): void
}

/** The first-person view the body's hands keep to: the camera, and the room's ray (`contact`) so a hand stops before a wall. */
export interface RoomReachView {
  camera: THREE_NS.Object3D
  keepOutside?: { contact(origin: [number, number, number], direction: [number, number, number], maxDistance: number): number | null }
}

/** Which leg a kick uses: `alternate` swaps at each kick (right first). */
export type KickLeg = 'alternate' | 'left' | 'right'
/** Which hand a punch uses: `alternate` swaps at each punch (right first). */
export type PunchHand = 'alternate' | 'left' | 'right'

export type CameraMode = 'first' | 'third'

/** Which clip a melee tool plays before its blow lands (`TestRoomOptions.strikeClips`). */
export const DEFAULT_STRIKE_CLIPS: Readonly<Record<string, string>> = { ...meleeStrikeClips(), hand: 'punch_right', fists: 'punch_right', brass_knuckles: 'punch_right', shove: 'shove_two_hands', kick: 'front_kick', shovel: 'shovel_swing' }
/** The first-person stance of the tools that choose one (`TestRoomOptions.handStances`). */
export const DEFAULT_HAND_STANCES: Readonly<Record<string, string>> = { fists: 'fists' }

/**
 * The over-the-shoulder view, metres. Defaults are the numbers of the team game's shoulder camera
 * (`site/pages/jogo/zombiada-modo-livre.html`, `cameraUpdate`, line 76546): `view.cb` 3.8 back, `view.cs` 0.9 to the side, `view.cu` 1.95 high
 * (1.4 crouched), the `+ 0.1` lift of the camera at line 76551, and three probe rays (centre and +-0.2 m, line 76557) that pull the camera in
 * 0.3 m short of a wall (`h.t - 0.3`, never closer than 0.2 m) and let it out again slowly (`dt * 4`, line 76558).
 */
export interface ThirdPersonOptions {
  /** Distance behind the pivot. Default 3.8. */
  back?: number
  /** Pivot offset to the right of the player (negative: left shoulder). Default 0.9. */
  side?: number
  /** Pivot height above the feet. Default 1.95. */
  up?: number
  /** Pivot height above the feet while crouched. Default 1.4. */
  crouchUp?: number
  /** Extra height of the camera over the line from the pivot. Default 0.1. */
  lift?: number
  /** How far short of a wall the camera stops. Default 0.3. */
  margin?: number
  /** Closest the camera comes to the pivot. Default 0.2. */
  minDistance?: number
  /** Sideways offsets of the probe rays. Default `[0, 0.2, -0.2]`. */
  probes?: readonly number[]
  /** Per second rate at which the camera returns after a wall is gone. Default 4. */
  recover?: number
  /** Where the camera stands while a weapon is aimed (`ModuleHost.setShoulderAim`): close over the shoulder, on the same side. Default 1.25 back, 0.52 aside, 1.74 up, 1.22 up crouched. */
  aimed?: ShoulderAim
}

export type ShoulderAim = { readonly back: number; readonly side: number; readonly up: number; readonly crouchUp: number }

export const THIRD_PERSON_DEFAULTS: Required<ThirdPersonOptions> = {
  back: 3.8,
  side: 0.9,
  up: 1.95,
  crouchUp: 1.4,
  lift: 0.1,
  margin: 0.3,
  minDistance: 0.2,
  probes: [0, 0.2, -0.2],
  recover: 4,
  aimed: { back: 1.25, side: 0.52, up: 1.74, crouchUp: 1.22 },
}

/** The shoulder view `share` of the way in for an aimed weapon, written into `into` (asked several times a frame). */
export function shoulderAimed(options: Required<ThirdPersonOptions>, share: number, into: Required<ThirdPersonOptions>): Required<ThirdPersonOptions> {
  if (share <= 0) return options
  const k = Math.min(1, share), eased = k * k * (3 - 2 * k)
  const { aimed } = options
  Object.assign(into, options)
  into.back = options.back + (aimed.back - options.back) * eased
  into.side = options.side + (Math.sign(options.side || 1) * aimed.side - options.side) * eased
  into.up = options.up + (aimed.up - options.up) * eased
  into.crouchUp = options.crouchUp + (aimed.crouchUp - options.crouchUp) * eased
  return into
}

/** First blocking distance along a ray from `origin` (unit `direction`) within `max`, or null. */
export type FreeProbe = (origin: Vec3, direction: Vec3, max: number) => number | null

export interface ThirdPersonInput {
  x: number
  z: number
  feet: number
  yaw: number
  pitch: number
  crouch: boolean
}

export interface ThirdPersonPose {
  /** Where the camera stands (pulled in to `free`). */
  position: Vec3
  /** Where the camera would stand `distance` metres from the pivot along the same line. */
  at(distance: number): Vec3
  /** The point it looks past (the shoulder pivot). */
  pivot: Vec3
  /** Unit view direction, the same as the first-person one. */
  direction: Vec3
  /** The distance from pivot the view asks for, and how far a wall lets it go. */
  wanted: number
  free: number
}

/** The camera of the shoulder view: behind and beside the player along the view direction, pulled in against walls. */
export function thirdPersonPose(input: ThirdPersonInput, options: Required<ThirdPersonOptions>, probe: FreeProbe): ThirdPersonPose {
  const cy = Math.cos(input.pitch)
  const d: Vec3 = [-Math.sin(input.yaw) * cy, Math.sin(input.pitch), -Math.cos(input.yaw) * cy]
  const rx = Math.cos(input.yaw)
  const rz = -Math.sin(input.yaw)
  const pivotY = input.feet + (input.crouch ? options.crouchUp : options.up)
  const head: Vec3 = [input.x, pivotY, input.z]
  const ray: FreeProbe = (o, dir, max) => {
    const r = probe(o, dir, max)
    return r !== null && r <= max ? r : null
  }
  // Keep the shoulder pivot on the player's side of any wall beside them.
  const way = options.side < 0 ? -1 : 1
  const sideHit = ray(head, [rx * way, 0, rz * way], Math.abs(options.side) + options.margin)
  let side = sideHit !== null ? way * Math.max(0, sideHit - options.margin) : options.side
  const dx = -d[0] * options.back
  const dy = -d[1] * options.back + options.lift
  const dz = -d[2] * options.back
  const wanted = Math.hypot(dx, dy, dz)
  const dir: Vec3 = [dx / wanted, dy / wanted, dz / wanted]
  const clampHit = (hit: number | null): number => (hit === null ? wanted : Math.max(options.minDistance, hit - options.margin))
  const scanBack = (p: Vec3): number => {
    let best = wanted
    for (const o of options.probes) {
      let off = o
      if (o !== 0) {
        const s = Math.sign(o)
        const oHit = ray(p, [rx * s, 0, rz * s], Math.abs(o) + options.margin)
        if (oHit !== null) off = s * Math.max(0, oHit - options.margin)
      }
      best = Math.min(best, clampHit(ray([p[0] + rx * off, p[1], p[2] + rz * off], dir, wanted)))
    }
    for (const v of [0.15, -0.15]) {
      const s = Math.sign(v)
      const vHit = ray(p, [0, s, 0], Math.abs(v) + options.margin)
      const vy = vHit !== null ? s * Math.max(0, vHit - options.margin) : v
      if (vy !== 0) best = Math.min(best, clampHit(ray([p[0], p[1] + vy, p[2]], dir, wanted)))
    }
    return best
  }
  let pivot: Vec3 = [head[0] + rx * side, pivotY, head[2] + rz * side]
  let free = scanBack(pivot)
  const atFrom = (p: Vec3, distance: number): Vec3 => [p[0] + dir[0] * distance, Math.max(0.1, p[1] + dir[1] * distance), p[2] + dir[2] * distance]
  // Also ensure the direct line from the head to the camera never cuts across a wall corner.
  const cam0 = atFrom(pivot, free)
  const tx = cam0[0] - head[0]
  const ty = cam0[1] - head[1]
  const tz = cam0[2] - head[2]
  const len = Math.hypot(tx, ty, tz)
  if (len > 1e-4) {
    const headHit = ray(head, [tx / len, ty / len, tz / len], len)
    if (headHit !== null) {
      const safeLen = Math.max(options.minDistance, headHit - options.margin)
      const k = Math.min(1, safeLen / len)
      side *= k
      free *= k
      pivot = [head[0] + rx * side, pivotY, head[2] + rz * side]
    }
  }
  const at = (distance: number): Vec3 => atFrom(pivot, distance)
  return { position: at(free), at, pivot, direction: d, wanted, free }
}
