/**
 * The pack a body wears while the gun is in its hands (`ModelParts.worn`, the fuel tanks of a flamethrower): it hangs on the body's `back` slot, and the hose runs from its port to the
 * end of the wand's own piece, hung again every frame as the hand moves (its one geometry rewritten in place). In the player's own view nothing of it is drawn: the back is behind the eye.
 */
import type * as THREE_NS from 'three'
import type { HandPose } from '@adatechnology/game-contracts'
import { createHangingCord, discardObject3D } from '@adatechnology/game-shapes-three'

import type { WornPack } from '../models/types'

/** The slot of the body is +z its front; the pack's +x points away from the body, so it turns a quarter about y (x -> -z, z -> +x). */
const MOUNT_TURN = Math.PI / 2
/** How far the hose sags between the hand and the pack (m), and the thickness it is drawn with. */
const HOSE_SAG = 0.18
const HOSE_RADIUS = 0.011
/** The lengths the hose is drawn in. */
const HOSE_SEGMENTS = 28

export interface WornPackRig {
  /** Hangs the pack on the body's back and draws the hose to the wand; with no pose (first person, or no body) both are hidden. */
  update(slot: HandPose | null): void
  dispose(): void
}

export const createWornPackRig = (THREE: typeof THREE_NS, scene: THREE_NS.Object3D, pack: WornPack): WornPackRig => {
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), MOUNT_TURN)
  const cord = createHangingCord(THREE, { segments: HOSE_SEGMENTS, radius: HOSE_RADIUS, material: pack.hoseMaterial })
  const hose = cord.mesh
  const from = new THREE.Vector3()
  const to = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const offset = new THREE.Vector3()
  pack.root.visible = false
  hose.visible = false
  scene.add(pack.root, hose)
  return {
    update(slot) {
      const shown = slot !== null
      pack.root.visible = shown
      hose.visible = shown
      if (!slot) return
      rotation.set(...slot.quaternion).multiply(turn)
      pack.root.quaternion.copy(rotation)
      pack.root.position.set(...slot.position).sub(offset.copy(pack.mount.position).applyQuaternion(rotation))
      pack.root.updateMatrixWorld(true)
      pack.wandEnd.getWorldPosition(from)
      pack.port.getWorldPosition(to)
      cord.hang(from, to, HOSE_SAG)
    },
    dispose() {
      hose.removeFromParent()
      hose.geometry.dispose()
      pack.root.removeFromParent()
      discardObject3D(pack.root)
    },
  }
}
