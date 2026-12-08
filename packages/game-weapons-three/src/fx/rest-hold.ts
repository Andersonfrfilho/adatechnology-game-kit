import type * as THREE_NS from 'three'
import type { HoldFrame } from '@adatechnology/game-contracts'

import { reachScale } from './body-hold'
import type { HandAnchor } from './hand-hold'

/**
 * How a body carries a tool held by its handle at rest, in third person (owner, 2026-12-08). The rest is written as the working hand's pose, wrist straight, so the arm always reaches
 * it: a fist closed round a handle has its knuckles along the forearm and the handle across the palm, so the forearm's way is the edge's way and the handle stands across it.
 * Grips are metres of a grown body in the frame of the right shoulder's pocket (x right, y up, -z ahead), turned with the body's facing only.
 */
export const REST_HOLD = {
  /** In one hand: the arm hanging relaxed at the side, the elbow bent, the fist ahead of the hip, the tool upright near its base. */
  one: {
    grip: [0.12, -0.42, -0.24],
    /** The forearm's way below level, radians. */
    forearmDown: 0.75,
    /** The wrist bent toward the thumb (radial deviation, a wrist goes to about 0.35), standing the tool up from square to the forearm. */
    radial: 0.3,
    /** The tool leaned out of the body's front plane toward the working side, radians (none in one hand). */
    across: 0,
  },
  /**
   * In two hands, a low ready: both forearms ahead, the fists before the belly and the lower chest, the handle diagonal across the body, the head before the working shoulder and no
   * higher than it, clear of the face. `grip` is the working (upper) hand's, straight ahead of its own shoulder and a little out, so the forearm reaching it points ahead as the rest's
   * axes have it (a fist before the belly was reached with the forearm across the body, and the straight wrist asked bent to 0.8 of its range). The handle leans across the body
   * only so far (`across`): leaned more, it ran toward the side a third-person camera on the right looks from, and the near fist hid the far one (owner, 2026-12-08).
   */
  two: {
    grip: [0.06, -0.3, -0.34],
    forearmDown: 0.55,
    radial: 0.2,
    across: 0.3,
  },
} as const

export type RestOnBody = {
  readonly THREE: typeof THREE_NS
  /** The group the viewmodel moves. */
  readonly hand: THREE_NS.Object3D
  /** The body's frame (`ModuleHost.holdFrame`); only its facing (yaw) turns the rest. */
  readonly frame: HoldFrame
  /** The working hand's anchor on the tool. */
  readonly anchor: HandAnchor
  /** Held in two hands; `headToWorking` when the working hand is the one nearer the head (an axe's right hand), so the head leans to the working side. */
  readonly twoHands: boolean
  readonly headToWorking: boolean
  /** A left-handed player's: the mirror image across the body's middle plane. */
  readonly mirror: boolean
}

const scratch = {
  euler: null as THREE_NS.Euler | null,
  yaw: null as THREE_NS.Quaternion | null,
  basis: null as THREE_NS.Matrix4 | null,
  want: null as THREE_NS.Quaternion | null,
  now: null as THREE_NS.Quaternion | null,
  vectors: null as THREE_NS.Vector3[] | null,
}

/** The tool's frame at rest (model x toward the head, z the edge's way), right-handed, in the body's own frame. */
const restAxes = (rest: (typeof REST_HOLD)['one' | 'two'], lean: number, out: THREE_NS.Vector3[]): void => {
  const [axis, edge, side] = out as [THREE_NS.Vector3, THREE_NS.Vector3, THREE_NS.Vector3]
  // the forearm ahead and down, the handle square to it and up; the wrist's bend toward the thumb turns both about the back of the hand
  const toward = rest.forearmDown - rest.radial
  edge.set(0, -Math.sin(toward), -Math.cos(toward))
  axis.set(0, Math.cos(toward), -Math.sin(toward))
  // the back of the right hand faces out (+x); leaning the handle across the body turns it about the edge
  side.crossVectors(edge, axis)
  axis.multiplyScalar(Math.cos(lean)).addScaledVector(side, Math.sin(lean)).normalize()
}

/** Puts the tool where the body carries it at rest (`REST_HOLD`): its working grip at the grip of its kind, turned so the working wrist is straight. */
export const restOnBody = (placement: RestOnBody): void => {
  const { THREE, hand, frame, anchor } = placement
  scratch.euler ??= new THREE.Euler()
  scratch.yaw ??= new THREE.Quaternion()
  scratch.basis ??= new THREE.Matrix4()
  scratch.want ??= new THREE.Quaternion()
  scratch.now ??= new THREE.Quaternion()
  scratch.vectors ??= Array.from({ length: 5 }, () => new THREE.Vector3())
  const [axis, edge, side, grip, now] = scratch.vectors as [THREE_NS.Vector3, THREE_NS.Vector3, THREE_NS.Vector3, THREE_NS.Vector3, THREE_NS.Vector3]
  const rest = placement.twoHands ? REST_HOLD.two : REST_HOLD.one
  restAxes(rest, placement.twoHands ? (placement.headToWorking ? rest.across : -rest.across) : 0, scratch.vectors)
  // a left hand is the mirror of a right one, and so is its tool: across the body's middle plane, with the model's z (the side the mirrored anchors are on) the other way
  if (placement.mirror) {
    axis.x = -axis.x
    edge.set(edge.x, -edge.y, -edge.z)
  }
  side.crossVectors(edge, axis)
  const yaw = scratch.yaw.setFromEuler(scratch.euler.set(0, scratch.euler.setFromQuaternion(scratch.yaw.set(...frame.quaternion), 'YXZ').y, 0, 'YXZ'))
  scratch.want.setFromRotationMatrix(scratch.basis.makeBasis(axis, side, edge)).premultiply(yaw)
  // the model's frame wanted, from the one it has: the whole tool takes the turn
  anchor.part.getWorldQuaternion(scratch.now)
  hand.quaternion.premultiply(scratch.want.multiply(scratch.now.invert()))
  hand.updateMatrixWorld(true)
  grip.set(placement.mirror ? -rest.grip[0] : rest.grip[0], rest.grip[1], rest.grip[2]).multiplyScalar(reachScale(frame)).applyQuaternion(yaw).add(now.set(...frame.position))
  hand.position.add(grip.sub(anchor.part.localToWorld(now.copy(anchor.offset))))
  hand.updateMatrixWorld(true)
}
