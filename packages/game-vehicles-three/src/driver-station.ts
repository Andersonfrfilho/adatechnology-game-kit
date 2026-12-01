/**
 * Where the driver of a built vehicle is and what the body reaches from there: the driver's seat (the kit's `seats`, role `driver`), the door that seat is
 * entered by, and the steering wheel (the group the kit tags `userData.steeringWheel`, its rim turning about its own x). Everything in the vehicle's
 * group frame (front on +z), so it moves and turns with the vehicle. Nothing here knows who sits: the host's body sits by the seat's hip point and its
 * hands go to the grips this gives.
 */
import type { HandPose, ItemSeat } from '@adatechnology/game-contracts'
import type { Box3, Matrix4, Object3D, Quaternion, Vector3 } from 'three'

import type { BuiltVehicle } from './build'

export type StationThree = { Vector3: new (x?: number, y?: number, z?: number) => Vector3; Quaternion: new () => Quaternion; Matrix4: new () => Matrix4; Box3: new () => Box3 }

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
/** A hand letting go of the rim comes this far off it, toward the driver, metres. */
const RIM_LIFT = 0.05
/** The pull inside a door, from the outer handle through the door's thickness, metres. */
const DOOR_PULL_INSIDE = 0.14
/** The palm over the top of the gear knob, metres. */
const PALM_OVER_KNOB = 0.025
/** How far the lever leans a gate fore or aft, and a gate to the side, radians (a short throw of about 5 cm at the knob). */
const LEVER_THROW = { along: 0.3, across: 0.2 }

/** Where the lever stands for a gear: `along` forward positive, `across` to the driver's right positive, each -1..1 of the throw. */
export interface LeverGate {
  readonly along: number
  readonly across: number
}

/**
 * The gate of a gear. Manual, the double H of five gears and reverse: first and second on the left, third and fourth in the middle, fifth and reverse
 * on the right, the odd ones forward. Automatic, the straight row P R N D read from the front: reverse, neutral, and every forward gear in D.
 */
export function leverGate(gearbox: 'automatic' | 'manual', gear: number): LeverGate {
  if (gearbox === 'automatic') return { along: gear < 0 ? 0.5 : gear === 0 ? 0 : -0.5, across: 0 }
  if (gear === 0) return { along: 0, across: 0 }
  if (gear < 0) return { along: -1, across: 1 }
  const column = Math.min(2, Math.floor((gear - 1) / 2))
  return { along: gear % 2 === 1 ? 1 : -1, across: column - 1 }
}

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
  rimGrip(side: 'L' | 'R', at?: number, lift?: number): HandPose | null
  /** The outer handle of the driver's door and the door's hinge now (world space); null without a door or before the vehicle has its damage model. */
  doorHandle(): [number, number, number] | null
  doorHinge(): [number, number, number] | null
  /** The hand on the pull inside the driver's door (world space), the door wherever it has swung. */
  doorPull(): HandPose | null
  /**
   * The body at `point` (world, on the ground) has a clear straight way to the driver's door: it stands on the door's side of the vehicle, off its flank,
   * within `reach` metres of the handle. From the other side or from the front or the back the way goes through the vehicle.
   */
  clearWayToDoor(point: readonly [number, number, number], reach: number): boolean
  /** The hand of the driver's that is on the door's side, and the one on the gear lever's side. */
  readonly doorHand: 'L' | 'R'
  readonly leverHand: 'L' | 'R'
  /** The gear lever's group (null: none drawn). */
  readonly lever: Object3D | null
  /** Leans the drawn lever to a gate. */
  setLever(gate: LeverGate): void
  /** The hand on the knob of the gear lever now (world space). */
  leverGrip(): HandPose | null
}

type Seat = { id: string; role?: string; hipPoint: readonly [number, number, number]; doorId?: string; recline?: number }

export function driverStation(THREE: StationThree, built: BuiltVehicle): DriverStation | null {
  const context = built.context as unknown as { seats?: readonly Seat[]; vehicle: Object3D } | null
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
  let lever: Object3D | null = null
  context.vehicle.traverse((node) => {
    if (!lever && node.userData.gearLever) lever = node
  })
  const leverNode = (): Object3D | null => lever
  const doorId = driver.doorId ?? null
  const handleNode = (): Object3D | null => {
    let found: Object3D | null = null
    if (doorId) context.vehicle.traverse((node) => {
      if (!found && node.userData.doorHandle === doorId) found = node
    })
    return found
  }
  const box = new THREE.Box3()
  const up = new THREE.Vector3()
  const centreOf = (node: Object3D): Vector3 => {
    node.updateWorldMatrix(true, false)
    return box.setFromObject(node).getCenter(v)
  }
  // the driver's right is the vehicle's right (-x in the group's frame): the door is on the side the seat is off the centre line
  const doorHand = side > 0 ? 'L' : 'R'
  const axis = new THREE.Vector3()
  const radial = new THREE.Vector3()
  const across = new THREE.Vector3()
  const basis = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const turned = (): Object3D | null => wheel
  return {
    seat,
    door: doorId,
    doorHand,
    leverHand: doorHand === 'L' ? 'R' : 'L',
    lever,
    doorHandle() {
      const node = handleNode()
      if (!node) return null
      const c = centreOf(node)
      return [c.x, c.y, c.z]
    },
    clearWayToDoor(point, reach) {
      const node = handleNode()
      if (!node) return false
      const handle = centreOf(node).clone()
      group.updateWorldMatrix(true, false)
      const local = group.worldToLocal(up.set(point[0], point[1], point[2]))
      const at = group.worldToLocal(handle.clone())
      // off the flank on the door's side (past the handle, which is on the skin), and no further than the reach
      return Math.sign(local.x) === Math.sign(at.x) && Math.abs(local.x) > Math.abs(at.x) && Math.hypot(point[0] - handle.x, point[2] - handle.z) <= reach
    },
    doorHinge() {
      const pivot = doorId ? context.vehicle.getObjectByName(doorId) : undefined
      if (!pivot) return null
      pivot.updateWorldMatrix(true, false)
      pivot.getWorldPosition(v)
      return [v.x, v.y, v.z]
    },
    doorPull() {
      const node = handleNode()
      if (!node) return null
      // through the door from the outer handle, in the door's own frame (the kit's z runs across the vehicle), so the pull swings with the door
      centreOf(node)
      across.set(0, 0, hips[0] >= 0 ? 1 : -1).transformDirection(node.matrixWorld)
      v.addScaledVector(across, DOOR_PULL_INSIDE)
      // the hand closed on the pull: the fingers to the door, the back of the hand up
      axis.copy(across).negate()
      up.set(0, 1, 0)
      radial.crossVectors(axis, up)
      q.setFromRotationMatrix(basis.makeBasis(axis, up, radial))
      return { position: [v.x, v.y, v.z], quaternion: [q.x, q.y, q.z, q.w] }
    },
    setLever(gate) {
      const node = leverNode()
      if (!node) return
      // the kit's frame: +x to the front, +z to the right. Forward leans the top to +x (a turn of -z), to the right leans it to +z (a turn of +x).
      node.rotation.set(gate.across * LEVER_THROW.across, 0, -gate.along * LEVER_THROW.along)
    },
    leverGrip() {
      const node = leverNode()
      if (!node) return null
      const knob = (node.userData.gearLever as { knob: [number, number, number] }).knob
      node.updateWorldMatrix(true, false)
      node.localToWorld(v.set(knob[0], knob[1] + PALM_OVER_KNOB, knob[2]))
      // the palm on the knob: the fingers to the front of the vehicle, the back of the hand up
      context.vehicle.updateWorldMatrix(true, false)
      axis.set(1, 0, 0).transformDirection(context.vehicle.matrixWorld)
      up.set(0, 1, 0)
      radial.crossVectors(axis, up)
      q.setFromRotationMatrix(basis.makeBasis(axis, up, radial))
      return { position: [v.x, v.y, v.z], quaternion: [q.x, q.y, q.z, q.w] }
    },
    wheel,
    wheelRadius,
    turnWheel(angle) {
      const node = turned()
      // the kit's frame has +x to the front: a turn to the left (counter-clockwise for the driver) is negative about the column pointing forward
      if (node) node.rotation.x = -angle
    },
    rimGrip(hand, at = 0, lift = 0) {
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
      v.x -= lift * RIM_LIFT
      node.localToWorld(v)
      axis.set(1, 0, 0).transformDirection(node.matrixWorld)
      radial.transformDirection(node.matrixWorld)
      across.crossVectors(axis, radial)
      q.setFromRotationMatrix(basis.makeBasis(axis, radial, across))
      return { position: [v.x, v.y, v.z], quaternion: [q.x, q.y, q.z, q.w] }
    },
  }
}
