import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/** Directions from the axle up into the well, degrees from the front (0) over the top (90) to the back (180). */
const ANGLES = [45, 60, 75, 90, 105, 120, 135]
/** Depths across the tyre, from its inner face (0) towards its outer one: the outer quarter is the fender's rolled lip, in paint as on a real car. */
const ACROSS = [0, 0.25, 0.5, 0.75]
/** How far over the tyre a ray looks for the well (m). */
const WELL_REACH = 0.25
/** Nearer the axle than this share of the tyre's radius is the hub; past it, the tyre's crown tucks into the well, as on a real car. */
const HUB = 0.75
/** A ray this close to where the arch leaves the body's bottom (radians) grazes the arch's mouth, the body's underside, not its well. */
const MOUTH = 0.05

const kit = makeFleetKit('pt-BR')

// every model of the fleet whose wheel arches are cut in a body shell (kit.shell, `userData.wheelArches`): the first thing over the wheel, inside its
// well, is never the body's paint. Fenders drawn on their own (a motorcycle's mudguard, the beetle's wings, a plane's spats) are not measured.
describe('the inside of every wheel well is lined, not the body paint', () => {
  it.each(fleetVehicleIds)('%s', (id) => {
    const c = kit.build(id, 'intact')
    c.root.updateMatrixWorld(true)
    const toVehicle = new THREE.Matrix4().copy(c.vehicle.matrixWorld).invert()
    const fromVehicle = c.vehicle.matrixWorld
    const paints = (c as unknown as { paints?: Set<THREE.Material> }).paints ?? new Set<THREE.Material>()
    const wheels = new Set<THREE.Object3D>()
    for (const wheel of c.wheels as THREE.Object3D[]) wheel.traverse((o) => wheels.add(o))
    const ray = new THREE.Raycaster()
    ray.layers.enableAll()
    const painted: string[] = []
    const arches: number[][] = []
    c.vehicle.traverse((o: THREE.Object3D) => {
      if (Array.isArray(o.userData.wheelArches)) arches.push(...(o.userData.wheelArches as number[][]))
    })
    for (const wheel of c.wheels as THREE.Object3D[]) {
      const box = new THREE.Box3()
      wheel.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (!mesh.isMesh || !mesh.geometry) return
        mesh.geometry.computeBoundingBox()
        box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(toVehicle, mesh.matrixWorld)))
      })
      if (box.isEmpty()) continue
      const centre = box.getCenter(new THREE.Vector3())
      const arch = arches.find((a) => Math.abs(a[0]! - centre.x) < a[2]! / 2)
      if (!arch) continue
      const opening = arch[3] ?? 0
      const radius = (box.max.y - box.min.y) / 2
      const outward = Math.sign(centre.z) || 1
      const inner = outward > 0 ? box.min.z : box.max.z,
        outer = outward > 0 ? box.max.z : box.min.z
      for (const share of ACROSS)
        for (const degrees of ANGLES) {
          const a = (degrees * Math.PI) / 180
          if (a < opening + MOUTH || a > Math.PI - opening - MOUTH) continue
          const from = new THREE.Vector3(centre.x, centre.y, inner + (outer - inner) * share)
          const direction = new THREE.Vector3(Math.cos(a), Math.sin(a), 0)
          ray.set(from.clone().applyMatrix4(fromVehicle), direction.clone().transformDirection(fromVehicle))
          ray.far = radius + WELL_REACH
          const hit = ray.intersectObject(c.vehicle, true).find((h) => {
            const mesh = h.object as THREE.Mesh
            return mesh.isMesh && mesh.visible && !wheels.has(mesh) && !mesh.userData.glass && h.distance > radius * HUB
          })
          if (hit && paints.has((hit.object as THREE.Mesh).material as THREE.Material))
            painted.push(`wheel at x ${centre.x.toFixed(2)} z ${from.z.toFixed(2)}, ${degrees}°: paint at ${hit.point.clone().applyMatrix4(toVehicle).toArray().map((v) => v.toFixed(3)).join(', ')}`)
        }
    }
    expect(painted.join('\n'), `${id}: the body's paint shows inside a wheel well`).toBe('')
  })
})
