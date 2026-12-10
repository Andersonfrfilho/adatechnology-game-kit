import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A printed sheet lying flat: a coloured header band, a picture block and lines of text, in metres; `data/models.json` gives the scale to metres of the item `flyer`.
 */
export const flyer: ItemModelBuilder = ({ mesh, bx, G, paper }) => {
  const text = paper(0x555a60)
  return G(
    mesh(bx(0.21, 0.0035, 0.14), paper(0xf6f4ec), [0, 0.00175, 0]),
    mesh(bx(0.19, 0.0015, 0.03), paper(0xd9462f), [0, 0.00425, -0.04]),
    mesh(bx(0.07, 0.0015, 0.04), paper(0x3f7fbf), [-0.05, 0.00425, 0.01]),
    mesh(bx(0.08, 0.0015, 0.006), text, [0.045, 0.00425, -0.005]),
    mesh(bx(0.08, 0.0015, 0.006), text, [0.045, 0.00425, 0.008]),
    mesh(bx(0.08, 0.0015, 0.006), text, [0.045, 0.00425, 0.021]),
    mesh(bx(0.17, 0.0015, 0.006), text, [0, 0.00425, 0.052]),
  )
}
