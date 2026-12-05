import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A zinc can with walls 1.5 mm thick, open on top, a spout that is a tube and a rose that is a cap over its end, so it has an inside.
 */
export const wateringCan: ItemModelBuilder = ({ mesh, lathe, bx, G, metal }) => {
  const zinc = metal(0x7f8b8f)
  const body: Array<[number, number]> = [[0, -0.1], [0.09, -0.1], [0.09, 0.1], [0.0885, 0.1], [0.0885, -0.0985], [0, -0.0985]]
  const spout: Array<[number, number]> = [[0.02, -0.11], [0.012, 0.11], [0.0105, 0.11], [0.0185, -0.11]]
  const rose: Array<[number, number]> = [[0.022, -0.01], [0.035, 0.01], [0, 0.01], [0, 0.0085], [0.0335, 0.0085], [0.0205, -0.01]]
  const group = G()
  group.add(mesh(lathe(body, 16), zinc, [-0.06, 0.1, 0]))
  group.add(mesh(lathe(spout, 8), zinc, [0.1194, 0.115, 0], [0, 0, -0.85]))
  group.add(mesh(lathe(rose, 12), zinc, [0.2094, 0.225, 0], [0, 0, -0.85]))
  group.add(mesh(bx(0.01, 0.16, 0.02), zinc, [-0.155, 0.12, 0]))
  group.add(mesh(bx(0.05, 0.01, 0.02), zinc, [-0.135, 0.2, 0]))
  group.add(mesh(bx(0.05, 0.01, 0.02), zinc, [-0.135, 0.04, 0]))
  return group
}
