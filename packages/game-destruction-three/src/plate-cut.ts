import type * as THREE_NS from 'three'

import type { MeshVis } from './internal'
import { crackAround, fracturePieces, fracturedGeometry, piecesIn } from './plate-fracture'
import type { PlateBox, PlateColors, PlateFrame, PlateRect } from './plate-types'

export type { PlateBox, PlateColors, PlateFrame, PlateRect } from './plate-types'

/** A chip that came out of a plate: its middle (world), its size along the axes of the world `rotation`. */
export interface PlateChip {
  readonly center: THREE_NS.Vector3
  readonly size: readonly number[]
  readonly rotation: THREE_NS.Quaternion
}

/** The most vertices of a mesh `cutPlateMesh` takes for a plate: a box drawn as its six faces (with their own normals and colours) is 24. */
const PLATE_VERTICES = 24
/** Thickest wall (m) and lowest width-to-thickness ratio treated as a brittle plate (tile, pane); blocks and bricks chip as solid masonry. */
const PLATE_MAX_THICKNESS = 0.045
const PLATE_MIN_ASPECT = 3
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

export const cutPlateMesh = (THREE: typeof THREE_NS, mv: MeshVis, chip: PlateChip, look: PlateLook): PlateCut | null => {
  const mesh = mv.mesh, original = mv.origGeometry
  if (mv.host || mv.range || Array.isArray(mesh.material) || original.groups.length > 1 || (original.getAttribute('position')?.count ?? Infinity) > PLATE_VERTICES) return null
  if (!original.boundingBox) original.computeBoundingBox()
  const bounds = original.boundingBox!
  const box: PlateBox = { min: [bounds.min.x, bounds.min.y, bounds.min.z], max: [bounds.max.x, bounds.max.y, bounds.max.z] }
  const [t, mid] = [box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]].sort((a, b) => a - b)
  if (t! > PLATE_MAX_THICKNESS || mid! < PLATE_MIN_ASPECT * t!) return null
  const frame = plateFrame([0, 1, 2].map((k) => box.max[k]! - box.min[k]!))
  const { centre, half } = chipInMesh(THREE, mesh, chip)
  const { thin, u, v } = frame
  if (2 * half[thin]! < (box.max[thin] - box.min[thin]) * PLATE_THROUGH) return null
  const face: PlateRect = { u0: box.min[u], u1: box.max[u], v0: box.min[v], v1: box.max[v] }
  const prior: NonNullable<MeshVis['plateCuts']> = mv.plateCuts ?? { cuts: [], solids: mesh.userData.solids, ...(look.fracture ? { pieces: fracturePieces(face, look.fracture.spacing, look.fracture.seed), gone: new Set<number>(), cracked: new Set<string>() } : {}) }
  const rect = { u0: centre[u]! - half[u]!, u1: centre[u]! + half[u]!, v0: centre[v]! - half[v]!, v1: centre[v]! + half[v]! }
  mv.plateCuts = prior
  const tint = new THREE.Color().setHex(look.inside)
  const colors = { face: faceColors(original), inside: [tint.r, tint.g, tint.b] as const }
  let geometry: THREE_NS.BufferGeometry
  const taken: TakenPiece[] = []
  if (prior.pieces && prior.gone && prior.cracked && look.fracture) {
    // a brittle plate loses the pieces the chip took, along its cracks, and they fall as those pieces; the cracks run on out of the hole between pieces that stay
    for (const i of piecesIn(prior.pieces, rect).filter((k) => !prior.gone!.has(k))) {
      prior.gone.add(i)
      const o = prior.pieces[i]!.outline
      const bounds2 = { u0: Math.min(...o.map((q) => q[0])), u1: Math.max(...o.map((q) => q[0])), v0: Math.min(...o.map((q) => q[1])), v1: Math.max(...o.map((q) => q[1])) }
      prior.cuts.push(bounds2)
      taken.push(takenPiece(THREE, mesh, { frame, box, outline: o, bounds: bounds2 }))
    }
    for (const key of crackAround(prior.pieces, prior.gone, { u: centre[u]!, v: centre[v]!, spacing: look.fracture.spacing })) prior.cracked.add(key)
    geometry = fracturedGeometry(THREE, box, { frame, pieces: prior.pieces, gone: prior.gone, cracked: prior.cracked }, colors)
    // the boxes round the pieces gone take slivers of the pieces that stay: what collides is the triangles drawn, the pieces exactly
    mesh.userData.collidesAsDrawn = true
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
  return { taken }
}

/** What a chip cut out of a plate (`cutPlateMesh`): the pieces of a brittle one it took along its cracks, to fall as they were (none for a plate cut by rectangles). */
export interface PlateCut {
  readonly taken: readonly TakenPiece[]
}

/** A piece a chip took out of a plate, in the world: its middle and turn, its size (across its outline's two axes, then its thickness) and its outline in shares of that size. */
export interface TakenPiece {
  readonly center: [number, number, number]
  readonly rotation: [number, number, number, number]
  readonly size: [number, number, number]
  readonly outline: readonly (readonly [number, number])[]
}

/** A piece of the plate's face (`outline`, `bounds`: its box on the face) as it stands in the world: the outline's x along the face's u, y along v, z through the plate. */
const takenPiece = (THREE: typeof THREE_NS, mesh: THREE_NS.Mesh, piece: { frame: PlateFrame; box: PlateBox; outline: readonly (readonly [number, number])[]; bounds: PlateRect }): TakenPiece => {
  const { frame, box, outline, bounds } = piece
  const { thin, u, v } = frame
  const cu = (bounds.u0 + bounds.u1) / 2, cv = (bounds.v0 + bounds.v1) / 2
  const su = Math.max(1e-6, bounds.u1 - bounds.u0), sv = Math.max(1e-6, bounds.v1 - bounds.v0)
  const local = new THREE.Vector3()
  local.setComponent(u, cu)
  local.setComponent(v, cv)
  local.setComponent(thin, (box.min[thin] + box.max[thin]) / 2)
  mesh.updateWorldMatrix(true, false)
  const center = local.clone().applyMatrix4(mesh.matrixWorld)
  const axis = (k: number): THREE_NS.Vector3 => new THREE.Vector3(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0)
  const eu = axis(u), ev = axis(v)
  const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(eu, ev, eu.clone().cross(ev)))
  const world = mesh.getWorldQuaternion(new THREE.Quaternion()).multiply(turn)
  const scale = mesh.getWorldScale(new THREE.Vector3())
  return {
    center: [center.x, center.y, center.z],
    rotation: [world.x, world.y, world.z, world.w],
    size: [su * scale.getComponent(u), sv * scale.getComponent(v), (box.max[thin] - box.min[thin]) * scale.getComponent(thin)],
    outline: outline.map(([pu, pv]) => [(pu - cu) / su, (pv - cv) / sv] as const),
  }
}

/** The plate drawn whole again (the world was reset): the solids its builder listed come back; the geometry goes back with the mesh's own (`Visuals.restoreMesh`). */
export const uncutPlate = (mv: MeshVis): void => {
  if (!mv.plateCuts) return
  delete mv.mesh.userData.collidesAsDrawn
  if (mv.plateCuts.solids === undefined) delete mv.mesh.userData.solids
  else mv.mesh.userData.solids = mv.plateCuts.solids
  delete mv.plateCuts
}
