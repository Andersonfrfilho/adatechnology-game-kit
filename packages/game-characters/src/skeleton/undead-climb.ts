import type { MixablePose } from './pose-mix'
import type { Skeleton } from './skeleton'
import { stepMoveOf } from './step-move'
import type { StepKey, StepMove } from './step-move'

/**
 * The dead against a wall too high for them, one on the back of another. None of them climbs as somebody would who knows how: they go at what is over the wall, and those under them are what they stand on.
 *
 * `crushed`: at the bottom, on one knee and folded against the wall under the others' feet, and still shoving. `reaches`: on its feet against the wall, the arms up it, one hand after the other scraping at it, a knee looking for a hold
 * that is not there. `scrambles`: up over the backs of the others on all fours, the arm and the leg of opposite sides (the order of a creeping child, `ground/crawl.ts`).
 *
 * Design values, no source: made for the eye after the crowds that run over one another in the films, drawn in strips (`tools/body-clips`).
 */
export type UndeadClimb = 'crushed' | 'reaches' | 'scrambles'

type Numbers = readonly number[]
/** Keys of a cycle from one row of numbers a moment, in the order of `names`; the first is also the last. */
const cycle = (part: StepKey['part'], seconds: number, names: readonly string[], rows: readonly (readonly [share: number, ...Numbers])[]): StepKey[] =>
  [...rows, [1, ...rows[0]!.slice(1)] as const].map(([share, ...values]) => ({ at: share! * seconds, part, angles: Object.fromEntries(names.map((name, n) => [name, values[n]!])) }))
const TRUNK = ['pelvis.flexion', 'lumbar.flexion', 'thoracic.flexion', 'thoracic.twist', 'thoracic.lateralFlexion']
const HEAD = ['neck.flexion', 'neck.twist', 'neck.lateralFlexion', 'head.flexion', 'jaw.opening']
const ARMS = ['shoulderL.flexion', 'shoulderL.abduction', 'elbowL.flexion', 'wristL.flexion', 'shoulderR.flexion', 'shoulderR.abduction', 'elbowR.flexion', 'wristR.flexion']

const SECONDS: Readonly<Record<UndeadClimb, number>> = { crushed: 2.6, reaches: 1.7, scrambles: 0.95 }
const still = (): number => 0
const MOVES: Readonly<Record<UndeadClimb, StepMove>> = {
  crushed: {
    seconds: SECONDS.crushed,
    alongAt: still,
    hips: [[0, 0.54], [0.7, 0.525], [1.3, 0.56], [1.9, 0.53], [2.6, 0.54]],
    // one foot before it; the other knee on the floor, the foot laid on its back behind
    left: [[0, 0.4, 0, 0], [1.3, 0.4, 0, 0], [2.6, 0.4, 0, 0]],
    right: [[0, -0.43, 0.045, 138], [1.3, -0.43, 0.045, 134], [2.6, -0.43, 0.045, 138]],
    keys: [
      ...cycle('trunk', SECONDS.crushed, TRUNK, [[0, 28, 30, 24, 8, 6], [0.3, 31, 34, 28, -4, 9], [0.5, 23, 25, 18, 10, -4], [0.74, 30, 32, 26, 4, 4]]),
      ...cycle('head', SECONDS.crushed, HEAD, [[0, 8, 30, 14, 4, 12], [0.3, 16, 36, 18, 8, 6], [0.52, -14, 22, 8, -8, 30], [0.76, 12, 34, 16, 6, 10]]),
      ...cycle('arms', SECONDS.crushed, ARMS, [[0, 118, 24, 74, -38, 92, 30, 96, -44], [0.3, 110, 26, 92, -44, 86, 32, 108, -48], [0.5, 132, 20, 52, -30, 108, 26, 78, -40], [0.76, 114, 25, 84, -42, 88, 32, 102, -46]]),
    ],
  },
  reaches: {
    seconds: SECONDS.reaches,
    alongAt: still,
    hips: [[0, 0.9], [0.35, 0.95], [0.85, 0.88], [1.2, 0.94], [1.7, 0.9]],
    left: [[0, -0.3, 0, 22], [0.5, -0.3, 0, 36], [0.85, -0.3, 0, 22], [1.05, 0.02, 0.2, 36], [1.25, 0.2, 0.34, 16], [1.42, 0.16, 0.22, 10], [1.58, -0.2, 0.06, 30], [1.7, -0.3, 0, 22]],
    right: [[0, -0.22, 0, 18], [0.18, 0.06, 0.2, 34], [0.38, 0.2, 0.38, 14], [0.56, 0.17, 0.24, 8], [0.74, -0.14, 0.06, 26], [0.85, -0.22, 0, 18], [1.25, -0.22, 0, 34], [1.7, -0.22, 0, 18]],
    keys: [
      ...cycle('trunk', SECONDS.reaches, TRUNK, [[0, 26, 6, 0, 10, 5], [0.25, 19, 0, -5, 16, 8], [0.5, 28, 8, 1, -8, -4], [0.75, 20, 1, -5, -15, -8]]),
      ...cycle('head', SECONDS.reaches, HEAD, [[0, -22, 4, -6, -12, 30], [0.25, -29, -6, -10, -14, 32], [0.5, -18, 2, 6, -10, 22], [0.75, -28, 8, 12, -14, 31]]),
      // one hand gets as high as it can as the other scrapes down
      ...cycle('arms', SECONDS.reaches, ARMS, [[0, 126, 14, 44, -44, 112, 20, 62, -48], [0.25, 156, 10, 12, -34, 96, 24, 84, -54], [0.5, 128, 18, 40, -50, 124, 14, 48, -42], [0.75, 98, 26, 82, -56, 154, 12, 14, -32]]),
    ],
  },
  scrambles: {
    seconds: SECONDS.scrambles,
    alongAt: still,
    hips: [[0, 0.71], [0.24, 0.76], [0.475, 0.7], [0.71, 0.76], [0.95, 0.71]],
    left: [[0, 0.3, 0.16, 14], [0.24, 0.06, 0.07, 20], [0.475, -0.42, 0, 42], [0.6, -0.36, 0.08, 56], [0.76, 0.08, 0.2, 40], [0.88, 0.3, 0.22, 14], [0.95, 0.3, 0.16, 14]],
    right: [[0, -0.42, 0, 42], [0.125, -0.36, 0.08, 56], [0.285, 0.08, 0.2, 40], [0.405, 0.3, 0.22, 14], [0.475, 0.3, 0.16, 14], [0.715, 0.06, 0.07, 20], [0.95, -0.42, 0, 42]],
    keys: [
      ...cycle('trunk', SECONDS.scrambles, TRUNK, [[0, 54, 12, 8, 14, 8], [0.25, 50, 8, 4, 2, 2], [0.5, 54, 12, 8, -14, -8], [0.75, 50, 8, 4, -2, -2]]),
      ...cycle('head', SECONDS.scrambles, HEAD, [[0, -29, -8, -6, -14, 27], [0.25, -27, -2, 2, -12, 32], [0.5, -29, 8, 8, -14, 25], [0.75, -27, 2, 0, -12, 32]]),
      ...cycle('arms', SECONDS.scrambles, ARMS, [[0, 72, 20, 40, -50, 138, 16, 18, -40], [0.25, 108, 26, 84, 10, 106, 18, 24, -50], [0.5, 136, 16, 20, -40, 70, 22, 42, -50], [0.75, 104, 18, 26, -50, 106, 28, 86, 8]]),
    ],
  },
}

/** The cycle of `climb`, the hips over the body's place and the feet from its floor up; `isMirrored`: its left is its right. */
export const undeadClimbOf = (skeleton: Skeleton, climb: UndeadClimb, samplesPerSecond = 30, isMirrored = false): { readonly frames: readonly MixablePose[]; readonly duration: number } =>
  stepMoveOf(skeleton, { ...MOVES[climb], isCyclic: true, isOnBall: true, isLooseArmed: true }, samplesPerSecond, isMirrored)
