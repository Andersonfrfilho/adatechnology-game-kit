import { asLid } from '../opening'

import type { ItemModelBuilder } from './builder'
import { decalMaterial } from './decal-material'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A spice jar: a thin hollow glass shell with the spice showing inside, a paper label and a red shaker cap, in metres; `data/models.json` gives the scale to metres of the item `seasoning`.
 */
export const seasoning: ItemModelBuilder = ({ mesh, cyl, lathe, G, glass, food, M, plastic }) => {
  const shell: Array<[number, number]> = [[0, 0], [0.0245, 0], [0.0245, 0.074], [0.02, 0.082], [0.02, 0.086], [0.0185, 0.086], [0.0185, 0.082], [0.023, 0.074], [0.023, 0.004], [0, 0.004]]
  return G(
    mesh(lathe(shell, 12), glass(0xe8f0f2, 0.35)),
    mesh(cyl(0.02, 0.02, 0.064, 8), food(0xc8501e), [0, 0.04, 0]),
    mesh(cyl(0.025, 0.025, 0.04, 12), decalMaterial(M, 0xf1e7c8), [0, 0.04, 0]),
    asLid(mesh(cyl(0.025, 0.025, 0.018, 12), plastic(0xb22a22), [0, 0.091, 0])),
  )
}
