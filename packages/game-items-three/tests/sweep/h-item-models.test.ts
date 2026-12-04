/**
 * Varredura do grupo H (docs/checklist-ajustes.md §0, §9.3: forma genérica). Um item sem modelo próprio é desenhado com a forma simples da categoria
 * (`standIn`): a lata de tinta vira a lata genérica, a taça vira copo, o sabão em pó e a caixa de prendedores viram caixa lisa. Todo item do catálogo
 * tem o modelo dele. A falha lista cada item e a forma genérica que ele usa.
 */
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildItem } from '../../src'

describe('grupo H: todo item do catálogo tem modelo próprio', () => {
  it('nenhum item usa a forma genérica', () => {
    const wrong: string[] = []
    for (const item of GOODS_ITEMS) {
      const built = buildItem(THREE, { id: item.id, category: item.category, size: item.size as [number, number, number], ...(item.model ? { model: item.model } : {}), ...((item as { shape?: string }).shape ? { shape: (item as { shape?: string }).shape } : {}) })
      if (built.kind !== 'model') wrong.push(`${item.id} (forma genérica ${(item as { shape?: string }).shape ?? '?'})`)
    }
    expect(wrong, `${wrong.length} de ${GOODS_ITEMS.length} itens com forma genérica:\n${wrong.join('\n')}`).toEqual([])
  })
})
