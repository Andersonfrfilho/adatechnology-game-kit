import { createLegIk, dimsOf, trackOf } from './obstacle-solve'
import type { Dims, FootPlan, Flight, Obstacle, PelvisPath, Plan, Support, Track } from './obstacle-solve'
import type { Side } from './joints'
import { shellPointsOf } from './obstacle-check'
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
const both = (name: string, value: number): Record<string, number> => {
  const [joint, axis] = name.split('.') as [string, string]
  return { [`${joint}L.${axis}`]: value, [`${joint}R.${axis}`]: value }
}

const smoothMin = (a: number, b: number, k = 0.003): number => {
  const m = Math.min(a, b)
  return m - k * Math.log(Math.exp(-(a - m) / k) + Math.exp(-(b - m) / k))
}
const smooth = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

/**
 * The pelvis' path when the body is on its feet: its z along a track and its height as the plan wants it (`wanted`, metres), never higher than the planted legs allow (each leg at most `STRETCH` of its length from
 * the hip to the ankle, a leg off its surface letting go of that limit over its first 4 cm of lift), so the pelvis rides down when the feet are far apart and the legs never reach past straight.
 */
const STRETCH = 0.998
const standing = (dims: Dims, z: Track, wanted: Track, feet: Readonly<Record<Side, FootPlan>>, surface: Readonly<Record<Side, Track>> = { L: [[0, 0]], R: [[0, 0]] }, rise = Infinity): PelvisPath => {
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

const labelled = (...pairs: readonly (readonly [number, string])[]): readonly (readonly [number, string])[] => pairs

/** The sole's height over a box's top when a foot goes over it, metres: a foot passing over an obstacle is that clear of it. */
const FOOT_CLEARANCE = 0.04
/** The trail hip's outward turn (`internalRotation`, degrees) while that leg pushes off and swings over: its knee bends out to the side instead of forward into the box's edge (a hurdler's trail leg). */
const TRAIL_TURN = -40
/** And while it is in the air, past the push-off: little, so the swinging foot stays on its own side. */
const SWING_TURN = -10
/** The pelvis' fastest rise in a step over, m/s: the trail leg letting go of its limit as it lifts would otherwise throw the pelvis up 7 cm in one key. */
const STEP_RISE = 0.6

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

/** The plans of a move to try for a body, in order: several for a move whose free choices depend on the body's proportions, one for the others. */
export const plansOf = (skeleton: Skeleton, kind: ObstacleKind, obstacle: Obstacle): readonly (() => Plan)[] =>
  kind === 'step_over' ? STEP_OVER_CHOICES.map((choice) => () => stepOver(skeleton, obstacle, choice)) : [() => planOf(skeleton, kind, obstacle)]

export const planOf = (skeleton: Skeleton, kind: ObstacleKind, obstacle: Obstacle): Plan => {
  switch (kind) {
    case 'step_over':
      return stepOver(skeleton, obstacle)
    case 'crouch_under':
      return crouchUnder(skeleton, obstacle)
    default:
      throw new Error(`obstacle move ${kind}: not planned yet`)
  }
}
