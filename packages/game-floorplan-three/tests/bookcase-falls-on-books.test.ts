import { defaultFurnitureCatalog } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../src'
import { fakeDocument } from './helpers/fake-document'
import { physicsOption } from './setup-physics'

const STEP = 1 / 60
const SECONDS = 5
/** The bookcase's mass as the room gives it (kg). */
const MASS = 242

/** A drawn box of a piece in the world: its centre, its three axes and its half sizes along them. */
interface DrawnBox {
  readonly centre: THREE.Vector3
  readonly axes: readonly THREE.Vector3[]
  readonly half: readonly number[]
  readonly name: string
}

/** The boxes of the meshes a piece still draws (a part that broke is hidden, its fragments are not the piece's). */
function drawnBoxes(root: THREE.Object3D, piece: string): DrawnBox[] {
  const out: DrawnBox[] = []
  root.updateMatrixWorld(true)
  root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || !mesh.visible) return
    mesh.geometry.computeBoundingBox()
    const box = mesh.geometry.boundingBox as THREE.Box3
    const position = new THREE.Vector3()
    const turn = new THREE.Quaternion()
    const scale = new THREE.Vector3()
    mesh.matrixWorld.decompose(position, turn, scale)
    const size = box.getSize(new THREE.Vector3())
    out.push({
      centre: box.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrixWorld),
      axes: [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)].map((axis) => axis.applyQuaternion(turn)),
      half: [(size.x * scale.x) / 2, (size.y * scale.y) / 2, (size.z * scale.z) / 2],
      name: `${piece}/${mesh.name}`,
    })
  })
  return out
}

/** How deep two boxes are in each other: the least overlap over the separating axes, 0 when they are apart. */
function depthOf(a: DrawnBox, b: DrawnBox): number {
  const axes = [...a.axes, ...b.axes]
  for (const u of a.axes) for (const v of b.axes) {
    const cross = u.clone().cross(v)
    if (cross.lengthSq() > 1e-12) axes.push(cross.normalize())
  }
  const between = b.centre.clone().sub(a.centre)
  let least = Infinity
  for (const n of axes) {
    const reach = (box: DrawnBox): number => box.axes.reduce((sum, axis, k) => sum + Math.abs(axis.dot(n)) * box.half[k]!, 0)
    const overlap = reach(a) + reach(b) - Math.abs(between.dot(n))
    if (overlap <= 0) return 0
    least = Math.min(least, overlap)
  }
  return least
}

/** The bookcase pushed over backwards at `height` by `impulse` (N s), run until it lies still: the deepest any two of its pieces went into each other on the way. */
function fallOver(impulse: number, height: number): { deepest: number; where: string } {
  const made = furnitureSpec(THREE, 'bookcase', { catalog: defaultFurnitureCatalog(), document: fakeDocument })
  const scene = new THREE.Scene()
  const world = createDestruction({ seed: 1 })
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const id = world.add(made.spec, { id: 'bookcase' })
  const root = made.build(THREE)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind(id, root)
  renderer.makePiece(id, { mass: MASS })
  renderer.impulse(id, [0, 0, -impulse], [0, height, 0])
  let deepest = 0
  let where = ''
  for (let t = 0; t < SECONDS; t += STEP) {
    world.update(STEP)
    renderer.update(STEP)
    const pieces = renderer.pieces().map((piece) => drawnBoxes(piece.root, piece.objectId))
    for (let i = 0; i < pieces.length; i++) {
      for (let j = i + 1; j < pieces.length; j++) {
        for (const a of pieces[i]!) for (const b of pieces[j]!) {
          const depth = depthOf(a, b)
          if (depth > deepest) {
            deepest = depth
            where = `${a.name} in ${b.name} at ${t.toFixed(2)} s`
          }
        }
      }
    }
  }
  return { deepest, where }
}

/** Half the thinnest board of the bookcase (its back, 2 cm): a book or a board deeper than this in another piece is going through it. */
function halfThinnestBoard(): number {
  const { spec } = furnitureSpec(THREE, 'bookcase', { catalog: defaultFurnitureCatalog(), document: fakeDocument })
  const boards = spec.parts.filter((part) => part.material === 'mdf' && part.shape.kind === 'box')
  return Math.min(...boards.map((part) => (part.shape.kind === 'box' ? Math.min(...part.shape.size) : Infinity))) / 2
}

describe('a bookcase pushed over onto its back', () => {
  // Every piece was swept by the engine as thin as its thinnest part: the case (2 cm boards) as if it were 2 cm thick. Swept against the swept books in it, it was moved
  // to where it met them with no response while it went on turning, and its back turned through the books (14 to 17 cm) and the back torn off it through the books under it.
  it.each([
    ['pushed at the top', 400, 1.8],
    ['pushed softly at the top (the back tears off)', 250, 1.8],
    ['pushed at mid height', 300, 1.2],
  ])('%s: no book and no board goes through another piece as it falls', (_name, impulse, height) => {
    const { deepest, where } = fallOver(impulse, height)
    expect(deepest, where).toBeLessThanOrEqual(halfThinnestBoard())
  })
})
