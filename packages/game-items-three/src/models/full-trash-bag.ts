import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A full rubbish bag: a black bulging bag that sags at the bottom, its neck gathered, tied with a red twist tie and ending in two ears, in metres; `data/models.json` gives the scale to metres of the item `full_trash_bag`.
 */
export const fullTrashBag: ItemModelBuilder = ({ mesh, cyl, bx, lathe, G, M, plastic }) => {
  const film = M(0x1c1d1f, 'plastic', { roughness: 0.35 })
  const body = lathe([[0, 0], [0.1, 0], [0.15, 0.04], [0.175, 0.14], [0.17, 0.26], [0.13, 0.35], [0.07, 0.41], [0.03, 0.44], [0, 0.44]], 12)
  return G(
    mesh(body, film, [0, 0, 0], [0, 0, 0], [1, 1, 0.714]),
    mesh(cyl(0.022, 0.03, 0.05, 8), film, [0, 0.455, 0]),
    mesh(cyl(0.032, 0.032, 0.008, 8), plastic(0xb23a2e), [0, 0.455, 0]),
    mesh(bx(0.012, 0.04, 0.006), film, [-0.014, 0.48, 0]),
    mesh(bx(0.012, 0.04, 0.006), film, [0.014, 0.48, 0]),
  )
}
