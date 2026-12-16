import { dominantAxis, overlapOfTriangles, projectTriangle, unprojectPoint } from '@adatechnology/game-shapes'
import type { CoincidentVec3 } from '@adatechnology/game-shapes'

/**
 * Parts the sheets of the muscles that lie flush on each other on one body (CLAUDE.md §13), once, when the body's muscles are built, never per frame.
 *
 * BodyParts3D models the sheet muscles lying on each other (the serratus on the ribs, the latissimus over the teres major, the trapezius over the rhomboids) and some folding onto
 * themselves; the asset tool parts what is flush in its own body (tools/anatomy-asset/src/separate.ts), but each body's registration scales the groups by its own measures and
 * places a vertex between two groups' maps, which brings thin sheets under a millimetre of each other again (the depth buffer tells apart 1.07 mm at 30 m, GAME_DEPTH_PRECISION).
 * Here, after the registration, of two faces facing the same way over each other and nearer than `FLUSH`, the one behind goes `CLEARANCE` into its muscle, along the inward normal (the
 * face's normal, turned about when the face looks into its own muscle, the way a thin sheet's inner side does): the deeper muscle's when the two muscles declare their depth
 * (`depths`, higher is more superficial), the one deeper along the outward direction when they do not or are one muscle folded.
 */

/** What a face behind is pushed in by (metres): the §13 clearance, twice the depth buffer's resolution at 30 m. */
export const CLEARANCE = 0.002
/** Two faces nearer than `FLUSH` along their normal count as flush: over the depth buffer's 1.07 mm and under `CLEARANCE`, so a part pair is not found again. */
const FLUSH = 0.0015
/** Faces whose normals are within 2 degrees are parallel (the detector's own). */
const FACING = Math.cos((2 * Math.PI) / 180)
/** Overlaps under this (m²) are edge contacts nobody sees. */
const MIN_AREA = 1e-6
const CELL = 0.02

export type SheetMesh = {
  readonly positions: Float32Array | Float64Array
  readonly indices: ArrayLike<number>
  /** Per vertex, the muscle it belongs to (a vertex belongs to one muscle). */
  readonly owner: ArrayLike<number>
  /** Per muscle, the middle of its vertices (3 numbers): a face's normal points outward when it points away from it. */
  readonly centroids: ArrayLike<number>
  /** Per muscle, how superficial it lies (NaN: not declared): of two flush faces of two muscles with a depth each, the lower goes in. */
  readonly depths: ArrayLike<number>
}

type Face = { readonly a: number; readonly b: number; readonly c: number; readonly centre: CoincidentVec3; readonly normal: CoincidentVec3; readonly outward: 1 | -1; readonly lo: CoincidentVec3; readonly hi: CoincidentVec3 }

const facesOf = ({ positions: p, indices, owner, centroids }: SheetMesh): Face[] => {
  const faces: Face[] = []
  for (let k = 0; k < indices.length; k += 3) {
    const a = indices[k]!
    const b = indices[k + 1]!
    const c = indices[k + 2]!
    const ux = p[b * 3]! - p[a * 3]!
    const uy = p[b * 3 + 1]! - p[a * 3 + 1]!
    const uz = p[b * 3 + 2]! - p[a * 3 + 2]!
    const vx = p[c * 3]! - p[a * 3]!
    const vy = p[c * 3 + 1]! - p[a * 3 + 1]!
    const vz = p[c * 3 + 2]! - p[a * 3 + 2]!
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    const n = Math.sqrt(nx * nx + ny * ny + nz * nz)
    if (n < 1e-12) continue
    const centre: CoincidentVec3 = [(p[a * 3]! + p[b * 3]! + p[c * 3]!) / 3, (p[a * 3 + 1]! + p[b * 3 + 1]! + p[c * 3 + 1]!) / 3, (p[a * 3 + 2]! + p[b * 3 + 2]! + p[c * 3 + 2]!) / 3]
    const at = (axis: number): readonly [number, number, number] => [p[a * 3 + axis]!, p[b * 3 + axis]!, p[c * 3 + axis]!]
    const lo: CoincidentVec3 = [Math.min(...at(0)), Math.min(...at(1)), Math.min(...at(2))]
    const hi: CoincidentVec3 = [Math.max(...at(0)), Math.max(...at(1)), Math.max(...at(2))]
    const o = owner[a]! * 3
    const outward = (nx * (centre[0] - centroids[o]!) + ny * (centre[1] - centroids[o + 1]!) + nz * (centre[2] - centroids[o + 2]!) >= 0 ? 1 : -1) as 1 | -1
    faces.push({ a, b, c, centre, normal: [nx / n, ny / n, nz / n], outward, lo, hi })
  }
  return faces
}

/**
 * How far `g`'s plane lies behind `f`'s plane (negative: in front, along `f`'s normal) at the middle of the two faces' overlap, and whether they overlap by `MIN_AREA` or more: the
 * kit's z-fighting detector's own measure (game-shapes, near mode).
 */
const separationOf = (p: SheetMesh['positions'], f: Face, g: Face): number | undefined => {
  const corner = (v: number): CoincidentVec3 => [p[v * 3]!, p[v * 3 + 1]!, p[v * 3 + 2]!]
  const drop = dominantAxis(f.normal)
  const overlap = overlapOfTriangles(projectTriangle([corner(f.a), corner(f.b), corner(f.c)], drop), projectTriangle([corner(g.a), corner(g.b), corner(g.c)], drop))
  if (!overlap || overlap.area < MIN_AREA) return undefined
  const [fa, ga] = [corner(f.a), corner(g.a)]
  const point = unprojectPoint(overlap.center, drop, { n: f.normal, offset: f.normal[0] * fa[0] + f.normal[1] * fa[1] + f.normal[2] * fa[2] })
  return g.normal[0] * point[0] + g.normal[1] * point[1] + g.normal[2] * point[2] - (g.normal[0] * ga[0] + g.normal[1] * ga[1] + g.normal[2] * ga[2])
}

/** Pushes the face behind of every flush pair `CLEARANCE` in, in place; returns how many pairs it parted. A few passes part the pairs a push makes. */
export const separateSheets = (mesh: SheetMesh, passes = 6): number => {
  const { positions: p, owner, depths } = mesh
  /** Which of two flush faces lies behind: the deeper muscle's when both declare a depth and differ, else the one deeper in `f`'s outward direction (a tie: `g`). */
  const behindOf = (f: Face, g: Face, along: number): Face => {
    const df = depths[owner[f.a]!]!
    const dg = depths[owner[g.a]!]!
    if (!Number.isNaN(df) && !Number.isNaN(dg) && df !== dg) return df < dg ? f : g
    return along * f.outward <= 0 ? g : f
  }
  let parted = 0
  for (let pass = 0; pass < passes; pass++) {
    const faces = facesOf(mesh)
    const grid = new Map<string, number[]>()
    const key = (x: number, y: number, z: number): string => `${x},${y},${z}`
    // a face goes in every cell its box reaches, `FLUSH` over: a face nearer than that falls in a cell the other one looks in
    faces.forEach((f, i) => {
      for (let x = Math.floor((f.lo[0] - FLUSH) / CELL); x <= Math.floor((f.hi[0] + FLUSH) / CELL); x++)
        for (let y = Math.floor((f.lo[1] - FLUSH) / CELL); y <= Math.floor((f.hi[1] + FLUSH) / CELL); y++)
          for (let z = Math.floor((f.lo[2] - FLUSH) / CELL); z <= Math.floor((f.hi[2] + FLUSH) / CELL); z++) {
            const at = key(x, y, z)
            const list = grid.get(at)
            if (list) list.push(i)
            else grid.set(at, [i])
          }
    })
    const push = new Float64Array(p.length)
    let found = 0
    faces.forEach((f, i) => {
      const seen = new Set<number>()
      for (let x = Math.floor(f.lo[0] / CELL); x <= Math.floor(f.hi[0] / CELL); x++)
        for (let y = Math.floor(f.lo[1] / CELL); y <= Math.floor(f.hi[1] / CELL); y++)
          for (let z = Math.floor(f.lo[2] / CELL); z <= Math.floor(f.hi[2] / CELL); z++)
            for (const j of grid.get(key(x, y, z)) ?? []) {
              if (j <= i || seen.has(j)) continue
              seen.add(j)
              const g = faces[j]!
              if (f.normal[0] * g.normal[0] + f.normal[1] * g.normal[1] + f.normal[2] * g.normal[2] < FACING) continue
              const above = separationOf(p, f, g)
              if (above === undefined || Math.abs(above) > FLUSH) continue
              // the middle of the overlap stands `above` over g's plane: g is behind f when it is positive
              const along = -above
              const behind = behindOf(f, g, along)
              for (const v of [behind.a, behind.b, behind.c]) {
                push[v * 3] = push[v * 3]! - behind.outward * behind.normal[0]
                push[v * 3 + 1] = push[v * 3 + 1]! - behind.outward * behind.normal[1]
                push[v * 3 + 2] = push[v * 3 + 2]! - behind.outward * behind.normal[2]
              }
              found++
            }
    })
    if (found === 0) break
    parted += found
    for (let v = 0; v < push.length; v += 3) {
      const n = Math.sqrt(push[v]! ** 2 + push[v + 1]! ** 2 + push[v + 2]! ** 2)
      if (n === 0) continue
      p[v] = p[v]! + (push[v]! / n) * CLEARANCE
      p[v + 1] = p[v + 1]! + (push[v + 1]! / n) * CLEARANCE
      p[v + 2] = p[v + 2]! + (push[v + 2]! / n) * CLEARANCE
    }
  }
  return parted
}
