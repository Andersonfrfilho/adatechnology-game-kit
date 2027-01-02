import type { KNOCKOUT_CLIPS } from './falls'

/**
 * Where a rise leaves the body, in the frame it fell in (+x its left, +z its front): metres on the floor from where it stood, and how far it has turned about the vertical (radians, as a yaw).
 * A body that turns over on the floor does not stand up where it fell, nor facing the way it did.
 */
export type RiseExit = { readonly x: number; readonly z: number; readonly turn: number }

/**
 * The exit of each rise from a knockout (`KNOCKOUT_CLIPS`), read from the last frame of the clip on the adult of `knockoutRiseSecondsOf` and rounded to the centimetre: what a rule that owns
 * the body's place (the crowd) reads without solving the clip, which takes seconds. `tests/skeleton-rise-exit.test.ts` solves the clips and fails when this is no longer where they end. Other
 * adults end within 10 cm of it (their proportions).
 */
export const KNOCKOUT_RISE_EXITS: Readonly<Record<keyof typeof KNOCKOUT_CLIPS, RiseExit>> = {
  back: { x: 0.48, z: -0.21, turn: Math.PI },
  left: { x: 0.16, z: 0.22, turn: Math.PI / 2 },
  right: { x: -0.16, z: 0.22, turn: -Math.PI / 2 },
}
