import type { ItemModelBuilder } from './registry'

/** A rounded rectangle centred on the origin, `corner` the radius, `steps` points per quarter. */
const roundedRect = (width: number, depth: number, corner: number, steps = 4): Array<[number, number]> => {
  const points: Array<[number, number]> = []
  const centres: ReadonlyArray<readonly [number, number, number]> = [
    [width / 2 - corner, depth / 2 - corner, 0],
    [-width / 2 + corner, depth / 2 - corner, Math.PI / 2],
    [-width / 2 + corner, -depth / 2 + corner, Math.PI],
    [width / 2 - corner, -depth / 2 + corner, (3 * Math.PI) / 2],
  ]
  for (const [cx, cy, start] of centres) {
    for (let step = 0; step <= steps; step++) {
      const angle = start + (step / steps) * (Math.PI / 2)
      points.push([cx + Math.cos(angle) * corner, cy + Math.sin(angle) * corner])
    }
  }
  return points
}

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A bar of soap with rounded corners and soft edges, in decimetres; `data/models.json` gives the scale to metres of the item `soap`. One body: the bar wears down
 * as it is used (`barScale` of game-items scales the whole model).
 */
export const soap: ItemModelBuilder = ({ mesh, extrude, M, G }) => {
  const edge = 0.04
  const bar = extrude(roundedRect(0.9 - 2 * edge, 0.5 - 2 * edge, 0.14), 0.3 - 2 * edge, edge)
  bar.center()
  return G(mesh(bar, M(0xf3e6d2, 'wax', { roughness: 0.55 }), [0, 0, 0], [Math.PI / 2, 0, 0]))
}
