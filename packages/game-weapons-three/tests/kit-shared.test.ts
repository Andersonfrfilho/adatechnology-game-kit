import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import { buildWeaponModelById, MODEL_ENTRIES } from '../src'
import { modelKit } from '../src/models/kit'

// the kit's materials and its box and cylinder geometries are shared by every model: putting one weapon away (CLAUDE.md, "Memória") frees only what that model owns,
// or the next weapon uploads the kit again (perf-budget: GPU buffers per explosion)
describe('a weapon model put away keeps the shared kit', () => {
  it('frees its own geometry and leaves the kit materials, boxes and cylinders, over the whole catalogue', () => {
    const ids = Object.keys(MODEL_ENTRIES)
    const kit = modelKit(THREE)
    const materials: THREE.Material[] = Object.values(kit.M)
    const sharedDisposed: string[] = []
    const watched = new Set<THREE.Material | THREE.BufferGeometry>()
    const watch = (resource: THREE.Material | THREE.BufferGeometry, name: string): void => {
      watched.add(resource)
      const listen = resource as THREE.EventDispatcher<{ dispose: object }>
      listen.addEventListener('dispose', () => sharedDisposed.push(name))
    }
    let ownDisposed = 0
    // two of the same model draw the same geometry only where it is the kit's: that is what must outlive either of them
    for (const id of ids) {
      const model = buildWeaponModelById(THREE, id)!
      const twin = new Set<THREE.BufferGeometry>()
      buildWeaponModelById(THREE, id)!.root.traverse((object) => void ((object as THREE.Mesh).isMesh && twin.add((object as THREE.Mesh).geometry)))
      model.root.traverse((object) => {
        const mesh = object as THREE.Mesh
        if (!mesh.isMesh) return
        for (const material of [mesh.material].flat()) if (materials.includes(material) && !watched.has(material)) watch(material, `${id}: material`)
        if (!twin.has(mesh.geometry)) mesh.geometry.addEventListener('dispose', () => ownDisposed++)
        else if (!watched.has(mesh.geometry)) watch(mesh.geometry, `${id}: ${mesh.geometry.type}`)
      })
      discardObject3D(model.root)
    }
    expect([...watched].some((one) => (one as THREE.Material).isMaterial)).toBe(true)
    expect([...watched].map((one) => one.type)).toEqual(expect.arrayContaining(['BoxGeometry', 'CylinderGeometry']))
    expect(sharedDisposed).toEqual([])
    expect(ownDisposed).toBeGreaterThan(0)
  })
})
