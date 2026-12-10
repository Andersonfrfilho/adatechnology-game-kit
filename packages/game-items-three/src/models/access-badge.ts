import type { ItemModelBuilder } from './builder'
import { decalMaterial } from './decal-material'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A plastic access card: a blue header with the lanyard slot, a photo block, text lines and a gold chip on the front, a magnetic stripe on the back, in metres; `data/models.json` gives the scale to metres of the item `access_badge`.
 */
export const accessBadge: ItemModelBuilder = ({ mesh, bx, G, M, plastic }) => {
  const ink = decalMaterial(M, 0x3a3f45, 'plastic')
  return G(
    mesh(bx(0.054, 0.086, 0.001), plastic(0xf1f1ee)),
    mesh(bx(0.05, 0.016, 0.0005), decalMaterial(M, 0x2f6fb5, 'plastic'), [0, 0.03, 0.00075]),
    mesh(bx(0.016, 0.0035, 0.0005), ink, [0, 0.04, 0.00075]),
    mesh(bx(0.022, 0.028, 0.0005), decalMaterial(M, 0x9fb4c7, 'plastic'), [-0.012, 0, 0.00075]),
    mesh(bx(0.02, 0.003, 0.0005), ink, [0.012, 0.006, 0.00075]),
    mesh(bx(0.02, 0.003, 0.0005), ink, [0.012, 0, 0.00075]),
    mesh(bx(0.01, 0.008, 0.0005), decalMaterial(M, 0xd9b84a, 'plastic'), [0.014, -0.018, 0.00075]),
    mesh(bx(0.05, 0.012, 0.0005), ink, [0, 0.012, -0.00075]),
  )
}
