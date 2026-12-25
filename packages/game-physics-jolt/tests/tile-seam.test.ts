import { describe, expect, it } from 'vitest'

import type { Material } from '@adatechnology/game-physics'

import { createJoltEngine } from '../src/index'

const STEEL: Material = { id: 'steel', density: 7850, frictionStatic: 0.5, frictionDynamic: 0.4, restitution: 0.1, rolling: 0.002 } as Material
const CAN_RADIUS = 0.033
const FLOOR_TILES: readonly (readonly [number, number])[] = [[-1, 1], [1, 1]]
const ONE_SLAB: readonly (readonly [number, number])[] = [[0, 2]]

/**
 * The speed (m/s) a body launched at 2 m/s from `start` has left past x = 0.6 (or when 300 steps are up), how high it rose over its resting height on the way and
 * where it was then, over slabs given as [centre x, half x].
 */
const speedAfterRolling = async (slabs: readonly (readonly [number, number])[], body: 'can' | 'box', start = -1.4): Promise<{ speed: number; peakLift: number; at: number }> => {
  const engine = await createJoltEngine()
  const world = engine.createWorld({ fixedStep: 1 / 120, velocityIterations: 32, positionIterations: 2, penetrationSlop: 0.002, maxPushOut: 0.002, sleepSpeed: 0.08 })
  for (const [centre, half] of slabs) world.createBody({ shape: { kind: 'box', half: [half, 0.5, 1], convexRadius: 0 }, motion: 'static', position: [centre, -0.5, 0], material: STEEL, user: 0 })
  const shape = body === 'can'
    ? { kind: 'compound' as const, children: [{ shape: { kind: 'cylinder' as const, halfHeight: 0.06, radius: CAN_RADIUS }, position: [0, 0, 0] as const, rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2] as const }] }
    : { kind: 'box' as const, half: [0.1, 0.05, 0.1] as const }
  const rest = body === 'can' ? CAN_RADIUS : 0.05
  const id = world.createBody({
    shape, motion: 'dynamic', mass: 0.41, position: [start, rest + 0.001, 0], linearVelocity: [2, 0, 0], angularVelocity: body === 'can' ? [0, 0, -2 / CAN_RADIUS] : [0, 0, 0],
    material: STEEL, user: 1, allowSleep: false,
  } as never)
  const pose = new Float64Array(7)
  const velocity = new Float64Array(6)
  let peakLift = 0
  for (let i = 0; i < 300; i++) {
    world.step(1 / 120)
    world.readPose(id, pose, 0)
    peakLift = Math.max(peakLift, (pose[1] as number) - rest)
    if ((pose[0] as number) > 0.6) break
  }
  world.readVelocity(id, velocity, 0)
  world.dispose()
  return { speed: velocity[0] as number, peakLift, at: pose[0] as number }
}

describe('seam between two static ground slabs', () => {
  it('a can rolling at 2 m/s over the seam keeps 90% of the speed it keeps on one slab', async () => {
    const seam = await speedAfterRolling(FLOOR_TILES, 'can')
    const single = await speedAfterRolling(ONE_SLAB, 'can')
    expect(seam.speed).toBeGreaterThanOrEqual(0.9 * single.speed)
  })

  it('a can rolling over the seam is not lifted off it: no more lift than on one slab, to the penetration slop', async () => {
    // the can reaches the next slab's edge with its curved side first: the contact against that edge leans (its vertical share 0.92 at 2 m/s) and was taken for
    // one on the top face, so the can hopped over the seam as over a step
    const seam = await speedAfterRolling(FLOOR_TILES, 'can')
    const single = await speedAfterRolling(ONE_SLAB, 'can')
    expect(seam.peakLift).toBeLessThanOrEqual(single.peakLift + 0.002)
  })

  it('a box sliding over the seam crosses it without jumping', async () => {
    // at 2 m/s it slides v^2 / (2 mu g) = 0.51 m: let go 0.3 m short of the seam it crosses it (from 1.4 m it stopped 0.9 m short and the test compared two zero speeds)
    const seam = await speedAfterRolling(FLOOR_TILES, 'box', -0.3)
    const single = await speedAfterRolling(ONE_SLAB, 'box', -0.3)
    expect(single.at).toBeGreaterThan(0.1)
    expect(seam.peakLift).toBeLessThan(0.005)
    expect(seam.at).toBeGreaterThanOrEqual(-0.3 + 0.9 * (single.at + 0.3))
  })

  // [yaw, x, tip (rad), height let fall from (m), half extents]: a box that sank 3.3 cm into the seam and planks left tipped by 1.3 to 1.9 degrees, when a flat contact on the
  // seam was taken as one point
  it.each([
    [0.8, 0.004, 0.02, 0.02, [0.1, 0.05, 0.1]],
    [1.1, 0, 0.02, 0.1, [0.4, 0.02, 0.05]],
    [1.5, 0, 0.2, 0.02, [0.4, 0.02, 0.05]],
  ] as const)('a box let fall across the seam (yaw %d, x %d) lies flat on it, as on one slab', async (yaw, x, tip, drop, half) => {
    const engine = await createJoltEngine()
    const world = engine.createWorld({ fixedStep: 1 / 120, velocityIterations: 32, positionIterations: 2, penetrationSlop: 0.002, maxPushOut: 0.002, sleepSpeed: 0.08 })
    for (const [centre, reach] of FLOOR_TILES) world.createBody({ shape: { kind: 'box', half: [reach, 0.5, 1], convexRadius: 0 }, motion: 'static', position: [centre, -0.5, 0], user: 0 })
    const [st, ct, sy, cy] = [Math.sin(tip / 2), Math.cos(tip / 2), Math.sin(yaw / 2), Math.cos(yaw / 2)]
    const id = world.createBody({ shape: { kind: 'box', half }, motion: 'dynamic', mass: 2, position: [x, half[1] + drop, 0], rotation: [st * cy, ct * sy, -st * sy, ct * cy], user: 1 })
    for (let i = 0; i < 360; i++) world.step(1 / 120)
    const pose = new Float64Array(7)
    world.readPose(id, pose, 0)
    world.dispose()
    expect(Math.abs((pose[1] as number) - half[1])).toBeLessThan(0.002)
    expect(2 * Math.hypot(pose[3] as number, pose[5] as number)).toBeLessThan(0.015)
  })
})
