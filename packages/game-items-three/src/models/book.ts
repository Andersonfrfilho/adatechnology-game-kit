import type { ItemModelBuilder } from './builder'
import { decalMaterial } from './decal-material'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A closed hardback book: two red covers hanging a little past a block of cream pages, a spine on the left and a gold title plate on the front, in metres; `data/models.json` gives the scale to metres of the item `book`.
 */
export const book: ItemModelBuilder = ({ mesh, bx, G, M, paper, cloth }) => {
  const cover = cloth(0x8e2b2b)
  return G(
    mesh(bx(0.142, 0.21, 0.025), paper(0xf1ead2), [-0.001, 0, 0]),
    mesh(bx(0.147, 0.22, 0.002), cover, [0.0015, 0, 0.0135]),
    mesh(bx(0.147, 0.22, 0.002), cover, [0.0015, 0, -0.0135]),
    mesh(bx(0.003, 0.22, 0.029), cloth(0x7a2323), [-0.0735, 0, 0]),
    mesh(bx(0.08, 0.03, 0.0006), decalMaterial(M, 0xd9b84a), [0, 0.05, 0.0148]),
    mesh(bx(0.05, 0.006, 0.0006), decalMaterial(M, 0xd9b84a), [0, 0.01, 0.0148]),
  )
}
