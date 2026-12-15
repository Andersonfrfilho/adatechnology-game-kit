import { AGE_PRESETS } from '@adatechnology/game-characters-people'

import { mannequinRowOf } from '../../src/testing'

/** The row of the mannequin area with the child of the people catalogue, as the composition layer passes it in. */
export const CHILD_PRESET = AGE_PRESETS.find((preset) => preset.id === 'child')!
export const MANNEQUIN_ROW = mannequinRowOf(CHILD_PRESET)
