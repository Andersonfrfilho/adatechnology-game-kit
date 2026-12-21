import { describe, expect, it } from 'vitest'

import { createActiveFall, getUpStartsOf, skeleton as pure } from '@adatechnology/game-characters'
import { KIT_WORLD } from '@adatechnology/game-physics'
import type { BodyId, PhysicsWorld, Vec3 } from '@adatechnology/game-physics'

import { createJoltEngine } from '../src/index'
import { ground } from './scenes'

const STEP = KIT_WORLD.fixedStep ?? 1 / 120
const FRAME = 1 / 60

const adult = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30 }))
const starts = getUpStartsOf(adult)

/** A bookcase of the room (0.9 m wide, 1.8 m tall, 36 cm deep), standing free on the floor (layer `prop`, as the room's scenery) or fixed (`static`). */
const BOOKCASE: Vec3 = [0.45, 0.9, 0.18]
/** The pelvis capsule's half height: half the width between the hips. */
const PELVIS_HALF = 0.09

/** A low cabinet (0.8 m wide, 0.8 m tall, 60 cm deep): it slides more than it tips. */
const CABINET: Vec3 = [0.4, 0.4, 0.3]

/** How far (m) a sphere of `radius` at `p` is inside the box at `c` turned by `q` with half sides `half`; 0 when it is out. */
const sphereInBox = (p: Vec3, radius: number, c: Vec3, q: readonly number[], half: Vec3): number => {
  // p into the box's frame: the inverse rotation of p - c
  const [x, y, z, w] = q as [number, number, number, number]
  const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]
  const tx = 2 * (-y * d[2]! + z * d[1]!)
  const ty = 2 * (-z * d[0]! + x * d[2]!)
  const tz = 2 * (-x * d[1]! + y * d[0]!)
  const l = [d[0]! + w * tx + (-y * tz + z * ty), d[1]! + w * ty + (-z * tx + x * tz), d[2]! + w * tz + (-x * ty + y * tx)]
  const out = [Math.abs(l[0]!) - half[0], Math.abs(l[1]!) - half[1], Math.abs(l[2]!) - half[2]]
  const outside = Math.hypot(Math.max(out[0]!, 0), Math.max(out[1]!, 0), Math.max(out[2]!, 0))
  const signed = outside > 0 ? outside : Math.max(out[0]!, out[1]!, out[2]!)
  return Math.max(0, radius - signed)
}

/**
 * A doll shoved or thrown into a piece of furniture, frame by frame at 60 Hz over the kit's 120 Hz world: the deepest any part went into it (each part's capsule, where the
 * engine holds it, as a chain of nine spheres), the engine's own depth when the piece is fixed (`penetration`), and how far and how much the piece moved and turned.
 */
const into = async (hit: 'push' | 'blast', motion: 'static' | 'dynamic', mass: number, at: Vec3, half: Vec3 = BOOKCASE): Promise<{ deepestCm: number; engineCm: number; moved: number; tilt: number; touched: boolean }> => {
  const engine = await createJoltEngine()
  const world: PhysicsWorld = engine.createWorld(KIT_WORLD)
  ground(world)
  const shelf: BodyId = world.createBody({ shape: { kind: 'box', half }, motion, position: at, mass, layer: motion === 'static' ? 'static' : 'prop', user: -2 })
  const fall = createActiveFall({ world, skeleton: adult, at: [0, 0], starts })
  const blast: Parameters<typeof fall.blast>[0] = { point: [0, 0.3, 2.5], energy: 0, tnt: 2, radius: 12 }
  if (hit === 'blast') expect(fall.blast(blast)).toBe(true)
  else fall.push([0, 0, -160], false)
  const pose = new Float64Array(7)
  const part = new Float64Array(7)
  let deepest = 0
  let engineDeepest = 0
  const way = new Float64Array(3)
  let tilt = 0
  for (let t = 0; t < 4; t += FRAME) {
    for (let s = 0; s < Math.round(FRAME / STEP); s++) {
      fall.beforeStep(STEP)
      world.step(STEP)
      // the parts as the engine holds them, while there is a doll (the get-up hands the body back to its clips)
      const doll = fall.doll
      if (!doll) continue
      world.readPose(shelf, pose, 0)
      const c: Vec3 = [pose[0]!, pose[1]!, pose[2]!]
      const q = [pose[3]!, pose[4]!, pose[5]!, pose[6]!]
      tilt = Math.max(tilt, (2 * Math.acos(Math.min(1, Math.abs(q[3]!))) * 180) / Math.PI)
      for (let b = 0; b < doll.bodies.length; b++) {
        const id = doll.bodies[b]!
        if (!world.has(id)) continue
        if (motion === 'static') engineDeepest = Math.max(engineDeepest, world.penetration(id, way, new Set([shelf])))
        // the capsule along the part's own y, of the half height it was made with (half its bone less the radius; the pelvis across the hips)
        world.readPose(id, part, 0)
        const r = doll.radius[b]!
        const along = b === 0 ? PELVIS_HALF : Math.max(0.02, Math.hypot(doll.centre[b * 3]!, doll.centre[b * 3 + 1]!, doll.centre[b * 3 + 2]!) - r)
        const [x, y, z, w] = [part[3]!, part[4]!, part[5]!, part[6]!]
        const up: Vec3 = [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)]
        for (let i = -4; i <= 4; i++) {
          const f = (i / 4) * along
          const d = sphereInBox([part[0]! + up[0] * f, part[1]! + up[1] * f, part[2]! + up[2] * f], r, c, q, half)
          deepest = Math.max(deepest, d)
        }
      }
    }
  }
  world.readPose(shelf, pose, 0)
  const moved = Math.hypot(pose[0]! - at[0], pose[2]! - at[2])
  const touched = deepest > 0
  fall.dispose()
  world.dispose()
  return { deepestCm: deepest * 100, engineCm: engineDeepest * 100, moved, tilt, touched }
}

describe('active fall (prototype) against the furniture: the doll stops on it and moves what is light enough', () => {
  it('a doll shoved into a fixed bookcase stops on it: its parts go in by about a centimetre', async () => {
    const r = await into('push', 'static', 0, [0, 0.9, -0.75])
    console.log('[furniture] push → fixed bookcase', r)
    expect(r.touched).toBe(true)
    expect(r.engineCm).toBeLessThan(MAX_PHYSICS_CM)
    expect(r.deepestCm).toBeLessThan(MAX_CM)
  }, 60_000)

  it('a doll shoved into a free bookcase (60 kg) tips it over instead of passing through', async () => {
    const r = await into('push', 'dynamic', 60, [0, 0.9, -0.75])
    console.log('[furniture] push → free bookcase', r)
    expect(r.touched).toBe(true)
    expect(r.deepestCm).toBeLessThan(MAX_CM)
    expect(r.tilt).toBeGreaterThan(45)
  }, 60_000)

  it('a doll shoved into a low cabinet moves it by its mass: a light one (12 kg) further than a heavy one (150 kg)', async () => {
    const heavy = await into('push', 'dynamic', 150, [0, 0.4, -0.8], CABINET)
    const light = await into('push', 'dynamic', 12, [0, 0.4, -0.8], CABINET)
    console.log('[furniture] push → low cabinet', { heavy, light })
    expect(heavy.touched).toBe(true)
    expect(heavy.deepestCm).toBeLessThan(MAX_CM)
    expect(light.deepestCm).toBeLessThan(MAX_CM)
    expect(light.moved).toBeGreaterThan(heavy.moved * 5)
  }, 60_000)

  it('a blast throws the doll into a bookcase and it hits it instead of passing through', async () => {
    const r = await into('blast', 'dynamic', 60, [0, 0.9, -1.4])
    console.log('[furniture] blast → free bookcase', r)
    expect(r.touched).toBe(true)
    expect(r.deepestCm).toBeLessThan(MAX_CM)
  }, 60_000)
})

/** The deepest a doll's part may go into a fixed piece by the engine's own measure (`penetration`, cm): the solver's slop. */
const MAX_PHYSICS_CM = 2
/** The deepest any part's capsule may go into a piece (cm; measured 1.0 to 2.6). Through a 36 cm bookcase would be tens. */
const MAX_CM = 4
