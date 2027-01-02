import { afterEach, describe, expect, it } from 'vitest'

import { KIT_WORLD } from '@adatechnology/game-physics'
import type { PhysicsWorld, Quat, Vec3 } from '@adatechnology/game-physics'
import { createJoltEngine } from '../src/index'

const STEP = 1 / 60
/** Seconds it is let fall and settle, then how long it is watched (every step, not one look at the end: a rocking piece passes through rest twice a swing). */
const SETTLE = 4
const WATCH = 8
/** Faster than this (m/s plus rad/s) at any step while watched is not at rest; farther than this (m) from where the watch began is walking. */
const AWAKE = 0.05
const WALKED = 0.005

/** The turn that points a cube's corner (1, 1, 1) straight down. */
const cornerDown = (): Quat => {
  const s = 1 / Math.sqrt(3)
  // the axis (1, 1, 1) x (0, -1, 0) and the cosine -1/sqrt 3 of the angle between them
  const axis: Vec3 = [s, 0, -s]
  const w = 1 - s
  const n = Math.hypot(axis[0], axis[1], axis[2], w)
  return [axis[0] / n, axis[1] / n, axis[2] / n, w / n]
}

const worlds: PhysicsWorld[] = []
afterEach(() => {
  for (const w of worlds.splice(0)) w.dispose()
})

/**
 * A piece held up by its parts at a tilt (a broken branch on two twigs and a corner of its foliage) on a level slab: a cube hung corner down, and two small balls
 * as its other feet, its centre of mass between the three. Its fastest step while watched and how far it went.
 */
const tripod = async (lift: number): Promise<{ fastest: number; walked: number }> => {
  const world = (await createJoltEngine()).createWorld(KIT_WORLD)
  worlds.push(world)
  world.createBody({ shape: { kind: 'box', half: [2, 0.5, 2], convexRadius: 0 }, motion: 'static', position: [0, -0.5, 0], layer: 'static', user: 0 })
  const half = 0.4
  const reach = half * Math.sqrt(3)
  const body = world.createBody({
    shape: {
      kind: 'compound',
      children: [
        // the box's rounding is the engine's own (no `convexRadius`)
        { shape: { kind: 'box', half: [half, half, half] }, position: [0, 0, 0.45], rotation: cornerDown() },
        { shape: { kind: 'sphere', radius: 0.05 }, position: [0.5, -reach + 0.05 + lift, -0.4] },
        { shape: { kind: 'sphere', radius: 0.05 }, position: [-0.5, -reach + 0.05 + lift, -0.4] },
      ],
    },
    motion: 'dynamic',
    position: [0, reach + 0.01, 0],
    mass: 8,
    centreAtOrigin: true,
    keepPartContacts: true,
    material: { frictionStatic: 0.4, frictionDynamic: 0.3, restitution: 0.5 },
    layer: 'debris',
    user: 1,
  })
  const v = new Float64Array(6)
  const pose = new Float64Array(7)
  const start: number[] = []
  let fastest = 0
  for (let t = 0; t < SETTLE + WATCH; t += STEP) {
    world.step(STEP)
    // kept awake as a host keeps a piece that may still be rocking: the engine's sleep would hide the motion this measures
    world.keepAwake(body)
    if (t < SETTLE) continue
    world.readVelocity(body, v, 0)
    fastest = Math.max(fastest, Math.hypot(v[0]!, v[1]!, v[2]!) + Math.hypot(v[3]!, v[4]!, v[5]!))
    if (start.length === 0) {
      world.readPose(body, pose, 0)
      start.push(pose[0]!, pose[1]!, pose[2]!)
    }
  }
  world.readPose(body, pose, 0)
  return { fastest, walked: Math.hypot(pose[0]! - start[0]!, pose[1]! - start[1]!, pose[2]! - start[2]!) }
}

describe("a piece resting on a corner of one of its boxes (the contact's points from the box's sharp face, the contact found on its rounded one)", () => {
  // with edges rounded by 5 cm the corner met the slab 3.7 cm under the rounded surface: pushed out at every touch, the piece rocked at 0.3 m/s and walked 20 cm in 8 s
  for (const lift of [0, 0.05, 0.1]) {
    it(`comes to rest and stays there, held at a tilt of ${lift} m`, async () => {
      const { fastest, walked } = await tripod(lift)
      expect(fastest).toBeLessThan(AWAKE)
      expect(walked).toBeLessThan(WALKED)
    })
  }
})
