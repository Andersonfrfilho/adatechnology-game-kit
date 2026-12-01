/**
 * The player's body as an object's use moves it (`ControlledBody` of game-contracts, CLAUDE.md §18). The object decides and times the use (the SDK of the object);
 * the room only moves and draws the body: seated on the object's seat by the room's own seating, then up at the seat's exit, or standing at the use's spot facing
 * the object with the walk held, the pose handed to the body (`RoomAvatarState.fixture`).
 */
import type * as THREE_NS from 'three'
import type { ControlBodyAction, ControlledBody } from '@adatechnology/game-contracts'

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
  /** The body an object's use moves, of the sex the room's avatar has; null when the room draws no body. */
  bodyOf(objectId: string, sex: 'male' | 'female' | undefined): ControlledBody | null
  /** The standing pose for the body, or null. */
  readonly pose: NonNullable<RoomAvatarState['fixture']> | null
  /** Ends it at once (the room is reset). */
  release(): void
}

type Running = {
  readonly objectId: string
  readonly action: ControlBodyAction
  readonly seated: boolean
  time: number
  progress: number
}

export function createBodyActions(deps: BodyActionsDeps): BodyActions {
  const { THREE, player, seating } = deps
  const point = new THREE.Vector3()
  const target = new THREE.Vector3()
  let running: Running | null = null

  /** Puts the player on its feet at the use's spot, facing the object's point. */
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

  const bodyFor = (objectId: string, sex: 'male' | 'female'): ControlledBody => ({
    sex,
    blocked(action) {
      if (!deps.rootOf(objectId)) return 'object_gone'
      if (action.pose === 'relieve_sit' && !seating.has(objectId, action.seat)) return 'no_seat'
      return null
    },
    begin(action) {
      const root = deps.rootOf(objectId)
      if (!root) return false
      end()
      if (action.pose === 'relieve_sit') {
        if (!seating.sit(objectId, action.seat, 'sit')) return false
        running = { objectId, action, seated: true, time: 0, progress: 0 }
        return true
      }
      standAt(root, action)
      running = { objectId, action, seated: false, time: 0, progress: 0 }
      return true
    },
    step(time, progress) {
      if (running?.objectId !== objectId) return false
      // getting up from the seat early (a walk key) ends it
      if (running.seated && !seating.seat) {
        running = null
        return false
      }
      running.time = time
      running.progress = progress
      return true
    },
    end() {
      if (running?.objectId === objectId) end()
    },
  })

  return {
    bodyOf: (objectId, sex) => (sex ? bodyFor(objectId, sex) : null),
    get pose() {
      if (!running || running.seated) return null
      const { action, time, progress } = running
      const pose: NonNullable<RoomAvatarState['fixture']>['pose'] = action.pose === 'plunge' ? 'plunge' : 'relieve_stand'
      return { pose, time, progress }
    },
    release() {
      if (running && !running.seated) player.setWalkHeld(false)
      running = null
    },
  }
}
