import { describe, expect, it } from 'vitest'

import { gripOfItem, gripSectionsOf, rotateVector } from '../src'

/**
 * A long-handled thing (a plunger: a broad rubber cup at one end of a thin handle) is as thick as its head in its box, but the fist on the middle of its long side closes on the handle.
 * Held by its box, the fingers stayed open on 14 cm of air and the handle lay a palm's width off them (the hand-grip sweep of game-characters-three: 33-38 mm off the surface).
 */

/** The 12 triangles of a box from `low` to `high`, corners three by three. */
const boxTriangles = (low: readonly number[], high: readonly number[]): number[] => {
  const corner = (i: number): number[] => [i & 1 ? high[0]! : low[0]!, i & 2 ? high[1]! : low[1]!, i & 4 ? high[2]! : low[2]!]
  const faces = [
    [0, 1, 3, 2],
    [4, 6, 7, 5],
    [0, 4, 5, 1],
    [2, 3, 7, 6],
    [0, 2, 6, 4],
    [1, 5, 7, 3],
  ]
  return faces.flatMap(([a, b, c, d]) => [...corner(a!), ...corner(b!), ...corner(c!), ...corner(a!), ...corner(c!), ...corner(d!)])
}

/** A plunger 0.55 m long, its middle at the origin: a cup 0.14 m across at the bottom, a handle 0.03 m thick standing on it, `offset` off the cup's axis along x. */
const plunger = (offset = 0): number[] => [...boxTriangles([-0.07, -0.275, -0.07], [0.07, -0.18, 0.07]), ...boxTriangles([offset - 0.015, -0.18, -0.015], [offset + 0.015, 0.275, 0.015])]
const SIZE = [0.14, 0.55, 0.14]
const HANDLE = [0.03, 0.55, 0.03]

describe('a fist on a long-handled thing closes on the handle, not on its box', () => {
  it('the section across the middle of its length is the handle, though the handle has no corner there', () => {
    const along = gripSectionsOf(plunger())[1]!
    along.size.forEach((side, axis) => axis !== 1 && expect(side).toBeCloseTo(0.03, 6))
    expect(along.center[0]).toBeCloseTo(0, 6)
  })

  it('the fingers close as on the handle alone, with the handle where a bar that thick would be', () => {
    for (const hand of ['R', 'L'] as const) {
      const grip = gripOfItem(SIZE, hand, { sections: gripSectionsOf(plunger()), upright: true })
      const handleAlone = gripOfItem(HANDLE, hand, { upright: true })
      expect(grip.grip).toBeCloseTo(handleAlone.grip, 6)
      grip.local.position.forEach((value, i) => expect(value).toBeCloseTo(handleAlone.local.position[i]!, 6))
    }
  })

  it('a handle off the middle of the box still comes into the fist', () => {
    const sections = gripSectionsOf(plunger(0.04))
    const grip = gripOfItem(SIZE, 'R', { sections, upright: true })
    const handleAlone = gripOfItem(HANDLE, 'R', { upright: true })
    // where the handle's middle is in the hand: the thing's middle plus the handle's offset, turned as the thing is
    const offset = rotateVector(grip.local.quaternion, [sections[1]!.center[0]!, 0, sections[1]!.center[2]!])
    grip.local.position.forEach((value, i) => expect(value + offset[i]!).toBeCloseTo(handleAlone.local.position[i]!, 6))
  })

  it('a thing as thick in the fist as its box is held as before', () => {
    const bottle = [0.07, 0.25, 0.07]
    const sections = gripSectionsOf(boxTriangles([-0.035, -0.125, -0.035], [0.035, 0.125, 0.035]))
    expect(gripOfItem(bottle, 'R', { sections, upright: true })).toEqual(gripOfItem(bottle, 'R', { upright: true }))
  })
})
