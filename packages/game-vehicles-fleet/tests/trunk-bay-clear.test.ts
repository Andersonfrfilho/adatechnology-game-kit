import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * The luggage space of every vehicle of the fleet, with its rear leaf open: looking in from behind through the opening, over its lower edge, the
 * eye is not stopped by the tub before the front half of the space. Nothing of the tub (its rear wall, a seal) stands up in the opening. No vehicle is named: a new model is
 * checked the day it enters the fleet. A ray that stops past the middle of the space has met its front (the tub's front wall).
 * What of the body stands inside the space (a seat whose back reaches into it) is not this guard's: only the tub is read.
 */

/** The lowest ray passes this far over the lower edge of the leaf (its edge band reaches up to 6 cm under the sill, and the 2.5 cm seal stands on the sill), metres. */
const OVER_EDGE = 0.1
/** The highest ray passes this far under the tub's top: a seal along the rim is in its way. */
const UNDER_TOP = 0.005
/** The band over the leaf's lowest edge its width is read in, metres. */
const LOW_BAND = 0.05
/** Across the opening, the rays are this share of its half width out from the middle. */
const ACROSS = [0, 0.5, -0.5]

type Clip = { id: string; keys: Array<{ parts: Record<string, { rotation?: [number, number, number] }> }> }

describe('the luggage space of every vehicle of the fleet', () => {
  const kit = makeFleetKit('en')
  let seen = 0
  it.each(fleetVehicleIds)('%s: from behind, through the open leaf, the eye reaches the front of the space', (key) => {
    const item = buildVehicleItem(kit, key)
    const d = createVehicleDestructible(kit, item.vehicle, { id: `${key}_bay`, frame: item.root })
    const vehicle = d.vehicle.vehicle as THREE.Object3D
    const clips = d.animations() as unknown as Clip[]
    const poses = clips.find((c) => c.id === 'open_trunk')?.keys.at(-1)?.parts ?? {}
    item.root.updateMatrixWorld(true)
    const inv = vehicle.matrixWorld.clone().invert()
    // the opening is where the leaf was: its lowest edge and its half width, read with the leaf shut (it is cut out of the body when it first opens)
    const swing = (open: boolean): void => {
      for (const [id, pose] of Object.entries(poses)) item.root.getObjectByName(id)?.rotation.set(...(open ? pose.rotation ?? [0, 0, 0] : ([0, 0, 0] as [number, number, number])))
      item.root.updateMatrixWorld(true)
    }
    swing(true)
    swing(false)
    const points: THREE.Vector3[] = []
    for (const id of Object.keys(poses))
      item.root.getObjectByName(id)?.traverseVisible((o) => {
        const mesh = o as THREE.Mesh
        if (!mesh.isMesh) return
        const pos = mesh.geometry.attributes.position
        for (let i = 0; i < pos.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv))
      })
    swing(true)
    const meshes: THREE.Mesh[] = []
    vehicle.traverseVisible((o) => {
      if ((o as THREE.Mesh).isMesh && !o.userData.decal) meshes.push(o as THREE.Mesh)
    })
    const bay = meshes.filter((m) => m.userData.trunkBay)
    const tub = bay.find((m) => (m.geometry as THREE.BufferGeometry).type === 'BoxGeometry' && Array.isArray(m.material))
    if (!tub) {
      d.dispose?.()
      kit.dispose(item.vehicle)
      return
    }
    seen++
    const box = new THREE.Box3().setFromObject(tub).applyMatrix4(inv)
    if (!points.length) throw new Error(`${key}: a luggage space with no leaf over it`)
    // the lower edge of the leaf, and its half width there (a trunk lid widens over the deck, its rear face is between the lamps)
    const edge = Math.min(...points.map((p) => p.y))
    const half = Math.min(box.max.z, ...points.filter((p) => p.y < edge + LOW_BAND).map((p) => Math.abs(p.z)).sort((a, b) => b - a).slice(0, 1))
    const ray = new THREE.Raycaster()
    const forward = new THREE.Vector3(1, 0, 0).transformDirection(vehicle.matrixWorld)
    const blocked: string[] = []
    const heights: number[] = [box.max.y - UNDER_TOP]
    for (let y = edge + OVER_EDGE; y < box.max.y - UNDER_TOP; y += 0.03) heights.push(y)
    for (const y of heights) {
      for (const share of ACROSS) {
        const z = share * half
        ray.set(new THREE.Vector3(box.min.x - 2, y, z).applyMatrix4(vehicle.matrixWorld), forward)
        ray.far = 4
        // a face drawn with a material that is not shown (the open top of the tub) is not there for the eye
        const hit = ray.intersectObjects(meshes, false).find((h) => {
          const material = (h.object as THREE.Mesh).material
          return (Array.isArray(material) ? material[h.face?.materialIndex ?? 0] : material)?.visible !== false
        })
        const at = hit ? hit.point.clone().applyMatrix4(inv).x : Infinity
        if (hit?.object.userData.trunkBay && at < (box.min.x + box.max.x) / 2) blocked.push(`y ${y.toFixed(2)} z ${z.toFixed(2)}: stopped at x ${at.toFixed(2)} (front of the space ${box.max.x.toFixed(2)}) by the tub`)
      }
    }
    expect(blocked, `${key}: the way from behind to the front of the space`).toEqual([])
    d.dispose?.()
    kit.dispose(item.vehicle)
  }, 120000)
  it('luggage spaces are drawn (the mark is still given)', () => expect(seen).toBeGreaterThan(0))
})
