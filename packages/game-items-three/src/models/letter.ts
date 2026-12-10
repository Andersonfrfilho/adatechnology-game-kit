import type { ItemModelBuilder } from './builder'
import { decalMaterial } from './decal-material'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A sealed envelope lying flat: the body, the triangular flap folded over it, a stamp and an address block, in metres; `data/models.json` gives the scale to metres of the item `letter`.
 */
export const letter: ItemModelBuilder = ({ mesh, cyl, bx, G, M, paper }) => G(
  mesh(bx(0.16, 0.004, 0.1), paper(0xf1ece0), [0, 0.002, 0]),
  mesh(cyl(0.0924, 0.0924, 0.001, 3), decalMaterial(M, 0xe3dcc8), [0, 0.0045, -0.0333], [0, 0, 0], [1, 1, 0.36]),
  mesh(bx(0.018, 0.001, 0.022), decalMaterial(M, 0xb23a2e), [0.06, 0.0045, 0.02]),
  mesh(bx(0.06, 0.001, 0.004), decalMaterial(M, 0x555555), [-0.03, 0.0045, 0.02]),
  mesh(bx(0.05, 0.001, 0.004), decalMaterial(M, 0x555555), [-0.035, 0.0045, 0.032]),
)
