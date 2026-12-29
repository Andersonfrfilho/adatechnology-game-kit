import type * as THREE_NS from 'three'

import { buildBrake } from './attachments/muzzle-brake'
import { recordFitting } from './capture'
import { heatify } from './kit'
import { BORE_CLEARANCE, boreBottom, boreIn, boredX } from './muzzle-bore'
import type { RifleContext } from './rifle-context'
import { buildBarrelTrim, buildTube } from './rifle-fittings'
import type { SwappableBarrel } from './types'

const PI = Math.PI
/** How far behind the muzzle a tube under a swapped barrel ends, metres. */
const TUBE_BEHIND_MUZZLE = 0.022

/** Barrel with its jacket, gas tube and muzzle device, open at the mouth: the barrel and whatever is screwed on it are tubes round its bore. */
export function buildBarrel(context: RifleContext): void {
  const { kit, group, parts, options: o, length: L, barrelLength: Bl, receiverEnd: x1, barrelRadius: r, barrelY: by } = context
  const { M, box, cylinderX } = kit
  const bore = boreIn(o.cal, r)
  heatify(parts.glow, boredX(kit, group, { radius: r, bore, length: Bl, material: M.metal, x: L - Bl / 2, y: by }))
  boreBottom(kit, group, { muzzle: L, bore, y: by })
  if (o.jacket) {
    cylinderX(group, r * 2, (L - x1) * 0.6, M.dark, x1 + (L - x1) * 0.3, by, 0, 16)
    for (let i = 0; i < 6; i++) cylinderX(group, r * 2.15, 0.004, M.metal, x1 + (L - x1) * (0.05 + i * 0.09), by, 0, 16)
  }
  if (o.gas) cylinderX(group, r * 0.75, (L - x1) * 0.55, M.metal, x1 + (L - x1) * 0.3, by + r * 2.2, 0, 14)
  if (o.brake) {
    const kind = o.brake === 2 ? 2 : 1
    recordFitting(parts, kind === 2 ? 'muzzle_brake_heavy' : 'muzzle_brake', group, () => buildBrake(kit, group, kind, L, by, r, bore + BORE_CLEARANCE, (body) => void heatify(parts.glow, body)))
  } else if (!o.noFH) {
    recordFitting(parts, 'muzzle_default', group, () => {
      heatify(parts.glow, boredX(kit, group, { radius: r * 1.45, bore: bore + BORE_CLEARANCE, length: 0.042, material: M.dark, x: L - 0.021, y: by }))
      for (let i = 0; i < 4; i++) {
        const angle = (i * PI) / 2 + PI / 4
        box(group, 0.026, 0.0025, 0.004, M.hole, L - 0.02, by + Math.cos(angle) * r * 1.42, Math.sin(angle) * r * 1.42, 0, 0, angle)
      }
    })
  }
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
      buildBarrel(swapped)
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
