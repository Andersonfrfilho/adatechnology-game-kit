import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FragmentSystem } from '../src/fragments'
import type { FragmentSystemOptions } from '../src/fragments'

const STEP = 1 / 60
const INTO = 0.001
const SURFACE_INSIDE = 0.001
const SURFACE_STEP = 0.15
const SURFACE_RAYS = 4

type Box = { min: [number, number, number]; max: [number, number, number] }
const rayBox = (box: Box, from: readonly number[], d: readonly number[]): { t: number; normal: number[] } | null => {
  let near = -Infinity, far = Infinity
  let axis = -1, sign = 1
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]!) < 1e-12) {
      if (from[i]! < box.min[i]! || from[i]! > box.max[i]!) return null
      continue
    }
    let a = (box.min[i]! - from[i]!) / d[i]!
    let b = (box.max[i]! - from[i]!) / d[i]!
    let s = -1
    if (a > b) {
      ;[a, b] = [b, a]
      s = 1
    }
    if (a > near) {
      near = a
      axis = i
      sign = s
    }
    far = Math.min(far, b)
    if (near > far) return null
  }
  // a ray that starts inside meets no face of the box on its way out, as the world's own
  if (axis < 0 || near < 0) return null
  const normal = [0, 0, 0]
  normal[axis] = sign
  return { t: near, normal }
}

/** A world of boxes: what the renderer gives the fragments (`surfaceAt`, `sweep`), with the pieces where they are now. */
const makeWorld = (statics: Box[]) => {
  const all = (): Box[] => statics
  const sweep = (from: readonly [number, number, number], d: readonly [number, number, number], distance: number) => {
    let best: { t: number; normal: number[] } | null = null
    for (const box of statics) {
      const hit = rayBox(box, from, d)
      if (hit && hit.t <= distance && (!best || hit.t < best.t)) best = hit
    }
    return best ? { point: [from[0] + d[0] * best.t, from[1] + d[1] * best.t, from[2] + d[2] * best.t], normal: best.normal } : null
  }
  const surfaceAt = (x: number, y: number, z: number): number => {
    let from = y
    for (let k = 0; k < SURFACE_RAYS && from > 0; k++) {
      let top = -Infinity
      for (const box of all()) if (x >= box.min[0] && x <= box.max[0] && z >= box.min[2] && z <= box.max[2] && box.max[1] <= from) top = Math.max(top, box.max[1])
      if (top === -Infinity) return 0
      if (from - top > SURFACE_INSIDE) return Math.max(0, top)
      from -= SURFACE_STEP
    }
    return 0
  }
  return { sweep, surfaceAt }
}


/** The longest sides (m) judged: a chip of a millimetre, a sheet of paper, a splinter, a board, a panel of a metre. */
const SIZES = [0.001, 0.005, 0.02, 0.1, 0.14, 0.3, 0.5, 1] as const
const SECONDS = 20
const thicknessOf = (length: number): number => Math.min(0.02, Math.max(0.0004, length / 5))
const TURNS = [0, 0.7, 1.4, 2.3, 3.9] as const
const TILTS = [0, 0.15, -0.25] as const

type Run = { length: number; turn: number; tilt: number; wallGap: number | null; side: 1 | -1; block: boolean; width: number }

/** One chip let fall on the narrow top of a ridge 0.5 m high (a rail, a board's edge), with a wall `wallGap` from the ridge on one side (null: none); how it ends. */
function settle({ length, turn, tilt, wallGap, side, block, width }: Run): string | null {
  const ridgeWidth = Math.max(0.0003, length * width)
  const statics: Box[] = [{ min: [-1.5, 0, -ridgeWidth / 2], max: [1.5, 0.5, ridgeWidth / 2] }]
  if (wallGap !== null) {
    const near = side * (ridgeWidth / 2 + wallGap)
    statics.push({ min: [-1.5, 0, Math.min(near, near + side * 0.01)], max: [1.5, 1.2, Math.max(near, near + side * 0.01)] })
  }
  const world = makeWorld(statics)
  const scene = new THREE.Scene()
  const system = new FragmentSystem(THREE, { scene, gravity: 9.8, groundAt: () => 0, life: 0, surfaceAt: world.surfaceAt, sweep: world.sweep, movers: () => [] } as unknown as FragmentSystemOptions)
  const look = system.materialFor('wood', 0x8a6a40, false)
  const thickness = block ? length : thicknessOf(length)
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, turn, 0))
  const mesh = system.spawn(
    { id: 'chip', shape: 'slab', center: [0, 0.5 + length * 0.3 + 0.01, 0], rotation: [q.x, q.y, q.z, q.w], velocity: [0, -0.2, 0], angularVelocity: [0, 0, 0], size: [length, thickness, length * (block ? 0.4 : 0.7)], mass: 0.01 } as never,
    look,
    'home',
    100,
  ) as THREE.Mesh
  const scale = mesh.scale.x
  const before = new THREE.Vector3()
  let moved = 0
  for (let t = 0; t < SECONDS; t += STEP) {
    before.copy(mesh.position)
    system.update(STEP)
    // one crushed between two faces shrinks away: it is gone, not at rest
    if (mesh.scale.x !== scale) return null
    if (t > SECONDS - 1) moved = Math.max(moved, before.distanceTo(mesh.position))
    for (const box of statics) {
      if ([0, 1, 2].every((i) => mesh.position.getComponent(i) > box.min[i]! + INTO && mesh.position.getComponent(i) < box.max[i]! - INTO)) return `inside ${JSON.stringify(box)} at ${t.toFixed(2)} s`
    }
  }
  return mesh.matrixAutoUpdate ? `still awake after ${SECONDS} s (moved ${moved.toFixed(4)} m in the last second)` : null
}

/**
 * A chip let fall on a narrow top (a ridge: none of its lowest corners over anything that high) ends asleep, on the ridge or on what it fell to, within `SECONDS`, never with its
 * middle inside a part: it is tipped off to the free side when a wall stands on the side it was sent to, and not left turning on the edge for good. What it covers: lengths from a
 * millimetre to a metre, five turns about the vertical, three tilts, with no wall and with a wall at a quarter, a third and the whole length from the ridge on either side, sheets and blocks, ridges from 3 % to 60 % of the length. What it
 * leaves to other tests: a ridge that moves, a ridge between two walls (`wedge-fits-gap`), a block rocking on the floor in a gap, and chips resting on other chips.
 */
describe('a chip on a narrow top is put to rest or off it, never turning on the edge for good', () => {
  describe.each(SIZES)('longest side %d m', (length) => {
    it.each([null, 0.25, 0.3, 1] as const)('wall at %s of the length from the ridge', (wallFactor) => {
      for (const turn of TURNS) {
        for (const tilt of TILTS) {
          const wallGap = wallFactor === null ? null : wallFactor * length
          for (const side of [1, -1] as const) {
            for (const block of [false, true]) {
              for (const width of [0.03, 0.3, 0.6]) expect(settle({ length, turn, tilt, wallGap, side, block, width }), `turn ${turn} tilt ${tilt} wall at z ${side} ${block ? 'block' : 'sheet'} ridge ${width}`).toBeNull()
            }
          }
        }
      }
    })
  })
})
