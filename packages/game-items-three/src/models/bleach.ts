import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A one-litre bleach jug, wide and shallow, with a printed label, a screw cap and a grip on the back of the shoulder; in centimetres, scale in `data/models.json` (`bleach`).
 */
export const bleach: ItemModelBuilder = ({ mesh, cyl, bx, lathe, G, plastic, paper }) => {
  const jug = G(
    mesh(lathe([[0, 0], [4.2, 0], [4.7, 0.8], [4.7, 19], [4.3, 22], [2.6, 25.5], [2.3, 26.6], [0, 26.6]], 12), plastic(0xf4f7f7)),
    mesh(cyl(5, 5, 12, 12), paper(0x2a5db0), [0, 9, 0]),
    mesh(cyl(2.6, 2.6, 3.4, 12), plastic(0x2a5db0), [0, 28.3, 0]),
  )
  jug.scale.set(1, 1, 0.62)
  return G(
    jug,
    mesh(bx(2.4, 6, 0.9), plastic(0xf4f7f7), [0, 19, 4.45]),
    mesh(bx(2.4, 1, 2.4), plastic(0xf4f7f7), [0, 22.3, 3.8]),
    mesh(bx(2.4, 1, 2.4), plastic(0xf4f7f7), [0, 16.2, 3.8]),
  )
}
