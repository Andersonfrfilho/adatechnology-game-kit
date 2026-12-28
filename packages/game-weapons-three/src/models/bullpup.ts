import { boreBottom, boreIn, boredX } from './muzzle-bore'
import type { ModelKit } from './kit'
import { heatify } from './kit'
import { scope } from './details'
import { buildFamasLook, buildSa80Look, buildTavorLook } from './bullpup-looks'
import type { BullpupLook } from './bullpup-looks'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

const LOOKS: Readonly<Record<string, (look: BullpupLook) => void>> = { famas: buildFamasLook, tavor: buildTavorLook, sa80: buildSa80Look }

/** The FAMAS, the Tavor and the L85A2 each have a body of their own; they keep the grip, magazine, bolt and muzzle anchors of this family. */
function buildBullpupLook(kit: ModelKit, options: ModelOptions, draw: (look: BullpupLook) => void): BuiltModel {
  const group = kit.group()
  const parts: ModelParts = { family: 'rifle', stroke: 0.06, glow: [] }
  draw({ kit, group, parts, length: (options.L ?? 0) / 1000 })
  return { group, parts }
}

/** Port of the gallery's `bullpup`: the rifle (AUG). */
export function buildBullpup(kit: ModelKit, options: ModelOptions): BuiltModel {
  const { M, box, cylinderX } = kit
  const look = options.look ? LOOKS[options.look] : undefined
  if (look) return buildBullpupLook(kit, options, look)
  const group = kit.group()
  const L = (options.L ?? 0) / 1000
  const barrel = (options.B ?? 0) / 1000
  const bodyLength = Math.max(0.32, L - barrel * 0.72)
  const body = M.olive
  const parts: ModelParts = { family: 'rifle', stroke: 0.06, glow: [] }
  box(group, bodyLength - 0.002, 0.075, 0.042, body, bodyLength / 2 + 0.001, 0, 0)
  box(group, bodyLength * 0.9, 0.02, 0.044, M.dark, bodyLength * 0.5, -0.02, 0)
  box(group, 0.032, 0.13, 0.044, M.rubber, 0.016, -0.025, 0)
  const gx = bodyLength * 0.8
  const grip = kit.pivot(group, gx, -0.085, 0)
  grip.rotation.z = -0.25
  parts.grip = grip
  box(grip, 0.03, 0.1, 0.03, M.poly, 0, 0, 0)
  box(group, 0.1, 0.006, 0.03, body, gx + 0.01, -0.06, 0)
  parts.trigger = box(group, 0.004, 0.016, 0.004, M.dark, gx + 0.02, -0.05, 0, 0.15)
  const radius = 0.0085
  const bore = boreIn(options.cal, radius)
  heatify(parts.glow, boredX(kit, group, { radius, bore, length: barrel, material: M.metal, x: L - barrel / 2, y: 0.012 }))
  boreBottom(kit, group, { muzzle: L, bore, y: 0.012 })
  box(group, 0.05, 0.024, 0.002, M.hole, bodyLength * 0.25, 0.005, 0.0212)
  const bolt = kit.pivot(group)
  parts.bolt = bolt
  box(bolt, 0.044, 0.02, 0.006, M.steelL, bodyLength * 0.25, 0.005, 0.0212)
  const magazine = kit.pivot(group, gx - 0.11, -0.03, 0)
  magazine.rotation.z = 0.14
  parts.mag = magazine
  box(magazine, 0.05, 0.14, 0.026, M.glass, 0, -0.07, 0)
  for (let i = 0; i < 6; i++) cylinderX(magazine, 0.003, 0.04, M.brass, 0, -0.01 - i * 0.02, 0, 6)
  parts.magDrop = 0.18
  scope(kit, group, 2, bodyLength * 0.5, 0.04, 0)
  box(group, 0.2, 0.03, 0.02, body, bodyLength * 0.62, 0.048, 0)
  box(group, 0.026, 0.075, 0.026, body, bodyLength + 0.05, -0.05, 0, 0.1)
  parts.muzzle = kit.mark(group, L + 0.01, 0.012, 0)
  if (options.eject === 'down') {
    box(group, 0.05, 0.002, 0.024, M.hole, bodyLength * 0.25, -0.0385, 0)
    parts.eject = kit.mark(group, bodyLength * 0.25, -0.042, 0)
    parts.ejectSide = 'down'
  } else parts.eject = kit.mark(group, bodyLength * 0.25, 0.005, 0.03)
  return { group, parts }
}
