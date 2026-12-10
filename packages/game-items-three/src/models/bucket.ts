import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * It draws in the units of the builder; `data/models.json` gives the scale to metres of the item `bucket`.
 * The bucket is an open shell of plastic (about 3 mm here), with a foot ring and a rolled rim, so it has an inside.
 */
export const bucket: ItemModelBuilder = ({ mesh, bx, lathe, G, plastic, metal, carryHandle }) => {
  const wire = metal(0x8a8d91)
  const shell: Array<[number, number]> = [[0, -13.5], [11.8, -13.5], [11.8, -12.5], [11.5, -12.5], [13.6, 7.9], [14, 7.9], [14, 9.5], [13.35, 9.5], [11.2, -12.85], [0, -12.85]]
  return G(
    mesh(lathe(shell, 16), plastic(0x2c5f9e)),
    mesh(bx(0.6, 3.7, 0.6), wire, [13, 11.35, 0]),
    mesh(bx(0.6, 3.7, 0.6), wire, [-13, 11.35, 0]),
    carryHandle(mesh(bx(27.2, 0.5, 1.1), wire, [0, 13.25, 0])),
  )
}
