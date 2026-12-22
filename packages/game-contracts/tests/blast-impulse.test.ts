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
    // a grenade on the ground is a surface burst (1.8 times the charge in free air): 0.72 m/s at the chest, still far from the 2.5 m/s that floors
    expect(Math.hypot(k.velocity[0], k.velocity[2])).toBeLessThan(0.9)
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

  /** The knock's velocity on an adult whose feet are `x` m from a charge of `tnt` kg at `height` m. */
  const velocityOf = (tnt: number, x: number, height: number): [number, number, number] => knockOf({ point: [0, height, 0], energy: 0, radius: 50, tnt }, [x, 0, 0], ADULT, undefined, { groundBurst: 0 })!.velocity

  it('changes with no jump as the charge rises from the ground past the chest and over the head, beside the body and right through it', () => {
    for (const tnt of [0.5, 8])
      for (const x of [0, 0.2, 1, 2.5]) {
        let last = velocityOf(tnt, x, 0)
        const fastest = Math.max(...Array.from({ length: 501 }, (_, i) => Math.hypot(...velocityOf(tnt, x, i / 100))))
        for (let i = 1; i <= 500; i++) {
          const v = velocityOf(tnt, x, i / 100)
          // a centimetre of height moves the push by under a tenth of the fastest push of the sweep: through the chest (x = 0) it shrinks and grows, never turns over at once
          expect(Math.hypot(v[0] - last[0], v[1] - last[1], v[2] - last[2]), `${tnt} kg, x ${x} m, ${i} cm`).toBeLessThan(fastest / 10)
          last = v
        }
      }
    // and away from the contact the angle itself turns smoothly: under half a degree per centimetre of height
    let lastAngle = angleOf(8, 2.5, 0)
    for (let h = 0.01; h <= 2.5; h += 0.01) {
      const angle = angleOf(8, 2.5, h)
      expect(Math.abs(angle - lastAngle)).toBeLessThan(0.5)
      lastAngle = angle
    }
    // a charge right in the chest pushes up, with the reflected wave
    const inside = velocityOf(2, 0, KNOCK_CHEST)
    expect(inside[1]).toBeGreaterThan(0)
    expect(Math.hypot(inside[0], inside[2])).toBeLessThan(1e-9)
    // a charge raised by a hair is the charge on the ground
    expect(angleOf(8, 2.5, 1e-6)).toBeCloseTo(angleOf(8, 2.5, 0), 4)
  })

  it('a charge under the ground is read at its surface: its ray and its distance, so a buried charge pushes as one on the floor', () => {
    for (const depth of [0.05, 0.5]) {
      const buried = knockOf({ point: [0, -depth, 0], energy: 0, radius: 50, tnt: 8 }, [2.5, 0, 0], ADULT, undefined, { groundBurst: 0 })!.velocity
      const surface = velocityOf(8, 2.5, 0)
      for (let i = 0; i < 3; i++) expect(buried[i]!).toBeCloseTo(surface[i]!, 12)
    }
  })

  it('a charge 2 to 5 m up floors the body where it stands, never into the ground: the push that goes down is the floor\'s', () => {
    for (const tnt of [0.5, 2, 8])
      for (const height of [2, 2.2, 3, 4, 5])
        for (const x of [0, 0.5, 1, 2.5, 5]) {
          const knock = knockOf({ point: [0, height, 0], energy: 0, radius: 50, tnt }, [x, 0, 0], ADULT, undefined, { groundBurst: 0 })
          if (!knock) continue
          expect(knock.velocity[1], `${tnt} kg at ${height} m, x ${x} m`).toBeGreaterThanOrEqual(0)
          // what is left is at most the push of the wave at the chest
          expect(Math.hypot(...knock.velocity)).toBeLessThanOrEqual(blastBodySpeed(tnt, Math.hypot(x, height - KNOCK_CHEST), ADULT) + 1e-9)
        }
    // straight over the head: no throw, but floored by the whole push (crushed where it stands)
    const over = knockOf({ point: [0, 3, 0], energy: 0, radius: 50, tnt: 8 }, [0, 0, 0], ADULT)!
    expect(Math.hypot(...over.velocity)).toBeLessThan(1e-9)
    expect(over.airborne).toBe(false)
    expect(over.down).toBe(true)
    // to one side it keeps the push along the ground
    const side = knockOf({ point: [0, 3, 0], energy: 0, radius: 50, tnt: 8 }, [1, 0, 0], ADULT)!
    expect(side.velocity[0]).toBeGreaterThan(KNOCK_DOWN_SPEED)
    expect(side.velocity[1]).toBe(0)
  })

  it('only the direction changes for a charge up to the chest: the speed is the wave at the chest, as before', () => {
    for (const tnt of [0.5, 2, 8])
      for (const x of [1, 2.5, 5])
        for (const height of [0, 0.3, 0.8]) {
          const v = velocityOf(tnt, x, height)
          // (the surface-burst gain is the next describe: here the free-air magnitude, `groundBurst` 0)
          expect(Math.hypot(v[0], v[1], v[2])).toBeCloseTo(blastBodySpeed(tnt, Math.hypot(x, KNOCK_CHEST - height), ADULT), 9)
        }
  })

  it('takes the ground it is given: a body on a balcony over a charge in the street is reflected by the street, not by its own floor', () => {
    const blast = { point: [0, 0, 0] as [number, number, number], energy: 0, radius: 50, tnt: 8 }
    const street = knockOf(blast, [3, 3, 0], ADULT, undefined, {}, 0)!.velocity
    const own = knockOf(blast, [3, 3, 0], ADULT)!.velocity
    // read against its own floor the charge would be lifted up to it
    expect(street[1]).toBeGreaterThan(own[1])
  })

  it('is one rule for every body: the shove of a loose thing standing on the same ground takes the same direction, plus its own lift', () => {
    const blast = { point: [0, 0.2, 0] as [number, number, number], energy: 0, radius: 20, tnt: 2 }
    const chest: [number, number, number] = [1.5, KNOCK_CHEST, 0]
    const knock = knockOf(blast, [1.5, 0, 0], ADULT)!.velocity
    const shove = blastShove(blast, { position: chest, mass: ADULT, area: 0.7, ground: 0 }, { lift: 0 })!
    const speed = Math.hypot(...knock)
    for (let i = 0; i < 3; i++) expect(shove.direction[i]!).toBeCloseTo(knock[i]! / speed, 9)
    for (let i = 0; i < 3; i++) expect(blastDirection(2, blast.point, chest, 0)[i]!).toBeCloseTo(shove.direction[i]!, 12)
    // without a ground the shove keeps the direct ray: the rule it had
    const loose = blastShove({ ...blast, energy: 200000 }, { position: chest, mass: 5 }, { lift: 0 })!
    const d = Math.hypot(1.5, KNOCK_CHEST - 0.2)
    expect(loose.direction[1]).toBeCloseTo((KNOCK_CHEST - 0.2) / d, 9)
  })
})

describe('the surface burst: a charge on the ground pushes as 1.8 times the charge in free air', () => {
  const person = (groundBurst?: number, tnt = 1, x = 5) =>
    knockOf({ point: [0, 0, 0], energy: 0, radius: 60, tnt }, feet(x), 70, undefined, groundBurst === undefined ? {} : { groundBurst })
  const speed = (k: ReturnType<typeof person>) => Math.hypot(...(k?.velocity ?? [0, 0, 0]))

  it('takes the hemisphere: the speed is that of 1.8 times the charge in free air, and 0 gives the free-air push of before', () => {
    const chest = Math.hypot(5, KNOCK_CHEST)
    const free = speed(person(0))
    const surface = speed(person())
    expect(free).toBeCloseTo(blastBodySpeed(1, chest, 70), 1)
    // the direction is that of the wave: the speed is read on the unit push, which is shorter than the push only by the share that goes into the ground (none for a charge level with the floor)
    expect(surface / free).toBeGreaterThan(1.4)
    expect(surface / free).toBeLessThan(1.6)
  })

  it('agrees with the Kingery-Bulmash surface curve: 1.8 times the charge reads 1.4 to 1.6 times the free-air side-on pressure at 5 m from 1 kg', () => {
    // UFC 3-340-02 figure 2-15 (surface burst) against 2-7 (free air), Z = 5 m/kg^(1/3)
    const ratio = sideOnOverpressure(1.8, 5) / sideOnOverpressure(1, 5)
    expect(ratio).toBeGreaterThan(1.4)
    expect(ratio).toBeLessThan(1.6)
  })

  it('fades as the charge rises above the ground, and a charge in the air far above the target gains almost nothing', () => {
    const at5 = (h: number) => speed(knockOf({ point: [0, h, 0], energy: 0, radius: 60, tnt: 1 }, feet(5), 70))
    expect(at5(0)).toBeGreaterThan(at5(3))
    expect(at5(3)).toBeGreaterThan(at5(30) * 0.99)
  })

  it('gives a shovel with an area the same gain when its ground is known, and none without a ground', () => {
    const blast = { point: [0, 0, 0] as [number, number, number], energy: 0, radius: 60, tnt: 1 }
    const target = { position: [5, 0.1, 0] as [number, number, number], mass: 2, area: 0.1 }
    const without = blastShove(blast, target)
    const on = blastShove(blast, { ...target, ground: 0 })
    const off = blastShove(blast, { ...target, ground: 0 }, { groundBurst: 0 })
    expect(without && on && off).toBeTruthy()
    expect((on?.speed ?? 0) / (off?.speed ?? 1)).toBeGreaterThan(1.4)
  })
})
