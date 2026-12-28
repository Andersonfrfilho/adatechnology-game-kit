import { captured } from './capture'
import { peep } from './details'
import { heatify } from './kit'
import type { ModelKit, Parent } from './kit'
import { boreBottom, boreIn, boredX } from './muzzle-bore'
import { buildBand, buildCurvedTrigger } from './pistol-guard'
import { sidePlate, type Outline } from './side-plate'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

// The AA-12 as the Commons photo AA-12.jpg shows it (966 mm, 457 mm barrel): metres, x from the butt to the muzzle, y up, z to the right, the barrel on y = 0. The side of the ejection port
// is in no source read: drawn on the right.

/** The one-piece stock, receiver and forend, in its two halves. */
const BODY: Outline = [[0, 0.044], [0.02, 0.056], [0.05, 0.054], [0.755, 0.054], [0.776, 0.048], [0.783, 0.024], [0.763, -0.02], [0.53, -0.028], [0.4, -0.047], [0.28, -0.047], [0.245, -0.028], [0.022, -0.085], [0, -0.083]]
const HALF_WIDTH = 0.025
const BODY_BOTTOM = -0.047
const RECEIVER = { start: 0.27, end: 0.56 } as const
const HANDGUARD_END = 0.776
const GRIP_X = 0.323
const TRIGGER_X = 0.347
const MAGAZINE_X = 0.447
/** The ejection port: rear, front, bottom, top. */
const PORT = [0.405, 0.49, -0.014, 0.02] as const
const STROKE = 0.09
const SIGHT_Y = 0.113
const SIGHT = { rear: 0.29, front: 0.755 } as const

/** AA-12: the long straight box from butt to muzzle, box magazine ahead of the trigger in a wire guard, charging handle on top that does not move with the shot, selector on the left. */
export function buildAa12(kit: ModelKit, options: ModelOptions): BuiltModel {
  const { M, box, cylinderX, cylinderY, cylinderZ } = kit
  const group = kit.group()
  const length = (options.L ?? 0) / 1000
  const barrelLength = (options.B ?? 0) / 1000
  const radius = options.br ?? 0.0115
  const bore = boreIn('12 ga', radius)
  const parts: ModelParts = { family: 'rifle', glow: [] }

  sidePlate(kit, group, BODY, -HALF_WIDTH, 0.006, M.poly)
  sidePlate(kit, group, BODY, 0.006, HALF_WIDTH, M.poly, PORT)
  box(group, PORT[1] - PORT[0] + 0.004, PORT[3] - PORT[2] + 0.004, 0.0016, M.hole, (PORT[0] + PORT[1]) / 2, (PORT[2] + PORT[3]) / 2, 0.009)
  box(group, 0.014, 0.135, 0.054, M.rubber, 0.005, -0.015, 0)
  for (const side of [-1, 1]) box(group, 0.16, 0.038, 0.004, M.dark, 0.675, 0.018, side * (HALF_WIDTH + 0.001))
  for (const x of [0.06, 0.25, 0.55]) cylinderZ(group, 0.004, HALF_WIDTH * 2 + 0.003, M.dark, x, x < 0.1 ? -0.03 : 0.035, 0, 8)

  const bolt = kit.pivot(group)
  parts.bolt = bolt
  parts.stroke = STROKE
  box(bolt, PORT[1] - PORT[0] - 0.006, 0.027, 0.012, M.steelL, (PORT[0] + PORT[1]) / 2, (PORT[2] + PORT[3]) / 2, 0.016)

  // the charging handle: a hook on top, in its slot
  box(group, 0.14, 0.003, 0.008, M.hole, 0.475, 0.0545, 0)
  const handle = kit.pivot(group, 0.52, 0.054, 0)
  parts.boltHandle = handle
  box(handle, 0.016, 0.022, 0.012, M.metal, 0, 0.011, 0)
  box(handle, 0.02, 0.008, 0.026, M.metal, -0.006, 0.024, 0)

  // the selector on the left over the grip
  const selector = kit.pivot(group, 0.325, -0.022, -HALF_WIDTH - 0.002)
  parts.safety = selector
  cylinderZ(selector, 0.007, 0.006, M.metal, 0, 0, 0, 12)
  box(selector, 0.028, 0.007, 0.004, M.metal, 0.012, 0, -0.002)

  parts.trigger = buildCurvedTrigger(kit, group, M.steelL, TRIGGER_X, BODY_BOTTOM - 0.0105)
  buildBand(kit, group, [[0.397, BODY_BOTTOM + 0.003], [0.395, -0.09], [0.315, -0.09]], 0.004, 0.012, M.metal)
  buildBand(kit, group, [[0.406, -0.156], [0.385, -0.174], [0.29, -0.166]], 0.004, 0.012, M.metal)
  const grip = kit.pivot(group, TRIGGER_X - 0.048, -0.105, 0)
  grip.rotation.z = -0.3
  parts.grip = grip
  box(grip, 0.036, 0.125, 0.032, M.poly, 0, 0, 0)
  box(grip, 0.022, 0.085, 0.035, M.rubber, 0, -0.008, 0)

  // the magazine catch behind the magazine, under the guard's bar (read off the photo: no text names it)
  const release = kit.pivot(group, 0.385, BODY_BOTTOM, 0)
  release.name = 'mag-release'
  parts.magRelease = release
  box(release, 0.005, 0.056, 0.007, M.metal, 0, -0.027, 0)
  box(release, 0.012, 0.016, 0.01, M.metal, -0.002, -0.06, 0)

  const magazine = kit.pivot(group, MAGAZINE_X, BODY_BOTTOM, 0)
  parts.mag = magazine
  parts.magDrop = 0.21
  box(magazine, 0.083, 0.19, 0.032, M.metal, 0, -0.085, 0)
  for (const x of [-0.022, 0.022]) box(magazine, 0.008, 0.15, 0.035, M.dark, x, -0.096, 0)
  box(magazine, 0.09, 0.008, 0.036, M.dark, 0, -0.178, 0)

  // the sights on their tall frames: a ring at the rear, a hooded post at the front
  box(group, 0.012, SIGHT_Y - 0.054 - 0.006, 0.008, M.metal, SIGHT.rear, (SIGHT_Y + 0.048) / 2, 0)
  peep(kit, group, SIGHT.rear, SIGHT_Y, 0, 0.0035)
  box(group, 0.03, 0.012, 0.024, M.metal, SIGHT.rear, 0.058, 0)
  box(group, 0.004, SIGHT_Y - 0.05, 0.004, M.dark, SIGHT.front, (SIGHT_Y + 0.05) / 2, 0)
  for (const side of [-1, 1]) box(group, 0.006, 0.075, 0.004, M.metal, SIGHT.front, 0.088, side * 0.01)
  box(group, 0.038, 0.01, 0.026, M.metal, SIGHT.front - 0.008, 0.057, 0)
  cylinderY(group, 0.006, 0.014, M.steel, 0.768, 0.028, 0, 10)

  const drawBarrel = (parent: Parent, muzzle: number): void => {
    const rear = length - barrelLength
    heatify(parts.glow, boredX(kit, parent, { radius, bore, length: muzzle - rear, material: M.steel, x: (rear + muzzle) / 2, segments: 20 }))
    boreBottom(kit, parent, { muzzle, bore })
  }
  const barrel = captured(group, () => drawBarrel(group, length))
  cylinderX(group, radius + 0.004, 0.012, M.metal, HANDGUARD_END + 0.006, 0, 0, 16)
  parts.barrelRun = {
    length: barrelLength,
    meshes: barrel,
    draw(parent, swapped) {
      drawBarrel(parent, length - barrelLength + swapped)
      return []
    },
  }

  const eject = (PORT[0] + PORT[1]) / 2
  parts.muzzle = kit.mark(group, length + 0.01, 0, 0)
  parts.eject = kit.mark(group, eject, 0.003, HALF_WIDTH + 0.006)
  parts.loadPort = kit.mark(group, MAGAZINE_X, BODY_BOTTOM - 0.004, 0)
  parts.topLoad = kit.mark(group, eject, 0.058, 0)
  parts.frames = { length, barrelY: 0, barrelRadius: radius, receiverStart: RECEIVER.start, receiverEnd: RECEIVER.end, receiverHeight: 0.104, receiverWidth: HALF_WIDTH * 2, handguardEnd: HANDGUARD_END, magazineX: MAGAZINE_X, gripX: GRIP_X, hasRail: false }
  return { group, parts }
}
