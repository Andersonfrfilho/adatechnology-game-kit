import { expect, it, vi } from 'vitest'

import { PRONE_CLIPS } from '../src/avatar/mannequin-prone'
import type { OffFrame } from '../src/runtime/off-frame'
import { ROLL_FROM_SEAT } from '../src/test-area/mannequin-fall-rise'
import { WOUND_PLAYER } from '../src/test-area/mannequin-wounds'
import { openPunchBench } from './helpers/punch-bench'

/** The clips of the crawl, and of the roll onto the belly from the seat. */
const BROKEN: ReadonlySet<string> = new Set([...Object.values(PRONE_CLIPS), ROLL_FROM_SEAT.up])
/** Their solve fails while `broken`: with both legs gone, the player must not stay on the floor for good. */
const solves = vi.hoisted(() => ({ broken: true, failed: 0 }))
vi.mock('../src/runtime/off-frame', async (original) => {
  const real = await original<typeof import('../src/runtime/off-frame')>()
  return {
    ...real,
    createOffFrame: (...given: Parameters<typeof real.createOffFrame>): OffFrame => {
      const made = real.createOffFrame(...given)
      const solve = ((...args: Parameters<OffFrame['solve']>) => {
        if (!solves.broken || !BROKEN.has((args[1] as { readonly clip?: string }).clip ?? '')) return made.solve(...args)
        solves.failed++
        args[5]()
      }) as OffFrame['solve']
      return { ...made, solve }
    },
  }
})

const fallen = async (bench: Awaited<ReturnType<typeof openPunchBench>>) => {
  const { play, frames } = bench
  for (let i = 0; i < 400 && !play.fallPlayer({ cause: 'knockout', direction: [0, -1], rise: 'firm' }); i++) {
    frames(3)
    await play.ready()
  }
  play.setWound(WOUND_PLAYER, 'both_legs_grave')
  frames(600, () => play.playerDown === 'lie')
  expect(play.playerDown).toBe('lie')
}

it('with the crawl never solved it asks again, then gets up as from any fall, and goes down to crawl once it comes', async () => {
  solves.broken = true
  const bench = await openPunchBench({ perTest: true, falls: true })
  const { play, frames } = bench
  await fallen(bench)
  const before = solves.failed
  for (let i = 0; i < 300 && play.playerDown === 'lie'; i++) {
    frames(5)
    await play.ready()
  }
  expect(play.playerDown).toBe('rise')
  expect(solves.failed).toBeGreaterThan(before + 3)
  frames(600, () => play.playerDown === null)
  expect(play.playerDown).toBeNull()
  solves.broken = false
  for (let i = 0; i < 400 && play.prone?.state !== 'prone'; i++) {
    frames(5)
    await play.ready()
  }
  expect(play.prone?.state).toBe('prone')
}, 600_000)

it('with the crawl solved while it lies there it goes on to it, never standing', async () => {
  solves.broken = true
  const bench = await openPunchBench({ perTest: true, falls: true })
  const { play, frames, avatar } = bench
  // (a body whose clips the test before did not solve)
  play.setBody('elder_m')
  frames(40)
  await play.ready()
  await fallen(bench)
  frames(240)
  expect(play.playerDown).toBe('lie')
  solves.broken = false
  const { skeleton } = avatar(), pelvis = skeleton.index.get('pelvis')! * 3 + 1
  let highest = 0
  for (let i = 0; i < 400 && play.prone?.state !== 'prone'; i++) {
    frames(3)
    highest = Math.max(highest, avatar().drawn.position[pelvis]!)
    await play.ready()
  }
  expect(play.prone?.state).toBe('prone')
  expect(highest).toBeLessThan(skeleton.measures.hipHeight * 0.55)
}, 600_000)
