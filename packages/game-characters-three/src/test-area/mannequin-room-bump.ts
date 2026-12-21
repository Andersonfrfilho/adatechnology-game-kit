import { skeleton as pure } from '@adatechnology/game-characters'
import { PEDESTRIAN_DEFAULTS } from '@adatechnology/game-crowd'

/**
 * The player's bump against the bodies about of the play mode (owner, 2026-12-21: "somente na multidão que o esbarrão funciona; na sala normal, quando abre, não"): the room stops the player at
 * the bodies' separation (`blockedBy` of `mannequin-play.ts`), so walking or running into one used to be a wall and nothing else. This reads the contacts the way the street's flow does
 * (`createPedestrianFlow` of game-crowd: a new touch bumps once, the pair is touching until it is `releaseGap` apart, `pairCooldown` s between two bumps of the same pair) and hands each to the
 * SDK's rule (`pure.bumpOf`): the same shoulder, jolt, stumble or fall as a walker of the street, both bodies answering. No three.js, no state of the mode: the mode calls `step` each frame and
 * plays the two reactions it gets back.
 */

/** A body about as the bump reads it: its id, where it stands (world x, z; `yaw` its turn, the front (sin yaw, cos yaw)) and its mass (kg). */
export type RoomBumpBody = { readonly id: string; readonly x: number; readonly z: number; readonly yaw: number; readonly mass: number }
/** The player as the bump reads it: where it stands and where its body faces (the avatar's turn, not the view's), and its mass. */
export type RoomBumpPlayer = { readonly x: number; readonly z: number; readonly yaw: number; readonly mass: number }
/** A bump of the frame: the body `id` and the SDK's answer (`a` the player, `b` the body). */
export type RoomBump = { readonly id: string; readonly bump: pure.Bump }

export type RoomBumper = {
  /** One frame: the player (null: no body played) and the bodies that can be bumped now; the bumps that happened. */
  step(dt: number, player: RoomBumpPlayer | null, bodies: readonly RoomBumpBody[]): RoomBump[]
  /** Forgets the speeds and the contacts (the mode left, the bodies laid again). */
  reset(): void
}

/** How fast the speed read off the player follows its own (1/s), and how fast the speed the bump reads falls once it slows (1/s): the street's (`mannequin-street.ts`), for the same reason. */
export const ROOM_BUMP_SPEED_FOLLOW = 10
export const ROOM_BUMP_IMPACT_FALL = 2
/** A move of the player faster than this (m/s) is a jump of its place (the room put it somewhere), not a speed it bumps with. */
const TELEPORT_SPEED = 15
/** A body sees a contact coming when the other is within this angle of its front (radians): the street's for the player. */
const PREPARED_WITHIN = Math.PI / 3

const preparedOf = (yaw: number, x: number, z: number, ox: number, oz: number): boolean => {
  const bearing = Math.atan2(ox - x, oz - z) - yaw
  return Math.abs(Math.atan2(Math.sin(bearing), Math.cos(bearing))) < PREPARED_WITHIN
}

/**
 * The bumps of the player against the bodies about. `separation` is how near the room lets the player's place come to a body's (metres): a touch is that plus the flow's `touch`, plus the
 * player's move of the frame (the room stops a move short of the body, up to a step of it).
 */
export const createRoomBumper = (separation: number, numbers = PEDESTRIAN_DEFAULTS): RoomBumper => {
  let last: { x: number; z: number } | null = null
  let velocity: [number, number] = [0, 0]
  let impact: [number, number] = [0, 0]
  let time = 0
  const bodiesBefore = new Map<string, { x: number; z: number }>()
  const touching = new Set<string>()
  const touched = new Map<string, number>()
  return {
    step(dt, player, bodies) {
      time += dt
      const made: RoomBump[] = []
      if (!player || dt <= 0) {
        last = null
        return made
      }
      const measured: [number, number] = last ? [(player.x - last.x) / dt, (player.z - last.z) / dt] : [0, 0]
      if (Math.hypot(measured[0], measured[1]) > TELEPORT_SPEED) {
        // put somewhere else (the room's `look`, a reset): no speed to bump with
        velocity = [0, 0]
        impact = [0, 0]
      } else if (last) {
        const k = 1 - Math.exp(-dt * ROOM_BUMP_SPEED_FOLLOW)
        velocity = [velocity[0] + (measured[0] - velocity[0]) * k, velocity[1] + (measured[1] - velocity[1]) * k]
        const slowing = Math.hypot(velocity[0], velocity[1]) < Math.hypot(impact[0], impact[1])
        const ki = 1 - Math.exp(-dt * (slowing ? ROOM_BUMP_IMPACT_FALL : ROOM_BUMP_SPEED_FOLLOW))
        impact = [impact[0] + (velocity[0] - impact[0]) * ki, impact[1] + (velocity[1] - impact[1]) * ki]
      }
      last = { x: player.x, z: player.z }
      const reach = separation + numbers.touch + Math.min(Math.hypot(velocity[0], velocity[1]) * dt, separation / 2)
      for (const body of bodies) {
        const before = bodiesBefore.get(body.id)
        bodiesBefore.set(body.id, { x: body.x, z: body.z })
        const d = Math.hypot(body.x - player.x, body.z - player.z)
        if (d >= reach) {
          if (d > reach + numbers.releaseGap) touching.delete(body.id)
          continue
        }
        const fresh = !touching.has(body.id)
        touching.add(body.id)
        const at = touched.get(body.id)
        if (!fresh || (at !== undefined && time - at < numbers.pairCooldown)) continue
        touched.set(body.id, time)
        const moved: readonly [number, number] = before ? [(body.x - before.x) / dt, (body.z - before.z) / dt] : [0, 0]
        const bodyVelocity: readonly [number, number] = Math.hypot(moved[0], moved[1]) > TELEPORT_SPEED ? [0, 0] : moved
        made.push({
          id: body.id,
          bump: pure.bumpOf(
            { place: [player.x, player.z], velocity: impact, yaw: player.yaw, mass: player.mass, prepared: preparedOf(player.yaw, player.x, player.z, body.x, body.z) },
            { place: [body.x, body.z], velocity: bodyVelocity, yaw: body.yaw, mass: body.mass, prepared: preparedOf(body.yaw, body.x, body.z, player.x, player.z) },
          ),
        })
      }
      return made
    },
    reset() {
      last = null
      velocity = [0, 0]
      impact = [0, 0]
      bodiesBefore.clear()
      touching.clear()
      touched.clear()
    },
  }
}
