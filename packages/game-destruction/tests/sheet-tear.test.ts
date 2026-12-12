import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { Vec3 } from '../src'

/**
 * A casing of sheet metal (a microwave, a mailbox, a blind's slat) never broke under blows: a ductile metal takes no hit points from a blunt blow, it only dents, so a 1 mm
 * aluminium slat or a 1.2 mm steel casing stayed `damaged` through any number of 4 kJ blows (docs/checklist-ajustes.md §8.4). A thin wall rips when the blows it took add up
 * to the work of tearing it (stress x wall x span x strain); a plate of the same metal only dents.
 */
const BLOW = 4000
const MAX_BLOWS = 40

const box = (material: string, wall: number | undefined, size: Vec3): ReturnType<typeof partOf> => partOf(material, wall, size)
function partOf(material: string, wall: number | undefined, size: Vec3) {
  return { id: 'part', material, shape: { kind: 'box' as const, size }, position: [0, size[1] / 2, 0] as Vec3, ...(wall !== undefined ? { thickness: wall } : {}) }
}

/** Blows of 4 kJ on the middle of a part alone, until it breaks or `MAX_BLOWS`: how many it took, and its status. */
function blowsUntilBroken(material: string, wall: number | undefined, size: Vec3): { blows: number; status: string } {
  const world = createDestruction()
  world.add({ name: 'sheet', parts: [box(material, wall, size)], joints: [] }, { id: 'sheet' })
  let blows = 0
  while (blows < MAX_BLOWS && world.part('sheet', 'part')?.status !== 'broken') {
    world.hit('sheet', { type: 'blunt', point: [0, size[1] / 2, size[2] / 2], direction: [0, 0, -1], energy: BLOW, radius: 0.1, source: 'test' })
    blows++
  }
  return { blows, status: world.part('sheet', 'part')?.status ?? 'gone' }
}

describe('a thin wall of ductile metal rips under blows that add up to its work of tearing', () => {
  it('a 1 mm aluminium slat breaks', () => {
    expect(blowsUntilBroken('aluminium', 0.001, [1.2, 0.06, 0.08]).status).toBe('broken')
  })

  it('a 1.2 mm steel casing breaks, after more blows than aluminium (its work of tearing is greater)', () => {
    const steel = blowsUntilBroken('steel', 0.0012, [0.47, 0.3, 0.3])
    expect(steel.status).toBe('broken')
    expect(steel.blows).toBeGreaterThan(blowsUntilBroken('aluminium', 0.001, [0.47, 0.3, 0.3]).blows)
  })

  it('a 6 mm steel plate only dents however many times it is hit', () => {
    const plate = blowsUntilBroken('steel', 0.006, [0.5, 0.5, 0.05])
    expect(plate.status).not.toBe('broken')
    expect(plate.blows).toBe(MAX_BLOWS)
  })

  it('a thin wall of a material that fractures is left to its own fracture: wood is not torn as sheet', () => {
    expect(blowsUntilBroken('wood_soft', 0.0012, [0.5, 0.3, 0.3]).blows).toBeLessThan(MAX_BLOWS)
  })
})

describe('a casing of sheet metal that rips comes apart in pieces of sheet, not in blocks as thick as the casing is deep', () => {
  it('a 1.2 mm steel tray 7 cm deep tears into scraps one wall thick (what the renderer draws as bent sheet), never solid slabs', () => {
    const world = createDestruction()
    const size: Vec3 = [0.36, 0.07, 0.27]
    world.add({ name: 'tray', parts: [box('steel', 0.0012, size)], joints: [] }, { id: 'tray' })
    const pieces: Array<{ shape: string; size: Vec3 }> = []
    world.on('fracture', (ev) => {
      if (ev.type === 'fracture') for (const f of ev.fragments) pieces.push({ shape: f.shape, size: f.size })
    })
    for (let i = 0; i < MAX_BLOWS && world.part('tray', 'part')?.status !== 'broken'; i++) {
      world.hit('tray', { type: 'blunt', point: [0, size[1] / 2, size[2] / 2], direction: [0, 0, -1], energy: BLOW, radius: 0.1, source: 'test' })
    }
    expect(world.part('tray', 'part')?.status).toBe('broken')
    expect(pieces.length).toBeGreaterThanOrEqual(3)
    for (const piece of pieces) {
      expect(piece.shape).toBe('scrap')
      expect(Math.min(...piece.size)).toBeLessThanOrEqual(0.0012 + 1e-9)
    }
  })

})
