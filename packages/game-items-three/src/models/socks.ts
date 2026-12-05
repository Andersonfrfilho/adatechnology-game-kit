import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A pair of socks folded flat side by side, each with a ribbed cuff, a stripe and a coloured toe; in centimetres, scale in `data/models.json` (`socks`).
 */
export const socks: ItemModelBuilder = ({ mesh, bx, G, cloth }) => {
  const sock = (centre: number, body: number, trim: number) => [
    mesh(bx(9.6, 2.6, 3.6), cloth(body), [0, 1.5, centre]),
    mesh(bx(1.6, 3, 4), cloth(trim), [-4.2, 1.5, centre]),
    mesh(bx(1, 3, 4), cloth(trim), [-2.2, 1.5, centre]),
    mesh(bx(2, 3, 4), cloth(trim), [4, 1.5, centre]),
  ]
  return G(...sock(-2, 0xe9e9e9, 0x3a7bd5), ...sock(2, 0x4a4a52, 0xd9573a))
}
