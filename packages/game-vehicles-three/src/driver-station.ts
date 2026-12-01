/**
 * Where the driver of a built vehicle is and what the body reaches from there: the driver's seat (the kit's `seats`, role `driver`), the door that seat is
 * entered by, and the steering wheel (the group the kit tags `userData.steeringWheel`, its rim turning about its own x). Everything in the vehicle's
 * group frame (front on +z), so it moves and turns with the vehicle. Nothing here knows who sits: the host's body sits by the seat's hip point and its
 * hands go to the grips this gives.
 */
import type { HandPose, ItemSeat } from '@adatechnology/game-contracts'
import type { Matrix4, Object3D, Quaternion, Vector3 } from 'three'

import type { BuiltVehicle } from './build'

export type StationThree = { Vector3: new (x?: number, y?: number, z?: number) => Vector3; Quaternion: new () => Quaternion; Matrix4: new () => Matrix4 }

/** The seat id the station hands the host. */
export const DRIVER_SEAT_ID = 'driver'
/** How far out of the door's sill the driver stands when out of the car, metres from the hip point, sideways. */
const EXIT_SIDE = 1.05
/** How far a seat's foam gives under a seated adult, metres: the hips rest that far under the top of the empty cushion the kit records. */
const CUSHION_GIVE = 0.04
/** The palm's middle off the rim's centre line, outward, metres (half the rim's tube and the flesh over it). */
const PALM_OFF_RIM = 0.022
/** Where on the rim a hand holds, radians above the wheel's horizontal (a little over "nine and three"). */
const GRIP_ANGLE = 0.26

export interface DriverStation {
  /** The driver's seat as the host seats on it (`ModuleHost.seating`). */
  readonly seat: ItemSeat
  /** The part id of the door the driver gets in by (`door_front_left`...), or null (a motorcycle, an open tractor). */
  readonly door: string | null
  /** The steering wheel's group (null: handlebars, a yoke, none drawn) and its rim's radius. */
  readonly wheel: Object3D | null
  readonly wheelRadius: number
  /** Turns the drawn steering wheel to `angle` radians about its column (positive to the left, as the road wheels steer). */
  turnWheel(angle: number): void
  /**
   * Where a hand holds the rim now (world space): `side` the hand, `at` the angle of its grip on the rim measured in the column's frame (0 the hand's own
   * place at rest; the rim slides under a hand that stays, and takes along a hand whose `at` follows the wheel's turn). Null without a wheel.
   */
  rimGrip(side: 'L' | 'R', at?: number): HandPose | null
}

type Seat = { id: string; role?: string; hipPoint: readonly [number, number, number]; doorId?: string; recline?: number }

export function driverStation(THREE: StationThree, built: BuiltVehicle): DriverStation | null {
  const context = built.context as (BuiltVehicle['context'] & { seats?: readonly Seat[]; vehicle: Object3D }) | null
  const seats = context?.seats ?? []
  const driver = seats.find((s) => s.role === 'driver') ?? seats.find((s) => s.role === 'rider')
  if (!context || !driver) return null
  const group = built.group
  group.updateMatrixWorld(true)
  const v = new THREE.Vector3()
  const toGroup = (p: readonly [number, number, number]): [number, number, number] => {
    group.worldToLocal(context.vehicle.localToWorld(v.set(p[0], p[1], p[2])))
    return [v.x, v.y, v.z]
  }
  const hips = toGroup(driver.hipPoint)
  // out of the car on the seat's own side, clear of the open door
  const side = hips[0] >= 0 ? 1 : -1
  const seat: ItemSeat = { id: DRIVER_SEAT_ID, pose: 'sit', pos: [hips[0], hips[1] - CUSHION_GIVE, hips[2]], ry: 0, exit: [hips[0] + side * EXIT_SIDE, 0, hips[2]], ...(driver.recline ? { recline: driver.recline } : {}) }
  let wheel: Object3D | null = null
  let wheelRadius = 0
  context.vehicle.traverse((node) => {
    const tag = node.userData.steeringWheel as { radius?: number } | undefined
    if (!wheel && tag?.radius) {
      wheel = node
      wheelRadius = tag.radius
    }
  })
  const axis = new THREE.Vector3()
  const radial = new THREE.Vector3()
  const across = new THREE.Vector3()
  const basis = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const turned = (): Object3D | null => wheel
  return {
    seat,
    door: driver.doorId ?? null,
    wheel,
    wheelRadius,
    turnWheel(angle) {
      const node = turned()
      // the kit's frame has +x to the front: a turn to the left (counter-clockwise for the driver) is negative about the column pointing forward
      if (node) node.rotation.x = -angle
    },
    rimGrip(hand, at = 0) {
      const node = turned()
      if (!node) return null
      node.updateWorldMatrix(true, false)
      // in the wheel's frame: x the column (away from the driver), y up the rim, z to the vehicle's right (the kit's frame). The grip is given in the column's
      // frame, so the wheel's own turn is taken off it.
      const sign = hand === 'R' ? 1 : -1
      const angle = GRIP_ANGLE + sign * (at + node.rotation.x)
      const r = wheelRadius + PALM_OFF_RIM
      radial.set(0, Math.sin(angle), sign * Math.cos(angle))
      v.copy(radial).multiplyScalar(r)
      node.localToWorld(v)
      axis.set(1, 0, 0).transformDirection(node.matrixWorld)
      radial.transformDirection(node.matrixWorld)
      across.crossVectors(axis, radial)
      q.setFromRotationMatrix(basis.makeBasis(axis, radial, across))
      return { position: [v.x, v.y, v.z], quaternion: [q.x, q.y, q.z, q.w] }
    },
  }
}
