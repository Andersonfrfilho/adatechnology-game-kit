import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * Barbecue tongs lying on their side: two steel arms hinged at one end on a pivot and opening toward the flat gripping pads, in metres; `data/models.json` gives the scale to metres of the item `tongs`.
 */
export const tongs: ItemModelBuilder = ({ mesh, cyl, bx, G, metal }) => {
  const steel = metal(0xb8bcc2)
  const spread = 0.0555
  return G(
    mesh(bx(0.36, 0.012, 0.004), steel, [0, 0.015, 0.013], [0, -spread, 0]),
    mesh(bx(0.36, 0.012, 0.004), steel, [0, 0.015, -0.013], [0, spread, 0]),
    mesh(cyl(0.014, 0.014, 0.03, 12), metal(0x8a8e94), [-0.186, 0.015, 0]),
    mesh(bx(0.05, 0.014, 0.012), steel, [0.175, 0.015, 0.019]),
    mesh(bx(0.05, 0.014, 0.012), steel, [0.175, 0.015, -0.019]),
  )
}
