/**
 * Varredura do grupo L (menu com várias opções iguais). Todo objeto da casa com várias interações do mesmo tipo e do mesmo rótulo (as bocas do fogão, as portas e
 * gavetas de um armário, os assentos de um sofá) dá a cada uma um lugar diferente no menu: o nome de cada instância sai da posição dela. A falha lista cada objeto.
 */
import { describe, expect, it } from 'vitest'
import { burnerPlaces, burnerPlaceText, instancePlaces } from '@adatechnology/game-interactables'

import { build, pack } from '../helpers'

type Interaction = { readonly id: string; readonly label?: string; readonly pos: readonly [number, number, number]; readonly action: { readonly do: string; readonly burner?: string } }

describe('grupo L: cada instância de um menu tem nome próprio', () => {
  it('as opções do mesmo tipo e rótulo de um objeto se distinguem pelo lugar', () => {
    const wrong: string[] = []
    let groups = 0
    for (const type of pack().types) {
      const spec = build(type.id).spec as unknown as { interactions?: readonly Interaction[]; burners?: Parameters<typeof burnerPlaces>[0] }
      const interactions = spec.interactions ?? []
      const seen = new Set<string>()
      for (const first of interactions) {
        const key = `${first.action.do}|${first.label}`
        if (seen.has(key)) continue
        seen.add(key)
        const group = interactions.filter((other) => `${other.action.do}|${other.label}` === key)
        if (group.length < 2) continue
        groups++
        const names = first.action.do === 'toggle_burner' ? burnerPlaces(spec.burners ?? []) : instancePlaces(new Map(group.map((other) => [other.id, other.pos])))
        const texts = group.map((other) => burnerPlaceText(names.get(first.action.do === 'toggle_burner' ? (other.action.burner as string) : other.id), (word) => word))
        if (new Set(texts).size !== group.length || texts.some((text) => text === '')) wrong.push(`${type.id} ${key} x${group.length}: nomes ${JSON.stringify(texts)}`)
      }
    }
    expect(groups).toBeGreaterThan(8)
    expect(wrong, `${wrong.length} de ${groups} grupos de opções sem nomes distintos:\n${wrong.join('\n')}`).toEqual([])
  })
})
