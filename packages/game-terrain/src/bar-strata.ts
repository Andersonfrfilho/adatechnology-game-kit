import type { TerrainProfile } from './types'

/** The index of the first stratum of a profile that has bars, or -1: a number, so asking allocates nothing. */
export function barStratumIndex(profile: TerrainProfile): number {
  for (let at = 0; at < profile.strata.length; at++) if (profile.strata[at]!.reinforcement) return at
  return -1
}

/** The depth a hole must reach for the bars of stratum `at` to show: their cover under the strata above them. */
export function barCoverDepth(profile: TerrainProfile, at: number): number {
  let cover = profile.strata[at]!.reinforcement!.cover
  for (let above = 0; above < at; above++) cover += profile.strata[above]!.thickness
  return cover
}
