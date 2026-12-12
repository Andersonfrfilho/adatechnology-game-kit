import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible, crashVehicle } from '@adatechnology/game-vehicles'
import type { SkinWork, VehicleDestructible, VehicleKit } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * Every way a door or lid comes off a car of the fleet goes through the car's consequence queue: no caller of `hit`, `update`, `crashVehicle` or the kit's blast hangs a
 * skin (`takeSkin`, the cuts of the door and the lid, the edges of the door) in its own frame. The skin is hung by a step of the queue or by the job of the tear
 * (`door-tear.ts`), a fixed number of frames after the tear, whether the cut is made by a worker or by the main thread (CLAUDE.md §14).
 *
 * The guard walks the whole catalogue through each entry that can tear a part (the table below), counts the work of hanging a skin through `skinProbe`, and fails a call that tore a
 * part and did that work itself, or any work that did not come from a queued step. The negative control turns on `tearsAtOnce` (the named opt-out) and must fail.
 */

const DT = 1 / 60
type Ctx = { kit: VehicleKit; d: VehicleDestructible; act: (label: string, run: () => void) => void; update: (steps: number) => void; part: (role: string) => string | undefined }
type Scenario = (c: Ctx) => void

const centre = (d: VehicleDestructible, id: string): [number, number, number] => d.partWorldCenter(id) as [number, number, number]

/** Hits a part until it is gone (`maxHits` calls at most), one `act` per call. */
function until(c: Ctx, id: string, maxHits: number, hit: () => void): void {
  for (let i = 0; i < maxHits && !c.d.detachedParts().includes(id); i++) {
    c.act('hit', hit)
    c.update(1)
  }
}

/** The tear entries: what the public surface of the destructible can do to a part, one scenario each. */
const SCENARIOS: Record<string, Scenario> = {
  'hit explosive': (c) => {
    for (const role of ['door', 'lid']) {
      const id = c.part(role)
      if (id) c.act('explosive hit', () => c.d.hit({ type: 'explosive', point: centre(c.d, id), energy: 400000, radius: 3 }))
    }
    c.update(60)
  },
  'update (fire to the tank)': (c) => {
    const tank = c.part('fuel_tank')
    if (!tank) return
    for (let i = 0; i < 1200 && !c.d.status().exploded; i++) {
      if (i % 10 === 0) c.act('flame', () => c.d.hit({ type: 'fire', point: centre(c.d, tank), radius: 0.6, temperature: 1500, duration: 0.5 }))
      c.update(1)
    }
    c.update(60)
  },
  'hit fire': (c) => {
    // the tank is brought to the edge, then the flames of the hit itself burst it: the call that tears is `hit`
    const tank = c.part('fuel_tank')
    if (!tank) return
    for (let i = 0; i < 200 && !c.d.status().exploded; i++) c.act('flame', () => c.d.hit({ type: 'fire', point: centre(c.d, tank), radius: 1, temperature: 1800, duration: 5 }))
    c.update(60)
  },
  'hit ballistic': (c) => {
    for (const role of ['door', 'lid']) {
      const id = c.part(role)
      if (id) until(c, id, 200, () => c.d.hit({ type: 'ballistic', part: id, point: centre(c.d, id), direction: [0, -0.2, 1], energy: 60000, caliber: 20 }))
    }
    c.update(60)
  },
  'hit blunt': (c) => {
    for (const role of ['door', 'lid']) {
      const id = c.part(role)
      if (id) until(c, id, 200, () => c.d.hit({ type: 'blunt', point: centre(c.d, id), energy: 90000, radius: 0.4, direction: [0, 0, 1] }))
    }
    c.update(60)
  },
  crash: (c) => {
    for (const role of ['door', 'lid']) {
      const id = c.part(role)
      if (!id) continue
      const at = centre(c.d, id)
      c.act('crash', () => void crashVehicle(c.d, { point: at, direction: [0, 0, 1], speed: 40, massKg: 1400, otherMassKg: Infinity, contactWidth: 1.5 }))
      c.update(1)
    }
    c.update(60)
  },
  'kit blast (afterBlast)': (c) => {
    const tank = c.part('fuel_tank')
    c.act('kit blast', () => c.kit.explode(c.d.vehicle, { delay: 0.6, skipBlastEffect: true, energy: 8e6, tank: tank ? centre(c.d, tank) : [0, 0.4, 0], mass: 1400 }))
    c.update(80)
  },
}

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
    it(`${name}: the whole fleet (${ids.length} models) hangs no skin in the tearing call or step`, () => {
      const faults: string[] = []
      let leaves = 0
      for (const model of ids) {
        const r = run(model, scenario)
        leaves += r.leaves
        for (const f of r.faults) faults.push(`${model}: ${f}`)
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
