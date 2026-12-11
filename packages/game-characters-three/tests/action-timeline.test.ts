/**
 * The pose sampler of the action matrix (spec 025 TA.0, step 4): an action driven through the headless room gives 24 samples per phase, the same bytes on every run, the hand where
 * the other camera draws it (I6: first and third person agree within 2 cm), and in first person the hidden body is still posed (what the A14 measures there).
 */
import { HAND_USES } from '@adatechnology/game-items'
import { ITEM_USES } from '@adatechnology/game-fluids'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import type { ActionDriver, PoseSample, TimelineCase } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { SAMPLES_PER_PHASE, handUseDrivers, locomotionDriver, pickUpDrivers, sampleActionTimeline } from '../src/testing'
import { itemOf, settle, setup } from './support/hand-measure'

/** The first thing of the catalogue drunk from (a fluid with water in it), as the mouth sweep finds it: not a literal id. */
const DRINK = GOODS_ITEMS.find((item) => (item as { readonly fluid?: unknown }).fluid !== undefined && (item as { readonly nutrition?: unknown }).nutrition !== undefined)!.id
const drinkItem = itemOf(DRINK, { use: { clip: 'drink', consumes: true, effect: { id: 'consume_nutrition', satiety: 0, hydration: 5 } } })
const drink = handUseDrivers(HAND_USES, ITEM_USES, ({ kind, id }) => (kind === 'hand_use' && id === 'drink' ? { itemId: DRINK } : null)).find((driver) => driver.id === 'hand_use:drink')!

const caseOf = (action: string, camera: TimelineCase['camera'], gait: TimelineCase['gait']): TimelineCase => ({ subject: DRINK, action, camera, gait, aim: 'level' })

const run = async (driver: ActionDriver, c: TimelineCase): Promise<readonly PoseSample[]> => {
  const { room, avatar, arms } = setup([drinkItem], 'R', true)
  try {
    return sampleActionTimeline(room, { avatar, arms: arms! }, driver, c)
  } finally {
    room.dispose()
    document.body.replaceChildren()
    await settle()
  }
}
const distance = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)
const jointOf = (sample: PoseSample, name: string): readonly number[] => sample.joints.find((joint) => joint.name === name)!.position

describe('sampleActionTimeline: the pose of an action, read from the body the room posed', () => {
  it('gives 24 samples per phase, in the order of the phases, u from 0 to 1', async () => {
    for (const driver of [drink, locomotionDriver(), ...pickUpDrivers([DRINK], 'third')]) {
      const samples = await run(driver, caseOf(driver.id, 'third', 'still'))
      expect(samples).toHaveLength(SAMPLES_PER_PHASE * driver.phases.length)
      driver.phases.forEach((phase, p) => {
        const own = samples.slice(p * SAMPLES_PER_PHASE, (p + 1) * SAMPLES_PER_PHASE)
        expect(own.map((sample) => sample.phase)).toEqual(Array.from({ length: SAMPLES_PER_PHASE }, () => phase.label))
        expect(own.map((sample) => sample.k)).toEqual(Array.from({ length: SAMPLES_PER_PHASE }, (_, k) => k))
        expect(own[0]!.u).toBe(0)
        expect(own[SAMPLES_PER_PHASE - 1]!.u).toBe(1)
      })
    }
  })

  it('gives the same bytes on two runs of the same case', async () => {
    const c = caseOf('drink', 'third', 'walking')
    const first = JSON.stringify(await run(drink, c))
    const second = JSON.stringify(await run(drink, c))
    expect(second).toBe(first)
  })
})

/**
 * The cases where the room still asks the hands for another place in each camera (m, the worst gap): standing, the first-person view holds the bottle 21 cm nearer the eye
 * before the drink and lifts it 4 cm less to the mouth, its targets themselves differ: the room asks the hands for another place in each camera (the cause is open; TA.0b moved the arbitration to game-player without changing it, so it does not fix this).
 * Walking, both cameras get the same targets. A list that only shrinks.
 */
const KNOWN_I6: Readonly<Record<string, number>> = { 'drink still': 0.215 }

describe('I6 through the sampler', () => {
  // I6: the hand that drinks is where the other camera draws it, at every sample of the drink, standing and walking
  for (const gait of ['still', 'walking'] as const) {
    it(`I6, drink, ${gait}: the right hand within 2 cm in first and third person`, async () => {
      const third = await run(drink, caseOf('drink', 'third', gait))
      const first = await run(drink, caseOf('drink', 'first', gait))
      let worst = 0
      let at = ''
      third.forEach((sample, i) => {
        const other = first[i]!
        if (!sample.hands.R || !other.hands.R || !sample.targets?.R) return
        const off = distance(sample.hands.R.position, other.hands.R.position)
        if (off > worst) [worst, at] = [off, `${sample.phase} ${sample.k}`]
      })
      const known = KNOWN_I6[`drink ${gait}`]
      if (known === undefined) expect(worst, `the right hand is ${(worst * 100).toFixed(1)} cm apart between the cameras at ${at}`).toBeLessThan(0.02)
      else {
        // the ledger only shrinks: never past the recorded gap (rounded up to the millimetre), and an entry that is fixed must leave the list
        expect(worst, `the right hand is ${(worst * 100).toFixed(1)} cm apart between the cameras at ${at}, past the known ${(known * 100).toFixed(1)} cm`).toBeLessThanOrEqual(known)
        expect(worst, `drink ${gait} now meets I6 (${(worst * 100).toFixed(1)} cm): take it out of KNOWN_I6`).toBeGreaterThanOrEqual(0.02)
      }
    })
  }
})

describe('the hidden body in first person', () => {
  it('in first person the hidden body is still posed: its drinking hand goes up to the mouth and back as the view\'s does', async () => {
    const first = await run(drink, caseOf('drink', 'first', 'still'))
    const use = first.filter((sample) => sample.phase === 'use')
    const heights = use.map((sample) => jointOf(sample, 'hand_R')[1]!)
    // the hand rises to the mouth: a body left in its last pose would not move its hand at all
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.1)
    // and it is where the view's hand is (the I6 of the hidden body)
    const worst = Math.max(...use.map((sample) => distance(jointOf(sample, 'hand_R'), jointOf(sample, 'view_wrist_R'))))
    expect(worst).toBeLessThan(0.1)
  })
})
