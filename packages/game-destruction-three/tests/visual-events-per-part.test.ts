import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { DEFERRED_QUEUE_ID } from '@adatechnology/game-contracts'
import { createFrameBudget } from '../../game-runtime/src'
import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

const PARTS = 100
const SPACING = 0.5
const IMPACT = 16
const CHIPPED = [10, 20, 30]
const FRACTURED = 40
/** A hole on part 11 that lies inside the box the chip of part 10 wipes. */
const NEIGHBOUR_HOLE_X = 10 * SPACING + 0.2

const partId = (index: number): string => `p${index}`

/** One big object (a wall of many parts, one group), so every blast falls on the same object as in the game; `isHosted` puts a frame budget over the renderer. */
function wall(isHosted: boolean) {
  const threeScene = new THREE.Scene()
  const world = new FakeWorld()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene: threeScene, world: world.asWorld() })
  const ids = Array.from({ length: PARTS }, (_, i) => partId(i))
  world.addObject('wall', ids.map((id) => partState(id, 'concrete')), [ids])
  const root = new THREE.Group()
  const meshes = new Map<string, THREE.Mesh>()
  ids.forEach((id, index) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.2), new THREE.MeshStandardMaterial())
    mesh.position.set(index * SPACING, 0.1, 0)
    root.add(mesh)
    meshes.set(id, mesh)
  })
  threeScene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind('wall', root, { parts: Object.fromEntries(meshes) })
  let frameCount = 0
  const budget = isHosted ? createFrameBudget({ ms: 0, clock: () => 0 }) : undefined
  if (budget) for (const entry of renderer.deferredQueues()) budget.register(entry.queue, entry.options)
  renderer.setStructuralInTick(isHosted)
  const frame = (): void => {
    frameCount++
    if (budget) {
      budget.drain('present')
      budget.drain('idle')
    } else renderer.update(1 / 60)
  }
  const tickThenFrame = (): void => {
    if (isHosted) renderer.applyStructuralEvents()
    frame()
  }
  if (isHosted) frame()
  const marks = (): number[] => ids.map((id) => meshes.get(id)!.children.length)
  const visualPending = (): number => renderer.deferredQueues().find((entry) => entry.queue.id === DEFERRED_QUEUE_ID.DESTRUCTION_VISUAL_EVENTS)!.queue.pending()
  return { world, renderer, frame, tickThenFrame, marks, visualPending, frames: () => frameCount }
}

type Wall = ReturnType<typeof wall>

/** The blast: a `chip` on three parts, a `fracture` on one and 300 marks spread over every part (three each), plus one on a neighbour inside the first chip's box. */
function blast(world: FakeWorld): void {
  const hole = (index: number, x: number): void =>
    world.emit({ type: 'hole', object: 'wall', part: partId(index), hole: { normal: [0, 1, 0], diameter: 0.02, through: false }, worldPoint: [x, 0.2, 0], blow: undefined })
  for (let round = 0; round < 3; round++) for (let i = 0; i < PARTS; i++) hole(i, i * SPACING + (round - 1) * 0.05)
  hole(11, NEIGHBOUR_HOLE_X)
  for (const index of CHIPPED) {
    world.emit({ type: 'chip', object: 'wall', part: partId(index), center: [index * SPACING, 0.1, 0], size: [0.4, 0.2, 0.2], rotation: [0, 0, 0, 1], fragments: [] })
  }
  world.emit({ type: 'fracture', object: 'wall', part: partId(FRACTURED), style: 'crumble', fragments: [], point: [FRACTURED * SPACING, 0.1, 0] })
}

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0)

function finish(hosted: Wall): number {
  hosted.tickThenFrame()
  for (let i = 0; i < 40 && hosted.visualPending() > 0; i++) hosted.tickThenFrame()
  return hosted.visualPending()
}

describe('a blast on one big object: the structural events take parts, not the object (spec 017 T2.2, per part)', () => {
  it('the tick draws the marks of the parts the structural events touch, the frame the first marks of the object, the rest waits', () => {
    const hosted = wall(true)
    blast(hosted.world)
    hosted.renderer.applyStructuralEvents()
    const inTick = sum(hosted.marks())
    // the touched parts (three chipped, one fractured: three marks each, one more on the neighbour inside the chip's box) and nothing of the other ~95
    const touchedMarks = hosted.marks().filter((count, i) => count > 0 && !CHIPPED.includes(i) && i !== FRACTURED).length
    expect(touchedMarks).toBeLessThanOrEqual(1)
    expect(inTick).toBeLessThan(20)
    hosted.frame()
    const afterFrame = sum(hosted.marks())
    // the first marks of the object (its blow's count) are drawn in the frame; the rest of the 301 waits in the backlog
    expect(afterFrame - inTick).toBeGreaterThanOrEqual(IMPACT)
    expect(afterFrame).toBeLessThan(120)
    expect(hosted.visualPending()).toBeGreaterThan(200)
    expect(hosted.visualPending()).toBeLessThan(301)
  })

  it('every mark ends where the synchronous path puts it: same marks on every part, none orphaned after a chip', () => {
    const synchronous = wall(false)
    blast(synchronous.world)
    synchronous.tickThenFrame()
    const hosted = wall(true)
    blast(hosted.world)
    expect(finish(hosted)).toBe(0)
    expect(hosted.marks()).toEqual(synchronous.marks())
    // the chips wiped the marks inside their boxes on the neighbour too: part 11 holds what the synchronous path holds
    expect(hosted.marks()[11]).toBe(synchronous.marks()[11])
  })

  it('a chip after marks that waited in the backlog wipes the ones in its box, and only those', () => {
    const synchronous = wall(false)
    const hosted = wall(true)
    for (const target of [synchronous, hosted]) {
      for (let i = 0; i < 40; i++) {
        target.world.emit({ type: 'hole', object: 'wall', part: partId(11), hole: { normal: [0, 1, 0], diameter: 0.02, through: false }, worldPoint: [NEIGHBOUR_HOLE_X + (i % 2) * 0.5, 0.2, 0], blow: undefined })
      }
    }
    synchronous.tickThenFrame()
    hosted.tickThenFrame()
    expect(hosted.visualPending()).toBeGreaterThan(0)
    for (const target of [synchronous, hosted]) {
      target.world.emit({ type: 'chip', object: 'wall', part: partId(10), center: [10 * SPACING, 0.1, 0], size: [0.4, 0.2, 0.2], rotation: [0, 0, 0, 1], fragments: [] })
    }
    synchronous.tickThenFrame()
    expect(finish(hosted)).toBe(0)
    hosted.tickThenFrame()
    synchronous.tickThenFrame()
    expect(hosted.marks()[11]).toBe(synchronous.marks()[11])
  })
})
