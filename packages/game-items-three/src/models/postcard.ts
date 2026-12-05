import type { ItemModelBuilder } from './builder'
import { decalMaterial } from './decal-material'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A postcard lying flat, address side up: a stamp in the corner, address lines and the divider, in metres; `data/models.json` gives the scale to metres of the item `postcard`.
 */
export const postcard: ItemModelBuilder = ({ mesh, bx, G, M, paper }) => {
  const ink = decalMaterial(M, 0x555a60)
  return G(
    mesh(bx(0.15, 0.002, 0.1), paper(0xf4efe2), [0, 0.001, 0]),
    mesh(bx(0.002, 0.001, 0.08), ink, [0.0, 0.0025, 0]),
    mesh(bx(0.018, 0.001, 0.022), decalMaterial(M, 0xc4452f), [0.055, 0.0025, -0.032]),
    mesh(bx(0.055, 0.001, 0.004), ink, [0.03, 0.0025, 0.0]),
    mesh(bx(0.055, 0.001, 0.004), ink, [0.03, 0.0025, 0.014]),
    mesh(bx(0.045, 0.001, 0.004), ink, [0.025, 0.0025, 0.028]),
    mesh(bx(0.055, 0.001, 0.05), decalMaterial(M, 0x5b9bd1), [-0.035, 0.0025, 0]),
  )
}
