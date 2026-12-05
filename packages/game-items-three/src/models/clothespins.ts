import type { ItemModelBuilder } from './builder'
import { decalMaterial } from './decal-material'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A cardboard box of wooden clothespins with a printed label, three of them standing up out of the top, each with its two jaws and a steel spring, in metres; `data/models.json` gives the scale to metres of the item `clothespins`.
 */
export const clothespins: ItemModelBuilder = ({ mesh, cyl, bx, G, M, paper, wood, metal }) => {
  const peg = wood(0xd2a86a)
  const spring = metal(0x9a9ea4)
  return G(
    mesh(bx(0.12, 0.05, 0.0394), paper(0xc9a46a), [0, 0.025, 0]),
    mesh(bx(0.08, 0.03, 0.0006), decalMaterial(M, 0xf4f0e0), [0, 0.025, 0.02]),
    ...[-0.04, 0, 0.04].flatMap((x) => [
      mesh(bx(0.0045, 0.07, 0.007), peg, [x - 0.0025, 0.065, 0]),
      mesh(bx(0.0045, 0.07, 0.007), peg, [x + 0.0025, 0.065, 0]),
      mesh(cyl(0.003, 0.003, 0.012, 6), spring, [x, 0.088, 0], [0, 0, Math.PI / 2]),
    ]),
  )
}
