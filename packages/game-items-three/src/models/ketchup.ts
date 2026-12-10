import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A red squeeze bottle with a printed label, a screw cap and a pointed nozzle; in centimetres, scale in `data/models.json` (`ketchup`).
 */
export const ketchup: ItemModelBuilder = ({ mesh, cyl, lathe, G, plastic, paper }) => G(
  mesh(lathe([[0, 0], [2.3, 0], [2.7, 0.7], [2.7, 13], [2.4, 14.6], [1.7, 15.8], [1.7, 16.4], [0, 16.4]], 12), plastic(0xb71c1c)),
  mesh(cyl(2.85, 2.85, 8, 12), paper(0xf6f1e4), [0, 7, 0]),
  mesh(cyl(3, 3, 3, 12), paper(0xd62828), [0, 7, 0]),
  mesh(cyl(1.9, 1.9, 2.4, 12), plastic(0xf2f2f2), [0, 17.6, 0]),
  mesh(cyl(0.6, 1, 1.2, 8), plastic(0xb71c1c), [0, 19.4, 0]),
)
