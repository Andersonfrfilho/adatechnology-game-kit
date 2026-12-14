import { describe, expect, it } from 'vitest'

import { buildLot, fitPlacement } from '../src'
import type { PlantSpec } from '../src'
import { SAMPLES } from './samples'

const BOX = { x: 2, z: -1, ry: 0.7, w: 3, d: 0.6 }

/** How far (m) the farthest vertex of the merged lot stands outside the box. */
function overhang(specs: PlantSpec): number {
  const lot = buildLot([{ species: 'plant', x: 2, z: -1, ry: 0, scale: 1.15, seed: 5, within: BOX }], () => specs, { seed: 'fit', quality: 'high' })
  const c = Math.cos(BOX.ry), s = Math.sin(BOX.ry)
  let worst = 0
  for (const mesh of Object.values(lot.meshes)) for (let i = 0; i < mesh.positions.length; i += 3) {
    const dx = mesh.positions[i]! - BOX.x, dz = mesh.positions[i + 2]! - BOX.z
    worst = Math.max(worst, Math.abs(dx * c - dz * s) - BOX.w / 2, Math.abs(dx * s + dz * c) - BOX.d / 2)
  }
  return worst
}

describe('a placement with a box', () => {
  it.each(Object.entries(SAMPLES))('keeps the drawn %s inside it', (_name, spec) => {
    expect(overhang(spec)).toBeLessThanOrEqual(0)
  })

  it('leaves a plant that fits where it is, and one without a box untouched', () => {
    const free = { species: 'a', x: 5, z: 5, ry: 0, scale: 1, seed: 1 }
    expect(fitPlacement(free, 10)).toBe(free)
    const fits = fitPlacement({ ...free, x: 2, z: -1, within: BOX }, 0.1)
    expect([fits.x, fits.z, fits.scale]).toEqual([2, -1, 1])
  })
})
