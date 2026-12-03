import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible } from '../src'
import { makeKit } from './helpers/kit'
import { DEMO_CAR } from './helpers/sample-fleet'

describe('vehicle visual and destruction flaws', () => {
  it('keeps the windshield border symmetric on the windshield even before root.updateMatrixWorld runs', () => {
    const kit = makeKit()
    kit.register({ key: 'proto_trimmed', group: 'P', name: 'Trimmed', fuel: 'flex', hood: true }, (c) => {
      kit.car(c, JSON.parse(JSON.stringify(DEMO_CAR)))
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 1.25), kit.materials.dark)
      bar.position.set(0.85, 1.05, 0)
      c.vehicle.add(bar)
    })
    const item = buildVehicleItem(kit, 'proto_trimmed')
    const wrapper = new THREE.Group()
    wrapper.rotation.y = -Math.PI / 2
    wrapper.add(item.root)
    // Intentionally leave wrapper.matrixWorld stale before createVehicleDestructible
    const d = createVehicleDestructible(kit, item.vehicle, { id: 'proto_border', frame: item.root })
    const veh = d.vehicle.vehicle as THREE.Object3D
    wrapper.updateMatrixWorld(true)
    const inv = new THREE.Matrix4().copy(veh.matrixWorld).invert()
    const borders: THREE.Box3[] = []
    for (const pane of d.vehicle.glass as THREE.Mesh[]) {
      const border = pane.userData.borderMesh as THREE.Mesh | undefined
      if (!border) continue
      borders.push(new THREE.Box3().setFromObject(border).applyMatrix4(inv))
    }
    expect(borders.length).toBeGreaterThan(0)
    for (const box of borders) {
      expect(Math.abs(box.min.z + box.max.z)).toBeLessThan(0.03)
      expect(box.max.y).toBeLessThanOrEqual((d.vehicle.meta.top ?? 1.5) + 0.03)
    }
  })

  it('detaches blown-off doors before impact scratches, settles bare rims onto the ground, and lands panels flat', () => {
    const kit = makeKit()
    const item = buildVehicleItem(kit, 'proto')
    const d = createVehicleDestructible(kit, item.vehicle, { id: 'proto_blast', frame: item.root, hitch: true })
    const veh = d.vehicle.vehicle as THREE.Object3D

    // Tow hitch sits low beneath the rear skirt rather than through the middle of the painted bumper
    const hitch = d.model.parts.find((p) => p.id === 'tow_hitch')!
    expect(hitch.box.center[1]).toBeLessThanOrEqual((d.vehicle.meta.clearance ?? 0.28) + 0.04)
    expect(hitch.box.size[0]).toBeLessThanOrEqual(0.25)

    // Explosive hit at front-right door and tyre
    const hitPoint = veh.localToWorld(new THREE.Vector3(0.45, 0.55, 0.88))
    d.hit({ type: 'explosive', point: [hitPoint.x, hitPoint.y, hitPoint.z], energy: 220000, tnt: 0.7, radius: 4.5 })
    for (let i = 0; i < 180; i++) d.update!(1 / 60)
    item.root.updateMatrixWorld(true)

    expect(d.detachedParts()).toContain('door_front_right')

    // No floating impact decal remains inside the open front-right doorway
    const doorZone = kit.zonesOf(d.vehicle).find((z) => z.id === 'door_front_right')!
    const inv = new THREE.Matrix4().copy(veh.matrixWorld).invert()
    const doorwayDecals: THREE.Mesh[] = []
    for (const child of veh.children as THREE.Mesh[]) {
      if (!child.isMesh || !child.visible || !child.userData.decal) continue
      const bb = new THREE.Box3().setFromObject(child).applyMatrix4(inv)
      const c = bb.getCenter(new THREE.Vector3())
      if (c.x > doorZone.box.x0 + 0.08 && c.x < doorZone.box.x1 - 0.08 && c.y > doorZone.box.y0 + 0.12 && c.y < doorZone.box.y1 - 0.05 && c.z > 0.3) {
        doorwayDecals.push(child)
      }
    }
    expect(doorwayDecals).toEqual([])

    // Every landed flying piece rests flat on the ground (never standing upright on edge or buried underground)
    const flying = d.vehicle.flying ?? []
    expect(flying.length).toBeGreaterThan(0)
    for (const piece of flying) {
      expect(piece.landed).toBe(true)
      const worldBox = new THREE.Box3().setFromObject(piece.o)
      expect(worldBox.min.y).toBeGreaterThanOrEqual(-0.005)
      expect(worldBox.min.y).toBeLessThanOrEqual(0.03)
      expect(worldBox.max.y - worldBox.min.y).toBeLessThan(0.45)
    }

    // If a tyre came off while its rim stayed on the hub, the bare rim rests near y = 0 rather than floating ~10 cm up
    const tyreState = d.state().parts.find((p) => p.id === 'tyre_front_right')
    const rimState = d.state().parts.find((p) => p.id === 'wheel_front_right')
    if ((tyreState?.status === 'broken' || d.detachedParts().includes('tyre_front_right')) && rimState && rimState.group === 0) {
      const wheelZone = kit.zonesOf(d.vehicle).find((z) => z.id === 'wheel_front_right')!
      for (const w of wheelZone.wheels as THREE.Object3D[]) {
        if (!w.parent) continue
        const rimBox = new THREE.Box3()
        w.traverse((node) => {
          const m = node as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
          if (!m.isMesh || !m.visible || m.userData.decal || m.material === kit.materials.rubber) return
          rimBox.union(new THREE.Box3().setFromObject(m))
        })
        if (!rimBox.isEmpty()) expect(rimBox.min.y).toBeLessThan(0.025)
      }
    }
  })

  it('tones down cabin screen glare and turns off cabin displays when battery power is lost', () => {
    const kit = makeKit()
    const item = buildVehicleItem(kit, 'proto')
    const d = createVehicleDestructible(kit, item.vehicle, { id: 'proto_power', frame: item.root })
    const screens: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = []
    item.vehicle.vehicle.traverse((node: THREE.Object3D) => {
      const mesh = node as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
      if (mesh.isMesh && mesh.material?.color?.getHexString() === '0b0f16') screens.push(mesh)
    })
    expect(screens.length).toBeGreaterThan(0)
    for (const s of screens) expect(s.material.emissiveIntensity).toBeLessThanOrEqual(0.15)

    const bat = d.partWorldCenter('battery')
    for (let i = 0; i < 6; i++) d.hit({ type: 'ballistic', part: 'battery', point: bat, direction: [0, -1, 0], energy: 2000, caliber: 7.62 })
    d.update!(1 / 60)
    expect(d.status().lightsOn).toBe(false)
    for (const s of screens) expect(s.material.emissive.getHex()).toBe(0)
  })
})
