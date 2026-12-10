import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * An aluminium spray can, oval in section, with a printed label, a stripe, a cap and a button; in centimetres, scale in `data/models.json` (`deodorant`).
 */
export const deodorant: ItemModelBuilder = ({ mesh, cyl, lathe, G, metal, paper, plastic }) => {
  const can = G(
    mesh(lathe([[0, 0], [2.0, 0], [2.25, 0.4], [2.25, 9], [1.9, 10], [1.1, 10.7], [0, 10.7]], 12), metal(0xc3c7cc)),
    mesh(cyl(2.38, 2.38, 5.5, 12), paper(0x3a7bd5), [0, 5.25, 0]),
    mesh(cyl(2.5, 2.5, 1, 12), paper(0xf6f6f6), [0, 5.25, 0]),
    mesh(cyl(1.9, 2.1, 3.8, 12), plastic(0xeeeeee), [0, 12.6, 0]),
    mesh(cyl(0.7, 0.7, 0.5, 8), plastic(0x3a7bd5), [0, 14.75, 0]),
  )
  can.scale.set(1, 1, 0.8)
  return can
}
