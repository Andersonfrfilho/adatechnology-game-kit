import { softTissueGait } from '../mannequin/soft-tissue'
import { skeleton as pure } from '@adatechnology/game-characters'

import { createHeadHider } from '../player/head-hiding'
import type { AvatarViewMode } from '../player/head-hiding'
import { FIGHT_MOVES, GUARD_CLIP, createFight, legSlotsOf } from './mannequin-fight'
import { isProneMove, kneelAtOf, kneelClipOf, kneelStepOf } from './aim-kneel-moves'
import { createHurtHand, HAND_DOWN, HAND_HELD, hurtPlaceOf, hurtWeightOf, layFlinch } from './mannequin-npc'
import type { AimKneel, KneelMove } from './aim-kneel-moves'
import { createDownView } from './mannequin-down-view'
import { createHeadElevation } from './mannequin-head-elevation'
import type { Fight } from './mannequin-fight'
import type { ProneView } from './mannequin-prone'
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
export const AVATAR_CLIPS: readonly string[] = ['walk', 'run', 'crouch_idle', 'crouch_walk', 'crouch_run', CROUCH_MOVES.down, CROUCH_MOVES.up, 'jump', 'jump_forward', 'land', 'side_step', 'side_step_right', 'side_run', 'side_run_right']
/** The sideways clips: the step-close walk and the gallop, travelling to the body's left or to its right (the right ones are the left ones mirrored, in the catalogue's data). */
export const SIDE_CLIPS = { walk: { left: 'side_step', right: 'side_step_right' }, run: { left: 'side_run', right: 'side_run_right' } } as const
/** From this strength on a blow gets the whole reaction of the body; a lighter one its share of it. */
const FULL_BLOW = 0.3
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
/** A body on its belly crawls from this speed on, m/s. */
const CRAWL_FROM = 0.05
/** The playback rate is held between these: past them the cadence of a clip no longer reads as a person's, and the feet slide a little instead. */
export const MIN_RATE = 0.4
export const MAX_RATE = 2
/** Seconds a body on its belly takes over the difference between where one clip leaves it on the floor and where the next one has it (the crawl keeps the pelvis on the body's place, lying has it 30 cm behind). */
const PLACE_CARRY = 0.6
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
export const naturalSpeedOf = (skeleton: pure.Skeleton, compiled: pure.CompiledSequence, samples = 96, toward: 'front' | 'left' | 'right' = 'front'): number => {
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const feet = [skeleton.index.get('ankleL')!, skeleton.index.get('ankleR')!]
  const duration = compiled.sequence.duration
  const step = duration / samples
  const speeds: number[] = []
  let before = null as { foot: number; at: number } | null
  // the foot on the floor goes back along the travel: along -z for the front, -x for the left (+x), +x for the right
  const along = toward === 'front' ? 2 : 0
  const sign = toward === 'right' ? -1 : 1
  for (let k = 0; k <= samples; k++) {
    pure.samplePose(compiled, k * step, pose)
    pure.poseSkeleton(skeleton, pose, posed, pure.standOf(compiled.sequence))
    const foot = posed.position[feet[0]! * 3 + 1]! <= posed.position[feet[1]! * 3 + 1]! ? feet[0]! : feet[1]!
    const at = posed.position[foot * 3 + along]!
    if (before?.foot === foot) speeds.push((-sign * (at - before.at)) / step)
    before = { foot, at }
  }
  speeds.sort((a, b) => a - b)
  return Math.max(0.1, speeds[speeds.length >> 1] ?? 1)
}

/**
 * The way a body went in its own frame (its front is +z turned by `yaw`, its left +x turned by it), as a unit vector: how much along its front and how much to its left. Null for a step too
 * short to tell.
 */
export const travelOf = (moved: { readonly x: number; readonly z: number }, yaw: number): { readonly front: number; readonly left: number } | null => {
  const length = Math.hypot(moved.x, moved.z)
  if (length < 1e-4) return null
  return { front: (moved.x * Math.sin(yaw) + moved.z * Math.cos(yaw)) / length, left: (moved.x * Math.cos(yaw) - moved.z * Math.sin(yaw)) / length }
}

/**
 * How a gait and its sideways clip share a travel at `front` and `left` (the unit vector of `travelOf`, signs aside): `side` and `gait` weights of the two poses, and `perMetre`, the cycles of the
 * shared phase a metre of the travel takes. The feet of each clip go back under the body at its own stride (`strides`, metres a cycle: the natural speed times the duration), so the pose blended by
 * these weights has the feet going back at `|front|` and `|left|` of the speed on each axis: no slide in the blend.
 */
export const sideBlendOf = (front: number, left: number, strides: { readonly gait: number; readonly side: number }): { readonly gait: number; readonly side: number; readonly perMetre: number } => {
  const forward = Math.abs(front) / strides.gait
  const sideways = Math.abs(left) / strides.side
  const perMetre = forward + sideways
  return perMetre > 0 ? { gait: forward / perMetre, side: sideways / perMetre, perMetre } : { gait: 1, side: 0, perMetre: 1 / strides.gait }
}

/** The sideways clip is blended in above this share of the travel along the body's left or right (below it the body walks straight: a few degrees off the line is the view's own wobble). */
export const SIDE_FROM = 0.05
/** The seconds the way the body went is smoothed over: a key pressed or released turns the travel in a few frames, the clips blend over this. */
const TRAVEL_FOLLOW = 0.08
/**
 * The mean of the way the feet went (`travel`, not normalized) shorter than this is a reversal going through (W to S, A to D): its direction is the rounding's, so the sideways clip in play and its
 * side are kept until it is longer again. Chosen: half the way from a key to the opposite one takes about 0.1 s at `TRAVEL_FOLLOW`.
 */
const TRAVEL_THROUGH = 0.3
/** Steps of the feet slower than this (m/s: the body's `MOVING_OFF`) are not a way: the room settling a body that stopped turns it a millimetre either way. */
const TRAVEL_FROM = 0.08
/** The seconds the weight of the sideways clip follows its share of the travel over: it comes in and goes out, and a reversal turns it over, in about a quarter of a second, never a jump. */
const SIDE_FADE = 0.08
/**
 * The stop out of a sideways gait: the room stops the body dead, and the feet were where the side clip had them, up to 0.64 m apart; cross-faded to the rest they slid up to 22 cm over the
 * floor (reviewer, 2026-12-20). A body closes a wide stance by stepping: each foot in turn rises and steps to its place in the rest while the other stands, `SETTLE_STEP` seconds each (the CMU
 * walking turns of `stepping.ts` swing a foot 0.23 to 0.58 s over a turn; a closing step is short, and both are done in half a second, before a body that goes on again half a second later is still
 * stepping). A foot already within `SETTLE_NEAR` metres of its place does not step.
 */
const SETTLE_STEP = 0.22
const SETTLE_NEAR = 0.02
/** The share of a settle step at each end over which the foot only rises off its place or comes down onto it (as the side gait's swing). */
const SETTLE_HELD = 0.2
/** The knee's extra bend at the middle of a settle step, degrees, the hip's flexion and the ankle's dorsiflexion half of it each (the shank stays upright, the sole level): the foot rises about 5 cm. */
const SETTLE_KNEE = 40
/** Frames the body stood still (its feet moved less than `TRAVEL_FROM`) with the sideways clip in before the settle starts: one is a reversal's turning point. */
const SETTLE_STILL = 2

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
/** What `setHeld` lays over the pose: `HeldRig` of this package is one. */
export type AvatarHeld = {
  apply(pose: Float64Array, posed: pure.PosedSkeleton, motion: object | null, share: number): void
  /** The tool's bladed stance (`HeldTool.blade`): `update` turns the body by minus it about the vertical, after the caller's yaw of the frame, so the bore is on the aim. */
  readonly tool?: { readonly blade?: number }
  /** The body stands where this frame leaves it, its feet on the floor: what is held in the world goes where the hands are. */
  settled?(): void
}

export type AvatarActionSource = (pose: Float64Array, dt: number) => { readonly weight: number; readonly lids: number }

export type MannequinAvatarOptions = {
  readonly THREE: Three
  readonly skeleton: pure.Skeleton
  readonly mannequin: Mannequin
  readonly sex: 'male' | 'female'
  /** The animation of the catalogue for this body by id (`bodyAnimationsOf` and the ground clips). */
  readonly animationOf: (id: string) => pure.BodyAnimation | pure.ground.GroundAnimation | undefined
  /** The side that leads in the body's guard (`L` orthodox, the default; `R` a left-handed body's southpaw): its guard, punches and front kick are the mirror (`pure.handedAnimationOf`). Read live. */
  readonly lead?: () => pure.Side
  /** Called when a change of hands that waited for a blow to end takes place (`FightOptions.onLeadChange`). */
  readonly onLeadChange?: () => void
}

/** A down source, and whether it lays the body on the floor by choice (lying down, crawling, getting up from that) rather than felled. */
export type AvatarPostureSource = AvatarDownSource & { readonly byChoice?: boolean }

/**
 * The body down on the floor (a knockout: the fall, the lie, the rise of `skeleton/ground`): writes the pose of its ground clip into `pose` and answers the clip and its time (the avatar puts the
 * body on the floor by it: `placeGroundFrame`) and the eyelids; null while the body is on its feet.
 */
export type AvatarDownSource = (pose: Float64Array, dt: number) => {
  readonly animation: pure.ground.GroundAnimation
  readonly t: number
  readonly lids: number
  /** The pelvis stays over the body's place whatever the clip does with it (a body lying down the player walks about: its place is the pelvis, the room walks it). */
  readonly pin?: boolean
  /** Where the hips are drawn, given where the clip has them in the body's frame, from where they stand at rest, and the body's yaw (a rise that brings the body's place under them: `createRiseCarry`). */
  readonly carry?: { hips(x: number, z: number, yaw: number): { readonly x: number; readonly z: number } } | null
} | null

/**
 * The body catching itself after a shove (`MannequinAvatar.setStumble`): lays over `pose` (the gait as it is) the legs of its recovery steps, the arms open and the trunk back, each by its own
 * weight; `done` ends it.
 */
export type AvatarStumbleSource = (pose: Float64Array, dt: number) => { readonly done: boolean }

/** Where a strike's knuckles go, in the world (x, y, z into `out`), asked every frame from the strike's start to its end; false when there is nothing there any more (the strike then plays as its clip). */
export type StrikeAim = (out: Float64Array) => boolean
/** What a strike is thrown at, picked at its start from its id and its hand (a kick: its leg): null throws it in the air. */
export type StrikeAimSource = (id: string, hand: 'L' | 'R') => StrikeAim | null
/** The aimed strike playing: its id, its hand, how much of the way to the aim the fist is taken (0 the clip, 1 on the aim: at the contact), and how far the knuckles stopped from where they were asked to go this frame (metres: past the arm's reach, or a joint's range). */
export type AimedStrike = { readonly id: string; readonly hand: 'L' | 'R'; readonly weight: number; readonly shortBy: number }

/**
 * How much of the way from its clip to the aim a strike's fist is taken `time` seconds into it (`contact` and `end` from its start): rising from the set-up to 1 at the contact, easing back to
 * 0 over the recovery, so the clip's timing and its arc stay and only the place the knuckles land moves.
 */
export const aimWeightOf = (time: number, contact: number, end: number): number => {
  const clamp = (x: number): number => Math.min(1, Math.max(0, x))
  return time <= contact ? smoothstep(clamp(time / contact)) : 1 - smoothstep(clamp((time - contact) / Math.max(1e-6, end - contact)))
}

/**
 * A blow that landed on the body (`RoomBodyHit` of the room, restated): the way it went (world, unit), how hard (0 to 1), where (`StrikeTarget`: the face, the jaw, the chin, the chest; or a
 * `BodyBlowPlace`: the stomach, the ribs of a side; or a kick's `KickPlace`: the trunk, the ribs, a thigh, a foot) and whether it folds the body (the stomach, a kick to the trunk: the first-person view jolts down).
 */
export type AvatarHit = { readonly direction: readonly [number, number, number]; readonly strength: number; readonly place?: string; readonly fold?: boolean }

/** The limb the room asks a blow with (`RoomAvatar.strike`). */
export type StrikeLimb = { readonly leg?: 'left' | 'right'; readonly hand?: 'left' | 'right' }

/**
 * The move of the fighting layer that plays the room's blow `clipId` with `limb`: the room's punch (`punch_right`) is the right hand's, the left hand's is the jab (the lead hand of the
 * guard); the kick is the front kick (its clip kicks with the right leg, so the left leg's kick plays the same one); the shove, the duel's own ids and the body's kick clips go through. Null for a clip this
 * body does not throw (a melee tool's swing).
 */
export const fightMoveOf = (clipId: string, limb?: StrikeLimb, lead: pure.Side = 'L'): string | null => {
  // a kick clip made for the body (`pure.KICK_CLIPS`) names its own leg
  if (pure.isKickClip(clipId)) return clipId
  if (!FIGHT_MOVES.includes(clipId)) return null
  // the lead hand's punch is the jab: the left hand of the orthodox guard, the right hand of the southpaw's
  return clipId === 'punch_right' && limb?.hand === (lead === 'L' ? 'left' : 'right') ? 'jab' : clipId
}

export type MannequinAvatar = {
  readonly root: THREE_NS.Object3D
  readonly sex: 'male' | 'female'
  readonly mannequin: Mannequin
  readonly skeleton: pure.Skeleton
  update(dt: number, state: MannequinAvatarState): void
  eye(out?: THREE_NS.Vector3): THREE_NS.Vector3
  /** The elevation the head faces, radians from the level (`RoomAvatar.headElevation`). */
  headElevation(): number
  /** The body is down by a fall now (`RoomAvatar.falling`). */
  falling(): boolean
  viewEye(out?: THREE_NS.Vector3): THREE_NS.Vector3
  setView(mode: 'first' | 'third', camera: THREE_NS.Object3D | null): void
  footfall(): 'left' | 'right' | null
  /** Draws its own arms in the first-person view (`RoomAvatar.ownArms`): the room hides the page's first-person arms while it is worn. */
  readonly ownArms: true
  /** The room's walk of a body lying face down (`RoomAvatar.prone`): what `setProne` gave. */
  prone(): ProneView | null
  /** The speeds the room walks the player at (`PLAYER_GAITS`, `RoomAvatar.gaits`): W walks, Shift runs, and what share of them it goes backwards and sideways. */
  gaits(): typeof PLAYER_GAITS
  /** How far the view may pitch with this body (`RoomAvatar.pitchRange`): its neck, head and eyes' range, so the first-person view never looks into the trunk. */
  pitchRange(): { readonly down: number; readonly up: number }
  /** The jump or the fall being played, or null: `flight` while the feet are off the floor, `land` for the landing after. */
  readonly air: { readonly clip: string; readonly phase: 'flight' | 'land'; readonly time: number } | null
  /** The pitch the neck and the head are at now (radians, positive up): the view's, smoothed. */
  readonly headPitch: number
  /**
   * Compiles the next clip the body walks with that is not compiled yet (one per call: a gait clip takes up to 35 ms, so a caller spreads them over frames) and answers whether
   * one was left. A clip not compiled when it is first asked for is compiled then. `only` compiles the next of those clips alone (and not its fighting layer's after them).
   */
  prepare(only?: readonly string[]): boolean
  /** The clip playing now and its rate. */
  readonly locomotion: LocomotionChoice
  /** The sideways clip blended into the gait now and its weight (0 to 1: the share of the pose that is the side step's), or null while the body goes straight. */
  readonly side: { readonly clip: string; readonly weight: number } | null
  /** Lays an action over the walk (null takes it off). */
  setAction(source: AvatarActionSource | null): void
  /**
   * Puts a tool in the hands (`createHeldRig`: a gun of `game-weapons-three`, `createFirearmInHand`, or a tool of the hand): after the walk and the other layers each frame the arms reach for
   * its grips and the fingers close on them, the tool placed from the shoulders as they stand (on its feet only: a body down or prone lets it go). Null empties the hands.
   */
  setHeld(rig: AvatarHeld | null): void
  /** How the body crouches standing still: on one knee, for a gun (its clips asked for ahead: `PlayerMannequinOptions.kneels`), or in a squat (null). Walking crouched is the crouched walk. */
  setKneel(kneel: AimKneel | null): void
  /** What it does on one knee, null when it is not: `held`, `seated` and `bowed` once it is there, the others on the way. */
  readonly kneeling: KneelMove | null
  /** Seconds left of that move. */
  readonly kneelLeft: number
  /** How fast the head and the trunk follow the view's pitch (1/s); `PITCH_FOLLOW`, unless something other than the player turned the view. */
  pitchFollow: number
  /** Puts the body down on the floor by `source` (a knockout), whatever the walk and the fighting layer do; null brings it back to them. */
  setDown(source: AvatarPostureSource | null): void
  /** The body is down by `setDown` now. */
  readonly down: boolean
  /** The room's walk of a body lying face down (`RoomAvatar.prone`): the speed it crawls at and the eye's height over the feet; null on its feet. */
  setProne(prone: ProneView | null): void
  /** Lays the stumble of a shove over the gait (the legs, the arms and the trunk of `source`, by its weight); it ends itself when the source says it is `done`. Null takes it off. */
  setStumble(source: AvatarStumbleSource | null): void
  /** The body is stumbling by `setStumble` now. */
  readonly stumbling: boolean
  /**
   * Throws strike `id` (`FIGHT_STRIKES`) or kick (`FIGHT_KICKS`) at once, in the air, from whatever the body does; after it the body holds the fighting guard for `GUARD_HOLD` s, then
   * eases back. A press after the contact of the strike playing starts the next at once, one before it waits for the contact. The trunk, neck, head, clavicles and arms take the pose
   * always, the pelvis and legs only while the body stands still (a kick takes them always). Answers the seconds until the contact, or null for an id that is not thrown here or whose
   * clip is missing. This is the room's own call (`RoomAvatar.strike`) too: the room's clip ids and its `hand` or `leg` are read by `fightMoveOf`.
   */
  strike(clipId: string, options?: StrikeLimb): number | null
  /** The stroke, impact, recovery and end seconds of the room's blow `clipId` on this body (`RoomAvatar.strikePhases`), or null for a clip it does not throw. */
  strikePhases(clipId: string): { readonly strike: number; readonly impact: number; readonly recover: number; readonly end: number } | null
  /** The side that leads in its guard now (`RoomAvatar.lead`: the room throws a combo's steps with the other hands for a southpaw). */
  lead(): pure.Side
  /** Calls `listener` with the id and the seconds to contact of every strike or kick thrown, whoever asked (null stops it). */
  onStrike(listener: ((id: string, toContact: number) => void) | null): void
  /** The fighting layer (its state, the strike playing, the contacts reached, the reach of each strike): read-only for whoever plays the strikes. */
  readonly fight: Fight
  /** Calls `listener` at the contact of every strike (null stops it). */
  onStrikeContact(listener: ((id: string) => void) | null): void
  /**
   * Aims every strike thrown from now on (null throws them in the air): at its start `source` names the point its knuckles go to, and from the set-up to the contact the arm of the strike is
   * taken from the clip's way to the way that lands the knuckles there (the arm's inverse kinematics, `pure.createArmIk`), the clip's timing and the fist's turn kept; past the arm's reach it
   * points there and stops short.
   */
  aimStrikes(source: StrikeAimSource | null): void
  /** The aimed strike playing, or null (a strike in the air, or none). */
  readonly aimed: AimedStrike | null
  /**
   * Raises the bare-handed guard while `on` (the fighting layer's `fight_guard` held: `Fight.guard`), lowers it with false (`RoomAvatar.guard`: the room's right button with nothing in the hands).
   * Answers true: this body has a guard.
   */
  guard(on: boolean): boolean
  /**
   * The level of the guard (owner, 2026-12-19: "guarda baixa"): held while the view looks lower than `LOW_LOOK` degrees it drops to the trunk (`lowGuardPoseOf`: the elbows on the flanks, the
   * forearms in front of the stomach), else it is the high guard; and how much of the low guard shows (0 to 1, eased over a block's move, `duelMoveOf`).
   */
  readonly guardLevel: pure.GuardLevel
  readonly lowGuard: number
  /** A blow landed on the body (`RoomAvatar.hitBy`): it flinches and puts a hand where it was hit, as the bodies standing about do (`FLINCH`, `createHurtHand`); a blow to the body folds it (`createBodyBlowLayer`). */
  hitBy(hit: AvatarHit): void
  /** The hurt playing: seconds since the blow and how much of it shows (0 to 1), or null. */
  readonly hurt: { readonly t: number; readonly weight: number; readonly place: string } | null
  /** The body as it was drawn last (its skeleton posed, in the frame of `root`): a body striking at it aims at its face or its guard from it. */
  readonly drawn: pure.PosedSkeleton
  /** Holds the body turned to this yaw (the room's `rotation.y`) whatever the view does, null gives it back to the view: an action keeps the body facing the other body while the player looks round. */
  holdYaw(yaw: number | null): void
  dispose(): void
}

type Playing = { readonly id: string; readonly compiled: pure.CompiledSequence | null; time: number }

const DEG = Math.PI / 180
/** The places a kick lands on (`pure.KickPlace`), as the room hands them to `hitBy`. */
const KICK_PLACES: readonly pure.KickPlace[] = ['trunk', 'ribsL', 'ribsR', 'thighL', 'thighR', 'footL', 'footR']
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

/** The share of the thoracic bow of a look down the shoulders take back, so the arms go on hanging down instead of swinging back with the bowed trunk. */
const ARM_HANG_KEPT = 0.85
const smoothstep = (x: number): number => x * x * (3 - 2 * x)
/** Seconds a body down that takes its pelvis over its place (`pin`) after a clip that carried it (a fall's travel) eases it there: at once, the pelvis jumped the travel in one frame (24 cm, a sweep). */
const PIN_EASE = 0.5
/** The way each sideways clip goes: to the body's left or to its right. */
const SIDE_TOWARD: ReadonlyMap<string, 'left' | 'right'> = new Map([
  ['side_step', 'left'],
  ['side_step_right', 'right'],
  ['side_run', 'left'],
  ['side_run_right', 'right'],
])
/** A change of side (a key to the other one) is taken above this share of the travel along the other side. */
const SIDE_SWITCH = 0.15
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
export const PLAYER_GAITS = {
  walk: 1.3,
  run: 3.6,
  crouchWalk: 0.8,
  /**
   * The share of the speed this body goes backwards and sideways at, walking and running (`RoomAvatar.gaits`): the speed of the stretches of the 100STYLE Dataset (Ian Mason, CC BY 4.0, "The 100STYLE Dataset - Ian Mason":
   * one actor in ten styles, so proportions, not speeds), median over the styles, backward over forward 0.72 walking (BW/FW, 0.63 to 0.88) and 0.74 running (BR/FR, 0.67 to 0.89), sideways over forward 0.47 / 0.84 = 0.56
   * walking (SW/FW) and 1.13 / 1.34 = 0.84 running (SR/FR); the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu) backward trials are 0.9 to 1.2 of the forward ones at 0.6 to 1.1 m/s, one subject each.
   */
  backward: { walk: 0.72, run: 0.74 },
  sideways: { walk: 0.56, run: 0.84 },
} as const

export const createMannequinAvatar = (options: MannequinAvatarOptions): MannequinAvatar => {
  const { skeleton, mannequin } = options
  const headElevation = createHeadElevation(options.THREE, mannequin)
  const compiledClips = new Map<string, pure.CompiledSequence>()
  const speeds: Record<keyof GaitSpeeds, number> = { walk: 1, run: 2.4, crouch_walk: 0.6, crouch_run: 1.3 }
  /** The metres a cycle of each sideways clip takes the body (its natural speed times its duration). */
  const sideStrides = new Map<string, number>()
  const compiledOf = (id: string): pure.CompiledSequence | null => {
    const hit = compiledClips.get(id)
    if (hit) return hit
    const animation = options.animationOf(id)
    if (!animation) return null
    if (pure.ground.isGroundAnimation(animation) && !pure.ground.groundKeysReady(skeleton, id)) return null
    const compiled = pure.sharedSequence(skeleton, animation)
    compiledClips.set(id, compiled)
    if ((GAIT_CLIPS as readonly string[]).includes(id)) speeds[id as keyof GaitSpeeds] = naturalSpeedOf(skeleton, compiled)
    const toward = SIDE_TOWARD.get(id)
    if (toward) sideStrides.set(id, naturalSpeedOf(skeleton, compiled, 96, toward) * compiled.sequence.duration)
    return compiled
  }
  const pose = pure.createPose(skeleton)
  const rest = pure.createPose(skeleton)
  const target = pure.createPose(skeleton)
  const from = pure.createPose(skeleton)
  const action = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const hider = createHeadHider(HEAD_NODES.map((id) => mannequin.nodes.get(id)).filter((node): node is THREE_NS.Object3D => node !== undefined))
  const downView = createDownView(options.THREE, mannequin, skeleton)
  const view: { mode: AvatarViewMode; camera: THREE_NS.Object3D | null } = { mode: 'third', camera: null }
  const eyeL = mannequin.nodes.get('eyeL')!
  const eyeR = mannequin.nodes.get('eyeR')!
  const eyeAt = new options.THREE.Vector3()
  const settledEye = new options.THREE.Vector3()
  const eyeCorrection = new options.THREE.Vector3()
  let eyeReady = false
  let eyeRelease = 0
  const readEye = (out: THREE_NS.Vector3): THREE_NS.Vector3 => out.copy(eyeL.position).add(eyeR.position).multiplyScalar(0.5)
  const settleViewEye = (dt: number, gait: boolean): void => {
    readEye(eyeAt)
    // Filter the pose in the body's frame. Root translation and mouse look never acquire a delay.
    eyeRelease = dt <= 0 || dt > 0.12 ? 0 : gait ? 0.2 : Math.max(0, eyeRelease - dt)
    if (!eyeReady || eyeRelease === 0) settledEye.copy(eyeAt)
    else settledEye.lerp(eyeAt, -Math.expm1(-dt / (gait ? 0.14 : 0.045)))
    eyeReady = true
  }
  const ankles = [skeleton.index.get('ankleL')!, skeleton.index.get('ankleR')!]
  let choice: LocomotionChoice = { id: 'idle', rate: 1 }
  let playing: Playing = { id: 'idle', compiled: null, time: 0 }
  /** A move into or out of the crouch playing once over the choice. */
  let move: Playing | null = null
  /** How the body crouches with a gun, and whether the pose it fades from is still on the knee (the whole body is then put on the floor, not the soles). */
  let kneel: AimKneel | null = null
  let offKnee = false
  let kneelSide: pure.Side = 'R'
  const crawlSpeed = (pure.ground.CRAWL_PRONE.stride * skeleton.measures.hipHeight) / (pure.ground.CRAWL_PRONE.duty * pure.ground.CRAWL_PRONE.duration)
  let fade = 1
  /** Seconds the cross-fade into the clip just started takes (`CROSS_FADE`; a flight and a landing blend faster). */
  let fadeSeconds = CROSS_FADE
  let clock = 0
  let source: AvatarActionSource | null = null
  let downSource: AvatarPostureSource | null = null
  let proneNow: ProneView | null = null
  const pelvis = skeleton.index.get('pelvis')!
  let stumbleSource: AvatarStumbleSource | null = null
  let held: AvatarHeld | null = null
  let isDown = false
  /** Where the pelvis was (the body's frame) in the last frame down that did not pin it, and the offset a pinned clip eases out from it (seconds into `PIN_EASE`). */
  // kept, not made each frame (§15): `has` says whether it holds a place
  const unpinned = { has: false, x: 0, z: 0 }
  const pinEase = { has: false, x: 0, z: 0, t: 0 }
  let contactListener: ((id: string) => void) | null = null
  let strikeListener: ((id: string, toContact: number) => void) | null = null
  const leadOf = (): pure.Side => options.lead?.() ?? 'L'
  const fight = createFight({ skeleton, animationOf: options.animationOf, lead: leadOf, ...(options.onLeadChange ? { onLeadChange: options.onLeadChange } : {}), onContact: (id) => contactListener?.(id) })
  let heldYaw: number | null = null
  /** The blow taken last, while it shows: seconds since it, where it landed. */
  /** `share`: how much of the reaction a light blow gets (`FULL_BLOW`). */
  let hurt: { t: number; readonly share: number; readonly place: ReturnType<typeof hurtPlaceOf>; readonly target: string; readonly body: pure.BodyBlowPlace | null; readonly kick: pure.KickPlace | null } | null = null
  const hurtHand = createHurtHand(skeleton)
  const bodyBlow = pure.createBodyBlowLayer(skeleton)
  const kickBlow = pure.createKickReactionLayer(skeleton)
  /** The low guard: its pose (solved once, from the first pose of the guard clip), the level the view asks for and how much of it shows. */
  let lowPose: Float64Array | null = null
  let lowLead: pure.Side = 'L'
  let guardLevel: pure.GuardLevel = 'high'
  let lowGuard = 0
  const legs = legSlotsOf(skeleton)
  const lowPoseOf = (): Float64Array | null => {
    if (lowPose && lowLead === leadOf()) return lowPose
    const animation = options.animationOf(GUARD_CLIP)
    if (!animation || pure.ground.isGroundAnimation(animation)) return null
    const guard = pure.createPose(skeleton)
    lowLead = leadOf()
    pure.samplePose(pure.compileSequence(skeleton, pure.handedAnimationOf(animation, lowLead)), 0, guard)
    lowPose = pure.createPose(skeleton)
    pure.lowGuardPoseOf(skeleton, pure.interaction.bodyShellOf(skeleton), guard, lowPose)
    return lowPose
  }
  let aimSource: StrikeAimSource | null = null
  /** The aim of the strike playing (picked at its start), the strike it was picked for (`fight.started`), and the last weight and shortfall. */
  let aim: { readonly id: string; readonly hand: 'L' | 'R'; readonly knuckle: Float64Array; readonly point: StrikeAim; readonly kick: pure.KickKind | null } | null = null
  let aimedFor = 0
  /** The aimed strike as `aimed` reads it: one object, filled every frame (null while none is aimed). */
  const aimState: { id: string; hand: 'L' | 'R'; weight: number; shortBy: number } = { id: '', hand: 'L', weight: 0, shortBy: 0 }
  let aimed: typeof aimState | null = null
  const arms: Partial<Record<'L' | 'R', pure.StrikeArm>> = {}
  /** The legs that aim the kicks (`pure.createKickLeg`), by leg and kind: made at the first kick of each. */
  const kickLegs = new Map<string, pure.KickLeg>()
  const kickLegOf = (leg: 'L' | 'R', kind: pure.KickKind): pure.KickLeg => {
    let made = kickLegs.get(`${leg}${kind}`)
    if (!made) kickLegs.set(`${leg}${kind}`, (made = pure.createKickLeg(skeleton, leg, kind)))
    return made
  }
  const aimPoint = new Float64Array(3)
  const aimLocal = new Float64Array(3)
  /** Where the room put the feet last frame, and whether the body went backwards (the gait then plays backwards: the clips walk forward). */
  let feet: { x: number; z: number } | null = null
  let backwards = false
  /**
   * The way the feet went, in the body's frame, smoothed (`TRAVEL_FOLLOW`): along its front and to its left, the running mean of the unit steps (not normalized: a reversal, W to S or A to D,
   * shortens it through zero instead of turning it round through the side; normalized every frame it did, the rounding left over across the travel grown to a whole side walk in two seconds
   * of a straight S, and the side clip played under a body walking straight back: its planted foot slid 10 cm).
   */
  const travel = { front: 1, left: 0 }
  /** The side the body goes to while it goes sideways (kept between `SIDE_SWITCH`), and the sideways clip playing with its weight. */
  let sideToward: 'left' | 'right' = 'left'
  let sideClip: string | null = null
  let sideWeight = 0
  /** The gait was started this frame from a body standing (not from another gait): a sideways start takes the phase its clip lifts the lead foot at. */
  let fromRest = false
  /** The share to the left of the last step the feet took (`travelOf`): through a reversal the mean has no direction, and the side is this step's. */
  let stepLeft = 0
  /** The stop out of a sideways gait (`SETTLE_STEP`): the legs as the body stopped, the feet that step in their order, the seconds since; and the frames the body has stood still. */
  let settle: { readonly frozen: Float64Array; readonly order: readonly ('L' | 'R')[]; t: number } | null = null
  let still = 0
  const settleSlots = (['L', 'R'] as const).map((s) => {
    const all: number[] = []
    for (const base of ['hip', 'knee', 'ankle', 'toes']) {
      const i = skeleton.index.get(`${base}${s}`)
      if (i !== undefined) for (let k = 0; k < skeleton.slotCount[i]!; k++) all.push(skeleton.slot[i]! + k)
    }
    return { all, hip: pure.poseSlot(skeleton, `hip${s}`, 'flexion'), knee: pure.poseSlot(skeleton, `knee${s}`, 'flexion'), ankle: pure.poseSlot(skeleton, `ankle${s}`, 'dorsiflexion') }
  })
  /** The pelvis' own angles and its shift along the floor: they turn both feet about it, so they go to the rest with the last settle step, the standing foot then near the pelvis (a turn moves it least). */
  const settlePelvis = [0, 2, ...Array.from({ length: skeleton.slotCount[pelvis]! }, (_, k) => skeleton.slot[pelvis]! + k)]
  /** Each ankle's place in the rest, from the pelvis (x, z): where a settle step puts it. */
  const restAnkles = (() => {
    const at = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, rest, at, false)
    return ankles.map((a) => [at.position[a * 3]! - at.position[pelvis * 3]!, at.position[a * 3 + 2]! - at.position[pelvis * 3 + 2]!] as const)
  })()
  const sidePose = pure.createPose(skeleton)
  let lowFoot = -1
  let stepped: 'left' | 'right' | null = null
  const pitchLimits = pitchRangeOf(skeleton)
  const slotOf = (name: string): number => skeleton.slot[skeleton.index.get(name)!]!
  const jointRange = (name: string): { readonly min: number; readonly max: number } => {
    const i = skeleton.index.get(name)!
    return { min: skeleton.min[i * 3]!, max: skeleton.max[i * 3]! }
  }
  const pitchSlots = { neck: slotOf('neck'), head: slotOf('head'), thoracic: slotOf('thoracic') }
  // the shoulder's x turns the same way as the thoracic's (positive forward, degrees): the bow given back is a plain subtraction of the trunk's flexion from the arm's
  const shoulders = ['shoulderL', 'shoulderR'].map((name) => ({ slot: slotOf(name), range: jointRange(name) }))
  let pitchW = 0 // the weight the view's pitch is laid with, eased so a body coming out of a jump or a fall does not snap its trunk and shoulders to the look in one frame
  const pitchRanges = { neck: jointRange('neck'), head: jointRange('head'), thoracic: jointRange('thoracic') }
  let headPitch: number | null = null
  let pitchFollow = PITCH_FOLLOW
  /** The jump or the fall in play: the clip, its flight window, how long the feet have been off the floor, and whether the room's jump left the floor (it rose) or the body walked off an edge. */
  type Air = { clip: string; phase: 'flight' | 'land'; elapsed: number; landed: number; committed: boolean; jump: boolean; moving: boolean; clipTime: number; fromY: number }
  let air: Air | null = null
  let wasAirborne = false
  let feetY = 0
  /** The gait phase carries over a change of gait (walk to run), so the legs go on from where they were. */
  const isGait = (id: string): boolean => (GAIT_CLIPS as readonly string[]).includes(id)
  const clipIdOf = (id: LocomotionClipId): string => (id === 'prone' ? PRONE_CLIP : id)
  /** The place on the floor carried over a change of clip on the belly: the fade blends the joints, each clip puts the body at a place of its own. */
  const carry = { isTaken: false, x: 0, y: 0, z: 0, t: PLACE_CARRY }
  const isOnBelly = (id: string): boolean => {
    const at = kneelAtOf(id)
    return at !== null && isProneMove(at.move)
  }
  const start = (next: Playing): void => {
    if (isOnBelly(playing.id) && isOnBelly(next.id)) {
      carry.isTaken = true
      carry.x = posed.position[pelvis * 3]!
      carry.y = posed.position[pelvis * 3 + 1]!
      carry.z = posed.position[pelvis * 3 + 2]!
    }
    offKnee = kneelAtOf(playing.id) !== null || (offKnee && fade < 1)
    from.set(pose)
    fade = 0
    fadeSeconds = CROSS_FADE
    const before = playing.compiled
    if (before && next.compiled && isGait(playing.id) && isGait(next.id)) next.time = (playing.time / before.sequence.duration) * next.compiled.sequence.duration
    fromRest = !isGait(playing.id) && isGait(next.id)
    playing = next
  }
  /** The crouch with a gun: whether it took the frame's choice (false leaves it to the squat: no gun, or its keys not solved yet). */
  const chooseKneel = (speedNow: number): boolean => {
    const at = kneelAtOf(playing.id)
    const isDownStill = choice.id === 'crouch_idle' || (choice.id === 'idle' && kneel?.standing)
    const wanted = isDownStill || kneel?.on === 'belly' ? kneel : null
    if (!at && !wanted) return false
    const share = playing.compiled ? playing.time / playing.compiled.sequence.duration : 1
    const step = kneelStepOf({ at, share, wanted, after: choice.id === 'idle' ? 'stand' : 'other', bent: playing.id.startsWith('crouch') || move !== null, moving: speedNow > CRAWL_FROM })
    if (!step) return true
    if (step.start === 'leave') {
      const compiled = choice.id === 'idle' ? null : compiledOf(clipIdOf(choice.id))
      start({ id: clipIdOf(choice.id), compiled, time: 0 })
    } else {
      const id = kneelClipOf(step.start, wanted?.side ?? kneelSide)
      const compiled = compiledOf(id)
      if (!compiled) return at !== null
      start({ id, compiled, time: step.from * compiled.sequence.duration })
    }
    if (wanted) kneelSide = wanted.side
    move = null
    fadeSeconds = step.fade
    return true
  }
  const choose = (state: MannequinAvatarState): void => {
    const previous = choice.id
    // the room walks this body at `PLAYER_GAITS`: the key picks the gait, a bump of the measured speed never does
    choice = locomotionOf(state, speeds, previous, true)
    if (chooseKneel(state.speed)) return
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
  const timeOf = ({ compiled, time }: Playing): number => (compiled?.sequence.loop === false ? Math.min(time, compiled.sequence.duration - 1e-6) : time)
  const sample = (out: Float64Array): void => {
    if (!playing.compiled) return void out.fill(0)
    pure.samplePose(playing.compiled, timeOf(playing), out)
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
    headPitch = headPitch === null || dt <= 0 ? pitch : headPitch + (pitch - headPitch) * (1 - Math.exp(-pitchFollow * dt))
    if (weight <= 0) return
    const flexion = -Math.max(-pitchLimits.down, Math.min(pitchLimits.up, headPitch)) / DEG
    const share = pitchShare(flexion * weight, { neck: pose[pitchSlots.neck]!, head: pose[pitchSlots.head]!, thoracic: pose[pitchSlots.thoracic]! }, pitchRanges)
    pose[pitchSlots.neck] = pose[pitchSlots.neck]! + share.neck
    pose[pitchSlots.head] = pose[pitchSlots.head]! + share.head
    pose[pitchSlots.thoracic] = pose[pitchSlots.thoracic]! + share.thoracic
    // the arms hang from the trunk: a trunk bowed forward would carry them back with it (down along its own axis), so the shoulders give back the bow and the arms stay hanging
    for (const { slot, range } of shoulders) pose[slot] = Math.max(range.min, Math.min(range.max, pose[slot]! + share.thoracic * ARM_HANG_KEPT))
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
  /**
   * Takes the arm of the aimed strike from its clip's way to the aim (`aimWeightOf`): the knuckles go where the clip has them plus the share of the way from the clip's knuckles at the contact to
   * the aim, never farther from the shoulder than the arm reaches, and the arm's inverse kinematics finds the arm that puts them there, the clip's fist turned onto the line it is now thrown along. `stand` is how
   * the body is stood on the floor this frame (the solve is the skeleton's own frame, its root where the pose puts it: the two differ by a lift).
   */
  const aimArm = (stand: boolean | 'airborne'): void => {
    // a new strike, or the kick playing turned into another (`Fight.morph`): picked again
    if (fight.started !== aimedFor || (aim !== null && fight.strike !== aim.id && fight.state === 'strike')) {
      aimedFor = fight.started
      const id = fight.strike
      const fist = id === null ? null : fight.fistOf(id)
      // a kick is aimed with its leg: its striking point at the contact is what moves to the aim
      const foot = id === null || fist ? null : fight.footOf(id)
      const limb = fist ?? (foot ? { hand: foot.leg, knuckle: foot.point } : null)
      const point = id !== null && limb && aimSource ? aimSource(id, limb.hand) : null
      aim = id !== null && limb && point ? { id, hand: limb.hand, knuckle: limb.knuckle, point, kick: foot?.kind ?? null } : null
      if (aim && !aim.kick) arms[aim.hand]?.reset()
    }
    const timeline = fight.timeline
    if (!aim || !timeline || fight.strike !== aim.id || choice.id === 'prone') {
      aimed = null
      // a blow the clip alone throws (nothing to aim at): its hand never goes back behind the plane of the chest either
      const thrown = fight.state === 'strike' && fight.strike !== null && choice.id !== 'prone' ? fight.fistOf(fight.strike) : null
      if (thrown) (arms[thrown.hand] ??= pure.createStrikeArm(skeleton, thrown.hand)).lock(pose, stand)
      return
    }
    const times = timeline.times
    const weight = fight.weight * aimWeightOf(timeline.time, times.contact - times.start, times.end - times.start)
    aimState.id = aim.id
    aimState.hand = aim.hand
    aimState.weight = weight
    aimState.shortBy = 0
    aimed = aimState
    if (weight < 1e-3 || !aim.point(aimPoint)) return
    // the aim in the body's frame as it stands: the root's place and turn taken off
    const root = mannequin.root
    const c = Math.cos(root.rotation.y)
    const s = Math.sin(root.rotation.y)
    const dx = aimPoint[0]! - root.position.x
    const dz = aimPoint[2]! - root.position.z
    aimLocal[0] = dx * c - dz * s
    aimLocal[1] = aimPoint[1]! - root.position.y
    aimLocal[2] = dx * s + dz * c
    aimState.shortBy = aim.kick ? kickLegOf(aim.hand, aim.kick).aim(pose, aimLocal, weight, aim.knuckle) : (arms[aim.hand] ??= pure.createStrikeArm(skeleton, aim.hand)).aim(pose, stand, aimLocal, weight, aim.knuckle)
  }
  return {
    root: mannequin.root,
    sex: options.sex,
    mannequin,
    skeleton,
    gaits: () => PLAYER_GAITS,
    prone: () => proneNow,
    // its own arms are seen from its eyes and throw its blows: the page's first-person arms stay hidden while it is worn
    ownArms: true,
    pitchRange: () => pitchLimits,
    get air() {
      return air?.committed ? { clip: air.clip, phase: air.phase, time: air.clipTime } : null
    },
    get headPitch() {
      return headPitch ?? 0
    },
    update(dt, state) {
      clock += dt
      // down on the floor (a knockout): the ground clip alone, put on the floor by its own frame
      const wasDown = isDown
      const laid = downSource?.(pose, dt) ?? null
      isDown = laid !== null
      if (isDown !== wasDown) downView.set(isDown, view.mode, view.camera)
      if (laid) {
        fight.step(dt, false)
        pure.poseSkeleton(skeleton, pose, posed, false)
        pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, laid.animation, laid.t, posed)
        const at = pelvis * 3
        if (laid.pin) {
          if (unpinned.has) {
            pinEase.has = true
            pinEase.x = unpinned.x
            pinEase.z = unpinned.z
            pinEase.t = 0
          }
          unpinned.has = false
          let x = 0
          let z = 0
          if (pinEase.has) {
            pinEase.t += dt
            const w = 1 - smoothstep(Math.min(1, pinEase.t / PIN_EASE))
            x = pinEase.x * w
            z = pinEase.z * w
            if (w <= 0) pinEase.has = false
          }
          pure.ground.shiftBody(pure.ground.groundOf(skeleton).volume, posed, x - posed.position[at]!, z - posed.position[at + 2]!)
        } else {
          if (laid.carry) {
            const restX = skeleton.reference[at]!
            const restZ = skeleton.reference[at + 2]!
            const hips = laid.carry.hips(posed.position[at]! - restX, posed.position[at + 2]! - restZ, mannequin.root.rotation.y)
            pure.ground.shiftBody(pure.ground.groundOf(skeleton).volume, posed, hips.x + restX - posed.position[at]!, hips.z + restZ - posed.position[at + 2]!)
            // the pose the standing body goes on from has them there too
            pose[0] = hips.x
            pose[2] = hips.z
          }
          unpinned.has = true
          unpinned.x = posed.position[at]!
          unpinned.z = posed.position[at + 2]!
          pinEase.has = false
        }
        mannequin.apply(posed, inhaleAt(clock), 0, 0, dt)
        mannequin.setEyelids(laid.lids)
        // the smoothed eye of the walk (`viewEye`) is of before the fall: down, the eye is the head's (no time passed: it is copied)
        settleViewEye(0, false)
        from.set(pose)
        // the body is where the room has it: the walk's detector of travel starts from here when it gets up, not from where it stood before it lay down
        feet = { x: mannequin.root.position.x, z: mannequin.root.position.z }
        return
      }
      unpinned.has = false
      pinEase.has = false
      stepAir(dt, state)
      if (wasDown) {
        // up from the floor: the gait's choice is from before the body went down (a crouch the first C of C C began would play `crouch_to_stand` over the finished rise: the body stood, dipped and stood again); it goes on from the floor's pose as from `prone`, into the stance the room asks for
        move = null
        choice = { id: 'prone', rate: 1 }
        playing = { id: 'prone', compiled: null, time: 0 }
      }
      if (!air?.committed) choose(state)
      const root = mannequin.root
      if (feet && dt > 0) {
        const moved = { x: root.position.x - feet.x, z: root.position.z - feet.z }
        backwards = walkedBackwards(moved, root.rotation.y, backwards)
        const way = Math.hypot(moved.x, moved.z) > TRAVEL_FROM * dt ? travelOf(moved, root.rotation.y) : null
        if (way) {
          const follow = 1 - Math.exp(-dt / TRAVEL_FOLLOW)
          travel.front += (way.front - travel.front) * follow
          travel.left += (way.left - travel.left) * follow
          stepLeft = way.left
        }
        still = way ? 0 : still + 1
      }
      feet = { x: root.position.x, z: root.position.z }
      // the body stopped with the sideways clip in: its feet step to the rest one after the other (`SETTLE_STEP`); moving again, jumping or crouching takes the pose from where the settle has it
      if (settle && (still === 0 || air?.committed || move || (choice.id !== 'idle' && choice.id !== 'walk' && choice.id !== 'run'))) {
        settle = null
        from.set(pose)
        fade = 0
        fadeSeconds = CROSS_FADE
      } else if (!settle && still >= SETTLE_STILL && sideWeight > 0.5 && !air?.committed && !move) {
        // the foot higher off the floor steps first (it is lifting already), then the other; one already at its place stays
        const order = ([0, 1] as const)
          .filter((k) => {
            const a = ankles[k]! * 3
            return Math.hypot(posed.position[a]! - posed.position[pelvis * 3]! - restAnkles[k]![0], posed.position[a + 2]! - posed.position[pelvis * 3 + 2]! - restAnkles[k]![1]) > SETTLE_NEAR
          })
          .sort((a, b) => posed.position[ankles[b]! * 3 + 1]! - posed.position[ankles[a]! * 3 + 1]!)
          .map((k) => (k === 0 ? 'L' : 'R') as 'L' | 'R')
        settle = { frozen: Float64Array.from(pose), order, t: 0 }
      }
      // an upright gait whose travel is across the body's front blends in the sideways clip of the same pace (the phase is shared: the left foot lands at 0 in both)
      let side: pure.CompiledSequence | null = null
      let sideOffset = 0
      let rate = choice.rate
      // the share of the travel across the body's front is read off the direction of the mean (normalized); a mean too short to have one (a reversal going through) keeps the clip it had
      const length = Math.hypot(travel.front, travel.left)
      const through = length < TRAVEL_THROUGH
      const across = through ? 0 : Math.abs(travel.left) / length
      let wanted = 0
      const hadSide = sideClip !== null
      const kneeling = kneelAtOf(playing.id)
      if (kneeling) rate = kneeling.move === 'crawl' ? Math.min(MAX_RATE, state.speed / crawlSpeed) * (backwards ? -1 : 1) : 1
      if (!kneeling && !air?.committed && !move && (choice.id === 'walk' || choice.id === 'run') && playing.compiled && (through ? sideClip !== null : across > SIDE_FROM)) {
        // the side: the mean's, or through a reversal the last step's (A and D in turn faster than the mean follows turn the clip over at each)
        if (through ? Math.abs(stepLeft) > SIDE_SWITCH : across > SIDE_SWITCH) sideToward = (through ? stepLeft : travel.left) > 0 ? 'left' : 'right'
        // a gait played backwards plays the sideways clip of the other side backwards: its feet then go the way of this travel
        const variant = (sideToward === 'left') !== (backwards && isGait(playing.id)) ? 'left' : 'right'
        const id = SIDE_CLIPS[choice.id][variant]
        side = compiledOf(id)
        const gaitStride = speeds[choice.id] * playing.compiled.sequence.duration
        const sideStride = sideStrides.get(id)
        if (side && sideStride) {
          // through a reversal the blend is the side clip alone (the mean has no direction to share out)
          const blend = through ? sideBlendOf(0, 1, { gait: gaitStride, side: sideStride }) : sideBlendOf(travel.front / length, travel.left / length, { gait: gaitStride, side: sideStride })
          wanted = blend.side
          sideOffset = variant === 'right' ? 0.5 : 0
          // a sideways start from standing: the clips start at the lead foot's landing, its stance at its widest, and the cross-fade from the feet together slid both feet 22 cm over the floor;
          // a body steps off sideways by lifting the lead foot, so the shared phase starts where the side clip lifts it (the end of its stance)
          if (fromRest && side.sequence.side) playing.time = ((((side.sequence.side.stance[0] - sideOffset) % 1) + 1) % 1) * playing.compiled.sequence.duration
          // the shared phase advances so that the blended feet go back at the speed of the body: the gait clip's own rate is that phase's, over its duration
          // the rate is the gait clip's; the sideways clip plays at it times its duration over the gait's (the gallop's 0.62 s against the run's 0.7), so the bounds hold the rate the blend shows
          const shown = blend.gait + (blend.side * side.sequence.duration) / playing.compiled.sequence.duration
          rate = Math.min(MAX_RATE / shown, Math.max(MIN_RATE / shown, state.speed * blend.perMetre * playing.compiled.sequence.duration))
          if (id !== sideClip) {
            // the other side's clip (a key to the opposite one): the pose cross-fades from where it was
            if (sideClip !== null && sideWeight > 0.1) {
              from.set(pose)
              fade = 0
              fadeSeconds = CROSS_FADE
            }
            sideClip = id
          }
        } else side = null
      }
      // the clip that stops being wanted fades out over `SIDE_FADE` (the gait the body plays still under it); without a gait clip to share the phase with it goes at once (the rest's cross-fade covers it)
      if (!side && sideClip !== null && playing.compiled && !air?.committed && !move) side = compiledOf(sideClip)
      // a gait just started (its own cross-fade from the rest still running) takes the side clip's share at once: the pose is blending in already, and a weight easing in under it left the feet sliding
      const follow = !hadSide && fade < 1 ? 1 : dt > 0 ? 1 - Math.exp(-dt / SIDE_FADE) : 0
      sideWeight = side && playing.compiled ? sideWeight + (wanted - sideWeight) * follow : 0
      if (!side || (wanted === 0 && sideWeight < 0.01)) {
        side = null
        sideClip = null
        sideWeight = 0
      } else sideOffset = sideClip !== null && SIDE_TOWARD.get(sideClip) === 'right' ? 0.5 : 0
      fromRest = false
      if (!air?.committed) playing.time += dt * (move ? 1 : rate * (backwards && isGait(playing.id) ? -1 : 1))
      else if (air.phase === 'land') playing.time += dt
      fade = Math.min(1, fade + dt / fadeSeconds)
      sample(target)
      if (side && playing.compiled) {
        pure.samplePose(side, (playing.time / playing.compiled.sequence.duration + sideOffset) * side.sequence.duration, sidePose)
        for (let k = 0; k < target.length; k++) target[k] = target[k]! + (sidePose[k]! - target[k]!) * sideWeight
      }
      const w = smoothstep(fade)
      for (let k = 0; k < pose.length; k++) pose[k] = from[k]! + (target[k]! - from[k]!) * w
      if (settle) {
        settle.t += dt
        const done = settle.t / SETTLE_STEP
        for (const s of ['L', 'R'] as const) {
          const slots = settleSlots[s === 'L' ? 0 : 1]!
          const n = settle.order.indexOf(s)
          // a foot that does not step goes to the rest over the whole settle (it is within `SETTLE_NEAR` of its place)
          const u = n < 0 ? Math.min(1, done / Math.max(1, settle.order.length)) : Math.min(1, Math.max(0, done - n))
          const share = smoothstep(Math.min(1, Math.max(0, n < 0 ? u : (u - SETTLE_HELD) / (1 - 2 * SETTLE_HELD))))
          for (const k of slots.all) pose[k] = settle.frozen[k]! + (rest[k]! - settle.frozen[k]!) * share
          if (n >= 0 && u > 0 && u < 1) {
            const bend = SETTLE_KNEE * Math.sin(Math.PI * u) ** 2
            pose[slots.knee] = pose[slots.knee]! + bend
            pose[slots.hip] = pose[slots.hip]! + bend / 2
            pose[slots.ankle] = pose[slots.ankle]! + bend / 2
          }
        }
        const last = Math.max(0, settle.order.length - 1)
        const turn = smoothstep(Math.min(1, Math.max(0, settle.order.length === 0 ? done : done - last)))
        for (const k of settlePelvis) pose[k] = settle.frozen[k]! + (rest[k]! - settle.frozen[k]!) * turn
        // the steps made and the rest's own cross-fade over: the legs are the clip's again
        if (done >= Math.max(1, settle.order.length) && choice.id === 'idle' && fade >= 1) settle = null
      }
      let lids = 0
      let weightOfAction = 0
      if (source) {
        const laid = source(action, dt)
        weightOfAction = laid.weight
        for (let k = 0; k < pose.length; k++) pose[k] = pose[k]! + (action[k]! - pose[k]!) * laid.weight
        lids = laid.lids
      }
      // a shove taken: the legs of the recovery steps, the arms open and the trunk back over the gait
      if (stumbleSource) {
        if (stumbleSource(pose, dt).done) stumbleSource = null
      }
      // the legs are the gait's while the body walks, and the crouch's while it is crouched: a guard held (a click arms it) keeps the arms and the trunk, not the legs that were asked to bend
      fight.step(dt, (choice.id !== 'idle' && choice.id !== 'crouch_idle') || state.crouch)
      if (fight.weight > 0 && choice.id !== 'prone') {
        const weight = fight.weight
        for (let k = 0; k < pose.length; k++) pose[k] = pose[k]! + (fight.pose[k]! - pose[k]!) * weight * fight.mask[k]!
      }
      // the guard held while the view looks down drops to the trunk (not while a strike plays: it is thrown from the guard and ends on it)
      guardLevel = pure.guardLevelOf(((state.pitch ?? 0) * 180) / Math.PI)
      const lowWanted = fight.guarding && fight.state === 'guard' && guardLevel === 'low' && choice.id !== 'prone' ? 1 : 0
      lowGuard += (lowWanted - lowGuard) * (1 - Math.exp((-dt * 3) / pure.interaction.duelMoveOf('block')))
      if (lowGuard > 0.001 && fight.weight > 0) {
        const low = lowPoseOf()
        const w = lowGuard * fight.weight
        if (low) for (let k = 0; k < pose.length; k++) if (!legs[k]) pose[k] = pose[k]! + (low[k]! - pose[k]!) * w
      }
      const fought = fight.weight > 0 && choice.id !== 'prone' ? fight.weight : 0
      const pitchWeight = choice.id === 'prone' || air?.committed ? 0 : 1 - Math.max(weightOfAction, fought)
      pitchW = dt <= 0 ? pitchWeight : pitchW + (pitchWeight - pitchW) * (1 - Math.exp(-PITCH_FOLLOW * dt))
      layPitch(dt, state.pitch ?? 0, pitchW)
      // a blow taken: the flinch, and the hand on the place hit (not while the hands fight: the guard and the strikes keep them)
      if (hurt) {
        hurt.t += dt
        const w = choice.id === 'prone' ? 0 : hurtWeightOf(hurt.t) * hurt.share
        if (hurt.kick) kickBlow.lay(pose, hurt.kick, w)
        else if (hurt.body) bodyBlow.lay(pose, hurt.body, w)
        else layFlinch(skeleton, pose, w)
        // a kick to a leg takes no hand to it
        const hand = hurt.kick && pure.kickTargetOfPlace(hurt.kick) !== 'trunk' && pure.kickTargetOfPlace(hurt.kick) !== 'ribs' ? 0 : w * (1 - fought)
        if (hand > 0.001) hurtHand.reach(pose, posed, rest, hurt.place, hand)
        if (hurt.t >= HAND_HELD + HAND_DOWN) hurt = null
      }
      const isLying = playing.id === PRONE_CLIP
      const isKneeling = kneelAtOf(playing.id) !== null
      const isOnBody = isLying || isKneeling || (offKnee && fade < 1)
      const stand = isOnBody ? false : air?.committed ? true : side ? pure.standOf(side.sequence) : playing.compiled ? pure.standOf(playing.compiled.sequence) : true
      aimArm(stand)
      pure.poseSkeleton(skeleton, pose, posed, stand)
      if (isOnBody) {
        const { volume } = pure.ground.groundOf(skeleton)
        // a move played once holds its last frame: its time does not come round to the first
        if ((isLying || isKneeling) && playing.compiled) pure.ground.placeGroundFrame(volume, playing.compiled.sequence as pure.ground.GroundAnimation, timeOf(playing), posed)
        else pure.ground.groundBody(volume, posed)
        if (carry.isTaken) {
          carry.isTaken = false
          carry.x -= posed.position[pelvis * 3]!
          carry.y -= posed.position[pelvis * 3 + 1]!
          carry.z -= posed.position[pelvis * 3 + 2]!
          carry.t = 0
        }
        if (carry.t < PLACE_CARRY) {
          const left = 1 - smoothstep(carry.t / PLACE_CARRY)
          carry.t += dt
          pure.ground.shiftBody(volume, posed, carry.x * left, carry.z * left, carry.y * left)
        }
        // the arms are solved from the pose: its root goes where the floor put the body
        if (!isLying) for (let k = 0; k < 3; k++) pose[k] = posed.angles[k]!
      }
      // the tool in the hands: the arms reach for its grips from the shoulders as they stand now (a body down or lying lets it go)
      if (held && !isLying && !downSource) held.apply(pose, posed, null, 0)
      const gait = softTissueGait(playing.id)
      const phase = gait && playing.compiled ? (2 * Math.PI * playing.time) / playing.compiled.sequence.duration : 0
      mannequin.apply(posed, inhaleAt(clock), gait * Math.sin(2 * phase - 0.65), gait * Math.sin(phase - 0.35), dt)
      mannequin.setEyelids(lids)
      if (heldYaw !== null) mannequin.root.rotation.y = heldYaw
      // a long gun at the aim: the body stands bladed, the support shoulder ahead (the caller set the yaw of the aim this frame)
      if (held && !isLying && !downSource) mannequin.root.rotation.y -= held.tool?.blade ?? 0
      footOnFloor()
      held?.settled?.()
      const groundedView = !air && !state.airborne && !move && !state.down && choice.id !== 'prone'
      settleViewEye(groundedView ? dt : 0, groundedView && isGait(playing.id))
    },
    headElevation,
    falling: () => isDown && downSource?.byChoice !== true,
    eye(out = new options.THREE.Vector3()) {
      return mannequin.root.localToWorld(readEye(out))
    },
    viewEye(out = new options.THREE.Vector3()) {
      readEye(out)
      if (eyeReady) out.add(eyeCorrection.subVectors(settledEye, out).clampLength(0, 0.045))
      return mannequin.root.localToWorld(out)
    },
    setView(mode, camera) {
      hider.setView(mode, camera)
      view.mode = mode
      view.camera = camera
      downView.set(isDown, mode, camera)
    },
    footfall() {
      const foot = stepped
      stepped = null
      return foot
    },
    prepare(only) {
      const next = (only ?? AVATAR_CLIPS).find((id) => !compiledClips.has(id) && options.animationOf(id))
      // its kick clips are compiled as their keys come (the play mode), not here: they come late, off the frame
      if (next === undefined) return only ? false : fight.prepare(false)
      compiledOf(next)
      return true
    },
    get locomotion() {
      return choice
    },
    get side() {
      return sideClip !== null && sideWeight > 0 ? { clip: sideClip, weight: sideWeight } : null
    },
    setAction(next) {
      source = next
    },
    setDown(next) {
      downSource = next
    },
    setProne(next) {
      proneNow = next
    },
    get pitchFollow() {
      return pitchFollow
    },
    set pitchFollow(rate) {
      pitchFollow = rate
    },
    setHeld(next) {
      held = next
    },
    setKneel(next) {
      kneel = next
    },
    get kneeling() {
      return kneelAtOf(playing.id)?.move ?? null
    },
    get kneelLeft() {
      return playing.compiled ? playing.compiled.sequence.duration - playing.time : 0
    },
    setStumble(next) {
      stumbleSource = next
    },
    get stumbling() {
      return stumbleSource !== null
    },
    get down() {
      return isDown
    },
    strike(clipId, limb) {
      const id = fightMoveOf(clipId, limb, leadOf())
      const toContact = id === null ? null : fight.press(id)
      if (id !== null && toContact !== null) strikeListener?.(id, toContact)
      return toContact
    },
    strikePhases(clipId) {
      const id = fightMoveOf(clipId, undefined, leadOf())
      return id === null ? null : fight.phasesOf(id)
    },
    lead: () => leadOf(),
    onStrike(listener) {
      strikeListener = listener
    },
    fight,
    onStrikeContact(listener) {
      contactListener = listener
    },
    aimStrikes(source) {
      aimSource = source
    },
    get aimed() {
      return aimed
    },
    holdYaw(yaw) {
      heldYaw = yaw
    },
    guard(on) {
      fight.guard(on)
      return true
    },
    hitBy(hit) {
      const share = Math.min(1, hit.strength / FULL_BLOW)
      const body = pure.bodyBlowOf(hit.place)
      const kick = KICK_PLACES.find((entry) => entry === hit.place) ?? null
      if (kick) {
        // a kick: the trunk folds (the hand on the stomach), the ribs bend (the hand on them), a leg gives (no hand)
        const target = pure.kickTargetOfPlace(kick)
        const hand: pure.BodyBlowPlace = target === 'ribs' ? (kick === 'ribsL' ? 'ribsL' : 'ribsR') : 'stomach'
        hurt = { t: 0, share, place: pure.bodyHurtPlaceOf(skeleton, hand), target: kick, body: null, kick }
      } else if (body) {
        const place = pure.bodyBlowPlaceOf(body.target, body.side)
        hurt = { t: 0, share, place: pure.bodyHurtPlaceOf(skeleton, place), target: place, body: place, kick: null }
      } else {
        const known = ['face', 'jaw', 'chin', 'chest'] as const
        const place = known.find((entry) => entry === hit.place) ?? 'face'
        hurt = { t: 0, share, place: hurtPlaceOf(skeleton, place), target: place, body: null, kick: null }
      }
      hurtHand.reset()
    },
    get guardLevel() {
      return guardLevel
    },
    get lowGuard() {
      return lowGuard
    },
    get hurt() {
      return hurt ? { t: hurt.t, weight: hurtWeightOf(hurt.t) * hurt.share, place: hurt.target } : null
    },
    drawn: posed,
    /** Frees the drawn body; whoever added `root` to a scene takes it out first (the room does on `setAvatar`). */
    dispose() {
      source = null
      contactListener = null
      strikeListener = null
      aimSource = null
      aim = null
      mannequin.dispose()
    },
  }
}
