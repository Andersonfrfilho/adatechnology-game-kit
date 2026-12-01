/**
 * What the body does while an object's control runs (`ItemControlResult.body` of game-contracts, CLAUDE.md §18): seated on the object's seat for the control's seconds
 * (peeing or pooing on a toilet, by the room's own seating, then up at the seat's exit), or standing at the control's spot facing the object (peeing standing,
 * working a plunger), with the walk held while it lasts and the pose handed to the body (`RoomAvatarState.fixture`).
 */
import type * as THREE_NS from 'three'
import type { ControlBodyAction } from '@adatechnology/game-contracts'

import type { RoomAvatarState } from './avatar'
import type { Player } from './player'
import type { Seating } from './seating'

/** Eye over the feet of a body on its feet, as the seats put it back. */
const STANDING_EYE = 1.7
/** Where the eye looks while standing at a fixture: down into the bowl. */
const LOOK_DOWN = -0.55

export type BodyActionsDeps = {
  readonly THREE: typeof THREE_NS
  readonly player: Player
  readonly seating: Seating
  /** The drawing of an object of the room, while it is in it. */
  rootOf(objectId: string): THREE_NS.Object3D | undefined
  groundAt(x: number, z: number): number
}

export type BodyActions = {
  /** Starts what the body does for a control of `objectId`. */
  start(objectId: string, action: ControlBodyAction): void
  update(dt: number): void
  /** The standing pose for the body, or null. */
  readonly pose: NonNullable<RoomAvatarState['fixture']> | null
  /** Ends it at once (the room is reset). */
  release(): void
}

type Running = {
  readonly action: ControlBodyAction
  readonly seated: boolean
  time: number
}

export function createBodyActions(deps: BodyActionsDeps): BodyActions {
  const { THREE, player, seating } = deps
  const point = new THREE.Vector3()
  const target = new THREE.Vector3()
  let running: Running | null = null

  /** Puts the player on its feet at the control's spot, facing the object's point. */
  const standAt = (root: THREE_NS.Object3D, action: ControlBodyAction): void => {
    root.updateWorldMatrix(true, false)
    const at = action.at ?? [0, 0, 0]
    const faces = action.faces ?? [0, 0, 0]
    point.set(at[0], at[1], at[2]).applyMatrix4(root.matrixWorld)
    target.set(faces[0], faces[1], faces[2]).applyMatrix4(root.matrixWorld)
    // the view looks down -z at yaw 0
    const yaw = Math.atan2(-(target.x - point.x), -(target.z - point.z))
    player.setPose([point.x, deps.groundAt(point.x, point.z) + STANDING_EYE, point.z], yaw, LOOK_DOWN)
    player.setWalkHeld(true)
  }

  const end = (): void => {
    if (!running) return
    if (running.seated) seating.stand()
    else player.setWalkHeld(false)
    running = null
  }

  return {
    start(objectId, action) {
      const root = deps.rootOf(objectId)
      if (!root) return
      end()
      if (action.pose === 'relieve_sit') {
        if (!seating.sit(objectId, action.seat, 'sit')) return
        running = { action, seated: true, time: 0 }
        return
      }
      standAt(root, action)
      running = { action, seated: false, time: 0 }
    },
    update(dt) {
      if (!running) return
      running.time += dt
      // getting up from the seat early (a walk key) ends it
      if (running.seated && !seating.seat) running = null
      else if (running.time >= running.action.seconds) end()
    },
    get pose() {
      if (!running || running.seated) return null
      const { action, time } = running
      const pose: NonNullable<RoomAvatarState['fixture']>['pose'] = action.pose === 'plunge' ? 'plunge' : 'relieve_stand'
      return { pose, time, progress: Math.min(1, time / action.seconds) }
    },
    release() {
      if (running && !running.seated) player.setWalkHeld(false)
      running = null
    },
  }
}
