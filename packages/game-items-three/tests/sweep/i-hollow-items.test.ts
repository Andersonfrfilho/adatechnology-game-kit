/**
 * Varredura do grupo I (docs/checklist-ajustes.md §0, §9.3: balde sem profundidade). Todo item que guarda algo dentro (balde, panela, frigideira, copo,
 * taça, tigela, pote, galão, botijão, caixa térmica, regador, todo item com líquido) é casca: desenhado como destrutível, o corpo dele é oco
 * (`userData.hollow`). A falha lista cada item maciço.
 */
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildItem } from '../../src'

type Row = (typeof GOODS_ITEMS)[number] & { readonly shape?: string; readonly fluid?: unknown }
const VESSEL_SHAPES = new Set(['cup', 'jar'])
const VESSEL_IDS = /bucket|(^|_)pot$|skillet|cooler|watering_can|jug|jerrycan|(^|_)glass$|mug|bowl|cylinder|cartridge/

describe('grupo I: todo item que guarda algo é oco', () => {
  it('o corpo de todo recipiente, desenhado como destrutível, é oco', () => {
    const wrong: string[] = []
    const vessels = (GOODS_ITEMS as readonly Row[]).filter((item) => VESSEL_SHAPES.has(item.shape ?? '') || VESSEL_IDS.test(item.id) || item.fluid !== undefined)
    for (const item of vessels) {
      const root = buildItem(THREE, item as Parameters<typeof buildItem>[1], { destructible: true }).root
      let hollow = false
      root.traverse((node) => {
        if (node.userData.hollow) hollow = true
      })
      if (!hollow) wrong.push(`${item.id} (${item.model ? `modelo ${item.model}` : `forma ${item.shape}`})`)
    }
    expect(wrong, `${wrong.length} de ${vessels.length} recipientes maciços:\n${wrong.join('\n')}`).toEqual([])
  })
})
