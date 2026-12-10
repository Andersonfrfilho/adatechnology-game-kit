import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A round wireless charging pad: a black body, a rubber disc on top and a small green indicator on the rim; in centimetres, scale in `data/models.json` (`phone_charger`).
 */
export const phoneCharger: ItemModelBuilder = ({ mesh, cyl, bx, G, plastic }) => G(
  mesh(cyl(3, 3, 1.6, 16), plastic(0x1f2022), [0, 0.8, 0]),
  mesh(cyl(2.7, 2.7, 0.4, 16), plastic(0x3b3d40), [0, 1.8, 0]),
  mesh(bx(0.8, 0.15, 0.2), plastic(0x3fd16a), [0, 1.675, 2.85]),
)
