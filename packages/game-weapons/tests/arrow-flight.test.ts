import { describe, expect, it } from 'vitest'

import { ArrowFlight, createArsenal } from '../src'
import type { ArrowProbe, ArrowStrike, ArrowWorld, Shot, Vec3 } from '../src'

// An arrow flies an arc: it falls under gravity and strikes where that arc meets something, with the speed it has left; a bullet's straight line put an arrow's hit at the aim at once.

/** A wall across the path at x = `at`, as a probe of straight pieces. */
const wallAt = (at: number): ArrowProbe => (from, to) => {
  if (from[0] > at || to[0] < at) return null
  const k = (at - from[0]) / (to[0] - from[0])
  const point: Vec3 = [at, from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * k]
  return { point, distance: Math.hypot(point[0] - from[0], point[1] - from[1], point[2] - from[2]) }
}

/** A world a kilometre each way with nothing in it but flat ground at 0, which the probe does not find (past the end of the ground's own solid). */
const field: ArrowWorld = { bounds: { min: [-1000, -10, -1000], max: [1000, Infinity, 1000] }, groundAt: () => 0 }
const nothing: ArrowProbe = () => null

describe('an arrow flies an arc', () => {
  it('falls under gravity on its way to a wall 20 m off and strikes it below the aim, with the time of flight', () => {
    const flight = new ArrowFlight({ origin: [0, 1.6, 0], direction: [1, 0, 0], speed: 90, dragPer100m: 0.12 })
    let strike = null
    let seconds = 0
    for (let frame = 0; frame < 120 && !strike; frame++) {
      strike = flight.step(1 / 60, wallAt(20), field)
      seconds += 1 / 60
    }
    expect(strike).not.toBeNull()
    // about 0.23 s of flight: half g t² ≈ 0.26 m of drop
    expect(seconds).toBeGreaterThan(0.2)
    expect(1.6 - strike!.point[1]).toBeGreaterThan(0.2)
    expect(1.6 - strike!.point[1]).toBeLessThan(0.32)
    expect(strike!.direction[1], 'it points down along its path').toBeLessThan(0)
    expect(strike!.speed, 'drag slowed it a little').toBeLessThan(90)
    expect(strike!.speed).toBeGreaterThan(85)
  })

  it('shot nearly straight up, it flies on until it comes down and goes into the ground point first, however long that takes', () => {
    const up = (82 * Math.PI) / 180
    const flight = new ArrowFlight({ origin: [0, 1.6, 0], direction: [Math.cos(up), Math.sin(up), 0], speed: 90, dragPer100m: 0.12 })
    let strike: ArrowStrike | null = null
    for (let frame = 0; frame < 60 * 60 && !strike; frame++) strike = flight.step(1 / 60, nothing, field)
    expect(strike, 'it lands: no clock drops it in the air').not.toBeNull()
    expect(flight.age, 'a flight longer than the 8 s the clock allowed').toBeGreaterThan(8)
    expect(strike!.point[1]).toBeCloseTo(0, 6)
    expect(strike!.direction[1], 'it comes down nose first').toBeLessThan(-0.8)
  })

  it('goes into the ground where the probe finds nothing, at the point its path crosses the ground', () => {
    const flight = new ArrowFlight({ origin: [0, 1.6, 0], direction: [1, 0, 0], speed: 90, dragPer100m: 0.12 })
    let strike: ArrowStrike | null = null
    for (let frame = 0; frame < 600 && !strike; frame++) strike = flight.step(1 / 60, nothing, { ...field, groundAt: (x) => (x > 30 ? 0.5 : 0) })
    expect(strike).not.toBeNull()
    expect(strike!.point[1], 'on the raised ground past 30 m, not under it').toBeCloseTo(0.5, 6)
    expect(strike!.point[0]).toBeGreaterThan(30)
  })

  it('is dropped once it leaves the world, wherever that is: no ground, no clock', () => {
    const flight = new ArrowFlight({ origin: [0, 1.6, 0], direction: [1, 0, 0], speed: 90 })
    const box: ArrowWorld = { bounds: { min: [-40, -5, -40], max: [40, Infinity, 40] } }
    let frames = 0
    while (!flight.done && frames < 60 * 60) {
      expect(flight.step(1 / 60, nothing, box)).toBeNull()
      frames++
    }
    expect(flight.done).toBe(true)
    expect(flight.position[0] > 40 || flight.position[1] < -5, 'past the side or under the floor of the world').toBe(true)
    expect(Math.abs(flight.position[0]) - 40, 'dropped as it left, not long after').toBeLessThan(2)
  })

  it('a bow and a crossbow loose rounds that fly; a rifle does not', () => {
    const arsenal = createArsenal({ rules: { faults: false } })
    const shotOf = (id: string): Shot => {
      const weapon = arsenal.create(id)
      weapon.update(5)
      const shot = weapon.trigger([0, 1.6, 0], [1, 0, 0], 1 / 60, false).shots[0]
      if (!shot) throw new Error(`no shot from ${id}`)
      return shot
    }
    expect(shotOf('bow_compound').flies).toBe(true)
    expect(shotOf('crossbow').flies).toBe(true)
    expect(shotOf('slingshot').flies).toBe(true)
    expect(shotOf('colt_m4a1').flies).toBeUndefined()
  })
})

describe('the slingshot', () => {
  const arsenal = createArsenal({ rules: { faults: false } })
  const def = arsenal.weapons.get('slingshot')

  it('is a silent single shot that throws a real steel ball at 50 to 70 m/s', () => {
    expect(def?.action.kind).toBe('firearm')
    if (def?.action.kind !== 'firearm') return
    expect(def.action.modes).toEqual(['single'])
    expect(def.tags).toContain('silent')
    const ball = arsenal.calibers.get(def.action.caliber)
    expect(ball?.kind).toBe('ball')
    expect(ball?.propellant).toBe('none')
    expect(ball?.muzzleSpeed).toBeGreaterThanOrEqual(50)
    expect(ball?.muzzleSpeed).toBeLessThanOrEqual(70)
    // a 9.5 mm steel ball weighs 3.5 g
    expect(ball?.bulletGrams).toBeCloseTo(3.5, 1)
  })

  it('carries the energy of its ball: a few joules, less than an arrow', () => {
    const energy = arsenal.muzzleEnergy('steel_ball')
    expect(energy).toBeGreaterThan(5)
    expect(energy).toBeLessThan(arsenal.muzzleEnergy('arrow'))
  })
})

