import type * as THREE_NS from 'three'
import { SQUARE, solid, underOf } from './loft'
import type { Section } from './loft'
import type { RifleContext } from './rifle-context'
import { INTO_PAD, PAD, SWIVEL, TACTICAL_GRIP, finishButt, holdOf870 } from './stock-870'
import type { StockHold } from './types'

// The CBC Pump Military 3.0's stock, in the model's metres (x from the butt to the muzzle, y up): the retractable one of its owner's manual (p. 5 and 6, seen from the side, 1.63 mm a pixel by the length of the
// gun), drawn out to the arsenal's length. A pistol grip with finger grooves hangs from the bracket on the rear of the receiver, and the stock slides on a tube out of it.

/** The bracket behind the receiver, from the tube to 4 mm into the receiver. */
const bracket = (x0: number): readonly Section[] => [
  [x0 - 0.047, -0.0375, -0.0105, 0.029],
  [x0 - 0.024, -0.034, -0.0005, 0.031],
  [x0 + 0.004, -0.0272, 0.0098, 0.0326],
]
const TUBE = { radius: 0.0105, y: -0.024 } as const
/** The body on the tube, the web under it down to the toe, and the lever that lets it slide. */
const body = (x0: number): readonly Section[] => [
  [PAD - INTO_PAD, -0.062, -0.0225, 0.037],
  [x0 - 0.115, -0.045, -0.0125, 0.034],
  [x0 - 0.1, -0.0405, -0.0125, 0.032],
]
const WEB: readonly Section[] = [
  [PAD - INTO_PAD, -0.147, -0.056, 0.026],
  [0.04, -0.142, -0.056, 0.024],
  [0.112, -0.064, -0.045, 0.022],
]
const LEVER: readonly Section[] = [
  [0.088, -0.096, -0.082, 0.012],
  [0.13, -0.066, -0.0415, 0.0135],
]

export const stockSwivelCbc = (): [number, number, number] => [SWIVEL.x, underOf(WEB, SWIVEL.x) - SWIVEL.under, 0]

export function holdOfCbc(context: Pick<RifleContext, 'receiverStart' | 'receiverHeight'>): StockHold {
  return { ...holdOf870(context, 'pistol'), comb: [context.receiverStart - 0.12, -0.013], butt: { x: 0, top: -0.0225, bottom: -0.147 } }
}

/** How much the toe is rounded at the shoulder, metres. The toe is 11 mm higher than it reads in the drawing: lower, it was in the floor under a body crawling with it. */
const ROUND_TOE = 0.005

/** Draws the stock and its pistol grip into `parent`; the pivot the hand holds by. */
export function drawStockCbc({ kit, parts, receiverStart: x0, receiverHeight }: Pick<RifleContext, 'kit' | 'parts' | 'receiverStart' | 'receiverHeight'>, parent: THREE_NS.Object3D): void {
  const { M } = kit, hold = holdOfCbc({ receiverStart: x0, receiverHeight }), [x, y] = hold.pivot
  const grip = kit.pivot(parent, x, y, 0)
  grip.name = 'stock-grip'
  grip.rotation.z = hold.tilt
  solid(kit, parent, bracket(x0), M.poly)
  solid(kit, grip, TACTICAL_GRIP, M.poly, SQUARE, 'cbc:').rotation.z = Math.PI / 2
  const from = x0 - 0.11, to = x0 - 0.045
  kit.cylinderX(parent, TUBE.radius, to - from, M.dark, (from + to) / 2, TUBE.y, 0, 16)
  for (const piece of [body(x0), WEB, LEVER]) solid(kit, parent, piece, M.poly)
  const [, , top, width] = body(x0)[0]!
  finishButt(kit, parent, [0, WEB[0]![1], top, width], stockSwivelCbc(), ROUND_TOE)
  parts.grip = grip
}
