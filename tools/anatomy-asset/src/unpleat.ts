/**
 * Undoes the pleats the simplifier leaves (reduce.ts): where an edge collapse took a vertex across an edge facing it, the sheet runs forward, back and forward again over the same place, and
 * two of the vertex's own faces lie flush over each other (CLAUDE.md §13). No push parts them, for the vertex goes with both. Of the changes about it that take no new vertex, merging two
 * neighbours or cutting two triangles along their other diagonal, the one that leaves the fewest pleats there is made, and among those the one that keeps the surface nearest to where it was.
 */
import { distanceSquared } from './fuse.ts'
import { compact } from './reduce.ts'
import type { Reduced } from './reduce.ts'
import { FACING, MIN_AREA, facesOf, overlapOf } from './separate.ts'

/** A change that takes the surface further than this from where it was (metres) is not made. */
const FURTHEST = 0.004

/** The vertices the mesh is folded flat about: two faces that share one alone are a pleat when they are flush as two sheets are (separate.ts). */
export const foldsOf = (mesh: Reduced): number[] => {
  const faces = facesOf([mesh])
  const stars = new Map<number, number[]>()
  faces.forEach((f, i) => {
    for (const v of [f.a, f.b, f.c]) {
      const star = stars.get(v)
      if (star) star.push(i)
      else stars.set(v, [i])
    }
  })
  const pleated = (star: readonly number[]): boolean =>
    star.some((i, k) =>
      star.slice(k + 1).some((j) => {
        const [f, g] = [faces[i]!, faces[j]!]
        if ([g.a, g.b, g.c].filter((v) => v === f.a || v === f.b || v === f.c).length !== 1) return false
        return f.normal[0] * g.normal[0] + f.normal[1] * g.normal[1] + f.normal[2] * g.normal[2] >= FACING && overlapOf([mesh], f, g) >= MIN_AREA
      }),
    )
  return [...stars].filter(([, star]) => pleated(star)).map(([v]) => v)
}

type Change = (mesh: Reduced) => Reduced

const without = ({ positions, indices }: Reduced, gone: number, into: number): Reduced => {
  const out: number[] = []
  for (let k = 0; k < indices.length; k += 3) {
    const corners = [0, 1, 2].map((j) => (indices[k + j] === gone ? into : indices[k + j]!))
    if (new Set(corners).size === 3) out.push(...corners)
  }
  return { positions, indices: Uint32Array.from(out) }
}

/** The triangles of the mesh with a corner among `vertices`. */
const about = ({ positions, indices }: Reduced, vertices: ReadonlySet<number>): Reduced => {
  const out: number[] = []
  for (let k = 0; k < indices.length; k += 3) if ([0, 1, 2].some((j) => vertices.has(indices[k + j]!))) out.push(indices[k]!, indices[k + 1]!, indices[k + 2]!)
  return { positions, indices: Uint32Array.from(out) }
}

const neighboursOf = ({ indices }: Reduced, v: number): Set<number> => {
  const found = new Set<number>()
  for (let k = 0; k < indices.length; k += 3) {
    const corners = [indices[k]!, indices[k + 1]!, indices[k + 2]!]
    if (corners.includes(v)) for (const c of corners) if (c !== v) found.add(c)
  }
  return found
}

/** The two triangles about the edge a-b cut along their other diagonal. */
const turned = ({ positions, indices }: Reduced, a: number, b: number): Reduced => {
  const out = Uint32Array.from(indices)
  const sides: { readonly k: number; readonly from: number; readonly to: number; readonly facing: number }[] = []
  for (let k = 0; k < indices.length; k += 3)
    for (let j = 0; j < 3; j++) {
      const [from, to, facing] = [indices[k + j]!, indices[k + ((j + 1) % 3)]!, indices[k + ((j + 2) % 3)]!]
      if ((from === a && to === b) || (from === b && to === a)) sides.push({ k, from, to, facing })
    }
  const [f, g] = sides
  if (!f || !g || sides.length !== 2 || f.from !== g.to) return { positions, indices }
  out.set([f.from, g.facing, f.facing], f.k)
  out.set([g.facing, f.to, f.facing], g.k)
  return { positions, indices: out }
}

/** How far the middle of two vertices (or one, given twice) lies from the triangles of a mesh (metres). */
const distanceTo = ({ positions: p, indices }: Reduced, a: number, b = a): number => {
  const [x, y, z] = [0, 1, 2].map((c) => (p[a * 3 + c]! + p[b * 3 + c]!) / 2) as [number, number, number]
  let nearest = Infinity
  for (let k = 0; k < indices.length; k += 3) nearest = Math.min(nearest, distanceSquared(p, indices[k]! * 3, indices[k + 1]! * 3, indices[k + 2]! * 3, x, y, z))
  return Math.sqrt(nearest)
}

/** The mesh without its pleats, as far as a merge or a turned edge undoes them; no vertex moves. */
export const unpleat = (mesh: Reduced): Reduced => {
  let current = mesh
  for (const v of foldsOf(mesh)) {
    const near = new Set([v, ...neighboursOf(current, v)])
    const patch = about(current, new Set([...near].flatMap((w) => [w, ...neighboursOf(current, w)])))
    let best: { readonly change: Change; readonly folds: number; readonly off: number } = { change: (m) => m, folds: foldsOf(patch).length, off: 0 }
    const consider = (change: Change, off: number): void => {
      if (off > FURTHEST) return
      const folds = foldsOf(change(patch)).length
      if (folds < best.folds || (folds === best.folds && off < best.off)) best = { change, folds, off }
    }
    for (const from of near) {
      const ring = neighboursOf(current, from)
      for (const to of ring) {
        // the two ends of an edge share the two corners facing it, and no other: else a merge would pinch the surface
        const facing = [...neighboursOf(current, to)].filter((w) => ring.has(w))
        if (facing.length !== 2) continue
        const merge: Change = (m) => without(m, from, to)
        consider(merge, distanceTo(about(merge(patch), new Set([to])), from))
        if (from < to && !neighboursOf(current, facing[0]!).has(facing[1]!)) {
          const turn: Change = (m) => turned(m, from, to)
          consider(turn, distanceTo(turn(patch), from, to))
        }
      }
    }
    current = best.change(current)
  }
  return current === mesh ? mesh : compact(current.positions, current.indices)
}
