import { createGoodsItems, goodsText } from '@adatechnology/game-items-goods'
import { coincidentFacesOf, discardObject3D } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildItem, createItemsTestModule, CUP_FLOOR_SHARE, ITEM_PREFIX, itemVessel, setItemDirt, setItemFoam, WASH_NAME } from '../src'

const catalog = createGoodsItems()
const built = (id: string): THREE.Object3D => buildItem(THREE, catalog.get(id), { destructible: true }).root
const layer = (root: THREE.Object3D, name: string): THREE.InstancedMesh | undefined => root.getObjectByName(name) as THREE.InstancedMesh | undefined
/** The centres of the instances in the world (a model's root is scaled to metres, so its local units are not metres). */
const instanceCentres = (mesh: THREE.InstancedMesh): THREE.Vector3[] => {
  const m = new THREE.Matrix4()
  mesh.updateWorldMatrix(true, false)
  return Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, m)
    return new THREE.Vector3().setFromMatrixPosition(m).applyMatrix4(mesh.matrixWorld)
  })
}

describe('a vessel', () => {
  it('is an empty, open cylinder of the capacity, its origin on the inside floor of the cup it is drawn as', () => {
    const vessel = itemVessel({ size: [0.08, 0.09, 0.08], capacityLiters: 0.3, shape: 'cup' })
    expect(vessel?.container).toMatchObject({ capacity: 0.3, liters: 0, closed: false, shape: { kind: 'cylinder' } })
    const shape = vessel?.container.shape
    expect(shape?.kind === 'cylinder' ? [shape.radius, shape.height] : []).toEqual([expect.closeTo(0.036, 6), expect.closeTo(0.081, 6)])
    expect(vessel?.container.opening).toBeCloseTo(0.036, 6)
    expect(vessel?.offset[1]).toBeCloseTo(0.09 * CUP_FLOOR_SHARE, 6)
  })

  it('needs a capacity and a shape with an inside', () => {
    expect(itemVessel({ size: [0.08, 0.09, 0.08], shape: 'cup' })).toBeUndefined()
    expect(itemVessel({ size: [0.08, 0.09, 0.08], capacityLiters: 0.3 })).toBeUndefined()
    expect(itemVessel({ size: [0.25, 0.03, 0.25], capacityLiters: 1, shape: 'box' })).toBeUndefined()
  })

  it('makes the cup and the wine glass of the items area drinkable containers the tap fills, and the plates washable', () => {
    const items = createItemsTestModule({ catalog, translate: goodsText }).items('pt-BR')
    const byId = (id: string) => items.find((item) => item.id === `${ITEM_PREFIX}${id}`)
    for (const id of ['cup', 'wine_glass']) {
      const fluid = byId(id)?.fluid
      expect(fluid?.container.liters).toBe(0)
      expect(fluid?.container.closed).toBe(false)
      expect(fluid?.uses).toEqual(['drink', 'sip', 'pour', 'pour_out'])
    }
    expect(byId('cup')?.fluid?.container.capacity).toBe(0.3)
    expect(byId('wine_glass')?.fluid?.container.capacity).toBe(0.35)
    for (const id of ['plate', 'bowl', 'cup', 'wine_glass', 'pot', 'pan', 'cutlery', 'knife']) expect(byId(id)?.wash, id).toBeDefined()
    expect(byId('plate')?.fluid).toBeUndefined()
    expect(byId('canned_beans')?.wash).toBeUndefined()
  })
})

describe('dirt and foam on an item', () => {
  it('is hidden at 0 and shown at more, on the inside floor of a cup and of a plate', () => {
    for (const id of ['cup', 'plate']) {
      const root = built(id)
      const top = new THREE.Box3().setFromObject(root).max.y
      setItemDirt(THREE, root, 0)
      expect(layer(root, 'item_dirt')?.visible, id).toBe(false)
      setItemDirt(THREE, root, 0.8)
      setItemFoam(THREE, root, 0.5)
      const dirt = layer(root, 'item_dirt')
      const foam = layer(root, 'item_foam')
      expect(dirt?.visible).toBe(true)
      expect(foam?.visible).toBe(true)
      expect(dirt?.count).toBeGreaterThanOrEqual(3)
      const centres = instanceCentres(dirt as THREE.InstancedMesh)
      // a plate is a shallow dish: the dirt lies on its floor, under the rim
      for (const c of centres) expect(c.y).toBeLessThan(top * 0.2)
      setItemFoam(THREE, root, 0)
      expect(foam?.visible).toBe(false)
    }
  })

  it('is made once and only resized after: the same objects, the same value twice changes nothing', () => {
    const root = built('bowl')
    setItemDirt(THREE, root, 1)
    const group = root.getObjectByName(WASH_NAME)
    const dirt = layer(root, 'item_dirt') as THREE.InstancedMesh
    const full = new THREE.Matrix4()
    dirt.getMatrixAt(0, full)
    const version = dirt.instanceMatrix.version
    setItemDirt(THREE, root, 1)
    expect(dirt.instanceMatrix.version).toBe(version)
    setItemDirt(THREE, root, 0.2)
    setItemFoam(THREE, root, 1)
    expect(root.getObjectByName(WASH_NAME)).toBe(group)
    expect(root.children.filter((c) => c.name === WASH_NAME)).toHaveLength(1)
    const small = new THREE.Matrix4()
    dirt.getMatrixAt(0, small)
    expect(new THREE.Vector3().setFromMatrixScale(small).x).toBeLessThan(new THREE.Vector3().setFromMatrixScale(full).x)
  })

  it('puts nothing on a face of the item (no z-fighting, CLAUDE.md §13), stays out of the destruction and goes with the item', () => {
    for (const id of ['cup', 'plate', 'wine_glass', 'pot', 'cutlery']) {
      const root = built(id)
      const before = coincidentFacesOf(root, { maxHits: Number.POSITIVE_INFINITY }).length
      setItemDirt(THREE, root, 1)
      setItemFoam(THREE, root, 1)
      expect(coincidentFacesOf(root, { maxHits: Number.POSITIVE_INFINITY }).length, id).toBe(before)
      const group = root.getObjectByName(WASH_NAME)
      expect(group?.userData.destructionIgnore).toBe(true)
      group?.traverse((o) => (o as THREE.Mesh).isMesh && expect(o.userData.destructionDebris).toBe(true))
      let instancesFreed = 0
      group?.traverse((o) => (o as THREE.InstancedMesh).isInstancedMesh && o.addEventListener('dispose', () => void instancesFreed++))
      const report = discardObject3D(root)
      // the dirt and the foam leave with the item: their geometry and their per-instance buffers are freed
      expect(report.geometries, id).toBeGreaterThan(0)
      expect(instancesFreed, id).toBe(2)
    }
  })
})
