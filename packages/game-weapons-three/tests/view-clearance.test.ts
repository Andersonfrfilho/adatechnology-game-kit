import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createArsenal } from '@adatechnology/game-weapons'
import { holdOfModel } from '../src/fx/hand-hold'
import { sightLineOf } from '../src/models/sight-line'
import { VIEW_HOLD, heldOnBody, placeInView, viewKindOf } from '../src/fx/view-hold'
import { createEyeFrame, placeOnBody } from '../src/fx/body-hold'
import { buildWeaponModelById, hasWeaponModel } from '../src/models'

/**
 * The share of the screen the gun may cover, at the hip and aimed down the sights: its triangles cut at the near plane, as the lens draws them. Not the boxes of its meshes: a gun
 * joined by material has one mesh from the butt to the muzzle, and its box holds the handle far ahead as if it were at the eye.
 */
const MAX_COVERAGE = { rest: 0.3, aimed: 0.35 }
/** The middle of the screen (the crosshair and what the player aims at): this half of the width and height. */
const CENTRE = 0.5
/** The most of the middle the gun may cover. */
const MAX_CENTRE_COVERAGE = 0.35
const NEAR_PLANE = 0.05
const ASPECT = 16 / 9
const GRID = { columns: 64, rows: 36 }

type View = { readonly coverage: number; readonly centre: number }

/** The cells of the screen whose middle a triangle of `root` covers, seen from the origin down -z. */
function screenCells(root: THREE.Object3D, fov: number): Set<number> {
  const covered = new Set<number>()
  const tall = Math.tan((fov * Math.PI) / 360)
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  /** The column and the row, in cells, of a point ahead of the near plane. */
  const project = ({ x, y, z }: THREE.Vector3): readonly [number, number] => [((x / (-z * tall * ASPECT) + 1) / 2) * GRID.columns, ((y / (-z * tall) + 1) / 2) * GRID.rows]
  const fill = (polygon: readonly (readonly [number, number])[]): void => {
    const columns = polygon.map(([column]) => column), rows = polygon.map(([, row]) => row)
    const lastColumn = Math.min(GRID.columns - 1, Math.floor(Math.max(...columns) - 0.5)), lastRow = Math.min(GRID.rows - 1, Math.floor(Math.max(...rows) - 0.5))
    for (let row = Math.max(0, Math.ceil(Math.min(...rows) - 0.5)); row <= lastRow; row++) {
      for (let column = Math.max(0, Math.ceil(Math.min(...columns) - 0.5)); column <= lastColumn; column++) {
        let left = false, right = false
        polygon.forEach(([ax, ay], at) => {
          const [bx, by] = polygon[(at + 1) % polygon.length]!
          const turn = (bx - ax) * (row + 0.5 - ay) - (by - ay) * (column + 0.5 - ax)
          if (turn > 0) left = true
          if (turn < 0) right = true
        })
        if (!(left && right)) covered.add(row * GRID.columns + column)
      }
    }
  }
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    const { index } = mesh.geometry, position = mesh.geometry.getAttribute('position')
    const count = index?.count ?? position.count
    for (let at = 0; at + 2 < count; at += 3) {
      corners.forEach((corner, k) => corner.fromBufferAttribute(position, index ? index.getX(at + k) : at + k).applyMatrix4(mesh.matrixWorld))
      const ahead: THREE.Vector3[] = []
      corners.forEach((corner, k) => {
        const next = corners[(k + 1) % 3]!, inside = corner.z <= -NEAR_PLANE
        if (inside) ahead.push(corner)
        if (inside !== next.z <= -NEAR_PLANE) ahead.push(corner.clone().lerp(next, (-NEAR_PLANE - corner.z) / (next.z - corner.z)))
      })
      if (ahead.length > 2) fill(ahead.map(project))
    }
  })
  return covered
}

/** The gun placed in the view of an eye at the origin looking down -z (as the viewmodel places it), measured through the world's lens. */
function measure(weapon: string, aim: number): View | undefined {
  const model = buildWeaponModelById(THREE, weapon, { worn: 'separate' })
  if (!model) return undefined
  const box = new THREE.Box3().setFromObject(model.root)
  const camera = new THREE.PerspectiveCamera(72, ASPECT, NEAR_PLANE, 100)
  camera.updateMatrixWorld(true)
  const hand = new THREE.Group()
  const holder = new THREE.Group()
  holder.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)
  hand.add(holder)
  holder.add(model.root)
  const hold = holdOfModel(THREE, model, 1)
  // as the viewmodel takes it: a bow held out by its riser has a hold of its own
  const kind = hold.place ? 'bow' : viewKindOf(model.parts, false)
  // unaimed, where the body holds it (the shoulder under the eye with no body); aimed, the sights at the eye
  if (aim > 0) placeInView({ THREE, hand, holder, camera, right: hold.place ?? hold.right, box, kind, aim, offset: new THREE.Vector3(), sightLine: sightLineOf(THREE, model, VIEW_HOLD[kind].eye) })
  else placeOnBody(heldOnBody({ THREE, hand, holder, frame: createEyeFrame(THREE, camera)(), rear: box.min.x, lengthMetres: box.max.x - box.min.x, parts: model.parts, hold, oneHand: false, mirror: false }))
  hand.updateMatrixWorld(true)
  const covered = screenCells(model.root, camera.fov)
  const middle = [...covered].filter((cell) => {
    const x = ((cell % GRID.columns) + 0.5) / GRID.columns * 2 - 1
    const y = (Math.floor(cell / GRID.columns) + 0.5) / GRID.rows * 2 - 1
    return Math.abs(x) < CENTRE && Math.abs(y) < CENTRE
  })
  return { coverage: covered.size / (GRID.columns * GRID.rows), centre: middle.length / (GRID.columns * GRID.rows * CENTRE * CENTRE) }
}

const arsenal = createArsenal({ seed: 1, rules: { faults: false } })
const modeled = [...arsenal.weapons.keys()].filter((id) => hasWeaponModel(id))

describe('the gun in the first-person view never fills it', () => {
  it('measures what the lens draws: a plate across the view fills it, half of one half, and one behind the eye nothing', () => {
    const plate = (width: number, x: number, z: number): number => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 4, 0.01))
      mesh.position.set(x, 0, z)
      mesh.updateMatrixWorld(true)
      return screenCells(mesh, 72).size / (GRID.columns * GRID.rows)
    }
    expect(plate(4, 0, -0.5)).toBe(1)
    expect(plate(4, 2, -0.5)).toBeCloseTo(0.5, 1)
    expect(plate(4, 0, 0.5)).toBe(0)
  })

  it('the catalogue has models to check', () => {
    expect(modeled.length).toBeGreaterThan(100)
  })

  it.each(modeled)('%s: it leaves the middle of the screen free at the hip', (id) => {
    expect(measure(id, 0)?.centre ?? 0).toBeLessThanOrEqual(MAX_CENTRE_COVERAGE)
  })

  it.each(modeled)('%s: it covers a bounded share of the screen at the hip', (id) => {
    expect(measure(id, 0)?.coverage ?? 0).toBeLessThanOrEqual(MAX_COVERAGE.rest)
  })

  it.each(modeled)('%s: it covers a bounded share of the screen aimed', (id) => {
    expect(measure(id, 1)?.coverage ?? 0).toBeLessThanOrEqual(MAX_COVERAGE.aimed)
  })
})
