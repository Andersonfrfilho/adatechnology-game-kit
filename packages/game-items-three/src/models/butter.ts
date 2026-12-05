import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A stick of butter with both ends bare and a printed paper wrapper around the middle; in centimetres, scale in `data/models.json` (`butter`).
 */
export const butter: ItemModelBuilder = ({ mesh, bx, G, food, paper }) => G(
  mesh(bx(10, 3.2, 5.2), food(0xf3d96b), [0, 2, 0]),
  mesh(bx(6, 3.6, 5.7), paper(0xf4f1e8), [0, 2, 0]),
  mesh(bx(3.6, 4, 6), paper(0xc0392b), [0, 2, 0]),
)
