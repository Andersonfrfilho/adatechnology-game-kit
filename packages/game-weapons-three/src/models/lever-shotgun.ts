import { sharedExtrusion } from './geometry-cache'
import { extrudedProfile } from './extruded-profile'
import { boreBottom, boreIn, boredX } from './muzzle-bore'
import { buildCurvedTrigger } from './pistol-guard'
import { heatify } from './kit'
import type { ModelKit } from './kit'
import type * as THREE_NS from 'three'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

// The Winchester 1887 as the reference photo shows it: metres in the model's frame, x from the butt to the muzzle, y up, z to the right, the barrel on y = 0.

const RECEIVER_START = 0.3
const RECEIVER_END = 0.512
const RECEIVER_HEIGHT = 0.1
const FOREND_END = 0.795
const TUBE_RADIUS = 0.014
const TUBE_Y = -0.027
const LEVER_BREADTH = 0.013
const LEVER_PIN = { x: 0.43, y: -0.055 } as const
/** The lever in one piece, metres: the line round it, smoothed, the hole that guards the trigger and the long one the fingers go through. */
const LEVER_LINE = [[0.434, -0.064], [0.436, -0.096], [0.42, -0.117], [0.392, -0.122], [0.364, -0.119], [0.346, -0.138], [0.318, -0.162], [0.284, -0.176], [0.259, -0.17], [0.254, -0.153], [0.272, -0.132], [0.303, -0.108], [0.336, -0.092], [0.352, -0.072], [0.39, -0.064]] as const
const LEVER_HOLES = [
  { x: 0.392, y: -0.092, halfLong: 0.031, halfHigh: 0.022, turn: 0 },
  { x: 0.307, y: -0.137, halfLong: 0.048, halfHigh: 0.017, turn: 0.62 },
] as const

/** Lever-action shotgun: the tall blued receiver over the big lever loop, a thick barrel with the magazine tube under it, wood forend and one-piece wood stock. */
export function buildLeverShotgun(kit: ModelKit, options: ModelOptions): BuiltModel {
  const { M, box, cylinderX, sphere, cylinderZ } = kit
  const group = kit.group()
  const length = (options.L ?? 0) / 1000
  const parts: ModelParts = { family: 'lever', glow: [] }
  const radius = options.br ?? 0.012
  const { THREE } = kit
  const middle = (RECEIVER_START + RECEIVER_END) / 2
  const barrelLength = length - RECEIVER_END
  const bore = boreIn('12 ga', radius)
  heatify(parts.glow, boredX(kit, group, { radius, bore, length: barrelLength, material: M.metal, x: RECEIVER_END + barrelLength / 2, segments: 20 }))
  boreBottom(kit, group, { muzzle: length, bore })
  sphere(group, 0.0028, M.white, length - 0.012, radius + 0.002, 0, 1)
  const tubeEnd = 0.885
  cylinderX(group, TUBE_RADIUS, tubeEnd - RECEIVER_END, M.metal, (tubeEnd + RECEIVER_END) / 2, TUBE_Y, 0, 14)
  cylinderX(group, TUBE_RADIUS + 0.0012, 0.012, M.dark, tubeEnd, TUBE_Y, 0, 14)
  box(group, 0.014, 0.05, 0.031, M.metal, tubeEnd - 0.026, TUBE_Y / 2, 0)
  extrudedProfile(kit, group, [[RECEIVER_END, -0.03], [RECEIVER_END, 0.007], [FOREND_END - 0.006, 0.005], [FOREND_END, -0.004], [FOREND_END, -0.028]], 0.034, M.wood)
  // the tall receiver, humped at the front and falling into the wrist
  extrudedProfile(kit, group, [[RECEIVER_END, -0.07], [RECEIVER_END, 0.016], [0.48, 0.022], [0.452, 0.019], [0.446, 0.011], [0.425, 0.011], [0.4, 0.006], [0.375, -0.012], [0.357, -0.035], [0.366, -0.064], [0.4, -0.076], [0.48, -0.078]], 0.034, M.steel)
  for (const [x, y] of [[0.385, -0.045], [0.485, -0.012]] as const) cylinderZ(group, 0.004, 0.04, M.steelL, x, y, 0, 10)
  // the rolling breech block, seen from over the open top: the 1887 has no port on its side
  const bolt = kit.pivot(group, 0.47, -0.03, 0)
  parts.bolt = bolt
  box(bolt, 0.03, 0.012, 0.024, M.steelL, -0.014, 0.046, 0)
  const hammer = kit.pivot(group, 0.437, 0.008, 0)
  parts.hammer = hammer
  box(hammer, 0.008, 0.022, 0.01, M.dark, -0.006, 0.011, 0, 0.55)
  box(hammer, 0.012, 0.005, 0.012, M.dark, -0.012, 0.02, 0, 0.25)
  extrudedProfile(kit, group, [[0.008, -0.061], [0.235, -0.051], [0.3, -0.04], [0.362, -0.03], [0.364, -0.065], [0.34, -0.079], [0.279, -0.128], [0.24, -0.144], [0.21, -0.142], [0.008, -0.197]], 0.03, M.wood)
  box(group, 0.012, 0.14, 0.038, M.rubber, 0.005, -0.129, 0, 0.02)
  parts.trigger = buildCurvedTrigger(kit, group, M.steelL, 0.378, -0.085)
  // the lever on its pin in the receiver: the ring round the trigger that guards it and the long loop the fingers go through
  const lever = kit.pivot(group, LEVER_PIN.x, LEVER_PIN.y, 0)
  parts.lever = lever
  const outline = new THREE.Shape()
  const [first, ...rest] = LEVER_LINE.map(([x, y]) => new THREE.Vector2(x - LEVER_PIN.x, y - LEVER_PIN.y))
  outline.moveTo(first!.x, first!.y)
  outline.splineThru([...rest, first!])
  outline.holes.push(...LEVER_HOLES.map(({ x, y, halfLong, halfHigh, turn }) => new THREE.Path().absellipse(x - LEVER_PIN.x, y - LEVER_PIN.y, halfLong, halfHigh, 0, Math.PI * 2, false, turn)))
  const plate = sharedExtrusion(kit, outline, { depth: LEVER_BREADTH, bevelEnabled: false, curveSegments: 6 }, { move: [0, 0, -LEVER_BREADTH / 2] })
  kit.torus(lever, plate as unknown as THREE_NS.TorusGeometry, M.metal, 0, 0, 0)
  box(lever, 0.016, 0.03, 0.01, M.metal, -0.008, -0.012, 0, -0.6)
  parts.muzzle = kit.mark(group, length + 0.01, 0, 0)
  parts.eject = kit.mark(group, middle + 0.02, 0.012, 0.01)
  if (options.eject) parts.ejectSide = options.eject
  parts.loadPort = kit.mark(group, middle + 0.03, -0.035, 0.02)
  parts.topLoad = parts.eject
  parts.frames = {
    length,
    barrelY: 0,
    barrelRadius: radius,
    receiverStart: RECEIVER_START,
    receiverEnd: RECEIVER_END,
    receiverHeight: RECEIVER_HEIGHT,
    receiverWidth: 0.034,
    handguardEnd: FOREND_END,
    magazineX: middle,
    gripX: 0.3,
    hasRail: false,
  }
  return { group, parts }
}
