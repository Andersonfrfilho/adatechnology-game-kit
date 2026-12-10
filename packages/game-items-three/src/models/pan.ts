import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A frying pan as one open shell with a long plastic handle leaving at 45 degrees; in centimetres, scale in `data/models.json` (`pan`).
 */
export const pan: ItemModelBuilder = ({ mesh, bx, lathe, G, metal, plastic, holdPart }) => G(
  mesh(lathe([[0, 0], [10.2, 0], [11, 0.8], [11, 7], [10.8, 7], [10.8, 1], [10, 0.25], [0, 0.25]], 16), metal(0x2b2b2d)),
  holdPart(mesh(bx(12.04, 2, 2.6), plastic(0x1f2022), [11.82, 7, 11.82], [0, -Math.PI / 4, 0])),
)
