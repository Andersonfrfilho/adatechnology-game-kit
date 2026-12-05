/**
 * Varredura do grupo L (interior chapado ou maciço). Todo eletrodoméstico ou móvel da casa que guarda coisa dentro (`container` do objeto) tem o vão oco: o centro
 * do volume do recipiente não cai dentro de nenhuma peça fixa. A falha lista cada tipo e a peça que enche o vão.
 */
import { describe, expect, it } from 'vitest'
import type { Primitive } from '@adatechnology/game-props3d'

import { build, pack } from '../helpers'

type Container = { readonly id: string; readonly volume: { readonly center: readonly number[] } }

/** A panel thinner than this (a shelf, a rack, a floor board) does not fill a vão: it divides it. */
const SHELF_THICKNESS = 0.05

function holds(primitive: Primitive, point: readonly [number, number, number]): boolean {
  const [x, y, z] = point
  if (primitive.kind === 'cylinder') {
    const lyingAlongZ = Math.abs(primitive.rx - Math.PI / 2) < 1e-6
    if (lyingAlongZ) return (x - primitive.x) ** 2 + (y - primitive.y) ** 2 <= primitive.r ** 2 && Math.abs(z - primitive.z) <= primitive.h / 2
    return (x - primitive.x) ** 2 + (z - primitive.z) ** 2 <= primitive.r ** 2 && y >= primitive.y && y <= primitive.y + primitive.h
  }
  if (primitive.kind !== 'box' || primitive.rz !== 0) return false
  if (Math.min(primitive.w, primitive.h, primitive.d) < SHELF_THICKNESS) return false
  return Math.abs(x - primitive.x) <= primitive.w / 2 && y >= primitive.y && y <= primitive.y + primitive.h && Math.abs(z - primitive.z) <= primitive.d / 2
}

describe('grupo L: o vão de todo recipiente da casa é oco', () => {
  it('o centro do volume de cada recipiente não está dentro de uma peça fixa', () => {
    const wrong: string[] = []
    let checked = 0
    for (const type of pack().types) {
      const built = build(type.id)
      const containers = ((built.spec as unknown as { containers?: readonly Container[] }).containers ?? [])
      for (const container of containers) {
        checked++
        const centre = container.volume.center as [number, number, number]
        const filling = built.rec.primitives.filter((primitive) => holds(primitive, centre))
        if (filling.length > 0) wrong.push(`${type.id}/${container.id}: o vão está cheio (${filling.map((primitive) => primitive.kind).join(', ')})`)
      }
    }
    expect(checked).toBeGreaterThan(10)
    expect(wrong, `${wrong.length} de ${checked} recipientes maciços por dentro:\n${wrong.join('\n')}`).toEqual([])
  })
})
