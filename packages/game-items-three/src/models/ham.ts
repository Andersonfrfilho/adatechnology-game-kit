import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A plastic tray of four ham slices, a little out of line, with a printed paper label on top; in centimetres, scale in `data/models.json` (`ham`).
 */
export const ham: ItemModelBuilder = ({ mesh, bx, G, food, plastic, paper }) => {
  const slice = (index: number) => mesh(bx(14.4, 0.55, 9.4), food(index % 2 ? 0xd98585 : 0xe59a9a), [index % 2 ? 0.2 : -0.2, 0.775 + index * 0.55, 0])
  return G(
    mesh(bx(15, 0.5, 10), plastic(0xe9eef2), [0, 0.25, 0]),
    slice(0),
    slice(1),
    slice(2),
    slice(3),
    mesh(bx(5, 0.3, 2.4), paper(0xc0392b), [0, 2.85, 0]),
    mesh(bx(5, 0.3, 3.7), paper(0xf6f1e4), [0, 2.85, -3.05]),
    mesh(bx(5, 0.3, 3.7), paper(0xf6f1e4), [0, 2.85, 3.05]),
  )
}
