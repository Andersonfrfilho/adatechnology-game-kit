import { describe, expect, it } from 'vitest'

import { openPlayerClinch } from './helpers/player-clinch-bench'

/** A hand gone, a long frame, a bout or the way out of the mode in the middle of a clinch of the player: nobody stays held. */
const ID = 'average_f'

describe('the clinch of the player let go of', { timeout: 170_000 }, () => {
  it('by a long frame, a gun drawn or a hand wounded, in under 1.8 s; a body without a hand grabs nobody', async () => {
    const { play, room, frames, untilHeld, untilFree } = await openPlayerClinch('third')
    expect(untilHeld(ID)).toBe(true)
    frames(45)
    room.update(1.5)
    expect(untilFree(ID, 108)).toBeLessThan(108)
    expect(untilHeld(ID)).toBe(true)
    frames(20)
    room.setAvatarState({ armed: true })
    expect(untilFree(ID, 108)).toBeLessThan(108)
    room.setAvatarState({ armed: null })
    expect(untilHeld(ID)).toBe(true)
    frames(20)
    const wounds = play.woundsOf(ID)!
    for (let n = 0; n < 12 && wounds.capabilities.hands.R.canHold; n++) wounds.blow('forearmR', 1)
    expect(wounds.capabilities.hands.R.canHold).toBe(false)
    expect(untilFree(ID, 108)).toBeLessThan(108)
    expect(untilHeld(ID)).toBe(false)
  })

  it('by a bout that takes the body, or by the way out of the mode: entered again, the player is its own', async () => {
    const { play, frames, untilHeld, untilFree, clinching } = await openPlayerClinch('first')
    expect(untilHeld(ID)).toBe(true)
    frames(30)
    expect(play.toggleBout()).toBeTruthy()
    expect(untilFree(ID, 108)).toBeLessThan(108)
    play.toggleBout()
    frames(30)
    expect(untilHeld(ID)).toBe(true)
    frames(30)
    play.exit()
    frames(5)
    play.enter('average_m')
    frames(60)
    expect(clinching(ID)).toBe(false)
    expect(play.act('jab')).toBe(true)
  })
})
