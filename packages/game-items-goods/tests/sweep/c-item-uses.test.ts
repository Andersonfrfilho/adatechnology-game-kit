/**
 * Varredura do grupo C (docs/checklist-ajustes.md §0, §9.2: ação ou animação de uso faltando). Percorre todo o catálogo de itens:
 * - todo item de um tipo que se usa com a mão tem o uso que o tipo pede (roupa e calçado: vestir; livro, carta e bilhete: ler; aparelho: ligar ou o uso dele,
 *   menos a fonte de energia, que se liga na tomada; bolsa que se veste: pôr no corpo);
 * - todo uso que um item toca tem animação (um uso de mão do game-items ou de líquido do game-fluids);
 * - o catálogo não tem falha conhecida (ingrediente que não entra em receita, arma sem modelo...): a lista de falhas aceitas vem vazia.
 * A falha lista cada item afetado.
 */
import { describe, expect, it } from 'vitest'
import { ITEM_USES } from '@adatechnology/game-fluids'
import { HAND_USES, wearClipOf } from '@adatechnology/game-items'

import { GOODS_ITEMS, checkGoodsItems, goodsItemUse } from '../../src'

type Row = (typeof GOODS_ITEMS)[number] & { readonly kind: string; readonly tags?: readonly string[] }
const ROWS = GOODS_ITEMS as readonly Row[]
const READABLE_TAGS = ['mail', 'letter', 'note', 'map', 'book', 'magazine', 'diary']

/** O uso que cada tipo pede: undefined quando o tipo aceita qualquer uso, contanto que tenha um. */
const expectedClip = (item: Row): string | null | undefined => {
  // clothing is put on where it is worn: shoes at the feet (`wear_feet`), the rest over the head (`wear`)
  if (item.kind === 'clothing') return wearClipOf(item)
  if (item.kind === 'book') return 'read'
  if (item.kind === 'collectible' && (item.tags ?? []).some((tag) => READABLE_TAGS.includes(tag))) return 'read'
  // a bag worn on the body is put on; one pushed or pulled (a cart, a suitcase) is not
  if (item.kind === 'bag') return (item.tags ?? []).includes('worn') ? wearClipOf(item) : null
  // a device is switched on by hand; a source of power (a battery, a charger) is plugged, not used in the hand
  if (item.kind === 'electronics') return (item.tags ?? []).includes('power_source') ? null : undefined
  return null
}

describe('grupo C: todo item tem a ação que o tipo dele pede', () => {
  it('roupa veste, carta e livro leem, aparelho e bolsa têm uso', () => {
    const wrong: string[] = []
    let checked = 0
    for (const item of ROWS) {
      const expected = expectedClip(item)
      if (expected === null) continue
      checked++
      const clip = goodsItemUse(item)?.clip
      if (clip === undefined) wrong.push(`${item.id} (${item.kind}): sem uso${expected ? `, devia ${expected}` : ''}`)
      else if (expected && clip !== expected) wrong.push(`${item.id} (${item.kind}): uso ${clip}, devia ${expected}`)
    }
    expect(wrong, `${wrong.length} de ${checked} itens sem a ação do tipo:\n${wrong.join('\n')}`).toEqual([])
  })

  it('todo uso de item tem animação', () => {
    const animated = new Set([...HAND_USES.map((use) => use.id), ...ITEM_USES.map((use) => use.id)])
    const wrong: string[] = []
    for (const item of ROWS) {
      const clip = goodsItemUse(item)?.clip
      if (clip !== undefined && !animated.has(clip)) wrong.push(`${item.id}: uso ${clip} sem animação`)
    }
    expect(wrong, `${wrong.length} itens com uso sem animação:\n${wrong.join('\n')}`).toEqual([])
  })

  it('o catálogo não tem falha conhecida (lista de falhas aceitas vazia)', () => {
    const report = checkGoodsItems({ allow: {} })
    expect(report.problems, `${report.problems.length} falhas no catálogo:\n${report.problems.join('\n')}`).toEqual([])
  })
})
