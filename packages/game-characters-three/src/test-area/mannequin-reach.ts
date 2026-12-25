import { FACING_ANGLE, facingIndexOf } from '../avatar/mannequin-play-logic'

type Place = { readonly x: number; readonly z: number }

/**
 * How far to a side of the way the player looks a body in reach is still struck when no body is in front, degrees (owner: with somebody in reach a blow always lands). In the third person the camera is 0.9 m
 * to the side: with the crosshair on a body half a metre away the player looks 60 degrees past it. Past 90 the body is behind.
 */
export const AIM_ROUND = 90

/**
 * The body a blow of the player goes to: the nearest within `reach` metres and `angle` radians of the way it looks (`facingIndexOf`); with none there, the one in reach nearest to that way, up to `round`
 * degrees. -1 with nobody in reach. The room's yaw: 0 looks down -z.
 */
export const reachIndexOf = (player: Place & { readonly yaw: number }, bodies: readonly Place[], reach: number, angle = FACING_ANGLE, round = AIM_ROUND): number => {
  const ahead = facingIndexOf(player, bodies, reach, angle)
  if (ahead >= 0) return ahead
  const ax = -Math.sin(player.yaw), az = -Math.cos(player.yaw)
  let best = -1
  let least = Math.cos((round * Math.PI) / 180) - 1e-9
  bodies.forEach((body, i) => {
    const dx = body.x - player.x, dz = body.z - player.z
    const d = Math.hypot(dx, dz)
    if (d > reach || d < 1e-6) return
    const facing = (dx * ax + dz * az) / d
    if (facing < least || (best >= 0 && facing === least)) return
    least = facing
    best = i
  })
  return best
}

/** Turns the line of an aim (`eye` and `look`, world, in place) round the player at `at` by `turn` radians: the height it passes at stays, its way goes to the body struck. */
export const turnAim = (eye: Float64Array, look: Float64Array, at: Place, turn: number): void => {
  const c = Math.cos(turn), s = Math.sin(turn)
  const ex = eye[0]! - at.x, ez = eye[2]! - at.z
  eye[0] = at.x + ex * c + ez * s
  eye[2] = at.z - ex * s + ez * c
  const lx = look[0]!, lz = look[2]!
  look[0] = lx * c + lz * s
  look[2] = -lx * s + lz * c
}
