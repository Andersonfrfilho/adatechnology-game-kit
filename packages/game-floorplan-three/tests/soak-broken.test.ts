import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../src'
import { fakeDocument } from './helpers/fake-document'
import { physicsOption } from './setup-physics'

/** Seconds simulated after the last break (`tools/ci/soak-broken.mjs --seconds`); unset, this file is skipped: it is the nightly soak, never a push's test (CLAUDE.md §9). */
const SECONDS = Number(process.env.SOAK_SECONDS ?? 0)
/** One piece of the catalogue in every `SOAK_EVERY` (1: all of it), from the `SOAK_OFFSET`th. */
const EVERY = Math.max(1, Number(process.env.SOAK_EVERY ?? 1))
const OFFSET = Number(process.env.SOAK_OFFSET ?? 0)
const STEP = 1 / 60
/** The last second is the one watched: what moved more than `MOVED` (m) in it is not at rest. */
const WATCH = 1
const MOVED = 1e-3
/** How far (m) the middle of something loose may climb above the lowest it has been since the soak began: a hand's width of bounce, never a climb. */
const RISE = 0.3
/** How far (m) below the floor the middle of a fragment, or the bottom of what a loose piece still draws, may go before it fell through. */
const SUNK = 0.05
/** Seconds after the last break before the soak begins: what a hit threw is back on the floor (a chip thrown a metre up is down in under a second). */
const GRACE = 1

type Renderer = ReturnType<typeof createDestructionRenderer>

/** Something loose: a fragment mesh, or the root of a loose piece (whose height is that of what it still draws, its origin may lie anywhere). */
interface Loose {
  readonly node: THREE.Object3D
  readonly what: string
  /** The height (m) of its middle. */
  readonly middle: number
  /** The height (m) of its lowest point that counts for the floor. */
  readonly bottom: number
}

/** What went wrong: still moving at the end, climbing after it had come down, or (part of) it under the floor. */
type Kind = 'climbing' | 'moving' | 'sunk'

/**
 * The pieces of the catalogue that the soak found wrong when it was written (2026-11-28), and how: debt, which only goes down. A piece fixed leaves the list; a new piece,
 * or a new kind of fault on a listed one, never enters it. (The showers' valve knob rolled for ever until it had rolling resistance; it stops in about 11 s.) A door of the china cabinet and a wall of the outbuilding sleep half under
 * the floor; splinters of the others skid metres across the floor and hop up again after they had landed.
 */
const KNOWN: Readonly<Record<string, readonly Kind[]>> = {
  armchair: ['climbing'],
  armchair_high: ['climbing'],
  blinds: ['climbing'],
  car_small: ['sunk'],
  china_cabinet: ['sunk'],
  garden_bed: ['climbing'],
  gourmet_counter: ['climbing'],
  outbuilding: ['sunk'],
  swing: ['sunk'],
  tree_small: ['climbing'],
  wall_ac: ['climbing'],
}

interface Watched {
  low: number
  at: THREE.Vector3
  size: number
}

/** The mesh is drawn: it and every parent up to the scene are visible (a torn mark under a broken part's hidden mesh goes with it, and is never seen). */
function isDrawn(node: THREE.Object3D): boolean {
  for (let at: THREE.Object3D | null = node; at; at = at.parent) if (!at.visible) return false
  return true
}

/** Every fragment mesh and every loose piece of the scene, with its heights now. */
function looseOf(scene: THREE.Scene, renderer: Renderer): Loose[] {
  const found: Loose[] = []
  scene.traverse((node) => {
    if (node.name === 'fragment') found.push({ node, what: `a fragment ${Math.max(node.scale.x, node.scale.y, node.scale.z).toFixed(2)} m long`, middle: node.position.y, bottom: node.position.y })
  })
  for (const piece of renderer.pieces()) {
    // what it draws, to the vertex: a box of a round part (a stool's seat, a lamp's foot) tilted dips its corners under the floor the part never reaches
    const drawn = new THREE.Box3()
    piece.root.traverse((node) => {
      if (node instanceof THREE.Mesh && isDrawn(node)) drawn.expandByObject(node, true)
    })
    if (drawn.isEmpty()) continue
    found.push({ node: piece.root, what: `the loose piece ${piece.objectId}`, middle: (drawn.min.y + drawn.max.y) / 2, bottom: drawn.min.y })
  }
  return found
}

/** What went wrong, once per thing and kind, with the worst value seen. */
class Faults {
  private readonly worst = new Map<string, { value: number; say: (value: number) => string }>()

  note(key: string, value: number, say: (value: number) => string): void {
    const was = this.worst.get(key)
    if (!was || Math.abs(value) > Math.abs(was.value)) this.worst.set(key, { value, say })
  }

  list(): string[] {
    return [...this.worst.values()].map(({ value, say }) => say(value))
  }

  /** The kinds of fault found, sorted: what the debt in `KNOWN` holds. */
  kinds(): Kind[] {
    return [...new Set([...this.worst.keys()].map((key) => key.split(':')[0] as Kind))].sort()
  }
}

/** The furniture `type` in a world of its own, every part broken one after the other from the floor up as the shots do; `step` runs one frame. */
function breakToTheEnd(type: string, step: (seconds: number) => void, world: ReturnType<typeof createDestruction>, id: string): void {
  const made = furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog: defaultFurnitureCatalog(), document: fakeDocument, options: { chairs: false } })
  step(1)
  const parts = [...made.spec.parts].sort((a, b) => (a.position?.[1] ?? 0) - (b.position?.[1] ?? 0))
  for (const part of parts) {
    const at: [number, number, number] = [part.position?.[0] ?? 0, part.position?.[1] ?? 0, part.position?.[2] ?? 0]
    for (let i = 0; i < 12; i++) {
      const state = world.part(id, part.id)
      if (!state || state.status === 'broken' || state.status === 'ashes' || state.status === 'melted') break
      world.hitPart(id, part.id, { type: 'blunt', point: at, direction: [0, 0, -1], energy: 20000, radius: 0.05, source: 'test' })
    }
    step(0.3)
  }
}

/** What of `type`, broken to the end and then left `SECONDS` s, did wrong: still moving in the last second, climbing after it came down, or through the floor. */
function soaked(type: string): Faults {
  const made = furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog: defaultFurnitureCatalog(), document: fakeDocument, options: { chairs: false } })
  const scene = new THREE.Scene()
  const world = createDestruction()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const id = world.add(made.spec, { id: type })
  const root = made.build(THREE)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind(id, root)
  if (!made.fixed) renderer.makePiece(id)
  const faults = new Faults()
  const watched = new Map<THREE.Object3D, Watched>()
  let isSoaking = false
  const judge = (loose: Loose): void => {
    if (loose.bottom < -SUNK) faults.note(`sunk:${loose.what}`, loose.bottom, (y) => `${loose.what} fell through the floor (${y.toFixed(2)} m)`)
    if (!isSoaking) return
    const seen = watched.get(loose.node) ?? { low: loose.middle, at: loose.node.position.clone(), size: loose.node.scale.x }
    watched.set(loose.node, seen)
    seen.low = Math.min(seen.low, loose.middle)
    if (loose.middle > seen.low + RISE) faults.note(`climbing:${loose.what}`, loose.middle - seen.low, (dy) => `${loose.what} climbed ${dy.toFixed(2)} m after it had come down`)
  }
  const step = (seconds: number): void => {
    for (let t = 0; t < seconds; t += STEP) {
      world.update(STEP)
      renderer.update(STEP)
      for (const loose of looseOf(scene, renderer)) judge(loose)
    }
  }
  breakToTheEnd(type, step, world, id)
  step(GRACE)
  isSoaking = true
  step(SECONDS - GRACE - WATCH)
  // the watched second: where everything is at its start, then at its end (a fragment fading away shrinks as it goes, and is not moving)
  const before = new Map(looseOf(scene, renderer).map((loose) => [loose.node, { at: loose.node.position.clone(), size: loose.node.scale.x }]))
  step(WATCH)
  for (const loose of looseOf(scene, renderer)) {
    const was = before.get(loose.node)
    if (was && was.size === loose.node.scale.x && was.at.distanceTo(loose.node.position) > MOVED) faults.note(`moving:${loose.what}`, was.at.distanceTo(loose.node.position), (d) => `${loose.what} still moved ${(d * 1000).toFixed(0)} mm in the last second, ${SECONDS} s after the last break`)
  }
  return faults
}

function builds(type: string): boolean {
  try {
    furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog: defaultFurnitureCatalog(), document: fakeDocument, options: { chairs: false } })
    return true
  } catch {
    return false
  }
}

/** The sample of the catalogue soaked: every `EVERY`th type that builds. */
function sample(): string[] {
  const types = [...new Set(defaultFurnitureCatalog().map((entry) => entry.type))]
  return types.filter((type, i) => (i - OFFSET) % EVERY === 0 && builds(type))
}

describe.skipIf(SECONDS <= WATCH)('soak: the catalogue broken to the end, then left alone (nightly, tools/ci/soak-broken.mjs)', () => {
  it(`after ${SECONDS} s nothing still moves, nothing climbed after it came down and nothing is under the floor (but the debt counted in KNOWN, which only goes down)`, { timeout: 3_600_000 }, async () => {
    const found: Record<string, readonly Kind[]> = {}
    const types = sample()
    for (const type of types) {
      const started = Date.now()
      const faults = soaked(type)
      console.info(`soak ${type}: ${faults.list().join('; ') || 'ok'} (${((Date.now() - started) / 1000).toFixed(1)} s)`)
      if (faults.kinds().length) found[type] = faults.kinds()
      // the worker answers vitest between pieces: minutes in one stretch miss its heartbeat
      await new Promise((resolve) => setImmediate(resolve))
    }
    console.info(`soak: ${types.length} pieces, ${Object.keys(found).length} wrong (${Object.keys(KNOWN).length} known)`)
    const known = Object.fromEntries(Object.entries(KNOWN).filter(([type]) => types.includes(type)))
    expect(found).toEqual(known)
  })
})
