import { describe, expect, it } from 'vitest'

import type { BodyDesc, BodyId } from '@adatechnology/game-physics'
import { createJoltEngine } from '../src/index'
import type { JoltWorld } from '../src/index'
import { turnSteps } from '../src/sweep'

const STEP = 1 / 120
/** A bookcase's shelf: 2 m long, 1.8 cm thick. */
const SHELF: BodyDesc['shape'] = { kind: 'box', half: [1, 0.15, 0.009] }

/** The collision steps `turnSteps` gives the world's next step, the world then let go. */
const stepsOf = (world: JoltWorld): number => {
  const n = turnSteps(world, STEP, world.shortestTurnStep)
  world.dispose()
  return n
}

/**
 * A body of `shape` turning at `spin` rad/s about its own `axis`, no gravity, with a book pressed on its face near its far end that moves (`dynamic`) or is fixed,
 * stepped once so that the contact is known.
 */
const turning = async (o: { shape: BodyDesc['shape']; spin: number; axis: 0 | 1 | 2; book: 'dynamic' | 'static' | 'none'; shortestTurnStep?: number }): Promise<JoltWorld> => {
  const world = (await createJoltEngine()).createWorld({ fixedStep: STEP, gravity: [0, 0, 0], ...(o.shortestTurnStep === undefined ? {} : { shortestTurnStep: o.shortestTurnStep }) }) as JoltWorld
  const spin: [number, number, number] = [0, 0, 0]
  spin[o.axis] = o.spin
  world.createBody({ shape: o.shape, motion: 'dynamic', mass: 50, position: [0, 0, 0], angularVelocity: spin, user: 1 })
  if (o.book !== 'none') {
    world.createBody({ shape: { kind: 'box', half: [0.1, 0.1, 0.02] }, motion: o.book, mass: 1, position: [0.8, 0, 0.0285], user: 2 })
  }
  world.stepFixed(STEP)
  return world
}

describe('the collision steps of a fixed step', () => {
  // Jolt solves a contact where the bodies stood at the start of the step: a book pressed on the shelf of a bookcase going over at 8 m/s was held where the shelf had
  // been, 7 to 15 cm into it over the fall. The step is cut while a body turns into a moving body it touches by more than Jolt's cast share of its thinnest part.
  it('a shelf turning end over end into a book it carries is stepped in as many steps as its turn asks, none shorter than `shortestTurnStep`', async () => {
    // a turn of 2 rad/s carries the far end of the 2 m shelf (1 m from the axis, 0.9 cm of it inside the inner sphere) 1.65 cm in a step of 1/120 s, against
    // Jolt's cast share of the shelf (0.75 x 0.9 cm): 2.45 of it, so 3 steps
    expect(stepsOf(await turning({ shape: SHELF, spin: 2, axis: 1, book: 'dynamic' }))).toBe(3)
    // 8 rad/s asks for 10; the shortest step, 1/960 s, makes 8 of 1/120
    expect(stepsOf(await turning({ shape: SHELF, spin: 8, axis: 1, book: 'dynamic' }))).toBe(8)
    expect(stepsOf(await turning({ shape: SHELF, spin: 8, axis: 1, book: 'dynamic', shortestTurnStep: STEP }))).toBe(1)
  })

  // told by the shape's address, the bounds of the shelf stayed on what broke off it when its shape took the freed one's place in the heap: the step was cut or not by where
  // the heap stood, and the same broken bookcase settled in one checkout and not in another
  it('a body given another shape is stepped by that shape, whatever address it got', async () => {
    const world = await turning({ shape: SHELF, spin: 8, axis: 1, book: 'dynamic' })
    const [id] = [...world.bodies.keys()] as BodyId[]
    expect(turnSteps(world, STEP, world.shortestTurnStep)).toBe(8)
    for (let k = 0; k < 6; k++) {
      // a ball's worth of a box: it turns within its own inner sphere's reach
      world.setShape(id!, { kind: 'box', half: [0.1, 0.1, 0.1] })
      expect(turnSteps(world, STEP, world.shortestTurnStep), `${k}`).toBe(1)
      world.setShape(id!, SHELF)
      world.setShape(id!, { kind: 'box', half: [0.05, 0.05, 0.05] })
      world.setShape(id!, SHELF)
      expect(turnSteps(world, STEP, world.shortestTurnStep), `${k}`).toBe(8)
      world.setShape(id!, { kind: 'box', half: [0.05, 0.05, 0.05] })
    }
    world.dispose()
  })

  it('a shelf turning slowly, or at rest, is stepped whole', async () => {
    for (const spin of [0, 0.2]) {
      const world = await turning({ shape: SHELF, spin, axis: 1, book: 'dynamic' })
      expect(stepsOf(world)).toBe(1)
    }
  })

  // The step is the whole world's: cut for a body that only needed it, it made everything else settle on a finer step (a grenade rolling on its spoon came to rest
  // 2.8 s later, a ragdoll swung past its joint limits, a pile slept 1.3 s later).
  it('a shelf turning fast against a fixed body, or touching nothing, does not cut the step: a fixed surface stays where the contact was solved', async () => {
    for (const book of ['static', 'none'] as const) {
      const world = await turning({ shape: SHELF, spin: 8, axis: 1, book })
      expect(stepsOf(world), book).toBe(1)
    }
  })

  it('a casing that spins on its own axis sweeps nothing new and does not cut the step', async () => {
    const casing: BodyDesc['shape'] = { kind: 'cylinder', halfHeight: 0.0095, radius: 0.005 }
    const world = await turning({ shape: casing, spin: 150, axis: 1, book: 'none' })
    world.createBody({ shape: { kind: 'box', half: [0.01, 0.01, 0.01] }, motion: 'dynamic', mass: 0.01, position: [0, 0, 0.0149], user: 3 })
    world.stepFixed(STEP)
    expect(stepsOf(world)).toBe(1)
  })

  // Jolt's own collision steps check whether a body may sleep on the last one only, by that collision step's time: cut in four, a body at rest went to sleep four
  // times later (0.5 s became 2 s), wherever the turning body was. The fixed step is stepped as that many steps of its own instead.
  it('a body at rest elsewhere goes to sleep at the same step while the step is cut', async () => {
    const sleepsAt = async (shortestTurnStep: number): Promise<{ at: number; cut: number }> => {
      const world = await turning({ shape: SHELF, spin: 8, axis: 1, book: 'dynamic', shortestTurnStep })
      const still = world.createBody({ shape: { kind: 'box', half: [0.2, 0.2, 0.2] }, motion: 'dynamic', mass: 1, position: [10, 0, 0], user: 3 })
      let cut = 0
      for (let i = 1; i <= 600; i++) {
        if (turnSteps(world, STEP, world.shortestTurnStep) > 1) cut++
        world.stepFixed(STEP)
        if (world.isSleeping(still)) {
          world.dispose()
          return { at: i, cut }
        }
      }
      world.dispose()
      return { at: -1, cut }
    }
    const whole = await sleepsAt(STEP)
    const cut = await sleepsAt(STEP / 4)
    expect(cut.cut).toBeGreaterThan(2)
    expect(whole.at).toBeGreaterThan(0)
    expect(cut.at).toBe(whole.at)
  })

  // Jolt pushes overlapping bodies apart by a share of the overlap and by at most `maxPushOut` in each of its steps: in a step cut in n, everything in the world
  // was pushed out n times as fast (debris made inside a cabinet thrown 0.4 m up, a branch cut off a tree thrown off it to break on the ground). They are set per
  // step of h / n, so the push out is the same per second whether the step is cut or not.
  it('a body made inside another is pushed out of it as fast whether the step is cut or not', async () => {
    const pushedOut = async (shortestTurnStep: number): Promise<{ n: number; out: number }> => {
      const world = (await createJoltEngine()).createWorld({ fixedStep: STEP, gravity: [0, 0, 0], maxPushOut: 0.002, shortestTurnStep }) as JoltWorld
      world.createBody({ shape: SHELF, motion: 'dynamic', mass: 50, position: [0, 0, 0], angularVelocity: [0, 8, 0], user: 1 })
      world.createBody({ shape: { kind: 'box', half: [0.1, 0.1, 0.02] }, motion: 'dynamic', mass: 1, position: [0.8, 0, 0.0285], user: 2 })
      // far from the shelf, a box made 3 cm into a block of the floor
      world.createBody({ shape: { kind: 'box', half: [0.5, 0.5, 0.5] }, motion: 'static', position: [10, -0.5, 0], user: 3 })
      const box = world.createBody({ shape: { kind: 'box', half: [0.1, 0.1, 0.1] }, motion: 'dynamic', mass: 1, position: [10, 0.07, 0], user: 4 })
      world.stepFixed(STEP)
      const n = turnSteps(world, STEP, world.shortestTurnStep)
      const pose = new Float64Array(7)
      world.readPose(box, pose, 0)
      const before = pose[1]!
      world.stepFixed(STEP)
      world.readPose(box, pose, 0)
      const out = pose[1]! - before
      world.dispose()
      return { n, out }
    }
    const cut = await pushedOut(1 / 960)
    const whole = await pushedOut(STEP)
    expect(cut.n).toBeGreaterThan(1)
    expect(whole.n).toBe(1)
    expect(whole.out).toBeGreaterThan(0.0005)
    expect(cut.out).toBeCloseTo(whole.out, 4)
  })
})
