import { createHash } from 'node:crypto'

import * as THREE from 'three'
import { createDestruction } from '@adatechnology/game-destruction'

import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

const STEP = 1 / 60
/** Steps a scene is watched for after its last break: what has not come to rest by then never does (`stepsToSleep` null). */
export const SLEEP_WINDOW = 30 * 60
/** A piece moved in a step when its middle went further than this (m) or it turned more than this (rad). */
const STILL = 1e-4

export interface SleepScene {
  /** Steps from the last break to the last one in which anything loose moved; null when something still moved at the end of the window. */
  readonly stepsToSleep: number | null
  /** The bits of every loose thing's pose at the end of the window. */
  readonly hash: string
}

interface Pose {
  readonly at: THREE.Vector3
  readonly turn: THREE.Quaternion
  readonly size: number
}

type Loose = Map<THREE.Object3D, Pose>

interface Stage {
  readonly scene: THREE.Scene
  readonly renderer: ReturnType<typeof createDestructionRenderer>
  readonly tick: () => void
}

/** Every fragment mesh and every piece root of the scene, with its pose now. */
function loose(stage: Stage): Loose {
  const found: Loose = new Map()
  const add = (node: THREE.Object3D): void => void found.set(node, { at: node.position.clone(), turn: node.quaternion.clone(), size: node.scale.x })
  stage.scene.traverse((node) => {
    if (node.name === 'fragment') add(node)
  })
  for (const piece of stage.renderer.pieces()) add(piece.root)
  return found
}

/** How far (rad, about) a turn went: the component that changed most (`angleTo` reads a few 1e-4 rad off a quaternion not quite of length one, even when it did not change). */
const turned = (a: THREE.Quaternion, b: THREE.Quaternion): number => 2 * Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z), Math.abs(a.w - b.w))

/** Something that stayed in the scene with its size (a fragment fading away shrinks as it goes, and is not moving) moved since `before`. */
function anyMoved(before: Loose, now: Loose): boolean {
  for (const [node, pose] of now) {
    const was = before.get(node)
    if (!was || was.size !== pose.size) continue
    if (was.at.distanceTo(pose.at) > STILL || turned(was.turn, pose.turn) > STILL) return true
  }
  return false
}

function hashOf(poses: Loose): string {
  const hash = createHash('sha256')
  const numbers = new Float64Array(7)
  for (const pose of poses.values()) {
    numbers.set([...pose.at.toArray(), ...pose.turn.toArray()])
    hash.update(numbers)
  }
  return hash.digest('hex').slice(0, 24)
}

/** Steps the stage through the window after its last break: how many until nothing loose moves any more, and the hash of where it all lies. */
function watch(stage: Stage): SleepScene {
  let before = loose(stage)
  let last = 0
  for (let step = 1; step <= SLEEP_WINDOW; step++) {
    stage.tick()
    const now = loose(stage)
    if (anyMoved(before, now)) last = step
    before = now
  }
  return { stepsToSleep: last === SLEEP_WINDOW ? null : last, hash: hashOf(before) }
}

/** Six boards of `length` on four legs, broken by the core itself (its pieces, speeds and turns), shot through until each gives way; then watched. */
export function tableTopShotApart(length: number): SleepScene {
  const scene = new THREE.Scene()
  const world = createDestruction()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const boards = [0, 1, 2, 3, 4, 5]
  const legs: ReadonlyArray<readonly [number, number]> = [[-length / 2 + 0.1, -0.2], [length / 2 - 0.1, -0.2], [-length / 2 + 0.1, 0.2], [length / 2 - 0.1, 0.2]]
  const parts = [
    ...boards.map((i) => ({ id: `b${i}`, material: 'wood_hard', shape: { kind: 'box', size: [length, 0.04, 0.075] }, position: [0, 0.76, -0.19 + i * 0.076] })),
    ...legs.map(([x, z], i) => ({ id: `leg${i}`, material: 'wood_hard', shape: { kind: 'box', size: [0.06, 0.74, 0.06] }, position: [x, 0.37, z] })),
  ]
  const id = world.add({ parts } as never, { id: 'table' })
  const root = new THREE.Group()
  const meshOf: Record<string, THREE.Object3D> = {}
  for (const part of parts) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...(part.shape.size as [number, number, number])))
    mesh.position.set(...(part.position as [number, number, number]))
    root.add(mesh)
    meshOf[part.id] = mesh
  }
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind(id, root, { parts: meshOf })
  const stage: Stage = { scene, renderer, tick: () => (world.update(STEP), renderer.update(STEP)) }
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += STEP) stage.tick()
  }
  run(0.5)
  for (const board of boards) {
    for (let shot = 0; shot < 60; shot++) {
      const state = world.part(id, `b${board}`)
      if (!state || state.status === 'broken') break
      world.hitPart(id, `b${board}`, { type: 'ballistic', point: [(((shot * 37) % 100) / 100 - 0.5) * length * 0.8, 0.76, -0.19 + board * 0.076], direction: [0, -0.3, -1], energy: 1316, radius: 0.003, source: 'test' } as never)
      run(0.08)
    }
  }
  return watch(stage)
}

/** A deterministic stream in [0, 1). */
const stream = (seed: number): (() => number) => {
  let state = seed
  return () => (state = (state * 16807) % 2147483647) / 2147483647
}

/** Twelve beams of 0.3 to 4.2 m thrown off a table's height, leaning and turning, some across the others; then watched. */
export function beamsDropped(): SleepScene {
  const scene = new THREE.Scene()
  const world = new FakeWorld()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld(), groundAt: () => 0 })
  world.addObject('table', [partState('top', 'wood_hard', { mass: 60 })])
  const random = stream(11)
  const fragments = [0.3, 0.8, 1.7, 3, 4.2, 4.2].flatMap((length, i) =>
    [15, 60].map((lean, k) => {
      const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, random() * Math.PI, (lean * Math.PI) / 180, 'YXZ'))
      const turn = 4 * Math.min(1, 0.3 / length)
      return {
        id: `beam${i}_${k}`, part: 'top', material: 'wood_hard', shape: 'splinter', center: [(random() - 0.5) * 2, 0.76 + length / 2, (random() - 0.5) * 2], size: [length, 0.1, 0.1],
        rotation: [rotation.x, rotation.y, rotation.z, rotation.w], velocity: [(random() - 0.5) * 2, random(), (random() - 0.5) * 2], angularVelocity: [(random() - 0.5) * turn, (random() - 0.5) * turn, (random() - 0.5) * turn],
        mass: 600 * length * 0.01,
      }
    }),
  )
  world.emit({ type: 'fracture', object: 'table', part: 'top', point: [0, 0.76, 0], style: 'splinter', fragments } as never)
  return watch({ scene, renderer, tick: () => renderer.update(STEP) })
}

/** The scenes of the steps-to-sleep record, by name. */
export const SLEEP_SCENES: Readonly<Record<string, () => SleepScene>> = {
  'table top 1.5 m shot apart': () => tableTopShotApart(1.5),
  'table top 3 m shot apart': () => tableTopShotApart(3),
  'table top 4.4 m shot apart': () => tableTopShotApart(4.4),
  'beams of 0.3 to 4.2 m dropped': beamsDropped,
}

export const runSleepScenes = (): Record<string, SleepScene> => Object.fromEntries(Object.entries(SLEEP_SCENES).map(([name, run]) => [name, run()]))
