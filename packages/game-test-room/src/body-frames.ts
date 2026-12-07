/**
 * Where the room's body measures from: the pocket of a shoulder a stock rests in, turned to the aim (`ModuleHost.holdFrame`), a shoulder joint in the world, and the eye a use
 * is measured from (the camera in first person, the body's own eyes in third: the camera is out on the boom there, and a hand sent by it goes to the sky).
 */
import type * as THREE_NS from 'three'
import type { HoldFrame, ToolHand } from '@adatechnology/game-contracts'

import type { RoomAvatar } from './avatar'

/** How far inside the shoulder joint, toward the middle of the chest, the pocket a stock rests in sits (m). */
const SHOULDER_POCKET_IN = 0.1

export type BodyFramesDeps = {
  readonly THREE: typeof THREE_NS
  readonly camera: THREE_NS.Object3D
  readonly avatar: () => Pick<RoomAvatar, 'shoulder' | 'armLength' | 'eye'> | null
  /** The view's turn: yaw and pitch, radians. */
  readonly view: () => { readonly yaw: number; readonly pitch: number }
  /** The third-person view is on with a body in it. */
  readonly thirdActive: () => boolean
}

export function createBodyFrames({ THREE, camera, avatar, view, thirdActive }: BodyFramesDeps) {
  const pocketAt = new THREE.Vector3()
  const aimTurn = new THREE.Quaternion()
  const aimEuler = new THREE.Euler(0, 0, 0, 'YXZ')
  const bodyEyes = new THREE.Object3D()
  return {
    /** The pocket of the body's shoulder, turned to the aim, in both views; null for no body or a body that names no shoulder. */
    holdFrame(hand: ToolHand = 'R'): HoldFrame | null {
      const body = avatar()
      const shoulder = body?.shoulder?.(hand)
      if (!shoulder) return null
      const { yaw, pitch } = view()
      shoulder.getWorldPosition(pocketAt)
      // the view's right at this yaw is (cos, 0, -sin): the pocket is that much inside the joint (toward the right of the view for the left shoulder)
      const inward = hand === 'L' ? -SHOULDER_POCKET_IN : SHOULDER_POCKET_IN
      pocketAt.x -= Math.cos(yaw) * inward
      pocketAt.z += Math.sin(yaw) * inward
      aimTurn.setFromEuler(aimEuler.set(pitch, yaw, 0, 'YXZ'))
      const position: [number, number, number] = [pocketAt.x, pocketAt.y, pocketAt.z]
      const quaternion: [number, number, number, number] = [aimTurn.x, aimTurn.y, aimTurn.z, aimTurn.w]
      return body?.armLength ? { position, quaternion, reach: body.armLength(hand) } : { position, quaternion }
    },
    /** The shoulder joint of `side` in the world, or null with no body or one that names no shoulder. */
    shoulderAt: (side: 'R' | 'L') => avatar()?.shoulder?.(side).getWorldPosition(pocketAt).toArray() ?? null,
    /** What a use is measured from. */
    useEye(): THREE_NS.Object3D {
      const body = avatar()
      if (!thirdActive() || !body?.eye) return camera
      body.eye(bodyEyes.position)
      bodyEyes.updateMatrixWorld(true)
      return bodyEyes
    },
  }
}
