import { describe, expect, it } from 'vitest'
import { createDestruction, MATERIALS } from '../src'

/**
 * A round through a strip of a ductile material that snaps when it fails (plastic, wax: `ductility` 0.5 or more and no grain) punches a clean hole of its own width: it
 * does not tear its exit out in splinters as it does through wood (docs/checklist-ajustes.md §8.4, "cesto de roupa: o tiro vira polígonos retangulares"). In the
 * old code the wall of a plastic hamper (a ring of strips 6.5 cm wide and 6 mm thick) took the wood's torn track (four holes wide, twice the damage) and three 9 mm
 * rounds in one spot snapped a whole 47 cm strip into plates. The class: every long part of a ductile material that is cut where it is hit (`severAxis`).
 */
const DUCTILE_SNAP = MATERIALS.filter((material) => material.fracture === 'snap' && material.ductility >= 0.5).map((material) => material.id)

const stripShot = (material: string, rounds: number): { readonly status: string; readonly fractured: boolean } => {
  const world = createDestruction()
  const id = world.add({ parts: [{ id: 'strip', material, shape: { kind: 'box', size: [0.006, 0.47, 0.065] }, position: [0, 0.3, 0] }] })
  let fractured = false
  for (let i = 0; i < rounds; i++) {
    const result = world.hit(id, { type: 'ballistic', point: [0.003, 0.3 + (i % 2) * 0.01, (i % 3 - 1) * 0.005], direction: [-1, 0, 0], energy: 500, caliber: 9 })
    if (result.events.some((event) => event.type === 'fracture')) fractured = true
  }
  return { status: world.state(id)!.parts[0]!.status, fractured }
}

describe('a round through a ductile strip punches a clean hole', () => {
  it('plastic is a ductile material that snaps', () => {
    expect(DUCTILE_SNAP).toContain('plastic')
  })

  it.each(DUCTILE_SNAP)('three 9 mm rounds in one spot of a %s strip 6.5 cm wide hole it and it stays whole', (material) => {
    expect(stripShot(material, 3)).toEqual({ status: 'damaged', fractured: false })
  })

  it('a strip of pine is still torn across by the same three rounds (the splintered exit of wood)', () => {
    expect(stripShot('wood_soft', 3).fractured).toBe(true)
  })
})
