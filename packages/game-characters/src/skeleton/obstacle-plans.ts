import { createLegIk, dimsOf, trackOf } from './obstacle-solve'
import type { Dims, FootPlan, Flight, Obstacle, PelvisPath, Plan, Support, Track } from './obstacle-solve'
import type { Side } from './joints'
import { shellPointsOf } from './obstacle-check'
import { createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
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
const standing = (dims: Dims, z: Track, wanted: Track, feet: Readonly<Record<Side, FootPlan>>, surface: Readonly<Record<Side, Track>> = { L: [[0, 0]], R: [[0, 0]] }): PelvisPath => {
  const pz = trackOf(z)
  const py = trackOf(wanted)
  const f = (['L', 'R'] as const).map((side) => ({ z: trackOf(feet[side].z), sole: trackOf(feet[side].sole), pitch: trackOf(feet[side].pitch), surface: trackOf(surface[side]) }))
  const length = dims.thigh + dims.shank
  return (t, out) => {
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
    out[0] = zp
    out[1] = y
  }
}

const labelled = (...pairs: readonly (readonly [number, string])[]): readonly (readonly [number, string])[] => pairs

/** The sole's height over a box's top when a foot goes over it, metres: a foot passing over an obstacle is that clear of it. */
const FOOT_CLEARANCE = 0.04

/** A step over a low obstacle (`obstacle.height` up to what the lead leg lifts the foot over): the lead leg steps over and lands beyond it, the trail leg follows, both feet end side by side past it. */
const stepOver = (skeleton: Skeleton, obstacle: Obstacle): Plan => {
  const d = dimsOf(skeleton)
  const h = (obstacle.base ?? 0) + obstacle.height
  const front = d.toe + 0.1
  const back = front + obstacle.depth
  const clear = h + FOOT_CLEARANCE
  // where the ankle lands past the back face: the heel a little beyond it
  const land = back + d.heel + 0.04
  const edge = front - d.toe - 0.04
  const mid = (front + back) / 2
  const past = back + d.heel + 0.02
  // the feet are planned by the ankle's z when flat (the ball of the foot is `ball` ahead of it), and held by the ball: a heel that rises turns on it
  const foot = (z: Track, sole: Track, pitch: Track, ankle?: Track): FootPlan => ({ z: z.map(([t, v]) => [t, v + d.ball] as const), sole, pitch, ...(ankle ? { ankle } : {}) })
  const lead = foot(
    [[0, 0], [0.4, 0], [0.65, Math.max(edge, 0.02)], [0.95, mid], [1.15, past], [1.35, land], [3.2, land]],
    [[0, 0], [0.4, 0], [0.65, clear], [0.95, clear], [1.15, clear * 0.8], [1.35, 0], [3.2, 0]],
    [[0, 0], [0.4, 0], [0.65, -12], [0.95, -8], [1.15, -4], [1.35, 8], [1.5, 0], [1.75, -32], [2.4, -32], [2.7, 0], [3.2, 0]],
  )
  const trail = foot(
    [[0, 0], [1.55, 0], [1.8, Math.max(edge, 0.02)], [2.1, mid], [2.3, past], [2.55, land - 0.03], [3.2, land - 0.03]],
    [[0, 0], [1.55, 0], [1.8, clear], [2.1, clear], [2.3, clear * 0.8], [2.55, 0], [3.2, 0]],
    [[0, 0], [1.25, 0], [1.45, -45], [1.55, -45], [1.8, -12], [2.1, -8], [2.3, -4], [2.55, 8], [2.7, 0], [3.2, 0]],
    [[0, 5], [1.55, 20], [2.1, 12], [2.55, 5], [3.2, 5]],
  )
  const feet = { L: lead, R: trail }
  const pelvisZ: Track = [[0, 0], [0.4, 0.02], [0.65, 0.04], [0.95, 0.08], [1.15, 0.16], [1.35, 0.3], [1.55, 0.32], [1.8, 0.34], [2.1, land * 0.5], [2.4, land * 0.8], [2.7, land * 0.98], [2.9, land], [3.2, land]]
  const wanted: Track = [[0, d.hip * 0.992], [3.2, d.hip * 0.992]]
  const lean = trackOf([[0, 0], [0.65, 9], [1.15, 12], [1.55, 8], [2.1, 12], [2.55, 7], [3.2, 0]])
  const arm = trackOf([[0, 0], [0.7, 18], [1.2, 12], [1.9, 18], [2.4, 10], [3.2, 0]])
  const out = trackOf([[0, 0], [0.7, 14], [1.2, 12], [1.9, 14], [2.4, 10], [3.2, 0]])
  const elbow = trackOf([[0, 0], [0.7, 20], [2.4, 16], [3.2, 0]])
  const supports: Support[] = [
    { kind: 'foot', side: 'R', from: 0, to: 1.55, y: 0, on: 'floor' },
    { kind: 'foot', side: 'L', from: 0, to: 0.4, y: 0, on: 'floor' },
    { kind: 'foot', side: 'L', from: 1.4, to: 3.2, y: 0, on: 'floor' },
    { kind: 'foot', side: 'R', from: 2.65, to: 3.2, y: 0, on: 'floor' },
  ]
  return {
    duration: 3.2,
    front,
    labels: labelled([0, 'stand'], [0.4, 'lead foot lifts'], [0.95, 'over'], [1.35, 'lead lands'], [1.55, 'trail foot lifts'], [2.1, 'over'], [2.55, 'trail lands'], [3.0, 'stand']),
    angles: (t) => ({ ...levelHead(0, lean(t) * 0.55, lean(t) * 0.45), ...both('shoulder.flexion', arm(t)), ...both('shoulder.abduction', out(t)), ...both('elbow.flexion', elbow(t)) }),
    pelvis: standing(d, pelvisZ, wanted, feet),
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
