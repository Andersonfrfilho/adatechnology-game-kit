/**
 * A thing the hand sets down at a point (a pot on a burner, rubbish into a bin) stands on its base, as it stands when it is laid in the room (`spawn`: the
 * drawn pose turned about the vertical): what the hand kept of the grip (a pan held by its handle hangs 45° from the wrist) is let go, its heading is kept.
 * Set down in the pose of the hand, the pan landed on the grate on its rim and stayed leaning (docs/checklist-ajustes.md §10.1).
 */
import type { Quat } from '@adatechnology/game-contracts'

/** Under this, the projection of an axis on the ground is too short to give a heading (the axis stands almost straight up or down). */
const LEVEL_AXIS = 0.2

/** Rotates the unit axis `axis` by `q`. */
const rotate = (q: Quat, axis: readonly [number, number, number]): [number, number, number] => {
  const [x, y, z, w] = q
  const [vx, vy, vz] = axis
  const tx = 2 * (y * vz - z * vy)
  const ty = 2 * (z * vx - x * vz)
  const tz = 2 * (x * vy - y * vx)
  return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)]
}

/**
 * The rotation a thing held as `held` is set down with: upright, turned about the vertical by the heading it had in the hand. The heading is that of its
 * forward (+z) on the ground, or of its side (+x) when the forward points almost straight up or down (a pan held up by its handle).
 */
export function setDownRotation(held: Quat): Quat {
  const forward = rotate(held, [0, 0, 1])
  const side = rotate(held, [1, 0, 0])
  const yaw = Math.hypot(forward[0], forward[2]) >= LEVEL_AXIS ? Math.atan2(forward[0], forward[2]) : Math.atan2(-side[2], side[0])
  return [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]
}
