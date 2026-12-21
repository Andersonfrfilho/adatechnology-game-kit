import { SUPPORT_STRIDE, createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { Side } from './joints'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * The legs of a sideways gait (owner, 2026-12-18): the step-close walk and the gallop of a body that travels to one side while it faces the other way.
 *
 * Measured on the 100STYLE Dataset (Ian Mason, CC BY 4.0, "The 100STYLE Dataset - Ian Mason": ONE actor, ten styles; the proportions are used, never the absolute speeds), the CMU Graphics Lab Motion Capture Database
 * (mocap.cs.cmu.edu; 41_02, 41_03, 83_*) and the ACCAD Open Motion Project, Ohio State (CC BY 3.0): the sideways walk is a step and a close, never a crossing (the least gap of the ankles along the pelvis' axis, over every
 * sideways stretch, 0.112 m; 100% of the stretches), the lead foot lands 0.53 to 0.80 m ahead of the other and the trail foot closes to 0.13 to 0.24 m behind it, 1.44 steps/s at 0.47 m/s (a step of 0.39 m), the swing foot
 * clears the floor by 6 cm (the walk's 13 cm), and from about 0.9 m/s the gait is a gallop (26% of the cycle in flight, the contacts alternating at a ratio of 0.45 to 0.66).
 *
 * `sideGaitLegs` is the generator of those legs. A step-close cycle is described in the pelvis' frame: the pelvis moves along the travel axis at a constant speed, a foot in contact stays where it landed (so, seen
 * from the pelvis, it goes back at that speed: it does not slide), and a foot in swing goes from where it left the floor to where it lands on a smoothstep of the world position (zero speed at both ends), with
 * `clearanceOfHipHeight` of height. The pelvis' height follows from the legs (the leg is never longer than `REACH` of its straight length, so the wider the feet the lower the pelvis). Each leg is then solved (the hip's
 * flexion and abduction, the knee's flexion and the ankle's two angles) to put the ankle on its path and the sole level, inside the joint ranges. The body travels to the left when `lead` is `L` (left is +x).
 */
export type SideGait = {
  /** The foot that leads: the one on the side the body travels to. */
  readonly lead: Side
  /** How far the pelvis goes in one cycle (two steps), as a share of the hip height. */
  readonly strideOfHipHeight: number
  /** Where the lead foot lands, along the travel axis from the pelvis, as a share of the hip height. */
  readonly leadLandOfHipHeight: number
  /** How far behind the lead foot (in the world) the trail foot lands, as a share of the hip height. */
  readonly closeGapOfHipHeight: number
  /** The phase at which the trail foot lands (the lead foot lands at 0 and again at 1); it is at most the lead foot's stance. */
  readonly trailLand: number
  /** The share of the cycle each foot stays on the floor, lead then trail. */
  readonly stance: readonly [number, number]
  /** The highest the swing ankle goes over the floor (its height there), as a share of the hip height. */
  readonly clearanceOfHipHeight: number
  /** The cycle has a flight (no foot on the floor): the pelvis rises on a ballistic arc over it. */
  readonly flight?: boolean
}

/** The straight leg's share the legs reach at the most: the knee is never locked out. */
const REACH = 0.985
/** How far inside the ellipse of a swing pair the angles are kept: the cubic through the keys swings a little past them. */
const MARGIN = 0.94
const DEG = Math.PI / 180
/** The knee's flexion the solve starts from at least, degrees. */
const KNEE_START = 8
/** How far inside its range the knee is kept, degrees: the cubic through the keys swings a little past them. */
const KNEE_HEADROOM = 2
const G = 9.81
const UNKNOWNS = 6
/** The residuals: the place of the foot (x, y, z), the sole's roll and pitch, and the foot's heading. */
const RESIDUALS = 6
const ITERATIONS = 30
const TOLERANCE = 1e-7
const PROBE_DEGREES = 0.05
/** The weights of the residuals: the ankle's place (per metre), the sole's roll and pitch in contact and in swing. */
const PLACE = 10
const ROLL = [1.5, 0.2] as const
const PITCH = [1, 0.3] as const
/** The weight of the foot's heading (per radian) in contact and in swing: a planted foot does not turn on the floor while the pelvis swings over it. */
const HEADING = [1, 0.3] as const
const SMOOTHING = 3
/** How many times the legs are solved, the pelvis moved between them to where the feet in contact are. */
const ROUNDS = 3
/** The share of the cycle over which a foot's place goes from the ankle's height (in swing) to the sole's lowest point (in contact), at its landing and at its lift. */
const HOLD_RAMP = 0.06

/** How soft the lowest point of a sole is taken, metres (`softLowest`). */
const SOFT = 0.001
/**
 * The lowest point of a foot's sole (its rings, `Skeleton.support`), taken as a soft minimum over the rings: the lowest of a flat sole jumps from the heel's ring to the ball's as the foot pitches by a hair,
 * and the solve, which reads its slope, stalled there (the planted foot held 1 cm off the floor while the other one stood: which one was lower changed from frame to frame). The soft minimum is smooth and lies
 * within `SOFT` times the log of the rings at the bottom under the true one, the same in the reference pose the heights are counted from.
 */
const softLowest = (skeleton: Skeleton, posed: PosedSkeleton, side: Side): number => {
  const { support } = skeleton
  const { orientation: q, position } = posed
  if (RINGS.length < support.length / SUPPORT_STRIDE) RINGS = new Float64Array(support.length / SUPPORT_STRIDE)
  let lowest = Infinity
  let count = 0
  for (let r = 0; r < support.length; r += SUPPORT_STRIDE) {
    const j = support[r]!
    if (skeleton.defs[j]!.side !== side) continue
    const y = position[j * 3 + 1]! + rotatedY(q, j * 4, support[r + 1]!, support[r + 2]!, support[r + 3]!) - Math.hypot(rotatedY(q, j * 4, support[r + 4]!, support[r + 5]!, support[r + 6]!), rotatedY(q, j * 4, support[r + 7]!, support[r + 8]!, support[r + 9]!))
    RINGS[count++] = y
    if (y < lowest) lowest = y
  }
  let sum = 0
  for (let k = 0; k < count; k++) sum += Math.exp(-(RINGS[k]! - lowest) / SOFT)
  return lowest - SOFT * Math.log(sum)
}
/** The soft minimum's scratch: one height per ring of a foot's sole, grown to the body's ring count (`Skeleton.support`) the first time a body has more. */
let RINGS = new Float64Array(0)
/** The y of the vector (x, y, z) turned by the unit quaternion at `q[o..o+3]`. */
const rotatedY = (q: Float64Array, o: number, x: number, y: number, z: number): number => {
  const qx = q[o]!, qy = q[o + 1]!, qz = q[o + 2]!, qw = q[o + 3]!
  const tx = 2 * (qy * z - qz * y)
  const ty = 2 * (qz * x - qx * z)
  const tz = 2 * (qx * y - qy * x)
  return y + qw * ty + qz * tx - qx * tz
}

const smooth = (u: number): number => u * u * (3 - 2 * u)
/**
 * The share of the swing at each end over which the foot only rises off its place or comes down onto it: its place along the travel eases from where it lifted to where it lands between these ends. Eased over
 * the whole swing (the height on sin squared, flat at both ends), the foot glided the last 2 to 3 cm of its way within 4 mm of the floor at the gallop's pace, a skate onto the landing; with a tenth at each end
 * held, the foot is over its spot while it is still 5 mm up (a tenth of the swing up the sine squared of a 5 cm clearance), and comes down onto it.
 */
const SWING_HELD = 0.1
const travelShare = (s: number): number => smooth(Math.min(1, Math.max(0, (s - SWING_HELD) / (1 - 2 * SWING_HELD))))

/** Where one foot is in the cycle: along the travel axis from the pelvis, its height over the floor, and whether it is in contact (`q`: the cycle since it landed; `own`: its stance; `landed`: its place at the landing). */
type Foot = { readonly u: number; readonly lift: number; readonly contact: boolean; readonly swing: number; readonly hold: number }
const footAt = (gait: SideGait, hip: number, p: number, land: number, landed: number, stance: number): Foot => {
  const stride = gait.strideOfHipHeight * hip
  const q = (((p - land) % 1) + 1) % 1
  if (q <= stance) return { u: landed - stride * q, lift: 0, contact: true, swing: 0, hold: smooth(Math.min(1, q / HOLD_RAMP, (stance - q) / HOLD_RAMP)) }
  const s = (q - stance) / (1 - stance)
  return { u: landed - stride * q + stride * travelShare(s), lift: gait.clearanceOfHipHeight * hip * Math.sin(Math.PI * s) ** 2, contact: false, swing: s, hold: 0 }
}

/** The two feet at phase `p`: the lead's and the trail's. */
export const sideFeetAt = (gait: SideGait, hip: number, p: number): readonly [Foot, Foot] => {
  const stride = gait.strideOfHipHeight * hip
  const leadLand = gait.leadLandOfHipHeight * hip
  const trailLanded = leadLand - stride * gait.trailLand - gait.closeGapOfHipHeight * hip
  return [footAt(gait, hip, p, 0, leadLand, gait.stance[0]), footAt(gait, hip, p, gait.trailLand, trailLanded, gait.stance[1])]
}

/** The phases at which both feet are off the floor (a flight): `[from, to)`, or null. Sampled finely: the edges are the feet's lifts and landings. */
export const flightOf = (gait: SideGait): { readonly from: number; readonly to: number } | null => {
  if (!gait.flight) return null
  const [leadLift, trailLift] = [gait.stance[0], (gait.trailLand + gait.stance[1]) % 1]
  const lifts = [leadLift, trailLift].sort((a, b) => a - b)
  const from = lifts[1]!
  const to = Math.min(...[1, gait.trailLand + 1].filter((landing) => landing > from))
  return to > from ? { from, to } : null
}

/** Solves the `n` x `n` system `a x = b` by Gaussian elimination with pivoting; `a` is left changed. */
const solve = (a: Float64Array, b: Float64Array, x: Float64Array, n: number): void => {
  for (let c = 0; c < n; c++) {
    let pivot = c
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r * n + c]!) > Math.abs(a[pivot * n + c]!)) pivot = r
    if (pivot !== c) {
      for (let k = 0; k < n; k++) [a[c * n + k], a[pivot * n + k]] = [a[pivot * n + k]!, a[c * n + k]!]
      ;[b[c], b[pivot]] = [b[pivot]!, b[c]!]
    }
    for (let r = c + 1; r < n; r++) {
      const f = a[r * n + c]! / a[c * n + c]!
      for (let k = c; k < n; k++) a[r * n + k] = a[r * n + k]! - f * a[c * n + k]!
      b[r] = b[r]! - f * b[c]!
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    let sum = b[r]!
    for (let k = r + 1; k < n; k++) sum -= a[r * n + k]! * x[k]!
    x[r] = sum / a[r * n + r]!
  }
}

type Leg = { readonly slots: readonly number[]; readonly lo: Float64Array; readonly hi: Float64Array; readonly ankle: number }

/** Sets the legs of every key of a sideways cycle of `seconds` (`poses`, one per key, at `phases` of the cycle; the last key is the first again): the pelvis' twist and the rest of the keys are the poses' own. */
export const sideGaitLegs = (skeleton: Skeleton, gait: SideGait, seconds: number, phases: readonly number[], poses: readonly Float64Array[]): void => {
  const hip = skeleton.measures.hipHeight
  const posed = createPosedSkeleton(skeleton)
  const pelvis = skeleton.index.get('pelvis')!
  const sign = gait.lead === 'L' ? 1 : -1
  const legOf = (side: Side): Leg => {
    const names = [['hip', 'flexion'], ['hip', 'abduction'], ['knee', 'flexion'], ['ankle', 'dorsiflexion'], ['ankle', 'inversion'], ['hip', 'internalRotation']] as const
    const slots = names.map(([joint, axis]) => poseSlot(skeleton, `${joint}${side}`, axis))
    const lo = new Float64Array(UNKNOWNS)
    const hi = new Float64Array(UNKNOWNS)
    names.forEach(([joint], n) => {
      const index = skeleton.index.get(`${joint}${side}`)!
      const axis = slots[n]! - skeleton.slot[index]!
      lo[n] = skeleton.min[index * 3 + axis]!
      hi[n] = skeleton.max[index * 3 + axis]!
    })
    return { slots, lo, hi, ankle: skeleton.index.get(`ankle${side}`)! }
  }
  const legs: Record<Side, Leg> = { L: legOf('L'), R: legOf('R') }
  const hipOf = { L: skeleton.index.get('hipL')!, R: skeleton.index.get('hipR')! }
  const work = new Float64Array(skeleton.poseSize)
  let ankleRest = 0
  /** The ankle's place from the pelvis (x, z), the height of the foot's lowest sole point from the pelvis (y: a sole rolled onto its edge has the edge on the floor, not the ankle's height), and the sole's roll and pitch (the foot's up axis, x and z), of `side` in `work`. */
  const state = (side: Side, out: Float64Array, hold: number): void => {
    poseSkeleton(skeleton, work, posed, false)
    const a = legs[side].ankle
    const p = posed.position
    out[0] = p[a * 3]! - p[pelvis * 3]!
    // a foot in contact is held by its sole's lowest point; one in swing by its ankle (a toe pitched down by the knee's bend would else read as the foot not rising)
    out[1] = (hold > 0 ? hold * softLowest(skeleton, posed, side) : 0) + (1 - hold) * (p[a * 3 + 1]! - ankleRest) - p[pelvis * 3 + 1]!
    out[2] = p[a * 3 + 2]! - p[pelvis * 3 + 2]!
    const [x, y, z, w] = [posed.orientation[a * 4]!, posed.orientation[a * 4 + 1]!, posed.orientation[a * 4 + 2]!, posed.orientation[a * 4 + 3]!]
    out[3] = 2 * (x * y - w * z)
    out[4] = 2 * (y * z + w * x)
    // the heading: the foot's forward axis over the floor
    out[5] = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y))
  }
  // the standing leg: the ankle's height under the pelvis, its place and the hips' half width, from the reference pose
  const rest = new Float64Array(RESIDUALS)
  work.fill(0)
  state('L', rest, 1)
  ankleRest = posed.position[legs.L.ankle * 3 + 1]!
  const length = posed.position[pelvis * 3 + 1]! - posed.position[legs.L.ankle * 3 + 1]!
  const floorDrop = -rest[1]!
  const restZ = rest[2]!
  const halfHips = posed.position[hipOf.L * 3]! - posed.position[pelvis * 3]!
  const twistSlot = poseSlot(skeleton, 'pelvis', 'twist')
  const n = poses.length - 1
  // the pelvis height for each key: the ankle's depth under the pelvis the legs in contact allow (the straight leg's share `REACH`, less what the foot's distance from its hip takes), smoothed
  const flight = flightOf(gait)
  // in a flight the body stands on its lower foot and rises by the arc: the lower foot's lift is the arc's, so the feet's lifts are counted from the lower one
  const feet = phases.map((p) => {
    const pair = sideFeetAt(gait, hip, p)
    if (!flight || !(p > flight.from && p < flight.to)) return pair
    const low = Math.min(pair[0].lift, pair[1].lift)
    return [{ ...pair[0], lift: pair[0].lift - low }, { ...pair[1], lift: pair[1].lift - low }] as const
  })
  const reach = (twist: number, side: Side, foot: Foot): number => {
    const s = side === 'L' ? 1 : -1
    const across = sign * foot.u - s * halfHips * Math.cos(twist)
    const along = restZ + s * halfHips * Math.sin(twist)
    return Math.sqrt(Math.max(0, (REACH * length) ** 2 - across * across - along * along))
  }
  const trailSide: Side = gait.lead === 'L' ? 'R' : 'L'
  const depth = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const twist = poses[i]![twistSlot]! * DEG
    const [lead, trail] = feet[i]!
    const own = [reach(twist, gait.lead, lead), reach(twist, trailSide, trail)] as const
    const held = [lead.contact ? own[0] : Infinity, trail.contact ? own[1] : Infinity]
    depth[i] = Math.min(...held, ...(held.every((value) => value === Infinity) ? own : []))
  }
  // a flight: the legs hang from a pelvis on its way from the take-off's height to the touch-down's (the ballistic arc is added on top, `pose[1]`)
  if (flight) {
    const at = (p: number): number => depth[Math.round((((p % 1) + 1) % 1) * n) % n]!
    const [takeoff, touchdown] = [at(flight.from), at(flight.to)]
    phases.forEach((p, i) => {
      if (i < n && p > flight.from && p < flight.to) depth[i] = takeoff + ((touchdown - takeoff) * (p - flight.from)) / (flight.to - flight.from)
    })
  }
  for (let pass = 0; pass < SMOOTHING; pass++) {
    const before = Float64Array.from(depth)
    for (let i = 0; i < n; i++) depth[i] = (before[(i + n - 1) % n]! + 2 * before[i]! + before[(i + 1) % n]!) / 4
  }
  // the feet point where the pelvis points on average (the pelvis swings round its turn; the planted foot does not swing with it: the hip's rotation takes the swing)
  const heading = (poses.slice(0, n).reduce((sum, pose) => sum + pose[twistSlot]!, 0) / n) * DEG
  const angles = new Float64Array(UNKNOWNS)
  const target = new Float64Array(RESIDUALS)
  const now = new Float64Array(RESIDUALS)
  const probe = new Float64Array(RESIDUALS)
  const residual = new Float64Array(RESIDUALS)
  const jacobian = new Float64Array(RESIDUALS * UNKNOWNS)
  const step = new Float64Array(UNKNOWNS)
  const lastSolved: Record<Side, Float64Array | null> = { L: null, R: null }
  const solved: Record<Side, Float64Array[]> = { L: [], R: [] }
  /** The angles inside the joints' ranges: the hinge by its two ends, the hip's and the ankle's pair of swing angles by the ellipse of their two ranges (as `poseSkeleton` clamps them). */
  const confine = (leg: Leg): void => {
    angles[2] = Math.min(leg.hi[2]! - KNEE_HEADROOM, Math.max(leg.lo[2]! + KNEE_HEADROOM, angles[2]!))
    angles[5] = Math.min(leg.hi[5]! * MARGIN, Math.max(leg.lo[5]! * MARGIN, angles[5]!))
    for (const [a, b] of [[0, 1], [3, 4]] as const) {
      const la = angles[a]! >= 0 ? leg.hi[a]! : -leg.lo[a]!
      const lb = angles[b]! >= 0 ? leg.hi[b]! : -leg.lo[b]!
      const ra = la > 0 ? angles[a]! / la : angles[a]! !== 0 ? Infinity : 0
      const rb = lb > 0 ? angles[b]! / lb : angles[b]! !== 0 ? Infinity : 0
      const e = ra * ra + rb * rb
      if (e > MARGIN * MARGIN) {
        angles[a] = (angles[a]! * MARGIN) / Math.sqrt(e)
        angles[b] = (angles[b]! * MARGIN) / Math.sqrt(e)
      }
    }
  }
  const apply = (leg: Leg): void => {
    confine(leg)
    leg.slots.forEach((slot, k) => (work[slot] = angles[k]!))
  }
  const missAt = (side: Side, w: readonly [number, number, number], hold: number): number => {
    apply(legs[side])
    state(side, now, hold)
    for (let m = 0; m < 3; m++) residual[m] = (now[m]! - target[m]!) * PLACE
    residual[3] = (now[3]! - target[3]!) * w[0]
    residual[4] = (now[4]! - target[4]!) * w[1]
    residual[5] = (now[5]! - target[5]!) * w[2]
    return Math.hypot(residual[0]!, residual[1]!, residual[2]!, residual[3]!, residual[4]!, residual[5]!)
  }
  // the feet in contact that end above or below their place (a leg at its reach, an ankle at the end of its range: the sole kept flat by an everted foot leaves it no more dorsiflexion) move the pelvis
  // instead: the height of every key is solved again with the pelvis where those feet are, so both feet of a double support are on the floor together (else the body stands on the lower and the other hangs,
  // and which is lower changes from frame to frame: the base leg trembled, owner 2026-12-20)
  /** Per key, the most a foot in contact ends above its place (it does not reach down) and the most one ends below it (positive, negative), metres. */
  const above = new Float64Array(n)
  const below = new Float64Array(n)
  for (let round = 0; round < ROUNDS; round++) {
    above.fill(0)
    below.fill(0)
    // two passes round the loop: the second starts every leg from where the cycle's last key left it
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        for (const side of ['L', 'R'] as const) {
          const foot = side === gait.lead ? feet[i]![0] : feet[i]![1]
          const leg = legs[side]
          work.set(poses[i]!)
          target[0] = sign * foot.u
          target[1] = -(depth[i]! + floorDrop - length) + foot.lift
          target[2] = restZ
          target[3] = 0
          target[4] = 0
          target[5] = heading
          const w: readonly [number, number, number] = [ROLL[1] + foot.hold * (ROLL[0] - ROLL[1]), PITCH[1] + foot.hold * (PITCH[0] - PITCH[1]), HEADING[1] + foot.hold * (HEADING[0] - HEADING[1])]
          // the start: the last answer for the leg (the key before, or the cycle's last on the second pass), else the leg spread straight
          const from = lastSolved[side]
          if (from) angles.set(from)
          else {
            angles.fill(0)
            angles[1] = ((Math.atan2(target[0]! - (side === 'L' ? 1 : -1) * halfHips, -target[1]!) / DEG) * (side === 'L' ? 1 : -1))
          }
          // the knee starts bent: at a straight knee the leg's length does not change with it, and the step would never bend it
          angles[2] = Math.max(angles[2]!, KNEE_START)
          let miss = missAt(side, w, foot.hold)
          let damping = 1e-9
          for (let it = 0; it < ITERATIONS && miss > TOLERANCE; it++) {
            missAt(side, w, foot.hold)
            for (let k = 0; k < UNKNOWNS; k++) {
              const saved = work[leg.slots[k]!]!
              work[leg.slots[k]!] = saved + PROBE_DEGREES
              state(side, probe, foot.hold)
              work[leg.slots[k]!] = saved
              for (let m = 0; m < RESIDUALS; m++) {
                const weight = m < 3 ? PLACE : w[m - 3]!
                jacobian[m * UNKNOWNS + k] = ((probe[m]! - now[m]!) / PROBE_DEGREES) * weight
              }
            }
            const before = Float64Array.from(angles)
            let accepted = false
            for (let tries = 0; tries < 12 && !accepted; tries++) {
              const normal = new Float64Array(UNKNOWNS * UNKNOWNS)
              const rhs = new Float64Array(UNKNOWNS)
              for (let a = 0; a < UNKNOWNS; a++) {
                for (let b = 0; b < UNKNOWNS; b++) for (let m = 0; m < RESIDUALS; m++) normal[a * UNKNOWNS + b] = normal[a * UNKNOWNS + b]! + jacobian[m * UNKNOWNS + a]! * jacobian[m * UNKNOWNS + b]!
                normal[a * UNKNOWNS + a] = normal[a * UNKNOWNS + a]! + damping
                for (let m = 0; m < RESIDUALS; m++) rhs[a] = rhs[a]! - jacobian[m * UNKNOWNS + a]! * residual[m]!
              }
              solve(normal, rhs, step, UNKNOWNS)
              for (let k = 0; k < UNKNOWNS; k++) angles[k] = before[k]! + step[k]!
              confine(leg)
              const next = missAt(side, w, foot.hold)
              if (next < miss) {
                miss = next
                damping = Math.max(1e-9, damping / 3)
                accepted = true
              } else {
                damping *= 10
                angles.set(before)
              }
            }
            if (!accepted) break
          }
          confine(leg)
          lastSolved[side] = Float64Array.from(angles)
          if (pass === 1) {
            solved[side][i] = Float64Array.from(angles)
            if (foot.contact && foot.hold > 0.5) {
              missAt(side, w, foot.hold)
              const off = residual[1]! / PLACE
              above[i] = Math.max(above[i]!, off)
              below[i] = Math.min(below[i]!, off)
            }
          }
        }
      }
    }
    if (round === ROUNDS - 1) break
    // the pelvis goes down by what a foot ends above its place (or up by what it ends below); smoothed as the heights were
    const shift = new Float64Array(n)
    // a foot that hangs over the floor lowers the pelvis (the other one bends to it); else one that would end under it raises the pelvis
    for (let i = 0; i < n; i++) shift[i] = above[i]! > 0 ? above[i]! : below[i]!
    for (let pass = 0; pass < SMOOTHING; pass++) {
      const before = Float64Array.from(shift)
      for (let i = 0; i < n; i++) shift[i] = (before[(i + n - 1) % n]! + 2 * before[i]! + before[(i + 1) % n]!) / 4
    }
    for (let i = 0; i < n; i++) depth[i] = depth[i]! - shift[i]!
  }
  poses.forEach((pose, i) => {
    for (const side of ['L', 'R'] as const) {
      const leg = legs[side]
      const answer = solved[side][i % n]!
      leg.slots.forEach((slot, k) => (pose[slot] = answer[k]!))
    }
    // the flight: the pelvis rises on a ballistic arc between the last take-off and the first landing
    if (flight) {
      const p = phases[i]!
      pose[1] = p > flight.from && p < flight.to ? 0.5 * G * (p - flight.from) * (flight.to - p) * seconds * seconds : pose[1]!
    }
  })
}
