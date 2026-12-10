import type { ItemModelBuilder } from './builder'

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * An open wooden barrel of sixty litres: a hollow bulging shell (staves) with four steel hoops, so it has an inside, in metres; `data/models.json` gives the scale to metres of the item `barrel`.
 */
export const barrel: ItemModelBuilder = ({ mesh, cyl, lathe, G, wood, metal }) => {
  const shell: Array<[number, number]> = [[0, 0], [0.17, 0], [0.2, 0.275], [0.17, 0.55], [0.158, 0.55], [0.188, 0.275], [0.158, 0.03], [0, 0.03]]
  const hoop = metal(0x4a4a4e)
  return G(
    mesh(lathe(shell, 12), wood(0x8b5a2b)),
    mesh(cyl(0.182, 0.182, 0.024, 12), hoop, [0, 0.07, 0]),
    mesh(cyl(0.196, 0.196, 0.024, 12), hoop, [0, 0.2, 0]),
    mesh(cyl(0.196, 0.196, 0.024, 12), hoop, [0, 0.35, 0]),
    mesh(cyl(0.182, 0.182, 0.024, 12), hoop, [0, 0.48, 0]),
  )
}
