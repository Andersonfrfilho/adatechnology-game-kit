import { captured } from './capture'
import { buttpad, swivel } from './details'
import { extrudedProfile } from './extruded-profile'
import { heatify } from './kit'
import type { ModelKit, Parent } from './kit'
import { boreBottom, boreIn, boredX } from './muzzle-bore'
import { buildAngularGuard, buildCurvedTrigger } from './pistol-guard'
import { sidePlate, type Outline } from './side-plate'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

// The Saiga-12 with the side stock and the 430 mm barrel (the Commons photo Saiga_12K, mirrored; the manual of the importer EAA for the right side): metres, x from the butt to the muzzle,
// y up, z to the right.

const RECEIVER = { start: 0.27, end: 0.54, height: 0.07, width: 0.038 } as const
const BARREL_Y = 0.0105
const GRIP_X = 0.336
const TRIGGER_X = 0.36
const MAGAZINE_X = 0.475
const HANDGUARD_END = 0.775
/** The ejection port: rear, front, bottom, top. */
const PORT = [0.433, 0.516, -0.003, 0.025] as const
const STROKE = 0.085
/** Where the safety turns: the rear of its long lever. */
const SAFETY_PIN = { x: 0.345, y: -0.001 } as const

/** Saiga-12: the Kalashnikov action for 12 gauge, box magazine rocked in ahead of the trigger guard, big safety lever and charging handle on the right. */
export function buildSaiga(kit: ModelKit, options: ModelOptions): BuiltModel {
  const { M, box, cylinderX, cylinderZ } = kit
  const group = kit.group()
  const length = (options.L ?? 0) / 1000
  const barrelLength = (options.B ?? 0) / 1000
  const radius = options.br ?? 0.0115
  const bore = boreIn('12 ga', radius)
  const parts: ModelParts = { family: 'rifle', glow: [] }
  const { start: x0, end: x1, height: hR, width: wR } = RECEIVER
  const half = wR / 2
  const bottom = -hR / 2

  // the stamped receiver, hollow where the port is: a left wall and floor, and the right wall the port is cut through
  const shell: Outline = [[x0, bottom + 0.008], [x0 + 0.03, bottom], [x1, bottom], [x1, hR / 2], [x0, hR / 2]]
  sidePlate(kit, group, shell, -half, 0.006, M.metal)
  sidePlate(kit, group, shell, 0.006, half, M.metal, PORT)
  box(group, PORT[1] - PORT[0] + 0.004, PORT[3] - PORT[2] + 0.004, 0.0016, M.hole, (PORT[0] + PORT[1]) / 2, (PORT[2] + PORT[3]) / 2, 0.009)
  extrudedProfile(kit, group, [[x0 + 0.01, 0.035], [x0 + 0.012, 0.042], [x0 + 0.05, 0.048], [x1 - 0.06, 0.048], [x1 - 0.047, 0.045], [x1 - 0.047, 0.035]], wR * 0.76, M.metal)
  for (const [x, y] of [[x0 + 0.02, 0.018], [x1 - 0.012, 0.024], [x1 - 0.012, -0.02], [TRIGGER_X, -0.018]] as const) cylinderZ(group, 0.0035, wR + 0.003, M.steel, x, y, 0, 8)
  // the rear sight on its block over the trunnion
  box(group, 0.035, 0.022, wR * 0.62, M.metal, x1 - 0.022, 0.043, 0)
  box(group, 0.006, 0.01, wR * 0.5, M.dark, x1 - 0.03, 0.058, 0)

  const bolt = kit.pivot(group)
  parts.bolt = bolt
  parts.stroke = STROKE
  box(bolt, PORT[1] - PORT[0] - 0.006, 0.022, 0.005, M.steelL, (PORT[0] + PORT[1]) / 2, BARREL_Y, 0.0135)
  box(bolt, 0.012, 0.01, 0.026, M.metal, PORT[1] - 0.009, BARREL_Y - 0.002, half + 0.008)
  cylinderX(bolt, 0.0065, 0.016, M.metal, PORT[1] - 0.009, BARREL_Y - 0.002, half + 0.023, 12)

  // the safety: up it covers the port's slot and blocks the handle, down (as drawn) it fires
  const safety = kit.pivot(group, SAFETY_PIN.x, SAFETY_PIN.y, half + 0.0015)
  parts.safety = safety
  cylinderZ(safety, 0.008, 0.005, M.metal, 0, 0, 0, 12)
  box(safety, 0.135, 0.009, 0.003, M.metal, 0.066, -0.01, 0, -0.147)
  box(safety, 0.014, 0.014, 0.007, M.metal, 0.133, -0.022, 0.002)

  parts.trigger = buildCurvedTrigger(kit, group, M.dark, TRIGGER_X, bottom - 0.0105)
  buildAngularGuard(kit, group, M.metal, GRIP_X + 0.031, bottom)
  const grip = kit.pivot(group, GRIP_X - 0.012, bottom - 0.046, 0)
  grip.rotation.z = -0.3
  parts.grip = grip
  box(grip, 0.032, 0.105, 0.028, M.poly, 0, 0, 0)
  for (let i = 0; i < 2; i++) box(grip, 0.022, 0.004, 0.031, M.dark, 0, 0.004 - i * 0.018, 0)
  box(grip, 0.034, 0.008, 0.03, M.poly, 0, -0.052, 0)

  // the paddle behind the magazine, pushed ahead to free it
  const release = kit.pivot(group, MAGAZINE_X - 0.051, bottom - 0.001, 0)
  release.name = 'mag-release'
  parts.magRelease = release
  box(release, 0.005, 0.028, 0.012, M.metal, 0, -0.013, 0, 0.12)

  const magazine = kit.pivot(group, MAGAZINE_X, bottom, 0)
  parts.mag = magazine
  parts.magDrop = 0.18
  sidePlate(kit, magazine, [[-0.042, 0.006], [0.042, 0.006], [0.046, -0.045], [0.056, -0.093], [0.072, -0.139], [-0.004, -0.155], [-0.022, -0.103], [-0.037, -0.05]], -0.0135, 0.0135, M.dark)
  for (const [x, y, turn] of [[-0.006, -0.066, 0.24], [0.022, -0.064, 0.24]] as const) box(magazine, 0.006, 0.11, 0.0305, M.poly, x, y, 0, turn)
  box(magazine, 0.012, 0.007, 0.02, M.metal, 0.046, -0.003, 0)

  // the polymer forend round the barrel, with the gas tube showing over it
  extrudedProfile(kit, group, [[x1 + 0.002, -0.036], [x1 + 0.002, 0.03], [HANDGUARD_END - 0.03, 0.028], [HANDGUARD_END - 0.002, 0.022], [HANDGUARD_END - 0.002, -0.028], [HANDGUARD_END - 0.03, -0.04], [x1 + 0.025, -0.044]], 0.042, M.poly)
  box(group, 0.11, 0.02, 0.05, M.dark, x1 + 0.1, -0.008, 0)
  cylinderX(group, 0.009, HANDGUARD_END - x1 + 0.01, M.metal, (x1 + HANDGUARD_END) / 2 + 0.005, BARREL_Y + 0.029, 0, 14)
  // the gas block and the front sight on it: they stay whatever the barrel
  box(group, 0.03, 0.044, 0.028, M.metal, HANDGUARD_END + 0.015, BARREL_Y + 0.016, 0)
  for (const side of [-1, 1]) box(group, 0.006, 0.026, 0.004, M.metal, HANDGUARD_END + 0.015, 0.06, side * 0.008)
  box(group, 0.003, 0.018, 0.003, M.dark, HANDGUARD_END + 0.015, 0.056, 0)
  swivel(kit, group, HANDGUARD_END - 0.05, -0.05)

  const drawBarrel = (parent: Parent, muzzle: number, rear: number): void => {
    heatify(parts.glow, boredX(kit, parent, { radius, bore, length: muzzle - 0.02 - rear, material: M.metal, x: (rear + muzzle - 0.02) / 2, y: BARREL_Y, segments: 20 }))
    boredX(kit, parent, { radius: radius + 0.003, bore, length: 0.034, material: M.metal, x: muzzle - 0.017, y: BARREL_Y, segments: 20 })
    boreBottom(kit, parent, { muzzle, bore, y: BARREL_Y })
  }
  const barrel = captured(group, () => drawBarrel(group, length, x1 - 0.01))
  parts.barrelRun = {
    length: barrelLength,
    meshes: barrel,
    draw(parent, swapped) {
      drawBarrel(parent, length - barrelLength + swapped, x1 - 0.01)
      return []
    },
  }

  parts.stockMeshes = captured(group, () => {
    extrudedProfile(kit, group, [[0.012, -0.108], [0.012, 0.022], [x0 + 0.002, 0.024], [x0 + 0.002, -0.026], [0.24, -0.026], [0.17, -0.05], [0.05, -0.096]], 0.028, M.poly)
    buttpad(kit, group, 0.006, -0.044, 0.135, 0.034)
    box(group, 0.11, 0.018, 0.036, M.dark, 0.14, -0.012, 0, 0.05)
    swivel(kit, group, 0.08, -0.092)
  })

  const eject = (PORT[0] + PORT[1]) / 2
  parts.muzzle = kit.mark(group, length + 0.01, BARREL_Y, 0)
  parts.eject = kit.mark(group, eject, BARREL_Y, half + 0.006)
  parts.loadPort = kit.mark(group, x1 - 0.05, bottom - 0.004, 0)
  parts.topLoad = kit.mark(group, eject, hR / 2 + 0.004, 0)
  parts.frames = { length, barrelY: BARREL_Y, barrelRadius: radius, receiverStart: x0, receiverEnd: x1, receiverHeight: hR, receiverWidth: wR, handguardEnd: HANDGUARD_END, magazineX: MAGAZINE_X, gripX: GRIP_X, hasRail: false }
  return { group, parts }
}
