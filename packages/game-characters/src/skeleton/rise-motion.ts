import { samplePose } from './demo-sequences'
import type { CompiledSequence } from './demo-sequences'
import { FALL_ARMS, MOTION_GROUPS, armSidesOf, motionGroupSlotsOf } from './fall-motion'
import type { MotionGroup } from './fall-motion'
import { groundOf } from './ground/clips'
import type { GroundAnimation } from './ground/clips'
import type { GroundPostureId } from './ground/postures'
import { GROUND_PARTS, lowestOf, partHeights } from './ground/volume'
import { centreOfMass } from './interaction/check'
import { createPosedSkeleton, poseSkeleton } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * How a rise from the floor moves (owner, 2026-12-22: "a subida da queda está muito robotizada"). The ground clips give the postures a body passes through; played as `samplePose` plays them,
 * every joint eases out of each posture and into the next together (smoothstep between two stopping keys, and over the whole of a step with in-betweens), so the body stops dead at every key
 * (10 to 17 stops in a rise, measured at 120 Hz) and every joint arrives at it at once. This plays the same keys as a person moves through them:
 *
 * - one smooth curve through the keys (cubic Hermite, the slopes of `compileSequence`'s continuous sequences: the weighted mean of the two secants, zero only where an angle turns back): a joint
 *   that goes on the same way through a posture does not stop at it, a joint that turns back does, and one that starts or stops moving there goes through it with a share of its speed
 *   (`RISE_ONSET`). The leg of a foot that comes down arrives at rest (it does not slide on), the rest of the body carries the weight on, and the legs slow through a key on a planted foot
 *   (`RISE_LEG_CARRY`);
 * - the joints in sequence: the hip and the legs lead, the trunk follows `RISE_DELAY.trunk` later, the arms and the head after it (50 to 150 ms): each group plays the curve on its own clock;
 *   where a hand is on the floor at both ends of a step (or the body lies, turning over on the floor) the trunk and the arms go with the hip, the hand does not slide, and the delays ease in and
 *   out of those steps over `RISE_DELAY_RAMP` seconds (the clock of a group never runs backwards);
 * - the last push up, from the bottom of the squat into standing, as the clip has it with the groups in their windows (`RISE_FROM_CROUCH`, `RISE_LAST_PUSH`): the body is at rest at the bottom of
 *   the squat (the pelvis turns from going down to going up there: on the Hermite curve through the push the pelvis rose 3.7 cm in a frame at 60 Hz) and standing, so the rise ends when the clip
 *   does (its length, Schwickert 2016);
 * - a hold (a posture held with the weight on it) is not a statue: the body comes into it carrying a share of its speed and settles back (`RISE_HOLD_CARRY`), and starts out of it before it is
 *   over, a shift of the weight; within the joints' ranges.
 *
 * No drawing: pose arrays in, pose arrays out, allocation-free per frame. The delays and the carries are declared (no source opened gives them as numbers).
 */

/** Seconds each group comes after the hip in a rise (declared): the trunk, then the arms, the head last. */
export const RISE_DELAY: Readonly<Record<MotionGroup, number>> = { legs: 0, pelvis: 0, trunk: 0.06, arms: 0.1, head: 0.13 }
/** Seconds over which the delays ease in and out of a step that keeps them off (a hand on the floor, the body lying, the last push). */
export const RISE_DELAY_RAMP = 0.25
/** Seconds over which the delays are gone at the end of a rise that has no last push (it ends when the clip does). */
export const RISE_END_RAMP = 0.4
/** Up out of a squat into standing (shares of the step each group goes through it in): the legs straighten first with the trunk still bent over the knees (the hip rises ahead), the pelvis and the trunk come up after, the head last. */
export const RISE_FROM_CROUCH: Readonly<Record<MotionGroup, readonly [number, number]>> = { legs: [0, 0.8], pelvis: [0.1, 0.9], trunk: [0.2, 1], head: [0.3, 1], arms: [0.3, 1] }
/** The last push up from any other posture into standing (one leg after the other): the hand stays on the thigh while the hip rises and lets go late, the head comes up last. */
export const RISE_LAST_PUSH: Readonly<Record<MotionGroup, readonly [number, number]>> = { legs: [0, 0.85], pelvis: [0, 0.8], trunk: [0.15, 1], head: [0.25, 1], arms: [0.3, 1] }
/**
 * The share of their speed the legs and the pelvis keep through a key on a planted foot (a heel or the toes down from the key before), and the trunk and the arms through a key on a hand down: they
 * carry the weight over it, and the contacts the keys were solved for hold best near them (through it at full speed the planted heel crept 1.6 cm). The rest go through at full speed, and after
 * the hip (`RISE_DELAY`).
 */
export const RISE_LEG_CARRY = 0.3
/** The share of its speed the trunk, the arms and the head carry into a hold and out of it (the settle and the shift of the weight over legs that hold still; 0 a statue). */
export const RISE_HOLD_CARRY = 0.5
/**
 * Up off the seat (the step the buttocks leave the floor in, from sitting): the trunk leans forward ahead of the pelvis leaving the floor, the flexion-momentum phase of a rise from sitting (the trunk
 * flexes before seat-off: Schenkman 1990), and the head follows the trunk. Seconds the trunk plays ahead of the pelvis around the start of that step, the head `RISE_SEAT_HEAD` less, over
 * `RISE_SEAT_SPAN` seconds each side (a bump: the clock of a group never runs backwards). The arms keep the pelvis's clock: ahead, they pushed the hands into the floor and lifted the pelvis 13 cm.
 */
export const RISE_SEAT_LEAD = 0.15
export const RISE_SEAT_HEAD = 0.15
export const RISE_SEAT_SPAN = 0.3
/**
 * Onto all fours (the step into `all_fours` with the hands down): the arms push the chest back over the knees a little ahead of the hip, seconds at the middle of the step, eased to none at its
 * ends. With every group on one clock the pelvis, the chest and the head turned back together as the second knee came under (the tired wobble stopped dead there, 1.82 s).
 */
export const RISE_FOURS_LEAD = 0.05
/**
 * The share of the mean speed a joint keeps through a key it starts to move at or stops moving at (still on one side of it): at rest there, every joint that only began to move at a posture
 * started from nothing while the others came to it, and the body stopped dead at each posture of the rise (owner, 2026-12-22: "as etapas do levantar travam" at the hands and knees, kneeling and
 * squatting). At 1 the planted heel crept past 1.5 cm.
 */
export const RISE_ONSET = 0.6
/** A posture whose centre of mass is under this height over its lowest point lies on the floor (metres). */
const LYING = 0.3
/** A hand or a foot this close to the lowest point of the body is on the floor (metres). */
const DOWN = 0.03
/** Samples a second of the delays (`createRiseMotion`). */
const DELAY_RATE = 240
/** A joint still on one side of a key (under this share of its speed on the other) starts or ends at it with `RISE_ONSET` of the mean speed, not at rest (`createRiseMotion`). */
const ONSET_STILL = 0.2

/**
 * The share of the mean speed of the last push up from one leg (`RISE_LAST_PUSH`) the hip and the legs start it at: the body is already rising over the front leg as the back foot comes beside it, and
 * from rest there it stood nearly straight and waited before the last centimetres. Up from the bottom of a squat it starts at rest (the pelvis turns from going down to going up).
 */
export const RISE_PUSH_CARRY = 0.5
/** The share of a step (eased over its length as `samplePose` eases it, 3u^2 - 2u^3) to sample at `u` so that it starts at `RISE_PUSH_CARRY` of its mean speed and ends at rest. */
const carriedInto = (u: number): number => {
  const c = RISE_PUSH_CARRY
  const eased = u * (c + u * (3 - 2 * c + u * (c - 2)))
  return 0.5 - Math.sin(Math.asin(Math.min(1, Math.max(-1, 1 - 2 * eased))) / 3)
}

const partsOf = (names: readonly string[]): number[] => names.map((p) => GROUND_PARTS.indexOf(p as (typeof GROUND_PARTS)[number]))
const HAND_PARTS = partsOf(['handL', 'fingersL', 'handR', 'fingersR'])
const FOOT_PARTS = partsOf(['heelL', 'ballL', 'toesL', 'heelR', 'ballR', 'toesR'])
const SEAT_PARTS = partsOf(['buttockL', 'buttockR'])

/** A rise as a body plays it: the pose at a time of the clip (its own pace) with the groups in sequence, and the time to place the frame at. */
export type RiseMotion = { readonly duration: number; sample(t: number, pose: Float64Array): number }

/**
 * The postures whose hands push on the floor (or on the thigh, rising from a seat) as the body goes through them: a step between two of them keeps the trunk and the arms with the hip, as one
 * whose hands touch the floor at both ends (the seated rise of `fix/levantar-sentado-joelho`: over the dominant knee, the hands down on the way).
 */
const HANDS_DOWN: ReadonlySet<GroundPostureId> = new Set<GroundPostureId>(['prone_rest', 'all_fours', 'fours_back', 'plank', 'shove_seat_hands', 'shove_prop_l', 'shove_prop_r', 'prone_knee_l', 'prone_knee_r', 'seat_slide_r', 'seat_slide_l', 'seat_bend_r', 'seat_bend_l', 'seat_knees_r', 'seat_knees_l', 'seat_lift_r', 'seat_lift_l', 'seat_step_r', 'seat_step_l'])

/** What a posture has on the floor: whether it lies, a hand, and which parts of its feet (a bit each of `FOOT_PARTS`). */
type Contact = { readonly lying: boolean; readonly hand: boolean; readonly feet: number; readonly seat: boolean }
/** A step between two keys the body stops at in the clip: its seconds, the key it ends at, what it keeps on the floor all through, whether it is the last push up, whether a foot comes down at its end or is down all through it. */
type Step = { readonly from: number; readonly to: number; readonly end: number; readonly lying: boolean; readonly hand: boolean; readonly last: boolean; readonly lands: number; readonly planted: boolean; readonly seatOff: boolean }

/**
 * What posture `id` of body `skeleton`, posed as `pose` (its key in the clip), has on the floor (`Contact`), kept per body (a rise is set up inside a frame: the postures of a body are the same every
 * time). Read from the key and not from `groundOf(skeleton).posture(id)`: with the clips' keys solved elsewhere (a worker, a cache) that solved every posture of the rise again, 2.5 s in one frame.
 */
const CONTACTS = new WeakMap<Skeleton, Map<GroundPostureId, Contact>>()
const contactOf = (skeleton: Skeleton, id: GroundPostureId, pose: Float64Array): Contact => {
  let cache = CONTACTS.get(skeleton)
  if (!cache) CONTACTS.set(skeleton, (cache = new Map()))
  let found = cache.get(id)
  if (found) return found
  const { volume } = groundOf(skeleton)
  const posed = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, pose, posed, false)
  const lowest = lowestOf(volume, posed)
  const heights = new Float64Array(GROUND_PARTS.length)
  partHeights(volume, posed, heights)
  const com = new Float64Array(3)
  centreOfMass(skeleton, posed, com)
  const down = (part: number): boolean => heights[part]! - lowest < DOWN
  found = { lying: com[1]! - lowest < LYING, hand: HAND_PARTS.some(down) || HANDS_DOWN.has(id), feet: FOOT_PARTS.reduce((bits, part, n) => (down(part) ? bits | (1 << n) : bits), 0), seat: SEAT_PARTS.some(down) }
  cache.set(id, found)
  return found
}

/** The rise of body `skeleton` along ground clip `animation` (compiled: `compiled`), varied by `seed` (one arm a little ahead of the other). Allocates its tables once. */
export const createRiseMotion = (skeleton: Skeleton, compiled: CompiledSequence, animation: GroundAnimation, seed = 0.5): RiseMotion => {
  const { times, poses } = compiled
  const count = times.length
  const last = count - 1
  const duration = times[last]!
  const size = skeleton.poseSize
  const same = (a: Float64Array, b: Float64Array): boolean => a.every((v, k) => Math.abs(v - b[k]!) < 1e-9)

  // the steps between the keys the body stops at in the clip
  const stops: number[] = []
  for (let i = 0; i < count; i++) if (!animation.keys[i]!.between) stops.push(i)
  const steps: Step[] = stops.slice(1).map((end, j) => {
    const a = contactOf(skeleton, animation.keys[stops[j]!]!.posture, poses[stops[j]!]!)
    const b = contactOf(skeleton, animation.keys[end]!.posture, poses[end]!)
    return {
      from: times[stops[j]!]!,
      to: times[end]!,
      end,
      lying: a.lying && b.lying,
      hand: a.hand && b.hand,
      last: animation.keys[end]!.posture === 'stand',
      lands: [0b111, 0b111000].reduce((mask, foot, n) => ((a.feet & foot) === 0 && (b.feet & foot) !== 0 ? mask | (1 << n) : mask), 0),
      planted: (a.feet & b.feet) !== 0,
      seatOff: a.seat && !b.seat && !a.lying,
    }
  })
  /** The last push up: the step into standing from a posture that is not standing (not the hold after it), with its windows. */
  const pushAt = steps.findIndex((s, j) => s.last && animation.keys[stops[j]!]!.posture !== 'stand')
  const push = pushAt >= 0 ? steps[pushAt]! : null
  const pushStart = push ? stops[pushAt]! : -1
  const pushFrom = push ? animation.keys[pushStart]!.posture : null
  const windows = pushFrom === 'crouch_half' || pushFrom === 'squat_flat' ? RISE_FROM_CROUCH : RISE_LAST_PUSH
  const carries = windows === RISE_LAST_PUSH
  /**
   * The keys a foot comes down at: that foot's leg arrives at rest (a foot set down does not slide on), the rest carries the weight on; through a key on a planted foot they slow (`RISE_LEG_CARRY`), and the trunk and the
   * arms through a key on a hand that pushes (down all through the step: at full speed a propping arm lifted the pelvis 0.8 cm over the step's ends)
   */
  const lands = new Map(steps.filter((s) => s.lands !== 0).map((s) => [s.end, s.lands]))
  const planted = new Set(steps.filter((s) => s.planted).map((s) => s.end))
  const propped = new Set(steps.filter((s) => s.hand).map((s) => s.end))
  const groups = motionGroupSlotsOf(skeleton)
  const legs = Uint8Array.from({ length: size }, (_, k) => (k >= 3 && (MOTION_GROUPS[groups[k]!] === 'legs' || MOTION_GROUPS[groups[k]!] === 'pelvis') ? 1 : 0))
  const arms = Uint8Array.from({ length: size }, (_, k) => (MOTION_GROUPS[groups[k]!] === 'arms' || MOTION_GROUPS[groups[k]!] === 'trunk' ? 1 : 0))
  /** The foot each leg slot carries (0 the left, 1 the right; -1 not a leg's). */
  const legSide = new Int8Array(size).fill(-1)
  skeleton.defs.forEach((def, j) => {
    if (MOTION_GROUPS[groups[skeleton.slot[j]!]!] !== 'legs' || !/[LR]$/.test(def.id)) return
    for (let a = 0; a < def.axes.length; a++) legSide[skeleton.slot[j]! + a] = def.id.endsWith('L') ? 0 : 1
  })

  // the slope of every slot at every key (per second): at rest at the ends and at both ends of the last push; into a hold with a share of the speed it came at, out of it with a share of the
  // speed it leaves at (not out of the hold the rise starts in: the body lies still there)
  const slopes = poses.map((pose, i) => {
    const out = new Float64Array(size)
    if (i === 0 || i === last || (push && i === push.end)) return out
    if (i === pushStart) {
      // into a last push that goes on (`RISE_PUSH_CARRY`): the hip and the legs come at the speed they leave with; at rest before one up from the squat
      if (carries) for (let k = 0; k < size; k++) if (legs[k]) out[k] = (RISE_PUSH_CARRY * (poses[push!.end]![k]! - pose[k]!)) / ((push!.to - push!.from) * windows[MOTION_GROUPS[groups[k]!]!][1])
      return out
    }
    const hBefore = times[i]! - times[i - 1]!
    const hAfter = times[i + 1]! - times[i]!
    if (hBefore <= 1e-9 || hAfter <= 1e-9) return out
    const holdStart = same(pose, poses[i + 1]!)
    const holdEnd = same(pose, poses[i - 1]!)
    if (holdStart && holdEnd) return out
    for (let k = 0; k < size; k++) {
      // the leg of a foot set down arrives at rest (it does not slide on), the rest carries the weight on through it
      if (legSide[k]! >= 0 && ((lands.get(i) ?? 0) >> legSide[k]!) & 1) continue
      const carry = (legs[k] && planted.has(i)) || (arms[k] && propped.has(i)) ? RISE_LEG_CARRY : 1
      const left = (pose[k]! - poses[i - 1]![k]!) / hBefore
      const right = (poses[i + 1]![k]! - pose[k]!) / hAfter
      // the settle and the shift of the weight are the trunk's and the arms': the legs under the weight hold still
      if (holdStart) out[k] = legs[k] ? 0 : RISE_HOLD_CARRY * left
      else if (holdEnd) out[k] = i > 1 && !legs[k] ? RISE_HOLD_CARRY * right : 0
      else if (Math.min(Math.abs(left), Math.abs(right)) < ONSET_STILL * Math.max(Math.abs(left), Math.abs(right))) {
        out[k] = carry * RISE_ONSET * (left * hAfter + right * hBefore) / (hBefore + hAfter)
      } else if (left * right > 0) {
        const mean = (left * hAfter + right * hBefore) / (hBefore + hAfter)
        out[k] = carry * Math.sign(mean) * Math.min(Math.abs(mean), 3 * Math.min(Math.abs(left), Math.abs(right)))
      }
    }
    return out
  })

  // the slots of each group (the arms split by side: one arm a little ahead of the other, by the seed)
  const sides = armSidesOf(skeleton)
  const ARMS = MOTION_GROUPS.indexOf('arms')
  const PELVIS = MOTION_GROUPS.indexOf('pelvis')
  const RIGHT_ARM = MOTION_GROUPS.length
  const laneOf = (k: number): number => (groups[k] === ARMS && sides[k] === -1 ? RIGHT_ARM : groups[k]!)
  const lanes = [...MOTION_GROUPS.map((_, g) => g), RIGHT_ARM].map((lane) => Int32Array.from(Array.from({ length: size }, (_, k) => k).filter((k) => laneOf(k) === lane)))
  const groupOf = (lane: number): MotionGroup => MOTION_GROUPS[lane === RIGHT_ARM ? ARMS : lane]!
  const twin = Math.sin(seed * 91.7 + 3.1) * 43758.5453
  const armShift = FALL_ARMS.side * ((twin - Math.floor(twin)) * 2 - 1)
  const shiftOf = (lane: number): number => (lane === ARMS ? armShift : lane === RIGHT_ARM ? -armShift : 0)
  const laneDelay = lanes.map((_, lane) => RISE_DELAY[groupOf(lane)] * (1 + 4 * shiftOf(lane)))

  // the share of its delay each group keeps at a time: none where a hand stays on the floor or the body lies (the trunk and the arms; the head half lying), none from the last push on (its
  // windows: `lastDelay`), eased in and out (a step that keeps it off has it off at its ends), and none at the very end
  const stepOf = (lane: number, step: Step): number => {
    if (groupOf(lane) === 'head') return step.lying ? 0.5 : 1
    return step.lying || step.hand ? 0 : 1
  }
  // coming to the bottom of the last push the late groups are still on their way, and finish arriving before their window of it opens: with every group at the bottom at once the body stopped there
  const lastDelay = (lane: number): number => (push && laneDelay[lane]! > 0 ? Math.min(1, (windows[groupOf(lane)][0] * (push.to - push.from)) / laneDelay[lane]!) : 0)
  const samples = Math.ceil(duration * DELAY_RATE) + 1
  const reach = Math.ceil(RISE_DELAY_RAMP * DELAY_RATE)
  const half = Math.ceil(reach / 2)
  const delays = lanes.map((_, lane) => {
    if (laneDelay[lane] === 0) return new Float64Array(samples)
    // the share at each sample, walking the steps once
    const raw = new Float64Array(samples)
    let at = 0
    for (let i = 0; i < samples; i++) {
      while (at < steps.length - 1 && i / DELAY_RATE > steps[at]!.to) at++
      raw[i] = steps.length ? stepOf(lane, steps[at]!) : 1
      if (push && i / DELAY_RATE >= push.from - RISE_DELAY_RAMP) raw[i] = Math.min(raw[i]!, lastDelay(lane))
    }
    // none within `reach` of a sample at none: the distance to the nearest one, both ways
    const kept = Float64Array.from(raw)
    let last = -Infinity
    for (let i = 0; i < samples; i++) {
      if (raw[i] === 0) last = i
      if (i - last <= reach) kept[i] = 0
    }
    last = Infinity
    for (let i = samples - 1; i >= 0; i--) {
      if (raw[i] === 0) last = i
      if (last - i <= reach) kept[i] = 0
    }
    // a box of `2 half + 1` samples, the ends held (running sums)
    const box = (x: Float64Array): Float64Array => {
      const sums = new Float64Array(samples + 1)
      for (let i = 0; i < samples; i++) sums[i + 1] = sums[i]! + x[i]!
      return Float64Array.from(x, (_, i) => {
        const lo = i - half
        const hi = i + half
        const a = Math.max(0, lo)
        const b = Math.min(samples - 1, hi)
        const sum = sums[b + 1]! - sums[a]! + Math.max(0, -lo) * x[0]! + Math.max(0, hi - (samples - 1)) * x[samples - 1]!
        return sum / (2 * half + 1)
      })
    }
    return box(box(kept)).map((v, i) => {
      const end = Math.min(1, Math.max(0, (duration - i / DELAY_RATE) / RISE_END_RAMP))
      return v * end * end * (3 - 2 * end) * laneDelay[lane]!
    })
  })
  // the trunk ahead of the pelvis off the seat (`RISE_SEAT_LEAD`): a lead taken off the delay, the head a little behind the trunk
  const seatOffs = steps.filter((step) => step.seatOff).map((step) => step.from)
  const leadOf = (lane: number): number => {
    const group = groupOf(lane)
    return group === 'trunk' ? RISE_SEAT_LEAD : group === 'head' ? RISE_SEAT_LEAD - RISE_SEAT_HEAD : 0
  }
  // the arms ahead of the hip onto all fours (`RISE_FOURS_LEAD`)
  const ontoFours = steps.filter((step) => step.hand && !step.last && animation.keys[step.end]!.posture === 'all_fours')
  const leadAt = (lane: number, t: number): number => {
    let lead = 0
    if (groupOf(lane) === 'arms')
      for (const step of ontoFours) {
        const u = Math.abs(t - (step.from + step.to) / 2) / ((step.to - step.from) / 2)
        if (u < 1) lead += RISE_FOURS_LEAD * Math.cos((u * Math.PI) / 2) ** 2
      }
    for (const at of seatOffs) {
      const u = Math.abs(t - at) / RISE_SEAT_SPAN
      if (u < 1) lead += leadOf(lane) * Math.cos((u * Math.PI) / 2) ** 2
    }
    return lead
  }
  const delayAt = (lane: number, t: number): number => {
    const x = t * DELAY_RATE
    const i = Math.min(samples - 2, Math.floor(x))
    const table = delays[lane]!
    return table[i]! + (table[i + 1]! - table[i]!) * (x - i) - leadAt(lane, t)
  }

  // each slot kept within its range, widened to the keys it goes between (the carry into a hold goes past the posture, never past where the joint can go)
  const { min, max } = skeleton
  const writeAt = (time: number, slots: Int32Array, pose: Float64Array): void => {
    let i = 1
    while (i < last && time > times[i]!) i++
    const h = times[i]! - times[i - 1]!
    const v = h > 0 ? Math.min(1, Math.max(0, (time - times[i - 1]!) / h)) : 1
    const v2 = v * v
    const h00 = 2 * v2 * v - 3 * v2 + 1
    const h10 = v2 * v - 2 * v2 + v
    const h01 = -2 * v2 * v + 3 * v2
    const h11 = v2 * v - v2
    const a = poses[i - 1]!
    const b = poses[i]!
    const ma = slopes[i - 1]!
    const mb = slopes[i]!
    for (let n = 0; n < slots.length; n++) {
      const k = slots[n]!
      const value = h00 * a[k]! + h10 * h * ma[k]! + h01 * b[k]! + h11 * h * mb[k]!
      pose[k] = k < 3 ? value : Math.min(Math.max(max[k]!, a[k]!, b[k]!), Math.max(Math.min(min[k]!, a[k]!, b[k]!), value))
    }
  }

  const scratch = new Float64Array(size)
  return {
    duration,
    sample(t, pose) {
      const time = Math.min(duration - 1e-6, Math.max(0, t))
      let placeAt = time
      for (let lane = 0; lane < lanes.length; lane++) {
        const slots = lanes[lane]!
        if (push && time > push.from && time < push.to) {
          // the last push: each group through it in its window (one arm a little ahead of the other), eased over the whole of it as the clip has it (`samplePose`: at rest at both ends)
          const [a, b] = windows[groupOf(lane)]
          const q = Math.min(1, Math.max(0, ((time - push.from) / (push.to - push.from) - a) / (b - a))) ** (1 - 4 * shiftOf(lane))
          const at = Math.min(duration - 1e-6, push.from + (push.to - push.from) * (carries && a === 0 ? carriedInto(q) : q))
          if (lane === PELVIS) placeAt = at
          if (q === 0) {
            writeAt(Math.min(push.from, time - delayAt(lane, time)), slots, pose)
            continue
          }
          samplePose(compiled, at, scratch)
          for (let n = 0; n < slots.length; n++) pose[slots[n]!] = scratch[slots[n]!]!
          continue
        }
        // (after the last push the body stands: a delay never goes back into it)
        const at = Math.min(duration - 1e-6, Math.max(push && time >= push.to ? push.to : 0, time - delayAt(lane, time)))
        if (lane === PELVIS) placeAt = at
        writeAt(at, slots, pose)
      }
      return placeAt
    },
  }
}
