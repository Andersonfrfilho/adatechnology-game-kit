import { curveThrough } from './keyed-poses'
import type { MixablePose } from './pose-mix'
import { poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'
import { stepMoveOf } from './step-move'
import type { StepKey, StepMove } from './step-move'
import { WALL_HALF } from './wall-clearance'
import { WALL_GRIP, createLimbAim, wallHoldOf } from './wall-hold'

/**
 * The dead against a wall too high for them, one on the back of another. None of them climbs as somebody would who knows how: they go at what is over the wall, and those under them are what they stand on.
 *
 * `crushed`: at the bottom, on one knee and folded against the wall under the others' feet, and still shoving. `reaches`: on its feet against the wall, the arms up it, one hand after the other scraping at it, a knee looking for a hold
 * that is not there. `scrambles`: up over the backs of the others on all fours, the arm and the leg of opposite sides (the order of a creeping child, `ground/crawl.ts`).
 * `clings`, `clutches`: pressed between the others of a tower, its weight on the ones before it, an arm round one of them and the other hooked lower; the second folded up in less room, its knees in their backs.
 * `clambers`: up over those, hand over hand, a foot on a hip or a shoulder of each.
 * `hauls`: the top of the wall in its hands, up by them and by what its feet find on it, until it has its chest over it (`UNDEAD_HAUL`); once, not round and round.
 *
 * Design values, no source: made for the eye after the crowds that run over one another in the films, drawn in strips (`tools/body-clips`).
 */
export type UndeadClimb = 'crushed' | 'reaches' | 'scrambles' | 'hauls' | 'clings' | 'clutches' | 'clambers'

/** How high the top of a wall is over the feet of one that gets hold of it, and once its chest is over it (m), how fast it goes up (m/s), the seconds its hands take to the top first (nothing holds it up before), and how far its hips are from the middle of the wall (m). */
export const UNDEAD_HAUL = { from: 1.5, to: 1.05, pace: 1.1, grips: 0.3, before: 0.55 } as const
const HAUL_SECONDS = (UNDEAD_HAUL.from - UNDEAD_HAUL.to) / UNDEAD_HAUL.pace
/** How high the top is over its feet `seconds` into it. */
const topAt = (seconds: number): number => UNDEAD_HAUL.from - UNDEAD_HAUL.pace * Math.min(HAUL_SECONDS, seconds)

type Numbers = readonly number[]
/** Keys of a cycle from one row of numbers a moment, in the order of `names`; the first is also the last. */
const cycle = (part: StepKey['part'], seconds: number, names: readonly string[], rows: readonly (readonly [share: number, ...Numbers])[]): StepKey[] =>
  [...rows, [1, ...rows[0]!.slice(1)] as const].map(([share, ...values]) => ({ at: share! * seconds, part, angles: Object.fromEntries(names.map((name, n) => [name, values[n]!])) }))
const TRUNK = ['pelvis.flexion', 'lumbar.flexion', 'thoracic.flexion', 'thoracic.twist', 'thoracic.lateralFlexion']
const HEAD = ['neck.flexion', 'neck.twist', 'neck.lateralFlexion', 'head.flexion', 'jaw.opening']
const ARMS = ['shoulderL.flexion', 'shoulderL.abduction', 'elbowL.flexion', 'wristL.flexion', 'shoulderR.flexion', 'shoulderR.abduction', 'elbowR.flexion', 'wristR.flexion']

const SECONDS: Readonly<Record<UndeadClimb, number>> = { crushed: 2.6, reaches: 1.7, scrambles: 0.95, hauls: HAUL_SECONDS, clings: 2.3, clutches: 1.9, clambers: 0.8 }
const still = (): number => 0
/** An arm that holds on to the top of the wall, before it is turned to where that is: the palm down, the fingers closed on it. */
const GRIPPING: Readonly<Record<string, number>> = Object.fromEntries(['L', 'R'].flatMap((side) => [
  [`shoulder${side}.flexion`, 80], [`shoulder${side}.abduction`, 30], [`elbow${side}.flexion`, 95], [`forearm${side}.pronation`, 78], [`wrist${side}.flexion`, 65],
  ...['index', 'middle', 'ring', 'little'].flatMap((finger) => [[`${finger}MCP${side}.flexion`, 14], [`${finger}PIP${side}.flexion`, 22]]),
]))
/** Fingers shut on cloth and flesh, all the way through: no hand of a tower is held open. */
const CLUTCHING: Readonly<Record<string, number>> = Object.fromEntries(['L', 'R'].flatMap((side) => ['index', 'middle', 'ring', 'little'].flatMap((finger, n) => [[`${finger}MCP${side}.flexion`, 42 + n * 5], [`${finger}PIP${side}.flexion`, 58 + n * 4]])))
const clutching = (keys: readonly StepKey[]): StepKey[] => keys.map((key) => ({ ...key, angles: { ...key.angles, ...CLUTCHING } }))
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
  clings: {
    seconds: SECONDS.clings,
    alongAt: still,
    hips: [[0, 0.84], [0.5, 0.87], [1.15, 0.82], [1.7, 0.86], [2.3, 0.84]],
    // one foot low behind it, the other knee up between the ones before it; it slips, and finds its hold again
    left: [[0, 0.02, 0.3, 18], [1.05, 0.02, 0.3, 22], [1.25, -0.06, 0.2, 34], [1.5, 0.03, 0.34, 14], [2.3, 0.02, 0.3, 18]],
    right: [[0, -0.4, 0.02, 34], [0.6, -0.4, 0.02, 42], [1.4, -0.4, 0.02, 30], [2.3, -0.4, 0.02, 34]],
    keys: [
      ...cycle('trunk', SECONDS.clings, TRUNK, [[0, 28, 8, 8, 16, 10], [0.28, 23, 4, 4, 22, 14], [0.52, 31, 12, 12, 8, 4], [0.77, 25, 6, 6, 18, 12]]),
      ...cycle('head', SECONDS.clings, HEAD, [[0, -8, 34, 14, -4, 20], [0.22, -20, 26, 8, -12, 34], [0.5, -4, 40, 18, 0, 12], [0.74, -24, 18, 4, -14, 36]]),
      ...clutching(cycle('arms', SECONDS.clings, ARMS, [[0, 128, 34, 78, 34, 74, 46, 102, 30], [0.25, 138, 28, 62, 26, 66, 52, 112, 36], [0.55, 122, 40, 88, 40, 84, 40, 90, 22], [0.8, 134, 30, 70, 28, 70, 48, 106, 34]])),
    ],
  },
  clutches: {
    seconds: SECONDS.clutches,
    alongAt: still,
    hips: [[0, 0.66], [0.45, 0.69], [0.95, 0.64], [1.45, 0.68], [1.9, 0.66]],
    left: [[0, -0.18, 0.04, 36], [0.95, -0.18, 0.04, 28], [1.9, -0.18, 0.04, 36]],
    right: [[0, 0.1, 0.24, 20], [0.5, 0.1, 0.24, 26], [0.7, 0.02, 0.16, 36], [0.95, 0.11, 0.27, 14], [1.9, 0.1, 0.24, 20]],
    keys: [
      ...cycle('trunk', SECONDS.clutches, TRUNK, [[0, 31, 14, 10, -18, -12], [0.3, 26, 9, 5, -24, -8], [0.55, 34, 17, 14, -10, -15], [0.8, 28, 11, 7, -20, -9]]),
      ...cycle('head', SECONDS.clutches, HEAD, [[0, -26, -22, -10, -14, 30], [0.26, -14, -34, -16, -6, 14], [0.52, -30, -12, -4, -16, 38], [0.78, -18, -30, -14, -8, 20]]),
      ...clutching(cycle('arms', SECONDS.clutches, ARMS, [[0, 58, 54, 116, 34, 142, 26, 66, 30], [0.27, 66, 46, 104, 26, 132, 32, 80, 38], [0.5, 52, 58, 122, 38, 148, 22, 54, 24], [0.76, 62, 50, 110, 30, 136, 30, 74, 34]])),
    ],
  },
  clambers: {
    seconds: SECONDS.clambers,
    alongAt: still,
    hips: [[0, 0.78], [0.2, 0.84], [0.4, 0.78], [0.6, 0.84], [0.8, 0.78]],
    // a foot is put high, and pushed down under it as the body goes up
    left: [[0, 0.1, 0.46, 12], [0.2, 0, 0.26, 22], [0.4, -0.26, 0.02, 44], [0.52, -0.28, 0.1, 60], [0.68, -0.06, 0.38, 40], [0.8, 0.1, 0.46, 12]],
    right: [[0, -0.26, 0.02, 44], [0.12, -0.28, 0.1, 60], [0.28, -0.06, 0.38, 40], [0.4, 0.1, 0.46, 12], [0.6, 0, 0.26, 22], [0.8, -0.26, 0.02, 44]],
    keys: [
      ...cycle('trunk', SECONDS.clambers, TRUNK, [[0, 29, 6, 3, -14, -12], [0.25, 25, 3, 0, -2, -2], [0.5, 29, 6, 3, 14, 12], [0.75, 25, 3, 0, 2, 2]]),
      ...cycle('head', SECONDS.clambers, HEAD, [[0, -30, 8, 6, -14, 28], [0.25, -27, 2, 0, -12, 34], [0.5, -30, -8, -6, -14, 26], [0.75, -27, -2, 0, -12, 34]]),
      // the arm of the other side from the foot that is high is the one that pulls
      ...clutching(cycle('arms', SECONDS.clambers, ARMS, [[0, 74, 34, 108, 20, 156, 16, 22, 10], [0.25, 104, 24, 92, -10, 124, 22, 62, 26], [0.5, 154, 18, 24, 10, 72, 36, 110, 20], [0.75, 122, 24, 64, 26, 106, 22, 90, -10]])),
    ],
  },
  // (where its hands and its feet are on the wall says the rest: `onWall`)
  hauls: {
    seconds: HAUL_SECONDS,
    alongAt: still,
    // it hangs, and comes up by more than its feet do
    hips: [[0, 0.97], [0.5 * HAUL_SECONDS, 0.95], [HAUL_SECONDS, 0.97]],
    left: [[0, 0.2, 0.3, 0], [HAUL_SECONDS, 0.2, 0.3, 0]],
    right: [[0, 0.2, 0.1, 0], [HAUL_SECONDS, 0.2, 0.1, 0]],
    keys: [
      // one shoulder is pulled up to the hands ahead of the other
      { at: 0, part: 'trunk', angles: { 'pelvis.flexion': 14, 'lumbar.flexion': 4, 'thoracic.flexion': -2, 'thoracic.twist': 4, 'lumbar.lateralFlexion': 0, 'thoracic.lateralFlexion': 2, 'clavicleL.elevation': 24, 'clavicleR.elevation': 26, 'clavicleL.protraction': 12, 'clavicleR.protraction': 12 } },
      { at: 0.4 * HAUL_SECONDS, part: 'trunk', angles: { 'pelvis.flexion': 14, 'lumbar.flexion': 8, 'thoracic.flexion': 3, 'thoracic.twist': -8, 'lumbar.lateralFlexion': -7, 'thoracic.lateralFlexion': -9, 'clavicleL.elevation': 8, 'clavicleR.elevation': 20, 'clavicleL.protraction': 4, 'clavicleR.protraction': 10 } },
      { at: HAUL_SECONDS, part: 'trunk', angles: { 'pelvis.flexion': 15, 'lumbar.flexion': 9, 'thoracic.flexion': 7, 'thoracic.twist': 5, 'lumbar.lateralFlexion': 3, 'thoracic.lateralFlexion': 4, 'clavicleL.elevation': 6, 'clavicleR.elevation': 8, 'clavicleL.protraction': 6, 'clavicleR.protraction': 4 } },
      { at: 0, part: 'head', angles: { 'neck.flexion': -24, 'neck.twist': -6, 'neck.lateralFlexion': -6, 'head.flexion': -12, 'jaw.opening': 26 } },
      { at: HAUL_SECONDS, part: 'head', angles: { 'neck.flexion': -28, 'neck.twist': 7, 'neck.lateralFlexion': 7, 'head.flexion': -14, 'jaw.opening': 31 } },
      { at: 0, part: 'arms', angles: GRIPPING },
      { at: HAUL_SECONDS, part: 'arms', angles: GRIPPING },
    ],
  },
}

/** Up the wall: how far each hand holds outside its shoulder (m), and how far to the side its elbow goes (degrees from straight down and back, by the share of the time), first of the arm that pulls ahead. */
const HANDS = [{ out: 0.02, elbow: [[0, 30], [0.5, 62], [1, 40]] }, { out: 0.06, elbow: [[0, 38], [0.5, 30], [1, 58]] }] as const
/**
 * Its feet on the face: from when to when each pushes on one point of it (shares of the time) and how high that is over where its feet were (m); before and after, it scrapes up the face from or to another height, off it by `off` at most.
 * `out`: how far it is to its side; its toes are bent up the face, the knees out past the hips (m).
 */
const FEET = [{ from: 0, to: 0.62, high: 0.32, next: 0.68, out: 0.16 }, { from: 0.44, to: 1, high: 0.48, next: 0.14, out: 0.19 }] as const
const FACE = { off: 0.04, toes: 60, flesh: 0.037, kneeOut: 0.25, ankle: 0.07, flat: 0.4, kneeUnder: 0.1, kneeAhead: 0.25 } as const
/** How high the hips of the body are that these are written for (m). */
const HIPS_HIGH = 0.94
/** Steps of a solve, which goes on from the one before, and how many go before the first frame. */
const [STEPS, BEFORE] = [14, 24]
/** What is left from one solve to the next of a wrist bent to its side and of a hip turned out: no joint hangs on its end that has another way. */
const EASED = { wrist: 0.8, hip: 0.85 } as const
const easeOf = (t: number): number => t * t * (3 - 2 * t)

/** Puts the hands of `frames` on the top of the wall, each on one place of it all the way, and the feet on its face. In place. */
const onWall = (skeleton: Skeleton, frames: readonly MixablePose[], samplesPerSecond: number, isMirrored: boolean): void => {
  const hold = wallHoldOf(skeleton)
  const aim = createLimbAim()
  const hip = new Float64Array(3)
  const before = new Float64Array(skeleton.poseSize)
  const sides = (isMirrored ? ['R', 'L'] : ['L', 'R']) as readonly ['L' | 'R', 'L' | 'R']
  const jointOf = (name: string): number => skeleton.index.get(name)!
  const [left, right] = [jointOf('shoulderL') * 3, jointOf('shoulderR') * 3]
  const broad = Math.hypot(...[0, 1, 2].map((c) => frames[0]!.position[left + c]! - frames[0]!.position[right + c]!)) / 2
  // longer legs have the knees and the feet farther out
  const tall = skeleton.measures.hipHeight / HIPS_HIGH
  const elbowsOut = HANDS.map(({ elbow }) => curveThrough(elbow.map(([at]) => at), elbow.map(([, out]) => out)))
  const face = UNDEAD_HAUL.before - WALL_HALF
  const eased = (['L', 'R'] as const).flatMap((side) => [[poseSlot(skeleton, `wrist${side}`, 'radialDeviation'), EASED.wrist], [poseSlot(skeleton, `hip${side}`, 'internalRotation'), EASED.hip]] as const)
  for (let round = -BEFORE; round < frames.length; round++) {
    const frame = frames[Math.max(0, round)]!
    const seconds = Math.min(HAUL_SECONDS, Math.max(0, round) / samplesPerSecond)
    const share = seconds / HAUL_SECONDS
    const wall = { along: -UNDEAD_HAUL.before, half: WALL_HALF, height: topAt(seconds) }
    const risen = UNDEAD_HAUL.from - wall.height
    hold.open(frame)
    if (round > -BEFORE) for (const slots of Object.values(hold.slots)) for (const slot of slots) hold.angles[slot] = before[slot]!
    for (const [slot, left] of eased) hold.angles[slot]! *= left
    sides.forEach((side, n) => {
      const out = side === 'L' ? 1 : -1
      const grip = HANDS[n]!
      Object.assign(aim, { x: out * (broad + grip.out), y: wall.height + WALL_GRIP.over, z: face + WALL_GRIP.past, holds: 1, lies: 1, tip: wall.height + WALL_GRIP.flesh })
      // straight down and back, and to its side
      const turned = (elbowsOut[n]!(share) * Math.PI) / 180
      hold.bend(`arm${side}`, aim, out * Math.sin(turned), -Math.cos(turned) * Math.SQRT1_2, -Math.cos(turned) * Math.SQRT1_2)
      hold.solve(`arm${side}`, aim, wall, STEPS)
      const foot = FEET[n]!
      const high = (share < foot.from ? foot.next + (foot.high - foot.next) * easeOf(share / foot.from) : share > foot.to ? foot.high + (foot.next - foot.high) * easeOf((share - foot.to) / (1 - foot.to)) : foot.high)
      const off = share < foot.from ? Math.sin((Math.PI / 2) * (1 - share / foot.from)) : share > foot.to ? Math.sin((Math.PI / 2) * ((share - foot.to) / (1 - foot.to))) : 0
      hold.placeOf(jointOf(`hip${side}`), hip)
      hold.angles[poseSlot(skeleton, `toes${side}`, 'extension')] = FACE.toes
      Object.assign(aim, { x: out * foot.out * tall, y: high - risen, z: face - FACE.flesh - FACE.off * off, lies: FACE.flat, tip: high - risen + FACE.ankle, midX: out * FACE.kneeOut * tall, midY: hip[1]! - FACE.kneeUnder, midZ: FACE.kneeAhead, bends: 0.25 })
      hold.solve(`leg${side}`, aim, wall, STEPS)
    })
    before.set(hold.angles)
    if (round >= 0) hold.close(frame)
  }
}

/** The cycle of `climb` (`hauls`: once), the hips over the body's place and the feet from its floor up; `isMirrored`: its left is its right. */
export const undeadClimbOf = (skeleton: Skeleton, climb: UndeadClimb, samplesPerSecond = 30, isMirrored = false): { readonly frames: readonly MixablePose[]; readonly duration: number } => {
  const made = stepMoveOf(skeleton, { ...MOVES[climb], isCyclic: climb !== 'hauls', isOnBall: true, isLooseArmed: true }, samplesPerSecond, isMirrored)
  if (climb === 'hauls') onWall(skeleton, made.frames, samplesPerSecond, isMirrored)
  return made
}
