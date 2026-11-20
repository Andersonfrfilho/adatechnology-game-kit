import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { DEFERRED_QUEUE_ID, checkDeferredQueue } from '@adatechnology/game-contracts'
import { createFrameBudget } from '../../game-runtime/src'
import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

const FRAME = 1 / 60
const IMPACT = 16
const PER_FRAME = 96
const WINDOW = 3
const BACKLOG_CAP = 512
/** The second object's marks sound at x from here up, so the two objects' sounds tell apart. */
const SECOND = 100_000

type Heard = { readonly key: string; readonly x: number }

/** Two objects, `o1` and `o2`, each of a base and a part `b`; `groups` as the world lists them for `o1`: one group keeps it whole, two make `b` a loose group the renderer splits off. */
function scene(groups: string[][] = [['base', 'b']], onSoundCost?: () => void) {
  const threeScene = new THREE.Scene()
  const world = new FakeWorld()
  const heard: Heard[] = []
  const renderer = createDestructionRenderer(THREE, {
    physics: physicsOption(),
    scene: threeScene,
    world: world.asWorld(),
    onSound: (key, point) => {
      heard.push({ key, x: point[0] })
      onSoundCost?.()
    },
  })
  const roots = new Map<string, THREE.Group>()
  const bindObject = (id: string, objectGroups: string[][]): void => {
    world.addObject(id, [partState('base', 'glass'), partState('b', 'glass')], objectGroups)
    const root = new THREE.Group()
    const meshes: Record<string, THREE.Mesh> = {}
    for (const [index, part] of ['base', 'b'].entries()) {
      meshes[part] = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshStandardMaterial())
      meshes[part]!.position.set(index, 0.1, 0)
      root.add(meshes[part]!)
    }
    threeScene.add(root)
    root.updateMatrixWorld(true)
    roots.set(id, root)
    renderer.bind(id, root, { parts: meshes })
  }
  bindObject('o1', groups)
  bindObject('o2', [['base', 'b']])
  const rebind = (id: string): void => bindObject(id, [['base', 'b']])
  return { world, renderer, heard, rebind }
}

/** A frame budget owning every queue of the renderer, on a fake clock (`now`, moved by the test or by each sound); `ms` is the spare time of a frame: 0 is none. */
function hosted(ms: number, options: { groups?: string[][]; costPerSound?: number; isWarm?: boolean } = {}) {
  let now = 0
  const s = scene(options.groups, () => {
    now += options.costPerSound ?? 0
  })
  const budget = createFrameBudget({ ms, clock: () => now })
  const stops = s.renderer.deferredQueues().map((entry) => budget.register(entry.queue, entry.options))
  s.renderer.setStructuralInTick(true)
  const frame = (): void => {
    budget.drain('present')
    budget.drain('idle')
  }
  // the loop's order: the tick, then the frame's drain
  const tickThenFrame = (): void => {
    s.renderer.applyStructuralEvents()
    frame()
  }
  if (options.isWarm !== false) frame()
  return { ...s, budget, stops, frame, tickThenFrame }
}

const emitHoles = (world: FakeWorld, count: number, options: { object?: string; from?: number } = {}): void => {
  const object = options.object ?? 'o1'
  const base = (object === 'o2' ? SECOND : 0) + (options.from ?? 0)
  for (let i = 0; i < count; i++) world.emit({ type: 'hole', object, part: 'b', hole: { normal: [0, 1, 0], diameter: 0.01, through: false }, worldPoint: [base + i, 0.2, 0], blow: undefined })
}
const emitDetach = (world: FakeWorld, object = 'o1'): void => world.emit({ type: 'detach', object, joint: 'j', parts: ['base', 'b'], by: 'break', groups: [['base', 'b']] })
const shotsOf = (heard: readonly Heard[], object = 'o1'): number[] => heard.filter((h) => h.key.startsWith('shot_') && (object === 'o2') === h.x >= SECOND).map((h) => h.x - (object === 'o2' ? SECOND : 0))
const sequence = (count: number, from = 0): number[] => Array.from({ length: count }, (_, i) => from + i)
const visualQueueOf = (renderer: ReturnType<typeof scene>['renderer']) => renderer.deferredQueues().find((entry) => entry.queue.id === DEFERRED_QUEUE_ID.DESTRUCTION_VISUAL_EVENTS)!.queue

/** Runs frames until `isDone`, returning the number of marks drawn after each of them; fails past `limit` frames. */
function framesUntil(frame: () => void, count: () => number, total: number, limit: number): number[] {
  const counts: number[] = []
  for (let i = 0; i < limit && (counts.length === 0 || counts[counts.length - 1]! < total); i++) {
    frame()
    counts.push(count())
  }
  return counts
}

describe('the production order: the tick, then the frame (spec 017 T2.2, visual half)', () => {
  it('a blast with structural events on one object and marks on another: the tick draws the first object whole, the frame only the first marks of the second', () => {
    const { world, heard, tickThenFrame, renderer } = hosted(0)
    emitHoles(world, 50, { object: 'o1' })
    emitDetach(world, 'o1')
    emitHoles(world, 100, { object: 'o2' })
    renderer.applyStructuralEvents()
    // the object with a structural event: its marks go before it, in the tick; the other object's marks are not touched by the tick
    expect(shotsOf(heard, 'o1')).toEqual(sequence(50))
    expect(heard.some((h) => h.key === 'detach')).toBe(true)
    expect(shotsOf(heard, 'o2')).toEqual([])
    tickThenFrame()
    const drawn = shotsOf(heard, 'o2').length
    expect(drawn).toBeGreaterThanOrEqual(IMPACT)
    expect(drawn).toBeLessThan(100)
    expect(visualQueueOf(renderer).pending()).toBe(100 - drawn)
  })

  it('the first marks of each object of a blow are drawn in its frame, whatever the other objects have', () => {
    const { world, heard, tickThenFrame } = hosted(0)
    emitDetach(world, 'o1')
    emitHoles(world, 60, { object: 'o2' })
    tickThenFrame()
    expect(shotsOf(heard, 'o2').slice(0, IMPACT)).toEqual(sequence(IMPACT))
    expect(shotsOf(heard, 'o2').length).toBeLessThan(60)
  })

  it('a lone shot on a quiet object is drawn whole in its own frame, even next to a blast on another', () => {
    const { world, heard, tickThenFrame } = hosted(0)
    emitHoles(world, 200, { object: 'o2' })
    emitHoles(world, 3, { object: 'o1' })
    tickThenFrame()
    expect(shotsOf(heard, 'o1')).toEqual(sequence(3))
    expect(shotsOf(heard, 'o2').length).toBeLessThan(200)
  })
})

describe('what is put off is drawn within the window, in order, and never more than the cap a frame (spec 017 T2.2)', () => {
  it('100 marks with no spare time: all drawn within the window, in the order of emission, never fewer than before', () => {
    const { world, heard, tickThenFrame } = hosted(0)
    emitHoles(world, 100, { object: 'o2' })
    const counts = framesUntil(tickThenFrame, () => shotsOf(heard, 'o2').length, 100, 10)
    expect(counts.length).toBeLessThanOrEqual(WINDOW)
    expect(counts[counts.length - 1]).toBe(100)
    expect(counts.every((count, i) => i === 0 || count >= counts[i - 1]!)).toBe(true)
    expect(shotsOf(heard, 'o2')).toEqual(sequence(100))
  })

  it('1000 marks with no spare time: the first frame draws the first marks and what passes the backlog cap, every later one at most the cap; all drawn, in order', () => {
    const { world, heard, tickThenFrame } = hosted(0)
    emitHoles(world, 1000, { object: 'o2' })
    const counts = framesUntil(tickThenFrame, () => shotsOf(heard, 'o2').length, 1000, 40)
    expect(counts[counts.length - 1]).toBe(1000)
    const steps = counts.map((count, i) => count - (i === 0 ? 0 : counts[i - 1]!))
    expect(steps[0]).toBeLessThanOrEqual(1000 - BACKLOG_CAP + PER_FRAME)
    for (const step of steps.slice(1)) expect(step).toBeLessThanOrEqual(PER_FRAME)
    expect(shotsOf(heard, 'o2')).toEqual(sequence(1000))
  })

  it('with spare time the rest is drawn in the blow frame', () => {
    const { world, heard, tickThenFrame } = hosted(100)
    emitHoles(world, 300, { object: 'o2' })
    tickThenFrame()
    expect(shotsOf(heard, 'o2')).toEqual(sequence(300))
  })

  it('with a clock that moves, the marks are drawn while they fit what the frame has left, then the window forces the rest', () => {
    const { world, heard, tickThenFrame } = hosted(2, { costPerSound: 0.1 })
    emitHoles(world, 400, { object: 'o2' })
    tickThenFrame()
    const first = shotsOf(heard, 'o2').length
    // the first marks of the blow, plus what fitted in 2 ms at 0.1 ms each: more than the blow's own, far from all
    expect(first).toBeGreaterThan(IMPACT)
    expect(first).toBeLessThan(400)
    expect(first).toBeLessThanOrEqual(IMPACT + 2 / 0.1 + 2)
    const counts = framesUntil(tickThenFrame, () => shotsOf(heard, 'o2').length, 400, 40)
    expect(counts[counts.length - 1]).toBe(400)
    expect(shotsOf(heard, 'o2')).toEqual(sequence(400))
  })

  it('the count of the blow is per object: a shot on another object in the same frame is not the seventeenth', () => {
    const { world, heard, tickThenFrame } = hosted(0)
    emitHoles(world, 60, { object: 'o2' })
    emitHoles(world, 1, { object: 'o1' })
    tickThenFrame()
    expect(shotsOf(heard, 'o1')).toEqual([0])
  })

  it('the count starts again for the next blow: its first marks are drawn in its own frame', () => {
    const { world, heard, tickThenFrame } = hosted(0)
    emitHoles(world, 60, { object: 'o2' })
    tickThenFrame()
    const before = shotsOf(heard, 'o2').length
    emitHoles(world, 20, { object: 'o2', from: 1000 })
    tickThenFrame()
    const fresh = shotsOf(heard, 'o2').filter((x) => x >= 1000)
    expect(fresh).toEqual(sequence(IMPACT, 1000))
    expect(shotsOf(heard, 'o2').length).toBeGreaterThan(before)
  })
})

describe('a put-off mark lands before the structural event of its object, and never on a piece that moved (spec 017 T2.2)', () => {
  it('the tick draws the backlog of the object ahead of its structural event', () => {
    const { world, heard, tickThenFrame, renderer } = hosted(0)
    emitHoles(world, 60, { object: 'o2' })
    tickThenFrame()
    expect(visualQueueOf(renderer).pending()).toBeGreaterThan(0)
    emitDetach(world, 'o2')
    renderer.applyStructuralEvents()
    expect(shotsOf(heard, 'o2')).toEqual(sequence(60))
    expect(heard.findIndex((h) => h.key === 'detach')).toBeGreaterThan(heard.map((h) => h.key.startsWith('shot_')).lastIndexOf(true))
    expect(visualQueueOf(renderer).pending()).toBe(0)
  })

  it('an object whose loose group splits in the drain draws its marks first: nothing is put off for it', () => {
    const { world, heard, tickThenFrame } = hosted(0, { groups: [['base'], ['b']], isWarm: false })
    emitHoles(world, 40)
    tickThenFrame()
    expect(shotsOf(heard)).toEqual(sequence(40))
  })

  it('an awake piece is never put off', () => {
    const { world, heard, tickThenFrame, renderer } = hosted(0)
    renderer.makePiece('o2')
    emitHoles(world, 60, { object: 'o2' })
    tickThenFrame()
    expect(shotsOf(heard, 'o2')).toEqual(sequence(60))
  })

  it('marks put off for an object that becomes a piece are drawn when it does, before anything shoves it', () => {
    const { world, heard, frame, renderer } = hosted(0)
    emitHoles(world, 60, { object: 'o2' })
    frame()
    expect(visualQueueOf(renderer).pending()).toBeGreaterThan(0)
    renderer.makePiece('o2')
    expect(visualQueueOf(renderer).pending()).toBe(0)
    expect(shotsOf(heard, 'o2')).toEqual(sequence(60))
  })
})

describe('what is put off dies with the drawing it was for (spec 017 T2.2)', () => {
  const withBacklog = () => {
    const s = hosted(0)
    emitHoles(s.world, 60, { object: 'o2' })
    s.frame()
    const drawn = shotsOf(s.heard, 'o2').length
    expect(visualQueueOf(s.renderer).pending()).toBeGreaterThan(0)
    return { ...s, drawn }
  }

  it('redraw drops it: the world draws the marks again, so none is drawn twice', () => {
    const { renderer, heard, frame, drawn } = withBacklog()
    renderer.redraw('o2')
    expect(visualQueueOf(renderer).pending()).toBe(0)
    frame()
    frame()
    expect(shotsOf(heard, 'o2').length).toBe(drawn)
  })

  it('restore drops it: a mended object does not get its crack back', () => {
    const { renderer, heard, frame, drawn } = withBacklog()
    renderer.restore('o2')
    expect(visualQueueOf(renderer).pending()).toBe(0)
    frame()
    frame()
    expect(shotsOf(heard, 'o2').length).toBe(drawn)
  })

  it('unbind drops it: a new binding of the same id gets no old marks', () => {
    const { renderer, heard, frame, drawn, rebind } = withBacklog()
    renderer.unbind('o2')
    expect(visualQueueOf(renderer).pending()).toBe(0)
    rebind('o2')
    frame()
    frame()
    expect(shotsOf(heard, 'o2').length).toBe(drawn)
  })

  it('dispose drops it and applies none afterwards', () => {
    const { renderer, heard, frame, budget, drawn } = withBacklog()
    renderer.dispose()
    expect(visualQueueOf(renderer).pending()).toBe(0)
    frame()
    frame()
    budget.dispose()
    expect(shotsOf(heard, 'o2').length).toBe(drawn)
  })

  it('release of the object drops it', () => {
    const { renderer, heard, frame, drawn } = withBacklog()
    renderer.release('o2')
    frame()
    frame()
    expect(shotsOf(heard, 'o2').length).toBe(drawn)
  })
})

describe('the hit point of a part is the newest one (spec 017 T2.2)', () => {
  it('a mark put off and drawn after a newer blow leaves the newer hit point to a stage of the part', () => {
    const { world, tickThenFrame, renderer } = hosted(0)
    const hitPoints = (renderer as unknown as { hitPoints: { of(object: string, part: string, time: number): readonly number[] | undefined } }).hitPoints
    emitHoles(world, 60, { object: 'o2' })
    tickThenFrame()
    emitHoles(world, 1, { object: 'o2', from: 500 })
    tickThenFrame()
    // the rest of the first blow is drawn from here on, after the newer hole
    for (let i = 0; i < 4; i++) tickThenFrame()
    expect(visualQueueOf(renderer).pending()).toBe(0)
    expect(hitPoints.of('o2', 'b', 0)?.[0]).toBe(SECOND + 500)
  })
})

describe('the queue keeps the DeferredQueue contract (spec 017 T2.2)', () => {
  it('checkDeferredQueue passes on the visual queue (a unit is one mark: with the deadline past it runs one)', () => {
    const { world, renderer } = scene()
    const events = renderer.deferredQueue()
    const queue = visualQueueOf(renderer)
    queue.attach?.()
    renderer.setStructuralInTick(true)
    const fill = (): void => {
      emitHoles(world, 60, { object: 'o2' })
      events.pending(1)
      events.run(Infinity, () => 0)
    }
    expect(checkDeferredQueue(queue, fill)).toEqual({ ok: true, problems: [] })
  })
})

describe('without a host everything stays as it was (spec 017 T2.2)', () => {
  it('standalone update draws all, in order, in the same call', () => {
    const { world, heard, renderer } = scene()
    emitHoles(world, 100)
    renderer.update(FRAME)
    expect(shotsOf(heard)).toEqual(sequence(100))
  })

  it('a visual queue nobody registered puts nothing off, tick mode or not', () => {
    const { world, heard, renderer } = scene()
    renderer.setStructuralInTick(true)
    emitHoles(world, 100)
    renderer.applyStructuralEvents()
    renderer.deferredQueue().pending(1)
    renderer.deferredQueue().run(Infinity, () => 0)
    expect(shotsOf(heard)).toEqual(sequence(100))
  })

  it('a flush of the events queue draws the backlog first, then everything', () => {
    const { world, heard, frame, renderer } = hosted(0)
    emitHoles(world, 60, { object: 'o2' })
    frame()
    emitHoles(world, 5, { object: 'o2', from: 60 })
    renderer.deferredQueue().flush()
    expect(shotsOf(heard, 'o2')).toEqual(sequence(65))
  })

  it('detaching the visual queue draws what it holds', () => {
    const { world, heard, frame, stops } = hosted(0)
    emitHoles(world, 60, { object: 'o2' })
    frame()
    for (const stop of stops) stop()
    expect(shotsOf(heard, 'o2')).toEqual(sequence(60))
  })
})
