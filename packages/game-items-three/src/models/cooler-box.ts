import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * The cooler is a box of plastic walls 2 cm thick (the foam between them is not drawn) open on top, closed by a lid that is a plate with a skirt, so it has an inside; one latch on the front holds them.
 */
export const coolerBox: ItemModelBuilder = ({ mesh, bx, G, plastic }) => {
  const body = plastic(0x2f5d8a)
  const lid = plastic(0xe6e6e0)
  const wall = 0.02
  const [width, height, depth, centreZ] = [0.32, 0.19, 0.21, -0.01]
  const inner = width - 2 * wall
  const bodyWallHeight = height - wall
  const bodyWallY = wall + bodyWallHeight / 2
  const skirtHeight = 0.03
  const skirtY = height + skirtHeight / 2
  const side = (width - wall) / 2
  const frontBack = (depth - wall) / 2
  return G(
    mesh(bx(width, wall, depth), body, [0, wall / 2, centreZ]),
    mesh(bx(wall, bodyWallHeight, depth), body, [-side, bodyWallY, centreZ]),
    mesh(bx(wall, bodyWallHeight, depth), body, [side, bodyWallY, centreZ]),
    mesh(bx(inner, bodyWallHeight, wall), body, [0, bodyWallY, centreZ + frontBack]),
    mesh(bx(inner, bodyWallHeight, wall), body, [0, bodyWallY, centreZ - frontBack]),
    mesh(bx(width, wall, depth), lid, [0, height + skirtHeight + wall / 2, centreZ]),
    mesh(bx(wall, skirtHeight, depth), lid, [-side, skirtY, centreZ]),
    mesh(bx(wall, skirtHeight, depth), lid, [side, skirtY, centreZ]),
    mesh(bx(inner, skirtHeight, wall), lid, [0, skirtY, centreZ + frontBack]),
    mesh(bx(inner, skirtHeight, wall), lid, [0, skirtY, centreZ - frontBack]),
    mesh(bx(0.14, 0.01, 0.04), lid, [0, 0.245, 0]),
    mesh(bx(0.06, 0.05, 0.02), lid, [0, 0.18, 0.105]),
  )
}
