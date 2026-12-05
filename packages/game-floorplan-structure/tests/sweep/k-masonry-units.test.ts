/**
 * Varredura do grupo K (docs/checklist-ajustes.md §0; regras §11, §12): toda parede de alvenaria que o SDK assenta em unidades (tijolo, bloco cerâmico, bloco de concreto), em
 * todo modelo de planta do catálogo. A unidade é a do catálogo de alvenaria (o comprimento e a altura dela, com a junta; fechamentos são cortes), nunca uma laje de várias fiadas
 * fundida numa unidade só; as fiadas são niveladas (duas unidades uma sobre a outra estão na mesma fiada ou empilhadas, nunca tortas); e toda unidade chega ao chão
 * pelas juntas do SDK.
 */
import { describe, expect, it } from 'vitest'

import { getMasonryUnit, toDestructibleSpec } from '../../src'
import { engine, TOWER_TEMPLATES } from '../support'
import type { StructuredResult } from '../../src'

/** A unit with its mortar joint, and how far a laid unit may stretch past it (a course closed to the height of the wall). */
const JOINT = 0.015
const STRETCH = 1.2
const SAME_PLANE = 0.003
const SEEDS = [1, 2, 3]
const UNIT_ID = /_u\d+_\d+$/

interface Laid {
  readonly id: string
  readonly min: readonly number[]
  readonly max: readonly number[]
}

const templates = engine.listTemplates().map((entry: string | { id: string }) => (typeof entry === 'string' ? entry : entry.id)).filter((id: string) => !TOWER_TEMPLATES.includes(id))

describe('grupo K: a alvenaria em unidades das paredes de todo modelo de planta', () => {
  it('toda unidade é a do catálogo de alvenaria, em fiadas niveladas, e chega ao chão pelas juntas', () => {
    const wrong: string[] = []
    let laidCount = 0
    for (const [template, seed] of templates.flatMap((id: string) => SEEDS.map((one) => [id, one] as const))) {
      const generated = engine.generate(template, { seed, state: 'normal' }) as StructuredResult
      const unitId = generated.structure.construction.walls.unit
      if (!unitId) continue
      const unit = getMasonryUnit(unitId)
      const spec = toDestructibleSpec(generated.structure, { wallDetail: 'units', slabPanels: false })
      const laid: Laid[] = spec.parts.filter((part) => UNIT_ID.test(part.id) && part.shape.kind === 'box').map((part) => {
        const size = (part.shape as { size: number[] }).size
        return { id: part.id, min: part.position.map((v, k) => v - size[k]! / 2), max: part.position.map((v, k) => v + size[k]! / 2) }
      })
      laidCount += laid.length
      const along = (box: Laid): number => Math.max(box.max[0]! - box.min[0]!, box.max[2]! - box.min[2]!)
      const tall = laid.filter((box) => box.max[1]! - box.min[1]! > (unit.height + JOINT) * STRETCH)
      const long = laid.filter((box) => along(box) > (unit.length + JOINT) * STRETCH)
      if (tall.length > 0) wrong.push(`${template} (seed ${seed}): ${tall.length} unidade(s) com várias fiadas numa só (${tall.slice(0, 3).map((box) => `${box.id} ${(box.max[1]! - box.min[1]!).toFixed(2)} m`).join(', ')})`)
      if (long.length > 0) wrong.push(`${template} (seed ${seed}): ${long.length} unidade(s) mais longas que o ${unit.id} (${long.slice(0, 3).map((box) => `${box.id} ${along(box).toFixed(2)} m`).join(', ')})`)
      const wallOf = (box: Laid): string => box.id.replace(/_u\d+_\d+$/, '')
      const byWall = new Map<string, Laid[]>()
      for (const box of laid) byWall.set(wallOf(box), [...(byWall.get(wallOf(box)) ?? []), box])
      let askew = 0
      for (const units of byWall.values()) {
        for (const [index, a] of units.entries()) {
          for (const b of units.slice(index + 1)) {
            const overlapInPlan = [0, 2].every((k) => Math.min(a.max[k]!, b.max[k]!) - Math.max(a.min[k]!, b.min[k]!) > SAME_PLANE)
            if (!overlapInPlan) continue
            const sameCourse = Math.abs(a.min[1]! - b.min[1]!) < SAME_PLANE && Math.abs(a.max[1]! - b.max[1]!) < SAME_PLANE
            const stacked = a.max[1]! <= b.min[1]! + SAME_PLANE || b.max[1]! <= a.min[1]! + SAME_PLANE
            if (!sameCourse && !stacked) askew++
          }
        }
      }
      if (askew > 0) wrong.push(`${template} (seed ${seed}): ${askew} par(es) de unidades em fiadas tortas`)
      const reached = new Set(['ground'])
      for (let grew = true; grew; ) {
        grew = false
        for (const joint of spec.joints ?? []) {
          if (reached.has(joint.a) === reached.has(joint.b)) continue
          reached.add(joint.a)
          reached.add(joint.b)
          grew = true
        }
      }
      const apart = laid.filter((box) => !reached.has(box.id))
      if (apart.length > 0) wrong.push(`${template} (seed ${seed}): ${apart.length} unidade(s) não chegam ao chão pelas juntas (${apart.slice(0, 3).map((box) => box.id).join(', ')})`)
    }
    expect(laidCount, 'unidades assentadas').toBeGreaterThan(1000)
    expect(wrong, `${wrong.length}:\n${wrong.join('\n')}`).toEqual([])
  }, 600_000)
})
