import { fleetGroupOf } from '@adatechnology/game-vehicles-fleet'
import { createArsenal } from '@adatechnology/game-weapons'
import { describe, expect, it } from 'vitest'

import { BATTLE_PLAN } from '../src/test/battle-plan'
import { site } from './helpers'

/** The battle scene's script (`?cena=batalha`) is data: every name it uses exists, and the five minutes run in order, in their phases. */
/** The fleet's groups of road vehicles: a street parks these, and nothing that flies. */
const ROAD = ['cars', 'vans', 'motorcycles', 'pickups', 'suvs', 'heavy']

describe('the battle plan', () => {
  const plan = BATTLE_PLAN
  const arsenal = createArsenal({ seed: plan.seed, locale: 'pt-BR' })

  it('runs five minutes in contiguous phases, its events in order inside them', () => {
    expect(plan.seconds).toBeGreaterThanOrEqual(300)
    expect(plan.phases[0]!.from).toBe(0)
    expect(plan.phases[plan.phases.length - 1]!.to).toBe(plan.seconds)
    for (let index = 1; index < plan.phases.length; index++) expect(plan.phases[index]!.from).toBe(plan.phases[index - 1]!.to)
    for (let index = 1; index < plan.events.length; index++) expect(plan.events[index]!.at).toBeGreaterThanOrEqual(plan.events[index - 1]!.at)
    for (const event of plan.events) expect(event.at).toBeLessThan(plan.seconds)
  })

  it('arms the player and every survivor with guns of the arsenal, and shoots short of the haze', () => {
    for (const weapon of [plan.playerWeapon, ...plan.survivors.map((survivor) => survivor.weapon)]) expect(arsenal.create(weapon)).toBeTruthy()
    expect(plan.range).toBeGreaterThan(15)
    expect(plan.range).toBeLessThan(60)
  })

  it('releases the waves into zones of the site within the reserve, rockets come from survivors, the cameras follow aircraft that flew', () => {
    const zones = new Set(site.hordes.map((zone) => zone.id))
    for (const zone of plan.hordeZones) expect(zones.has(zone)).toBe(true)
    const survivors = new Set(plan.survivors.map((survivor) => survivor.id))
    const flown = new Set<string>()
    let released = 0
    for (const event of plan.events) {
      if (event.kind === 'release') {
        expect(zones.has(event.zone)).toBe(true)
        released += event.count
      }
      if (event.kind === 'rpg') expect(survivors.has(event.by)).toBe(true)
      if (event.kind === 'fallback') for (const id of Object.keys(event.survivors)) expect(survivors.has(id)).toBe(true)
      if (event.kind === 'aircraft') {
        expect(fleetGroupOf(event.ref)).toBeDefined()
        expect(ROAD).not.toContain(fleetGroupOf(event.ref))
        flown.add(event.id)
      }
      if (event.kind === 'camera' && event.mode === 'follow') expect(flown.has(event.aircraft)).toBe(true)
    }
    expect(released).toBeLessThanOrEqual(plan.reserveAgents)
  })

  it('parks only cars on the street (no aircraft stands: they fly)', () => {
    for (const prop of plan.props) {
      if (prop.kind !== 'vehicle') continue
      expect(ROAD).toContain(fleetGroupOf(prop.ref))
    }
  })
})
