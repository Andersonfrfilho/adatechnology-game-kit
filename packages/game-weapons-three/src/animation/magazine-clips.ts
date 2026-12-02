import type { AnimationEventSpec } from '@adatechnology/game-contracts'
import type { ModelParts } from '../models/types'
import { cue, feedTrip, move, sound } from './clip-builder'
import type { Tween } from './clip-builder'

/** The magazine goes out, drops away, and a new one rises into the well: the page's `magSwap`, which takes 0.82 s. */
export const MAGAZINE_SWAP_SECONDS = 0.82
/** The new magazine starts to rise here (the `magazine_in` stage). */
export const MAGAZINE_IN_AT = 0.45

/** How far (in drops) from its well the new magazine is when the hand starts to put it in: a hand's reach, not the whole way the old one fell. */
export const MAGAZINE_INSERT_FROM = 1

export function magazineSwap(parts: ModelParts, start: number): { tweens: Tween[]; events: AnimationEventSpec[]; end: number } {
  const direction = parts.magDir || -1
  const drop = parts.magDrop || 0.15
  return {
    tweens: [
      move('mag', 'y', start, 0.16, 0, direction * drop * 0.6),
      // the old one is gone at 0.16 (it falls); the new one is in the hand below the well when it is put in
      move('mag', 'y', start + MAGAZINE_IN_AT, 0, direction * drop * 0.6, direction * drop * MAGAZINE_INSERT_FROM),
      move('mag', 'y', start + MAGAZINE_IN_AT, 0.3, direction * drop * MAGAZINE_INSERT_FROM, 0),
    ],
    events: [sound(start, 'mag_release'), cue(start + 0.16, 'drop_magazine', { up: direction > 0 }), sound(start + 0.16, 'mag_out'), sound(start + MAGAZINE_IN_AT, 'mag_insert'), sound(start + MAGAZINE_IN_AT + 0.3, 'mag_seat'), ...feedTrip(start + 0.16, start + 0.3, start + MAGAZINE_IN_AT, start + MAGAZINE_SWAP_SECONDS)],
    end: start + MAGAZINE_SWAP_SECONDS,
  }
}
