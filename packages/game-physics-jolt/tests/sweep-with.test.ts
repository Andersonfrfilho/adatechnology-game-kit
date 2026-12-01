import { describe, expect, it } from 'vitest'

import type { BodyId, Material, Vec3 } from '@adatechnology/game-physics'
import { createJoltEngine } from '../src/index'
import type { JoltWorld } from '../src/index'

const WOOD: Material = { frictionStatic: 0.5, frictionDynamic: 0.4, restitution: 0 }
/** Half the thickness of a board: 2 cm, what the kit sweeps (`continuous`) so that nothing passes through it. */
const THIN = 0.01
const BOX = 0.4
const STEP = 1 / 120

interface Scene {
  readonly world: JoltWorld
  readonly board: BodyId
  /** Whether Jolt sweeps the board in the next step (its linear cast). */
  readonly swept: () => boolean
}

/** A board the kit asked to be swept, lying on a heavy body that is not swept (the case of a bookcase), both moving at `carried`; the board moving at `board` on top. */
const scene = async (carried: Vec3, board: Vec3 = carried): Promise<Scene> => {
  const world = (await createJoltEngine()).createWorld({ fixedStep: STEP, gravity: [0, 0, 0] }) as JoltWorld
  world.createBody({
    shape: { kind: 'box', half: [BOX, BOX, BOX] }, motion: 'dynamic', mass: 200, position: [0, 0, 0], material: WOOD, linearVelocity: carried, user: 1,
  })
  const id = world.createBody({
    shape: { kind: 'box', half: [0.5, THIN, 0.5] }, motion: 'dynamic', mass: 5, position: [0, BOX + THIN, 0], material: WOOD, continuous: true,
    linearVelocity: board, user: 2,
  })
  const J = world.J
  return {
    world,
    board: id,
    swept: () => world.entry(id).body.GetMotionProperties().GetMotionQuality() === J.EMotionQuality_LinearCast,
  }
}

describe('a swept body and the bodies it touches', () => {
  // Jolt sweeps a body against the others where they already are at the end of the step: a body that is not swept had moved into where the board started, the board
  // was stopped there and the other came on into it (the back of a bookcase torn off as the case falls onto it: a shelf 14 cm into the 2 cm back).
  it('a board carried along by a moving body that is not swept is not swept while it moves with it', async () => {
    const s = await scene([0, -6, 3])
    for (let i = 0; i < 3; i++) s.world.stepFixed(STEP)
    expect(s.swept()).toBe(false)
  })

  it('a board moving across a moving body it touches is still swept', async () => {
    const s = await scene([0, -6, 0], [0, -6, 9])
    for (let i = 0; i < 3; i++) s.world.stepFixed(STEP)
    expect(s.swept()).toBe(true)
  })

  it('a board lying on a body that is not swept is not swept, and is swept again once it flies off it', async () => {
    const s = await scene([0, 0, 0], [0, 0, 0])
    s.world.stepFixed(STEP)
    s.world.stepFixed(STEP)
    expect(s.swept()).toBe(false)
    s.world.setVelocity(s.board, [0, 20, 0], [0, 0, 0])
    for (let i = 0; i < 6; i++) s.world.stepFixed(STEP)
    expect(s.swept()).toBe(true)
  })

  it('a body the kit stops sweeping is not swept again by the adapter', async () => {
    const s = await scene([0, 0, 0], [0, 20, 0])
    s.world.setContinuous(s.board, false)
    for (let i = 0; i < 6; i++) s.world.stepFixed(STEP)
    expect(s.swept()).toBe(false)
  })

  it('a board that falls asleep carried is swept again, so that a blow that wakes it finds it swept', async () => {
    const s = await scene([0, 0, 0], [0, 0, 0])
    s.world.stepFixed(STEP)
    s.world.stepFixed(STEP)
    expect(s.swept()).toBe(false)
    s.world.sleep(s.board)
    s.world.stepFixed(STEP)
    expect(s.swept()).toBe(true)
  })
})
