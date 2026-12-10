// The bow's draw on its own: a leaf of the types, so `charge.ts` reads it without `types.ts` (which reaches `attachments.ts` → `fire.ts` → `charge.ts`).
/**
 * A bow's draw: the most force (N) on the string through the draw, and the share of it the cams of a compound bow take off at full draw (0 for a recurve, a longbow or a slingshot). The
 * round leaves with the energy the draw stored, less what moves the limbs, the string and the cams (`bowLaunchSpeed`): the bow, not the calibre, sets how fast it goes.
 */
export interface BowDraw {
  readonly peakN: number
  readonly letOff: number
  /** The power stroke (m): how far the string goes from where it rests to full draw (0.52 m for a 28-inch draw with a 7-inch brace height). */
  readonly strokeM: number
  /**
   * The energy the draw stores, as a share of `peakN` × `strokeM`: the area under the force-draw curve. About half for a recurve, whose force grows near straight with the draw; more for
   * a compound, whose cams reach the peak early and hold it through most of the draw.
   */
  readonly storage: number
  /** The share of the stored energy the round leaves with (dynamic efficiency): the rest moves the limbs, the string and the cams. */
  readonly efficiency: number
}
