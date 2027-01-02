import { it } from 'vitest'

import { KICK, SHOVE, struckRising } from './helpers/player-rising'

/**
 * The player struck and shoved while it gets up (owner, 2026-12-23: "quando a pessoa está subindo ele não tem interação com golpes"): the blow of a body about lands on the body as it is drawn, takes the health it
 * takes standing, and is answered: with the hips low the player goes back down, with them up it answers on its feet. Nothing jumps, the view neither.
 */
it.each((['first', 'third'] as const).flatMap((camera) => [KICK, SHOVE].map((blow) => [blow, camera] as const)))('the player getting up takes the %s, %s person', async (blow, camera) => struckRising(blow, camera, [0.3, 0.6, 0.76, 0.85]), 600_000)
