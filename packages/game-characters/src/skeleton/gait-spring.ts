/**
 * How hard the legs may throw the body up in a run, m/s^2. The peak of the vertical ground reaction of a runner grows from 2.51 body weights at 3 m/s to 2.83 at 5 m/s (Munro CF, Miller DI, Fuglevand AJ.
 * Ground reaction forces in running: a reexamination. J Biomech 1987;20(2):147-155); the body's own weight taken off it, 1.83 g at the most.
 */
export const RUN_PUSH = 1.83 * 9.81

/** Seconds between two samples of the height: the corner a change of foot leaves is as sharp as this step. */
const STEP = 0.0025

/**
 * The least each height of a cycle (`heights`, evenly spread, metres, `step` seconds apart, the last followed by the first) is raised for the curve never to accelerate upward faster than `most`: under a height
 * that turns up too sharply the curve is the parabola of `most` that touches it on both sides, everywhere else the height itself (0). It is the concave envelope of the heights less that parabola.
 */
export const springLift = (heights: ArrayLike<number>, step: number, most: number): Float64Array => {
  const n = heights.length
  const out = new Float64Array(n)
  const at = (i: number): number => (i - 1.5 * n) * step
  // three turns of the cycle, the middle one read: a parabola over the seam has its two sides
  const flat = Float64Array.from({ length: 3 * n }, (_, i) => heights[i % n]! - 0.5 * most * at(i) ** 2)
  const hull: number[] = []
  for (let i = 0; i < 3 * n; i++) {
    while (hull.length > 1) {
      const a = hull[hull.length - 2]!
      const b = hull[hull.length - 1]!
      if ((flat[b]! - flat[a]!) * (i - a) > (flat[i]! - flat[a]!) * (b - a)) break
      hull.pop()
    }
    hull.push(i)
  }
  for (let k = 1; k < hull.length; k++) {
    const a = hull[k - 1]!
    const b = hull[k]!
    for (let i = Math.max(a + 1, n); i < Math.min(b, 2 * n); i++) out[i - n] = Math.max(0, flat[a]! + ((flat[b]! - flat[a]!) * (i - a)) / (b - a) - flat[i]!)
  }
  return out
}

/**
 * How far over the floor the soles of a run are through its cycle, metres, evenly spread with the first again at the end: stood on its lowest sole in every frame a runner changes foot in one, falling at 1.4 m/s
 * and rising at 1 m/s in the next (9 g, which shook the head, the hands and what they hold); a runner is in the air there.
 * `heightAt` is the pelvis' height stood so at a time of the cycle.
 */
export const gaitLiftOf = (seconds: number, heightAt: (t: number) => number, most: number): Float64Array => {
  const count = Math.ceil(seconds / STEP)
  const heights = Float64Array.from({ length: count }, (_, i) => heightAt((i / count) * seconds))
  const lift = new Float64Array(count + 1)
  lift.set(springLift(heights, seconds / count, most))
  lift[count] = lift[0]!
  return lift
}
