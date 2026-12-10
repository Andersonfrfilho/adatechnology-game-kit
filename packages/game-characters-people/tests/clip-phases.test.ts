import { describe, expect, it } from 'vitest'

import { ATTACK_CLIPS, clipPhases, phasesOfClip } from '../src'

const label = (event: { readonly data?: unknown }): string | undefined => (event.data as { readonly label?: string } | undefined)?.label

describe('clipPhases: the strike, impact and recover of an attack clip, read from its own events', () => {
  for (const clip of ATTACK_CLIPS) {
    const events = clip.events ?? []
    const at = (wanted: string): number | undefined => events.find((event) => label(event) === `attack_clip.phase.${wanted}`)?.t
    const impact = events.find((event) => event.type === 'impact')?.t
    const strike = at('strike')
    const recover = at('recover')
    if (strike === undefined || impact === undefined || recover === undefined) {
      it(`${clip.id} has no blow phases`, () => expect(clipPhases(clip.id)).toBeNull())
      continue
    }
    it(`${clip.id}: equals its events`, () => {
      expect(clipPhases(clip.id)).toEqual({ strike, impact, recover })
      expect(phasesOfClip(clip)).toEqual({ strike, impact, recover })
    })
  }

  it('an unknown clip has none', () => expect(clipPhases('no_such_clip')).toBeNull())

  it('every melee family clip has them in order', () => {
    for (const id of ['knife_slash', 'knife_stab', 'bat_swing', 'shovel_swing']) {
      const phases = clipPhases(id)
      expect(phases, id).not.toBeNull()
      expect(phases!.strike).toBeLessThan(phases!.impact)
      expect(phases!.impact).toBeLessThan(phases!.recover)
    }
  })
})
