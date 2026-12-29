import type * as THREE_NS from 'three'
import { solid, underOf } from './loft'
import type { Section } from './loft'
import type { RifleContext } from './rifle-context'
import { INTO_PAD, PAD, SWIVEL, finishButt, finishMaterials870 } from './stock-870'
import type { StockHold, StockStyle } from './types'

// The one-piece stock of the Mossberg 500 and 590, in the model's metres (x from the butt to the muzzle, y up): read off the 590A1 seen from the side (commons.wikimedia.org, "M590A1.png", 1.64 mm a
// pixel by the length of the gun). Its grip ends in a flat cap well under the wrist, and the comb is lower than the wrist's top at the receiver.

const sections = (x0: number): readonly Section[] => [
  [PAD - INTO_PAD, -0.1455, -0.028, 0.04],
  [0.09, -0.122, -0.019, 0.0392],
  [x0 - 0.158, -0.097, -0.013, 0.0382],
  [x0 - 0.105, -0.0775, -0.0085, 0.0372],
  [x0 - 0.09, -0.0805, -0.0085, 0.036],
  [x0 - 0.078, -0.0845, -0.0125, 0.0345],
  [x0 - 0.062, -0.0885, -0.0125, 0.033],
  [x0 - 0.0555, -0.0855, -0.0098, 0.0325],
  [x0 - 0.049, -0.0705, -0.0072, 0.0332],
  [x0 - 0.04, -0.0565, -0.0035, 0.0336],
  [x0 - 0.022, -0.0395, 0.0028, 0.034],
  [x0 - 0.006, -0.0318, 0.0072, 0.0336],
  [x0 + 0.004, -0.0272, 0.0098, 0.0326],
]

/** Where the rear swivel is screwed: under the toe line. */
export const stockSwivelMossberg = (x0: number): [number, number, number] => [SWIVEL.x, underOf(sections(x0), SWIVEL.x) - SWIVEL.under, 0]

export const holdOfMossberg = (x0: number): StockHold => ({
  grip: 'sporter',
  pivot: [x0 - 0.04, -0.027],
  tilt: -0.9,
  palm: [x0 - 0.04, -0.0565],
  thumbTop: [x0 - 0.04, -0.0035],
  comb: [x0 - 0.12, -0.0095],
  butt: { x: 0, top: -0.028, bottom: -0.1455 },
})

/** How much the toe of the pad is rounded at the shoulder, metres: square, it went deeper into the pocket than the 870's as the body walks and kneels. */
const ROUND_TOE = 0.01

/** Draws the stock into `parent`; the pivot the hand on the grip holds by, with its measures. */
export function drawStockMossberg({ kit, parts, receiverStart: x0 }: Pick<RifleContext, 'kit' | 'parts' | 'receiverStart'>, parent: THREE_NS.Object3D, finish: StockStyle['finish']): void {
  const hold = holdOfMossberg(x0), [x, y] = hold.pivot, profile = sections(x0)
  const grip = kit.pivot(parent, x, y, 0)
  grip.name = 'stock-grip'
  grip.rotation.z = hold.tilt
  solid(kit, parent, profile, finishMaterials870(kit, finish).body)
  finishButt(kit, parent, profile[0]!, stockSwivelMossberg(x0), ROUND_TOE)
  parts.grip = grip
}
