import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A desk stapler seen from the side: a black base, a steel arm sloping down from the hinge at the back to the mouth at the front, and a small anvil, in metres; `data/models.json` gives the scale to metres of the item `stapler`.
 */
export const stapler: ItemModelBuilder = ({ mesh, bx, extrude, G, plastic, metal }) => {
  const arm = extrude([[-0.079, 0.014], [0.069, 0.022], [0.079, 0.03], [0.079, 0.036], [0, 0.05], [-0.06, 0.059], [-0.079, 0.055]], 0.034, 0.001)
  return G(
    mesh(bx(0.16, 0.012, 0.04), plastic(0x1f2124), [0, 0.006, 0]),
    mesh(arm, metal(0x6b7078), [0, 0, -0.017]),
    mesh(bx(0.03, 0.002, 0.02), metal(0xc0c4c8), [0.06, 0.013, 0]),
  )
}
