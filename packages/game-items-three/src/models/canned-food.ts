import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A steel tin with a printed paper label and a pull tab, in centimetres; `data/models.json` gives the scale to metres of the item `canned_food`.
 */
export const cannedFood: ItemModelBuilder = ({ mesh, cyl, bx, G, metal, paper }) => G(
  mesh(cyl(3.4, 3.4, 10.2, 12), metal(0xb8bcc2)),
  mesh(cyl(3.75, 3.75, 0.3, 12), metal(0x8d9096), [0, 5.25, 0]),
  mesh(cyl(3.75, 3.75, 0.3, 12), metal(0x8d9096), [0, -5.25, 0]),
  mesh(cyl(3.55, 3.55, 6.2, 12), paper(0x3f7d3a)),
  mesh(cyl(3.7, 3.7, 0.7, 12), paper(0xf1e7c8), [0, 2.4, 0]),
  mesh(cyl(3.7, 3.7, 0.7, 12), paper(0xf1e7c8), [0, -2.4, 0]),
  mesh(bx(3.2, 2.4, 0.5), paper(0xe4a62b), [0, 0, 3.5]),
  mesh(bx(2.4, 0.2, 1.2), metal(0xaeb2b8), [0, 5.5, 0]),
)
