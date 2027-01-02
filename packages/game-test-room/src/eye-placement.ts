import type * as THREE_NS from 'three'
import type { ReachTrial } from '@adatechnology/game-contracts'
import type { RayHit, Vec3 } from '@adatechnology/game-destruction'

import type { RoomAvatar } from './avatar'
import type { Player } from './player'

/** How far short of what stands between the player's middle and the body's eyes (a wall, a wardrobe) the eye stops, metres. */
export const EYE_CLEARANCE = 0.1

/** Seconds a scripted view takes to come most of the way back from what is left of a blow's motion once it is over. */
const BACK_SECONDS = 0.08
/** What is left of that motion, metres, once the view counts as back: a share taken off each frame never gets there, and the view would move for good. */
const BACK_WITHIN = 1e-6

export type EyePlacementOptions = {
  readonly THREE: typeof THREE_NS
  readonly player: Pick<Player, 'x' | 'z' | 'walkIntent' | 'turns' | 'look' | 'moveBy'>
  /** The body the eyes belong to, null while the room has none. */
  readonly avatar: () => RoomAvatar | null
  readonly rayWorld: (origin: Vec3, direction: Vec3, max: number) => RayHit | null
  readonly camera: THREE_NS.Object3D
  /** The view is seen from the body's eyes: only then does a scripted view go with them through a blow. Left out, it never does. */
  readonly firstPerson?: () => boolean
}

export type EyePlacement = {
  /** A view a script asks for (`room.look`): the camera stays there until the player moves or turns it; through a blow in the first person it goes with the body's eyes (`RoomAvatar.striking`). */
  lookAt(eye: Vec3, target: Vec3): void
  /** Stands the player there, looking at the target, with the view left to the body's own eyes (a game that places its player). */
  standAt(eye: Vec3, target: Vec3): void
  /**
   * Puts the camera at the body's eyes. After an update of the body (`settled`) a scripted view also moves the body behind it; a call from inside the player's
   * own move (its view applied) only places the camera, so the player is never moved in the middle of a move. `dt`: the seconds that update moved the body by.
   */
  placeEye(settled?: boolean, dt?: number): void
  /** A tried body (`RoomAvatar.trialReach`) with the eye where this view has it then: a view a script asked for goes only by what a blow moves the body's eyes. */
  triedView(tried: ReachTrial | null): ReachTrial | null
  /** True when a scripted `room.look` placed the camera below the avatar's eyes (inside its collar/chest). */
  inBody(): boolean
}

/**
 * The body's eyes are the camera of the first-person view and where the room aims, shoots and reaches from in both views; they are ahead of the player's middle
 * (0.2 m standing, more crouched or down), so they are pulled back out of whatever stands in between: by the body itself when it can (`RoomAvatar.eyeWithin`).
 * A view a script asked for (scenarios, the test table, the view an area opens on) is kept exactly until the player moves or turns it with the mouse, so a scripted aim is measured from
 * the point it asked for; the body then stands back until its eyes are at that point, and stays, never around it (a view from the body's middle looks down through its
 * own collar). A blow is the player moving on its feet: through it the first person's view goes by what the blow moves the body's eyes, as it does with no script, and comes back with them. Left
 * where it was, the trunk turned under it by up to 110° and no pose of the arm kept the hand on a two-handed tool in the view.
 */
export const createEyePlacement = (options: EyePlacementOptions): EyePlacement => {
  const { THREE, player, camera } = options
  let scriptedAt: [number, number] | null = null
  let scriptedTurns = 0
  const scriptedView = new THREE.Vector3()
  const eyeAt = new THREE.Vector3()
  const rootAt = new THREE.Vector3()
  const restAt = new THREE.Vector3()
  let standing = false
  let belowEye = false
  // the body's eyes reached this scripted view (the body took the view's posture: its pitch, crouch): it stays there, so a head moved later by the body's own
  // motion (a blow's turn and lean) never walks it
  let stood = false
  // where the body's eyes are in its own frame with no blow (`rested` once read under this view), and what a blow has moved them by off it
  const eyeAtRest = new THREE.Vector3()
  const carried = new THREE.Vector3()
  let rested = false
  /** The body moves until its eyes stand where the scripted view is, then stays; the view itself does not move. */
  const standBehindView = (avatar: RoomAvatar & { eye(out?: THREE_NS.Vector3): THREE_NS.Vector3 }, settled: boolean, dt: number): void => {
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
    if (rested && options.firstPerson?.() && avatar.striking?.()) carried.copy(eyeAt).sub(avatar.root.localToWorld(restAt.copy(eyeAtRest)))
    else {
      // the blow over, the view goes back to where it was asked, at the body's pace and not in one frame
      carried.multiplyScalar(Math.exp(-dt / BACK_SECONDS))
      if (carried.length() < BACK_WITHIN) carried.set(0, 0, 0)
      avatar.root.worldToLocal(eyeAtRest.copy(eyeAt).sub(carried))
      rested = true
    }
    camera.position.copy(scriptedView).add(carried)
    camera.updateMatrixWorld(true)
  }
  /** The player has not moved nor turned since a script placed the view. */
  const scripted = (): boolean => {
    const [walkX, walkZ] = player.walkIntent
    return !!scriptedAt && !walkX && !walkZ && player.turns === scriptedTurns && Math.hypot(player.x - scriptedAt[0], player.z - scriptedAt[1]) < 1e-6
  }
  return {
    triedView: (tried) => {
      const avatar = options.avatar()
      if (!tried?.eye || !avatar?.eye || !scripted()) return tried
      if (!options.firstPerson?.() || !avatar.striking) return { ...tried, eye: camera.position.toArray() as Vec3 }
      // the tried eye off the body's eye now, from the view as it is now
      avatar.eye(eyeAt)
      const eye: Vec3 = [camera.position.x + tried.eye[0] - eyeAt.x, camera.position.y + tried.eye[1] - eyeAt.y, camera.position.z + tried.eye[2] - eyeAt.z]
      return { ...tried, eye }
    },
    inBody: () => belowEye,
    lookAt(eye, target) {
      player.look(eye, target)
      scriptedAt = [player.x, player.z]
      scriptedTurns = player.turns
      scriptedView.set(eye[0], eye[1], eye[2])
      stood = false
      rested = false
      carried.set(0, 0, 0)
    },
    standAt(eye, target) {
      player.look(eye, target)
      scriptedAt = null
    },
    placeEye(settled = false, dt = 0) {
      const avatar = options.avatar()
      if (!avatar?.eye) {
        belowEye = false
        return
      }
      const withEye = avatar as RoomAvatar & { eye(out?: THREE_NS.Vector3): THREE_NS.Vector3 }
      if (scripted()) return standBehindView(withEye, settled, dt)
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
