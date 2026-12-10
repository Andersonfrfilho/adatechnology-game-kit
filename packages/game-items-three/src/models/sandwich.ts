import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A square sandwich: two slices of bread with ham, cheese and lettuce hanging out at the edges, in metres; `data/models.json` gives the scale to metres of the item `sandwich`.
 */
export const sandwich: ItemModelBuilder = ({ mesh, bx, G, food }) => G(
  mesh(bx(0.114, 0.013, 0.114), food(0xd9a95f), [0, 0.0065, 0]),
  mesh(bx(0.12, 0.007, 0.12), food(0xe39a95), [0, 0.0165, 0]),
  mesh(bx(0.118, 0.005, 0.118), food(0xf2c230), [0, 0.0225, 0]),
  mesh(bx(0.12, 0.006, 0.12), food(0x6fae3d), [0, 0.028, 0]),
  mesh(bx(0.114, 0.019, 0.114), food(0xd9a95f), [0, 0.0405, 0]),
)
