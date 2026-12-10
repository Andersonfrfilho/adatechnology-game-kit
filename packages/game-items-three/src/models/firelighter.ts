import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A pack of four white wax fire-starter cubes with an orange mark on top of each, in metres; `data/models.json` gives the scale to metres of the item `firelighter`.
 */
export const firelighter: ItemModelBuilder = ({ mesh, cyl, bx, G, M }) => {
  const wax = M(0xf1ece0, 'wax', { roughness: 0.55 })
  const mark = M(0xe0732a, 'wax', { roughness: 0.6 })
  const cells = [[-0.0205, -0.0205], [0.0205, -0.0205], [-0.0205, 0.0205], [0.0205, 0.0205]] as const
  return G(
    ...cells.map(([x, z]) => mesh(bx(0.039, 0.036, 0.039), wax, [x, 0.018, z])),
    ...cells.map(([x, z]) => mesh(cyl(0.012, 0.012, 0.004, 8), mark, [x, 0.038, z])),
  )
}
