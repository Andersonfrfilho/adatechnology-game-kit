import type { Vec3 } from './types'

/** Whether a thing of `size` (any turn of it) goes into a box of `half` sizes: each of its sides, longest first, against the box's, longest first. */
export function fitsInVolume(size: readonly [number, number, number], half: Vec3): boolean {
  const thing = [...size].sort((a, b) => b - a)
  const room = half.map((h) => h * 2).sort((a, b) => b - a)
  return thing.every((side, i) => side <= (room[i] ?? 0))
}
