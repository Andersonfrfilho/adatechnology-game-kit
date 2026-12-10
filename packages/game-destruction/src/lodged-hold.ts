import type { DestructionEvent, Quat, Vec3 } from './types'

/**
 * A thing lodged in a part (an arrow or a bolt in a wall, a knife in a door, a nail): held by the stuff of `part` of `object` round `point` (world space, where its
 * point sits inside the part), and by nothing else. It is not glued to the wall: when what held it leaves, it falls.
 */
export interface LodgedHold {
  readonly object: string
  readonly part: string
  readonly point: Vec3
}

/** Speed (m/s) a lodged thing leaves at when what held it is knocked out round it: the push of the stuff that went, away from where it went. */
export const LODGED_RELEASE_SPEED = 1.5

/** Whether `point` lies inside the box of `center`, `size` (in the axes turned by `rotation`). */
function insideBox(point: Vec3, center: Vec3, size: Vec3, rotation: Quat): boolean {
  const [qx, qy, qz, qw] = rotation
  const dx = point[0] - center[0]
  const dy = point[1] - center[1]
  const dz = point[2] - center[2]
  // the offset turned by the rotation's inverse (conjugate): into the box's own axes
  const tx = 2 * (-qy * dz + qz * dy)
  const ty = 2 * (-qz * dx + qx * dz)
  const tz = 2 * (-qx * dy + qy * dx)
  const local = [dx + qw * tx + (-qy * tz + qz * ty), dy + qw * ty + (-qz * tx + qx * tz), dz + qw * tz + (-qx * ty + qy * tx)]
  return local.every((value, axis) => Math.abs(value) <= size[axis]! / 2)
}

/** Where the stuff that held it went from, when `event` took it away: the hold is gone. Null when the event leaves the hold as it was. */
function goneFrom(hold: LodgedHold, event: DestructionEvent): Vec3 | null {
  if (event.object !== hold.object) return null
  switch (event.type) {
    case 'fracture':
    case 'burnout':
      return event.part === hold.part ? event.point : null
    case 'collapse':
      return event.parts.includes(hold.part) ? hold.point : null
    case 'detach':
      // the part it is in came off what held it up: it goes with it, and nothing keeps it in a part on the move
      return event.parts.includes(hold.part) ? hold.point : null
    case 'stage': {
      if (event.part !== hold.part || !event.opening) return null
      const { center, radius } = event.opening
      return Math.hypot(hold.point[0] - center[0], hold.point[1] - center[1], hold.point[2] - center[2]) <= radius ? center : null
    }
    case 'chip': {
      if (event.part !== hold.part) return null
      if (event.severed) {
        const { point, normal } = event.severed
        const side = (hold.point[0] - point[0]) * normal[0] + (hold.point[1] - point[1]) * normal[1] + (hold.point[2] - point[2]) * normal[2]
        return side >= 0 ? point : null
      }
      const units = event.units ?? [{ center: event.center, size: event.size }]
      const unit = units.find((u) => insideBox(hold.point, u.center, u.size, event.rotation))
      return unit ? unit.center : null
    }
    default:
      return null
  }
}

/**
 * Whether `event` takes away the stuff that held a lodged thing, and the velocity (world, m/s) it leaves with: away from where the stuff went (`LODGED_RELEASE_SPEED`),
 * or straight down when it went from the very spot. A part broken or burnt away, a unit of a wall knocked out round it, a breach over it, a cut past it, or its part
 * falling or coming off: each lets it go. Null while it is still held.
 */
export function lodgedRelease(hold: LodgedHold, event: DestructionEvent): Vec3 | null {
  const from = goneFrom(hold, event)
  if (!from) return null
  const away: Vec3 = [hold.point[0] - from[0], hold.point[1] - from[1], hold.point[2] - from[2]]
  const length = Math.hypot(away[0], away[1], away[2])
  if (length < 1e-6) return [0, -LODGED_RELEASE_SPEED, 0]
  return [(away[0] / length) * LODGED_RELEASE_SPEED, (away[1] / length) * LODGED_RELEASE_SPEED, (away[2] / length) * LODGED_RELEASE_SPEED]
}
