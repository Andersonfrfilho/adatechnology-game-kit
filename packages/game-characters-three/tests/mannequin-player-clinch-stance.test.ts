import { describe, expect, it } from 'vitest'

import { openPlayerClinch } from './helpers/player-clinch-bench'

const ID = 'average_f'

/** Only one that stands on both feet is taken in somebody's arms: the clinch has no posture for the others. */
describe('the player not standing', { timeout: 400_000 }, () => {
  it('crouched, nobody grabs it; up again, it is grabbed', async () => {
    const { play, room, frames, untilHeld } = await openPlayerClinch('third')
    room.setAvatarState({ crouch: true })
    frames(60)
    expect(play.avatar!.crouched).toBe(true)
    expect(untilHeld(ID)).toBe(false)
    room.setAvatarState({ crouch: false })
    frames(60)
    expect(play.avatar!.crouched).toBe(false)
    expect(untilHeld(ID)).toBe(true)
  })
})
