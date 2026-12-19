import { skeleton as pure } from '@adatechnology/game-characters'

import { createHeadHider } from '../player/head-hiding'
import { FIGHT_MOVES, createFight } from './mannequin-fight'
import type { Fight } from './mannequin-fight'
import type { Mannequin } from '../mannequin'
import type { THREE_NS, Three } from '../three'

/**
 * A skeleton mannequin as the player's body in a room (`RoomAvatar` of game-test-room, restated here so this package does not depend on the room): the room puts `root` at the
 * player's feet and calls `update` with the player's state every frame; the body plays the locomotion clip of that state (the rest pose breathing when still, the walk or the run
 * by speed and Shift, the crouched ones when crouched, the prone breath when down) at the rate that keeps the feet on the floor, and cross-fades between them. An action of the
 * area (an interaction with another body) is laid over it by `setAction`.
 */

/** What the room tells the body every frame (the part of `RoomAvatarState` this body reads). */
export type MannequinAvatarState = {
  readonly speed: number
  readonly running: boolean
  readonly crouch: boolean
  readonly down: boolean
  /** The feet are off the floor (a jump or a fall); left out, on the floor. */
  readonly airborne?: boolean
  /** The view's pitch, radians, positive looking up: the neck and the head follow it; left out, level. */
  readonly pitch?: number
}

/** The clips the body walks with; `idle` is the rest pose breathing (no clip of the catalogue), `prone` the ground clip `prone_idle`. */
export type LocomotionClipId = 'idle' | 'walk' | 'run' | 'crouch_idle' | 'crouch_walk' | 'crouch_run' | 'prone'
export type LocomotionChoice = { readonly id: LocomotionClipId; readonly rate: number }
/** The ground speed each gait clip of this body covers at rate 1, metres per second (`naturalSpeedOf`). */
export type GaitSpeeds = Readonly<Record<'walk' | 'run' | 'crouch_walk' | 'crouch_run', number>>

/** The gait clips the body walks with (prepared for the body before it walks: `MannequinAvatar.prepare`). */
export const GAIT_CLIPS = ['walk', 'run', 'crouch_walk', 'crouch_run'] as const
/** The moves into and out of the crouch, played once when the crouch changes standing still. */
export const CROUCH_MOVES = { down: 'stand_to_crouch', up: 'crouch_to_stand' } as const
/** Every clip of the catalogue the body uses, in the order they are prepared (the ones looked at first). */
export const AVATAR_CLIPS: readonly string[] = ['walk', 'run', 'crouch_idle', 'crouch_walk', 'crouch_run', CROUCH_MOVES.down, CROUCH_MOVES.up, 'jump', 'jump_forward', 'land']
/** The jump clips: a jump standing, a jump moving (at take-off faster than `JUMP_MOVING`), and the landing from a fall. */
export const JUMP_CLIPS = { standing: 'jump', moving: 'jump_forward', fall: 'land' } as const
/** The room's physics jump on the spot, seconds from the feet leaving the floor to meeting it (measured in the test room, `tests/mannequin-avatar-body.test.ts`): the clip's flight is stretched or squeezed onto it. */
export const ROOM_JUMP_AIR = 0.8
/** The body is taken as moving at the take-off above this ground speed (m/s): it jumps forward. */
export const JUMP_MOVING = 0.6
/** The feet have risen this much (m) by the time the flight is taken: it is a jump (a fall has gone down). */
const JUMP_RISE = 0.02
/** The feet must be off the floor this long (s) before the body takes the flight pose: a step down a stair or a bump does not play a jump. */
export const AIR_DEBOUNCE = 0.08
/** Seconds the flight takes to blend in from the gait, and the touch-down to blend onto the landing (the clip's own pose is where the feet meet the floor). */
export const AIR_BLEND = 0.08
/** Seconds the landing is played once the feet meet the floor, standing still and moving (then the gait takes over, cross-faded). */
export const LAND_STILL = 0.55
export const LAND_MOVING = 0.3
/** The fall's flight pose is held this far before the landing clip's contact (s). */
const FALL_HOLD = 0.05
/** The rate (1/s) the head follows the view's pitch at: its time constant is about 45 ms, so a 60 Hz mouse does not jitter the head. */
export const PITCH_FOLLOW = 22
/** The ground clip of a body that is down (its keys are solved off the frame: `groundKeysKind`). */
export const PRONE_CLIP = 'prone_idle'

/** The body starts moving above this speed and stops below the lower one (m/s): the hysteresis keeps a slowing body from flickering between the walk and the rest. */
const MOVING_ON = 0.15
const MOVING_OFF = 0.08
/** A gait switches to the faster one this much above the speed between the two (their geometric mean) and back this much below it. */
const GAIT_HYSTERESIS = 0.1
/** The playback rate is held between these: past them the cadence of a clip no longer reads as a person's, and the feet slide a little instead. */
export const MIN_RATE = 0.4
export const MAX_RATE = 2
/** Seconds of the cross-fade from one clip to the next. */
export const CROSS_FADE = 0.2

/**
 * The clip and the rate the room's state asks for, after `previous` (the hysteresis of starting, stopping and changing gait). `byKey`: the room walks the body at the gaits it
 * declares (`RoomAvatar.gaits`), so Shift alone picks the run; without it a fast enough speed picks the run too (a body walked at speeds it did not choose).
 */
export const locomotionOf = (state: MannequinAvatarState, speeds: GaitSpeeds, previous: LocomotionClipId = 'idle', byKey = false): LocomotionChoice => {
  if (state.down) return { id: 'prone', rate: 1 }
  const wasMoving = previous !== 'idle' && previous !== 'crouch_idle' && previous !== 'prone'
  const moving = state.speed > (wasMoving ? MOVING_OFF : MOVING_ON)
  const [slow, fast] = state.crouch ? (['crouch_walk', 'crouch_run'] as const) : (['walk', 'run'] as const)
  if (!moving) return { id: state.crouch ? 'crouch_idle' : 'idle', rate: 1 }
  const between = Math.sqrt(speeds[slow] * speeds[fast])
  const wasFast = previous === fast
  const id = state.running || (!byKey && state.speed > between * (wasFast ? 1 - GAIT_HYSTERESIS : 1 + GAIT_HYSTERESIS)) ? fast : slow
  return { id, rate: Math.min(MAX_RATE, Math.max(MIN_RATE, state.speed / speeds[id])) }
}

/**
 * The ground speed a gait clip covers at rate 1 on this body: the clips walk in place (the body is stood on its lower sole every frame), so the foot on the floor slides back under
 * the body at the speed the body would go forward. Read from the posed clip: the backward speed of the lower ankle between samples where the same foot is the lower one, the
 * median over the cycle.
 */
export const naturalSpeedOf = (skeleton: pure.Skeleton, compiled: pure.CompiledSequence, samples = 96): number => {
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const feet = [skeleton.index.get('ankleL')!, skeleton.index.get('ankleR')!]
  const duration = compiled.sequence.duration
  const step = duration / samples
  const speeds: number[] = []
  let before = null as { foot: number; z: number } | null
  for (let k = 0; k <= samples; k++) {
    pure.samplePose(compiled, k * step, pose)
    pure.poseSkeleton(skeleton, pose, posed, pure.standOf(compiled.sequence))
    const foot = posed.position[feet[0]! * 3 + 1]! <= posed.position[feet[1]! * 3 + 1]! ? feet[0]! : feet[1]!
    const z = posed.position[foot * 3 + 2]!
    if (before?.foot === foot) speeds.push(-(z - before.z) / step)
    before = { foot, z }
  }
  speeds.sort((a, b) => a - b)
  return Math.max(0.1, speeds[speeds.length >> 1] ?? 1)
}

/**
 * Whether a body went backwards by this step of its feet (`moved`, metres) facing `yaw` (its root's `rotation.y`: the front is +z turned by it): the step's share along the front
 * below -0.5 of its length is backwards, above -0.2 forwards (between, it stays as it was); a step too short to tell keeps it as it was.
 */
export const walkedBackwards = (moved: { readonly x: number; readonly z: number }, yaw: number, was: boolean): boolean => {
  const length = Math.hypot(moved.x, moved.z)
  if (length < 1e-4) return was
  const along = (moved.x * Math.sin(yaw) + moved.z * Math.cos(yaw)) / length
  return along < -0.5 ? true : along > -0.2 ? false : was
}

/** An action laid over the walk (an interaction with another body): writes its pose into `pose` and answers how much of it the body takes (0 the walk, 1 the action) and the eyelids. */
export type AvatarActionSource = (pose: Float64Array, dt: number) => { readonly weight: number; readonly lids: number }

export type MannequinAvatarOptions = {
  readonly THREE: Three
  readonly skeleton: pure.Skeleton
  readonly mannequin: Mannequin
  readonly sex: 'male' | 'female'
  /** The animation of the catalogue for this body by id (`bodyAnimationsOf` and the ground clips). */
  readonly animationOf: (id: string) => pure.BodyAnimation | pure.ground.GroundAnimation | undefined
}

/** The limb the room asks a blow with (`RoomAvatar.strike`). */
export type StrikeLimb = { readonly leg?: 'left' | 'right'; readonly hand?: 'left' | 'right' }

/**
 * The move of the fighting layer that plays the room's blow `clipId` with `limb`: the room's punch (`punch_right`) is the right hand's, the left hand's is the jab (the lead hand of the
 * guard); the kick is the front kick (its clip kicks with the right leg, so the left leg's kick plays the same one); the shove and the duel's own ids go through. Null for a clip this
 * body does not throw (a melee tool's swing).
 */
export const fightMoveOf = (clipId: string, limb?: StrikeLimb): string | null => {
  if (!FIGHT_MOVES.includes(clipId)) return null
  return clipId === 'punch_right' && limb?.hand === 'left' ? 'jab' : clipId
}

export type MannequinAvatar = {
  readonly root: THREE_NS.Object3D
  readonly sex: 'male' | 'female'
  readonly mannequin: Mannequin
  readonly skeleton: pure.Skeleton
  update(dt: number, state: MannequinAvatarState): void
  eye(out?: THREE_NS.Vector3): THREE_NS.Vector3
  setView(mode: 'first' | 'third', camera: THREE_NS.Object3D | null): void
  footfall(): 'left' | 'right' | null
  /** The speeds the room walks the player at (`PLAYER_GAITS`, `RoomAvatar.gaits`): W walks, Shift runs. */
  gaits(): { readonly walk: number; readonly run: number; readonly crouchWalk: number }
  /** How far the view may pitch with this body (`RoomAvatar.pitchRange`): its neck, head and eyes' range, so the first-person view never looks into the trunk. */
  pitchRange(): { readonly down: number; readonly up: number }
  /** The jump or the fall being played, or null: `flight` while the feet are off the floor, `land` for the landing after. */
  readonly air: { readonly clip: string; readonly phase: 'flight' | 'land'; readonly time: number } | null
  /** The pitch the neck and the head are at now (radians, positive up): the view's, smoothed. */
  readonly headPitch: number
  /**
   * Compiles the next clip the body walks with that is not compiled yet (one per call: a gait clip takes up to 35 ms, so a caller spreads them over frames) and answers whether
   * one was left. A clip not compiled when it is first asked for is compiled then.
   */
  prepare(): boolean
  /** The clip playing now and its rate. */
  readonly locomotion: LocomotionChoice
  /** Lays an action over the walk (null takes it off). */
  setAction(source: AvatarActionSource | null): void
  /**
   * Throws strike `id` (`FIGHT_STRIKES`) or kick (`FIGHT_KICKS`) at once, in the air, from whatever the body does; after it the body holds the fighting guard for `GUARD_HOLD` s, then
   * eases back. A press after the contact of the strike playing starts the next at once, one before it waits for the contact. The trunk, neck, head, clavicles and arms take the pose
   * always, the pelvis and legs only while the body stands still (a kick takes them always). Answers the seconds until the contact, or null for an id that is not thrown here or whose
   * clip is missing. This is the room's own call (`RoomAvatar.strike`) too: the room's clip ids and its `hand` or `leg` are read by `fightMoveOf`.
   */
  strike(clipId: string, options?: StrikeLimb): number | null
  /** The stroke, impact and recovery seconds of the room's blow `clipId` on this body (`RoomAvatar.strikePhases`), or null for a clip it does not throw. */
  strikePhases(clipId: string): { readonly strike: number; readonly impact: number; readonly recover: number } | null
  /** Calls `listener` with the id and the seconds to contact of every strike or kick thrown, whoever asked (null stops it). */
  onStrike(listener: ((id: string, toContact: number) => void) | null): void
  /** The fighting layer (its state, the strike playing, the contacts reached, the reach of each strike): read-only for whoever plays the strikes. */
  readonly fight: Fight
  /** Calls `listener` at the contact of every strike (null stops it). */
  onStrikeContact(listener: ((id: string) => void) | null): void
  /** Holds the body turned to this yaw (the room's `rotation.y`) whatever the view does, null gives it back to the view: an action keeps the body facing the other body while the player looks round. */
  holdYaw(yaw: number | null): void
  dispose(): void
}

type Playing = { readonly id: string; readonly compiled: pure.CompiledSequence | null; time: number }

const DEG = Math.PI / 180
/** How far the view may pitch with this body, radians: the neck's and the head's flexion (down) or extension (up) and the eyes' depression or elevation in the head, from the skeleton's joint ranges. */
export const pitchRangeOf = (skeleton: pure.Skeleton): { readonly down: number; readonly up: number } => {
  const ends = (name: string): { readonly min: number; readonly max: number } => {
    const i = skeleton.index.get(name)!
    return { min: skeleton.min[i * 3]!, max: skeleton.max[i * 3]! }
  }
  const [neck, head, eye] = [ends('neck'), ends('head'), ends('eyeL')]
  return { down: (neck.max + head.max - eye.min) * DEG, up: (-neck.min - head.min + eye.max) * DEG }
}

/**
 * Where a view's pitch goes in the pose: the flexion (degrees, positive bending forward and so looking down) to add to the neck, the head and the thoracic, each within its own range
 * about what the pose already holds there (`at`, degrees). The neck takes its share of what the cervical spine does (its range over the neck's and the head's), the head the rest,
 * and what they cannot reach past their ranges falls to the thoracic joint.
 */
export const pitchShare = (flexion: number, at: { readonly neck: number; readonly head: number; readonly thoracic: number }, ranges: { readonly neck: { readonly min: number; readonly max: number }; readonly head: { readonly min: number; readonly max: number }; readonly thoracic: { readonly min: number; readonly max: number } }): { readonly neck: number; readonly head: number; readonly thoracic: number } => {
  const room = (joint: 'neck' | 'head' | 'thoracic', amount: number): number => Math.max(ranges[joint].min - at[joint], Math.min(ranges[joint].max - at[joint], amount))
  const span = (joint: 'neck' | 'head'): number => (flexion >= 0 ? ranges[joint].max : -ranges[joint].min)
  const neckWish = (flexion * span('neck')) / Math.max(1e-9, span('neck') + span('head'))
  const neck = room('neck', neckWish)
  const head = room('head', flexion - neck)
  // the head could not take its part: the neck takes it back up to its own range
  const neckMore = room('neck', flexion - head)
  const cervical = head + neckMore
  return { neck: neckMore, head, thoracic: room('thoracic', flexion - cervical) }
}

const smoothstep = (x: number): number => x * x * (3 - 2 * x)
/** The guard's three-second breathing cycle, as the area's bodies breathe. */
const inhaleAt = (seconds: number): number => (1 - Math.cos((2 * Math.PI * seconds) / 3)) / 2
/**
 * The joints hidden from the first-person camera: the neck, the head (with the hair under it), the jaw and the eyes.
 * The neck goes too: crouched, the trunk leans forward and the neck stands in the middle of the view. Looking straight
 * down then shows the dark joint disc on top of the chest; hiding that disc as well opens the hollow trunk shell.
 */
const HEAD_NODES = ['neck', 'head', 'jaw', 'eyeL', 'eyeR'] as const

/**
 * The speeds the room walks the player body at (m/s, `RoomAvatar.gaits`): an ordinary walk, a run and a crouched walk (declared, a person's usual pace). The clips cover less at
 * rate 1 (walk about 1.0, run 2.4, crouched 0.6 on the average man): the rate (`locomotionOf`) speeds the cadence up to them, so the feet stay on the floor.
 */
export const PLAYER_GAITS = { walk: 1.3, run: 3.6, crouchWalk: 0.8 } as const

export const createMannequinAvatar = (options: MannequinAvatarOptions): MannequinAvatar => {
  const { skeleton, mannequin } = options
  const compiledClips = new Map<string, pure.CompiledSequence>()
  const speeds: Record<keyof GaitSpeeds, number> = { walk: 1, run: 2.4, crouch_walk: 0.6, crouch_run: 1.3 }
  const compiledOf = (id: string): pure.CompiledSequence | null => {
    const hit = compiledClips.get(id)
    if (hit) return hit
    const animation = options.animationOf(id)
    if (!animation) return null
    if (pure.ground.isGroundAnimation(animation) && !pure.ground.groundKeysReady(skeleton, id)) return null
    const compiled = pure.compileSequence(skeleton, animation)
    compiledClips.set(id, compiled)
    if ((GAIT_CLIPS as readonly string[]).includes(id)) speeds[id as keyof GaitSpeeds] = naturalSpeedOf(skeleton, compiled)
    return compiled
  }
  const pose = pure.createPose(skeleton)
  const target = pure.createPose(skeleton)
  const from = pure.createPose(skeleton)
  const action = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const hider = createHeadHider(HEAD_NODES.map((id) => mannequin.nodes.get(id)).filter((node): node is THREE_NS.Object3D => node !== undefined))
  const ankles = [skeleton.index.get('ankleL')!, skeleton.index.get('ankleR')!]
  let choice: LocomotionChoice = { id: 'idle', rate: 1 }
  let playing: Playing = { id: 'idle', compiled: null, time: 0 }
  /** A move into or out of the crouch playing once over the choice. */
  let move: Playing | null = null
  let fade = 1
  /** Seconds the cross-fade into the clip just started takes (`CROSS_FADE`; a flight and a landing blend faster). */
  let fadeSeconds = CROSS_FADE
  let clock = 0
  let source: AvatarActionSource | null = null
  let contactListener: ((id: string) => void) | null = null
  let strikeListener: ((id: string, toContact: number) => void) | null = null
  const fight = createFight({ skeleton, animationOf: options.animationOf, onContact: (id) => contactListener?.(id) })
  let heldYaw: number | null = null
  /** Where the room put the feet last frame, and whether the body went backwards (the gait then plays backwards: the clips walk forward). */
  let feet: { x: number; z: number } | null = null
  let backwards = false
  let lowFoot = -1
  let stepped: 'left' | 'right' | null = null
  const pitchLimits = pitchRangeOf(skeleton)
  const slotOf = (name: string): number => skeleton.slot[skeleton.index.get(name)!]!
  const jointRange = (name: string): { readonly min: number; readonly max: number } => {
    const i = skeleton.index.get(name)!
    return { min: skeleton.min[i * 3]!, max: skeleton.max[i * 3]! }
  }
  const pitchSlots = { neck: slotOf('neck'), head: slotOf('head'), thoracic: slotOf('thoracic') }
  const pitchRanges = { neck: jointRange('neck'), head: jointRange('head'), thoracic: jointRange('thoracic') }
  let headPitch: number | null = null
  /** The jump or the fall in play: the clip, its flight window, how long the feet have been off the floor, and whether the room's jump left the floor (it rose) or the body walked off an edge. */
  type Air = { clip: string; phase: 'flight' | 'land'; elapsed: number; landed: number; committed: boolean; jump: boolean; moving: boolean; clipTime: number; fromY: number }
  let air: Air | null = null
  let wasAirborne = false
  let feetY = 0
  /** The gait phase carries over a change of gait (walk to run), so the legs go on from where they were. */
  const isGait = (id: string): boolean => (GAIT_CLIPS as readonly string[]).includes(id)
  const clipIdOf = (id: LocomotionClipId): string => (id === 'prone' ? PRONE_CLIP : id)
  const start = (next: Playing): void => {
    from.set(pose)
    fade = 0
    fadeSeconds = CROSS_FADE
    const before = playing.compiled
    if (before && next.compiled && isGait(playing.id) && isGait(next.id)) next.time = (playing.time / before.sequence.duration) * next.compiled.sequence.duration
    playing = next
  }
  const choose = (state: MannequinAvatarState): void => {
    const previous = choice.id
    // the room walks this body at `PLAYER_GAITS`: the key picks the gait, a bump of the measured speed never does
    choice = locomotionOf(state, speeds, previous, true)
    // a crouch changed standing still: the move down or up plays once, then the crouch (or the stand) held
    if ((previous === 'idle' && choice.id === 'crouch_idle') || (previous === 'crouch_idle' && choice.id === 'idle')) {
      const id = choice.id === 'crouch_idle' ? CROUCH_MOVES.down : CROUCH_MOVES.up
      const compiled = compiledOf(id)
      if (compiled) {
        move = { id, compiled, time: 0 }
        start(move)
        return
      }
    }
    if (move && (choice.id === 'crouch_idle' || choice.id === 'idle') && move.time < move.compiled!.sequence.duration) return
    move = null
    const id = clipIdOf(choice.id)
    if (id === playing.id) return
    // a clip the body has not got yet (the prone keys still solved off the frame) leaves it in the one it plays
    const compiled = choice.id === 'idle' ? null : compiledOf(id)
    if (choice.id !== 'idle' && !compiled) return
    start({ id, compiled, time: 0 })
  }
  const sample = (out: Float64Array): void => {
    if (!playing.compiled) return void out.fill(0)
    pure.samplePose(playing.compiled, playing.compiled.sequence.loop === false ? Math.min(playing.time, playing.compiled.sequence.duration - 1e-6) : playing.time, out)
  }
  const footOnFloor = (): void => {
    if (!isGait(playing.id)) {
      lowFoot = -1
      return
    }
    const low = posed.position[ankles[0]! * 3 + 1]! < posed.position[ankles[1]! * 3 + 1]! ? 0 : 1
    if (lowFoot >= 0 && low !== lowFoot) stepped = low === 0 ? 'left' : 'right'
    lowFoot = low
  }
  /** Bends the neck, the head and the thoracic joint of `pose` to the view's pitch (smoothed), `weight` of it: 0 leaves them to the clip (a body down, in the air, striking or in an action). */
  const layPitch = (dt: number, pitch: number, weight: number): void => {
    headPitch = headPitch === null || dt <= 0 ? pitch : headPitch + (pitch - headPitch) * (1 - Math.exp(-PITCH_FOLLOW * dt))
    if (weight <= 0) return
    const flexion = -Math.max(-pitchLimits.down, Math.min(pitchLimits.up, headPitch)) / DEG
    const share = pitchShare(flexion * weight, { neck: pose[pitchSlots.neck]!, head: pose[pitchSlots.head]!, thoracic: pose[pitchSlots.thoracic]! }, pitchRanges)
    pose[pitchSlots.neck] = pose[pitchSlots.neck]! + share.neck
    pose[pitchSlots.head] = pose[pitchSlots.head]! + share.head
    pose[pitchSlots.thoracic] = pose[pitchSlots.thoracic]! + share.thoracic
  }
  const flightOf = (compiled: pure.CompiledSequence): { readonly takeoff: number; readonly touchdown: number } => compiled.sequence.motion?.flight ?? { takeoff: 0, touchdown: compiled.sequence.duration }
  /** Where the clip's own clock is while the feet are off the floor: a jump's flight window stretched onto the room's flight time, a fall's first part held short of its contact. */
  const flightTime = (a: Air, compiled: pure.CompiledSequence): number => {
    const flight = flightOf(compiled)
    if (a.jump) return flight.takeoff + (flight.touchdown - flight.takeoff) * Math.min(1, a.elapsed / ROOM_JUMP_AIR) - 1e-3 * (a.elapsed >= ROOM_JUMP_AIR ? 1 : 0)
    return Math.min(a.elapsed, flight.touchdown - FALL_HOLD)
  }
  const startAir = (a: Air): void => {
    const compiled = compiledOf(a.clip)
    if (!compiled) return
    a.committed = true
    start({ id: a.clip, compiled, time: flightTime(a, compiled) })
    fadeSeconds = AIR_BLEND
  }
  const stepAir = (dt: number, state: MannequinAvatarState): void => {
    const airborne = state.airborne === true && !state.down
    const y = mannequin.root.position.y
    if (airborne && !wasAirborne) {
      // which it is (a jump rises, a walk off an edge falls) is told when the flight is taken, from where the feet went
      air = { clip: JUMP_CLIPS.fall, phase: 'flight', elapsed: 0, landed: 0, committed: false, jump: false, moving: state.speed > JUMP_MOVING, clipTime: 0, fromY: feetY }
    }
    if (state.down) air = null
    if (air && airborne) {
      air.phase = 'flight'
      air.elapsed += dt
      if (!air.committed && air.elapsed >= AIR_DEBOUNCE) {
        air.jump = y - air.fromY > JUMP_RISE
        air.clip = air.jump ? (air.moving ? JUMP_CLIPS.moving : JUMP_CLIPS.standing) : JUMP_CLIPS.fall
        startAir(air)
      }
      const compiled = air.committed ? compiledOf(air.clip) : null
      if (compiled) air.clipTime = playing.time = flightTime(air, compiled)
    } else if (air && !airborne && wasAirborne) {
      // touch-down: a flight that was played goes on into the landing, one the debounce never let start is dropped
      if (!air.committed) air = null
      else {
        const compiled = compiledOf(air.clip)!
        const flight = flightOf(compiled)
        air.phase = 'land'
        air.landed = 0
        air.moving = state.speed > JUMP_MOVING
        // the feet meet the floor on the room's frame: the clip goes to its own touch-down (a fall, to its contact) if it had not got there
        start({ id: air.clip, compiled, time: Math.max(playing.time, flight.touchdown) })
        air.clipTime = playing.time
        fadeSeconds = AIR_BLEND
      }
    } else if (air && air.phase === 'land') {
      air.landed += dt
      air.clipTime = playing.time
      if (air.landed >= (state.speed > JUMP_MOVING ? LAND_MOVING : LAND_STILL)) air = null
    }
    wasAirborne = airborne
    feetY = y
  }
  return {
    root: mannequin.root,
    sex: options.sex,
    mannequin,
    skeleton,
    gaits: () => PLAYER_GAITS,
    pitchRange: () => pitchLimits,
    get air() {
      return air?.committed ? { clip: air.clip, phase: air.phase, time: air.clipTime } : null
    },
    get headPitch() {
      return headPitch ?? 0
    },
    update(dt, state) {
      clock += dt
      stepAir(dt, state)
      if (!air?.committed) choose(state)
      const root = mannequin.root
      if (feet && dt > 0) backwards = walkedBackwards({ x: root.position.x - feet.x, z: root.position.z - feet.z }, root.rotation.y, backwards)
      feet = { x: root.position.x, z: root.position.z }
      if (!air?.committed) playing.time += dt * (move ? 1 : choice.rate * (backwards && isGait(playing.id) ? -1 : 1))
      else if (air.phase === 'land') playing.time += dt
      fade = Math.min(1, fade + dt / fadeSeconds)
      sample(target)
      const w = smoothstep(fade)
      for (let k = 0; k < pose.length; k++) pose[k] = from[k]! + (target[k]! - from[k]!) * w
      let lids = 0
      let weightOfAction = 0
      if (source) {
        const laid = source(action, dt)
        weightOfAction = laid.weight
        for (let k = 0; k < pose.length; k++) pose[k] = pose[k]! + (action[k]! - pose[k]!) * laid.weight
        lids = laid.lids
      }
      fight.step(dt, choice.id !== 'idle' && choice.id !== 'crouch_idle')
      if (fight.weight > 0 && choice.id !== 'prone') {
        const weight = fight.weight
        for (let k = 0; k < pose.length; k++) pose[k] = pose[k]! + (fight.pose[k]! - pose[k]!) * weight * fight.mask[k]!
      }
      const fought = fight.weight > 0 && choice.id !== 'prone' ? fight.weight : 0
      const pitchWeight = choice.id === 'prone' || air?.committed ? 0 : 1 - Math.max(weightOfAction, fought)
      layPitch(dt, state.pitch ?? 0, pitchWeight)
      const ground = playing.id === PRONE_CLIP && playing.compiled ? pure.ground.groundOf(skeleton).volume : null
      pure.poseSkeleton(skeleton, pose, posed, ground ? false : air?.committed ? true : playing.compiled ? pure.standOf(playing.compiled.sequence) : true)
      if (ground && playing.compiled) pure.ground.placeGroundFrame(ground, playing.compiled.sequence as pure.ground.GroundAnimation, playing.time, posed)
      const gait = playing.id === 'walk' ? 0.72 : playing.id === 'run' ? 1 : 0
      const phase = gait && playing.compiled ? (2 * Math.PI * playing.time) / playing.compiled.sequence.duration : 0
      mannequin.apply(posed, inhaleAt(clock), gait * Math.sin(2 * phase - 0.65), gait * Math.sin(phase - 0.35))
      mannequin.setEyelids(lids)
      if (heldYaw !== null) mannequin.root.rotation.y = heldYaw
      footOnFloor()
    },
    eye(out) {
      const at = out ?? new options.THREE.Vector3()
      const left = mannequin.nodes.get('eyeL')!
      const right = mannequin.nodes.get('eyeR')!
      left.getWorldPosition(at)
      const x = at.x
      const y = at.y
      const z = at.z
      right.getWorldPosition(at)
      return at.set((x + at.x) / 2, (y + at.y) / 2, (z + at.z) / 2)
    },
    setView(mode, camera) {
      hider.setView(mode, camera)
    },
    footfall() {
      const foot = stepped
      stepped = null
      return foot
    },
    prepare() {
      const next = AVATAR_CLIPS.find((id) => !compiledClips.has(id) && options.animationOf(id))
      if (next === undefined) return fight.prepare()
      compiledOf(next)
      return true
    },
    get locomotion() {
      return choice
    },
    setAction(next) {
      source = next
    },
    strike(clipId, limb) {
      const id = fightMoveOf(clipId, limb)
      const toContact = id === null ? null : fight.press(id)
      if (id !== null && toContact !== null) strikeListener?.(id, toContact)
      return toContact
    },
    strikePhases(clipId) {
      const id = fightMoveOf(clipId)
      return id === null ? null : fight.phasesOf(id)
    },
    onStrike(listener) {
      strikeListener = listener
    },
    fight,
    onStrikeContact(listener) {
      contactListener = listener
    },
    holdYaw(yaw) {
      heldYaw = yaw
    },
    /** Frees the drawn body; whoever added `root` to a scene takes it out first (the room does on `setAvatar`). */
    dispose() {
      source = null
      contactListener = null
      strikeListener = null
      mannequin.dispose()
    },
  }
}
