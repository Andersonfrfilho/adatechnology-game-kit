import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A bundle of four steel barbecue skewers lying side by side, each with a round thumb grip, tied with a red strap, in metres; `data/models.json` gives the scale to metres of the item `skewers`.
 */
export const skewers: ItemModelBuilder = ({ mesh, cyl, bx, G, metal, cloth }) => {
  const steel = metal(0xc0c4c8)
  const grip = metal(0x9a9ea4)
  const rows = [-0.04, -0.0133, 0.0133, 0.04]
  return G(
    ...rows.map((z) => mesh(cyl(0.0025, 0.0025, 0.295, 8), steel, [0.0025, 0.01, z], [0, 0, Math.PI / 2])),
    ...rows.map((z) => mesh(cyl(0.01, 0.01, 0.003, 12), grip, [-0.1485, 0.01, z], [0, 0, Math.PI / 2])),
    mesh(bx(0.006, 0.0085, 0.085), cloth(0xb23a2e), [0.04, 0.01, 0]),
  )
}
