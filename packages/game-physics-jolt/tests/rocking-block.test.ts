import { afterEach, describe, expect, it } from 'vitest'

import { KIT_WORLD } from '@adatechnology/game-physics'
import type { PhysicsWorld } from '@adatechnology/game-physics'
import { createJoltEngine } from '../src/index'

const STEP = 1 / 60

const worlds: PhysicsWorld[] = []
afterEach(() => {
  for (const w of worlds.splice(0)) w.dispose()
})

/**
 * Housner's rocking block (Housner 1963, BSSA 53(2):403-417): a rigid block of half width b and half height h on a rigid floor, let go tilted on one corner, rocks
 * and at each change of corner the impact (plastic, no bounce: momentum about the new corner kept) leaves ω2/ω1 = 1 - (3/2) sin^2 α, α = atan(b / h). The ratio has no
 * size in it: a block ten times bigger rocks the same, its time √10 longer (Froude). Tests show more loss than Housner's, never less (Lipscombe & Pellegrino 1993;
 * ElGawady et al. 2011, EESD 40:375): the engine may lose more at an impact, never gain, and the block comes to rest in finite time.
 */
const rock = async (slender: number, scale: number): Promise<{ ratios: number[]; restAt: number }> => {
  const world = (await createJoltEngine()).createWorld(KIT_WORLD)
  worlds.push(world)
  const size = 40 * scale
  world.createBody({ shape: { kind: 'box', half: [size, 0.5 * scale, size], convexRadius: 0 }, motion: 'static', position: [0, -0.5 * scale, 0], layer: 'static', user: 0 })
  const h = 0.5 * scale
  const b = h * slender
  const alpha = Math.atan(b / h)
  // tilted by half its critical angle onto its +x corner, that corner on the floor
  const tilt = alpha / 2
  const R = Math.hypot(b, h)
  const cx = b - R * Math.sin(alpha - tilt)
  const cy = R * Math.cos(alpha - tilt)
  const body = world.createBody({
    // one square-edged part of a piece (a moving compound's box child has no rounding)
    shape: { kind: 'compound', children: [{ shape: { kind: 'box', half: [b, h, 0.5 * h] }, position: [0, 0, 0] }] },
    motion: 'dynamic',
    position: [cx, cy + 1e-4 * scale, 0],
    rotation: [0, 0, -Math.sin(tilt / 2), Math.cos(tilt / 2)],
    mass: 100 * scale ** 3,
    centreAtOrigin: true,
    keepPartContacts: true,
    material: { frictionStatic: 0.8, frictionDynamic: 0.7, restitution: 0 },
    layer: 'debris',
    user: 1,
  })
  const v = new Float64Array(6)
  const pose = new Float64Array(7)
  // the energy over upright at a tilt θ (the corner it stands on stays put): m g R (cos(α - θ) - cos α); at the top of each swing it is all there is, and the impact
  // between two tops keeps ω2/ω1 of the speed, (ω2/ω1)^2 of the energy
  const lifted = (theta: number): number => Math.cos(alpha - theta) - Math.cos(alpha)
  const ratios: number[] = []
  let top = tilt
  let lastSpin = 0
  let restAt = -1
  for (let t = 0; t < 20 * Math.sqrt(scale); t += STEP) {
    world.step(STEP)
    world.keepAwake(body)
    world.readVelocity(body, v, 0)
    world.readPose(body, pose, 0)
    const theta = Math.abs(2 * Math.asin(pose[5] as number))
    const spin = v[5] as number
    // a top of a swing: its spin turns back
    if (lastSpin !== 0 && Math.sign(spin) !== Math.sign(lastSpin)) {
      if (theta > 1e-3 * alpha) ratios.push(Math.sqrt(lifted(theta) / lifted(top)))
      top = theta
    }
    if (spin !== 0) lastSpin = spin
    if (restAt < 0 && theta < 1e-3 * alpha && Math.abs(spin) < 1e-3 / Math.sqrt(scale)) restAt = t
  }
  world.dispose()
  worlds.splice(worlds.indexOf(world), 1)
  return { ratios, restAt }
}

describe('a rocking block loses at each change of corner at least what Housner (1963) gives, and comes to rest, at 0.1x, 1x and 10x', () => {
  for (const slender of [0.1, 0.25, 0.5]) {
    it(`b/h ${slender}: every swing keeps at most 1 - (3/2) sin^2 α of its speed, and it is at rest within 20 √s seconds`, { timeout: 120000 }, async () => {
      const housner = 1 - 1.5 * Math.sin(Math.atan(slender)) ** 2
      for (const scale of [0.1, 1, 10]) {
        const { ratios, restAt } = await rock(slender, scale)
        // it rocks (it does not stop dead on the first impact), never gains at an impact, and stops in finite time
        expect(ratios.length, `b/h ${slender} at ${scale}x`).toBeGreaterThan(0)
        for (const ratio of ratios) expect(ratio, `b/h ${slender} at ${scale}x`).toBeLessThanOrEqual(housner + 1e-3)
        expect(restAt, `b/h ${slender} at ${scale}x`).toBeGreaterThan(0)
      }
    })
  }
})
