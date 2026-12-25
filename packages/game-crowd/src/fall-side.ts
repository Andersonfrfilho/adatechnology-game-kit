import { skeleton } from '@adatechnology/game-characters'

import { SALT, unit } from './identity'

/** The side a limp body lies on, in the body's own frame: the knockouts of `game-characters` (`KNOCKOUT_CLIPS`; there is no forward one). */
export const FALL_SIDE = { back: 0, left: 1, right: 2 } as const

/** The names of the sides, by their number (`store.fallSide`). */
export const FALL_SIDES = ['back', 'left', 'right'] as const satisfies readonly (keyof typeof FALL_SIDE)[]

/** Design value, no source: below this speed (m/s) the motion of a body does not say where it falls, its identity does. */
const FALL_MOTION = 0.5

/**
 * The side (`FALL_SIDE`) a body moving at `(wx, wz)` in the world, turned `yaw`, falls to (`knockoutSideOf`): its identity's when it barely moves or goes forward. The crowd asks once, when the
 * body goes down (`store.fallSide`) or dies (`Corpse.side`); whoever draws it reads the answer.
 */
export const fallSideOf = (wx: number, wz: number, yaw: number, identity: number): number => {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  // the world motion in the body's frame (the inverse of the place's turn: x = c x' - s z', z = s x' + c z'); +z its front, +x its left
  const bx = c * wx - s * wz
  const bz = s * wx + c * wz
  const drawn = unit(identity, 0, SALT.FALL_SIDE)
  if (Math.hypot(bx, bz) < FALL_MOTION) return Math.min(2, Math.floor(drawn * 3))
  if (bz > 0 && bz >= Math.abs(bx)) return drawn < 0.5 ? FALL_SIDE.left : FALL_SIDE.right
  return FALL_SIDE[skeleton.knockoutSideOf([bx, bz])]
}
