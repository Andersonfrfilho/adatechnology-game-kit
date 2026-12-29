import { describe, expect, it } from 'vitest'

import { openPlayerClinch } from './helpers/player-clinch-bench'

/** Any key lets the player out of somebody's arms: a blow or a step back. */
describe('the player held lets itself out', { timeout: 170_000 }, () => {
  it.each(['first', 'third'] as const)('in the %s person a punch, a kick, a shove or walking back frees the player at once, and it fights on', async (mode) => {
    const { play, untilHeld, untilFree, key, button, distance, frames } = await openPlayerClinch(mode)
    const id = 'average_f'
    const ways: Record<string, () => void> = {
      punch: () => {
        button('mousedown', 0)
        window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }))
      },
      kick: () => key('KeyK'),
      shove: () => void play.shove(),
      back: () => key('KeyS'),
    }
    const took: Record<string, number> = {}
    for (const [name, press] of Object.entries(ways)) {
      expect(untilHeld(id), name).toBe(true)
      const health = play.fightVitals(id)!.state.health
      frames(20)
      press()
      took[name] = untilFree(id, 200) / 60
      key('KeyS', 'keyup')
      if (name === 'kick') expect(play.fightVitals(id)!.state.health).toBeLessThan(health)
      expect(distance(id), name).toBeGreaterThan(0.85)
      // its own at once: it strikes though it still turns back to the way it looks
      expect(play.act('jab'), name).toBe(true)
      play.fightVitals(id)!.reset()
      frames(60)
    }
    console.log(mode, 'seconds to be free', took)
    for (const seconds of Object.values(took)) expect(seconds).toBeLessThan(1.8)
    // and throws again
    expect(play.act('jab')).toBe(true)
  })
})
