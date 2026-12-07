/**
 * Varredura: toda peça dos móveis da planta que fica solta no chão e que uma pessoa não levanta (mesa gourmet, mesa de jantar, estante) é empurrada (E), como os
 * móveis da casa (`TestableItem.pushable`); a peça presa (na parede, no chão) e a que vai na mão não. Antes, nenhum item de `furnitureItems` era empurrável: a mesa
 * gourmet e as demais mesas "não interagiam" (pesadas demais para a mão e sem empurrão).
 */
import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import { liftCheckFor } from '@adatechnology/game-player'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { PLAN_FURNITURE_WITHOUT_USE, furnitureSpec } from '../../src'
import { pieceMassKg } from '../../src/furniture/spec'
import { furnitureItems } from '../../src/test-area/furniture-items'
import { fakeDocument } from '../helpers/fake-document'

const catalog = defaultFurnitureCatalog()

const tryBuild = (type: string): { pushable: boolean; fixed: boolean; liftable: boolean } | null => {
  const entry = catalog.find((candidate) => candidate.type === type)
  if (!entry) return null
  try {
    const [item] = furnitureItems({ types: [type], catalog, document: fakeDocument as never, nameOf: (name) => name })
    if (!item) return null
    item.build(THREE)
    const made = furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog, document: fakeDocument as never, options: { chairs: false } })
    const massKg = pieceMassKg(made.spec)
    return { pushable: item.pushable === true, fixed: made.fixed, liftable: liftCheckFor({ massKg, size: [made.size.w, made.size.d, made.size.h] }).verdict === 'ok' }
  } catch {
    return null
  }
}

describe('móveis da planta: o que fica no chão e não se levanta é empurrado', () => {
  it('toda mesa que o catálogo diz que se empurra é empurrável na sala', () => {
    const pushedByUse = Object.entries(PLAN_FURNITURE_WITHOUT_USE).filter(([, why]) => /pushed/.test(why)).map(([type]) => type)
    const wrong: string[] = []
    let checked = 0
    for (const type of pushedByUse) {
      const built = tryBuild(type)
      if (!built || built.fixed || built.liftable) continue
      checked++
      if (!built.pushable) wrong.push(type)
    }
    expect(checked).toBeGreaterThanOrEqual(5)
    expect(wrong, `não se empurram: ${wrong.join(', ')}`).toEqual([])
  })

  it('em todo o catálogo, empurrável é exatamente o solto que não se levanta', () => {
    const wrong: string[] = []
    let pushed = 0
    for (const entry of catalog) {
      const built = tryBuild(entry.type)
      if (!built) continue
      const expected = !built.fixed && !built.liftable
      if (expected) pushed++
      if (built.pushable !== expected) wrong.push(`${entry.type}: pushable ${built.pushable}, fixed ${built.fixed}, liftable ${built.liftable}`)
    }
    expect(pushed).toBeGreaterThan(10)
    expect(wrong).toEqual([])
  })
})
