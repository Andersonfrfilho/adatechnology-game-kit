import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A manila folder holding a stack of sheets, with a printed label and a staple on the cover; in centimetres, scale in `data/models.json` (`documents`).
 */
export const documents: ItemModelBuilder = ({ mesh, bx, G, paper, metal }) => G(
  mesh(bx(22, 0.2, 30), paper(0xd8b878), [0, 0.1, 0]),
  mesh(bx(21.2, 2.4, 29.4), paper(0xfbfbf6), [0, 1.4, 0]),
  mesh(bx(22, 0.2, 30), paper(0xd8b878), [0, 2.7, 0]),
  mesh(bx(12, 0.2, 4), paper(0xf6f1e4), [1, 2.9, 4]),
  mesh(bx(12, 0.2, 0.8), paper(0xc0392b), [1, 2.9, 8]),
  mesh(bx(1.5, 0.2, 0.4), metal(0xaeb2b8), [-8, 2.9, -13]),
)
