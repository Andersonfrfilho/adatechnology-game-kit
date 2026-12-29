import { captured } from './capture'
import { extrudedProfile } from './extruded-profile'
import { heatify } from './kit'
import type { ModelKit, Parent } from './kit'
import { boreBottom, boreIn, boredX } from './muzzle-bore'
import { buildBand, buildCurvedTrigger, buildLoopGuard } from './pistol-guard'
import { cartridgeLifter, control, crossBolt, hollowReceiver, roundHole, sharp } from './shotgun-parts'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

// The Franchi SPAS-12 with the metal stock folding over the top, as the Commons photos Franchi_SPAS-12_Shotgun.JPG and SPAS_12_Fixed_Stock_and_Folding_Stock.JPG and the controls of its
// manual: metres, x from the butt to the muzzle, y up, z to the right. The photos are in perspective and the manual gives no trigger pull: its place is an estimate.

const BARREL_Y = 0.0096
const RECEIVER = { rear: 0.29, front: 0.545, bottom: -0.032, top: 0.032, half: 0.022 } as const
const WINDOW = [0.4, 0.5, -0.004, 0.022] as const
const OPENING = [0.42, 0.52] as const
const TUBE = { radius: 0.0125, y: -0.0145, rear: 0.522, front: 0.94 } as const
const FOREND = { rear: 0.575, front: 0.792, bottom: -0.057 } as const
const SHIELD_END = 0.8
const STROKE = 0.09
const TRIGGER_X = 0.35
const SIGHT_Y = 0.058

export const buildSpas = (kit: ModelKit, options: ModelOptions): BuiltModel => sharp(kit, () => drawSpas(kit, options))

function drawSpas(kit: ModelKit, options: ModelOptions): BuiltModel {
  const { M, box, cylinderX, cylinderZ, sphere } = kit
  const group = kit.group()
  const length = (options.L ?? 0) / 1000
  const barrelLength = (options.B ?? 0) / 1000
  const radius = options.br ?? 0.0105
  const bore = boreIn('12 ga', radius)
  const parts: ModelParts = { family: 'pump', stroke: STROKE, glow: [] }
  const { rear, front, bottom, top, half } = RECEIVER

  hollowReceiver(kit, group, { outline: [[rear, bottom], [front, bottom], [front, top], [rear + 0.025, top], [rear, top - 0.014]], rear, front, bottom, top, half, material: M.metal, window: WINDOW, opening: OPENING })
  cartridgeLifter(kit, group, parts, OPENING, bottom + 0.012)

  const bolt = kit.pivot(group)
  parts.bolt = bolt
  box(bolt, WINDOW[1] - WINDOW[0] - 0.002, 0.025, 0.006, M.steel, (WINDOW[0] + WINDOW[1]) / 2, 0.009, half - 0.0085)
  cylinderZ(bolt, 0.004, 0.02, M.metal, WINDOW[1] - 0.012, 0.009, half + 0.003, 10)
  sphere(bolt, 0.0062, M.metal, WINDOW[1] - 0.012, 0.009, half + 0.015, 1)

  // the two safeties (the button ahead of the trigger and the blade on the left of the guard), the carrier latch on the left and the magazine cut-off
  crossBolt(kit, group, parts, 0.384, -0.022, half * 2 + 0.008, M.dark)
  const lever = control(kit, group, 'safety-lever', 0.37, bottom - 0.004, -0.0075)
  parts.safety = lever
  box(lever, 0.005, 0.02, 0.002, M.steel, 0.002, -0.008, 0)
  cylinderZ(lever, 0.004, 0.004, M.metal, 0, 0, 0.001, 10)
  const latch = control(kit, group, 'carrier-latch', 0.405, -0.016, -half)
  box(latch, 0.018, 0.009, 0.005, M.dark, 0, 0, -0.0012)
  const cut = control(kit, group, 'magazine-cut', 0.525, -0.014, -half)
  cylinderZ(cut, 0.005, 0.006, M.dark, 0, 0, -0.0018, 10)

  parts.trigger = buildCurvedTrigger(kit, group, M.dark, TRIGGER_X, bottom - 0.0105)
  buildLoopGuard(kit, group, M.metal, TRIGGER_X + 0.007, bottom)
  extrudedProfile(kit, group, [[0.268, -0.03], [0.268, 0], [rear + 0.001, 0.014], [rear + 0.001, -0.03]], 0.032, M.poly)
  const grip = kit.pivot(group, 0.297, -0.072, 0)
  grip.rotation.z = -0.34
  parts.grip = grip
  box(grip, 0.04, 0.105, 0.031, M.poly, 0, 0, 0)
  for (let i = 0; i < 4; i++) box(grip, 0.043, 0.004, 0.034, M.dark, 0, -0.04 + i * 0.016, 0)

  // the folding stock: a drilled strut, the butt plate and the hook under it
  const stock = control(kit, group, 'stock-body', 0, 0, 0)
  const holes = Array.from({ length: 4 }, (_, i) => roundHole(kit, 0.06 + i * 0.035, -0.0165 + i * 0.0049, 0.005))
  extrudedProfile(kit, stock, [[0.012, -0.034], [rear + 0.002, 0.004], [rear + 0.002, 0.028], [0.012, -0.01]], 0.012, M.metal, holes)
  box(stock, 0.012, 0.068, 0.03, M.metal, 0.008, -0.04, 0)
  buildBand(kit, stock, [[0.013, -0.068], [0.014, -0.098], [0.03, -0.116], [0.056, -0.116], [0.074, -0.098], [0.077, -0.072]], 0.008, 0.012, M.metal)
  parts.stockMeshes = [stock]

  // rear notch on the receiver
  box(group, 0.02, 0.012, 0.022, M.metal, 0.318, top + 0.004, 0)
  for (const side of [-1, 1]) box(group, 0.008, SIGHT_Y - top - 0.006, 0.005, M.dark, 0.318, (SIGHT_Y + top + 0.006) / 2, side * 0.006)

  // the forend with its vertical grooves and, under its rear, the pump or semi-automatic button
  const pump = kit.pivot(group)
  parts.pump = pump
  const body = control(kit, pump, 'forend-body', 0, 0, 0)
  extrudedProfile(kit, body, [[FOREND.rear, -0.048], [FOREND.rear, 0], [FOREND.front - 0.03, 0.001], [FOREND.front, -0.016], [FOREND.front - 0.004, -0.043], [FOREND.front - 0.03, FOREND.bottom + 0.002], [FOREND.rear + 0.035, FOREND.bottom + 0.002]], 0.052, M.poly)
  for (const side of [-1, 1]) for (let i = 0; i < 10; i++) box(body, 0.005, 0.04, 0.004, M.dark, FOREND.rear + 0.022 + i * 0.016, -0.024, side * 0.028)
  const selector = control(kit, pump, 'mode-button', FOREND.rear + 0.022, -0.052, 0)
  parts.selector = selector
  box(selector, 0.016, 0.008, 0.014, M.dark, 0, -0.001, 0)

  const drawBarrel = (parent: Parent, muzzle: number): readonly [] => {
    const breech = length - barrelLength
    heatify(parts.glow, boredX(kit, parent, { radius, bore, length: muzzle - breech, material: M.metal, x: (breech + muzzle) / 2, y: BARREL_Y, segments: 20 }))
    boredX(kit, parent, { radius: radius + 0.004, bore, length: 0.045, material: M.dark, x: muzzle - 0.0225, y: BARREL_Y, segments: 20 })
    boreBottom(kit, parent, { muzzle, bore, y: BARREL_Y })
    const sightAt = muzzle - 0.14
    box(parent, 0.03, 0.014, 0.018, M.metal, sightAt, BARREL_Y + radius + 0.004, 0)
    box(parent, 0.005, SIGHT_Y - 0.028, 0.004, M.dark, sightAt, (SIGHT_Y + 0.028) / 2, 0)
    // the vented shield over the barrel: slotted sides and the ribs across the top
    const shieldEnd = Math.min(SHIELD_END, muzzle - 0.03)
    const count = Math.floor((shieldEnd - front - 0.01) / 0.032)
    const slots = Array.from({ length: count }, (_, i) => {
      const from = front + 0.012 + i * 0.032
      return new kit.THREE.Path([[from, 0.016], [from + 0.022, 0.016], [from + 0.022, 0.025], [from, 0.025]].map(([x, y]) => new kit.THREE.Vector2(x, y)))
    })
    for (const side of [-1, 1]) extrudedProfile(kit, parent, [[front + 0.001, 0.002], [shieldEnd, 0.002], [shieldEnd, 0.034], [front + 0.001, 0.034]], 0.001, M.metal, slots).position.z = side * 0.018
    for (let x = front + 0.008; x < shieldEnd - 0.006; x += 0.032) box(parent, 0.012, 0.003, 0.033, M.metal, x, 0.0325, 0)
    // the magazine tube and its knurled cap, never past the muzzle
    const end = Math.min(TUBE.front, muzzle - 0.022)
    boredX(kit, parent, { radius: TUBE.radius, bore: TUBE.radius - 0.0022, length: end - TUBE.rear, material: M.metal, x: (end + TUBE.rear) / 2, y: TUBE.y, segments: 18 })
    cylinderX(parent, TUBE.radius + 0.0015, 0.016, M.dark, end + 0.004, TUBE.y, 0, 16)
    cylinderX(parent, TUBE.radius + 0.0025, 0.03, M.dark, Math.min(0.83, end - 0.02), TUBE.y, 0, 16)
    return []
  }
  const run = control(kit, group, 'barrel-run', 0, 0, 0)
  captured(run, () => drawBarrel(run, length))
  parts.barrelRun = { length: barrelLength, meshes: [run], draw: (parent, swapped) => drawBarrel(parent, length - barrelLength + swapped) }

  const eject = (WINDOW[0] + WINDOW[1]) / 2
  parts.muzzle = kit.mark(group, length + 0.01, BARREL_Y, 0)
  parts.eject = kit.mark(group, eject, 0.009, half + 0.006)
  parts.loadPort = kit.mark(group, (OPENING[0] + OPENING[1]) / 2, bottom - 0.004, 0)
  parts.topLoad = kit.mark(group, eject, top + 0.004, 0)
  parts.places = {
    rail_top: { position: [(rear + front) / 2 + 0.03, top + 0.003, 0] },
    rail_right: { position: [FOREND.front + 0.005, TUBE.y, TUBE.radius + 0.006], clamp: { radius: TUBE.radius + 0.0018 } },
    rail_bottom: { position: [FOREND.front - 0.047, FOREND.bottom + 0.0045, 0], on: 'pump' },
  }
  parts.frames = { length, barrelY: BARREL_Y, barrelRadius: radius, receiverStart: rear, receiverEnd: front, receiverHeight: top - bottom, receiverWidth: half * 2, handguardEnd: FOREND.front, magazineX: (OPENING[0] + OPENING[1]) / 2, gripX: 0.309, hasRail: false }
  return { group, parts }
}
