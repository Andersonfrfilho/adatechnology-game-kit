import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A slab of red meat in a frosted, clear film with a printed paper band across it; in centimetres, scale in `data/models.json` (`frozen_meat`).
 */
export const frozenMeat: ItemModelBuilder = ({ mesh, bx, G, M, food, paper }) => G(
  mesh(bx(19.2, 4, 14), food(0x9e2a2f), [0, 2.5, 0]),
  mesh(bx(9, 0.3, 4), food(0xe8b4b0), [-3, 4.5, -2.5]),
  mesh(bx(6, 0.3, 3), food(0xe8b4b0), [5, 4.5, 3]),
  mesh(bx(20, 4.6, 14.6), M(0xdfeaf2, 'plastic', { transparent: true, opacity: 0.4, roughness: 0.3 }), [0, 2.5, 0]),
  mesh(bx(7, 5, 5), paper(0xc0392b), [0, 2.5, 0]),
  mesh(bx(7, 5, 5), paper(0xf6f1e4), [0, 2.5, -5]),
  mesh(bx(7, 5, 5), paper(0xf6f1e4), [0, 2.5, 5]),
)
