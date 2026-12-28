import { skeleton as pure } from '@adatechnology/game-characters'
import { beforeAll, describe, expect, it } from 'vitest'

import { openPunchBench } from './punch-bench'
import { WARM_PLAY_MS, warmPlay } from '../support/warm-play'

// With no arm for a blow a body fights on with its legs (owner, 2026-12-27), on the real play mode: a fighter by its own choice, from too near and from too far, and the player by the key of a punch or of a push.
/** The most a body goes in a frame as it finds its place, metres. */
const STEP_JUMP = 0.06

/** The cases on the body `id` (a file each: the play mode takes long to run). */
export const kicksOnCase = (id: string): void => {
  beforeAll(warmPlay, WARM_PLAY_MS)

  describe(`${id}, a fighter with no arm`, () => {
    it.each([0.65, 1.5])('with the player in guard %s m from it, it finds its distance and kicks: the player takes it', async (from) => {
      const { play, frames, standAt, placeOf, bodyOf, dom } = await openPunchBench({ perTest: true })
      play.cast(id, 'fighter')
      standAt(id, 3.4, placeOf(id, 'head'))
      frames(120)
      play.woundsOf(id)!.set('both_arms_grave')
      // (a guard at the face: the trunk is open)
      dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
      frames(30)
      standAt(id, from, placeOf(id, 'head'))
      frames(1)
      const { health } = play.fightVitals('player')!.state, { playerTaken } = play.fight.kicks
      let last = { ...bodyOf(id) }, most = 0, hasReacted = false
      frames(900, () => {
        const now = bodyOf(id)
        most = Math.max(most, Math.hypot(now.x - last.x, now.z - last.z))
        last = { ...now }
        hasReacted ||= play.fight.kicks.playerTaken > playerTaken
        return hasReacted
      })
      window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
      expect(hasReacted, 'its kick gets there').toBe(true)
      expect(play.npcOf(id)!.lastBlow, 'no punch').toBeNull()
      expect(play.fightVitals('player')!.state.health).toBeLessThan(health)
      expect(most, 'metres in a frame').toBeLessThan(STEP_JUMP)
    }, 170_000)

    it.each(['jab', 'punch_right', 'shove_two_hands'])('the player with no arm presses %s against it: the kick lands', async (asked) => {
      const { play, frames, standAt, placeOf, avatar } = await openPunchBench({ perTest: true })
      play.cast(id, 'untrained')
      frames(60)
      play.setWound('wound_player', 'both_arms_grave')
      standAt(id, 0.65, placeOf(id, 'chest'))
      frames(10)
      const { landed } = play.fight.kicks
      expect(play.act(asked)).toBe(true)
      expect(pure.isKickClip(avatar().fight.strike!)).toBe(true)
      frames(120)
      expect(play.fight.kicks.landed).toBeGreaterThan(landed)
    }, 170_000)
  })
}
