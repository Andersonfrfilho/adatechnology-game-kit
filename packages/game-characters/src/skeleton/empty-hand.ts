import type { Skeleton } from './skeleton'

/** How far the wrist of a hand that holds no tool bends toward the little finger, degrees: the mean active range (`S6:wrist.ulnarDeviation`), short of what the joint turns for a tool's grip. */
export const EMPTY_HAND_ULNAR = 19

/** The same body with its wrists held to `most` degrees toward the little finger (undefined: the joint's own range). */
export const steadyWrist = (self: Skeleton, most: number | undefined): Skeleton => {
  if (most === undefined) return self
  const min = Float64Array.from(self.min)
  for (const wrist of ['wristL', 'wristR']) {
    const joint = self.index.get(wrist)!
    const at = joint * 3 + self.defs[joint]!.axes.findIndex(({ name }) => name === 'radialDeviation')
    min[at] = Math.max(min[at]!, -most)
  }
  return { ...self, min }
}
