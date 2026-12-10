/**
 * Varredura do grupo L (vestir): todo item que se veste (roupa, calçado, chapéu, óculos, luva, bolsa de corpo) tem um uso que o leva à parte do corpo
 * onde se usa e termina com a peça vestida ('dress'); o uso do calçado desce até o pé. A falha lista cada item afetado.
 */
import { describe, expect, it } from 'vitest'
import { HAND_USES, handUseStoops, wearClipOf } from '@adatechnology/game-items'

import { GOODS_ITEMS, goodsItemUse } from '../../src'

type Row = (typeof GOODS_ITEMS)[number] & { readonly kind: string; readonly tags?: readonly string[] }
const WEARABLES = (GOODS_ITEMS as readonly Row[]).filter((item) => item.kind === 'clothing' || (item.kind === 'bag' && (item.tags ?? []).includes('worn')))
const EXPECTED: Record<string, string> = { feet: 'wear_feet', head: 'wear_head', eyes: 'wear_eyes', hands: 'wear_hands', legs: 'wear_legs' }

describe('grupo L: tudo que se veste termina vestido, na parte do corpo certa', () => {
  it('o uso de cada peça é o da parte do corpo que ela cobre', () => {
    const wrong: string[] = []
    for (const item of WEARABLES) {
      const slots = ((item as { protection?: { slots: string[] } }).protection?.slots ?? []) as string[]
      const expected = item.kind === 'bag' ? 'wear_back' : slots.length === 1 ? (EXPECTED[slots[0]!] ?? 'wear') : 'wear'
      const clip = goodsItemUse(item)?.clip
      if (clip !== expected || wearClipOf(item) !== expected) wrong.push(`${item.id}: uso ${clip}, devia ${expected}`)
    }
    expect(WEARABLES.length).toBeGreaterThan(20)
    expect(wrong, `${wrong.length} de ${WEARABLES.length} peças com o uso errado:\n${wrong.join('\n')}`).toEqual([])
  })

  it('todo uso de vestir termina com a peça posta e a mão de volta ao repouso', () => {
    const wearIds = new Set(WEARABLES.map((item) => goodsItemUse(item)?.clip))
    const wrong: string[] = []
    for (const id of wearIds) {
      const use = HAND_USES.find((candidate) => candidate.id === id)
      if (!use) wrong.push(`${id}: sem animação`)
      else if (!use.keys.some((key) => key.action === 'dress')) wrong.push(`${id}: não termina com a peça vestida (sem 'dress')`)
    }
    expect(wrong, wrong.join('\n')).toEqual([])
  })

  it('o calçado desce até o pé e o corpo se abaixa', () => {
    const feet = HAND_USES.find((use) => use.id === 'wear_feet')
    expect(feet && handUseStoops(feet)).toBe(true)
  })
})
