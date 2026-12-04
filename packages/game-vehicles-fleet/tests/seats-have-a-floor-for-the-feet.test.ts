import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { WheelHousing } from '@adatechnology/game-vehicles'

import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * Every seat of the fleet over a wheel housing has something under the feet of who sits on it: a seat that stands on the housing (the front row of a
 * bus over the front wheels) stands on a podium that carries the feet too, never on the air above the cabin floor. The rule is of the interior, not of
 * a model, so no vehicle is named here. It does not measure the seats beside a housing or away from it (a driver's pedals, a tank's hatch seat).
 */

/** Ahead of the cushion's front edge, where the feet rest, metres. */
const FEET_AHEAD = 0.25
/** The most the floor under the feet may be below the hip point, metres: a seat 0.44 m high with a footrest a little lower; a foot that hangs is more. */
const MAX_DROP = 0.75

type RawSeat = { id?: string; hipPoint: [number, number, number]; seatLen: number; seatWidth: number; facing: [number, number, number]; open?: boolean; parent: THREE.Object3D | null }

const kit = makeFleetKit()
const down = new THREE.Vector3(0, -1, 0)

/** The seat is over the housing: its hip point within the arch along the vehicle, and its side past the housing's inner side across it. */
const overHousing = (seat: RawSeat, h: WheelHousing): boolean => Math.abs(seat.hipPoint[0] - h.x) < h.r && Math.abs(seat.hipPoint[2]) + seat.seatWidth / 2 > h.z0

/** How far below the hip point the first thing under the feet of each seat over a wheel housing is (Infinity when nothing is). */
const feetDropsOf = (id: string): Array<{ seat: string; drop: number }> => {
  const c = kit.build(id, 'intact') as unknown as { vehicle: THREE.Object3D; _rawSeats: RawSeat[]; wheelHousings: WheelHousing[] }
  c.vehicle.updateMatrixWorld(true)
  const meshes: THREE.Object3D[] = []
  c.vehicle.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) meshes.push(node)
  })
  const raycaster = new THREE.Raycaster()
  const out: Array<{ seat: string; drop: number }> = []
  c._rawSeats.forEach((seat, index) => {
    if (seat.open || seat.parent || !c.wheelHousings.some((h) => overHousing(seat, h))) return
    const [hx, hy, hz] = seat.hipPoint
    const ahead = seat.seatLen / 2 + FEET_AHEAD
    const from = new THREE.Vector3(hx + seat.facing[0] * ahead, hy - 0.05, hz + seat.facing[2] * ahead).applyMatrix4(c.vehicle.matrixWorld)
    raycaster.set(from, down)
    const hit = raycaster.intersectObjects(meshes, false)[0]
    const top = hit ? c.vehicle.worldToLocal(hit.point.clone()).y : -Infinity
    out.push({ seat: seat.id ?? `seat_${index}`, drop: Math.round((hy - top) * 1000) / 1000 })
  })
  return out
}

describe('the feet of who sits on a seat over a wheel housing rest on something, on every vehicle of the fleet', () => {
  it.each(fleetVehicleIds)('%s', (id) => {
    expect(feetDropsOf(id).filter((seat) => !(seat.drop <= MAX_DROP))).toEqual([])
  })
})
