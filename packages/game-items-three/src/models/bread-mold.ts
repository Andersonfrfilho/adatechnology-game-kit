import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A slice of bread gone bad: a brown crust, a pale crumb on top and patches of green, blue-grey and white mould, in metres; `data/models.json` gives the scale to metres of the item `bread_mold`.
 */
export const breadMold: ItemModelBuilder = ({ mesh, cyl, bx, G, food }) => G(
  mesh(bx(0.08, 0.016, 0.06), food(0x9a6a34), [0, 0.008, 0]),
  mesh(bx(0.072, 0.003, 0.052), food(0xe6d3a8), [0, 0.0175, 0]),
  mesh(cyl(0.014, 0.014, 0.001, 8), food(0x5f8a4e), [-0.016, 0.0195, -0.008]),
  mesh(cyl(0.009, 0.009, 0.001, 8), food(0x44625a), [0.012, 0.0195, 0.01]),
  mesh(cyl(0.011, 0.011, 0.001, 8), food(0xc7d3bf), [0.02, 0.0195, -0.012]),
  mesh(cyl(0.007, 0.007, 0.001, 8), food(0x6f9a58), [-0.02, 0.0195, 0.014]),
)
