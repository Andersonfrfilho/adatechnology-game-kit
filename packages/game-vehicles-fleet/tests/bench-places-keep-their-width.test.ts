import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { cabinPartOf } from '@adatechnology/game-vehicles'

import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * A bench goes round the wheel housings only where a part of it meets one, as a real rear seat is shaped round the arches: the cushion and the foot of
 * the backrest lose what went into the housing, and the backrest above the arch keeps the whole place. So at shoulder height every outer place of a
 * bench keeps its backrest across the width a rear passenger's shoulders take: 0.40 m (a rear bench of three gives each about 0.43-0.47 m of shoulder
 * room in a compact or midsize car, SAE J1100 W3), or the bench's whole share of a place where the bench is narrower than that. Narrowing the whole
 * bench to the housings left outer places 0.20-0.28 m wide. The rule is of the interior, not of a model, so no vehicle is named here.
 */

/** Width a rear passenger's shoulders take on a place, metres. */
const SHOULDER_PLACE = 0.4
/** Between the backrests of two places of a bench, metres (`kit.seat` draws them 2 cm apart). */
const BETWEEN_BACKRESTS = 0.02
/** Above the hip point, metres: the shoulder line the cabin spaces measure (`SHOULDER_HEIGHT_OFFSET` of game-vehicles' cabin-space). */
const SHOULDER_ABOVE_HIP = 0.38
/** Step of the rays across a place, metres. */
const STEP = 0.005
/** What the rays lose at each side of a backrest: they graze its rounded sides there, metres. */
const GRAZE = 0.0075
/** How far in front of the hip point the rays start, and how far they may go back to the backrest, metres. */
const AHEAD = 0.3
const REACH = 0.8

type RawSeat = { hipPoint: [number, number, number]; facing: [number, number, number]; isBench: boolean; benchIndex: number; benchCount: number; parent: THREE.Object3D | null }
type SeatTop = { x: number; y: number; z: number; w: number }

const kit = makeFleetKit()

/** The width of backrest at shoulder height across each outer place of each bench of a vehicle, with what the place must keep. */
function outerPlacesOf(id: string): Array<{ place: string; width: number; needed: number }> {
  const c = kit.build(id, 'intact') as unknown as { vehicle: THREE.Object3D; _rawSeats: RawSeat[]; seatTops: SeatTop[] }
  c.vehicle.updateMatrixWorld(true)
  const seats: THREE.Object3D[] = []
  c.vehicle.traverse((node) => {
    if ((node as THREE.Mesh).isMesh && cabinPartOf(node, c.vehicle) === 'seat') seats.push(node)
  })
  const raycaster = new THREE.Raycaster()
  raycaster.far = REACH
  const out: Array<{ place: string; width: number; needed: number }> = []
  c._rawSeats.forEach((seat, index) => {
    const isOuter = seat.benchIndex === 0 || seat.benchIndex === seat.benchCount - 1
    if (!seat.isBench || seat.parent || !isOuter || seat.facing[2] !== 0) return
    const [hx, hy, hz] = seat.hipPoint
    const bench = c.seatTops.find((top) => Math.abs(top.x - hx) < 1e-6 && Math.abs(top.y - hy) < 1e-6 && Math.abs(hz - top.z) <= top.w / 2)
    if (!bench) return
    const share = bench.w / seat.benchCount
    const middle = bench.z + (seat.benchIndex - (seat.benchCount - 1) / 2) * share
    const facing = new THREE.Vector3(seat.facing[0], 0, 0)
    const hits = (z: number): boolean => {
      raycaster.set(new THREE.Vector3(hx, hy + SHOULDER_ABOVE_HIP, z).addScaledVector(facing, AHEAD).applyMatrix4(c.vehicle.matrixWorld), facing.clone().negate().transformDirection(c.vehicle.matrixWorld))
      return raycaster.intersectObjects(seats, false).length > 0
    }
    let low = middle
    let high = middle
    if (hits(middle)) {
      while (hits(low - STEP) && low - middle > -share) low -= STEP
      while (hits(high + STEP) && high - middle < share) high += STEP
    }
    out.push({ place: `place ${index}`, width: Math.round((high - low) * 1000) / 1000, needed: Math.round((Math.min(SHOULDER_PLACE, share - BETWEEN_BACKRESTS) - 2 * GRAZE) * 1000) / 1000 })
  })
  return out
}

describe('every outer place of a bench keeps its backrest across the shoulders, on every vehicle of the fleet', () => {
  it.each(fleetVehicleIds)('%s', (id) => {
    expect(outerPlacesOf(id).filter(({ width, needed }) => width < needed)).toEqual([])
  })
})
