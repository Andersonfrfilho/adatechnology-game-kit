import { bendPose, createMixablePose, limitsOf } from './pose-mix'
import type { MixablePose } from './pose-mix'
import { createPose, poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'
import { drawOf } from './undead-medley'

/**
 * A dead body that runs hardly keeps its trunk up: it holds it straight a moment, loses it to one of eight ways (ahead, back, to a side or between), its hips go the other way under it and bring it back, and the
 * moment it is steady it goes another way. When, which way and how far is each one's own, and no two falls of one are alike: it is no part of the run's cycle, it is laid over whatever run is drawn.
 *
 * Design values, no source: made for the eye, drawn in strips (`tools/body-clips`, `undead:run_balance`).
 */
const WAYS = 8
/** Seconds from one fall of the trunk to the next, the least and how much more the slowest takes. */
const [LEAST, MORE] = [0.8, 0.6]
/** Shares of that time at which it is lost at the soonest and how much later at the most, and by which it is steady again. */
const [LOST, LATER, STEADY] = [0.12, 0.16, 0.95]
/** Seconds the trunk takes to go, and how long after it the hips and the head come. */
const GOES = 0.2
export const UNDEAD_HIPS_LATE = 0.07
const HEAD_LATE = 0.11
/** Seconds after the trunk an arm comes, hung loose from it, and its forearm after it; and how much of it each has: from and to, each arm of each body its own. */
const [ARM_LATE, FOREARM_LATE, LOOSE] = [[0.11, 0.19], [0.06, 0.12], [0.75, 1.15]] as const
/** Numbers `undeadBalanceAt` writes. */
export const UNDEAD_BALANCE_SIZE = 14
const drawn = ([from, to]: readonly [number, number], share: number): number => from + (to - from) * share
/** Degrees it folds ahead (it leans that way already), back and to a side, and the least share of them. */
const [AHEAD, BACK, ASIDE, LEAST_SHARE] = [18, 28, 28, 0.65]
/** How far past upright it comes back, of what it was off. */
const PAST = 0.14
const smooth = (x: number): number => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t) }

/** The fall of the trunk of body `id` at `seconds`: degrees to its left and ahead, into `out` at `at`. */
const fallInto = (id: number, seconds: number, out: Float64Array, at: number): void => {
  const lasts = LEAST + MORE * drawOf(id, 0, 1)
  const turns = Math.max(0, seconds) / lasts + drawOf(id, 0, 2)
  const n = Math.floor(turns)
  const t = (turns - n) * lasts
  const from = (LOST + LATER * drawOf(id, n, 3)) * lasts
  const until = STEADY * lasts
  const lost = smooth((t - from) / GOES)
  // it fights for it where it is, then comes back all at once, a little past upright
  const back = (t - from - GOES) / (until - from - GOES)
  const share = back <= 0 ? lost : back < 0.45 ? 1 - 0.18 * Math.sin((back / 0.45) * Math.PI) : back < 0.82 ? 1 - (1 + PAST) * smooth((back - 0.45) / 0.37) : -PAST * (1 - smooth((back - 0.82) / 0.18))
  // straight one time and askew the next: never the way it went last
  const way = 2 * Math.floor((WAYS / 2) * drawOf(id, n, 4)) + (n & 1)
  const angle = (way / WAYS) * 2 * Math.PI
  const [aside, ahead] = [Math.sin(angle), Math.cos(angle)]
  const far = (LEAST_SHARE + (1 - LEAST_SHARE) * drawOf(id, n, 5)) * share
  out[at] = aside * ASIDE * far
  out[at + 1] = ahead * (ahead > 0 ? AHEAD : BACK) * far
}

/** How the balance of body `id` is at `seconds`, into `out`: degrees of the trunk to its left and ahead, then of the hips', which answer it, then of the head's, and how far behind the trunk the left arm and the right are, and behind them their forearms (`UNDEAD_BALANCE_SIZE` numbers). */
export const undeadBalanceAt = (id: number, seconds: number, out: Float64Array): void => {
  fallInto(id, seconds, out, 0)
  fallInto(id, seconds - UNDEAD_HIPS_LATE, out, 2)
  fallInto(id, seconds - HEAD_LATE, out, 4)
  for (let side = 0; side < 2; side++) {
    const [arm, forearm] = [6 + side * 2, 10 + side * 2]
    const late = drawn(ARM_LATE, drawOf(id, side, 6))
    const loose = drawn(LOOSE, drawOf(id, side, 8))
    fallInto(id, seconds - late, out, arm)
    fallInto(id, seconds - late - drawn(FOREARM_LATE, drawOf(id, side, 7)), out, forearm)
    for (let c = 0; c < 2; c++) {
      out[forearm + c] = (out[arm + c]! - out[forearm + c]!) * loose
      out[arm + c] = (out[c]! - out[arm + c]!) * loose
    }
  }
}

/** Metres the hips go the other way, and degrees they tip the trunk's way (its joints alone have no more than half of it), for a degree of the trunk: hardly back, where the leg behind it is near its end. */
const [HIPS_GO, HIPS_TIP, HIPS_TIP_BACK] = [0.0028, 0.25, 0.1]
/** What the loins and the chest take of the fold, and how much of it the neck takes back, its eyes on its prey. What one of them has no room for goes to the other. */
const [LOINS, CHEST, NECK] = [0.55, 0.75, 0.55]
/** What an arm keeps of where the trunk was as it goes, how much of it towards the trunk, which is in its way, and what the elbow bends of what the forearm is behind. */
const [ARM_HANGS, ARM_INWARD, FOREARM_HANGS] = [1.2, 0.35, 0.75]
/** Degrees to each side of the trunk within which an arm goes over from one of those shares to the other. */
const TURNS_WITHIN = 8
/** Share of a leg's length past which it does not straighten: the hips come down by what is missing. */
const STRAIGHTEST = 0.999
/** Times a leg is solved: its bones are not quite in one plane, and a heel that had to come up moves the ankle. */
const PASSES = 3
const DEG = 180 / Math.PI

/** `asked` degrees more of the joint at `slot`: the nearer its end the less of it, so it never gets there at a blow. */
const eased = (skeleton: Skeleton, angles: ArrayLike<number>, slot: number, asked: number): number => {
  const { min, max } = limitsOf(skeleton)
  const room = asked < 0 ? angles[slot]! - min[slot]! : max[slot]! - angles[slot]!
  return room <= 0.01 ? 0 : Math.sign(asked) * room * (1 - Math.exp(-Math.abs(asked) / room))
}

type Bend = { readonly lumbar: number; readonly thoracic: number; readonly neck: number }
type Leg = { readonly hip: number; readonly knee: number; readonly ankle: number; readonly toes: number; /** The end of its ankle, degrees, and the axis it bends about in the frame of the shin. */ readonly bends: number; readonly axis: readonly [number, number, number] }
type Arm = { readonly flexion: number; readonly abduction: number; readonly elbow: number; /** 1 the left one, -1 the right. */ readonly out: number; /** Of its numbers in the balance, the first. */ readonly at: number }
type Carried = { readonly upper: readonly number[]; readonly legs: readonly Leg[]; readonly arms: readonly Arm[]; readonly ahead: Bend; readonly aside: Bend; readonly delta: Float64Array; readonly bent: MixablePose }
const CARRIED = new WeakMap<Skeleton, Carried>()
const carriedOf = (skeleton: Skeleton): Carried => {
  let carried = CARRIED.get(skeleton)
  if (!carried) {
    const at = (name: string): number => skeleton.index.get(name)!
    const legged = new Set([at('hipL'), at('hipR')])
    for (let i = 0; i < skeleton.count; i++) if (legged.has(skeleton.parent[i]!)) legged.add(i)
    const bendOf = (axis: string): Bend => ({ lumbar: poseSlot(skeleton, 'lumbar', axis), thoracic: poseSlot(skeleton, 'thoracic', axis), neck: poseSlot(skeleton, 'neck', axis) })
    carried = {
      upper: Array.from({ length: skeleton.count }, (_, i) => i).filter((i) => !legged.has(i)),
      legs: (['L', 'R'] as const).map((side) => {
        const ankle = at(`ankle${side}`)
        return { hip: at(`hip${side}`), knee: at(`knee${side}`), ankle, toes: at(`toes${side}`), bends: skeleton.max[ankle * 3]!, axis: [skeleton.axis[ankle * 9]!, skeleton.axis[ankle * 9 + 1]!, skeleton.axis[ankle * 9 + 2]!] }
      }),
      arms: (['L', 'R'] as const).map((side) => ({ flexion: poseSlot(skeleton, `shoulder${side}`, 'flexion'), abduction: poseSlot(skeleton, `shoulder${side}`, 'abduction'), elbow: poseSlot(skeleton, `elbow${side}`, 'flexion'), out: side === 'L' ? 1 : -1, at: side === 'L' ? 6 : 8 })),
      ahead: bendOf('flexion'), aside: bendOf('lateralFlexion'), delta: createPose(skeleton), bent: createMixablePose(skeleton),
    }
    CARRIED.set(skeleton, carried)
  }
  return carried
}

/** A rotation, and the vector it was last applied to. */
const TURN = new Float64Array(4)
const V = new Float64Array(3)
/** `V` (x, y, z) turned by `TURN`. */
const turned = (x: number, y: number, z: number): void => {
  const a = TURN[0]!, b = TURN[1]!, c = TURN[2]!, d = TURN[3]!
  const tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x)
  V[0] = x + d * tx + b * tz - c * ty
  V[1] = y + d * ty + c * tx - a * tz
  V[2] = z + d * tz + a * ty - b * tx
}
/** `TURN` before the orientation of `joint`. */
const turnJoint = (q: Float64Array, joint: number): void => {
  const a = TURN[0]!, b = TURN[1]!, c = TURN[2]!, d = TURN[3]!, o = joint * 4
  const e = q[o]!, f = q[o + 1]!, g = q[o + 2]!, h = q[o + 3]!
  q[o] = d * e + a * h + b * g - c * f
  q[o + 1] = d * f - a * g + b * h + c * e
  q[o + 2] = d * g + a * f - b * e + c * h
  q[o + 3] = d * h - a * e - b * f - c * g
}
/** `TURN`: by `radians` about the axis (x, y, z) of the frame of `joint`. */
const turnAbout = (q: Float64Array, joint: number, x: number, y: number, z: number, radians: number): void => {
  for (let c = 0; c < 4; c++) TURN[c] = q[joint * 4 + c]!
  turned(x, y, z)
  const s = Math.sin(radians / 2)
  TURN[0] = V[0]! * s
  TURN[1] = V[1]! * s
  TURN[2] = V[2]! * s
  TURN[3] = Math.cos(radians / 2)
}
/** `TURN`: the shortest way from (fx, fy, fz) onto (tx, ty, tz). */
const turnOnto = (fx: number, fy: number, fz: number, tx: number, ty: number, tz: number): void => {
  const x = fy * tz - fz * ty, y = fz * tx - fx * tz, z = fx * ty - fy * tx
  const w = Math.sqrt((fx * fx + fy * fy + fz * fz) * (tx * tx + ty * ty + tz * tz)) + fx * tx + fy * ty + fz * tz
  const length = Math.sqrt(x * x + y * y + z * z + w * w) || 1
  TURN[0] = x / length
  TURN[1] = y / length
  TURN[2] = z / length
  TURN[3] = w / length
}
/** How far the joint `b` is from `a`, metres. */
const between = (p: Float64Array, a: number, b: number): number => Math.hypot(p[b * 3]! - p[a * 3]!, p[b * 3 + 1]! - p[a * 3 + 1]!, p[b * 3 + 2]! - p[a * 3 + 2]!)
/** The bend of a knee with a thigh and a shin so long and the ankle `far` from the hip, radians. */
const bendOfKnee = (thigh: number, shin: number, far: number): number => Math.PI - Math.acos(Math.max(-1, Math.min(1, (thigh * thigh + shin * shin - far * far) / (2 * thigh * shin))))

/** Where the shin of each leg goes from its knee, in the frame of the knee, and how long its thigh is and what reach it had: read before anything moves. */
const LEGS = new Float64Array(10)
/** The leg `n` from a hip that went elsewhere, hung there as it was, onto the ankle that stayed: the knee bends about its own axis, then the whole leg turns at the hip. No bone changes its length. */
const reachBack = (skeleton: Skeleton, p: Float64Array, q: Float64Array, { hip, knee, ankle }: Leg, n: number): void => {
  const [h, k, a, l] = [hip * 3, knee * 3, ankle * 3, n * 5]
  const shinX = LEGS[l]!, shinY = LEGS[l + 1]!, shinZ = LEGS[l + 2]!, thigh = LEGS[l + 3]!
  const shin = Math.hypot(shinX, shinY, shinZ)
  const endShin = (): void => {
    for (let c = 0; c < 4; c++) TURN[c] = q[knee * 4 + c]!
    turned(shinX, shinY, shinZ)
  }
  for (let pass = 0; pass < PASSES; pass++) {
    const asked = between(p, hip, ankle)
    endShin()
    const now = Math.hypot(p[k]! + V[0]! - p[h]!, p[k + 1]! + V[1]! - p[h + 1]!, p[k + 2]! + V[2]! - p[h + 2]!)
    turnAbout(q, knee, skeleton.axis[knee * 9]!, skeleton.axis[knee * 9 + 1]!, skeleton.axis[knee * 9 + 2]!, bendOfKnee(thigh, shin, asked) - bendOfKnee(thigh, shin, now))
    turnJoint(q, knee)
    endShin()
    turnOnto(p[k]! + V[0]! - p[h]!, p[k + 1]! + V[1]! - p[h + 1]!, p[k + 2]! + V[2]! - p[h + 2]!, p[a]! - p[h]!, p[a + 1]! - p[h + 1]!, p[a + 2]! - p[h + 2]!)
    turnJoint(q, hip)
    turnJoint(q, knee)
    turned(p[k]! - p[h]!, p[k + 1]! - p[h + 1]!, p[k + 2]! - p[h + 2]!)
    for (let c = 0; c < 3; c++) p[k + c] = p[h + c]! + V[c]!
  }
}
/** Degrees the ankle is bent, its shin over its toes. */
const bendOfAnkle = (q: Float64Array, { knee, ankle, axis }: Leg): number => {
  const [k, a] = [knee * 4, ankle * 4]
  const e = -q[k]!, f = -q[k + 1]!, g = -q[k + 2]!, h = q[k + 3]!, x = q[a]!, y = q[a + 1]!, z = q[a + 2]!, w = q[a + 3]!
  const rx = h * x + e * w + f * z - g * y, ry = h * y - e * z + f * w + g * x, rz = h * z + e * y - f * x + g * w, rw = h * w - e * x - f * y - g * z
  const sin = Math.hypot(rx, ry, rz)
  if (sin < 1e-9) return 0
  return ((2 * Math.atan2(sin, Math.abs(rw)) * DEG * Math.sign(rw || 1)) / sin) * (rx * axis[0] + ry * axis[1] + rz * axis[2])
}
/** Has the heel of a leg whose ankle is past its end come up, the toes where they are; whether it had to. */
const liftHeel = (p: Float64Array, q: Float64Array, leg: Leg): boolean => {
  const over = bendOfAnkle(q, leg) - leg.bends
  if (over <= 0.05) return false
  const [a, t] = [leg.ankle * 3, leg.toes * 3]
  turnAbout(q, leg.knee, leg.axis[0], leg.axis[1], leg.axis[2], -over / DEG)
  turnJoint(q, leg.ankle)
  turned(p[a]! - p[t]!, p[a + 1]! - p[t + 1]!, p[a + 2]! - p[t + 2]!)
  for (let c = 0; c < 3; c++) p[a + c] = p[t + c]! + V[c]!
  return true
}
/** Into the two places of `delta`, the degrees the loins and the chest take of `loins` and `chest`: what one has no room for the other takes, and nobody what neither has. */
const share2 = (skeleton: Skeleton, angles: ArrayLike<number>, delta: Float64Array, { lumbar, thoracic }: Bend, loins: number, chest: number): void => {
  const { min, max } = limitsOf(skeleton)
  const roomOf = (slot: number, asked: number): number => Math.min(Math.max(0, max[slot]! - angles[slot]!), Math.max(Math.min(0, min[slot]! - angles[slot]!), asked))
  const own = roomOf(lumbar, loins)
  const upper = roomOf(thoracic, chest + loins - own)
  delta[thoracic] = upper
  delta[lumbar] = roomOf(lumbar, loins + chest - upper)
}

/**
 * Lays a balance (`undeadBalanceAt`) over a posed body that faces +z: the trunk goes its way as far as its joints let it, tipped at the hips, which go the other way under it, and the feet stay where the run has them: the hips come
 * down when a leg would not reach, and a heel comes up when its ankle is at its end. `share` 0 to 1 of it. Nothing is allocated after a skeleton's first call; of the angles, the trunk's are written.
 */
export const tipBalance = (skeleton: Skeleton, pose: MixablePose, balance: ArrayLike<number>, share = 1): void => {
  const { upper, legs, arms, ahead, aside, delta, bent } = carriedOf(skeleton)
  const { position: p, orientation: q } = pose
  legs.forEach(({ hip, knee, ankle }, n) => {
    for (let c = 0; c < 3; c++) TURN[c] = -q[knee * 4 + c]!
    TURN[3] = q[knee * 4 + 3]!
    turned(p[ankle * 3]! - p[knee * 3]!, p[ankle * 3 + 1]! - p[knee * 3 + 1]!, p[ankle * 3 + 2]! - p[knee * 3 + 2]!)
    LEGS.set(V, n * 5)
    LEGS[n * 5 + 3] = between(p, hip, knee)
    LEGS[n * 5 + 4] = between(p, hip, ankle)
  })
  // the trunk, by its own joints, which turn with the hips they stand on
  for (let c = 0; c < 4; c++) TURN[c] = q[c]!
  turned(1, 0, 0)
  const turn = Math.atan2(-V[2]!, V[0]!)
  const [cos, sin] = [Math.cos(turn) * share, Math.sin(turn) * share]
  const foldsAhead = balance[1]! * cos + balance[0]! * sin, foldsAside = balance[0]! * cos - balance[1]! * sin
  share2(skeleton, pose.angles, delta, ahead, foldsAhead * LOINS, foldsAhead * CHEST)
  share2(skeleton, pose.angles, delta, aside, foldsAside * LOINS, foldsAside * CHEST)
  delta[ahead.neck] = -(balance[5]! * cos + balance[4]! * sin) * NECK
  delta[aside.neck] = -(balance[4]! * cos - balance[5]! * sin) * NECK
  // the arms, loose: each stays where the trunk had it a moment ago, and its forearm longer still
  for (const { flexion, abduction, elbow, out, at } of arms) {
    const away = (balance[at]! * cos - balance[at + 1]! * sin) * out
    delta[flexion] = eased(skeleton, pose.angles, flexion, (balance[at + 1]! * cos + balance[at]! * sin) * ARM_HANGS)
    delta[abduction] = eased(skeleton, pose.angles, abduction, away * ARM_HANGS * (ARM_INWARD + (1 - ARM_INWARD) * smooth(away / (2 * TURNS_WITHIN) + 0.5)))
    const [foreAside, foreAhead] = [balance[at + 4]! * cos - balance[at + 5]! * sin, balance[at + 5]! * cos + balance[at + 4]! * sin]
    delta[elbow] = eased(skeleton, pose.angles, elbow, (foreAhead + foreAside * out) * FOREARM_HANGS)
  }
  bendPose(skeleton, pose, delta, 0, 0, bent)
  for (const joint of upper) {
    for (let c = 0; c < 3; c++) p[joint * 3 + c] = bent.position[joint * 3 + c]!
    for (let c = 0; c < 4; c++) q[joint * 4 + c] = bent.orientation[joint * 4 + c]!
  }
  pose.angles.set(bent.angles)
  // the hips the other way under it, tipped its way, each leg hung from its own
  const hipsAside = balance[2]! * share, hipsAhead = balance[3]! * share
  const [rootX, rootY, rootZ] = [p[0]!, p[1]!, p[2]!]
  const tipsAside = hipsAside * HIPS_TIP, tipsAhead = hipsAhead * (hipsAhead > 0 ? HIPS_TIP : HIPS_TIP_BACK)
  const far = Math.hypot(tipsAside, tipsAhead)
  const s = far > 1e-6 ? Math.sin(far / DEG / 2) / far : 0
  const [tx, tz, tw] = [tipsAhead * s, -tipsAside * s, Math.cos(far / DEG / 2)]
  const tip = (): void => {
    TURN[0] = tx
    TURN[1] = 0
    TURN[2] = tz
    TURN[3] = tw
  }
  const goX = -hipsAside * HIPS_GO, goZ = -hipsAhead * HIPS_GO
  for (const joint of upper) {
    tip()
    turnJoint(q, joint)
    turned(p[joint * 3]! - rootX, p[joint * 3 + 1]! - rootY, p[joint * 3 + 2]! - rootZ)
    p[joint * 3] = rootX + V[0]! + goX
    p[joint * 3 + 1] = rootY + V[1]!
    p[joint * 3 + 2] = rootZ + V[2]! + goZ
  }
  let drop = 0
  legs.forEach(({ hip, knee, ankle }, n) => {
    const [h, k, a] = [hip * 3, knee * 3, ankle * 3]
    tip()
    turned(p[h]! - rootX, p[h + 1]! - rootY, p[h + 2]! - rootZ)
    const [x, y, z] = [rootX + V[0]! + goX, rootY + V[1]!, rootZ + V[2]! + goZ]
    for (let c = 0; c < 3; c++) p[k + c] = p[k + c]! - p[h + c]!
    p[h] = x
    p[h + 1] = y
    p[h + 2] = z
    for (let c = 0; c < 3; c++) p[k + c] = p[k + c]! + p[h + c]!
    const l = n * 5
    const longest = Math.max(LEGS[l + 4]!, (LEGS[l + 3]! + Math.hypot(LEGS[l]!, LEGS[l + 1]!, LEGS[l + 2]!)) * STRAIGHTEST)
    drop = Math.max(drop, y - p[a + 1]! - Math.sqrt(Math.max(0, longest * longest - (x - p[a]!) ** 2 - (z - p[a + 2]!) ** 2)))
  })
  if (drop > 0) {
    for (const joint of upper) p[joint * 3 + 1] = p[joint * 3 + 1]! - drop
    for (const { hip, knee } of legs) {
      p[hip * 3 + 1] = p[hip * 3 + 1]! - drop
      p[knee * 3 + 1] = p[knee * 3 + 1]! - drop
    }
  }
  legs.forEach((leg, n) => {
    reachBack(skeleton, p, q, leg, n)
    for (let pass = 0; pass < PASSES && liftHeel(p, q, leg); pass++) reachBack(skeleton, p, q, leg, n)
  })
}
