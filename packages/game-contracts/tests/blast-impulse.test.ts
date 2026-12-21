import { describe, expect, it } from 'vitest'
import { bodyImpulse, blastBodySpeed, blastDirection, blastShove, knockOf, sideOnImpulse, sideOnOverpressure, KNOCK_CHEST, KNOCK_DOWN_SPEED } from '../src'

const feet = (x: number) => [x, 0, 0] as [number, number, number]
const at = (tnt: number, lethalRadius: number, radius: number) => ({ point: [0, 0.1, 0] as [number, number, number], energy: 0, radius, tnt, lethalRadius })

describe('the blast wave on a body', () => {
  it('reads the side-on impulse of Kinney and Graham: about 40 Pa·s per kg^(1/3) at a scaled distance of 5', () => {
    // 1 kg of TNT at 5 m
    expect(sideOnImpulse(1, 5)).toBeGreaterThan(35)
    expect(sideOnImpulse(1, 5)).toBeLessThan(45)
    expect(bodyImpulse(1, 5)).toBeGreaterThan(sideOnImpulse(1, 5) * 2)
    expect(sideOnImpulse(0, 5)).toBe(0)
  })

  it('a hand grenade at 3 m barely moves a person: what floors them is the lethal zone (fragments), where they stand', () => {
    expect(blastBodySpeed(0.24, 3, 70)).toBeLessThan(0.6)
    const k = knockOf(at(0.24, 5, 15), feet(3), 70)!
    expect(k.down).toBe(true)
    expect(k.wounded).toBe(true)
    expect(Math.hypot(k.velocity[0], k.velocity[2])).toBeLessThan(0.6)
    expect(k.stunSeconds).toBeGreaterThan(1)
  })

  it('out of the lethal zone a grenade stuns, and far away does nothing', () => {
    const mid = knockOf(at(0.24, 5, 15), feet(8), 70)!
    expect(mid.down).toBe(false)
    expect(mid.wounded).toBeUndefined()
    expect(knockOf(at(0.24, 5, 15), feet(14.5), 70)).toBeUndefined()
  })

  it('behind cover the fragments stop: no wounds, and the wave is cut too', () => {
    expect(knockOf({ ...at(0.24, 5, 15), reach: 0.2 }, feet(3), 70)).toBeUndefined()
  })

  it('a big charge close throws: a C4 block at 1 m knocks down and pushes, a fuel station tank throws from 6 m', () => {
    expect(blastBodySpeed(0.76, 1, 70)).toBeGreaterThan(KNOCK_DOWN_SPEED)
    expect(blastBodySpeed(20, 6, 70)).toBeGreaterThan(4)
    expect(blastBodySpeed(0.76, 4, 70)).toBeLessThan(1.5)
  })

  it('a blast with no charge takes one from its energy at the arsenal scale', () => {
    const fromEnergy = knockOf({ point: [0, 0.1, 0], energy: 200000, radius: 15 }, feet(3), 70)
    const fromTnt = knockOf(at(0.24, 0, 15), feet(3), 70)
    expect(fromEnergy?.velocity[0]).toBeCloseTo(fromTnt!.velocity[0], 6)
  })
})

describe('sideOnOverpressure', () => {
  it('reads the Kinney and Graham fit: about 45 to 55 kPa at 4 m from a kilogram of TNT, falling with distance, and the same at the same scaled distance', () => {
    expect(sideOnOverpressure(1, 4) / 1000).toBeGreaterThan(40)
    expect(sideOnOverpressure(1, 4) / 1000).toBeLessThan(60)
    expect(sideOnOverpressure(1, 2)).toBeGreaterThan(sideOnOverpressure(1, 4))
    expect(sideOnOverpressure(8, 8)).toBeCloseTo(sideOnOverpressure(1, 4), 6)
    expect(sideOnOverpressure(0, 4)).toBe(0)
  })
})

describe('the direction of the wave on a body: from the charge to the chest, the ground reflecting it', () => {
  const ADULT = 70
  /** Degrees above the horizontal the knock throws an adult whose feet are `x` m from a charge of `tnt` kg at `height` m over the ground. */
  const angleOf = (tnt: number, x: number, height: number): number => {
    const v = knockOf({ point: [0, height, 0], energy: 0, radius: 50, tnt }, [x, 0, 0], ADULT)!.velocity
    return (Math.atan2(v[1], Math.hypot(v[0], v[2])) * 180) / Math.PI
  }

  it('a charge on the ground under the body throws it up: 8 kg at 1 m leaves at the angle of the ray to the chest, over 40 degrees, and lifts the centre of mass metres', () => {
    const angle = angleOf(8, 1, 0)
    expect(angle).toBeCloseTo((Math.atan2(KNOCK_CHEST, 1) * 180) / Math.PI, 6)
    expect(angle).toBeGreaterThan(40)
    const v = knockOf({ point: [0, 0, 0], energy: 0, radius: 50, tnt: 8 }, [1, 0, 0], ADULT)!.velocity
    expect((v[1] * v[1]) / (2 * 9.81)).toBeGreaterThan(2)
    // right under the chest the push is straight up
    const under = knockOf({ point: [0, 0, 0], energy: 0, radius: 50, tnt: 2 }, [0, 0, 0], ADULT)!.velocity
    expect(under[1]).toBeGreaterThan(0)
    expect(Math.hypot(under[0], under[2])).toBeLessThan(1e-9)
  })

  it('a charge level with the chest pushes mostly sideways: under half the angle of the same charge on the ground at 1 m, under 25 degrees at every distance', () => {
    for (const tnt of [0.5, 2, 8]) {
      expect(angleOf(tnt, 1, KNOCK_CHEST)).toBeLessThan(angleOf(tnt, 1, 0) / 2)
      for (const x of [1, 2.5, 5]) {
        expect(angleOf(tnt, x, KNOCK_CHEST)).toBeLessThan(25)
        // only the wave the ground sends back lifts it
        expect(angleOf(tnt, x, KNOCK_CHEST)).toBeGreaterThan(0)
      }
    }
    // with no ground reflection it is flat
    const flat = knockOf({ point: [0, KNOCK_CHEST, 0], energy: 0, radius: 50, tnt: 8 }, [2.5, 0, 0], ADULT, undefined, { groundReflection: 0 })!.velocity
    expect(Math.abs(flat[1])).toBeLessThan(1e-9)
  })

  it('a farther body is swept along the ground: the angle falls with the distance', () => {
    expect(angleOf(8, 2.5, 0)).toBeLessThan(angleOf(8, 1, 0))
    expect(angleOf(8, 5, 0)).toBeLessThan(angleOf(8, 2.5, 0))
    expect(angleOf(8, 5, 0)).toBeLessThan(15)
  })

  it('changes with no jump as the charge rises from the ground past the chest', () => {
    let last = angleOf(8, 2.5, 0)
    for (let h = 0.01; h <= 2.5; h += 0.01) {
      const angle = angleOf(8, 2.5, h)
      expect(Math.abs(angle - last)).toBeLessThan(0.5)
      last = angle
    }
    // a charge raised by a hair is the charge on the ground
    expect(angleOf(8, 2.5, 1e-6)).toBeCloseTo(angleOf(8, 2.5, 0), 4)
    // and a charge under the ground's surface is taken at it
    expect(angleOf(8, 2.5, -0.05)).toBeGreaterThan(angleOf(8, 2.5, 0))
  })

  it('only the direction changes: the speed is the wave at the chest, as before', () => {
    for (const tnt of [0.5, 2, 8])
      for (const x of [1, 2.5, 5])
        for (const height of [0, 0.3, KNOCK_CHEST, 2]) {
          const v = knockOf({ point: [0, height, 0], energy: 0, radius: 50, tnt }, [x, 0, 0], ADULT)!.velocity
          expect(Math.hypot(v[0], v[1], v[2])).toBeCloseTo(blastBodySpeed(tnt, Math.hypot(x, KNOCK_CHEST - height), ADULT), 9)
        }
  })

  it('is one rule for every body: the shove of a loose thing standing on the same ground takes the same direction, plus its own lift', () => {
    const blast = { point: [0, 0.2, 0] as [number, number, number], energy: 0, radius: 20, tnt: 2 }
    const chest: [number, number, number] = [1.5, KNOCK_CHEST, 0]
    const knock = knockOf(blast, [1.5, 0, 0], ADULT)!.velocity
    const shove = blastShove(blast, { position: chest, mass: ADULT, area: 0.7, ground: 0 }, { lift: 0 })!
    const speed = Math.hypot(...knock)
    for (let i = 0; i < 3; i++) expect(shove.direction[i]!).toBeCloseTo(knock[i]! / speed, 9)
    expect(blastDirection(2, blast.point, chest, 0)).toEqual(shove.direction)
    // without a ground the shove keeps the direct ray: the rule it had
    const loose = blastShove({ ...blast, energy: 200000 }, { position: chest, mass: 5 }, { lift: 0 })!
    const d = Math.hypot(1.5, KNOCK_CHEST - 0.2)
    expect(loose.direction[1]).toBeCloseTo((KNOCK_CHEST - 0.2) / d, 9)
  })
})
