import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A rectangular pillow with rounded edges (a bevelled slab) and an embroidered stripe on top; in centimetres, scale in `data/models.json` (`pillow`).
 */
export const pillow: ItemModelBuilder = ({ mesh, bx, extrude, G, cloth }) => G(
  mesh(extrude([[-19.5, -8.5], [19.5, -8.5], [19.5, 8.5], [-19.5, 8.5]], 5.8, 3), cloth(0xf3efe4), [0, 0, 0], [-Math.PI / 2, 0, 0]),
  mesh(bx(24, 0.2, 2), cloth(0x4a76b8), [0, 8.9, 0]),
)
