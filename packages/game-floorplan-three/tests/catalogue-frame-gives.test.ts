import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import { denseLinear, flexApart, FLEX_SAME } from '../../game-destruction/tests/helpers/dense-linear'
import { furnitureSpec } from '../src'
import { fakeDocument } from './helpers/fake-document'
import { physicsOption } from './setup-physics'

const STEP = 1 / 60
const catalog = defaultFurnitureCatalog()
const types = [...new Set(catalog.map((entry) => entry.type))]

/** The piece as the catalogue has it, or null when it has no parts to break. */
const madeOf = (type: string): ReturnType<typeof furnitureSpec> | null => {
  try {
    const made = furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog, document: fakeDocument, options: { chairs: false } })
    return made.spec.parts.length > 0 ? made : null
  } catch {
    return null
  }
}

/** The parts it stands on: the lowest ones (their middles within 1 cm of the lowest middle), four at most. */
const feetOf = (made: ReturnType<typeof furnitureSpec>): string[] => {
  const height = (part: (typeof made.spec.parts)[number]): number => part.position?.[1] ?? 0
  const lowest = Math.min(...made.spec.parts.map(height))
  return made.spec.parts.filter((part) => height(part) < lowest + 0.01).slice(0, 4).map((part) => part.id)
}

/**
 * The frame's matrix became sparse; the search for the feet that hold is discrete and settled on ties in a symmetric piece, where another order of the same sums could
 * pick another foot. Every piece of the catalogue is solved both ways (the dense matrix lives in the tests of `game-destruction`), whole, with each foot lost in turn and
 * with a foot lost under a load: the same feet hold and every number agrees.
 */
describe('every piece of the catalogue gives the same on the sparse matrix as on the dense one', () => {
  it('whole, each foot lost in turn, and a foot lost with 20 kg on its top: the same feet, the same shift, energy, spin and sag', async () => {
    const told: string[] = []
    const apart: string[] = []
    for (const type of types) {
      const made = madeOf(type)
      if (!made) continue
      const world = createDestruction()
      const id = world.add(made.spec, { id: type })
      const parts = made.spec.parts.map((part) => part.id)
      const feet = feetOf(made)
      const top = Math.max(...made.spec.parts.map((part) => part.position?.[1] ?? 0))
      const cases: Array<[string, Parameters<typeof world.assemblyFlex>[1]]> = [['whole', {}], ...feet.map((foot): [string, { lost: string[] }] => [`${foot} lost`, { lost: [foot] }])]
      if (feet[0]) cases.push([`${feet[0]} lost, loaded`, { lost: [feet[0]], loads: [{ position: [0, top, 0], mass: 20 }] }])
      let solved = false
      for (const [name, options] of cases) {
        const sparse = world.assemblyFlex(id, options)
        const dense = world.assemblyFlex(id, { ...options, linear: denseLinear })
        if (sparse) solved = true
        const by = flexApart(sparse, dense, parts)
        if (!(by < FLEX_SAME)) apart.push(`${type}, ${name}: ${by === Infinity ? 'not the same feet, or one of them cannot tell' : by.toExponential(1)}`)
      }
      if (solved) told.push(type)
      // the dense matrix of the whole catalogue takes over a minute: the runner's reply to the worker is read between two pieces, before its 60 s timer fires
      await new Promise((resolve) => setImmediate(resolve))
    }
    expect(apart, apart.join('\n')).toEqual([])
    // the catalogue's tables, chairs, sofas, beds and shelves of wood and steel: were this to go to a handful, the comparison above would be of nothing
    expect(told.length).toBeGreaterThanOrEqual(30)
  }, 900_000)
})

/** Every drawn point of what hangs under `root`, in the root's own frame, by mesh. */
const drawn = (root: THREE.Object3D): Map<THREE.Mesh, Float32Array> => {
  const out = new Map<THREE.Mesh, Float32Array>()
  const v = new THREE.Vector3()
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    const position = mesh.isMesh && mesh.visible ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    const heights = new Float32Array(position.count)
    for (let i = 0; i < position.count; i++) heights[i] = v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse).y
    out.set(mesh, heights)
  })
  return out
}

/** The sag (m) below which nothing is looked for: a tenth of a millimetre is no drawing. */
const SHOWS = 2e-4

/** The pieces the frame says stay on the feet they have left and the engine takes over all the same, to lie at 45°: they fall as they were built, with no sag of a frame that stands no more. */
const GOES_OVER: ReadonlySet<string> = new Set(['pergola'])
/** The lean (degrees) past which a piece went over: on the feet left the others lean 7° at most (`sofa_xl`). */
const OVER = 30

/**
 * The corner of the room's table is drawn gone down when it stands on three legs (`table-loses-a-leg.test.ts`). The drawing is the renderer's, for every piece whose
 * frame can be told: so every piece of the catalogue that the frame says stays on the feet it has left, with a foot gone, is drawn gone down by what the frame says. A
 * piece whose frame cannot be told (a part that holds of a material with no `elastic` data: MDF, plywood, plastic) is not drawn sagging, and is not looked at here.
 */
describe('every piece of the catalogue that stands on the feet it has left is drawn as its frame gave', () => {
  it('a foot broken: what the frame says hangs lowest is drawn that far down (within a half), in the piece own frame', () => {
    const wrong: string[] = []
    const seen: string[] = []
    for (const type of types) {
      const made = madeOf(type)
      if (!made || made.fixed) continue
      const foot = feetOf(made)[0]
      if (!foot) continue
      const scene = new THREE.Scene()
      const world = createDestruction()
      const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
      const id = world.add(made.spec, { id: type })
      const give = world.assemblyFlex(id, { lost: [foot] })
      // what the frame says: it stays (nothing turns it, or not past the edge of its feet), and some part of it hangs low enough to show
      let most = 0
      // at the ends of each part, where its mesh has its points: a board is drawn straight between them, so what a shelf sags by in its middle does not show
      if (give && (!give.spin || give.spin.energy < give.spin.barrier)) {
        for (const part of made.spec.parts) {
          const drop = give.settlement(part.id)?.drop
          if (drop) most = Math.max(most, drop[0]!, drop[drop.length - 1]!)
        }
      }
      if (most < SHOWS) continue
      const root = made.build(THREE)
      scene.add(root)
      root.updateMatrixWorld(true)
      renderer.bind(id, root)
      renderer.makePiece(id)
      const run = (seconds: number): void => {
        for (let t = 0; t < seconds; t += STEP) {
          world.update(STEP)
          renderer.update(STEP)
        }
      }
      run(1)
      const before = drawn(root)
      const part = made.spec.parts.find((one) => one.id === foot)!
      const at: [number, number, number] = [part.position?.[0] ?? 0, part.position?.[1] ?? 0, part.position?.[2] ?? 0]
      for (let n = 0; n < 60 && world.part(id, foot)?.status !== 'broken'; n++) world.hitPart(id, foot, { type: 'blunt', point: at, direction: [0, 0, -1], energy: 1000, radius: 0.05, caliber: 9, source: 'test' })
      if (world.part(id, foot)?.status !== 'broken') continue
      run(3)
      // how far down the lowest-hanging point went, among the meshes still drawn with the points they had
      let down = 0
      for (const [mesh, now] of drawn(root)) {
        const was = before.get(mesh)
        if (!was || was.length !== now.length) continue
        for (let i = 0; i < now.length; i++) down = Math.max(down, was[i]! - now[i]!)
      }
      seen.push(type)
      const lean = THREE.MathUtils.radToDeg(new THREE.Vector3(0, 1, 0).angleTo(new THREE.Vector3(0, 1, 0).transformDirection(root.matrixWorld)))
      if (GOES_OVER.has(type)) {
        if (lean < OVER || down > 1e-3) wrong.push(`${type}: goes over and is drawn straight, leans ${lean.toFixed(1)} degrees, drawn ${(down * 1000).toFixed(1)} mm down`)
        renderer.dispose?.()
        continue
      }
      if (down < most / 2 || down > most * 1.5 + 1e-3) wrong.push(`${type}: its frame says ${(most * 1000).toFixed(1)} mm down without ${foot}, drawn ${(down * 1000).toFixed(1)} mm`)
      renderer.dispose?.()
    }
    console.info(`[catalogue-frame-gives] drawn sagging: ${seen.join(', ')}`)
    expect(wrong, wrong.join('\n')).toEqual([])
    expect(seen.length).toBeGreaterThanOrEqual(19)
  }, 900_000)
})
