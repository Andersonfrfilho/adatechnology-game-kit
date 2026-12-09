import { bodyImpulse, DEFAULT_BLAST_IMPULSE } from '@adatechnology/game-contracts'
import { buildVehicleItem, buildVehicleModel } from '@adatechnology/game-vehicles'
import type { VehicleContext } from '@adatechnology/game-vehicles'
import { describe, expect, it } from 'vitest'

import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

const GRAVITY = 9.8
const STEP = 1 / 60

/** A car's 55 l petrol tank going up: the energy every vehicle is given in the same-charge trial. */
const CAR_TANK_ENERGY = 1.2e6

/** Models whose rise still breaks the bound below: the count only shrinks. */
const LIFT_DEBT: readonly string[] = []

type Rise = { readonly height: number; readonly mass: number; readonly speed: number; readonly tankEnergy: number; readonly vehicle: VehicleContext }

/** From a firecracker to a bomb, joules. */
const SWEEP_ENERGIES: readonly number[] = [1e3, CAR_TANK_ENERGY, 5e7]

const kit = makeFleetKit('en')

/** Explodes one model standing alone and measures how high its body goes above where it stood, with its mass by its parts (the chassis body's mass) and the speed it left with. */
const riseOf = (key: string, energy?: number): Rise => {
  const vehicle = buildVehicleItem(kit, key).vehicle
  // a boat bobs on its own: its rise is read against an untouched twin
  const twin = vehicle.meta.kind === 'boat' ? buildVehicleItem(kit, key).vehicle : undefined
  const standing = vehicle.vehicle.position.y
  const parts = buildVehicleModel(kit, vehicle).parts
  const mass = parts.reduce((sum, part) => sum + part.mass, 0)
  // what the model says its own tank holds: a diesel, electric or tankless vehicle has no blast to rise on
  const tankEnergy = parts.find((part) => part.role === 'fuel_tank')?.explodes?.energy ?? 0
  kit.explode(vehicle, { now: true, mass, ...(energy !== undefined ? { energy } : {}) })
  let height = 0
  // the flight ends when it lands for good; the kit's 1.46 m of before lands in under two seconds
  for (let frame = 0; frame < 4 / STEP && vehicle.blast?.phase !== 'burnt'; frame++) {
    kit.tick(vehicle, STEP)
    if (twin) kit.tick(twin, STEP)
    height = Math.max(height, vehicle.vehicle.position.y - (twin ? twin.vehicle.position.y : standing))
  }
  kit.dispose(vehicle)
  if (twin) kit.dispose(twin)
  return { height, mass, speed: Math.sqrt(2 * GRAVITY * height), tankEnergy, vehicle }
}

/**
 * The fastest a blast under the floor can throw the body up: the reflected wave of the whole charge on the whole footprint, as if every square metre of the floor stood at the
 * nearest distance the wave fit reads, over the mass. Real floors stand farther from most of the charge, so a rise derived from the blast stays under it; a rise written by hand does not.
 */
const speedBoundOf = (rise: Rise, energy: number): number => {
  const meta = rise.vehicle.meta
  const footprint = ((meta.front ?? 1) - (meta.rear ?? -1)) * (meta.width ?? 1.7)
  return (bodyImpulse(energy * DEFAULT_BLAST_IMPULSE.tntPerJoule, 0) * footprint) / rise.mass
}

describe('a vehicle thrown up by its own tank blast', () => {
  // the wave pushes the floor it meets: the bigger the floor over the charge, the more impulse (speed x mass) the body takes, and the heavier the body, the less it rises for it
  it('the same charge lifts a bus far less than a car, and the body takes more impulse the more floor it shows the wave', () => {
    const bike = riseOf('commuter_motorcycle', CAR_TANK_ENERGY)
    const car = riseOf('midsize_sedan', CAR_TANK_ENERGY)
    const bus = riseOf('city_bus', CAR_TANK_ENERGY)
    const heights = `motorcycle ${bike.height.toFixed(2)} m, car ${car.height.toFixed(2)} m, bus ${bus.height.toFixed(2)} m`
    expect(car.height, heights).toBeGreaterThan(0.05)
    expect(bus.height, heights).toBeLessThan(car.height * 0.5)
    expect(bus.height, heights).toBeLessThan(bike.height * 0.5)
    expect(car.speed * car.mass, heights).toBeGreaterThan(bike.speed * bike.mass * 2)
    expect(bus.speed * bus.mass, heights).toBeGreaterThan(car.speed * car.mass)
  })

  it('on its own tank a motorcycle rises far less than a car, and a diesel bus does not leave the ground', () => {
    const bike = riseOf('commuter_motorcycle')
    const car = riseOf('midsize_sedan')
    const bus = riseOf('city_bus')
    const heights = `motorcycle ${bike.height.toFixed(2)} m, car ${car.height.toFixed(2)} m, bus ${bus.height.toFixed(2)} m`
    expect(bike.height, heights).toBeLessThan(car.height * 0.5)
    expect(bike.height, heights).toBeGreaterThan(0.02)
    expect(bus.height, heights).toBe(0)
  })

  it('across the whole fleet no rise carries more energy per kilogram than the blast of its own tank can give it', () => {
    const over: string[] = []
    for (const key of fleetVehicleIds) {
      const rise = riseOf(key)
      const bound = speedBoundOf(rise, rise.tankEnergy)
      // the energy per kilogram of the rise, g h, against the kinetic energy per kilogram of the fastest throw, v^2 / 2
      if (GRAVITY * rise.height > (bound * bound) / 2 + 1e-6) over.push(`${key}: ${(GRAVITY * rise.height).toFixed(1)} J/kg > ${((bound * bound) / 2).toFixed(1)} J/kg`)
    }
    expect(over.filter((line) => !LIFT_DEBT.includes(line.split(':')[0] ?? ''))).toEqual([])
    expect(LIFT_DEBT.filter((key) => !over.some((line) => line.startsWith(`${key}:`))), 'a model left the debt: take it off the list').toEqual([])
  })

  // the class guard: every model, a charge from a firecracker to a bomb: no NaN, nothing past what the wave can give, more charge never lifts less.
  // One test per model: a single test over the 69 of them blocks the worker for a minute and vitest's RPC to the main process times out.
  for (const key of fleetVehicleIds) {
    it(`${key}: from a tiny to a huge charge the rise is finite, within the wave bound and never falls as the charge grows`, () => {
      const problems: string[] = []
      let previous = 0
      for (const energy of SWEEP_ENERGIES) {
        const rise = riseOf(key, energy)
        const bound = speedBoundOf(rise, energy)
        if (!Number.isFinite(rise.height) || rise.height < 0) problems.push(`${key} @ ${energy} J: rise ${rise.height}`)
        else if (GRAVITY * rise.height > (bound * bound) / 2 + 1e-6) problems.push(`${key} @ ${energy} J: ${(GRAVITY * rise.height).toFixed(1)} J/kg > ${((bound * bound) / 2).toFixed(1)} J/kg`)
        if (rise.height + 1e-6 < previous) problems.push(`${key} @ ${energy} J: ${rise.height.toFixed(3)} m under the ${previous.toFixed(3)} m of the smaller charge`)
        previous = rise.height
      }
      expect(problems).toEqual([])
    })
  }
})
