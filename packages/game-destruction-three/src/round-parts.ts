import type { RollingPart, Vec3 } from '@adatechnology/game-physics'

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

/**
 * The round parts of a body made of `parts` (the list the body's compound is made from, `mergeFlushBoxes`'s: a part's index is its sub-shape's tag), as the engine's
 * `Rolling.parts`: each a cylinder about its own y turned by its rotation, its radius the mean of its x and z halves (`shapeOf` draws it so). Undefined when none is round.
 * The engine then lets the body roll only on them, contact by contact: a broken tree lying on its trunk rolls on the trunk though its foliage box reaches past the rim.
 */
export const roundPartsOf = (parts: readonly PartBox[]): RollingPart[] | undefined => {
  let out: RollingPart[] | undefined
  parts.forEach((part, tag) => {
    if (!part.round || part.hull) return
    const [x, y, z, w] = part.rotation ?? [0, 0, 0, 1]
    // the box's own y turned by its rotation: the second column of the rotation matrix
    const axis: Vec3 = [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)]
    ;(out ??= []).push({ tag, radius: (part.half[0] + part.half[2]) / 2, axis })
  })
  return out
}
