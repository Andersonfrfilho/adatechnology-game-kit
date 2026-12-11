import { describe, expect, it } from 'vitest'
import { generate } from '@adatechnology/game-vegetation'
import type { Lod, PieceSolid, PlantPiece, Vec3 } from '@adatechnology/game-vegetation'

import { listIds, toSpec } from '../src'

// A piece that comes off a plant (a branch sawn off, a crown that breaks off its branch) is born where it was drawn: a solid of it inside the solid of a piece that stays
// (a branch's foot drawn from the trunk's axis, a crown's core round the wood of a branch beside it) is pushed out by the engine and strikes what it was in. The yellow ipe
// whose branch was sawn off broke its own trunk (team golden `veg_saw_cuts_branch`, 2026-12-07). Measured: a crown's core against every other piece, and a piece's wood against
// the wood it hangs on. Pieces drawn into each other side by side (a clump of stems from one foot, a bunch of fruit) are not parted by the generator.

const LODS: readonly Lod[] = [0, 1, 2]
const SEEDS: readonly number[] = [1, 2, 3, 7]
/** What two solids of a plant may overlap by (m): the engine's own contact sink, 5 mm, less a margin. */
const TOUCH = 0.004

/** The three axes of a solid's box (its local x, y, z turned by its rotation). */
const axesOf = (solid: PieceSolid): Vec3[] => {
  const [x, y, z, w] = solid.rotation
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
  ]
}
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Whether the engine holds a solid as a round cylinder (game-destruction-three `isRoundSolid`): its two halves across alike within 5 %. */
const isRound = (solid: PieceSolid): boolean => solid.kind === 'cylinder' && Math.abs(solid.half[0] - solid.half[2]) <= 0.05 * Math.max(solid.half[0], solid.half[2])

/** The least distance between the axes (y stretches) of two solids, by sampling both: a check of the generator's closed form. */
const axisGap = (a: PieceSolid, b: PieceSolid): number => {
  const [u, v] = [axesOf(a)[1]!, axesOf(b)[1]!]
  const STEPS = 512
  let least = Infinity
  for (let i = 0; i <= STEPS; i++) {
    const s = (i / STEPS * 2 - 1) * a.half[1]
    const p: Vec3 = [a.center[0] + u[0] * s, a.center[1] + u[1] * s, a.center[2] + u[2] * s]
    // the nearest point of b's axis to p, clamped to its ends
    const t = Math.max(-b.half[1], Math.min(b.half[1], dot([p[0] - b.center[0], p[1] - b.center[1], p[2] - b.center[2]], v)))
    least = Math.min(least, Math.hypot(p[0] - b.center[0] - v[0] * t, p[1] - b.center[1] - v[1] * t, p[2] - b.center[2] - v[2] * t))
  }
  return least
}

/** How deep two solids go into each other (0 when apart): by their boxes, and no deeper than their capsules when both are round cylinders (held so by the engine). */
const overlapOf = (a: PieceSolid, b: PieceSolid): number => {
  const boxes = boxOverlap(a, b)
  return boxes > 0 && isRound(a) && isRound(b) ? Math.min(boxes, Math.max(0, a.half[0] + b.half[0] - axisGap(a, b))) : boxes
}

/** How deep the boxes of two solids go into each other (separating axes; 0 when apart). */
const boxOverlap = (a: PieceSolid, b: PieceSolid): number => {
  const [axesA, axesB] = [axesOf(a), axesOf(b)]
  const d: Vec3 = [b.center[0] - a.center[0], b.center[1] - a.center[1], b.center[2] - a.center[2]]
  const tests: Vec3[] = [...axesA, ...axesB]
  for (const p of axesA) {
    for (const q of axesB) {
      const c: Vec3 = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
      const l = Math.hypot(...c)
      if (l > 1e-6) tests.push([c[0] / l, c[1] / l, c[2] / l])
    }
  }
  let least = Infinity
  for (const n of tests) {
    const reachA = axesA.reduce((sum, axis, i) => sum + Math.abs(dot(axis, n)) * a.half[i]!, 0)
    const reachB = axesB.reduce((sum, axis, i) => sum + Math.abs(dot(axis, n)) * b.half[i]!, 0)
    const overlap = reachA + reachB - Math.abs(dot(d, n))
    if (overlap <= 0) return 0
    least = Math.min(least, overlap)
  }
  return least
}

/** Whether `a` hangs on `b` through its parents. */
const hangsOn = (a: PlantPiece, b: PlantPiece, byId: ReadonlyMap<string, PlantPiece>): boolean => {
  for (let up = a.parent ? byId.get(a.parent) : undefined; up; up = up.parent ? byId.get(up.parent) : undefined) if (up === b) return true
  return false
}

/** Whether the pair is one the generator keeps apart: a crown and any piece, or the wood of a piece and the wood it hangs on. */
const keptApart = (a: PlantPiece, b: PlantPiece, byId: ReadonlyMap<string, PlantPiece>): boolean =>
  a.kind === 'crown' || b.kind === 'crown' || (a.kind !== 'fruit' && b.kind !== 'fruit' && (hangsOn(a, b, byId) || hangsOn(b, a, byId)))

/** Each pair of pieces kept apart whose solids go into each other deeper than `TOUCH`, with the depth. */
const overlapsOf = (pieces: readonly PlantPiece[]): string[] => {
  const out: string[] = []
  const byId = new Map(pieces.map((piece) => [piece.id, piece]))
  const solid = pieces.filter((piece) => (piece.solids?.length ?? 0) > 0)
  for (const [i, a] of solid.entries()) {
    for (const b of solid.slice(i + 1)) {
      if (!keptApart(a, b, byId)) continue
      let worst = 0
      for (const sa of a.solids!) for (const sb of b.solids!) worst = Math.max(worst, overlapOf(sa, sb))
      if (worst > TOUCH) out.push(`${a.id} x ${b.id}: ${worst.toFixed(3)} m`)
    }
  }
  return out
}

describe('every species: no piece is drawn inside another, as the engine holds them', () => {
  it.each(listIds())('%s', (id) => {
    const faults = LODS.flatMap((lod) => SEEDS.flatMap((seed) => overlapsOf(generate(toSpec(id), { seed, lod, species: id }).pieces).map((fault) => `lod ${lod} seed ${seed}: ${fault}`)))
    expect(faults).toEqual([])
  })
})
