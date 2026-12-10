import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A coil of black cable: three eight-sided turns of cable stacked and shrinking toward the top, with a grey plug lying on it, in metres; `data/models.json` gives the scale to metres of the item `cable_bundle`.
 */
export const cableBundle: ItemModelBuilder = ({ mesh, bx, lathe, G, plastic }) => {
  const thick = 0.016667
  const jacket = plastic(0x1c1d20)
  const turns = [0.06, 0.0585, 0.057].map((outer, turn) => {
    const [bottom, top] = [turn * thick, (turn + 1) * thick]
    return mesh(lathe([[outer - thick, bottom], [outer, bottom], [outer, top], [outer - thick, top], [outer - thick, bottom]], 8), jacket)
  })
  return G(...turns, mesh(bx(0.016, 0.009, 0.026), plastic(0x9a9ea4), [0, 0.0455, 0.02]))
}
