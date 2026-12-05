import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A banknote lying flat: green paper with a darker border, a portrait oval, a security thread and a value in each corner, in metres; `data/models.json` gives the scale to metres of the item `bill`.
 */
export const bill: ItemModelBuilder = ({ mesh, cyl, bx, G, paper }) => {
  const dark = paper(0x5f8d5a)
  const ink = paper(0x2f5a33)
  return G(
    mesh(bx(0.22, 0.0035, 0.1), paper(0xb9d6a8), [0, 0.00175, 0]),
    mesh(bx(0.2, 0.0015, 0.008), dark, [0, 0.00425, -0.04]),
    mesh(bx(0.2, 0.0015, 0.008), dark, [0, 0.00425, 0.04]),
    mesh(cyl(0.022, 0.022, 0.0015, 12), ink, [0, 0.00425, 0], [0, 0, 0], [1, 1, 1.25]),
    mesh(bx(0.004, 0.0015, 0.07), dark, [0.06, 0.00425, 0]),
    mesh(bx(0.022, 0.0015, 0.014), ink, [-0.085, 0.00425, -0.022]),
    mesh(bx(0.022, 0.0015, 0.014), ink, [0.085, 0.00425, 0.022]),
  )
}
