/**
 * What a queued step costs by what it is handed to process, never by a clock: each kind that walks the car's geometry declares its cost as a function of the
 * count it is given (vertices of the body's skin, or triangles scanned), the queue keeps that cost beside the units the step reserved, and
 * `consequence-cost.test.ts` of the fleet walks the whole catalogue and fails when a step processes more than a step holds and is not on the ratchet list.
 *
 * Calibration, 2026-12-11, node, the worst ms per 1000 of the count over the sedan, hatch and van (door and lid blasts, the kernel off the thread, `zz-cal` of
 * the fable8 session), 1-minute load 14-22 (a loaded machine reads high, so the units err on the heavy side); a step's 1000 units are aimed at 4 ms, so 250 units are 1 ms:
 *
 * | kind     | count     | worst ms / 1000 | units / 1000 | typical ms / 1000 |
 * |----------|-----------|-----------------|--------------|-------------------|
 * | skin     | vertices  | 0.107           | 30           | 0.02-0.05         |
 * | surface  | vertices  | 0.06            | 15           | 0.03-0.05         |
 * | strips   | triangles | 0.89            | 225          | 0.22-0.41         |
 * | edgeScan | triangles | 1.00            | 250          | 0.19-0.35         |
 * | edgeSide | triangles | 0.10            | 25           | 0.02-0.06         |
 *
 * `skin` was recalibrated the same day, after the leaf's shell, the triangle index and the bounds of what the cut leaves came ready from the kernel of the car's job (`door-shell-build.ts`,
 * `blast-shape.ts`): the step now only hangs arrays and takes the followers; sedan, hatch, van and pickup, door and lid, a worker that answers in time, 1-minute load 5-9.
 */
export const COST_UNITS_PER_STEP = 1000

/** The kinds whose cost grows with what they process; what the count of each is. */
export const COST_KINDS = {
  /** A torn leaf's skin: vertices of the body's skin (the take, the mend and the bounds walk them; the shell is cut out of them). */
  skin: 'vertices',
  /** The blast's marks on the surface (`findSurface`, stain, scratches): vertices of the body's skin. */
  surface: 'vertices',
  /** The strips across a door: triangles of the meshes that may carry one. */
  strips: 'triangles',
  /** The scan of the car for a door's edge: triangles scanned. */
  edgeScan: 'triangles',
  /** The rays of one side of a door's edge: triangles of the meshes they are cast against. */
  edgeSide: 'triangles',
} as const

export type CostKind = keyof typeof COST_KINDS

/** Units per 1000 of the count (vertices or triangles, by kind): 250 units are 1 ms at the calibration load. */
export const COST_PER_THOUSAND: Record<CostKind, number> = {
  skin: 30,
  surface: 15,
  strips: 225,
  edgeScan: 250,
  edgeSide: 25,
}

export const isCostKind = (kind: string): kind is CostKind => kind in COST_KINDS

/** The units a step of `kind` costs when it processes `count` vertices or triangles. */
export function costUnits(kind: CostKind, count: number): number {
  return Math.ceil((count * COST_PER_THOUSAND[kind]) / 1000)
}
