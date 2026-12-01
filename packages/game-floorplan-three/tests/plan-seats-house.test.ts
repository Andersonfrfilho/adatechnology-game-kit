import { describe, expect, it } from 'vitest'

import { houseOf, planOf } from './helpers/houses'

/** A plan with a piece the body sits on in the yard, square to the axes, at a clear spot of the lot. */
function planWith(type: string, size: { w: number; d: number; h: number }) {
  const plan = planOf('casaA', 3)
  const lotItem = plan.items.find((item) => item.outdoor)
  if (!lotItem) throw new Error('the plan has nothing in its yard to copy')
  const piece = { ...lotItem, id: `test_${type}`, type, category: 'playground', ...size, ry: 0, y: 0 }
  plan.items.push(piece)
  return { plan, piece }
}

describe('the house laid from a plan offers the seats of its plan pieces (a swing, a sauna, a tub, a sun lounger), not only the furniture room', () => {
  it('a swing in the yard is a target of the house to sit on, with its seats and its frame', () => {
    const { plan, piece } = planWith('swing', { w: 2, d: 1.4, h: 1.9 })
    const { house } = houseOf(plan)
    const eye = { x: piece.x, y: 1.6, z: piece.z + 1.1, floor: 0, yaw: Math.PI, pitch: -0.4 }
    const target = house.target(eye)
    const ref = target?.target as { type?: string; seats?: Array<{ pose: string }>; mount?: { x: number; z: number } } | undefined
    expect(ref?.type).toBe('seat')
    expect(ref?.seats?.[0]?.pose).toBe('sit')
    expect(ref?.mount?.x).toBeCloseTo(piece.x)
    expect(ref?.mount?.z).toBeCloseTo(piece.z)
    expect(target?.text).toBe('E: sit')
  })

  it('a sun lounger is lain on', () => {
    const { plan, piece } = planWith('sun_lounger', { w: 0.7, d: 1.9, h: 0.4 })
    const { house } = houseOf(plan, { locale: 'pt-BR' })
    const eye = { x: piece.x + 1, y: 1.6, z: piece.z, floor: 0, yaw: -Math.PI / 2, pitch: -0.5 }
    const ref = house.target(eye)?.target as { seats?: Array<{ pose: string }> } | undefined
    expect(ref?.seats?.[0]?.pose).toBe('lie')
    expect(house.target(eye)?.text).toBe('E: deitar')
  })
})
