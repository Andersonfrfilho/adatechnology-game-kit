import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * It draws in the units of the builder; `data/models.json` gives the scale to metres of the item `police_baton`.
 * A side-handle baton (a tonfa): the shaft along x, the handle standing out of its side at x = -1.35 (the short end beyond it, the long arm the other way) down to its knob.
 * The handle is the bar the fist closes on (`holdPart`): the drawing says where the hand goes, not the grip code.
 */
export const policeBaton: ItemModelBuilder = ({ mesh, cyl, G, plastic, metal, holdPart }) => {
  const R = Math.PI / 2
  const black = plastic(0x1b1c1d)
  return G(
    mesh(cyl(0.2, 0.2, 4.8, 8), black, [0, 0, 0], [0, 0, R]),
    mesh(cyl(0.225, 0.225, 0.3, 8), metal(0x3a3d40), [2.35, 0, 0], [0, 0, R]),
    mesh(cyl(0.225, 0.225, 0.3, 8), metal(0x3a3d40), [-2.35, 0, 0], [0, 0, R]),
    holdPart(mesh(cyl(0.12, 0.12, 0.6, 8), black, [-1.35, -0.36, 0])),
    mesh(cyl(0.16, 0.16, 0.115, 8), plastic(0x2a2c2e), [-1.35, -0.7175, 0]),
    mesh(cyl(0.145, 0.145, 0.06, 8), plastic(0x3a3d40), [-1.35, -0.2, 0]),
    mesh(cyl(0.145, 0.145, 0.06, 8), plastic(0x3a3d40), [-1.35, -0.32, 0]),
    mesh(cyl(0.145, 0.145, 0.06, 8), plastic(0x3a3d40), [-1.35, -0.44, 0]),
  )
}
