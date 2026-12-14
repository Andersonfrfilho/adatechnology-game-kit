import '../../../test-support/canvas-2d'
import { engine } from '@adatechnology/game-floorplan'
import { postApocalypticStates, register as registerPostApocalyptic } from '@adatechnology/game-floorplan-post-apocalyptic'
import { describe, expect, it } from 'vitest'

import { makeHousesRoom } from './houses-scene-helper'
import { typologies } from './frontage-helpers'

/** Frames of 1/30 s the room runs after the build with nothing hitting it: a piece that has nothing holding it is off the house by then. */
const SETTLE_FRAMES = 90
/** The frames are run this many at a time, the event loop free in between (`breathe`). */
const SETTLE_CHUNK = 15
/** A template whose storeys start at this many is a tower: built at its lowest, in its normal state only (its own package checks it at height). */
const TOWER_FLOORS = 10
/** Longer than the throttle of vitest's task updates and their reply: a build blocks the worker for minutes, and an unread reply times its RPC out (60 s). */
const BREATH_MS = 250

const breathe = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, BREATH_MS))

/**
 * Every typology of the engine, by the test file that builds it (`assembly-stands-still-<group>.test.ts`): one file for all of them took ~14 min and ran the
 * CI's worker out of heap. A file is a process of its own, so each group starts with an empty heap, and CI deals the files to its shards by their time
 * (`test-support/test-durations.json`). The groups follow the typology packages; the heaviest houses and each tower stand apart.
 * `assembly-stands-still-coverage.test.ts` fails when a typology is in no group or in two.
 */
export const STANDS_STILL_GROUPS = {
  residential: ['apartment_basic', 'budget_semi_detached', 'apartment_modern', 'budget_slab_house', 'mid_modern_single_storey', 'mid_modern_townhouse', 'single_storey_a', 'townhouse'],
  'residential-high-end': ['high_end_contemporary', 'mansion'],
  'residential-tower': ['residential_tower'],
  'commercial-shops': ['market', 'pharmacy', 'supermarket', 'drugstore', 'gun_shop'],
  'commercial-public': ['police_station', 'emergency_room', 'school', 'gas_station', 'church', 'metalworks'],
  'office-tower': ['office_tower'],
  'rural-post-apocalyptic': ['farm', 'wood_frame_house', 'a_frame_chalet', 'log_cabin', 'shack', 'campsite', 'triage_tent'],
} as const satisfies Record<string, readonly string[]>

/** The kind of a piece of the house: its id up to the first `:`, without its numbers (`baseboard:wall_0_5:0:3` is a baseboard, `wall_0_4` a wall). */
const kindOf = (id: string): string => id.split(':')[0]!.replace(/(_\d+)+$/, '')

/**
 * What already falls or comes loose by itself on main (`template state: kind` → pieces, measured 2026-12-14 on origin/main d5eaa0bdb): a debt that only
 * shrinks. A kind that falls more often, or a fall not listed, fails its typology; one that falls less lowers its count here (the last test fails until it does).
 * - the towers' construction stages throw when the room lays their masonry (`BoxBatch.add`: Invalid array length), so they are not measured at all;
 * - the outside sconce of the wood-frame house hangs over its porch front, with no wall of the structure within its reach;
 * - the baseboards of the log cabin and the triage tent lie along walls that are no part of the structure (logs, canvas), and the walls the house draws round
 *   the triage tent hang on nothing;
 * - the campsite's water tank and the pipe out of it stand on nothing of the structure.
 */
export const FALLS_ON_MAIN: Readonly<Record<string, number>> = {
  'residential_tower normal: build fails (RangeError)': 1,
  'office_tower normal: build fails (RangeError)': 1,
  'wood_frame_house normal: lamp': 2,
  'wood_frame_house fortified: lamp': 2,
  'wood_frame_house abandoned: lamp': 2,
  'log_cabin normal: baseboard': 26,
  'log_cabin fortified: baseboard': 26,
  'log_cabin abandoned: baseboard': 26,
  'triage_tent normal: baseboard': 82,
  'triage_tent fortified: baseboard': 82,
  'triage_tent abandoned: baseboard': 82,
  'triage_tent normal: wall': 9,
  'triage_tent fortified: wall': 9,
  'triage_tent abandoned: wall': 9,
  'campsite normal: water_tank': 1,
  'campsite fortified: water_tank': 1,
  'campsite abandoned: water_tank': 1,
  'campsite normal: pipe': 1,
  'campsite fortified: pipe': 1,
  'campsite abandoned: pipe': 1,
}

typologies()
registerPostApocalyptic(engine)
export const TEMPLATES = engine.listTemplates()

/**
 * What of one house falls or comes loose with nothing hitting it, built as the houses room builds it: what nothing holds, and every piece of the house that
 * is off it after the room has run (a loose object of the world made of its parts, from the build on). A build that throws is reported as such.
 */
async function piecesOff(template: string, state: string, floors: number | undefined): Promise<string[]> {
  let room: Awaited<ReturnType<typeof makeHousesRoom>>
  try {
    room = await makeHousesRoom({ withStreet: false, template, state, ...(floors !== undefined ? { floors } : {}) })
  } catch (error) {
    return [`build fails (${error instanceof Error ? error.name : 'error'})`]
  }
  const world = room.world.destruction.world
  for (let frame = 0; frame < SETTLE_FRAMES; frame += SETTLE_CHUNK) {
    await breathe()
    room.step(SETTLE_CHUNK)
  }
  const out = new Set<string>()
  for (const { house } of room.module.houses) {
    for (const id of house.structure.unheld) out.add(id)
    const own = new Set(house.structure.parts.map((part) => part.id))
    for (const id of world.ids()) if (id !== house.destruction.id) for (const part of world.state(id)?.parts ?? []) if (own.has(part.id)) out.add(part.id)
    for (const group of world.state(house.destruction.id as string)?.groups.slice(1) ?? []) for (const id of group) out.add(id)
  }
  room.module.clear()
  return [...out].sort()
}

/** The tests of one group of `STANDS_STILL_GROUPS`: each of its typologies in each state, and its part of the debt still owed in full. */
export function describeStandsStill(group: keyof typeof STANDS_STILL_GROUPS): void {
  const ids: readonly string[] = STANDS_STILL_GROUPS[group]
  describe(`${group}: every typology, as the houses room builds it, stands still: nothing falls or comes loose without a hit`, () => {
    const counted = new Map<string, number>()
    for (const template of TEMPLATES.filter((candidate) => ids.includes(candidate.id))) {
      const lowest = template.floorRange?.[0] ?? 1, tower = lowest >= TOWER_FLOORS
      const states = tower ? ['normal'] : ['normal', ...postApocalypticStates]
      for (const state of states) {
        it(`${template.id} ${state}`, async () => {
          await breathe()
          const off = await piecesOff(template.id, state, tower ? lowest : undefined)
          const byKind = new Map<string, string[]>()
          for (const id of off) {
            const key = `${template.id} ${state}: ${id.startsWith('build fails') ? id : kindOf(id)}`
            byKind.set(key, [...(byKind.get(key) ?? []), id])
          }
          for (const [key, ids] of byKind) counted.set(key, ids.length)
          expect([...byKind].filter(([key, ids]) => ids.length > (FALLS_ON_MAIN[key] ?? 0)).map(([key, ids]) => `${key} (${ids.length}): ${ids.slice(0, 6).join(', ')}`)).toEqual([])
        }, 900000)
      }
    }

    it('every counted fall still falls as often: one that falls less lowers its count in FALLS_ON_MAIN', () => {
      expect(Object.entries(FALLS_ON_MAIN).filter(([key, count]) => ids.includes(key.split(' ')[0]!) && (counted.get(key) ?? 0) !== count).map(([key, count]) => `${key}: ${counted.get(key) ?? 0} of ${count}`)).toEqual([])
    })
  })
}
