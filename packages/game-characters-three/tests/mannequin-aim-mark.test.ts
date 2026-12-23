import { skeleton as pure } from '@adatechnology/game-characters'
import { beforeAll, describe, expect, it } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

/**
 * The mark on the screen and the blow are one choice (owner, 2026-12-23): whatever the height of the view, in both cameras and from any distance, a punch goes to the region marked when it is pressed. It goes
 * elsewhere only when it does not take that region (`pure.PUNCH_PLACES`: a hook has no chest or belly, an uppercut no chest, neck or shoulder);
 * the mark goes on showing what is aimed at.
 */
let bench: Awaited<ReturnType<typeof openPunchBench>>
beforeAll(async () => {
  bench = await openPunchBench()
}, 600000)

const PUNCHES = ['jab', 'punch_right', 'hook', 'uppercut'] as const
/** The view from a little up to as far down as the neck goes, degrees. */
const PITCHES = [8, -8, -20, -30, -40, -48, -56, -64, -72]
const takes = (strike: string, region: string): boolean => (pure.PUNCH_STOOP_REGIONS as readonly string[]).includes(region) || [1, -1].some((side) => (pure.punchRegionsOf(strike, side) as readonly string[]).includes(region))

describe('the region marked is the region struck', () => {
  it.each([
    ['first', 0.5],
    ['first', 0.7],
    ['first', 1],
    ['third', 0.5],
    ['third', 0.7],
    ['third', 1],
  ] as const)('%s person, %s m, at every height of the view', (view, away) => {
    const { room, play, frames, bodyOf, rested, punch, marked } = bench
    const id = 'average_f'
    expect(play.cast(id, 'untrained')).toBe(true)
    room.setCameraMode(view)
    const wrong: string[] = []
    const seen = new Set<string>()
    try {
      PITCHES.forEach((pitch, k) => {
        // two of the four at each height, all four over two heights
        for (const strike of [PUNCHES[(2 * k) % 4]!, PUNCHES[(2 * k + 1) % 4]!]) {
          rested(id)
          const { x, z, yaw } = bodyOf(id)
          const eye = [x + Math.sin(yaw) * away, 1.6, z + Math.cos(yaw) * away] as const
          room.look([...eye], [eye[0] - Math.sin(yaw), 1.6 + Math.tan((pitch * Math.PI) / 180), eye[2] - Math.cos(yaw)])
          // the neck follows the view for some frames, and the eye with it
          frames(20)
          const shown = marked()
          const shot = punch(id, strike)
          const struck = shot.targets.join()
          // and it stays there through the punch, the view going down with the body
          if (marked() !== shown) wrong.push(`${view} ${away} m, ${pitch} deg, ${strike}: marked ${shown} at the press, ${marked()} at the contact`)
          const row = `${view} ${away} m, ${pitch} deg, ${strike}: marked ${shown}, struck ${struck}${shot.hit ? '' : ', missed'}, fist ${(shot.fist * 100).toFixed(1)} cm off`
          console.log(`aim mark: ${row}`)
          if (shown) seen.add(shown)
          if (shown === null ? struck !== 'air' : struck !== `${id}:${shown}` && takes(strike, shown)) wrong.push(row)
        }
      })
    } finally {
      room.setCameraMode('first')
    }
    expect(wrong).toEqual([])
    // the view goes over the body, from the head to the legs
    expect(seen).toContain('head')
    expect([...seen].some((region) => region.startsWith('thigh') || region.startsWith('shin'))).toBe(true)
  }, 600000)

  it.each(['first', 'third'] as const)('the body the last punch went to, backed out of reach, is still marked and struck at; a while later neither (%s person)', (view) => {
    const { room, play, frames, avatar, bodyOf, placeOf, rested, standAt, punch, marked } = bench
    const id = 'average_f'
    // past the arm and one step, within one more
    const far = 1.7
    expect(play.cast(id, 'untrained')).toBe(true)
    room.setCameraMode(view)
    try {
      rested(id)
      standAt(id, far, placeOf(id, 'head'))
      frames(5)
      expect(marked()).toBeNull()
      standAt(id, 0.7, placeOf(id, 'head'))
      frames(20)
      expect(punch(id, 'jab').hit).toBe(true)
      for (let k = 0; k < 120 && avatar().fight.state === 'strike'; k++) frames(1)
      standAt(id, far, placeOf(id, 'head'))
      frames(3)
      expect(Math.hypot(bodyOf(id).x - room.playerPosition[0], bodyOf(id).z - room.playerPosition[2])).toBeCloseTo(far, 1)
      const shown = marked()
      expect(shown).not.toBeNull()
      expect(punch(id, 'punch_right').targets).toEqual([`${id}:${shown}`])
      // its time over: no mark, whatever the body does since (it puts its guard up, its arms nearer than the rest of it)
      for (let k = 0; k < 5; k++) {
        frames(k === 0 ? 170 : 40)
        standAt(id, far, placeOf(id, 'head'))
        frames(3)
        expect(marked()).toBeNull()
      }
    } finally {
      room.setCameraMode('first')
    }
  }, 300000)

  /** The body hit once from near, and then backed out of reach: marked, as the one the next punch goes after. */
  const hitThenFar = (id: string): void => {
    const { play, frames, avatar, placeOf, rested, standAt, punch, marked } = bench
    expect(play.cast(id, 'untrained')).toBe(true)
    rested(id)
    standAt(id, 0.7, placeOf(id, 'head'))
    frames(20)
    expect(punch(id, 'jab').hit).toBe(true)
    for (let k = 0; k < 120 && avatar().fight.state === 'strike'; k++) frames(1)
    standAt(id, 1.7, placeOf(id, 'head'))
    frames(3)
    expect(marked()).not.toBeNull()
  }

  it('a body knocked out is not gone after', () => {
    const { play, frames, marked } = bench
    hitThenFar('average_f')
    const vitals = play.fightVitals('average_f')!
    for (let k = 0; k < 40 && !vitals.state.knockedOut; k++) vitals.take({ zone: 'head', force: 1, blocked: false })
    expect(vitals.state.knockedOut).toBe(true)
    frames(1)
    expect(marked()).toBeNull()
    vitals.reset()
  }, 300000)

  it.each(['the player changes body', 'the mode closes and opens again'])('%s: nobody of before is gone after', async (what) => {
    const { play, frames, placeOf, standAt, marked } = bench
    hitThenFar('average_f')
    if (what === 'the player changes body') play.setBody('average_m')
    else {
      play.exit()
      play.enter()
    }
    // short of the time the body would still be gone after
    frames(40)
    const ready = play.ready()
    frames(1)
    await ready
    standAt('average_f', 1.7, placeOf('average_f', 'head'))
    frames(3)
    expect(marked()).toBeNull()
  }, 300000)
})
