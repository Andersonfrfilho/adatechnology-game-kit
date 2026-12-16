import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import type { SkinWork } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'
import { DT, SCENARIOS } from './helpers/tear-scenarios'
import type { Scenario } from './helpers/tear-scenarios'

/**
 * Every way a door or lid comes off a car of the fleet goes through the car's consequence queue: no caller of `hit`, `update`, `crashVehicle` or the kit's blast hangs a
 * skin (`takeSkin`, the cuts of the door and the lid, the edges of the door) in its own frame. The skin is hung by a step of the queue or by the job of the tear
 * (`door-tear.ts`), a fixed number of frames after the tear, whether the cut is made by a worker or by the main thread (CLAUDE.md §14).
 *
 * The guard walks the whole catalogue through each entry that can tear a part (the table below), counts the work of hanging a skin through `skinProbe`, and fails a call that tore a
 * part and did that work itself, or any work that did not come from a queued step. The negative control turns on `tearsAtOnce` (the named opt-out) and must fail.
 */

/** What the destructible offers that is not a tear entry, and why (a method that is in neither table fails the guard below). */
const NOT_A_TEAR: Record<string, string> = {
  id: 'data',
  name: 'data',
  vehicle: 'data',
  model: 'data',
  collidesAs: 'data',
  describe: 'reads',
  proxy: 'reads',
  surfaceRay: 'reads',
  state: 'reads',
  serialize: 'reads',
  partName: 'reads',
  objectsOf: 'reads',
  status: 'reads',
  animations: 'reads',
  partWorldCenter: 'reads',
  detachedParts: 'reads',
  doorSkinCache: 'reads',
  doorTears: 'reads',
  tearForecast: 'reads',
  consequences: 'reads',
  driveReport: 'reads',
  reset: 'rebuilds the car whole: nothing is torn',
  dispose: 'ends the car',
  extinguish: 'puts a fire out',
  disassemble: 'takes the car apart on purpose (`by: tool`), a host call; not a hit',
  runEngine: 'engine heat: `update` and `hit` carry the wear that tears',
  rollFlat: 'wears a tyre, which is not a leaf',
  rollover: 'the kit rolls the body: the leaves come off by `update`/`afterBlast`',
  crumple: 'draws the body in, tears nothing',
  setPartSink: 'where a torn part goes',
}
const ENTRY_METHODS = ['hit', 'update', 'crashVehicle', 'kit.explode']

/** Runs one scenario on one model; answers the faults it found and how many leaves (doors and lids) were torn off. */
function run(model: string, scenario: Scenario, options: { tearsAtOnce?: boolean } = {}): { faults: string[]; leaves: number } {
  const kit = makeFleetKit('en')
  const item = buildVehicleItem(kit, model)
  const work: SkinWork[] = []
  const d = createVehicleDestructible(kit, item.vehicle, { id: model, frame: item.root, skinProbe: (w) => void work.push(w), ...options })
  const q = d.consequences()
  const faults: string[] = []
  const act = (label: string, run: () => void): void => {
    const lost = d.detachedParts().length
    const pending = q.pending()
    const before = work.length
    run()
    const did = work.length - before
    if (!did) return
    if (d.detachedParts().length > lost) faults.push(`${label} tore a part and ${did} skin work ran in its own call (${work.slice(before).join(',')})`)
    else if (!pending) faults.push(`${label}: ${did} skin work ran with nothing queued`)
  }
  const part = (role: string): string | undefined => d.model.parts.find((p) => p.role === role)?.id
  const update = (steps: number): void => {
    for (let i = 0; i < steps; i++) act('update', () => void d.update!(DT))
  }
  scenario({ kit, d, act, update, part })
  const leaves = d.detachedParts().filter((id) => d.model.parts.find((p) => p.id === id)?.role === 'door' || d.model.parts.find((p) => p.id === id)?.role === 'lid').length
  d.dispose?.()
  return { faults, leaves }
}

/** One model blocks the worker for about a second and the fleet for over a minute: between models the event loop reads vitest's reply to `onTaskUpdate` (60 s RPC timer). */
const yieldToRunner = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

describe('a torn part never hangs its skin in the frame of the call that tore it', () => {
  it('every public method of the destructible is a tear entry with a scenario or is listed as not tearing', () => {
    const kit = makeFleetKit('en')
    const item = buildVehicleItem(kit, 'midsize_sedan')
    const d = createVehicleDestructible(kit, item.vehicle, { id: 'sedan', frame: item.root })
    const known = new Set([...ENTRY_METHODS, ...Object.keys(NOT_A_TEAR)])
    const unclassified = Object.keys(d).filter((k) => !known.has(k))
    expect(unclassified, `entry ${unclassified.join(', ')} has no scenario: add it to SCENARIOS or to NOT_A_TEAR with the reason`).toEqual([])
    expect(Object.keys(SCENARIOS).length).toBeGreaterThanOrEqual(7)
  })

  const ids: readonly string[] = fleetVehicleIds
  for (const [name, scenario] of Object.entries(SCENARIOS)) {
    it(`${name}: the whole fleet (${ids.length} models) hangs no skin in the tearing call or step`, async () => {
      const faults: string[] = []
      let leaves = 0
      for (const model of ids) {
        const r = run(model, scenario)
        leaves += r.leaves
        for (const f of r.faults) faults.push(`${model}: ${f}`)
        await yieldToRunner()
      }
      expect(faults).toEqual([])
      // the scenario must have torn something, or it proves nothing
      expect(leaves, `${name} tore no door or lid anywhere in the fleet`).toBeGreaterThan(0)
    }, 600000)
  }

  it('negative control: with the opt-out forced on, the guard fails for each entry that was synchronous before', () => {
    // a blast hit and the kit's blast were deferred by their own scope before `detach` deferred by itself: the opt-out does not change them
    const already = new Set(['hit explosive', 'kit blast (afterBlast)'])
    const failed: string[] = []
    for (const [name, scenario] of Object.entries(SCENARIOS)) {
      if (already.has(name)) continue
      const r = run('midsize_sedan', scenario, { tearsAtOnce: true })
      if (r.faults.length > 0) failed.push(name)
    }
    expect(failed.sort()).toEqual(Object.keys(SCENARIOS).filter((n) => !already.has(n)).sort())
  }, 600000)
})
