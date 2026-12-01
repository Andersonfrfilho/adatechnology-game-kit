import { thinAxisOf } from '@adatechnology/game-destruction'

/** An axis of the house's space: 0 is u (x), 1 is up (y), 2 is v (z). */
export type Axis = 0 | 1 | 2

/**
 * The plane a part of units spreads in, as the breach view draws it: `along` and `up` are the two axes of its mask (a wall: along it and up; a slab lying flat: along u
 * and along v), `across` its thickness.
 */
export interface PlaneAxes {
  readonly along: Axis
  readonly up: Axis
  readonly across: Axis
}

/** The box of a part in the house's space, as the structure gives it: its plan rectangle `[u0, v0, u1, v1]` and its height `y0`–`y1`. */
export interface PlanBox {
  readonly aabb: readonly number[]
  readonly y0: number
  readonly y1: number
}

const WALL_ALONG_U: PlaneAxes = { along: 0, up: 1, across: 2 }
const WALL_ALONG_V: PlaneAxes = { along: 2, up: 1, across: 0 }
const LYING: PlaneAxes = { along: 0, up: 2, across: 1 }

/** Where the part reaches along `axis`: `[from, to]` in the house's space. */
export function extentOf(part: PlanBox, axis: Axis): [number, number] {
  if (axis === 1) return [part.y0, part.y1]
  return axis === 0 ? [part.aabb[0]!, part.aabb[2]!] : [part.aabb[1]!, part.aabb[3]!]
}

/** The plane of a part, by the same rule the world lays its units by (`thinAxisOf`): thinnest up, it lies flat (a slab); else it stands along the longer side of its plan. */
export function planeAxesOf(part: PlanBox): PlaneAxes {
  const [u0, v0, u1, v1] = part.aabb as [number, number, number, number]
  if (thinAxisOf([u1 - u0, part.y1 - part.y0, v1 - v0]) === 1) return LYING
  return u1 - u0 >= v1 - v0 ? WALL_ALONG_U : WALL_ALONG_V
}

/** A point of the house's space from its coordinates along the three axes of `axes`. */
export function pointOf(axes: PlaneAxes, along: number, up: number, across: number): [number, number, number] {
  const out: [number, number, number] = [0, 0, 0]
  out[axes.along] = along
  out[axes.up] = up
  out[axes.across] = across
  return out
}
