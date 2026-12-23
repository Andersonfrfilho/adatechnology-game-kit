import type * as THREE from 'three'
import type { ModelKit } from './kit'
import { heatify } from './kit'
import { buildFixedBarrel } from './pistol-barrel'
import { buildIronSights } from './pistol-sights'
import type { Material, PistolSize, PistolStyle } from './pistol-style'
import { slideBlock, slideCut } from './pistol-slot'
import type { HammerSlot } from './pistol-slot'
import type { ModelOptions, ModelParts } from './types'

const PI = Math.PI

/** How high the bore of an open-topped slide lies, of the slide's height: the barrel shows over the slide's low walls. */
export const OPEN_BORE = 0.12

/** Where the hammer of a style hangs in its slot: its pivot and the slot round it, in the slide's frame. */
export const hammerPlaceOf = (style: PistolStyle, size: PistolSize): { readonly pivot: readonly [number, number]; readonly slot: HammerSlot } | null => {
  if (!style.hammer) return null
  const roof = (style.inset ? size.height * 0.92 : size.height) / 2
  if (style.hammer === 'ring') return { pivot: [0.003, roof - 0.0218], slot: { depth: 0.0092, top: roof - 0.003, half: 0.0047 } }
  return { pivot: [0.003, roof - 0.0197], slot: { depth: 0.0088, top: roof - 0.0042, half: 0.005 } }
}

/** The slide: its body by style, serrations, ejection port, barrel tip, sights and the small controls that ride on it. */
export function buildSlide(kit: ModelKit, slide: THREE.Group, parts: ModelParts, options: ModelOptions, style: PistolStyle, size: PistolSize, metal: Material): void {
  const { M, box, cylinderX } = kit
  const { length: L, width: w } = size
  const slideHeight = style.inset ? size.height * 0.92 : size.height
  const slideWidth = style.inset ? w * 0.86 : w
  const slot = hammerPlaceOf(style, size)?.slot ?? null
  kit.roundness = style.rf
  if (style.tri) box(slide, L * 0.42, slideHeight, slideWidth, metal, L * 0.21, 0, 0)
  else if (style.open) {
    box(slide, L * 0.45, slideHeight, slideWidth, metal, L * 0.225, 0, 0)
    box(slide, L * 0.55, slideHeight * 0.62, slideWidth, metal, L * 0.72, -slideHeight * 0.19, 0)
  } else slideBlock(kit, slide, { length: L, height: slideHeight, width: slideWidth, metal, slot })
  kit.roundness = null
  for (let i = 0; i < (style.flush ? 9 : 7); i++) slideCut(kit, slide, { x: 0.007 + i * 0.0052, y: -0.002, wide: 0.0022, high: slideHeight * 0.72, across: slideWidth + 0.0014 }, slot)
  if (style.frontSer) for (let i = 0; i < 5; i++) box(slide, 0.0022, slideHeight * 0.6, slideWidth + 0.0014, M.dark, L * 0.76 + i * 0.0052, -0.003, 0)
  if (style.port) {
    box(slide, L * style.port, 0.004, slideWidth * 0.55, M.hole, L * 0.6, slideHeight / 2 - 0.001, slideWidth * 0.12)
    parts.hood = box(slide, L * style.port * 0.85, 0.003, slideWidth * 0.4, M.steelL, L * 0.6, slideHeight / 2 + 0.0015, slideWidth * 0.1)
    box(slide, 0.012, 0.004, 0.002, M.dark, L * 0.55, slideHeight * 0.15, slideWidth / 2 + 0.0008)
  }
  if (style.tri) {
    const tube = new kit.THREE.Mesh(new kit.THREE.CylinderGeometry(0.016, 0.016, L * 0.6, 3), metal)
    tube.castShadow = tube.receiveShadow = true
    tube.rotation.set(0, 0, -PI / 2)
    tube.rotateY(PI / 6)
    tube.position.set(L * 0.7, slideHeight * 0.08, 0)
    slide.add(tube)
    heatify(parts.glow, tube)
    box(slide, L * 0.6, 0.006, 0.012, metal, L * 0.7, slideHeight * 0.38, 0)
    for (let i = 0; i < 6; i++) box(slide, 0.008, 0.003, 0.013, M.hole, L * 0.45 + i * 0.04, slideHeight * 0.41, 0)
  }
  if (style.bushing) {
    heatify(parts.glow, cylinderX(slide, 0.0078, 0.006, M.steelL, L + 0.002, 0.001, 0, 18))
    cylinderX(slide, 0.0045, 0.004, M.steel, L + 0.002, -0.012, 0, 12)
  }
  if (style.tri) {
    heatify(parts.glow, cylinderX(slide, 0.0072, 0.004, M.dark, L + 0.0015, slideHeight * 0.08, 0, 18))
    cylinderX(slide, 0.0034, 0.005, M.hole, L + 0.0025, slideHeight * 0.08, 0, 12)
  } else buildFixedBarrel(kit, slide.parent!, parts, style.open ? { length: L, from: L * 0.42, y: slideHeight * OPEN_BORE } : { length: L, from: L * 0.5, y: 0.002 })
  parts.sights = buildIronSights(kit, { front: { parent: slide, support: slide, x: L - 0.008 }, rear: { parent: slide, support: slide, x: 0.009 }, look: style.sight })
  if (style.decock === 'slide') {
    box(slide, 0.012, 0.008, 0.004, M.dark, 0.02, slideHeight * 0.15, slideWidth / 2 + 0.002, 0.3)
    box(slide, 0.012, 0.008, 0.004, M.dark, 0.02, slideHeight * 0.15, -slideWidth / 2 - 0.002, 0.3)
  }
  if (style.safety === 'slide') parts.safety = box(slide, 0.012, 0.008, 0.004, M.dark, 0.018, slideHeight * 0.1, -slideWidth / 2 - 0.002, 0.2)
  if (options.sel) {
    const selector = box(slide, 0.01, 0.008, 0.003, M.dark, 0.014, -slideHeight * 0.2, slideWidth / 2 + 0.0014)
    parts.safety ??= selector
  }
}

