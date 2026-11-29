import type { SurfaceLayer } from '@adatechnology/game-contracts'

import type { Drawn } from './spec.js'

export type Vec3 = [number, number, number]

/** Thickness of a cloth cover, metres. */
export const COVER = 0.006
/** Thickness of a flat spring strip, metres. */
export const SPRING = 0.003
export const SPRING_WIDTH = 0.012
/** The cloth over a cushion or a mattress, on the faces of its thin axis (`PartSpec.layers`). */
export const CLOTH_COVER: readonly SurfaceLayer[] = [{ material: 'fabric', thickness: COVER, faces: 'both' }]

/** A box from its corners. `key` is the builder's material key, `material` the destruction material it is made of. */
export function piece(id: string, key: string, material: string, min: Vec3, max: Vec3, color: number): Drawn {
  const size: Vec3 = [max[0] - min[0], max[1] - min[1], max[2] - min[2]]
  const position: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
  return { id, key, material, shape: { kind: 'box', size }, position, rotation: null, color, min, max }
}

/** The same box on both sides of the centre line: `[x0, x1]` as given and mirrored. */
export const bothSides = (x0: number, x1: number): Array<[number, number]> => [
  [x0, x1],
  [-x1, -x0],
]
