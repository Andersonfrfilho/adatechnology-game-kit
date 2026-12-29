import type { skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS } from '../three'
import { FLESH } from './decay'

/** In `gPart`: the skin of the trunk of each side, which a side of the chest takes along when it comes off (bits of broken bones in `MISSING`, which no skin carries). */
export const HELD_SIDE = { L: 32, R: 64 } as const

/**
 * Design values: how far from the base of the neck the tear starts, how near the middle it runs down (share of the chest's breadth), and how high over the joint of the chest it turns and leaves
 * by the flank (metres): over it, because under it is the waist's own skin.
 */
const TEAR = { fromNeck: 0.012, inner: 0.16, turns: 0.068, leaves: 0.036, out: 0.012 } as const

type Point = readonly [number, number]
export type ChestTear = {
  /** Its path across the front of a left side, from the neck down beside the breastbone and out to the flank: `[x, y]` at rest, metres. */
  readonly path: readonly [Point, Point, Point]
  /** How far a point of the trunk at rest is past it (metres; negative: it stays on the body), whichever side it is on. */
  past(x: number, y: number): number
}

const sideOf = ([ax, ay]: Point, [bx, by]: Point) => {
  const dx = bx - ax, dy = by - ay
  const length = Math.hypot(dx, dy)
  return (x: number, y: number): number => ((x - ax) * -dy + (y - ay) * dx) / length
}

/** Where a side of the chest tears off a body: one line for the skin, the flesh under it and the shots. */
export const chestTearOf = ({ index, reference, measures: { sections: { torso } } }: pure.Skeleton): ChestTear => {
  const joint = reference[index.get('thoracic')! * 3 + 1]!
  const corner: Point = [torso.chest.breadth * TEAR.inner, joint + TEAR.turns]
  const path: ChestTear['path'] = [[torso.neckBase.breadth / 2 + TEAR.fromNeck, torso.neckBase.height], corner, [torso.chest.breadth / 2 + TEAR.out, joint + TEAR.leaves]]
  const [inner, under] = [sideOf(path[0], path[1]), sideOf(path[1], path[2])]
  return { path, past: (x, y) => Math.min(inner(Math.abs(x), y), under(Math.abs(x), y)) }
}

/** The skin of a body along its tear: from `from` to `to` of the way of the path (0 to 1), how far back and forward it is at even steps between them (metres, at rest), and a vertex there, whose bones move it. */
export type ChestRim = { readonly from: number; readonly to: number; readonly back: readonly number[]; readonly front: readonly number[]; readonly backVertex: readonly number[]; readonly frontVertex: readonly number[] }
const RIM_STEPS = 24

/** How far along the path of a tear a point nearest to it is, 0 to 1. */
const alongOf = ({ path }: ChestTear) => {
  const lengths = [0, 1].map((n) => Math.hypot(path[n + 1]![0] - path[n]![0], path[n + 1]![1] - path[n]![1]))
  const total = lengths[0]! + lengths[1]!
  return (x: number, y: number): number => {
    const [first, second] = [0, 1].map((n) => {
      const [[ax, ay], [bx, by]] = [path[n]!, path[n + 1]!]
      const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / lengths[n]! ** 2))
      return { off: Math.hypot(ax + (bx - ax) * t - x, ay + (by - ay) * t - y), at: (n === 0 ? t * lengths[0]! : lengths[0]! + t * lengths[1]!) / total }
    }) as [{ off: number; at: number }, { off: number; at: number }]
    return first.off <= second.off ? first.at : second.at
  }
}

/** Where the skin of a baked body crosses the tear of one of its sides, so the flesh under it meets it in every build. What is worn over the clothes is not the body. Null: nothing of it crosses. */
export const chestRimOf = (tear: ChestTear, side: 'L' | 'R', geometry: THREE_NS.BufferGeometry, index: ArrayLike<number>): ChestRim | null => {
  const read = (name: string): ArrayLike<number> => geometry.getAttribute(name).array
  const cut = read('gCut'), part = read('gPart'), flesh = read('gFlesh'), position = read('position')
  const along = alongOf(tear)
  const crossings: { at: number; z: number; vertex: number }[] = []
  for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = index[i + k]!, b = index[i + ((k + 1) % 3)]!
    if (part[a] !== HELD_SIDE[side] || part[b] !== HELD_SIDE[side] || flesh[a] === FLESH.WORN || flesh[b] === FLESH.WORN) continue
    const [u, v] = [cut[a * 3]!, cut[b * 3]!]
    if (u > 0 === v > 0) continue
    const t = u / (u - v)
    const at = (o: number): number => position[a * 3 + o]! + (position[b * 3 + o]! - position[a * 3 + o]!) * t
    crossings.push({ at: along(Math.abs(at(0)), at(1)), z: at(2), vertex: a })
  }
  if (crossings.length < 8) return null
  let from = 1, to = 0
  for (const { at } of crossings) [from, to] = [Math.min(from, at), Math.max(to, at)]
  const stepOf = (at: number): number => Math.round(((at - from) / (to - from)) * (RIM_STEPS - 1))
  const [back, front] = [new Array<number>(RIM_STEPS).fill(NaN), new Array<number>(RIM_STEPS).fill(NaN)]
  const [backVertex, frontVertex] = [new Array<number>(RIM_STEPS).fill(NaN), new Array<number>(RIM_STEPS).fill(NaN)]
  for (const { at, z, vertex } of crossings) {
    // which face of the body it is on: against the middle of what is near it
    let [low, high] = [z, z]
    for (const other of crossings) if (Math.abs(other.at - at) < 0.08) [low, high] = [Math.min(low, other.z), Math.max(high, other.z)]
    const n = stepOf(at)
    const isBack = z < (low + high) / 2
    const [depths, vertices] = isBack ? [back, backVertex] : [front, frontVertex]
    // the outermost of what crosses there: the skin, not what is under it
    if (!Number.isNaN(depths[n]) && (isBack ? z >= depths[n]! : z <= depths[n]!)) continue
    depths[n] = z
    vertices[n] = vertex
  }
  const whole = (values: number[]): number[] => {
    const known = values.flatMap((value, n) => (Number.isNaN(value) ? [] : [n]))
    return values.map((value, n) => {
      if (!Number.isNaN(value)) return value
      const before = known.filter((k) => k < n).pop() ?? known[0]!, after = known.find((k) => k > n) ?? known[known.length - 1]!
      return before === after ? values[before]! : values[before]! + ((values[after]! - values[before]!) * (n - before)) / (after - before)
    })
  }
  const nearest = (values: readonly number[]): number[] => {
    const known = values.flatMap((value, n) => (Number.isNaN(value) ? [] : [n]))
    return values.map((_, n) => values[known.reduce((best, k) => (Math.abs(k - n) < Math.abs(best - n) ? k : best))]!)
  }
  return { from, to, back: whole(back), front: whole(front), backVertex: nearest(backVertex), frontVertex: nearest(frontVertex) }
}
