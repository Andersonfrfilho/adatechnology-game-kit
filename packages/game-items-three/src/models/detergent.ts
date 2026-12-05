import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A dish detergent bottle, oval in section, with a printed label, a cap and a nozzle; in centimetres, scale in `data/models.json` (`detergent`).
 */
export const detergent: ItemModelBuilder = ({ mesh, cyl, lathe, G, plastic, paper }) => {
  const bottle = G(
    mesh(lathe([[0, 0], [2.85, 0], [3.35, 0.8], [3.35, 15], [2.85, 18.5], [1.8, 20.5], [1.8, 21], [0, 21]], 12), plastic(0x6ad0a0)),
    mesh(cyl(3.5, 3.5, 9, 12), paper(0xf6f6f6), [0, 8.5, 0]),
    mesh(cyl(1.95, 1.95, 2.4, 12), plastic(0xf2f2f2), [0, 22.2, 0]),
    mesh(cyl(0.6, 0.9, 1.6, 8), plastic(0x2f6fd0), [0, 24.2, 0]),
  )
  bottle.scale.set(1, 1, 5 / 7)
  return bottle
}
