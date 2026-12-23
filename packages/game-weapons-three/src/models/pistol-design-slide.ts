import type * as THREE from 'three'
import type { ModelKit } from './kit'
import type { DesignName, PistolDesign } from './pistol-design-config'
import { buildFixedBarrel } from './pistol-barrel'
import { buildIronSights } from './pistol-sights'
import { slideBlock, slideCut } from './pistol-slot'
import type { ModelParts } from './types'

/** The hammer's slot of a design that has one: its end, half its width and how far under the slide's top it stops. */
const DESIGN_SLOT = { depth: 0.0082, half: 0.005, roof: 0.004 } as const

/** The slide of a design: body, serrations, ejection port, barrel tip, sights and the cuts that tell the pistols apart. */
export function buildDesignSlide(kit: ModelKit, slide: THREE.Group, parts: ModelParts, name: DesignName, design: PistolDesign, { length, metal }: { readonly length: number; readonly metal: THREE.Material }): void {
  const { M, box } = kit
  const { slideHeight: sh, slideWidth: sw } = design
  const slot = design.hasHammer ? { ...DESIGN_SLOT, top: sh / 2 - DESIGN_SLOT.roof } : null
  kit.roundness = design.slideRoundness
  slideBlock(kit, slide, { length, height: sh, width: sw, metal, slot })
  kit.roundness = null
  for (let i = 0; i < design.rearSerrations; i++) slideCut(kit, slide, { x: 0.008 + i * 0.0056, y: -0.001, wide: 0.0022, high: sh * 0.78, across: sw + 0.0014, tilt: design.rearSerrationTilt }, slot)
  for (let i = 0; i < design.frontSerrations; i++) box(slide, 0.0022, sh * 0.62, sw + 0.0014, M.dark, length * 0.74 + i * 0.0052, -0.001, 0)
  box(slide, length * 0.16, 0.004, sw * 0.55, M.hole, length * 0.6, sh / 2, sw * 0.12)
  box(slide, length * 0.13, 0.003, sw * 0.4, M.steelL, length * 0.6, sh / 2 + 0.0025, sw * 0.1)
  if (name === 'p320') {
    box(slide, 0.012, sh * 0.38, sw + 0.001, M.dark, length - 0.012, -sh * 0.05, 0, 0.5)
    box(slide, 0.006, 0.003, sw * 0.8, M.dark, length - 0.003, sh / 2 - 0.001, 0, -0.5)
  }
  if (name === 'usp') {
    const from = Math.max(length * 0.03, slot ? slot.depth + 0.0006 : 0)
    box(slide, length * 0.97 - from, 0.0012, sw + 0.001, M.dark, (length * 0.97 + from) / 2, -sh * 0.18, 0)
    box(slide, length * 0.5, 0.002, sw + 0.001, M.steelL, length * 0.4, sh * 0.34, 0)
  }
  if (name === 'p99') {
    box(slide, length * 0.3, 0.0045, sw + 0.001, M.hole, length * 0.3, sh * 0.2, 0)
    box(slide, 0.016, 0.003, 0.009, M.steelL, length * 0.52, sh / 2 + 0.0004, 0)
    box(slide, length * 0.34, sh * 0.8, sw + 0.004, metal, length * 0.81, -sh * 0.02, 0)
  }
  buildFixedBarrel(kit, slide.parent!, parts, { length, from: length * 0.5, y: 0.002 })
  parts.sights = buildIronSights(kit, { front: { parent: slide, support: slide, x: length - 0.008 }, rear: { parent: slide, support: slide, x: 0.009 }, look: 'dots' })
}
