import type { Closure, HandSolid } from './grip-shapes'
import type { Skeleton } from './skeleton'

/**
 * The digits already laid on a tool, by what they were asked: the search is pure and takes milliseconds a digit, a gun in two hands asks for a hundred of them, and a body that changes guns
 * asks for the same ones again. A page may bring those of its guns solved at its build (`writeGrips` there, `readGrips` here).
 */
const known = new Map<string, Closure>()
/** The most that is kept, some 60 guns; past it the one asked for longest ago goes. */
const MOST_KEPT = 6000

/**
 * Numbers that differ by less than a thousandth of a millimetre are the same question: two engines (the build's and the page's) already differ in the last bit of a sine. The offset keeps
 * round measures off the edge between two steps.
 */
const STEPS = 1e6, OFF_EDGE = 0.31
let high = 0, low = 0
const mix = (value: number): void => {
  const word = Math.floor(value * STEPS + OFF_EDGE)
  high = Math.imul(high ^ word, 2654435761)
  high ^= high >>> 15
  low = Math.imul(low ^ word, 1597334677)
  low ^= low >>> 13
}
const mixAll = (values: ArrayLike<number>): void => {
  mix(values.length)
  for (let i = 0; i < values.length; i++) mix(values[i]!)
}

/** What of a body its digits depend on, in two numbers: bodies alike share their grips. */
const bodies = new WeakMap<Skeleton, readonly [number, number]>()
const mixBody = (skeleton: Skeleton): void => {
  let body = bodies.get(skeleton)
  if (!body) {
    const before = [high, low] as const
    high = low = 1
    const { hand } = skeleton.measures.sections
    for (const values of [skeleton.reference, skeleton.endOffset, skeleton.axis, skeleton.min, skeleton.max, skeleton.slot, [hand.thumbBreadth, hand.fingerBreadth, hand.thickness]]) mixAll(values)
    body = [high, low]
    bodies.set(skeleton, body)
    ;[high, low] = before
  }
  mix(body[0])
  mix(body[1])
}

/** The answer to a question asked before, or `solve`'s, kept. The answers are shared: nobody writes in them. `skeleton`: null when no body matters to it. */
export const remembered = (skeleton: Skeleton | null, asked: string, numbers: readonly (readonly number[] | undefined)[], solids: readonly HandSolid[], solve: () => Closure): Closure => {
  high = low = 7
  if (skeleton) mixBody(skeleton)
  for (const values of numbers) mixAll(values ?? [])
  for (const solid of solids) {
    if ('half' in solid) for (const values of [solid.center, solid.half, ...solid.axes]) mixAll(values)
    else {
      mixAll(solid.a)
      mixAll(solid.b)
      mix(solid.radius)
    }
  }
  const key = `${asked}${(high >>> 0).toString(36)}.${(low >>> 0).toString(36)}`
  let closure = known.get(key)
  if (closure) known.delete(key)
  else closure = solve()
  known.set(key, closure)
  if (known.size > MOST_KEPT) known.delete(known.keys().next().value!)
  return closure
}

type Written = readonly [key: string, slots: readonly number[], angles: readonly number[], blocked: readonly string[], gaps: Readonly<Record<string, number>>]

/** Every grip solved so far, as text for `readGrips` of a page whose bodies and tools are the same. */
export const writeGrips = (): string => JSON.stringify([...known].map(([key, { slots, angles, blocked, gaps }]): Written => [key, [...slots], [...angles], blocked, gaps]))

/** Takes the grips `writeGrips` wrote: what is asked and not among them is solved as ever. */
export const readGrips = (text: string): void => {
  for (const [key, slots, angles, blocked, gaps] of JSON.parse(text) as Written[]) known.set(key, { slots: Int32Array.from(slots), angles: Float64Array.from(angles), blocked, gaps })
}
