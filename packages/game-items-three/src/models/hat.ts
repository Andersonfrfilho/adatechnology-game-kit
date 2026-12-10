import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A baseball cap: an open elliptical crown shell (hollow inside) with a flat brim at the front; in centimetres, scale in `data/models.json` (`hat`).
 */
export const hat: ItemModelBuilder = ({ mesh, cyl, lathe, G, cloth }) => G(
  mesh(lathe([[11, 0], [10.5, 4.5], [7.5, 8.5], [0, 10], [0, 9.7], [7.2, 8.2], [10.2, 4.5], [10.7, 0], [11, 0]], 16), cloth(0xb3262d), [0, 0, 0], [0, 0, 0], [9 / 11, 1, 1]),
  mesh(cyl(1, 1, 0.4, 12), cloth(0x8f1d23), [9, 0.5, 0], [0, 0, 0], [7, 1, 9.5]),
)
