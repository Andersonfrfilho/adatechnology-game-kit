import { coincidentFaces } from '@adatechnology/game-shapes'
import type { CoincidentBatch } from '@adatechnology/game-shapes'

/**
 * The levels of detail of a baked mannequin (`bake.ts`): the same vertices (their places, normals, colours, bones and weights), fewer triangles. A level is made by clustering the
 * vertices at rest in cells of `cell` metres, each cluster drawn by its vertex nearest the cluster's centre; a triangle whose corners fall in fewer than three clusters goes, and a
 * triangle drawn twice (the two faces of a thin part met) once. The vertex kept is one of the mannequin's, so its four bones and weights are the ones the fit gave: a level bends with the
 * body exactly as the full mesh does, and only its index differs (the batch draws every level from the same attributes).
 *
 * The clusters never cross bodies' parts: a vertex is in the region of its heaviest bone, and a bone closer than `merge` metres to its parent joins the parent's region (the fingers join the
 * hand at the middle level, the hand and the foot their limb at the low one). Two parts that touch at rest (a hand by the thigh) stay apart when the body moves. Nor do they cross colours
 * (the hair and the scalp under it, the eyes and the face, the shirt and the skin: a cluster of both would take one's colour in patches) or sides (the vertices facing opposite ways, by the
 * octant of their normal, at the levels seen near, `sides`: the two faces of a thin shell do not fold into one with the light from the wrong side).
 *
 * A collapse can still fold the surface onto itself: four or more corners on one plane drawn by two triangles that overlap (a flat patch of the trunk, the hair over the scalp),
 * which z-fight (CLAUDE.md §13). Each level goes through the kit's own guard (`coincidentFaces` of game-shapes, the one `tests/z-fighting.test.ts` runs) and drops the later triangle of
 * each pair it finds, the earlier one covering the place; triangles of no area go too.
 */

/** How one level is made: the cell of the clusters and the length under which a bone joins its parent's region, metres; `sides`: the vertices facing opposite octants apart. */
export type MannequinLevelSpec = { readonly cell: number; readonly merge: number; readonly sides?: boolean }

/** A group of the level's index (the full mesh's surfaces: the same material index). */
export type LevelGroup = { readonly start: number; readonly count: number; readonly materialIndex: number }

export type MannequinLevel = { readonly index: Uint32Array; readonly groups: readonly LevelGroup[]; readonly triangles: number; readonly spec: MannequinLevelSpec | null }

/**
 * The levels past the full mesh (level 0, about 54 to 62 thousand triangles): about 5 thousand with the fingers merged into the hand and the two sides of thin shells apart (the
 * middle distance), about 1.5 thousand (far) and about 500 with the feet merged into the shins (the farthest, a few pixels tall). Measured on the mannequins of the grid (`tests/mannequin-lod.test.ts`).
 */
export const MANNEQUIN_LEVELS: readonly MannequinLevelSpec[] = [
  { cell: 0.045, merge: 0.1, sides: true },
  { cell: 0.06, merge: 0.1 },
  { cell: 0.12, merge: 0.16 },
]

/** What the clustering reads of the baked mesh. */
export type LevelSource = {
  /** 3 per vertex, at rest in the body's space. */
  readonly position: ArrayLike<number>
  /** 4 bones and 4 weights per vertex. */
  readonly skinIndex: ArrayLike<number>
  readonly skinWeight: ArrayLike<number>
  /** 3 per vertex (the colour and the normal at rest), when the clusters keep colours and sides apart. */
  readonly color?: ArrayLike<number>
  readonly normal?: ArrayLike<number>
  readonly index: ArrayLike<number>
  readonly groups: readonly LevelGroup[]
  /** Per material index: drawn from both sides (back-to-back faces then fight too). */
  readonly doubleSided?: readonly boolean[]
  /** The bones' joints at rest (3 per bone) and their parents (-1 for the root). */
  readonly boneRest: ArrayLike<number>
  readonly parent: ArrayLike<number>
}

/** Cells per axis in a key (the body spans about 2 m: 256 cells of 2 cm or more). */
const AXIS = 256
/** Colours told apart in a key (beyond it the rest share the last), and the octants of a normal. */
const COLOURS = 64
const SIDES = 8
const HALF = AXIS / 2

/** One level of the mesh by `spec` (see the file's note). */
export const simplifyMannequin = (source: LevelSource, spec: MannequinLevelSpec): MannequinLevel => {
  const { position, skinIndex, skinWeight, index, boneRest, parent } = source
  const vertices = Math.floor(position.length / 3)
  const bones = parent.length
  // the region of each bone: up the parents while the bone is closer than `merge` to its parent
  const region = new Int32Array(bones)
  for (let b = 0; b < bones; b++) {
    let at = b
    for (let p = parent[at]!; p >= 0; p = parent[at]!) {
      const length = Math.hypot(boneRest[at * 3]! - boneRest[p * 3]!, boneRest[at * 3 + 1]! - boneRest[p * 3 + 1]!, boneRest[at * 3 + 2]! - boneRest[p * 3 + 2]!)
      if (length >= spec.merge) break
      at = p
    }
    region[b] = at
  }
  const cluster = new Int32Array(vertices)
  const keys = new Map<number, number>()
  const colours = new Map<number, number>()
  const { color, normal } = source
  const sum: number[] = []
  for (let v = 0; v < vertices; v++) {
    let heaviest = 0
    for (let k = 1; k < 4; k++) if (skinWeight[v * 4 + k]! > skinWeight[v * 4 + heaviest]!) heaviest = k
    const bone = skinIndex[v * 4 + heaviest]!
    const x = position[v * 3]!
    const y = position[v * 3 + 1]!
    const z = position[v * 3 + 2]!
    const cx = Math.min(AXIS - 1, Math.max(0, Math.floor(x / spec.cell) + HALF))
    const cy = Math.min(AXIS - 1, Math.max(0, Math.floor(y / spec.cell) + HALF))
    const cz = Math.min(AXIS - 1, Math.max(0, Math.floor(z / spec.cell) + HALF))
    let tone = 0
    if (color) {
      const quantized = Math.round(color[v * 3]! * 63) * 4096 + Math.round(color[v * 3 + 1]! * 63) * 64 + Math.round(color[v * 3 + 2]! * 63)
      let id = colours.get(quantized)
      if (id === undefined) colours.set(quantized, (id = Math.min(COLOURS - 1, colours.size)))
      tone = id
    }
    const side = normal && spec.sides ? (normal[v * 3]! < 0 ? 1 : 0) + (normal[v * 3 + 1]! < 0 ? 2 : 0) + (normal[v * 3 + 2]! < 0 ? 4 : 0) : 0
    const key = ((((cx * AXIS + cy) * AXIS + cz) * bones + region[bone < bones ? bone : 0]!) * COLOURS + tone) * SIDES + side
    let c = keys.get(key)
    if (c === undefined) {
      c = keys.size
      keys.set(key, c)
      sum.push(0, 0, 0, 0)
    }
    cluster[v] = c
    sum[c * 4] = sum[c * 4]! + x
    sum[c * 4 + 1] = sum[c * 4 + 1]! + y
    sum[c * 4 + 2] = sum[c * 4 + 2]! + z
    sum[c * 4 + 3] = sum[c * 4 + 3]! + 1
  }
  // each cluster drawn by its vertex nearest the centre
  const clusters = keys.size
  const kept = new Int32Array(clusters).fill(-1)
  const best = new Float64Array(clusters).fill(Infinity)
  for (let v = 0; v < vertices; v++) {
    const c = cluster[v]!
    const n = sum[c * 4 + 3]!
    const d = (position[v * 3]! - sum[c * 4]! / n) ** 2 + (position[v * 3 + 1]! - sum[c * 4 + 1]! / n) ** 2 + (position[v * 3 + 2]! - sum[c * 4 + 2]! / n) ** 2
    if (d < best[c]!) {
      best[c] = d
      kept[c] = v
    }
  }
  const out: number[] = []
  const groups: LevelGroup[] = []
  const seen = new Set<number>()
  for (const group of source.groups) {
    const start = out.length
    for (let k = group.start; k + 2 < group.start + group.count; k += 3) {
      const a = kept[cluster[index[k]!]!]!
      const b = kept[cluster[index[k + 1]!]!]!
      const c = kept[cluster[index[k + 2]!]!]!
      if (a === b || b === c || a === c) continue
      // the same three corners in any order are one triangle (the two faces of a part thinner than a cell)
      const lo = Math.min(a, b, c)
      const hi = Math.max(a, b, c)
      const key = (lo * vertices + (a + b + c - lo - hi)) * vertices + hi
      if (seen.has(key)) continue
      seen.add(key)
      if (areaOf(position, a, b, c) < MIN_AREA) continue
      out.push(a, b, c)
    }
    groups.push({ start, count: out.length - start, materialIndex: group.materialIndex })
  }
  // the folds: a triangle per batch, so a hit names the two triangles
  const batches: CoincidentBatch[] = []
  for (const group of groups)
    for (let k = group.start; k < group.start + group.count; k += 3) batches.push({ positions: position, indices: [out[k]!, out[k + 1]!, out[k + 2]!], doubleSided: source.doubleSided?.[group.materialIndex] === true })
  const dropped = new Uint8Array(batches.length)
  for (const hit of coincidentFaces(batches, { maxHits: Number.POSITIVE_INFINITY })) {
    if (dropped[hit.batchA] || dropped[hit.batchB]) continue
    dropped[Math.max(hit.batchA, hit.batchB)] = 1
  }
  const final: number[] = []
  const finalGroups: LevelGroup[] = []
  for (const group of groups) {
    const start = final.length
    for (let k = group.start; k < group.start + group.count; k += 3) if (!dropped[k / 3]) final.push(out[k]!, out[k + 1]!, out[k + 2]!)
    finalGroups.push({ start, count: final.length - start, materialIndex: group.materialIndex })
  }
  return { index: Uint32Array.from(final), groups: finalGroups, triangles: final.length / 3, spec }
}

/** A triangle smaller than this (m², a square of 0.1 mm) has no area: it draws nothing and its normal is noise. */
const MIN_AREA = 1e-8

const areaOf = (p: ArrayLike<number>, a: number, b: number, c: number): number => {
  const ux = p[b * 3]! - p[a * 3]!
  const uy = p[b * 3 + 1]! - p[a * 3 + 1]!
  const uz = p[b * 3 + 2]! - p[a * 3 + 2]!
  const vx = p[c * 3]! - p[a * 3]!
  const vy = p[c * 3 + 1]! - p[a * 3 + 1]!
  const vz = p[c * 3 + 2]! - p[a * 3 + 2]!
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
}
