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
/** A cell of the grid as one number (a string key per lookup was most of the parting's time): one to one for cells within 32768 of the origin, 655 m at CELL. */
const cellKey = (x: number, y: number, z: number): number => (x + 32768) * 4294967296 + (y + 32768) * 65536 + (z + 32768)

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

/** A flush pair a pass found: its faces, the face behind, and the first cell (x, y, z) of `f`'s box the grid met `g` in, which ordered the pushes when every face looked through its cells. */
type Found = { readonly i: number; readonly j: number; readonly x: number; readonly y: number; readonly z: number; readonly behind: Face }

/**
 * Pushes the face behind of every flush pair `CLEARANCE` in, in place; returns how many pairs it parted. A few passes part the pairs a push makes.
 *
 * Only a pair with a face that changed can be found again: the first pass looks at every pair the grid puts together, each later one at the pairs with a face that has a vertex of a pair the
 * pass before found (the vertices pushed, and the faces about them), against every face. A pair of faces that did not change gives what it gave the last time it was looked at, which was nothing.
 * The pushes add up in the order the first pass met the pairs (by `f`, then the first cell of `f`'s box that holds `g`, then `g`), so the result is the same, to the bit, as looking at every
 * pair every pass.
 */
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
  /** Per vertex, whether a pair the pass before found holds it (none: the first pass, every face is looked at). */
  let touched: Uint8Array | undefined
  for (let pass = 0; pass < passes; pass++) {
    const faces = facesOf(mesh)
    const count = faces.length
    /** Per face, the cells its box reaches (x0, y0, z0, x1, y1, z1), and the ones it reaches `FLUSH` over: a face nearer than that falls in a cell the other one looks in. */
    const own = new Int32Array(count * 6)
    const wide = new Int32Array(count * 6)
    faces.forEach((f, i) => {
      for (let c = 0; c < 3; c++) {
        own[i * 6 + c] = Math.floor(f.lo[c]! / CELL)
        own[i * 6 + 3 + c] = Math.floor(f.hi[c]! / CELL)
        wide[i * 6 + c] = Math.floor((f.lo[c]! - FLUSH) / CELL)
        wide[i * 6 + 3 + c] = Math.floor((f.hi[c]! + FLUSH) / CELL)
      }
    })
    const gridOf = (range: Int32Array, wanted: (i: number) => boolean): Map<number, number[]> => {
      const grid = new Map<number, number[]>()
      for (let i = 0; i < count; i++) {
        if (!wanted(i)) continue
        const r = i * 6
        for (let x = range[r]!; x <= range[r + 3]!; x++)
          for (let y = range[r + 1]!; y <= range[r + 4]!; y++)
            for (let z = range[r + 2]!; z <= range[r + 5]!; z++) {
              const at = cellKey(x, y, z)
              const list = grid.get(at)
              if (list) list.push(i)
              else grid.set(at, [i])
            }
      }
      return grid
    }
    const changed = touched ? faces.map((f) => touched![f.a] === 1 || touched![f.b] === 1 || touched![f.c] === 1) : undefined
    const found: Found[] = []
    const look = (i: number, j: number): void => {
      const f = faces[i]!
      const g = faces[j]!
      if (f.normal[0] * g.normal[0] + f.normal[1] * g.normal[1] + f.normal[2] * g.normal[2] < FACING) return
      const above = separationOf(p, f, g)
      if (above === undefined || Math.abs(above) > FLUSH) return
      // the middle of the overlap stands `above` over g's plane: g is behind f when it is positive
      const x = Math.max(own[i * 6]!, wide[j * 6]!)
      const y = Math.max(own[i * 6 + 1]!, wide[j * 6 + 1]!)
      const z = Math.max(own[i * 6 + 2]!, wide[j * 6 + 2]!)
      found.push({ i, j, x, y, z, behind: behindOf(f, g, -above) })
    }
    // as `f`: every face after it in the cells of its box, the grid holding each face in the cells it reaches FLUSH over
    const wideGrid = gridOf(wide, () => true)
    const seen = new Int32Array(count).fill(-1)
    for (let i = 0; i < count; i++) {
      if (changed && !changed[i]) continue
      const r = i * 6
      for (let x = own[r]!; x <= own[r + 3]!; x++)
        for (let y = own[r + 1]!; y <= own[r + 4]!; y++)
          for (let z = own[r + 2]!; z <= own[r + 5]!; z++)
            for (const j of wideGrid.get(cellKey(x, y, z)) ?? []) {
              if (j <= i || seen[j] === i) continue
              seen[j] = i
              look(i, j)
            }
    }
    // as `g`, a face that changed after one that did not (one that did is looked at above): every unchanged face before it whose box's cells its wide cells reach, the same pairs
    if (changed) {
      const ownGrid = gridOf(own, (i) => !changed[i])
      seen.fill(-1)
      for (let j = 0; j < count; j++) {
        if (!changed[j]) continue
        const r = j * 6
        for (let x = wide[r]!; x <= wide[r + 3]!; x++)
          for (let y = wide[r + 1]!; y <= wide[r + 4]!; y++)
            for (let z = wide[r + 2]!; z <= wide[r + 5]!; z++)
              for (const i of ownGrid.get(cellKey(x, y, z)) ?? []) {
                if (i >= j || seen[i] === j) continue
                seen[i] = j
                look(i, j)
              }
      }
    }
    if (found.length === 0) break
    parted += found.length
    found.sort((m, n) => m.i - n.i || m.x - n.x || m.y - n.y || m.z - n.z || m.j - n.j)
    const push = new Float64Array(p.length)
    touched = new Uint8Array(p.length / 3)
    for (const { i, j, behind } of found) {
      for (const v of [behind.a, behind.b, behind.c]) {
        push[v * 3] = push[v * 3]! - behind.outward * behind.normal[0]
        push[v * 3 + 1] = push[v * 3 + 1]! - behind.outward * behind.normal[1]
        push[v * 3 + 2] = push[v * 3 + 2]! - behind.outward * behind.normal[2]
      }
      for (const face of [faces[i]!, faces[j]!]) {
        touched[face.a] = 1
        touched[face.b] = 1
        touched[face.c] = 1
      }
    }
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
