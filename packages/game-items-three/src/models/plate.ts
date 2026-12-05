import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A dinner plate as one shell: a foot ring, a recessed floor and a sloping rim with a blue band on it; in centimetres, scale in `data/models.json` (`plate`).
 */
export const plate: ItemModelBuilder = ({ mesh, lathe, G, plastic, paper }) => G(
  mesh(lathe([[0, 0.1], [7, 0.1], [7.2, 0], [8, 0], [8.2, 0.2], [11, 1.4], [12.5, 3], [12.3, 3], [10.8, 1.7], [8.5, 0.4], [0, 0.35]], 16), plastic(0xf4f4f0)),
  mesh(lathe([[11.9, 2.85], [11.15, 2.2]], 16), paper(0x2f5d9a)),
)
