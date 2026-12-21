import { describe, expect, it } from 'vitest'

import { DataError } from '../src/game/read'
import { parsePageChoice } from '../src/test/scenario'
import { STRESS_SYSTEMS, parseStressPlan, stressOptionsOf } from '../src/test/stress'
import { readJson, site } from './helpers'

const short = parseStressPlan(readJson('recorte-1.stress.json'), 'curto')
const long = parseStressPlan(readJson('recorte-1.stress.json'), 'longo')
const brokenCopy = (): { cases: { longo: Record<string, unknown> & { actions: Record<string, unknown>[]; releases: Record<string, unknown>[]; phases: Record<string, unknown>[] } } } =>
  structuredClone(readJson('recorte-1.stress.json')) as ReturnType<typeof brokenCopy>

describe('the stress scene (?cena=estresse)', () => {
  it('opens on the night of pior, the five-minute script by default and the short case on &caso=curto', () => {
    expect(parsePageChoice('?cena=estresse')).toMatchObject({ scenario: 'pior', isStress: true, stressCase: 'longo' })
    expect(parsePageChoice('?cena=estresse&caso=curto')).toMatchObject({ isStress: true, stressCase: 'curto' })
    expect(parsePageChoice('?cena=pior')).toMatchObject({ scenario: 'pior', isStress: false })
  })

  it('the short case fires the five isolated shots of the brief, in order, inside its measure', () => {
    expect(short.actions.map((action) => action.label)).toEqual(['pistola-poste', 'ak12-poste', 'ak12-mureta', 'rpg7-poste', 'granada-mureta'])
    for (const shot of short.shots) expect(shot.at).toBeLessThan(short.seconds)
  })

  it('the long case plays at least five minutes in six phases, each with its print', () => {
    expect(long.seconds).toBeGreaterThanOrEqual(300)
    expect(long.phases.map((phase) => phase.id)).toEqual(['1-chegada', '2-sem-carro', '3-tiroteio', '4-explosoes', '5-invasao', '6-rescaldo'])
    for (const phase of long.phases) expect(long.shots.some((shot) => shot.at >= phase.from && shot.at < phase.to)).toBe(true)
    const kinds = new Set(long.actions.map((action) => action.kind))
    expect([...kinds].sort()).toEqual(['detonate', 'fire', 'throw'])
    expect(long.actions.some((action) => action.kind === 'fire' && action.target === 'horda')).toBe(true)
    expect(long.moves.some((move) => move.mode === 'first')).toBe(true)
    expect(long.releases.reduce((sum, release) => sum + release.count, 0)).toBeLessThanOrEqual(long.reserve)
  })

  it('parks the motorcycle and the aircraft of the fleet, and fills only zones of the site', () => {
    expect(long.vehicles.map((vehicle) => vehicle.ref)).toEqual(['commuter_motorcycle', 'attack_helicopter', 'transport_helicopter', 'light_attack_turboprop'])
    const zones = new Set(site.hordes.map((zone) => zone.id))
    for (const plan of [short, long]) for (const zone of [...plan.hordeZones, ...plan.releases.map((release) => release.zone)]) expect(zones.has(zone)).toBe(true)
    const options = stressOptionsOf(long)
    expect(options).toMatchObject({ zombies: 1200, hordeReserve: 800, standPoles: true, start: { x: long.spot.x, z: long.spot.z } })
    expect(options.extraProps).toHaveLength(long.vehicles.length)
  })

  it('refuses a fire action with both rounds and seconds, a release over the reserve and a gap between phases', () => {
    const both = brokenCopy()
    both.cases.longo.actions[0]!.seconds = 1
    expect(() => parseStressPlan(both)).toThrow(DataError)
    const over = brokenCopy()
    over.cases.longo.releases[0]!.count = 5000
    expect(() => parseStressPlan(over)).toThrow(DataError)
    const gap = brokenCopy()
    gap.cases.longo.phases[1]!.from = 50
    expect(() => parseStressPlan(gap)).toThrow(DataError)
  })

  it('tells the time in the groups the ruler reads (tools/gpu/stress-scene.mjs SYSTEM_GROUPS)', () => {
    expect(STRESS_SYSTEMS).toEqual(['desenho', 'fisica', 'destruicao', 'mundo', 'hordaIA', 'hordaDesenho', 'jogador', 'casasClima', 'ruaRedes', 'tiros', 'outros'])
  })
})
