import { skeleton as pure } from '@adatechnology/game-characters'
import { expect, it, vi } from 'vitest'

import { LYING_LOOKS, LYING_SIDES, openLyingBench } from './helpers/lying-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/**
 * Nothing goes through a body (owner): the player's hips, legs and feet as drawn stay out of who it punches or kicks on the floor, from the key to a second after the contact: the way there, the blow, the body curling up
 * round them and the way back up. From the four sides of the body, at its head, its chest, its belly and its thigh. A player that begins over the body only comes out of it.
 */
const IN_BODY = 0.02
/** Frames after the contact, and the most a blow takes to get there. */
const AFTER = 60
const LONGEST = 130
const BLOWS = { punch: 'jab', kick: 'front' } as const
/** From these the player begins off the body: none is in it. From its head or its feet it begins among the limbs and steps through some of them. */
const BESIDE: readonly string[] = ['left', 'right']
/** DEBT, which only goes down: of the 16 blows of each from the head and the feet, how many have the legs more than `IN_BODY` in the body for some frame, and the deepest, metres. */
const OPEN = {
  elder_m: { count: 6, worst: 0.07 },
  average_f: { count: 5, worst: 0.07 },
  tall_m: { count: 8, worst: 0.085 },
} as const

it.each([['elder_m', 'third'], ['average_f', 'first'], ['tall_m', 'third']] as const)('%s lying, in the %s person: the legs of who strikes it stay out of it', async (id, camera) => {
  const bench = await openLyingBench(id, camera)
  const { play, frames, legsIn, settle } = bench
  const wrong: string[] = []
  const through: string[] = []
  let worst = 0
  for (const blow of Object.keys(BLOWS) as (keyof typeof BLOWS)[]) for (const side of LYING_SIDES) for (const look of LYING_LOOKS) {
    const start = settle(look, side)
    const { contacts, hits } = play.fight
    expect(blow === 'kick' ? play.kick(BLOWS.kick) : play.act(BLOWS.punch)).toBe(true)
    let deepest = { ...start, frame: -1 }
    let contact = -1
    for (let i = 0; i < LONGEST && (contact < 0 || i <= contact + AFTER); i++) {
      frames(1)
      if (contact < 0 && play.fight.contacts > contacts) contact = i
      const now = legsIn()
      if (now.depth > deepest.depth) deepest = { ...now, frame: i }
    }
    const row = `${id} ${camera} ${blow} from the ${side} at the ${look}: ${play.fight.hits > hits ? 'hit' : 'MISSED'}, start ${(start.depth * 100).toFixed(1)} (${start.part}), deepest ${(deepest.depth * 100).toFixed(1)} (${deepest.part}) at ${deepest.frame}/${contact}`
    console.log(`ground legs: ${row}`)
    if (play.fight.hits <= hits) wrong.push(row)
    if (deepest.depth <= Math.max(IN_BODY, start.depth + 1e-3)) continue
    if (BESIDE.includes(side)) wrong.push(row)
    through.push(row)
    worst = Math.max(worst, deepest.depth)
  }
  expect(wrong).toEqual([])
  expect(through.length, through.join('\n')).toBeLessThanOrEqual(OPEN[id].count)
  expect(worst).toBeLessThanOrEqual(OPEN[id].worst)
}, 900000)
