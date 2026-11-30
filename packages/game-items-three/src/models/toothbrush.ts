import type { ItemModelBuilder } from './registry'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A plastic toothbrush standing on its handle, the bristles on the front of the head, in decimetres; `data/models.json` gives the scale to metres of the item `toothbrush`.
 */
export const toothbrush: ItemModelBuilder = ({ mesh, bx, G, plastic, M }) => {
  const handle = mesh(bx(0.16, 0.8, 0.1), plastic(0x3a9ad0), [0, 0.75, -0.05])
  const grip = mesh(bx(0.2, 0.35, 0.12), plastic(0x2c6fa0), [0, 0.175, -0.05])
  const neck = mesh(bx(0.08, 0.3, 0.08), plastic(0x3a9ad0), [0, 1.3, -0.05])
  const head = mesh(bx(0.14, 0.35, 0.06), plastic(0x3a9ad0), [0, 1.625, -0.06])
  const bristles = mesh(bx(0.12, 0.32, 0.12), M(0xf4f6f8, 'plastic', { roughness: 0.9 }), [0, 1.62, 0.03])
  return G(handle, grip, neck, head, bristles)
}
