import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { cabinPartOf } from '@adatechnology/game-vehicles'
import type { WheelHousing } from '@adatechnology/game-vehicles'

import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * No seat goes into a wheel housing, on any vehicle of the fleet: the wheel turns in there, and a seat cushion through the housing shows the wheel in
 * the cabin (a rear bench as wide as the cabin crossed the rear housings of the sedan, and the tyre showed on the back seat). As in a real car, the seat
 * goes round the housing. The rule is of the interior, not of a model, so no vehicle is named here.
 */

/** How far a seat may reach into a housing, metres: the rounding of a cushion's edge, nothing that shows. */
const TOLERANCE = 0.005
/** Points tried on each triangle of a seat (a grid of barycentric steps), so a face that crosses a housing without a corner in it is caught too. */
const STEPS = 6

type Intrusion = { mesh: string; depth: number; at: [number, number, number] }

/** How deep a point (vehicle frame) is in a housing: inside the arch's circle, above the body's bottom and between the housing's two sides. */
const depthIn = (h: WheelHousing, p: THREE.Vector3): number => {
  const radial = h.r - Math.hypot(p.x - h.x, p.y - h.y)
  const side = Math.min(Math.abs(p.z) - h.z0, h.z1 - Math.abs(p.z))
  const above = p.y - h.bottom
  return Math.min(radial, side, above)
}

const kit = makeFleetKit()

const intrusionsOf = (id: string): Intrusion[] => {
  const c = kit.build(id, 'intact') as unknown as { vehicle: THREE.Object3D; wheelHousings: WheelHousing[] }
  const housings = c.wheelHousings
  if (housings.length === 0) return []
  c.vehicle.updateMatrixWorld(true)
  const toVehicle = new THREE.Matrix4().copy(c.vehicle.matrixWorld).invert()
  const m = new THREE.Matrix4()
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const d = new THREE.Vector3()
  const p = new THREE.Vector3()
  const found: Intrusion[] = []
  c.vehicle.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || cabinPartOf(mesh, c.vehicle) !== 'seat') return
    m.multiplyMatrices(toVehicle, mesh.matrixWorld)
    const position = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.getIndex()
    const count = index ? index.count : position.count
    let worst: Intrusion | null = null
    for (let t = 0; t + 2 < count; t += 3) {
      const at = (k: number): number => (index ? index.getX(t + k) : t + k)
      a.fromBufferAttribute(position, at(0)).applyMatrix4(m)
      b.fromBufferAttribute(position, at(1)).applyMatrix4(m)
      d.fromBufferAttribute(position, at(2)).applyMatrix4(m)
      for (let i = 0; i <= STEPS; i++)
        for (let j = 0; i + j <= STEPS; j++) {
          p.set(0, 0, 0).addScaledVector(a, 1 - (i + j) / STEPS).addScaledVector(b, i / STEPS).addScaledVector(d, j / STEPS)
          for (const h of housings) {
            const depth = depthIn(h, p)
            if (depth > TOLERANCE && (!worst || depth > worst.depth)) worst = { mesh: mesh.name || mesh.uuid.slice(0, 8), depth: Math.round(depth * 1000) / 1000, at: [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)] }
          }
        }
    }
    if (worst) found.push(worst)
  })
  return found
}

describe('the seats keep out of the wheel housings, on every vehicle of the fleet', () => {
  it.each(fleetVehicleIds)('%s', (id) => {
    expect(intrusionsOf(id)).toEqual([])
  })
})
