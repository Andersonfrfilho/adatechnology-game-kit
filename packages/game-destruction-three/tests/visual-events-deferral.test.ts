import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createFrameBudget } from '../../game-runtime/src'
import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

const FRAME = 1 / 60
const IMPACT = 16

type Heard = { readonly key: string; readonly x: number }

/** `groups` as the world lists them: one group keeps the object whole; two make `b` a loose group the renderer splits off the first time it drains. */
function scene(groups: string[][] = [['base', 'b']]) {
  const threeScene = new THREE.Scene()
  const world = new FakeWorld()
  const heard: Heard[] = []
  const renderer = createDestructionRenderer(THREE, {
    physics: physicsOption(),
    scene: threeScene,
    world: world.asWorld(),
    onSound: (key, point) => heard.push({ key, x: point[0] }),
  })
  world.addObject('o1', [partState('base', 'glass'), partState('b', 'glass')], groups)
  const root = new THREE.Group()
  const meshes: Record<string, THREE.Mesh> = {}
  for (const [index, id] of ['base', 'b'].entries()) {
    meshes[id] = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshStandardMaterial())
    meshes[id]!.position.set(index, 0.1, 0)
    root.add(meshes[id]!)
  }
  threeScene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind('o1', root, { parts: meshes })
  return { world, renderer, heard }
}

/** A frame budget (a fake clock that never moves) that owns every queue of the renderer; `ms` is the spare time of a frame: 0 is none. */
function hosted(ms: number, groups?: string[][]) {
  const s = scene(groups)
  const budget = createFrameBudget({ ms, clock: () => 0 })
  const stops = s.renderer.deferredQueues().map((entry) => budget.register(entry.queue, entry.options))
  s.renderer.setStructuralInTick(true)
  const frame = (): void => {
    budget.drain('present')
    budget.drain('idle')
  }
  return { ...s, budget, stops, frame }
}

const emitHoles = (world: FakeWorld, count: number, from = 0): void => {
  for (let i = 0; i < count; i++) world.emit({ type: 'hole', object: 'o1', part: 'b', hole: { normal: [0, 1, 0], diameter: 0.01, through: false }, worldPoint: [from + i, 0.2, 0], blow: undefined })
}
const emitDetach = (world: FakeWorld): void => world.emit({ type: 'detach', object: 'o1', part: 'b', by: 'force' })
const shotsOf = (heard: readonly Heard[]): number[] => heard.filter((h) => h.key.startsWith('shot_')).map((h) => h.x)
const sequence = (count: number, from = 0): number[] => Array.from({ length: count }, (_, i) => from + i)

describe('the visual events of a blow leave the blow frame (spec 017 T2.2, visual half)', () => {
  it('with no spare time: the first events in the blow frame, the rest within 3 frames, in the order of emission', () => {
    const { world, heard, frame } = hosted(0)
    emitHoles(world, 100)
    frame()
    expect(shotsOf(heard)).toEqual(sequence(IMPACT))
    frame()
    expect(shotsOf(heard)).toEqual(sequence(IMPACT + 42))
    frame()
    expect(shotsOf(heard)).toEqual(sequence(100))
  })

  it('with spare time the rest comes out in the blow frame too', () => {
    const { world, heard, frame } = hosted(100)
    emitHoles(world, 100)
    frame()
    expect(shotsOf(heard)).toEqual(sequence(100))
  })

  it('a lone shot (a few events) is drawn whole in its own frame even with no spare time', () => {
    const { world, heard, frame, renderer } = hosted(0)
    emitHoles(world, 4)
    frame()
    expect(shotsOf(heard)).toEqual(sequence(4))
    expect(renderer.deferredQueues().find((entry) => entry.queue.id === 'destruction.visual-events')!.queue.pending()).toBe(0)
  })

  it('the count starts again for the next blow, the older backlog goes on by its own window', () => {
    const { world, heard, frame } = hosted(0)
    emitHoles(world, 40)
    frame()
    expect(shotsOf(heard)).toEqual(sequence(IMPACT))
    emitHoles(world, 20, 100)
    frame()
    // the new blow's first events, then half of the 24 that waited (older than the frame they were put off in)
    expect(shotsOf(heard)).toEqual([...sequence(IMPACT), ...sequence(IMPACT, 100), ...sequence(12, IMPACT)])
    frame()
    frame()
    expect(shotsOf(heard).length).toBe(60)
  })

  it('only the events that mark are put off: the structural ones keep waiting for the tick as before', () => {
    const { world, heard, frame, renderer } = hosted(0)
    emitHoles(world, 40)
    emitDetach(world)
    frame()
    expect(heard.some((h) => h.key === 'detach')).toBe(false)
    renderer.applyStructuralEvents()
    expect(heard.some((h) => h.key === 'detach')).toBe(true)
  })
})

describe('a put-off mark lands before the structural event of its object (spec 017 T2.2)', () => {
  it('the tick applies the backlog of the object ahead of its structural event', () => {
    const { world, heard, frame, renderer } = hosted(0)
    emitHoles(world, 40)
    frame()
    expect(shotsOf(heard).length).toBe(IMPACT)
    emitDetach(world)
    renderer.applyStructuralEvents()
    expect(shotsOf(heard)).toEqual(sequence(40))
    expect(heard.findIndex((h) => h.key === 'detach')).toBeGreaterThan(heard.map((h) => h.key.startsWith('shot_')).lastIndexOf(true))
    frame()
    frame()
    expect(shotsOf(heard)).toEqual(sequence(40))
  })
})

describe('an object whose loose group splits in the drain draws its marks first (spec 017 T2.2)', () => {
  it('a part that goes to a piece keeps its marks: nothing is put off for it', () => {
    const { world, heard, frame } = hosted(0, [['base'], ['b']])
    emitHoles(world, 40)
    frame()
    expect(shotsOf(heard)).toEqual(sequence(40))
  })
})

describe('without a host everything stays as it was (spec 017 T2.2)', () => {
  it('standalone update applies all, in order, in the same call', () => {
    const { world, heard, renderer } = scene()
    emitHoles(world, 100)
    renderer.update(FRAME)
    expect(shotsOf(heard)).toEqual(sequence(100))
  })

  it('a visual queue nobody registered puts nothing off, tick mode or not', () => {
    const { world, heard, renderer } = scene()
    renderer.setStructuralInTick(true)
    emitHoles(world, 100)
    renderer.deferredQueue().pending(1)
    renderer.deferredQueue().run(Infinity, () => 0)
    expect(shotsOf(heard)).toEqual(sequence(100))
  })

  it('a flush of the events queue applies the backlog first, then everything', () => {
    const { world, heard, frame, renderer } = hosted(0)
    emitHoles(world, 40)
    frame()
    emitHoles(world, 5, 40)
    renderer.deferredQueue().flush()
    expect(shotsOf(heard)).toEqual(sequence(45))
  })

  it('detaching the visual queue applies what it holds', () => {
    const { world, heard, frame, stops } = hosted(0)
    emitHoles(world, 40)
    frame()
    for (const stop of stops) stop()
    expect(shotsOf(heard)).toEqual(sequence(40))
  })
})

describe('dispose with put-off events waiting (spec 017 T2.2)', () => {
  it('drops them, applies none afterwards and leaves nothing pending', () => {
    const { world, heard, frame, renderer, budget } = hosted(0)
    emitHoles(world, 40)
    frame()
    const visual = renderer.deferredQueues().find((entry) => entry.queue.id === 'destruction.visual-events')!.queue
    expect(visual.pending()).toBe(24)
    renderer.dispose()
    expect(visual.pending()).toBe(0)
    frame()
    frame()
    budget.dispose()
    expect(shotsOf(heard)).toEqual(sequence(IMPACT))
  })

  it('releasing the object drops the marks waiting for it', () => {
    const { world, heard, frame, renderer } = hosted(0)
    emitHoles(world, 40)
    frame()
    renderer.release('o1')
    frame()
    frame()
    expect(shotsOf(heard)).toEqual(sequence(IMPACT))
  })
})
