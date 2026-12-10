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

/** Whether a drawn box is a board of the case (its sides, shelves, top and back are wood; a book is not). */
const isBoard = (box: DrawnBox): boolean => box.name.includes('/wood_')

/**
 * The bookcase pushed over backwards at `height` by `impulse` (N s), run until it lies still: the deepest any two of its pieces went into each other on the way, and the
 * deepest a book and a board of the case went into each other.
 */
function fallOver(impulse: number, height: number, frame = STEP, fixedStep?: number): { deepest: number; where: string; inBoard: number; whereInBoard: string } {
  const made = furnitureSpec(THREE, 'bookcase', { catalog: defaultFurnitureCatalog(), document: fakeDocument })
  const scene = new THREE.Scene()
  const world = createDestruction({ seed: 1 })
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(fixedStep), scene, world })
  const id = world.add(made.spec, { id: 'bookcase' })
  const root = made.build(THREE)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind(id, root)
  renderer.makePiece(id, { mass: MASS })
  renderer.impulse(id, [0, 0, -impulse], [0, height, 0])
  let deepest = 0
  let where = ''
  let inBoard = 0
  let whereInBoard = ''
  for (let t = 0; t < SECONDS; t += frame) {
    world.update(frame)
    renderer.update(frame)
    const pieces = renderer.pieces().map((piece) => drawnBoxes(piece.root, piece.objectId))
    for (let i = 0; i < pieces.length; i++) {
      for (let j = i + 1; j < pieces.length; j++) {
        for (const a of pieces[i]!) for (const b of pieces[j]!) {
          const depth = depthOf(a, b)
          if (isBoard(a) !== isBoard(b) && depth > inBoard) {
            inBoard = depth
            whereInBoard = `${a.name} in ${b.name} at ${t.toFixed(2)} s`
          }
          if (depth > deepest) {
            deepest = depth
            where = `${a.name} in ${b.name} at ${t.toFixed(2)} s`
          }
        }
      }
    }
  }
  return { deepest, where, inBoard, whereInBoard }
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

  // The back torn off as the case falls onto it was swept by the engine (one 2 cm board), and the engine sweeps a body against the others where they already are at
  // the end of the step: the case falling onto it with it was met where it had already come to, the back stopped there and the case came on into it. A shelf went 14 cm
  // into the back (30 frames a second) and the back was left 35 cm up with a book in it. The adapter sweeps a body only while it touches no moving body it does not sweep.
  it.each([
    ['30 frames a second', 1 / 30],
    ['15 frames a second', 1 / 15],
  ])('pushed hard at mid height, at %s: nothing goes through the back torn off it', (_name, frame) => {
    const { deepest, where } = fallOver(900, 1.2, frame)
    expect(deepest, where).toBeLessThanOrEqual(halfThinnestBoard())
  })

  // Pushed harder, the case goes over at 8 m/s: Jolt solves a book's contact with a shelf where the shelf stood at the start of the step, and on the case turning that
  // fast the book was held where the shelf had been, 7 to 16 cm into it over the fall (fixed steps of 1/60 and 1/120 s). A step is cut into as many as the turn
  // asks while a body turns into a moving body it touches by more than Jolt's cast share of its thinnest part (`turnSteps`). Two fixed steps, three frame rates.
  it.each([
    ['1/60 s', '60 frames a second', 1 / 60, STEP],
    ['1/60 s', '30 frames a second', 1 / 60, 1 / 30],
    ['1/60 s', '15 frames a second', 1 / 60, 1 / 15],
    ['1/120 s', '60 frames a second', 1 / 120, STEP],
    ['1/120 s', '30 frames a second', 1 / 120, 1 / 30],
    ['1/120 s', '15 frames a second', 1 / 120, 1 / 15],
  ])('pushed very hard at mid height (1400 N·s), fixed step %s, at %s: no book goes into a board of the case', (_step, _name, fixedStep, frame) => {
    const { inBoard, whereInBoard } = fallOver(1400, 1.2, frame, fixedStep)
    expect(inBoard, whereInBoard).toBeLessThanOrEqual(halfThinnestBoard())
  })

  // Pushed harder still (2000 N·s), a book was left 1 to 3 cm in a board after the cut steps: a splinter of a shelf made inside the case or a book was put apart from
  // the book by the kit, and the book (which stood there already) was moved by it 4 cm into the side of the case beside it. Only the pieces born in the overlap are
  // put apart now (`PieceSystem.apartDeep`).
  it.each([
    ['1/60 s', '60 frames a second', 1 / 60, STEP],
    ['1/60 s', '30 frames a second', 1 / 60, 1 / 30],
    ['1/120 s', '60 frames a second', 1 / 120, STEP],
    ['1/120 s', '30 frames a second', 1 / 120, 1 / 30],
    ['1/120 s', '15 frames a second', 1 / 120, 1 / 15],
  ])('pushed at 2000 N·s at mid height, fixed step %s, at %s: no book goes into a board of the case', (_step, _name, fixedStep, frame) => {
    const { inBoard, whereInBoard } = fallOver(2000, 1.2, frame, fixedStep)
    expect(inBoard, whereInBoard).toBeLessThanOrEqual(halfThinnestBoard())
  })

  it('pushed at 1600 N·s at mid height, fixed step 1/120 s, at 30 frames a second: no book goes into a board of the case', () => {
    const { inBoard, whereInBoard } = fallOver(1600, 1.2, 1 / 30, 1 / 120)
    expect(inBoard, whereInBoard).toBeLessThanOrEqual(halfThinnestBoard())
  })

  // This run left a book 1.5 cm in a board (more than half the thinnest one) while the engine turned each piece about the middle of its box, not about where the
  // kit has its weight: a book and a board turned about the wrong point met harder than they should. With the centre of mass where the weight is (e12920fb7) it stays out.
  it('pushed at 2000 N·s at mid height, fixed step 1/60 s, at 15 frames a second: no book goes into a board of the case', () => {
    const { inBoard, whereInBoard } = fallOver(2000, 1.2, 1 / 15, 1 / 60)
    expect(inBoard, whereInBoard).toBeLessThanOrEqual(halfThinnestBoard())
  })
})

const GONE = new Set(['broken', 'ashes', 'melted'])

/**
 * The bookcase pushed over onto its face at `height` by `impulse` (N s) and let lie, then every part of it but its back (`wood_2`) broken where it lies, as shot from
 * above: how high the back's lowest point is `SECONDS` later, and the pieces left with nothing of them drawn.
 */
function shotFromUnder(impulse: number, height: number): { backLow: number; empty: string[] } {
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
  renderer.impulse(id, [0, 0, impulse], [0, height, 0])
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += STEP) {
      world.update(STEP)
      renderer.update(STEP)
    }
  }
  run(SECONDS)
  for (let pass = 0; pass < 4; pass++) {
    for (const objectId of world.ids()) {
      for (const part of world.state(objectId)?.parts ?? []) {
        if (part.id === 'wood_2' || GONE.has(part.status)) continue
        const mesh = scene.getObjectByName(part.id)
        const at = mesh ? new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3()) : new THREE.Vector3()
        for (let k = 0; k < 12 && !GONE.has(world.part(objectId, part.id)?.status ?? 'broken'); k++) {
          world.hitPart(objectId, part.id, { type: 'blunt', point: [at.x, at.y, at.z], direction: [0, -1, 0], energy: 20000, radius: 0.05, source: 'test' })
        }
        run(0.05)
      }
    }
  }
  run(SECONDS)
  const back = scene.getObjectByName('wood_2') as THREE.Object3D
  const empty = renderer.pieces().filter((piece) => {
    let drawn = false
    piece.root.traverse((node) => {
      if ((node as THREE.Mesh).isMesh && node.visible) drawn = true
    })
    return !drawn
  })
  return { backLow: new THREE.Box3().setFromObject(back).min.y, empty: empty.map((piece) => piece.objectId) }
}

describe('a bookcase fallen on its face, everything under its back shot away', () => {
  // A piece whose last part broke kept its body, the box of what it had been: nothing drawn, still colliding (§12). The back lay on the books' empty boxes, 26 cm up, for ever.
  it.each([
    ['pushed at the top', 400, 1.8],
    ['pushed at mid height', 300, 1.2],
  ])('%s: the back comes down to the floor, and no piece is left with nothing drawn', (_name, impulse, height) => {
    const { backLow, empty } = shotFromUnder(impulse, height)
    expect(empty).toEqual([])
    expect(backLow).toBeLessThan(halfThinnestBoard())
  })
})
