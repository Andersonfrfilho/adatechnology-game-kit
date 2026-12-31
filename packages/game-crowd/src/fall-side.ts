import { skeleton } from '@adatechnology/game-characters'

import { SALT, unit } from './identity'

/** The side a limp body lies on, in the body's own frame: the knockouts of `game-characters` (`KNOCKOUT_CLIPS`); `front`, face down, only by a fall of its own (over a low wall). */
export const FALL_SIDE = { back: 0, left: 1, right: 2, front: 3 } as const

/** The names of the sides, by their number (`store.fallSide`). */
export const FALL_SIDES = ['back', 'left', 'right', 'front'] as const satisfies readonly (keyof typeof FALL_SIDE)[]

/** What agent `i` of a store does while `rolling` is not 0: the roll of its side, or hurled. */
export const rollOf = (rolling: number, side: number): skeleton.UndeadRoll | skeleton.UndeadDrop => (rolling >= DROPS ? skeleton.UNDEAD_DROPS[rolling - DROPS]! : skeleton.UNDEAD_ROLLS[rolling === HURLED ? 'hurled' : FALL_SIDES[side]!])
/** The side (`FALL_SIDE`) a body lies on once it has gone down that way. */
export const sideOfRoll = ({ lies }: { readonly lies: 'back' | 'left' | 'right' | 'prone' }): number => FALL_SIDE[lies === 'prone' ? 'front' : lies]
/** `store.rolling` of a body that rolls, of one that is hurled, and from which on it is one switched off where it stood: `DROPS + n`, drop `n` of `skeleton.UNDEAD_DROPS`. */
export const [ROLLS, HURLED, DROPS] = [1, 2, 3] as const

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
