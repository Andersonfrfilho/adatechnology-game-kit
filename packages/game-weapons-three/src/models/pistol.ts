import type * as THREE from 'three'
import type { ModelKit } from './kit'
import { isDesignName } from './pistol-design-config'
import { buildDesignedPistol } from './pistol-design'
import { buildPistol92 } from './pistol-92'
import { buildDeagle } from './pistol-deagle'
import { buildPolymerFrame } from './pistol-frame'
import { buildCurvedTrigger, buildTriggerGuard } from './pistol-guard'
import { cartridgeLengthOf, slideStrokeOf } from './pistol-barrel'
import { OPEN_BORE, buildSlide } from './pistol-slide'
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
  const { M, box, cylinderZ, sphere } = kit
  const { length: L, height: h, width: w } = size
  const fm = materials.frame
  if (style.inset) {
    box(group, L * 0.9, h * 0.35, w * 0.12, fm, L * 0.47, -h * 0.32, w * 0.47)
    box(group, L * 0.9, h * 0.35, w * 0.12, fm, L * 0.47, -h * 0.32, -w * 0.47)
  }
  const frameLength = style.tri ? L * 0.66 : L * 0.8
  const moulded = style.grip === 'finger'
  kit.roundness = style.rf
  if (!moulded) box(group, frameLength, 0.016, w * 0.92, fm, frameLength / 2 + L * 0.06, -h / 2 - 0.008, 0)
  kit.roundness = null
  if (moulded) box(group, 0.005, 0.003, w * 0.8, M.dark, L * 0.74, -h / 2 - 0.0125, 0)
  else if (style.rail) for (let i = 0; i < (style.slope ? 5 : 3); i++) box(group, 0.004, 0.003, w * 0.96, M.dark, L * 0.62 + i * 0.009, -h / 2 - 0.017, 0)
  const isGlock = options.st === 'glock' || !options.st
  if (isGlock) {
    box(group, 0.008, 0.004, 0.003, M.dark, L * 0.5, -h / 2 - 0.003, -w / 2 - 0.0012)
    box(group, 0.008, 0.004, 0.003, M.dark, L * 0.5, -h / 2 - 0.003, w / 2 + 0.0012)
  }
  if (style.slideStop) {
    box(group, 0.03, 0.006, 0.003, M.dark, L * 0.42, -h / 2 - 0.002, -w / 2 - 0.0014)
    sphere(group, 0.0028, M.dark, L * 0.55, -h / 2 - 0.003, w / 2 + 0.001, 1)
  } else box(group, 0.012, 0.004, 0.003, M.dark, L * 0.45, -h / 2 - 0.003, -w / 2 - 0.0012)
  if (style.decock === 'frame') box(group, 0.01, 0.012, 0.003, M.dark, L * 0.38, -h / 2 - 0.012, -w / 2 - 0.0014, 0.6)
  if (style.safety === 'thumb') parts.safety = box(group, 0.014, 0.006, 0.004, M.dark, 0.02, -h / 2 - 0.002, -w / 2 - 0.0016)
  const fullLength = options.gl ?? 0.105
  const gx = 0.034 + (L - 0.2) * 0.15
  const gripWidth = style.gw
  const magazineDepth = cartridgeLengthOf(options.cal) + MAGAZINE_WALLS
  const strapFront = style.grip === 'chunky' ? 0.006 : 0
  const gripDepth = magazineDepth + GRIP_STRAPS - strapFront
  // the front strap stays under the trigger guard: the depth goes to the backstrap
  const back = (gripDepth - (style.grip === 'chunky' ? 0.036 : 0.032)) / 2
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
  if (style.grip === 'wood' || style.grip === 'star') {
    box(grip, gripDepth * 0.86, gripLength, gripWidth * 0.9, fm, 0, 0, 0)
    box(grip, gripDepth * 0.8, gripLength * 0.86, 0.004, materials.grip, 0.001, -0.002, (gripWidth / 2 - 0.0016))
    box(grip, gripDepth * 0.8, gripLength * 0.86, 0.004, materials.grip, 0.001, -0.002, -(gripWidth / 2 - 0.0016))
    if (style.grip === 'wood') {
      for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) box(grip, 0.003, 0.003, 0.0012, M.woodL, -0.006 + j * 0.012, -gripLength * 0.3 + i * 0.012, (gripWidth / 2 + 0.0006), 0, 0, 0)
      cylinderZ(grip, 0.0035, 0.0015, M.brass, 0, gripLength * 0.25, (gripWidth / 2 + 0.0008), 10)
      cylinderZ(grip, 0.0035, 0.0015, M.brass, 0, -gripLength * 0.3, (gripWidth / 2 + 0.0008), 10)
    } else cylinderZ(grip, 0.008, 0.0015, M.dark, 0, gripLength * 0.1, (gripWidth / 2 + 0.0008), 5)
  } else if (!moulded) box(grip, gripDepth, gripLength, gripWidth, materials.grip, 0, 0, 0)
  kit.roundness = null
  if (style.grip === 'panel' || style.grip === 'rubber' || style.grip === 'chunky') for (let i = 0; i < 6 && 0.018 + i * 0.013 < gripLength - 0.008; i++) box(grip, gripDepth * 0.75, 0.0025, gripWidth + 0.001, M.dark, 0.002, -gripLength / 2 + 0.018 + i * 0.013, 0)
  if (style.grip === 'chunky') box(grip, 0.008, gripLength * 0.8, gripWidth * 0.9, materials.grip, gripDepth / 2 + 0.002, -0.004, 0)
  if (style.beaver) {
    box(group, 0.026, 0.008, w * 0.9, fm, -0.004, -h / 2 - 0.004, 0, 0.25)
    box(grip, 0.006, gripLength * 0.55, gripWidth * 0.86, fm, -gripDepth * 0.43 - 0.0005, gripLength * 0.18, 0)
  } else if (!moulded) box(group, 0.02, 0.009, w * 0.9, fm, 0.004, -h / 2 - 0.006, 0)
  if (style.lanyard) {
    const ring = kit.torus(grip, new kit.THREE.TorusGeometry(0.005, 0.0013, 6, 12), M.dark, -0.012, -gripLength / 2 + 0.004, 0)
    ring.position.set(-0.012, -gripLength / 2 + 0.004, 0)
  }
  const magazine = kit.pivot(grip)
  parts.mag = magazine
  parts.magDrop = gripLength * 1.15
  box(magazine, magazineDepth, gripLength - 0.0005, w * 0.72, M.dark, 0.002, -0.00275, 0)
  if (style.grip === 'chunky') box(magazine, gripDepth * 0.98, 0.01, gripWidth * 1.02, M.poly, 0.003, -gripLength / 2 - 0.004, 0)
  else if (style.flush || style.grip === 'wood') box(magazine, gripDepth * 0.82, 0.006, gripWidth * 0.84, M.steel, 0.002, -gripLength / 2 - 0.002, 0)
  else box(magazine, gripDepth * 0.94, 0.006, gripWidth * 1.02, M.dark, 0.003, -gripLength / 2 - 0.002, 0)
  // the front strap's line, by its height
  const half = gripDepth / 2 + (style.grip === 'wood' || style.grip === 'star' ? -gripDepth * 0.07 : 0)
  const strapAt = (y: number): number => grip.position.x + half * cos - ((y - grip.position.y - half * sin) / cos) * sin
  if (moulded) {
    buildPolymerFrame(kit, group, fm, { top: -h / 2 - 0.0004, length: L * 0.86, grip, rake: style.ga, depth: gripDepth, gripLength, gripWidth, width: w * 0.96, strapAt })
    // the magazine's catch behind the trigger
    box(group, 0.005, 0.008, 0.003, M.dark, strapAt(-h / 2 - 0.024) - 0.007, -h / 2 - 0.024, -gripWidth / 2 + 0.0008)
  }
  return { gx, ty: -h / 2, strapAt }
}

/** Port of the gallery's `pistol` (Galeria 3D do Arsenal): slide, frame, grip, magazine, trigger and hammer, in the order the page adds them. */
export function buildPistol(kit: ModelKit, options: ModelOptions): BuiltModel {
  if (options.design && isDesignName(options.design)) return buildDesignedPistol(kit, options, options.design)
  if (options.st === 'beretta') return buildPistol92(kit, options)
  if (options.st === 'deagle') return buildDeagle(kit, options)
  const { M, box } = kit
  const style = { ...STYLES[options.st ?? 'glock'], ...(options.hammer ? { hammer: options.hammer } : {}) } as PistolStyle
  const group = kit.group()
  const parts: ModelParts = { family: 'pistol', kick: options.deagle ? 1.8 : 0.6, glow: [] }
  const size: PistolSize = { length: ((options.L ?? 0) / 1000) * 0.97, height: (options.h ?? 0.031) * (style.tall ?? 1), width: options.deagle ? 0.032 : style.flush ? 0.024 : 0.025 }
  const { length: L, height: h, width: w } = size
  const slideMetal = options.steel ? M.steel : options.stain ? M.steelL : style.grip === 'finger' ? M.pistolSteel : M.metal
  const frameMetal = style.grip === 'finger' ? M.pistolPolymer : style.frame === 'poly' ? M.poly : slideMetal
  const gripMaterial = style.grip === 'wood' ? M.wood : style.grip === 'star' ? M.bake : style.grip === 'rubber' ? M.rubber : M.poly
  const slide = kit.pivot(group)
  parts.slide = slide
  parts.stroke = slideStrokeOf(L, options.cal)
  buildSlide(kit, slide, parts, options, style, size, slideMetal)
  const { gx, ty, strapAt } = buildFrame(kit, group, parts, options, style, size, { frame: frameMetal, grip: gripMaterial })
  buildTriggerGuard(kit, group, frameMetal, { shape: style.guard, strapAt, front: gx + GUARD_FRONT, bar: ty - GUARD_DROP, frame: ty - 0.009 })
  const isGlock = options.st === 'glock' || !options.st
  parts.trigger = buildCurvedTrigger(kit, group, isGlock ? M.dark : M.steel, gx + 0.042, ty - 0.026)
  if (isGlock) box(parts.trigger, 0.0015, 0.009, 0.0025, M.metal, -0.0006, 0, 0)
  if (style.hammer) {
    // at rest behind the slide, its spur under the line of the sights: the eye looks over it through the notch
    const hammer = kit.pivot(group, -0.003, h / 2 - (style.hammer === 'ring' ? 0.0175 : 0.0165), 0)
    parts.hammer = hammer
    if (style.hammer === 'ring') {
      box(hammer, 0.006, 0.012, 0.006, M.dark, -0.002, 0.004, 0, 0.3)
      kit.torus(hammer, new kit.THREE.TorusGeometry(0.0045, 0.0016, 6, 12), M.dark, -0.004, 0.012, 0)
    } else if (style.hammer === 'big') box(hammer, 0.014, 0.02, 0.009, M.dark, -0.004, 0.007, 0, 0.35)
    else {
      box(hammer, 0.008, 0.016, 0.007, M.dark, -0.002, 0.006, 0, 0.3)
      box(hammer, 0.008, 0.004, 0.008, M.dark, -0.006, 0.013, 0, 0.3)
    }
  }
  parts.muzzle = kit.mark(group, L + 0.006, style.tri ? h * 0.08 : style.open ? h * OPEN_BORE : 0.002, 0)
  parts.eject = kit.mark(group, L * 0.6, h / 2, w * 0.25)
  return { group, parts }
}
