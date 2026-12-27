import { expect, it, vi } from 'vitest'

import type * as HitRising from '../src/test-area/mannequin-hit-rising'
import { openPunchBench } from './helpers/punch-bench'

/**
 * A kick stepped in for waits for the step before its clip starts: the body getting up goes on rising meanwhile, so the kick is aimed at it as it will be at the contact, the wait counted.
 */

type Foreseen = { readonly down: { readonly t: number }; readonly at: number }
const foreseen: Foreseen[] = []

vi.mock('../src/test-area/mannequin-hit-rising', async (original) => {
  const real = await original<typeof HitRising>()
  return {
    ...real,
    createRisenAt: (...args: Parameters<typeof real.createRisenAt>) => {
      const risenAt = real.createRisenAt(...args)
      return (...asked: Parameters<typeof risenAt>) => {
        const [, down, seconds, , slot] = asked
        if (!slot && seconds > 0) foreseen.push({ down, at: down.t + seconds })
        return risenAt(...asked)
      }
    },
  }
})

/** The seconds between the frame the foot lands and the one foreseen: two frames. */
const NEAR = 2 / 60
/** Metres from its hips as drawn: past the leg alone, within the step in. */
const FROM = 1.25

it('the front kick stepped in for at a woman getting up is aimed where she is at the contact', async () => {
  const id = 'average_f'
  const { play, room, frames, rested, standAt, placeOf, pelvisDrawn } = await openPunchBench({ perTest: true })
  expect(play.cast(id, 'untrained')).toBe(true)
  rested(id)
  const phase = () => play.npcOf(id)!.kick.down
  play.setKickRoll(() => 0.99)
  for (let i = 0; i < 20 && phase() === null; i++) {
    await play.ready()
    standAt(id, 0.7, placeOf(id, 'chest'))
    frames(2)
    play.kick('sweep')
    frames(90, () => phase() !== null)
  }
  frames(900, () => phase() === 'rise')
  expect(phase()).toBe('rise')
  // off the floor already: until then the kick goes at the body lying, the low one, with its own step
  frames(60)
  play.fightVitals('player')!.reset()
  // too far for the leg alone: the player steps in
  const [hx, hz] = pelvisDrawn(id)
  const [px, , pz] = room.playerPosition
  const away = Math.hypot(px - hx, pz - hz)
  room.look([hx + ((px - hx) / away) * FROM, 1.6, hz + ((pz - hz) / away) * FROM], [hx, 0.5, hz])
  frames(2)
  const [x0, , z0] = room.playerPosition
  const { contacts } = play.fight
  expect(play.kick('front')).toBe(true)
  frames(1)
  foreseen.length = 0
  frames(1)
  const aimed = foreseen.at(-1)
  frames(120, () => play.fight.contacts > contacts)
  const [x1, , z1] = room.playerPosition
  expect(Math.hypot(x1 - x0, z1 - z0), 'stepped in').toBeGreaterThan(0.1)
  expect(play.fight.contacts, 'landed').toBeGreaterThan(contacts)
  expect(aimed, 'aimed ahead of the body as it is').toBeDefined()
  expect(Math.abs(aimed!.at - aimed!.down.t), `foreseen ${aimed!.at.toFixed(3)} s into the rise, met at ${aimed!.down.t.toFixed(3)} s`).toBeLessThan(NEAR)
}, 300000)
