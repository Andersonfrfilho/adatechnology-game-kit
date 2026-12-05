import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A ballpoint pen lying along the depth axis: metal tip, rubber grip, blue barrel, capped end with a clip and a push button; in centimetres, scale in `data/models.json` (`pen`).
 */
export const pen: ItemModelBuilder = ({ mesh, cyl, bx, G, metal, plastic }) => {
  const body = G(
    mesh(cyl(0.4, 0.06, 1.3, 8), metal(0xb8bcc2), [0, 0.65, 0]),
    mesh(cyl(0.55, 0.5, 3, 12), plastic(0x2b2b2d), [0, 2.8, 0]),
    mesh(cyl(0.74, 0.74, 8.6, 12), plastic(0x2f5fd0), [0, 8.6, 0]),
    mesh(cyl(0.6, 0.74, 1.1, 12), plastic(0x2f5fd0), [0, 13.45, 0]),
    mesh(cyl(0.3, 0.3, 0.4, 8), metal(0xb8bcc2), [0, 13.8, 0]),
    mesh(bx(0.22, 4.4, 0.9), metal(0xc9ced4), [0.64, 11.2, 0]),
  )
  body.rotation.x = Math.PI / 2
  return G(body)
}
