import type * as THREE_NS from 'three'
import type { ReachTrial } from '@adatechnology/game-contracts'
import type { RayHit, Vec3 } from '@adatechnology/game-destruction'

import type { RoomAvatar } from './avatar'
import type { Player } from './player'

/** How far short of what stands between the player's middle and the body's eyes (a wall, a wardrobe) the eye stops, metres. */
export const EYE_CLEARANCE = 0.1

export type EyePlacementOptions = {
  readonly THREE: typeof THREE_NS
  readonly player: Pick<Player, 'x' | 'z' | 'walkIntent' | 'look' | 'moveBy'>
  /** The body the eyes belong to, null while the room has none. */
  readonly avatar: () => RoomAvatar | null
  readonly rayWorld: (origin: Vec3, direction: Vec3, max: number) => RayHit | null
  readonly camera: THREE_NS.Object3D
}

export type EyePlacement = {
  /** A view a script asks for (`room.look`): the camera stays there until the player moves. */
  lookAt(eye: Vec3, target: Vec3): void
  /**
   * Puts the camera at the body's eyes. After an update of the body (`settled`) a scripted view also moves the body behind it; a call from inside the player's
   * own move (its view applied) only places the camera, so the player is never moved in the middle of a move.
   */
  placeEye(settled?: boolean): void
  /** A tried body (`RoomAvatar.trialReach`) with the eye where this view has it: a view a script asked for stays, whatever the body does. */
  triedView(tried: ReachTrial | null): ReachTrial | null
  /** True when a scripted `room.look` placed the camera below the avatar's eyes (inside its collar/chest). */
  inBody(): boolean
}

/**
 * The body's eyes are the camera of the first-person view and where the room aims, shoots and reaches from in both views; they are ahead of the player's middle
 * (0.2 m standing, more crouched or down), so they are pulled back out of whatever stands in between: by the body itself when it can (`RoomAvatar.eyeWithin`).
 * A view a script asked for (scenarios, the test table, the view an area opens on) is kept exactly until the player moves, so a scripted aim is measured from
 * the point it asked for; the body then stands back until its eyes are at that point, and stays, never around it (a view from the body's middle looks down through its
 * own collar).
 */
export const createEyePlacement = (options: EyePlacementOptions): EyePlacement => {
  const { THREE, player, camera } = options
  let scriptedAt: [number, number] | null = null
  const scriptedView = new THREE.Vector3()
  const eyeAt = new THREE.Vector3()
  const rootAt = new THREE.Vector3()
  let standing = false
  let belowEye = false
  // the body's eyes reached this scripted view (the body took the view's posture: its pitch, crouch): it stays there, so a head moved later by the body's own
  // motion (a blow's turn and lean) never walks it
  let stood = false
  /** The body moves until its eyes stand where the scripted view is, then stays; the view itself does not move. */
  const standBehindView = (avatar: RoomAvatar & { eye(out?: THREE_NS.Vector3): THREE_NS.Vector3 }, settled: boolean): void => {
    avatar.eye(eyeAt)
    belowEye = Math.abs(scriptedView.y - eyeAt.y) > 0.04
    if (settled && !standing && !stood) {
      standing = true
      avatar.root.getWorldPosition(rootAt)
      const dx = scriptedView.x - (eyeAt.x - rootAt.x) - player.x
      const dz = scriptedView.z - (eyeAt.z - rootAt.z) - player.z
      if (Math.hypot(dx, dz) > 1e-3) {
        player.moveBy(dx, dz)
        scriptedAt = [player.x, player.z]
      } else stood = true
      standing = false
    }
    camera.position.copy(scriptedView)
    camera.updateMatrixWorld(true)
  }
  /** The player has not moved since a script placed the view. */
  const scripted = (): boolean => {
    const [walkX, walkZ] = player.walkIntent
    return !!scriptedAt && !walkX && !walkZ && Math.hypot(player.x - scriptedAt[0], player.z - scriptedAt[1]) < 1e-6
  }
  return {
    triedView: (tried) => (tried?.eye && scripted() ? { ...tried, eye: camera.position.toArray() as Vec3 } : tried),
    inBody: () => belowEye,
    lookAt(eye, target) {
      player.look(eye, target)
      scriptedAt = [player.x, player.z]
      scriptedView.set(eye[0], eye[1], eye[2])
      stood = false
    },
    placeEye(settled = false) {
      const avatar = options.avatar()
      if (!avatar?.eye) {
        belowEye = false
        return
      }
      const withEye = avatar as RoomAvatar & { eye(out?: THREE_NS.Vector3): THREE_NS.Vector3 }
      if (scripted()) return standBehindView(withEye, settled)
      scriptedAt = null
      belowEye = false
      if (avatar.viewEye) avatar.viewEye(eyeAt)
      else withEye.eye(eyeAt)
      const dx = eyeAt.x - player.x
      const dz = eyeAt.z - player.z
      const ahead = Math.hypot(dx, dz)
      if (ahead > 1e-4) {
        const dir: Vec3 = [dx / ahead, 0, dz / ahead]
        const hit = options.rayWorld([player.x, eyeAt.y, player.z], dir, ahead + EYE_CLEARANCE)
        if (hit) {
          const keep = Math.max(0, hit.distance - EYE_CLEARANCE)
          // the neck straightens first, the way back never goes into the trunk
          if (avatar.eyeWithin) avatar.eyeWithin(keep, eyeAt)
          else eyeAt.set(player.x + dir[0] * keep, eyeAt.y, player.z + dir[2] * keep)
        }
      }
      camera.position.copy(eyeAt)
      camera.updateMatrixWorld(true)
    },
  }
}
