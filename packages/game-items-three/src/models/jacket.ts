import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A zip jacket laid flat, arms out: torso, two sleeves with ribbed cuffs, a collar, a zip and two pocket flaps; in centimetres, scale in `data/models.json` (`jacket`).
 */
export const jacket: ItemModelBuilder = ({ mesh, bx, G, cloth, metal }) => {
  const shell = cloth(0x2f3d57)
  const rib = cloth(0x1f2a3d)
  return G(
    mesh(bx(22, 8, 22), shell, [0, 4, 0]),
    mesh(bx(8, 5.6, 16), shell, [-14.5, 3, -1]),
    mesh(bx(8, 5.6, 16), shell, [14.5, 3, -1]),
    mesh(bx(1.5, 6, 16), rib, [-19.25, 3, -1]),
    mesh(bx(1.5, 6, 16), rib, [19.25, 3, -1]),
    mesh(bx(10, 2, 5), rib, [0, 9, -8]),
    mesh(bx(0.8, 0.2, 16), metal(0xb8bcc2), [0, 8.1, 2.5]),
    mesh(bx(5, 0.2, 4), rib, [-6, 8.1, 6]),
    mesh(bx(5, 0.2, 4), rib, [6, 8.1, 6]),
  )
}
