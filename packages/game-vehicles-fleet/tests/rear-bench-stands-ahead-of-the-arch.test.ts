import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { cabinPartOf } from '@adatechnology/game-vehicles'

import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * A rear bench stands ahead of the wheel arches, as a real one sits ahead of the axle, so each place keeps a real seat's width where the sit bones rest:
 * 0.35 m of cushion (a rear bench of three gives each place 0.35-0.45 m), or the bench's whole share of a place where the bench is drawn narrower than
 * that. Between the arches the cushion of a compact hatch was 0.25-0.33 m a place. The rule is of the interior, so no vehicle is named here.
 */

/** The least a place of a bench keeps across the cushion, metres. */
const MIN_PLACE_WIDTH = 0.35
/** Fore and aft of the hip point the sit bones rest, metres. */
const SIT_REACH = 0.08
/** Step of the rays across the cushion, metres, and what they lose at its two rounded sides. */
const STEP = 0.005
const GRAZE = 0.01
/** The cushion is the part of a seat whose top is within this of the hip point, metres. */
const CUSHION_BAND = 0.12

type RawSeat = { hipPoint: [number, number, number]; facing: [number, number, number]; isBench: boolean; benchIndex: number; benchCount: number; parent: THREE.Object3D | null }
type SeatTop = { x: number; y: number; z: number; w: number }

const kit = makeFleetKit()

/** Each bench of a vehicle with the cushion width of each place across the sit bones, and what the place must keep. */
function benchesOf(id: string): Array<{ bench: string; place: number; needed: number }> {
  const c = kit.build(id, 'intact') as unknown as { vehicle: THREE.Object3D; _rawSeats: RawSeat[]; seatTops: SeatTop[] }
  c.vehicle.updateMatrixWorld(true)
  const world = c.vehicle.matrixWorld
  const inverse = world.clone().invert()
  const seats: THREE.Object3D[] = []
  c.vehicle.traverse((node) => {
    if ((node as THREE.Mesh).isMesh && cabinPartOf(node, c.vehicle) === 'seat') seats.push(node)
  })
  const raycaster = new THREE.Raycaster()
  const down = new THREE.Vector3(0, -1, 0).transformDirection(world)
  const out: Array<{ bench: string; place: number; needed: number }> = []
  for (const seat of c._rawSeats) {
    if (!seat.isBench || seat.parent || seat.benchIndex !== 0 || seat.benchCount < 2 || seat.facing[2] !== 0) continue
    const [hx, hy, hz] = seat.hipPoint
    const top = c.seatTops.find((t) => Math.abs(t.x - hx) < 1e-6 && Math.abs(t.y - hy) < 1e-6 && Math.abs(hz - t.z) <= t.w / 2)
    if (!top) continue
    const cushionAt = (x: number): number => {
      const zs: number[] = []
      for (let z = top.z - top.w / 2 - 0.2; z <= top.z + top.w / 2 + 0.2; z += STEP) {
        raycaster.set(new THREE.Vector3(x, hy + 0.3, z).applyMatrix4(world), down)
        const hit = raycaster.intersectObjects(seats, false)[0]
        if (hit && Math.abs(hit.point.clone().applyMatrix4(inverse).y - hy) < CUSHION_BAND) zs.push(z)
      }
      return zs.length === 0 ? 0 : Math.max(...zs) - Math.min(...zs) + STEP
    }
    const width = Math.min(cushionAt(hx - SIT_REACH), cushionAt(hx), cushionAt(hx + SIT_REACH))
    out.push({ bench: `bench at x ${hx.toFixed(2)}`, place: Math.round(((width - GRAZE) / seat.benchCount) * 1000) / 1000, needed: Math.round(Math.min(MIN_PLACE_WIDTH, top.w / seat.benchCount) * 1000) / 1000 - GRAZE })
  }
  kit.dispose(c as never)
  return out
}

describe('every bench keeps the width of its places across the sit bones, on every vehicle of the fleet', () => {
  it.each(fleetVehicleIds)('%s', (id) => {
    expect(benchesOf(id).filter(({ place, needed }) => place < needed)).toEqual([])
  })
})
