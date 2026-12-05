import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A kitchen sponge: a yellow foam block with a green scouring pad glued on top, ridged; in centimetres, scale in `data/models.json` (`sponge`).
 */
export const sponge: ItemModelBuilder = ({ mesh, bx, G, food, plastic }) => G(
  mesh(bx(10, 2, 7), food(0xe6c93a), [0, 1, 0]),
  mesh(bx(9.6, 0.8, 6.6), plastic(0x2f7a3a), [0, 2.4, 0]),
  mesh(bx(0.8, 0.2, 6.6), plastic(0x24602d), [-2.8, 2.9, 0]),
  mesh(bx(0.8, 0.2, 6.6), plastic(0x24602d), [0, 2.9, 0]),
  mesh(bx(0.8, 0.2, 6.6), plastic(0x24602d), [2.8, 2.9, 0]),
)
