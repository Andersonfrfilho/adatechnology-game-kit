import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A reusable gel ice pack: a blue plastic pouch, a sealed flat rim around it and a white label strip on top, in metres; `data/models.json` gives the scale to metres of the item `ice_pack`.
 */
export const icePack: ItemModelBuilder = ({ mesh, bx, G, M, plastic, paper }) => G(
  mesh(bx(0.15, 0.028, 0.11), M(0x4aa3d8, 'plastic', { roughness: 0.35, transparent: true, opacity: 0.8 }), [0, 0.014, 0]),
  mesh(bx(0.16, 0.012, 0.12), plastic(0x7fc0e6), [0, 0.014, 0]),
  mesh(bx(0.07, 0.004, 0.03), paper(0xf4f6f8), [0, 0.028, 0]),
)
