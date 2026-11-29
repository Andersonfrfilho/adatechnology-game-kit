import { describe, expect, it } from 'vitest'
import { createDestruction } from '../src'
import type { Vec3 } from '../src'

type Size = [number, number, number]
const RIFLE = { energy: 1760, caliber: 5.56 }
const PISTOL = { energy: 527, caliber: 9 }

/** Rounds on one place of a standing part (its long side up), level, until it breaks: how many it took (Infinity past `most`). */
const roundsToBreak = (size: Size, material: string, round: { energy: number; caliber: number }, most = 60): number => {
  const w = createDestruction({ seed: 2 })
  const id = w.add({ parts: [{ id: 'p', material, shape: { kind: 'box', size }, position: [0, size[1] / 2, 0], anchored: true }] })
  for (let n = 1; n <= most; n++) {
    w.hit(id, { type: 'ballistic', point: [0, Math.min(0.8, size[1] / 2), size[2] / 2] as Vec3, direction: [0, 0, -1] as Vec3, ...round })
    if (w.part(id, 'p')!.status !== 'intact' && w.part(id, 'p')!.hp <= 0) return n
  }
  return Infinity
}

describe('a round takes out of a wooden part only the width of the section it crosses', () => {
  it('a rifle round through the 35 cm side of a bookcase (4 cm MDF) leaves a hole: the side does not snap in two at one round', () => {
    expect(roundsToBreak([0.35, 1.9, 0.04], 'mdf', RIFLE)).toBeGreaterThan(3)
  })
  it('a rifle round through a wide pine board leaves a hole, not a board in two', () => {
    expect(roundsToBreak([0.3, 1.8, 0.025], 'wood_soft', RIFLE)).toBeGreaterThan(3)
  })
  it('a table leg (4.5 cm hardwood) still goes at one rifle round, and at a couple of pistol rounds in one place', () => {
    expect(roundsToBreak([0.045, 0.72, 0.045], 'wood_hard', RIFLE)).toBe(1)
    expect(roundsToBreak([0.045, 0.72, 0.045], 'wood_hard', PISTOL)).toBeLessThanOrEqual(3)
  })
  it('a dining table leg (6 cm hardwood, as the table of the room) goes at two rifle rounds in one place', () => {
    expect(roundsToBreak([0.06, 0.7, 0.06], 'wood_hard', RIFLE)).toBeLessThanOrEqual(2)
  })
  it('a slender MDF leg or rail snaps at a rifle round, as before', () => {
    expect(roundsToBreak([0.04, 0.7, 0.04], 'mdf', RIFLE)).toBe(1)
  })
})
