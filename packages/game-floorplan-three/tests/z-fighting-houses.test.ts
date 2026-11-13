import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { engine } from '@adatechnology/game-floorplan'
import { checkZFightingLedger } from '@adatechnology/golden-tool'
import type { ZFightingCase } from '@adatechnology/golden-tool'
import { describe, expect, it } from 'vitest'

import { ZFIGHT_SEEDS, houseConflicts, houseTemplates, pairKey } from './helpers/z-fighting-houses'

/**
 * Every template the engine lists, at every construction level 0 to 8 and the seeds of the plan tests, drawn whole (structure, roof, gutters, downpipes,
 * installations, interactables, terrain, spoil mounds, trenches and wall chases) and walked through the near-coplanar detector (depth-buffer precision at
 * 30 m, the game camera). New conflicts fail; the known ones are in a ledger that only goes down (`UPDATE_ZFIGHT=1` lowers it, never raises it).
 * `ZFIGHT_DUMP=<file>` writes every conflict group with its levels and a sample position, for specs/z-fighting-houses-report.md.
 */
const LEDGER = join(process.cwd(), 'tests/fixtures/z-fighting-houses-ledger.json')
const DUMP = process.env.ZFIGHT_DUMP
const PER_PAIR_CAP = 200

interface Group { count: number; levels: Set<number>; seeds: Set<number>; sample: { level: number; seed: number; at: number[]; labels: string; separation: number | undefined } }
const groups = new Map<string, Group>()
const visited = new Set<string>()
const skipped: Record<string, string> = {}

describe('z-fighting of the houses', () => {
  for (const template of houseTemplates()) {
    it(template, () => {
      visited.add(template)
      for (const seed of ZFIGHT_SEEDS) {
        const result = houseConflicts(template, seed, PER_PAIR_CAP)
        if (result.skipped) skipped[template] = result.skipped
        for (const { hit, level } of result.conflicts) {
          const key = `${template} | ${pairKey(hit)}`
          const group = groups.get(key) ?? { count: 0, levels: new Set(), seeds: new Set(), sample: { level, seed, at: hit.point.map((v) => +v.toFixed(2)), labels: `${hit.labelA} | ${hit.labelB}`, separation: hit.separation } }
          group.count++
          group.levels.add(level)
          group.seeds.add(seed)
          groups.set(key, group)
        }
      }
      expect(skipped[template], `${template} could not be built with construction stages`).toBeUndefined()
    }, 1_800_000)
  }

  it('walked every listed template (towers excepted, as in the plan tests) and finds no conflict beyond the ledger', () => {
    const listed = (engine.listTemplates() as unknown as readonly { id: string; floorRange: readonly [number, number] | null }[]).filter((t) => (t.floorRange?.[0] ?? 1) < 10).map((t) => t.id)
    expect([...visited].sort()).toEqual(listed.sort())
    if (DUMP) writeFileSync(DUMP, JSON.stringify({ skipped, groups: [...groups].map(([key, g]) => ({ key, count: g.count, levels: [...g.levels].sort(), seeds: [...g.seeds], sample: g.sample })) }))
    const cases: ZFightingCase[] = [...groups].map(([id, g]) => ({ id, hits: g.count, detail: `  level ${g.sample.level}, seed ${g.sample.seed}, at (${g.sample.at.join(', ')}): ${g.sample.labels}` }))
    const { problems } = checkZFightingLedger({ file: LEDGER, cases, update: process.env.UPDATE_ZFIGHT === '1' })
    expect(problems, problems.join('\n')).toEqual([])
  })
})
