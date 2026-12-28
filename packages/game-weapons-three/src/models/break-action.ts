import { extrudedProfile } from './extruded-profile'
import { boreBottom, boreIn, boredX } from './muzzle-bore'
import { buildBand, buildCurvedTrigger } from './pistol-guard'
import type { ModelKit } from './kit'
import { heatify } from './kit'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

// The Boito A-680 as its maker's photos show it (armasboito.com.br, A-680): hammerless, two barrels side by side, two triggers, the opening lever on top and the
// safety behind it. Metres in the model's frame, x from the butt to the muzzle, y up, z to the right, the bores on y = 0.

/** The face of the breech, and the pin the barrels turn on, ahead of it and under them. */
const HINGE = { x: 0.465, y: -0.028 } as const
const BARREL_RADIUS = 0.0105
/** Half the distance between the two bores. */
const BARREL_APART = 0.0108
const FOREND = { start: 0.474, end: 0.695 } as const
const FRONT_TRIGGER = 0.388
const REAR_TRIGGER = 0.362

/** The double barrel, hinged at the action so that it opens to reload. */
export function buildBreakAction(kit: ModelKit, options: ModelOptions): BuiltModel {
  const { M, box, sphere, cylinderZ } = kit
  const group = kit.group()
  const length = (options.L ?? 0) / 1000
  const barrel = (options.B ?? 0) / 1000
  const breech = length - barrel
  const parts: ModelParts = { family: 'break', kick: 1.6, glow: [] }

  // the barrels and all that swings with them: rib, bead, lump and forend
  const barrels = kit.pivot(group, HINGE.x, HINGE.y, 0)
  parts.barrels = barrels
  const local = (x: number): number => x - HINGE.x
  const axis = -HINGE.y
  const bore = boreIn(options.cal, BARREL_RADIUS)
  for (const z of [BARREL_APART, -BARREL_APART]) heatify(parts.glow, boredX(kit, barrels, { radius: BARREL_RADIUS, bore, length: barrel, material: M.steel, x: local(breech) + barrel / 2, y: axis, z, segments: 18 }))
  box(barrels, barrel, 0.004, 0.007, M.metal, local(breech) + barrel / 2, axis + BARREL_RADIUS + 0.0008, 0)
  sphere(barrels, 0.0022, M.white, local(length - 0.01), axis + BARREL_RADIUS + 0.004, 0, 1)
  for (const z of [BARREL_APART, -BARREL_APART]) boreBottom(kit, barrels, { muzzle: local(length), bore, y: axis, z })
  box(barrels, 0.05, 0.018, 0.011, M.metal, local(breech) + 0.027, axis - 0.015, 0)
  extrudedProfile(kit, barrels, [[local(FOREND.start), axis - 0.005], [local(FOREND.end), axis - 0.006], [local(FOREND.end - 0.008), axis - 0.022], [local(0.6), axis - 0.032], [local(FOREND.start + 0.012), axis - 0.036], [local(FOREND.start), axis - 0.026]], 0.042, M.wood)
  parts.breech = [BARREL_APART, -BARREL_APART].map((z) => kit.mark(barrels, local(breech) + 0.004, axis, z))
  // the extractor between and under the chambers, drawing the shells back as the gun opens
  const ejector = kit.pivot(barrels, local(breech), axis - 0.009, 0)
  box(ejector, 0.004, 0.012, 0.02, M.steelL, 0.0012, 0, 0)
  parts.ejector = ejector
  parts.ejectorStroke = 0.008

  // the action: the standing breech, the bar under the barrels up to the hinge and the tang back into the wrist
  extrudedProfile(kit, group, [[0.342, 0.009], [0.37, 0.013], [breech - 0.002, 0.013], [breech - 0.002, -0.0135], [0.466, -0.0135], [0.473, -0.026], [0.465, -0.039], [0.342, -0.039]], 0.042, M.steelL)
  cylinderZ(group, 0.004, 0.0475, M.steel, HINGE.x - 0.004, HINGE.y, 0, 10)
  box(group, 0.05, 0.004, 0.012, M.steelL, 0.322, 0.0095, 0)

  // the opening lever turns to the right about its spindle
  const lever = kit.pivot(group, 0.375, 0.0165, 0)
  parts.lever = lever
  cylinderZ(lever, 0.004, 0.012, M.dark, 0, 0, 0, 10)
  box(lever, 0.046, 0.005, 0.008, M.dark, -0.023, 0.002, 0)
  box(lever, 0.012, 0.009, 0.016, M.dark, -0.05, 0.005, 0, -0.25)
  parts.safety = box(group, 0.016, 0.006, 0.008, M.dark, 0.306, 0.0135, 0)

  // two triggers in one long guard: the front one fires the right barrel and is the one a shot pulls
  parts.trigger = buildCurvedTrigger(kit, group, M.steel, FRONT_TRIGGER, -0.048)
  buildCurvedTrigger(kit, group, M.steel, REAR_TRIGGER, -0.048)
  buildBand(kit, group, [[0.421, -0.037], [0.418, -0.056], [0.406, -0.068], [0.385, -0.073], [0.355, -0.07], [0.337, -0.061], [0.321, -0.049], [0.305, -0.05]], 0.0036, 0.01, M.steelL)

  // the one-piece wooden stock with its half pistol grip, the butt plate
  extrudedProfile(kit, group, [[0.008, -0.05], [0.21, -0.022], [0.29, -0.008], [0.318, 0.006], [0.345, 0.008], [0.345, -0.04], [0.322, -0.05], [0.301, -0.077], [0.285, -0.101], [0.268, -0.109], [0.246, -0.103], [0.222, -0.097], [0.2, -0.098], [0.008, -0.166]], 0.034, M.wood)
  box(group, 0.012, 0.124, 0.04, M.rubber, 0.005, -0.108, 0, 0.02)

  parts.muzzle = kit.mark(barrels, local(length + 0.01), axis, 0)
  parts.eject = parts.breech[0]
  parts.frames = {
    length,
    barrelY: 0,
    barrelRadius: BARREL_RADIUS,
    receiverStart: 0.31,
    receiverEnd: HINGE.x,
    receiverHeight: 0.05,
    receiverWidth: 0.042,
    handguardEnd: FOREND.end,
    magazineX: breech,
    gripX: 0.35,
    hasRail: false,
  }
  return { group, parts }
}
