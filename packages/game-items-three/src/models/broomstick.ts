import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A broom handle: a long round wooden pole with a steel ferrule on the bottom and a darker cap on the top, in metres; `data/models.json` gives the scale to metres of the item `broomstick`.
 */
export const broomstick: ItemModelBuilder = ({ mesh, cyl, G, wood, metal }) => G(
  mesh(cyl(0.0135, 0.0135, 1.176, 12), wood(0xb98c52), [0, 0.6, 0]),
  mesh(cyl(0.015, 0.015, 0.03, 12), metal(0x9a9ea4), [0, 0.015, 0]),
  mesh(cyl(0.015, 0.015, 0.03, 12), wood(0x7a5632), [0, 1.185, 0]),
)
