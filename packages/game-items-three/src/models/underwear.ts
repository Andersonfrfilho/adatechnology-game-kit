import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A pair of briefs folded flat: the folded body, a wide waistband along one edge and a stripe on top; in centimetres, scale in `data/models.json` (`underwear`).
 */
export const underwear: ItemModelBuilder = ({ mesh, bx, G, cloth }) => G(
  mesh(bx(11.6, 2.6, 9.8), cloth(0xe9e4da), [0, 1.5, 0.1]),
  mesh(bx(12, 3, 2.2), cloth(0x3a7bd5), [0, 1.5, -3.9]),
  mesh(bx(3, 0.2, 7), cloth(0xb7b0a2), [0, 2.9, 1]),
)
