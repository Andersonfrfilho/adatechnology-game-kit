import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A round, slightly flattened tomato with a green calyx of five sepals and a short stem; in centimetres, scale in `data/models.json` (`tomato`).
 */
export const tomato: ItemModelBuilder = ({ mesh, cyl, bx, lathe, G, food }) => {
  const green = food(0x3f8f3a)
  const sepals = Array.from({ length: 5 }, (_, index) => {
    const angle = (index * Math.PI * 2) / 5
    return mesh(bx(1.6, 0.12, 0.5), green, [Math.cos(angle) * 0.9, 6.05, Math.sin(angle) * 0.9], [0, -angle, 0])
  })
  return G(
    mesh(lathe([[0, 0.4], [1.8, 0], [3, 0.6], [3.5, 2.2], [3.4, 3.9], [2.7, 5.5], [1.3, 6.2], [0.5, 5.9], [0, 5.6]], 16), food(0xd32f2f)),
    ...sepals,
    mesh(cyl(0.18, 0.22, 1.2, 8), green, [0, 6.4, 0]),
  )
}
