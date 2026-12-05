import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * Eyeglasses lying open: two lenses in dark rims whose top bars meet over the nose, with a temple arm running back from each hinge, in metres; `data/models.json` gives the scale to metres of the item `eyeglasses`.
 */
export const eyeglasses: ItemModelBuilder = ({ mesh, bx, G, plastic, glass }) => {
  const frame = plastic(0x2a1f1a)
  const lens = glass(0xcfe3ee, 0.35)
  const eye = (side: number) => [
    mesh(bx(0.07, 0.005, 0.006), frame, [side * 0.035, 0.0175, 0]),
    mesh(bx(0.06, 0.005, 0.006), frame, [side * 0.04, -0.0175, 0]),
    mesh(bx(0.005, 0.03, 0.006), frame, [side * 0.0675, 0, 0]),
    mesh(bx(0.005, 0.03, 0.006), frame, [side * 0.0125, 0, 0]),
    mesh(bx(0.05, 0.03, 0.0015), lens, [side * 0.04, 0, 0]),
    mesh(bx(0.005, 0.006, 0.044), frame, [side * 0.0675, 0.0145, 0.025]),
  ]
  return G(...eye(-1), ...eye(1))
}
