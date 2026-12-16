import { AGE_PRESETS } from '@adatechnology/game-characters-people'

import { mannequinGridOf, mannequinRowOf } from '../../src/testing'

/** The row of the mannequin area with the child of the people catalogue, as the composition layer passes it in. */
export const CHILD_PRESET = AGE_PRESETS.find((preset) => preset.id === 'child')!
export const MANNEQUIN_ROW = mannequinRowOf(CHILD_PRESET)
/** Every body of every group once: the extremes and the middle of height, age, fat and muscle (the current row among them). The body tests run on it. */
export const GRID_ROW = mannequinGridOf(CHILD_PRESET)
/** The grid bodies the current row does not have: the ones the groups added. */
export const GRID_ADDED = GRID_ROW.filter((body) => !MANNEQUIN_ROW.some((entry) => entry.id === body.id))
