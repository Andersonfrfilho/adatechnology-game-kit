import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A round bowl as one open shell on a foot ring, with a blue band inside the rim; in centimetres, scale in `data/models.json` (`bowl`).
 */
export const bowl: ItemModelBuilder = ({ mesh, lathe, G, plastic, paper }) => G(
  mesh(lathe([[0, 0.1], [3.8, 0.1], [4, 0], [4.8, 0], [6.4, 1.8], [7.2, 4.2], [7.5, 7], [7.2, 7], [6.9, 4.4], [6.1, 2.4], [0, 0.6]], 16), plastic(0xf4efe4)),
  mesh(lathe([[7.005, 6.617], [6.866, 5.417]], 16), paper(0x2f5d9a)),
)
