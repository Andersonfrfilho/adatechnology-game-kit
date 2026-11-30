import type * as THREE_NS from 'three'

import type { MeshVis } from './internal'

/** A rectangle on the face of a plate, in the mesh's space along the face's two axes (`u`, `v` of `PlateFrame`). */
export interface PlateRect {
  readonly u0: number
  readonly u1: number
  readonly v0: number
  readonly v1: number
}

/** The axes of a plate in its mesh's space: `thin` across it, `u` and `v` along its face. */
export interface PlateFrame {
  readonly thin: 0 | 1 | 2
  readonly u: 0 | 1 | 2
  readonly v: 0 | 1 | 2
}

/** One box of what is left of a plate, in its mesh's space: what is drawn of it and what collides. */
export interface PlateBox {
  readonly min: readonly [number, number, number]
  readonly max: readonly [number, number, number]
}

/** The colours of a plate's faces: its outer faces as drawn (by the face's outward axis and side), and the broken inside of its material on the sides of a hole. */
export interface PlateColors {
  readonly face: (axis: number, side: 1 | -1) => readonly [number, number, number]
  readonly inside: readonly [number, number, number]
}

/** A chip that came out of a plate: its middle (world), its size along the axes of the world `rotation`. */
export interface PlateChip {
  readonly center: THREE_NS.Vector3
  readonly size: readonly number[]
  readonly rotation: THREE_NS.Quaternion
}

/** The most vertices of a mesh `cutPlateMesh` takes for a plate: a box drawn as its six faces (with their own normals and colours) is 24. */
const PLATE_VERTICES = 24
/** Share of a plate's thickness a chip must reach across to go through it. */
const PLATE_THROUGH = 0.8

/** Metres under which a piece of a plate left between two cuts is not drawn (a sliver of glaze one texel wide). */
const SLIVER = 1e-4

/** The plate's frame: across its smallest side, along the other two. */
export const plateFrame = (size: readonly number[]): PlateFrame => {
  const thin = ([0, 1, 2] as const).reduce((a, b) => (size[b]! < size[a]! ? b : a))
  const [u, v] = ([0, 1, 2] as const).filter((k) => k !== thin) as [0 | 1 | 2, 0 | 1 | 2]
  return { thin, u, v }
}

/** The rectangle of the face with the `cuts` taken out, as rectangles: each cut leaves up to four (below, above, and the two sides of its height). */
export const rectsLeft = (whole: PlateRect, cuts: readonly PlateRect[]): PlateRect[] => {
  let out: PlateRect[] = [whole]
  for (const k of cuts) {
    const next: PlateRect[] = []
    for (const r of out) {
      if (k.u0 >= r.u1 - SLIVER || k.u1 <= r.u0 + SLIVER || k.v0 >= r.v1 - SLIVER || k.v1 <= r.v0 + SLIVER) {
        next.push(r)
        continue
      }
      const v0 = Math.max(r.v0, k.v0), v1 = Math.min(r.v1, k.v1)
      if (v0 - r.v0 > SLIVER) next.push({ u0: r.u0, u1: r.u1, v0: r.v0, v1: v0 })
      if (r.v1 - v1 > SLIVER) next.push({ u0: r.u0, u1: r.u1, v0: v1, v1: r.v1 })
      if (k.u0 - r.u0 > SLIVER) next.push({ u0: r.u0, u1: k.u0, v0, v1 })
      if (r.u1 - k.u1 > SLIVER) next.push({ u0: k.u1, u1: r.u1, v0, v1 })
    }
    out = next
  }
  return out
}

/** The boxes left of a plate (`box`, its mesh-space bounds) once the `cuts` went through it. */
export const plateBoxes = (box: PlateBox, frame: PlateFrame, cuts: readonly PlateRect[]): PlateBox[] => {
  const { thin, u, v } = frame
  const whole = { u0: box.min[u], u1: box.max[u], v0: box.min[v], v1: box.max[v] }
  return rectsLeft(whole, cuts).map((r) => {
    const min: [number, number, number] = [0, 0, 0], max: [number, number, number] = [0, 0, 0]
    min[thin] = box.min[thin]
    max[thin] = box.max[thin]
    min[u] = r.u0
    max[u] = r.u1
    min[v] = r.v0
    max[v] = r.v1
    return { min, max }
  })
}

/**
 * The geometry of a plate with holes through it: the boxes left (`plateBoxes`), each drawn with its six faces. A face on the plate's own outside keeps the colour drawn there;
 * a face inside the plate (the side of a hole) shows the broken material. The texture coordinates run over the whole plate, so a pattern on it does not move.
 */
export const plateGeometry = (THREE: typeof THREE_NS, box: PlateBox, boxes: readonly PlateBox[], colors: PlateColors): THREE_NS.BufferGeometry => {
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], tints: number[] = [], index: number[] = []
  const span = [0, 1, 2].map((k) => Math.max(1e-9, box.max[k]! - box.min[k]!))
  for (const b of boxes) {
    for (let axis = 0; axis < 3; axis++) {
      for (const side of [-1, 1] as const) {
        const at = side > 0 ? b.max[axis]! : b.min[axis]!
        const outer = Math.abs(at - (side > 0 ? box.max[axis]! : box.min[axis]!)) < SLIVER
        const color = outer ? colors.face(axis, side) : colors.inside
        const a = (axis + 1) % 3, c = (axis + 2) % 3
        const base = positions.length / 3
        for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
          const p = [0, 0, 0]
          p[axis] = at
          p[a] = i ? b.max[a]! : b.min[a]!
          p[c] = j ? b.max[c]! : b.min[c]!
          positions.push(p[0]!, p[1]!, p[2]!)
          normals.push(axis === 0 ? side : 0, axis === 1 ? side : 0, axis === 2 ? side : 0)
          uvs.push((p[a]! - box.min[a]!) / span[a]!, (p[c]! - box.min[c]!) / span[c]!)
          tints.push(color[0], color[1], color[2])
        }
        // wound counter-clockwise seen from outside the face: (a, c) is a right-handed pair with the axis, so +axis goes 0 1 2 and -axis the other way
        if (side > 0) index.push(base, base + 1, base + 2, base, base + 2, base + 3)
        else index.push(base, base + 2, base + 1, base, base + 3, base + 2)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3))
  g.setIndex(index)
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}

/** One piece of a plate broken by fracture (`fracturePieces`): its outline on the face (a convex polygon, `u`, `v` pairs, anticlockwise) and, per edge, the piece across it (-1: the plate's own edge). */
export interface PlatePiece {
  readonly seed: readonly [number, number]
  readonly outline: readonly (readonly [number, number])[]
  readonly across: readonly number[]
}

/** A small deterministic random stream (mulberry32): the same plate breaks into the same pieces every time. */
const stream = (seed: number): (() => number) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The part of a convex polygon on the near side of the bisector between `a` and `b` (the side of `a`); the edge the cut makes is tagged `tag`. */
const clipToward = (poly: { p: [number, number][]; t: number[] }, a: readonly number[], b: readonly number[], tag: number): { p: [number, number][]; t: number[] } => {
  const nx = b[0]! - a[0]!, ny = b[1]! - a[1]!
  const c = (nx * (a[0]! + b[0]!) + ny * (a[1]! + b[1]!)) / 2
  const side = (q: readonly number[]): number => nx * q[0]! + ny * q[1]! - c
  const p: [number, number][] = [], t: number[] = []
  const n = poly.p.length
  for (let i = 0; i < n; i++) {
    const q = poly.p[i]!, r = poly.p[(i + 1) % n]!
    const sq = side(q), sr = side(r)
    if (sq <= 0) {
      p.push(q)
      t.push(poly.t[i]!)
    }
    if ((sq <= 0) !== (sr <= 0)) {
      const k = sq / (sq - sr)
      p.push([q[0] + (r[0] - q[0]) * k, q[1] + (r[1] - q[1]) * k])
      // the edge from the crossing on: the cut when leaving the kept side, the old edge when coming back into it
      t.push(sq <= 0 ? tag : poly.t[i]!)
    }
  }
  return { p, t }
}

/**
 * The pieces a brittle plate (a ceramic tile, a paving slab) breaks into: the face (`u0`..`u1`, `v0`..`v1`) split around seeds a jittered `spacing` apart (Voronoi cells),
 * so its broken edges run every way, as the cracks of a tile do, not along a grid. The same `seed` gives the same pieces.
 */
export const fracturePieces = (face: PlateRect, spacing: number, seed: number): PlatePiece[] => {
  const random = stream(seed)
  const cols = Math.max(1, Math.round((face.u1 - face.u0) / spacing)), rows = Math.max(1, Math.round((face.v1 - face.v0) / spacing))
  const du = (face.u1 - face.u0) / cols, dv = (face.v1 - face.v0) / rows
  const seeds: [number, number][] = []
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) seeds.push([face.u0 + (i + 0.15 + 0.7 * random()) * du, face.v0 + (j + 0.15 + 0.7 * random()) * dv])
  const reach = 3 * Math.max(du, dv)
  return seeds.map((a, i) => {
    let poly = { p: [[face.u0, face.v0], [face.u1, face.v0], [face.u1, face.v1], [face.u0, face.v1]] as [number, number][], t: [-1, -1, -1, -1] }
    seeds.forEach((b, k) => {
      if (k !== i && Math.abs(b[0] - a[0]) < reach && Math.abs(b[1] - a[1]) < reach) poly = clipToward(poly, a, b, k)
    })
    return { seed: a, outline: poly.p, across: poly.t }
  })
}

/** The pieces a chip took (`rect` on the face): those whose seed lies in it, or the one nearest its middle when none does. */
export const piecesIn = (pieces: readonly PlatePiece[], rect: PlateRect): number[] => {
  const inside = pieces.flatMap((piece, i) => (piece.seed[0] >= rect.u0 && piece.seed[0] <= rect.u1 && piece.seed[1] >= rect.v0 && piece.seed[1] <= rect.v1 ? [i] : []))
  if (inside.length > 0) return inside
  const mu = (rect.u0 + rect.u1) / 2, mv = (rect.v0 + rect.v1) / 2
  let best = 0
  pieces.forEach((piece, i) => {
    if (Math.hypot(piece.seed[0] - mu, piece.seed[1] - mv) < Math.hypot(pieces[best]!.seed[0] - mu, pieces[best]!.seed[1] - mv)) best = i
  })
  return [best]
}

/**
 * The geometry of a plate broken into `pieces`, the `gone` ones out: each piece left is a prism of its outline through the plate's thickness. Its faces on the plate's own
 * faces and edges keep the colours drawn there; its sides along a piece that came out show the broken material (`colors.inside`); the sides two pieces share are not drawn.
 */
export const fracturedGeometry = (THREE: typeof THREE_NS, box: PlateBox, layout: { readonly frame: PlateFrame; readonly pieces: readonly PlatePiece[]; readonly gone: ReadonlySet<number> }, colors: PlateColors): THREE_NS.BufferGeometry => {
  const { frame, pieces, gone } = layout
  const { thin, u, v } = frame
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], tints: number[] = [], index: number[] = []
  const span = [0, 1, 2].map((k) => Math.max(1e-9, box.max[k]! - box.min[k]!))
  const at = (pu: number, pv: number, t: number): number[] => {
    const p = [0, 0, 0]
    p[u] = pu
    p[v] = pv
    p[thin] = t
    return p
  }
  const vertex = (p: readonly number[], n: readonly number[], color: readonly number[]): void => {
    positions.push(p[0]!, p[1]!, p[2]!)
    normals.push(n[0]!, n[1]!, n[2]!)
    uvs.push((p[(thin + 1) % 3]! - box.min[(thin + 1) % 3]!) / span[(thin + 1) % 3]!, (p[(thin + 2) % 3]! - box.min[(thin + 2) % 3]!) / span[(thin + 2) % 3]!)
    tints.push(color[0]!, color[1]!, color[2]!)
  }
  /** A flat polygon facing `n`: a fan, wound so that its triangles face `n`. */
  const polygon = (points: readonly (readonly number[])[], n: readonly number[], color: readonly number[]): void => {
    const base = positions.length / 3
    for (const p of points) vertex(p, n, color)
    for (let i = 1; i + 1 < points.length; i++) {
      const a = points[0]!, b = points[i]!, c = points[i + 1]!
      const e1 = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!], e2 = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!]
      const facing = (e1[1]! * e2[2]! - e1[2]! * e2[1]!) * n[0]! + (e1[2]! * e2[0]! - e1[0]! * e2[2]!) * n[1]! + (e1[0]! * e2[1]! - e1[1]! * e2[0]!) * n[2]!
      if (facing >= 0) index.push(base, base + i, base + i + 1)
      else index.push(base, base + i + 1, base + i)
    }
  }
  const unit = (axis: number, sign: number): number[] => [axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0]
  pieces.forEach((piece, i) => {
    if (gone.has(i)) return
    const o = piece.outline
    if (o.length < 3) return
    polygon(o.map(([pu, pv]) => at(pu, pv, box.max[thin])), unit(thin, 1), colors.face(thin, 1))
    polygon(o.map(([pu, pv]) => at(pu, pv, box.min[thin])), unit(thin, -1), colors.face(thin, -1))
    const cu = o.reduce((sum, q) => sum + q[0], 0) / o.length, cv = o.reduce((sum, q) => sum + q[1], 0) / o.length
    o.forEach((q, k) => {
      const across = piece.across[k]!
      // the side two pieces still share is inside the plate: not drawn
      if (across >= 0 && !gone.has(across)) return
      const r = o[(k + 1) % o.length]!
      let nu = r[1] - q[1], nv = -(r[0] - q[0])
      if (nu * ((q[0] + r[0]) / 2 - cu) + nv * ((q[1] + r[1]) / 2 - cv) < 0) [nu, nv] = [-nu, -nv]
      const len = Math.hypot(nu, nv) || 1
      const n = at(nu / len, nv / len, 0)
      // on the plate's own edge the colour drawn there (its edge faces lie along u or v); along a piece that came out, the broken material
      const color = across < 0 ? colors.face(Math.abs(nu) > Math.abs(nv) ? u : v, (Math.abs(nu) > Math.abs(nv) ? nu : nv) > 0 ? 1 : -1) : colors.inside
      polygon([at(q[0], q[1], box.min[thin]), at(r[0], r[1], box.min[thin]), at(r[0], r[1], box.max[thin]), at(q[0], q[1], box.max[thin])], n, color)
    })
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3))
  g.setIndex(index)
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}

/** The colour drawn on each outer face of a box (by the axis of its normal and its side), from the vertex colours of its geometry; white (the material's own) without them. */
const faceColors = (geometry: THREE_NS.BufferGeometry): ((axis: number, side: 1 | -1) => readonly [number, number, number]) => {
  const color = geometry.getAttribute('color')
  const normal = geometry.getAttribute('normal')
  return (axis, side) => {
    if (!color || !normal) return [1, 1, 1]
    const along = (i: number): number => (axis === 0 ? normal.getX(i) : axis === 1 ? normal.getY(i) : normal.getZ(i))
    for (let i = 0; i < normal.count; i++) if (along(i) * side > 0.9) return [color.getX(i), color.getY(i), color.getZ(i)]
    return [color.getX(0), color.getY(0), color.getZ(0)]
  }
}

/** The chip's box in the mesh's space: its middle, and half its span along each of the mesh's axes (each axis of the chip turned and brought into the mesh's scale). */
const chipInMesh = (THREE: typeof THREE_NS, mesh: THREE_NS.Mesh, chip: PlateChip): { centre: number[]; half: number[] } => {
  mesh.updateWorldMatrix(true, false)
  const toLocal = new THREE.Matrix4().copy(mesh.matrixWorld).invert()
  const origin = chip.center.clone().applyMatrix4(toLocal)
  const half = [0, 0, 0]
  for (let j = 0; j < 3; j++) {
    const axis = new THREE.Vector3(j === 0 ? 1 : 0, j === 1 ? 1 : 0, j === 2 ? 1 : 0).applyQuaternion(chip.rotation).add(chip.center).applyMatrix4(toLocal).sub(origin)
    for (let k = 0; k < 3; k++) half[k]! += (Math.abs(axis.getComponent(k)) * chip.size[j]!) / 2
  }
  return { centre: origin.toArray(), half }
}

/**
 * A chip broke through the plate the mesh draws (a tile, a board: one box): the hole is cut out of the mesh, its sides in the broken material (`inside`, hex), and what is
 * left is listed as the mesh's solids (`userData.solids`), so it collides as it is drawn. False when the mesh is no plate this cuts (a range of a merged mesh, several
 * materials, not a box) or the chip does not go through it: its gap is drawn on its face then.
 */
/** How a plate shows what a chip took (`cutPlateMesh`): the broken material inside it, and for a brittle one the pieces it breaks into (`fracturePieces`). */
export interface PlateLook {
  readonly inside: number
  readonly fracture?: { readonly spacing: number; readonly seed: number }
}

export const cutPlateMesh = (THREE: typeof THREE_NS, mv: MeshVis, chip: PlateChip, look: PlateLook): boolean => {
  const mesh = mv.mesh, original = mv.origGeometry
  if (mv.host || mv.range || Array.isArray(mesh.material) || original.groups.length > 1 || (original.getAttribute('position')?.count ?? Infinity) > PLATE_VERTICES) return false
  if (!original.boundingBox) original.computeBoundingBox()
  const bounds = original.boundingBox!
  const box: PlateBox = { min: [bounds.min.x, bounds.min.y, bounds.min.z], max: [bounds.max.x, bounds.max.y, bounds.max.z] }
  const frame = plateFrame([0, 1, 2].map((k) => box.max[k]! - box.min[k]!))
  const { centre, half } = chipInMesh(THREE, mesh, chip)
  const { thin, u, v } = frame
  if (2 * half[thin]! < (box.max[thin] - box.min[thin]) * PLATE_THROUGH) return false
  const face: PlateRect = { u0: box.min[u], u1: box.max[u], v0: box.min[v], v1: box.max[v] }
  const prior: NonNullable<MeshVis['plateCuts']> = mv.plateCuts ?? { cuts: [], solids: mesh.userData.solids, ...(look.fracture ? { pieces: fracturePieces(face, look.fracture.spacing, look.fracture.seed), gone: new Set<number>() } : {}) }
  const rect = { u0: centre[u]! - half[u]!, u1: centre[u]! + half[u]!, v0: centre[v]! - half[v]!, v1: centre[v]! + half[v]! }
  mv.plateCuts = prior
  const tint = new THREE.Color().setHex(look.inside)
  const colors = { face: faceColors(original), inside: [tint.r, tint.g, tint.b] as const }
  let geometry: THREE_NS.BufferGeometry
  if (prior.pieces && prior.gone) {
    // a brittle plate loses the pieces the chip took, along its cracks; what collides is cut by the boxes round those pieces, so nothing unseen holds anything up
    for (const i of piecesIn(prior.pieces, rect)) {
      prior.gone.add(i)
      const o = prior.pieces[i]!.outline
      prior.cuts.push({ u0: Math.min(...o.map((q) => q[0])), u1: Math.max(...o.map((q) => q[0])), v0: Math.min(...o.map((q) => q[1])), v1: Math.max(...o.map((q) => q[1])) })
    }
    geometry = fracturedGeometry(THREE, box, { frame, pieces: prior.pieces, gone: prior.gone }, colors)
  } else {
    prior.cuts.push(rect)
    geometry = plateGeometry(THREE, box, plateBoxes(box, frame, prior.cuts), colors)
  }
  const boxes = plateBoxes(box, frame, prior.cuts)
  if (mv.ownGeo) mesh.geometry.dispose()
  mesh.geometry = geometry
  mv.ownGeo = true
  mv.work = new Float32Array(geometry.getAttribute('position').array as ArrayLike<number>)
  mv.shapeVersion++
  mesh.userData.solids = boxes.map((b) => ({ center: [0, 1, 2].map((k) => (b.min[k]! + b.max[k]!) / 2), half: [0, 1, 2].map((k) => (b.max[k]! - b.min[k]!) / 2), rotation: [0, 0, 0, 1], kind: 'box' }))
  return true
}

/** The plate drawn whole again (the world was reset): the solids its builder listed come back; the geometry goes back with the mesh's own (`Visuals.restoreMesh`). */
export const uncutPlate = (mv: MeshVis): void => {
  if (!mv.plateCuts) return
  if (mv.plateCuts.solids === undefined) delete mv.mesh.userData.solids
  else mv.mesh.userData.solids = mv.plateCuts.solids
  delete mv.plateCuts
}
