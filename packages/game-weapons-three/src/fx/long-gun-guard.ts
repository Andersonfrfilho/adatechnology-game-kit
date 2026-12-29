import type * as THREE_NS from 'three'
import type { HoldFrame, ToolHand } from '@adatechnology/game-contracts'

import type { HandAnchor } from './hand-hold'
import { LONG_GUN_POSES } from './long-gun-stance'

export interface LongGunGuardOptions {
  readonly THREE: typeof THREE_NS
  /** What carries the gun, the gun's frame and what the gun turns about in the high guard (`posePivot`). */
  readonly hand: THREE_NS.Object3D
  readonly proxy: THREE_NS.Object3D
  readonly pivot: Pick<HandAnchor, 'part' | 'offset'>
  /** Where the butt is along the gun. */
  readonly rear: number
  readonly side: ToolHand
}

/** A long gun carried out of the aim, by the share of the way to each guard: the low ready turns about the butt, which stays in the shoulder; the high one about the pivot of the poses. */
export const createLongGunGuard = ({ THREE, hand, proxy, pivot: about, rear, side }: LongGunGuardOptions): ((body: HoldFrame, shares: { readonly high: number; readonly low: number }) => void) => {
  const mirror = side === 'L' ? -1 : 1
  const turn = new THREE.Quaternion(), before = new THREE.Vector3(), after = new THREE.Vector3(), moved = new THREE.Vector3()
  const xAxis = new THREE.Vector3(1, 0, 0), yAxis = new THREE.Vector3(0, 1, 0), zAxis = new THREE.Vector3(0, 0, 1)
  const apply = (body: HoldFrame, name: 'high' | 'low', share: number): void => {
    if (share <= 0) return
    const pose = LONG_GUN_POSES[name]
    const pivot = (into: THREE_NS.Vector3): THREE_NS.Vector3 => (name === 'low' ? proxy.localToWorld(into.set(rear, 0, 0)) : about.part.localToWorld(into.copy(about.offset)))
    pivot(before)
    hand.quaternion.multiply(turn.setFromAxisAngle(yAxis, mirror * pose.yaw * share))
    hand.quaternion.multiply(turn.setFromAxisAngle(xAxis, pose.pitch * share))
    hand.quaternion.multiply(turn.setFromAxisAngle(zAxis, mirror * pose.roll * share))
    hand.updateMatrixWorld(true)
    pivot(after)
    const [x, y, z, w] = body.quaternion
    hand.position.add(before).sub(after).add(moved.set(-mirror * pose.across, pose.up, -pose.ahead).multiplyScalar(share).applyQuaternion(turn.set(x, y, z, w)))
    hand.updateMatrixWorld(true)
  }
  return (body, shares) => {
    apply(body, 'high', shares.high)
    apply(body, 'low', shares.low)
  }
}
