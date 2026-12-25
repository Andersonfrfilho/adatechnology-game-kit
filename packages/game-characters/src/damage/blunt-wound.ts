/**
 * What a blunt blow leaves on the skin. Flesh over flesh gives way and bleeds under the skin: a bruise. Over bone near the surface (the skull) the skin is crushed between the two and splits: a short ragged
 * cut that bleeds, with the bruise around it (the laceration of a blow, against the clean edge of a blade).
 */
export type BluntBlow = {
  /** Energy it lands with, joules. */
  readonly energy: number
  /** Radius of the face that strikes, metres: a round of the same area. */
  readonly face: number
  /** The bone is right under the skin there. */
  readonly onBone: boolean
}
export type BluntWound = {
  /** Radius of the bruise, metres; 0 for a blow too light to leave one. */
  readonly bruise: number
  /** Half the length of the split in the skin, metres; null: it held. */
  readonly split: number | null
}

/** CHOSEN: the energies a bruise starts at and is whole at, joules; how much wider than the face it spreads then. */
const BRUISE = { from: 5, full: 60, spread: 1.5 } as const
/** CHOSEN: the energy the skin over bone splits at, joules, and the split's half length as a share of the face's radius, more with the energy up to a limit. */
const SPLIT = { from: 20, share: 0.45, perJoule: 1 / 120, most: 0.8 } as const

export const bluntWoundOf = ({ energy, face, onBone }: BluntBlow): BluntWound => {
  const hard = Math.min(1, Math.max(0, (energy - BRUISE.from) / (BRUISE.full - BRUISE.from)))
  return {
    bruise: hard > 0 ? face * (1 + (BRUISE.spread - 1) * hard) : 0,
    split: onBone && energy >= SPLIT.from ? face * Math.min(SPLIT.most, SPLIT.share + SPLIT.perJoule * (energy - SPLIT.from)) : null,
  }
}
