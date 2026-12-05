import type { ItemModelBuilder } from './builder'
import { decalMaterial } from './decal-material'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A trigger-spray bottle of disinfectant: a flattened blue plastic bottle with a label, a white collar and pump head and a green trigger, in metres. The body is a
 * hollow shell that holds the disinfectant of its item (`data/destruction.json`); `data/models.json` gives the scale to metres of the item `disinfectant`.
 */
export const disinfectant: ItemModelBuilder = ({ mesh, cyl, bx, lathe, G, M, plastic }) => {
  const flat = [1, 1, 0.69] as const
  const body = lathe([[0, 0], [0.039, 0], [0.0425, 0.01], [0.0425, 0.15], [0.038, 0.18], [0.017, 0.2], [0, 0.2]], 12)
  const white = plastic(0xf4f4f4)
  return G(
    mesh(body, M(0x76c7e8, 'plastic', { roughness: 0.4, transparent: true, opacity: 0.85 }), [0, 0, 0], [0, 0, 0], flat),
    mesh(cyl(0.0432, 0.0432, 0.09, 12), decalMaterial(M, 0xf6f6f2), [0, 0.085, 0], [0, 0, 0], flat),
    mesh(cyl(0.0434, 0.0434, 0.02, 12), decalMaterial(M, 0x2e9e5b), [0, 0.115, 0], [0, 0, 0], flat),
    mesh(cyl(0.018, 0.018, 0.027, 12), white, [0, 0.2115, 0]),
    mesh(cyl(0.008, 0.008, 0.02, 8), white, [0, 0.235, 0]),
    mesh(bx(0.0525, 0.035, 0.02), white, [0.02125, 0.2625, 0]),
    mesh(bx(0.012, 0.035, 0.012), plastic(0x2e9e5b), [0.04, 0.222, 0]),
  )
}
