import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import { createHouseholdAssemblies } from '@adatechnology/game-interactables-household'
import { createDestruction } from '@adatechnology/game-destruction'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../src'
import { fakeDocument } from './helpers/fake-document'
import { interactives } from './helpers/interactives'
import { THREE } from './helpers/houses'

const catalog = defaultFurnitureCatalog()
const assemblies = createHouseholdAssemblies()
/** The destruction spec of a piece: the household assembly for the well (CLAUDE.md §17), the furniture builder for the deck. */
const specOf = (type: string) => (type === 'well' ? { spec: assemblies.assemble('en', 'well').destructible } : furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog, document: fakeDocument, interactives }))

type Part = Pick<ReturnType<typeof specOf>['spec']['parts'][number], 'id' | 'material' | 'shape' | 'position' | 'solids'>
type Solid = { readonly center: readonly number[]; readonly size: readonly number[] }

/** The boxes a part collides by: the solids the builder drew, or its whole box. */
const solidsOf = (part: Part): Solid[] => {
  const at = part.position ?? [0, 0, 0]
  const boxes = part.solids ?? [{ center: [0, 0, 0], size: part.shape.kind === 'box' ? part.shape.size : [0, 0, 0] }]
  return boxes.map((solid) => ({ center: [at[0]! + solid.center[0]!, at[1]! + solid.center[1]!, at[2]! + solid.center[2]!], size: solid.size }))
}
const holds = (solid: Solid, point: readonly number[]): boolean => point.every((value, axis) => Math.abs(value - solid.center[axis]!) < solid.size[axis]! / 2)

/** Hits one part with a heavy blow until it breaks (at most `times`), then says which parts of the object are broken. */
function brokenAfterHit(type: string, partId: string): { readonly total: number; readonly broken: string[] } {
  const made = specOf(type)
  const world = createDestruction()
  const id = world.add(made.spec, { id: type })
  const part = made.spec.parts.find((one) => one.id === partId)!
  const at = part.position ?? [0, 0, 0]
  for (let n = 0; n < 60 && world.part(id, partId)?.status !== 'broken'; n++) {
    world.hitPart(id, partId, { type: 'blunt', point: [at[0]!, at[1]!, at[2]!], direction: [0, 0, -1], energy: 3000, radius: 0.05, source: 'test' })
    world.update(1 / 60)
  }
  const broken = made.spec.parts.filter((one) => world.part(id, one.id)?.status === 'broken').map((one) => one.id)
  return { total: made.spec.parts.length, broken }
}

describe('the well is a hollow curb of stone blocks round an open shaft', () => {
  const made = specOf('well')
  const stones = made.spec.parts.filter((part) => part.material === 'stone')

  it('has no solid in the shaft above the water, on its axis or at its corners', () => {
    const fixed = made.spec.parts.filter((part) => part.id !== 'bucket' && part.id !== 'rope')
    for (const y of [0.2, 0.5, 0.85]) {
      for (const [x, z] of [[0, 0], [0.25, 0.25], [-0.25, 0.25], [0.25, -0.25], [-0.25, -0.25], [0.3, 0], [0, -0.3]]) {
        const inside = fixed.filter((part) => solidsOf(part).some((solid) => holds(solid, [x!, y, z!])))
        expect(inside.map((part) => part.id), `(${x}, ${y}, ${z})`).toEqual([])
      }
    }
  })

  it('is many blocks, none the size of the ring', () => {
    expect(stones.length).toBeGreaterThanOrEqual(20)
    for (const stone of stones) expect(Math.max(...(stone.shape.kind === 'box' ? stone.shape.size : [9])), stone.id).toBeLessThan(0.8)
  })

  it('breaking a block loses that block, not the ring', () => {
    const block = stones.find((stone) => stone.shape.kind === 'box' && stone.shape.size[1] > 0.4)!
    const { total, broken } = brokenAfterHit('well', block.id)
    expect(broken).toContain(block.id)
    expect(broken.length).toBeLessThanOrEqual(3)
    expect(total - broken.length).toBeGreaterThan(total * 0.8)
  })
})

describe('the deck is planks on joists on posts', () => {
  const made = specOf('deck')
  const planks = made.spec.parts.filter((part) => part.material === 'wood_hard' && part.shape.kind === 'box' && part.shape.size[1] < 0.04 && part.shape.size[0] > 2 && part.shape.size[2] < 0.2)

  it('has a plank for each 18 cm of its depth (its board 3.6 cm of hardwood), laid on joists that stand on posts', () => {
    expect(planks.length).toBeGreaterThanOrEqual(10)
    const joints = made.spec.joints ?? []
    const joists = made.spec.parts.filter((part) => part.shape.kind === 'box' && part.shape.size[2] > 1.5 && part.shape.size[1] > 0.08 && part.shape.size[0] < 0.1)
    expect(joists.length).toBe(5)
    for (const plank of planks) expect(joints.some((joint) => (joint.a === plank.id && joists.some((joist) => joist.id === joint.b)) || (joint.b === plank.id && joists.some((joist) => joist.id === joint.a))), plank.id).toBe(true)
    for (const joist of joists) expect(joints.filter((joint) => joint.a === joist.id || joint.b === joist.id).length).toBeGreaterThan(planks.length / 5)
  })

  it('breaks plank by plank: a blow on one board loses it and a few neighbours, not the deck', () => {
    const middle = planks[Math.floor(planks.length / 2)]!
    const { total, broken } = brokenAfterHit('deck', middle.id)
    expect(broken).toContain(middle.id)
    expect(broken.length).toBeLessThanOrEqual(3)
    expect(total - broken.length).toBeGreaterThan(total * 0.8)
  })
})
