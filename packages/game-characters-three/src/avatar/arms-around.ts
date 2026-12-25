import type { skeleton as pure } from '@adatechnology/game-characters'

/** The bodies near an avatar's arms: the first `count()` of `bodies` as they stand this frame (asked once a frame; the list is kept and filled again). */
export type ArmsAround = { readonly bodies: readonly pure.ClearanceBody[]; count(): number }
