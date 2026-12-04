import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { hitchSeatOf } from '../src/destructible/hitch-seat'
import type { Matrix4, Object3D } from '../src/three-types'

/** A vehicle (a group at the origin) with the given meshes, its matrices updated. */
function vehicleOf(...meshes: THREE.Mesh[]): THREE.Group {
  const vehicle = new THREE.Group()
  for (const mesh of meshes) vehicle.add(mesh)
  vehicle.updateMatrixWorld(true)
  return vehicle
}

/** A box `w` long, `h` tall and `d` wide with its middle at (`x`, `y`, 0). */
function box({ w, h, d, x, y }: { w: number; h: number; d: number; x: number; y: number }): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d))
  mesh.position.set(x, y, 0)
  return mesh
}

const seatOf = (vehicle: THREE.Group, { height, rear }: { height: number; rear: number }) =>
  hitchSeatOf({ vehicle: vehicle as unknown as Object3D, inverse: new THREE.Matrix4() as unknown as Matrix4, height, rear })

describe('the seat of a tow hitch, from the drawn body', () => {
  it('is undefined for a vehicle with nothing drawn, and a piece a blast emptied draws nothing', () => {
    expect(seatOf(vehicleOf(), { height: 0.4, rear: -2 })).toBeUndefined()
    expect(seatOf(vehicleOf(new THREE.Mesh(new THREE.BufferGeometry())), { height: 0.4, rear: -2 })).toBeUndefined()
  })

  it('stands behind the rear of a box body and under its bottom, held by it', () => {
    // a body from x -2 to 2, its bottom at y 0.4
    const seat = seatOf(vehicleOf(box({ w: 4, h: 1, d: 1.6, x: 0, y: 0.9 })), { height: 0.42, rear: -2 })!
    expect(seat.held).toBe(true)
    // the neck stands behind the rear face, never in front of the vehicle's rear measure by more than 1 cm
    expect(seat.center[0]).toBeLessThanOrEqual(-2 + 0.01)
    // the receiver's top (32 mm under the middle) keeps 6 mm under the bottom
    expect(seat.center[1] - 0.032).toBeCloseTo(0.4 - 0.006, 6)
  })

  it('is not held when only a hanging plate is over the receiver, not a face turned down', () => {
    // a body whose bottom is high (y 0.6), and a thin plate hanging at its rear down to y 0.3
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.13).rotateY(Math.PI / 2))
    plate.position.set(-1.99, 0.365, 0)
    const seat = seatOf(vehicleOf(box({ w: 4, h: 1, d: 1.6, x: 0, y: 1.1 }), plate), { height: 0.42, rear: -2 })!
    expect(seat.held).toBe(false)
  })

  it('is not held under a hanging plate drawn as a thin box: its bottom faces down but runs only millimetres along the receiver', () => {
    const plate = box({ w: 0.005, h: 0.13, d: 0.4, x: -1.99, y: 0.365 })
    const seat = seatOf(vehicleOf(box({ w: 4, h: 1, d: 1.6, x: 0, y: 1.1 }), plate), { height: 0.42, rear: -2 })!
    expect(seat.held).toBe(false)
  })

  it('is held under a flat floor drawn as a plane wound upward, as a double-sided floor may be', () => {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    floor.position.set(0, 0.4, 0)
    const seat = seatOf(vehicleOf(floor), { height: 0.42, rear: -2 })!
    expect(seat.held).toBe(true)
    expect(seat.center[1] - 0.032).toBeCloseTo(0.4 - 0.006, 6)
  })
})
