import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A small clear bag, bulging, with its neck gathered and tied in a knot with two ears, in metres; `data/models.json` gives the scale to metres of the item `plastic_bag`.
 */
export const plasticBag: ItemModelBuilder = ({ mesh, cyl, bx, lathe, G, M }) => {
  const film = M(0xe6eef2, 'plastic', { roughness: 0.3, transparent: true, opacity: 0.55 })
  const body = lathe([[0, 0], [0.03, 0], [0.046, 0.012], [0.05, 0.03], [0.045, 0.05], [0.03, 0.06], [0.014, 0.064], [0, 0.064]], 16)
  return G(
    mesh(body, film, [0, 0, 0], [0, 0, 0], [1, 1, 0.5]),
    mesh(cyl(0.012, 0.016, 0.012, 8), film, [0, 0.07, 0]),
    mesh(bx(0.01, 0.012, 0.004), film, [-0.008, 0.074, 0]),
    mesh(bx(0.01, 0.012, 0.004), film, [0.008, 0.074, 0]),
  )
}
