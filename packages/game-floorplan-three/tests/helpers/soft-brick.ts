import { MATERIALS } from '@adatechnology/game-destruction'
import type { MaterialDef } from '@adatechnology/game-destruction'

const { hits: _hits, ...brick } = MATERIALS.find((material) => material.id === 'brick')!

/**
 * Brick with no shot value of its own (`hits.ballistic.unitJoules`): one rifle round takes a unit. For the tests of how a wall is drawn and stands once
 * units come out, where shots are only the means; how many rounds a real brick takes is game-destruction's `brick-loophole.test.ts`.
 */
export const SOFT_BRICK: MaterialDef[] = [brick]
