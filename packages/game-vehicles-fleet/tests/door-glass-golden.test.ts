import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { legacyZoneId } from '@adatechnology/game-vehicles'
import recorded from './fixtures/golden-door-glass.json'
import { digest } from './helpers/digest'
import { DOOR_GLASS_FIXES, FLAGS, kitFor } from './helpers/golden'

/**
 * The goldens of the models whose door window was divided at the door's edge (owner decision 2026-11-28, helpers/golden.ts `DOOR_GLASS_FIXES`):
 * their zones and parts, their look in each state and the health, overall and look after each scenario, as the golden tests compare them. `UPDATE_DOOR_GLASS=1` records them.
 */
const FIXTURE = join(process.cwd(), 'tests/fixtures/golden-door-glass.json')

function record(key: string): Record<string, unknown> {
  const kit = kitFor('pt-BR')
  const look = (state: 'intact' | 'damaged' | 'modified') => digest(kit.build(key, state))
  const scenarios: Record<string, unknown> = {}
  for (const id of Object.keys(FLAGS)) {
    const c = kit.build(key, 'intact')
    const res = kit.zoneScenario(c, id)
    const health: Record<string, number> = {}
    for (const z of c.zones) if (res.health[z.id] != null) health[legacyZoneId(z)] = res.health[z.id]
    kit.applyZones(c, res)
    scenarios[id] = { ...digest(c), health, overall: kit.zoneOverall(c) }
  }
  const c = kit.build(key, 'intact')
  const zones = c.zones.map((z) => [legacyZoneId(z), z.name])
  const parts = c.parts.map((p) => [p.kind, p.label])
  return { intact: look('intact'), damaged: look('damaged'), modified: look('modified'), scenarios, zones, parts }
}

describe('goldens after the door window ends with the door', () => {
  if (process.env.UPDATE_DOOR_GLASS) {
    it('records the fixture', () => {
      const out: Record<string, unknown> = {}
      for (const key of [...DOOR_GLASS_FIXES].sort()) out[key] = record(key)
      writeFileSync(FIXTURE, JSON.stringify(out, null, 1) + '\n')
    }, 600000)
    return
  }
  it('has a recording of every model in DOOR_GLASS_FIXES, and of no other', () => {
    expect(Object.keys(recorded).sort()).toEqual([...DOOR_GLASS_FIXES].sort())
  })
})
