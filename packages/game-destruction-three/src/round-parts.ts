import type { PartBox } from './internal'

/**
 * The radius a body made of cylinders rolls on (the widest, as `shapeOf` draws each), or undefined when it is not a wheel: a part that is not round (or is a hull) reaches
 * past that cylinder's rim, seen from above. A part inside the rim (the plank on a round table's top, a hub) does not stop it rolling: without its rolling resistance the
 * tabletop turned on its rim, its plank on it, for the 12 s the test watched and never slept (property-break, case 188).
 */
export const roundPartsRadius = (parts: readonly PartBox[] | undefined): number | undefined => {
  if (!parts || parts.length === 0) return undefined
  // plain loops: `topple` asks at every update of every piece awake, and must leave no garbage (§15)
  let radius = 0
  let wide: PartBox | undefined
  for (const part of parts) {
    if (part.hull) return undefined
    if (!part.round) continue
    const across = (part.half[0] + part.half[2]) / 2
    if (across > radius) {
      radius = across
      wide = part
    }
  }
  if (!wide) return undefined
  for (const part of parts) {
    if (part.round) continue
    if (Math.hypot(Math.abs(part.center[0] - wide.center[0]) + part.half[0], Math.abs(part.center[2] - wide.center[2]) + part.half[2]) > radius) return undefined
  }
  return radius
}
