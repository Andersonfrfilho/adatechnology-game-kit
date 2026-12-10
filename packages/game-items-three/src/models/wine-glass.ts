import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A wine glass in two thin glass shells welded at the stem: a round foot with a thin stem, and a bowl that is hollow and open at the rim, in metres; `data/models.json` gives the scale to metres of the item `wine_glass`.
 */
export const wineGlass: ItemModelBuilder = ({ mesh, lathe, G, glass, holdPart }) => {
  const foot: Array<[number, number]> = [[0, 0], [0.03, 0], [0.03, 0.003], [0.005, 0.01], [0.004, 0.084]]
  const bowl: Array<[number, number]> = [[0.004, 0.08], [0.02, 0.1], [0.035, 0.135], [0.03, 0.2], [0.0285, 0.2], [0.033, 0.135], [0.019, 0.1], [0, 0.095]]
  return G(holdPart(mesh(lathe(foot, 12), glass(0xdcecf4, 0.45))), mesh(lathe(bowl, 12), glass(0xdcecf4, 0.45)))
}
