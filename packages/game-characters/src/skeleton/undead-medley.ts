import { MOTION_GROUPS, motionGroupSlotsOf } from './fall-motion'
import type { MixablePose } from './pose-mix'
import type { Skeleton } from './skeleton'

/**
 * All the ways the dead hold themselves, played one after another on a body that goes on standing or walking: its trunk takes one of the pool, its arms another and its head a third (of `heads`, when they are not the pool's), each for a while and then
 * the next, drawn anew each time. The legs keep their own, so no foot slides, and each way starts from where the last one is: nothing jumps.
 */

/** Seconds a way is kept, change and all, and seconds the change takes. Design values, no source. */
export const UNDEAD_MEDLEY = { every: 6.5, change: 1.8 } as const
/** One of the pool: a loop of frames, or a single one held. */
export type MedleyWay = { readonly frames: readonly Pick<MixablePose, 'angles'>[] }

const smooth = (t: number): number => t * t * (3 - 2 * t)
/** A stable number from 0 to 1 of `seed`, `stretch` and `part`. */
export const drawOf = (seed: number, stretch: number, part: number): number => {
  let h = Math.imul((Math.floor(seed) ^ Math.imul(stretch + 1, 0x9e3779b1) ^ Math.imul(part + 7, 0xc2b2ae35)) >>> 0, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** The way of stretch `n`: a walk round the pool in steps shorter than the whole of it, so two in a row differ (but where two blocks of eight meet, now and then). It looks back a few stretches only. */
const wayOf = (seed: number, n: number, part: number, count: number): number => {
  if (count < 2) return 0
  const block = Math.floor(n / 8)
  let at = Math.floor(drawOf(seed, block * 8, part) * count)
  for (let k = block * 8 + 1; k <= n; k++) at = (at + 1 + Math.floor(drawOf(seed, k, part) * (count - 1))) % count
  return at
}
const angleAt = ({ frames }: MedleyWay, slot: number, phase: number): number => {
  if (frames.length === 1) return frames[0]!.angles[slot]!
  const at = phase * (frames.length - 1)
  const k = Math.min(frames.length - 2, Math.floor(at))
  const a = frames[k]!.angles[slot]!
  return a + (frames[k + 1]!.angles[slot]! - a) * (at - k)
}
/** The parts that change together, each on its own clock. */
const PARTS = [['trunk'], ['arms'], ['head']] as const
const HEAD = 2
const SLOTS = new WeakMap<Skeleton, readonly (readonly number[])[]>()
const slotsOf = (skeleton: Skeleton): readonly (readonly number[])[] => {
  let slots = SLOTS.get(skeleton)
  if (!slots) {
    const groups = [...motionGroupSlotsOf(skeleton)]
    SLOTS.set(skeleton, (slots = PARTS.map((names) => groups.flatMap((group, slot) => ((names as readonly string[]).includes(MOTION_GROUPS[group]!) ? [slot] : [])))))
  }
  return slots
}

/**
 * `out` the body of `from` with the angles of its trunk, head and arms `weight` of the way to the pool's, `seconds` into its life; `phase` (0 to 1) is where in their loops the ways are. Only the
 * angles are new: the bones are those of `from` until a pose is built of them (`createUndeadLife` does). No allocation after a skeleton's first call.
 */
export const undeadMedley = (skeleton: Skeleton, from: MixablePose, pool: readonly MedleyWay[], phase: number, seconds: number, seed: number, weight: number, out: MixablePose, heads: readonly MedleyWay[] = pool): void => {
  out.position.set(from.position)
  out.orientation.set(from.orientation)
  out.angles.set(from.angles)
  out.low = from.low
  if (pool.length === 0) return
  slotsOf(skeleton).forEach((slots, part) => {
    const at = seconds / UNDEAD_MEDLEY.every + drawOf(seed, 0, part + 20)
    const n = Math.floor(at)
    const share = smooth(Math.min(1, ((at - n) * UNDEAD_MEDLEY.every) / UNDEAD_MEDLEY.change))
    const ways = part === HEAD ? heads : pool
    const was = ways[wayOf(seed, n, part, ways.length)]!
    const next = ways[wayOf(seed, n + 1, part, ways.length)]!
    for (const slot of slots) {
      const a = angleAt(was, slot, phase)
      const way = a + (angleAt(next, slot, phase) - a) * share
      out.angles[slot] = out.angles[slot]! + (way - out.angles[slot]!) * weight
    }
  })
}
