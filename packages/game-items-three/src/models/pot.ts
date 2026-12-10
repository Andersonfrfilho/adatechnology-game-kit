import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * It draws in the units of the builder; `data/models.json` gives the scale to metres of the item `pot`.
 * The pot is a shell of 1.5 mm steel with a floor and a lid that is a cap over it, so it has an inside; the handles are riveted lugs on the wall.
 */
export const pot: ItemModelBuilder = ({ mesh, bx, cyl, lathe, G, metal, plastic }) => {
  const steel = metal(0x9fa3a8)
  const darker = metal(0x8a8e93)
  const body: Array<[number, number]> = [[0, -7.5], [11.4, -7.5], [12.16, 4.2], [12.5, 4.2], [12.5, 5], [11.95, 5], [11.15, -7.35], [0, -7.35]]
  const lid: Array<[number, number]> = [[12.2, 5], [12.2, 5.7], [4, 6.8], [0, 6.8], [0, 6.65], [4, 6.65], [11.9, 5.55], [11.9, 5]]
  return G(
    mesh(lathe(body, 12), steel),
    mesh(lathe(lid, 12), darker),
    mesh(cyl(1.3, 1, 0.7, 8), plastic(0x1f2022), [0, 7.15, 0]),
    mesh(bx(0.5, 1.2, 2.4), plastic(0x1f2022), [12.25, 3, 0]),
    mesh(bx(0.5, 1.2, 2.4), plastic(0x1f2022), [-12.25, 3, 0]),
  )
}
