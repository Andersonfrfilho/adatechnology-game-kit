import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * Who sits on a place of a seat sits on its cushion: under the hip point and under both of its sides (`SIDE` of the place's width out from the hip)
 * there is something within `MAX_DROP` below. A seat narrowed to keep out of a wheel housing seats its places on what is left of it, never past the
 * cushion. The rule is of the interior, not of a model, so no vehicle is named here; a place on a saddle or in the open (`open`) is not measured.
 */

/** How far below the hip point the cushion may be, metres: the hip sits 10 mm above the cushion's top, which leans a few centimetres. */
const MAX_DROP = 0.08
/** The sides of a place that are measured, as a share of its width out from the hip point. */
const SIDE = 0.4

type RawSeat = { id?: string; hipPoint: [number, number, number]; seatWidth: number; facing: [number, number, number]; open?: boolean; parent: THREE.Object3D | null }

const kit = makeFleetKit()
const down = new THREE.Vector3(0, -1, 0)

/** The places of a vehicle with nothing under the hip or a side of the hip within `MAX_DROP`, with the drop found. */
function placesPastTheCushion(id: string): string[] {
  const c = kit.build(id, 'intact') as unknown as { vehicle: THREE.Object3D; _rawSeats: RawSeat[] }
  c.vehicle.updateMatrixWorld(true)
  const meshes: THREE.Object3D[] = []
  c.vehicle.traverse((node) => {
    if ((node as THREE.Mesh).isMesh && node.visible) meshes.push(node)
  })
  const raycaster = new THREE.Raycaster()
  const found: string[] = []
  c._rawSeats.forEach((seat, index) => {
    if (seat.open) return
    const [hx, hy, hz] = seat.hipPoint
    // across the place: perpendicular to where it faces, in the floor's plane
    const across = new THREE.Vector3(-seat.facing[2], 0, seat.facing[0]).normalize().multiplyScalar(seat.seatWidth * SIDE)
    for (const side of [-1, 0, 1]) {
      // a seat hung from a part (a cockpit, a turret) gives its hip point in that part's space
      const frame = seat.parent ?? c.vehicle
      frame.updateWorldMatrix(true, false)
      const hip = new THREE.Vector3(hx + across.x * side, hy, hz + across.z * side).applyMatrix4(frame.matrixWorld)
      raycaster.set(hip.clone().addScaledVector(down, -0.02), down)
      const hit = raycaster.intersectObjects(meshes, false)[0]
      const drop = hit ? hip.y - hit.point.y : Infinity
      if (!(drop <= MAX_DROP)) found.push(`${seat.id ?? `seat_${index}`}[${side}]: ${Math.round(drop * 1000) / 1000}`)
    }
  })
  return found
}

describe('every place of a seat has its cushion under the hip and its sides, on every vehicle of the fleet', () => {
  it.each(fleetVehicleIds)('%s', (id) => {
    expect(placesPastTheCushion(id)).toEqual([])
  })
})
