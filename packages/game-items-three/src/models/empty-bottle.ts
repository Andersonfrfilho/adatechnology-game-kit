import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * An empty clear plastic bottle drawn as a two-wall shell, so you see it is hollow, with its blue cap on; in centimetres, scale in `data/models.json` (`empty_bottle`).
 */
export const emptyBottle: ItemModelBuilder = ({ mesh, cyl, lathe, G, glass, plastic }) => G(
  mesh(lathe([[0, 0.4], [2.9, 0], [3.5, 1.5], [3.5, 15.5], [1.5, 21], [1.5, 22.6], [1.35, 22.6], [1.35, 21], [3.35, 15.5], [3.35, 1.7], [0, 0.6]], 16), glass(0xcfe8f0, 0.35)),
  mesh(cyl(1.9, 1.9, 2.4, 12), plastic(0x2f6fd0), [0, 23.8, 0]),
)
