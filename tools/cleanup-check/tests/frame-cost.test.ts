// What every catalogue item of every testing module costs a frame while it rests in the room (CLAUDE.md §15: no allocation per frame, a frame loop walks only what is
// awake): found by itself like the cleanup check, so a new item or a new module is measured with no one adding it. For each item: spawn it, let it settle, then over
// the measured frames read the heap bytes it adds to the empty room's frame and the work it asks for (rays into meshes, triangles, physics and destruction queries).
// Bytes are exact heap bytes (frames a collection ran in are left out) and the work is counted, not timed, so the numbers move with the code, not with the machine.
// An item never measured must rest for free (NEW_ITEM); the items that already cost something are listed in frame-cost.json with what they cost, a list whose numbers
// only go down: costing more fails, costing less says to lower the number (FRAME_COST_RECORD=1 writes the file anew from this run).
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { KIT_WORLD } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import type { TestableModule } from '@adatechnology/game-contracts'

import { measureFrames } from '../../../packages/game-test-room/tests/alloc/frame-alloc'
import { FRAME, NEEDS_OPTIONS, factories, roomOn } from './support/modules'
import { countPhysics, countThree, countWorldRays, workBetween, workSoFar } from './support/probes'
import type { FrameWork } from './support/probes'

const SETTLE_FRAMES = 60
const MEASURED_FRAMES = 30
const KB_WINDOWS = 3
/** What an item never measured may cost a frame at rest: no ray, no triangle, no query, and under 4 KB. The same item measured over 4 runs of the whole catalogue moved by up to 1.5 KB (the difference of two middle frames, the room's and the room with the item): the limit is well above that, so only a real allocation per frame crosses it. */
const NEW_ITEM = { kb: 4, meshRays: 0, triangles: 0, physicsQueries: 0, worldRays: 0 } as const
/** Slack on a listed number of KB: the middle frame moves a little with V8's tiers from run to run; counts are exact. */
const KB_SLACK = { factor: 1.5, plus: 2 }

type Cost = { kb: number } & FrameWork
type Ledger = { kbByNodeMajor: Record<string, Record<string, number>>; work: Record<string, FrameWork> }

const LEDGER_FILE = join(import.meta.dirname, 'frame-cost.json')
const ledger = JSON.parse(readFileSync(LEDGER_FILE, 'utf8')) as Ledger
const NODE_MAJOR = process.versions.node.split('.')[0] ?? ''
const RECORD = process.env.FRAME_COST_RECORD === '1'
/**
 * Whether the KB fail the run: only when asked (FRAME_COST_KB=1, the daily run or by hand). The same item at rest reads 3 KB in one run of the whole catalogue and 30 in
 * another, so a KB limit in CI fails on what ran before, not on the code (the owner's choice: CI judges the counts, which are exact; the KB are logged until they are).
 */
const JUDGE_KB = process.env.FRAME_COST_KB === '1'
const recorded: Ledger = { kbByNodeMajor: { ...ledger.kbByNodeMajor, [NODE_MAJOR]: {} }, work: {} }

/** A clock that moves a microsecond each time it is read: work is never cut by the time it took, and every run reads the same times. */
let fakeAt = 0
const fakeNow = (): number => (fakeAt += 0.001)

const round = (value: number): number => Math.round(value * 10) / 10
/** A listed count is the measured one rounded up: the item is never over its own number. */
const ceil = (value: number): number => Math.ceil(value * 10 - 1e-9) / 10

countThree()
// what the items draw by chance (a fruit that falls, a gust) is drawn the same on every run, whatever ran before: the stream starts again for each item
const SEED = 0x9e3779b9
let seed = SEED
const reseed = (): void => {
  seed = SEED
}
Math.random = (): number => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const engine = await createJoltEngine()
const all = await factories()

/**
 * What `frame` costs: the work per frame over the measured frames, and the KB of the middle frame of the cheapest of a few windows. An item that allocates every frame
 * does it in every window; what V8 makes now and then (an inline cache, code of a newly hot path) lands in one window and not the next, and is not the item's frame.
 */
async function frameCost(frame: () => void): Promise<Cost> {
  globalThis.gc?.()
  const before = workSoFar()
  let kb = Infinity
  for (let window = 0; window < KB_WINDOWS; window++) {
    const run = await measureFrames(frame, MEASURED_FRAMES)
    // a window every frame of which a collection cut says nothing about the bytes: it is not a window of no bytes
    if (run.frames > 0) kb = Math.min(kb, run.medianBytes / 1024)
  }
  if (kb === Infinity) throw new Error(`a collection ran in every one of the ${KB_WINDOWS * MEASURED_FRAMES} frames measured: nothing to read the bytes from`)
  return { kb, ...workBetween(before, workSoFar(), MEASURED_FRAMES * KB_WINDOWS) }
}

/** What is over the listed number (or over a new item's), in words; empty when nothing is. */
function overBudget(key: string, cost: Cost): string[] {
  const byNode = ledger.kbByNodeMajor[NODE_MAJOR]
  // with no numbers for this Node the test above fails once; the bytes of each item are not judged against another V8's
  const listedKb = byNode ? byNode[key] : Infinity
  const listedWork = ledger.work[key]
  const out: string[] = []
  const kbLimit = listedKb === undefined ? NEW_ITEM.kb : listedKb * KB_SLACK.factor + KB_SLACK.plus
  if (JUDGE_KB && cost.kb > kbLimit) out.push(`${round(cost.kb)} KB a frame at rest (limit ${round(kbLimit)})`)
  for (const name of ['meshRays', 'triangles', 'physicsQueries', 'worldRays'] as const) {
    const limit = listedWork?.[name] ?? NEW_ITEM[name]
    if (cost[name] > limit) out.push(`${round(cost[name])} ${name} a frame at rest (limit ${limit})`)
  }
  return out
}

describe('frame cost of every catalogue item at rest (allocation and work per frame)', () => {
  it('finds the modules of the SDK', () => {
    expect(all.length).toBeGreaterThan(5)
  })
  it(`says when this Node (${NODE_MAJOR}) has no KB in frame-cost.json: the work is judged on any Node, the bytes only on one they were recorded on`, () => {
    // each V8 allocates its own way: the KB are recorded per Node major (CI runs 22); on another the counts still hold and the bytes are only logged
    if (!ledger.kbByNodeMajor[NODE_MAJOR]) console.info(`frame-cost: no KB recorded for Node ${NODE_MAJOR}: bytes logged, not judged (FRAME_COST_RECORD=1 records them)`)
    expect(Object.keys(ledger.kbByNodeMajor).length).toBeGreaterThan(0)
  })
  for (const factory of all) {
    const key = `${factory.pkg} ${factory.name}`
    it(`${key}: each item at rest allocates and asks for no more than it is allowed`, async () => {
      let module: TestableModule
      try {
        module = factory.create({})
      } catch {
        expect(NEEDS_OPTIONS, `${key} cannot be built with no options`).toContain(key)
        return
      }
      const world = engine.createWorld({ ...KIT_WORLD })
      countPhysics(world)
      const room = roomOn(world)
      countWorldRays(room)
      const failures: string[] = []
      const lower: string[] = []
      try {
        try {
          room.loadModule(module)
        } catch {
          expect(NEEDS_OPTIONS, `${key} cannot be loaded with no options`).toContain(key)
          return
        }
        const step = (): void => {
          // the frame's budgets read the clock: on a real one a slower machine leaves more for later frames and the bytes move with the load; on this
          // one every frame of every run sees the same time pass, so the frame does the same work (CLAUDE.md §9: nothing here depends on the machine)
          const real = performance.now
          performance.now = fakeNow
          try {
            room.update(FRAME)
          } finally {
            performance.now = real
          }
        }
        for (let index = 0; index < SETTLE_FRAMES; index++) step()
        for (const item of module.items('en')) {
          // the empty room next to each item: what the room itself allocates drifts as V8 warms up over the module
          room.clear()
          reseed()
          for (let index = 0; index < SETTLE_FRAMES / 2; index++) step()
          const empty = await frameCost(step)
          try {
            room.spawn(item.id, [0, 0, -4], 0)
          } catch {
            // the cleanup check names an item that cannot spawn
            continue
          }
          for (let index = 0; index < SETTLE_FRAMES; index++) step()
          const raw = await frameCost(step)
          const cost: Cost = {
            kb: Math.max(0, raw.kb - empty.kb),
            // an item can also take work away from the empty room (the player stands on it instead of the floor): what it adds is never below none
            meshRays: Math.max(0, raw.meshRays - empty.meshRays),
            triangles: Math.max(0, raw.triangles - empty.triangles),
            physicsQueries: Math.max(0, raw.physicsQueries - empty.physicsQueries),
            worldRays: Math.max(0, raw.worldRays - empty.worldRays),
          }
          const id = `${factory.pkg}/${item.id}`
          const costly = cost.kb > NEW_ITEM.kb / 2 || cost.meshRays > 0 || cost.triangles > 0 || cost.physicsQueries > 0 || cost.worldRays > 0
          if (costly) {
            recorded.kbByNodeMajor[NODE_MAJOR]![id] = ceil(cost.kb)
            recorded.work[id] = { meshRays: ceil(cost.meshRays), triangles: ceil(cost.triangles), physicsQueries: ceil(cost.physicsQueries), worldRays: ceil(cost.worldRays) }
          }
          console.info(`frame-cost ${id}: ${round(cost.kb)} KB, ${round(cost.meshRays)} mesh rays, ${round(cost.triangles)} triangles, ${round(cost.physicsQueries)} physics, ${round(cost.worldRays)} world rays`)
          failures.push(...overBudget(id, cost).map((text) => `${id}: ${text}`))
          const listed = ledger.work[id]
          if (listed && (cost.meshRays < listed.meshRays || cost.triangles < listed.triangles || cost.physicsQueries < listed.physicsQueries || cost.worldRays < listed.worldRays)) lower.push(id)
        }
        room.clear()
      } finally {
        room.dispose()
        world.dispose()
      }
      if (lower.length) console.info(`frame-cost: ${key}: cheaper than listed, lower frame-cost.json (FRAME_COST_RECORD=1): ${lower.join(', ')}`)
      if (RECORD) writeFileSync(LEDGER_FILE, `${JSON.stringify(recorded, null, 2)}\n`)
      expect(failures, `${key}: items that cost more at rest than allowed (a new item must rest for free; a listed one only gets cheaper)`).toEqual([])
    }, 1_200_000)
  }
})
