import type { CylinderContract } from '@adatechnology/game-weapons'

/** The sign of the cylinder's turn about x (the muzzle): seen from behind, 1 is clockwise and -1 counterclockwise. */
export type CylinderWay = 1 | -1

export const cylinderWayOf = (turns: CylinderContract['turns'] | undefined): CylinderWay => (turns === 'clockwise' ? 1 : -1)

/** The turn of the cylinder about its axis for `step` chambers. */
export const cylinderAngleOf = (chambers: number, step: number, way: CylinderWay): number => way * ((2 * Math.PI) / chambers) * step

/** Where chamber `index` is at rest, from +y toward +z: against the turn, so that it is at the barrel after `index` steps. */
export const chamberAngleOf = (chambers: number, index: number, way: CylinderWay): number => (-way * index * 2 * Math.PI) / chambers
