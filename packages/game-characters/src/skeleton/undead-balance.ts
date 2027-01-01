import type { MixablePose } from './pose-mix'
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

/** How the balance of body `id` is at `seconds`, into `out`: degrees of the trunk to its left and ahead, then of the hips', which answer it, then of the head's. */
export const undeadBalanceAt = (id: number, seconds: number, out: Float64Array): void => {
  fallInto(id, seconds, out, 0)
  fallInto(id, seconds - UNDEAD_HIPS_LATE, out, 2)
  fallInto(id, seconds - HEAD_LATE, out, 4)
}

/** Metres the hips go the other way, and degrees they tip that way, for a degree of the trunk. */
const [HIPS_GO, HIPS_TIP] = [0.0028, 0.3]
/** What the loins and the chest take of the fold, and how much of it the neck takes back, its eyes on its prey. */
const [LOINS, CHEST, NECK] = [0.5, 0.8, 0.55]
type Carried = { readonly pelvis: readonly number[]; readonly lumbar: readonly number[]; readonly thoracic: readonly number[]; readonly neck: readonly number[]; readonly legs: readonly (readonly [hip: number, knee: number, ankle: number])[] }
const CARRIED = new WeakMap<Skeleton, Carried>()
const carriedOf = (skeleton: Skeleton): Carried => {
  let carried = CARRIED.get(skeleton)
  if (!carried) {
    const under = (name: string, without: readonly string[] = []): readonly number[] => {
      const left = new Set(without.map((joint) => skeleton.index.get(joint)!))
      const root = skeleton.index.get(name)!
      const all = new Set([root])
      for (let i = root + 1; i < skeleton.count; i++) if (all.has(skeleton.parent[i]!) && !left.has(i)) all.add(i)
      return [...all]
    }
    carried = { pelvis: [...under('pelvis', ['hipL', 'hipR']), skeleton.index.get('hipL')!, skeleton.index.get('hipR')!], lumbar: under('lumbar'), thoracic: under('thoracic'), neck: under('neck'), legs: (['L', 'R'] as const).map((side) => [skeleton.index.get(`hip${side}`)!, skeleton.index.get(`knee${side}`)!, skeleton.index.get(`ankle${side}`)!] as const) }
    CARRIED.set(skeleton, carried)
  }
  return carried
}
type Posed = Pick<MixablePose, 'position' | 'orientation'>
/** Turns `joints` about the place of the first by the rotation (a, b, c, d); the last `bare` of them go to their new places as they are. */
const turnJoints = ({ position: p, orientation: q }: Posed, joints: readonly number[], a: number, b: number, c: number, d: number, bare = 0): void => {
  let left = joints.length - bare
  const root = joints[0]! * 3
  const [px, py, pz] = [p[root]!, p[root + 1]!, p[root + 2]!]
  for (const joint of joints) {
    const [i, o] = [joint * 3, joint * 4]
    const [vx, vy, vz] = [p[i]! - px, p[i + 1]! - py, p[i + 2]! - pz]
    const [tx, ty, tz] = [2 * (b * vz - c * vy), 2 * (c * vx - a * vz), 2 * (a * vy - b * vx)]
    p[i] = px + vx + d * tx + b * tz - c * ty
    p[i + 1] = py + vy + d * ty + c * tx - a * tz
    p[i + 2] = pz + vz + d * tz + a * ty - b * tx
    if (left-- <= 0) continue
    const [e, f, g, h] = [q[o]!, q[o + 1]!, q[o + 2]!, q[o + 3]!]
    q[o] = d * e + a * h + b * g - c * f
    q[o + 1] = d * f - a * g + b * h + c * e
    q[o + 2] = d * g + a * f - b * e + c * h
    q[o + 3] = d * h - a * e - b * f - c * g
  }
}
/** Tips `joints` by `aside` degrees to the left and `ahead` degrees forward. */
const tip = (pose: Posed, joints: readonly number[], aside: number, ahead: number, bare = 0): void => {
  const angle = (Math.hypot(aside, ahead) * Math.PI) / 180
  if (angle < 1e-5) return
  const s = Math.sin(angle / 2) / Math.hypot(aside, ahead)
  turnJoints(pose, joints, ahead * s, 0, -aside * s, Math.cos(angle / 2), bare)
}
/** Share of a leg's length past which it does not straighten: a foot out of reach is let go by what is missing. */
const STRAIGHTEST = 0.998
/** The leg from a hip that went elsewhere to the ankle where it was: the knee bends in its own plane, the whole leg turns onto the ankle, the foot does not move. `were`, at `w`: the hip's place and the knee's before. */
const reachBack = ({ position: p, orientation: q }: Posed, hip: number, knee: number, ankle: number, were: Float64Array, w: number): void => {
  const [h, k, a] = [hip * 3, knee * 3, ankle * 3]
  const hx = were[w]!, hy = were[w + 1]!, hz = were[w + 2]!, kx = were[w + 3]!, ky = were[w + 4]!, kz = were[w + 5]!
  const ax = p[a]!, ay = p[a + 1]!, az = p[a + 2]!
  const ux = kx - hx, uy = ky - hy, uz = kz - hz, vx = ax - kx, vy = ay - ky, vz = az - kz
  const u2 = ux * ux + uy * uy + uz * uz, v2 = vx * vx + vy * vy + vz * vz
  let dx = ax - p[h]!, dy = ay - p[h + 1]!, dz = az - p[h + 2]!
  const asked = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1
  dx /= asked
  dy /= asked
  dz /= asked
  const far = Math.min((Math.sqrt(u2) + Math.sqrt(v2)) * STRAIGHTEST, asked)
  // the knee stays on the side of the line it was on
  const lx = ax - hx, ly = ay - hy, lz = az - hz
  const on = (ux * lx + uy * ly + uz * lz) / (lx * lx + ly * ly + lz * lz || 1)
  let ox = ux - lx * on, oy = uy - ly * on, oz = uz - lz * on
  const off = ox * dx + oy * dy + oz * dz
  ox -= dx * off
  oy -= dy * off
  oz -= dz * off
  const wide = Math.sqrt(ox * ox + oy * oy + oz * oz) || 1
  const along = (u2 - v2 + far * far) / (2 * far)
  const aside = Math.sqrt(Math.max(0, u2 - along * along)) / wide
  p[k] = p[h]! + dx * along + ox * aside
  p[k + 1] = p[h + 1]! + dy * along + oy * aside
  p[k + 2] = p[h + 2]! + dz * along + oz * aside
  swing(q, hip * 4, ux, uy, uz, p[k]! - p[h]!, p[k + 1]! - p[h + 1]!, p[k + 2]! - p[h + 2]!)
  swing(q, knee * 4, vx, vy, vz, ax - p[k]!, ay - p[k + 1]!, az - p[k + 2]!)
}
/** Turns the orientation at `o` the shortest way that takes (fx, fy, fz) onto (tx, ty, tz). */
const swing = (q: Posed['orientation'], o: number, fx: number, fy: number, fz: number, tx: number, ty: number, tz: number): void => {
  const x = fy * tz - fz * ty, y = fz * tx - fx * tz, z = fx * ty - fy * tx
  const w = Math.sqrt((fx * fx + fy * fy + fz * fz) * (tx * tx + ty * ty + tz * tz)) + fx * tx + fy * ty + fz * tz
  const length = Math.sqrt(x * x + y * y + z * z + w * w) || 1
  const a = x / length, b = y / length, c = z / length, d = w / length
  const e = q[o]!, f = q[o + 1]!, g = q[o + 2]!, h = q[o + 3]!
  q[o] = d * e + a * h + b * g - c * f
  q[o + 1] = d * f - a * g + b * h + c * e
  q[o + 2] = d * g + a * f - b * e + c * h
  q[o + 3] = d * h - a * e - b * f - c * g
}

/** Where the hip and the knee of each leg were. */
const WERE = new Float64Array(12)
/** Lays a balance (`undeadBalanceAt`) over a posed body that faces +z: the trunk goes its way, the hips the other, and the feet stay where the run has them. `share` 0 to 1 of it. Nothing is allocated. */
export const tipBalance = (skeleton: Skeleton, pose: Posed, balance: ArrayLike<number>, share = 1): void => {
  const { pelvis, lumbar, thoracic, neck, legs } = carriedOf(skeleton)
  const { position: p } = pose
  const aside = balance[0]! * share, ahead = balance[1]! * share, hipsAside = balance[2]! * share, hipsAhead = balance[3]! * share
  for (let n = 0; n < 2; n++) for (let c = 0; c < 3; c++) {
    WERE[n * 6 + c] = p[legs[n]![0] * 3 + c]!
    WERE[n * 6 + 3 + c] = p[legs[n]![1] * 3 + c]!
  }
  for (const joint of pelvis) {
    p[joint * 3] = p[joint * 3]! - hipsAside * HIPS_GO
    p[joint * 3 + 2] = p[joint * 3 + 2]! - hipsAhead * HIPS_GO
  }
  // the thighs have the hips' places alone: they turn onto their own feet
  tip(pose, pelvis, -hipsAside * HIPS_TIP, -hipsAhead * HIPS_TIP, 2)
  for (let n = 0; n < 2; n++) reachBack(pose, legs[n]![0], legs[n]![1], legs[n]![2], WERE, n * 6)
  tip(pose, lumbar, aside * LOINS, ahead * LOINS)
  tip(pose, thoracic, aside * CHEST, ahead * CHEST)
  tip(pose, neck, -balance[4]! * share * NECK, -balance[5]! * share * NECK)
}
