import { mergeByMaterial } from '@adatechnology/game-shapes-three'

import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A TV remote control: a black bar with a red power button, rows of grey buttons, a round direction pad, four coloured keys and an infrared window at the top, in metres; `data/models.json` gives the scale to metres of the item `remote_control`.
 */
export const remoteControl: ItemModelBuilder = ({ T, mesh, cyl, bx, G, plastic }) => {
  const key = plastic(0x6e7379)
  const z = 0.01
  const row = (y: number): ReturnType<typeof mesh>[] => [-0.015, 0, 0.015].map((x) => mesh(bx(0.012, 0.008, 0.004), key, [x, y, z]))
  const colours = [0xd9372b, 0x2e9e5b, 0xe3b830, 0x2f6fb5]
  const parts = G(
    mesh(bx(0.05, 0.2, 0.016), plastic(0x1d1f22), [0, 0, 0]),
    mesh(bx(0.02, 0.006, 0.004), plastic(0x3a1620), [0, 0.092, z]),
    mesh(cyl(0.007, 0.007, 0.004, 8), plastic(0xd9372b), [0, 0.075, z], [Math.PI / 2, 0, 0]),
    ...row(0.055),
    ...row(0.04),
    mesh(cyl(0.016, 0.016, 0.004, 12), plastic(0x4b5056), [0, 0.012, z], [Math.PI / 2, 0, 0]),
    ...row(-0.015),
    ...row(-0.03),
    ...row(-0.045),
    ...colours.map((color, index) => mesh(bx(0.008, 0.005, 0.004), plastic(color), [-0.0165 + index * 0.011, -0.065, z])),
    mesh(bx(0.03, 0.006, 0.004), key, [0, -0.085, z]),
  )
  parts.updateMatrixWorld(true)
  return G(...mergeByMaterial(T, parts, parts))
}
