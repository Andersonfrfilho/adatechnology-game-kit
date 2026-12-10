/** How far under the eye a hand can take the thing it holds standing (m): the arm hangs from the shoulder, so what the use takes lower than this is reached bending down. */
export const HAND_USE_STANDING_REACH = 0.75

/** True when the use takes the thing lower than the standing arm reaches: the body stoops while it plays, so the hand gets to the floor (shoes pulled onto the feet). */
export const handUseStoops = (use: { readonly keys: ReadonlyArray<{ readonly position: readonly [number, number, number] }> }): boolean => use.keys.some((key) => key.position[1] < -HAND_USE_STANDING_REACH)
