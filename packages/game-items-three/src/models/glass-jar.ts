import { asLid } from '../opening'

import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * An empty glass jar with straight shoulders and a gold screw lid: one thin hollow glass shell, in metres; `data/models.json` gives the scale to metres of the item `glass_jar`.
 */
export const glassJar: ItemModelBuilder = ({ mesh, cyl, lathe, G, glass, metal }) => {
  const shell: Array<[number, number]> = [[0, 0], [0.038, 0], [0.04, 0.004], [0.04, 0.085], [0.036, 0.093], [0.036, 0.1], [0.0345, 0.1], [0.0345, 0.093], [0.0385, 0.085], [0.0385, 0.006], [0, 0.006]]
  return G(
    mesh(lathe(shell, 12), glass(0xcfe6ee, 0.4)),
    asLid(mesh(cyl(0.04, 0.04, 0.014, 12), metal(0xc9a227), [0, 0.103, 0])),
  )
}
