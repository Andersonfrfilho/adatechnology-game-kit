/**
 * Varredura do grupo K (docs/checklist-ajustes.md §0; regras §11, §12): toda peça do catálogo da casa com alvenaria desenhada (tijolo, pedra, bloco de concreto: lareira,
 * churrasqueira, bancada gourmet, poço, fogueira, fonte, pilar do quadro de luz...). O que se confere vale para a classe, não para a peça:
 * - tijolo é o tijolo padrão do SDK de alvenaria (os fechamentos são tijolos cortados), nunca uma laje de várias fiadas fundida num tijolo só;
 * - as fiadas são niveladas e amarradas (junta vertical não cai sobre a da fiada de cima);
 * - toda parte chega ao chão por partes que se tocam e é ligada às outras por juntas.
 */
import { describe, expect, it } from 'vitest'

import { BRICK_SIZE, HOUSEHOLD_TYPES, createHouseholdAssemblies } from '../../src'

const assemblies = createHouseholdAssemblies()

const MASONRY_MATERIALS = new Set(['brick', 'stone', 'concrete', 'adobe', 'ceramic_tile'])
const SIZE_TOLERANCE = 1.15
const SAME_PLANE = 0.002
const TOUCH = 0.01
/** What is not a brick is a hearth, a cap, the lining panels or a tile: a handful of pieces, a small share of the masonry. */
const MOST_SLABS = 16
const SLAB_SHARE = 0.25
const MIN_COURSE_BRICKS = 4
const STANDARD_SIDES = [...BRICK_SIZE].sort((a, b) => a - b)

interface Box {
  readonly id: string
  readonly material: string
  readonly min: readonly number[]
  readonly max: readonly number[]
}

const boxesOf = (type: string): Box[] => assemblies.assemble('pt-BR', type).destructible.parts.map((part) => {
  const size = (part.shape as { size?: number[] }).size ?? [0, 0, 0]
  return { id: part.id, material: part.material, min: part.position.map((v, k) => v - size[k]! / 2), max: part.position.map((v, k) => v + size[k]! / 2) }
})

const sizeOf = (box: Box): number[] => box.max.map((value, k) => value - box.min[k]!)
const gapBetween = (a: Box, b: Box): number => Math.max(0, ...[0, 1, 2].map((k) => Math.max(a.min[k]! - b.max[k]!, b.min[k]! - a.max[k]!)))
const overlapsInPlan = (a: Box, b: Box): boolean => [0, 2].every((k) => Math.min(a.max[k]!, b.max[k]!) - Math.max(a.min[k]!, b.min[k]!) > SAME_PLANE)
const isBrickSized = (box: Box): boolean => sizeOf(box).sort((a, b) => a - b).every((side, k) => side <= STANDARD_SIDES[k]! * SIZE_TOLERANCE)
const isCourseBrick = (box: Box): boolean => isBrickSized(box) && Math.abs(sizeOf(box)[1]! - BRICK_SIZE[1]) <= BRICK_SIZE[1] * (SIZE_TOLERANCE - 1)

const masonryTypes = HOUSEHOLD_TYPES.filter((type) => boxesOf(type).some((box) => MASONRY_MATERIALS.has(box.material)))
const brickTypes = masonryTypes.filter((type) => boxesOf(type).some((box) => box.material === 'brick'))

describe('grupo K: a alvenaria do catálogo da casa', () => {
  it('há peças de alvenaria no catálogo', () => {
    expect(masonryTypes.length).toBeGreaterThan(4)
    expect(brickTypes.length).toBeGreaterThan(2)
  })

  it('todo tijolo é o tijolo padrão, em fiadas niveladas e amarradas', () => {
    const wrong: string[] = []
    for (const type of brickTypes) {
      const masonry = boxesOf(type).filter((box) => box.material === 'brick')
      const bricks = masonry.filter(isCourseBrick)
      const slabs = masonry.filter((box) => !isBrickSized(box))
      const volume = (box: Box): number => sizeOf(box).reduce((product, side) => product * side, 1)
      const share = slabs.reduce((sum, box) => sum + volume(box), 0) / masonry.reduce((sum, box) => sum + volume(box), 0)
      if (slabs.length > MOST_SLABS || share > SLAB_SHARE) wrong.push(`${type}: ${slabs.length} peças que não são tijolo (${(share * 100).toFixed(0)}% da alvenaria): ${slabs.slice(0, 4).map((box) => box.id).join(', ')}`)
      const planes = (box: Box): number => bricks.filter((other) => Math.abs(other.min[1]! - box.min[1]!) < SAME_PLANE).length
      for (const box of bricks.filter((one) => planes(one) < MIN_COURSE_BRICKS)) wrong.push(`${type}: ${box.id} sozinho na fiada`)
      for (const [index, a] of bricks.entries()) {
        for (const b of bricks.slice(index + 1)) {
          if (!overlapsInPlan(a, b)) continue
          const sameCourse = Math.abs(a.min[1]! - b.min[1]!) < SAME_PLANE && Math.abs(a.max[1]! - b.max[1]!) < SAME_PLANE
          const stacked = a.max[1]! <= b.min[1]! + SAME_PLANE || b.max[1]! <= a.min[1]! + SAME_PLANE
          if (!sameCourse && !stacked) wrong.push(`${type}: ${a.id} e ${b.id} em fiadas tortas`)
        }
      }
    }
    expect(wrong, `${wrong.length}:\n${wrong.slice(0, 40).join('\n')}`).toEqual([])
  })

  it('toda parte da alvenaria chega ao chão por partes que se tocam e é ligada às outras por juntas', () => {
    const wrong: string[] = []
    for (const type of masonryTypes) {
      const boxes = boxesOf(type)
      const reached = new Set(boxes.filter((box) => box.min[1]! <= TOUCH).map((box) => box.id))
      for (let grew = true; grew; ) {
        grew = false
        for (const box of boxes) {
          if (reached.has(box.id) || !boxes.some((other) => reached.has(other.id) && gapBetween(box, other) <= TOUCH)) continue
          reached.add(box.id)
          grew = true
        }
      }
      const apart = boxes.filter((box) => MASONRY_MATERIALS.has(box.material) && !reached.has(box.id)).map((box) => box.id)
      if (apart.length > 0) wrong.push(`${type}: ${apart.length} parte(s) não chegam ao chão pelo toque (${apart.slice(0, 4).join(', ')})`)
      const { parts, joints } = assemblies.assemble('pt-BR', type).destructible
      const joined = new Set([parts[0]!.id])
      for (let grew = true; grew; ) {
        grew = false
        for (const joint of joints) {
          if (joined.has(joint.a) === joined.has(joint.b)) continue
          joined.add(joint.a)
          joined.add(joint.b)
          grew = true
        }
      }
      const loose = parts.filter((part) => !joined.has(part.id)).map((part) => part.id)
      if (loose.length > 0) wrong.push(`${type}: ${loose.length} parte(s) sem junta (${loose.slice(0, 4).join(', ')})`)
    }
    expect(wrong, `${wrong.length}:\n${wrong.join('\n')}`).toEqual([])
  })
})
