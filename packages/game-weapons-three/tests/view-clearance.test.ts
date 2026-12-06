import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createArsenal } from '@adatechnology/game-weapons'
import { holdOfModel } from '../src/fx/hand-hold'
import { sightLineOf } from '../src/models/sight-line'
import { VIEW_HOLD, heldOnBody, placeInView, viewKindOf } from '../src/fx/view-hold'
import { createEyeFrame, placeOnBody } from '../src/fx/body-hold'
import { buildWeaponModelById, hasWeaponModel } from '../src/models'

/** The share of the screen the gun may cover (its parts' boxes, projected through the lens of its kind), at the hip and aimed down the sights. */
const MAX_COVERAGE = { rest: 0.3, aimed: 0.35 }
/** The middle of the screen (the crosshair and what the player aims at): this half of the width and height. */
const CENTRE = 0.5
/** The most of the middle the gun may cover. */
const MAX_CENTRE_COVERAGE = 0.35
const NEAR_PLANE = 0.05
const ASPECT = 16 / 9
const GRID = { columns: 64, rows: 36 }

type View = { readonly coverage: number; readonly centre: number }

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
  const tall = Math.tan((camera.fov * Math.PI) / 360)
  const covered = new Set<number>()
  model.root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    const partBox = new THREE.Box3().setFromObject(mesh)
    // what is behind the eye is not drawn: the part's box from the near plane on
    if (partBox.isEmpty() || partBox.min.z > -NEAR_PLANE) return
    const nearZ = Math.min(partBox.max.z, -NEAR_PLANE)
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (const x of [partBox.min.x, partBox.max.x]) for (const y of [partBox.min.y, partBox.max.y]) for (const z of [partBox.min.z, nearZ]) {
      const depth = Math.max(NEAR_PLANE, -z)
      const ndcX = x / (depth * tall * ASPECT)
      const ndcY = y / (depth * tall)
      minX = Math.min(minX, ndcX); maxX = Math.max(maxX, ndcX); minY = Math.min(minY, ndcY); maxY = Math.max(maxY, ndcY)
    }
    const column = (v: number): number => Math.floor(((Math.max(-1, Math.min(1, v)) + 1) / 2) * (GRID.columns - 1e-6))
    const row = (v: number): number => Math.floor(((Math.max(-1, Math.min(1, v)) + 1) / 2) * (GRID.rows - 1e-6))
    if (maxX < -1 || minX > 1 || maxY < -1 || minY > 1) return
    for (let c = column(minX); c <= column(maxX); c++) for (let r = row(minY); r <= row(maxY); r++) covered.add(r * GRID.columns + c)
  })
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
