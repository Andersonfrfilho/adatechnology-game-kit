import type * as THREE from 'three'
import type { ModelKit } from './kit'
import { buildPistol57 } from './pistol-57'
import { buildPistol92 } from './pistol-92'
import { buildTracedPistol } from './pistol-traced'
import { TRACED } from './traces'
import { buildCurvedTrigger, buildTriggerGuard } from './pistol-guard'
import { cartridgeLengthOf, slideStrokeOf } from './pistol-barrel'
import { buildSlide, hammerPlaceOf } from './pistol-slide'
import type { Material, PistolSize, PistolStyle } from './pistol-style'
import { STYLES } from './pistol-style'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

/** What a magazine adds to the length of the round it holds, front to back, and what the front strap and the backstrap add to the magazine, metres. */
const MAGAZINE_WALLS = 0.004
const GRIP_STRAPS = 0.014

/** How far under the slide the trigger guard's bar is, metres: a gloved finger goes between it and the frame (the pistols drawn from their photos have 43 to 45 mm). */
const GUARD_DROP = 0.044
/** How far before the grip's middle the guard's front is, metres. */
const GUARD_FRONT = 0.07

/** Frame, grip and magazine below the slide. Returns the grip x and the trigger guard line the guard is drawn from. */
function buildFrame(kit: ModelKit, group: THREE.Group, parts: ModelParts, options: ModelOptions, style: PistolStyle, size: PistolSize, materials: { frame: Material; grip: Material }): { gx: number; ty: number; strapAt: (y: number) => number } {
  const { M, box } = kit
  const { length: L, height: h, width: w } = size
  const fm = materials.frame
  if (style.inset) {
    box(group, L * 0.9, h * 0.35, w * 0.12, fm, L * 0.47, -h * 0.32, w * 0.47)
    box(group, L * 0.9, h * 0.35, w * 0.12, fm, L * 0.47, -h * 0.32, -w * 0.47)
  }
  const frameLength = L * 0.8
  kit.roundness = style.rf
  box(group, frameLength, 0.016, w * 0.92, fm, frameLength / 2 + L * 0.06, -h / 2 - 0.008, 0)
  kit.roundness = null
  if (style.rail) for (let i = 0; i < 3; i++) box(group, 0.004, 0.003, w * 0.96, M.dark, L * 0.62 + i * 0.009, -h / 2 - 0.017, 0)
  box(group, 0.012, 0.004, 0.003, M.dark, L * 0.45, -h / 2 - 0.003, -w / 2 - 0.0012)
  const fullLength = options.gl ?? 0.105
  const gx = 0.034 + (L - 0.2) * 0.15
  const gripWidth = style.gw
  const magazineDepth = cartridgeLengthOf(options.cal) + MAGAZINE_WALLS
  const gripDepth = magazineDepth + GRIP_STRAPS
  // the front strap stays under the trigger guard: the depth goes to the backstrap
  const back = (gripDepth - 0.032) / 2
  const sin = Math.sin(style.ga)
  const cos = Math.cos(style.ga)
  const fullY = -h / 2 - fullLength / 2 + 0.006 - back * sin
  // the raked grip's top rear corner stays under the slide: wider than the slide, it would stand out of its flanks
  const cut = Math.max(0, (fullY + (fullLength / 2) * cos - (gripDepth / 2) * sin + h / 2 + 0.0005) / cos)
  const gripLength = fullLength - cut
  const grip = kit.pivot(group, gx - back * cos + (cut / 2) * sin, fullY - (cut / 2) * cos, 0)
  grip.rotation.z = style.ga
  parts.grip = grip
  kit.roundness = 0.3
  box(grip, gripDepth, gripLength, gripWidth, materials.grip, 0, 0, 0)
  kit.roundness = null
  if (style.grip === 'panel' || style.grip === 'rubber') for (let i = 0; i < 6 && 0.018 + i * 0.013 < gripLength - 0.008; i++) box(grip, gripDepth * 0.75, 0.0025, gripWidth + 0.001, M.dark, 0.002, -gripLength / 2 + 0.018 + i * 0.013, 0)
  box(group, 0.02, 0.009, w * 0.9, fm, 0.004, -h / 2 - 0.006, 0)
  const magazine = kit.pivot(grip)
  parts.mag = magazine
  parts.magDrop = gripLength * 1.15
  box(magazine, magazineDepth, gripLength - 0.0005, w * 0.72, M.dark, 0.002, -0.00275, 0)
  box(magazine, gripDepth * 0.94, 0.006, gripWidth * 1.02, M.dark, 0.003, -gripLength / 2 - 0.002, 0)
  // the front strap's line, by its height
  const half = gripDepth / 2
  const strapAt = (y: number): number => grip.position.x + half * cos - ((y - grip.position.y - half * sin) / cos) * sin
  return { gx, ty: -h / 2, strapAt }
}

/** Port of the gallery's `pistol` (Galeria 3D do Arsenal): slide, frame, grip, magazine, trigger and hammer, in the order the page adds them. */
export function buildPistol(kit: ModelKit, options: ModelOptions): BuiltModel {
  const traced = options.design ? TRACED[options.design] : undefined
  if (traced) return buildTracedPistol(kit, options, traced.trace, { slide: kit.M[traced.slide], frame: kit.M[traced.frame], grip: kit.M[traced.grip] })
  if (options.st === 'beretta') return buildPistol92(kit, options)
  if (options.st === 'fiveseven') return buildPistol57(kit, options)
  const { M, box } = kit
  const style = { ...STYLES[options.st ?? 'taurus'], ...(options.hammer ? { hammer: options.hammer } : {}) } as PistolStyle
  const group = kit.group()
  const parts: ModelParts = { family: 'pistol', kick: 0.6, glow: [] }
  const size: PistolSize = { length: ((options.L ?? 0) / 1000) * 0.97, height: (options.h ?? 0.031), width: 0.025 }
  const { length: L, height: h, width: w } = size
  const { coat } = options
  const slideMetal = coat?.slide ? M[coat.slide] : options.steel ? M.steel : options.stain ? M.steelL : M.metal
  const frameMetal = coat?.frame ? M[coat.frame] : style.frame === 'poly' ? M.poly : slideMetal
  const gripMaterial = style.grip === 'rubber' ? M.rubber : M.poly
  const slide = kit.pivot(group)
  parts.slide = slide
  parts.stroke = slideStrokeOf(L, options.cal)
  buildSlide(kit, slide, parts, options, style, size, slideMetal)
  const { gx, ty, strapAt } = buildFrame(kit, group, parts, options, style, size, { frame: frameMetal, grip: gripMaterial })
  buildTriggerGuard(kit, group, frameMetal, { shape: style.guard, strapAt, front: gx + GUARD_FRONT, bar: ty - GUARD_DROP, frame: ty - 0.009 })
  parts.trigger = buildCurvedTrigger(kit, group, M.steel, gx + 0.042, ty - 0.026)
  const place = hammerPlaceOf(style, size)
  if (place) {
    // at rest in the slot of the slide, its spur behind and under the line of the sights: the eye looks over it through the notch
    const hammer = kit.pivot(group, ...place.pivot, 0)
    parts.hammer = hammer
    box(hammer, 0.008, 0.016, 0.007, M.dark, -0.002, 0.006, 0, 0.3)
    box(hammer, 0.008, 0.004, 0.008, M.dark, -0.006, 0.013, 0, 0.3)
  }
  parts.muzzle = kit.mark(group, L + 0.006, 0.002, 0)
  parts.chamber = kit.mark(group, L * (0.6 - style.port / 2), 0.002, 0)
  parts.eject = kit.mark(group, L * 0.6, h / 2, w * 0.25)
  return { group, parts }
}
