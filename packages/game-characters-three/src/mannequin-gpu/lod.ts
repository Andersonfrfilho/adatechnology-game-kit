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

/** How one level is made: the cell of the clusters and the length under which a bone joins its parent's region, metres; `sides`: the vertices facing opposite octants apart; `face`: the cell of the
 * clusters of the face (`LevelSource.face`), which a coarse one leaves without eyes and with a hole for a mouth; `ends`: the cell of the hands and the feet (`LevelSource.ends`), each of their bones on its
 * own, since a cell wider than a finger leaves shards of the hand and the toes away from the foot. */
export type MannequinLevelSpec = { readonly cell: number; readonly merge: number; readonly sides?: boolean; readonly face?: number; readonly ends?: number }

/** A group of the level's index (the full mesh's surfaces: the same material index). */
export type LevelGroup = { readonly start: number; readonly count: number; readonly materialIndex: number }

export type MannequinLevel = { readonly index: Uint32Array; readonly groups: readonly LevelGroup[]; readonly triangles: number; readonly spec: MannequinLevelSpec | null }

/**
 * The levels past the full mesh (level 0, about 54 to 62 thousand triangles): about 8 thousand with the face, the hands and the feet kept finer and the two sides of thin shells apart (the
 * middle distance), about 1.5 thousand (far) and about 500 with the feet merged into the shins (the farthest, a few pixels tall). Measured on the mannequins of the grid (`tests/mannequin-lod.test.ts`).
 */
export const MANNEQUIN_LEVELS: readonly MannequinLevelSpec[] = [
  { cell: 0.045, merge: 0.1, sides: true, face: 0.016, ends: 0.0135 },
  { cell: 0.06, merge: 0.1, ends: 0.034 },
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
  /** Per bone: 0, or how many cells of `ends` wide its clusters are (a hand 1; a foot and a forearm with its cuff, with nothing as thin as a finger, more). */
  readonly ends?: ArrayLike<number>
  /** Per bone of `ends`: the bone whose clusters it shares (a finger its own, to bend alone; the toes the foot's, welded to it). */
  readonly endOf?: ArrayLike<number>
  /** Where the face is at rest: a ball round its features. */
  readonly face?: { readonly center: readonly [number, number, number]; readonly radius: number; readonly eyes: readonly (readonly [number, number, number])[] }
}

/** An eye and its lids, metres: half the cell of the face. */
const EYE_RADIUS = 0.017
/** Cells per axis in a key (the body spans about 2 m: 256 cells of 2 cm or more). */
const AXIS = 256
/** Colours told apart in a key (beyond it the rest share the last), and the octants of a normal. */
const COLOURS = 64
const SIDES = 8
const HALF = AXIS / 2

/** Two vertices closer than this are one place of the surface, and an edge laid over another piece no further than `LAP` from it meets it there, metres. */
const SAME = 1e-4
/** Times the seams are gone over for clusters that meet more than one neighbour. */
const SEAM_PASSES = 4
const LAP = 0.02

/**
 * The place of each vertex on the surface: the copies of one point (a piece's edge on another's, a corner of two colours) share it, and so does an edge that laps over the piece it meets (the
 * sleeves over the joints; `mayLap` says which vertices may). Where the copies fall in different clusters the level has to keep them together, or the surface opens there.
 */
export const surfacePlaces = (source: Pick<LevelSource, 'position' | 'index'>, mayLap: (vertex: number) => boolean = () => true): Int32Array => {
  const { position, index } = source
  const vertices = Math.floor(position.length / 3)
  const place = new Int32Array(vertices)
  // by distance, not by a rounded key alone: two copies a hair apart may round to either side of a step
  const known = new Map<number, number>()
  const stepOf = (value: number): number => Math.floor(value / SAME) + 20000
  const keyOf = (x: number, y: number, z: number): number => (x * 65536 + y) * 65536 + z
  for (let v = 0; v < vertices; v++) {
    const x = position[v * 3]!, y = position[v * 3 + 1]!, z = position[v * 3 + 2]!
    const [sx, sy, sz] = [stepOf(x), stepOf(y), stepOf(z)]
    let first = -1
    for (let n = 0; n < 27 && first < 0; n++) {
      const other = known.get(keyOf(sx + (n % 3) - 1, sy + (Math.floor(n / 3) % 3) - 1, sz + Math.floor(n / 9) - 1))
      if (other !== undefined && Math.hypot(position[other * 3]! - x, position[other * 3 + 1]! - y, position[other * 3 + 2]! - z) <= SAME) first = other
    }
    if (first < 0) known.set(keyOf(sx, sy, sz), v)
    place[v] = first < 0 ? v : first
  }
  // the pieces: what the triangles join
  const piece = new Int32Array(vertices).map((_, v) => v)
  const find = (v: number): number => {
    while (piece[v] !== v) v = piece[v] = piece[piece[v]!]!
    return v
  }
  const uses = new Map<number, number>()
  for (let t = 0; t + 2 < index.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = place[index[t + k]!]!
      const b = place[index[t + ((k + 1) % 3)]!]!
      if (a === b) continue
      piece[find(a)] = find(b)
      const edge = Math.min(a, b) * vertices + Math.max(a, b)
      uses.set(edge, (uses.get(edge) ?? 0) + 1)
    }
  }
  const open = new Set<number>()
  for (const [edge, count] of uses) if (count === 1) open.add(Math.floor(edge / vertices)).add(edge % vertices)
  if (open.size === 0) return place
  const cellOf = (x: number, y: number, z: number): number => ((Math.floor(x / LAP) + 512) * 1024 + Math.floor(y / LAP) + 512) * 1024 + Math.floor(z / LAP) + 512
  const cells = new Map<number, number[]>()
  for (const v of known.values()) {
    const cell = cellOf(position[v * 3]!, position[v * 3 + 1]!, position[v * 3 + 2]!)
    const list = cells.get(cell)
    if (list) list.push(v)
    else cells.set(cell, [v])
  }
  const onto = new Map<number, number>()
  for (const v of open) {
    if (!mayLap(v)) continue
    const x = position[v * 3]!, y = position[v * 3 + 1]!, z = position[v * 3 + 2]!
    let nearest = -1
    let least = LAP * LAP
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const other of cells.get(cellOf(x + dx * LAP, y + dy * LAP, z + dz * LAP)) ?? []) {
        if (find(other) === find(v) || !mayLap(other)) continue
        const d = (position[other * 3]! - x) ** 2 + (position[other * 3 + 1]! - y) ** 2 + (position[other * 3 + 2]! - z) ** 2
        if (d < least) {
          least = d
          nearest = other
        }
      }
    }
    if (nearest >= 0 && onto.get(nearest) !== v) onto.set(v, nearest)
  }
  for (let v = 0; v < vertices; v++) place[v] = onto.get(place[v]!) ?? place[v]!
  return place
}

/**
 * Keeps the clusters that meet at a seam (the same place of the surface in two of them) drawn by vertices at one place, so the level is closed where the mesh is. A cluster whose seam's
 * neighbour is already held at another place is drawn by the neighbour's vertex.
 */
const holdSeams = (cluster: Int32Array, place: Int32Array, kept: Int32Array, position: ArrayLike<number>): void => {
  const at = new Map<number, Map<number, number>>()
  for (let v = 0; v < cluster.length; v++) {
    let copies = at.get(place[v]!)
    if (!copies) at.set(place[v]!, (copies = new Map()))
    if (!copies.has(cluster[v]!)) copies.set(cluster[v]!, v)
  }
  const seams = [...at].filter(([, copies]) => copies.size > 1).map(([at, copies]) => {
    let far = 0
    for (const c of copies.keys()) for (let k = 0; k < 3; k++) far += (position[at * 3 + k]! - position[kept[c]! * 3 + k]!) ** 2
    return { at, copies, far: far / copies.size }
  })
  seams.sort((a, b) => b.copies.size - a.copies.size || a.far - b.far || a.at - b.at)
  const held = new Map<number, number>()
  for (const { at, copies } of seams) {
    if ([...copies.keys()].some((c) => held.has(c))) continue
    for (const [c, v] of copies) {
      held.set(c, at)
      kept[c] = v
    }
  }
  for (const { copies } of seams) {
    const lead = [...copies.keys()].find((c) => held.has(c))
    if (lead === undefined) continue
    for (const c of copies.keys()) {
      if (held.has(c)) continue
      held.set(c, held.get(lead)!)
      kept[c] = at.get(held.get(lead)!)?.get(c) ?? kept[lead]!
    }
  }
  // two pairs held apart that meet at a third seam: the one goes over to the other's vertex
  for (let pass = 0; pass < SEAM_PASSES; pass++) {
    let isOpen = false
    for (const { copies } of seams) {
      const [lead, ...others] = copies.keys()
      for (const c of others) {
        if (place[kept[c]!] === place[kept[lead!]!]) continue
        isOpen = true
        kept[c] = kept[lead!]!
      }
    }
    if (!isOpen) return
  }
}

/** One level of the mesh by `spec` (see the file's note); `place`: `surfacePlaces` of the source, for whoever makes several levels of it. */
export const simplifyMannequin = (source: LevelSource, spec: MannequinLevelSpec, place: Int32Array = surfacePlaces(source)): MannequinLevel => {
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
  const { color, normal, face } = source
  const sum: number[] = []
  for (let v = 0; v < vertices; v++) {
    let heaviest = 0
    for (let k = 1; k < 4; k++) if (skinWeight[v * 4 + k]! > skinWeight[v * 4 + heaviest]!) heaviest = k
    const bone = skinIndex[v * 4 + heaviest]!
    const x = position[v * 3]!
    const y = position[v * 3 + 1]!
    const z = position[v * 3 + 2]!
    const isEnd = spec.ends !== undefined && (source.ends?.[bone] ?? 0) > 0
    const isFace = face !== undefined && spec.face !== undefined && Math.hypot(x - face.center[0], y - face.center[1], z - face.center[2]) < face.radius
    const isEye = isFace && face.eyes.some((eye) => Math.hypot(x - eye[0], y - eye[1], z - eye[2]) < EYE_RADIUS)
    const cell = isEye ? spec.face / 2 : isFace ? spec.face : isEnd ? spec.ends * source.ends![bone]! : spec.cell
    const cx = Math.min(AXIS - 1, Math.max(0, Math.floor((x - (isFace ? face.center[0] : 0)) / cell) + HALF))
    const cy = Math.min(AXIS - 1, Math.max(0, Math.floor((y - (isFace ? face.center[1] : 0)) / cell) + HALF))
    const cz = Math.min(AXIS - 1, Math.max(0, Math.floor((z - (isFace ? face.center[2] : 0)) / cell) + HALF))
    let tone = 0
    if (color) {
      const quantized = Math.round(color[v * 3]! * 63) * 4096 + Math.round(color[v * 3 + 1]! * 63) * 64 + Math.round(color[v * 3 + 2]! * 63)
      let id = colours.get(quantized)
      if (id === undefined) colours.set(quantized, (id = Math.min(COLOURS - 1, colours.size)))
      tone = id
    }
    const side = normal && spec.sides ? (normal[v * 3]! < 0 ? 1 : 0) + (normal[v * 3 + 1]! < 0 ? 2 : 0) + (normal[v * 3 + 2]! < 0 ? 4 : 0) : 0
    const key = (((((cx * AXIS + cy) * AXIS + cz) * bones + (isEnd ? (source.endOf?.[bone] ?? bone) : region[bone < bones ? bone : 0]!)) * COLOURS + tone) * SIDES + side) * 4 + (isEye ? 3 : isFace ? 2 : isEnd ? 1 : 0)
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
  holdSeams(cluster, place, kept, position)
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
      // the same three corners turned the same way are one triangle; the two faces of a part thinner than a cell are both kept where only the front of a face is drawn, or it is seen through
      const lo = Math.min(a, b, c)
      const hi = Math.max(a, b, c)
      const mid = a + b + c - lo - hi
      const isTurned = !source.doubleSided?.[group.materialIndex] && (a === lo ? b !== mid : b === lo ? c !== mid : a !== mid)
      const key = ((lo * vertices + mid) * vertices + hi) * (isTurned ? -1 : 1)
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
