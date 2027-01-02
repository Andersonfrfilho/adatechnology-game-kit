import type * as THREE_NS from 'three'

import type { Mannequin } from '../mannequin'

/**
 * How high the mannequin's head faces now, radians from the level (positive up). Made while the mannequin stands in its rest pose: the way it faces then (the root's +z) is kept in
 * the head's own frame.
 */
export const createHeadElevation = (THREE: typeof THREE_NS, mannequin: Mannequin): (() => number) => {
  const head = mannequin.nodes.get('head')
  if (!head) return () => 0
  mannequin.root.updateWorldMatrix(true, true)
  const turn = new THREE.Quaternion()
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(mannequin.root.getWorldQuaternion(new THREE.Quaternion()))
  const rest = forward.clone().applyQuaternion(head.getWorldQuaternion(turn).invert())
  return () => Math.asin(Math.max(-1, Math.min(1, forward.copy(rest).applyQuaternion(head.getWorldQuaternion(turn)).y)))
}
