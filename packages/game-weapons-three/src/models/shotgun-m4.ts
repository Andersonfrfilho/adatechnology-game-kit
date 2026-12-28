import { captured, recordFitting } from './capture'
import { peep, rail, scope } from './details'
import { extrudedProfile } from './extruded-profile'
import { heatify } from './kit'
import type { ModelKit, Parent } from './kit'
import { boreBottom, boreIn, boredX } from './muzzle-bore'
import { buildAngularGuard, buildCurvedTrigger } from './pistol-guard'
import { cartridgeLifter, control, crossBolt, hollowReceiver, sharp } from './shotgun-parts'
import { TUBE_RADIUS } from './rifle-fittings'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

// The Benelli M4 with the collapsible stock, pistol grip and full length tube as the Commons photo Benelli_m4_2.jpg shows it (right side), with the controls its manual names: metres,
// x from the butt to the muzzle, y up, z to the right.

const BARREL_Y = 0.009
const RECEIVER = { rear: 0.35, front: 0.56, bottom: -0.03, top: 0.03, half: 0.0215 } as const
const WINDOW = [0.447, 0.542, -0.004, 0.022] as const
const OPENING = [0.43, 0.535] as const
const TUBE = { radius: 0.0125, y: -0.0145, rear: 0.537, front: 0.968 } as const
const HANDGUARD_END = 0.752
const STROKE = 0.085
const TRIGGER_X = 0.365
const SIGHT_Y = 0.062

export const buildM4 = (kit: ModelKit, options: ModelOptions): BuiltModel => sharp(kit, () => drawM4(kit, options))

function drawM4(kit: ModelKit, options: ModelOptions): BuiltModel {
  const { M, box, cylinderX, cylinderZ, sphere } = kit
  const group = kit.group()
  const length = (options.L ?? 0) / 1000
  const barrelLength = (options.B ?? 0) / 1000
  const radius = options.br ?? 0.0105
  const bore = boreIn('12 ga', radius)
  const parts: ModelParts = { family: 'semi12', stroke: STROKE, glow: [] }
  const { rear, front, bottom, top, half } = RECEIVER

  hollowReceiver(kit, group, { outline: [[rear, bottom], [front, bottom], [front, top - 0.004], [front - 0.012, top], [rear + 0.02, top], [rear, top - 0.012]], rear, front, bottom, top, half, material: M.metal, window: WINDOW, opening: OPENING })
  cartridgeLifter(kit, group, parts, OPENING, bottom + 0.012)

  // the bolt with its handle, seen through the window and drawn back along it
  const bolt = kit.pivot(group)
  parts.bolt = bolt
  box(bolt, WINDOW[1] - WINDOW[0] - 0.002, 0.025, 0.006, M.steel, (WINDOW[0] + WINDOW[1]) / 2, 0.009, half - 0.0085)
  cylinderZ(bolt, 0.0045, 0.022, M.metal, WINDOW[1] - 0.012, 0.009, half + 0.004, 10)
  sphere(bolt, 0.0068, M.metal, WINDOW[1] - 0.012, 0.009, half + 0.017, 1)

  crossBolt(kit, group, parts, 0.343, -0.022, half * 2 + 0.006)
  const drop = control(kit, group, 'cartridge-drop', 0.416, bottom, 0)
  box(drop, 0.02, 0.007, 0.012, M.dark, 0, -0.0028, 0)
  cylinderZ(drop, 0.002, 0.0135, M.shell, 0.005, -0.0035, 0, 8)
  const carrierRelease = control(kit, group, 'bolt-release', 0.5, -0.018, half)
  box(carrierRelease, 0.012, 0.008, 0.005, M.dark, 0, 0, 0.0012)
  const latch = control(kit, group, 'carrier-latch', 0.49, bottom + 0.0005, 0.0125)
  box(latch, 0.03, 0.004, 0.003, M.steel, 0, -0.001, 0)

  parts.trigger = buildCurvedTrigger(kit, group, M.dark, TRIGGER_X, bottom - 0.0105)
  buildAngularGuard(kit, group, M.metal, TRIGGER_X + 0.008, bottom)
  // the trigger housing's tang and the rubber pistol grip
  extrudedProfile(kit, group, [[0.318, -0.028], [0.318, -0.004], [rear + 0.001, 0.006], [rear + 0.001, -0.028]], 0.03, M.poly)
  const grip = kit.pivot(group, 0.321, -0.064, 0)
  grip.rotation.z = -0.42
  parts.grip = grip
  box(grip, 0.036, 0.094, 0.028, M.poly, 0, 0, 0)
  box(grip, 0.026, 0.07, 0.032, M.dark, 0, -0.006, 0)
  box(grip, 0.042, 0.01, 0.032, M.poly, 0.001, -0.049, 0)

  // the telescoping stock: two tubes into the receiver, the cheek piece and the butt
  const stock = control(kit, group, 'stock-body', 0, 0, 0)
  for (const [y, radiusOf] of [[0.006, 0.009], [-0.016, 0.006]] as const) cylinderX(stock, radiusOf, rear - 0.02, M.metal, (rear + 0.02) / 2, y, 0, 14)
  extrudedProfile(kit, stock, [[0.012, -0.09], [0.012, 0.024], [0.09, 0.026], [0.15, 0.012], [0.15, -0.022], [0.09, -0.024], [0.045, -0.085]], 0.03, M.poly)
  box(stock, 0.012, 0.125, 0.038, M.dark, 0.006, -0.035, 0)
  parts.stockMeshes = [stock]

  // the optic's rail on the receiver and the ghost ring behind it, with its ears
  rail(kit, group, 0.402, 0.13, top + 0.0022, 0, 0.022)
  box(group, 0.026, 0.016, 0.026, M.metal, 0.383, top + 0.007, 0)
  for (const side of [-1, 1]) box(group, 0.012, 0.03, 0.004, M.metal, 0.383, SIGHT_Y - 0.004, side * 0.0115)
  box(group, 0.005, 0.014, 0.006, M.dark, 0.383, SIGHT_Y - 0.014, 0)
  peep(kit, group, 0.383, SIGHT_Y, 0, 0.004)
  recordFitting(parts, 'red_dot', group, () => scope(kit, group, 1, 0.485, top + 0.006))

  // the ribbed forend over the two gas pistons
  extrudedProfile(kit, group, [[front + 0.002, -0.036], [front + 0.002, 0.019], [HANDGUARD_END - 0.012, 0.019], [HANDGUARD_END, 0.01], [HANDGUARD_END, -0.03], [HANDGUARD_END - 0.02, -0.038]], 0.046, M.poly)
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) box(group, 0.15, 0.0028, 0.003, M.dark, 0.655, 0.004 - i * 0.008, side * 0.0252)
  for (const side of [-1, 1]) cylinderX(group, 0.0055, 0.05, M.steel, HANDGUARD_END - 0.005, -0.001, side * 0.0125, 10)

  const drawBarrel = (parent: Parent, muzzle: number): readonly [] => {
    const breech = front - 0.012
    heatify(parts.glow, boredX(kit, parent, { radius, bore, length: muzzle - breech, material: M.metal, x: (breech + muzzle) / 2, y: BARREL_Y, segments: 20 }))
    boredX(kit, parent, { radius: radius + 0.0015, bore, length: 0.022, material: M.metal, x: muzzle - 0.011, y: BARREL_Y, segments: 20 })
    boreBottom(kit, parent, { muzzle, bore, y: BARREL_Y })
    // the hooded front post
    const x = muzzle - 0.045
    box(parent, 0.022, 0.016, 0.022, M.metal, x, BARREL_Y + radius + 0.004, 0)
    box(parent, 0.004, SIGHT_Y - 0.032, 0.0035, M.dark, x, (SIGHT_Y + 0.032) / 2, 0)
    for (const side of [-1, 1]) box(parent, 0.012, 0.045, 0.004, M.metal, x, 0.05, side * 0.009)
    // the magazine tube, never past the muzzle, with its knurled extension and the clamp to the barrel
    const end = Math.min(TUBE.front, muzzle - 0.022)
    boredX(kit, parent, { radius: TUBE.radius, bore: TUBE_RADIUS - 0.0002, length: end - TUBE.rear, material: M.metal, x: (end + TUBE.rear) / 2, y: TUBE.y, segments: 18 })
    cylinderX(parent, TUBE.radius + 0.001, 0.014, M.dark, end + 0.003, TUBE.y, 0, 16)
    for (const at of [0.8, 0.818, 0.836]) if (at < end - 0.02) cylinderX(parent, TUBE.radius + 0.0016, 0.01, M.dark, at, TUBE.y, 0, 16)
    box(parent, 0.016, 0.022, 0.03, M.metal, HANDGUARD_END + 0.014, (BARREL_Y + TUBE.y) / 2, 0)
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
  parts.places = { rail_right: { position: [HANDGUARD_END + 0.03, TUBE.y, TUBE.radius + 0.006], clamp: { radius: TUBE.radius + 0.0018 } } }
  parts.frames = { length, barrelY: BARREL_Y, barrelRadius: radius, receiverStart: rear, receiverEnd: front, receiverHeight: top - bottom, receiverWidth: half * 2, handguardEnd: HANDGUARD_END, magazineX: (OPENING[0] + OPENING[1]) / 2, gripX: 0.335, hasRail: true }
  return { group, parts }
}
