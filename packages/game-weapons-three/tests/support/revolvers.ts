import { HANDGUNS } from '@adatechnology/game-weapons'

/** Every revolver with a contract, the one off the menu too (spec 032, T2.2). */
export const REVOLVERS = Object.keys(HANDGUNS).filter((id) => HANDGUNS[id]!.cylinder !== null)

/** The smallest and the largest drawing (grown 0.94 and 1.09 from the 686, `models/revolver.ts`): the sample where walking all six costs minutes. All six were run once (spec 032, evidence.md, T2.2). */
export const REVOLVER_ENDS = ['taurus_82', 'sw_model_29'] as const
