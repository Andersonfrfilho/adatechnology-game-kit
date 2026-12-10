import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A bath towel folded in four layers, each a little out of line with the one below, with two woven stripes on top; in centimetres, scale in `data/models.json` (`towel`).
 */
export const towel: ItemModelBuilder = ({ mesh, bx, G, cloth }) => {
  const layers = [0, 1, 2, 3].map((index) => {
    const shift = index % 2 ? -0.2 : 0.2
    return mesh(bx(29.6, 1.2, 19.6), cloth(index % 2 ? 0x25887c : 0x2a9d8f), [shift, 0.6 + index * 1.2, shift])
  })
  return G(
    ...layers,
    mesh(bx(2.6, 0.2, 19), cloth(0xf2efe6), [-8, 4.9, -0.2]),
    mesh(bx(2.6, 0.2, 19), cloth(0xf2efe6), [8, 4.9, -0.2]),
  )
}
