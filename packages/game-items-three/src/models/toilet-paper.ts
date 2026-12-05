import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A roll of paper wound on a cardboard core, hollow through the middle, the core a little taller than the paper; in centimetres, scale in `data/models.json` (`toilet_paper`).
 */
export const toiletPaper: ItemModelBuilder = ({ mesh, lathe, G, paper }) => G(
  mesh(lathe([[1.9, 0.1], [5.5, 0.1], [5.5, 9.9], [1.9, 9.9], [1.9, 0.1]], 16), paper(0xf8f8f4)),
  mesh(lathe([[1.6, 0], [2, 0], [2, 10], [1.6, 10], [1.6, 0]], 12), paper(0xb08a5a)),
)
