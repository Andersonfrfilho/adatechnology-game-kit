import { createHash } from 'node:crypto'

import { describe, expect, it } from 'vitest'

import { createHouseholdAssemblies, type HouseholdApi } from '../src'
import { BRICK_SIZE } from '../src/destruction'

const assemblies = createHouseholdAssemblies()
const MASONRY = ['fireplace', 'bbq', 'gourmet_counter', 'gourmet_counter_small'] as const

/** What the physics of each type hashes to (its `DestructibleSpec`): the mortar is drawn only, so these are the ones from before it was. */
const PHYSICS = { fireplace: 'ac8d7f48a40d5d63', bbq: '1cd9008feb7b233e', gourmet_counter: 'ec27c8864b748452', gourmet_counter_small: '6d7fb3a945de013e' } as const

type Box = readonly [number, number, number, number, number, number]

/** The joint between two bricks, metres (`JOINT` of the builder). */
const JOINT = 0.006
const EPSILON = 1e-6
/** How far off the middle of a joint the lines are cast, metres: on no face of a brick or of the mortar laid square with it. */
const OFF_MIDDLE = 0.0004
const FAR = 10
/** Lines cast out of each joint's plane, degrees: a camera above or below the joint looks through it at a slant. */
const TILTS = [15, 30]
/**
 * Shortest stretch of masonry a line must cross to be seen through it, metres: less is a line clipping the corner of a brick through the mouth of a raked joint
 * (the mortar stands 2 mm back of the faces), in and out by the same edge.
 */
const CROSSING = 0.02

/** A host that keeps the axis-aligned boxes drawn in the static pieces and the pieces it was told to draw hidden. */
function drawnBoxes(type: string): Box[] {
  const byPart = new Map<string, Box[]>()
  const hidden = new Set<string>()
  let open: string | undefined
  const api: HouseholdApi = {
    part: (id, _pivot, _ry, draw) => {
      open = id
      draw()
      open = undefined
    },
    box: (_M, _material, x, y, z, w, h, d, _color, ry, rx, rz) => {
      if (open === undefined || ry || rx || rz) return
      const list = byPart.get(open) ?? []
      list.push([x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2])
      byPart.set(open, list)
    },
    cylinder: () => {},
    plane: () => {},
    leaf: () => {},
    light: () => {},
    lathe: () => {},
    hidden: (part) => void hidden.add(part),
  }
  assemblies.draw('pt-BR', type, api)
  return [...byPart].flatMap(([part, boxes]) => (hidden.has(part) ? [] : boxes))
}

/** The bricks of the type (laid square, a brick's size or a closer cut shorter from one, as the assembly tells them), hidden ones included: their places make the masonry. */
function bricksOf(type: string): Box[] {
  const assembly = assemblies.assemble('pt-BR', type)
  const limit = [...BRICK_SIZE].sort((a, b) => a - b)
  return assembly.pieces.flatMap((piece) => {
    if (piece.indices.length !== 1) return []
    const prim = assembly.statics[piece.indices[0]]
    if (prim.fn !== 'box' || (prim.args.slice(9) as number[]).some((turn) => turn)) return []
    const side = [0, 1, 2].map((k) => prim.aabb[k + 3] - prim.aabb[k]).sort((a, b) => a - b)
    return side.every((value, k) => value <= limit[k] * 1.15 && value >= 0.01) && side[1] >= limit[0] / 1.15 ? [prim.aabb as unknown as Box] : []
  })
}

const overlap = (a: Box, b: Box, axis: number): number => Math.min(a[axis + 3], b[axis + 3]) - Math.max(a[axis], b[axis])

/** The joints between two bricks: the box between their faces where they meet, and the axis across it. */
function jointsOf(bricks: readonly Box[]): Array<{ joint: Box; axis: number }> {
  const joints: Array<{ joint: Box; axis: number }> = []
  for (const brick of bricks) {
    for (const other of bricks) {
      for (let axis = 0; axis < 3; axis++) {
        if (Math.abs(other[axis] - brick[axis + 3] - JOINT) > EPSILON) continue
        const [p, q] = [(axis + 1) % 3, (axis + 2) % 3]
        if (overlap(brick, other, p) <= EPSILON || overlap(brick, other, q) <= EPSILON) continue
        const joint = [0, 0, 0, 0, 0, 0]
        joint[axis] = brick[axis + 3]
        joint[axis + 3] = other[axis]
        for (const k of [p, q]) {
          joint[k] = Math.max(brick[k], other[k])
          joint[k + 3] = Math.min(brick[k + 3], other[k + 3])
        }
        joints.push({ joint: joint as unknown as Box, axis })
      }
    }
  }
  return joints
}

/** Where the line `origin + t * direction` is inside `box`: [enter, leave], or null. */
function span(box: Box, origin: readonly number[], direction: readonly number[]): [number, number] | null {
  let enter = -Infinity
  let leave = Infinity
  for (let k = 0; k < 3; k++) {
    if (Math.abs(direction[k]) < 1e-12) {
      if (origin[k] < box[k] || origin[k] > box[k + 3]) return null
      continue
    }
    const a = (box[k] - origin[k]) / direction[k]
    const b = (box[k + 3] - origin[k]) / direction[k]
    enter = Math.max(enter, Math.min(a, b))
    leave = Math.min(leave, Math.max(a, b))
  }
  return enter <= leave ? [enter, leave] : null
}

/** Where the line, coming from far, leaves the first stretch of masonry it goes into (the bricks and the joints between them, end to end). */
function firstStretch(places: readonly Box[], origin: readonly number[], direction: readonly number[]): [number, number] {
  const spans = places
    .map((place) => span(place, origin, direction))
    .filter((found): found is [number, number] => found !== null)
    .sort((a, b) => a[0] - b[0])
  let end = spans[0][1]
  for (const [enter, leave] of spans.slice(1)) {
    if (enter > end + JOINT + EPSILON) break // where three or four bricks meet, the joints cross: no pair of them has that bit
    end = Math.max(end, leave)
  }
  return [spans[0][0], end]
}

/** Lines through the middle of a joint across `axis`: along the joint both ways and on its diagonals, and tilted out of it. */
function directionsOf(axis: number): number[][] {
  const u = [0, 0, 0]
  const v = [0, 0, 0]
  u[(axis + 1) % 3] = 1
  v[(axis + 2) % 3] = 1
  const n = [0, 0, 0]
  n[axis] = 1
  const mix = (a: number[], b: number[], degrees: number): number[] => a.map((value, k) => value * Math.cos((degrees * Math.PI) / 180) + b[k] * Math.sin((degrees * Math.PI) / 180))
  return [u, v, mix(u, v, 45), mix(u, v, -45), ...TILTS.flatMap((tilt) => [mix(u, n, tilt), mix(u, n, -tilt), mix(v, n, tilt), mix(v, n, -tilt)])]
}

/** The lines through the joints of the masonry that reach daylight: from either end, the first stretch of masonry is crossed with nothing drawn in the way. */
function seeThrough(type: string): string[] {
  const drawn = drawnBoxes(type)
  const bricks = bricksOf(type)
  const joints = jointsOf(bricks)
  const masonry = [...bricks, ...joints.map((j) => j.joint)]
  const found: string[] = []
  for (const { joint, axis } of joints) {
    // through the middle of the joint, a hair off it so the line lies on no face, of a brick or of the mortar meeting in the middle
    const origin = [0, 1, 2].map((k) => (joint[k] + joint[k + 3]) / 2 + OFF_MIDDLE)
    for (const along of directionsOf(axis)) {
      for (const direction of [along, along.map((value) => -value)]) {
        const from = origin.map((value, k) => value - FAR * direction[k])
        const [enter, end] = firstStretch(masonry, from, direction)
        const hit = Math.min(...drawn.map((box) => span(box, from, direction)?.[0] ?? Infinity))
        const at = (t: number): string => from.map((value, k) => (value + t * direction[k]).toFixed(3)).join(',')
        if (hit > end + EPSILON && end - enter > CROSSING) found.push(`through ${origin.map((value) => value.toFixed(3)).join(',')} from ${at(enter)} to ${at(end)}`)
      }
    }
  }
  return found
}

describe('the joints of the masonry are full of mortar', () => {
  it.each(MASONRY)('%s: no line through a joint crosses the masonry with nothing drawn in the way', (type) => {
    const lines = seeThrough(type)
    expect(lines.length, lines.slice(0, 5).join('\n')).toBe(0)
  }, 120_000)

  it.each(MASONRY)('%s: the mortar is drawn only: the physics is the same, byte for byte', (type) => {
    const { destructible } = assemblies.assemble('pt-BR', type)
    expect(createHash('sha256').update(JSON.stringify(destructible)).digest('hex').slice(0, 16)).toBe(PHYSICS[type])
  })
})
