import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A hardcover notebook: two covers around the pages, a glued spine, an elastic band and a label; in centimetres, scale in `data/models.json` (`notebook`).
 */
export const notebook: ItemModelBuilder = ({ mesh, bx, G, paper, cloth }) => G(
  mesh(bx(14.8, 0.25, 20.6), paper(0x1f4e79), [0.2, 0.325, 0]),
  mesh(bx(14.2, 1.3, 20.2), paper(0xf6f3e8), [0.2, 1, 0]),
  mesh(bx(14.8, 0.25, 20.6), paper(0x1f4e79), [0.2, 1.675, 0]),
  mesh(bx(1.2, 2, 21), paper(0x14304d), [-6.9, 1, 0]),
  mesh(bx(0.8, 2, 21.2), cloth(0x9c2a2a), [5.5, 1, 0]),
  mesh(bx(5, 0.2, 5), paper(0xf6f1e4), [-2.5, 1.9, -4]),
)
