import { CALIBERS } from '@adatechnology/game-weapons'
import type * as THREE_NS from 'three'

import type { ModelKit } from './kit'
import { heatify } from './kit'
import type { ModelParts } from './types'

const NINE_LUGER_LENGTH = 29.7
/** The length of the round named by `caliber` (the calibre's label, a decimal comma allowed), metres; a 9×19's where the SDK has no such round. */
export const cartridgeLengthOf = (caliber: string | undefined): number => {
  const text = (caliber ?? '').replace(',', '.')
  const found = text ? CALIBERS.find(({ label }) => label.startsWith(text)) : undefined
  return (found?.cartridge?.overallLength ?? NINE_LUGER_LENGTH) / 1000
}
/** How far past the round it throws out a slide goes back, metres. */
const STROKE_PAST_ROUND = 0.008
/** A slide's stroke: back past the whole round it throws out and the next one it picks up. */
export const slideStrokeOf = (length: number, caliber: string | undefined): number => Math.max(length * 0.15, cartridgeLengthOf(caliber) + STROKE_PAST_ROUND)

/** The barrel, which stays with the frame (`group`): the slide runs back over it and leaves it standing out ahead. From `from` along the gun to just past the slide's `length`, on the bore's `y`. */
export const buildFixedBarrel = (kit: ModelKit, group: THREE_NS.Object3D, parts: ModelParts, bore: { readonly length: number; readonly from: number; readonly y: number }): void => {
  const barrel = kit.pivot(group)
  parts.barrel = barrel
  const tip = bore.length + 0.0035
  heatify(parts.glow, kit.cylinderX(barrel, 0.0062, tip - bore.from, kit.M.steel, (tip + bore.from) / 2, bore.y, 0, 18))
  kit.cylinderX(barrel, 0.0034, 0.005, kit.M.hole, bore.length + 0.0025, bore.y, 0, 12)
}
