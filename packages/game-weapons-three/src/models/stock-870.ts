import type * as THREE_NS from 'three'
import type { ModelKit } from './kit'
import { MACHINED, solid, underOf } from './loft'
import type { Section } from './loft'
import type { RifleContext } from './rifle-context'
import type { StockHold, StockStyle } from './types'

// The Remington 870's stocks, in the model's metres (x from the butt to the muzzle, y up). The length of pull is a Wingmaster's, 14 in (docs/referencias-tecnicas.md); the profiles are read off the factory guns seen from the side
// (rem870.com, the eight models of one plate), scaled by that length: the comb runs nearly straight from the wrist to the heel.

const PI = Math.PI
/** How far the butt pad reaches from the butt, and how far into it the stock goes, metres. */
export const PAD = 0.013
export const INTO_PAD = 0.001
/** Where the rear swivel is screwed (x), and its ring's centre under the stock (7.5 mm to its rim: sunk 1.5 mm), metres. */
export const SWIVEL = { x: 0.08, under: 0.006 } as const

/** The one-piece stock from the butt pad to 4 mm into the receiver (which starts at x = `x0`): comb, wrist, semi pistol grip and toe line. */
const sporterSections = (x0: number): readonly Section[] => [
  [PAD - INTO_PAD, -0.144, -0.02, 0.04],
  [0.09, -0.119, -0.0085, 0.0392],
  [x0 - 0.12, -0.0845, 0.001, 0.0378],
  [x0 - 0.1, -0.0772, 0.0013, 0.037],
  [x0 - 0.083, -0.0785, 0.0015, 0.0352],
  [x0 - 0.069, -0.0755, 0.0016, 0.033],
  [x0 - 0.055, -0.0655, 0.0017, 0.0316],
  [x0 - 0.04, -0.053, 0.0018, 0.0308],
  [x0 - 0.022, -0.0405, 0.0038, 0.0312],
  [x0 - 0.006, -0.0318, 0.0072, 0.0322],
  [x0 + 0.004, -0.0272, 0.0098, 0.0326],
]

/** The rear of the receiver rounded down to the wrist of the stock (`ModelOptions.tail`, its length), its front end 2 mm into the walls. */
export function buildReceiverTail({ kit, group, options: o, receiverStart: x0, receiverHeight: hR, receiverWidth: wR }: Pick<RifleContext, 'kit' | 'group' | 'options' | 'receiverStart' | 'receiverHeight' | 'receiverWidth'>, material: THREE_NS.Material): void {
  const tail = o.tail ?? 0
  if (!tail) return
  const top = hR / 2, low = -hR / 2 + 0.0002, width = wR - 0.0004
  const profile = [[0, 0.6], [0.25, 0.41], [0.5, 0.225], [0.75, 0.08], [1, 0.012]] as const
  solid(kit, group, profile.map(([at, under]): Section => [x0 + at * (tail + 0.002), low, top - under * top, width]), material, MACHINED)
}

/** The tactical model's fixed stock, in one piece of polymer with its pistol grip: a slim wrist on the end of the receiver that deepens straight to the toe. */
const tacticalSections = (x0: number): readonly Section[] => [
  [PAD - INTO_PAD, -0.146, -0.022, 0.0385],
  [0.09, -0.111, -0.0112, 0.0375],
  [x0 - 0.12, -0.0708, -0.002, 0.036],
  [x0 - 0.08, -0.052, -0.0005, 0.0345],
  [x0 - 0.055, -0.0425, 0.0008, 0.0332],
  [x0 - 0.035, -0.038, 0.0025, 0.0325],
  [x0 - 0.018, -0.0355, 0.0048, 0.0322],
  [x0 - 0.006, -0.0318, 0.0075, 0.0322],
  [x0 + 0.004, -0.0272, 0.0098, 0.0326],
]
/** Its pistol grip along its own axis (up into the receiver): [height, -front, back, width], three finger grooves down the front and the web's hollow at the top of the back. */
export const TACTICAL_GRIP: readonly Section[] = [
  [-0.0575, -0.0185, 0.0205, 0.031],
  [-0.051, -0.0185, 0.0205, 0.0312],
  [-0.042, -0.0158, 0.0195, 0.0296],
  [-0.032, -0.0152, 0.0195, 0.0292],
  [-0.0235, -0.0182, 0.0195, 0.0298],
  [-0.013, -0.0148, 0.0195, 0.0292],
  [-0.004, -0.0178, 0.0188, 0.0296],
  [0.0065, -0.0142, 0.0172, 0.0288],
  [0.016, -0.0165, 0.0156, 0.0288],
  [0.028, -0.0158, 0.0158, 0.0286],
  [0.042, -0.017, 0.02, 0.0288],
  [0.052, -0.017, 0.022, 0.0288],
]

const sectionsOf = (grip: StockStyle['grip'], x0: number): readonly Section[] => (grip === 'sporter' ? sporterSections(x0) : tacticalSections(x0))

/** Where the rear swivel of an 870 stock is: under the toe line of the one that is on. */
export function stockSwivel870(style: StockStyle, x0: number): [number, number, number] {
  return [SWIVEL.x, underOf(sectionsOf(style.grip, x0), SWIVEL.x) - SWIVEL.under, 0]
}

/** The wood or polymer of a finish: the furniture, and the grooves of the forend. */
export function finishMaterials870({ M }: ModelKit, finish: StockStyle['finish']): { body: THREE_NS.Material; groove: THREE_NS.Material } {
  if (finish === 'walnut') return { body: M.walnut, groove: M.walnutDark }
  if (finish === 'hardwood') return { body: M.hardwood, groove: M.woodL }
  return { body: M.poly, groove: M.dark }
}

/** The pivot of the hand's place and where the hand, the thumb and the shoulder find each stock. */
export function holdOf870({ receiverStart: x0, receiverHeight }: Pick<RifleContext, 'receiverStart' | 'receiverHeight'>, grip: StockStyle['grip']): StockHold {
  if (grip === 'sporter') {
    return { grip: 'sporter', pivot: [x0 - 0.04, -0.0258], tilt: -0.9, palm: [x0 - 0.04, -0.053], thumbTop: [x0 - 0.04, 0.0015], comb: [x0 - 0.12, 0.001], butt: { x: 0, top: -0.02, bottom: -0.144 } }
  }
  const x = x0 - 0.006, y = -receiverHeight / 2 - 0.046
  return { grip: 'pistol', pivot: [x, y], tilt: -0.3, palm: [x - 0.0175, y + 0.005], thumbTop: [x - 0.01, y + 0.02], comb: [x0 - 0.12, -0.002], butt: { x: 0, top: -0.022, bottom: -0.146 } }
}

/** The rubber pad on the rear end of a stock (its first section) and the rear swivel's ring; `toe`: how much higher the pad's lower corner is at the shoulder, metres (a rounded toe). */
export function finishButt(kit: ModelKit, parent: THREE_NS.Object3D, [, low, high, width]: Section, [sx, sy]: readonly [number, number, number], toe = 0.002): void {
  const { M, torus, THREE } = kit
  solid(kit, parent, [[0, low + toe, high - 0.002, width - 0.002], [0.004, low - 0.0005 + (toe - 0.002) / 2, high + 0.0005, width + 0.0006], [PAD, low - 0.0005, high + 0.0005, width + 0.0006]], M.rubber)
  torus(parent, new THREE.TorusGeometry(0.006, 0.0015, 6, 12), M.metal, sx, sy, 0)
}

/** Draws the stock of one style into `parent` and returns the pivot the right hand holds by (the grip, or the wrist of a one-piece stock) with its measures. */
export function drawStock870(
  context: Pick<RifleContext, 'kit' | 'parts' | 'receiverStart' | 'receiverHeight'>,
  parent: THREE_NS.Object3D,
  style: StockStyle,
): { grip: THREE_NS.Group; hold: StockHold } {
  const { kit, parts, receiverStart: x0 } = context
  const { body } = finishMaterials870(kit, style.finish)
  const hold = holdOf870(context, style.grip)
  const grip = kit.pivot(parent, hold.pivot[0], hold.pivot[1], 0)
  grip.name = 'stock-grip'
  grip.rotation.z = hold.tilt
  const sections = sectionsOf(style.grip, x0)
  solid(kit, parent, sections, body)
  if (style.grip === 'pistol') solid(kit, grip, TACTICAL_GRIP, body).rotation.z = PI / 2
  finishButt(kit, parent, sections[0]!, stockSwivel870(style, x0))
  parts.grip = grip
  return { grip, hold }
}
