import type { ItemModelBuilder } from './item-model-builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A toilet plunger standing on its cup: a red rubber cup (tag `rubber`, the destruction world's rubber) with a lip, a wooden handle in its neck, in decimetres; `data/models.json` gives the scale to metres of
 * the item `plunger`.
 */
export const plunger: ItemModelBuilder = ({ mesh, cyl, G, M, wood }) => {
  const rubber = M(0xb02a20, 'rubber', { roughness: 0.75 })
  const cup = mesh(cyl(0.3, 0.7, 0.75, 16), rubber, [0, 0.455, 0])
  const lip = mesh(cyl(0.7, 0.7, 0.08, 16), M(0x8e2219, 'rubber', { roughness: 0.8 }), [0, 0.04, 0])
  const neck = mesh(cyl(0.2, 0.3, 0.3, 12), rubber, [0, 0.98, 0])
  const handle = mesh(cyl(0.15, 0.15, 4.4, 10), wood(0x9a7448), [0, 3.3, 0])
  return G(cup, lip, neck, handle)
}
