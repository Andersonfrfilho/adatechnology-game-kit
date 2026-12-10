import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import type { DamageType } from '@adatechnology/game-contracts'
import * as THREE from 'three'
import { createDestruction } from '@adatechnology/game-destruction'
import { createTerrain } from '@adatechnology/game-terrain'
import { createDestructionRenderer, type Piece } from '@adatechnology/game-destruction-three'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../src'
import { cornerSpeed, floatingObjects, UNSETTLED_DEBT } from './helpers/broken-checks'
import { KNOWN, MENDED } from './helpers/property-break-debt'
import { fakeDocument } from './helpers/fake-document'
import { physicsOption } from './setup-physics'
import { interactives } from './helpers/interactives'
import { createRiseWatch } from './helpers/rise-watch'

/**
 * The catalogue guards with nobody choosing the case (docs/analise-arquitetura-e-validacao-2026-11.md, 10.3 and 10.4 item 6): a piece of furniture of the catalogue, at a
 * size between a third and three times its own each way, its parts broken in an order and by blows drawn from a seed, keeps the invariants the guards hold. A failure
 * prints the seed and the case shrunk to the smallest that still fails; `FC_SEED` and `FC_PATH` replay it.
 */
const DEFAULT_SEED = 20261128
const SEED = Number(process.env.FC_SEED ?? DEFAULT_SEED)
const RUNS = Number(process.env.FC_NUM_RUNS ?? 24)
/** `FC_SHRINK=0` lists the failing cases without shrinking them (to count the debt of a seed). */
const SHRINK = process.env.FC_SHRINK !== '0'
const STEP = 1 / 60
const EARLY_STEPS = 6
const BETWEEN = 0.75
const AT_REST = 0.3
/** The guards' limits: `broken-catalogue-spin` (corner gain), `long-debris-settles` (rise and seconds to rest), `broken-catalogue-settles` (what is not at rest). */
const EARLY_GAIN = 4.5
/** Most (m) a piece or a fragment may rise above the highest its own motion could have carried it (`reach`): energy the engine made, not a real trip or bounce. */
const RISE = 0.3
/** The shortest debris (m, its longest side) the rise is judged on: `long-debris-settles` drops pieces from 10 cm up; a splinter thrown by the blow is the blow's.  */
const DEBRIS = 0.1
const SETTLED = 12
const WATCH = 1
const MOVED = 1e-3
const AWAKE = 0.05


const catalog = defaultFurnitureCatalog()
const types = [...new Set(catalog.map((entry) => entry.type))]
const BLOWS: readonly DamageType[] = ['blunt', 'slash', 'ballistic']

type Blow = { readonly type: DamageType; readonly energy: number; readonly turn: number }
type Case = { readonly type: string; readonly wide: number; readonly deep: number; readonly tall: number; readonly order: readonly number[]; readonly blows: readonly Blow[] }

/** A factor of size, in steps of 3^(1/10) from a third (shrinking toward 1, the catalogue's own). */
const scale = fc.integer({ min: -10, max: 10 }).map((k) => 3 ** (k / 10))
/**
 * A blow as a hand, a tool or a gun gives it, 60 J to 4 kJ (a shove to a rifle; shrinking toward 1 kJ blunt along -z), repeated until the part breaks: the guards' 20 kJ
 * throws a board of 30 cm 9 m up from a blow along the floor, a defect of its own (see the PR) that would make every case fail the same way.
 */
const blow = fc.record({ type: fc.constantFrom(...BLOWS), energy: fc.integer({ min: -8, max: 4 }).map((k) => 1000 * 2 ** (k / 2)), turn: fc.integer({ min: 0, max: 7 }) })
/** Most blows a part takes before it is left whole (`long-debris-settles` shoots a board up to 60 times). */
const BLOWS_PER_PART = 60
const caseOf = fc.record({ type: fc.constantFrom(...types), wide: scale, deep: scale, tall: scale, order: fc.array(fc.nat(99), { maxLength: 32 }), blows: fc.array(blow, { maxLength: 8 }) })

/** What of the invariants the case breaks, each as a line naming the piece and the value; empty when it keeps them all. */
function violationsOf(c: Case): string[] {
  const entry = catalog.find((one) => one.type === c.type)
  let made: ReturnType<typeof furnitureSpec>
  try {
    made = furnitureSpec(THREE, c.type, { vegetationSpecies: defaultVegetationSpecies(), catalog, document: fakeDocument, interactives, options: { chairs: false }, w: (entry?.w ?? 1) * c.wide, d: (entry?.d ?? 1) * c.deep, h: (entry?.h ?? 1) * c.tall })
  } catch {
    return []
  }
  const scene = new THREE.Scene()
  const world = createDestruction()
  // the ground the piece is laid in: dug where it is set into it (a pool's pit), as every room and house that lays it digs it (`FurnitureSpecResult.pits`)
  const ground = made.pits?.length ? createTerrain({ bounds: [-20, -20, 20, 20], cellSize: 0.1, layout: { surface: 'lawn', excavations: made.pits } }) : null
  const dug = ground ? { groundAt: (x: number, z: number) => ground.heightAt(x, z), terrainAt: (x: number, z: number) => ground.heightAt(x, z) } : {}
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, ...dug })
  const id = world.add(made.spec, { id: c.type })
  const root = made.build(THREE)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind(id, root)
  if (!made.fixed) renderer.makePiece(id)
  const found: string[] = []
  const rise = createRiseWatch({ limit: RISE, step: STEP })
  const firstCentres = new Map<object, readonly number[]>()
  const watchRise = (): void => {
    // a piece by its centre of mass in the world (its root may sit anywhere), a fragment by its middle
    for (const piece of renderer.pieces()) rise.look(piece.root as THREE.Object3D, `piece ${piece.objectId}`, materialPointOf(piece, firstCentres))
    scene.traverse((node) => {
      if (node.name === 'fragment' && Math.max(node.scale.x, node.scale.y, node.scale.z) >= DEBRIS) rise.look(node, `debris ${node.scale.toArray().map((v) => v.toFixed(2)).join(' x ')} m`, node.position)
    })
    rise.endStep()
  }
  const run = (seconds: number, part: string | null): void => {
    const rested = new Map<Piece, number>()
    if (part) for (const piece of renderer.pieces()) if (Math.hypot(...piece.velocity) < AT_REST && cornerSpeed(piece) < AT_REST) rested.set(piece, cornerSpeed(piece))
    let step = 0
    for (let t = 0; t < seconds; t += STEP) {
      world.update(STEP)
      renderer.update(STEP)
      watchRise()
      if (++step > EARLY_STEPS) continue
      for (const [piece, before] of rested) {
        const gain = cornerSpeed(piece) - before
        if (gain <= EARLY_GAIN) continue
        found.push(`gain: ${piece.objectId} (${piece.mass.toFixed(1)} kg) ${gain.toFixed(1)} m/s at a corner after ${part} broke`)
        rested.delete(piece)
      }
    }
  }
  run(1, null)
  const parts = [...made.spec.parts]
    .map((part, i) => ({ part, key: c.order[i % Math.max(1, c.order.length)] ?? 0 }))
    .sort((a, b) => a.key - b.key || (a.part.position?.[1] ?? 0) - (b.part.position?.[1] ?? 0))
    .map(({ part }) => part)
  parts.forEach((part, i) => {
    const hit = c.blows[i % Math.max(1, c.blows.length)] ?? { type: 'blunt', energy: 1000, turn: 0 }
    const angle = (hit.turn * Math.PI) / 4
    const at: [number, number, number] = [part.position?.[0] ?? 0, part.position?.[1] ?? 0, part.position?.[2] ?? 0]
    for (let n = 0; n < BLOWS_PER_PART; n++) {
      const state = world.part(id, part.id)
      if (!state || state.status === 'broken' || state.status === 'ashes' || state.status === 'melted') break
      world.hitPart(id, part.id, { type: hit.type, point: at, direction: [-Math.sin(angle), 0, -Math.cos(angle)], energy: hit.energy, radius: 0.05, caliber: 9, source: 'test' })
    }
    run(BETWEEN, part.id)
  })
  run(SETTLED, null)
  const rose = rise.worst()
  if (rose) found.push(`rise: ${rose.what}, ${rose.by.toFixed(2)} m above it`)
  for (const floating of floatingObjects(world, renderer, scene)) found.push(`floating: ${floating} is still and held by nothing`)
  const restless = unsettled(scene, renderer, () => run(WATCH, null))
  if (restless && UNSETTLED_DEBT[c.type] !== restless) found.push(`unsettled: its ${restless} still moves ${SETTLED} s after the last part broke`)
  return found
}

/**
 * Where the piece's centre was when first seen, carried with it (a point of the body, in the world). The piece's own `localCenter` is the box of what is left of it and moves
 * when a part breaks off (a table that loses its legs: 0.34 m to 0.65 m with nothing moved), which is no rise of anything.
 */
const materialPointOf = (piece: Piece, firstCentres: Map<object, readonly number[]>): THREE.Vector3 => {
  const root = piece.root as THREE.Object3D
  const first = firstCentres.get(root) ?? [...piece.localCenter]
  firstCentres.set(root, first)
  return root.localToWorld(new THREE.Vector3(...first))
}

/** What still moves while `watch` runs: 'debris' (a fragment that kept its size moved), 'piece' (a loose piece awake and moving), or null. */
function unsettled(scene: THREE.Scene, renderer: ReturnType<typeof createDestructionRenderer>, watch: () => void): 'debris' | 'piece' | null {
  const debris = (): Map<THREE.Object3D, { at: THREE.Vector3; size: number }> => {
    const found = new Map<THREE.Object3D, { at: THREE.Vector3; size: number }>()
    scene.traverse((node) => {
      if (node.name === 'fragment') found.set(node, { at: node.position.clone(), size: node.scale.x })
    })
    return found
  }
  const before = debris()
  const awake = new Set(renderer.pieces().filter((piece) => !piece.sleeping))
  watch()
  const moved = [...debris()].some(([node, now]) => {
    const was = before.get(node)
    return was !== undefined && was.size === now.size && was.at.distanceTo(now.at) > MOVED
  })
  if (moved) return 'debris'
  return renderer.pieces().some((piece) => awake.has(piece) && !piece.sleeping && Math.hypot(...piece.velocity) + Math.hypot(...piece.angularVelocity) > AWAKE) ? 'piece' : null
}

/** The kinds of invariant a case breaks, joined (`gain+rise`), or '' when it keeps them all: what the debt holds, so a new kind on an old case still fails. */
const kindsOf = (found: readonly string[]): string => [...new Set(found.map((line) => line.split(':')[0]))].sort().join('+')

/** A case shrunk, from where `path` points in the seed's run, to the smallest that still breaks one of `kinds`, as fast-check reports it (seed, path, value). */
function shrunk(path: string, kinds: readonly string[]): string {
  const report = fc.check(
    fc.property(caseOf, (c) => !violationsOf(c).some((line) => kinds.includes(line.split(':')[0] ?? ''))),
    { seed: SEED, path, numRuns: 1, interruptAfterTimeLimit: 120_000, markInterruptAsFailure: false },
  )
  if (!report.failed) return `path ${path} kept them when replayed`
  const smallest = report.counterexample?.[0]
  return `FC_SEED=${SEED} FC_PATH=${report.counterexamplePath}: ${JSON.stringify(smallest)} → ${smallest ? violationsOf(smallest).join('; ') : ''}`
}

/** Seconds a case takes at most, its shrinking included. */
const CASE_SECONDS = 15

describe('the catalogue broken with nobody choosing the case (seeded, shrunk)', () => {
  it(`${RUNS} cases of seed ${SEED}: nothing floats, nothing at rest is spun up, nothing rises, everything settles (but the debt counted)`, async () => {
    console.info(`[property-break] seed ${SEED}, ${RUNS} runs (FC_SEED, FC_NUM_RUNS; FC_PATH replays and shrinks one case, FC_KINDS the invariants it shrinks on)`)
    const path = process.env.FC_PATH
    if (path !== undefined) {
      const kinds = (process.env.FC_KINDS ?? 'floating+gain+rise+unsettled').split('+')
      const replay = shrunk(path, kinds)
      console.info(`[property-break] ${replay}`)
      expect(replay).toMatch(/kept them/)
      return
    }
    const failed: Record<number, string> = {}
    const lines: Record<number, string> = {}
    for (const [index, c] of fc.sample(caseOf, { seed: SEED, numRuns: RUNS }).entries()) {
      // the cases take minutes together: between two, the worker answers the runner (a run that held it the whole time failed with a timeout of vitest's RPC)
      await new Promise<void>((resolve) => setImmediate(resolve))
      const found = violationsOf(c)
      if (found.length === 0) continue
      failed[index] = `${kindsOf(found)} · ${c.type}`
      lines[index] = found.join('; ')
    }
    const known = SEED === DEFAULT_SEED ? Object.fromEntries(Object.entries(KNOWN).filter(([index]) => Number(index) < RUNS)) : {}
    for (const [index, what] of Object.entries(failed)) {
      const fresh = what.split(' · ')[0]!.split('+').filter((kind) => !(known[index] ?? '').split(' · ')[0]!.split('+').includes(kind))
      if (fresh.length > 0) console.error(`[property-break] case ${index} (${what}): ${lines[Number(index)]}${SHRINK ? `\n  shrunk: ${shrunk(index, fresh)}` : ''}`)
    }
    for (const index of Object.keys(known).filter((one) => !(one in failed))) console.info(`[property-break] case ${index} (${known[index]}) passes now: take it out of KNOWN`)
    expect(failed, `seed ${SEED}: the failing cases are the debt, no more and no fewer`).toEqual(known)
  }, CASE_SECONDS * 1000 * Math.max(8, RUNS))

  it(`the cases of seed ${DEFAULT_SEED} mended since the debt was written keep the invariants, each run alone`, async () => {
    const all = fc.sample(caseOf, { seed: DEFAULT_SEED, numRuns: Math.max(...MENDED) + 1 })
    const found: Record<number, string> = {}
    for (const index of MENDED) {
      await new Promise<void>((resolve) => setImmediate(resolve))
      const lines = violationsOf(all[index]!)
      if (lines.length > 0) found[index] = `${all[index]!.type}: ${lines.join('; ')}`
    }
    expect(found).toEqual({})
  }, CASE_SECONDS * 1000 * MENDED.length)
})
