import { describe, expect, it } from 'vitest'

import type { Vec3 } from '@adatechnology/game-contracts'
import { KIT_WORLD } from '@adatechnology/game-physics'
import type { PhysicsWorld } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import { CLIMB_BODY, climbReachOf, climbVerdict, createLedgeClimb, findLedge, hangImpulseOf, supportBears } from '../src'
import type { Ledge, LedgeSupport } from '../src'

// what a body climbs comes from its measures: a 1.80 m body reaches 2.25 m over its feet with the arms up and jumps 0.81 m
const FEET: Vec3 = [0, 0, 0]
const NORTH: readonly [number, number] = [0, -1]

async function worldWith(boxes: ReadonlyArray<{ half: Vec3; at: Vec3 }>): Promise<PhysicsWorld> {
  const world = (await createJoltEngine()).createWorld(KIT_WORLD)
  world.createBody({ shape: { kind: 'box', half: [50, 0.5, 50] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
  for (const box of boxes) world.createBody({ shape: { kind: 'box', half: box.half }, motion: 'static', position: box.at, user: -1 })
  return world
}

/** A block in front of the body (its face 0.5 m away, toward -z), `height` tall and `depth` deep. */
const block = (height: number, depth = 1, width = 3): { half: Vec3; at: Vec3 } => ({ half: [width / 2, height / 2, depth / 2], at: [0, height / 2, -0.5 - depth / 2] })

const verdictOf = async (boxes: ReadonlyArray<{ half: Vec3; at: Vec3 }>, support?: LedgeSupport) => {
  const world = await worldWith(boxes)
  const ledge = findLedge({ world, feet: FEET, facing: NORTH, ...(support ? { supportOf: () => support } : {}) })
  world.dispose()
  return { ledge, verdict: ledge ? climbVerdict(ledge) : null }
}

describe('what a body climbs: one rule from its measures', () => {
  it('reaches 3.06 m: its reach with the arms up plus its jump', () => {
    expect(CLIMB_BODY.jumpRise).toBeCloseTo(0.81, 2)
    expect(climbReachOf()).toBeCloseTo(3.06, 2)
  })

  it('nothing taller than a step in front: no edge to take (a jump stays a jump)', async () => {
    expect((await verdictOf([])).ledge).toBeNull()
    expect((await verdictOf([block(0.3)])).ledge).toBeNull()
  })

  it('a counter, a wall of 1.8 m and the side of a pit of 2.6 m are climbed; the edge and the top are where the block is', async () => {
    for (const height of [0.9, 1.8, 2.6]) {
      const { ledge, verdict } = await verdictOf([block(height)])
      expect(verdict?.ok, `${height} m`).toBe(true)
      expect(ledge!.edge![1]).toBeCloseTo(height, 1)
      expect(ledge!.edge![2]).toBeCloseTo(-0.5, 1)
      // on the top, past the face
      expect(ledge!.landing![1]).toBeCloseTo(height, 1)
      expect(ledge!.landing![2]).toBeLessThan(-0.6)
    }
  })

  it('a wall of 3.4 m is too high (its edge over 3.06 m); a face of 6 m with no top in sight has no edge', async () => {
    expect((await verdictOf([block(3.4)])).verdict).toMatchObject({ ok: false, reason: 'too_high' })
    expect((await verdictOf([block(6)])).verdict).toMatchObject({ ok: false, reason: 'no_edge' })
  })

  it('overhead eaves (open underneath, slatted or solid) within 3.06 m are climbed onto; over 3.06 m are refused as too_high', async () => {
    // beam at 2.40 m with slatted top (0.06 m slats spaced 0.41 m, open underneath)
    const slats = [-0.615, -0.205, 0.205, 0.615].map((x) => ({ half: [0.03, 0.04, 1.5] as Vec3, at: [x, 2.56, -2.0] as Vec3 }))
    const beam = { half: [1.5, 0.08, 0.04] as Vec3, at: [0, 2.44, -0.54] as Vec3 }
    const pergola = await verdictOf([beam, ...slats])
    expect(pergola.verdict?.ok).toBe(true)
    expect(pergola.ledge!.landing![1]).toBeCloseTo(2.6, 1)

    // overhead eaves at 2.95 m (<= 3.06 m)
    const highEaves = await verdictOf([{ half: [1.5, 0.1, 1.0] as Vec3, at: [0, 2.85, -1.5] as Vec3 }])
    expect(highEaves.verdict?.ok).toBe(true)
    expect(highEaves.ledge!.landing![1]).toBeCloseTo(2.95, 1)

    // overhead eaves at 3.20 m (> 3.06 m)
    const tooHighEaves = await verdictOf([{ half: [1.5, 0.1, 1.0] as Vec3, at: [0, 3.1, -1.5] as Vec3 }])
    expect(tooHighEaves.verdict).toMatchObject({ ok: false, reason: 'too_high' })
  })

  it('a top under a ceiling has no room for the body: refused', async () => {
    const { verdict } = await verdictOf([block(1.6), { half: [3, 0.1, 3], at: [0, 2.3, -1] }])
    expect(verdict).toMatchObject({ ok: false, reason: 'no_room' })
  })

  it('a thin wall (15 cm) is climbed over: the body lands on the ground behind it', async () => {
    const { ledge, verdict } = await verdictOf([block(1.8, 0.15)])
    expect(verdict?.ok).toBe(true)
    expect(ledge!.landing![1]).toBeCloseTo(0, 1)
    expect(ledge!.landing![2]).toBeLessThan(-0.65)
  })

  it('a post (20 cm) standing out of a wall is taken round both sides, and the body goes onto the wall beside it', async () => {
    const { ledge, verdict } = await verdictOf([{ half: [1.5, 0.8, 0.1], at: [0, 0.8, -0.8] }, { half: [0.1, 1.1, 0.1], at: [0, 1.1, -0.6] }])
    expect(verdict?.ok).toBe(true)
    expect(ledge!.edge![1]).toBeCloseTo(2.2, 1)
    expect(ledge!.width).toBeLessThanOrEqual(0.2)
    expect(Math.abs(ledge!.landing![0])).toBeGreaterThan(0.2)
  })

  it('the piece decides the rest: closed on purpose, a fragile material, a free piece too light for the hanging lever', () => {
    const ledge: Ledge = { feet: FEET, facing: NORTH, edge: [0, 2, -0.5], landing: [0, 2, -0.9], width: 1, support: null }
    const wood: LedgeSupport = { fixed: false, massKg: 60, depth: 0.6, failureMPa: 40, closed: false }
    expect(climbVerdict(ledge).ok).toBe(true)
    expect(climbVerdict({ ...ledge, support: { ...wood, closed: true } })).toMatchObject({ reason: 'closed' })
    expect(climbVerdict({ ...ledge, support: { ...wood, failureMPa: null } })).toMatchObject({ reason: 'too_light' })
    // a 60 kg wardrobe 60 cm deep: 60 x 0.3 < 75 x 0.3, it tips toward the body hanging on its top
    expect(climbVerdict({ ...ledge, support: wood })).toMatchObject({ reason: 'too_light' })
    expect(climbVerdict({ ...ledge, support: { ...wood, fixed: true } }).ok).toBe(true)
    // a table at 0.75 m takes the hands on its top: no hanging, it holds
    expect(supportBears({ ...wood, massKg: 20 }, 0.75)).toBe(true)
    // the weight hung on it is down and toward the body
    const impulse = hangImpulseOf(ledge)
    expect(impulse[1]).toBeLessThan(-250)
    expect(impulse[2]).toBeGreaterThan(0)
  })
})

describe('the climb onto an edge', () => {
  it('jumps to the edge, hangs, pulls up and stands on top in under 3 s, the hands on the edge until the knee is on it', () => {
    const ledge = { feet: FEET, facing: NORTH, edge: [0, 2.4, -0.5] as Vec3, landing: [0, 2.4, -0.9] as Vec3, width: 1, support: null }
    const climb = createLedgeClimb({ ledge, from: [0, 0, 0.1], yaw: 0.5 })
    const phases: string[] = []
    let seconds = 0
    let lastY = -Infinity
    while (!climb.done && seconds < 5) {
      const step = climb.step(1 / 60)
      seconds += 1 / 60
      if (phases.at(-1) !== step.phase) phases.push(step.phase)
      if (step.phase === 'climb') {
        expect(step.feet[1]).toBeGreaterThanOrEqual(lastY - 1e-9)
        lastY = step.feet[1]
        expect(step.hands.R![1]).toBeCloseTo(2.4, 6)
        expect(Math.abs(step.hands.R![0] - step.hands.L![0])).toBeCloseTo(0.44, 6)
        // out of the face, never in it
        expect(step.feet[2]).toBeGreaterThan(-0.5)
      }
    }
    expect(phases).toEqual(['mount', 'climb', 'exit', 'done'])
    expect(seconds).toBeLessThan(3)
    expect(climb.state.feet).toEqual([0, 2.4, -0.9])
    expect(climb.state.hands).toEqual({ R: null, L: null })
    // hanging, the feet were the reach under the edge, over the floor
    expect(createLedgeClimb({ ledge, from: [0, 0, 0.1], yaw: 0 }).step(0.36).feet[1]).toBeCloseTo(2.4 - 2.25, 1)
  })
})

describe('an edge felt across the body width, not only along its middle line', () => {
  // an open-front frame 0.84 m wide, 2 m tall, 0.45 m deep, face 0.5 m away: two side panels, a back, a top and shelves spaced so the middle line passes between them
  const frame = (shelfAt: number[]): Array<{ half: Vec3; at: Vec3 }> => {
    const z = -0.5 - 0.225
    return [
      { half: [0.03, 1, 0.225], at: [-0.42, 1, z] },
      { half: [0.03, 1, 0.225], at: [0.42, 1, z] },
      { half: [0.43, 1, 0.01], at: [0, 1, -0.5 - 0.44] },
      { half: [0.43, 0.01, 0.225], at: [0, 1.99, z] },
      ...shelfAt.map((y) => ({ half: [0.41, 0.01, 0.225] as Vec3, at: [0, y, z] as Vec3 })),
    ]
  }

  it('an open-front frame (edges only at its sides, back beyond the hands) is found and its top taken', async () => {
    const { ledge } = await verdictOf(frame([]))
    expect(ledge?.edge).not.toBeNull()
    expect(ledge!.edge![1]).toBeCloseTo(2, 1)
  })

  it('a shelf top grazing the probe height is found whatever its tiny offset', async () => {
    for (const offset of [-6e-8, 0, 6e-8, 0.004])
      for (const y of [0.55, 0.95]) {
        const { ledge } = await verdictOf(frame([y + offset]))
        expect(ledge?.edge, `shelf at ${y} + ${offset}`).not.toBeNull()
      }
  })
})
