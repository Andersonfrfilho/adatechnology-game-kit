import { createLegIk, dimsOf, trackOf } from './obstacle-solve'
import type { Dims, FootPlan, Flight, HandPlan, Obstacle, PelvisPath, Plan, Support, Track } from './obstacle-solve'
import { GRAVITY } from './motion'
import type { Side } from './joints'
import { shellPointsOf } from './obstacle-check'
import { palmOfWrist } from './hand-grip'
import { createPosedSkeleton, lowestSupport, poseSkeleton, poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * The plans of the obstacle moves (owner, 2026-12-17): where the pelvis, the soles and the palms go in the world, as tracks of the obstacle's and the body's own measures (never a tuned angle: `solvePlan` finds the
 * angles). The numbers of timing and of how high a foot clears, how far a hand is placed and how deep the crouch goes are the owner's design targets (declared estimates, as the other locomotion moves': no opened
 * source gives them); what is not an estimate is geometry (a sole on a surface, a palm flat on it, a head clear of a beam) and the flight (the pelvis falls at 9.81 m/s^2).
 */

export type ObstacleKind = 'step_over' | 'vault' | 'mantle' | 'crouch_under'
export const OBSTACLE_KINDS: readonly ObstacleKind[] = ['step_over', 'vault', 'mantle', 'crouch_under']

/** The trunk's, the neck's and the head's flexions for the trunk bent `pelvis`, `lumbar` and `thoracic` degrees: the neck and the head take the bend back (as the other moves' `levelHead`). */
const NECK_SHARE = 0.65
export const levelHead = (pelvis: number, lumbar: number, thoracic: number, level = 1): Record<string, number> => ({
  'pelvis.flexion': pelvis,
  'lumbar.flexion': lumbar,
  'thoracic.flexion': thoracic,
  'neck.flexion': -level * NECK_SHARE * (pelvis + lumbar + thoracic),
  'head.flexion': -level * (1 - NECK_SHARE) * (pelvis + lumbar + thoracic),
})
export const both = (name: string, value: number): Record<string, number> => {
  const [joint, axis] = name.split('.') as [string, string]
  return { [`${joint}L.${axis}`]: value, [`${joint}R.${axis}`]: value }
}

const smoothMin = (a: number, b: number, k = 0.003): number => {
  const m = Math.min(a, b)
  return m - k * Math.log(Math.exp(-(a - m) / k) + Math.exp(-(b - m) / k))
}
export const smooth = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

/**
 * The pelvis' path when the body is on its feet: its z along a track and its height as the plan wants it (`wanted`, metres), never higher than the planted legs allow (each leg at most `STRETCH` of its length from
 * the hip to the ankle, a leg off its surface letting go of that limit over its first 4 cm of lift), so the pelvis rides down when the feet are far apart and the legs never reach past straight.
 */
const STRETCH = 0.998
export const standing = (dims: Dims, z: Track, wanted: Track, feet: Readonly<Record<Side, FootPlan>>, surface: Readonly<Record<Side, Track>> = { L: [[0, 0]], R: [[0, 0]] }, rise = Infinity): PelvisPath => {
  const pz = trackOf(z)
  const py = trackOf(wanted)
  const f = (['L', 'R'] as const).map((side) => ({ z: trackOf(feet[side].z), sole: trackOf(feet[side].sole), pitch: trackOf(feet[side].pitch), surface: trackOf(surface[side]) }))
  const length = dims.thigh + dims.shank
  const heightAt = (t: number): number => {
    const zp = pz(t)
    let y = py(t)
    for (const foot of f) {
      const p = (foot.pitch(t) * Math.PI) / 180
      // the ankle over a foot turned `p` (toes up positive) on its ball or its sole: higher when the heel is up, and the ball ahead of it
      const ankleY = foot.sole(t) + dims.ankle * Math.cos(p) + dims.ball * Math.max(0, -Math.sin(p))
      const dz = foot.z(t) - dims.ball * Math.cos(p) - zp
      // a leg leaning far from the vertical is held a little short of straight (the hip's extension and the ankle's range give out before the knee does)
      const reach = length * (STRETCH - 0.06 * Math.min(1, Math.abs(dz) / length))
      const limit = ankleY + Math.sqrt(Math.max(0, reach * reach - dz * dz)) + 3 * smooth((foot.sole(t) - foot.surface(t)) / 0.04)
      y = smoothMin(y, limit)
    }
    return y
  }
  if (!Number.isFinite(rise)) {
    return (t, out) => {
      out[0] = pz(t)
      out[1] = heightAt(t)
    }
  }
  // the height rises no faster than `rise` m/s (a leg that lets go of its limit as its foot lifts would otherwise throw the pelvis up in a key); it falls as fast as the legs make it
  const end = Math.max(z[z.length - 1]![0], wanted[wanted.length - 1]![0])
  const table = new Float64Array(Math.ceil(end / TABLE_STEP) + 2)
  for (let k = 0; k < table.length; k++) {
    const raw = heightAt(k * TABLE_STEP)
    table[k] = k === 0 ? raw : Math.min(raw, table[k - 1]! + rise * TABLE_STEP)
  }
  return (t, out) => {
    const x = Math.min(Math.max(t / TABLE_STEP, 0), table.length - 1.000001)
    const k = Math.floor(x)
    out[0] = pz(t)
    out[1] = table[k]! + (table[k + 1]! - table[k]!) * (x - k)
  }
}
/** The step a rate-limited height is read at, s. */
const TABLE_STEP = 0.005

export const labelled = (...pairs: readonly (readonly [number, string])[]): readonly (readonly [number, string])[] => pairs

/** The sole's height over a box's top when a foot goes over it, metres: a foot passing over an obstacle is that clear of it. */
export const FOOT_CLEARANCE = 0.04
/** The trail hip's outward turn (`internalRotation`, degrees) while that leg pushes off and swings over: its knee bends out to the side instead of forward into the box's edge (a hurdler's trail leg). */
const TRAIL_TURN = -40
/** And while it is in the air, past the push-off: little, so the swinging foot stays on its own side. */
const SWING_TURN = -10
/** The pelvis' fastest rise in a step over, m/s: the trail leg letting go of its limit as it lifts would otherwise throw the pelvis up 7 cm in one key. */
export const STEP_RISE = 0.6

/**
 * The free choices of a step over: how far short of the box the toes start (`gap`) and how far past its back face the lead heel lands (`beyond`), both as shares of the hip height; how far the pelvis has come
 * between the feet when the lead lands (`share` of the stride), and how long after it the trail foot lifts (`lift`, seconds). Measured on the grid of bodies: the trail knee clears the box's front edge only with
 * the toes that far back, and a heel landing nearer than `beyond` puts the lead knee on the back edge while the pelvis is still behind it.
 */
export type StepOverChoice = { readonly gap: number; readonly share: number; readonly lift: number; readonly beyond: number }
export const STEP_OVER: StepOverChoice = { gap: 0.366, share: 0.55, lift: 0.02, beyond: 0.097 }

/**
 * A step over a low obstacle (`obstacle.height` up to what the lead leg lifts the foot over): the lead leg steps over and lands beyond it, the trail leg follows, both feet end side by side past it.
 * The lead foot rises before it goes forward and comes down once its heel is past the back face, its sole `FOOT_CLEARANCE` over the top. The trail leg is the hard part: with the foot planted behind the box and the
 * pelvis between the feet, its heel lifts (`heelRise`) and its knee bends; bent in the sagittal plane, that knee would go forward onto the box's front edge. So the trail hip turns out (`TRAIL_TURN`; the hip's
 * abduction is solved to keep the planted ball where it is, `FootPlan.x`) and the knee bends out to the side; the foot then curls up behind the knee (ankle pointed), swings wide over the top behind the hip once
 * the pelvis is over the lead foot (placed by its ankle, `FootPlan.ankleZ`), turns its toes up and comes down beside the lead foot.
 */
export const stepOver = (skeleton: Skeleton, obstacle: Obstacle, choice: StepOverChoice = STEP_OVER): Plan => {
  const d = dimsOf(skeleton)
  const gap = choice.gap * d.hip
  const { share, lift } = choice
  const beyond = choice.beyond * d.hip
  const h = (obstacle.base ?? 0) + obstacle.height
  const front = d.toe + gap
  const back = front + obstacle.depth
  const clear = h + FOOT_CLEARANCE
  // where the ankle lands past the back face (the heel a little beyond it), and where a foot may start down (its heel past the face)
  const land = back + d.heel + beyond
  const past = back + d.heel + FOOT_CLEARANCE + 0.01
  // the ankle's z when the toes of a level foot are 2 cm short of the front face: the sole is over the top before the foot goes past it
  const edge = front - d.toe - 0.02
  const mid = (front + back) / 2
  const lead: FootPlan = {
    z: ([[0, 0], [0.35, 0], [0.62, edge], [0.78, edge + 0.04], [0.95, mid], [1.12, past], [1.3, land], [3.0, land]] as const).map(([t, v]) => [t, v + d.ball] as const),
    sole: [[0, 0], [0.35, 0], [0.62, clear], [0.95, clear + 0.01], [1.12, clear], [1.3, 0], [3.0, 0]],
    pitch: [[0, 0]],
    ankle: [[0, 0], [0.35, 10], [0.62, 20], [1.12, 15], [1.3, 0], [3.0, 0]],
    heelRise: true,
  }
  const T = 1.3 + lift
  // the trail foot curls up behind its knee (the ankle pointed, the knee out to the side), and crosses the box behind the hip once the pelvis is over the lead foot; its ankle's z is planned in the air
  const wide = -d.ballX - 0.12 * d.hip
  const trail: FootPlan = {
    z: ([[0, 0], [T, 0], [T + 0.9, land], [3.0, land]] as const).map(([t, v]) => [t, v + d.ball] as const),
    ankleZ: [[0, 0], [T, 0], [T + 0.25, 0.02], [T + 0.5, front - d.heel - 0.02], [T + 0.68, mid], [T + 0.82, past], [T + 1.08, land], [3.0, land]],
    sole: [[0, 0], [T, 0], [T + 0.25, h * 0.9], [T + 0.5, clear + 0.06], [T + 0.68, clear + 0.05], [T + 0.82, clear + 0.01], [T + 1.08, 0], [3.0, 0]],
    pitch: [[0, 0]],
    x: [[0, -d.ballX], [T, -d.ballX], [T + 0.25, wide], [T + 0.9, wide], [T + 1.08, -d.ballX], [3.0, -d.ballX]],
    // pointed while it curls up and over the top, then turned up (toes forward) before it comes down, so the heel and not the toes is the last of it over the back face
    ankle: [[0, 0], [T, 19], [T + 0.2, -30], [T + 0.55, -30], [T + 0.8, 20], [T + 1.08, 0], [3.0, 0]],
    heelRise: true,
  }
  const feet = { L: lead, R: trail }
  // the pelvis passes over the trail foot while the lead swings, moves toward the middle of the stride when both are down, and rides over the lead foot while the trail swings
  const pelvisZ: Track = [[0, 0], [0.35, 0.01], [0.62, 0.03], [0.95, land * share * 0.6], [1.3, land * share], [T, land * (share + lift * 0.4)], [T + 0.2, land * (share + lift * 0.4 + 0.05)], [T + 0.5, land * 0.97], [T + 0.8, land + 0.12 * d.hip], [T + 1.08, land + 0.03 * d.hip], [T + 1.4, land], [3.0, land]]
  const wanted: Track = [[0, d.hip * 0.992], [3.0, d.hip * 0.992]]
  const turn = trackOf([[0, 0], [0.6, 0], [1.1, TRAIL_TURN], [T, TRAIL_TURN], [T + 0.25, SWING_TURN], [T + 0.9, SWING_TURN], [T + 1.08, 0], [3.0, 0]])
  const lean = trackOf([[0, 0], [0.6, 8], [1.12, 10], [T, 8], [T + 0.42, 12], [T + 0.9, 6], [3.0, 0]])
  const arm = trackOf([[0, 0], [0.7, 18], [1.2, 12], [1.9, 18], [2.4, 10], [3.0, 0]])
  const out = trackOf([[0, 0], [0.7, 14], [1.2, 12], [1.9, 14], [2.4, 10], [3.0, 0]])
  const elbow = trackOf([[0, 0], [0.7, 20], [2.4, 16], [3.0, 0]])
  const supports: Support[] = [
    { kind: 'foot', side: 'L', from: 0, to: 0.35, y: 0, on: 'floor' },
    { kind: 'foot', side: 'R', from: 0, to: T, y: 0, on: 'floor' },
    { kind: 'foot', side: 'L', from: 1.32, to: 3.0, y: 0, on: 'floor' },
    { kind: 'foot', side: 'R', from: T + 1.1, to: 3.0, y: 0, on: 'floor' },
  ]
  return {
    duration: 3.0,
    front,
    labels: labelled([0, 'stand'], [0.35, 'lead foot lifts'], [0.95, 'over'], [1.3, 'lead lands'], [T, 'trail foot lifts'], [T + 0.72, 'over'], [T + 1.08, 'trail lands'], [2.9, 'stand']),
    angles: (t) => ({ 'hipR.internalRotation': turn(t), ...levelHead(0, lean(t) * 0.55, lean(t) * 0.45), ...both('shoulder.flexion', arm(t)), ...both('shoulder.abduction', out(t)), ...both('elbow.flexion', elbow(t)) }),
    pelvis: standing(d, pelvisZ, wanted, feet, undefined, STEP_RISE),
    feet,
    hands: [],
    supports,
    flights: [] as Flight[],
  }
}

/** How a body crouches to pass under a beam (`crouchFit`): the depth of the pelvis as a share of the hip height, the trunk's lean, how far behind the ankles the pelvis sits, and the head's top over the floor there. */
export type CrouchFit = { readonly ok: boolean; readonly reason?: string; readonly drop: number; readonly lean: number; readonly behind: number; readonly headTop: number }

/** The deepest a body walks crouched under a beam, as a share of its hip height (the pelvis at 45%: a duck walk with the knees at about 120 degrees), and the sneak's own depth. */
const SNEAK_DROP = 0.285
const DEEPEST_DROP = 0.55
const SNEAK_LEAN = 24
const DEEPEST_LEAN = 62
/** The head clears the beam's underside by this at the least, and the plan aims a little past it. */
export const BEAM_CLEARANCE = 0.03
const BEAM_AIM = 0.012

/** The trunk's flexions for a lean of `lean` degrees in all (the pelvis 5%, the lumbar spine 55%, the thoracic 40%) with the head held level. */
const leaned = (lean: number): Record<string, number> => levelHead(lean * 0.05, lean * 0.55, lean * 0.4, 0.5)

/** The pose of a body crouched at `q` (0 the sneak, 1 the deepest crouch): the root over its ankles by `behind`, soles flat, and the legs' miss. Used to find how deep a body must go and whether it can. */
const crouchedAt = (skeleton: Skeleton, dims: Dims, q: number): { headTop: number; miss: number; behind: number; drop: number; lean: number } =>
  poseCrouched(skeleton, dims, SNEAK_DROP + (DEEPEST_DROP - SNEAK_DROP) * q, SNEAK_LEAN + (DEEPEST_LEAN - SNEAK_LEAN) * q)

/** The same for a given depth and lean (any, down to a stand). */
const poseCrouched = (skeleton: Skeleton, dims: Dims, drop: number, lean: number): { headTop: number; miss: number; behind: number; drop: number; lean: number } => {
  const posed = createPosedSkeleton(skeleton)
  const pose = new Float64Array(skeleton.poseSize)
  for (const [name, value] of Object.entries(leaned(lean))) pose[poseSlot(skeleton, name.split('.')[0]!, name.split('.')[1]!)] = value
  const legs = { L: createLegIk(skeleton, 'L'), R: createLegIk(skeleton, 'R') }
  const target = { ball: dims.ball, sole: 0, pitch: 0, ankle: 0, swing: 0, air: NaN }
  // the pelvis' z behind the ankles that the flat feet can hold (the smallest, so the knees are no further forward than they must be)
  let best = { behind: 0, miss: Infinity }
  for (let step = 0; step <= 30; step++) {
    const behind = step * 0.02 * dims.hip
    pose[1] = dims.hip * (1 - drop) - dims.hip
    pose[2] = -behind
    let worst = 0
    for (const side of ['L', 'R'] as const) worst = Math.max(worst, legs[side].solve(pose, target))
    if (worst < best.miss) best = { behind, miss: worst }
    if (worst < 0.002) break
  }
  pose[2] = -best.behind
  for (const side of ['L', 'R'] as const) legs[side].solve(pose, target)
  poseSkeleton(skeleton, pose, posed, false)
  let headTop = -Infinity
  shellPointsOf(skeleton, posed, (_x, y) => {
    headTop = Math.max(headTop, y)
  })
  return { headTop, miss: best.miss, behind: best.behind, drop, lean }
}

/** The crouch a body needs to pass under a beam whose underside is at `underside`: the shallowest that keeps its head `BEAM_CLEARANCE` clear, or why it cannot. */
export const crouchFit = (skeleton: Skeleton, obstacle: Obstacle): CrouchFit => {
  const dims = dimsOf(skeleton)
  const limit = (obstacle.base ?? 0) - BEAM_CLEARANCE - BEAM_AIM
  const at = (q: number) => crouchedAt(skeleton, dims, q)
  let low = 0
  let high = 1
  const start = at(0)
  if (start.headTop <= limit && start.miss < 0.004) return { ok: true, drop: start.drop, lean: start.lean, behind: start.behind, headTop: start.headTop }
  const deepest = at(1)
  if (deepest.miss >= 0.004) return { ok: false, reason: 'its legs cannot fold that low with the feet flat', drop: deepest.drop, lean: deepest.lean, behind: deepest.behind, headTop: deepest.headTop }
  if (deepest.headTop > limit) return { ok: false, reason: 'too tall: the head stays under the beam only below its deepest crouch', drop: deepest.drop, lean: deepest.lean, behind: deepest.behind, headTop: deepest.headTop }
  for (let i = 0; i < 18; i++) {
    const mid = (low + high) / 2
    const here = at(mid)
    if (here.headTop <= limit && here.miss < 0.004) high = mid
    else low = mid
  }
  const found = at(high)
  return { ok: true, drop: found.drop, lean: found.lean, behind: found.behind, headTop: found.headTop }
}

/** Passes under a beam: the sneak's posture (the crouch and the trunk's lean scaled to the beam), small steps under it and up again on the far side. */
const crouchUnder = (skeleton: Skeleton, obstacle: Obstacle): Plan => {
  const d = dimsOf(skeleton)
  const fit = crouchFit(skeleton, obstacle)
  const front = 0.8 * d.hip
  const total = front + obstacle.depth + 0.5
  // the stride follows the crouch: a deep one takes short steps
  const stride = Math.min(0.3, 0.28 * d.hip * (1 - fit.drop))
  const swings = Math.ceil(total / stride) + 1
  const SWING = 0.4
  const down = 0.9
  const walkEnd = down + swings * SWING + 0.05
  const up = walkEnd + 0.1
  const duration = up + 0.9
  const zOf = { L: [[0, 0]] as [number, number][], R: [[0, 0]] as [number, number][] }
  const soleOf = { L: [[0, 0]] as [number, number][], R: [[0, 0]] as [number, number][] }
  const supports: Support[] = []
  const planted = { L: 0, R: 0 }
  const reach = { L: 0, R: 0 }
  for (let j = 1; j <= swings; j++) {
    const side = j % 2 === 1 ? 'L' : 'R'
    const t0 = down + (j - 1) * SWING
    const t1 = t0 + SWING - 0.06
    const target = (j < swings ? j : swings - 1) * stride
    zOf[side].push([t0, reach[side]], [t1, target])
    soleOf[side].push([t0 - 0.04, 0], [(t0 + t1) / 2, 0.03], [t1 + 0.02, 0])
    supports.push({ kind: 'foot', side, from: planted[side], to: t0 - 0.06, y: 0, on: 'floor' })
    planted[side] = t1 + 0.03
    reach[side] = target
  }
  for (const side of ['L', 'R'] as const) {
    supports.push({ kind: 'foot', side, from: planted[side], to: duration, y: 0, on: 'floor' })
    zOf[side].push([duration, reach[side]])
    soleOf[side].push([duration, 0])
  }
  const foot = (z: Track, sole: Track): FootPlan => ({ z: z.map(([t, v]) => [t, v + d.ball] as const), sole, pitch: [[0, 0]], air: sole.map(([t, v]) => [t, v + d.ankle] as const), ankle: [[0, 0]], level: true })
  const feet = { L: foot(zOf.L, soleOf.L), R: foot(zOf.R, soleOf.R) }
  const crouch = trackOf([[0, 0], [down, 1], [up, 1], [duration - 0.1, 0], [duration, 0]])
  // how far behind the ankles the pelvis sits to keep the soles flat, at each depth between a stand and the full crouch
  const STANDING_DROP = 1 - 0.992
  const table = Array.from({ length: 9 }, (_, k) => {
    const c = k / 8
    return poseCrouched(skeleton, d, STANDING_DROP + (fit.drop - STANDING_DROP) * c, fit.lean * c).behind
  })
  const behindAt = (c: number): number => {
    const x = Math.min(Math.max(c, 0), 1) * 8
    const k = Math.min(Math.floor(x), 7)
    return table[k]! + (table[k + 1]! - table[k]!) * (x - k)
  }
  const samples = Array.from({ length: Math.round(duration / 0.05) + 1 }, (_, k) => k * 0.05)
  // the pelvis drifts forward one stride per swing, from a stride past the flat-foot limit behind the planted foot to that limit, so the planted sole stays flat all through
  const progress = (t: number): number => Math.min(Math.max((t - down) / SWING, 0), swings)
  const z: Track = samples.map((t) => [t, stride * (progress(t) - (t < up ? crouch(t) : 1)) - behindAt(crouch(t))] as const)
  const wanted: Track = samples.map((t) => [t, d.hip * (0.992 - (0.992 - (1 - fit.drop)) * crouch(t))] as const)
  const lean = (t: number): Record<string, number> => {
    const c = crouch(t)
    return levelHead(fit.lean * 0.05 * c, fit.lean * 0.55 * c, fit.lean * 0.4 * c, 0.5)
  }
  const arm = (t: number): Record<string, number> => ({ ...both('shoulder.flexion', 40 * crouch(t)), ...both('shoulder.abduction', 8 * crouch(t)), ...both('elbow.flexion', 60 * crouch(t)) })
  return {
    duration,
    front,
    labels: labelled([0, 'stand'], [down, 'crouched'], [down + SWING, 'steps'], [walkEnd, 'under the beam'], [up, 'stands up'], [duration, 'stand']),
    angles: (t) => ({ ...lean(t), ...arm(t) }),
    pelvis: standing(d, z, wanted, feet),
    feet,
    hands: [],
    supports,
    flights: [],
  }
}

/**
 * The step overs tried for a body, in order (the first the checks pass is the move): the lead heel landing further past the box suits the shorter legs (the pelvis can then ride far enough ahead of the trail
 * foot for it to pass the back face high), the nearer landing the longer ones (a far one stretches them in the double support).
 */
export const STEP_OVER_CHOICES: readonly StepOverChoice[] = [STEP_OVER, { ...STEP_OVER, beyond: 0.14 }, { ...STEP_OVER, share: 0.5, beyond: 0.14 }, { ...STEP_OVER, beyond: 0.18 }]

/**
 * How high a body lifts the lowest point of a sole in front of it, standing on the other leg with the pelvis at its standing height: the best over its hip's flexion and abduction (inside their cone), its
 * knee and its ankle (a grid inside their ranges, `joints.json`), with the ankle ahead of the hip by no more than `STEP_REACH` of the hip height (a foot carried over a box in a step, not a straight-legged kick:
 * the lead ankle of `stepOver` is at most that far ahead of the hip while it is over the box). A box whose top plus `FOOT_CLEARANCE` is above this cannot be stepped over by that body at all, whatever the plan.
 */
const STEP_REACH = 0.45
export const footLiftOf = (skeleton: Skeleton): number => {
  const posed = createPosedSkeleton(skeleton)
  const pose = new Float64Array(skeleton.poseSize)
  const slot = (joint: string, axis: string): number => poseSlot(skeleton, joint, axis)
  const [flexion, abduction, knee, ankle] = [slot('hipL', 'flexion'), slot('hipL', 'abduction'), slot('kneeL', 'flexion'), slot('ankleL', 'dorsiflexion')]
  const hip = skeleton.index.get('hipL')!
  const ankleJoint = skeleton.index.get('ankleL')!
  const range = (joint: string, k: number): readonly [number, number] => {
    const i = skeleton.index.get(joint)!
    return [skeleton.min[i * 3 + k]!, skeleton.max[i * 3 + k]!]
  }
  const [, flexMax] = range('hipL', 0)
  const [, abdMax] = range('hipL', 1)
  const [, kneeMax] = range('kneeL', 0)
  const [ankleMin, ankleMax] = range('ankleL', 0)
  let best = -Infinity
  const reach = dimsOf(skeleton).hip
  const STEPS = 12
  for (let i = 0; i <= STEPS; i++) for (let j = 0; j <= 4; j++) for (let k = 0; k <= STEPS; k++) for (let m = 0; m <= 4; m++) {
    const f = (flexMax * i) / STEPS
    const a = (abdMax * j) / 4
    // inside the hip's cone of flexion and abduction (a hair in, as the solver)
    if ((f / flexMax) ** 2 + (a / abdMax) ** 2 > 0.999) continue
    pose[flexion] = f
    pose[abduction] = a
    pose[knee] = (kneeMax * k) / STEPS
    pose[ankle] = ankleMin + ((ankleMax - ankleMin) * m) / 4
    poseSkeleton(skeleton, pose, posed, false)
    // a foot in front of the hip, as far as a step carries it (one that steps forward over something)
    const ahead = posed.position[ankleJoint * 3 + 2]! - posed.position[hip * 3 + 2]!
    if (ahead < 0 || ahead > STEP_REACH * reach) continue
    best = Math.max(best, lowestSupport(skeleton, posed, 'L') - posed.position[hip * 3 + 1]!)
  }
  return reach + best
}

/** Whether a body's foot can get over a box at all (`footLiftOf`), and how high it lifts. */
export const stepOverReach = (skeleton: Skeleton, obstacle: Obstacle): { readonly ok: boolean; readonly lift: number; readonly needs: number } => {
  const lift = footLiftOf(skeleton)
  const needs = (obstacle.base ?? 0) + obstacle.height + FOOT_CLEARANCE
  return { ok: lift >= needs, lift, needs }
}

/**
 * The shoulder joint's place over the pelvis (ahead, up; metres) for the back rounded `bend` degrees by `spine(bend, 0)` and the pelvis leaning `lean` degrees: read from the skeleton's own kinematics every
 * 5 degrees of the rounding up to `max` (the pelvis level), a lean of the pelvis turning it about the hip line.
 */
export const shoulderTableOf = (skeleton: Skeleton, spine: (bend: number, lean: number) => Record<string, number>, max: number): ((lean: number, bend: number) => readonly [number, number]) => {
  const posed = createPosedSkeleton(skeleton)
  const pose = new Float64Array(skeleton.poseSize)
  const pelvisJoint = skeleton.index.get('pelvis')! * 3
  const shoulderJoint = skeleton.index.get('shoulderL')! * 3
  const table = Array.from({ length: max / 5 + 1 }, (_, k) => {
    pose.fill(0)
    for (const [name, value] of Object.entries(spine(k * 5, 0))) pose[poseSlot(skeleton, name.split('.')[0]!, name.split('.')[1]!)] = value
    poseSkeleton(skeleton, pose, posed, false)
    return [posed.position[shoulderJoint + 2]! - posed.position[pelvisJoint + 2]!, posed.position[shoulderJoint + 1]! - posed.position[pelvisJoint + 1]!] as const
  })
  return (lean, bend) => {
    const x = Math.min(Math.max(bend, 0), max) / 5
    const k = Math.min(Math.floor(x), table.length - 2)
    const u = x - k
    const ahead = table[k]![0] + (table[k + 1]![0] - table[k]![0]) * u
    const up = table[k]![1] + (table[k + 1]![1] - table[k]![1]) * u
    const c = Math.cos((lean * Math.PI) / 180)
    const sn = Math.sin((lean * Math.PI) / 180)
    return [ahead * c + up * sn, up * c - ahead * sn]
  }
}

/** The palm's middle on the top at least this far from the front and back faces, and each hand this far out from its shoulder, metres. */
const VAULT_HAND_IN = 0.08
/** The palm's middle at least this far short of the back face (the fingers on the top). */
const VAULT_FINGERS = 0.06
/** The arm's stretch at the bottom of the crouch with the hands on the top, a share of its length (shoulder to palm). */
const VAULT_HAND_ARM = 0.96
const VAULT_HAND_OUT = 0.02
/** How far the pelvis sinks for the take-off, as a share of the hip height. */
const LOAD = 0.14
/** The hands stay on the top while the shoulder is within this share of the arm's length (shoulder to palm) of the palm: the arm a little short of straight. */
const VAULT_ARM = 0.97
/** The share of the arm (shoulder to palm) the top must be below the shoulders, standing: the hands are planted with the elbows bent no further than a right angle, and push the body up from there. */
const VAULT_PLANT = 0.5
/** The legs reaching down past the back face stay this far over its edge (the shank's radius and a margin), metres. */
const LEG_OVER = 0.09

/** Whether a body can plant its hands on a box's top and push up over it (`VAULT_PLANT`): how far below its shoulders the top is, and how far it must be. */
export const vaultReach = (skeleton: Skeleton, obstacle: Obstacle): { readonly ok: boolean; readonly below: number; readonly needs: number } => {
  const d = dimsOf(skeleton)
  const below = d.shoulder - ((obstacle.base ?? 0) + obstacle.height)
  const needs = VAULT_PLANT * d.arm
  return { ok: below >= needs, below, needs }
}

/**
 * The free choices of a vault: how far behind the front face the pelvis is when the feet leave the floor (`behind`, a share of the hip height: far enough that the knees, coming up, stay off the face), how far
 * past the back face (and the heel) the ankles land (`beyond`) and how far behind the ankles the pelvis is at the touch-down (`lead`), both shares of the hip height; the share of the body's weight the arms carry
 * while the hands push (`push`).
 */
export type VaultChoice = { readonly behind: number; readonly beyond: number; readonly lead: number; readonly push: number }
export const VAULT: VaultChoice = { behind: 0.55, beyond: 0.18, lead: 0.06, push: 0.6 }
export const VAULT_CHOICES: readonly VaultChoice[] = [VAULT]

/** The knee's flexion at the tightest tuck the plans ask of a leg, degrees (its range ends at 135, `joints.json`), and the hip-to-ankle distance it leaves. */
export const TUCK_KNEE_MAX = 128
export const foldOf = (d: Dims): number => Math.sqrt(d.thigh ** 2 + d.shank ** 2 - 2 * d.thigh * d.shank * Math.cos(((180 - TUCK_KNEE_MAX) * Math.PI) / 180))

/**
 * A vault over a parapet (owner, 2026-12-17), a squat vault: an approach step and the trail foot beside it, both hands planted on the top near its front edge (the arm IK, palms flat), a crouch and a two-footed
 * take-off. The arms push while the back rounds (the shoulders over the hands, the pelvis upright under them) and the legs fold up in front of the body; the hands let go and the body flies on the ballistic parabola
 * of `GRAVITY` (as the flights of `motion.ts`), the tucked feet pass between where the hands were over the top, come down past the back face, the legs absorb the landing and the body stands up.
 * The pelvis' highest point is the top, the feet's clearance, the ankle's height and the tightest fold of the leg (`foldOf`) over one another: with less, a foot cannot be over the top while the hip is behind it.
 * The forward speed in the flight is the one that lands the ankles `beyond` past the back face.
 */
export const vault = (skeleton: Skeleton, obstacle: Obstacle, choice: VaultChoice = VAULT): Plan => {
  const d = dimsOf(skeleton)
  const H = d.hip
  const g = GRAVITY
  const top = (obstacle.base ?? 0) + obstacle.height
  const front = d.toe + 0.06 + 0.5 * H
  const back = front + obstacle.depth
  const length = d.thigh + d.shank
  const fold = foldOf(d) + 0.06
  // the feet: the lead (left) steps up to 6 cm short of the face, the trail comes beside it
  const ballL = front - (d.toe - d.ball) - 0.06
  const ballR = ballL - 0.03
  const T = { stepL: 0.2, landL: 0.6, landR: 0.95, plant: 1.2, load: 1.2, takeoff: 1.4 }
  const yK = H
  const zK = front - choice.behind * H
  const clear = top + FOOT_CLEARANCE + 0.01
  const apexNeed = clear + d.ankle + fold + 0.03
  const lead = choice.lead * H
  const ankleLand = back + d.heel + choice.beyond * H
  const ballLand = ankleLand + d.ball
  const yB = d.ankle + Math.sqrt((0.96 * length) ** 2 - lead * lead)
  const zB = ankleLand - lead
  const gs = g * (1 - choice.push)
  // the trunk: the pelvis' own lean by a track, and the back's rounding (`bend`: the lumbar spine 60% of it, the thoracic 40%) by a track before the hands are planted and after they let go, solved while
  // they are on the top so the arm stays at `VAULT_HAND_ARM` of its length (the shoulders come over the hands as the body rises; the hands let go when even the roundest back cannot keep them)
  const pTrack: Track = [[0, 0], [T.landL, 5], [T.load, 10], [T.takeoff, 5], [T.takeoff + 0.15, -5]]
  const pushLean = trackOf(pTrack)
  const BEND_LOAD = 32
  const BEND_MAX = 90
  const spine = (bend: number, lean: number): Record<string, number> => levelHead(lean, Math.min(54, 0.6 * bend), Math.min(36, 0.4 * bend), 0.45)
  const shoulderOf = shoulderTableOf(skeleton, spine, BEND_MAX)
  // the hands: as far onto the top as puts the arm at `VAULT_HAND_ARM` of its length at the bottom of the crouch; a flat hand's wrist is the palm's length behind its middle, and the arm reaches the wrist
  const zLoad = zK - 0.06
  const yLoad = (1 - LOAD) * H
  const palmY = top + d.palm / 2
  const wristBack = palmOfWrist(skeleton, 'L')
  const armToWrist = d.arm - wristBack
  const [loadAhead, loadUp] = shoulderOf(pushLean(T.load), BEND_LOAD)
  const reachAtLoad = Math.sqrt(Math.max(0, (VAULT_HAND_ARM * armToWrist) ** 2 - (yLoad + loadUp - palmY) ** 2 - VAULT_HAND_OUT ** 2))
  const palm = { x: d.shoulderX + VAULT_HAND_OUT, y: palmY, z: Math.min(back - VAULT_FINGERS, Math.max(front + VAULT_HAND_IN, zLoad + loadAhead + reachAtLoad + wristBack)) }
  const stretchOf = (z: number, y: number, lean: number, bend: number): number => {
    const [ahead, up] = shoulderOf(lean, bend)
    return Math.hypot(VAULT_HAND_OUT, y + up - palm.y, z + ahead - (palm.z - wristBack))
  }
  /** The rounding that keeps the arm at `VAULT_HAND_ARM` of its length for the pelvis at (z, y) leaning `lean` (the stretch falls as the back rounds); clamped to the back's range. */
  const bendFor = (z: number, y: number, lean: number): number => {
    const want = VAULT_HAND_ARM * armToWrist
    if (stretchOf(z, y, lean, 0) <= want) return 0
    if (stretchOf(z, y, lean, BEND_MAX) >= want) return BEND_MAX
    let lo = 0
    let hi = BEND_MAX
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2
      if (stretchOf(z, y, lean, mid) > want) lo = mid
      else hi = mid
    }
    return (lo + hi) / 2
  }
  // forward: the arms bring the pelvis from `START_SPEED` of the flight's speed to all of it during the push
  const START_SPEED = 0.4
  type Flight = { vy: number; vz: number; push: number; vR: number; yR: number; zR: number; flight: number; apex: number }
  /** The flight for a take-off speed `vy`: the hands let go when the shoulder gets out of their reach (`VAULT_ARM` of the arm), the forward speed lands the ankles where they are planned. */
  const flightOf = (vy: number): Flight => {
    let vz = 1.5
    let f: Flight = { vy, vz, push: 0, vR: vy, yR: yK, zR: zK, flight: 0, apex: 0 }
    for (let pass = 0; pass < 5; pass++) {
      let push = 0
      for (; push < 0.5; push += 0.005) {
        const y = yK + vy * push - (gs * push * push) / 2
        const z = zK + START_SPEED * vz * push + ((1 - START_SPEED) * vz * push) / 2
        if (stretchOf(z, y, pushLean(T.takeoff + push), BEND_MAX) > VAULT_ARM * armToWrist || vy - gs * push < 0.3) break
      }
      push = Math.max(push, 0.04)
      const vR = vy - gs * push
      const yR = yK + vy * push - (gs * push * push) / 2
      const flight = (vR + Math.sqrt(vR * vR + 2 * g * (yR - yB))) / g
      vz = (zB - zK) / (((1 + START_SPEED) / 2) * push + flight)
      f = { vy, vz, push, vR, yR, zR: zK + ((1 + START_SPEED) / 2) * vz * push, flight, apex: yR + (vR * vR) / (2 * g) }
    }
    return f
  }
  let low = 0.5
  let high = 6
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2
    if (flightOf(mid).apex >= apexNeed) high = mid
    else low = mid
  }
  const { vy, vz, push, vR, yR, zR, flight } = flightOf(high)
  const Tr = T.takeoff + push
  const touch = Tr + flight
  const apexT = Tr + vR / g
  const end = touch + 1.3
  const air = (t: number, out: Float64Array): void => {
    const tau = t - T.takeoff
    if (tau <= push) {
      out[0] = zK + START_SPEED * vz * tau + ((1 - START_SPEED) * vz * tau * tau) / (2 * push)
      out[1] = yK + vy * tau - (gs * tau * tau) / 2
      return
    }
    const s = tau - push
    out[0] = zR + vz * s
    out[1] = yR + vR * s - (g * s * s) / 2
  }
  // the feet in the air, from the pelvis: the legs fold up as the body rises (the ankle as far ahead of the hip as the fold needs), the feet held behind the face until they are over the top; once the heels are
  // past the back face the legs reach down for the landing, the leg from the hip to the ankle over the back edge while the pelvis is short of it
  const face = front - (d.toe - d.ball) - 0.03
  const heelPast = back + 0.03
  const at = new Float64Array(2)
  const STEP = 0.02
  const OPEN_RATE = 8
  const sample = (down: number) => {
    const z: [number, number][] = []
    const sole: [number, number][] = []
    let opened = 0
    let past = touch
    for (let t = T.takeoff + STEP; t < touch - 1e-9; t += STEP) {
      air(t, at)
      const [hz, hy] = [at[0]!, at[1]!]
      const folding = smooth((t - T.takeoff) / 0.16)
      const reach = down < touch ? smooth((t - down) / (touch - down)) : 0
      let s = Math.min(clear + 0.01, Math.max(0, hy - (yK + (d.ankle + fold - yK) * folding)))
      // the ankle as far ahead of the hip as the fold needs for that height; once over the top, the legs kick the feet forward past the back face as far as they reach
      const vertical = hy - (s + d.ankle)
      let ahead = Math.sqrt(Math.max(0, fold * fold - vertical * vertical))
      if (opened > 0) ahead = Math.max(ahead, Math.min(heelPast + d.heel + 0.01 - hz, Math.sqrt(Math.max(0, (0.94 * length) ** 2 - vertical * vertical))))
      // reaching down: the sole and the ankle go to the landing
      s = s * (1 - reach)
      ahead = ahead + (ankleLand - hz - ahead) * reach
      // never lower than the leg reaches from the hip
      s = Math.max(s, hy - d.ankle - Math.sqrt(Math.max(0, (0.95 * length) ** 2 - ahead * ahead)))
      const ankleZ = hz + ahead
      const toBack = back - hz
      if (toBack > 0 && ankleZ > back) s = Math.max(s, hy - (hy - (top + LEG_OVER)) * ((ankleZ - hz) / toBack) - d.ankle)
      opened = Math.max(opened + (opened > 0 ? OPEN_RATE * STEP : 0), Math.max(0, s - (clear - 0.005)) * 10)
      const ball = Math.min(ankleZ + d.ball, face + opened)
      if (past === touch && ball - d.ball - d.heel >= heelPast) past = t
      z.push([t, ball])
      sole.push([t, s])
    }
    return { z, sole, past }
  }
  const first = sample(touch)
  const { z: airZ, sole: airSole } = sample(Math.min(first.past, touch - 0.1))
  const airFoot = (planted: Track, sole: Track): FootPlan => ({
    z: [...planted, ...airZ, [touch, ballLand], [end, ballLand]],
    sole: [...sole, [T.takeoff, 0], ...airSole, [touch, 0], [end, 0]],
    pitch: [[0, 0], [T.load, 0], [T.takeoff, -35], [touch, 0], [end, 0]],
    ankle: [[0, 0], [T.takeoff, -20], [T.takeoff + 0.16, 10], [touch - 0.06, 5], [touch, 0], [end, 0]],
    heelRise: true,
  })
  const feet = {
    L: airFoot([[0, d.ball], [T.stepL, d.ball], [T.landL, ballL], [T.takeoff, ballL]], [[0, 0], [T.stepL, 0], [(T.stepL + T.landL) / 2, 0.06], [T.landL, 0]]),
    R: airFoot([[0, d.ball], [T.landL, d.ball], [T.landR, ballR], [T.takeoff, ballR]], [[0, 0], [T.landL, 0], [(T.landL + T.landR) / 2, 0.06], [T.landR, 0]]),
  }
  const hermite = (p0: number, v0: number, p1: number, span: number, u: number, v1 = 0): number => {
    const x = Math.min(Math.max(u / span, 0), 1)
    return (2 * x ** 3 - 3 * x ** 2 + 1) * p0 + (x ** 3 - 2 * x ** 2 + x) * span * v0 + (-2 * x ** 3 + 3 * x ** 2) * p1 + (x ** 3 - x ** 2) * span * v1
  }
  // the approach: the pelvis comes forward between the feet as the lead lands (riding down a little), sits back and down over them for the load, and the legs and arms push it from rest into the take-off's speed
  // (a cubic from rest at the load's bottom to that speed, so it does not change in a key)
  const ankleL = ballL - d.ball
  const thrust = T.takeoff - T.load
  const samples = (from: number, span: number, at: (u: number) => number): (readonly [number, number])[] =>
    Array.from({ length: Math.ceil(span / STEP) + 1 }, (_, k) => [from + Math.min(k * STEP, span), at(Math.min(k * STEP, span))] as const)
  const pre = standing(
    d,
    [[0, 0], [T.stepL, 0], [T.landL, 0.5 * ankleL], [T.landR, zLoad], ...samples(T.load, thrust, (u) => hermite(zLoad, 0, zK, thrust, u, START_SPEED * vz)), [T.takeoff + 0.05, zK + 0.05 * START_SPEED * vz]],
    [[0, 0.992 * H], [T.stepL, 0.992 * H], [T.landL, 0.95 * H], [T.landR, 0.93 * H], ...samples(T.load, thrust, (u) => hermite(yLoad, 0, yK, thrust, u, vy)), [T.takeoff + 0.05, yK + 0.05 * vy]],
    feet,
  )
  // the landing: the legs take the pelvis from its speed at the touch-down to rest (down `ABSORB` of the hip height, forward `CARRY`), a cubic from that speed so nothing stops in a key; then it stands up over the feet
  const vDown = vR - g * flight
  const ABSORB = 0.2
  const CARRY = 0.12
  const bottom = 1 - ABSORB
  const sink = Math.min(0.35, Math.max(0.12, (3.2 * (yB - bottom * H)) / Math.abs(vDown)))
  const glide = Math.min(0.45, Math.max(0.15, (3 * CARRY) / vz))
  const landing = (span: number, at: (u: number) => number, rest: number, settle: number): Track => [
    ...Array.from({ length: Math.ceil(span / STEP) + 1 }, (_, k) => [touch + Math.min(k * STEP, span), at(Math.min(k * STEP, span))] as const),
    [touch + settle, rest],
    [end, rest],
  ]
  const post = standing(
    d,
    landing(glide, (u) => hermite(zB, vz, zB + CARRY, glide, u), ankleLand - 0.03, 0.95),
    landing(sink, (u) => hermite(yB, vDown, bottom * H, sink, u), 0.992 * H, sink + 0.75),
    feet,
  )
  const pelvis: PelvisPath = (t, out) => {
    if (t <= T.takeoff) pre(t, out)
    else if (t >= touch) post(t, out)
    else air(t, out)
  }
  const handOf = (side: Side): HandPlan => ({ side, x: (side === 'L' ? 1 : -1) * palm.x, z: palm.z, y: top, from: 0.8, to: T.plant, release: Tr, until: Tr + 0.1 })
  // the trunk: leaning in to the plant, the back rounding over the hands in the push (the pelvis upright for the tuck), straightening in the flight, leaning into the landing
  const after = Math.max(apexT, Tr + 0.08)
  const p = trackOf([...pTrack, [after, -5], [touch - 0.05, 25], [touch + 0.22, 25], [end - 0.2, 0], [end, 0]])
  const at2 = new Float64Array(2)
  const solvedBend = (t: number): number => {
    pelvis(t, at2)
    return bendFor(at2[0]!, at2[1]!, p(t))
  }
  const bendAfter = trackOf([[Tr, solvedBend(Tr)], [after, 75], [touch, 25], [touch + 0.22, 32], [end - 0.2, 0], [end, 0]])
  const bendBefore = trackOf([[0, 0], [T.landL, 14], [T.load, BEND_LOAD]])
  const BLEND = 0.06
  const bend = (t: number): number => {
    if (t < T.plant) return bendBefore(t)
    if (t > Tr) return bendAfter(t)
    const solved = solvedBend(t)
    return t < T.plant + BLEND ? bendBefore(t) + (solved - bendBefore(t)) * smooth((t - T.plant) / BLEND) : solved
  }
  const flex = trackOf([[0, 0], [0.3, 25], [0.6, 100], [Tr, 80], [Tr + 0.12, 60], [touch, 45], [touch + 0.3, 30], [end - 0.2, 0], [end, 0]])
  const out = trackOf([[0, 0], [0.6, 10], [Tr + 0.12, 30], [touch, 30], [end - 0.2, 0], [end, 0]])
  const elbow = trackOf([[0, 0], [0.6, 20], [Tr + 0.12, 25], [end - 0.2, 0], [end, 0]])
  const supports: Support[] = [
    { kind: 'foot', side: 'L', from: 0, to: T.stepL, y: 0, on: 'floor' },
    { kind: 'foot', side: 'L', from: T.landL + 0.02, to: T.takeoff - 0.02, y: 0, on: 'floor' },
    { kind: 'foot', side: 'R', from: 0, to: T.landL, y: 0, on: 'floor' },
    { kind: 'foot', side: 'R', from: T.landR + 0.02, to: T.takeoff - 0.02, y: 0, on: 'floor' },
    { kind: 'hand', side: 'L', from: T.plant, to: Tr, y: top, on: 'top' },
    { kind: 'hand', side: 'R', from: T.plant, to: Tr, y: top, on: 'top' },
    { kind: 'foot', side: 'L', from: touch + 0.02, to: end, y: 0, on: 'floor' },
    { kind: 'foot', side: 'R', from: touch + 0.02, to: end, y: 0, on: 'floor' },
  ]
  return {
    duration: end,
    front,
    labels: labelled([0, 'stand'], [T.stepL, 'approach step'], [T.plant, 'hands planted'], [T.takeoff, 'take-off'], [Tr, 'hands let go'], [apexT, 'over'], [touch, 'lands'], [end - 0.1, 'stand']),
    angles: (t) => ({ ...spine(bend(t), p(t)), ...both('shoulder.flexion', flex(t)), ...both('shoulder.abduction', out(t)), ...both('elbow.flexion', elbow(t)) }),
    pelvis,
    feet,
    hands: [handOf('L'), handOf('R')],
    supports,
    flights: [{ from: Tr, to: touch }],
  }
}

/** The plans of a move to try for a body, in order: several for a move whose free choices depend on the body's proportions, one for the others. */
export const plansOf = (skeleton: Skeleton, kind: ObstacleKind, obstacle: Obstacle): readonly (() => Plan)[] =>
  kind === 'step_over' ? STEP_OVER_CHOICES.map((choice) => () => stepOver(skeleton, obstacle, choice)) : kind === 'vault' ? VAULT_CHOICES.map((choice) => () => vault(skeleton, obstacle, choice)) : [() => planOf(skeleton, kind, obstacle)]

export const planOf = (skeleton: Skeleton, kind: ObstacleKind, obstacle: Obstacle): Plan => {
  switch (kind) {
    case 'step_over':
      return stepOver(skeleton, obstacle)
    case 'crouch_under':
      return crouchUnder(skeleton, obstacle)
    case 'vault':
      return vault(skeleton, obstacle)
    default:
      throw new Error(`obstacle move ${kind}: not planned yet`)
  }
}
