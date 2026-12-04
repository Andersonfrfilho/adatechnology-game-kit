/**
 * Varredura do grupo C (docs/checklist-ajustes.md §0, §8.1, §9.2: ação que o menu não oferece). Percorre todo o catálogo de móveis da casa:
 * - todo lixo do catálogo de itens cabe em todo recipiente onde se joga coisa fora (`put_in`);
 * - todo móvel com boca de fogo deixa pôr sobre ela a panela que está na mão;
 * A falha lista cada móvel (e cada item) afetado.
 */
import { describe, expect, it } from 'vitest'
import { fitsInVolume } from '@adatechnology/game-interactables'
import type { ObjectSpec } from '@adatechnology/game-interactables'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'

import { HOUSEHOLD_TYPES } from '../../src'
import { build } from '../helpers'

const specs: { type: string; spec: ObjectSpec }[] = HOUSEHOLD_TYPES.map((type) => ({ type, spec: build(type).spec }))
const TRASH = GOODS_ITEMS.filter((item) => (item.tags ?? []).includes('trash'))

describe('grupo C: o menu oferece o que se faz com o item na mão', () => {
  it('todo lixo do catálogo cabe em todo recipiente de jogar fora', () => {
    const wrong: string[] = []
    let bins = 0
    for (const { type, spec } of specs) {
      for (const use of spec.uses ?? []) {
        if (use.do !== 'put_in' || use.id !== 'throw') continue
        bins++
        const container = spec.containers?.find((c) => c.id === use.container)
        if (!container) {
          wrong.push(`${type}: recipiente ${use.container} não existe`)
          continue
        }
        for (const item of TRASH) if (!fitsInVolume(item.size, container.volume.half)) wrong.push(`${type}/${use.container}: ${item.id} (${item.size.join(' × ')} m) não cabe`)
      }
    }
    expect(bins).toBeGreaterThan(0)
    expect(wrong, `${wrong.length} combinações de lixo × lixeira que não cabem:\n${wrong.join('\n')}`).toEqual([])
  })

  it('todo móvel com boca de fogo aceita a panela da mão sobre a boca', () => {
    const wrong: string[] = []
    const withBurners = specs.filter(({ spec }) => (spec.burners?.length ?? 0) > 0)
    for (const { type, spec } of withBurners) {
      const putOn = (spec.uses ?? []).filter((use) => (use.do as string) === 'put_on')
      for (const burner of spec.burners ?? []) {
        if (!putOn.some((use) => (use as unknown as { burner?: string }).burner === burner.id)) wrong.push(`${type}: boca ${burner.id} sem "pôr a panela"`)
      }
    }
    expect(withBurners.length).toBeGreaterThan(0)
    expect(wrong, `${wrong.length} bocas de fogo sem a ação de pôr a panela da mão:\n${wrong.join('\n')}`).toEqual([])
  })
})
