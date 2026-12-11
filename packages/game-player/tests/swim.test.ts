import { afterEach, describe, expect, it } from 'vitest'

import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import type { PhysicsLoop, PhysicsWorld } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'

import { SWIM_DEFAULTS, createBodyVitals, createSwim, deepEnoughToSwim } from '../src'
import type { Swim, SwimInput, SwimParams, SwimStep, SwimWater } from '../src'

const EYES = 1.62
const DT = 1 / 60
/** A deep pool: its top at 0, its floor 2.5 m down (deeper than a body). */
const DEEP: SwimWater = { level: 0, floor: -2.5 }

const still = (feet: SwimInput['feet']): SwimInput => ({ feet, wish: [0, 0], up: false, down: false })

/** A swimmer in a world of its own, as the room's: the frame steps the swim, then the loop's fixed steps move its body. */
const worlds: PhysicsWorld[] = []
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose()
})

const swimmer = async (params: SwimParams): Promise<{ swim: Swim; loop: PhysicsLoop }> => {
  const world = (await createJoltEngine()).createWorld(KIT_WORLD)
  worlds.push(world)
  const loop = createPhysicsLoop(world)
  return { swim: createSwim({ loop, world: loop.world }, params), loop }
}

const frame = (s: { swim: Swim; loop: PhysicsLoop }, water: SwimWater | null, input: SwimInput): SwimStep => {
  const step = s.swim.step(DT, water, input)
  s.loop.step(DT)
  return step
}

const run = (s: { swim: Swim; loop: PhysicsLoop }, seconds: number, water: SwimWater | null, input: Omit<SwimInput, 'feet'>): SwimStep => {
  let last = s.swim.state
  for (let t = 0; t < seconds; t += DT) last = frame(s, water, { ...input, feet: last.feet })
  return last
}

const T = { timeout: 60000 }

describe('swimming: a body in water deeper than its chest floats, strokes, dives and runs out of breath', () => {
  it('water under the chest is waded on the feet; over it the body swims', T, async () => {
    expect(deepEnoughToSwim(null, EYES)).toBe(false)
    expect(deepEnoughToSwim({ level: 0, floor: -0.9 }, EYES)).toBe(false)
    expect(deepEnoughToSwim({ level: 0, floor: -1.4 }, EYES)).toBe(true)
    const s = await swimmer({ from: [0, -0.9, 0], eyeHeight: EYES })
    expect(frame(s, { level: 0, floor: -0.9 }, still([0, -0.9, 0])).mode).toBe('wade')
    expect(s.swim.swimming).toBe(false)
  })

  it('a body that falls in deep water does not stand on the floor: it settles at the surface with the eyes out', T, async () => {
    const s = await swimmer({ from: [0, 0, 0], eyeHeight: EYES })
    frame(s, DEEP, still([0, -1, 0]))
    const settled = run(s, 4, DEEP, { wish: [0, 0], up: false, down: false })
    expect(settled.mode).toBe('surface')
    expect(settled.feet[1] + EYES).toBeGreaterThan(DEEP.floor + 1)
    // at rest the water's lift equals the weight: the sphere of the body's volume is under by its density's share, which puts the eyes eyeAbove over the water
    expect(settled.feet[1] + EYES).toBeCloseTo(DEEP.level + SWIM_DEFAULTS.eyeAbove, 2)
    expect(settled.eyesUnder).toBe(false)
    expect(Math.abs(settled.velocity[1])).toBeLessThan(0.02)
  })

  it('strokes where it is told at the speed of a crawl, and the strokes count with the distance; floating still, they stay put', T, async () => {
    const s = await swimmer({ from: [0, 0, 0], eyeHeight: EYES })
    run(s, 3, DEEP, { wish: [0, 0], up: false, down: false })
    const before = s.swim.state
    const moved = run(s, 2, DEEP, { wish: [0, -1], up: false, down: false })
    expect(before.feet[2] - moved.feet[2]).toBeCloseTo(2 * SWIM_DEFAULTS.surfaceSpeed, 1)
    expect(moved.stroke - before.stroke).toBeCloseTo((2 * SWIM_DEFAULTS.surfaceSpeed) / SWIM_DEFAULTS.strokeLength, 1)
    // an odometer of the body: the strokes are the distance it went over the stroke's length
    expect(moved.stroke - before.stroke).toBeCloseTo((before.feet[2] - moved.feet[2]) / SWIM_DEFAULTS.strokeLength, 6)
    const floated = run(s, 1, DEEP, { wish: [0, 0], up: false, down: false })
    expect(floated.stroke - moved.stroke).toBeLessThan(0.02)
  })

  it('told down it dives to the floor and no further; let go it rises back to the surface', T, async () => {
    const s = await swimmer({ from: [0, 0, 0], eyeHeight: EYES })
    run(s, 3, DEEP, { wish: [0, 0], up: false, down: false })
    const dived = run(s, 5, DEEP, { wish: [0, 0], up: false, down: true })
    expect(dived.mode).toBe('under')
    expect(dived.eyesUnder).toBe(true)
    // lying in the water at the bottom: the floor stops it under the eyes
    expect(dived.feet[1] + EYES).toBeCloseTo(DEEP.floor + SWIM_DEFAULTS.reachUnderEyes, 6)
    const risen = run(s, 12, DEEP, { wish: [0, 0], up: false, down: false })
    expect(risen.mode).toBe('surface')
    expect(risen.eyesUnder).toBe(false)
  })

  it('told up under water it swims up faster than it floats up', T, async () => {
    const lazy = await swimmer({ from: [0, 0, 0], eyeHeight: EYES })
    const kick = await swimmer({ from: [0, 0, 0], eyeHeight: EYES })
    for (const s of [lazy, kick]) {
      run(s, 3, DEEP, { wish: [0, 0], up: false, down: false })
      run(s, 4, DEEP, { wish: [0, 0], up: false, down: true })
    }
    const a = run(lazy, 1, DEEP, { wish: [0, 0], up: false, down: false })
    const b = run(kick, 1, DEEP, { wish: [0, 0], up: true, down: false })
    expect(b.feet[1]).toBeGreaterThan(a.feet[1] + 0.5)
  })

  it('under water the breath runs out in its seconds, then the body drowns each second; out again it breathes back', T, async () => {
    const s = await swimmer({ from: [0, 0, 0], eyeHeight: EYES })
    run(s, 3, DEEP, { wish: [0, 0], up: false, down: false })
    let drowned = 0
    let last = s.swim.state
    for (let t = 0; t < SWIM_DEFAULTS.breathSeconds + 10; t += DT) {
      last = frame(s, DEEP, { feet: last.feet, wish: [0, 0], up: false, down: true })
      drowned += last.drowning
    }
    expect(last.breath).toBe(0)
    // about 10 s with no breath: the dive's first second still had the eyes out
    expect(drowned).toBeGreaterThan(8 * SWIM_DEFAULTS.drownPerSecond)
    expect(drowned).toBeLessThan(10.5 * SWIM_DEFAULTS.drownPerSecond)
    const back = run(s, 12 + SWIM_DEFAULTS.refillSeconds, DEEP, { wish: [0, 0], up: true, down: false })
    expect(back.eyesUnder).toBe(false)
    expect(back.drowning).toBe(0)
    expect(back.breath).toBe(1)
  })

  it('swimming to the shallow end it stands up again, and the host walks it out', T, async () => {
    const s = await swimmer({ from: [0, 0, 0], eyeHeight: EYES })
    run(s, 3, DEEP, { wish: [0, 0], up: false, down: false })
    const shallow = frame(s, { level: 0, floor: -0.9 }, still(s.swim.state.feet))
    expect(shallow.mode).toBe('wade')
    expect(s.swim.swimming).toBe(false)
    expect(frame(s, null, still([3, 0, 0])).feet).toEqual([3, 0, 0])
  })

  it('the drowning harms the body, which dies of it as drowned', T, async () => {
    const vitals = createBodyVitals()
    const s = await swimmer({ from: [0, 0, 0], eyeHeight: EYES })
    let last = s.swim.state
    for (let t = 0; t < 60 && vitals.state.alive; t += DT) {
      last = frame(s, DEEP, { feet: last.feet, wish: [0, 0], up: false, down: true })
      vitals.harm(last.drowning, 'drowned')
    }
    expect(vitals.state.alive).toBe(false)
    expect(vitals.state.cause).toBe('drowned')
    expect(vitals.state.health).toBe(0)
  })

  it('in a pool not as deep as a body is tall (1.4 m) it swims too: it floats with the eyes out, not standing on the floor', T, async () => {
    const pool: SwimWater = { level: -0.12, floor: -1.52 }
    const s = await swimmer({ from: [0, -1.52, 0], eyeHeight: 1.7 })
    frame(s, pool, still([0, -1.52, 0]))
    const settled = run(s, 4, pool, { wish: [0, 0], up: false, down: false })
    expect(settled.mode).toBe('surface')
    expect(settled.feet[1] + 1.7).toBeCloseTo(pool.level + SWIM_DEFAULTS.eyeAbove, 2)
    expect(settled.feet[1] + 1.7 - SWIM_DEFAULTS.reachUnderEyes).toBeGreaterThan(pool.floor)
  })

  it('dispose takes the float body out of the world', T, async () => {
    const s = await swimmer({ from: [0, 0, 0], eyeHeight: EYES })
    const bodies = (): number => s.loop.world.bodyCount
    const empty = bodies()
    run(s, 1, DEEP, { wish: [0, 0], up: false, down: false })
    expect(bodies()).toBe(empty + 1)
    s.swim.dispose()
    expect(bodies()).toBe(empty)
  })
})
