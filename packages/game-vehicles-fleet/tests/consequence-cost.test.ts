import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COST_KINDS, COST_PER_THOUSAND, CONSEQUENCE_UNITS_PER_STEP, buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * Every step of the consequence queue that walks geometry declares its cost from what it is handed (`consequence-cost.ts`: vertices of the body's skin, triangles scanned),
 * and none may cost more than a step holds. Structural, not a clock: the calibration is the table in `consequence-cost.ts` (ms per 1000, with its date and load), the count is
 * the real one of each model in the catalogue. A blast on the first door and the first lid of each model, the queue drained, then every step that carries a count is checked.
 *
 * The kinds that do not fit yet are in `consequence-cost.ratchet.json` as `model:kind`. The list may only shrink: a pair that fits now must be taken out of it (the second test
 * fails while it stays), and a pair that is not in it and does not fit fails the first.
 */
const RATCHET = new Set<string>(JSON.parse(readFileSync(new URL('./consequence-cost.ratchet.json', import.meta.url), 'utf8')) as string[])

const first = (ids: readonly string[], word: string): string | undefined => ids.find((id) => id.startsWith(word))

/** `model:kind` of every step of the blast that costs more than a step holds, and of every kind whose reserved units are below its cost (capped at a step). */
function stepsOf(key: string): { over: Set<string>; fits: Set<string>; untruthful: Set<string> } {
  const kit = makeFleetKit('en')
  const item = buildVehicleItem(kit, key)
  const d = createVehicleDestructible(kit, item.vehicle, { id: key, frame: item.root })
  const ids = d.describe().parts.map((p) => p.id)
  const q = d.consequences()
  const over = new Set<string>()
  const fits = new Set<string>()
  const untruthful = new Set<string>()
  for (const part of [first(ids, 'door'), first(ids, 'lid')]) {
    if (!part) continue
    d.hit({ type: 'explosive', point: d.partWorldCenter(part), energy: 400000, radius: 3 })
    for (let f = 0; f < 120 && q.pending() > 0; f++) d.update!(1 / 60)
  }
  for (const e of q.schedule()) {
    if (e.cost === undefined) continue
    const id = `${key}:${e.kind}`
    if (e.cost > CONSEQUENCE_UNITS_PER_STEP) over.add(id)
    else fits.add(id)
    if (e.units < Math.min(e.cost, CONSEQUENCE_UNITS_PER_STEP)) untruthful.add(id)
  }
  d.dispose?.()
  return { over, fits, untruthful }
}

describe('what a queued step costs is a function of what it processes, and fits a step', () => {
  it('declares a unit rate for every kind that walks geometry', () => {
    for (const kind of Object.keys(COST_KINDS)) expect(COST_PER_THOUSAND[kind as keyof typeof COST_KINDS]).toBeGreaterThan(0)
  })

  const seen = { over: new Set<string>(), untruthful: new Set<string>() }
  it.each(fleetVehicleIds)('%s: no step processes more than a step holds, but the pairs of the ratchet list', (key) => {
    const r = stepsOf(key)
    r.over.forEach((x) => seen.over.add(x))
    r.untruthful.forEach((x) => seen.untruthful.add(x))
    expect([...r.over].filter((x) => !RATCHET.has(x))).toEqual([])
    // the units a step reserves are its cost, capped at a step, unless the pair is on the list
    expect([...r.untruthful].filter((x) => !RATCHET.has(x))).toEqual([])
  }, 120000)

  it('the ratchet list holds only pairs that still do not fit (it may only shrink)', () => {
    const stale = [...RATCHET].filter((x) => (fleetVehicleIds as readonly string[]).includes(x.split(':')[0]!) && !seen.over.has(x) && !seen.untruthful.has(x))
    expect(stale).toEqual([])
  })
})
