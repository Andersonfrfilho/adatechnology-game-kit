import { createPose, createPosedSkeleton, poseSkeleton } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * The clock of a fall (owner, 2026-12-28: "a queda de nocaute é rápida demais para um corpo real"): how far along its way (`fall-motion.ts`, the joints in sequence) a body is at each instant, so
 * that it goes down as a body under gravity does. The way is a chain of angles and a height is no even share of them: played as the square of the time in ANGLE, the last 70 cm of a knockout went
 * by in 0.11 s (the pelvis at 8.5 m/s, the head at 9.6; a rod of that stature toppling about its feet lands its tip at sqrt(3 g L), 7.2 m/s). Here the HEIGHT is what goes by the clock:
 *
 * - the pelvis goes down with an acceleration that grows as the legs give and is never over `gravity` of free fall, set so that it is under `pelvisBelow` of the stature `within` s after the
 *   start (the measured fall); once it is on the floor the head's height is what falls, on from the speed it had;
 * - no joint goes faster than `tip` of the speed of that toppling rod's tip, nor picks its speed up faster than its `start`: nothing jumps as the fall starts.
 */
export const FALL_CLOCK = {
  /** The most of g a falling body goes down with (declared: what the giving legs and the floor under them still hold; free fall is 1). */
  gravity: 0.85,
  /** The share of the time to the measured height that the acceleration has at the start already, as if it had been growing that long (a body off its balance is not still). */
  head: 1 / 3,
  /**
   * How fast any joint goes: `tip`, the most of sqrt(3 g stature); `start`, how fast it picks its speed up, in g. A limp body topples (the tip of a toppling rod: 1.5); one shoved is thrown by the
   * hands (declared: twice that); a swept foot is kicked away (declared: 12, its speed in the few hundredths of a second the sweep is on it: slower than that no body is down in the time measured).
   * `least`: the least of its way a second a body goes on with once under the measured height (a shoved one comes down on its hands and does not hang there, chosen).
   */
  joints: { knockout: { tip: 0.85, start: 1.5, least: 0 }, sweep: { tip: 1, start: 12, least: 0 }, shove: { tip: 0.85, start: 3, least: 0.7 } },
  /** The stature the measured times are of (metres): a smaller body falls sooner, by the square root of its size. */
  stature: 1.76,
} as const
const G = 9.81

/** What a fall is held to: the pelvis under `pelvisBelow` of the stature `within` seconds after the body leaves its balance. */
export type FallMeasure = { readonly pelvisBelow: number; readonly within: number }
/** The numbers measured for a fall (CMU 90_17, 90_18): the pelvis under `pelvisBelow` of the stature `within` seconds after the body leaves its feet. */
export const FALL_MEASURED = { pelvisBelow: 0.45, within: 0.27 } as const
/**
 * A knockout (owner, 2026-12-19): the body goes limp where it stands, so it drops a little slower than a body whose legs were taken (CMU 90_17, 90_18): the knees have to give first. The pelvis of
 * a 1.76 m man falls from about 53 % to 45 % of the stature (14 cm) in 0.17 s under gravity alone (sqrt(2 x 0.14 / 9.81)); with the knees folding before it, chosen 0.32 s, 0.05 s past the measured
 * sweep.
 */
export const FALL_MEASURED_KNOCKOUT = { pelvisBelow: FALL_MEASURED.pelvisBelow, within: 0.32 } as const
/**
 * A knockout that finds the body in a crouch, under the height above already (its pelvis at about 28 % of the stature): the same first 14 cm in the same time, the same knees giving before it.
 */
export const FALL_MEASURED_CROUCHED = { pelvisBelow: 0.2, within: FALL_MEASURED_KNOCKOUT.within } as const
/**
 * A shove's fall (owner, 2026-12-20): the body keeps its tone, so it goes down slower than a swept or a limp one: it leans away, the feet shuffle, the hands go out and the body sits (or goes
 * to the side, onto its hands and knees) over about 0.45 s (chosen: 0.18 s past a sweep's measured 0.27, the time the arms take to reach the floor).
 */
export const FALL_MEASURED_SHOVE = { pelvisBelow: FALL_MEASURED.pelvisBelow, within: 0.45 } as const
/**
 * A kick in the groin (owner, 2026-12-27): nobody throws the body, it folds and goes down by stages, so its pelvis is under the measured height only as the first knee nears the floor (chosen:
 * the clip's own pace on an adult, 0.55 s).
 */
export const FALL_MEASURED_GROIN = { pelvisBelow: FALL_MEASURED.pelvisBelow, within: 0.55 } as const
/** What a fall of each style is held to (`FallStyle`); `crouched`, one that starts from a crouch. */
export const fallMeasureOf = (style: 'sweep' | 'shove' | 'knockout' | 'groin', crouched = false): FallMeasure =>
  crouched ? FALL_MEASURED_CROUCHED : { sweep: FALL_MEASURED, shove: FALL_MEASURED_SHOVE, knockout: FALL_MEASURED_KNOCKOUT, groin: FALL_MEASURED_GROIN }[style]

/**
 * A fall's clock: the seconds to the end of the pelvis' way (`duration`), and its progress (1 that end) at a share of them, and the other way round. `landed`: the seconds until the pelvis is on the
 * floor, sooner than `duration` where the clip goes on turning the body with the pelvis down already (swept to the left, the legs come round after it).
 */
export type FallClock = { readonly duration: number; readonly landed: number; progressAt(share: number): number; shareAt(progress: number): number }

/** How far along the way is read (steps to the landing) and how finely the clock is laid (seconds). */
const STEPS = 100
const TICK = 1 / 480
/** The clock gives up past this (seconds): no fall takes it. */
const LONGEST = 4
/** The driver's height counts as landed within this of its end (metres). */
const LANDED = 0.01
/** The most the acceleration grows (m/s³): `gravity` within a few hundredths of a second. */
const FASTEST_GROWTH = 2000

/**
 * The clock of a fall read up to `latest` (the last group's landing). `ways`: the fall's own way first, then the furthest its variety takes it (each writes the pose at a progress and gives the
 * clip's time, `place` puts the body on the floor): the heights are the first's, the fastest joint any of theirs, so no variety of the fall goes over the limit.
 */
export const createFallClock = (skeleton: Skeleton, measure: FallMeasure, joints: { readonly tip: number; readonly start: number; readonly least: number }, latest: number, ways: readonly ((progress: number, pose: Float64Array) => number)[], place: (clipTime: number, posed: ReturnType<typeof createPosedSkeleton>) => void): FallClock => {
  const stature = skeleton.measures.stature
  const count = Math.ceil(STEPS * latest)
  const step = latest / count
  const pelvis = new Float64Array(count + 1)
  const head = new Float64Array(count + 1)
  /** The longest way any joint goes in each step. */
  const reach = new Float64Array(count + 1)
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const before = new Float64Array(posed.position.length)
  const p = skeleton.index.get('pelvis')! * 3 + 1
  const h = skeleton.index.get('head')! * 3 + 1
  ways.forEach((frameAt, way) => {
    for (let i = 0; i <= count; i++) {
      const t = frameAt(i * step, pose)
      poseSkeleton(skeleton, pose, posed, false)
      place(t, posed)
      const at = posed.position
      if (way === 0) {
        // a height that comes back up on the way is not a fall undone: the lowest so far
        pelvis[i] = i > 0 ? Math.min(pelvis[i - 1]!, at[p]!) : at[p]!
        head[i] = i > 0 ? Math.min(head[i - 1]!, at[h]!) : at[h]!
      }
      if (i > 0) for (let k = 0; k < skeleton.count * 3; k += 3) reach[i] = Math.max(reach[i]!, Math.hypot(at[k]! - before[k]!, at[k + 1]! - before[k + 1]!, at[k + 2]! - before[k + 2]!))
      before.set(at)
    }
  })
  const most = FALL_CLOCK.gravity * G
  const within = measure.within * Math.sqrt(stature / FALL_CLOCK.stature)
  const fastest = joints.tip * Math.sqrt(3 * G * stature)

  /** The clock with the acceleration growing by `growth` (m/s³): the progress at each tick, the seconds to the pelvis landing and to the measured height. */
  const run = (growth: number): { progress: number[]; duration: number; landed: number; passed: number } => {
    const progress: number[] = [0]
    let at = 0
    let speed = 0
    let driver = pelvis
    let low = pelvis[0]!
    /** The least progress a second: `joints.least`, and from the pelvis landing on no less than it landed at (the trunk, the head and the arms still on their way). */
    let least = 0
    let duration = 0
    let landed = 0
    let passed = Infinity
    for (let tick = 1; at < latest && tick * TICK < LONGEST; tick++) {
      speed += Math.min(most, growth * (FALL_CLOCK.head * within + tick * TICK)) * TICK
      if (driver === pelvis && low <= pelvis[count]! + LANDED) {
        // the pelvis is down: the head goes on falling, from the speed it came with
        driver = head
        landed = (tick - 1) * TICK
        least = Math.max(lastOf(progress), 1)
        const i = Math.min(count - 1, Math.floor(at / step))
        speed = Math.max(0, ((head[i]! - head[i + 1]!) / step) * lastOf(progress))
        low = read(head, at / step)
      }
      const wanted = Math.max(at + least * TICK, aheadOf(driver, at / step, low - speed * TICK) * step)
      const next = Math.min(latest, wanted, reachedBy(reach, at / step, Math.min(fastest, joints.start * G * tick * TICK) * TICK) * step)
      const now = read(driver, next / step)
      // held back by the fastest joint: the driver goes on from the speed it really has
      if (next < wanted) speed = (low - now) / TICK
      low = now
      at = next
      progress.push(at)
      if (passed === Infinity && read(pelvis, at / step) < measure.pelvisBelow * stature) {
        passed = tick * TICK
        least = Math.max(least, joints.least)
      }
      if (duration === 0 && at >= 1) duration = (tick - (at - 1) / Math.max(1e-9, lastOf(progress) * TICK)) * TICK
    }
    return { progress, duration: duration || progress.length * TICK, landed: landed || duration || progress.length * TICK, passed }
  }
  // the slowest growth that has the pelvis at the measured height in time; the fastest where none does
  let slow = 0
  let fast = FASTEST_GROWTH
  for (let k = 0; k < 16; k++) {
    const middle = (slow + fast) / 2
    if (run(middle).passed > within) slow = middle
    else fast = middle
  }
  const { progress, duration, landed } = run(fast)
  const table = Float64Array.from(progress)
  const end = table.length - 1
  // past the table (the seed's shifts reach a little past it) the clock goes on at the pace of the landing
  const pace = 1 / (duration / TICK)
  return {
    duration,
    landed: Math.min(landed, duration),
    progressAt(share) {
      const x = (Math.max(0, share) * duration) / TICK
      return x >= end ? table[end]! + (x - end) * pace : read(table, x)
    },
    shareAt(wanted) {
      const x = wanted >= table[end]! ? end + (wanted - table[end]!) / pace : aboveIn(table, wanted)
      return (x * TICK) / duration
    },
  }
}

/** The progress a second over the last tick. */
const lastOf = (progress: readonly number[]): number => (progress.length > 1 ? (progress[progress.length - 1]! - progress[progress.length - 2]!) / TICK : 0)
const read = (table: Float64Array, x: number): number => {
  const i = Math.min(table.length - 2, Math.max(0, Math.floor(x)))
  return table[i]! + (table[i + 1]! - table[i]!) * Math.min(1, x - i)
}
/** Where (in steps, from `from` on) a falling `table` first is as low as `height`. */
const aheadOf = (table: Float64Array, from: number, height: number): number => {
  let i = Math.max(0, Math.floor(from))
  while (i < table.length - 1 && table[i + 1]! > height) i++
  if (i >= table.length - 1) return table.length - 1
  const drop = table[i]! - table[i + 1]!
  return Math.max(from, i + (drop > 0 ? Math.min(1, Math.max(0, (table[i]! - height) / drop)) : 1))
}
/** Where (in steps, from `from` on) the joint that goes furthest in each step has gone `way` metres. */
const reachedBy = (reach: Float64Array, from: number, way: number): number => {
  let x = from
  let left = way
  for (let i = Math.floor(from) + 1; i < reach.length; i++) {
    const cost = reach[i]! * (i - x)
    if (cost > left) return x + left / reach[i]!
    left -= cost
    x = i
  }
  return reach.length - 1
}
/** Where a rising `table` first is `value`. */
const aboveIn = (table: Float64Array, value: number): number => {
  let i = 0
  while (i < table.length - 2 && table[i + 1]! < value) i++
  const rise = table[i + 1]! - table[i]!
  return i + (rise > 0 ? Math.min(1, Math.max(0, (value - table[i]!) / rise)) : 0)
}
