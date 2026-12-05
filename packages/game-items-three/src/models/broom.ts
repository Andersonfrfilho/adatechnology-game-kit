import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A push broom standing on its bristles: a wide splayed head of straw-coloured bristles under a red plastic block, a steel collar and a long wooden handle, in metres; `data/models.json` gives the scale to metres of the item `broom`.
 */
export const broom: ItemModelBuilder = ({ mesh, cyl, bx, extrude, G, wood, plastic, metal, cloth }) => {
  const bristles = extrude([[-0.15, 0], [0.15, 0], [0.13, 0.1], [-0.13, 0.1]], 0.05, 0.0015)
  return G(
    mesh(bristles, cloth(0xd9b65a), [0, 0, -0.025]),
    mesh(bx(0.26, 0.03, 0.06), plastic(0xb22a22), [0, 0.115, 0]),
    mesh(cyl(0.015, 0.015, 0.02, 12), metal(0x9a9ea4), [0, 0.14, 0]),
    mesh(cyl(0.012, 0.012, 1.19, 12), wood(0xb98c52), [0, 0.705, 0]),
  )
}
