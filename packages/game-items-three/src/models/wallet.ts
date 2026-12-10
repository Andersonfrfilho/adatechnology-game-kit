import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A folded leather wallet with a stitched border, a snap button and a card sticking out of its slot; in centimetres, scale in `data/models.json` (`wallet`).
 */
export const wallet: ItemModelBuilder = ({ mesh, cyl, bx, G, cloth, metal, paper }) => {
  const thread = cloth(0xd9b77a)
  return G(
    mesh(bx(11, 1.8, 8.4), cloth(0x6b3f23), [0, 0.9, -0.3]),
    mesh(bx(5, 0.5, 2.4), paper(0xeaf0f6), [0, 0.85, 3.3]),
    mesh(bx(9.6, 0.2, 0.25), thread, [0, 1.9, -3.675]),
    mesh(bx(9.6, 0.2, 0.25), thread, [0, 1.9, 3.075]),
    mesh(bx(0.25, 0.2, 6.8), thread, [-4.675, 1.9, -0.3]),
    mesh(bx(0.25, 0.2, 6.8), thread, [4.675, 1.9, -0.3]),
    mesh(cyl(0.55, 0.55, 0.2, 8), metal(0xb8bcc2), [0, 1.9, 2]),
  )
}
