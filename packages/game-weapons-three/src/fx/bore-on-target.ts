import type * as THREE_NS from 'three'
import type { Vec3 } from '@adatechnology/game-contracts'

/** What `turnBoreOnto` turns: the group the tool moves with, the model's root (its x runs along the bore) and the mark at the muzzle. */
export type BoreOnTarget = {
  readonly THREE: typeof THREE_NS
  /** The group the tool is placed with (a child of the scene): it is turned. */
  readonly hand: THREE_NS.Object3D
  /** The model's root: its x axis runs along the bore, toward the muzzle. */
  readonly root: THREE_NS.Object3D
  readonly muzzle: THREE_NS.Object3D
  /** Where the hand holds the tool (world space): the tool turns about the point of the bore's line beside it, so the grip stays in the hand. Null turns it about the muzzle. */
  readonly grip: THREE_NS.Vector3 | null
  /** The point the crosshair is on (`ModuleHost.aimTarget`). */
  readonly target: Vec3
  /** How much of the turn is made, 0 to 1: a gun brought to the eye has its sights on the crosshair already, and its bore stays under them, parallel. Default 1. */
  readonly weight?: number
}

/** A target nearer than this past the muzzle (a gun into a wall, the crosshair on the gun itself) leaves the bore as it was held: a line through it would swing the gun about. */
const NEAREST_AHEAD = 0.1

const scratch = { muzzle: null as THREE_NS.Vector3 | null, along: null as THREE_NS.Vector3 | null, pivot: null as THREE_NS.Vector3 | null, want: null as THREE_NS.Vector3 | null, turn: null as THREE_NS.Quaternion | null, root: null as THREE_NS.Quaternion | null, axis: null as THREE_NS.Vector3 | null }

/**
 * Turns the tool in the hands so the line of its bore goes through the point the crosshair is on, as a shooter points a gun at what they look at: held where the body holds it (the
 * shoulder, the hip, out at arm's length, off the eye's line), a bore kept parallel to the aim passes beside that point and the shot leaves the muzzle at an angle to the barrel.
 * The tool turns about the point of the bore beside the grip, so the hand keeps it; two guns each turn onto the same point and converge on it.
 */
export function turnBoreOnto({ THREE, hand, root, muzzle, grip, target, weight = 1 }: BoreOnTarget): void {
  scratch.muzzle ??= new THREE.Vector3()
  scratch.along ??= new THREE.Vector3()
  scratch.pivot ??= new THREE.Vector3()
  scratch.want ??= new THREE.Vector3()
  scratch.turn ??= new THREE.Quaternion()
  scratch.root ??= new THREE.Quaternion()
  scratch.axis ??= new THREE.Vector3()
  hand.updateMatrixWorld(true)
  const at = muzzle.getWorldPosition(scratch.muzzle)
  const along = scratch.along.set(1, 0, 0).applyQuaternion(root.getWorldQuaternion(scratch.root)).normalize()
  const pivot = grip ? scratch.pivot.copy(at).addScaledVector(along, scratch.want.copy(grip).sub(at).dot(along)) : scratch.pivot.copy(at)
  const want = scratch.want.set(...target).sub(pivot)
  if (weight <= 0 || want.length() < pivot.distanceTo(at) + NEAREST_AHEAD || want.dot(along) <= 0) return
  // the share `weight` of the turn that brings the bore onto the target: the same axis, `weight` of the angle
  want.normalize()
  const angle = along.angleTo(want) * Math.min(weight, 1)
  const axis = scratch.axis.crossVectors(along, want)
  const turn = axis.lengthSq() > 1e-12 ? scratch.turn.setFromAxisAngle(axis.normalize(), angle) : scratch.turn.setFromUnitVectors(along, want)
  hand.position.sub(pivot).applyQuaternion(turn).add(pivot)
  hand.quaternion.premultiply(turn)
  hand.updateMatrixWorld(true)
}
