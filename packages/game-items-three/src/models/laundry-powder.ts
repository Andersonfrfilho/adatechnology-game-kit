import type { ItemModelBuilder } from './builder'
import { decalMaterial } from './decal-material'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A cardboard box of washing powder: a blue box with a tear-off spout on top, and on each face a white label with a round logo and coloured bands, in metres; `data/models.json` gives the scale to metres of the item `laundry_powder`.
 */
export const laundryPowder: ItemModelBuilder = ({ mesh, cyl, bx, G, M, paper }) => {
  const white = decalMaterial(M, 0xf4f6f8)
  const orange = decalMaterial(M, 0xe3732a)
  return G(
    mesh(bx(0.16, 0.2, 0.059), paper(0x1f5fb0), [0, 0.1, 0]),
    mesh(bx(0.1, 0.02, 0.036), paper(0x5b8fd1), [0, 0.21, 0]),
    mesh(bx(0.13, 0.12, 0.0006), white, [0, 0.1, 0.02985]),
    mesh(bx(0.15, 0.03, 0.0006), orange, [0, 0.18, 0.02985]),
    mesh(bx(0.15, 0.025, 0.0006), orange, [0, 0.0225, 0.02985]),
    mesh(cyl(0.025, 0.025, 0.0006, 12), decalMaterial(M, 0xf2c230), [0, 0.1, 0.02985], [Math.PI / 2, 0, 0]),
    mesh(bx(0.13, 0.12, 0.0006), white, [0, 0.1, -0.02985]),
    mesh(bx(0.15, 0.03, 0.0006), orange, [0, 0.18, -0.02985]),
  )
}
