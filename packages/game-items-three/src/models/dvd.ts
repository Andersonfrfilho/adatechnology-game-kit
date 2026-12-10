import type { ItemModelBuilder } from './builder'
import { decalMaterial } from './decal-material'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A DVD in its black keep case, standing: the cover sheet with a title band, a picture and a disc badge printed on the front, in metres; `data/models.json` gives the scale to metres of the item `dvd`.
 */
export const dvd: ItemModelBuilder = ({ mesh, cyl, bx, G, M, plastic }) => G(
  mesh(bx(0.135, 0.19, 0.0128), plastic(0x15171a)),
  mesh(bx(0.125, 0.18, 0.0007), decalMaterial(M, 0x1f3a6e), [0.003, 0, 0.00675]),
  mesh(bx(0.115, 0.03, 0.0005), decalMaterial(M, 0xe3b830), [0.003, 0.065, 0.00735]),
  mesh(bx(0.1, 0.08, 0.0005), decalMaterial(M, 0x8a3f2a), [0.003, -0.005, 0.00735]),
  mesh(cyl(0.012, 0.012, 0.0005, 12), decalMaterial(M, 0xd9d9d9), [0.003, -0.07, 0.00735], [Math.PI / 2, 0, 0]),
)
