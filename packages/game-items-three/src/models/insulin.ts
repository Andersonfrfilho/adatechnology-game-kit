import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * An insulin pen lying down: a dark capped end with a pocket clip, a white barrel with a window over the cartridge and a grey dose knob, in metres; `data/models.json` gives the scale to metres of the item `insulin`.
 */
export const insulin: ItemModelBuilder = ({ mesh, cyl, bx, G, plastic, glass }) => {
  const turn = [0, 0, Math.PI / 2] as const
  return G(
    mesh(cyl(0.015, 0.015, 0.05, 12), plastic(0x1f3f7a), [-0.05, 0.015, 0], turn),
    mesh(bx(0.04, 0.014, 0.004), plastic(0x1f3f7a), [-0.05, 0.033, 0]),
    mesh(cyl(0.014, 0.014, 0.07, 12), plastic(0xf2f2f0), [0.01, 0.015, 0], turn),
    mesh(cyl(0.0143, 0.0143, 0.024, 12), glass(0xd9e6f2, 0.5), [0.02, 0.015, 0], turn),
    mesh(cyl(0.012, 0.012, 0.03, 12), plastic(0x8d9298), [0.06, 0.015, 0], turn),
  )
}
