import * as THREE from 'three'

import { DEFERRED_QUEUE_ID } from '@adatechnology/game-contracts'
import { createFrameBudget } from '../../game-runtime/src'
import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

export const PARTS = 100
export const SPACING = 0.5

export const partId = (index: number): string => `p${index}`

export type WallOptions = {
  /** A frame budget over the renderer, the production order (tick, then frame); false is the synchronous path with no host. */
  readonly isHosted: boolean
  /** The objects (walls of `PARTS` parts, one group each unless `groups` says otherwise). */
  readonly objects?: readonly string[]
  readonly groups?: Readonly<Record<string, string[][]>>
  readonly isShoveable?: boolean
}

/** Walls of many parts, so every blast falls on one big object as in the game. */
export function walls(options: WallOptions) {
  const threeScene = new THREE.Scene()
  const world = new FakeWorld()
  let shotCount = 0
  const renderer = createDestructionRenderer(THREE, {
    physics: physicsOption(),
    scene: threeScene,
    world: world.asWorld(),
    onSound: (key) => {
      if (key.startsWith('shot_')) shotCount++
    },
    ...(options.isShoveable ? { shoveable: () => true } : {}),
  })
  const ids = Array.from({ length: PARTS }, (_, i) => partId(i))
  const meshes = new Map<string, Map<string, THREE.Mesh>>()
  for (const [slot, objectId] of (options.objects ?? ['wall']).entries()) {
    world.addObject(objectId, ids.map((id) => partState(id, 'concrete')), options.groups?.[objectId] ?? [ids])
    const root = new THREE.Group()
    const own = new Map<string, THREE.Mesh>()
    ids.forEach((id, index) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.2), new THREE.MeshStandardMaterial())
      mesh.position.set(index * SPACING, 0.1, slot * 10)
      root.add(mesh)
      own.set(id, mesh)
    })
    threeScene.add(root)
    root.updateMatrixWorld(true)
    meshes.set(objectId, own)
    renderer.bind(objectId, root, { parts: Object.fromEntries(own) })
  }
  const budget = options.isHosted ? createFrameBudget({ ms: 0, clock: () => 0 }) : undefined
  if (budget) for (const entry of renderer.deferredQueues()) budget.register(entry.queue, entry.options)
  renderer.setStructuralInTick(options.isHosted)
  const frame = (): void => {
    if (budget) {
      budget.drain('present')
      budget.drain('idle')
    } else renderer.update(1 / 60)
  }
  const tickThenFrame = (): void => {
    if (options.isHosted) renderer.applyStructuralEvents()
    frame()
  }
  if (options.isHosted) frame()
  const visualQueue = renderer.deferredQueues().find((entry) => entry.queue.id === DEFERRED_QUEUE_ID.DESTRUCTION_VISUAL_EVENTS)!.queue
  /** Every mark of the object, by part and where it was drawn on the part's mesh (rounded): the same marks in the same places, not only as many. */
  const signature = (objectId: string): string[] =>
    [...meshes.get(objectId)!].map(([id, mesh]) => `${id}:${mesh.children.map((child) => [child.position.x, child.position.y, child.position.z].map((v) => v.toFixed(4)).join(',')).sort().join(';')}`)
  const markCount = (objectId: string): number => [...meshes.get(objectId)!.values()].reduce((total, mesh) => total + mesh.children.length, 0)
  /** Frames until nothing is put off any more. */
  const finish = (): number => {
    tickThenFrame()
    for (let i = 0; i < 60 && visualQueue.pending() > 0; i++) tickThenFrame()
    return visualQueue.pending()
  }
  return { world, renderer, frame, tickThenFrame, finish, signature, markCount, visualPending: (): number => visualQueue.pending(), shots: (): number => shotCount, meshes }
}

export type Walls = ReturnType<typeof walls>

export const holeOf = (world: FakeWorld, object: string, index: number, point: readonly [number, number, number]): void =>
  world.emit({ type: 'hole', object, part: partId(index), hole: { normal: [0, 1, 0], diameter: 0.02, through: false }, worldPoint: point, blow: undefined })

/** Three marks on every part of the object (x spread, one frame's worth of a blast). */
export const markEveryPart = (world: FakeWorld, object: string, slot = 0, rounds = 3): void => {
  for (let round = 0; round < rounds; round++) for (let i = 0; i < PARTS; i++) holeOf(world, object, i, [i * SPACING + (round - 1) * 0.05, 0.2, slot * 10])
}

export const chipOf = (world: FakeWorld, object: string, index: number, slot = 0, box: { centerY: number; sizeY: number } = { centerY: 0.1, sizeY: 0.2 }): void =>
  world.emit({ type: 'chip', object, part: partId(index), center: [index * SPACING, box.centerY, slot * 10], size: [0.4, box.sizeY, 0.2], rotation: [0, 0, 0, 1], fragments: [] })

/** Both paths over the same events: `emit` runs on a world of each, the synchronous one drawn at once, the hosted one in the order of production. */
export function bothPaths(options: Omit<WallOptions, 'isHosted'>, scenario: (path: Walls, isHosted: boolean) => void): { synchronous: Walls; hosted: Walls } {
  const synchronous = walls({ ...options, isHosted: false })
  const hosted = walls({ ...options, isHosted: true })
  scenario(synchronous, false)
  scenario(hosted, true)
  return { synchronous, hosted }
}
