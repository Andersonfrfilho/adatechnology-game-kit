import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A tree branch lying down: bark tapering toward a thin end, two knots and a pale cut at the thick end, in metres; `data/models.json` gives the scale to metres of the item `branch`.
 */
export const branch: ItemModelBuilder = ({ mesh, cyl, G, wood }) => {
  const bark = wood(0x6b4a2e)
  return G(
    mesh(cyl(0.01, 0.015, 0.6, 12), bark, [0, 0, 0], [0, 0, Math.PI / 2]),
    mesh(cyl(0.0148, 0.0148, 0.003, 12), wood(0xc9a374), [0.3015, 0, 0], [0, 0, Math.PI / 2]),
    mesh(cyl(0.005, 0.006, 0.01, 6), bark, [0.1, 0.01, 0]),
    mesh(cyl(0.005, 0.006, 0.01, 6), bark, [-0.12, 0, 0.01], [Math.PI / 2, 0, 0]),
  )
}
