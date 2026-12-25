import { afterEach, describe, expect, it, vi } from 'vitest'

import { KIT_WORLD } from '@adatechnology/game-physics'
import type { ShapeDesc } from '@adatechnology/game-physics'
import { createJoltEngine } from '../src/index'
import type { JoltWorld } from '../src/index'
import { crashSteps } from '../src/sweep'

const STEP = 1 / 120
const HALF: [number, number, number] = [0.9, 0.7, 2.25]
const WALL_FACE = 0.2
const worlds: JoltWorld[] = []
afterEach(() => {
  for (const w of worlds.splice(0)) w.dispose()
})

/** The hull as one box, or as a body of a cabin over a chassis: both 1.8 x 1.4 x 4.5 m. */
const HULLS: Record<string, ShapeDesc> = {
  box: { kind: 'box', half: HALF },
  'two boxes': { kind: 'compound', children: [{ shape: { kind: 'box', half: [0.9, 0.35, 2.25] }, position: [0, -0.35, 0] }, { shape: { kind: 'box', half: [0.8, 0.35, 1] }, position: [0, 0.35, 0] }] },
}

const road = async (shape: ShapeDesc, z: number, speed: number, wall = true) => {
  const world = (await createJoltEngine()).createWorld({ ...KIT_WORLD, fixedStep: STEP }) as JoltWorld
  worlds.push(world)
  for (let tile = -4; tile < 12; tile++) world.createBody({ shape: { kind: 'box', half: [2, 0.5, 1], convexRadius: 0 }, motion: 'static', position: [0, -0.5, tile * 2 + 1], user: 0 })
  if (wall) world.createBody({ shape: { kind: 'box', half: [6, 1.5, WALL_FACE] }, motion: 'static', position: [0, 1.5, 0], user: 0 })
  const id = world.createBody({ shape, motion: 'dynamic', mass: 1200, layer: 'vehicle', position: [0, HALF[1], z], user: 1, linearVelocity: [0, 0, -speed] })
  return { world, id }
}

describe('a hull that hits something fixed', () => {
  // the step the hull reaches the wall in began anywhere from the wall's face to a whole step's way before it: 25 cm at 30 m/s, and it was found as deep as that
  for (const [name, shape] of Object.entries(HULLS)) {
    it(`${name}: is never found more than 5 cm in it, wherever its last step began`, async () => {
      const pose = new Float64Array(7)
      for (const speed of [15, 30]) {
        for (let k = 0; k < 6; k++) {
          const { world, id } = await road(shape, 6 + (k * speed * STEP) / 6, speed)
          let nearest = Infinity
          for (let i = 0; i < 90; i++) {
            world.stepFixed(STEP)
            world.readPose(id, pose, 0)
            nearest = Math.min(nearest, pose[2]! - HALF[2])
          }
          expect(nearest, `${speed} m/s, ${k}`).toBeGreaterThan(WALL_FACE - 0.05)
          expect(nearest, `${speed} m/s, ${k}`).toBeLessThan(WALL_FACE + 0.3)
          worlds.pop()?.dispose()
        }
      }
    })
  }

  it('the step is cut only in the step it hits: not on the open road over the joints of the tiles, nor slow against the wall', async () => {
    const { world, id } = await road(HULLS.box!, 16, 20, false)
    for (let i = 0; i < 60; i++) {
      expect(crashSteps(world, new Set([id]), STEP, world.shortestTurnStep)).toBe(1)
      world.stepFixed(STEP)
    }
    const slow = await road(HULLS.box!, WALL_FACE + HALF[2] + 0.01, 5)
    expect(crashSteps(slow.world, new Set([slow.id]), STEP, slow.world.shortestTurnStep)).toBe(1)
    const fast = await road(HULLS.box!, WALL_FACE + HALF[2] + 0.1, 20)
    expect(crashSteps(fast.world, new Set([fast.id]), STEP, fast.world.shortestTurnStep)).toBe(4)
  })

  it('a car that goes through the drawn pieces of a parked one (`vehiclePiece`) cuts no step', async () => {
    const { world, id } = await road(HULLS.box!, WALL_FACE + HALF[2] + 0.1, 25, false)
    world.createBody({ shape: { kind: 'box', half: [6, 1.5, WALL_FACE] }, motion: 'static', layer: 'vehiclePiece', position: [0, 1.5, 0], user: 0 })
    const hulls = new Set([id])
    const pose = new Float64Array(7)
    for (let i = 0; i < 60; i++) {
      expect(crashSteps(world, hulls, STEP, world.shortestTurnStep), `step ${i}`).toBe(1)
      world.stepFixed(STEP)
    }
    world.readPose(id, pose, 0)
    // it went through: the pieces were in its way
    expect(pose[2]!).toBeLessThan(-WALL_FACE - HALF[2])
  })

  it('parked cars asleep are not looked at', async () => {
    const world = (await createJoltEngine()).createWorld({ ...KIT_WORLD, fixedStep: STEP }) as JoltWorld
    worlds.push(world)
    world.createBody({ shape: { kind: 'box', half: [40, 0.5, 40] }, motion: 'static', position: [0, -0.5, 0], user: 0 })
    const hulls = new Set<number>()
    for (let i = 0; i < 60; i++) {
      hulls.add(world.createBody({ shape: HULLS.box!, motion: 'dynamic', mass: 1200, layer: 'vehicle', position: [(i % 10) * 4 - 18, HALF[1], Math.floor(i / 10) * 6 - 15], user: i + 1 }))
    }
    const awake: number[] = []
    for (let i = 0; i < 600; i++) world.stepFixed(STEP)
    expect(world.readActiveBodies(awake as Parameters<JoltWorld['readActiveBodies']>[0])).toBe(0)
    const read = vi.spyOn(world.bodies, 'get')
    expect(crashSteps(world, hulls, STEP, world.shortestTurnStep)).toBe(1)
    expect(read).not.toHaveBeenCalled()
    read.mockRestore()
  })
})
