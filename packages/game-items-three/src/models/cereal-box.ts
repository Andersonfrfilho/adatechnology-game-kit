import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A cereal carton with a printed front: title band and a bowl of cereal, each layer 1.5 to 2 mm proud of the one under it; in centimetres, scale in `data/models.json` (`cereal_box`).
 */
export const cerealBox: ItemModelBuilder = ({ mesh, cyl, bx, G, paper, food, plastic }) => G(
  mesh(bx(20, 30, 7), paper(0xe8a33b), [0, 15, 0]),
  mesh(bx(17, 24, 7.3), paper(0x2e6fb5), [0, 14, 0]),
  mesh(bx(14, 4, 7.6), paper(0xfff3cf), [0, 23.5, 0]),
  mesh(cyl(4.2, 4.2, 7.6, 12), plastic(0xf5f5f5), [0, 14, 0], [Math.PI / 2, 0, 0]),
  mesh(cyl(3.2, 3.2, 8, 12), food(0x8a5a2b), [0, 14.6, 0], [Math.PI / 2, 0, 0]),
)
