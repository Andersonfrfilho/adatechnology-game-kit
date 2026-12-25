import type * as THREE from 'three'
import type { ModelKit } from './kit'
import { BORE_DEPTH, buildFixedBarrel, fixedBarrelRadius, openNose } from './pistol-barrel'
import { buildIronSights } from './pistol-sights'
import type { Material, PistolSize, PistolStyle } from './pistol-style'
import { slideBlock, slideCut } from './pistol-slot'
import type { HammerSlot } from './pistol-slot'
import type { ModelOptions, ModelParts } from './types'

/** Where the hammer of a style hangs in its slot: its pivot and the slot round it, in the slide's frame. */
export const hammerPlaceOf = (style: PistolStyle, size: PistolSize): { readonly pivot: readonly [number, number]; readonly slot: HammerSlot } | null => {
  if (!style.hammer) return null
  const roof = (style.inset ? size.height * 0.92 : size.height) / 2
  return { pivot: [0.003, roof - 0.0197], slot: { depth: 0.0088, top: roof - 0.0042, half: 0.005 } }
}

/** The slide: its body by style, serrations, ejection port, barrel tip, sights and the small controls that ride on it. */
export function buildSlide(kit: ModelKit, slide: THREE.Group, parts: ModelParts, options: ModelOptions, style: PistolStyle, size: PistolSize, metal: Material): void {
  const { M, box } = kit
  const { length: L, width: w } = size
  const slideHeight = style.inset ? size.height * 0.92 : size.height
  const slideWidth = style.inset ? w * 0.86 : w
  const slot = hammerPlaceOf(style, size)?.slot ?? null
  kit.roundness = style.rf
  // the block's rounded end goes on under the nose, up to the bottom of the muzzle's hole
  const nose = L - BORE_DEPTH + 0.0015
  slideBlock(kit, slide, { length: nose, height: slideHeight, width: slideWidth, metal, slot })
  kit.roundness = null
  openNose(kit, slide, { from: nose - Math.min(slideHeight, slideWidth) * style.rf - 0.001, to: L, top: slideHeight / 2 + 0.0001, foot: -slideHeight / 2 - 0.0001, half: slideWidth / 2 + 0.0001, round: Math.max(0.001, Math.min(slideHeight, slideWidth) * Math.min(style.rf, 0.45)), y: 0.002, radius: fixedBarrelRadius(options.cal) + 0.0001, metal })
  for (let i = 0; i < 7; i++) slideCut(kit, slide, { x: 0.007 + i * 0.0052, y: -0.002, wide: 0.0022, high: slideHeight * 0.72, across: slideWidth + 0.0014 }, slot)
  if (style.frontSer) for (let i = 0; i < 5; i++) box(slide, 0.0022, slideHeight * 0.6, slideWidth + 0.0014, M.dark, L * 0.76 + i * 0.0052, -0.003, 0)
  if (style.port) {
    box(slide, L * style.port, 0.004, slideWidth * 0.55, M.hole, L * 0.6, slideHeight / 2 - 0.001, slideWidth * 0.12)
    parts.hood = box(slide, L * style.port * 0.85, 0.003, slideWidth * 0.4, M.steelL, L * 0.6, slideHeight / 2 + 0.0015, slideWidth * 0.1)
    box(slide, 0.012, 0.004, 0.002, M.dark, L * 0.55, slideHeight * 0.15, slideWidth / 2 + 0.0008)
  }
  buildFixedBarrel(kit, slide.parent!, parts, { length: L, from: L * 0.5, y: 0.002, caliber: options.cal })
  parts.sights = buildIronSights(kit, { front: { parent: slide, support: slide, x: L - 0.008 }, rear: { parent: slide, support: slide, x: 0.009 }, look: style.sight })
}

