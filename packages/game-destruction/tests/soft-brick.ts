import { MATERIALS } from '../src'
import type { MaterialDef } from '../src'

const { hits: _hits, ...brick } = MATERIALS.find((material) => material.id === 'brick')!

/**
 * Brick with no shot value of its own (`hits.ballistic.unitJoules`): the default `CHIP_ENERGY`. For the tests of what a unit does once it comes out (crater,
 * fragments, gap, what loses its bearing), where shots are only the means; how many rounds a real brick takes is `brick-loophole.test.ts`.
 */
export const SOFT_BRICK: MaterialDef[] = [brick]
