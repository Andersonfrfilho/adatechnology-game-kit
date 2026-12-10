import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A square carton with the pizza printed on it as raised layers (crust, cheese, toppings), each step a millimetre or two; in centimetres, scale in `data/models.json` (`frozen_pizza`).
 */
export const frozenPizza: ItemModelBuilder = ({ mesh, cyl, bx, G, paper, food }) => {
  const pepperoni = food(0xa5282c)
  const toppings = ([[-5, -4], [4, -6], [6, 3], [-3, 5], [0, 0.5]] as const).map(([x, z]) => mesh(cyl(1.4, 1.4, 3, 8), pepperoni, [x, 1.5, z]))
  const peppers = ([[-7, 1], [2, -9], [-1, 8]] as const).map(([x, z]) => mesh(bx(1.6, 3, 1), food(0x3f8f3a), [x, 1.5, z]))
  return G(
    mesh(bx(30, 2.4, 30), paper(0x2a6f97), [0, 1.5, 0]),
    mesh(cyl(12, 12, 2.8, 12), food(0xe8b84a), [0, 1.5, 0]),
    ...toppings,
    ...peppers,
  )
}
