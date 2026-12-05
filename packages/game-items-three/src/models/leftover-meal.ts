import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A plastic food box without its lid, with a bed of rice, beans and a piece of meat heaped over the rim, in metres; `data/models.json` gives the scale to metres of the item `leftover_meal`.
 */
export const leftoverMeal: ItemModelBuilder = ({ mesh, cyl, bx, G, plastic, food }) => {
  const tray = plastic(0xdfe6ea)
  return G(
    mesh(bx(0.17, 0.004, 0.12), tray, [0, 0.002, 0]),
    mesh(bx(0.17, 0.046, 0.004), tray, [0, 0.027, 0.058]),
    mesh(bx(0.17, 0.046, 0.004), tray, [0, 0.027, -0.058]),
    mesh(bx(0.004, 0.046, 0.112), tray, [0.083, 0.027, 0]),
    mesh(bx(0.004, 0.046, 0.112), tray, [-0.083, 0.027, 0]),
    mesh(cyl(0.03, 0.045, 0.03, 10), food(0xf2ecd8), [-0.035, 0.019, 0]),
    mesh(cyl(0.032, 0.034, 0.022, 10), food(0x5a2e1a), [0.035, 0.015, -0.012]),
    mesh(cyl(0.014, 0.016, 0.014, 8), food(0x4f8f3a), [0.035, 0.029, 0.03]),
    mesh(bx(0.045, 0.02, 0.035), food(0x9b5a34), [-0.03, 0.05, 0.01]),
  )
}
