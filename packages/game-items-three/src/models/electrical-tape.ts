import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A roll of black insulating tape: a wide ring of tape around a cardboard core with an empty hole through the middle, in metres; `data/models.json` gives the scale to metres of the item `electrical_tape`.
 */
export const electricalTape: ItemModelBuilder = ({ mesh, lathe, G, plastic, paper }) => G(
  mesh(lathe([[0.016, 0], [0.035, 0], [0.035, 0.02], [0.016, 0.02], [0.016, 0]], 12), plastic(0x1a1a1c)),
  mesh(lathe([[0.012, 0.0004], [0.0165, 0.0004], [0.0165, 0.0196], [0.012, 0.0196], [0.012, 0.0004]], 12), paper(0xc9a46a)),
)
