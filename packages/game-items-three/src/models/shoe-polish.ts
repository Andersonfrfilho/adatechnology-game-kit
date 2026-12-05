import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A round tin of shoe polish: a black base, a gold lid and a raised black badge on it, in metres; `data/models.json` gives the scale to metres of the item `shoe_polish`.
 */
export const shoePolish: ItemModelBuilder = ({ mesh, cyl, G, metal }) => G(
  mesh(cyl(0.03, 0.03, 0.018, 16), metal(0x1b1b1d), [0, 0.009, 0]),
  mesh(cyl(0.03, 0.03, 0.0105, 16), metal(0xc9a227), [0, 0.02325, 0]),
  mesh(cyl(0.018, 0.018, 0.0015, 16), metal(0x1b1b1d), [0, 0.02925, 0]),
)
