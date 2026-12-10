import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A bird feather: a thin shaft with the two halves of the vane bent into a shallow V, in metres; `data/models.json` gives the scale to metres of the item `feather`.
 */
export const feather: ItemModelBuilder = ({ mesh, cyl, extrude, G, paper }) => {
  const vane = paper(0xf2efe6)
  const half = extrude([[-0.075, 0], [-0.04, 0.0095], [0, 0.0168], [0.04, 0.0152], [0.07, 0.0085], [0.075, 0]], 0.0006, 0.0002)
  const tilt = 0.5
  return G(
    mesh(cyl(0.0012, 0.0012, 0.15, 8), paper(0xd9d2bd), [0, 0, 0], [0, 0, Math.PI / 2]),
    mesh(half, vane, [0, 0, 0], [Math.PI / 2 - tilt, 0, 0]),
    mesh(half, vane, [0, 0, 0], [-(Math.PI / 2 - tilt), 0, 0]),
  )
}
