import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A heap of kitchen leftovers on a dark patch of mush: a banana peel, an apple core, a bone, two egg shell halves, a bread crust and green peelings; in centimetres, scale in `data/models.json` (`food_scraps`).
 */
export const foodScraps: ItemModelBuilder = ({ mesh, cyl, bx, lathe, G, food }) => G(
  mesh(cyl(7.5, 7.5, 0.8, 12), food(0x5a4426), [0, 0.4, 0]),
  mesh(bx(6.5, 0.5, 2.2), food(0xe3c94a), [-2.5, 1.05, 1], [0, 0.6, 0]),
  mesh(bx(2.5, 0.5, 2.2), food(0xc9ae38), [1.2, 1.4, 2.4], [0, 0.6, 0.5]),
  mesh(lathe([[0, 0], [1.6, 0.3], [0.8, 2.6], [1.5, 4.9], [0, 5.2]], 12), food(0xeadfb0), [3.5, 0.8, -2.5]),
  mesh(bx(0.5, 0.4, 0.5), food(0x2b1d10), [3.5, 3.4, -1.8]),
  mesh(bx(6, 0.8, 0.9), food(0xf1ead8), [-3.5, 1.2, -4], [0, 0.3, 0]),
  mesh(bx(1.4, 1.2, 1.4), food(0xf1ead8), [-6.4, 1.4, -3.4]),
  mesh(bx(1.4, 1.2, 1.4), food(0xf1ead8), [-0.7, 1.4, -4.6]),
  mesh(bx(2.4, 0.3, 2), food(0xf4f1e6), [-1, 1.0, -1], [0.2, 0.4, 0.2]),
  mesh(bx(2, 0.3, 1.6), food(0xf4f1e6), [4.5, 1.0, 3.5], [0.1, 1, 0.3]),
  mesh(bx(3.6, 1.2, 2.5), food(0xc4955a), [0.5, 1.4, 5], [0, -0.3, 0]),
  mesh(bx(2.2, 0.15, 1.2), food(0x3f8f3a), [-5, 1.0, 3], [0, 0.8, 0]),
)
