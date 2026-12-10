import { mergeByMaterial } from '@adatechnology/game-shapes-three'

import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A pair of yellow rubber washing-up gloves lying flat side by side: a rolled cuff, a wrist, a palm, four fingers and a thumb each, held together by a paper band, in metres; `data/models.json` gives the scale to metres of the item `rubber_gloves`.
 */
export const rubberGloves: ItemModelBuilder = ({ T, mesh, bx, G, M, paper }) => {
  const rubber = M(0xf2d21b, 'rubber', { roughness: 0.5 })
  const cuff = M(0xd9b800, 'rubber', { roughness: 0.55 })
  const fingers = [{ x: -0.0195, length: 0.08 }, { x: -0.0065, length: 0.1 }, { x: 0.0065, length: 0.11 }, { x: 0.0195, length: 0.095 }]
  const glove = (centre: number, thumbSide: number) => [
    mesh(bx(0.054, 0.014, 0.02), cuff, [centre, 0.007, 0]),
    mesh(bx(0.046, 0.086, 0.016), rubber, [centre, 0.057, 0]),
    mesh(bx(0.05, 0.09, 0.016), rubber, [centre, 0.145, 0]),
    ...fingers.map(({ x, length }) => mesh(bx(0.011, length, 0.012), rubber, [centre + x, 0.19 + length / 2, 0])),
    mesh(bx(0.012, 0.05, 0.012), rubber, [centre + thumbSide * 0.031, 0.13, 0]),
  ]
  const parts = G(...glove(-0.033, -1), ...glove(0.033, 1), mesh(bx(0.026, 0.05, 0.019), paper(0xf4f0e0), [0, 0.04, 0]))
  parts.updateMatrixWorld(true)
  return G(...mergeByMaterial(T, parts, parts))
}
