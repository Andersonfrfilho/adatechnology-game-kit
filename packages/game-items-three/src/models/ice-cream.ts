import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A round tapered tub of ice cream with a pale lid, a printed label and a chocolate band; in centimetres, scale in `data/models.json` (`ice_cream`).
 */
export const iceCream: ItemModelBuilder = ({ mesh, cyl, lathe, G, plastic, paper }) => G(
  mesh(lathe([[0, 0], [5.5, 0], [6.4, 9], [6.5, 9], [6.5, 9.4], [0, 9.4]], 16), plastic(0xf3f0e6)),
  mesh(cyl(6.5, 6.5, 0.6, 16), plastic(0xe9d6c0), [0, 9.7, 0]),
  mesh(cyl(6.45, 5.85, 6, 16), paper(0xe85d8a), [0, 4.5, 0]),
  mesh(cyl(6.55, 6.4, 1.5, 16), paper(0x6b4226), [0, 5.75, 0]),
)
