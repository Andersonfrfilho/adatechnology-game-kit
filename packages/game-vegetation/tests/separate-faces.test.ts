import { describe, expect, it } from 'vitest'
import { FACE_GAP, SEPARATE_WORK, separateFaces, type FaceBatch } from '../src/geometry/separate'

/** A stack of square cards facing up, 1 cm apart (near enough to be tracked, too far to fight), and one card drawn again on the lowest: the one pair that fights. */
function stackedCards(count: number): FaceBatch {
  const positions: number[] = []
  const indices: number[] = []
  const pieces: { indexStart: number; indexCount: number }[] = []
  const card = (y: number): void => {
    const at = positions.length / 3
    positions.push(0, y, 0, 0.1, y, 0, 0.1, y, -0.1, 0, y, -0.1)
    pieces.push({ indexStart: indices.length, indexCount: 6 })
    indices.push(at, at + 1, at + 2, at, at + 2, at + 3)
  }
  for (let i = 0; i < count; i++) card(i * 0.01)
  card(0)
  return { positions, indices, doubleSided: false, pieces }
}

describe('separateFaces', () => {
  it('parts the two cards drawn on one plane and leaves the rest where they were', () => {
    const batch = stackedCards(40)
    const before = [...batch.positions]
    expect(separateFaces([batch])).toBe(0)
    const ys = (from: number): number[] => [1, 4, 7, 10].map((k) => batch.positions[from * 12 + k]!)
    expect(Math.abs(ys(40)[0]! - ys(0)[0]!)).toBeGreaterThanOrEqual(FACE_GAP)
    expect(batch.positions.slice(12, 40 * 12)).toEqual(before.slice(12, 40 * 12))
  })

  it('measures again after a push only the pairs whose faces moved: the rest keep their gap', () => {
    const batch = stackedCards(400)
    const pairs = SEPARATE_WORK.pairs
    const gapTests = SEPARATE_WORK.gapTests
    expect(separateFaces([batch])).toBe(0)
    const tracked = SEPARATE_WORK.pairs - pairs
    // two rounds: the first tests every tracked pair, the second only the pairs of the card that moved (each round tested all of them before: twice the pairs)
    expect(tracked).toBeGreaterThan(1000)
    expect(SEPARATE_WORK.gapTests - gapTests).toBeLessThan(tracked + 50)
  })
})
