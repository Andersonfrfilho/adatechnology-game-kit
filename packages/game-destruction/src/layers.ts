import { planeAxes } from './breach'
import type { MaterialDef, SurfaceLayer, Vec3 } from './types'

/** A surface layer with its material resolved; `energy` is what a bullet spends crossing one face's worth of it, in joules. */
export interface LayerRT {
  index: number
  def: SurfaceLayer
  mat: MaterialDef
  energy: number
}

/**
 * `[layer, face, x, y, z, radius]`: a patch of a layer that came off, in object-local space. Saved with the part. `face` is a face code (`faceCode`):
 * +/-1 across the thinnest axis, +/-2 and +/-3 across the other two.
 */
export type Spall = readonly [number, number, number, number, number, number]

export const MAX_SPALLS = 64

/** Index of the smallest dimension (the first one on a tie): the axis a wall is thin along. */
export const thinAxisOf = (dims: Vec3): number => (dims[0] <= dims[1] && dims[0] <= dims[2] ? 0 : dims[1] <= dims[2] ? 1 : 2)

export const resolveLayer = (def: SurfaceLayer, index: number, mat: MaterialDef): LayerRT => ({ index, def, mat, energy: mat.penetration * def.thickness * 1000 })

/**
 * The face code of the part-local axis `axis` on side `sign`: +/-1 for the thinnest axis (the faces `SurfaceLayer.faces` 'both', '+' and '-' name),
 * +/-2 and +/-3 for the first and second axis of the face plane (`planeAxes`).
 */
export const faceCode = (thin: number, axis: number, sign: number): number => {
  const [u] = planeAxes(thin)
  return (sign >= 0 ? 1 : -1) * (axis === thin ? 1 : axis === u ? 2 : 3)
}

/** The part-local axis a face code is across. */
export const faceAxis = (thin: number, face: number): number => {
  const k = Math.abs(face)
  return k === 1 ? thin : planeAxes(thin)[k - 2]!
}

/**
 * The face code of the face of a part a part-local outward normal points out of, among the faces its coats can be on: the axis the normal leans on most
 * (the thin axis on a tie) when a coat covers every face (`'all'`); else the side of the thin axis it points to, as coats across the thin axis are met
 * from there (a hit on the edge of a plastered wall meets the plaster of the face it leans to).
 */
export const faceOfNormal = (layers: readonly LayerRT[], thin: number, localNormal: Vec3): number => {
  if (!layers.some((l) => l.def.faces === 'all')) return localNormal[thin]! >= 0 ? 1 : -1
  let axis = thin
  for (let k = 0; k < 3; k++) if (Math.abs(localNormal[k]!) > Math.abs(localNormal[axis]!)) axis = k
  return faceCode(thin, axis, localNormal[axis]!)
}

const onFace = (layer: LayerRT, face: number): boolean => {
  const faces = layer.def.faces
  if (faces === 'all') return true
  if (Math.abs(face) !== 1) return false
  return faces === 'both' || faces === (face > 0 ? '+' : '-')
}

/** The thin-axis sides (+1, -1) a layer lies on. */
export const thinSidesOf = (def: SurfaceLayer): number[] => (def.faces === 'both' || def.faces === 'all' ? [1, -1] : [def.faces === '+' ? 1 : -1])

const isSpalled = (spalls: readonly Spall[] | undefined, layer: number, face: number, point: Vec3): boolean => {
  for (const s of spalls ?? []) {
    if (s[0] !== layer || s[1] !== face) continue
    const dx = s[2] - point[0], dy = s[3] - point[1], dz = s[4] - point[2]
    if (dx * dx + dy * dy + dz * dz <= s[5] * s[5]) return true
  }
  return false
}

/** The outermost layer still on `face` at `point` (layers are listed outermost first). */
export const outerLayer = (layers: readonly LayerRT[], spalls: readonly Spall[] | undefined, face: number, point: Vec3): LayerRT | undefined =>
  layers.find((l) => onFace(l, face) && !isSpalled(spalls, l.index, face, point))

/** Joules a bullet spends crossing every layer still on `face` at `point`. */
export const layersEnergy = (layers: readonly LayerRT[], spalls: readonly Spall[] | undefined, face: number, point: Vec3): number => {
  let sum = 0
  for (const l of layers) if (onFace(l, face) && !isSpalled(spalls, l.index, face, point)) sum += l.energy
  return sum
}

/** Metres of layer a ray crosses on one face (full thickness, before obliquity). */
export const layersThickness = (layers: readonly LayerRT[], face: number): number => {
  let sum = 0
  for (const l of layers) if (onFace(l, face)) sum += l.def.thickness
  return sum
}

/** A torn patch of a coat that a new hit widens (`tornPatchAt`): the layer and the index of the patch in the part's spalls. */
export interface TornPatch {
  layer: LayerRT
  spall: number
}

/**
 * The torn patch of a coat that tears (`fracture: 'tear'`: cloth, paper) a hit of `radius` at `point` lands on or at the edge of, on `face`: the widest
 * one of the outermost such coat. A coat that is whole at the point and has no patch there answers none (the hit spalls it), and so does a coat
 * that does not tear (plaster, tile): the hit goes on to the coat under its patch, as before.
 */
export const tornPatchAt = (layers: readonly LayerRT[], spalls: readonly Spall[] | undefined, face: number, point: Vec3, radius: number): TornPatch | undefined => {
  for (const l of layers) {
    if (!onFace(l, face)) continue
    if (l.mat.fracture === 'tear') {
      let best = -1
      ;(spalls ?? []).forEach((s, i) => {
        if (s[0] !== l.index || s[1] !== face) return
        const dx = s[2] - point[0], dy = s[3] - point[1], dz = s[4] - point[2]
        const reach = s[5] + radius
        if (dx * dx + dy * dy + dz * dz <= reach * reach && (best < 0 || s[5] > spalls![best]![5])) best = i
      })
      if (best >= 0) return { layer: l, spall: best }
    }
    if (!isSpalled(spalls, l.index, face, point)) return undefined
  }
  return undefined
}
