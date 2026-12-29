import { describe, expect, it } from 'vitest'

import { CELL, STATE, createCrowd, createNavGrid } from '../../src'
import { BLAST_STEP, COMPRESS_STEPS, FASTEST_FIRST, createChainScene, makeTarget, mortarAt, packWithBalance, physicsOptions, runSteps } from './scenes'
import { hashCrowdState } from './state-hash'

/** The cadence range the default was before the variety work widened it to 0.85 to 1.15 (T4b.9). */
const PINNED_CADENCE = [0.88, 1.12] as const

/** Regression guard of the performance work: the whole struct of arrays after the same steps must stay byte for byte what it was before the contact and pressure loops were rewritten. */
describe('the full state of the crowd after N steps is pinned', () => {
  it('the queue and its grenade, 540 steps', () => {
    // the landing radius and the cadence range of the first runs of this guard, so that it keeps pinning the loops and not a default
    const scene = createChainScene({ physics: { ...FASTEST_FIRST, personality: { cadence: PINNED_CADENCE }, thrown: { ...(FASTEST_FIRST.thrown as object), priority: 'fastest', landingRadius: 0.7 } } })
    runSteps(scene, 540, (step) => {
      if (step === BLAST_STEP) scene.crowd.blast(mortarAt(scene.crowd))
    })
    expect(COMPRESS_STEPS).toBe(BLAST_STEP)
    // 44e5917b: the two changes to the crowd together, each recorded alone before (the battle's pile ramp: 2a2bd9ad; main's blows, via estaticos-compostos: 9bc28c28)
    // the two changes together, each recorded alone before over 44e5917b: the get-up lasts the knockout rise clip of game-characters (4.97 s) instead of 1.2 s (e06ec0da), and a body that dies
    // running lies where its slide ends, stopped at obstacles (corpse-rest.ts), with the mound the horde climbs there (b562ae35): e58731b7.
    // 2cc4eda7: the store has two fields more (`fallSide`, `landed`, read only by the ledger and the drawing); left out of the hash this scene is e58731b7 again
    // aa766af3: the reaction to a round is in the store (`hitLeft`, `hitShock`, `hitX`, `hitZ`, `hitSide`, `flinch`, all zero here: nobody shoots) and a seventh cause of fall in the counters
    // (`SHOT`); with both left out of the hash this scene is 2cc4eda7 again
    // a2c6201f: a lying body, alive or dead, makes its heap where the knockout leaves it (`down-body.ts`), no longer half a metre each way along its yaw from where it stood; with that layout
    // back it is aa766af3 again (`corpseLandingSeconds` at 0.24 s or at the 0.3 of before)
    // 273d17bc: a body on its way down adds to the heap only what it has come down of its way (`lyingShareOf`), and its `y` in the heap is worked out in whole millimetres (`seatFallen`); a whole
    // body from the first instant it is e7ee9afb, and with the `y` of before as well a2c6201f again
    // 29dedf84: the same of a corpse that died on its feet or on its way down (`corpseShareOf`); a whole corpse from the first instant, it is 273d17bc again
    expect(hashCrowdState(scene.crowd)).toBe('29dedf84')
  })

  it('800 agents packed against a wall with the target behind it, 300 steps', () => {
    const grid = createNavGrid({ size: 128, border: true })
    grid.fillRect(-15, -0.5, 15, 0.5, CELL.SOLID, 3)
    const { target } = makeTarget(0, 4)
    const crowd = createCrowd({ pack: packWithBalance(), seed: 21, grid, capacity: 1200, target, flow: { cellsPerStep: 20000, clock: () => 0 }, physics: physicsOptions({ personality: { cadence: PINNED_CADENCE } }) })
    for (let k = 0; k < 800; k++) {
      const row = Math.floor(k / 40)
      const i = crowd.spawn(((k % 40) - 20 + (row % 2) * 0.5) * 0.6, -1.5 - row * 0.55, k % 7 === 0 ? 3 : 0)
      crowd.store.state[i] = STATE.CHASE
    }
    for (let step = 0; step < 300; step++) crowd.update(1 / 60, { target, bandCentre: [0, -12] })
    // 587b14e7: the get-up lasts the knockout rise clip (4.97 s) instead of 1.2 s; with 1.2 s it is 9449b822 again.
    // d7079746: the two fields more of the store (above); left out of the hash it is 587b14e7 again
    // 54be18a: the reaction to a round in the store and the seventh cause of fall (above); left out of the hash it is d7079746 again
    // 4b7bdd5: the place of a lying body (above); with the old layout it is 54be18a again
    // 267a83d6: a body beside the wall goes down to a side where it has room (`roomySideOf`); left on the side it is thrown to, it is 4b7bdd5 again
    // 348670f6: what a falling body adds to the heap and its `y` in whole millimetres (above); a whole body from the first instant it is 8774bb99, and with the `y` of before as well 267a83d6 again
    expect(hashCrowdState(crowd)).toBe('348670f6')
  })
})
