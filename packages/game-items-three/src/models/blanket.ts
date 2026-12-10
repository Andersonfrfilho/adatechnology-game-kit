import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A camping blanket folded in five layers, each a little out of line, with a tartan of two sets of stripes on top; in centimetres, scale in `data/models.json` (`blanket`).
 */
export const blanket: ItemModelBuilder = ({ mesh, bx, G, cloth }) => {
  const layers = [0, 1, 2, 3, 4].map((index) => {
    const shift = index % 2 ? -0.3 : 0.3
    return mesh(bx(44.4, 1.92, 21.4), cloth(index % 2 ? 0x7a2832 : 0x8c2f39), [shift, 0.96 + index * 1.92, shift])
  })
  const warp = [-15, -5, 5, 15].map((x) => mesh(bx(2.4, 0.4, 21), cloth(0x1c1c1c), [x, 9.8, 0.2]))
  const weft = [-6, 0, 6].map((z) => mesh(bx(43.6, 0.5, 2), cloth(0xe3b341), [0.3, 9.55, z]))
  return G(...layers, ...warp, ...weft)
}
