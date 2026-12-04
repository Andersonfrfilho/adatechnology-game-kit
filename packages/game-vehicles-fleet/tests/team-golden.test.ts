import { describe, expect, it } from 'vitest'
import { legacyZoneId } from '@adatechnology/game-vehicles'
import { assertMatchesGolden, createEventRecorder, createGoldenRecord, diffGolden, withDeterminism } from '@adatechnology/golden-tool'
import type { GoldenRecord } from '@adatechnology/golden-tool'
import { legacyVehicleSeeds } from '../src'
import civicGolden from './fixtures/team-golden/garage-civico.json'
import hatchGolden from './fixtures/team-golden/garage-hatch.json'
import popularGolden from './fixtures/team-golden/garage-popular.json'
import sedaGolden from './fixtures/team-golden/garage-seda.json'
import { makeFleetKit } from './helpers/kit'

// Owner decision (2026-11-12 §13 & 2026-11-24 Spec 012 R6): flush parts moved 1-3 mm to remove z-fighting and cabin cushions/headliner/dash moved to real R6 clearances.
// 2026-11-28 (owner): the side built as a real one (seams on the curve, the character line a fold with no black line): four objects fewer per car.
// The scene keeps every object, material, event and external dimension of the page; only interior/flush node hashes differ.
const Z_FIGHTING_FIXES: ReadonlySet<string> = new Set(['compact_hatch', 'entry_hatch', 'midsize_sedan', 'fastback_sedan'])
const objectsOf = (record: GoldenRecord): Record<string, number> => Object.fromEntries(Object.entries(record.scenes).map(([state, scene]) => [state, scene.objects]))
// Owner request (2026-11-29, "pode fazer e todas as outras peças que deveriam ter"): the gaps round the doors, hood, lid and fuel door are drawn as the
// makers do, thin and a little darker than the paint. The door and lid gaps replace the page's bars one for one; the hood's gap on the body is the one
// object the page did not have, so every state has exactly one object more than the page.
const HOOD_GAP_OBJECTS = 1
// 2026-12-03: the page's fin on the roof stood in the air over the roof's curve; a base laid on the drawn roof under it is one more object (roof-mount.ts).
const FIN_BASE_OBJECTS = 1
// 2026-12-04 (the owner's review of the sedan's front and rear): the rubber round the windshield and the rear window is one ring each instead of
// four bars (-6), a dark rim round each lamp (+4; the entry hatch has six lamps, +6), a holder under each plate (+2) and the flange round the
// hood's opening (+1)
const SEDAN_REVIEW_OBJECTS: Readonly<Record<string, number>> = { compact_hatch: 1, midsize_sedan: 1, fastback_sedan: 1, entry_hatch: 3 }
const pageObjectsOf = (record: GoldenRecord, vehicleKey: string): Record<string, number> =>
  Object.fromEntries(
    Object.entries(objectsOf(record)).map(([state, n]) => [state, n + HOOD_GAP_OBJECTS + FIN_BASE_OBJECTS + (SEDAN_REVIEW_OBJECTS[vehicleKey] ?? 0)]),
  )

function expectSameScenes(vehicleKey: string, golden: GoldenRecord, sdk: GoldenRecord): void {
  if (!Z_FIGHTING_FIXES.has(vehicleKey)) return assertMatchesGolden(golden, sdk)
  expect(objectsOf(sdk)).toEqual(pageObjectsOf(golden, vehicleKey))
  assertMatchesGolden({ ...golden, scenes: {} }, { ...sdk, scenes: {} })
}

const STATES = ['intact', 'damaged', 'modified'] as const
const SCENARIOS = ['front_crash', 'rollover'] as const

/** The SDK side of tools/golden/captures/vehicle-garage.js: same states, same scenarios, same seed. */
function recordSdkVehicle(vehicleKey: string, seed: number): GoldenRecord {
  return withDeterminism({ seed }, () => {
    const kit = makeFleetKit('pt-BR')
    const recorder = createEventRecorder()
    const scenes = Object.fromEntries(STATES.map((state) => [state, kit.build(vehicleKey, state).root]))
    const vehicle = kit.build(vehicleKey, 'intact')
    for (const id of SCENARIOS) {
      const result = kit.zoneScenario(vehicle, id)
      const flags = Object.keys(result.flags).filter((flag) => result.flags[flag]).sort()
      const health: Record<string, number> = {}
      for (const zone of vehicle.zones) if (result.health[zone.id] != null) health[legacyZoneId(zone)] = result.health[zone.id]
      recorder.record('scenario', { id, flags, health })
    }
    return createGoldenRecord({ name: `garage-${legacyVehicleSeeds[vehicleKey]}`, seed, events: recorder.events(), scenes })
  })
}

describe('team golden: Garagem artifact', () => {
  const golden = hatchGolden as unknown as GoldenRecord

  it('builds compact_hatch with the same scene hash as the page, in every state', () => {
    const sdk = recordSdkVehicle('compact_hatch', golden.seed)
    if (Z_FIGHTING_FIXES.has('compact_hatch')) expect(objectsOf(sdk)).toEqual(pageObjectsOf(golden, 'compact_hatch'))
    else expect(diffGolden({ ...golden, events: [] }, { ...sdk, events: [] })).toEqual([])
  })

  it('breaks compact_hatch with the same events as the page', () => {
    const sdk = recordSdkVehicle('compact_hatch', golden.seed)
    assertMatchesGolden({ ...golden, scenes: {} }, { ...sdk, scenes: {} })
  })

  it('reports a readable diff when the build differs', () => {
    const sdk = recordSdkVehicle('midsize_sedan', golden.seed)
    expect(() => assertMatchesGolden(golden, { ...sdk, name: golden.name })).toThrow(/differs from the golden[\s\S]*node #/)
  })
})

describe('team golden: Garagem artifact, the other cars of V1', () => {
  const cases: Array<[string, GoldenRecord]> = [
    ['midsize_sedan', sedaGolden as unknown as GoldenRecord],
    ['entry_hatch', popularGolden as unknown as GoldenRecord],
    ['fastback_sedan', civicGolden as unknown as GoldenRecord],
  ]
  it.each(cases)('%s matches the page in every state and scenario', (vehicleKey, golden) => {
    expectSameScenes(vehicleKey, golden, recordSdkVehicle(vehicleKey, golden.seed))
  })
})
