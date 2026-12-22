import { samplePose } from './demo-sequences'
import type { CompiledSequence } from './demo-sequences'
import type { GroundAnimation } from './ground/clips'
import type { GroundPostureId } from './ground/postures'
import type { Skeleton } from './skeleton'

/**
 * How a fall and a rise move (owner, 2026-12-20: "a queda está muito robotizada e ao levantar também"). The ground clips (`skeleton/ground`) give the postures a body passes through; played
 * as they are, every joint goes from one to the next together, eased in and out at each key, so a body stops at the instant it should hit the floor hardest. This lays the motion on them:
 *
 * - the joints in sequence: in a fall the knees give first (`legs`), the pelvis follows, the trunk after it and the head last, whipping on at the impact; in a rise the hip leads and the head
 *   comes last. Each group of joints goes through the clip's postures on its own clock (a window of the fall's progress);
 * - gravity: the pelvis, the trunk and the head go down accelerating (their progress grows as the square of the time, as a free fall does), so the body is fastest at the impact, not stopped;
 * - the impact: each group rebounds a little and settles (a damped wobble about the last posture, about 0.2 s), and the body goes on a little the way it fell (a rock: the legs of a body that
 *   lands on its back swing up and come down, a body on its side rolls a few degrees and back);
 * - the arms: out to take the floor ahead of the body in a fall with tone (they reach their catching pose early and give at the impact); limp in a knockout: tone lost in
 *   `KNOCKOUT_TONE_LOSS` s, they fall from wherever the guard held them, late, and flop at the impact;
 * - variety: each fall moves its trunk, head and arms a little earlier or later and rebounds a little more or less (`fallSeedOf`), so two falls are not the same.
 *
 * Numbers: the descent is held to the measured fall (CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu, trials 90_17 and 90_18: the pelvis under 45 % of the stature about 0.27 s
 * after the body leaves its feet; `falls.ts` gives the rate that keeps it with this motion on). The order of the joints (the knees first, the head last, 0.05 to 0.2 of the fall apart) and the
 * rebound (0.2 s) are declared from the same trials' look (no source opened gives them as numbers). No drawing: pose arrays in, pose arrays out, allocation-free per frame.
 */

/** The groups of joints that move on their own clock: the legs (hips down), the pelvis (and the root), the trunk (spine and collarbones), the head (neck up) and the arms (shoulders down). */
export type MotionGroup = 'legs' | 'pelvis' | 'trunk' | 'head' | 'arms'
export const MOTION_GROUPS: readonly MotionGroup[] = ['legs', 'pelvis', 'trunk', 'head', 'arms']
const BASE_GROUP: Readonly<Record<string, MotionGroup>> = {
  pelvis: 'pelvis',
  lumbar: 'trunk',
  thoracic: 'trunk',
  clavicle: 'trunk',
  neck: 'head',
  head: 'head',
  jaw: 'head',
  eye: 'head',
  hip: 'legs',
  knee: 'legs',
  ankle: 'legs',
  toes: 'legs',
}
/** The group of a base joint (`hip`, `shoulder`...): the arms for any joint not named (the shoulder, the elbow, the hand). */
export const motionGroupOf = (base: string): MotionGroup => BASE_GROUP[base] ?? 'arms'

const GROUPS = new WeakMap<Skeleton, Uint8Array>()
/** The group of every pose slot of a body (the index in `MOTION_GROUPS`; the root's three slots are the pelvis'). */
export const motionGroupSlotsOf = (skeleton: Skeleton): Uint8Array => {
  let groups = GROUPS.get(skeleton)
  if (groups) return groups
  groups = new Uint8Array(skeleton.poseSize).fill(MOTION_GROUPS.indexOf('pelvis'))
  for (let i = 0; i < skeleton.count; i++) {
    const group = MOTION_GROUPS.indexOf(motionGroupOf(skeleton.defs[i]!.base))
    for (let k = 0; k < skeleton.slotCount[i]!; k++) groups[skeleton.slot[i]! + k] = group
  }
  GROUPS.set(skeleton, groups)
  return groups
}

/** How a group's progress grows inside its window: `gravity` as the square (free fall), `reach` fast then slowing (an arm put out to take the floor), `buckle` between (knees that give). */
export type MotionWarp = 'gravity' | 'reach' | 'buckle'
/** A group's window of the fall (shares of the fall's time: 0 the body leaves its balance, 1 the pelvis lands), how its progress grows, and when it lands (rebounds) on that scale. */
export type GroupTiming = {
  readonly from: number
  readonly to: number
  readonly warp: MotionWarp
  readonly impact: number
  /** The group goes ahead in the clip's first step only: it reaches the first posture when the pelvis is this share of the way to it, then waits for it (the knees that give first; ahead later, the legs would straighten under a body still upright). */
  readonly lead?: number
}
/** The fall styles: a sweep (legs taken), a shove (tone kept: the hands take it; a bump that fells too) and a knockout (limp). */
export type FallStyle = 'sweep' | 'shove' | 'knockout'

/** The windows of each group by style (declared): the knees give first, the pelvis lands at 1, the trunk and the head after it (the head whips on), the arms early (a fall with tone) or late and limp. */
export const FALL_OVERLAP: Readonly<Record<FallStyle, Readonly<Record<MotionGroup, GroupTiming>>>> = {
  sweep: {
    legs: { from: 0, to: 1, warp: 'gravity', impact: 1, lead: 0.6 },
    pelvis: { from: 0, to: 1, warp: 'gravity', impact: 1 },
    trunk: { from: 0.05, to: 1.06, warp: 'gravity', impact: 1.06 },
    head: { from: 0.12, to: 1.16, warp: 'gravity', impact: 1.16 },
    arms: { from: 0, to: 0.74, warp: 'reach', impact: 0.9 },
  },
  shove: {
    legs: { from: 0, to: 1, warp: 'gravity', impact: 1, lead: 0.65 },
    pelvis: { from: 0, to: 1, warp: 'gravity', impact: 1 },
    trunk: { from: 0.05, to: 1.06, warp: 'gravity', impact: 1.06 },
    head: { from: 0.12, to: 1.15, warp: 'gravity', impact: 1.15 },
    arms: { from: 0, to: 0.8, warp: 'reach', impact: 0.95 },
  },
  knockout: {
    legs: { from: 0, to: 1, warp: 'gravity', impact: 1, lead: 0.5 },
    pelvis: { from: 0.04, to: 1, warp: 'gravity', impact: 1 },
    trunk: { from: 0.1, to: 1.1, warp: 'gravity', impact: 1.1 },
    head: { from: 0.2, to: 1.25, warp: 'gravity', impact: 1.25 },
    arms: { from: 0.08, to: 1.1, warp: 'gravity', impact: 1.1 },
  },
}

/** The rebound of each group at its impact (a share of the clip it goes on past the last posture, then back short of it, before it settles: the momentum first) by style: a limp body's head and arms flop more. */
export const FALL_BOUNCE: Readonly<Record<FallStyle, Readonly<Record<MotionGroup, number>>>> = {
  sweep: { legs: 0.05, pelvis: 0.035, trunk: 0.06, head: 0.1, arms: 0.1 },
  shove: { legs: 0.05, pelvis: 0.035, trunk: 0.06, head: 0.09, arms: 0.1 },
  knockout: { legs: 0.06, pelvis: 0.04, trunk: 0.07, head: 0.14, arms: 0.16 },
}
/** The rebound's period and how fast it dies (seconds): settled in about 0.2 s. */
export const FALL_REBOUND = { period: 0.2, decay: 0.07 } as const
/** Seconds a knockout takes the tone out of the body: the guard, the stance and any reaction held over the pose are gone in this long, the arms fall from where they were. */
export const KNOCKOUT_TONE_LOSS = 0.1
/** Seconds the limp arms take to fall from the guard (the tone gone, `KNOCKOUT_TONE_LOSS`) onto the fall's own: an arm dropped from the shoulder's height, about 0.3 s. */
export const LIMP_ARMS_DROP = 0.3
/** The weight a layer held over the pose (the guard, a stance, a check, a hurt) keeps `seconds` after a knockout: none after `KNOCKOUT_TONE_LOSS`. */
export const toneAfterKnockout = (seconds: number): number => Math.max(0, 1 - Math.max(0, seconds) / KNOCKOUT_TONE_LOSS)
/**
 * The arms of a body with tone (review, 2026-12-20): `ahead`, how far ahead of the trunk they go (a share of the clip): they reach out as the body pitches, not before (ahead on their own, both
 * were out level at the shoulders while the trunk stood upright, a sleepwalker's arms); held to the trunk only until their own clock ran out they jumped 127 degrees in one frame, so they stay
 * held all the way (`armsWithTrunk`), their rebound no more than the trunk's. `speed`: the most the arms go through the clip in a second, in clips per fall (the elbows bending as the
 * hands take the floor went 31 degrees a frame at the speed the falling trunk lands: they give over a tenth of a second after the hands are down). `side`: how much one arm goes ahead of the other, from the seed (two arms in step read as a puppet's).
 */
export const FALL_ARMS = { ahead: 0.1, side: 0.05, speed: 0.8 } as const
/** Seconds each group blends from the pose the body had when it fell (a body with tone: the clip's own arms come in as fast as the legs). */
const FROM_BLEND: Readonly<Record<MotionGroup, number>> = { legs: 0.07, pelvis: 0.08, trunk: 0.1, head: 0.13, arms: 0.1 }

/** How a body lands, by the posture its fall ends in: on its back, sitting, on a side (`+1` its left, `-1` its right), on a hip propped on its hand, or face down (on the hands and knees too). */
type Landing = { readonly kind: 'back' | 'seat' | 'side' | 'prop' | 'front'; readonly side: number }
const LANDINGS: Partial<Record<GroundPostureId, Landing>> = {
  ko_supine: { kind: 'back', side: 0 },
  shove_seat_hands: { kind: 'seat', side: 0 },
  ko_side_l: { kind: 'side', side: 1 },
  ko_side_r: { kind: 'side', side: -1 },
  shove_prop_l: { kind: 'prop', side: 1 },
  shove_prop_r: { kind: 'prop', side: -1 },
  all_fours: { kind: 'front', side: 0 },
  prone_rest: { kind: 'front', side: 0 },
}
/**
 * The rock after the impact, degrees laid over the pose by `joint.axis` (a base joint for both sides; lateral angles signed by the side landed on): the legs of a body on its back swing up and
 * fall back, a seated body rocks back and forward, a body on its side rolls a little and back, a body face down gives at the elbows. Declared (the look of CMU 90_17 and 90_18).
 * A body on a hip propped on its hand does not roll (owner, 2026-12-21: "caí de lado e parece que fiquei flutuando": the side's roll turned the pelvis about the hand on the floor and held the
 * hip 8 to 13 cm over it for half a second): its legs swing, its head gives, the propping elbow gives a little, the hip stays down.
 */
export const FALL_ROCK: Readonly<Record<Landing['kind'], Readonly<Record<string, number>>>> = {
  back: { 'hip.flexion': 16, 'knee.flexion': -6, 'neck.flexion': 10, 'lumbar.flexion': 4 },
  seat: { 'lumbar.flexion': -5, 'thoracic.flexion': -3, 'hip.flexion': 8, 'neck.flexion': -9 },
  side: { 'pelvis.twist': 8, 'hip.flexion': 10, 'neck.lateralFlexion': 8 },
  prop: { 'hip.flexion': 10, 'neck.lateralFlexion': 8, 'elbow.flexion': 6 },
  front: { 'elbow.flexion': 12, 'neck.flexion': 8, 'lumbar.flexion': 3 },
}
/** The rock's time to its peak (seconds after the pelvis lands) and when it is gone. */
export const FALL_ROCK_TIME = { peak: 0.13, gone: 0.9 } as const

/**
 * A number in [0, 1) for a fall's variety from what asked for it (the way, the energy) and `salt` (who fell and which fall of the game it is, say `body#3`): the same request and salt move
 * the same way, two of them differently (two sweeps of the same body the same way fall differently, every run alike).
 */
export const fallSeedOf = (request: { readonly direction: readonly [number, number]; readonly energy: number }, salt = ''): number => {
  let mix = 0
  for (let i = 0; i < salt.length; i++) mix = (mix * 31 + salt.charCodeAt(i)) % 9973
  const x = Math.sin(request.direction[0] * 12.9898 + request.direction[1] * 78.233 + request.energy * 37.719 + mix * 0.7193) * 43758.5453
  return x - Math.floor(x)
}

const warpOf = (warp: MotionWarp, q: number): number => (warp === 'gravity' ? q * q : warp === 'reach' ? 1 - (1 - q) * (1 - q) : q * Math.sqrt(q))
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)

/** Pose slots and degrees, for the rock laid over a pose. */
const rockOf = (skeleton: Skeleton, angles: Readonly<Record<string, number>>, side: number): { readonly slots: Int32Array; readonly values: Float64Array } => {
  const slots: number[] = []
  const values: number[] = []
  for (const [name, value] of Object.entries(angles)) {
    const [joint, axis] = name.split('.') as [string, string]
    const lateral = axis === 'lateralFlexion' || axis === 'twist'
    for (const id of skeleton.index.has(joint) ? [joint] : [`${joint}L`, `${joint}R`]) {
      const i = skeleton.index.get(id)
      if (i === undefined) continue
      const n = skeleton.defs[i]!.axes.findIndex((a) => a.name === axis)
      if (n < 0) continue
      slots.push(skeleton.slot[i]! + n)
      values.push(lateral && side !== 0 ? value * side : value)
    }
  }
  return { slots: Int32Array.from(slots), values: Float64Array.from(values) }
}

/** A fall as a body plays it: its time to the impact (seconds), when it has settled on the clip's last posture, and the pose at a time. */
export type FallMotion = {
  /** Seconds from leaving the balance to the pelvis landing (the clip's duration over the plan's rate). */
  readonly duration: number
  /** Seconds after which the pose is the clip's last posture, still. */
  readonly settle: number
  /**
   * Writes the pose `seconds` after the body left its balance (past `duration` too: the rebound and the rock) into `pose`, blending from `from` (the pose it had, standing) where given, and
   * returns the clip's time to place the frame at (`placeGroundFrame`: the pelvis group's).
   */
  sample(seconds: number, pose: Float64Array, from?: Float64Array | null): number
  /** How far along the clip each group is `seconds` after the start (shares, `MOTION_GROUPS` order; past 1 in the rebound), into `out`: the lag between the joints, for tests and probes. */
  progress(seconds: number, out: Float64Array): Float64Array
}

/**
 * The fall of body `skeleton` along ground clip `animation` (compiled: `compiled`) played at `rate` (the clip's time over the real time, `fallOf`), in `style`, varied by `seed` (`fallSeedOf`;
 * 0.5 is the plain one); `rocks` false leaves out the rock after the impact (to read the sequence of the joints alone). Allocates its buffers once.
 */
export const createFallMotion = (skeleton: Skeleton, compiled: CompiledSequence, animation: GroundAnimation, style: FallStyle, rate: number, seed = 0.5, rocks = true): FallMotion => {
  const clip = compiled.times[compiled.times.length - 1]!
  const duration = clip / rate
  const groups = motionGroupSlotsOf(skeleton)
  const vary = (seed - 0.5) * 2
  // the variety: the trunk, the head and the arms a little earlier or later, the rebound a little more or less (the legs and the pelvis keep the measured descent)
  const timing = MOTION_GROUPS.map((group) => {
    const base = FALL_OVERLAP[style][group]
    const shift = group === 'legs' || group === 'pelvis' ? 0 : vary * (group === 'arms' ? 0.05 : 0.03)
    return { ...base, from: Math.max(0, base.from + shift), to: base.to + shift, impact: base.impact + shift }
  })
  const bounce = MOTION_GROUPS.map((group) => FALL_BOUNCE[style][group] * (1 + 0.25 * vary))
  const last = animation.keys[animation.keys.length - 1]!
  const landing = LANDINGS[last.posture] ?? { kind: 'front', side: 0 }
  const rock = rockOf(skeleton, FALL_ROCK[landing.kind], landing.side)
  const rockScale = 1 - 0.2 * vary
  const buffers = MOTION_GROUPS.map(() => new Float64Array(skeleton.poseSize))
  // the clip's postures joined by one C1 curve (monotone cubic through the keys: no stop at a key, as `samplePose`'s smoothstep would make), arriving at the last one at speed; past it the
  // curve goes on along its last slope (the rebound's far side)
  const { times, poses } = compiled
  const count = times.length
  /** The share of the clip at its first posture after standing (the end of the step the legs go ahead in). */
  const first = count > 1 ? times[1]! / clip : 1
  const slopes = poses.map((pose, i) =>
    pose.map((value, k) => {
      if (count < 2) return 0
      if (i === 0) return (poses[1]![k]! - value) / Math.max(1e-6, times[1]! - times[0]!)
      const left = (value - poses[i - 1]![k]!) / Math.max(1e-6, times[i]! - times[i - 1]!)
      if (i === count - 1) return left
      const right = (poses[i + 1]![k]! - value) / Math.max(1e-6, times[i + 1]! - times[i]!)
      if (left * right <= 0) return 0
      const mean = (left + right) / 2
      return Math.sign(mean) * Math.min(Math.abs(mean), 3 * Math.min(Math.abs(left), Math.abs(right)))
    }),
  )
  const latest = Math.max(...timing.map((t) => Math.max(t.to, t.impact)))
  const settle = Math.max(latest * duration + FALL_REBOUND.period * 2, duration + FALL_ROCK_TIME.gone)
  const limp = style === 'knockout'

  const ARMS = MOTION_GROUPS.indexOf('arms')
  const TRUNK = MOTION_GROUPS.indexOf('trunk')
  const sides = armSidesOf(skeleton)
  // one arm ahead of the other by the seed (a draw of its own, not the timing's)
  const twin = Math.sin(seed * 91.7 + 3.1) * 43758.5453
  const armShift = FALL_ARMS.side * ((twin - Math.floor(twin)) * 2 - 1)
  const armsWanted = (p: number, seconds: number): number => Math.min(groupProgressOf(ARMS, p, seconds), armsWithTrunk(groupProgressOf(TRUNK, p, seconds)))
  // the arms' progress with tone, 240 a second, no faster than `FALL_ARMS.speed` (read between the samples; past the table, as wanted)
  let armsTable: Float64Array | null = null
  const progressOf = (g: number, p: number, seconds: number): number => {
    // with tone the arms go out with the trunk (`armsWithTrunk`); limp they fall on their own
    if (g === ARMS && !limp && armsTable) {
      const at = Math.max(0, seconds) * ARMS_RATE
      const i = Math.floor(at)
      if (i + 1 >= armsTable.length) return armsWanted(p, seconds)
      return armsTable[i]! + (armsTable[i + 1]! - armsTable[i]!) * (at - i)
    }
    return groupProgressOf(g, p, seconds)
  }
  const groupProgressOf = (g: number, p: number, seconds: number): number => {
    const t = timing[g]!
    const q = clamp01((p - t.from) / Math.max(1e-6, t.to - t.from))
    let s = warpOf(t.warp, q)
    if (t.lead !== undefined && s < first) s = Math.min(first, s / t.lead)
    const after = seconds - t.impact * duration
    if (after > 0 && s >= 1) s = 1 + bounce[g]! * Math.exp(-after / FALL_REBOUND.decay) * Math.sin((2 * Math.PI * after) / FALL_REBOUND.period)
    return s
  }
  const writeAt = (s: number, out: Float64Array): void => {
    const t = s * clip
    if (t >= clip) {
      const pose = poses[count - 1]!
      const slope = slopes[count - 1]!
      for (let k = 0; k < out.length; k++) out[k] = pose[k]! + slope[k]! * (t - clip)
      return
    }
    let i = 1
    while (i < count - 1 && t > times[i]!) i++
    const h = times[i]! - times[i - 1]!
    const v = h > 0 ? Math.max(0, t - times[i - 1]!) / h : 1
    const v2 = v * v
    const h00 = 2 * v2 * v - 3 * v2 + 1
    const h10 = v2 * v - 2 * v2 + v
    const h01 = -2 * v2 * v + 3 * v2
    const h11 = v2 * v - v2
    const a = poses[i - 1]!
    const b = poses[i]!
    const ma = slopes[i - 1]!
    const mb = slopes[i]!
    for (let k = 0; k < out.length; k++) out[k] = h00 * a[k]! + h10 * h * ma[k]! + h01 * b[k]! + h11 * h * mb[k]!
  }

  const right = new Float64Array(skeleton.poseSize)
  if (!limp) {
    const step = FALL_ARMS.speed / duration / ARMS_RATE
    const count = Math.ceil((settle + 1) * ARMS_RATE) + 1
    const table = new Float64Array(count)
    for (let i = 1; i < count; i++) {
      const seconds = i / ARMS_RATE
      const wanted = armsWanted(seconds / duration, seconds)
      table[i] = Math.max(table[i - 1]! - step, Math.min(table[i - 1]! + step, wanted))
    }
    armsTable = table
  }

  return {
    duration,
    settle,
    progress(seconds, out) {
      const p = Math.max(0, seconds) / duration
      for (let g = 0; g < MOTION_GROUPS.length; g++) out[g] = progressOf(g, p, seconds)
      return out
    },
    sample(seconds, pose, from) {
      const p = Math.max(0, seconds) / duration
      let placeAt = 0
      for (let g = 0; g < MOTION_GROUPS.length; g++) {
        const s = progressOf(g, p, seconds)
        // the left arm a little ahead or behind (`armShift`), the right the other way: its share of the way bent, both starting and ending with the rest
        writeAt(g === ARMS ? sideOf(s, armShift) : s, buffers[g]!)
        if (MOTION_GROUPS[g] === 'pelvis') placeAt = Math.min(clip - 1e-6, Math.max(0, Math.min(1, s) * clip))
      }
      writeAt(sideOf(progressOf(ARMS, p, seconds), -armShift), right)
      for (let k = 0; k < pose.length; k++) pose[k] = sides[k] === -1 ? right[k]! : buffers[groups[k]!]![k]!
      if (from) {
        for (let k = 3; k < pose.length; k++) {
          const group = MOTION_GROUPS[groups[k]!]!
          // limp: the arms fall from where the guard held them (the tone gone), as an arm dropped from the shoulder does; with tone each group takes the clip's in its blend time
          const w = limp && group === 'arms' ? (seconds >= LIMP_ARMS_DROP ? 1 : (seconds / LIMP_ARMS_DROP) ** 2) : clamp01(seconds / FROM_BLEND[group])
          if (w < 1) pose[k] = from[k]! + (pose[k]! - from[k]!) * w
        }
      }
      const after = seconds - duration
      if (rocks && after > 0 && after < FALL_ROCK_TIME.gone) {
        const x = after / FALL_ROCK_TIME.peak
        const fade = 1 - clamp01((after - 0.5 * FALL_ROCK_TIME.gone) / (0.5 * FALL_ROCK_TIME.gone))
        const r = x * Math.exp(1 - x) * fade * rockScale
        for (let i = 0; i < rock.slots.length; i++) pose[rock.slots[i]!] = pose[rock.slots[i]!]! + rock.values[i]! * r
      }
      return placeAt
    },
  }
}

const SIDES = new WeakMap<Skeleton, Int8Array>()
/** The side of every pose slot of the arms (`1` the left arm's, `-1` the right's, `0` the rest). */
const armSidesOf = (skeleton: Skeleton): Int8Array => {
  let sides = SIDES.get(skeleton)
  if (sides) return sides
  sides = new Int8Array(skeleton.poseSize)
  for (let i = 0; i < skeleton.count; i++) {
    if (motionGroupOf(skeleton.defs[i]!.base) !== 'arms') continue
    const id = skeleton.defs[i]!.id
    const side = id.endsWith('L') ? 1 : id.endsWith('R') ? -1 : 0
    for (let k = 0; k < skeleton.slotCount[i]!; k++) sides[skeleton.slot[i]! + k] = side
  }
  SIDES.set(skeleton, sides)
  return sides
}

/**
 * How far the arms of a body with tone may be for the trunk's progress `x` (`FALL_ARMS.ahead`): twice the trunk's at the start, `ahead` ahead of it after, then slowing to land with it at 1 (the
 * hands down, the elbows give over the last of the fall: as fast as the trunk's last stretch they bent 38 degrees in a frame); past 1 with the trunk's rebound. Rising all the way, so the arms never jump.
 */
const armsWithTrunk = (x: number): number => (x >= 1 ? x : x + Math.min(x, FALL_ARMS.ahead) - FALL_ARMS.ahead * x ** 4)

/** Samples a second of the arms' progress with tone (`FALL_ARMS.speed`). */
const ARMS_RATE = 240

/** An arm's share of its way `s` bent by `shift` (`FALL_ARMS.side`): the same at 0 and at 1 and past it (the rebound), ahead in between for a positive shift. */
const sideOf = (s: number, shift: number): number => (s > 0 && s < 1 ? s ** (1 - 4 * shift) : s)

/** The share of a fall's time at which body `skeleton`'s pelvis first goes under `height` (metres) with this motion on, sampled 240 times (`falls.ts` reads it for the rate). */
export const fallProgressBelow = (skeleton: Skeleton, compiled: CompiledSequence, animation: GroundAnimation, style: FallStyle, height: number, pelvisAt: (pose: Float64Array, t: number) => number): number => {
  const motion = createFallMotion(skeleton, compiled, animation, style, 1)
  const pose = new Float64Array(skeleton.poseSize)
  for (let i = 0; i <= 240; i++) {
    const p = i / 240
    const t = motion.sample(p * motion.duration, pose)
    if (pelvisAt(pose, t) < height) return p
  }
  return 1
}

/** The windows of each group in every step of a rise (shares of the step's time): the hip leads, the trunk and the head come after (the head last), the arms with the hip. */
export const RISE_OVERLAP: Readonly<Record<MotionGroup, readonly [number, number]>> = { legs: [0, 0.9], pelvis: [0, 0.86], trunk: [0.07, 0.95], head: [0.14, 1], arms: [0, 0.88] }
/** The last push up (into standing): the hand stays on the thigh while the hip rises and lets go late, the head comes up last. */
export const RISE_LAST_PUSH: Readonly<Record<MotionGroup, readonly [number, number]>> = { legs: [0, 0.85], pelvis: [0, 0.8], trunk: [0.15, 1], head: [0.25, 1], arms: [0.3, 1] }
/** Up out of a crouch into standing: the legs straighten first with the trunk still bent over the knees (the hip rises ahead), the pelvis and the trunk come up after, the head last. */
export const RISE_FROM_CROUCH: Readonly<Record<MotionGroup, readonly [number, number]>> = { legs: [0, 0.8], pelvis: [0.1, 0.9], trunk: [0.2, 1], head: [0.3, 1], arms: [0.3, 1] }
/** A step whose two ends both have the hands on the floor keeps the arms and the trunk with the hip (the hands stay where they are); only the head comes after. */
export const RISE_HANDS_DOWN: Readonly<Record<MotionGroup, readonly [number, number]>> = { legs: [0, 1], pelvis: [0, 1], trunk: [0, 1], head: [0.1, 1], arms: [0, 1] }
const HANDS_DOWN: ReadonlySet<GroundPostureId> = new Set<GroundPostureId>(['prone_rest', 'all_fours', 'plank', 'shove_seat_hands', 'shove_prop_l', 'shove_prop_r', 'prone_knee_l', 'prone_knee_r', 'seat_slide_r', 'seat_slide_l', 'seat_bend_r', 'seat_bend_l', 'seat_knees_r', 'seat_knees_l', 'seat_lift_r', 'seat_lift_l', 'seat_step_r', 'seat_step_l'])

/** A rise as a body plays it: the pose at a time of the clip (its own pace) with the groups in sequence, and the time to place the frame at. */
export type RiseMotion = { readonly duration: number; sample(t: number, pose: Float64Array): number }

/** The rise of body `skeleton` along ground clip `animation` (compiled: `compiled`): every step between two stopping keys with the groups in sequence (`RISE_OVERLAP`). */
export const createRiseMotion = (skeleton: Skeleton, compiled: CompiledSequence, animation: GroundAnimation, seed = 0.5): RiseMotion => {
  const groups = motionGroupSlotsOf(skeleton)
  const sides = armSidesOf(skeleton)
  const right = new Float64Array(skeleton.poseSize)
  // one arm a little ahead of the other in every step, by the seed (`FALL_ARMS.side`)
  const twin = Math.sin(seed * 91.7 + 3.1) * 43758.5453
  const armShift = FALL_ARMS.side * ((twin - Math.floor(twin)) * 2 - 1)
  const stops: number[] = []
  for (let i = 0; i < compiled.times.length; i++) if (compiled.through[i] !== 1) stops.push(i)
  const windows = stops.slice(1).map((end, j) => {
    const a = animation.keys[stops[j]!]!.posture
    const b = animation.keys[end]!.posture
    if (a === b) return null
    if (HANDS_DOWN.has(a) && HANDS_DOWN.has(b)) return RISE_HANDS_DOWN
    if (b === 'stand') return a === 'crouch_half' || a === 'squat_flat' ? RISE_FROM_CROUCH : RISE_LAST_PUSH
    return RISE_OVERLAP
  })
  const buffers = MOTION_GROUPS.map(() => new Float64Array(skeleton.poseSize))
  const duration = compiled.times[compiled.times.length - 1]!
  return {
    duration,
    sample(t, pose) {
      const time = Math.min(duration - 1e-6, Math.max(0, t))
      let j = 0
      while (j < stops.length - 2 && time > compiled.times[stops[j + 1]!]!) j++
      const window = windows[j]
      if (!window) {
        samplePose(compiled, time, pose)
        return time
      }
      const t0 = compiled.times[stops[j]!]!
      const t1 = compiled.times[stops[j + 1]!]!
      const u = t1 > t0 ? (time - t0) / (t1 - t0) : 1
      let placeAt = time
      // the arms' share of the step bent one way for one arm and the other way for the other (`armShift`): both start and end the step with the rest, one a little ahead in between
      const timeOf = (g: number, shift: number): number => {
        const [a, b] = window[MOTION_GROUPS[g]!]
        const q = clamp01((u - a) / (b - a)) ** (1 - 4 * shift)
        return Math.min(duration - 1e-6, t0 + (t1 - t0) * q)
      }
      for (let g = 0; g < MOTION_GROUPS.length; g++) {
        const arms = MOTION_GROUPS[g] === 'arms'
        const at = timeOf(g, arms ? armShift : 0)
        samplePose(compiled, at, buffers[g]!)
        if (arms) samplePose(compiled, timeOf(g, -armShift), right)
        if (MOTION_GROUPS[g] === 'pelvis') placeAt = at
      }
      for (let k = 0; k < pose.length; k++) pose[k] = sides[k] === -1 ? right[k]! : buffers[groups[k]!]![k]!
      return Math.min(duration - 1e-6, placeAt)
    },
  }
}
