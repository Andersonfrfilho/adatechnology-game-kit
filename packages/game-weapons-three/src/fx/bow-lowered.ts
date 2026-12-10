import type * as THREE_NS from 'three'
import type { HoldFrame } from '@adatechnology/game-contracts'

import { reachScale } from './body-hold'
import type { HandAnchor } from './hand-hold'

/**
 * How a bow hangs from its bow hand while the drawing hand is away (a take from the floor, a control worked: `PlayerState.handAway`, owner 2026-12-08): the arm hanging at the side, the
 * fist by the hip round the riser (held ahead, the arm could not follow the body down into a squat), the arrow's line ahead and down and the riser square to the forearm, so the bow goes down with the body as it squats and is never left in the
 * air where it was held up. `grip` is metres of a grown body in the frame of the bow hand's shoulder pocket (x out to that side, y up, -z ahead), turned with the body's facing only.
 */
export const BOW_LOWERED = {
  grip: [0.2, -0.42, 0.03],
  /** The arrow's line below level, radians. */
  down: 0.5,
  /** How fast the bow goes down to the side and comes back up to the hold, per second. */
  rate: 6,
} as const

export type LoweredBow = {
  readonly THREE: typeof THREE_NS
  /** The group the viewmodel moves. */
  readonly hand: THREE_NS.Object3D
  /** The model's root: x along the arrow, y up the riser. */
  readonly root: THREE_NS.Object3D
  /** The bow hand's anchor on the riser (`Hold.place`). */
  readonly anchor: HandAnchor
  /** The body's frame at the bow hand's shoulder (`ModuleHost.holdFrame`); only its facing (yaw) turns the bow. */
  readonly frame: HoldFrame
  /** The bow hand is the left one: its side is the body's left. */
  readonly left: boolean
  /** How far down, 0 where the hold put it to 1 hanging at the side. */
  readonly k: number
}

const scratch = {
  euler: null as THREE_NS.Euler | null,
  yaw: null as THREE_NS.Quaternion | null,
  basis: null as THREE_NS.Matrix4 | null,
  want: null as THREE_NS.Quaternion | null,
  now: null as THREE_NS.Quaternion | null,
  none: null as THREE_NS.Quaternion | null,
  vectors: null as THREE_NS.Vector3[] | null,
}

/** Takes the bow from where the hold put it toward its hang at the bow hand's side (`BOW_LOWERED`), by `k`: turned first, then moved so the riser's grip is where the fist hangs. */
export const lowerBow = (placement: LoweredBow): void => {
  const { THREE, hand, root, anchor, frame, k } = placement
  if (k <= 1e-4) return
  scratch.euler ??= new THREE.Euler()
  scratch.yaw ??= new THREE.Quaternion()
  scratch.basis ??= new THREE.Matrix4()
  scratch.want ??= new THREE.Quaternion()
  scratch.now ??= new THREE.Quaternion()
  scratch.none ??= new THREE.Quaternion()
  scratch.vectors ??= Array.from({ length: 5 }, () => new THREE.Vector3())
  const [along, up, right, grip, at] = scratch.vectors as [THREE_NS.Vector3, THREE_NS.Vector3, THREE_NS.Vector3, THREE_NS.Vector3, THREE_NS.Vector3]
  // the arrow's line ahead and down, the riser square to it and up, the model's z to the body's right: the bow upright in the plane of the step, as it is held to shoot
  along.set(0, -Math.sin(BOW_LOWERED.down), -Math.cos(BOW_LOWERED.down))
  up.set(0, Math.cos(BOW_LOWERED.down), -Math.sin(BOW_LOWERED.down))
  right.crossVectors(along, up)
  const yaw = scratch.yaw.setFromEuler(scratch.euler.set(0, scratch.euler.setFromQuaternion(scratch.yaw.set(...frame.quaternion), 'YXZ').y, 0, 'YXZ'))
  scratch.want.setFromRotationMatrix(scratch.basis.makeBasis(along, up, right)).premultiply(yaw)
  // the turn the whole bow takes, by `k` of it
  root.getWorldQuaternion(scratch.now)
  scratch.want.multiply(scratch.now.invert())
  scratch.none.identity()
  hand.quaternion.premultiply(scratch.none.rotateTowards(scratch.want, scratch.none.angleTo(scratch.want) * k))
  hand.updateMatrixWorld(true)
  grip.set(placement.left ? -BOW_LOWERED.grip[0] : BOW_LOWERED.grip[0], BOW_LOWERED.grip[1], BOW_LOWERED.grip[2]).multiplyScalar(reachScale(frame)).applyQuaternion(yaw).add(at.set(...frame.position))
  hand.position.addScaledVector(grip.sub(anchor.part.localToWorld(at.copy(anchor.offset))), k)
  hand.updateMatrixWorld(true)
}
