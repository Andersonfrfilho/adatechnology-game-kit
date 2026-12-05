import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A paper bag of flour standing up, folded shut at the top, with a printed band; in centimetres, `data/models.json` gives the scale of the item `flour`.
 */
export const flour: ItemModelBuilder = ({ mesh, bx, G, paper }) => G(
  mesh(bx(10, 18, 5.4), paper(0xf2efe6), [0, 9, 0]),
  mesh(bx(10, 4, 1.4), paper(0xe4ddca), [0, 20, 0]),
  mesh(bx(8, 7, 5.7), paper(0xc0392b), [0, 8.5, 0]),
  mesh(bx(8.4, 1.2, 6), paper(0xe3b341), [0, 6, 0]),
  mesh(bx(8.4, 1.2, 6), paper(0xe3b341), [0, 11, 0]),
)
