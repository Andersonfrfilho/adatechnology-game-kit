import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A thin straight stick tapering to a tip, with a knot and a pale cut at the thick end, in metres; `data/models.json` gives the scale to metres of the item `stick`.
 */
export const stick: ItemModelBuilder = ({ mesh, cyl, G, wood }) => {
  const bark = wood(0x7a5a38)
  return G(
    mesh(cyl(0.0035, 0.006, 0.4, 12), bark, [0, 0, 0], [0, 0, Math.PI / 2]),
    mesh(cyl(0.0058, 0.0058, 0.0015, 12), wood(0xd2b08a), [0.2008, 0, 0], [0, 0, Math.PI / 2]),
    mesh(cyl(0.002, 0.0025, 0.004, 6), bark, [-0.05, 0.004, 0]),
  )
}
