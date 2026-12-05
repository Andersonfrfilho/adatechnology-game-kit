import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A fork, a spoon and a knife lying side by side, held by a paper napkin band; in centimetres, scale in `data/models.json` (`cutlery`).
 */
export const cutlery: ItemModelBuilder = ({ mesh, cyl, bx, G, metal, wood, paper }) => {
  const steel = metal(0xc9ced4)
  const forkTines = [-0.9, -0.3, 0.3, 0.9].map((offset) => mesh(bx(5.1, 0.3, 0.4), steel, [7.45, 1.5, -2.8 + offset]))
  return G(
    mesh(bx(12.5, 0.3, 0.9), steel, [-3.75, 1.5, -2.8]),
    mesh(bx(2.4, 0.3, 2.4), steel, [3.7, 1.5, -2.8]),
    ...forkTines,
    mesh(bx(13, 0.3, 0.9), steel, [-3.5, 1.5, 0]),
    mesh(cyl(1, 1, 0.3, 12), steel, [6.5, 1.5, 0], [0, 0, 0], [3.5, 1, 1.4]),
    mesh(bx(9.5, 0.5, 1.2), wood(0x3b2a1e), [-5.25, 1.5, 2.8]),
    mesh(bx(10.5, 0.15, 2), steel, [4.75, 1.5, 2.6]),
    mesh(bx(9.5, 0.35, 0.4), steel, [4.75, 1.5, 3.8]),
    mesh(bx(3, 3, 8), paper(0x4a7fb0), [-1, 1.5, 0]),
  )
}
