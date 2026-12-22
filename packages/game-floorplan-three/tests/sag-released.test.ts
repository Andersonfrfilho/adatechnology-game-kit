import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../src'
import { fakeDocument } from './helpers/fake-document'
import { physicsOption } from './setup-physics'

const STEP = 1 / 60
/** How far (m) under the floor the lowest drawn vertex of a loose piece may go, as in the nightly soak. */
const SUNK = 0.05
/** How far (m) a drawn vertex may go in a frame past what its piece's speed takes it: the sag itself comes down 26 mm at a time (`SETTLE_REDRAW`, the 2 m board of `tv_unit_large`). */
const JUMP = 0.03
/** How far (m) what a piece at rest draws may be from the points it rests on. */
const GAP = 0.005

const isDrawn = (node: THREE.Object3D): boolean => node.visible && (!node.parent || isDrawn(node.parent))

type Renderer = ReturnType<typeof createDestructionRenderer>
type Piece = ReturnType<Renderer['pieces']>[number]

const meshesOf = (piece: Piece): THREE.Mesh[] => {
  const out: THREE.Mesh[] = []
  piece.root.updateWorldMatrix(true, true)
  piece.root.traverse((node) => {
    if (node instanceof THREE.Mesh && isDrawn(node)) out.push(node)
  })
  return out
}

/** The furthest any drawn vertex went in a frame past what the speed of its piece took it, before or after the frame (a landing stops it within one). */
function jumpWatch(renderer: Renderer): () => number {
  let last = new Map<THREE.Mesh, { at: Float32Array; went: Float32Array }>()
  let most = 0
  const point = new THREE.Vector3()
  const centre = new THREE.Vector3()
  const arm = new THREE.Vector3()
  return () => {
    const now: typeof last = new Map()
    for (const piece of renderer.pieces()) {
      const meshes = meshesOf(piece)
      centre.set(...piece.localCenter).applyMatrix4(piece.root.matrixWorld)
      const spin = new THREE.Vector3(...piece.angularVelocity)
      const speed = new THREE.Vector3(...piece.velocity)
      for (const mesh of meshes) {
        const position = mesh.geometry.getAttribute('position')
        const at = new Float32Array(position.count * 3)
        const went = new Float32Array(position.count)
        const was = last.get(mesh)
        for (let i = 0; i < position.count; i++) {
          point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray(at, i * 3)
          went[i] = arm.subVectors(point, centre).cross(spin).negate().add(speed).length() * STEP
          if (!was || was.at.length !== at.length) continue
          const moved = Math.hypot(at[i * 3]! - was.at[i * 3]!, at[i * 3 + 1]! - was.at[i * 3 + 1]!, at[i * 3 + 2]! - was.at[i * 3 + 2]!)
          most = Math.max(most, moved - Math.max(went[i]!, was.went[i]!))
        }
        now.set(mesh, { at, went })
      }
    }
    last = now
    return most
  }
}

/** `type` broken part by part from the floor up, `gap` seconds between two of them, and left to lie: its lowest drawn vertex, the widest gap between what a piece draws and what it rests on, and the furthest jump. */
function afterBreaking(type: string, gap: number): { lowest: number; hangs: number; jump: number } {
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
  const watch = jumpWatch(renderer)
  let jump = 0
  const step = (seconds: number): void => {
    for (let t = 0; t < seconds; t += STEP) {
      world.update(STEP)
      renderer.update(STEP)
      jump = watch()
    }
  }
  step(1)
  for (const part of [...made.spec.parts].sort((a, b) => (a.position?.[1] ?? 0) - (b.position?.[1] ?? 0))) {
    for (let i = 0; i < 12; i++) {
      const state = world.part(id, part.id)
      if (!state || state.status === 'broken' || state.status === 'ashes' || state.status === 'melted') break
      world.hitPart(id, part.id, { type: 'blunt', point: part.position ?? [0, 0, 0], direction: [0, 0, -1], energy: 20000, radius: 0.05, source: 'test' })
    }
    step(gap)
  }
  step(3)
  let lowest = 0
  let hangs = 0
  const at = new THREE.Vector3()
  for (const piece of renderer.pieces()) {
    const drawn = new THREE.Box3()
    for (const mesh of meshesOf(piece)) drawn.expandByObject(mesh, true)
    if (drawn.isEmpty()) continue
    lowest = Math.min(lowest, drawn.min.y)
    const { contacts } = piece as { contacts?: ReadonlyArray<readonly [number, number, number]> }
    if (!contacts?.length) continue
    const rests = Math.min(...contacts.map((contact) => at.set(...piece.localCenter).add(new THREE.Vector3(...contact)).applyMatrix4(piece.root.matrixWorld).y))
    hangs = Math.max(hangs, Math.abs(drawn.min.y - rests))
  }
  renderer.dispose()
  return { lowest, hangs, jump }
}

/**
 * The sag of a frame (up to 20 cm at the end of the board of a TV unit on one side) goes when the frame does. Broken every 0.3 s the board loses its last foot while the sag is
 * still coming down; every 1.5 s, with all of it drawn.
 */
describe('a sag goes with the frame it was of', () => {
  const types = ['tv_unit', 'tv_unit_large', 'tv_unit_small', 'sideboard', 'pantry', 'pergola', 'deck', 'closet_wardrobe']
  it.each(types.flatMap((type) => [[type, 0.3] as const, [type, 1.5] as const]))('%s broken a part every %s s falls from where it was drawn and rests on what it draws', (type, gap) => {
    const { lowest, hangs, jump } = afterBreaking(type, gap)
    expect(lowest, 'under the floor').toBeGreaterThan(-SUNK)
    expect(hangs, 'off what it rests on').toBeLessThan(GAP)
    expect(jump, 'jump in a frame').toBeLessThan(JUMP)
  })
})
