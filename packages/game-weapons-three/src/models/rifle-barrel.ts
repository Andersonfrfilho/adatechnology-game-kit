import type * as THREE_NS from 'three'

import { buildBrake } from './attachments/muzzle-brake'
import { recordFitting } from './capture'
import { heatify } from './kit'
import type { RifleContext } from './rifle-context'
import { buildBarrelTrim, buildTube } from './rifle-fittings'
import type { SwappableBarrel } from './types'

const PI = Math.PI
/** How deep the bore of a swapped barrel is open, its wall and how far behind the muzzle a tube under it ends, metres. */
const BORE_DEPTH = 0.03
const BORE_WALL = 0.0015
const TUBE_BEHIND_MUZZLE = 0.022

/** Barrel with its jacket, gas tube and muzzle device. `open`: the last `BORE_DEPTH` of it is a tube one can see into, not a dot painted on its end. */
export function buildBarrel(context: RifleContext, open = false): void {
  const { kit, group, parts, options: o, length: L, barrelLength: Bl, receiverEnd: x1, barrelRadius: r, barrelY: by } = context
  const { M, box, cylinderX, tubeX } = kit
  const solid = open ? Bl - BORE_DEPTH : Bl
  heatify(parts.glow, cylinderX(group, r, solid, M.metal, open ? L - Bl + solid / 2 : L - Bl / 2, by, 0, 16))
  if (open) {
    heatify(parts.glow, tubeX(group, r, BORE_DEPTH, M.metal, L - BORE_DEPTH / 2, by, 0, 16))
    cylinderX(group, r - BORE_WALL, 0.002, M.hole, L - BORE_DEPTH + 0.002, by, 0, 16)
  }
  if (o.jacket) {
    cylinderX(group, r * 2, (L - x1) * 0.6, M.dark, x1 + (L - x1) * 0.3, by, 0, 16)
    for (let i = 0; i < 6; i++) cylinderX(group, r * 2.15, 0.004, M.metal, x1 + (L - x1) * (0.05 + i * 0.09), by, 0, 16)
  }
  if (o.gas) cylinderX(group, r * 0.75, (L - x1) * 0.55, M.metal, x1 + (L - x1) * 0.3, by + r * 2.2, 0, 14)
  if (o.brake) {
    const kind = o.brake === 2 ? 2 : 1
    recordFitting(parts, kind === 2 ? 'muzzle_brake_heavy' : 'muzzle_brake', group, () => buildBrake(kit, group, kind, L, by, r, (body) => void heatify(parts.glow, body)))
  } else if (!o.noFH) {
    recordFitting(parts, 'muzzle_default', group, () => {
      heatify(parts.glow, cylinderX(group, r * 1.45, 0.042, M.dark, L - 0.021, by, 0, 16))
      for (let i = 0; i < 4; i++) {
        const angle = (i * PI) / 2 + PI / 4
        box(group, 0.026, 0.0025, 0.004, M.hole, L - 0.02, by + Math.cos(angle) * r * 1.42, Math.sin(angle) * r * 1.42, 0, 0, angle)
      }
    })
  }
  if (!open) cylinderX(group, r * 0.55, 0.004, M.hole, L + 0.0005, by, 0, 12)
}

/** What was built along the barrel, by what it is: the barrel and its devices, the front sight, the tube and the trim. */
type BarrelRun = { readonly barrel: readonly THREE_NS.Object3D[]; readonly frontSight: readonly THREE_NS.Object3D[]; readonly along: readonly THREE_NS.Object3D[] }

/** What the run becomes with a barrel of another length: the breech stays, the muzzle moves and the front sight with it. */
export function swappableBarrel(context: RifleContext, { barrel, frontSight, along }: BarrelRun): SwappableBarrel {
  const { parts, length: L, barrelLength: Bl, receiverEnd: x1 } = context
  return {
    length: Bl,
    meshes: [...barrel, ...frontSight, ...along],
    draw(parent, barrelLength) {
      const length = L - Bl + barrelLength
      const scratch = { family: parts.family, glow: parts.glow }
      const swapped: RifleContext = { ...context, group: parent, parts: scratch, length, barrelLength }
      buildBarrel(swapped, true)
      // the sight keeps its height over the bore and its distance from the muzzle
      const sights: THREE_NS.Object3D[] = []
      for (const piece of frontSight) {
        const moved = piece.clone()
        moved.visible = true
        moved.position.x += barrelLength - Bl
        parent.add(moved)
        if (parts.sights?.includes(piece)) sights.push(moved)
      }
      // the tube is the factory's, unless the muzzle comes behind its end
      const tubeEnd = Math.min(x1 + (L - x1) * (context.options.tubeLen || 0.8), length - TUBE_BEHIND_MUZZLE)
      buildTube(swapped, tubeEnd)
      buildBarrelTrim(swapped)
      return sights
    },
  }
}
