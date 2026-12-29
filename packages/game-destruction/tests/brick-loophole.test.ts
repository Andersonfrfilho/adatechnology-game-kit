import { describe, expect, it } from 'vitest'
import { createDestruction } from '../src'
import type { PartSpec } from '../src'

const wallOf = (thickness: number): PartSpec => ({
  id: 'wall', material: 'brick', shape: { kind: 'box', size: [4, 2.4, thickness] }, position: [0, 1.2, 0], thickness, mass: 1900 * 4 * 2.4 * thickness,
  units: { size: [0.23, 0.075, 0.11], bond: 'running', mortar: 'plaster' }, breach: { area: 0.25 }, layers: [{ material: 'plaster', thickness: 0.02, faces: 'both' }],
})

/** Joules of a projectile, its calibre in mm, how many a round throws. */
const ROUNDS = { '9x19': [500, 9, 1], '12ga 00 buck': [215, 8.4, 9], '5.56': [1763, 5.7, 1], '7.62x51': [3579, 7.8, 1] } as const

/** Face area (m²) that came out of the wall after this many rounds on one place, spread over 12 cm. */
const opened = (round: keyof typeof ROUNDS, count: number, thickness: number): number => {
  const [energy, mm, pellets] = ROUNDS[round]
  const world = createDestruction({ seed: 1 })
  world.add({ parts: [wallOf(thickness)] }, { id: 'w' })
  let seed = 7
  const astray = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.12
  for (let shot = 0; shot < count * pellets; shot++) world.shoot([0.05 + astray(), 1.2 + astray(), 5], [0, 0, -1], energy, mm, 'test')
  return (world.part('w', 'wall')?.chipped ?? []).reduce((sum, { size }) => sum + size[0] * size[1], 0)
}

/** A loophole 7 inches (18 cm) across, m². */
const LOOPHOLE = 0.0248

describe('small arms on one place of a brick wall', () => {
  it('a double brick wall takes about the 120 rounds of 5.56 of FM 3-06.11 for a 7 inch loophole', () => {
    expect(opened('5.56', 80, 0.27)).toBeLessThan(LOOPHOLE)
    expect(opened('5.56', 160, 0.27)).toBeGreaterThanOrEqual(LOOPHOLE)
  })

  it.each(Object.keys(ROUNDS) as Array<keyof typeof ROUNDS>)('%s: four rounds on a house wall leave their holes and take no brick out', (round) => {
    expect(opened(round, 4, 0.13)).toBe(0)
  })
})
