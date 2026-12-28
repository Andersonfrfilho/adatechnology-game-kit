import type * as THREE_NS from 'three'

/**
 * Seen from its own eyes a chamber check shows nothing by the pose alone (the port is on the gun's right and the gun is at the belt): the gun is rolled about its own bore, the port up, and
 * brought up under the eyes. CHOSEN on the room's screen; the third person keeps the pose.
 */
const VIEW_CHECK = { roll: -1.35, up: 0.1 } as const

export interface CheckView {
  /** Before the grip is read back: the roll, about the bore as `gun` (a child of `hand`) has it; `away` 0..1. */
  roll(hand: THREE_NS.Object3D, gun: THREE_NS.Object3D, away: number): void
  /** After the gun is placed: how far up it comes, in the body's frame. */
  up(away: number): number
}

export const createCheckView = (THREE: typeof THREE_NS): CheckView => {
  const bore = new THREE.Vector3(), of = new THREE.Quaternion(), turn = new THREE.Quaternion()
  return {
    roll(hand, gun, away) {
      hand.updateMatrixWorld(true)
      bore.set(1, 0, 0).applyQuaternion(gun.getWorldQuaternion(of)).applyQuaternion(hand.getWorldQuaternion(turn).invert())
      hand.quaternion.multiply(turn.setFromAxisAngle(bore, VIEW_CHECK.roll * away))
    },
    up: (away) => VIEW_CHECK.up * away,
  }
}
