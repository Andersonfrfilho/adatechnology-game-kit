import { createArsenal } from '@adatechnology/game-weapons'
import { describe, expect, it } from 'vitest'

import { DataError } from '../src/game/read'
import { BATTLE_PLAN, battleOptionsOf } from '../src/test/battle-plan'
import { parsePageChoice } from '../src/test/scenario'
import { STRESS_SYSTEMS, createStressDriver, parseStressPlan, stressOptionsOf } from '../src/test/stress'
import type { StressHost, StressPlan } from '../src/test/stress'
import { readJson, site } from './helpers'

const short = parseStressPlan(readJson('recorte-1.stress.json'), 'curto')
const long = parseStressPlan(readJson('recorte-1.stress.json'), 'longo')
const brokenCopy = (): { cases: Record<'curto' | 'longo', Record<string, unknown> & { actions: Record<string, unknown>[]; releases: Record<string, unknown>[]; phases: Record<string, unknown>[] }> } =>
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

  it('the long case measures the battle (?cena=batalha): five minutes in its six phases, each with its print', () => {
    expect(long.battle).toBe(true)
    expect(long.seconds).toBe(BATTLE_PLAN.seconds)
    expect(long.phases).toEqual(BATTLE_PLAN.phases)
    for (const phase of long.phases) expect(long.shots.some((shot) => shot.at >= phase.from && shot.at < phase.to)).toBe(true)
    // the battle's own script plays it: this one only writes the frames down
    expect(long.actions).toEqual([])
    expect(long.releases).toEqual([])
    expect(parsePageChoice('?cena=estresse')).toMatchObject({ isBattle: true })
    expect(parsePageChoice('?cena=batalha')).toMatchObject({ isBattle: true, isStress: false })
  })

  it('parks only the motorcycle (no aircraft stands: they fly), and fills only zones of the site', () => {
    expect(long.vehicles.map((vehicle) => vehicle.ref)).toEqual(['commuter_motorcycle'])
    const zones = new Set(site.hordes.map((zone) => zone.id))
    for (const plan of [short, long]) for (const zone of [...plan.hordeZones, ...plan.releases.map((release) => release.zone)]) expect(zones.has(zone)).toBe(true)
    expect(stressOptionsOf(long)).toEqual(battleOptionsOf(BATTLE_PLAN))
    expect(stressOptionsOf(short)).toMatchObject({ standPoles: true, start: { x: short.spot.x, z: short.spot.z } })
  })

  it('refuses a fire action with both rounds and seconds, a release over the reserve and a gap between phases', () => {
    const both = brokenCopy()
    both.cases.curto.actions[0]!.seconds = 1
    expect(() => parseStressPlan(both, 'curto')).toThrow(DataError)
    const over = brokenCopy()
    over.cases.longo.releases.push({ at: 10, zone: 'street_far', count: 5000 })
    expect(() => parseStressPlan(over)).toThrow(DataError)
    const gap = brokenCopy()
    gap.cases.longo.phases[1]!.from = 50
    expect(() => parseStressPlan(gap)).toThrow(DataError)
    const idle = brokenCopy()
    idle.cases.curto.actions = []
    expect(() => parseStressPlan(idle, 'curto')).toThrow(DataError)
  })

  it('tells the time in the groups the ruler reads (tools/gpu/stress-scene.mjs SYSTEM_GROUPS)', () => {
    expect(STRESS_SYSTEMS).toEqual(['desenho', 'fisica', 'destruicao', 'mundo', 'hordaIA', 'hordaDesenho', 'jogador', 'casasClima', 'ruaRedes', 'tiros', 'outros'])
  })
})

const STEP = 1 / 60

/** Plays `seconds` of a case's script against a host that writes every call down (a horde that walks by the clock of the steps, a body that dies now and then), and returns the list. */
function eventsOf(plan: StressPlan, seconds: number): string[] {
  const events: string[] = []
  let step = 0
  const round = (value: number): string => value.toFixed(6)
  const host: StressHost = {
    handOf: () => [10 + step * 0.001, 1.55, 20],
    pointOf: (to, height) => [to[0], height, to[1]],
    nearestAgent: () => [100 + (step % 600) * 0.1, 40],
    shoot: (origin, direction, energy, caliber) => void events.push(`${step} shot ${[...origin, ...direction].map(round).join(',')} ${round(energy)} ${caliber}`),
    move: (move) => void events.push(`${step} move ${JSON.stringify(move)}`),
    turn: () => undefined,
    release: (zone, count) => void events.push(`${step} release ${zone} ${count}`),
    blast: (action) => void events.push(`${step} ${action.kind} ${action.explosive} ${action.target.join(',')}`),
    isAlive: () => step % 5000 !== 4999,
    revive: () => void events.push(`${step} revive`),
  }
  const driver = createStressDriver(plan, host, createArsenal({ seed: plan.seed, locale: 'pt-BR' }), (action) => void events.push(`${step} begin ${plan.actions[action]?.label}`))
  for (; step < seconds / STEP; step++) driver.step(STEP)
  return events
}

describe('the stress script is deterministic', () => {
  it('the short case, twice with the same seed, makes the same calls', () => {
    const first = eventsOf(short, short.seconds)
    expect(first.filter((event) => event.includes(' shot ')).length).toBeGreaterThan(0)
    expect(first.filter((event) => event.includes(' begin ')).length).toBe(short.actions.length)
    expect(eventsOf(short, short.seconds)).toEqual(first)
  })

  it('another seed changes the shots (the seed is what the script varies by)', () => {
    const shots = (seed: number): string[] => eventsOf({ ...short, seed }, short.seconds).filter((event) => event.includes(' shot '))
    expect(shots(short.seed + 1)).not.toEqual(shots(short.seed))
  })
})
