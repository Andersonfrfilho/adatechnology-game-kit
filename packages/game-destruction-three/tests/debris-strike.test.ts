import { describe, expect, it } from 'vitest'

import { brokenPieces, chipOff, piecesFor } from '../src/debris-strike'
import type { StruckPiece } from '../src/debris-strike'

/** A brick lying on its bed, turned a quarter round y: 22 cm long (along world z once turned), 7.5 cm tall, 11 cm wide. */
const BRICK: StruckPiece = { id: 'debris#1', material: 'brick', center: [1, 0.04, -12], size: [0.22, 0.075, 0.11], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2], velocity: [0, 0, 0], mass: 2.6 }
const BLOW = { point: [1, 0.08, -12] as const, direction: [0, -1, 0] as const, energy: 2000 }

const sequence = (values: readonly number[]) => {
  let i = 0
  return () => values[i++ % values.length]!
}

describe('a piece of debris a round strikes', () => {
  it('breaks into more pieces the more the round brings over what breaks it', () => {
    expect(piecesFor(500, 520)).toBe(2)
    expect(piecesFor(1100, 520)).toBe(3)
    expect(piecesFor(9000, 520)).toBe(4)
  })

  it('breaks across its longest side into pieces of its material that keep its mass and fill its box', () => {
    const pieces = brokenPieces(BRICK, { ...BLOW, point: [...BLOW.point], direction: [...BLOW.direction] }, { count: 3, random: sequence([0.1, 0.9, 0.5, 0.3]) })
    expect(pieces).toHaveLength(3)
    expect(pieces.every((p) => p.material === 'brick' && p.shape === 'chunk')).toBe(true)
    expect(pieces.reduce((sum, p) => sum + p.mass, 0)).toBeCloseTo(BRICK.mass, 9)
    expect(pieces.reduce((sum, p) => sum + p.size[0], 0)).toBeCloseTo(0.22, 9)
    for (const p of pieces) expect([p.size[1], p.size[2]]).toEqual([0.075, 0.11])
    // the brick's long side runs along world z once turned: the pieces lie along it, inside its length
    const zs = pieces.map((p) => p.center[2])
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(0.08)
    for (const p of pieces) expect(Math.abs(p.center[0] - 1)).toBeLessThan(1e-9)
    for (const p of pieces) expect(Math.abs(p.center[2] + 12)).toBeLessThan(0.11)
  })

  it('that it cannot break gives a chip of its material, flying back out of the face it was struck on', () => {
    const chip = chipOff(BRICK, { ...BLOW, point: [...BLOW.point], direction: [...BLOW.direction] }, sequence([0.5]))
    expect(chip.material).toBe('brick')
    expect(chip.shape).toBe('shard')
    expect(chip.velocity[1]).toBeGreaterThan(0)
    expect(chip.mass).toBeLessThan(BRICK.mass / 100)
  })
})
