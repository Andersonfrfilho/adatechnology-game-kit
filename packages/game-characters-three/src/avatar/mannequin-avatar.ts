import { softTissueGait } from '../mannequin/soft-tissue'
import { skeleton as pure } from '@adatechnology/game-characters'
import type { BodyCapabilities } from '@adatechnology/game-characters'

import { createHeadHider } from '../player/head-hiding'
import type { AvatarViewMode } from '../player/head-hiding'
import { createAvatarVaults, tuckArm } from './avatar-vault'
import type { AvatarVault } from './avatar-vault'
import { FIGHT_MOVES, GUARD_CLIP, createFight, legSlotsOf } from './mannequin-fight'
import { isOnKnee, isProneMove, kneelAtOf, kneelClipOf, kneelStepOf, SHIFT } from './aim-kneel-moves'
import { ARM_SLOTS, createHurtHand, HAND_DOWN, HAND_HELD, hurtPlaceOf, hurtWeightOf, layFlinch } from './mannequin-npc'
import type { AimKneel, KneelMove } from './aim-kneel-moves'
import { createKneePlace, kneeRoomOf } from './knee-place'
import type { KneeRoom, PlaceMove } from './knee-place'
import { createDownView } from './mannequin-down-view'
import { createLensRoom } from './mannequin-lens-room'
import { createStruckFist } from './mannequin-struck-fist'
import { createViewGuard } from './mannequin-view-guard'
import type { ArmsAround } from './arms-around'
import { createNeckLid } from './mannequin-neck-lid'
import type { ViewGuardBlow } from './mannequin-view-guard'
import { createHeadElevation } from './mannequin-head-elevation'
import type { Fight } from './mannequin-fight'
import type { ProneView } from './mannequin-prone'
import type { Mannequin } from '../mannequin'
import type { THREE_NS, Three } from '../three'
import { armLengthOf, nearestOf, toFrame, toWorld } from './mannequin-shove-palms'
import { createFistStoop } from './mannequin-stoop'
import type { FistStoop } from './mannequin-stoop'
import { createLyingLegs } from './mannequin-lying-legs'
import type { LyingLegs } from './mannequin-lying-legs'
import { KICK_STEP_FROM, createBlowStride, kickStepSecondsOf } from './mannequin-stride'
import type { StrideSource } from './mannequin-stride'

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
  /** No room round it to go down on a knee: it squats. */
  readonly tight?: boolean
  /** Whether there is room on the floor within `radius` of (x, z) (world): the feet of its gait stay out of the walls beside it. Left out: there is everywhere. */
  readonly hasRoom?: (x: number, z: number, radius: number) => boolean
  readonly down: boolean
  /** The feet are off the floor (a jump or a fall); left out, on the floor. */
  readonly airborne?: boolean
  /** The view's pitch, radians, positive looking up: the neck and the head follow it; left out, level. */
  readonly pitch?: number
  /** Going over a low wall by `vault`: which, and the seconds into the move (the room carries the body's place). */
  readonly vault?: { readonly wall: { readonly height: number; readonly depth: number }; readonly time: number } | null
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
/** The furthest the view of the body's own eyes is from the eyes of the head, metres. */
const VIEW_EYE_OFF = 0.045
/** Seconds the view takes to gather the speed of a turn on one knee, and to lose it, and the turn under which it has (radians a second). */
const VIEW_TURN_FOLLOW = 0.14
const VIEW_TURN_OVER = 1e-3
/**
 * How the view goes with the head in a blow of the player's own or a bump, metres and seconds: the head goes `free` from it without moving it at all; farther, it draws the view after it (`lag`), which
 * gathers speed by `gathers` (m/s^2: started at once, it jolted with the step of a jab) and ends `most` away.
 * `still`: the camera does not shake at a blow of the hands nor at a bump (the owner). `kick`: nor at a front kick or a sweep, but their head goes 35 cm and more, and the view goes after it at once
 * (gathering speed like the others, it was left 30 cm behind). `after`: in a kick that swings the whole body about, or a blow crouched, the view goes with the head, only not in jolts: held
 * back, the camera cut its own shoulders and trunk open (roundhouse) or had the guard in the middle of it (side kick). A body that goes down for its blow takes any of them down with it, the way it is planned to go (`sinks`);
 * `low`: down over a body on the floor the head bows over its own hands, and farther from it than this the view had them cut by the lens.
 */
const VIEW_HOLD = {
  still: { free: 0.06, most: 0.095, lag: 0.12, gathers: 12 },
  kick: { free: 0.06, most: 0.1, lag: 0.08, gathers: 180 },
  low: { free: 0.02, most: 0.04, lag: 0.08, gathers: 180 },
  after: { free: 0, most: 0.025, lag: 0.02, gathers: 180 },
} as const
/**
 * The room a view held leaves the own chest, looking down on it (whole from the second of these slopes on, the sine of the look): no nearer to the base of the neck than the eyes of the head are, or than `clear`
 * metres. A head that goes ahead takes the chest under a view left behind it, 4.5 cm from the lens in a front kick at the chest from 0.6 m (the near plane is at 5).
 */
const VIEW_CHEST = { clear: 0.115, from: 0.25, to: 0.5 } as const
/** The fastest the head draws a view held, metres a second: a head that jumps (up to 15 cm in a frame of a front kick) goes past `most` for a moment instead of taking the view with it. */
const VIEW_DRAWN = 3
/** Seconds a view let go takes back to the head, and the same when something cuts the hold short (a jump, a fall, a strong blow taken): never in one frame. */
const VIEW_EYE_BACK = 0.3
const VIEW_EYE_CUT = 0.1
/** The kicks that swing the whole body about, and those at a body on the floor, which the trunk leans over. */
const VIEW_EYE_SWUNG: readonly (pure.KickKind | undefined)[] = ['round', 'side', 'low', 'stomp']
/** A blow taken from this share of the whole reaction on (`FULL_BLOW`) is a strong one: it moves a view held still, for the seconds of its jolt (the hand stays on the place hit for seconds more). */
const VIEW_BLOW_STRONG = 0.8
const VIEW_BLOW_JOLT = 0.4
/** From this strength on a blow gets the whole reaction of the body; a lighter one its share of it. */
const FULL_BLOW = 0.3
/** Seconds a blow takes to come out of the one it lands on. */
const HURT_CARRY = 0.22
/** The fastest the joints of an arm turn for a blow, degrees per second: a reach solved part of the way changes the side of its elbow from one frame to the next (52 cm to the face). */
const HURT_ARM_TURN = 300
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

/** Seconds the arms take from the tool to the action that has them, and back. */
const ARMS_FREED = 0.28
/** The pelvis' own places at the head of a pose: where it is and how it is turned. */
const PELVIS_SLOTS = 6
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
  readonly tool?: { readonly blade?: number; /** The legs' part in a blow of the whole body: not null, they are its own. */ readonly footwork?: object | null } | null
  /** It leans the trunk in a blow of the player's own (the butt of a gun, the shield): the first-person view goes with the head, only not in jolts. */
  readonly steadyView?: boolean
  /** The body stands where this frame leaves it, its feet on the floor: what is held in the world goes where the hands are. */
  settled?(): void
  /** The body is down or lying and `apply` is not called: what is held goes on with the body (`HeldRig.slack`). */
  slack?(pose: Float64Array): void
  /** The hand with something in it that cannot bear on a wall; null for neither. With both it goes over none. */
  readonly fullHand?: 'L' | 'R' | 'both' | null
}

export type AvatarActionSource = (pose: Float64Array, dt: number) => { readonly weight: number; readonly lids: number; /** The arms are the action's, not the tool's: what is held stays in the hand and goes where that goes (a body seized drops its aim). */ readonly takesArms?: boolean }

export type MannequinAvatarOptions = {
  readonly THREE: Three
  readonly skeleton: pure.Skeleton
  readonly mannequin: Mannequin
  readonly sex: 'male' | 'female'
  /** The animation of the catalogue for this body by id (`bodyAnimationsOf` and the ground clips). */
  readonly animationOf: (id: string) => pure.BodyAnimation | pure.ground.GroundAnimation | undefined
  /** The side that leads in the body's guard (`L` orthodox, the default; `R` a left-handed body's southpaw): its guard, punches and front kick are the mirror (`pure.handedAnimationOf`). Read live. */
  readonly lead?: () => pure.Side
  /** The feet stay on the floor as the body turns standing, and step round after it (`pure.createFooting`). Absent: they turn with it (whoever moves it has steps of his own). */
  readonly steps?: boolean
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
  /** The body once its clip is on the floor, before its place is read (a fall joined on its way: `pure.FallAgain.keep`; a blow taken: `createPlayerFloor`). */
  readonly placed?: (posed: pure.PosedSkeleton) => void
} | null

/**
 * The body catching itself after a shove (`MannequinAvatar.setStumble`): lays over `pose` (the gait as it is) the legs of its recovery steps, the arms open and the trunk back, each by its own
 * weight; `done` ends it.
 */
export type AvatarStumbleSource = {
  (pose: Float64Array, dt: number): { readonly done: boolean; /** The pose says how high the body is, and it is on its feet: nothing else puts it on the floor, a kneel it came from neither. */ readonly stands?: boolean }
  /** The first-person view is held still through it (a bump: the camera does not shake at one). */
  readonly steadyView?: boolean
}

/** Another body has this one in its arms (`MannequinAvatar.setClinch`): the whole pose, where it stands, and what a strike asked for meanwhile does instead. */
export type AvatarClinchSource = {
  /** Whether it has the body now. Let go, the body walks and strikes again while it still turns back (`turn`). */
  readonly holds: boolean
  /** How far the body is still turned from the way the room has it facing once let go, or fallen out of it (`isDown`), `dt` seconds on, radians. */
  turn(dt: number, isDown: boolean): number
  /** Writes the pose over `pose` (what the body would be in without it); answers where the body stands (world; `at` is where the room has it), or null to leave the frame alone. */
  lay(pose: Float64Array, at: { readonly x: number; readonly z: number; readonly yaw: number }, dt: number): { readonly x: number; readonly z: number; readonly yaw: number } | null
  strike(clipId: string): void
}

/** Where a strike's knuckles go, in the world (x, y, z into `out`), asked every frame from the strike's start to its end; false when there is nothing there any more (the strike then plays as its clip). */
export type StrikeAim = {
  (out: Float64Array): boolean
  /** The same point once the body struck is posed again in the same frame: what it was on (the face, the guard) and where the fist comes from stay as they were last asked. */
  readonly again?: (out: Float64Array) => boolean
  /** A punch the body turns to (`createFistStoop`): true when it also goes down for it, the point under what the fist takes standing. Left out, the body stays as it is. */
  readonly stoops?: boolean
  /** A kick that takes the whole body to its point (`KickLock.lay`), in place of the leg alone; the shove, both palms (`ShoveLock.lay`). */
  readonly lay?: (pose: Float64Array, stand: boolean | 'airborne', stands: { x: number; y: number; z: number; yaw: number; facesFrom?: (yaw: number) => number }, weight: number, toContact: number, dt: number) => number
  /** While the body steps before the kick's clip goes on (`KickLock.wait`). */
  readonly wait?: (pose: Float64Array, dt: number) => void
  /** After the feet are laid: takes the body out of who it kicked (`KickLock.clear`), and past the end of the blow too (`over`, the seconds of the frame then); true when they are to be laid again. */
  readonly clear?: (pose: Float64Array, stand: boolean | 'airborne', stands: { x: number; y: number; z: number; yaw: number }, over: number | null) => boolean
  /** A kick at a body lying on the floor, after the feet are laid: the leg goes up among its limbs while the step still has it (`BlowStride.lay`), and is brought out of them where the step left it (`KickLock.free`). */
  readonly free?: (pose: Float64Array, stand: boolean | 'airborne', stands: { x: number; y: number; z: number; yaw: number }) => void
  /** A blow of both hands: brings the place of the other hand (world, written over) onto the skin of what is struck. */
  readonly beside?: (goal: Float64Array) => void
  /** The point is on a body lying on the floor (`FistStoop.shortOf`): how far the player may step to it before that body is in the way, metres. */
  readonly floor?: number | undefined
  /** Where the player goes to strike it, over the floor (world), when the way is not straight to the point. */
  readonly stand?: readonly [number, number] | undefined
  /** The seconds the body stays up on its way there, its feet getting over the one lying: the punch lands as much later. */
  readonly least?: number | undefined
  /** The seconds the step in for a kick has: who it goes at gets up after them. */
  readonly stepIn?: number | undefined
  /** The point is on the head of a body on the floor, or on a body getting up, where it is by the contact: the step leaves some of the reach, and the arm is measured from where the fist is. */
  readonly moves?: boolean
}
/** What a strike is thrown at, picked at its start from its id and its hand (a kick: its leg): null throws it in the air. */
export type StrikeAimSource = (id: string, hand: 'L' | 'R') => StrikeAim | null
/** The aimed strike playing: its id, its hand, how much of the way to the aim the fist is taken (0 the clip, 1 on the aim: at the contact), and how far the knuckles stopped from where they were asked to go this frame (metres: past the arm's reach, or a joint's range). */
export type AimedStrike = { readonly id: string; readonly hand: 'L' | 'R'; readonly weight: number; readonly shortBy: number }

/** A body out of the way of who falls by it goes this fast at the most (metres a second), and is back in its place in about this long (seconds). */
const PUSHED_SPEED = 5
/** What the place struck moved in the frame of the contact is followed from this on, and up to this: past it the body did not move, it was put there (metres; the most seen: 3.1 cm in a frame of 1/60 s, 6.1 in one of 1/30). */
const FOLLOW_LEAST = 1e-3
const FOLLOW_MOST = 0.07
/** A fist farther than this from where it was aimed is on something in its way (the chest before a far shoulder), and stays there (metres). */
const FOLLOW_FROM = 0.03
/** CHOSEN: the palms that landed give way to the clearance again within this long (seconds): the body they pushed moves on its own from there. */
const SHOVE_LEAVES = 0.05
/** CHOSEN: the same of a shove down on a body on the floor: the palms' own way still has both arms on its skin and out of it, and the clearance threw them up to 29 cm off it in a frame. */
const PRESS_LEAVES = 0.07
/** CHOSEN: how much farther the head stays from the one shoved standing, metres: folding over the palms, that head comes this much nearer before its hips and those of who shoves go back. */
export const SHOVE_ROOM = 0.03
/** CHOSEN: the fastest the legs go between the crouch's and those of a punch that goes down from it, of the whole way a second: only one punch begun on the way up from another meets it. */
const CROUCH_LEGS = 8
/** CHOSEN: of a shove down on a body on the floor, over which share of the weight the arms leave the guard, the wide one of the first person and what holds them off each other, for the palms' own way (`palm-push.ts`): it keeps them out of who lies there and of its own legs. */
const PRESS_FROM_GUARD = [0.1, 0.3] as const
/** The share of the way to its contact a kick gathers its leg in, before it goes out to its target. */
const KICK_GATHERS = 0.45
/** The blow over, the legs give room to who comes down on them this fast at the most (metres a second): a step aside, not a snap. */
const ROOM_SPEED = 3
const PUSHED_BACK = 0.12
/** And a blow that is no kick takes it back no faster than this, metres a second: from 8 cm off, the hips went 1.1 cm in the first frame of a jab. */
const PUSHED_BACK_SPEED = 0.225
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
 * `BodyBlowPlace`: the stomach, the ribs of a side; `armL`, `armR`: the shoulder or the arm, thrown back with the other hand to it (`createArmHitLayer`); or a kick's `KickPlace`: the trunk, the ribs, a thigh, a foot) and whether it folds the body (the stomach, a kick to the trunk: the first-person view jolts down).
 */
export type AvatarHit = { readonly direction: readonly [number, number, number]; readonly strength: number; readonly place?: string; readonly fold?: boolean }

/** A body a kick or the shove is thrown at: its place (world) and how far in front of it the skin the palms land on is (metres). */
export type FacedBody = {
  readonly x: number
  readonly z: number
  readonly depth: number
  /** A kick the whole body goes with (`StrikeAim.lay`): how near and how far its place may be from the body's (`pure.strikeRoomStepOf`); nearer, the body steps back before the leg goes. */
  readonly room?: pure.StrikeRoom | null
  /** Where the kicker goes to throw it from, round a body on the floor (world, x and z), in place of the straight way to it. */
  readonly stand?: readonly [number, number] | undefined
}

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
  /**
   * Moves `eye`, the middle of the eyes in the body's space of a pose being laid (`AvatarHeld.apply`), to where `viewEye` will have it once the body is posed so: what the hands hold in the view of the body's own
   * eyes is laid on the eye of the same frame.
   */
  steadiedEye(eye: THREE_NS.Vector3): THREE_NS.Vector3
  setView(mode: 'first' | 'third', camera: THREE_NS.Object3D | null): void
  footfall(): 'left' | 'right' | null
  /** Draws its own arms in the first-person view (`RoomAvatar.ownArms`): the room hides the page's first-person arms while it is worn. */
  readonly ownArms: true
  /** The room's walk of a body lying face down (`RoomAvatar.prone`): what `setProne` gave. */
  prone(): ProneView | null
  /** The speeds the room walks the player at (`PLAYER_GAITS`, `RoomAvatar.gaits`): W walks, Shift runs, and what share of them it goes backwards and sideways. */
  gaits(): PlayerGaits
  /** What the body can still do with its wounds (`WoundCapabilities.capabilities`), read every frame: it limps, drags a leg, walks bent with a hand on the belly or staggers, and `gaits` is as slow as that. Null: unhurt. */
  setWounds(body: BodyCapabilities | null): void
  /** Shares of the healthy speeds with its wounds as they show now, for whoever walks it. */
  readonly woundSpeed: { readonly walk: number; readonly run: number }
  /** A leg that hurts: from now on it walks sparing it (`pure.createLimpLayer`), slower, faster off that leg than off the other; wounds that change its gait (`wounds`) take its place. Null: both carry it again. Eased in and out. */
  spareLeg(limp: pure.Limp | null): void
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
  /** Bent in the squat or its gaits, or on its way into or out of it. */
  readonly crouched: boolean
  /** Seconds left of that move. */
  readonly kneelLeft: number
  /**
   * After each `update`, by whoever moves the player: on one knee the body's place is its knee, half a metre behind where it stood, and `move` takes the player there (through his own collisions: what he
   * is not let through the body does not go through either) and back to his feet. Never called, the body turns on its knee away from its place, and steps back to it when it is up.
   */
  settlePlace(move: PlaceMove): void
  /** Crouching now would put the body on its knee: where that knee goes on the floor (world) and how far round it the feet reach. Null: it would not, or it is there already. */
  kneelsAt(): KneeRoom | null
  /** How fast the head and the trunk follow the view's pitch (1/s); `PITCH_FOLLOW`, unless something other than the player turned the view. */
  pitchFollow: number
  /** Puts the body down on the floor by `source` (a knockout), whatever the walk and the fighting layer do; null brings it back to them. */
  setDown(source: AvatarPostureSource | null): void
  /** Up from the floor before its rise was over, the body goes from the pose it has into the one of its feet over `seconds` (left alone it takes a gait's cross-fade: a trunk still bent snapped upright). */
  riseInto(seconds: number): void
  /** The body is down by `setDown` now. */
  readonly down: boolean
  /** The room's walk of a body lying face down (`RoomAvatar.prone`): the speed it crawls at and the eye's height over the feet; null on its feet. */
  setProne(prone: ProneView | null): void
  /** Lays the stumble of a shove over the gait (the legs, the arms and the trunk of `source`, by its weight); it ends itself when the source says it is `done`. Null takes it off. */
  setStumble(source: AvatarStumbleSource | null): void
  /** Puts the body in a standing clinch: the source lays the pose and says where it stands, its guard stays up, and it throws nothing. Null lets it go. */
  setClinch(source: AvatarClinchSource | null): void
  /** The body is stumbling by `setStumble` now. */
  readonly stumbling: boolean
  /** The body goes over a low wall now (`RoomAvatarState.vault`). */
  readonly isVaulting: boolean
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
  /** Lets `choose` change the strike asked for before it is thrown (a blow at the floor goes with the fist that gets there); its null: no blow; null throws what is asked. */
  chooseStrike(choose: ((id: string) => string | null) | null): void
  /** Calls `listener` with the id and the seconds to contact of every strike or kick thrown, whoever asked (null stops it). */
  onStrike(listener: ((id: string, toContact: number) => void) | null): void
  /** The fighting layer (its state, the strike playing, the contacts reached, the reach of each strike): read-only for whoever plays the strikes. */
  readonly fight: Fight
  /** Calls `listener` at the contact of every strike (null stops it). */
  onStrikeContact(listener: ((id: string) => void) | null): void
  /** The same once the body is drawn as it is at that contact, in the same frame. */
  onStrikeDrawn(listener: ((id: string) => void) | null): void
  /**
   * To be called on the frame of a contact, once the body struck is posed (it is after this one): the fist goes on with the place of its skin it was aimed at, by what that place moved in the frame. A body on its
   * way back or bringing its guard up left the fist up to a frame of its own motion short of it, or in it.
   */
  followStruck(): void
  /**
   * Aims every strike thrown from now on (null throws them in the air): at its start `source` names the point its knuckles go to, and from the set-up to the contact the arm of the strike is
   * taken from the clip's way to the way that lands the knuckles there (the arm's inverse kinematics, `pure.createArmIk`), the clip's timing and the fist's turn kept; past the arm's reach it
   * points there and stops short.
   */
  aimStrikes(source: StrikeAimSource | null): void
  /** The next blow thrown goes at this point, whatever the source has; it is asked for after `strike` and holds for that blow alone. */
  aimNext(point: StrikeAim): void
  /** Who lies at its feet as it is now, asked every frame, for the legs to keep out of (`createLyingLegs`), or null. */
  keepLegsOut(source: (() => pure.BodySkin | null) | null): void
  /** How deep its legs, as they were drawn last, are in `other`, metres: as it kicks, only the one it stands on (the other is where it strikes). */
  legsIn(other: pure.BodySkin): number
  /** The bodies its arms keep out of while it fights (`pure.createArmClearance`), or null: a blow from too near stops on their skin, its elbow bent. */
  keepArmsOut(around: ArmsAround | null): void
  /** The room the blow playing has, as a share of its clip's extension (`pure.strikeRoomOf`; 1 with nothing aimed at). */
  readonly strikeRoom: number
  /** Who a strike that is no punch (a kick, the shove) is thrown at, asked every frame until it lands: a body well to a side is turned to (`FistStoop.face`), and one too far for the palms of a shove is stepped to. */
  faceStrikes(source: ((id: string) => FacedBody | null) | null): void
  /** Who moves the body for the step of a blow (`mannequin-stride.ts`): with it a blow whose target is past the arm or the leg is stepped in for, up to `max` metres. Null: the body strikes on the spot. */
  strideStrikes(source: StrideSource | null): void
  /** The aimed strike playing, or null (a strike in the air, or none). */
  readonly aimed: AimedStrike | null
  /**
   * Raises the bare-handed guard while `on` (the fighting layer's `fight_guard` held: `Fight.guard`), lowers it with false (`RoomAvatar.guard`: the room's right button with nothing in the hands).
   * Answers true: this body has a guard.
   */
  guard(on: boolean): boolean
  /** A body out on its feet (`setLimp`): it throws no blow and raises no guard, and what it was throwing is dropped. */
  readonly limp: boolean
  setLimp(on: boolean): void
  /**
   * The level of the guard (owner, 2026-12-19: "guarda baixa"): held while the view looks lower than `LOW_LOOK` degrees it drops to the trunk (`lowGuardPoseOf`: the elbows on the flanks, the
   * forearms in front of the stomach), else it is the high guard; and how much of the low guard shows (0 to 1, eased over a block's move, `duelMoveOf`).
   */
  readonly guardLevel: pure.GuardLevel
  readonly lowGuard: number
  /** A blow landed on the body (`RoomAvatar.hitBy`): it flinches and puts a hand where it was hit, as the bodies standing about do (`FLINCH`, `createHurtHand`); a blow to the body folds it (`createBodyBlowLayer`). */
  hitBy(hit: AvatarHit): void
  /** Calls `listener` with every blow the body takes (`hitBy`); null stops it. */
  onHit(listener: ((hit: AvatarHit) => void) | null): void
  /** The hurt playing: seconds since the blow and how much of it shows (0 to 1), or null. */
  readonly hurt: { readonly t: number; readonly weight: number; readonly place: string } | null
  /** How this body goes over a low wall (`createAvatarVaults`), or null when it cannot. The first time for a wall takes half a second: ask ahead. */
  vault(wall: { readonly height: number; readonly depth: number }): AvatarVault | null
  /** The body as it was drawn last (its skeleton posed, in the frame of `root`): a body striking at it aims at its face or its guard from it. */
  readonly drawn: pure.PosedSkeleton
  /** Its pose as it was drawn last, in its own angles (down: its ground clip's), written over every frame. */
  readonly pose: Float64Array
  /** `drawn` with the guard held where the rules read it: the first person draws it wide of the view (`createViewGuard`). */
  readonly guardDrawn: pure.PosedSkeleton
  /** A blow the held guard stops reaches it in `contactIn` seconds: the arms drawn wide come back to meet it. */
  brace(contactIn: number): void
  /** How far the body is drawn off its place to be out of who it felled, in the frame of `root`: gone once the place itself is taken there. */
  readonly pushed: { readonly x: number; readonly z: number }
  /** Holds the body turned to this yaw (the room's `rotation.y`) whatever the view does, null gives it back to the view: an action keeps the body facing the other body while the player looks round. */
  holdYaw(yaw: number | null): void
  /** How far punch `id` stops from `target` (world) with the body going down for it, turned to it from `yaw`, and stepping in as far as it may, metres; Infinity when it does not go that low (`FistStoop.shortOf`; `floor`: at a body lying, stepping in by that much at most). `spare`: 0 when it gets there with this much of its reach left (metres), else Infinity. */
  stoopShortOf(id: string, target: ArrayLike<number>, yaw: number, floor?: number, spare?: number): number
  /** Punch `id` at its contact, the body down for `target` on the floor (its own frame, the body turned to it) without a step: its pose, or null when the fist does not get there with some of its reach left. */
  groundPoseOf(id: string, target: ArrayLike<number>): Float64Array | null
  /**
   * Kick `id` thrown now at `target` (world), the body turned to it as `faceStrikes` turns it and stepping in by `room` metres at most: how far its foot stops from it by its leg's own aiming (`short`) and what
   * it lacks before the step (`left`), metres; Infinity with its clip not there.
   */
  kickReachTo(id: string, target: ArrayLike<number>, room: number): { readonly short: number; readonly left: number }
  /** How far the foot (or the palms) of strike `id`, thrown as its clip, lands from the skin `depth` metres in front of (`at.x`, `at.z`), along the way there: what the step of the blow walks, metres (0: it gets there); Infinity with no such limb.
   * `swung`: a foot that comes round (the roundhouse, the sweep) crosses the way at its whole length from the body, wherever to a side its clip has it at the contact. */
  limbShortOf(id: string, at: { readonly x: number; readonly z: number }, depth: number, swung?: boolean): number
  /** How deep the body is down for a punch now, 0 to 1. */
  readonly stooped: number
  dispose(): void
}

/** A shove goes to a side with what it is aimed at farther across than this share of what it is ahead (30 degrees off the front). */
const SHOVE_ASIDE = 0.58
/** The arm keeps this much of its reach when the body steps in, metres: the elbow a trace of bend, and the body struck breathes. */
const REACH_SPARE = 0.015
/** A stooping punch lands when its plan leaves it this near, metres (the arm's own aiming does the rest), and the way tried next when the legs do not go there at all. */
const STOOP_NEAR = 0.01
const STOOP_TRY = 0.07
/** How high the feet go on the way to where a body lying is struck from: over its limbs on a short way, and over its trunk on a long one, so much for each metre of it, metres. CHOSEN. */
const OVER_LYING = { least: 0.1, most: 0.24, perMetre: 0.4 } as const
/** CHOSEN: what is left of the reach of a stooping punch at the head of a body on the floor or at one getting up, metres: the arm stops up to 4.5 cm short of what the plan of the still pose says. */
export const STOOP_SPARE = 0.07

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
/** How much more open than in the low guard the elbow of the free hand is under a trunk leaning into a low punch, degrees: the forearm hangs ahead of the body instead of coming up to the face with the lean, over a body lying there and not in it. */
const STOOP_ELBOW = 42
/** An uppercut at a body lying comes down on it, not up through it: its clip's scoop is held this far higher (metres) until this long before the contact (seconds). */
const SCOOP_OVER = 0.25
const SCOOP_DOWN = 0.05
/** Down for a straight of the rear hand, in the first person, the fist is drawn back under the eye and not past it: this share of the low guard, over these shares of the way to the contact (coming in, whole, whole, gone). */
const UNDER_EYE = 0.6
const UNDER_EYE_OVER = [0.02, 0.2, 0.7, 0.9] as const
const smoothstep = (x: number): number => x * x * (3 - 2 * x)
/** Seconds a body down that takes its pelvis over its place (`pin`) after a clip that carried it (a fall's travel) eases it there: at once, the pelvis jumped the travel in one frame (24 cm, a sweep). */
const PIN_EASE = 0.5
/** The hips of a body felled in a clinch go from where it held them to where the fall has them in this long, seconds. */
const CLINCH_FALL_EASE = 0.2
/** Seconds the body takes from what it was doing into the move over a wall. */
const VAULT_BLEND = 0.16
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
export type PlayerGaits = { readonly walk: number; readonly run: number; readonly crouchWalk: number; readonly backward: { readonly walk: number; readonly run: number }; readonly sideways: { readonly walk: number; readonly run: number } }
const HEALTHY_SPEED = { walk: 1, run: 1 } as const
const isHurting = ({ walk, run, trunk, stagger }: BodyCapabilities): boolean => walk.gait !== 'normal' || !run.isAllowed || trunk.bent > 0 || stagger > 0
/** A hurt body is running while it still goes this much faster than it would walk. */
const STILL_RUNS = 1.3
/** The trunk of a hurt body with a tool in its hands: this share of the bend, so that it still looks along it. */
const BENT_ARMED = 0.5
/** Seconds a limp takes to come and to go. */
const LIMP_EASE = 0.5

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
  /**
   * The pose before what is added to it afresh every frame (the bow of a look down, a flinch, what a tool in the hands does to the trunk): a cross-fade starts here. From the pose with them in it they went
   * in twice as the clip changed: looking down 36 degrees, the eye went 14 cm ahead and back in the frames of a step.
   */
  const bare = pure.createPose(skeleton)
  const rest = pure.createPose(skeleton)
  const target = pure.createPose(skeleton)
  const from = pure.createPose(skeleton)
  const action = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const hider = createHeadHider(HEAD_NODES.map((id) => mannequin.nodes.get(id)).filter((node): node is THREE_NS.Object3D => node !== undefined))
  // before the view of a body down, which hides it with the rest of the chest
  const neckLid = createNeckLid(options.THREE, mannequin.nodes.get('thoracic')!.getObjectByName('skin:thoracic') as THREE_NS.Mesh)
  const downView = createDownView(options.THREE, mannequin, skeleton)
  const lensRoom = createLensRoom(options.THREE)
  const lensEye = new options.THREE.Vector3()
  const view: { mode: AvatarViewMode; camera: THREE_NS.Object3D | null } = { mode: 'third', camera: null }
  const eyeL = mannequin.nodes.get('eyeL')!
  const eyeR = mannequin.nodes.get('eyeR')!
  const eyeAt = new options.THREE.Vector3()
  const settledEye = new options.THREE.Vector3()
  const nextEye = new options.THREE.Vector3()
  const eyeCorrection = new options.THREE.Vector3()
  const nextHead = new options.THREE.Vector3()
  let eyeReady = false
  let eyeRelease = 0
  const readEye = (out: THREE_NS.Vector3): THREE_NS.Vector3 => out.copy(eyeL.position).add(eyeR.position).multiplyScalar(0.5)
  /** The share of the way to the eye of the pose the settled one goes this frame. */
  let eyeShare = 1
  const paceViewEye = (dt: number, gait: boolean): void => {
    // Filter the pose in the body's frame. Root translation and mouse look never acquire a delay.
    eyeRelease = dt <= 0 || dt > 0.12 ? 0 : gait ? 0.2 : Math.max(0, eyeRelease - dt)
    // let go of little by little: what is left behind of a body on its way up does not come in one frame
    eyeShare = !eyeReady || eyeRelease === 0 ? 1 : -Math.expm1(-dt / (gait ? 0.14 : 0.045 * (eyeRelease / 0.2)))
  }
  /**
   * On one knee the eyes go round the knee a third of a metre from it: at the full speed of a turn from its first frame, the view jolted as it began and as it ended. The settled eye gathers that speed and
   * loses it over `VIEW_TURN_FOLLOW` (`eyeTurn`, radians a second); what the body turns (`by`, this frame) past it is left where it was in the world. A turn that goes on evenly leaves nothing behind.
   */
  let eyeTurn = 0
  const followTurn = (by: number, dt: number): number => {
    if (dt <= 0) return 0
    eyeTurn += (by / dt - eyeTurn) * -Math.expm1(-dt / VIEW_TURN_FOLLOW)
    if (Math.abs(eyeTurn) < VIEW_TURN_OVER) eyeTurn = 0
    return by - eyeTurn * dt
  }
  /**
   * How the view is held in a blow or a bump, if it is, where (`heldEye`), and `leftEye`, what the view drawn was off the one it changed to as the hold began or ended: it goes in `leftSeconds`. Both turned as the look is, not the body:
   * the view stays where the player has it while the body turns under it to what it strikes. `shownEye`: the view of the last frame, the body's frame, turned `shownOff` off the look.
   */
  const heldEye = new options.THREE.Vector3()
  /** How far the eyes go from the blow as it is standing to the body down for it as deep as it is planned (`FistStoop.lowest`), a unit of its depth, the body's frame; the view held goes down by it as the body does. */
  const sinks = new options.THREE.Vector3()
  const sunkEye = new options.THREE.Vector3()
  const neckAt = new options.THREE.Vector3()
  const aboveNeck = new options.THREE.Vector3()
  const neckJoint = skeleton.index.get('neck')!
  const leftEye = new options.THREE.Vector3()
  const shownEye = new options.THREE.Vector3()
  const viewOff = new options.THREE.Vector3()
  const lookWay = new options.THREE.Vector3()
  const up = new options.THREE.Vector3(0, 1, 0)
  let hold: (typeof VIEW_HOLD)[keyof typeof VIEW_HOLD] | null = null
  /** A view held is left behind the head (`notBehind`): in a front kick, whose head goes ahead and straight back, a view taken ahead with it came back with it, a swing. */
  let trails = false
  let holdShare = 0
  /** What is left this frame of how far a view held is behind the head (`notBehind`): by the time gone, not by the frames. */
  let behindLeft = 1
  /** The farthest the view goes on with the head this frame, metres: just after a change of blow, whose head can jump (9 cm in a frame of a front kick cut by a sweep). Past it the head is as fast as its blow is, and a view left behind it has the own chest under it. */
  let goesMost = 0
  let drawMost = 0
  /** How fast the head drew it in the last frame, metres a second. */
  let drawn = 0
  let leftFor = 0
  let leftSeconds = 0
  let shownOff = 0
  /** How far a body facing `yaw` is turned off the look, radians. */
  const offLookOf = (yaw: number): number => {
    const look = view.camera?.getWorldDirection(lookWay)
    return look ? yaw - Math.atan2(look.x, look.z) : 0
  }
  /** What the body has gone down for its blow from where the view is held (`heldEye`), turned as the look is. */
  const sunkFrom = (off: number): THREE_NS.Vector3 => sunkEye.copy(sinks).multiplyScalar(stoop?.depth ?? 0).applyAxisAngle(up, off)
  /** 0 to 1: how much the view looks down, onto the own chest. */
  const looksDownNow = (): number => smoothstep(Math.min(1, Math.max(0, (-lookWay.y - VIEW_CHEST.from) / (VIEW_CHEST.to - VIEW_CHEST.from))))
  /** Looking down, a view left behind the head (`fromHead`, the body's frame) has the own chest under it, across the screen: it goes on with the head, and held it stays there as the head comes back. */
  const notBehind = (fromHead: THREE_NS.Vector3, gone: number): THREE_NS.Vector3 => {
    if (!trails && fromHead.z < 0) fromHead.z = Math.min(fromHead.z * behindLeft, fromHead.z + Math.max(0, goesMost - gone))
    return fromHead
  }
  /**
   * From `eye` (the head's, the body's frame turned `off` from the look) to where the view is held, into `eyeCorrection`. The head past `free` draws it this frame (`holdShare`) and stops it short of `most`,
   * slower the nearer to it; it is then held there: a head that comes back a little does not move it.
   */
  const heldFrom = (eye: THREE_NS.Vector3, off: number, { free, most }: NonNullable<typeof hold>): THREE_NS.Vector3 => {
    let gone = 0
    const away = eyeCorrection.copy(heldEye).add(sunkFrom(off)).applyAxisAngle(up, -off).sub(eye).length()
    if (holdShare > 0 && away > free) {
      const left = away - (away - free) * holdShare
      // (stopped from half way there on: any nearer, the limit too would draw it at every sway of the head)
      const knee = (free + most) / 2
      const to = left <= knee ? left : knee + (most - knee) * Math.tanh((left - knee) / (most - knee))
      const kept = Math.max(to, away - drawMost)
      eyeCorrection.multiplyScalar(kept / away)
      gone = away - kept
    }
    const { clear } = VIEW_CHEST
    const looksDown = looksDownNow()
    // from the base of the neck to the eyes of the head, and to the view
    const neckToEye = aboveNeck.copy(eye).sub(neckAt.fromArray(posed.position, neckJoint * 3)).length()
    const near = aboveNeck.add(eyeCorrection).length()
    const lacks = Math.min(clear, neckToEye) - near
    if (lacks > 0 && near > 0) eyeCorrection.addScaledVector(aboveNeck, (looksDown * lacks) / near)
    // (after the room of the chest: a head behind its neck has that push going back)
    return notBehind(eyeCorrection, gone)
  }
  /** Moves `eye` (as `heldFrom`) to where the view has it this frame. */
  const toViewEye = (eye: THREE_NS.Vector3, off: number): THREE_NS.Vector3 => {
    if (hold) eye.add(heldFrom(eye, off, hold))
    else steadyEye(eye, nextEye.lerpVectors(settledEye, eye, eyeShare))
    return leftFor < leftSeconds ? eye.addScaledVector(eyeCorrection.copy(leftEye).applyAxisAngle(up, -off), 1 - smoothstep(leftFor / leftSeconds)) : eye
  }
  /** Holds the view as `asked` or lets it go (`cut`: something else moves the body, and the view goes with it), from where it was drawn last; after `paceViewEye`, before the body is posed. */
  const holdViewEye = (dt: number, asked: typeof hold, cut: boolean, trailing: boolean): void => {
    if (view.mode !== 'first' || !eyeReady) {
      hold = null
      leftSeconds = 0
      return
    }
    leftFor += dt
    behindLeft = (1 - looksDownNow()) ** (dt * 60)
    if (asked) [holdShare, drawMost] = [-Math.expm1(-dt / asked.lag), Math.min(VIEW_DRAWN, drawn + asked.gathers * dt) * dt]
    // (a front kick straight into a sweep: the same hold, but no more left behind the head)
    const isSame = asked === hold && trailing === trails
    trails = trailing
    goesMost = isSame && leftFor >= VIEW_EYE_CUT ? Infinity : VIEW_DRAWN * dt
    if (isSame && !(cut && leftSeconds > VIEW_EYE_CUT && leftFor < leftSeconds)) return
    hold = asked
    if (asked) heldEye.copy(shownEye).applyAxisAngle(up, shownOff).sub(sunkFrom(shownOff))
    leftSeconds = 0
    leftEye.copy(shownEye).sub(toViewEye(nextHead.copy(eyeAt), shownOff)).applyAxisAngle(up, shownOff)
    // (a slow frame counts as one of 1/60 here: from `VIEW_EYE_CUT` on, its whole `dt` had the view cut to the head in it)
    leftFor = Math.min(dt, 1 / 60)
    leftSeconds = cut ? VIEW_EYE_CUT : VIEW_EYE_BACK
  }
  const eyePosed = pure.createPosedSkeleton(skeleton)
  const nowEye = new options.THREE.Vector3()
  /** How far the view is from the eyes of the head (the body's frame), for what is placed before the eyes ahead of the pose. Held: the view held against the eyes of `pose`, this frame's. Else the lag of the last frame: the filter's is not known before the body is posed. */
  const viewOffOf = (pose: Float64Array, stand: boolean | 'airborne'): THREE_NS.Vector3 => {
    if (!eyeReady) return viewOff.set(0, 0, 0)
    if (!hold) return viewOff.subVectors(shownEye, eyeAt)
    pure.poseSkeleton(skeleton, pose, eyePosed, stand)
    nowEye.fromArray(eyePosed.position, eyeJoints[0]! * 3).add(viewOff.fromArray(eyePosed.position, eyeJoints[1]! * 3)).multiplyScalar(0.5)
    return toViewEye(viewOff.copy(nowEye), offLookOf(mannequin.root.rotation.y)).sub(nowEye)
  }
  const settleViewEye = (dt: number): void => {
    shownOff = offLookOf(mannequin.root.rotation.y)
    toViewEye(shownEye.copy(readEye(eyeAt)), shownOff)
    settledEye.lerp(eyeAt, eyeShare)
    if (hold && dt > 0) {
      nextHead.copy(heldEye)
      heldEye.copy(heldFrom(eyeAt, shownOff, hold)).add(eyeAt).applyAxisAngle(up, shownOff).sub(sunkFrom(shownOff))
      drawn = nextHead.distanceTo(heldEye) / dt
    } else drawn = 0
    // it is there: read again before the next frame, it goes no farther
    eyeShare = holdShare = 0
    behindLeft = 1
    eyeReady = true
  }
  /** The view's eye now, before the lens goes back from a fist (`lensRoom`), in the world. */
  const seenEye = (out: THREE_NS.Vector3): THREE_NS.Vector3 => mannequin.root.localToWorld(eyeReady ? toViewEye(readEye(out), shownOff) : readEye(out))
  /** Moves `eye` (the head's) to where the view has it, `settled` the smoothed one: never `VIEW_EYE_OFF` away, and slower the nearer to it (a hard stop there jolted the view at every step of the run). */
  const steadyEye = (eye: THREE_NS.Vector3, settled: THREE_NS.Vector3): THREE_NS.Vector3 => {
    const away = eyeCorrection.subVectors(settled, eye).length()
    return away > 1e-9 ? eye.addScaledVector(eyeCorrection, (VIEW_EYE_OFF * Math.tanh(away / VIEW_EYE_OFF)) / away) : eye
  }
  /** Where the body faced in the last frame, radians. */
  let faced = 0
  const ankles = [skeleton.index.get('ankleL')!, skeleton.index.get('ankleR')!]
  let choice: LocomotionChoice = { id: 'idle', rate: 1 }
  const layLimp = pure.createLimpLayer(skeleton)
  let sparing: pure.Limp | null = null
  let limpWeight = 0
  let isLimping = false
  const eased: { side: 'L' | 'R'; share: number } = { side: 'L', share: 0 }
  const limped: { -readonly [K in keyof PlayerGaits]: PlayerGaits[K] } = { ...PLAYER_GAITS }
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
  let limp = false
  const pelvis = skeleton.index.get('pelvis')!
  let stumbleSource: AvatarStumbleSource | null = null
  let clinchSource: AvatarClinchSource | null = null
  /** The guard as the room last asked for it (a clinch holds it up meanwhile). */
  let guardAsked = false
  let held: AvatarHeld | null = null
  /** The body as the tool last had its arms and trunk, and how far they have gone from there to the action's (`AvatarActionSource.takesArms`). */
  const toolArms = new Float64Array(skeleton.poseSize)
  let freed = 0
  /** How far the move over a wall has the body turned out of its tool's bladed stance, square to the wall, 0..1: it goes back to the stance with the arms (`freed`). */
  let squared = 0
  const vaults = createAvatarVaults(skeleton)
  let isVaulting = false
  let vaultedFor = 0
  let isDown = false
  /** The seconds left of its rise going into the pose of its feet (`riseInto`): no gait begins meanwhile (the place still catches up with the hips, and a clip begun over the flinch bent the trunk twice in a frame). */
  let intoFeet = 0
  /** Where the pelvis was (the body's frame) in the last frame down that did not pin it, and the offset a pinned clip eases out from it (seconds into `PIN_EASE`). */
  // kept, not made each frame (§15): `has` says whether it holds a place
  const unpinned = { has: false, x: 0, z: 0 }
  const pinEase = { has: false, x: 0, z: 0, t: 0 }
  /** The pelvis (the body's frame) as a clinch had it, `t` seconds after it fell out of it; null: it was in none. */
  let clinchHips: { x: number; z: number; t: number } | null = null
  let contactListener: ((id: string) => void) | null = null
  let drawnListener: ((id: string) => void) | null = null
  let landedNow: string | null = null
  let strikeChoice: ((id: string) => string | null) | null = null
  let strikeListener: ((id: string, toContact: number) => void) | null = null
  const leadOf = (): pure.Side => options.lead?.() ?? 'L'
  const fight = createFight({ skeleton, animationOf: options.animationOf, lead: leadOf, ...(options.onLeadChange ? { onLeadChange: options.onLeadChange } : {}), onContact: (id) => {
    landedNow = id
    contactListener?.(id)
  } })
  let hitListener: ((hit: AvatarHit) => void) | null = null
  let heldYaw: number | null = null
  /** The blow taken last, while it shows: seconds since it, where it landed. */
  /** `share`: how much of the reaction a light blow gets (`FULL_BLOW`). */
  let hurt: { t: number; readonly share: number; readonly place: ReturnType<typeof hurtPlaceOf>; readonly target: string; readonly body: pure.BodyBlowPlace | null; readonly kick: pure.KickPlace | null; readonly arm?: { readonly side: 'L' | 'R'; readonly back: number; readonly grip: number } } | null = null
  /** What the blow playing adds to the pose as it was drawn last, and what the one before added when the next one landed: the new one comes out of it over `HURT_CARRY`, else the hand fell 69 cm in a frame. */
  const hurtAdded = pure.createPose(skeleton)
  const hurtBefore = pure.createPose(skeleton)
  const hurtBare = pure.createPose(skeleton)
  let carried = HURT_CARRY
  const hurtArms = (['L', 'R'] as const).flatMap((side) => ARM_SLOTS(side).map((slot) => pure.poseSlot(skeleton, ...(slot.split('.') as [string, string]))))
  let gripped = 0
  const hurtHand = createHurtHand(skeleton)
  /** The wounds it walks with (`setWounds`); made with the first one: an unhurt body never has it. */
  let woundGait: pure.WoundGait | null = null
  let wounds: BodyCapabilities | null = null
  /** The hand on the belly while it walks bent. */
  let bellyHand: ReturnType<typeof createHurtHand> | null = null
  const bellyPlaces = { L: pure.bellyPlaceOf(skeleton, 'L'), R: pure.bellyPlaceOf(skeleton, 'R') }
  const woundedGaits = { ...PLAYER_GAITS, walk: 0, run: 0, crouchWalk: 0 } as { -readonly [K in keyof PlayerGaits]: PlayerGaits[K] }
  const woundedNow = (): PlayerGaits => {
    if (!woundGait?.isActive) return PLAYER_GAITS
    const { walk, run } = woundGait.speed
    woundedGaits.walk = PLAYER_GAITS.walk * walk
    woundedGaits.crouchWalk = PLAYER_GAITS.crouchWalk * walk
    // (going from a run to none, it slows down to its walk)
    woundedGaits.run = Math.max(woundedGaits.walk, PLAYER_GAITS.run * run)
    return woundedGaits
  }
  /** The gaits its wounds leave, or the leg it spares: the slower of the two, for it limps once. */
  const gaitsNow = (): PlayerGaits => {
    const able = woundedNow()
    if (!sparing || limpWeight === 0) return able
    eased.side = sparing.side
    eased.share = sparing.share * limpWeight
    const phase = isGait(playing.id) && playing.compiled ? playing.time / playing.compiled.sequence.duration : null
    limped.walk = Math.min(able.walk, PLAYER_GAITS.walk * pure.limpSpeedOf(eased, 'walk', phase))
    limped.run = Math.min(able.run, PLAYER_GAITS.run * pure.limpSpeedOf(eased, 'run', phase))
    limped.crouchWalk = Math.min(able.crouchWalk, PLAYER_GAITS.crouchWalk * pure.limpSpeedOf(eased, 'walk', phase))
    limped.backward = able.backward
    limped.sideways = able.sideways
    return limped
  }
  const bodyBlow = pure.createBodyBlowLayer(skeleton)
  const armHit = pure.createArmHitLayer(skeleton)
  const holdingHand = createHurtHand(skeleton, false)
  /** The arm that holds a wounded shoulder is solved there whole and blended in by its angles: solved part of the way, its elbow changed sides from one frame to the next (27 cm). */
  const holding = pure.createPose(skeleton)
  const holdingSlots = { L: ARM_SLOTS('L').map((slot) => pure.poseSlot(skeleton, ...(slot.split('.') as [string, string]))), R: ARM_SLOTS('R').map((slot) => pure.poseSlot(skeleton, ...(slot.split('.') as [string, string]))) }
  const kickBlow = pure.createKickReactionLayer(skeleton)
  /** The low guard: its pose (solved once, from the first pose of the guard clip), the level the view asks for and how much of it shows. */
  let lowPose: Float64Array | null = null
  let lowLead: pure.Side = 'L'
  let guardLevel: pure.GuardLevel = 'high'
  let lowGuard = 0
  const legs = legSlotsOf(skeleton)
  const struckFist = createStruckFist(skeleton, legs)
  /** The pose of the gait alone this frame, and how much of its legs a punch that goes down from the crouch leaves or has given back (1 all of them); null with no such punch, its legs given back. */
  const gaitPose = new Float64Array(skeleton.poseSize)
  let crouchLegs: number | null = null
  /** Crouched, the legs go from the crouch's to the punch's as the body goes down, and back as it comes up: it never stands between the two. */
  const layCrouchLegs = (dt: number): void => {
    if (crouchLegs === null) return
    const wanted = stoop?.active ? 1 - smoothstep(Math.min(1, stoop.depth / stoop.deepest)) : 1
    crouchLegs += Math.max(-CROUCH_LEGS * dt, Math.min(CROUCH_LEGS * dt, wanted - crouchLegs))
    for (let k = 0; k < pose.length; k++) if (legs[k]) pose[k] = pose[k]! + (gaitPose[k]! - pose[k]!) * crouchLegs
    if (!stoop?.active && crouchLegs >= 1 && fight.weight * fight.mask[0]! < 1e-3) crouchLegs = null
  }
  /** The blow (`Fight.started`) thrown on the legs of a gait: its fist is read off them to its end. */
  let onLegsFor = -1
  /** The blow (`Fight.started`) thrown from a crouch, or coming up from one. */
  let lowFor = -1
  /** Where the fist that lands this frame was aimed (world), how the body stands and what its soft parts were drawn with: what `followStruck` draws again. */
  const landedAt = { has: false, stand: true as boolean | 'airborne', x: 0, y: 0, z: 0, bounce: 0, sway: 0 }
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
  let nextAim: StrikeAim | null = null
  let faceSource: ((id: string) => FacedBody | null) | null = null
  let strideSource: StrideSource | null = null
  const stride = createBlowStride(skeleton, () => strideSource)
  const footing = pure.createFooting(skeleton)
  const footingFrame = { x: 0, z: 0, yaw: 0 }
  /** On the knee the player's place is the knee: only for a player somebody moves (`settlePlace`). */
  const kneePlace = createKneePlace()
  let isPlaceTaken = false
  const kneeRooms = new Map<string, KneeRoom>()
  const footingView = { mode: 'other' as pure.FootingMode, crouched: false, toward: 0, slant: 0, knee: 'R' as pure.Side, place: null as { readonly x: number; readonly z: number } | null, hasRoom: undefined as MannequinAvatarState['hasRoom'] }
  /** Where the blow playing goes for its step, read every frame: what it lacks (metres), the unit way there (world), and for a stooping punch the distance over the floor it lands from. */
  const lack = { left: 0, way: [0, 1] as [number, number], from: 0 }
  /** The body's yaw as it was drawn last: the feet stand where that frame put them. */
  let drawnYaw = 0
  /** The aim of the strike playing (picked at its start), the strike it was picked for (`fight.started`), and the last weight and shortfall. */
  let aim: { readonly id: string; readonly hand: 'L' | 'R'; readonly knuckle: Float64Array; readonly point: StrikeAim; readonly kick: pure.KickKind | null } | null = null
  let aimedFor = 0
  /** The aimed strike as `aimed` reads it: one object, filled every frame (null while none is aimed). */
  const aimState: { id: string; hand: 'L' | 'R'; weight: number; shortBy: number } = { id: '', hand: 'L', weight: 0, shortBy: 0 }
  let aimed: typeof aimState | null = null
  const arms = pure.createFightArms(skeleton)
  const clearance = pure.createArmClearance(skeleton)
  /** The bodies the arms keep out of while it fights (`keepArmsOut`), and where this body stands for it: one object, filled every frame. */
  let around: ArmsAround | null = null
  const standing = { x: 0, y: 0, z: 0, yaw: 0 }
  /** The shove's arms as they were laid on the body it goes to, and by how much (0 to 1): its palms belong on the skin, so the clearance gives way to them as they arrive. */
  const shovePose = pure.createPose(skeleton)
  let shoveWeight = 0
  /** Its hips stay behind its head as it leans in with a shove, by what the head lacks to the one shoved (`pure.HEAD_ROOM`). */
  const headRoom = pure.createHeadRoom(skeleton)
  /** The body the shove is thrown at, of those its arms keep out of: the nearest to where the palms go; null with none, or no shove. */
  const shovedNow = (): pure.ClearanceBody | null =>
    around && fight.state === 'strike' && aim && fight.fistOf(aim.id)?.other && aim.point(aimPoint) ? nearestOf(around.bodies, around.count(), aimPoint) : null
  /** The shove goes down to a body lying: its head's room is measured with the body down for it (`aimLimb`). */
  const shovesLying = (): boolean => stoop?.active === true && aim?.point.floor !== undefined && aim.point.lay !== undefined
  /** The palms' own pose over the arms, by its weight. */
  const layShove = (): void => {
    if (shoveWeight > 0) for (let k = 0; k < pose.length; k++) pose[k] = pose[k]! + (shovePose[k]! - pose[k]!) * shoveWeight
  }
  const layHeadRoom = (dt: number): void => {
    const { position, rotation } = mannequin.root
    const shoved = shovedNow()
    headRoom.lay(pose, { x: position.x, z: position.z, yaw: rotation.y }, shoved, shoved !== null, dt, shoved && !shovesLying() ? SHOVE_ROOM : 0)
  }
  /** The legs that aim the kicks (`pure.createKickLeg`), by leg and kind: made at the first kick of each. */
  const kickLegs = new Map<string, pure.KickLeg>()
  const kickLegOf = (leg: 'L' | 'R', kind: pure.KickKind): pure.KickLeg => {
    let made = kickLegs.get(`${leg}${kind}`)
    if (!made) kickLegs.set(`${leg}${kind}`, (made = pure.createKickLeg(skeleton, leg, kind)))
    return made
  }
  /** The body going down for a punch at the hips or a leg: made at the first one. */
  let stoop: FistStoop | null = null
  let lyingSource: (() => pure.BodySkin | null) | null = null
  let lyingLegs: LyingLegs | null = null
  const lyingLegsOf = (): LyingLegs => (lyingLegs ??= createLyingLegs(skeleton))
  /** The legs are laid out of who lies at the feet: the body is not where the plan of the stoop had it. */
  let legsMoved = false
  /** The body down for a punch, where it will stand as it lands. */
  const downPose = pure.createPose(skeleton)
  /** That blow goes for a body on the floor. */
  let isOverFloor = false
  const sunkPosed = pure.createPosedSkeleton(skeleton)
  const eyeJoints = [skeleton.index.get('eyeL')!, skeleton.index.get('eyeR')!]
  const stoopOf = (): FistStoop => (stoop ??= createFistStoop(skeleton))
  /** The arm of the guard's rear hand, held low while the body is down (`layStoopGuard`): its places in the pose, by side, and how much of the low guard shows. */
  const armSlotsOf = (side: pure.Side): readonly number[] => ['clavicle', 'shoulder', 'elbow', 'forearm', 'wrist'].flatMap((base) => {
    const j = skeleton.index.get(`${base}${side}`)!
    return Array.from({ length: skeleton.slotCount[j]! }, (_, k) => skeleton.slot[j]! + k)
  })
  const guardArms = { L: armSlotsOf('L'), R: armSlotsOf('R') } as const
  const elbowBends = { L: pure.poseSlot(skeleton, 'elbowL', 'flexion'), R: pure.poseSlot(skeleton, 'elbowR', 'flexion') } as const
  let stoopGuard = 0
  /** The first person's arms held wide of its view, and the punch playing as it reads it (one object, filled every frame). */
  const viewGuard = createViewGuard(options.THREE, skeleton)
  const viewBlow: { hand: 'L' | 'R' | 'both'; contactIn: number } = { hand: 'L', contactIn: 0 }
  const viewBlowOf = (): ViewGuardBlow | null => {
    const timeline = fight.timeline
    const fist = timeline ? fight.fistOf(fight.strike ?? '') : null
    if (!timeline || !fist) return null
    viewBlow.hand = fist.other ? 'both' : fist.hand
    viewBlow.contactIn = timeline.times.contact - timeline.times.start - timeline.time
    return viewBlow
  }
  /** How much of the fist drawn back under the eye shows: the first person's view, followed. */
  let underSeen = 0
  const aimPoint = new Float64Array(3)
  const aimLocal = new Float64Array(3)
  /** The other hand of the blow playing, from this body's frame onto the skin of who it is thrown at and back. */
  const besideOnSkin = (goal: Float64Array): void => {
    const { position, rotation } = mannequin.root
    const frame = { x: position.x, y: position.y, z: position.z, yaw: rotation.y }
    toWorld(frame, goal, goal)
    aim?.point.beside?.(goal)
    toFrame(frame, goal, goal)
  }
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
  let isAloft = false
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
      // the place of the clip: what the body stands aside of its own is added to every clip alike
      carry.x = posed.position[pelvis * 3]! - footing.shiftX
      carry.y = posed.position[pelvis * 3 + 1]!
      carry.z = posed.position[pelvis * 3 + 2]! - footing.shiftZ
    } else if (kneelAtOf(playing.id) !== null && next.id === PRONE_CLIP) {
      // felled on its knee: it falls from where it was drawn, bladed to the gun it lets go of and off its place
      const turn = footingFrame.yaw - mannequin.root.rotation.y, c = Math.cos(turn), s = Math.sin(turn)
      const x = posed.position[pelvis * 3]!, z = posed.position[pelvis * 3 + 2]!
      carry.isTaken = true
      carry.x = x * c + z * s
      carry.y = posed.position[pelvis * 3 + 1]!
      carry.z = z * c - x * s
    }
    offKnee = kneelAtOf(playing.id) !== null || (offKnee && fade < 1)
    from.set(bare)
    fade = 0
    fadeSeconds = CROSS_FADE
    const before = playing.compiled
    if (before && next.compiled && isGait(playing.id) && isGait(next.id)) next.time = (playing.time / before.sequence.duration) * next.compiled.sequence.duration
    fromRest = !isGait(playing.id) && isGait(next.id)
    playing = next
  }
  /** The crouch with a gun: whether it took the frame's choice (false leaves it to the squat: no gun, or its keys not solved yet). */
  const chooseKneel = (speedNow: number, isTight: boolean): boolean => {
    const at = kneelAtOf(playing.id)
    const isDownStill = choice.id === 'crouch_idle' || (choice.id === 'idle' && kneel?.standing)
    const wanted = isDownStill || kneel?.on === 'belly' ? kneel : null
    if (!at && (!wanted || (isTight && (wanted.on === 'knee' || wanted.on === 'heel')))) return false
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
    if (chooseKneel(state.speed, state.tight === true)) return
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
  /** What is drawn of the pose: `posed`, or in the first person with the arms that come to the eye drawn wide (`viewGuard.keepOff`); the rules read `posed`. */
  const seenPosed = (dt: number): pure.PosedSkeleton => {
    if (view.mode !== 'first' || !view.camera) {
      viewGuard.release()
      return posed
    }
    return viewGuard.keepOff(pose, posed, view.camera, mannequin.root.rotation.y, dt, isDown || hurt !== null) ?? posed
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
  const aimToLocal = (yaw: number): void => {
    // the aim in the body's frame as it stands: the root's place and turn taken off
    const { x, y, z } = mannequin.root.position
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const dx = aimPoint[0]! - x
    const dz = aimPoint[2]! - z
    aimLocal[0] = dx * c - dz * s
    aimLocal[1] = aimPoint[1]! - y
    aimLocal[2] = dx * s + dz * c
  }
  /** The way over the floor from (x, z) to (tx, tz), into `lack.way`; its length. */
  const wayTo = (x: number, z: number, tx: number, tz: number): number => {
    const dx = tx - x, dz = tz - z
    const flat = Math.hypot(dx, dz)
    if (flat > 1e-6) {
      lack.way[0] = dx / flat
      lack.way[1] = dz / flat
    }
    return flat
  }
  /** What the blow playing still lacks to land once the body has turned to it, into `lack`: a punch from its shoulder, a kick from its foot, the shove from its palms, a stooping punch from where it was planned to land. */
  const readLack = (opens = stride.hold > 0): void => {
    lack.left = 0
    const id = fight.strike
    if (!strideSource || id === null || fight.state !== 'strike') return
    const { x, y, z } = mannequin.root.position
    const yaw = mannequin.root.rotation.y + (stoop?.turnLeft ?? 0)
    const c = Math.cos(yaw), s = Math.sin(yaw)
    // a blow of the whole body (`StrikeAim.lay`) has no one point: it steps to the body it goes at
    if (aim?.id === id && (!aim.point.lay || aim.point.stoops)) {
      if (!aim.point(aimPoint)) return
      if (aim.point.stand) lack.left = wayTo(x, z, aim.point.stand[0], aim.point.stand[1])
      else if (aim.point.stoops === true) lack.left = Math.max(0, wayTo(x, z, aimPoint[0]!, aimPoint[2]!) - lack.from)
      else if (aim.kick) {
        // the foot as the clip lands it, taken along the way to the target: what it lacks across, the leg's own aiming does
        const k = aim.knuckle
        wayTo(x, z, aimPoint[0]!, aimPoint[2]!)
        lack.left = Math.max(0, (aimPoint[0]! - x - k[0]! * c - k[2]! * s) * lack.way[0] + (aimPoint[2]! - z + k[0]! * s - k[2]! * c) * lack.way[1])
      } else {
        const fist = fight.fistOf(id)
        if (!fist) return
        const at = fist.shoulder
        const crouched = choice.id.startsWith('crouch') ? posed.position[skeleton.index.get(`shoulder${fist.hand}`)! * 3 + 1]! : at[1]!
        FROM[0] = x + at[0]! * c + at[2]! * s
        FROM[1] = y + crouched - stride.down
        FROM[2] = z - at[0]! * s + at[2]! * c
        wayTo(FROM[0]!, FROM[2]!, aimPoint[0]!, aimPoint[2]!)
        lack.left = pure.strikeStepOf(FROM, fist.arm - REACH_SPARE, aimPoint)
      }
      return
    }
    const at = faceSource?.(id)
    if (at?.stand) {
      lack.left = wayTo(x, z, at.stand[0], at.stand[1])
      return
    }
    // the palms, or a foot with no place of its own to go to: to the skin in front of the body's place
    if (at?.room) {
      const go = pure.strikeRoomStepOf(wayTo(x, z, at.x, at.z), at.room)
      if (go > 0) lack.left = go
      else if (go <= -KICK_STEP_FROM && opens) {
        // back, only while the clip waits: the standing foot is down before the leg goes
        lack.left = -go
        lack.way[0] = -lack.way[0]
        lack.way[1] = -lack.way[1]
      }
      return
    }
    const left = at ? limbShortOf(id, at, at.depth, false, stoop?.turnLeft ?? 0) : Infinity
    if (left < Infinity) lack.left = left
  }
  /** The palms, or a foot with no place of its own to go to: to the skin in front of the body's place, the way there in `lack.way` (`MannequinAvatar.limbShortOf`); `turnLeft`: with the body turned by that much more, radians. */
  const limbShortOf = (id: string, at: { readonly x: number; readonly z: number }, depth: number, swung = false, turnLeft = 0): number => {
    const limb = fight.fistOf(id)?.knuckle ?? fight.footOf(id)?.point
    if (!limb) return Infinity
    const { x, z } = mannequin.root.position
    const yaw = mannequin.root.rotation.y + turnLeft
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const far = wayTo(x, z, at.x, at.z) - depth
    return Math.max(0, far - (swung ? Math.hypot(limb[0]!, limb[2]!) : (limb[0]! * c + limb[2]! * s) * lack.way[0] + (limb[2]! * c - limb[0]! * s) * lack.way[1]))
  }
  const FROM = new Float64Array(3)
  const STOOPED = new Float64Array(3)
  const ROUND_KNUCKLE = new Float64Array(3)
  /** The stooped fist measured from where it is (the same object every frame). */
  /** Seconds before the contact the body makes up for an arm that would stop short. CHOSEN. */
  const GIVES_IN = 0.12
  /** Nearer than this share of its arm it is not the reach that is short. CHOSEN. */
  const GIVES_FROM = 0.9
  /** From the shoulder of that fist to where it goes. */
  const SHORT_WAY = new Float64Array(3)
  const ROUND_FIST: { hand: 'L' | 'R'; guard: ArrayLike<number>; knuckle: ArrayLike<number>; shoulder: ArrayLike<number>; settled: number } = { hand: 'L', guard: ROUND_KNUCKLE, knuckle: ROUND_KNUCKLE, shoulder: ROUND_KNUCKLE, settled: 0 }
  /**
   * How far the body steps in for a stooping punch at `target` (the body's frame): the shortest way from which it gets there, up to `max`, the target then as it is from there in `STOOPED`; null when it
   * does not from anywhere on that way. `spare`: with this much of its reach left (metres).
   */
  const stoopStepOf = (fist: NonNullable<ReturnType<Fight['fistOf']>>, contactPose: Float64Array, target: ArrayLike<number>, most: number, floor?: number, spare = 0): number | null => {
    const max = Math.min(most, floor ?? most)
    const flat = Math.hypot(target[0]!, target[2]!) || 1
    for (let go = 0; ; ) {
      STOOPED[0] = target[0]! * (1 - (go - spare) / flat)
      STOOPED[1] = target[1]!
      STOOPED[2] = target[2]! * (1 - (go - spare) / flat)
      if (go >= max && floor !== undefined && stoopOf().lacks(fist, contactPose, STOOPED, STOOP_NEAR)) return null
      const short = stoopOf().shortOf(fist, contactPose, STOOPED, floor !== undefined)
      if (short <= STOOP_NEAR) return go
      if (go >= max) return null
      go = Math.min(max, go + (short < Infinity ? short : STOOP_TRY))
    }
  }
  /** A blow of the hands was thrown off the floor: its step in begins as the feet are down. */
  let stepWaits = false
  /** The step in for a stooping punch as it is thrown: with some of the reach left (`spares`) when there is the way for it. */
  const blowStepOf = (fist: NonNullable<ReturnType<Fight['fistOf']>>, contactPose: Float64Array, target: ArrayLike<number>, max: number, floor: number | undefined, spares: boolean): number =>
    (spares ? stoopStepOf(fist, contactPose, target, max, floor, STOOP_SPARE) : null) ?? stoopStepOf(fist, contactPose, target, max, floor) ?? 0
  /** The leg of the kick playing is not on its way out yet: turned into another kick now, the body still steps for it. */
  const kickGathers = (): boolean => {
    const timeline = fight.timeline
    return stride.hold > 0 || (timeline !== null && timeline.time < KICK_GATHERS * (timeline.times.contact - timeline.times.start))
  }
  /** The blow playing goes down at a body on the floor: thrown out of a run, the feet are put down for it, whatever flight the run's clip was in. */
  const isLowBlow = (): boolean => !air && aim !== null && fight.state === 'strike' && fight.started === aimedFor && fight.strike === aim.id && aim.point.floor !== undefined
  const aimArm = (laid: boolean | 'airborne', dt: number): void => {
    let stand = laid
    shoveWeight = 0
    // a new strike, or the kick playing turned into another (`Fight.morph`): picked again
    if (fight.started !== aimedFor || (aim !== null && fight.strike !== aim.id && fight.state === 'strike')) {
      // a kick turned into another goes on: its leg on the way out, no step is taken for it; gathered still, it has the step of its own
      const morphed = fight.started === aimedFor
      const turned = morphed && !kickGathers()
      aimedFor = fight.started
      const id = fight.strike
      const fist = id === null ? null : fight.fistOf(id)
      // a kick is aimed with its leg: its striking point at the contact is what moves to the aim
      const foot = id === null || fist ? null : fight.footOf(id)
      const limb = fist ?? (foot ? { hand: foot.leg, knuckle: foot.point } : null)
      // (the source is asked all the same: it learns from it which blow began)
      const sourced = id !== null && limb && aimSource ? aimSource(id, limb.hand) : null
      const point = (id !== null && limb ? nextAim : null) ?? sourced
      nextAim = null
      aim = id !== null && limb && point ? { id, hand: limb.hand, knuckle: limb.knuckle, point, kick: foot?.kind ?? null } : null
      if (stand === 'airborne' && isLowBlow()) stand = true
      arms.begin(fist)
      let nearKick = false
      // (a punch thrown standing, a kick or the shove: whatever the punch before went for)
      isOverFloor = false
      const contactPose = id !== null && fist && point?.stoops ? fight.contactPoseOf(id) : null
      const began = fight.timeline
      if (fist && began && point?.stoops !== undefined && point(aimPoint)) {
        // as it is from where the player goes to strike it
        if (point.stand) {
          aimPoint[0] = aimPoint[0]! - (point.stand[0] - mannequin.root.position.x)
          aimPoint[2] = aimPoint[2]! - (point.stand[1] - mannequin.root.position.z)
        }
        aimToLocal(mannequin.root.rotation.y - stoopOf().turned)
        const contactIn = began.times.contact - began.times.start - began.time
        const yaw = mannequin.root.rotation.y - stoopOf().turned
        if (contactPose) {
          const { max } = strideSource ?? { max: 0 }
          // (at the head of a body on the floor or at one getting up, with some of the reach left when there is the way for it)
          const go = strideSource && !point.stand ? blowStepOf(fist, contactPose, aimLocal, max, point.floor, point.moves === true) : 0
          const flat = Math.hypot(aimLocal[0]!, aimLocal[2]!)
          lack.from = flat - go
          if (go > 0) for (const k of [0, 2]) aimLocal[k] = aimLocal[k]! * (1 - go / flat)
        }
        const lying = contactPose && point.floor !== undefined ? (lyingSource?.() ?? null) : null
        if (contactPose && lying && !point.least) {
          // the feet go to where they are out of who lies there as the fist lands
          const { x, y, z } = mannequin.root.position
          const far = Math.hypot(aimPoint[0]! - x, aimPoint[2]! - z) || 1
          const go = Math.max(0, far - lack.from)
          const at = point.stand ?? ([x + ((aimPoint[0]! - x) * go) / far, z + ((aimPoint[2]! - z) * go) / far] as const)
          const turned = stoopOf().downAt(fist, contactPose, aimLocal, downPose)
          lyingLegsOf().plan(downPose, { x: at[0], y, z: at[1], yaw: yaw + turned })
        } else lyingLegs?.plan(null)
        if (contactPose) {
          stoopOf().begin(fist, contactPose, aimLocal, contactIn, began.times.end - began.times.contact, yaw, point.least)
          if (choice.id.startsWith('crouch')) crouchLegs ??= 1 - fight.weight * fight.mask[0]!
          readSinks(contactPose)
          isOverFloor = point.floor !== undefined
        } else stoopOf().face(aimLocal, contactIn, yaw)
      } else {
        // a kick or the shove: only turned to who it is thrown at
        lyingLegs?.plan(null)
        const at = id !== null && began ? (faceSource?.(id) ?? null) : null
        if (at && began) {
          const yaw = mannequin.root.rotation.y - stoopOf().turned
          // as it is from where the player goes to kick it
          aimPoint[0] = at.x - (at.stand ? at.stand[0] - mannequin.root.position.x : 0)
          aimPoint[1] = 0
          aimPoint[2] = at.z - (at.stand ? at.stand[1] - mannequin.root.position.z : 0)
          aimToLocal(yaw)
          nearKick = foot?.kind === 'side' && !at.stand && !!at.room && Math.hypot(aimLocal[0]!, aimLocal[2]!) < at.room.least - KICK_STEP_FROM
          stoopOf().face(aimLocal, began.times.contact - began.times.start - began.time, yaw, nearKick)
        } else stoop?.release()
      }
      // the step that takes the blow there: its feet, and for a kick the seconds its clip waits for it
      stepWaits = began !== null && !foot && choice.id !== 'prone' && (stand === 'airborne' || air?.committed === true)
      if (began && choice.id !== 'prone' && stand !== 'airborne') {
        readLack(!turned)
        const hold = foot && !turned ? kickStepSecondsOf(Math.min(lack.left, strideSource?.max ?? 0), aim?.point.stepIn) : 0
        // (one turned to somebody near stays so until its leg is back: turning away on the foot it stands on drags that foot)
        if (foot?.kind === 'side') stoop?.wait(hold + (nearKick ? began.times.end - began.times.contact : 0))
        stride.begin(posed, { x: mannequin.root.position.x, z: mannequin.root.position.z, yaw: drawnYaw }, contactInOf(began) + hold, hold, lack.left, lack.way, foot ? (foot.leg === 'L' ? 'R' : 'L') : undefined, aim?.point.stoops === true && lack.left < (aim.point.moves ? STOOP_SPARE : STOOP_NEAR), !turned && aim?.point.lay !== undefined && !aim.point.stoops, morphed, aim?.point.least ? Math.max(OVER_LYING.least, Math.min(OVER_LYING.most, OVER_LYING.perMetre * lack.left)) : undefined)
      }
    }
    if (choice.id === 'prone' || stand === 'airborne' || air?.committed) stride.drop()
    else {
      const timeline = fight.timeline
      if (stepWaits && timeline && contactInOf(timeline) > 0) {
        readLack(false)
        stride.begin(posed, { x: mannequin.root.position.x, z: mannequin.root.position.z, yaw: drawnYaw }, contactInOf(timeline), 0, lack.left, lack.way)
      }
      stepWaits = false
      stepIn(dt)
    }
    const kicks = aim?.kick != null
    if (!kicks) {
      comeBack(dt)
      layFeet(stand, dt)
    }
    aimLimb(stand, dt)
    // a kick glides the body to its target: the foot it stands on is laid after it
    if (kicks) {
      layFeet(stand, dt)
      if (fight.timeline && fight.strike === aim!.id) aim!.point.free?.(pose, stand, placeNow())
      keepOffFallen(stand, dt)
      // the foot it stands on goes over who lies there on its way to its place
      layLyingLegs(stand, dt, !fight.timeline || (aim!.hand === 'L' ? 'R' : 'L'))
    }
    drawnYaw = mannequin.root.rotation.y
  }
  /** The seconds to the contact of the blow playing on its own clock (a punch that waits for the body to go down takes longer), negative after it. */
  const contactInOf = (timeline: NonNullable<Fight['timeline']>): number => (timeline.times.contact - timeline.times.start - timeline.time) / (stoop?.active ? stoop.rate : 1)
  /** How far the body is off its place to be out of who it kicked (its own frame), going there and back without a jump: past the blow too. */
  const pushed = { x: 0, z: 0 }
  const placeNow = () => ({ x: mannequin.root.position.x, y: mannequin.root.position.y, z: mannequin.root.position.z, yaw: mannequin.root.rotation.y })
  /** With anything but a kick the body goes on back to its place from where the last kick left it. */
  const comeBack = (dt: number): void => {
    if (pushed.x === 0 && pushed.z === 0) return
    const off = Math.hypot(pushed.x, pushed.z)
    const stays = off > 1e-4 ? Math.max(Math.exp(-dt / PUSHED_BACK), 1 - (PUSHED_BACK_SPEED * dt) / off) : 0
    pushed.x *= stays
    pushed.z *= stays
    pose[0] = pose[0]! + pushed.x
    pose[2] = pose[2]! + pushed.z
  }
  const keepOffFallen = (stand: boolean | 'airborne', dt: number): void => {
    const x = pose[0]!, z = pose[2]!
    const stays = Math.exp(-dt / PUSHED_BACK)
    pose[0] = x + pushed.x * stays
    pose[2] = z + pushed.z * stays
    const over = fight.timeline ? null : dt
    if (aim?.point.clear && (over !== null || fight.strike === aim.id)) aim.point.clear(pose, stand, placeNow(), over)
    const dx = pose[0]! - x - pushed.x, dz = pose[2]! - z - pushed.z
    const share = Math.min(1, ((over === null ? PUSHED_SPEED : ROOM_SPEED) * dt) / Math.max(1e-9, Math.hypot(dx, dz)))
    pushed.x += dx * share
    pushed.z += dz * share
    pose[0] = x + pushed.x
    pose[2] = z + pushed.z
    if (Math.hypot(pushed.x, pushed.z) > 1e-4) layFeet(stand, 0)
  }
  const layFeet = (stand: boolean | 'airborne', dt: number): void => {
    if (stand === 'airborne') return
    const { x, z } = mannequin.root.position
    const timeline = fight.timeline
    stride.lay(pose, stand, { x, z, yaw: mannequin.root.rotation.y }, stoop?.turnLeft ?? 0, timeline ? contactInOf(timeline) + stride.hold : -1, lack.left, lack.way, dt)
  }
  /** The step's own frame: how far the blow is from landing now, and the way the room gives. */
  const stepIn = (dt: number): void => {
    const timeline = fight.timeline
    const contactIn = timeline ? contactInOf(timeline) + stride.hold : -1
    if (contactIn > 0) readLack()
    else lack.left = 0
    stride.step(dt, contactIn, lack.left, lack.way)
  }
  /**
   * Down for a punch, in the first person, the rear hand waits low, and the fist it threw comes back there: the head bows over a hand held at the chin, and its fingers came to 2.3 cm of the eye, inside the
   * camera's near plane (5 cm), cut open across a third of the view (owner, 2026-12-23). The lead hand is held far enough ahead.
   */
  const layStoopGuard = (timeline: Fight['timeline'], dt: number): void => {
    const rear = leadOf() === 'L' ? 'R' : 'L'
    let wanted = view.mode === 'first' && stoop?.active ? 1 : 0
    let reach = 0
    if (timeline && aim?.hand === rear) {
      const contact = timeline.times.contact - timeline.times.start
      const way = timeline.time / contact
      const [from, whole, until, gone] = UNDER_EYE_OVER
      if (stoop?.active && aim.id === 'punch_right') reach = UNDER_EYE * smoothstep(Math.min(1, Math.max(0, Math.min((way - from) / (whole - from), (gone - way) / (gone - until)))))
      wanted *= timeline.time <= contact ? 0 : 1 - aimWeightOf(timeline.time, contact, timeline.times.end - timeline.times.start)
    }
    const follow = 1 - Math.exp((-dt * 3) / pure.interaction.duelMoveOf('block'))
    stoopGuard += (wanted - stoopGuard) * follow
    // whose eyes see it: taken at once while the fist is not drawn back, followed when the view changes under it (the arm does not jump)
    const seen = view.mode === 'first' ? 1 : 0
    underSeen = reach > 0 ? underSeen + (seen - underSeen) * follow : seen
    const w = Math.max(stoopGuard, reach * underSeen) * fight.weight
    const low = w > 0.001 ? lowPoseOf() : null
    if (!low) return
    for (const k of guardArms[rear]) pose[k] = pose[k]! + (low[k]! - pose[k]!) * w
    pose[elbowBends[rear]] = pose[elbowBends[rear]]! - STOOP_ELBOW * w
  }
  /** The hand that keeps its way as the arms are held out of each other: the one that strikes; in a shove (both do) at something well to a side, the one of that side, so the other does not cross its arm. */
  const leadingHand = (): 'L' | 'R' | null => {
    const fist = fight.fistOf(fight.strike ?? '')
    if (!fist) return null
    return fist.other && aimed && Math.abs(aimLocal[0]!) > aimLocal[2]! * SHOVE_ASIDE ? (aimLocal[0]! > 0 ? 'L' : 'R') : fist.hand
  }
  /** The legs out of who lies at the feet, from where the pose has them; `swings`: the one on its way over who was felled alone, or that of one side. */
  const layLyingLegs = (stand: boolean | 'airborne', dt: number, swings: boolean | 'L' | 'R' = false): void => {
    const timeline = fight.timeline
    // (the foot a kick stood on is only out of the way there: from the contact on it goes back to where it was, over the whole way back of the leg)
    const landed = typeof swings === 'string' && timeline && contactInOf(timeline) <= 0 ? timeline.times.end - timeline.times.start - timeline.time : 0
    const lying = landed > 0 ? null : lyingSource?.() ?? null
    if (!timeline) lyingLegs?.plan(null)
    if (choice.id === 'prone' || stand === 'airborne' || air?.committed) lyingLegs?.drop()
    else if (lying || lyingLegs) legsMoved = lyingLegsOf().lay(pose, stand, lying, placeNow(), timeline ? contactInOf(timeline) : -1, dt, swings, (aim?.point.least ?? 0) > 0, landed)
  }
  const facesFrom = (yaw: number): number => stoop?.facesFrom(yaw) ?? yaw
  /** Reads `sinks` for the blow just begun on `contactPose`; the view held stays where it is, on a body still down from the blow before too. */
  const readSinks = (contactPose: Float64Array): void => {
    // a unit of the depth laid in `downPose`, not of the one the body is still at: a high blow after a low one comes up by the low one's way
    const deep = stoopOf().lowest(downPose)
    if (!(deep > 0) && stoopOf().depth > 0) return
    heldEye.add(sunkFrom(shownOff))
    sinks.set(0, 0, 0)
    if (deep > 0) for (const [laid, way] of [[contactPose, -0.5], [downPose, 0.5]] as const) {
      pure.poseSkeleton(skeleton, laid, sunkPosed, true)
      for (const eye of eyeJoints) sinks.add(nextHead.fromArray(sunkPosed.position, eye * 3).multiplyScalar(way / deep))
    }
    heldEye.sub(sunkFrom(shownOff))
  }
  const aimLimb = (stand: boolean | 'airborne', dt: number): void => {
    const timeline = fight.timeline
    // the punch's fist with the body down for it: the body goes down first, then the arm is aimed, thrown short and kept out of the bodies on that pose
    let stoopedFist: pure.StrikeFist | null = null
    if (stoop?.active) {
      if (choice.id === 'prone' || stand === 'airborne' || air?.committed) stoop.drop()
      else {
        const thrown = aim !== null && aim.point.stoops === true && timeline !== null && fight.strike === aim.id && aim.point(aimPoint)
        if (thrown) {
          // as it will be once the body has stepped in
          aimPoint[0] = aimPoint[0]! - lack.way[0] * lack.left
          aimPoint[2] = aimPoint[2]! - lack.way[1] * lack.left
          aimToLocal(mannequin.root.rotation.y)
        }
        stoopedFist = stoop.lay(pose, stand, thrown ? aimLocal : null, dt)
      }
    }
    layCrouchLegs(dt)
    // (a kick's feet are still to be laid: after them)
    if (aim?.kick == null) layLyingLegs(stand, dt)
    if (stoop) layStoopGuard(timeline, dt)
    if (stoopedFist && shovesLying()) layHeadRoom(dt)
    if (!aim || !timeline || fight.strike !== aim.id || choice.id === 'prone') {
      aimed = null
      // a blow the clip alone throws (nothing to aim at): its hand never goes back behind the plane of the chest either
      if (choice.id === 'prone') return
      if (fight.state === 'strike') arms.aim(pose, stand, null, 0, fight.weight, dt)
      else arms.settle(pose, fight.weight, dt)
      return
    }
    const times = timeline.times
    const weight = fight.weight * aimWeightOf(timeline.time, times.contact - times.start, times.end - times.start)
    aimState.id = aim.id
    aimState.hand = aim.hand
    aimState.weight = weight
    aimState.shortBy = 0
    aimed = aimState
    // the body steps before the clip begins: the kick is looked for from where it will stand
    if (aim.kick && aim.point.lay && stride.hold > 0) {
      aim.point.wait?.(pose, dt)
      return arms.settle(pose, fight.weight, dt)
    }
    if (aim.point.lay) {
      const { position, rotation } = mannequin.root
      aimState.shortBy = aim.point.lay(pose, stand, { x: position.x, y: position.y, z: position.z, yaw: rotation.y, facesFrom }, weight, times.contact - times.start - timeline.time, dt)
      if (!aim.kick) {
        arms.settle(pose, fight.weight, dt)
        shovePose.set(pose)
        // on their way out the arms still keep out of the body, and they do again as it leaves them
        // (over a body on the floor they are drawn on its skin for the frame of the contact itself)
        const past = timeline.time - (times.contact - times.start) - (aim.point.stoops ? dt : 0)
        const [from, to] = PRESS_FROM_GUARD
        shoveWeight = past > 0 ? weight * Math.max(0, 1 - past / SHOVE_LEAVES) : shovesLying() ? smoothstep(Math.min(1, Math.max(0, (weight - from) / (to - from)))) : weight ** 2
      }
      return
    }
    if (aim.kick && weight < 1e-3) return
    if (!aim.point(aimPoint)) {
      // nothing is there any more: nothing is reached
      aimState.shortBy = Infinity
      return
    }
    aimToLocal(mannequin.root.rotation.y)
    if (landedNow === aim.id && !aim.kick) {
      landedAt.has = true
      landedAt.stand = stand
      landedAt.x = aimPoint[0]!
      landedAt.y = aimPoint[1]!
      landedAt.z = aimPoint[2]!
    }
    if ((aim.point.stand || aim.point.moves || legsMoved) && stoopedFist) {
      // gone round to strike, or stepping to the head of a body on the floor or to one getting up, the feet are not where the plan of the stoop had them, nor the fist: by the contact it is measured from where it is
      pure.poseSkeleton(skeleton, pose, posed, stand)
      const at = skeleton.index.get(`middleMCP${aim.hand}`)! * 3
      const { knuckle } = stoopedFist
      const settled = weight ** 8
      const from = skeleton.index.get(`shoulder${aim.hand}`)! * 3
      for (let k = 0; k < 3; k++) SHORT_WAY[k] = aimLocal[k]! - posed.position[from + k]!
      for (let k = 0; k < 3; k++) ROUND_KNUCKLE[k] = knuckle[k]! + settled * (posed.position[at + k]! - knuckle[k]!)
      ROUND_FIST.settled = settled
      ROUND_FIST.hand = stoopedFist.hand
      ROUND_FIST.guard = stoopedFist.guard
      ROUND_FIST.shoulder = stoopedFist.shoulder
      stoopedFist = ROUND_FIST
    }
    if (aim.id === 'uppercut' && aim.point.floor !== undefined) aimLocal[1] = aimLocal[1]! + SCOOP_OVER * Math.min(1, Math.max(0, contactInOf(timeline) / SCOOP_DOWN))
    const ownFist = aim.kick || stoopedFist ? null : fight.fistOf(aim.id)
    // (the first slots are the pelvis's place: the legs' share, `Fight.mask`; crouched, on the spot too, they have it lower than any clip throws from: the fist would stop 20 cm and more short of what it goes to)
    // (nor once up again: the pelvis is still low as the gait asked for is `idle`)
    if (choice.id.startsWith('crouch') || playing.id.startsWith('crouch')) lowFor = fight.started
    if (ownFist && fight.mask[0]! < 1 && lowFor !== fight.started) onLegsFor = fight.started
    const thrownFist = ownFist && onLegsFor === fight.started ? struckFist.onLegs(ownFist, pose, fight.pose, fight.weight, stand) : stoopedFist
    aimState.shortBy = aim.kick ? kickLegOf(aim.hand, aim.kick).aim(pose, aimLocal, weight, aim.knuckle) : arms.aim(pose, stand, aimLocal, weight, fight.weight, dt, thrownFist, aim.point.beside ? besideOnSkin : null)
    if ((legsMoved || aim.point.least) && stoopedFist && aimState.shortBy > 0 && aimState.shortBy < Infinity && contactInOf(timeline) > 0 && contactInOf(timeline) < GIVES_IN) {
      // the feet are not where the plan of the stoop had them: what the body lacks of it, it makes up for by the contact
      const [x, y, z] = SHORT_WAY as ArrayLike<number> as readonly [number, number, number]
      const far = Math.hypot(x, y, z)
      // (an arm that has no room to fold is short too: nearer would leave it shorter)
      if (far > GIVES_FROM * armLengthOf(skeleton, aim.hand)) lyingLegs?.give(x, y, z, far - aimState.shortBy)
    }
  }
  /** The view's room before another body's fist, read after the body moved (`createLensRoom`). */
  const stepLens = (dt: number): void => {
    const camera = view.mode === 'first' ? view.camera : null
    if (camera) mannequin.root.updateWorldMatrix(true, false)
    lensRoom.step(seenEye(lensEye), camera, around, dt, clinchSource !== null, hold !== null)
  }
  /** The yaw the body is drawn at this frame; a long gun at the aim: the body stands bladed, the support shoulder ahead (the caller set the yaw of the aim this frame). */
  const drawnFacing = (isLying: boolean): number => (heldYaw ?? mannequin.root.rotation.y) - (held && !isLying && !downSource ? stanceTurn() : 0)
  const stanceTurn = (): number => (held?.tool?.blade ?? 0) * (1 - squared)
  return {
    root: mannequin.root,
    sex: options.sex,
    mannequin,
    skeleton,
    gaits: gaitsNow,
    setWounds(body) {
      wounds = body
      if (!body) woundGait?.reset()
    },
    get woundSpeed() {
      return woundGait?.speed ?? HEALTHY_SPEED
    },
    spareLeg(next) {
      isLimping = next !== null
      if (next) sparing = next
    },
    prone: () => proneNow,
    vault: (wall) => (held?.fullHand === 'both' ? null : vaults(wall)),
    // its own arms are seen from its eyes and throw its blows: the page's first-person arms stay hidden while it is worn
    ownArms: true,
    pitchRange: () => pitchLimits,
    get air() {
      return air?.committed ? { clip: air.clip, phase: air.phase, time: air.clipTime } : null
    },
    get headPitch() {
      return headPitch ?? 0
    },
    update(dt, told) {
      clock += dt
      const facedBy = pure.wrapAngle(mannequin.root.rotation.y - faced)
      faced = mannequin.root.rotation.y
      landedAt.has = false
      // the step of a blow (or of a clinch) is the feet's own: no gait goes with the speed it gives the body
      const asked = stride.quiet || intoFeet > 0 || clinchSource?.holds ? { ...told, speed: 0 } : told
      if (wounds && (woundGait || isHurting(wounds))) (woundGait ??= pure.createWoundGait(skeleton)).step(dt, wounds)
      const limps = woundGait?.isActive ? woundGait : null
      const state = limps && asked.running && !limps.canRun && gaitsNow().run < gaitsNow().walk * STILL_RUNS ? { ...asked, running: false } : asked
      // down on the floor (a knockout): the ground clip alone, put on the floor by its own frame
      const wasDown = isDown
      const laid = downSource?.(pose, dt) ?? null
      isDown = laid !== null
      if (clinchSource) mannequin.root.rotation.y += clinchSource.turn(dt, isDown)
      if (isDown !== wasDown) downView.set(isDown, view.mode, view.camera)
      if (laid) {
        clearance.reset()
        headRoom.reset()
        viewGuard.reset()
        stoop?.drop()
        stride.drop()
        // the fall goes on from where the body was drawn: nothing is left to come back from when it is up
        pushed.x = pushed.z = 0
        lyingLegs?.drop()
        legsMoved = false
        // (a blow that stood it up and knocked it out at once: the way into its feet is not walked when it gets up)
        intoFeet = 0
        fight.step(dt, false)
        // a blow that was on its way when the body fell is not drawn when it is up, nor is its arm carried into the next one
        landedNow = null
        // (nor the flinch of a blow taken there: the floor has its own)
        hurt = null
        arms.reset()
        held?.slack?.(pose)
        pure.poseSkeleton(skeleton, pose, posed, false)
        pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, laid.animation, laid.t, posed)
        laid.placed?.(posed)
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
          if (clinchHips) {
            if (clinchHips.t === 0) {
              clinchHips.x -= posed.position[at]!
              clinchHips.z -= posed.position[at + 2]!
            }
            const left = 1 - smoothstep(Math.min(1, clinchHips.t / CLINCH_FALL_EASE))
            clinchHips.t += dt
            pure.ground.shiftBody(pure.ground.groundOf(skeleton).volume, posed, clinchHips.x * left, clinchHips.z * left)
            if (left <= 0) clinchHips = null
          }
          unpinned.has = true
          unpinned.x = posed.position[at]!
          unpinned.z = posed.position[at + 2]!
          pinEase.has = false
        }
        mannequin.apply(seenPosed(dt), inhaleAt(clock), 0, 0, dt)
        // what the hands hold fell with the body
        held?.settled?.()
        mannequin.setEyelids(laid.lids)
        // the smoothed eye of the walk (`viewEye`) is of before the fall: down, the eye is the head's (no time passed: it is copied)
        paceViewEye(0, false)
        // (nor does a view held still when the body fell jump to it: it goes from where it was)
        readEye(eyeAt)
        holdViewEye(dt, null, true, false)
        settleViewEye(dt)
        from.set(pose)
        bare.set(pose)
        // the body is where the room has it: the walk's detector of travel starts from here when it gets up, not from where it stood before it lay down
        feet = { x: mannequin.root.position.x, z: mannequin.root.position.z }
        footing.drop()
        kneePlace.reset()
        stepLens(dt)
        return
      }
      unpinned.has = false
      pinEase.has = false
      const vaulting = state.vault ? vaults(state.vault.wall) : null
      if (vaulting) {
        // over a wall: the move alone, at the room's time; what the hands had is put away by the room
        if (!isVaulting) {
          from.set(pose)
          vaultedFor = 0
          clearance.reset()
          stoop?.drop()
          stride.drop()
        }
        isVaulting = true
        vaultedFor += dt
        fight.step(dt, false)
        vaulting.sample(state.vault!.time, target)
        for (const side of ['L', 'R'] as const) if (held?.fullHand === side || held?.fullHand === 'both') tuckArm(skeleton, target, side, 1)
        const w = smoothstep(Math.min(1, vaultedFor / VAULT_BLEND))
        for (let k = 0; k < pose.length; k++) pose[k] = from[k]! + (target[k]! - from[k]!) * w
        held?.slack?.(pose)
        // beyond the wall the arms and the stance go back to the tool from where the move leaves them
        freed = 1
        squared = Math.max(squared, w)
        mannequin.root.rotation.y = drawnFacing(false)
        pure.poseSkeleton(skeleton, pose, posed, false)
        mannequin.apply(posed, inhaleAt(clock), 0, 0, dt)
        held?.settled?.()
        mannequin.setEyelids(0)
        paceViewEye(0, false)
        readEye(eyeAt)
        holdViewEye(dt, null, true, false)
        settleViewEye(dt)
        bare.set(pose)
        feet = { x: mannequin.root.position.x, z: mannequin.root.position.z }
        footing.drop()
        kneePlace.reset()
        stepLens(dt)
        return
      }
      if (isVaulting) {
        // on its feet beyond it: the walk goes on from the pose it landed in
        isVaulting = false
        move = null
        air = null
        wasAirborne = false
        settle = null
        choice = { id: 'idle', rate: 1 }
        playing = { id: 'idle', compiled: null, time: 0 }
        from.set(pose)
        fade = 0
        fadeSeconds = CROSS_FADE
      }
      stepAir(dt, state)
      if (wasDown) {
        // up from the floor: the gait's choice is from before the body went down (a crouch the first C of C C began would play `crouch_to_stand` over the finished rise: the body stood, dipped and stood again); it goes on from the floor's pose as from `prone`, into the stance the room asks for
        move = null
        choice = { id: 'prone', rate: 1 }
        playing = { id: 'prone', compiled: null, time: 0 }
      }
      if (!air?.committed) choose(state)
      if (intoFeet > 0) {
        if (wasDown) fadeSeconds = intoFeet
        intoFeet = Math.max(0, intoFeet - dt)
      }
      const root = mannequin.root
      if (feet && dt > 0) {
        const moved = { x: root.position.x - feet.x, z: root.position.z - feet.z }
        // from where the stride goes, not the aim: with a long gun the body stands bladed to it, and the legs are under the body
        const blade = held?.tool?.blade ?? 0, stridesAt = footing.turned + footing.slant
        const legsYaw = root.rotation.y - blade + stridesAt
        backwards = walkedBackwards(moved, legsYaw, backwards)
        const way = Math.hypot(moved.x, moved.z) > TRAVEL_FROM * dt ? travelOf(moved, legsYaw) : null
        if (way) {
          const follow = 1 - Math.exp(-dt / TRAVEL_FOLLOW)
          travel.front += (way.front - travel.front) * follow
          travel.left += (way.left - travel.left) * follow
          stepLeft = way.left
        }
        still = way ? 0 : still + 1
        if (blade === 0) footingView.toward = footingView.slant = 0
        else if (Math.hypot(travel.front, travel.left) >= TRAVEL_THROUGH) pure.walkOf(Math.atan2(travel.left, travel.front) + stridesAt, footing.turned, footingView)
      }
      feet = { x: root.position.x, z: root.position.z }
      // the body stopped with the sideways clip in: its feet step to the rest one after the other (`SETTLE_STEP`); moving again, jumping or crouching takes the pose from where the settle has it
      if (settle && (still === 0 || air?.committed || move || (choice.id !== 'idle' && choice.id !== 'walk' && choice.id !== 'run'))) {
        settle = null
        from.set(bare)
        fade = 0
        fadeSeconds = CROSS_FADE
      } else if (!settle && !footing.active && footing.turned === 0 && footing.slant === 0 && still >= SETTLE_STILL && sideWeight > 0.5 && !air?.committed && !move) {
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
      /** The clip its wounds change, when it plays one of the two. */
      const limpClip = limps && !air?.committed && !move && (playing.id === 'walk' || playing.id === 'run') && playing.compiled ? playing.compiled : null
      const limpStride = limpClip ? limps!.strideOf(limpClip) : 1
      let rate = limpClip ? Math.min(MAX_RATE, state.speed / (speeds[playing.id as 'walk' | 'run'] * limpStride)) : choice.rate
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
        // (the wounds shorten the gait's stride alone: the side step has no limp of its own)
        const gaitStride = speeds[choice.id] * playing.compiled.sequence.duration * limpStride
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
              from.set(bare)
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
      if (limpClip) limps!.walk(limpClip, speeds[playing.id as 'walk' | 'run'] * limpClip.sequence.duration, playing.time / limpClip.sequence.duration, target)
      else sample(target)
      if (limps && !air?.committed && playing.id === 'idle') limps.stand(target)
      if (side && playing.compiled) {
        pure.samplePose(side, (playing.time / playing.compiled.sequence.duration + sideOffset) * side.sequence.duration, sidePose)
        for (let k = 0; k < target.length; k++) target[k] = target[k]! + (sidePose[k]! - target[k]!) * sideWeight
      }
      limpWeight = Math.min(1, Math.max(0, limpWeight + ((isLimping && !limps ? dt : -dt) / LIMP_EASE)))
      // (a body whose wounds have a gait of their own limps by that one: the two together threw the feet about)
      // on its feet only: laid into the clip, so a change of clip fades from the limp it had to the one it has
      if (sparing && limpWeight > 0 && !air?.committed && !move && (isGait(playing.id) || playing.id === 'idle')) layLimp(target, sparing, isGait(playing.id) && playing.compiled ? playing.time / playing.compiled.sequence.duration : null, smoothstep(limpWeight))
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
      let takesArms = false
      if (source) {
        const laid = source(action, dt)
        weightOfAction = laid.weight
        for (let k = 0; k < pose.length; k++) pose[k] = pose[k]! + (action[k]! - pose[k]!) * laid.weight
        lids = laid.lids
        takesArms = laid.takesArms === true && laid.weight > 0.02
      }
      // a shove taken: the legs of the recovery steps, the arms open and the trunk back over the gait
      let isPlaced = false
      if (stumbleSource) {
        const laid = stumbleSource(pose, dt)
        isPlaced = laid.stands ?? false
        if (laid.done) stumbleSource = null
      }
      // the legs are the gait's while the body walks, and the crouch's while it is crouched: a guard held (a click arms it) keeps the arms and the trunk, not the legs that were asked to bend
      // a punch that takes the body down waits for it, turned to what it is thrown at
      const waits = stoop?.active && fight.timeline && fight.timeline.time < fight.timeline.times.contact - fight.timeline.times.start ? stoop.rate : 1
      if (stoop) root.rotation.y += stoop.turn(dt, root.rotation.y)
      // (a punch that goes down for a body on the floor bends the legs by itself: the crouch's under it took the shoulder where its plan did not have it, and the arm stopped short; `layCrouchLegs`)
      gaitPose.set(pose)
      fight.step(dt * waits, (choice.id !== 'idle' && choice.id !== 'crouch_idle') || (state.crouch && !(stoop?.active && crouchLegs !== null)), stride.clockOf(dt) * waits)
      if (fight.weight > 0 && choice.id !== 'prone') {
        // a body that is seized has no guard to keep: only a blow it throws goes over what has it
        const weight = fight.weight * (takesArms && fight.state === 'guard' ? 1 - weightOfAction : 1)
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
      bare.set(pose)
      // (a clip that comes in fades from the legs the body is on, not from those of the punch it has given back)
      if (crouchLegs !== null) for (let k = 0; k < bare.length; k++) if (legs[k]) bare[k] = bare[k]! + (gaitPose[k]! - bare[k]!) * crouchLegs
      layPitch(dt, state.pitch ?? 0, pitchW)
      if (limps && choice.id !== 'prone' && !air?.committed) {
        const weight = (1 - fought) * (1 - weightOfAction)
        limps.layTrunk(pose, weight * (held ? BENT_ARMED : 1))
        const onBelly = held || kneelAtOf(playing.id) ? 0 : limps.hand.weight * weight
        if (onBelly > 0.001) (bellyHand ??= createHurtHand(skeleton, false)).reach(pose, posed, rest, bellyPlaces[limps.hand.side], onBelly)
      }
      // a blow taken: the flinch, and the hand on the place hit (not while the hands fight: the guard and the strikes keep them)
      if (hurt) {
        hurt.t += dt
        hurtBare.set(pose)
        const w = choice.id === 'prone' ? 0 : hurtWeightOf(hurt.t) * hurt.share
        // a wound in a shoulder is held all the way however light (part of the way there the hand holds the air), and a hand already on it stays
        const wounded = hurt.arm && choice.id !== 'prone' ? Math.max(hurtWeightOf(hurt.t), hurt.t < HAND_HELD ? hurt.arm.grip : 0) : 0
        gripped = wounded
        // a hit on an arm jerks from the contact, not with the hand
        if (hurt.arm) armHit.lay(pose, hurt.arm.side, hurt.t, hurt.arm.back, wounded, choice.id === 'prone' ? 0 : hurt.share * (1 - fought))
        else if (hurt.kick) kickBlow.lay(pose, hurt.kick, w)
        else if (hurt.body) bodyBlow.lay(pose, hurt.body, w)
        else layFlinch(skeleton, pose, w)
        // a kick to a leg takes no hand to it
        const grip = hurt.arm ? wounded : w
        const hand = hurt.kick && pure.kickTargetOfPlace(hurt.kick) !== 'trunk' && pure.kickTargetOfPlace(hurt.kick) !== 'ribs' ? 0 : grip * (1 - fought)
        if (hand > 0.001 && hurt.arm) {
          holding.set(pose)
          holdingHand.reach(holding, posed, rest, hurt.place, 1)
          for (const slot of holdingSlots[hurt.place.side]) pose[slot] = pose[slot]! + (holding[slot]! - pose[slot]!) * hand
        } else if (hand > 0.001) hurtHand.reach(pose, posed, rest, hurt.place, hand)
        carried += dt
        const into = Math.min(1, carried / HURT_CARRY)
        const taken = into * into * (3 - 2 * into)
        let settled = true
        for (let k = 0; k < pose.length; k++) {
          let added = hurtBefore[k]! + (pose[k]! - hurtBare[k]! - hurtBefore[k]!) * taken
          if (hurtArms.includes(k)) {
            const most = HURT_ARM_TURN * dt
            const left = added - hurtAdded[k]!
            if (Math.abs(left) > most) {
              added = hurtAdded[k]! + Math.sign(left) * most
              settled = false
            }
          }
          hurtAdded[k] = added
          pose[k] = hurtBare[k]! + added
        }
        if (settled && hurt.t >= HAND_HELD + HAND_DOWN) {
          hurt = null
          hurtAdded.fill(0)
          gripped = 0
        }
      }
      const isLying = playing.id === PRONE_CLIP
      const isKneeling = kneelAtOf(playing.id) !== null
      const isOnBody = !isPlaced && (isLying || isKneeling || (offKnee && fade < 1))
      const clipStand = isOnBody || isPlaced ? false : air?.committed ? true : side ? pure.standOf(side.sequence) : playing.compiled ? pure.standOf(playing.compiled.sequence) : true
      // the clip after a run fades in from a body off the floor: it comes down with the fade, not in one frame
      isAloft = clipStand === 'airborne' || (isAloft && fade < 1)
      const stand = isLowBlow() && clipStand ? true : clipStand === true && isAloft && !air ? 'airborne' : clipStand
      // only the gait's own height over the floor: a blow laid over it brings the root of a clip that stands on it
      if (stand === 'airborne') pose[1] = bare[1]!
      if (isOnBody || stand === 'airborne' || air?.committed) headRoom.reset()
      else if (!shovesLying()) layHeadRoom(dt)
      aimArm(stand, dt)
      if (view.mode === 'first' && view.camera && !isOnBody) {
        if (fight.guarding && fight.state === 'guard') viewGuard.hold(pose, stand)
        viewGuard.lay(pose, view.camera, root.rotation.y, fight.weight, viewBlowOf(), dt, viewOffOf(pose, stand))
      } else viewGuard.reset()
      const fights = around && (fight.weight > 0 || clearance.holding) && !isOnBody ? around : null
      if (fights) {
        const root = mannequin.root
        standing.x = root.position.x
        standing.y = root.position.y
        standing.z = root.position.z
        standing.yaw = root.rotation.y
        // the fight over, an arm still held back is let go little by little
        // (down on a body on the floor the palms' own way keeps out of it, from the arms wholly on it until they have left it: held off it here too, a hand went through its hips; before that they come out of the guard,
        // through whoever gets up in front of it with nothing to hold them, and what is laid of that way is held off too)
        const timeline = fight.timeline
        const toLand = timeline ? timeline.times.contact - timeline.times.start - timeline.time : 0
        const pressing = shovesLying() && timeline !== null && (shoveWeight >= 1 || toLand <= 0) && timeline.time <= timeline.times.contact - timeline.times.start + PRESS_LEAVES
        const coming = shovesLying() && !pressing
        if (coming) layShove()
        clearance.clear(pose, stand, standing, fights.bodies, fight.weight > 0 && !pressing ? fights.count() : 0, leadingHand(), dt, timeline && !aim?.point.lay ? contactInOf(timeline) : undefined, timeline !== null && !aim?.point.lay && fight.fistOf(fight.strike ?? '')?.other !== undefined)
        // the shove's palms belong on the skin: the clearance gives way to them
        if (!coming) layShove()
      }
      freed = held?.slack ? Math.min(1, Math.max(0, freed + (takesArms ? dt : -dt) / ARMS_FREED)) : 0
      squared = Math.min(squared, smoothstep(freed))
      const isFreed = freed > 0 && !isLying && !downSource
      if (isFreed) {
        const w = smoothstep(freed)
        for (let k = PELVIS_SLOTS; k < pose.length; k++) if (!legs[k]) pose[k] = toolArms[k]! + (pose[k]! - toolArms[k]!) * w
      }
      if (isLying || downSource || isFreed) held?.slack?.(pose)
      const clinched = clinchSource?.lay(pose, { x: root.position.x, z: root.position.z, yaw: root.rotation.y }, dt) ?? null
      if (clinched) {
        root.position.set(clinched.x, root.position.y, clinched.z)
        root.rotation.y = clinched.yaw
      }
      pure.poseSkeleton(skeleton, pose, posed, clinched ? true : stand)
      clinchHips = clinched ? { x: posed.position[pelvis * 3]!, z: posed.position[pelvis * 3 + 2]!, t: 0 } : null
      if (!fights) clearance.reset(pose, posed)
      // (held by another, the clinch says how high it is)
      if (isOnBody && !clinched) {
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
        if (!isLying) for (let k = 0; k < 3; k++) bare[k] = pose[k] = posed.angles[k]!
      }
      // the tool in the hands: the arms reach for its grips from the shoulders as they stand now (a body down or lying lets it go)
      const groundedView = !air && !state.airborne && !move && !state.down && choice.id !== 'prone'
      // a body that turns on its knee goes round by steps: the view goes round evenly, as it does over the steps of a gait
      const leftBehind = followTurn(facedBy, dt)
      const isTurningOnKnee = isKneeling && footingView.mode === 'kneels' && (footing.active || facedBy !== 0 || eyeTurn !== 0)
      paceViewEye(groundedView ? dt : 0, groundedView && (clinched !== null || isGait(playing.id) || isTurningOnKnee))
      if (isTurningOnKnee) settledEye.applyAxisAngle(up, -leftBehind)
      // the camera does not shake at an own blow nor at a bump; a strong blow taken moves it, and in somebody's arms it goes with the clinch
      const jolted = hurt !== null && hurt.share >= VIEW_BLOW_STRONG && hurt.t < VIEW_BLOW_JOLT
      const cut = jolted || air !== null || state.airborne === true || state.down || choice.id === 'prone'
      const strikes = fight.state === 'strike'
      const kick = strikes ? pure.kickOfClip(fight.strike ?? '')?.kind : undefined
      const swings = VIEW_EYE_SWUNG.includes(kick)
      const isLeaning = held?.steadyView === true
      const steadies = strikes || stoop?.active === true || isLeaning || stumbleSource?.steadyView === true
      holdViewEye(dt, cut || clinched !== null || !steadies ? null : swings || isLeaning || (strikes && state.crouch) || move ? VIEW_HOLD.after : kick ? VIEW_HOLD.kick : stoop?.active && isOverFloor ? VIEW_HOLD.low : VIEW_HOLD.still, cut, kick === 'front')
      const holds = held && !isLying && !downSource && !isFreed ? held : null
      const isOffFeet = isLying || isPlaced || stand === 'airborne' || air?.committed === true
      if (isOffFeet) {
        footing.drop()
        kneePlace.reset()
      } else {
        const kneelAt = kneelAtOf(playing.id)
        // the fade from a squat or a walk brings the knee down only as it ends
        const kneels = options.steps && kneelAt !== null && isOnKnee(kneelAt.move) && (fade >= 1 || fadeSeconds < SHIFT)
        const isFree = !settle && clinched === null && fight.weight === 0 && weightOfAction === 0 && !holds?.tool?.footwork
        const isStanding = choice.id === 'idle' || choice.id === 'crouch_idle'
        footingFrame.x = root.position.x
        footingFrame.z = root.position.z
        footingFrame.yaw = root.rotation.y - stanceTurn()
        footingView.mode = kneels ? 'kneels' : isOnBody ? 'down' : !isFree ? 'other' : isStanding ? (options.steps ? 'stands' : 'other') : 'walks'
        footingView.crouched = choice.id.startsWith('crouch')
        footingView.hasRoom = told.hasRoom
        if (kneelAt) footingView.knee = kneelAt.side
        if (isPlaceTaken) {
          const knee = skeleton.index.get(`knee${footingView.knee}`)! * 3
          kneePlace.step(kneelAt?.move ?? null, playing.compiled ? playing.time / playing.compiled.sequence.duration : 1, fade, posed.position[knee]!, posed.position[knee + 2]!)
          footingView.place = kneePlace
        }
        const lower = footing.step(posed, footingFrame, footingView, dt)
        if (isPlaceTaken && kneels && footing.active) kneePlace.turned(footing.shiftX, footing.shiftZ)
        if (lower > 0 || footing.shiftX !== 0 || footing.shiftZ !== 0) {
          pose[0] = posed.angles[0]! + footing.shiftX
          pose[1] = posed.angles[1]! - lower
          pose[2] = posed.angles[2]! + footing.shiftZ
          pure.poseSkeleton(skeleton, pose, posed, false)
        }
      }
      if (holds) {
        holds.apply(pose, posed, null, 0)
        toolArms.set(pose)
      }
      if (!isOffFeet) footing.lay(pose, posed, footingFrame)
      const gait = softTissueGait(playing.id)
      const phase = gait && playing.compiled ? (2 * Math.PI * playing.time) / playing.compiled.sequence.duration : 0
      // the guard has its own places in the view (`viewGuard.lay`)
      landedAt.bounce = gait * Math.sin(2 * phase - 0.65)
      landedAt.sway = gait * Math.sin(phase - 0.35)
      mannequin.apply(fight.weight > 0 ? posed : seenPosed(dt), inhaleAt(clock), landedAt.bounce, landedAt.sway, dt)
      mannequin.setEyelids(lids)
      mannequin.root.rotation.y = drawnFacing(isLying)
      footOnFloor()
      held?.settled?.()
      settleViewEye(dt)
      stepLens(dt)
      if (landedAt.has && aim) struckFist.landed(aim.hand, { posed, frame: placeNow(), around })
      const landed = landedNow
      landedNow = null
      if (landed !== null) drawnListener?.(landed)
    },
    headElevation,
    falling: () => isDown && downSource?.byChoice !== true,
    eye(out = new options.THREE.Vector3()) {
      return mannequin.root.localToWorld(readEye(out))
    },
    viewEye(out = new options.THREE.Vector3()) {
      return lensRoom.pull(seenEye(out))
    },
    steadiedEye: (eye) => toViewEye(eye, hold || leftFor < leftSeconds ? offLookOf(drawnFacing(false)) : 0),
    setView(mode, camera) {
      hider.setView(mode, camera)
      neckLid.visible = mode === 'first'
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
    riseInto(seconds) {
      intoFeet = seconds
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
    settlePlace(move) {
      isPlaceTaken = true
      const [dx, dz] = kneePlace.settle(footingFrame.yaw, move)
      // carried, not walked: neither the travel of the gait nor the feet on the floor take it for a step
      if (feet) feet = { x: feet.x + dx, z: feet.z + dz }
      footing.carried(dx, dz)
    },
    kneelsAt() {
      if (!kneel || (kneel.on !== 'knee' && kneel.on !== 'heel') || kneelAtOf(playing.id) || isDown || air) return null
      const { side } = kneel
      let room = kneeRooms.get(side)
      if (!room) {
        const compiled = compiledOf(kneelClipOf('held', side))
        if (!compiled) return null
        room = kneeRoomOf(skeleton, compiled, side)
        kneeRooms.set(side, room)
      }
      const { x, z } = mannequin.root.position
      // bent already, it goes to the knee where it is (`kneelStepOf`)
      if (playing.id.startsWith('crouch') || move !== null) return { x, z, radius: room.radius }
      const c = Math.cos(mannequin.root.rotation.y), s = Math.sin(mannequin.root.rotation.y)
      return { x: x + room.x * c + room.z * s, z: z - room.x * s + room.z * c, radius: room.radius }
    },
    get kneeling() {
      return kneelAtOf(playing.id)?.move ?? null
    },
    get crouched() {
      return choice.id.startsWith('crouch') || playing.id.startsWith('crouch') || move !== null
    },
    get kneelLeft() {
      return playing.compiled ? playing.compiled.sequence.duration - playing.time : 0
    },
    setStumble(next) {
      stumbleSource = next
    },
    setClinch(next) {
      if (next === clinchSource) return
      if (next) fight.guard(true)
      else if (!guardAsked) fight.guard(false)
      clinchSource = next
    },
    get isVaulting() {
      return isVaulting
    },
    get stumbling() {
      return stumbleSource !== null
    },
    get down() {
      return isDown
    },
    strike(clipId, limb) {
      if (limp) return null
      if (clinchSource?.holds) {
        clinchSource.strike(clipId)
        return null
      }
      const asked = fightMoveOf(clipId, limb, leadOf())
      const id = asked === null ? null : strikeChoice ? strikeChoice(asked) : asked
      const toContact = id === null ? null : fight.press(id)
      if (id !== null && toContact !== null) strikeListener?.(id, toContact)
      return toContact
    },
    strikePhases(clipId) {
      const id = fightMoveOf(clipId, undefined, leadOf())
      return id === null ? null : fight.phasesOf(id)
    },
    lead: () => leadOf(),
    chooseStrike(choose) {
      strikeChoice = choose
    },
    onStrike(listener) {
      strikeListener = listener
    },
    fight,
    onStrikeContact(listener) {
      contactListener = listener
    },
    onStrikeDrawn(listener) {
      drawnListener = listener
    },
    followStruck() {
      if (!landedAt.has || !aim || !(aim.point.again ?? aim.point)(aimPoint)) return
      landedAt.has = false
      const { position, rotation } = mannequin.root
      const c = Math.cos(rotation.y), s = Math.sin(rotation.y)
      const j = skeleton.index.get(`middleMCP${aim.hand}`)! * 3
      const x = posed.position[j]!, y = posed.position[j + 1]!, z = posed.position[j + 2]!
      if (Math.hypot(position.x + x * c + z * s - landedAt.x, position.y + y - landedAt.y, position.z - x * s + z * c - landedAt.z) > FOLLOW_FROM) return
      const dx = aimPoint[0]! - landedAt.x, dy = aimPoint[1]! - landedAt.y, dz = aimPoint[2]! - landedAt.z
      const moved = Math.hypot(dx, dy, dz)
      if (moved < FOLLOW_LEAST || moved > FOLLOW_MOST) return
      if (!struckFist.carry({ pose, posed, hand: aim.hand, way: [dx * c - dz * s, dy, dx * s + dz * c], stand: landedAt.stand, frame: placeNow(), around })) return
      mannequin.apply(posed, inhaleAt(clock), landedAt.bounce, landedAt.sway, null)
    },
    keepArmsOut(next) {
      around = next
    },
    get strikeRoom() {
      return arms.room
    },
    aimNext(point) {
      nextAim = point
    },
    aimStrikes(source) {
      aimSource = source
    },
    faceStrikes(source) {
      faceSource = source
    },
    strideStrikes(source) {
      strideSource = source
    },
    get aimed() {
      return aimed
    },
    stoopShortOf(id, target, yaw, floor, spare = 0) {
      const fist = fight.fistOf(id)
      const contactPose = fight.contactPoseOf(id)
      if (!fist || !contactPose) return Infinity
      aimPoint.set(target)
      aimToLocal(yaw)
      if (spare > 0) return stoopStepOf(fist, contactPose, aimLocal, strideSource?.max ?? 0, floor, spare) === null ? Infinity : 0
      return strideSource && stoopStepOf(fist, contactPose, aimLocal, strideSource.max, floor) !== null ? 0 : stoopOf().shortOf(fist, contactPose, aimLocal, floor !== undefined)
    },
    groundPoseOf(id, target) {
      const fist = fight.fistOf(id)
      const contactPose = fight.contactPoseOf(id)
      const farther = 1 + STOOP_SPARE / Math.hypot(target[0]!, target[2]!)
      if (!fist || !contactPose || stoopOf().shortOf(fist, contactPose, [target[0]! * farther, target[1]!, target[2]! * farther], true) > STOOP_NEAR) return null
      const out = pure.createPose(skeleton)
      stoopOf().downAt(fist, contactPose, target, out)
      return out
    },
    limbShortOf,
    keepLegsOut(source) {
      lyingSource = source
    },
    legsIn(other) {
      const kicking = fight.timeline && fight.strike ? fight.footOf(fight.strike)?.leg : undefined
      return lyingLegsOf().depth(posed, other, placeNow(), kicking && (kicking === 'L' ? 'R' : 'L'))
    },
    kickReachTo(id, target, room) {
      const foot = fight.footOf(id)
      const contactPose = fight.contactPoseOf(id)
      if (!foot || !contactPose) return { short: Infinity, left: 0 }
      aimPoint.set(target)
      const yaw = mannequin.root.rotation.y - stoopOf().turned
      aimToLocal(yaw)
      aimToLocal(yaw + stoopOf().turnTo(aimLocal))
      const { point } = foot
      const flat = Math.hypot(aimLocal[0]!, aimLocal[2]!) || 1
      const wayX = aimLocal[0]! / flat, wayZ = aimLocal[2]! / flat
      const left = Math.max(0, flat - point[0]! * wayX - point[2]! * wayZ)
      const step = Math.min(left, room)
      aimLocal[0] = aimLocal[0]! - wayX * step
      aimLocal[2] = aimLocal[2]! - wayZ * step
      return { short: kickLegOf(foot.leg, foot.kind).aim(contactPose.slice(), aimLocal, 1, point), left }
    },
    get stooped() {
      return stoop?.active ? stoop.depth : 0
    },
    holdYaw(yaw) {
      heldYaw = yaw
    },
    guard(on) {
      if (limp && on) return false
      guardAsked = on
      if (on || !clinchSource?.holds) fight.guard(on)
      return true
    },
    get limp() {
      return limp
    },
    setLimp(on) {
      limp = on
      if (on) fight.drop()
    },
    onHit(listener) {
      hitListener = listener
    },
    hitBy(hit) {
      hitListener?.(hit)
      hurtBefore.set(hurtAdded)
      carried = hurt ? 0 : HURT_CARRY
      const share = Math.min(1, hit.strength / FULL_BLOW)
      const body = pure.bodyBlowOf(hit.place)
      const kick = KICK_PLACES.find((entry) => entry === hit.place) ?? null
      const arm = hit.place === 'armL' ? 'L' : hit.place === 'armR' ? 'R' : null
      if (arm) {
        // the same shoulder hit again: the hand that holds it stays
        const held = hurt?.arm?.side === arm ? gripped : 0
        // the way of the round in the body's frame: from its front to its back is 1
        const yaw = mannequin.root.rotation.y
        const back = -(hit.direction[0] * Math.sin(yaw) + hit.direction[2] * Math.cos(yaw))
        hurt = { t: 0, share, place: pure.armHurtPlaceOf(skeleton, arm), target: `arm${arm}`, body: null, kick: null, arm: { side: arm, back, grip: held } }
      } else if (kick) {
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
      holdingHand.reset()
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
    pose,
    get guardDrawn() {
      return viewGuard.ruled ?? posed
    },
    brace: (contactIn) => viewGuard.brace(contactIn),
    pushed,
    /** Frees the drawn body; whoever added `root` to a scene takes it out first (the room does on `setAvatar`). */
    dispose() {
      source = null
      contactListener = null
      drawnListener = null
      strikeListener = null
      hitListener = null
      aimSource = nextAim = null
      strideSource = null
      aim = null
      mannequin.dispose()
    },
  }
}
