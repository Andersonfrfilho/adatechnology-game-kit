/**
 * The body stepping up to what a use reaches for (the stream of a tap at a sink), as the hand that opens a door walks to its handle (`door-open.ts`): it walks toward
 * the point until it stands at it or the object stops it (the counter), and turns the eye to it. Then the arm reaches the rest.
 */
import type * as THREE_NS from 'three'
import type { Vec3 } from '@adatechnology/game-contracts'

import { inEyeFrame } from './hand-item-use'
import type { Player } from './player'

/** Metres a second the body steps up to a sink: a slow walk. */
export const STEP_TOWARD_SPEED = 0.9
/** Closer than this, on the floor plane, the body is where it reaches from (the hand is over the point). */
const ARRIVED = 0.3
/** Share of a step the body must still move for the walk to go on: less, and the object stops it. */
const BLOCKED_SHARE = 0.2
/** How fast the eye turns to the point, per second. */
const TURN_RATE = 8

export interface StepTowardDeps {
  readonly player: Player
  readonly camera: THREE_NS.Camera
  /** The body's own eye (the avatar's head), where hand uses are keyed from: in third person the camera is behind the body. */
  readonly avatar?: () => { eye?(out?: THREE_NS.Vector3): THREE_NS.Vector3 } | null
}

/** One step toward the world `point`; answers true once the body stands at it or cannot get closer. */
export type StepToward = (point: Vec3, dt: number) => boolean

/** What the room's body lends the item uses (`RoomItemsDeps`): the body's eye, a world point in that eye's frame, and the step toward a point. */
export function roomBodyOf(deps: StepTowardDeps): { eye(): Vec3; eyeFrame(point: Vec3): Vec3; stepToward: StepToward } {
  const { player, camera } = deps
  const at = camera.position.clone()
  const eye = (): Vec3 => {
    const body = deps.avatar?.()
    if (body?.eye) body.eye(at)
    else at.copy(camera.position)
    return [at.x, at.y, at.z]
  }
  return { eye, eyeFrame: (point) => inEyeFrame(point, eye(), player.yaw), stepToward: createStepToward(deps) }
}

export function createStepToward({ player, camera }: StepTowardDeps): StepToward {
  return (point, dt) => {
    const dx = point[0] - player.x
    const dz = point[2] - player.z
    const flat = Math.hypot(dx, dz)
    const eyeY = camera.position.y
    const yaw = Math.atan2(-dx, -dz)
    const pitch = Math.atan2(point[1] - eyeY, Math.max(flat, 1e-3))
    const dYaw = Math.atan2(Math.sin(yaw - player.yaw), Math.cos(yaw - player.yaw))
    const k = Math.min(1, dt * TURN_RATE)
    player.setPose([player.x, eyeY, player.z], player.yaw + dYaw * k, player.pitch + (pitch - player.pitch) * k)
    if (flat < ARRIVED) return true
    const go = Math.min(flat - ARRIVED, STEP_TOWARD_SPEED * dt)
    if (go < 1e-4) return true
    const [x0, z0] = [player.x, player.z]
    player.moveBy((dx / flat) * go, (dz / flat) * go)
    return Math.hypot(player.x - x0, player.z - z0) < go * BLOCKED_SHARE
  }
}
