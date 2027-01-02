import { groundOf } from './ground/clips'
import { curveThrough, posedOf, posesThrough, withAngles } from './keyed-poses'
import type { Curve } from './keyed-poses'
import { liftPose, mixPoses, createMixablePose, facePose, movePose } from './pose-mix'
import type { MixablePose } from './pose-mix'
import type { RiseExit } from './rise-exit'
import type { Skeleton } from './skeleton'
import { UNDEAD_OVER_HEAP, undeadOverHeapAt, undeadOverHeapOf, undeadOverHeapTopAt } from './undead-over-heap'
import { evenFrames, settleByWeight } from './undead-weight'
import { WALL_HALF, keepOffWall, overTopOf } from './wall-clearance'

/**
 * How a dead body gets off the floor and over a low wall. It plans nothing: the hips are hauled up first, the legs all but straight, the trunk, the head and the arms hanging from them; then the
 * trunk comes up in two jerks, one side ahead of the other, the head last. A wall under its hips it walks into and folds over, until its own weight takes it down head first on the other side.
 * Design values, no source: made to read as nobody at home.
 */

/** Hanging from its hips over its feet. */
const FOLD = {
  'pelvis.flexion': 58, 'hip.flexion': 74, kneeL: 24, kneeR: 40, 'ankle.dorsiflexion': 14, 'lumbar.flexion': 32, 'thoracic.flexion': 26, 'neck.flexion': 24,
  'shoulder.flexion': 104, 'shoulder.abduction': 10, 'elbow.flexion': 12,
} as const
/** One shoulder up ahead of the other, the head still hanging. */
const HALF = {
  'pelvis.flexion': 20, 'hip.flexion': 34, kneeL: 18, kneeR: 32, 'ankle.dorsiflexion': 12, 'lumbar.flexion': 26, 'lumbar.lateralFlexion': 9, 'thoracic.flexion': 28, 'neck.flexion': 34,
  'shoulder.flexion': 58, 'shoulder.abduction': 12, 'elbow.flexion': 22,
} as const
/** On its way to the wall: the elbows are back and the hands come up close to the belly, over the top before the wall is under them. */
const RAISE = { 'pelvis.flexion': 5.4, 'pelvis.lateralFlexion': 1.7, 'hipL.flexion': 15.5, 'hipR.flexion': 10, 'hipL.abduction': 1.4, 'hipR.abduction': 3, kneeL: 18, kneeR: 14, 'ankleL.dorsiflexion': 7, 'ankleR.dorsiflexion': 5, 'lumbar.flexion': 12, 'thoracic.flexion': 15, 'thoracic.twist': 4, 'thoracic.lateralFlexion': 2, 'neck.flexion': 10, 'neck.twist': -3, 'neck.lateralFlexion': 12, 'jaw.opening': 3, 'shoulderL.flexion': -22, 'shoulderR.flexion': -40, 'shoulder.abduction': 18, 'elbowL.flexion': 98, 'elbowR.flexion': 120, 'wristL.flexion': 18, 'wristR.flexion': -10 } as const
/** The wall is against its belly: the elbows go back and the hands come up in front of the chest, on this side of it. */
const MEET = { 'pelvis.flexion': 6, 'hip.flexion': 10, kneeL: 6, kneeR: 14, 'lumbar.flexion': 12, 'lumbar.lateralFlexion': 4, 'thoracic.flexion': 14, 'thoracic.twist': 8, 'neck.flexion': 14, 'neck.lateralFlexion': 10, 'shoulderL.flexion': -6, 'shoulderR.flexion': -16, 'shoulder.abduction': 16, 'elbowL.flexion': 122, 'elbowR.flexion': 128, 'wristL.flexion': 14, 'wristR.flexion': -12 } as const
/** The forearms go down over the top as the trunk does. */
const DRAPE = { 'pelvis.flexion': 18, 'pelvis.lateralFlexion': 3, 'hip.flexion': 20, kneeL: 6, kneeR: 16, 'lumbar.flexion': 22, 'thoracic.flexion': 18, 'thoracic.twist': 12, 'neck.flexion': 20, 'neck.lateralFlexion': 12, 'shoulderL.flexion': 88, 'shoulderR.flexion': 56, 'shoulderL.abduction': 12, 'shoulderR.abduction': 24, 'elbowL.flexion': 68, 'elbowR.flexion': 102, 'wristL.flexion': 30, 'wristR.flexion': 4 } as const
/** Walked into the wall, going over at the hips. */
const LEAN = { 'pelvis.flexion': 30, 'pelvis.lateralFlexion': 5, 'hip.flexion': 30, kneeL: 6, kneeR: 22, 'lumbar.flexion': 30, 'thoracic.flexion': 20, 'thoracic.twist': 9, 'neck.flexion': 24, 'neck.lateralFlexion': 6, 'shoulderL.flexion': 116, 'shoulderR.flexion': 92, 'shoulderL.abduction': 12, 'shoulderR.abduction': 24, 'elbowL.flexion': 24, 'elbowR.flexion': 72 } as const
/** Lying across the top on its belly, the trunk going down beyond it, the thighs hanging on this side. */
const OVER = { 'pelvis.flexion': 82, 'pelvis.lateralFlexion': 4, 'hipL.flexion': 50, 'hipR.flexion': 62, 'hip.abduction': 6, kneeL: 30, kneeR: 52, 'ankle.dorsiflexion': -20, 'lumbar.flexion': 12, 'thoracic.flexion': 34, 'thoracic.twist': -5, 'neck.flexion': 18, 'neck.lateralFlexion': -8, 'shoulderL.flexion': 126, 'shoulderR.flexion': 112, 'shoulderL.abduction': 10, 'shoulderR.abduction': 26, 'elbowL.flexion': 30, 'elbowR.flexion': 50 } as const
/** Tipped over the far edge: the head and the hands going down, the legs drawn up after it, the thighs dragged over the top. */
const TIP = { 'pelvis.flexion': 126, 'hipL.flexion': 62, 'hipR.flexion': 76, 'hip.abduction': 8, kneeL: 70, kneeR: 96, 'ankle.dorsiflexion': -22, 'lumbar.flexion': 26, 'thoracic.flexion': 18, 'thoracic.twist': -9, 'neck.flexion': 18, 'neck.lateralFlexion': -14, 'shoulderL.flexion': 118, 'shoulderR.flexion': 92, 'shoulderL.abduction': 12, 'shoulderR.abduction': 34, 'elbowL.flexion': 90, 'elbowR.flexion': 106 } as const
/** Hanging head down beyond the wall, only its legs still on it: folded at the hips, the heels at its seat, the knees at the edge. */
const DRAG = { 'pelvis.flexion': 142, 'hipL.flexion': 60, 'hipR.flexion': 64, 'hip.abduction': 9, kneeL: 94, kneeR: 116, 'ankle.dorsiflexion': -24, 'lumbar.flexion': 18, 'thoracic.flexion': 14, 'thoracic.twist': -10, 'neck.flexion': 30, 'neck.twist': 22, 'neck.lateralFlexion': -16, 'shoulderL.flexion': 92, 'shoulderR.flexion': 66, 'shoulderL.abduction': 24, 'shoulderR.abduction': 46, 'elbowL.flexion': 116, 'elbowR.flexion': 128 } as const
/** On its shoulders and its arms, curled up, the knees come down after it towards its belly. */
const CRASH = { 'pelvis.flexion': 120, 'hipL.flexion': 44, 'hipR.flexion': 54, 'hip.abduction': 9, kneeL: 96, kneeR: 114, 'ankle.dorsiflexion': -24, 'lumbar.flexion': 24, 'thoracic.flexion': 20, 'thoracic.twist': -10, 'neck.flexion': 30, 'neck.twist': 22, 'neck.lateralFlexion': -22, 'shoulderL.flexion': 78, 'shoulderR.flexion': 52, 'shoulderL.abduction': 24, 'shoulderR.abduction': 46, 'elbowL.flexion': 116, 'elbowR.flexion': 128 } as const
/** Rolled off its shoulders onto its chest beside the wall, the knees still drawn up, on their way out. */
const SLUMP = { 'pelvis.flexion': 90, 'hipL.flexion': 18, 'hipR.flexion': 34, 'hip.abduction': 16, kneeL: 62, kneeR: 84, 'ankle.dorsiflexion': -34, 'lumbar.flexion': 4, 'thoracic.flexion': 0, 'neck.flexion': 4, 'neck.twist': 40, 'shoulder.flexion': 84, 'shoulder.abduction': 44, 'elbow.flexion': 94, 'hipL.abduction': 22, 'hipR.abduction': 38 } as const
/** Pushed over from behind it does not stop on its shoulders: the hips go on over the head, the chin on the chest and the knees at it, round on its back. */
const DIVE = { 'pelvis.flexion': 186, 'hipL.flexion': 72, 'hipR.flexion': 86, 'hip.abduction': 9, kneeL: 84, kneeR: 104, 'ankle.dorsiflexion': -22, 'lumbar.flexion': 34, 'thoracic.flexion': 32, 'thoracic.twist': -6, 'neck.flexion': 46, 'neck.lateralFlexion': -10, 'shoulderL.flexion': 96, 'shoulderR.flexion': 70, 'shoulderL.abduction': 26, 'shoulderR.abduction': 48, 'elbowL.flexion': 104, 'elbowR.flexion': 118 } as const
const ROUND = { 'pelvis.flexion': 238, 'hipL.flexion': 84, 'hipR.flexion': 98, 'hip.abduction': 10, kneeL: 88, kneeR: 112, 'ankle.dorsiflexion': -18, 'lumbar.flexion': 36, 'thoracic.flexion': 34, 'neck.flexion': 44, 'neck.lateralFlexion': -6, 'shoulderL.flexion': 66, 'shoulderR.flexion': 38, 'shoulderL.abduction': 38, 'shoulderR.abduction': 60, 'elbowL.flexion': 74, 'elbowR.flexion': 92 } as const
/** The roll carries it nearly to its seat before it falls back, the legs flung out ahead. */
const FLOP = { 'pelvis.flexion': 288, 'hipL.flexion': 46, 'hipR.flexion': 62, 'hip.abduction': 14, kneeL: 34, kneeR: 66, 'ankle.dorsiflexion': -14, 'lumbar.flexion': 24, 'thoracic.flexion': 22, 'neck.flexion': 34, 'neck.lateralFlexion': 8, 'shoulderL.flexion': 34, 'shoulderR.flexion': 12, 'shoulderL.abduction': 44, 'shoulderR.abduction': 58, 'elbowL.flexion': 40, 'elbowR.flexion': 58 } as const
/** Its back and its arms as they will lie, the knees still up: they go down last. */
const SPRAWL = { 'hipL.flexion': 34, 'hipR.flexion': 46, 'hipL.abduction': 18, 'hipR.abduction': 18, 'kneeL.flexion': 46, 'kneeR.flexion': 74 } as const
/** Its knees give, one before the other, and it is down on them, then the trunk goes over ahead of them, nothing put out to break it: the arms swing with it, never the two alike. */
const BUCKLE = { 'pelvis.flexion': 16, 'hipL.flexion': 42, 'hipR.flexion': 50, kneeL: 68, kneeR: 90, 'ankle.dorsiflexion': 22, 'lumbar.flexion': 14, 'thoracic.flexion': 16, 'thoracic.twist': -5, 'neck.flexion': 26, 'neck.lateralFlexion': 6, 'shoulderL.flexion': 4, 'shoulderR.flexion': 24, 'shoulderL.abduction': 16, 'shoulderR.abduction': 9, 'elbowL.flexion': 40, 'elbowR.flexion': 18 } as const
const KNEES = { 'pelvis.flexion': 34, 'hip.flexion': 40, kneeL: 92, kneeR: 98, 'ankle.dorsiflexion': -30, 'lumbar.flexion': 16, 'lumbar.lateralFlexion': 6, 'thoracic.flexion': 14, 'thoracic.twist': 6, 'neck.flexion': 10, 'neck.lateralFlexion': -5, 'shoulderL.flexion': 42, 'shoulderR.flexion': 24, 'shoulderL.abduction': 12, 'shoulderR.abduction': 22, 'elbowL.flexion': 36, 'elbowR.flexion': 82 } as const
const TOPPLE = { 'pelvis.flexion': 70, 'hipL.flexion': 14, 'hipR.flexion': 10, kneeL: 52, kneeR: 68, 'ankle.dorsiflexion': -34, 'lumbar.flexion': 2, 'thoracic.flexion': 4, 'thoracic.twist': 4, 'neck.flexion': -12, 'neck.twist': 26, 'shoulderL.flexion': 58, 'shoulderR.flexion': 26, 'shoulderL.abduction': 30, 'shoulderR.abduction': 44, 'elbowL.flexion': 116, 'elbowR.flexion': 128 } as const

const smooth = (t: number): number => t * t * (3 - 2 * t)
/** Slow to start, then all at once. */
const lurch = (t: number): number => t ** 2.6 * (1 - (t - 1) * 0.9)

export type UndeadRiseFrames = { readonly frames: readonly MixablePose[]; readonly duration: number }

/** Shares of the rise at which it is on its hands and knees, hanging from its hips, half up. */
const RISE = { fours: 0.5, fold: 0.72, half: 0.86 } as const

/** Where a rise from face down (`get_up`) leaves the body, from where its hips lay: read as `KNOCKOUT_RISE_EXITS`, from the clip on the same adult. */
export const PRONE_RISE_EXIT: RiseExit = { x: 0, z: 0.07, turn: 0 }

/**
 * The rise of a dead body: the start of a rise of the kit (`from`: over the floor to the hands and knees, its hands and knees on the floor) and then its own way up to `standing`, over the same
 * place and in the same time, so whoever times the rise or reads where it ends needs nothing new. `hipsAt`: the clip is moved to begin with its hips at this place of the floor.
 */
export const undeadRiseOf = (skeleton: Skeleton, from: UndeadRiseFrames, standing: MixablePose, hipsAt?: { readonly x: number; readonly z: number }): UndeadRiseFrames => {
  const root = skeleton.index.get('pelvis')! * 3
  const first = from.frames[0]!
  const [dx, dz] = hipsAt ? [hipsAt.x - first.position[root]!, hipsAt.z - first.position[root + 2]!] : [0, 0]
  const taken = from.frames.map((frame) => {
    const out = createMixablePose(skeleton)
    out.position.set(frame.position)
    out.orientation.set(frame.orientation)
    out.angles.set(frame.angles)
    out.low = frame.low
    movePose(skeleton, out, dx, 0, dz, 0)
    return out
  })
  const last = taken[taken.length - 1]!
  const high = last.position[root + 1]!
  const count = taken.length
  // the last frame whose hips are still as low as on the knees
  let fours = 0
  for (let k = 0; k < count; k++) if (taken[k]!.position[root + 1]! < high * 0.56) fours = k
  const placed = (pose: MixablePose): MixablePose => {
    const out = createMixablePose(skeleton)
    facePose(skeleton, pose, last, out)
    return out
  }
  const knees = taken[fours]!
  const [fold, half, up] = [placed(posedOf(skeleton, FOLD)), placed(posedOf(skeleton, HALF)), placed(standing)]
  const frames = taken.map((_, k) => {
    const s = k / (count - 1)
    if (s < RISE.fours) {
      // it gets there in fits: two halts on the way
      const t = s / RISE.fours
      return taken[Math.min(fours, Math.max(0, Math.round((t - 0.055 * Math.sin(t * Math.PI * 4)) * fours)))]!
    }
    const out = createMixablePose(skeleton)
    if (s < RISE.fold) mixPoses(skeleton, knees, fold, lurch((s - RISE.fours) / (RISE.fold - RISE.fours)), out)
    else if (s < RISE.half) mixPoses(skeleton, fold, half, lurch((s - RISE.fold) / (RISE.half - RISE.fold)), out)
    else mixPoses(skeleton, half, up, smooth((s - RISE.half) / (1 - RISE.half)), out)
    return out
  })
  return { frames, duration: from.duration }
}

/**
 * Over a low wall: seconds, where the hips are from the wall's middle (`along` the way across it and `aside`, to the body's left), how high (`up` over the floor, `top` times the wall's height besides),
 * metres, and how far it has turned, degrees. `pose`: what the body does. It goes through them on one curve and stops at none. Its shoulders stay where they hit the floor and the rest of it slumps
 * round them, along the wall, where there is room for its legs: laid straight on it would have to slide clear of the wall by itself. From `tip` on it falls: the hips take the time of a body that
 * drops from the top with its shoulders on the floor (0.6 s for 0.95 m; a free fall takes 0.44 s).
 */
const OVER_KEYS = [
  { at: 0, along: -0.46, aside: 0, turn: 0, up: 0.92, top: 0, pose: 'stand' },
  { at: 0.2, along: -0.448, aside: 0, turn: 0, up: 0.92, top: 0, pose: 'raise' },
  { at: 0.33, along: -0.43, aside: 0, turn: 0, up: 0.92, top: 0, pose: 'meet' },
  { at: 0.58, along: -0.37, aside: 0, turn: 0, up: 0.91, top: 0, pose: 'drape' },
  { at: 0.78, along: -0.29, aside: 0, turn: 0, up: 0.965, top: 0, pose: 'lean' },
  { at: 1.06, along: -0.17, aside: 0, turn: 0, up: 0.1, top: 1, pose: 'over' },
  { at: 1.34, along: 0.12, aside: 0, turn: 3, up: 0.1, top: 1, pose: 'tip' },
  { at: 1.53, along: 0.42, aside: -0.03, turn: 9, up: 0.06, top: 1, pose: 'drag' },
  { at: 1.74, along: 0.62, aside: -0.16, turn: 32, up: 0.62, top: 0, pose: 'crash' },
  { at: 1.98, along: 0.68, aside: -0.45, turn: 74, up: 0.14, top: 0, pose: 'slump' },
  { at: 2.22, along: 0.68, aside: -0.47, turn: 78, up: 0.13, top: 0, pose: 'prone' },
  { at: 2.5, along: 0.68, aside: -0.47, turn: 78, up: 0.11, top: 0, pose: 'prone' },
] as const
/** Pushed over by the ones behind: the same way there in less time, then the hips go on over its head and it ends on its back, its feet from the wall. */
const ROLL_KEYS = [
  { at: 0, along: -0.46, aside: 0, turn: 0, up: 0.92, top: 0, pose: 'stand' },
  { at: 0.13, along: -0.45, aside: 0, turn: 0, up: 0.92, top: 0, pose: 'raise' },
  { at: 0.24, along: -0.43, aside: 0, turn: 0, up: 0.92, top: 0, pose: 'meet' },
  { at: 0.4, along: -0.37, aside: 0, turn: 0, up: 0.91, top: 0, pose: 'drape' },
  { at: 0.55, along: -0.29, aside: 0, turn: 0, up: 0.965, top: 0, pose: 'lean' },
  { at: 0.74, along: -0.16, aside: 0, turn: 0, up: 0.1, top: 1, pose: 'over' },
  { at: 0.92, along: 0.14, aside: 0, turn: 0, up: 0.14, top: 1, pose: 'tip' },
  { at: 1.08, along: 0.46, aside: 0, turn: 0, up: 0.1, top: 1, pose: 'drag' },
  { at: 1.29, along: 0.72, aside: 0, turn: 0, up: 0.66, top: 0, pose: 'dive' },
  { at: 1.54, along: 1.02, aside: 0, turn: 0, up: 0.4, top: 0, pose: 'round' },
  { at: 1.8, along: 1.24, aside: 0, turn: 0, up: 0.13, top: 0, pose: 'flop' },
  { at: 2.04, along: 1.27, aside: 0, turn: 0, up: 0.12, top: 0, pose: 'sprawl' },
  { at: 2.3, along: 1.27, aside: 0, turn: 0, up: 0.12, top: 0, pose: 'back' },
  { at: 2.5, along: 1.27, aside: 0, turn: 0, up: 0.12, top: 0, pose: 'back' },
] as const
type OverKey = (typeof OVER_KEYS)[number] | (typeof ROLL_KEYS)[number]
/** Seconds it takes over the wall, where it starts before the wall's middle and where it ends past it (and to its left), metres, and the way it lies there from the one it came by, radians. */
export const OVER_WALL = { seconds: 2.5, from: -0.46, to: 0.68, aside: -0.47, turn: (78 * Math.PI) / 180 } as const
/** Seconds into it at which it is down on the other side. */
export const OVER_WALL_DOWN = 2.02
/** The wall's height the frames are made for; another is a lift of the frame (`overWallLiftAt`). */
export const OVER_WALL_HEIGHT = 0.9
/** Half of how thick a wall it keeps its limbs out of, metres, and how high a one on the way down, when it no longer rests on the top (`overWallLiftAt` is 0 on the floor). */
const [OVER_HALF, OVER_CLEARS] = [WALL_HALF, 1.03]
/**
 * Its weight on the top, seconds: from when to when it settles on it, and from when to when its trunk leaves it, and its thighs (`drops`). In between it is as high as its flesh lies (`GIVES`: metres of it pressed flat), whatever its
 * pose and its build: a height written by hand left it in the air over the wall.
 */
type Rests = { readonly settles: readonly [number, number]; readonly leaves: readonly [number, number]; readonly drops: readonly [number, number] }
const RESTS: Rests = { settles: [0.72, 0.98], leaves: [1.38, 1.54], drops: [1.47, 1.57] }
const ROLL_RESTS: Rests = { settles: [0.5, 0.7], leaves: [0.86, 0.98], drops: [0.86, 0.98] }
const GIVES = 0.018
/** Metres over the top that still read as lying on it. */
const TOUCHES = 0.015
/** Seconds into it at which its shoulders meet the floor. */
const OVER_LANDS = 1.6
const ROLL_LANDS = 1.24

/** Half of the top it lies on, metres. */
const OVER_TOP = 0.1
const shareOf = ([from, to]: readonly [number, number], seconds: number): number => Math.min(1, Math.max(0, (seconds - from) / (to - from)))

export type OverWallWay = {
  /** Seconds it takes, where it ends past the wall's middle and to its left (metres), and the way it lies there from the one it came by (radians). */
  readonly seconds: number
  readonly to: number
  readonly aside: number
  readonly turn: number
  /** What it lies on at the end; `feet`: it does not, it runs on. */
  readonly lies: 'prone' | 'back' | 'feet'
  /** The wall's height its frames are made for. */
  readonly high: number
  /** How far past the wall's middle the hips are after so many seconds, and to the left of the way it came by. */
  readonly alongAt: Curve
  readonly asideAt: Curve
  /** The share of the wall's height that is under it then. */
  readonly topShareAt: Curve
}
type OverPlan = OverWallWay & { readonly keys: readonly OverKey[]; readonly times: readonly number[]; readonly rests: Rests; readonly lands: number; readonly turnAt: Curve }
const planOf = (keys: readonly OverKey[], rests: Rests, lands: number, lies: 'prone' | 'back'): OverPlan => {
  const times = keys.map(({ at }) => at)
  const last = keys[keys.length - 1]!
  const curve = (values: readonly number[]): Curve => curveThrough(times, values)
  return {
    keys, times, rests, lands, lies, high: OVER_WALL_HEIGHT, seconds: last.at, to: last.along, aside: last.aside, turn: (last.turn * Math.PI) / 180,
    alongAt: curve(keys.map(({ along }) => along)), asideAt: curve(keys.map(({ aside }) => aside)), topShareAt: curve(keys.map(({ top }) => top)), turnAt: curve(keys.map(({ turn }) => turn)),
  }
}
const PLANS = [planOf(OVER_KEYS, RESTS, OVER_LANDS, 'prone'), planOf(ROLL_KEYS, ROLL_RESTS, ROLL_LANDS, 'back')] as const
/** Up over the others heaped at it and down again, all of it on all fours (`undeadOverHeapOf`). */
const OVER_HEAP: OverWallWay = { seconds: UNDEAD_OVER_HEAP.seconds, to: UNDEAD_OVER_HEAP.to, aside: 0, turn: 0, lies: 'feet', high: UNDEAD_OVER_HEAP.high, alongAt: undeadOverHeapAt, asideAt: () => 0, topShareAt: undeadOverHeapTopAt }
/**
 * The ways over a low wall: 0 by itself, its own weight takes it down in a heap; 1 pushed by the ones behind, it rolls on over its head; 2 and 3 over the ones that lie heaped there, running on all fours, by the one arm and
 * by the other first.
 */
export const OVER_WALL_WAYS: readonly OverWallWay[] = [...PLANS, OVER_HEAP, OVER_HEAP]
/** How far past the wall's middle the hips are after `seconds`. */
export const overWallAlongAt = PLANS[0].alongAt
/** The same to the left of the way it came by. */
export const overWallAsideAt = PLANS[0].asideAt
/** Metres to lift the frame at `seconds` for a wall of `height`. */
export const overWallLiftAt = (seconds: number, height: number, way = 0): number => OVER_WALL_WAYS[way]!.topShareAt(seconds) * (height - OVER_WALL_WAYS[way]!.high)

/** The frames of the way over a wall of `OVER_WALL_HEIGHT`, the hips over the body's place, ending lying as `lying` lies (on its face, or on its back by the way that rolls: `OVER_WALL_WAYS`), turned by the way's `turn`. */
export const overWallFramesOf = (skeleton: Skeleton, standing: MixablePose, lying: MixablePose, samples = 101, way = 0): UndeadRiseFrames => {
  if (way >= PLANS.length) return undeadOverHeapOf(skeleton, standing, samples, way > PLANS.length)
  const { keys, times, rests: RESTING, lands, seconds: lasts, alongAt, topShareAt, turnAt } = PLANS[way]!
  const curveOf = (values: readonly number[]): Curve => curveThrough(times, values)
  const root = skeleton.index.get('pelvis')! * 3
  const poses = {
    stand: standing, raise: posedOf(skeleton, RAISE), meet: posedOf(skeleton, MEET), drape: posedOf(skeleton, DRAPE), lean: posedOf(skeleton, LEAN), over: posedOf(skeleton, OVER), tip: posedOf(skeleton, TIP), drag: posedOf(skeleton, DRAG), crash: posedOf(skeleton, CRASH), slump: posedOf(skeleton, SLUMP), dive: posedOf(skeleton, DIVE), round: posedOf(skeleton, ROUND), flop: posedOf(skeleton, FLOP), sprawl: withAngles(skeleton, lying, SPRAWL), prone: lying, back: lying,
  }
  const keyed = keys.map(({ pose }) => poses[pose])
  const secondsAt = (k: number): number => (k / (samples - 1)) * lasts
  const poseAt = posesThrough(skeleton, times, keyed)
  const highAt = curveOf(keys.map((key) => (key.pose === 'stand' || key.pose === 'prone' || key.pose === 'back' ? poses[key.pose].position[root + 1]! : key.up + key.top * OVER_WALL_HEIGHT)))
  const { volume } = groundOf(skeleton)
  const frames = Array.from({ length: samples }, (_, k) => {
    const seconds = secondsAt(k)
    const out = poseAt(seconds, highAt(seconds))
    const rests = smooth(shareOf(RESTING.settles, seconds)) * (1 - smooth(shareOf(RESTING.leaves, seconds)))
    if (rests > 0) {
      const over = overTopOf(volume, out, { along: alongAt(seconds), half: OVER_TOP, height: OVER_WALL_HEIGHT }, 1)
      if (Number.isFinite(over)) liftPose(out, out.position[root + 1]! - (over + GIVES) * rests)
    }
    // once its shoulders are down they stay down: as high as they carry it
    const landed = smooth(Math.min(1, Math.max(0, (seconds - lands) / 0.08)))
    liftPose(out, out.position[root + 1]! - (out.low < 0 ? out.low : out.low * landed))
    return out
  })
  // the one that rolls is as high as its round back carries it all the way
  if (way === 0) settleByWeight(skeleton, frames, (k) => {
    const since = smooth(Math.min(1, Math.max(0, (secondsAt(k) - OVER_WALL_DOWN + 0.1) / 0.16)))
    // the end is as the others lie: it is there already
    const until = 1 - smooth(Math.min(1, Math.max(0, (secondsAt(k) - lasts + 0.3) / 0.3)))
    const share = Math.min(since, until)
    return since > 0 ? { lies: share, pushes: 1, legs: share, arms: share, shins: 0 } : null
  })
  frames.forEach((frame, k) => {
    movePose(skeleton, frame, 0, 0, 0, (turnAt(secondsAt(k)) * Math.PI) / 180)
    movePose(skeleton, frame, -frame.position[root]!, 0, -frame.position[root + 2]!, 0)
  })
  keepOffWall(skeleton, frames, (k) => ({ along: alongAt(secondsAt(k)), half: OVER_HALF, height: OVER_WALL_HEIGHT + (1 - topShareAt(secondsAt(k))) * (OVER_CLEARS - OVER_WALL_HEIGHT) }))
  // with its legs where the wall lets them be, whatever is still in the air over the top comes down on it: once the trunk is past, the thighs carry it
  frames.forEach((frame, k) => {
    const seconds = secondsAt(k)
    const lies = smooth(shareOf(RESTING.settles, seconds)) * (1 - smooth(shareOf(RESTING.drops, seconds)))
    if (lies <= 0) return
    const over = overTopOf(volume, frame, { along: alongAt(seconds), half: OVER_TOP, height: OVER_WALL_HEIGHT })
    if (Number.isFinite(over) && over > TOUCHES) liftPose(frame, frame.position[root + 1]! - (over - TOUCHES) * lies)
  })
  return { frames, duration: lasts }
}

/** Seconds of the fall forward, and each pose of it. */
const FRONT_KEYS = [{ at: 0, pose: 'stand' }, { at: 0.34, pose: 'buckle' }, { at: 0.62, pose: 'knees' }, { at: 0.98, pose: 'topple' }, { at: 1.16, pose: 'prone' }, { at: 1.5, pose: 'prone' }] as const
/** The fall of a dead body onto its face, the hips over the body's place (the push that knocked it down carries it), ending as `prone` lies. */
export const undeadFrontFallOf = (skeleton: Skeleton, standing: MixablePose, prone: MixablePose, samplesPerSecond: number): UndeadRiseFrames => {
  const root = skeleton.index.get('pelvis')! * 3
  const poses = { stand: standing, buckle: posedOf(skeleton, BUCKLE), knees: posedOf(skeleton, KNEES), topple: posedOf(skeleton, TOPPLE), prone }
  const duration = FRONT_KEYS[FRONT_KEYS.length - 1]!.at
  const samples = Math.ceil(duration * samplesPerSecond)
  // one curve through all of them, each part a little after the hips: nothing stops it before the floor
  const poseAt = posesThrough(skeleton, FRONT_KEYS.map(({ at }) => at), FRONT_KEYS.map(({ pose }) => poses[pose]))
  const frames = Array.from({ length: samples }, (_, k) => poseAt((k / (samples - 1)) * duration, 0))
  evenFrames(skeleton, frames, Math.round(samplesPerSecond * 0.09), undefined, undefined, true)
  for (const frame of frames) movePose(skeleton, frame, -frame.position[root]!, 0, -frame.position[root + 2]!, 0)
  return { frames, duration }
}
