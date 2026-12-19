import { palmOfWrist } from './hand-grip'
import { GRAVITY } from './motion'
import { boxDistance, shellPointsOf } from './obstacle-check'
import { FOOT_CLEARANCE, STEP_RISE, TUCK_KNEE_MAX, footLiftOf, labelled, levelHead, shoulderTableOf, smooth, standing } from './obstacle-plans'
import { dimsOf, trackOf } from './obstacle-solve'
import type { Dims, FootPlan, HandPlan, Obstacle, PelvisPath, Plan, Support, Track } from './obstacle-solve'
import { createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * "Subir no obstáculo" (`mantle`, owner 2026-12-17): the body ends standing at rest on the top of the box. Two plans, picked by what the body's legs reach:
 * - a top a step reaches (its top plus `FOOT_CLEARANCE` under the highest a foot lifts in a step, `footLiftOf`): the step up. The lead foot steps onto the top, the body rises over it on that leg, the trail foot
 *   comes up beside it and the body stands.
 * - a higher top: the hand mantle. A dip and a small two-footed hop (ballistic, `GRAVITY`) toward the face; both palms land flat on the top near its front edge (the arm IK) at the top of the hop; the arms pull and
 *   press the body up until they are nearly straight under the shoulders with the trunk leaning over the top, the legs hanging clear of the face; the lead foot comes up onto the top (a high step beside the
 *   hands), the body rises over it while the hands press and then let go, the trail foot comes up beside it and the body stands at rest on the top.
 * The timings, the hop's limits, how far onto the top the hands go and how the trunk leans are the owner's design targets (declared estimates, as the other obstacle moves': no opened source gives them); the
 * geometry (a palm flat on the top, a sole on it, nothing inside the box) and the flight are not.
 */

const DEG = Math.PI / 180
/** The keys of a sampled track, s. */
const STEP = 0.02
const sampled = (from: number, to: number, at: (t: number) => number): (readonly [number, number])[] => {
  const count = Math.max(1, Math.ceil((to - from) / STEP))
  return Array.from({ length: count + 1 }, (_, k) => {
    const t = from + ((to - from) * k) / count
    return [t, at(t)] as const
  })
}
/** A cubic from `p0` with speed `v0` to `p1` with speed `v1` over `span` seconds, read `u` seconds in. */
const hermite = (p0: number, v0: number, p1: number, v1: number, span: number, u: number): number => {
  const x = Math.min(Math.max(u / span, 0), 1)
  return (2 * x ** 3 - 3 * x ** 2 + 1) * p0 + (x ** 3 - 2 * x ** 2 + x) * span * v0 + (-2 * x ** 3 + 3 * x ** 2) * p1 + (x ** 3 - x ** 2) * span * v1
}

/** The surface a foot stands on: the floor, then the top from `on` (when its sole is over the top and clear of it). */
const surfaceOf = (top: number, on: number, end: number): Track => [[0, 0], [on, 0], [on + 0.04, top], [end + 1, top]]

/** Where a foot stands on a top `depth` deep from `front` (the ankle's z): the middle of the foot (between heel and toe tip) over the middle of the top. */
const ankleOnTop = (d: Dims, front: number, depth: number): number => front + depth / 2 - (d.toe - d.heel) / 2

/** How far short of the face the toes are at the start of the step up, as a share of the hip height. */
const STEP_UP_GAP = 0.3

/**
 * The step up onto a low top: the lead (left) foot rises, its sole `FOOT_CLEARANCE` over the top before its toes pass the face, and lands on the top; the pelvis rides forward over it and the lead leg lifts the
 * body as the trail heel rises; the trail foot lifts, comes over the edge as the lead did and lands beside it; the body stands at rest on the top.
 */
export const stepUp = (skeleton: Skeleton, obstacle: Obstacle): Plan => {
  const d = dimsOf(skeleton)
  const H = d.hip
  const top = (obstacle.base ?? 0) + obstacle.height
  const front = d.toe + STEP_UP_GAP * H
  const clear = top + FOOT_CLEARANCE
  const ankleOn = ankleOnTop(d, front, obstacle.depth)
  const ballOn = ankleOn + d.ball
  // the ankle's z with the toes 2 cm short of the face: the sole is clear of the top before the foot passes it
  const edge = front - d.toe - 0.02
  const T = { lift: 0.3, over: 0.7, land: 1.0, trail: 1.75, trailOver: 2.1, trailLand: 2.4 }
  const end = T.trailLand + 1.1
  const foot = (lift: number, over: number, land: number): FootPlan => ({
    z: [[0, d.ball], [lift, d.ball], [over, edge + d.ball], [land - 0.12, ballOn], [end, ballOn]],
    sole: [[0, 0], [lift, 0], [over, clear], [land - 0.12, clear], [land, top], [end, top]],
    pitch: [[0, 0]],
    ankle: [[0, 0], [lift, 12], [over, 15], [land, 0], [end, 0]],
    surface: surfaceOf(top, over, end),
    heelRise: true,
  })
  const feet = { L: foot(T.lift, T.over, T.land), R: foot(T.trail, T.trailOver, T.trailLand) }
  const surface = { L: feet.L.surface!, R: feet.R.surface! }
  const pelvisZ: Track = [[0, 0], [T.lift, 0.01], [T.land, 0.3 * ankleOn], [T.trail, 0.5 * ankleOn], [T.trailLand, ankleOn - 0.03], [end - 0.2, ankleOn], [end, ankleOn]]
  const wanted: Track = [[0, 0.992 * H], [T.land, 0.992 * H], [T.trailLand + 0.3, top + 0.992 * H], [end, top + 0.992 * H]]
  const lean = trackOf([[0, 0], [T.lift, 6], [T.land, 14], [T.trail, 10], [T.trailLand, 6], [end - 0.2, 0], [end, 0]])
  const arm = trackOf([[0, 0], [T.lift, 15], [T.trail, 12], [T.trailLand, 10], [end - 0.2, 0], [end, 0]])
  const elbow = trackOf([[0, 0], [T.lift, 20], [T.trailLand, 16], [end - 0.2, 0], [end, 0]])
  const supports: Support[] = [
    { kind: 'foot', side: 'L', from: 0, to: T.lift, y: 0, on: 'floor' },
    { kind: 'foot', side: 'R', from: 0, to: T.trail, y: 0, on: 'floor' },
    { kind: 'foot', side: 'L', from: T.land + 0.02, to: end, y: top, on: 'top' },
    { kind: 'foot', side: 'R', from: T.trailLand + 0.02, to: end, y: top, on: 'top' },
  ]
  return {
    duration: end,
    front,
    labels: labelled([0, 'stand'], [T.lift, 'lead foot up'], [T.land, 'lead foot on top'], [T.trail, 'trail foot up'], [T.trailLand, 'both feet on top'], [end - 0.4, 'stands on top']),
    angles: (t) => ({ ...levelHead(0, lean(t) * 0.55, lean(t) * 0.45), 'shoulderL.flexion': arm(t), 'shoulderR.flexion': -arm(t) * 0.6, 'elbowL.flexion': elbow(t), 'elbowR.flexion': elbow(t) }),
    pelvis: standing(d, pelvisZ, wanted, feet, surface, STEP_RISE),
    feet,
    hands: [],
    supports,
    flights: [],
  }
}

/** The palm's middle this far onto the top from its front face (the heel of the hand over the edge, the fingers on the top: a grip on the edge), and each hand this far out from its shoulder, metres. */
const HAND_IN = 0.035
const HAND_OUT = 0.03
/** The arm's stretch (a share of shoulder to wrist) at the press, the shoulder this far behind the wrist (degrees from the vertical). */
const PRESS = 0.95
const PRESS_TILT = 22
/** The arm's stretch when the palms land, and the shoulder over the palms then, as shares of the arm (shoulder to wrist): the body is caught with the arms reaching forward and down. */
const CATCH_ARM = 0.86
const CATCH_UP = 0.3
const CATCH_HIGH = 0.7
/** The trunk at the catch: the pelvis' lean and the back's rounding, degrees. */
const LEAN_C = 0
const BEND_C = 25
/** The hop's rise, the least and the most, as shares of the hip height: a body that the most cannot bring to where its palms reach the top is not given the move. */
const HOP_MIN = 0.06
const HOP_MAX = 0.3
/**
 * The hip's flexion when a foot has come up in front of the hip (the knee to the chest), degrees (its range ends at 120, `joints.json`, relative to the pelvis: the thigh is this plus the pelvis' lean from
 * straight down); the knee clears the box by this (over its radius), and the hip the knee's room by this, metres.
 */
const HIP_UP = 116
/** How folded the leg is while its knee rises (degrees of knee flexion), and the share of the fold the rise takes (the shank swings forward over the rest). */
const TUCK = 124
const RAISE = 0.6
const KNEE_GAP = 0.02
const HIP_GAP = 0.02
/** The ankle's dorsiflexion (degrees) while the foot swings up onto the top. */
const SWING_DORSI = 18
/** The hip's height over the trail ankle when the trail foot lands on the top, a share of the leg. */
const LAND_LEG = 0.95
/** How far the pelvis sinks for the hop, a share of the hip height. */
const LOAD = 0.14
/** The hands stay on the top while the shoulder is within this share of the arm (shoulder to wrist) of the wrist. */
const RELEASE = 0.97
/** A hanging leg: hip to ankle at this share of the leg's length, the ankle this far behind the hip, metres. */
const HANG = 0.95
const HANG_BACK = 0.04
/** The body's shell stays this far off the box, metres, where the plan places the pelvis by it. */
const SHELL_GAP = 0.02

/**
 * The free choices of a hand mantle: how far short of the face the toes start (a share of the hip height), and the trunk at the press: the pelvis' lean (negative: tilted back, so the hip has the flexion
 * left to bring the lead knee up to the chest; the hip's range is relative to the pelvis) and the back's rounding (degrees, at most 90 applied: `spineOf`) that carries the shoulders forward over the hands;
 * how far the hips come forward (metres, the shell allowing) while the lead foot goes over the edge and down, and how much further back the pelvis tilts (degrees) while the lead knee comes up (more hip
 * flexion for a short body; too much takes the shoulders out of the palms' reach).
 */
export type MantleChoice = { readonly gap: number; readonly lean: number; readonly bend: number; readonly forward: number; readonly back: number }
export const MANTLE: MantleChoice = { gap: 0.45, lean: 0, bend: 88, forward: 0, back: 0 }
/** Tried in order (the first the checks pass is the move): the last two are what the shortest adult of the grid (p5 woman) needs on the ledge and on the parapet. */
export const MANTLE_CHOICES: readonly MantleChoice[] = [
  MANTLE,
  { ...MANTLE, forward: 0.04 },
  { ...MANTLE, forward: 0.08 },
  { ...MANTLE, lean: -6 },
  { ...MANTLE, gap: 0.6 },
  { ...MANTLE, lean: -12, bend: 95, forward: 0.04 },
  { ...MANTLE, lean: -12, bend: 95, forward: 0.04, back: 3 },
]

/** The trunk of the mantle: the pelvis' lean and the back's rounding (lumbar 60%, thoracic 40%), the head held level. */
const spineOf = (bend: number, lean: number): Record<string, number> => levelHead(lean, Math.min(54, 0.6 * bend), Math.min(36, 0.4 * bend), 0.45)

/** What decides between the plans and whether the hands reach: the highest a foot lifts in a step, the top's height, and where the shoulder is at the top of the strongest hop. */
export type MantleReach = {
  readonly step: boolean
  readonly lift: number
  readonly top: number
  /** The shoulder's height at the top of the highest hop (`HOP_MAX`), and the most it can be under the palms and still put them on the top (`CATCH_ARM` of the arm). */
  readonly shoulder: number
  readonly reach: number
  readonly ok: boolean
}

export const mantleReach = (skeleton: Skeleton, obstacle: Obstacle): MantleReach => {
  const d = dimsOf(skeleton)
  const top = (obstacle.base ?? 0) + obstacle.height
  const lift = footLiftOf(skeleton)
  const step = top + FOOT_CLEARANCE <= lift
  const up = shoulderTableOf(skeleton, spineOf, 90)(LEAN_C, BEND_C)[1]
  const shoulder = d.hip * (1 + HOP_MAX) + up
  const reach = CATCH_ARM * (d.arm - palmOfWrist(skeleton, 'L'))
  return { step, lift, top, shoulder, reach, ok: step || shoulder + reach >= top + d.palm / 2 }
}

/** The most the body's shell (torso, neck, head) is inside the box with the pelvis at (z, y) and the trunk as `spineOf(bend, lean)` (the limbs at rest), metres. */
const createShellReader = (skeleton: Skeleton, front: number, obstacle: Obstacle) => {
  const posed = createPosedSkeleton(skeleton)
  const pose = new Float64Array(skeleton.poseSize)
  const height = skeleton.reference[skeleton.index.get('pelvis')! * 3 + 1]!
  const placed = { front, obstacle }
  return (z: number, y: number, lean: number, bend: number): number => {
    pose.fill(0)
    for (const [name, value] of Object.entries(spineOf(bend, lean))) pose[poseSlot(skeleton, name.split('.')[0]!, name.split('.')[1]!)] = value
    pose[1] = y - height
    pose[2] = z
    poseSkeleton(skeleton, pose, posed, false)
    let worst = -Infinity
    shellPointsOf(skeleton, posed, (x, py, pz) => {
      worst = Math.max(worst, -boxDistance(placed, x, py, pz))
    })
    return worst
  }
}

/** The hand mantle (see the head of the file). */
export const handMantle = (skeleton: Skeleton, obstacle: Obstacle, choice: MantleChoice = MANTLE): Plan => {
  const d = dimsOf(skeleton)
  const H = d.hip
  const g = GRAVITY
  const top = (obstacle.base ?? 0) + obstacle.height
  const depth = obstacle.depth
  const L = d.thigh + d.shank
  const front = d.toe + choice.gap * H
  const back = front + depth
  const wristBack = palmOfWrist(skeleton, 'L')
  const aw = d.arm - wristBack
  const palm = { x: d.shoulderX + HAND_OUT, y: top, z: front + Math.min(HAND_IN, depth / 2) }
  const wrist = { z: palm.z - wristBack, y: top + d.palm / 2 }
  const shoulderOf = shoulderTableOf(skeleton, spineOf, 90)
  const shellIn = createShellReader(skeleton, front, obstacle)
  /** The furthest forward the pelvis may be, up to `wantedZ`, at height y with the trunk so, for the shell to stay `SHELL_GAP` off the box (bisection). */
  const safeZ = (wantedZ: number, y: number, lean: number, bend: number): number => {
    if (shellIn(wantedZ, y, lean, bend) <= -SHELL_GAP) return wantedZ
    let lo = wantedZ - 1
    let hi = wantedZ
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2
      if (shellIn(mid, y, lean, bend) <= -SHELL_GAP) lo = mid
      else hi = mid
    }
    return lo
  }
  const thighEnd = skeleton.measures.sections.thigh.distal
  const kneeR = Math.min(thighEnd.breadth, thighEnd.depth) / 2 + KNEE_GAP
  /**
   * How far behind the face the hip must be, at height y, for a knee that rises in front of it to be over the top before it reaches the face: the knee is at the top's height (plus its radius) when the thigh
   * is `acos(...)` from straight down; past a right angle the knee is furthest forward with the thigh level. A hip a thigh over the top needs nothing.
   */
  const kneeBack = (y: number): number => {
    const c = (y - (top + kneeR)) / d.thigh
    if (c >= 1) return 0
    const theta = Math.acos(Math.max(-1, c))
    return kneeR + d.thigh * (theta <= Math.PI / 2 ? Math.sin(theta) : 1)
  }
  /**
   * How far ahead of the hip, at height y, the toes of a foot tucked behind a raised knee reach (the thigh `HIP_UP` from straight down, the knee folded `TUCK`, the foot square to the shank)
   * while that foot is lower than the top's clearance: it must stay behind the face. Nothing once it is above.
   */
  const tuckedToe = (y: number): number => {
    const theta = (HIP_UP - choice.lean) * DEG
    const psi = theta - TUCK * DEG
    const ankleY = y - d.thigh * Math.cos(theta) - d.shank * Math.cos(psi)
    if (ankleY - d.ankle > top + FOOT_CLEARANCE) return 0
    // the ankle still turning up as the knee rises: read with the foot square to the shank
    const pitch = psi
    return d.thigh * Math.sin(theta) + d.shank * Math.sin(psi) + d.toe * Math.cos(pitch) + d.ankle * Math.sin(pitch) + 0.01
  }
  // the press: the arm `PRESS` of its length, the shoulder behind the wrist by `tilt` from the vertical (the wrist's extension holds the palm flat on the top only with the forearm leaning back); the shoulder
  // leaves the hands further behind (a larger tilt) until the hip is far enough back for the lead knee to come up in front of the face
  const [aheadP, upP] = shoulderOf(choice.lean, choice.bend)
  let zP = 0
  let yP = 0
  for (let tilt = PRESS_TILT; tilt <= 60; tilt += 1) {
    zP = wrist.z - Math.sin(tilt * DEG) * PRESS * aw - aheadP
    yP = wrist.y + Math.cos(tilt * DEG) * PRESS * aw - upP
    if (zP <= front - Math.max(kneeBack(yP), tuckedToe(yP)) - HIP_GAP) break
  }
  zP = safeZ(zP, yP, choice.lean, choice.bend)
  // where the feet stand on the top: the heel just past the front edge (as near as the hip reaches), the toes short of the back face
  const ankleOn = Math.min(front + d.heel + 0.01, back - d.toe - 0.01)
  const clearAnkle = top + FOOT_CLEARANCE + d.ankle
  // the catch at the top of the hop: the shoulder `CATCH_UP` of the arm over the wrist if the hop allows, the arm at `CATCH_ARM`; over a low top the back rounds until the shoulder is no higher over the
  // wrist than `CATCH_HIGH` of the arm (the hands reach down to it)
  const yK = H
  let bendC = BEND_C
  let [aheadC, upC] = shoulderOf(LEAN_C, bendC)
  const rise = Math.min(HOP_MAX * H, Math.max(HOP_MIN * H, wrist.y + CATCH_UP * aw - upC - yK))
  const yC = yK + rise
  while (bendC < 90 && yC + upC - wrist.y > CATCH_HIGH * aw) {
    bendC += 5
    ;[aheadC, upC] = shoulderOf(LEAN_C, bendC)
  }
  const dyC = yC + upC - wrist.y
  const reachC = CATCH_ARM * aw
  const zC = safeZ(wrist.z - Math.sqrt(Math.max(0, reachC * reachC - dyC * dyC)) - aheadC, yC, LEAN_C, bendC)
  // the hop: from the bottom of the dip the legs push the pelvis from rest to the take-off speed; it flies to the catch
  const tau = Math.sqrt((2 * rise) / g)
  const vy = g * tau
  const zLoad = -0.03
  const zK = Math.min(zC - 0.04, 0.12 * H)
  const vz = (zC - zK) / tau
  const yLoad = (1 - LOAD) * H
  const T = { dip: 0.25, load: 0.65, takeoff: 0.9 }
  const thrust = T.takeoff - T.load
  const Tc = T.takeoff + tau
  const pullSpan = 0.35 + 0.9 * Math.hypot(zP - zC, yP - yC)
  const Tp = Tc + pullSpan
  // the lead foot: folds up in front of the hip (the knee to the chest, the foot above the top), goes over the edge and down onto the top (`Ts`)
  const Tf = Tp + 0.45
  const To = Tf + 0.3
  const Ts = To + 0.2
  // then the body rises on the lead leg (the arms pressing until the shoulder leaves their reach) to where a trail knee coming up is over the top, the trail foot folds up and comes down beside the lead
  const yQ = Math.max(yP, top + kneeR + d.thigh + 0.02)
  // once the lead knee is up (its foot over the top) the hips come forward a little while that foot goes over the edge and down, so the leg reaches its place on the top within the hip's flexion
  const zS = Math.max(zP, Math.min(ankleOn - 0.25 * L, safeZ(zP + choice.forward, yP, choice.lean, choice.bend)))
  const zQ = Math.max(zS, Math.min(ankleOn - 0.25 * L, zP + 0.4 * (ankleOn - zP)))
  const Tq = Ts + 0.4 + 1.2 * Math.max(0, yQ - yP)
  const Tg = Tq + 0.45
  const Tto = Tg + 0.3
  const Tt = Tto + 0.2
  const end = Tt + 1.1
  const lean = trackOf([[0, 0], [T.dip, 6], [T.load, 14], [T.takeoff, 6], [Tc, LEAN_C], [Tp, choice.lean], [Tp + RAISE * (Tf - Tp), choice.lean - choice.back], [Ts, choice.lean - choice.back], [Tq, choice.lean + 10], [Tt, 8], [end - 0.25, 0], [end, 0]])
  const bend = trackOf([[0, 0], [T.dip, 8], [T.load, 20], [T.takeoff, 8], [Tc, bendC], [Tp, choice.bend], [Ts, choice.bend], [Tq, 50], [Tt, 20], [end - 0.25, 0], [end, 0]])
  const surfaces = { L: surfaceOf(top, To, end), R: surfaceOf(top, Tto, end) }
  const air = (t: number, out: Float64Array): void => {
    const s = t - T.takeoff
    out[0] = zK + vz * s
    out[1] = yK + vy * s - (g * s * s) / 2
  }
  const pull = (t: number, out: Float64Array): void => {
    out[0] = hermite(zC, vz, zP, 0, pullSpan, t - Tc)
    out[1] = hermite(yC, 0, yP, 0, pullSpan, t - Tc)
  }
  const before = (t: number, out: Float64Array): void => (t <= Tc ? air(t, out) : pull(t, out))
  /** A leg hanging from the hip (z, y): its ankle a little behind the hip, the leg `HANG` of its length, never in front of `faceAnkle`. */
  const faceAnkle = front - d.toe - 0.03
  const hangOf = (hipZ: number, hipY: number, out: Float64Array): void => {
    const az = Math.min(hipZ - HANG_BACK, faceAnkle)
    out[0] = az
    out[1] = hipY - Math.sqrt(Math.max(0, (HANG * L) ** 2 - (hipZ - az) ** 2))
  }
  /** The ankle of a leg with the thigh `theta` and the shank `psi` from straight down (forward positive, radians), the hip at (z, y). */
  const foldOf2 = (hipZ: number, hipY: number, theta: number, psi: number, out: Float64Array): void => {
    out[0] = hipZ + d.thigh * Math.sin(theta) + d.shank * Math.sin(psi)
    out[1] = hipY - d.thigh * Math.cos(theta) - d.shank * Math.cos(psi)
  }
  /**
   * A foot coming up onto the top from the hang, read at `t` for the hip at (z, y): from `from` to `fold` the knee rises in front of the hip to `KNEE_UP` (the foot first tucked behind it, then the shank swinging
   * forward until the foot is above the top), from `fold` to `over` the ankle goes forward over the edge with the sole clear of the top, from `over` to `down` it comes down onto its place.
   */
  const comeUp = (t: number, hipZ: number, hipY: number, from: number, fold: number, over: number, down: number, out: Float64Array): void => {
    // the thigh's angle from straight down at the end of the rise: the hip's flexion `HIP_UP` less the pelvis' lean then (the hip's range is the pelvis')
    const knee = ((HIP_UP - lean(Math.min(t, fold))) * Math.PI) / 180
    const hung = new Float64Array(2)
    hangOf(hipZ, hipY, hung)
    const theta0 = Math.atan2(hung[0]! - hipZ, hipY - hung[1]!)
    // the shank at the end of the fold: as far forward as puts the ankle at least `clearAnkle` (the knee at `KNEE_UP`), and the leg no more folded than `TUCK_KNEE_MAX`
    const kneeY = hipY - d.thigh * Math.cos(knee)
    const lift = Math.min(1, Math.max(-1, (kneeY - clearAnkle - 0.02) / d.shank))
    const psiMin = knee - (TUCK_KNEE_MAX * Math.PI) / 180
    let psi1 = Math.max(psiMin, Math.min(knee, Math.acos(lift)))
    // the foot hangs square to the shank (less the ankle's `SWING_DORSI`): a shank swung forward points the toes down, so it swings no further than keeps the toe end of the sole clear of the top
    const toeEndY = (psi: number): number => {
      const pitch = psi - SWING_DORSI * DEG
      return kneeY - d.shank * Math.cos(psi) - d.ankle * Math.cos(pitch) - d.toe * Math.max(0, Math.sin(pitch))
    }
    while (psi1 > psiMin && toeEndY(psi1) < top + FOOT_CLEARANCE) psi1 = Math.max(psiMin, psi1 - DEG)
    // the foot tucked behind the knee while the knee rises (the toes stay behind the face), the leg folded `TUCK` degrees
    const psiTuck = knee - (TUCK * Math.PI) / 180
    const folded = new Float64Array(2)
    foldOf2(hipZ, hipY, knee, psi1, folded)
    if (t <= from) {
      out[0] = hung[0]!
      out[1] = hung[1]!
      return
    }
    if (t <= fold) {
      // the knee rises with the foot tucked behind it, then the shank swings forward (the knee up) until the foot is over the top
      const u = (t - from) / (fold - from)
      const theta = theta0 + (knee - theta0) * smooth(u / RAISE)
      // the knee folds to `TUCK` in the first half of the rise (the heel toward the seat), so the foot trails behind the knee as it comes forward
      const psi = u < RAISE ? theta - ((TUCK * Math.PI) / 180) * smooth(u / (0.5 * RAISE)) : psiTuck + (psi1 - psiTuck) * smooth((u - RAISE) / (1 - RAISE))
      foldOf2(hipZ, hipY, theta, psi, out)
      return
    }
    const u = Math.min(1, (t - fold) / (down - fold))
    const split = (over - fold) / (down - fold)
    // the foot goes forward only once it is on its way up, so the heel clears the edge
    const zAt = folded[0]! + (ankleOn - folded[0]!) * smooth(Math.max(0, u - 0.35 * split) / (0.65 * split))
    const high = Math.max(folded[1]!, clearAnkle + 0.02)
    const yAt = u < split ? folded[1]! + (high - folded[1]!) * smooth(u / (split * 0.5)) : high + (top + d.ankle - high) * smooth((u - split) / (1 - split))
    out[0] = zAt
    out[1] = yAt
  }
  const onBall = d.toe * Math.sin(35 * DEG) + d.ankle * Math.cos(35 * DEG) + 0.01
  const footTracks = (hipAt: (t: number, out: Float64Array) => void, from: number, fold: number, over: number, down: number) => {
    const ankleZ: (readonly [number, number])[] = []
    const ankleY: (readonly [number, number])[] = []
    const hip = new Float64Array(2)
    const a = new Float64Array(2)
    for (const [t] of sampled(T.takeoff + STEP, down, (x) => x)) {
      hipAt(t, hip)
      comeUp(t, hip[0]!, hip[1]!, from, fold, over, down, a)
      // just off the floor the foot is still on its ball, pointed: the ankle no lower than it was at the take-off, while the hang catches up
      if (t - T.takeoff < 0.3) a[1] = Math.max(a[1]!, onBall + 0.4 * (t - T.takeoff))
      ankleZ.push([t, a[0]!])
      ankleY.push([t, a[1]!])
    }
    return { ankleZ, ankleY }
  }
  /** The ankle's dorsiflexion (degrees) that sets the foot flat on its place on the top for the hip at (z, y), the knee forward: the foot comes down already level, its heel not dipping into the top. */
  const flatAnkleFor = (hipZ: number, hipY: number): number => {
    const dz = ankleOn - hipZ
    const dy = hipY - (top + d.ankle)
    const dist = Math.min(L - 1e-6, Math.hypot(dz, dy))
    const theta = Math.atan2(dz, dy) + Math.acos(Math.min(1, (d.thigh ** 2 + dist ** 2 - d.shank ** 2) / (2 * d.thigh * dist)))
    const psi = Math.atan2(ankleOn - (hipZ + d.thigh * Math.sin(theta)), hipY - d.thigh * Math.cos(theta) - (top + d.ankle))
    return Math.max(-40, Math.min(SWING_DORSI, -psi / DEG))
  }
  const footOf = (tracks: { ankleZ: (readonly [number, number])[]; ankleY: (readonly [number, number])[] }, from: number, fold: number, over: number, down: number, surface: Track, landAnkle: number): FootPlan => ({
    z: [[0, d.ball], [T.takeoff, d.ball], ...tracks.ankleZ.map(([t, v]) => [t, v + d.ball] as const), [end, ankleOn + d.ball]],
    sole: [[0, 0], [T.takeoff, 0], ...tracks.ankleY.map(([t, v]) => [t, Math.max(0, v - d.ankle)] as const), [end, top]],
    ankleZ: [[0, 0], [T.takeoff, 0], ...tracks.ankleZ, [end, ankleOn]],
    // the ankle's height in the air, and on the floor the start the leg's solve is aimed from (on the ball at the push)
    air: [[0, d.ankle], [T.load, d.ankle], [T.takeoff, onBall], ...tracks.ankleY, [end, top + d.ankle]],
    pitch: [[0, 0], [T.load, 0], [T.takeoff, -35], [T.takeoff + 0.3, 0], [end, 0]],
    ankle: [[0, 0], [T.takeoff, -20], [T.takeoff + 0.06, 10], [from, 0], [from + 0.3 * RAISE * (fold - from), SWING_DORSI], [over, SWING_DORSI], [down - 0.06, landAnkle], [down + 0.15, 0], [end, 0]],
    surface,
    heelRise: true,
  })
  // the lead foot comes up while the hip holds the press; the pelvis on the lead leg after it (the trail foot hangs: no limit from it), then the trail foot comes up from the hips as they rise
  const leadZ = trackOf([[Tp, zP], [Tf, zP], [Ts, zS]])
  const holdP = (t: number, out: Float64Array): void => {
    if (t < Tp) return before(t, out)
    out[0] = leadZ(t)
    out[1] = yP
  }
  const leadFoot = footOf(footTracks(holdP, Tp, Tf, To, Ts), Tp, Tf, To, Ts, surfaces.L, flatAnkleFor(zS, yP))
  const post = standing(
    d,
    // the hips hold back while the trail knee comes up (so the tucked foot stays behind the face), then go forward and up over the lead foot as the trail foot goes over the edge and down: a shank no
    // more slanted than the ankle bends when it lands
    [[Tp, zP], [Tf, zP], [Ts, zS], [Tq, zQ], [Tg, zQ], [Tto, ankleOn - 0.14 * L], [Tt, ankleOn - 0.01 * L], [end - 0.2, ankleOn], [end, ankleOn]],
    [[Tp, yP], [Ts, yP], [Tq, yQ], [Tto + 0.12, Math.max(yQ + 0.03, top + d.ankle + LAND_LEG * L)], [Tt, Math.max(yQ + 0.04, top + d.ankle + LAND_LEG * L + 0.01)], [Tt + 0.6, top + 0.992 * H], [end, top + 0.992 * H]],
    // the lead foot limits the hips only once it is over the top (a hanging foot near the floor, a child's, would pull them down at the press)
    { L: { ...leadFoot, sole: [[0, 10], [To, 10], ...leadFoot.sole.filter(([t]) => t > To + 0.05)] }, R: { z: [[0, d.ball]], sole: [[0, 10]], pitch: [[0, 0]] } },
    surfaces,
    STEP_RISE,
  )
  const afterP = (t: number, out: Float64Array): void => (t < Tp ? before(t, out) : post(t, out))
  const landAt = new Float64Array(2)
  post(Tt, landAt)
  const feet: Record<'L' | 'R', FootPlan> = { L: leadFoot, R: footOf(footTracks(afterP, Tq, Tg, Tto, Tt), Tq, Tg, Tto, Tt, surfaces.R, flatAnkleFor(landAt[0]!, landAt[1]!)) }
  const preStanding = standing(
    d,
    [[0, 0], [T.dip, 0], [T.load, zLoad], ...sampled(T.load, T.takeoff, (t) => hermite(zLoad, 0, zK, vz, thrust, t - T.load)).slice(1), [T.takeoff + 0.05, zK + 0.05 * vz]],
    [[0, 0.992 * H], [T.dip, 0.97 * H], [T.load, yLoad], ...sampled(T.load, T.takeoff, (t) => hermite(yLoad, 0, yK, vy, thrust, t - T.load)).slice(1), [T.takeoff + 0.05, yK + 0.05 * vy]],
    feet,
    surfaces,
  )
  const pelvis: PelvisPath = (t, out) => {
    if (t <= T.takeoff) preStanding(t, out)
    else afterP(t, out)
  }
  // the hands: they leave the sides as the arms swing up in the push, land on the top at the catch, and let go once the shoulder rises out of their reach
  const at = new Float64Array(2)
  let Tr = end - 0.4
  for (let t = Ts; t < end; t += STEP) {
    pelvis(t, at)
    const [ahead, up] = shoulderOf(lean(t), bend(t))
    if (Math.hypot(at[0]! + ahead - wrist.z, at[1]! + up - wrist.y, HAND_OUT) > RELEASE * aw) {
      Tr = t - STEP
      break
    }
  }
  const handOf = (side: 'L' | 'R'): HandPlan => ({ side, x: (side === 'L' ? 1 : -1) * palm.x, z: palm.z, y: top, from: T.takeoff, to: Tc, release: Tr, until: Tr + 0.25 })
  const flex = trackOf([[0, 0], [T.dip, -15], [T.load, -35], [T.takeoff, 120], [Tc, 125], [Tr, 100], [Tr + 0.3, 60], [end - 0.25, 0], [end, 0]])
  // the free hand turned palm down (the wrist extended) while it leaves the top, so its fingers do not dip into it
  const wristTurn = trackOf([[0, 0], [Tr - 0.1, 0], [Tr, -45], [Tr + 0.3, -30], [end - 0.25, 0], [end, 0]])
  const out = trackOf([[0, 0], [T.takeoff, 10], [Tr + 0.3, 12], [end - 0.25, 0], [end, 0]])
  // the elbows bend as the arms swing up past the face, so the hands rise in front of it
  const elbow = trackOf([[0, 0], [T.load, 15], [T.load + 0.12, 95], [T.takeoff, 60], [Tc, 30], [Tr + 0.3, 30], [end - 0.25, 0], [end, 0]])
  const supports: Support[] = [
    { kind: 'foot', side: 'L', from: 0, to: T.takeoff - 0.02, y: 0, on: 'floor' },
    { kind: 'foot', side: 'R', from: 0, to: T.takeoff - 0.02, y: 0, on: 'floor' },
    { kind: 'hand', side: 'L', from: Tc, to: Tr, y: top, on: 'top' },
    { kind: 'hand', side: 'R', from: Tc, to: Tr, y: top, on: 'top' },
    { kind: 'foot', side: 'L', from: Ts + 0.02, to: end, y: top, on: 'top' },
    { kind: 'foot', side: 'R', from: Tt + 0.02, to: end, y: top, on: 'top' },
  ]
  return {
    duration: end,
    front,
    labels: labelled([0, 'stand'], [T.load, 'dip'], [T.takeoff, 'hop'], [Tc, 'hands on top'], [Tp, 'press'], [Tf, 'knee up'], [Ts, 'lead foot on top'], [Tr, 'hands let go'], [Tt, 'both feet on top'], [end - 0.4, 'stands on top']),
    angles: (t) => ({ ...spineOf(bend(t), lean(t)), 'shoulderL.flexion': flex(t), 'shoulderR.flexion': flex(t), 'shoulderL.abduction': out(t), 'shoulderR.abduction': out(t), 'elbowL.flexion': elbow(t), 'elbowR.flexion': elbow(t), 'wristL.flexion': wristTurn(t), 'wristR.flexion': wristTurn(t) }),
    pelvis,
    feet,
    hands: [handOf('L'), handOf('R')],
    supports,
    flights: [{ from: T.takeoff, to: Tc }],
  }
}

/** The plans of the mantle to try for a body, in order: the step up for a top a step reaches, else the hand mantles. */
export const mantlePlans = (skeleton: Skeleton, obstacle: Obstacle): readonly (() => Plan)[] =>
  mantleReach(skeleton, obstacle).step ? [() => stepUp(skeleton, obstacle)] : MANTLE_CHOICES.map((choice) => () => handMantle(skeleton, obstacle, choice))
