import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FragmentSystem } from '../src/fragments'
import type { FragmentSystemOptions, MovingSolid } from '../src/fragments'

const STEP = 1 / 60
/** How far (m) the middle of a fragment may be inside a part at the end of an update: a millimetre of the face's own float noise. */
const INTO = 0.001
/** The renderer's own reading of the surface under a point (`SURFACE_INSIDE`, `SURFACE_STEP`, `SURFACE_RAYS`): a point within a millimetre over a top is read as inside it. */
const SURFACE_INSIDE = 0.001
const SURFACE_STEP = 0.15
const SURFACE_RAYS = 4

type Box = { min: [number, number, number]; max: [number, number, number] }
type Mover = { box: Box; velocity: [number, number, number]; stopsAt: number; solid: MovingSolid & { box: number[]; delta: number[] } }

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
const makeWorld = (statics: Box[], movers: Mover[]) => {
  const all = (): Box[] => [...statics, ...movers.map((m) => m.box)]
  const sweep = (from: readonly [number, number, number], d: readonly [number, number, number], distance: number, except: readonly MovingSolid[] = []) => {
    let best: { t: number; normal: number[] } | null = null
    // the faces of the pieces left out are not on the way, as the renderer's sweep looks through them
    for (const box of [...statics, ...movers.filter((m) => !except.includes(m.solid)).map((m) => m.box)]) {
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

const moverOf = (box: Box, velocity: [number, number, number], stopsAt: number): Mover => {
  const solid = {
    box: [0, 0, 0, 0, 0, 0],
    delta: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    sweep: (from: readonly [number, number, number], d: readonly [number, number, number], distance: number) => {
      const hit = rayBox(box, from, d)
      return hit && hit.t <= distance ? { point: [from[0] + d[0] * hit.t, from[1] + d[1] * hit.t, from[2] + d[2] * hit.t], normal: hit.normal } : null
    },
  }
  return { box, velocity, stopsAt, solid }
}

const isInside = (p: THREE.Vector3, box: Box): boolean => [0, 1, 2].every((i) => p.getComponent(i) > box.min[i]! + INTO && p.getComponent(i) < box.max[i]! - INTO)

/** Moves the part one step; the step it made (zero once it has stopped at `stopsAt`, the height of its bottom). */
const advance = (mover: Mover): number[] => {
  const falling = mover.velocity[1] < 0
  const blocked = falling && mover.box.min[1] <= mover.stopsAt
  const step = mover.velocity.map((v, i) => (blocked && i === 1 ? 0 : v * STEP))
  // a part falling onto its stop ends on it, not past it
  if (falling && !blocked && mover.box.min[1] + (step[1] as number) < mover.stopsAt) step[1] = mover.stopsAt - mover.box.min[1]
  for (let i = 0; i < 3; i++) {
    mover.box.min[i] = (mover.box.min[i] as number) + (step[i] as number)
    mover.box.max[i] = (mover.box.max[i] as number) + (step[i] as number)
  }
  return step
}

type RunParams = { statics: Box[]; movers: Mover[]; shard: { size: [number, number, number]; center: number[]; velocity: number[] }; seconds: number }

/** One run: a shard spawned with a velocity among parts that stand or move; where and when its middle is inside a part at the end of an update, or null. */
function run({ statics, movers, shard, seconds }: RunParams): string | null {
  const world = makeWorld(statics, movers)
  const scene = new THREE.Scene()
  let moving: MovingSolid[] = []
  const system = new FragmentSystem(THREE, { scene, gravity: 9.8, groundAt: () => 0, life: 0, surfaceAt: world.surfaceAt, sweep: world.sweep, movers: () => moving } as unknown as FragmentSystemOptions)
  const look = system.materialFor('wood', 0x8a6a40, false)
  const mesh = system.spawn({ id: 'shard', shape: 'slab', center: shard.center, rotation: [0, 0, 0, 1], velocity: shard.velocity, angularVelocity: [0, 0, 0], size: shard.size, material: 'wood', mass: 0.01 } as never, look, 'home', 100) as THREE.Mesh
  const scale = mesh.scale.x
  // one crushed between two parts starts to shrink in the update after it was: in that one it is judged where it was crushed, and forgiven if it is then shrinking
  let doubt: string | null = null
  for (let t = 0; t < seconds; t += STEP) {
    moving = []
    for (const mover of movers) {
      const step = advance(mover)
      if (step.every((v) => v === 0)) continue
      // where a point fixed to the part at the last update is now, and the box it took then and now
      mover.solid.delta[12] = step[0] as number
      mover.solid.delta[13] = step[1] as number
      mover.solid.delta[14] = step[2] as number
      for (let i = 0; i < 3; i++) {
        mover.solid.box[i] = Math.min(mover.box.min[i] as number, (mover.box.min[i] as number) - (step[i] as number))
        mover.solid.box[3 + i] = Math.max(mover.box.max[i] as number, (mover.box.max[i] as number) - (step[i] as number))
      }
      moving.push(mover.solid)
    }
    system.update(STEP)
    // one that is fading is on its way out of sight: it is not what is judged
    if (mesh.scale.x !== scale) return null
    if (doubt) return doubt
    for (const box of [...statics, ...movers.map((m) => m.box)]) {
      if (isInside(mesh.position, box)) doubt = `at ${t.toFixed(2)} s, ${mesh.position.toArray().map((v) => v.toFixed(4))} inside ${JSON.stringify(box)}`
    }
  }
  return doubt
}

/** The longest sides (m) judged: a chip of a millimetre, a sheet of paper, a splinter, a board, a panel of a metre. */
const SIZES = [0.001, 0.005, 0.02, 0.1, 0.3, 1] as const
/** The thickness of a shard of that length: a sheet is a few millimetres thick, a panel two centimetres. */
const thicknessOf = (length: number): number => Math.min(0.02, Math.max(0.0004, length / 5))
const shardOf = (length: number): [number, number, number] => [length, thicknessOf(length), length * 0.7]
const restingOn = (top: number, length: number): number => top + thicknessOf(length) / 2 + 0.0002
const shelf = (): Box => ({ min: [-2, 0.5, -2], max: [2, 0.52, 2] })
const narrowShelf = (): Box => ({ min: [-0.5, 0.5, -0.5], max: [0.5, 0.52, 0.5] })

/**
 * Fragments are judged where they stand at the end of each update, against the parts as the world has them then: static boards and boards that move (a book coming down, a
 * board lifted, a panel pushed across), at the sizes of the debris (a millimetre to a metre) and at the speeds it meets them (resting to 9 m/s). What it covers: a fragment
 * that falls onto a top, lies on one a piece comes down on or lifts or pushes across, over the middle and over the edge. What it leaves to other tests: a shard that begins
 * inside a part (spawned in the top course of a wall) and one that is fading out of sight.
 */
describe('a fragment never ends an update inside a part, whatever moved it', () => {
  describe.each(SIZES)('longest side %d m', (length) => {
    it.each([0, 0.5, 1.5, 4, 9])('falling onto a shelf at %d m/s, over the middle and over the edge', (speed) => {
      for (const x of [0, 0.49, 0.52, 0.45]) {
        const found = run({ statics: [narrowShelf()], movers: [], shard: { size: shardOf(length), center: [x, 0.52 + thicknessOf(length) / 2 + 0.2 - speed * 0.02, 0.1], velocity: [0.2, -speed, 0] }, seconds: 3 })
        expect(found, `x ${x}`).toBeNull()
      }
    })

    it.each([0.3, 1, 4])('lying on a shelf with a piece coming down on it at %d m/s', (speed) => {
      const book: Mover = moverOf({ min: [-0.15, 0.7, -0.15], max: [0.15, 0.9, 0.15] }, [0, -speed, 0], 0.52)
      expect(run({ statics: [shelf()], movers: [book], shard: { size: shardOf(length), center: [0, restingOn(0.52, length), 0], velocity: [0, 0, 0] }, seconds: 3 })).toBeNull()
    })

    it.each([0.5, 3])('lying on a board lifted from under it at %d m/s', (speed) => {
      const board: Mover = moverOf({ min: [-0.3, 0.3, -0.3], max: [0.3, 0.32, 0.3] }, [0, speed, 0], Infinity)
      expect(run({ statics: [], movers: [board], shard: { size: shardOf(length), center: [0, restingOn(0.32, length), 0], velocity: [0, 0, 0] }, seconds: 1 })).toBeNull()
    })

    it.each([0.3, 2])('lying on a shelf with a board pushed across it at %d m/s', (speed) => {
      const wall: Mover = moverOf({ min: [-1, 0.52, -0.2], max: [-0.99, 0.82, 0.2] }, [speed, 0, 0], 0)
      expect(run({ statics: [shelf()], movers: [wall], shard: { size: shardOf(length), center: [0, restingOn(0.52, length), 0], velocity: [0, 0, 0] }, seconds: 3 })).toBeNull()
    })
  })
})
