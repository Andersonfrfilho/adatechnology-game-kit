import { describe, expect, it } from 'vitest'

import { mergeKitUseEffects } from '../src/build-use-effects'
import type { UseEffectRecord } from '../src/build-use-effects'

const GAME: UseEffectRecord[] = [
  { id: 'clean_wound', effect: 'clean_wound', consumes: true, items: ['alcohol_70'] },
  { id: 'toggle_light', effect: 'toggle_light', consumes: false, items: ['flashlight'] },
  { id: 'swap_bag', effect: 'swap_bag', consumes: true, category: ['bags'] },
]

describe('the use effects of the kit merged over the game', () => {
  it('adds params to an effect of the game and puts its own effects right after the one each names, in the order given', () => {
    const merged = mergeKitUseEffects(GAME, {
      params: { clean_wound: { clip: 'apply_dressing' } },
      added: [
        { after: 'clean_wound', effect: { id: 'wash', effect: 'wash', consumes: false, items: ['soap'] } },
        { after: 'toggle_light', effect: { id: 'ignite', effect: 'ignite', consumes: false, items: ['lighter'] } },
        { after: 'ignite', effect: { id: 'radio_call', effect: 'radio_call', consumes: false, items: ['portable_radio'] } },
      ],
    })
    expect(merged.map((record) => record.id)).toEqual(['clean_wound', 'wash', 'toggle_light', 'ignite', 'radio_call', 'swap_bag'])
    expect(merged[0]?.params).toEqual({ clip: 'apply_dressing' })
    expect(GAME[0]?.params).toBeUndefined()
  })

  it('replaces an effect of the game whole, keeping its place, before the params are merged', () => {
    const merged = mergeKitUseEffects(GAME, { replaced: { swap_bag: { id: 'swap_bag', effect: 'swap_bag', consumes: true, items: ['backpack'] } }, params: { swap_bag: { clip: 'wear' } }, added: [] })
    expect(merged[2]).toEqual({ id: 'swap_bag', effect: 'swap_bag', consumes: true, items: ['backpack'], params: { clip: 'wear' } })
  })

  it('refuses an effect placed after one that does not exist', () => {
    expect(() => mergeKitUseEffects(GAME, { params: {}, added: [{ after: 'nothing', effect: { id: 'x', effect: 'x', consumes: false } }] })).toThrow(/not an effect/)
  })
})
