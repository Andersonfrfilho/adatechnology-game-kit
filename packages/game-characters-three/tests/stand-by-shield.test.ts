import { describe, expect, it } from 'vitest'

import { standByShield } from '../src/test-area/stand-by-shield'

/** A shield on its front, its foot 27 cm before the body, as it lies once let go of; its bar toward the inner side of the left arm. */
const shield = { centre: [0, 0.72], along: [0, 0.45], across: [0.25, 0], bar: [-0.12, 0.81] } as const
const EIGHT = Array.from({ length: 8 }, (_, k) => (k * Math.PI) / 4)
const shoulder = [0.19, 0.4] as const
const underShoulder = ({ x, z, way }: { x: number; z: number; way: number }): readonly [number, number] => [
  x + shoulder[0] * Math.cos(way) + shoulder[1] * Math.sin(way), z + shoulder[1] * Math.cos(way) - shoulder[0] * Math.sin(way),
]

describe('where a body stands to take a shield up', () => {
  it.each([{ name: 'facing where it looks', ways: [0] }, { name: 'free to turn', ways: EIGHT }])('$name: the bar is in reach of the hand and no foot is on the shield', ({ ways }) => {
    const spot = standByShield({ from: [0, 0], shield, ways, shoulder, reach: 0.25, turned: [1.65, 0.55] })!
    const under = underShoulder(spot)
    expect(Math.hypot(under[0] - shield.bar[0], under[1] - shield.bar[1])).toBeLessThanOrEqual(0.25 + 1e-9)
    for (const side of [-0.1, 0.1]) for (const ahead of [0, 0.15]) {
      const x = spot.x + side * Math.cos(spot.way) + ahead * Math.sin(spot.way), z = spot.z + ahead * Math.cos(spot.way) - side * Math.sin(spot.way)
      expect(Math.abs(x) > 0.25 || Math.abs(z - 0.72) > 0.45, `a foot on it at ${x.toFixed(2)}, ${z.toFixed(2)}`).toBe(true)
    }
    expect(spot.far).toBeLessThan(1.1)
  })

  it('stays where it is when the bar is under the hand already', () => {
    const spot = standByShield({ from: [-0.31, 0.41], shield: { ...shield, across: [0.1, 0] }, ways: [0], shoulder, reach: 0.25, turned: [1.65, 0.55] })!
    expect(spot.far).toBeLessThan(0.05)
  })

  it('turns to have its top ahead of it, and finds no place facing the other way', () => {
    const away = { ...shield, along: [0, -0.45], bar: [0.12, 0.63] } as const
    const asked = { from: [0, 0], shield: away, shoulder, reach: 0.25, turned: [1.65, 0.55] } as const
    expect(standByShield({ ...asked, ways: [0] })).toBeNull()
    expect(Math.cos(standByShield({ ...asked, ways: EIGHT })!.way)).toBeLessThan(0.1)
  })

  it('takes a place no farther than the steps go, though a nearer one to the bar is beyond them', () => {
    const asked = { from: [0, -0.25], shield, shoulder, reach: 0.22, turned: [1.65, 0.55], ways: EIGHT } as const
    const best = standByShield(asked)!, near = standByShield({ ...asked, most: best.far - 0.05 })!
    expect(near.far).toBeLessThanOrEqual(best.far - 0.05)
    expect(standByShield({ ...asked, most: 0.1 })).toBeNull()
  })

  it('finds no place when the bar is out of reach from every side', () => {
    const wide = { ...shield, along: [0, 2], across: [2, 0], bar: [0, 0.72] } as const
    expect(standByShield({ from: [0, 0], shield: wide, ways: EIGHT, shoulder, reach: 0.25, turned: [1.65, 0.55] })).toBeNull()
  })
})
