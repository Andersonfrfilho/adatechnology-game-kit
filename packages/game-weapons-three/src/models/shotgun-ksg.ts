import { captured } from './capture'
import { rail, swivel } from './details'
import { extrudedProfile } from './extruded-profile'
import { heatify } from './kit'
import type { ModelKit } from './kit'
import { boreBottom, boreIn, boredX } from './muzzle-bore'
import { buildBand, buildCurvedTrigger } from './pistol-guard'
import { cartridgeLifter, control, crossBolt, hollowReceiver, roundHole, sharp } from './shotgun-parts'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

// The Kel-Tec KSG traced from the Commons photo Kel-tec_KSG1.jpg (right side) and the owner's manual (p. 4-7): metres, x from the butt to the muzzle, y up, z to the right. The shell
// holder of the photo is an accessory and is not drawn.

const BARREL_Y = 0.012
const RECEIVER = { rear: 0.15, front: 0.362, bottom: -0.066, top: 0.022, half: 0.027 } as const
/** The one port, under the receiver behind the grip: it loads and ejects. */
const PORT = [0.168, 0.258] as const
/** Twin magazine tubes side by side under the barrel. */
const TUBE = { radius: 0.0125, z: 0.0135, y: -0.012, rear: 0.258, front: 0.645, mouth: 0.0103 } as const
const PUMP = { rear: 0.482, front: 0.636 } as const
/** The stroke of the forend (manual: 104 mm). */
const STROKE = 0.104
const TRIGGER_X = 0.33

export const buildKsg = (kit: ModelKit, options: ModelOptions): BuiltModel => sharp(kit, () => drawKsg(kit, options))

function drawKsg(kit: ModelKit, options: ModelOptions): BuiltModel {
  const { M, box, cylinderX } = kit
  const group = kit.group()
  const length = (options.L ?? 0) / 1000
  const barrelLength = (options.B ?? 0) / 1000
  const radius = options.br ?? 0.0105
  const bore = boreIn('12 ga', radius)
  const parts: ModelParts = { family: 'pump', stroke: STROKE, glow: [] }
  const { rear, front, bottom, top, half } = RECEIVER

  // the butt: pad, the closed cheek piece and the open lower strut
  // named, so that it is not joined: the body takes the butt by its own block, and joined with the rest its block would be the whole gun's
  box(group, 0.019, 0.118, 0.042, M.dark, 0.0095, -0.035, 0).name = 'butt-pad'
  extrudedProfile(kit, group, [[0.019, -0.028], [0.019, 0.022], [rear + 0.002, 0.022], [rear + 0.002, -0.028]], 0.04, M.poly)
  const hole = new kit.THREE.Path([[0.032, -0.038], [0.092, -0.038], [0.04, -0.074]].map(([x, y]) => new kit.THREE.Vector2(x, y)))
  extrudedProfile(kit, group, [[0.022, -0.09], [0.022, -0.027], [rear, -0.027], [rear, -0.052], [0.084, -0.07], [0.03, -0.09]], 0.03, M.poly, [hole])
  box(group, 0.034, 0.008, 0.047, M.dark, 0.07, -0.018, 0)

  hollowReceiver(kit, group, { outline: [[rear, bottom], [front, bottom], [front, top], [rear, top]], rear, front, bottom, top, half, material: M.poly, opening: PORT })
  const lift = (PORT[0] + PORT[1]) / 2
  cartridgeLifter(kit, group, parts, PORT, bottom + 0.012)
  const bolt = kit.pivot(group)
  parts.bolt = bolt
  box(bolt, 0.082, 0.026, 0.024, M.steel, lift, -0.006, 0)
  for (const side of [-1, 1]) for (const x of [0.29, 0.345]) kit.cylinderZ(group, 0.0035, 0.002, M.steel, x, -0.036, side * (half + 0.0008), 8)

  // grip, guard and trigger
  const grip = kit.pivot(group, 0.278, -0.113, 0)
  grip.rotation.z = -0.33
  parts.grip = grip
  box(grip, 0.046, 0.102, 0.032, M.poly, 0, 0, 0)
  box(grip, 0.034, 0.076, 0.035, M.dark, 0, -0.008, 0)
  parts.trigger = buildCurvedTrigger(kit, group, M.steel, TRIGGER_X, bottom - 0.0105)
  buildBand(kit, group, [[0.377, bottom + 0.003], [0.376, -0.081], [0.362, -0.094], [0.306, -0.094], [0.296, -0.076]], 0.005, 0.012, M.poly)

  // controls: the safety over the grip, the tube selector between grip and port, the forend release ahead of the guard
  crossBolt(kit, group, parts, 0.297, -0.05, half * 2 + 0.006)
  const selector = control(kit, group, 'tube-selector', 0.268, bottom - 0.003, 0)
  parts.selector = selector
  cylinderX(selector, 0.004, 0.012, M.metal, 0, 0, 0, 8)
  box(selector, 0.008, 0.005, 0.03, M.metal, 0.002, -0.003, 0)
  box(group, 0.03, 0.04, 0.022, M.poly, front + 0.012, -0.046, 0)
  const release = control(kit, group, 'action-release', 0.388, -0.064, 0)
  box(release, 0.007, 0.022, 0.01, M.metal, 0, -0.01, 0)

  // the two tubes, their mouths open inside the receiver
  for (const side of [-1, 1]) {
    boredX(kit, group, { radius: TUBE.radius, bore: TUBE.mouth, length: TUBE.front - TUBE.rear, material: M.metal, x: (TUBE.front + TUBE.rear) / 2, y: TUBE.y, z: side * TUBE.z, segments: 18 })
    cylinderX(group, TUBE.radius + 0.001, 0.012, M.dark, TUBE.front + 0.004, TUBE.y, side * TUBE.z, 16)
  }
  swivel(kit, group, 0.052, -0.022)

  // the forend round the tubes, with its action bars and its own rail
  const pump = kit.pivot(group)
  parts.pump = pump
  const middle = (PUMP.rear + PUMP.front) / 2, long = PUMP.front - PUMP.rear
  const body = control(kit, pump, 'forend-body', 0, 0, 0)
  box(body, long, 0.009, 0.054, M.poly, middle, -0.0395, 0)
  for (const side of [-1, 1]) {
    box(body, long - 0.002, 0.034, 0.004, M.poly, middle, -0.019, side * 0.0288)
    for (let i = 0; i < 6; i++) box(body, 0.005, 0.028, 0.0025, M.dark, PUMP.rear + 0.02 + i * 0.022, -0.02, side * 0.0313)
    box(body, 0.13, 0.006, 0.0018, M.metal, PUMP.rear - 0.06 + 0.004, -0.02, side * 0.0282)
  }
  rail(kit, pump, PUMP.rear + 0.01, long - 0.02, -0.0462, 0, 0.022, Math.PI)

  // the top rail, held by the vented plates along the barrel and a riser on the receiver
  const topRail = rail(kit, group, 0.302, 0.355, 0.0385, 0, 0.022)
  // no sights come with it (the photo): the eye runs along the rail to its last tooth
  parts.sights = [topRail.children[topRail.children.length - 1]!]
  box(group, 0.05, 0.018, 0.018, M.poly, 0.335, 0.029, 0)
  const holes = Array.from({ length: 10 }, (_, i) => roundHole(kit, 0.437 + i * 0.021, 0.027, 0.0055))
  for (const side of [-1, 1]) {
    const plate = extrudedProfile(kit, group, [[0.42, 0.015], [0.642, 0.015], [0.642, 0.036], [0.42, 0.036]], 0.001, M.metal, holes)
    plate.position.z = side * 0.0115
  }

  const drawBarrel = (parent: typeof group, muzzle: number): void => {
    const breech = length - barrelLength
    heatify(parts.glow, boredX(kit, parent, { radius, bore, length: muzzle - breech, material: M.metal, x: (breech + muzzle) / 2, y: BARREL_Y, segments: 20 }))
    boredX(kit, parent, { radius: radius + 0.0025, bore, length: 0.016, material: M.dark, x: muzzle - 0.008, y: BARREL_Y, segments: 20 })
    boreBottom(kit, parent, { muzzle, bore, y: BARREL_Y })
  }
  captured(group, () => drawBarrel(group, length))
  // the clamp that ties the barrel to the tubes ahead
  box(group, 0.014, 0.012, 0.036, M.dark, 0.641, -0.006, 0)
  // the front sling points, one on each side of the barrel
  for (const side of [-1, 1]) kit.cylinderZ(group, 0.006, 0.006, M.metal, 0.622, 0.006, side * 0.0135, 10)

  parts.muzzle = kit.mark(group, length + 0.01, BARREL_Y, 0)
  parts.eject = kit.mark(group, lift, bottom - 0.004, 0)
  parts.ejectSide = 'down'
  parts.loadPort = kit.mark(group, lift, bottom - 0.004, 0)
  return { group, parts }
}
