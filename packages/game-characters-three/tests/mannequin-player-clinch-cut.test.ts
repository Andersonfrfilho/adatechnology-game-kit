import { describe, expect, it } from 'vitest'

import { openPlayerClinch } from './helpers/player-clinch-bench'

/** A hand gone, a long frame, a bout or the way out of the mode in the middle of a clinch of the player: nobody stays held. */
const ID = 'average_f'
type Opened = Awaited<ReturnType<typeof openPlayerClinch>>
/** How the clinch ends a frame after what cut it (it ends by itself too: only `release` is the cut's). */
const endingOf = (play: Opened['play'], frames: Opened['frames']) => (): string | undefined => {
  frames(1)
  return play.npcOf(ID)!.clinch?.ending
}

describe('the clinch of the player let go of', { timeout: 170_000 }, () => {
  it('by a long frame, a gun drawn or a hand wounded, in under 1.8 s; a body without a hand grabs nobody', async () => {
    const { play, room, frames, untilHeld, untilFree } = await openPlayerClinch('third')
    const endsBy = endingOf(play, frames)
    expect(untilHeld(ID)).toBe(true)
    frames(45)
    room.update(1.5)
    expect(untilFree(ID, 108)).toBeLessThan(108)
    expect(untilHeld(ID)).toBe(true)
    frames(20)
    room.setAvatarState({ armed: true })
    expect(endsBy()).toBe('release')
    expect(untilFree(ID, 108)).toBeLessThan(108)
    room.setAvatarState({ armed: null })
    expect(untilHeld(ID)).toBe(true)
    frames(20)
    const wounds = play.woundsOf(ID)!
    for (let n = 0; n < 12 && wounds.capabilities.hands.R.canHold; n++) wounds.blow('forearmR', 1)
    expect(wounds.capabilities.hands.R.canHold).toBe(false)
    expect(endsBy()).toBe('release')
    expect(untilFree(ID, 108)).toBeLessThan(108)
    expect(untilHeld(ID)).toBe(false)
  })

  it('by somebody else running into the player, a bout that takes the body or the way out of the mode: entered again, the player is its own', async () => {
    const { play, frames, untilHeld, untilFree, clinching } = await openPlayerClinch('first')
    const endsBy = endingOf(play, frames)
    expect(untilHeld(ID)).toBe(true)
    frames(30)
// (a brush only turns its trunk: the first push that makes it step out)
    let kind: string | null = null
    for (let energy = 0.12; energy < 1 && kind !== 'stagger' && kind !== 'fall'; energy += 0.04) kind = play.pushPlayer({ away: [1, 0], energy, cause: 'bump', balance: { base: 'standing', tiredness: 0 }, give: 1 })
    expect(kind).toBe('stagger')
    expect(endsBy()).toBe('release')
    expect(untilFree(ID, 108)).toBeLessThan(108)
    frames(120)
    expect(untilHeld(ID)).toBe(true)
    // (soon: this clinch may have been on for a while, and it must not have come to its own end)
    frames(5)
    expect(play.npcOf(ID)!.clinch?.phase).toBe('hold')
    expect(play.toggleBout()).toBeTruthy()
    // (it begins once the clips asked for are solved, off the frame)
    let ending: string | undefined
    for (let i = 0; i < 60 && !play.bout; i++) {
      await new Promise((resolve) => setTimeout(resolve, 20))
      ending = endsBy()
    }
    expect(play.bout).not.toBeNull()
    expect(ending).toBe('release')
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
