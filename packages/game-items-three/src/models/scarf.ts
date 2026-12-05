import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A knitted scarf folded into a square stack of four layers, two cream stripes on top and a row of fringe along one edge; in centimetres, scale in `data/models.json` (`scarf`).
 */
export const scarf: ItemModelBuilder = ({ mesh, bx, G, cloth }) => {
  const layers = [0, 1, 2, 3].map((index) => mesh(bx(20, 0.95, 18.4), cloth(0xb5342f), [0, 0.475 + index * 0.95, index % 2 ? -0.4 : -0.8]))
  const fringe = [-8.5, -5.1, -1.7, 1.7, 5.1, 8.5].map((x) => mesh(bx(1.2, 3.6, 1.4), cloth(0xe9dcc3), [x, 1.9, 9.3]))
  return G(
    ...layers,
    mesh(bx(20, 0.2, 2), cloth(0xf2e9d5), [0, 3.9, -4.6]),
    mesh(bx(20, 0.2, 2), cloth(0xf2e9d5), [0, 3.9, 2.4]),
    ...fringe,
  )
}
