import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A pillow bag with crimped seals at both ends and a printed band with a carrot, peas and corn on it; in centimetres, scale in `data/models.json` (`frozen_vegetables`).
 */
export const frozenVegetables: ItemModelBuilder = ({ mesh, bx, G, plastic, paper, food }) => G(
  mesh(bx(15, 2, 1.2), plastic(0xbcd6e0), [0, 1, 0]),
  mesh(bx(14.4, 16, 4.2), plastic(0xdcebf2), [0, 10, 0]),
  mesh(bx(15, 2, 1.2), plastic(0xbcd6e0), [0, 19, 0]),
  mesh(bx(11, 9, 4.6), paper(0x2e8b3e), [0, 8.5, 0]),
  mesh(bx(2.2, 3.4, 5), food(0xe8772e), [-3.5, 8.5, 0]),
  mesh(bx(2.6, 2.6, 5), food(0x7fc243), [0, 8.5, 0]),
  mesh(bx(2.2, 3, 5), food(0xf2c230), [3.5, 8.5, 0]),
)
