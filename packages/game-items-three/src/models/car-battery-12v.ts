import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A lead-acid battery: a polypropylene case with walls 3 mm thick, a floor and a lid plate, around the cells that hold the acid (`data/destruction.json`), so it is a shell.
 */
export const carBattery12V: ItemModelBuilder = ({ mesh, cyl, bx, G, metal, plastic, paper }) => {
  const shell = plastic(0x23262a)
  const wall = 0.003
  // the case ends 5 mm short of the front of the item's box: the label stands on its front face
  const [width, height, depth, centreZ] = [0.24, 0.15, 0.1675, -0.00125]
  const wallHeight = height - 2 * wall
  const wallY = wall + wallHeight / 2
  const inner = width - 2 * wall
  return G(
    mesh(bx(width, wall, depth), shell, [0, wall / 2, centreZ]),
    mesh(bx(wall, wallHeight, depth), shell, [-(width - wall) / 2, wallY, centreZ]),
    mesh(bx(wall, wallHeight, depth), shell, [(width - wall) / 2, wallY, centreZ]),
    mesh(bx(inner, wallHeight, wall), shell, [0, wallY, centreZ + (depth - wall) / 2]),
    mesh(bx(inner, wallHeight, wall), shell, [0, wallY, centreZ - (depth - wall) / 2]),
    mesh(bx(width, wall, depth), shell, [0, height - wall / 2, centreZ]),
    mesh(bx(0.2, 0.01, 0.04), plastic(0x3a3e44), [0, 0.155, -0.04]),
    mesh(bx(0.18, 0.07, 0.005), paper(0xcfc9b4), [0, 0.07, 0.085]),
    mesh(cyl(0.014, 0.014, 0.04, 8), metal(0x8d9096), [-0.08, 0.17, 0.05]),
    mesh(cyl(0.014, 0.014, 0.04, 8), metal(0x8d9096), [0.08, 0.17, 0.05]),
    mesh(bx(0.1, 0.025, 0.02), shell, [0, 0.1625, -0.07]),
  )
}
