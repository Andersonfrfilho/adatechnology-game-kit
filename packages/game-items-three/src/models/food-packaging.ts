import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A foil snack pouch standing up: a puffed red and yellow body between a flat sealed crimp at the bottom and one at the top, in metres; `data/models.json` gives the scale to metres of the item `food_packaging`.
 */
export const foodPackaging: ItemModelBuilder = ({ mesh, bx, lathe, G, M }) => {
  const flat = [1, 1, 0.533] as const
  const red = M(0xd93a2b, 'plastic', { roughness: 0.3, metalness: 0.3 })
  const yellow = M(0xf2c230, 'plastic', { roughness: 0.3, metalness: 0.3 })
  const foil = M(0xc9ccd1, 'plastic', { roughness: 0.3, metalness: 0.5 })
  return G(
    mesh(lathe([[0, 0.01], [0.04, 0.01], [0.07, 0.03], [0.075, 0.05]], 12), red, [0, 0, 0], [0, 0, 0], flat),
    mesh(lathe([[0.075, 0.05], [0.075, 0.07]], 12), yellow, [0, 0, 0], [0, 0, 0], flat),
    mesh(lathe([[0.075, 0.07], [0.07, 0.09], [0.04, 0.11], [0, 0.11]], 12), red, [0, 0, 0], [0, 0, 0], flat),
    mesh(bx(0.15, 0.01, 0.012), foil, [0, 0.005, 0]),
    mesh(bx(0.15, 0.01, 0.012), foil, [0, 0.115, 0]),
  )
}
