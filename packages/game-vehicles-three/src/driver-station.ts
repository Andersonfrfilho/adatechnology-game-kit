/**
 * Where the driver of a built vehicle is and what the body reaches from there: the driver's seat (the kit's `seats`, role `driver`, `rider` or `pilot`), the door that seat is
 * entered by, and the steering wheel (the group the kit tags `userData.steeringWheel`, its rim turning about its own x). Everything in the vehicle's
 * group frame (front on +z), so it moves and turns with the vehicle. Nothing here knows who sits: the host's body sits by the seat's hip point and its
 * hands go to the grips this gives.
 */
import type { HandPose, ItemSeat } from '@adatechnology/game-contracts'
import type { Euler, Matrix4, Object3D, Quaternion, Vector3 } from 'three'

import type { BuiltVehicle } from './build'

export type StationThree = { Vector3: new (x?: number, y?: number, z?: number) => Vector3; Quaternion: new () => Quaternion; Matrix4: new () => Matrix4; Euler: new () => Euler }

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
  /** The hand on a control now (world space), and the hand that works it; null without a steering wheel to place it by. */
  controlGrip(place: DriverControlPlace): HandPose | null
  controlHand(place: DriverControlPlace): 'L' | 'R'
}

/**
 * Where a driver's hand works a control: the pad of the horn (the wheel's hub), the stalk on the column on the door's side (lights, high beam, flash, fog
 * lamps, indicators), the stalk on the other side (wipers, washer) and the middle of the dashboard (radio, hazard switch, siren, beacon, climate).
 */
export type DriverControlPlace = 'horn' | 'stalk_door' | 'stalk_lever' | 'panel'

const CONTROL_PLACES: Readonly<Record<string, DriverControlPlace>> = {
  horn: 'horn',
  lights: 'stalk_door',
  high_beam: 'stalk_door',
  flash: 'stalk_door',
  fog_lights: 'stalk_door',
  indicator_left: 'stalk_door',
  indicator_right: 'stalk_door',
  wipers: 'stalk_lever',
  washer: 'stalk_lever',
  radio: 'panel',
  radio_source: 'panel',
  radio_track: 'panel',
  hazard: 'panel',
  siren: 'panel',
  comm: 'panel',
  talk: 'panel',
  beacon: 'panel',
  climate: 'panel',
  demist: 'panel',
  interior_light: 'panel',
}

/** The place the hand goes to for a command of the vehicle's controls (`ControlCommand` of `game-vehicles-driving`, and its held keys), or null: no hand leaves the wheel for it. */
export const controlPlaceOf = (command: string): DriverControlPlace | null => CONTROL_PLACES[command] ?? null

/** A stalk: how far behind the rim's plane (toward the dashboard), how far up, and how far out along the rim's radius its tip is, metres and share of the radius. */
const STALK = { behind: 0.05, up: 0.02, out: 0.8 } as const
/** The palm on the horn's pad: this far off the hub toward the driver, metres. */
const PALM_OFF_HUB = 0.035
/** The middle of the dashboard from the wheel: this far ahead of the rim's plane, metres. */
const PANEL_AHEAD = 0.1
/** And at most this far aside of the wheel, toward the vehicle's centre line, metres. */
const PANEL_ASIDE = 0.38

type Seat = { id: string; role?: string; hipPoint: readonly [number, number, number]; doorId?: string; recline?: number }

export function driverStation(THREE: StationThree, built: BuiltVehicle): DriverStation | null {
  const context = built.context as unknown as { seats?: readonly Seat[]; vehicle: Object3D } | null
  const seats = context?.seats ?? []
  const driver = seats.find((s) => s.role === 'driver') ?? seats.find((s) => s.role === 'rider') ?? seats.find((s) => s.role === 'pilot')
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
  // the stick and the knob of the gear lever, as the kit drew them at rest, and the foot they lean about (all in the frame the kit drew them in)
  let stick: Object3D | null = null
  let knob: Object3D | null = null
  context.vehicle.traverse((node) => {
    if (!stick && node.userData.gearLever) stick = node
    if (!knob && node.userData.gearKnob) knob = node
  })
  const leverParts: readonly Object3D[] = stick && knob && (stick as Object3D).parent === (knob as Object3D).parent ? [stick, knob] : []
  const lever = leverParts[1] ?? null
  const leverFoot = new THREE.Vector3()
  if (stick) leverFoot.fromArray(((stick as Object3D).userData.gearLever as { foot: [number, number, number] }).foot)
  const leverRest = leverParts.map((part) => ({ part, position: part.position.clone(), quaternion: part.quaternion.clone() }))
  const lean = new THREE.Quaternion()
  const leanBy = new THREE.Euler()
  const doorId = driver.doorId ?? null
  // where the hand takes the driver's door from outside (the kit's `doorGrips`, the door shut), kept in the frame of the door's hinge so it swings with the door
  const doorPivot = doorId ? (context.vehicle.getObjectByName(doorId) ?? null) : null
  const shutGrip = doorId ? (context.vehicle.userData.doorGrips as Record<string, [number, number, number]> | undefined)?.[doorId] : undefined
  const gripLocal = doorPivot && shutGrip ? doorPivot.worldToLocal(context.vehicle.localToWorld(new THREE.Vector3(shutGrip[0], shutGrip[1], shutGrip[2]))) : null
  // into the vehicle from the door's skin, in the hinge's frame too
  const inwardLocal = doorPivot && shutGrip ? new THREE.Vector3(0, 0, shutGrip[2] > 0 ? -1 : 1).transformDirection(context.vehicle.matrixWorld).transformDirection(doorPivot.matrixWorld.clone().invert()) : null
  const gripNow = (): Vector3 | null => {
    if (!doorPivot || !gripLocal) return null
    doorPivot.updateWorldMatrix(true, false)
    return doorPivot.localToWorld(v.copy(gripLocal))
  }
  const up = new THREE.Vector3()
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
      const c = gripNow()
      return c ? [c.x, c.y, c.z] : null
    },
    clearWayToDoor(point, reach) {
      const grip = gripNow()
      if (!grip) return false
      const handle = grip.clone()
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
      if (!doorPivot || !inwardLocal || !gripNow()) return null
      // through the door from where it is taken outside, in the frame of the door's hinge, so the pull swings with the door
      across.copy(inwardLocal).transformDirection(doorPivot.matrixWorld)
      v.addScaledVector(across, DOOR_PULL_INSIDE)
      // the hand closed on the pull: the fingers to the door, the back of the hand up
      axis.copy(across).negate()
      up.set(0, 1, 0)
      radial.crossVectors(axis, up)
      q.setFromRotationMatrix(basis.makeBasis(axis, up, radial))
      return { position: [v.x, v.y, v.z], quaternion: [q.x, q.y, q.z, q.w] }
    },
    setLever(gate) {
      // the kit's frame: +x to the front, +z to the right. Forward leans the top to +x (a turn of -z), to the right leans it to +z (a turn of +x).
      lean.setFromEuler(leanBy.set(gate.across * LEVER_THROW.across, 0, -gate.along * LEVER_THROW.along))
      for (const rest of leverRest) {
        rest.part.position.copy(rest.position).sub(leverFoot).applyQuaternion(lean).add(leverFoot)
        rest.part.quaternion.copy(lean).multiply(rest.quaternion)
      }
    },
    leverGrip() {
      if (!lever) return null
      lever.updateWorldMatrix(true, false)
      lever.getWorldPosition(v)
      v.y += PALM_OVER_KNOB
      // the palm on the knob: the fingers to the front of the vehicle, the back of the hand up
      context.vehicle.updateWorldMatrix(true, false)
      axis.set(1, 0, 0).transformDirection(context.vehicle.matrixWorld)
      up.set(0, 1, 0)
      radial.crossVectors(axis, up)
      q.setFromRotationMatrix(basis.makeBasis(axis, up, radial))
      return { position: [v.x, v.y, v.z], quaternion: [q.x, q.y, q.z, q.w] }
    },
    controlHand(place) {
      return place === 'stalk_door' || place === 'horn' ? doorHand : doorHand === 'L' ? 'R' : 'L'
    },
    controlGrip(place) {
      const node = turned()
      if (!node) return null
      node.updateWorldMatrix(true, false)
      context.vehicle.updateWorldMatrix(true, false)
      // in the column's frame (the wheel's own turn taken off): x the column away from the driver, y up, z to the vehicle's right
      const toDoor = doorHand === 'R' ? 1 : -1
      if (place === 'horn') v.set(-PALM_OFF_HUB, 0, 0)
      else if (place === 'panel') v.set(PANEL_AHEAD, 0, 0)
      else v.set(STALK.behind, STALK.up, (place === 'stalk_door' ? toDoor : -toDoor) * wheelRadius * STALK.out)
      axis.set(1, 0, 0)
      v.applyAxisAngle(axis, -node.rotation.x)
      node.localToWorld(v)
      if (place === 'panel') {
        // the middle of the dashboard: toward the vehicle's centre line from the wheel (as far as a seated arm goes: a bus's driver sits far from it), at the wheel's height
        context.vehicle.worldToLocal(v)
        v.z -= Math.sign(v.z) * Math.min(Math.abs(v.z), PANEL_ASIDE)
        context.vehicle.localToWorld(v)
      }
      // the palm to the control: the fingers to the front of the vehicle, the back of the hand up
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
