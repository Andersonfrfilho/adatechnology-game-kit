import type { ItemModelBuilder } from './registry'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A toothpaste tube standing on its cap, flattened to the crimp at the top, in decimetres; `data/models.json` gives the scale to metres of the item `toothpaste`.
 */
export const toothpaste: ItemModelBuilder = ({ mesh, cyl, bx, G, plastic }) => {
  const flat = [1, 1, 0.75] as const
  const cap = mesh(cyl(0.11, 0.12, 0.22, 12), plastic(0x1f5fa8), [0, 0.11, 0])
  const shoulder = mesh(cyl(0.2, 0.11, 0.08, 14), plastic(0xf4f4f6), [0, 0.26, 0], [0, 0, 0], flat)
  const body = mesh(cyl(0.2, 0.2, 0.9, 14), plastic(0xf4f4f6), [0, 0.75, 0], [0, 0, 0], flat)
  const taper = mesh(cyl(0.2, 0.2, 0.44, 14), plastic(0xf4f4f6), [0, 1.41, 0], [0, 0, 0], [1, 1, 0.42])
  const crimp = mesh(bx(0.4, 0.17, 0.04), plastic(0xe6e6ea), [0, 1.715, 0])
  return G(cap, shoulder, body, taper, crimp)
}
