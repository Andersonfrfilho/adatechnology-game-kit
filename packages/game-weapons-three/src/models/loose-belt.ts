import type { ModelKit, Parent } from './kit'
import type { ModelParts } from './types'

/** A belt of full size rounds with no box to it: in at the tray, over its lip at (x, y, z) and hanging down the left, nose to the muzzle. */
export function buildLooseBelt({ kit, group, parts }: { readonly kit: ModelKit; readonly group: Parent; readonly parts: ModelParts }, x0: number, y0: number, z0: number): void {
  const { M, cylinderX } = kit
  const belt = kit.pivot(group, x0, y0, z0)
  parts.belt = belt
  for (let i = 0; i < 14; i++) {
    // the first ones flat in the tray, then round the lip, then straight down with a little sway
    const flat = Math.min(i, 2), down = Math.max(0, i - 3)
    const z = 0.016 - flat * 0.0136 - (i > 2 ? 0.0112 : 0) - Math.sin(down * 0.42) * 0.004 - (i > 3 ? 0.004 : 0), y = 0.0015 - (i > 2 ? 0.0078 : 0) - down * 0.0134, x = down * -0.0011
    cylinderX(belt, 0.0059, 0.0385, M.brass, x - 0.013, y, z, 12)
    cylinderX(belt, 0.0059, 0.006, M.brass, x + 0.0092, y, z, 12, 0.0043)
    cylinderX(belt, 0.0041, 0.007, M.brass, x + 0.0157, y, z, 12)
    cylinderX(belt, 0.0039, 0.0195, M.copper, x + 0.0289, y, z, 10, 0.0008)
    for (const at of [-0.0225, -0.0045]) cylinderX(belt, 0.007, 0.0075, M.dark, x + at, y, z, 12)
  }
}
