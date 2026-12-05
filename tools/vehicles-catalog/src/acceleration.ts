import { FLEET_ACCELERATION_SOURCES, fleetProvingSubject } from '@adatechnology/game-vehicles-fleet'

import { defaultRangeTable, expectedAcceleration } from '../../../packages/game-vehicles-proving/src/ranges'

const RATINGS = Array.from({ length: 10 }, (_, index) => index + 1)

/** The acceleration rating a model is sourced to (the nearest one to its real 0-100 km/h on the class band), or undefined where the sources say "no source" and the card's rating stays. */
export const sourcedAcceleration = (id: string): number | undefined => {
  const seconds = FLEET_ACCELERATION_SOURCES[id]?.seconds
  const subject = fleetProvingSubject(id)
  if (seconds === null || seconds === undefined || !subject) return undefined
  const distanceAt = (rating: number): number => Math.abs(expectedAcceleration(defaultRangeTable, { ...subject, stats: { ...subject.stats, acceleration: rating } }, 100) - seconds)
  return RATINGS.reduce((best, rating) => (distanceAt(rating) < distanceAt(best) ? rating : best))
}
