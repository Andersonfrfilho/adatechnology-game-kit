import type * as THREE_NS from 'three'

import { rail, vents } from './details'
import { BORE_SEEN } from './muzzle-bore'
import type { RifleContext } from './rifle-context'
import { buildG36Handguard } from './rifle-g36'
import { buildSvdHandguard } from './rifle-svd'

const PI = Math.PI
const BEHIND_BORE = 0.002
/** An upright front blade over the barrel's line, metres: its foot in its base and its top, as high as the leaning one's. */
const POST = { foot: 0.012, top: 0.03 + 0.017 * Math.cos(0.25) + 0.006 * Math.sin(0.25) } as const

/** A handguard `fraction` of the way from the receiver to the muzzle, which never comes so close to it that it stands across the bore one sees into, metres. */
export const handguardLengthOf = (receiverEnd: number, muzzle: number, fraction: number): number => Math.min((muzzle - receiverEnd) * fraction, muzzle - receiverEnd - BORE_SEEN - BEHIND_BORE)

/** Handguard by kind. The front sight is `buildFrontSight`'s. */
export function buildForend(context: RifleContext): void {
  const { kit, group, options: o, furniture: furn, length: L, receiverEnd: x1, receiverHeight: hR, receiverWidth: wR, barrelRadius: r, barrelY: by } = context
  const { M, box } = kit
  if (o.g36) {
    buildG36Handguard(context)
    return
  }
  if (o.svd) {
    buildSvdHandguard(context)
    return
  }
  const hasLongScope = (o.scope ?? 0) >= 3
  if (!context.isTraditional && o.hg !== 'none') {
    const handguardLength = handguardLengthOf(x1, L, o.hgFrac || 0.5)
    const hx = x1 + handguardLength / 2
    const hh = hR * 0.8
    if (o.hg === 'rail') {
      box(group, handguardLength, hh, wR * 1.04, M.dark, hx, by - 0.002, 0)
      rail(kit, group, x1, handguardLength, by + hh / 2, 0, wR * 0.66)
      rail(kit, group, x1 + 0.01, handguardLength - 0.02, by - 0.002, wR * 0.54, wR * 0.4, PI / 2)
      rail(kit, group, x1 + 0.01, handguardLength - 0.02, by - 0.002, -wR * 0.54, wR * 0.4, -PI / 2)
      rail(kit, group, x1 + 0.01, handguardLength - 0.02, by - hh / 2 - 0.004, 0, wR * 0.6, PI)
    } else {
      const material = o.hg === 'wood' ? M.wood : furn
      if (o.ak) {
        box(group, handguardLength, hh * 0.55, wR * 1.08, material, hx, by - hh * 0.22, 0)
        box(group, handguardLength * 0.75, hh * 0.35, wR * 0.7 + 0.004, material, hx - handguardLength * 0.1, by + r * 2.2, 0)
      } else {
        box(group, handguardLength, hh, wR * 1.08, material, hx, by - 0.002, 0)
        vents(kit, group, x1 + 0.01, handguardLength - 0.02, by + hh * 0.15, wR * 0.54 + 0.001, Math.round(handguardLength / 0.025), hh * 0.3)
        vents(kit, group, x1 + 0.01, handguardLength - 0.02, by + hh * 0.15, -wR * 0.54 - 0.001, Math.round(handguardLength / 0.025), hh * 0.3)
      }
    }
    if (!hasLongScope && !o.rail && o.ak) {
      box(group, 0.03, 0.016, wR * 0.6, M.metal, x1 + 0.02, by + r * 2.5 + 0.01, 0)
      box(group, 0.012, 0.004, wR * 0.5, M.dark, x1 + 0.03, by + r * 2.5 + 0.019, 0)
    }
  }
}

/** The front sight, which the page draws unless a long scope replaces it (the G36 and the SVD draw theirs with their handguard); (a barrel swap moves what it drew). */
export function buildFrontSight(context: RifleContext): void {
  const { kit, group, options: o, length: L, receiverHeight: hR, receiverWidth: wR, barrelY: by } = context
  const { M, box } = kit
  if (o.g36 || o.svd || (o.scope ?? 0) >= 3) return
  const sightX = L - (o.ak ? 0.06 : 0.08)
  if (o.ak) {
    box(group, 0.022, 0.022, wR * 0.6, M.metal, sightX, by + 0.008, 0)
    box(group, 0.006, 0.024, 0.004, M.metal, sightX, by + 0.026, 0.008)
    box(group, 0.006, 0.024, 0.004, M.metal, sightX, by + 0.026, -0.008)
    box(group, 0.003, 0.016, 0.003, M.dark, sightX, by + 0.022, 0)
  } else if (!o.rail || o.carry || o.uprightPost) {
    box(group, 0.018, 0.014, wR * 0.55, M.dark, sightX, by + 0.008, 0)
    // the page's blade leans ahead; an upright one ends at the same height, so the line of the sights is the same
    if (o.uprightPost) box(group, 0.012, POST.top - POST.foot, 0.008, M.dark, sightX, by + (POST.top + POST.foot) / 2, 0)
    else box(group, 0.012, 0.034, 0.008, M.dark, sightX, by + 0.03, 0, -0.25)
  } else {
    // a rail gun's post stands on what is under it: the gallery seats it on the handguard's rail; where the handguard has ended before it (a bare barrel, a pump gun's) it was left
    // at that height in the air, and goes down onto the highest piece under it
    const postX = sightX - 0.04
    const seat = by + hR * 0.4
    const post = box(group, 0.012, 0.024, 0.012, M.dark, postX, Math.min(seat, topUnder(context, postX, 0.006)) + 0.012, 0)
    context.parts.sights = [...(context.parts.sights ?? []), post]
  }
}

/** The top of the highest piece already built that lies under a footprint `halfLength` either side of `x` on the centreline. */
function topUnder({ kit, group }: RifleContext, x: number, halfLength: number): number {
  const { THREE } = kit
  group.updateMatrixWorld(true)
  const piece = new THREE.Box3()
  let top = -Infinity
  group.traverse((node) => {
    if (!(node as THREE_NS.Mesh).isMesh) return
    piece.setFromObject(node)
    if (piece.max.x < x - halfLength || piece.min.x > x + halfLength || piece.min.z > 0 || piece.max.z < 0) return
    top = Math.max(top, piece.max.y)
  })
  return top
}
