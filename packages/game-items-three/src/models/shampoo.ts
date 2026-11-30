import type { ItemModelBuilder } from './registry'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A plastic shampoo bottle with an oval section and a flip-top cap, in decimetres; `data/models.json` gives the scale to metres of the item `shampoo`.
 */
export const shampoo: ItemModelBuilder = ({ mesh, cyl, lathe, G, plastic, paper }) => {
  const oval = [1, 1, 0.667] as const
  const body = mesh(lathe([[0, -1], [0.24, -1], [0.28, -0.94], [0.28, 0.42], [0.25, 0.55], [0.15, 0.62], [0.15, 0.66], [0, 0.66]], 14), plastic(0x4a8ad0), [0, 0, 0], [0, 0, 0], oval)
  const label = mesh(cyl(0.3, 0.3, 0.8, 16), paper(0xf2f5f8), [0, -0.35, 0], [0, 0, 0], oval)
  const cap = mesh(cyl(0.17, 0.17, 0.28, 12), plastic(0xf0f0f0), [0, 0.8, 0], [0, 0, 0], oval)
  const lid = mesh(cyl(0.12, 0.17, 0.06, 12), plastic(0xe2e2e2), [0, 0.97, 0], [0, 0, 0], oval)
  return G(body, label, cap, lid)
}
