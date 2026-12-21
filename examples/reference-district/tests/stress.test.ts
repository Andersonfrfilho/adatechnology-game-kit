import { describe, expect, it } from 'vitest'

import { DataError } from '../src/game/read'
import { parsePageChoice } from '../src/test/scenario'
import { STRESS_SYSTEMS, parseStressPlan, stressOptionsOf } from '../src/test/stress'
import { readJson, site } from './helpers'

const plan = parseStressPlan(readJson('recorte-1.stress.json'))

describe('the stress scene (?cena=estresse)', () => {
  it('opens on the night of pior, with its own plan', () => {
    expect(parsePageChoice('?cena=estresse')).toMatchObject({ scenario: 'pior', isStress: true })
    expect(parsePageChoice('?cena=pior')).toMatchObject({ scenario: 'pior', isStress: false })
  })

  it('fires the five actions of the brief, in order, inside the measure', () => {
    expect(plan.actions.map((action) => action.label)).toEqual(['pistola-poste', 'ak12-poste', 'ak12-mureta', 'rpg7-poste', 'granada-mureta'])
    expect(plan.actions.map((action) => action.kind)).toEqual(['fire', 'fire', 'fire', 'detonate', 'throw'])
    for (const action of plan.actions) expect(action.at + action.shot).toBeLessThan(plan.seconds)
  })

  it('parks the motorcycle and the aircraft of the fleet, and releases the horde in zones of the site', () => {
    expect(plan.vehicles.map((vehicle) => vehicle.ref)).toEqual(['commuter_motorcycle', 'attack_helicopter', 'transport_helicopter', 'light_attack_turboprop'])
    const zones = new Set(site.hordes.map((zone) => zone.id))
    for (const zone of plan.hordeZones) expect(zones.has(zone)).toBe(true)
    const options = stressOptionsOf(plan)
    expect(options).toMatchObject({ hordeZones: plan.hordeZones, standPoles: true, start: { x: plan.spot.x, z: plan.spot.z } })
    expect(options.extraProps).toHaveLength(plan.vehicles.length)
  })

  it('refuses a fire action with both rounds and seconds', () => {
    const json = structuredClone(readJson('recorte-1.stress.json')) as { actions: Record<string, unknown>[] }
    json.actions[0]!.seconds = 1
    expect(() => parseStressPlan(json)).toThrow(DataError)
  })

  it('tells the time in the groups the ruler reads (tools/gpu/stress-scene.mjs SYSTEM_GROUPS)', () => {
    expect(STRESS_SYSTEMS).toEqual(['desenho', 'fisica', 'destruicao', 'mundo', 'hordaIA', 'hordaDesenho', 'jogador', 'casasClima', 'ruaRedes', 'tiros', 'outros'])
  })
})
