import hullLevels from './data/hull-levels.json'

/**
 * The floating area (m2) a hull of each fleet model may keep (`VehicleCollidersOptions.hullLevel`, design 10.3): every piece of the model is divided by itself down to it, so changing a
 * piece changes only that piece's hulls. Written per model by `UPDATE_HULL_LEVELS=1` (game-vehicles-three `tests/vehicle-hulls-levels.test.ts`) as the least level whose hulls stay a
 * share under the model's ceiling; a model whose pieces grow past the ceiling at its level fails the fleet's hull test until its level is written again.
 */
const HULL_LEVEL: Readonly<Record<string, number>> = hullLevels

/** The hull level of a fleet model by its id; undefined for an id that has none. */
export const fleetHullLevelOf = (id: string): number | undefined => HULL_LEVEL[id]
