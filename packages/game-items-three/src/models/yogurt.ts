import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A tapered plastic tub with a printed label, a foil lid and a pull tab; in centimetres, scale in `data/models.json` (`yogurt`).
 */
export const yogurt: ItemModelBuilder = ({ mesh, cyl, bx, lathe, G, plastic, paper, metal }) => G(
  mesh(lathe([[0, 0], [2.6, 0], [3.3, 7.8], [3.5, 7.8], [3.5, 8.4], [0, 8.4]], 12), plastic(0xf0efe8)),
  mesh(cyl(3.28, 2.84, 5, 12), paper(0xd9577a), [0, 4, 0]),
  mesh(bx(2.4, 2.4, 0.4), paper(0xf6f1e4), [0, 4, 3.06]),
  mesh(cyl(3.5, 3.5, 0.4, 12), metal(0xd5d8dc), [0, 8.6, 0]),
  mesh(bx(1.4, 0.2, 1.2), metal(0xd5d8dc), [2.6, 8.9, 0]),
)
