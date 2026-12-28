import { createArsenal } from '@adatechnology/game-weapons'
import { coincidentFacesOf, describeCoincidentFaces } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById, fitAttachmentModels } from '../src'
import { modelKit } from '../src/models/kit'
import { strayParts, surfaceOf, touches } from './support/connected-parts'

const arsenal = createArsenal({ rules: { faults: false } })
const catalogue = arsenal.attachments
const STOCKS = ['stock_870_sporter_walnut', 'stock_870_sporter_hardwood', 'stock_870_sporter_synthetic', 'stock_870_pistol_synthetic']

const gun = () => buildWeaponModelById(THREE, 'remington_870')!
const fit = (model: ReturnType<typeof gun>, id: string) => fitAttachmentModels(model, [{ id, mount: 'stock' }], modelKit(THREE), { catalogue })
const materialsOf = (node: THREE.Object3D): THREE.Material[] => node.children.map((mesh) => (mesh as THREE.Mesh).material as THREE.Material)

/** The visible meshes of the model. */
const shown = (root: THREE.Object3D): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = []
  root.updateMatrixWorld(true)
  root.traverseVisible((node) => void ((node as THREE.Mesh).isMesh && meshes.push(node as THREE.Mesh)))
  return meshes
}

describe("the Remington 870's stocks", () => {
  it('takes each factory version on its stock mount, all with where they were read', () => {
    for (const id of STOCKS) {
      expect(arsenal.canFit('remington_870', id, { fitted: [], mount: 'stock' }).ok, id).toBe(true)
      expect(catalogue.get(id)!.source, id).toMatch(/^https:/)
      expect(arsenal.canFit('mossberg_500', id, { fitted: [] }).ok, id).toBe(false)
    }
    expect(arsenal.weapons.get('remington_870')!.fitted!.filter((part) => part.mount === 'stock')).toHaveLength(1)
  })

  it.each(STOCKS)('%s: one joined gun, no coincident faces, the trigger held', (id) => {
    const model = gun()
    fit(model, id)
    // the forend rides the tube and the cross-bolt safety goes through the guard: they cross with no corner near a face, which this measure does not see
    const through = new Set<THREE.Object3D>()
    for (const part of [model.parts.pump!, model.parts.safetyButton!.part]) part.traverse((node) => through.add(node))
    expect(strayParts(model.root, 0.0015, (mesh) => through.has(mesh))).toEqual([])
    const hits = coincidentFacesOf(model.root as never, { maxHits: Number.POSITIVE_INFINITY })
    expect(hits, describeCoincidentFaces(hits, 4)).toEqual([])
    const trigger = model.parts.trigger as THREE.Mesh
    const own = surfaceOf(trigger)
    expect(shown(model.root).some((mesh) => mesh !== trigger && touches(own, surfaceOf(mesh), 0.0005))).toBe(true)
  })

  it.each(STOCKS)('%s: every piece of the stock is closed with its faces outward', (id) => {
    const model = gun()
    const rig = fit(model, id)
    const drawn = rig.piece(id)!.model.object
    // the lofts write the blocks they are drawn as: the rounded rear of the receiver, the stock, its pad, and the pistol grip
    const meshes = shown(model.root).filter((mesh) => mesh.userData.solids !== undefined && mesh.geometry.getAttribute('normal') !== undefined && mesh.geometry.getAttribute('uv') === undefined)
    expect(meshes.length, `${drawn.name}`).toBe(catalogue.get(id)!.stock!.grip === 'sporter' ? 3 : 4)
    for (const mesh of meshes) {
      // the volume the faces enclose, by their winding: negative is inside out
      const volume = surfaceOf(mesh).triangles.reduce((sum, { a, b, c }) => sum + a.dot(b.clone().cross(c)) / 6, 0)
      expect(volume).toBeGreaterThan(0)
    }
  })

  it.each(STOCKS)('%s: the hand finds its pivot and measures on the stock that is drawn', (id) => {
    const model = gun()
    fit(model, id)
    const style = catalogue.get(id)!.stock!
    const hold = model.parts.frames!.stockHold!
    expect(hold.grip).toBe(style.grip)
    expect([model.parts.grip!.position.x, model.parts.grip!.position.y, model.parts.grip!.rotation.z]).toEqual([hold.pivot[0], hold.pivot[1], hold.tilt])
    // the palm and the thumb's place are on the surface of a drawn piece
    model.root.updateMatrixWorld(true)
    for (const [x, y] of [hold.palm, hold.thumbTop, hold.comb]) {
      const point = model.inner.localToWorld(new THREE.Vector3(x, y, 0))
      const near = Math.min(...shown(model.root).flatMap((mesh) => surfaceOf(mesh).triangles.map((face) => face.closestPointToPoint(point, new THREE.Vector3()).distanceTo(point))))
      const inside = shown(model.root).some((mesh) => new THREE.Box3().setFromObject(mesh).containsPoint(point))
      expect(near < 0.02 && (inside || near < 0.006), `${x},${y}: ${near}`).toBe(true)
    }
  })

  it('another stock changes the grip, the finish and the swivel; taken off, the factory gun is back', () => {
    const model = gun()
    const before = { grip: model.parts.grip, forend: materialsOf(model.parts.pump!), sling: model.parts.places!.sling, shown: shown(model.root).length, hold: model.parts.frames!.stockHold }
    const rig = fit(model, 'stock_870_pistol_synthetic')
    expect(model.parts.grip).not.toBe(before.grip)
    expect(before.grip!.visible).toBe(false)
    expect(materialsOf(model.parts.pump!)[0]).not.toBe(before.forend[0])
    // the toe of the pistol-gripped stock is higher where the swivel is
    expect(model.parts.places!.sling!.secondary![1]).toBeGreaterThan(before.sling!.secondary![1] + 0.004)
    rig.sync([])
    expect(model.parts.grip).toBe(before.grip)
    expect(materialsOf(model.parts.pump!)).toEqual(before.forend)
    expect(model.parts.places!.sling).toEqual(before.sling)
    expect(model.parts.frames!.stockHold).toBe(before.hold)
    expect(shown(model.root).length).toBe(before.shown)
  })

  it('the sling hangs from the swivel of the stock that is on', () => {
    const sling = { id: 'sling', mount: 'sling' } as const
    const lowest = (id?: string) => {
      const model = gun()
      const rig = fitAttachmentModels(model, [sling], modelKit(THREE), { catalogue })
      if (id) rig.sync([sling, { id, mount: 'stock' }])
      return new THREE.Box3().setFromObject(rig.piece('sling')!.model.object).min.y
    }
    expect(lowest('stock_870_sporter_hardwood')).toBeCloseTo(lowest(), 6)
    expect(lowest('stock_870_pistol_synthetic')).toBeGreaterThan(lowest() + 0.003)
  })
})
