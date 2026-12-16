import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible, trunkCarpetMaterial } from '@adatechnology/game-vehicles'
import { makeFleetKit } from './helpers/kit'

/** What makes three link a program for a standard material: the same on the warm-up's carpet and the one the tub draws. */
const programFields = (m: THREE.MeshStandardMaterial) => ({
  type: m.type,
  side: m.side,
  vertexColors: m.vertexColors,
  flatShading: m.flatShading,
  transparent: m.transparent,
  map: m.map === null,
  normalMap: m.normalMap === null,
  roughnessMap: m.roughnessMap === null,
  envMap: m.envMap === null,
  fog: m.fog,
})

describe('the trunk carpet the host warms up', () => {
  it('is the material of the carpet a lid that opens lays in the tub: one program for both', () => {
    const kit = makeFleetKit('en')
    const item = buildVehicleItem(kit, 'midsize_sedan')
    const d = createVehicleDestructible(kit, item.vehicle, { id: 'sedan_carpet', frame: item.root })
    item.root.getObjectByName('lid')!.rotation.x = 0.8
    d.update!(1 / 60)
    const tubs: THREE.Mesh[] = []
    item.root.traverse((o) => {
      if (o.userData.trunkBay && (o as THREE.Mesh).isMesh) tubs.push(o as THREE.Mesh)
    })
    expect(tubs.length).toBeGreaterThan(0)
    const drawn = (tubs[0]!.material as THREE.Material[]).find((m) => (m as THREE.MeshStandardMaterial).side === THREE.BackSide) as THREE.MeshStandardMaterial
    const warmed = trunkCarpetMaterial(THREE as unknown as Parameters<typeof trunkCarpetMaterial>[0]) as THREE.MeshStandardMaterial
    expect(programFields(warmed)).toEqual(programFields(drawn))
    expect([warmed.color.getHex(), warmed.roughness, warmed.metalness]).toEqual([drawn.color.getHex(), drawn.roughness, drawn.metalness])
  })
})
