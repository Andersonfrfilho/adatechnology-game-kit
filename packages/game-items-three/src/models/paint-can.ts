import type { ItemModelBuilder } from './builder'
import { decalMaterial } from './decal-material'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A steel paint can with rolled rims, a sunk lid with a splash of paint, a paper label and a wire bail lying folded over the lid, in metres. The body is one
 * hollow shell (it holds the paint of its item, `data/destruction.json`); `data/models.json` gives the scale to metres of the item `paint_can`.
 */
export const paintCan: ItemModelBuilder = ({ mesh, cyl, bx, lathe, G, M, metal, plastic }) => {
  const steel = metal(0xa8adb2)
  const shell: Array<[number, number]> = [[0, 0], [0.09, 0], [0.09, 0.01], [0.088, 0.01], [0.088, 0.18], [0.09, 0.18], [0.09, 0.19], [0.078, 0.19], [0.078, 0.186], [0, 0.186]]
  const wire = metal(0x8a8d91)
  return G(
    mesh(lathe(shell, 12), steel),
    mesh(cyl(0.0885, 0.0885, 0.09, 12), decalMaterial(M, 0xd9532b), [0, 0.095, 0]),
    mesh(cyl(0.05, 0.05, 0.002, 12), plastic(0xd9532b), [0, 0.187, 0]),
    mesh(bx(0.174, 0.003, 0.004), wire, [0, 0.1985, 0]),
    mesh(bx(0.004, 0.0105, 0.004), wire, [-0.085, 0.1927, 0]),
    mesh(bx(0.004, 0.0105, 0.004), wire, [0.085, 0.1927, 0]),
  )
}
