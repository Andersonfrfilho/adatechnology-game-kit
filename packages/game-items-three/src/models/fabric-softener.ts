import type { ItemModelBuilder } from './builder'
import { decalMaterial } from './decal-material'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A bottle of fabric softener: a flattened lilac plastic bottle with a white label and a purple band, and a wide purple cap that doubles as the measuring cup, in metres. The body is a
 * hollow shell that holds the softener of its item (`data/destruction.json`); `data/models.json` gives the scale to metres of the item `fabric_softener`.
 */
export const fabricSoftener: ItemModelBuilder = ({ mesh, cyl, lathe, G, M, plastic }) => {
  const flat = [1, 1, 0.7] as const
  const body = lathe([[0, 0], [0.046, 0], [0.05, 0.008], [0.05, 0.14], [0.044, 0.172], [0.024, 0.19], [0, 0.19]], 12)
  return G(
    mesh(body, M(0xb9a4dc, 'plastic', { roughness: 0.4, transparent: true, opacity: 0.88 }), [0, 0, 0], [0, 0, 0], flat),
    mesh(cyl(0.0505, 0.0505, 0.09, 12), decalMaterial(M, 0xf6f6f2), [0, 0.09, 0], [0, 0, 0], flat),
    mesh(cyl(0.0506, 0.0506, 0.02, 12), decalMaterial(M, 0x6a3fa0), [0, 0.115, 0], [0, 0, 0], flat),
    mesh(cyl(0.026, 0.026, 0.03, 12), plastic(0x6a3fa0), [0, 0.205, 0]),
  )
}
