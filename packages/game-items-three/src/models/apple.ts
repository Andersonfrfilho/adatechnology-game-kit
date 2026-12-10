import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A red apple, wider at the shoulder than at the foot, with a dimple, a stem and a leaf; in centimetres, scale in `data/models.json` (`apple`).
 */
export const apple: ItemModelBuilder = ({ mesh, cyl, bx, lathe, G, food, wood }) => G(
  mesh(lathe([[0, 0.4], [1.6, 0], [3, 0.6], [3.8, 2.2], [4, 3.9], [3.6, 5.9], [2.7, 7.2], [1.4, 7.5], [0.6, 7], [0, 6.6]], 16), food(0xc62828)),
  mesh(cyl(0.15, 0.2, 1.3, 8), wood(0x5b3a1e), [0, 7.35, 0]),
  mesh(bx(1.8, 0.12, 0.9), food(0x3f8f3a), [1.1, 7.3, 0], [0, 0, 0.3]),
)
