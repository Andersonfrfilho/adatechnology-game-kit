import type * as THREE_NS from 'three'
import type { Blocked } from './module-blockers'
import { squatShoulder } from '@adatechnology/game-contracts'
import type { Knock } from '@adatechnology/game-contracts'
import type { Vec3 } from '@adatechnology/game-destruction'
import type { BodyId, PhysicsServices } from '@adatechnology/game-physics'
import type { Scheduler } from '@adatechnology/game-runtime'

import { createFallView, FALL_PITCH_DOWN_MAX, FALL_PITCH_UP_HEADLESS, FALL_PITCH_UP_MAX } from './fall-view'
import { directionFactorOf } from './avatar'
import type { RoomAvatarGaits, RoomAvatarProne } from './avatar'
import { LANDING_MIN_SPEED, PLAYER_RADIUS, SLAM_MIN_SPEED } from './locomotion'
import type { Locomotion } from './locomotion'
import { createOwnLocomotion } from './own-locomotion'
import { createWheelState, wheelDeltaPx, wheelStep } from './wheel-steps'
import { createEngineLocomotion } from './player-body'
import type { EngineBody } from './player-body'
import { servicesIgnoringOwnShadow } from './thrower-ignores-own-shadow'

export { LANDING_MIN_SPEED, PLAYER_RADIUS, SLAM_MIN_SPEED }

export interface PlayerHooks {
  /** Primary button pressed / released (use the tool). `click` is a press without a drag, for the no-pointer-lock fallback. */
  primaryDown(): void
  primaryUp(): void
  secondary(): void
  /** The secondary button released (a trigger held on it, with a tool in each hand). */
  secondaryUp?(): void
  key(code: string, down: boolean, event: KeyboardEvent): void
  wheel(direction: 1 | -1): void
  /** Takes a move of the mouse for another view; true, the player does not turn. */
  look?(dx: number, dy: number): boolean
}

export interface PlayerOptions {
  camera: THREE_NS.PerspectiveCamera
  dom: HTMLElement
  /** `[minX, minZ, maxX, maxZ]` boxes to stay out of. */
  colliders: Array<[number, number, number, number]>
  /** Extra places to stay out of, asked on every step (a module's walls): `(x, z, radius) => blocked`. The set may change while the player walks. */
  blockers?: ReadonlySet<Blocked>
  /** The blockers that have a body in the physics world: the body stops the player, so the veto skips them. */
  bodiedBlockers?: ReadonlySet<Blocked>
  /**
   * What stands where the body would be, asked on every step with the feet height: `floor` is the highest top it can step onto there (a low
   * heap of debris; 0 is the floor), `blocked` that something taller is in the way. Without it the floor is flat and only the colliders stop. `bodiless`: only what the
   * physics world has no body for (the veto of the engine path).
   */
  footing?: (x: number, z: number, radius: number, feet: number, bodiless?: boolean) => { floor: number; blocked: boolean }
  /**
   * The physics world of the room's loop: the body is then a walker in it (`player-body.ts`) and the view stands where the feet are drawn between the last two
   * steps, set in the scheduler's `present` phase. Without it the room walks the player itself.
   */
  engine?: EngineBody & { readonly scheduler: Pick<Scheduler, 'add' | 'timeScale'>; /** Whether the frame running steps the world by the loop's own remainder, with no tick of the scheduler. */ readonly isPreTick?: () => boolean }
  /**
   * Runs after the player moves the view between the room's own steps (the view standing on the drawn feet, the kick of a shot, a scripted walk): the view is then
   * at the player's own eye, and the room puts the body's eyes back where it wants the camera before anything (the weapon in the hands) is placed against it.
   */
  afterView?: () => void
  /** The feet are where this frame draws them (`drawnX`): the room puts the body there, with the view. Not called on a frame after a `moveBy`. */
  onDrawn?: () => void
  /** Half size of the arena. */
  limit: number
  start: Vec3
  hooks: PlayerHooks
  /** The walk, run and crouched-walk speeds of the body the player wears (`RoomAvatar.gaits`), asked every step: null keeps the room's own. */
  gaitsOf?: () => RoomAvatarGaits | null
  /** The body lies face down (`RoomAvatar.prone`), asked every step: the speed it crawls at and the eye's height over the feet, or null on its feet. */
  proneOf?: () => RoomAvatarProne | null
  /** The elevation of the body's head (`RoomAvatar.headElevation`): a fall turns the view where it faces. */
  headElevationOf?: () => number | null
  /** Whether the player's body is down by a fall, with or without a knock of the room (`RoomAvatar.falling`). */
  fallingOf?: () => boolean
  /** Whether the camera is at the body's eyes (default yes). From outside, a fall does not hold the mouse to its limits: that camera takes only the player's own pitch. */
  atEyesOf?: () => boolean
  /** `KeyboardEvent.code`s that crouch (default `['KeyC']`): a tap stays crouched until the next tap, a longer press crouches while held. Ctrl is not one by default: Ctrl+W closes the tab and no page can stop it. */
  crouchKeys?: readonly string[]
  /** Height of the ground the player walks on (a crater, a heap). Default flat at 0. */
  floorAt?: (x: number, z: number) => number
  /** What is left of the walking speed here, 0..1 (mud, snow, water). */
  speedAt?: (x: number, z: number) => number
  /** The feet leave the floor on a jump, or meet it again after a fall (`speed`: m/s downward at the touch). For the body's sounds. */
  /**
   * A body thrown by a knock hit something on its way (`obstacle`: a wall, a car, a cupboard, which stopped it) or the floor (`ground`, falling): `speed` m/s into it,
   * `direction` the unit way it was going. For the impact on what it hit, the sound and the hurt.
   */
  onSlam?(event: PlayerSlam): void
  onFeet?: (event: PlayerFeetEvent) => void
  /** How the view comes back after a shot's kick (`kick`): the share of each kick that returns and the seconds it takes to return most of it. Default `RECOIL_RETURN`. */
  recoilReturn?: { readonly share: number; readonly seconds: number }
}

/** The view comes back down after each kick, as the shooter brings the gun back on target: 70 % of the kick within about a quarter of a second; the rest stays, so a long burst still climbs. */
export const RECOIL_RETURN = { share: 0.7, seconds: 0.25 } as const

/** What the feet did this frame: a jump, or a landing with the speed of the fall (a jump on the spot comes down at about 4.6 m/s). */
export type PlayerFeetEvent = { readonly type: 'jump' } | { readonly type: 'land'; readonly speed: number }

/** A thrown body meeting a wall or the floor (`PlayerOptions.onSlam`). */
export interface PlayerSlam {
  readonly against: 'obstacle' | 'ground'
  readonly speed: number
  readonly direction: Vec3
}

/** How far the view may turn (`Player.setLookLimit`): a seat keeps it toward its facing, and lying down above the chest. */
export type LookLimit = { readonly yaw: number; readonly range: number; readonly pitchMin?: number; readonly pitchMax?: number }

export interface Player {
  readonly yaw: number
  readonly pitch: number
  readonly locked: boolean
  /** Where the feet are: x and z on the floor, y above it (a jump lifts it). The eye is `EYE` above, the camera sits there. */
  readonly x: number
  readonly z: number
  readonly feet: number
  /** The feet as the body is drawn: after a step up (a sill, a heap) they climb it over a few frames while `feet` is on it at once. */
  readonly drawnFeet: number
  /** Where the body is drawn on the floor plane: `x` and `z`, or, on the engine path, the feet between the last two fixed steps. */
  readonly drawnX: number
  readonly drawnZ: number
  /** Where this frame is going to draw it, for what is posed before the fixed steps run; what they stop it at is known only then (`drawnX`). */
  comes(): { readonly x: number; readonly z: number }
  /** Feet position. */
  readonly position: Vec3
  /** Horizontal metres per second walked in the last update. */
  readonly speed: number
  readonly running: boolean
  /** The feet are on the floor (not in a jump or a fall). */
  readonly grounded: boolean
  /** Whether the player is in free flight / noclip mode (bypasses gravity and colliders). */
  readonly flying: boolean
  /** The physics services with every swept piece born from now on ignoring the player's own body (what leaves the hand must not hit it). */
  ignoringOwnBody(services: PhysicsServices): PhysicsServices
  /** The body the world sees of the player (engine only), for what the player carries to pass through. */
  shadowBody(): BodyId | undefined
  /** Every body of the world the player owns: the walker's shadow and any body a module lends (`lendOwnBody`, the swimmer's float body while it swims). A query that leaves the player out ignores all of them. */
  ownBodies(): readonly BodyId[]
  /** A module's body of the player, read when the player's own bodies are asked: null while it has none. */
  lendOwnBody(source: () => BodyId | null): void
  /** The body is a walker in the physics world (`PlayerOptions.engine`). */
  readonly engine: boolean
  toggleFly(): boolean
  setFly(enabled: boolean): void
  /** Whether the player is crouched (a crouch key tapped or held): the eye sinks and the walk slows. */
  readonly crouching: boolean
  /**
   * The body's posture for a hand that reaches (`createReachBody` of game-player, already eased at a body's pace): squatted `squat` deep (0 standing to 1 the deepest, the
   * shoulder `squatShoulder` down) and risen `rise` metres on its toes; (0, 0) stands it up. The eye goes down and up with the shoulder.
   */
  posture(squat: number, rise: number): void
  /** How deep the body is squatted now for a reach, 0..1. */
  readonly squat: number
  /** How far the body is risen on its toes now, metres. */
  readonly rise: number
  /** Held keys, by `KeyboardEvent.code`. */
  keys: ReadonlySet<string>
  /** One frame. `knockDt`, the time a knock moves on (the fall, the lie, the getting up): 0 while the world is paused, so the view does not rise from a body that stays down. */
  update(dt: number, knockDt?: number): void
  setPose(position: Vec3, yaw: number, pitch: number): void
  /** Put the eye at `position` looking at `target`. */
  look(position: Vec3, target: Vec3): void
  /** Camera kick in degrees. */
  kick(pitchDeg: number, yawDeg: number): void
  /**
   * Jolts the view (the head snapped by a blow): `pitch`, `yaw` and `roll` radians, reached in `JOLT_RISE` s and all of it back over `seconds` (the aim, the yaw and the pitch the player set do not move:
   * only the eye's turn). A jolt over one playing takes its place.
   */
  jolt(pitch: number, yaw: number, roll: number, seconds: number): void
  /** The jolt's turn of the view now (radians), or zeros. */
  readonly jolted: { readonly pitch: number; readonly yaw: number; readonly roll: number }
  /** Turns the view by radians that do not come back on their own (a tired arm's sway: the next step turns it back). */
  turnBy(pitch: number, yaw: number): void
  /** Move the player by a world offset on the floor plane, stopped by the colliders and the arena limit (scripted walks); `beyondEdge`: a player already beyond that limit (an area laid outside) is moved too. */
  moveBy(dx: number, dz: number, beyondEdge?: boolean): void
  /** Where `moveBy` would take a body standing at `from` (x, z), nothing moved. */
  wayOf(from: readonly [number, number], dx: number, dz: number, beyondEdge?: boolean): readonly [number, number]
  /** Where the keys ask to go on the floor: a unit `[x, z]`, or `[0, 0]`. */
  readonly walkIntent: readonly [number, number]
  /** How many times the mouse has turned the view: the player looks for themself from there on (a view a script asked for ends). */
  readonly turns: number
  /** Whether a body can stand at this point (arena, colliders, blockers). */
  canStand(x: number, z: number): boolean
  /** While held the keys do not walk or jump: whoever holds it moves the player with `moveBy` (pushing a piece of furniture). */
  setWalkHeld(held: boolean): void
  /** The feet stay where they are for these seconds (`RoomPlayerShove.planted`): the keys do not walk or jump, whoever else holds the walk. */
  plantFor(seconds: number): void
  /** A module places the player itself (a vehicle, an aircraft): like `setWalkHeld`, and on the engine path the body also leaves the world while it lasts. */
  hold(held: boolean): void
  /** Seated, the body stays at the height its pose set: what it sits on is not a step to climb and it does not fall. */
  setSeated(seated: boolean): void
  /** Afloat (swimming), the body stays where its pose put the eye, over the floor or not, and does not fall. */
  setAfloat(afloat: boolean): void
  /** Lowers the eye by this many metres, eased (bending over something low); 0 stands up. */
  setBend(metres: number): void
  /** Turns the eye down by this many radians over the look, the look itself kept (the eyes on the food raised to the mouth); 0 looks where the look is. */
  setNod(radians: number): void
  /** Keeps the view within `range` radians of `yaw`, and the pitch between `pitchMin` and `pitchMax` when given; null frees it. */
  setLookLimit(limit: LookLimit | null): void
  /** How far the view may pitch (radians, positive up) while no seat limits it, the body's own range (`RoomAvatar.pitchRange`); null gives back the default. The pitch is brought inside it at once. */
  setPitchRange(range: { readonly down: number; readonly up: number } | null): void
  /** The floor offset the player tried to walk (keys, `moveBy`, `walk`) since the last call, blocked or not; the call resets it. */
  takeWish(): [number, number]
  /** Walk by hand (tests): moves the player `forward` and `right` metres along its facing. */
  walk(forward: number, right: number): void
  /**
   * A blast's shove (`knockOf` of game-contracts): the body is thrown with its velocity, slides and stops against what is in the way, and, when the knock takes it off
   * its feet, falls, lies a while and gets up. The keys do nothing until it stands again. A second knock while one is on adds its velocity.
   */
  knock(knock: Knock): void
  /** The knock on now, or null: `lying` 0..1 says how far down the body is. */
  readonly knocked: Readonly<Knock> | null
  /** The knock is over: the player is on its feet from now on. */
  standUp(): void
  /** Whether the knock that put the body down pushed it toward its facing (falls face down) rather than from the front (falls on its back). */
  readonly knockedForward: boolean
  /** Seconds of stun left from a blast (the view sways), 0 when clear. */
  readonly stunned: number
  dispose(): void
}

const EYE = 1.7
const WALK = 3.4
/** How far (m) the eye sinks when crouched, the speed of a crouched walk, and how fast the eye goes down and up (per second). */
export const CROUCH_DROP = 0.55
const CROUCH_WALK = 1.7
const CROUCH_RATE = 9
/** How fast the eye goes down to the floor and up from it as the body lies down and gets up (per second). */
const PRONE_RATE = 5
const BEND_RATE = 7
/** A crouch key released within this many seconds was a tap, which stays crouched; a longer press was a hold. */
const CROUCH_TAP = 0.25
const RUN = 6.2
const LOOK = 0.0022
/** How far the view pitches up or down when no body limits it, radians. */
const PITCH_LIMIT = 1.5
/** Height of the eye (m above the floor) of a body lying on the floor (`fall-view.ts` turns the view). */
const LYING_EYE = 0.3
/** The sway of a stunned view: radians of pitch and roll at full stun, reached with `STUN_FULL` seconds or more left. */
const STUN_PITCH = 0.05
const STUN_ROLL = 0.08
const STUN_FULL = 2
/** Seconds a jolt of the view takes to snap the head over (`Player.jolt`; declared: a blow's snap is a few hundredths of a second). */
export const JOLT_RISE = 0.04
/** How far a blow on the player snaps the view (degrees, a touch to a full blow: `RoomBodyHit.strength`) and the seconds it takes to come back (`TestRoom.strikePlayer`; declared). */
export const BLOW_JOLT = { minDeg: 3, maxDeg: 6, seconds: 0.25 } as const

/**
 * The jolt of the view a blow on the player makes (`TestRoom.strikePlayer`), radians, for a player looking along `yaw`: the head snaps the way the blow went, seen from the view (across it the
 * head turns, a blow going to the view's right turning it right, with a little roll; into the face the head goes back and the view up), `BLOW_JOLT` degrees by its strength. A blow that folds the
 * body (`fold`: one to the stomach) takes the head down with the trunk: the view jolts down by as much.
 */
export const blowJoltOf = (hit: { readonly direction: readonly [number, number, number]; readonly strength: number; readonly fold?: boolean }, yaw: number): { readonly pitch: number; readonly yaw: number; readonly roll: number } => {
  const strength = Math.min(1, Math.max(0, hit.strength))
  const angle = ((BLOW_JOLT.minDeg + (BLOW_JOLT.maxDeg - BLOW_JOLT.minDeg) * strength) * Math.PI) / 180
  if (hit.fold) return { pitch: -angle, yaw: 0, roll: 0 }
  const [dx, , dz] = hit.direction
  const across = dx * Math.cos(yaw) - dz * Math.sin(yaw)
  const back = dx * Math.sin(yaw) + dz * Math.cos(yaw)
  const length = Math.hypot(across, back)
  const a = length > 1e-6 ? across / length : 0
  const b = length > 1e-6 ? back / length : 1
  // a blow across rolls the head a little with the turn; the whole snap is `angle`
  const whole = Math.hypot(b, a, 0.4 * a)
  return { pitch: (angle * b) / whole, yaw: (-angle * a) / whole, roll: (-0.4 * angle * a) / whole }
}

/**
 * First-person controller: WASD, Shift, Space, mouse look with pointer lock, and a drag-to-look fallback for pages where the lock is not
 * available (iframes, headless browsers, touch). In the fallback a press that does not move is a click (tool use), a drag looks around.
 */
export function createPlayer(THREE: typeof THREE_NS, o: PlayerOptions): Player {
  const cam = o.camera
  let yaw = 0
  let pitch = 0
  const recoilReturn = o.recoilReturn ?? RECOIL_RETURN
  // what is still to come back of the kicks, radians
  const recoilDebt = { pitch: 0, yaw: 0 }
  const returnRecoil = (dt: number): void => {
    if (Math.abs(recoilDebt.pitch) + Math.abs(recoilDebt.yaw) < 1e-6) return
    const k = 1 - Math.exp((-3 * dt) / Math.max(1e-3, recoilReturn.seconds))
    const back = { pitch: recoilDebt.pitch * k, yaw: recoilDebt.yaw * k }
    recoilDebt.pitch -= back.pitch
    recoilDebt.yaw -= back.yaw
    pitch = clampPitch(pitch - back.pitch)
    yaw -= back.yaw
    apply()
  }
  let eye = EYE
  let crouch = 0
  /** How far the body lies face down, 0 on its feet to 1 (eased), and the eye's height over the feet it lies at (`PlayerOptions.proneOf`). */
  let prone = 0
  let proneEye = 0.3
  let bend = 0
  let bendTarget = 0
  let locked = false
  const keys = new Set<string>()
  const crouchKeys = o.crouchKeys ?? ['KeyC']
  const isCrouchHeld = (): boolean => crouchKeys.some((code) => keys.has(code))
  let crouchLatched = false
  let crouchPress: { held: number; latched: boolean } | null = null
  let squatNow = 0
  const squatMove: [number, number] = [0, 0]
  let riseNow = 0
  const isCrouched = (): boolean => crouchLatched || isCrouchHeld()
  const pressCrouch = (code: string): void => {
    if (crouchKeys.includes(code) && !isCrouchHeld()) crouchPress = { held: 0, latched: crouchLatched }
  }
  const releaseCrouch = (code: string): void => {
    if (!crouchKeys.includes(code) || !crouchPress || isCrouchHeld()) return
    crouchLatched = crouchPress.held < CROUCH_TAP ? !crouchPress.latched : false
    crouchPress = null
  }
  const euler = new THREE.Euler(0, 0, 0, 'YXZ')
  /** The jolt playing: its full turn, its clock and its way back (`jolt`). */
  const jolt = { pitch: 0, yaw: 0, roll: 0, t: 0, seconds: 0 }
  const jolted = { pitch: 0, yaw: 0, roll: 0 }
  const joltShare = (): number => {
    if (jolt.seconds <= 0) return 0
    const ease = (x: number): number => {
      const c = Math.min(1, Math.max(0, x))
      return c * c * (3 - 2 * c)
    }
    return jolt.t < JOLT_RISE ? ease(jolt.t / JOLT_RISE) : 1 - ease((jolt.t - JOLT_RISE) / jolt.seconds)
  }
  const lent: Array<() => BodyId | null> = []
  const ownBodies = (): readonly BodyId[] => {
    const own: BodyId[] = []
    const shadow = locomotion.shadowBody?.()
    if (shadow !== undefined) own.push(shadow)
    for (const source of lent) {
      const body = source()
      if (body !== null) own.push(body)
    }
    return own
  }
  const locomotion: Locomotion = o.engine ? createEngineLocomotion(o, o.start, o.engine) : createOwnLocomotion(o, o.start)

  /** The knock of a blast on the body, while it lasts. */
  let knocked: Knock | null = null
  let knockedForward = false
  /** Seconds of stun left, and the phase of the sway it gives the view. */
  let stunLeft = 0
  let stunPhase = 0
  /** How far the eye turns down under the look (`setNod`). */
  let nod = 0
  /** Which way the view rolls when the body falls: toward the side the shove came from. */
  let rollSide = 1
  const fallView = createFallView()
  /** How far down the view's fall has the body, 0 to 1 (`stepFallView`). */
  let fallNow = 0
  const fallState = { look: 0, fallen: 0, head: null as number | null, faceDown: false, rollSide: 0 }
  const apply = (): void => {
    const lying = knocked?.lying ?? 0
    // a fall eases in: the eye goes down to the floor; the turn of the view is `fallView`'s, stepped with the time
    const fallen = lying * lying * (3 - 2 * lying)
    // a stunned head sways: slow, uneven, fading as the stun wears off
    const sway = Math.min(1, stunLeft / STUN_FULL)
    const swayPitch = STUN_PITCH * sway * Math.sin(stunPhase * 1.3)
    const swayRoll = STUN_ROLL * sway * Math.sin(stunPhase * 0.9 + 1)
    const share = joltShare()
    jolted.pitch = jolt.pitch * share
    jolted.yaw = jolt.yaw * share
    jolted.roll = jolt.roll * share
    euler.set(pitch - nod * (1 - fallen) + fallView.pitch + swayPitch + jolted.pitch, yaw + jolted.yaw, fallView.roll + swayRoll + jolted.roll, 'YXZ')
    cam.quaternion.setFromEuler(euler)
    const upright = eye - CROUCH_DROP * crouch - squatShoulder(squatNow, squatMove)[0] - bend + riseNow
    const standing = upright + (proneEye - upright) * prone
    const posY = locomotion.flying ? locomotion.drawnFeet + standing : locomotion.drawnFeet + standing + (LYING_EYE - standing) * fallen
    cam.position.set(locomotion.drawnX, posY, locomotion.drawnZ)
    cam.updateMatrixWorld(true)
  }
  /** The view the player moved on its own, between the room's steps: the room puts the body's eyes back at once (`afterView`). */
  const applyMoved = (): void => {
    apply()
    o.afterView?.()
  }
  apply()
  // the view follows the feet as they are drawn between two fixed steps: the time waiting for one, the scheduler's or the loop's (`waiting`)
  // ... and so does the body, before the modules read either one: left where the input phase had it, a frame behind the view, it jumps against the view at every frame longer or shorter than the last
  // moved by somebody else (`moveBy`: a blow's step, a shove) the body posed its feet on the floor from where it stood: it stays there until its next pose
  let isCarried = false
  /** How far from the last step run this frame is drawn, seconds (null: it is drawn as it is). */
  let aheadThen: number | null = null
  /** The seconds that waited for a step as the last frame was drawn, and the time the world had run to as this one began. */
  let ahead = 0
  let ranTo = 0
  /** The seconds waiting for a step: the scheduler's, or, in a frame with no ticks, what the last frame left and this one's steps did not take. */
  const waiting = (context: { readonly alpha: number; readonly fixedDt: number }): number => (o.engine!.isPreTick?.() ? ahead : context.alpha * context.fixedDt)
  const coming = { x: 0, z: 0 }
  const stopComing = o.engine?.scheduler.add(
    (context) => {
      ranTo = o.engine!.services.loop.frame.time
      aheadThen = context.scripted || context.paused || context.fixedFrozen ? null : waiting(context) + context.dt * o.engine!.scheduler.timeScale
    },
    { phase: 'input', order: -500, id: 'player.coming' },
  )
  const stopDrawn = o.engine?.scheduler.add(
    (context) => {
      if (aheadThen !== null) ahead = Math.max(0, aheadThen - (o.engine!.services.loop.frame.time - ranTo))
      aheadThen = null
      if (context.scripted) return
      ahead = waiting(context)
      locomotion.present?.(ahead)
      if (!isCarried) o.onDrawn?.()
      isCarried = false
      applyMoved()
    },
    { phase: 'lateSimulate', order: -500, id: 'player.drawn' },
  )
  const stopPresent = o.engine?.scheduler.add(
    (context) => {
      if (!context.simulated || context.scripted) return
      locomotion.present?.(waiting(context))
      applyMoved()
    },
    { phase: 'present', order: -100, id: 'player.present' },
  )

  /** The keys' forward (W minus S) and right (D minus A), each -1, 0 or 1, against the view. */
  const walkAxes = (): readonly [number, number] => [
    (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0),
    (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0),
  ]
  const walkKeys = (): readonly [number, number] => {
    const [f, r] = walkAxes()
    if (!f && !r) return [0, 0]
    const len = Math.hypot(f, r)
    return [(-Math.sin(yaw) * f + Math.cos(yaw) * r) / len, (-Math.cos(yaw) * f - Math.sin(yaw) * r) / len]
  }

  let dragging = false
  let moved = 0
  let downAt = 0
  let useStarted = false
  let holdTimer: ReturnType<typeof setTimeout> | null = null

  let walkHeld = false
  let planted = 0
  let lookLimit: LookLimit | null = null
  /** The pitch the view may reach: the default ends, or the body's (`setPitchRange`). */
  let pitchLow = -PITCH_LIMIT
  let pitchHigh = PITCH_LIMIT
  /** The ends lying, taken up as the body goes down (`RoomAvatarProne.pitch`). */
  let pronePitch: RoomAvatarProne['pitch']
  const lowest = (): number => (pronePitch ? pitchLow + (Math.max(pitchLow, -pronePitch.down) - pitchLow) * prone : pitchLow)
  const highest = (): number => (pronePitch ? pitchHigh + (Math.min(pitchHigh, pronePitch.up) - pitchHigh) * prone : pitchHigh)
  const clampPitch = (value: number): number => Math.max(lowest(), Math.min(highest(), value))
  let turns = 0
  const look = (dx: number, dy: number): void => {
    if (o.hooks.look?.(dx, dy)) return
    if (dx || dy) turns++
    yaw -= dx * LOOK
    if (lookLimit) {
      const off = Math.atan2(Math.sin(yaw - lookLimit.yaw), Math.cos(yaw - lookLimit.yaw))
      yaw = lookLimit.yaw + Math.max(-lookLimit.range, Math.min(lookLimit.range, off))
    }
    let next = pitch - dy * LOOK
    // falling, the mouse does not take the view past the fall's limits (from past them already it only comes back)
    if (fallNow > 0 && o.atEyesOf?.() !== false) {
      const up = fallState.head === null ? FALL_PITCH_UP_HEADLESS : FALL_PITCH_UP_MAX
      next = Math.max(Math.min(pitch, -FALL_PITCH_DOWN_MAX - fallView.pitch), Math.min(Math.max(pitch, up - fallView.pitch), next))
    }
    pitch = Math.max(lookLimit?.pitchMin ?? lowest(), Math.min(lookLimit?.pitchMax ?? highest(), next))
  }
  const onLockChange = (): void => {
    locked = document.pointerLockElement === o.dom
    if (locked) {
      try {
        const nav = (typeof navigator !== 'undefined' ? navigator : null) as unknown as { keyboard?: { lock?(keys?: string[]): Promise<void> } } | null
        nav?.keyboard?.lock?.().catch(() => {})
      } catch {
        // ignore if not supported
      }
    } else {
      try {
        const nav = (typeof navigator !== 'undefined' ? navigator : null) as unknown as { keyboard?: { unlock?(): void } } | null
        nav?.keyboard?.unlock?.()
      } catch {
        // ignore
      }
    }
  }
  const onMouseDown = (e: MouseEvent): void => {
    o.dom.focus?.()
    if (e.button === 2) {
      e.preventDefault()
      o.hooks.secondary()
      return
    }
    if (e.button !== 0) return
    if (!locked) {
      try {
        const r = (o.dom.requestPointerLock as unknown as (() => Promise<void> | void) | undefined)?.call(o.dom)
        if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => undefined)
      } catch {
        // no pointer lock here: drag to look
      }
      dragging = true
      moved = 0
      downAt = performance.now()
      useStarted = false
      holdTimer = setTimeout(() => {
        if (dragging && moved < 4 && !useStarted) {
          useStarted = true
          o.hooks.primaryDown()
        }
      }, 220)
      return
    }
    useStarted = true
    o.hooks.primaryDown()
  }
  const onMouseUp = (e: MouseEvent): void => {
    if (e.button === 2) {
      o.hooks.secondaryUp?.()
      return
    }
    if (e.button !== 0) return
    if (holdTimer) clearTimeout(holdTimer)
    if (dragging) {
      dragging = false
      if (!useStarted && moved < 4 && performance.now() - downAt < 400) {
        o.hooks.primaryDown()
        o.hooks.primaryUp()
      } else if (useStarted) o.hooks.primaryUp()
      useStarted = false
      return
    }
    if (useStarted) o.hooks.primaryUp()
    useStarted = false
  }
  const onMouseMove = (e: MouseEvent): void => {
    if (locked) look(e.movementX, e.movementY)
    else if (dragging) {
      moved += Math.abs(e.movementX) + Math.abs(e.movementY)
      if (moved >= 4) {
        if (useStarted) {
          useStarted = false
          o.hooks.primaryUp()
        }
        look(e.movementX, e.movementY)
      }
    }
  }
  const wheel = createWheelState()
  const onWheel = (e: WheelEvent): void => {
    e.preventDefault()
    const dir = wheelStep(wheel, wheelDeltaPx(e.deltaY, e.deltaMode), performance.now())
    if (dir) o.hooks.wheel(dir)
  }
  const typing = (e: Event): boolean => {
    const t = e.target as HTMLElement | null
    return !!t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')
  }
  const onKeyDown = (e: KeyboardEvent): void => {
    if (typing(e)) return
    if (e.code === 'Space' || e.code === 'Tab') e.preventDefault()
    // Ctrl/Meta/Alt chords are game input while playing (crouch + key); only F keys stay with the browser
    const isControlHeld = e.ctrlKey || e.metaKey || keys.has('ControlLeft') || keys.has('ControlRight')
    if (isControlHeld || (e.altKey && locked)) {
      if (!/^F\d+$/.test(e.code)) e.preventDefault()
    }
    if (!e.repeat) {
      pressCrouch(e.code)
      keys.add(e.code)
    }
    o.hooks.key(e.code, true, e)
  }
  const onKeyUp = (e: KeyboardEvent): void => {
    keys.delete(e.code)
    releaseCrouch(e.code)
    if (typing(e)) return
    o.hooks.key(e.code, false, e)
  }
  const onContext = (e: Event): void => e.preventDefault()
  const onBlur = (): void => {
    keys.clear()
    crouchPress = null
  }
  const onBeforeUnload = (e: BeforeUnloadEvent): void => {
    if (!locked && !keys.has('ControlLeft') && !keys.has('ControlRight')) return
    e.preventDefault()
    e.returnValue = ''
  }

  o.dom.addEventListener('mousedown', onMouseDown)
  window.addEventListener('mouseup', onMouseUp)
  window.addEventListener('mousemove', onMouseMove)
  o.dom.addEventListener('wheel', onWheel, { passive: false })
  o.dom.addEventListener('contextmenu', onContext)
  document.addEventListener('pointerlockchange', onLockChange)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  window.addEventListener('beforeunload', onBeforeUnload)

  /** One step of a knock: the body is moved where it is, the rest of the knock (stun view, getting up) stays here. */
  const stepKnocked = (dt: number): void => {
    const k = knocked
    if (!k) return
    if (locomotion.stepKnock(k, dt)) knocked = null
    apply()
  }

  const stepFallView = (dt: number): void => {
    const lying = knocked?.lying ?? 0
    const head = o.headElevationOf?.() ?? null
    // the body's own word (`RoomAvatar.falling`) holds with no knock, or past its end with the body still down; it counts only with a head to follow
    fallNow = head !== null && o.fallingOf?.() === true ? 1 : lying * lying * (3 - 2 * lying)
    fallState.look = pitch
    fallState.fallen = fallNow
    fallState.head = head
    fallState.faceDown = knockedForward
    // the roll is the shove's (the knock's): a fall without one does not roll
    fallState.rollSide = knocked ? rollSide : 0
    fallView.step(dt, fallState)
  }

  return {
    get turns() {
      return turns
    },
    get walkIntent() {
      return walkKeys()
    },
    canStand(x, z) {
      return locomotion.canStand(x, z)
    },
    plantFor: (seconds) => void (planted = seconds),
    setWalkHeld(held) {
      walkHeld = held
    },
    hold(held) {
      walkHeld = held
      locomotion.hold(held)
    },
    engine: o.engine !== undefined,
    setSeated(value) {
      locomotion.setSeated(value)
    },
    setAfloat(value) {
      locomotion.setAfloat(value)
    },
    setBend(metres) {
      bendTarget = metres
    },
    setLookLimit(limit) {
      lookLimit = limit
    },
    setPitchRange(range) {
      pitchLow = range ? -range.down : -PITCH_LIMIT
      pitchHigh = range ? range.up : PITCH_LIMIT
      const clamped = clampPitch(pitch)
      if (clamped === pitch) return
      pitch = clamped
      applyMoved()
    },
    get yaw() {
      return yaw
    },
    get pitch() {
      return pitch
    },
    get locked() {
      return locked
    },
    get x() {
      return locomotion.x
    },
    get z() {
      return locomotion.z
    },
    get feet() {
      return locomotion.feet
    },
    get drawnFeet() {
      return locomotion.drawnFeet
    },
    get drawnX() {
      return locomotion.drawnX
    },
    get drawnZ() {
      return locomotion.drawnZ
    },
    comes() {
      if (aheadThen !== null && locomotion.comes) locomotion.comes(aheadThen, coming)
      else {
        coming.x = locomotion.drawnX
        coming.z = locomotion.drawnZ
      }
      return coming
    },
    get position() {
      return [locomotion.x, locomotion.feet, locomotion.z] as Vec3
    },
    get speed() {
      return locomotion.speed
    },
    get running() {
      return locomotion.running
    },
    get grounded() {
      return locomotion.grounded
    },
    get flying() {
      return locomotion.flying
    },
    ignoringOwnBody: (services) => servicesIgnoringOwnShadow(services, ownBodies),
    shadowBody: () => locomotion.shadowBody?.(),
    ownBodies,
    lendOwnBody: (source) => void lent.push(source),
    toggleFly: () => locomotion.toggleFly(),
    setFly: (enabled) => locomotion.setFly(enabled),
    get crouching() {
      return isCrouched()
    },
    posture: (squat, rise) => ((squatNow = Math.min(1, Math.max(0, squat))), (riseNow = Math.max(0, rise))),
    get squat() {
      return squatNow
    },
    get rise() {
      return riseNow
    },
    keys,
    knock(next) {
      if (locomotion.seated) return
      if (knocked) {
        knocked.velocity = [knocked.velocity[0] + next.velocity[0], knocked.velocity[1] + next.velocity[1], knocked.velocity[2] + next.velocity[2]]
        knocked.airborne ||= next.airborne
        knocked.down ||= next.down
        knocked.wounded ||= next.wounded
        knocked.lieLeft = Math.max(knocked.lieLeft, next.lieLeft)
      } else knocked = { ...next, velocity: [...next.velocity] }
      stunLeft = Math.max(stunLeft, next.stunSeconds ?? 0)
      if (next.down) {
        // the way away from the blast, even when the push is too weak to move the body (felled by wounds where it stands)
        const away = next.away && (next.away[0] !== 0 || next.away[2] !== 0) ? next.away : next.velocity
        // the view rolls to the side the shove pushes toward, seen from the facing
        const right = Math.cos(yaw) * away[0] - Math.sin(yaw) * away[2]
        rollSide = right >= 0 ? -1 : 1
        // pushed from behind the body pitches onto its face; from the front (the blast seen) onto its back
        knockedForward = -Math.sin(yaw) * away[0] - Math.cos(yaw) * away[2] > 0
        crouchLatched = false
      }
      locomotion.knocked(knocked, next.velocity)
    },
    get knocked() {
      return knocked
    },
    standUp() {
      if (knocked) Object.assign(knocked, { down: false, lying: 0, lieLeft: 0 })
    },
    get knockedForward() {
      return knockedForward
    },
    get stunned() {
      return stunLeft
    },
    update(dt, knockDt = dt) {
      // the view's fall moves on the knock's time: paused, it stays where the body is
      stepFallView(knockDt)
      returnRecoil(dt)
      if (jolt.seconds > 0) {
        jolt.t += dt
        if (jolt.t >= JOLT_RISE + jolt.seconds) jolt.seconds = 0
      }
      if (stunLeft > 0) {
        stunLeft = Math.max(0, stunLeft - dt)
        stunPhase += dt * 2.4
      }
      if (knocked) {
        stepKnocked(knockDt)
        return
      }
      if (crouchPress) crouchPress.held += dt
      const lying = o.proneOf?.() ?? null
      if (lying) {
        // the body keeps the crouch it chose (the keys' toggle of the first press of C C is given back, and the keys do not toggle it while it is down)
        proneEye = lying.eye
        pronePitch = lying.pitch
        crouchLatched = lying.crouched
        crouchPress = null
      }
      prone += ((lying ? lying.depth : 0) - prone) * Math.min(1, dt * PRONE_RATE)
      if (!lying && prone < 1e-3) prone = 0
      if (prone > 0) pitch = clampPitch(pitch)
      const crouched = isCrouched() || locomotion.mustCrouch
      crouch += ((crouched ? 1 : 0) - crouch) * Math.min(1, dt * CROUCH_RATE)
      if (!crouched && crouch < 1e-3) crouch = 0
      bend += (bendTarget - bend) * Math.min(1, dt * BEND_RATE)
      planted -= Math.min(planted, dt)
      const [walkX, walkZ] = walkKeys()
      if (locomotion.flying) {
        const run = keys.has('ShiftLeft') || keys.has('ShiftRight')
        let rise = 0
        if (keys.has('Space')) rise += 1
        if (keys.has('KeyC') || keys.has('ControlLeft') || keys.has('ControlRight')) rise -= 1
        locomotion.update(dt, { walkX, walkZ, speed: run ? 14 : 5, running: run, jump: false, walkHeld, crouched: isCrouched(), rise })
        apply()
        return
      }
      // lying face down the body crawls: no run, no jump
      const run = !lying && !crouched && !walkHeld && planted <= 0 && (keys.has('ShiftLeft') || keys.has('ShiftRight'))
      const jump = !lying && keys.has('Space')
      if ((walkX || walkZ || jump) && eye !== EYE) eye = EYE
      const gaits = o.gaitsOf?.() ?? null
      const speed = lying ? lying.speed : crouched ? (gaits?.crouchWalk ?? CROUCH_WALK) : run ? (gaits?.run ?? RUN) : (gaits?.walk ?? WALK)
      // a body that goes slower back and to the side (`RoomAvatarGaits.backward`, `sideways`): by the keys against the view, not the way the room turns them
      const factor = crouched || lying ? 1 : directionFactorOf(gaits, run, ...walkAxes())
      locomotion.update(dt, { walkX, walkZ, speed: speed * factor, running: run, jump, walkHeld: walkHeld || planted > 0, crouched: isCrouched(), rise: 0 })
      apply()
    },
    setPose(position, yw, pt) {
      knocked = null
      fallView.reset()
      fallNow = 0
      // a view set on purpose is where the kicks come back to
      recoilDebt.pitch = 0
      recoilDebt.yaw = 0
      eye = position[1] - locomotion.place(position)
      yaw = yw
      pitch = pt
      apply()
    },
    look(position, target) {
      knocked = null
      fallView.reset()
      fallNow = 0
      // a view set on purpose is where the kicks come back to
      recoilDebt.pitch = 0
      recoilDebt.yaw = 0
      eye = position[1] - locomotion.place(position)
      const dx = target[0] - position[0]
      const dy = target[1] - position[1]
      const dz = target[2] - position[2]
      yaw = Math.atan2(-dx, -dz)
      pitch = Math.atan2(dy, Math.hypot(dx, dz))
      apply()
    },
    setNod(radians) {
      if (radians === nod) return
      nod = radians
      // turned between the room's steps, right before the held thing is placed against the view: the body's eyes go back at once
      applyMoved()
    },
    jolt(p, y, r, seconds) {
      jolt.pitch = p
      jolt.yaw = y
      jolt.roll = r
      jolt.t = 0
      jolt.seconds = Math.max(1e-3, seconds)
      applyMoved()
    },
    get jolted() {
      return jolted
    },
    kick(pitchDeg, yawDeg) {
      const before = pitch
      pitch = clampPitch(pitch + (pitchDeg * Math.PI) / 180)
      yaw += (yawDeg * Math.PI) / 180
      recoilDebt.pitch += (pitch - before) * recoilReturn.share
      recoilDebt.yaw += ((yawDeg * Math.PI) / 180) * recoilReturn.share
      applyMoved()
    },
    turnBy(dPitch, dYaw) {
      pitch = clampPitch(pitch + dPitch)
      yaw += dYaw
      applyMoved()
    },
    moveBy(dx, dz, beyondEdge) {
      isCarried = true
      locomotion.moveBy(dx, dz, beyondEdge)
      applyMoved()
    },
    wayOf: (from, dx, dz, beyondEdge) => locomotion.wayOf(from, dx, dz, beyondEdge),
    takeWish: () => locomotion.takeWish(),
    walk(forward, right) {
      locomotion.moveBy(-Math.sin(yaw) * forward + Math.cos(yaw) * right, -Math.cos(yaw) * forward - Math.sin(yaw) * right)
      applyMoved()
    },
    dispose() {
      stopComing?.()
      stopDrawn?.()
      stopPresent?.()
      locomotion.dispose()
      if (holdTimer) clearTimeout(holdTimer)
      o.dom.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('mouseup', onMouseUp)
      window.removeEventListener('mousemove', onMouseMove)
      o.dom.removeEventListener('wheel', onWheel)
      o.dom.removeEventListener('contextmenu', onContext)
      document.removeEventListener('pointerlockchange', onLockChange)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('beforeunload', onBeforeUnload)
      if (document.pointerLockElement === o.dom) document.exitPointerLock?.()
    },
  }
}
