import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A clear glass tumbler, open on top: a thick floor and a wall that flares toward the rim; in centimetres, scale in `data/models.json` (`cup`).
 */
export const cup: ItemModelBuilder = ({ mesh, cyl, lathe, G, glass }) => G(
  mesh(cyl(2.7, 2.7, 1, 16), glass(0xbcd9e2, 0.55), [0, 0.5, 0]),
  mesh(lathe([[2.7, 1], [4, 9], [3.85, 9], [2.6, 1], [2.7, 1]], 16), glass(0xd7ecf2, 0.4)),
)
