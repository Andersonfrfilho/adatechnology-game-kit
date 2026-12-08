/**
 * How deep a thing goes into a material by the area it meets it with. `MaterialDef.penetration` is the energy a millimetre of the material takes from a round of the reference calibre
 * (the 9 mm the table is tuned on: 500 J through 1 mm of steel, `README` "Tuning"); the stuff resists the push on every square millimetre the thing has in it, so the same energy on a
 * smaller face goes deeper. A round keeps its face as it goes; a point or an edge is a wedge whose face grows with the depth (a knife's tip, an axe's bevel), so the energy concentrated on
 * its first millimetres takes it deep where a blunt face of the same energy stops.
 */
export const PENETRATION_REFERENCE = {
  /** The calibre (mm) whose face `MaterialDef.penetration` is measured on. */
  caliberMm: 9,
} as const

/** The face a thing meets a material with, leading. */
export type ContactShape =
  /** A round face of this calibre (a bullet, a rod end on). */
  | { readonly lead: 'round'; readonly caliberMm: number }
  /** A point (a knife's tip): a blade `thicknessMm` thick whose two edges meet at `angleDeg`. */
  | { readonly lead: 'point'; readonly thicknessMm: number; readonly angleDeg: number }
  /** An edge (an axe's, a cleaver's): `lengthMm` of it meeting the stuff, its two faces at `angleDeg` (the bevel). */
  | { readonly lead: 'edge'; readonly lengthMm: number; readonly angleDeg: number }

export type ContactDepthParams = {
  /** Joules the thing meets the material with. */
  readonly energy: number
  /** The material's `penetration` (J per mm for the reference calibre). */
  readonly penetration: number
  readonly shape: ContactShape
  /** How much more readily this kind of contact parts the stuff than a round does (`MaterialDef.damageScale.slash` for an edge or a point; default 1). */
  readonly cut?: number
}

const referenceArea = (): number => Math.PI * (PENETRATION_REFERENCE.caliberMm / 2) ** 2

/** Square millimetres of the wedge's face for every millimetre it is in: a point's triangle (its width times the blade's thickness, halved), an edge's bevel along its length. */
const wedgeGrowth = (shape: Exclude<ContactShape, { lead: 'round' }>): number => {
  const half = Math.tan((shape.angleDeg * Math.PI) / 360)
  return shape.lead === 'point' ? shape.thicknessMm * half : 2 * shape.lengthMm * half
}

/**
 * Millimetres the thing goes into the material: a round face spends `penetration` scaled by its area for every millimetre; a wedge, whose face grows as `k x`, spends
 * `penetration / A_ref * k x` at depth `x`, so `energy = penetration * k * d² / (2 A_ref)`.
 */
export function contactDepthMm({ energy, penetration, shape, cut = 1 }: ContactDepthParams): number {
  if (energy <= 0 || cut <= 0) return 0
  const resistance = Math.max(1e-9, penetration) / (referenceArea() * cut)
  if (shape.lead === 'round') return energy / (resistance * Math.PI * (shape.caliberMm / 2) ** 2)
  return Math.sqrt((2 * energy) / (resistance * Math.max(1e-9, wedgeGrowth(shape))))
}
