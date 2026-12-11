import type * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem, reflects } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * A glossy finish shows what it reflects: the piano-black B pillar of the sedans (roughness 0.18, metalness 0.5) had no environment to reflect, since only
 * metalness >= 0.6 got the studio map, and drew as its diffuse, a black void between the door windows. No vehicle is named here: the whole fleet.
 */
describe('the glossy finishes of the fleet', () => {
  it('every opaque glossy or metallic material reflects the studio environment', () => {
    const kit = makeFleetKit()
    const dark: string[] = []
    for (const key of fleetVehicleIds) {
      const item = buildVehicleItem(kit, key)
      const seen = new Set<THREE.Material>()
      ;(item.root as THREE.Object3D).traverse((node) => {
        const mesh = node as THREE.Mesh
        if (!mesh.isMesh) return
        for (const material of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[]) {
          if (seen.has(material) || material.type !== 'MeshStandardMaterial' || material.transparent || material.map) continue
          seen.add(material)
          if (reflects(material) && !material.envMap) dark.push(`${key} ${mesh.name || mesh.parent?.name || '?'} #${material.color.getHexString()} r${material.roughness} m${material.metalness}`)
        }
      })
    }
    expect(dark).toEqual([])
  })
})
