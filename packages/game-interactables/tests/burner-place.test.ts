import { describe, expect, it } from 'vitest'
import type { BurnerSpec, ObjectSpec } from '../src'
import { burnerPlaces, burnerPlaceText } from '../src/burner-place'
import { origin, world } from './fixtures'

const hob = (id: string, x: number, z: number, y = 0.8): BurnerSpec => ({ id, pos: [x, y, z], fuel: 'auto', rate: 0.001 })

/** A stove: four burners at the corners of the top and an oven under it. */
const BURNERS: BurnerSpec[] = [hob('b1', -0.15, 0.1), hob('b2', 0.15, 0.1), hob('b3', -0.15, -0.1), hob('b4', 0.15, -0.1), hob('oven', 0, -0.05, 0.13)]

const stove: ObjectSpec = {
  type: 'stove',
  burners: BURNERS,
  interactions: BURNERS.map((burner) => ({ id: `use_${burner.id}`, pos: [0, 0.8, 0.3], action: { do: 'toggle_burner' as const, burner: burner.id }, label: 'prompt.stove_burner' })),
}

const strings = {
  en: { 'prompt.stove_burner.off': 'Light the burner', 'use.put_on': 'Put {item} on the burner', 'use.put_on.none': 'Put a pot on the burner', 'type.stove': 'stove' },
  'pt-BR': { 'prompt.stove_burner.off': 'Acender a boca', 'use.put_on.none': 'Pôr uma panela na boca', 'type.stove': 'fogão' },
}

describe('each burner of an object is named by where it stands', () => {
  it('names the corners of a top and the oven under it, from the front (+z) with the right at +x', () => {
    const places = burnerPlaces(BURNERS)
    const text = (id: string): string => burnerPlaceText(places.get(id), (word) => word.replace('burner.', ''))
    expect(text('b1')).toBe('front left')
    expect(text('b2')).toBe('front right')
    expect(text('b3')).toBe('back left')
    expect(text('b4')).toBe('back right')
    expect(text('oven')).toBe('lower')
  })

  it('leaves a burner alone on its object, and a single row or column, with only the words it needs', () => {
    expect(burnerPlaces([hob('only', 0, 0)]).size).toBe(0)
    const row = burnerPlaces([hob('a', -0.2, 0), hob('b', 0.2, 0)])
    expect(row.get('a')).toEqual({ side: 'left' })
    expect(row.get('b')).toEqual({ side: 'right' })
  })

  for (const [locale, light] of [['en', 'Light the burner'], ['pt-BR', 'Acender a boca']] as const) {
    it(`[${locale}] the prompts of the four burners are all different`, () => {
      const { w } = world({ locale, strings })
      w.add('s', stove, origin)
      const labels = w.interactables().filter((i) => i.kind === 'toggle_burner').map((i) => i.label)
      expect(labels).toHaveLength(5)
      expect(new Set(labels).size).toBe(5)
      for (const label of labels) expect(label.startsWith(light) || label.includes('(')).toBe(true)
    })
  }
})
