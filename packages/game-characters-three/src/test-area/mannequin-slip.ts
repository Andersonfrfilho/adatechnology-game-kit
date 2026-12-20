import { skeleton as pure } from '@adatechnology/game-characters'

/**
 * The lateral slip of a body that dodges a punch (owner, 2026-12-20: "a esquiva lateral começa na preparação do golpe, não no impacto"): the trunk bends to the outside of the fist, the head going off the
 * line, from the body's reading of the blow (`pure.slipWeightOf`: its reaction after the blow's set-up) to the contact, held while the fist passes and back after. The staged duel's own dodge is the
 * pelvis and the legs, which the fighter's stance holds in place (its feet stay planted), so the head leaves the line by the trunk: lumbar and thoracic lateral flexion, on top of whatever the body plays.
 */

/** The lateral flexion of the trunk at the full slip (degrees, shared by the lumbar and the thoracic joint: each has 15 either way). */
export const SLIP_LEAN = 18

/** A slip begun: to which side of the body (+1 its left), when the blow's set-up was seen (the mode's clock, seconds), the seconds from it to the contact, and what the body reads with. */
export type Slip = { readonly side: 1 | -1; readonly since: number; readonly toContact: number; readonly reading: pure.DefenceReading }

export type SlipLayer = {
  /** Lays the slip of `slip` at the clock `now` on `shown`; answers how much of it shows (0 to 1). */
  lay(shown: Float64Array, slip: Slip, now: number): number
}

export const createSlipLayer = (skeleton: pure.Skeleton): SlipLayer => {
  const lumbar = pure.poseSlot(skeleton, 'lumbar', 'lateralFlexion')
  const thoracic = pure.poseSlot(skeleton, 'thoracic', 'lateralFlexion')
  return {
    lay(shown, slip, now) {
      const weight = pure.slipWeightOf(slip.reading, slip.toContact, now - slip.since)
      if (weight <= 0) return 0
      shown[lumbar] = shown[lumbar]! + (slip.side * SLIP_LEAN * weight) / 2
      shown[thoracic] = shown[thoracic]! + (slip.side * SLIP_LEAN * weight) / 2
      return weight
    },
  }
}

/** The side of its body a body slips to against a fist of the player's `hand`: the outside of it. The bodies face each other, the player's left is the body's right. */
export const slipSideOf = (hand: 'L' | 'R'): 1 | -1 => (hand === 'L' ? -1 : 1)
