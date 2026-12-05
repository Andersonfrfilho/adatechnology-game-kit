/** How far under the belt the greenhouse shell's foot sits, hidden in the body below it, metres. */
export const GREENHOUSE_FOOT_DROP = 0.1
/** How far past the glass's foot, along the floor, the pillar line runs before it drops into the body, metres. */
const FOOT_RUN = 0.04
/** The line never runs closer than this to the shell's foot before it drops: the drop is a face of its own. */
const FOOT_DROP_MIN = 0.01

/**
 * The foot of a greenhouse pillar line, for the outline of the greenhouse shell (`kit.shell` items): the line from the pillar's top
 * through the glass's foot at the belt (`base`, where the windshield, the rear window and the side windows sit) runs on a little past
 * it, then drops straight into the body under the belt. A line started under the belt leaned off the glass, which then stood off the
 * body at its foot and left a slot to look into the cab through.
 * The points run from the line down; reverse them for the rear end of the outline.
 */
export function greenhouseFootOf(base: readonly [number, number], top: readonly [number, number]): number[][] {
  const [xb, yb] = base
  const [xt, yt] = top
  if (Math.abs(yt - yb) < 1e-9) return [[xb, yb, 0], [xb, yb - GREENHOUSE_FOOT_DROP, 0]]
  const slope = Math.abs((yt - yb) / (xt - xb))
  const drop = Math.min(GREENHOUSE_FOOT_DROP - FOOT_DROP_MIN, FOOT_RUN * slope)
  const x = xb - ((xt - xb) * drop) / (yt - yb)
  return [
    [x, yb - drop, 0],
    [x, yb - GREENHOUSE_FOOT_DROP, 0],
  ]
}
