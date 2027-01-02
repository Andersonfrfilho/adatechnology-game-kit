import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { createDestruction } from '@adatechnology/game-destruction'
import { tubeGeometry, tubeGeometryOf, tubeOf } from '@adatechnology/game-shapes-three'
import type { TubeData } from '@adatechnology/game-shapes-three'
import { tubeArraysNear } from '@adatechnology/game-shapes'
import type { DestructibleSpec, DestructionEvent } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '../src/renderer'
import { craterTubeMesh } from '../src/tube-hole'
import { Visuals } from '../src/visual'
import { physicsOption } from './setup-physics'
import { createWorkerCoordinator, inThreadSpawn } from '@adatechnology/game-workers'
import { shapesTubeKind } from '@adatechnology/game-shapes/worker-kinds'
import { DEFERRED_QUEUE_ID, checkDeferredQueue } from '@adatechnology/game-contracts'
import type { WorkerCoordinator } from '@adatechnology/game-contracts'

/**
 * (The pole of tube-hole.test.ts.) A spun concrete pole is a tube (game-urban-three draws it so, game-shapes-three `tubeGeometry`): a round that breaks a block out of its wall leaves a gap through the
 * wall, its bore showing through it, not a patch painted on a face that hides the bore behind it.
 */
const OUTER = 0.2
const WALL = 0.05
const HEIGHT = 1.2
const Y = 0.6

const tubeSpec = (): DestructibleSpec => ({
  name: 'pole',
  fixed: true,
  parts: [{
    id: 'stretch', material: 'concrete', anchored: true, structure: { role: 'column' },
    reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 }, units: { size: [WALL, WALL, WALL], bond: 'stack', mortar: 'concrete' },
    shape: { kind: 'cylinder', radius: OUTER, height: HEIGHT }, thickness: WALL, fill: 1 - ((OUTER - WALL) / OUTER) ** 2, position: [0, Y, 0], mass: 120,
  }],
})

/** The tube drawn as the street draws a spun pole (`tubeGeometry`, 24 sides), and its near wall held by one box (`userData.solids`). */
const tubeMesh = (marked: boolean): THREE.Mesh => {
  const geometry = tubeGeometry(THREE, { radiusTop: OUTER, radiusBottom: OUTER, height: HEIGHT, segments: 24, wall: WALL })
  if (!marked) delete geometry.userData.tube
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xa9a9a1 }))
  mesh.position.y = Y
  mesh.userData.solids = [{ center: [0, 0, OUTER - WALL / 2], half: [0.05, HEIGHT / 2, WALL / 2], rotation: [0, 0, 0, 1], kind: 'box' }]
  return mesh
}

const build = (marked = true, tubeWorkers?: WorkerCoordinator) => {
  const world = createDestruction({ seed: 3 })
  world.add(tubeSpec(), { id: 'pole' })
  const scene = new THREE.Scene()
  const root = new THREE.Group()
  const mesh = tubeMesh(marked)
  root.add(mesh)
  scene.add(root)
  root.updateMatrixWorld(true)
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, eventBudgetMs: Infinity, ...(tubeWorkers ? { tubeWorkers } : {}) })
  renderer.bind('pole', root, { parts: { stretch: mesh } })
  const chips: Array<Extract<DestructionEvent, { type: 'chip' }>> = []
  world.on('chip', (e) => chips.push(e as Extract<DestructionEvent, { type: 'chip' }>))
  /** One rifle round from the street at `from`, straight in, and the frames the world and the drawing take over it. */
  const shoot = (from: readonly [number, number, number]): void => {
    world.shoot([...from], [0, 0, -1], 2000, 7.62, 'test')
    for (let k = 0; k < 4; k++) {
      world.update(1 / 60)
      renderer.update(1 / 60)
    }
  }
  const rifle = (rounds: number): void => {
    for (let i = 0; i < rounds; i++) shoot([0, Y, 6])
  }
  /** Where a look from the street at `[x, y]` first meets the drawn tube (z), or null. */
  const firstFace = (x = 0, y = Y): number | null => {
    mesh.updateMatrixWorld(true)
    const hit = new THREE.Raycaster(new THREE.Vector3(x, y, 6), new THREE.Vector3(0, 0, -1)).intersectObject(mesh, false)[0]
    return hit ? hit.point.z : null
  }
  /** The renderer and the world, to hand the renderer an event the world did not say in this frame. */
  const feed = (ev: DestructionEvent): void => void (renderer as unknown as { queue: DestructionEvent[] }).queue.push(ev)
  return { mesh, chips, rifle, shoot, firstFace, feed, world, renderer }
}


/** The bytes a geometry draws: its positions, normals, uvs and index, in order. */
const bytesOf = (geometry: THREE.BufferGeometry): string => {
  const parts = ['position', 'normal', 'uv'].map((k) => Array.from(geometry.getAttribute(k).array as ArrayLike<number>).join(','))
  return [...parts, Array.from(geometry.getIndex()!.array).join(',')].join('|')
}

/** Counts each time the mesh's geometry is replaced (a build of its tube). */
const countBuilds = (mesh: THREE.Mesh): { readonly builds: () => number } => {
  let builds = 0
  let current = mesh.geometry
  Object.defineProperty(mesh, 'geometry', { configurable: true, get: () => current, set: (g: THREE.BufferGeometry) => { builds++; current = g } })
  return { builds: () => builds }
}

/** Lets the in-thread workers answer: a few turns of the event loop. */
const turns = async (n = 20): Promise<void> => {
  for (let i = 0; i < n; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

/**
 * Two rounds on a pole in frames of their own (7.62 mm, 2000 J, a centimetre apart): a gun's round on reinforced concrete takes only its crater, drawn on the pole's damage
 * mask, so they build no tube and break no block; they wear the block the round after them breaks (CLAUDE.md §12, `game-destruction` `wearMember`).
 */
const wear = (world: ReturnType<typeof createDestruction>, renderer: ReturnType<typeof createDestructionRenderer>, x = 0): void => {
  for (const dx of [0, 0.01]) {
    world.shoot([x + dx, Y, 6], [0, 0, -1], 2000, 7.62, 'test')
    for (let k = 0; k < 4; k++) {
      world.update(1 / 60)
      renderer.update(1 / 60)
    }
  }
}

/** The round that wears a block through on a pole `wear` took two rounds on, its events applied in one frame, and `then` fed into that frame after them. */
const roundWith = (b: ReturnType<typeof build>, then: readonly DestructionEvent[] = []): void => {
  wear(b.world, b.renderer)
  const seen: DestructionEvent[] = []
  const off = b.world.on('*', (e) => seen.push(e))
  b.world.shoot([-0.01, Y, 6], [0, 0, -1], 2000, 7.62, 'test')
  for (const ev of then) b.feed({ ...seen[0]!, ...ev } as DestructionEvent)
  b.world.update(1 / 60)
  b.renderer.update(1 / 60)
  off()
}

describe('the tubes of a batch and what reads them', () => {
  it('a round that goes through finds its exit on the wall as drawn, with no build for it: one build for the round, at the end of its batch', () => {
    const b = build()
    const { builds } = countBuilds(b.mesh)
    roundWith(b)
    expect(tubeOf(b.mesh.geometry)!.gaps!.craters!.some((c) => c.exit), 'the round left its scab').toBe(true)
    expect(builds()).toBe(1)
  })

  it('a hinge that yields reads nothing of a mesh, and a cut is made from the tube asked: neither builds the tube before the end of the batch', () => {
    const b = build()
    const { builds } = countBuilds(b.mesh)
    roundWith(b, [
      { type: 'yield', object: 'pole', joint: 'none', moment: 1 } as unknown as DestructionEvent,
      { type: 'sever', object: 'pole', part: 'stretch', into: 'stretch.cut1', point: [0, 0.9, 0], normal: [0, 1, 0] } as unknown as DestructionEvent,
      { type: 'yield', object: 'pole', joint: 'none', moment: 1 } as unknown as DestructionEvent,
    ])
    const stub = tubeOf(b.mesh.geometry)!
    expect(stub.height).toBeCloseTo(0.9, 3)
    expect((stub.gaps?.craters?.length ?? 0) + (stub.gaps?.holes?.length ?? 0), 'what the round broke under the cut is on the stub').toBeGreaterThan(0)
    // the stub once; the side that went is a clone of its own, cut from the tube the mesh was asked as (the round's gaps over the cut go with it)
    expect(builds()).toBe(1)
    const clone = b.mesh.parent!.children.find((o) => o !== b.mesh && (o as THREE.Mesh).isMesh && tubeOf((o as THREE.Mesh).geometry)) as THREE.Mesh
    const top = tubeOf(clone.geometry)!
    expect(top.height).toBeCloseTo(0.3, 3)
    // and it carries the gaps the round broke over the cut, from the tube asked of the mesh, not from the tube it drew before the round
    const over = (tubeOf(b.mesh.geometry)!.gaps?.craters ?? []).length + (top.gaps?.craters ?? []).length
    expect(over).toBeGreaterThan(0)
  })

  it('a group that comes off and one torn away are measured from the tube asked: neither builds the tube before the end of the batch', () => {
    for (const type of ['collapse', 'detach'] as const) {
      const b = build()
      const { builds } = countBuilds(b.mesh)
      roundWith(b, [
        { type, object: 'pole', parts: ['stretch'], mass: 1 } as unknown as DestructionEvent,
        { type: 'sever', object: 'pole', part: 'stretch', into: 'stretch.cut1', point: [0, 0.9, 0], normal: [0, 1, 0] } as unknown as DestructionEvent,
      ])
      expect(tubeOf(b.mesh.geometry)!.height, type).toBeCloseTo(0.9, 3)
      expect(builds(), type).toBe(1)
    }
  })
})

describe('a tube drawn in a worker (shapes.tube, CLAUDE.md §14)', () => {
  const made: WorkerCoordinator[] = []
  const coordinator = (): WorkerCoordinator => {
    const c = createWorkerCoordinator({ spawn: inThreadSpawn([shapesTubeKind]), workers: 1 })
    made.push(c)
    return c
  }
  afterEach(() => {
    for (const c of made.splice(0)) c.dispose()
  })

  it('draws the old tube until the arrays come back, then the very bytes the tube built here has', async () => {
    const here = build()
    roundWith(here)
    const there = build(true, coordinator())
    const before = bytesOf(there.mesh.geometry)
    roundWith(there)
    expect(bytesOf(there.mesh.geometry), 'nothing is built in the frame of the round').toBe(before)
    await turns()
    there.renderer.update(1 / 60)
    expect(bytesOf(there.mesh.geometry)).toBe(bytesOf(here.mesh.geometry))
    expect(tubeOf(there.mesh.geometry)).toEqual(tubeOf(here.mesh.geometry))
  })

  it('is built here, with the same bytes, when an event must read the drawing before the worker answers, and the answer is thrown away', async () => {
    const here = build()
    roundWith(here)
    const there = build(true, coordinator())
    roundWith(there)
    // a crack laid on the drawn face of the pole: it reads the drawing
    there.feed({ type: 'crack', object: 'pole', part: 'stretch', time: 0, cause: 'test', worldPoint: [0, Y + 0.2, OUTER], crack: { point: [0, 0.2, OUTER], normal: [0, 0, 1], length: 0.05, rays: 5 } } as unknown as DestructionEvent)
    there.world.update(1 / 60)
    there.renderer.update(1 / 60)
    const sync = bytesOf(there.mesh.geometry)
    expect(sync).toBe(bytesOf(here.mesh.geometry))
    const { builds } = countBuilds(there.mesh)
    await turns()
    there.renderer.update(1 / 60)
    expect(builds(), 'the late answer is not drawn again').toBe(0)
  })

  it('is built here after the latencyFrames of shapes.tube with no answer (a worker stuck or gone), with the same bytes', () => {
    const here = build()
    roundWith(here)
    const there = build(true, coordinator())
    roundWith(there)
    const before = bytesOf(there.mesh.geometry)
    // no turn of the event loop: the in-thread worker never gets to answer
    for (let i = 0; i < shapesTubeKind.latencyFrames! - 1; i++) there.renderer.update(1 / 60)
    expect(bytesOf(there.mesh.geometry)).toBe(before)
    there.renderer.update(1 / 60)
    there.renderer.update(1 / 60)
    expect(bytesOf(there.mesh.geometry)).toBe(bytesOf(here.mesh.geometry))
  })

  it('is not built when the world traces the drawn faces before the worker answers: the shot meets the faces asked, read near it, and the worker draws the tube', async () => {
    const trace = (b: ReturnType<typeof build>) =>
      (b.renderer as unknown as { traceSurface: (q: object) => { distance: number; normal: number[] } | null | undefined }).traceSurface({ object: 'pole', part: 'stretch', origin: [0, Y, 6], direction: [0, 0, -1], near: 0, far: 12 })
    const here = build()
    roundWith(here)
    const there = build(true, coordinator())
    const before = bytesOf(there.mesh.geometry)
    roundWith(there)
    const { builds } = countBuilds(there.mesh)
    const met = trace(there)
    const drawn = trace(here)
    expect(met?.distance).toBe(drawn?.distance)
    expect(met?.normal).toEqual(drawn?.normal)
    expect(builds(), 'the trace builds nothing').toBe(0)
    expect(bytesOf(there.mesh.geometry)).toBe(before)
    await turns()
    there.renderer.update(1 / 60)
    expect(bytesOf(there.mesh.geometry)).toBe(bytesOf(here.mesh.geometry))
  })

  it('waits the latencyFrames the game gives shapes.tube by id, not a number of its own', () => {
    const c = createWorkerCoordinator({ spawn: inThreadSpawn([shapesTubeKind]), workers: 1, kinds: { [shapesTubeKind.id]: { latencyFrames: 3 } } })
    made.push(c)
    const here = build()
    roundWith(here)
    const there = build(true, c)
    roundWith(there)
    const before = bytesOf(there.mesh.geometry)
    for (let i = 0; i < 3; i++) there.renderer.update(1 / 60)
    expect(bytesOf(there.mesh.geometry)).toBe(before)
    there.renderer.update(1 / 60)
    expect(bytesOf(there.mesh.geometry)).toBe(bytesOf(here.mesh.geometry))
  })

  it('builds the tubes that fall due together one per unit of the destruction.tubes queue in the frame budget, the worker answer drawn when it comes first', async () => {
    const poles = ['a', 'b', 'c']
    const run = (tubeWorkers?: WorkerCoordinator) => {
      const world = createDestruction({ seed: 3 })
      const scene = new THREE.Scene()
      const meshes = poles.map((id, i) => {
        world.add(tubeSpec(), { id, position: [i * 2, 0, 0] })
        const root = new THREE.Group()
        root.position.x = i * 2
        const mesh = tubeMesh(true)
        root.add(mesh)
        scene.add(root)
        root.updateMatrixWorld(true)
        return { id, root, mesh }
      })
      const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, eventBudgetMs: Infinity, ...(tubeWorkers ? { tubeWorkers } : {}) })
      for (const { id, root, mesh } of meshes) renderer.bind(id, root, { parts: { stretch: mesh } })
      // two rounds on each in frames of their own (their craters on the masks), then the round that wears a block through on all three in the same frame
      for (let i = 0; i < poles.length; i++) wear(world, renderer, i * 2)
      for (let i = 0; i < poles.length; i++) world.shoot([i * 2 - 0.01, Y, 6], [0, 0, -1], 2000, 7.62, 'test')
      world.update(1 / 60)
      renderer.update(1 / 60)
      return { renderer, meshes }
    }
    const here = run()
    const stuck = createWorkerCoordinator({ spawn: inThreadSpawn([shapesTubeKind]), workers: 1, kinds: { [shapesTubeKind.id]: { latencyFrames: 2 } } })
    made.push(stuck)
    const there = run(stuck)
    const queue = there.renderer.deferredQueues().find((r) => r.queue.id === DEFERRED_QUEUE_ID.DESTRUCTION_TUBES)!.queue
    queue.attach?.()
    const before = there.meshes.map((m) => bytesOf(m.mesh.geometry))
    // no turn of the event loop: none answers; all three fall due in the same update and none is built in it
    for (let i = 0; i < 3; i++) there.renderer.update(1 / 60)
    expect(queue.pending()).toBe(3)
    expect(there.meshes.map((m) => bytesOf(m.mesh.geometry))).toEqual(before)
    // a unit with the deadline already past builds exactly one
    expect(queue.run(0, () => 1)).toBe(1)
    const drawn = there.meshes.filter((m, i) => bytesOf(m.mesh.geometry) !== before[i])
    expect(drawn).toHaveLength(1)
    expect(queue.pending()).toBe(2)
    // the answers that come before their turn are drawn as they are: the same bytes, nothing left to build
    await turns()
    there.renderer.update(1 / 60)
    expect(queue.pending()).toBe(0)
    expect(there.meshes.map((m) => bytesOf(m.mesh.geometry))).toEqual(here.meshes.map((m) => bytesOf(m.mesh.geometry)))
  })

  it('keeps the DeferredQueue contract (destruction.tubes)', () => {
    const c = createWorkerCoordinator({ spawn: inThreadSpawn([shapesTubeKind]), workers: 1, kinds: { [shapesTubeKind.id]: { latencyFrames: 1 } } })
    made.push(c)
    const poles: Array<ReturnType<typeof build>> = []
    const queue = (): ReturnType<ReturnType<typeof build>['renderer']['deferredQueues']>[number]['queue'] => poles[0]!.renderer.deferredQueues().find((r) => r.queue.id === DEFERRED_QUEUE_ID.DESTRUCTION_TUBES)!.queue
    poles.push(build(true, c))
    const fill = (): void => {
      queue().attach?.()
      roundWith(poles[0]!)
      roundWith(poles[0]!, [{ type: 'sever', object: 'pole', part: 'stretch', into: 'stretch.cut1', point: [0, 0.9, 0], normal: [0, 1, 0] } as unknown as DestructionEvent])
      for (let i = 0; i < 3; i++) poles[0]!.renderer.update(1 / 60)
    }
    expect(checkDeferredQueue(queue(), fill)).toEqual({ ok: true, problems: [] })
  })

  it('a cut restored before the worker answers: the job is cancelled and nothing is written into the clone gone or the mesh come back whole (CLAUDE.md §8)', async () => {
    const there = build(true, coordinator())
    const whole = bytesOf(there.mesh.geometry)
    roundWith(there, [{ type: 'sever', object: 'pole', part: 'stretch', into: 'stretch.cut1', point: [0, 0.9, 0], normal: [0, 1, 0] } as unknown as DestructionEvent])
    const visuals = (there.renderer as unknown as { visuals: Visuals }).visuals
    const jobs = (visuals as unknown as { tubeJobs: Map<unknown, { abort: AbortController }> }).tubeJobs
    expect(jobs.size, 'the stub and the side that went wait for their drawing').toBe(2)
    const aborts = [...jobs.values()].map((job) => job.abort.signal)
    // the side that went, by its part (a rebar cage a round bared is a mesh of the same parent too)
    const clone = there.mesh.parent!.children.find((o) => o.userData.destructionPart === 'stretch.cut1') as THREE.Mesh
    const cloneBuilds = countBuilds(clone)
    there.renderer.restore('pole')
    expect(jobs.size).toBe(0)
    expect(aborts.every((signal) => signal.aborted)).toBe(true)
    const meshBuilds = countBuilds(there.mesh)
    await turns()
    for (let i = 0; i < 70; i++) there.renderer.update(1 / 60)
    expect(cloneBuilds.builds(), 'nothing drawn into the clone discarded').toBe(0)
    expect(meshBuilds.builds(), 'nor into the mesh back whole').toBe(0)
    expect(bytesOf(there.mesh.geometry)).toBe(whole)
  })

  it('an object unbound with a tube in the workers: the job is cancelled with it', () => {
    const there = build(true, coordinator())
    roundWith(there)
    const visuals = (there.renderer as unknown as { visuals: Visuals }).visuals
    const jobs = (visuals as unknown as { tubeJobs: Map<unknown, unknown> }).tubeJobs
    expect(jobs.size).toBe(1)
    there.renderer.unbind('pole')
    expect(jobs.size).toBe(0)
  })

  it('gives what the bodies are made of from the tube, not its drawing: the box of a cut tube is the same before its drawing comes and after', async () => {
    const there = build(true, coordinator())
    roundWith(there, [{ type: 'sever', object: 'pole', part: 'stretch', into: 'stretch.cut1', point: [0, 0.9, 0], normal: [0, 1, 0] } as unknown as DestructionEvent])
    const visuals = (there.renderer as unknown as { visuals: Visuals }).visuals
    const mv = (there.renderer as unknown as { bounds: Map<string, { parts: Map<string, { meshes: Array<Parameters<Visuals['localBox']>[0]> }> }> }).bounds.get('pole')!.parts.get('stretch')!.meshes[0]!
    expect(mv.pendingTube, 'the stub waits for its drawing').toBeDefined()
    const waiting = visuals.localBox(mv, new THREE.Box3()).clone()
    // meanwhile the stub draws the old tube cut at the plane, not the whole tube
    expect(new THREE.Box3().setFromBufferAttribute(there.mesh.geometry.getAttribute('position') as THREE.BufferAttribute).max.y).toBeLessThanOrEqual(0.3 + 1e-4)
    await turns()
    there.renderer.update(1 / 60)
    expect(mv.pendingTube).toBeUndefined()
    const drawn = visuals.localBox(mv, new THREE.Box3())
    expect(drawn.min.toArray()).toEqual(waiting.min.toArray())
    expect(drawn.max.toArray()).toEqual(waiting.max.toArray())
    expect(waiting.max.y - waiting.min.y).toBeCloseTo(0.9, 3)
  })
})

/**
 * A coordinator whose answers come a seeded random number of updates late (0 to `most`): the worker's timing as the page may see it. `frame` lets the answers due
 * come in before the renderer's update, as the event loop does between two frames.
 */
const lateWorkers = (seed: number, most: number): { readonly coordinator: WorkerCoordinator; readonly frame: () => Promise<void> } => {
  let s = seed >>> 0
  const rnd = (): number => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const waiting: Array<{ left: number; answer: () => void }> = []
  const coordinator = {
    run: (kind: typeof shapesTubeKind, input: Parameters<typeof shapesTubeKind.run>[0], signal?: AbortSignal) =>
      new Promise((resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new Error('aborted')))
        waiting.push({ left: Math.floor(rnd() * (most + 1)), answer: () => resolve(kind.run(input)) })
      }),
    warm: () => Promise.resolve(),
    scheduleOf: (kind: typeof shapesTubeKind) => kind,
  } as unknown as WorkerCoordinator
  const frame = async (): Promise<void> => {
    for (const job of [...waiting]) {
      if (job.left-- > 0) continue
      waiting.splice(waiting.indexOf(job), 1)
      job.answer()
    }
    for (let i = 0; i < 4; i++) await Promise.resolve()
  }
  return { coordinator, frame }
}

/** What the simulation and the drawing ended as: the world's state, every mesh's pose, and the bytes of every tube drawn. */
const endOf = (b: ReturnType<typeof build>, scene: THREE.Object3D): string => {
  const meshes: string[] = []
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.updateMatrixWorld(true)
    const pose = mesh.matrixWorld.elements.map((v) => v.toFixed(6)).join(',')
    meshes.push(tubeOf(mesh.geometry) ? `${pose}|${bytesOf(mesh.geometry)}` : pose)
  })
  return JSON.stringify(b.world.serialize()) + '#' + meshes.join(';')
}

/**
 * Rounds through the same stretch in batches one after another (each exit read on the wall while the tube of the round before may still be in a worker), and a blast's
 * fragments into it, frame by frame; then everything let finish. With `late`, the tubes are drawn by workers that answer late at random.
 */
const playRounds = async (late?: ReturnType<typeof lateWorkers>, traced = true): Promise<{ readonly frames: string[]; readonly end: string }> => {
  const b = build(true, late?.coordinator)
  // untraced: the world never asks the drawing where a round meets it, so only the exits the renderer reads on the wall depend on it
  if (!traced) b.world.setSurfaceTracer(null)
  const scene = b.mesh.parent!.parent!
  const frames: string[] = []
  const aims: Array<readonly [number, number] | 'blast'> = [[0, Y], [0, Y], [0.02, Y + 0.01], [0, Y], 'blast', [0, Y + 0.2], [0.01, Y + 0.2], [0, Y], [-0.03, Y - 0.1], [0, Y]]
  for (let k = 0; k < 40; k++) {
    const aim = aims[k]
    if (aim === 'blast') b.world.explode([0.6, Y, 0.6], 2e5, 2.5, 'test')
    else if (aim) b.world.shoot([aim[0], aim[1], 6], [0, 0, -1], 2000, 7.62, 'test')
    b.world.update(1 / 60)
    await late?.frame()
    b.renderer.update(1 / 60)
    frames.push(JSON.stringify(b.world.serialize()))
  }
  for (let k = 0; k < 80; k++) {
    await late?.frame()
    b.renderer.update(1 / 60)
  }
  return { frames, end: endOf(b, scene) }
}

describe('the same simulation and the same drawing whenever the workers answer (CLAUDE.md §14)', () => {
  it('rounds through the same stretch in batches one after another, and a blast\'s fragments: the same as with no worker, for answers 0 to 8 updates late', async () => {
    const alone = await playRounds()
    for (const seed of [1, 2, 3]) {
      const late = await playRounds(lateWorkers(seed, 8))
      late.frames.forEach((frame, k) => expect(frame === alone.frames[k], `seed ${seed}: the world differs at frame ${k}`).toBe(true))
      expect(late.end === alone.end, `seed ${seed}: the end differs`).toBe(true)
    }
  }, 120000)

  it('with no trace of the drawn faces between the batches, each exit read on the wall gives the drawing it gives with no worker (bullets and fragments)', async () => {
    const alone = await playRounds(undefined, false)
    for (const seed of [4, 5]) {
      const late = await playRounds(lateWorkers(seed, 8), false)
      expect(late.end === alone.end, `seed ${seed}: the end differs`).toBe(true)
    }
  }, 120000)
})

/**
 * A coordinator whose every answer comes `late` updates after the tube was handed to it (a worker slower than the rounds of a burst come), and the arrays it gave back:
 * a drawing made of one of them is the worker's, any other tube drawn was built on the main thread.
 */
const slowWorkers = (late: number): { readonly coordinator: WorkerCoordinator; readonly frame: () => Promise<void>; readonly answered: Set<ArrayLike<number>> } => {
  const waiting: Array<{ left: number; answer: () => void }> = []
  const answered = new Set<ArrayLike<number>>()
  const coordinator = {
    run: (kind: typeof shapesTubeKind, input: Parameters<typeof shapesTubeKind.run>[0], signal?: AbortSignal) =>
      new Promise((resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new Error('aborted')))
        waiting.push({
          left: late,
          answer: () => {
            const arrays = kind.run(input)
            answered.add(arrays.positions)
            resolve(arrays)
          },
        })
      }),
    warm: () => Promise.resolve(),
    scheduleOf: (kind: typeof shapesTubeKind) => kind,
  } as unknown as WorkerCoordinator
  const frame = async (): Promise<void> => {
    for (const job of [...waiting]) {
      if (job.left-- > 0) continue
      waiting.splice(waiting.indexOf(job), 1)
      job.answer()
    }
    for (let i = 0; i < 4; i++) await Promise.resolve()
  }
  return { coordinator, frame, answered }
}

/** How far behind `point` (world), against `n`, the drawing of `tube` on `mesh`'s place lies (metres; Infinity with no face within 3 cm): read on the triangles near it. */
const faceBehind = (mesh: THREE.Mesh, tube: TubeData, point: THREE.Vector3, n: THREE.Vector3): number => {
  const inverse = mesh.matrixWorld.clone().invert()
  const from = point.clone().addScaledVector(n, 0.03)
  const a = from.clone().applyMatrix4(inverse), z = point.clone().addScaledVector(n, -0.03).applyMatrix4(inverse)
  const { gaps, ...shape } = tube
  const near = new THREE.Mesh(tubeGeometryOf(THREE, tubeArraysNear(shape, gaps, [a.x, a.y, a.z], [z.x, z.y, z.z]), shape, gaps), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
  near.matrixAutoUpdate = false
  near.matrixWorld.copy(mesh.matrixWorld)
  const hit = new THREE.Raycaster(from, n.clone().negate(), 0, 0.06).intersectObject(near, false)[0]
  return hit ? hit.distance - 0.03 : Infinity
}

describe('a burst into a pole whose tube is drawn in a worker (CLAUDE.md §14)', () => {
  /**
   * A PKM's 60 rounds, one every 5 updates (some 700 a minute), spread round the aim as a burst is, with the tubes drawn by workers that answer `late` updates after
   * each ask. Counts the tubes built on the main thread, and after every update the age (in updates) of the oldest crater asked and not drawn yet.
   */
  const burst = async (late: number): Promise<{ mainBuilds: number; oldest: number; floating: number; drawn: string; asked: string }> => {
    const slow = slowWorkers(late)
    const b = build(true, slow.coordinator)
    let mainBuilds = 0
    let current = b.mesh.geometry
    Object.defineProperty(b.mesh, 'geometry', {
      configurable: true,
      get: () => current,
      set: (g: THREE.BufferGeometry) => {
        if (tubeOf(g) && !slow.answered.has(g.getAttribute('position').array as ArrayLike<number>)) mainBuilds++
        current = g
      },
    })
    const mv = (b.renderer as unknown as { bounds: Map<string, { parts: Map<string, { meshes: Array<{ pendingTube?: TubeData; decals: Array<{ obj: THREE.Object3D; lift?: number }> }> }> }> }).bounds.get('pole')!.parts.get('stretch')!.meshes[0]!
    // the updates a mark had its middle off the drawing the tube asked gives (no face within its lift and 2 mm behind it)
    let floating = 0
    // the update each crater was asked in (craters are only ever added after those asked before)
    const askedAt: number[] = []
    let oldest = 0
    let s = 7
    const rnd = (): number => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32
    for (let k = 0; k < 60 * 5 + 80; k++) {
      if (k < 60 * 5 && k % 5 === 0) b.world.shoot([(rnd() - 0.5) * 0.08, Y + (rnd() - 0.5) * 0.08, 6], [0, 0, -1], 2000, 7.62, 'test')
      b.world.update(1 / 60)
      await slow.frame()
      b.renderer.update(1 / 60)
      const drawn = tubeOf(b.mesh.geometry)?.gaps?.craters?.length ?? 0
      const asked = mv.pendingTube?.gaps?.craters?.length ?? drawn
      while (askedAt.length < asked) askedAt.push(k)
      if (drawn < asked) oldest = Math.max(oldest, k - askedAt[drawn]!)
      const tube = mv.pendingTube ?? tubeOf(b.mesh.geometry)!
      b.mesh.updateWorldMatrix(true, false)
      for (const decal of mv.decals) {
        decal.obj.updateMatrix()
        const n = new THREE.Vector3(0, 0, 1).applyQuaternion(decal.obj.quaternion).transformDirection(b.mesh.matrixWorld)
        const middle = new THREE.Vector3().applyMatrix4(decal.obj.matrix).applyMatrix4(b.mesh.matrixWorld)
        if (!(faceBehind(b.mesh, tube, middle, n) <= (decal.lift ?? 0) + 0.002)) floating++
      }
    }
    const tube = tubeOf(b.mesh.geometry)!
    const { gaps, ...shape } = tube
    return { mainBuilds, oldest, floating, drawn: bytesOf(b.mesh.geometry), asked: bytesOf(tubeGeometry(THREE, shape, gaps)) }
  }

  it('draws every crater from the worker within about twice its delay, though it answers slower than the rounds come: no tube built on the main thread, none cancelled', async () => {
    const late = 10
    const slow = await burst(late)
    // (one tube of the pole in the worker at a time: a crater asked just after one was sent waits for that answer and then for its own, two of the worker's delays and the
    // update each answer is drawn in)
    expect(slow.oldest, `updates the oldest crater waited undrawn, worker ${late} updates late`).toBeLessThanOrEqual(2 * late + 2)
    expect(slow.mainBuilds, 'tubes built on the main thread in the burst').toBe(0)
    expect(slow.floating, 'updates a mark had its middle in the air over the tube asked (§12)').toBe(0)
    expect(slow.drawn, 'what is drawn in the end is the tube asked').toBe(slow.asked)
    console.info(`burst, worker ${late} updates late: ${slow.mainBuilds} tubes built on the main thread, oldest crater undrawn ${slow.oldest} updates`)
  }, 300_000)

  it('with a worker quicker than the rounds, draws every crater from its answer: none built on the main thread (it was built here once a round)', async () => {
    const quick = await burst(3)
    expect(quick.mainBuilds, 'tubes built on the main thread in the burst').toBe(0)
    expect(quick.oldest).toBeLessThanOrEqual(4)
    expect(quick.drawn).toBe(quick.asked)
  }, 300_000)
})

describe('the tubes waiting, read every update and every round (no allocation per frame, CLAUDE.md §15)', () => {
  it('takeTubes and flushTubes walk nothing when no tube waits', () => {
    const b = build(true)
    const visuals = (b.renderer as unknown as { visuals: Visuals }).visuals
    const walked: string[] = []
    for (const name of ['tubeJobs', 'tubeBuilds'] as const) {
      const map = (visuals as unknown as Record<string, Map<unknown, unknown>>)[name]!
      const own = map[Symbol.iterator].bind(map)
      Object.defineProperty(map, Symbol.iterator, { configurable: true, value: () => (walked.push(name), own()) })
    }
    visuals.takeTubes()
    visuals.flushTubes()
    visuals.flushTubes([])
    expect(walked).toEqual([])
  })
})

describe('the marks on a tube drawn anew', () => {
  it('a mark laid on the wall before a crater sank the face under it goes; one elsewhere on the wall stays (nothing hangs over a hole, §12)', () => {
    const visuals = new Visuals(THREE, false, 1000)
    const mesh = tubeMesh(true)
    new THREE.Group().add(mesh).updateMatrixWorld(true)
    const mv = visuals.makeMeshVis(mesh, 'pole')
    const n = new THREE.Vector3(0, 0, 1)
    // two spalls of the world on the street face, 30 cm apart
    visuals.addSpall(mv, new THREE.Vector3(0, Y, OUTER), n, 0.02, 0x999999, 1)
    visuals.addSpall(mv, new THREE.Vector3(0, Y + 0.3, OUTER), n, 0.02, 0x999999, 2)
    expect(mv.decals).toHaveLength(2)
    const far = mv.decals[1]!
    // a round's crater under the first, drawn at once (outside a batch)
    expect(craterTubeMesh(THREE, mv, [0, Y, OUTER], 0.0114, false, { caliber: 0.0076, penetration: WALL }, (m, build) => (visuals as unknown as { deferTube: (m: unknown, b: () => void) => void }).deferTube(m, build))).toBe(true)
    expect(mv.decals).toEqual([far])
  })

  it('a mark whose edge, not its middle, lies where a crater comes after it goes too: no edge of a mark hangs over the hole (§12)', () => {
    const visuals = new Visuals(THREE, false, 1000)
    const mesh = tubeMesh(true)
    new THREE.Group().add(mesh).updateMatrixWorld(true)
    const mv = visuals.makeMeshVis(mesh, 'pole')
    const n = new THREE.Vector3(0, 0, 1)
    // a spall 3 cm round, and one 30 cm away
    visuals.addSpall(mv, new THREE.Vector3(0, Y, OUTER), n, 0.03, 0x999999, 1)
    visuals.addSpall(mv, new THREE.Vector3(0, Y + 0.3, OUTER), n, 0.03, 0x999999, 2)
    const far = mv.decals[1]!
    // a round 4.5 cm above the first spall's middle: its crater (2.6 cm round) takes the spall's upper edge and leaves the face under its middle as it was
    const sink = (b: () => void) => (visuals as unknown as { deferTube: (m: unknown, b: () => void) => void }).deferTube(mv, b)
    const middle = mesh.geometry
    expect(craterTubeMesh(THREE, mv, [0, Y + 0.045, OUTER], 0.0114, false, { caliber: 0.0076, penetration: WALL }, (_m, build) => sink(build))).toBe(true)
    expect(mesh.geometry).not.toBe(middle)
    expect(mv.decals).toEqual([far])
  })
})

describe('a mark laid on a pole whose tube is asked and not drawn yet (CLAUDE.md §12, §13)', () => {
  const never = (): WorkerCoordinator => ({ run: () => new Promise(() => {}), warm: () => Promise.resolve(), scheduleOf: (k: unknown) => k }) as unknown as WorkerCoordinator
  const at = new THREE.Vector3(OUTER, Y + 0.3, 0)
  const n = new THREE.Vector3(1, 0, 0)
  /** A spall 3 cm round on the side of the pole a round left whole, laid while its tube waits in a worker, and the same laid once the tube is drawn. */
  const inWorker = () => {
    const b = build(true, never())
    const visuals = (b.renderer as unknown as { visuals: Visuals }).visuals
    const mv = (b.renderer as unknown as { bounds: Map<string, { parts: Map<string, { meshes: ReturnType<Visuals['makeMeshVis']>[] }> }> }).bounds.get('pole')!.parts.get('stretch')!.meshes[0]!
    wear(b.world, b.renderer)
    b.world.shoot([-0.01, Y, 6], [0, 0, -1], 2000, 7.62, 'test')
    b.world.update(1 / 60)
    b.renderer.update(1 / 60)
    const waiting = !!(visuals as unknown as { askedTubeOf: (m: THREE.Mesh) => unknown }).askedTubeOf(b.mesh)
    visuals.addSpall(mv, at, n, 0.03, 0x888888, 5)
    const mark = mv.decals[mv.decals.length - 1]!
    visuals.flushTubes()
    visuals.addSpall(mv, at, n, 0.03, 0x888888, 5)
    return { mesh: b.mesh, waiting, mark, after: mv.decals[mv.decals.length - 1]! }
  }
  /** The same, laid in the batch that holds the tube a round's crater asked (as while a round's events are applied), drawn at its end. */
  const inBatch = () => {
    const visuals = new Visuals(THREE, false, 1000)
    const mesh = tubeMesh(true)
    new THREE.Group().add(mesh).updateMatrixWorld(true)
    const mv = visuals.makeMeshVis(mesh, 'pole')
    const sink = (b: () => void) => (visuals as unknown as { deferTube: (m: unknown, b: () => void) => void }).deferTube(mv, b)
    let waiting = false
    let mark: (typeof mv.decals)[number] | undefined
    visuals.batchRebuilds(() => {
      expect(craterTubeMesh(THREE, mv, [0, Y, OUTER], 0.0114, false, { caliber: 0.0076, penetration: WALL }, (_m, build) => sink(build))).toBe(true)
      waiting = !!(visuals as unknown as { askedTubeOf: (m: THREE.Mesh) => unknown }).askedTubeOf(mesh)
      visuals.addSpall(mv, at, n, 0.03, 0x888888, 5)
      mark = mv.decals[mv.decals.length - 1]
    })
    visuals.addSpall(mv, at, n, 0.03, 0x888888, 5)
    return { mesh, waiting, mark: mark!, after: mv.decals[mv.decals.length - 1]! }
  }
  /** How far off the drawn face each vertex of `mark` lies, along the mark's normal (metres; Infinity where no face is under it). */
  const offFace = (mesh: THREE.Mesh, mark: { obj: THREE.Object3D }, n: THREE.Vector3): number[] => {
    mesh.updateMatrixWorld(true)
    mark.obj.updateMatrix()
    const pa = (mark.obj as THREE.Mesh).geometry.getAttribute('position')
    const ray = new THREE.Raycaster()
    const out: number[] = []
    for (let i = 0; i < pa.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(pa, i).applyMatrix4(mark.obj.matrix).applyMatrix4(mesh.matrixWorld)
      ray.set(p.clone().addScaledVector(n, 0.01), n.clone().negate())
      ray.far = 0.03
      const hit = ray.intersectObject(mesh, false)[0]
      out.push(hit ? hit.distance - 0.01 : Infinity)
    }
    return out
  }
  for (const where of ['in a worker', 'held by the batch'] as const) {
    it(`is laid over the face of the tube asked ${where}, not as a flat plate: each vertex within lift + 0.5 mm of the face once drawn, as a mark laid then`, () => {
      const { mesh, waiting, mark, after } = where === 'in a worker' ? inWorker() : inBatch()
      expect(waiting, 'the tube waits when the mark is laid').toBe(true)
      expect((mark as { geometry?: unknown }).geometry, 'conformed').toBeTruthy()
      const lift = (mark as { lift?: number }).lift ?? 0
      expect(mark).not.toBe(after)
      for (const off of offFace(mesh, mark, n)) {
        expect(off).toBeGreaterThanOrEqual(0)
        expect(off).toBeLessThanOrEqual(lift + 0.0005)
      }
      expect(Array.from((mark.obj as THREE.Mesh).geometry.getAttribute('position').array)).toEqual(Array.from((after.obj as THREE.Mesh).geometry.getAttribute('position').array))
    })
  }
})
