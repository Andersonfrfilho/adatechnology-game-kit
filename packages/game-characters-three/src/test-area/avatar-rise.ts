import { carriedPlace, riseCarryOf } from './street-settle'
import type { RiseCarry } from './street-settle'

/**
 * The player's body on its feet again where its getting up left it (owner, 2026-12-21: after getting up the body slid back about 20 cm in 0.2 s to where it fell). Measured
 * (`tests/mannequin-avatar-rise.test.ts`): the getting up ends with the pelvis about 0.2 m from the room's player, carried there by the clip's root, and the cross-fade into the standing pose
 * (whose root has none) drew it back onto the player. The street's walkers had the same (`street-settle.ts`) and the same answer: the clip's root and the player's place do not both move. The
 * root goes into the place (the room walks the player where the body rose: `MannequinAvatarOptions.rose`) and the body is drawn where it rose until the player is there (or, held by something in
 * the way, glides to it in `RISE_CARRY_SECONDS`).
 */

/** Where the body stood up (world x and z): its pelvis as drawn on the floor's last frame less the pelvis of the standing reference, both in the frame of the root (`root` the room's place and yaw). */
export const risenPlaceOf = (
  position: Float64Array,
  reference: Float64Array,
  pelvis: number,
  root: { readonly x: number; readonly z: number; readonly yaw: number },
): readonly [number, number] => {
  const x = position[pelvis * 3]! - reference[pelvis * 3]!
  const z = position[pelvis * 3 + 2]! - reference[pelvis * 3 + 2]!
  const c = Math.cos(root.yaw)
  const s = Math.sin(root.yaw)
  return [root.x + x * c + z * s, root.z - x * s + z * c]
}

/** The body up from the floor: what it carries from where it rose (null once it is on the player's place). */
export type AvatarRise = {
  /**
   * The body stood up this frame (`posed` still its last frame on the floor): where it rose (world x and z), its root's travel taken out of `poses` (the pose and the one the cross-fade starts from)
   * so the standing pose comes in at the root, not from the floor's place.
   */
  rose(position: Float64Array, reference: Float64Array, pelvis: number, root: { readonly x: number; readonly z: number; readonly yaw: number }, poses: readonly Float64Array[]): readonly [number, number]
  /** How far to draw the body off its root this frame (the root's frame, x and z), or null: it is on the player's place. */
  shift(root: { readonly x: number; readonly z: number; readonly yaw: number }, dt: number): readonly [number, number] | null
}

export const createAvatarRise = (): AvatarRise => {
  let carry: RiseCarry | null = null
  return {
    rose(position, reference, pelvis, root, poses) {
      const at = risenPlaceOf(position, reference, pelvis, root)
      for (const pose of poses) {
        pose[0] = 0
        pose[2] = 0
      }
      carry = riseCarryOf(at[0], at[1], root.x, root.z)
      return at
    },
    shift(root, dt) {
      if (!carry) return null
      const at = carriedPlace(carry, root.x, root.z, dt)
      if (!at) {
        carry = null
        return null
      }
      const dx = at[0] - root.x
      const dz = at[1] - root.z
      const c = Math.cos(root.yaw)
      const s = Math.sin(root.yaw)
      return [dx * c - dz * s, dx * s + dz * c]
    },
  }
}
