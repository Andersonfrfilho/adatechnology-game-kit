import { curveThrough, posedOf, posesThrough, withAngles } from './keyed-poses'
import type { Curve } from './keyed-poses'
import { liftPose, movePose } from './pose-mix'
import type { MixablePose } from './pose-mix'
import type { Skeleton } from './skeleton'
import type { UndeadRiseFrames } from './undead-ground'
import { limpOnFloor } from './undead-rest'
import type { LyingPoses } from './undead-roll'

/**
 * How a dead body goes down when a round switches it off where it stands: a bullet hardly moves 75 kg, so it is not thrown back, it gives way. Which joint gives first says where it ends: the
 * knees, and it kneels a moment and tips over them; the ankles, and it comes down like a plank on its face; the hips, and it sits and falls back; one leg, and it winds down round it. No two next
 * to each other are the same one (the crowd deals them), and each has its own turn and its own heap of limbs at the end.
 * Design values, no source: made to read as strings cut.
 */

type Angles = Readonly<Record<string, number>>
type Lies = keyof LyingPoses
/** `along` metres forward it has gone by the end of the key. */
type Key = { readonly at: number; readonly along: number; readonly pose: Angles | 'stand' | 'lying' }
/** `turn` degrees it has wound round by the end; `heap`: what its limbs do lying there, on top of the pose of that side. */
type Drop = { readonly lies: Lies; readonly turn: number; readonly heap: Angles; readonly keys: readonly Key[] }

/** The left and the right of a pose changed over. */
const ONE_SIDED = /\.(lateralFlexion|twist)$/
const mirrorOf = (angles: Angles): Angles =>
  Object.fromEntries(Object.entries(angles).map(([name, value]) => [name.replace(/^(\w+?)(L|R)(?=\.|$)/, (_, joint: string, side: string) => joint + (side === 'L' ? 'R' : 'L')), ONE_SIDED.test(name) ? -value : value]))
const mirrored = ({ lies, turn, heap, keys }: Drop): Drop => ({
  lies: lies === 'left' ? 'right' : lies === 'right' ? 'left' : lies, turn: -turn, heap: mirrorOf(heap),
  keys: keys.map((key) => (typeof key.pose === 'string' ? key : { ...key, pose: mirrorOf(key.pose) })),
})

/** Both knees go, the trunk still over them, the head already hanging. */
const KNEES_GO: Angles = { 'pelvis.flexion': 4, 'hipL.flexion': 38, 'hipR.flexion': 30, 'hip.abduction': 7, kneeL: 72, kneeR: 60, 'ankle.dorsiflexion': 22, 'lumbar.flexion': 12, 'thoracic.flexion': 14, 'neck.flexion': 30, 'neck.lateralFlexion': 8, 'shoulderL.flexion': 10, 'shoulderR.flexion': 4, 'shoulder.abduction': 12, 'elbowL.flexion': 16, 'elbowR.flexion': 26 }
/** Up on its knees with nothing holding it there. */
const KNEELING: Angles = { 'pelvis.flexion': 12, 'hipL.flexion': 22, 'hipR.flexion': 14, 'hip.abduction': 9, kneeL: 102, kneeR: 96, 'ankle.dorsiflexion': -34, 'lumbar.flexion': 20, 'thoracic.flexion': 22, 'neck.flexion': 42, 'neck.lateralFlexion': 14, 'shoulderL.flexion': 12, 'shoulderR.flexion': 6, 'shoulder.abduction': 9, 'elbowL.flexion': 12, 'elbowR.flexion': 20 }
/** Over its knees, the face going first. */
const OVER_KNEES: Angles = { 'pelvis.flexion': 52, 'hipL.flexion': 30, 'hipR.flexion': 18, 'hip.abduction': 10, kneeL: 84, kneeR: 72, 'ankle.dorsiflexion': -36, 'lumbar.flexion': 18, 'thoracic.flexion': 16, 'neck.flexion': 24, 'neck.lateralFlexion': 16, 'shoulderL.flexion': 34, 'shoulderR.flexion': 14, 'shoulderL.abduction': 22, 'shoulderR.abduction': 14, 'elbowL.flexion': 30, 'elbowR.flexion': 18 }
/** The ankles go: straight, leaning past its feet. */
const LEANS: Angles = { 'pelvis.flexion': 22, 'hipL.flexion': 14, 'hipR.flexion': 4, 'hip.abduction': 5, kneeL: 20, kneeR: 10, 'ankle.dorsiflexion': 16, 'lumbar.flexion': 6, 'thoracic.flexion': 10, 'neck.flexion': 26, 'shoulderL.flexion': 22, 'shoulderR.flexion': 14, 'shoulder.abduction': 10, 'elbowL.flexion': 14, 'elbowR.flexion': 26 }
const PLANK: Angles = { 'pelvis.flexion': 60, 'hipL.flexion': 14, 'hipR.flexion': 2, 'hip.abduction': 7, kneeL: 30, kneeR: 16, 'ankle.dorsiflexion': -16, 'lumbar.flexion': 4, 'thoracic.flexion': 4, 'neck.flexion': 10, 'neck.twist': 24, 'shoulderL.flexion': 52, 'shoulderR.flexion': 26, 'shoulderL.abduction': 26, 'shoulderR.abduction': 16, 'elbowL.flexion': 34, 'elbowR.flexion': 24 }
/** The hips go: it sits down where it stood and tips back over its seat. */
const SEAT_GOES: Angles = { 'pelvis.flexion': -10, 'hipL.flexion': 66, 'hipR.flexion': 54, 'hip.abduction': 12, kneeL: 88, kneeR: 74, 'ankle.dorsiflexion': 20, 'lumbar.flexion': 22, 'thoracic.flexion': 22, 'neck.flexion': 34, 'shoulderL.flexion': 34, 'shoulderR.flexion': 22, 'shoulder.abduction': 14, 'elbowL.flexion': 22, 'elbowR.flexion': 32 }
const SAT: Angles = { 'pelvis.flexion': -34, 'hipL.flexion': 72, 'hipR.flexion': 62, 'hip.abduction': 20, kneeL: 92, kneeR: 70, 'ankle.dorsiflexion': 0, 'lumbar.flexion': 26, 'thoracic.flexion': 26, 'neck.flexion': 38, 'neck.lateralFlexion': -12, 'shoulderL.flexion': 22, 'shoulderR.flexion': 12, 'shoulder.abduction': 20, 'elbowL.flexion': 20, 'elbowR.flexion': 30 }
const TIPS_BACK: Angles = { 'pelvis.flexion': -66, 'hipL.flexion': 58, 'hipR.flexion': 44, 'hip.abduction': 24, kneeL: 88, kneeR: 58, 'ankle.dorsiflexion': -8, 'lumbar.flexion': 14, 'thoracic.flexion': 12, 'neck.flexion': 26, 'neck.lateralFlexion': -16, 'shoulderL.flexion': 38, 'shoulderR.flexion': 24, 'shoulderL.abduction': 44, 'shoulderR.abduction': 32, 'elbowL.flexion': 26, 'elbowR.flexion': 40 }
/** The left leg goes: it winds down round it. */
const LEG_GOES: Angles = { 'pelvis.flexion': 6, 'pelvis.lateralFlexion': 18, 'hipL.flexion': 52, 'hipR.flexion': 18, 'hip.abduction': 8, kneeL: 82, kneeR: 34, 'ankle.dorsiflexion': 18, 'lumbar.lateralFlexion': 8, 'thoracic.flexion': 14, 'neck.flexion': 26, 'neck.lateralFlexion': 14, 'shoulderL.flexion': 18, 'shoulderR.flexion': 28, 'shoulderL.abduction': 10, 'shoulderR.abduction': 26, 'elbowL.flexion': 24, 'elbowR.flexion': 18 }
const WINDS: Angles = { 'pelvis.flexion': 10, 'pelvis.lateralFlexion': 52, 'hipL.flexion': 58, 'hipR.flexion': 34, 'hip.abduction': 8, kneeL: 88, kneeR: 58, 'ankle.dorsiflexion': -8, 'lumbar.lateralFlexion': 10, 'thoracic.flexion': 16, 'neck.flexion': 24, 'neck.lateralFlexion': 20, 'shoulderL.flexion': 48, 'shoulderR.flexion': 38, 'shoulderL.abduction': 10, 'shoulderR.abduction': 30, 'elbowL.flexion': 50, 'elbowR.flexion': 34 }
/** Kneeling it goes over to its left. */
const OFF_KNEES: Angles = { 'pelvis.flexion': 12, 'pelvis.lateralFlexion': 48, 'hipL.flexion': 40, 'hipR.flexion': 26, 'hip.abduction': 8, kneeL: 98, kneeR: 84, 'ankle.dorsiflexion': -30, 'lumbar.lateralFlexion': 8, 'thoracic.flexion': 18, 'neck.flexion': 30, 'neck.lateralFlexion': 22, 'shoulderL.flexion': 40, 'shoulderR.flexion': 22, 'shoulder.abduction': 10, 'elbowL.flexion': 40, 'elbowR.flexion': 30 }
/** Straight back, the heels where they were. */
const HEELS: Angles = { 'pelvis.flexion': -26, 'hipL.flexion': 22, 'hipR.flexion': 34, 'hip.abduction': 7, kneeL: 26, kneeR: 44, 'ankle.dorsiflexion': -6, 'lumbar.flexion': 8, 'thoracic.flexion': 10, 'neck.flexion': 18, 'shoulderL.flexion': 40, 'shoulderR.flexion': 26, 'shoulder.abduction': 22, 'elbowL.flexion': 18, 'elbowR.flexion': 30 }
const BACKWARDS: Angles = { 'pelvis.flexion': -62, 'hipL.flexion': 26, 'hipR.flexion': 44, 'hip.abduction': 10, kneeL: 30, kneeR: 58, 'ankle.dorsiflexion': -14, 'lumbar.flexion': 8, 'thoracic.flexion': 8, 'neck.flexion': 16, 'neck.twist': 12, 'shoulderL.flexion': 58, 'shoulderR.flexion': 34, 'shoulderL.abduction': 42, 'shoulderR.abduction': 34, 'elbowL.flexion': 24, 'elbowR.flexion': 46 }

const lying = (at: number, along: number): readonly Key[] => [{ at, along, pose: 'lying' }, { at: at + 0.22, along, pose: 'lying' }]
const KNEES_THEN_FACE: Drop = {
  lies: 'prone', turn: 18, heap: { 'hipL.abduction': 26, 'hipR.abduction': 4, 'neck.twist': -52 },
  keys: [{ at: 0, along: 0, pose: 'stand' }, { at: 0.26, along: 0.06, pose: KNEES_GO }, { at: 0.5, along: 0.14, pose: KNEELING }, { at: 0.78, along: 0.3, pose: OVER_KNEES }, ...lying(1.08, 0.52)],
}
const ON_ITS_FACE: Drop = {
  lies: 'prone', turn: -12, heap: { 'hipR.abduction': 16, 'hipL.abduction': 12, 'shoulderL.flexion': 152, 'shoulderL.abduction': 14, 'elbowL.flexion': 22 },
  keys: [{ at: 0, along: 0, pose: 'stand' }, { at: 0.3, along: 0.14, pose: LEANS }, { at: 0.58, along: 0.5, pose: PLANK }, ...lying(0.82, 0.78)],
}
const SITS: Drop = {
  lies: 'back', turn: 24, heap: { 'hipL.flexion': 22, 'hipL.abduction': 34, 'hipL.internalRotation': -42, 'kneeL.flexion': 72, 'shoulderL.abduction': 62, 'elbowL.flexion': 58 },
  keys: [{ at: 0, along: 0, pose: 'stand' }, { at: 0.28, along: -0.06, pose: SEAT_GOES }, { at: 0.52, along: -0.14, pose: SAT }, { at: 0.8, along: -0.22, pose: TIPS_BACK }, ...lying(1.12, -0.3)],
}
const WINDS_DOWN: Drop = {
  lies: 'left', turn: 62, heap: { 'hipR.flexion': 48, 'kneeR.flexion': 66, 'hipL.flexion': 18, 'kneeL.flexion': 38 },
  keys: [{ at: 0, along: 0, pose: 'stand' }, { at: 0.28, along: 0.04, pose: LEG_GOES }, { at: 0.58, along: 0.1, pose: WINDS }, ...lying(0.9, 0.16)],
}
const KNEES_THEN_SIDE: Drop = {
  lies: 'left', turn: -20, heap: { 'hipL.flexion': 42, 'kneeL.flexion': 94, 'hipR.flexion': 26, 'kneeR.flexion': 78 },
  keys: [{ at: 0, along: 0, pose: 'stand' }, { at: 0.26, along: 0.05, pose: KNEES_GO }, { at: 0.54, along: 0.1, pose: KNEELING }, { at: 0.86, along: 0.12, pose: OFF_KNEES }, ...lying(1.16, 0.14)],
}
const GOES_BACK: Drop = {
  lies: 'back', turn: -36, heap: { 'shoulderR.abduction': 70, 'elbowR.flexion': 40, 'hipR.flexion': 14, 'kneeR.flexion': 40 },
  keys: [{ at: 0, along: 0, pose: 'stand' }, { at: 0.3, along: -0.16, pose: HEELS }, { at: 0.56, along: -0.42, pose: BACKWARDS }, ...lying(0.84, -0.6)],
}

const DROPS: readonly Drop[] = [KNEES_THEN_FACE, ON_ITS_FACE, SITS, WINDS_DOWN, KNEES_THEN_SIDE, GOES_BACK].flatMap((drop) => [drop, mirrored(drop)])

export type UndeadDrop = {
  readonly seconds: number
  /** The second its trunk is on the floor at. */
  readonly down: number
  /** The way the metres of `alongAt` go: 1, the way it faces (a drop backwards has them negative). */
  readonly ahead: 1
  readonly lies: Lies
  /** How far it has wound round when it lies there (radians). */
  readonly turn: number
  readonly alongAt: Curve
}
/** The ways down, each one followed by its mirror. */
export const UNDEAD_DROPS: readonly UndeadDrop[] = DROPS.map(({ lies, turn, keys }) => ({
  seconds: keys[keys.length - 1]!.at, down: keys[keys.length - 2]!.at, ahead: 1, lies, turn: (turn * Math.PI) / 180, alongAt: curveThrough(keys.map(({ at }) => at), keys.map(({ along }) => along)),
}))

/** The frames of drop `n` of `UNDEAD_DROPS`, the hips over the body's place, from `standing` to its own heap on the floor. */
export const undeadDropFramesOf = (skeleton: Skeleton, standing: MixablePose, lyingPoses: LyingPoses, n: number, samplesPerSecond: number): UndeadRiseFrames => {
  const { lies, heap, keys } = DROPS[n]!
  const { seconds, down, turn } = UNDEAD_DROPS[n]!
  const root = skeleton.index.get('pelvis')! * 3
  const rest = limpOnFloor(skeleton, withAngles(skeleton, lyingPoses[lies], heap))
  const poseAt = posesThrough(skeleton, keys.map(({ at }) => at), keys.map(({ pose }) => (pose === 'stand' ? standing : pose === 'lying' ? rest : posedOf(skeleton, pose))))
  const turnAt = curveThrough([0, down, seconds], [0, turn, turn])
  const samples = Math.ceil(seconds * samplesPerSecond) + 1
  const frames = Array.from({ length: samples }, (_, k) => {
    const at = (k / (samples - 1)) * seconds
    const out = poseAt(at, standing.position[root + 1]!)
    liftPose(out, out.position[root + 1]! - out.low)
    movePose(skeleton, out, -out.position[root]!, 0, -out.position[root + 2]!, 0)
    movePose(skeleton, out, 0, 0, 0, turnAt(at))
    return out
  })
  return { frames, duration: seconds }
}
