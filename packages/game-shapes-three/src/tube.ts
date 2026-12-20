import type * as THREE_NS from 'three'

import { tubeArrays } from '@adatechnology/game-shapes'
import type { TubeArrays, TubeData, TubeGaps, TubeShape } from '@adatechnology/game-shapes'

import type { Three } from './geometry'

export type { TubeArrays, TubeCrater, TubeData, TubeGaps, TubeHole, TubeShape } from '@adatechnology/game-shapes'

/** The tube a geometry was built from (`userData.tube`), or null when it was not built as a tube. */
export const tubeOf = (geometry: THREE_NS.BufferGeometry): TubeData | null => {
  const tube = geometry.userData.tube as Partial<TubeData> | undefined
  if (!tube || typeof tube !== 'object') return null
  const numbers = [tube.radiusTop, tube.radiusBottom, tube.height, tube.segments, tube.wall]
  return numbers.every((n) => typeof n === 'number' && Number.isFinite(n)) ? (tube as TubeData) : null
}

/**
 * The geometry of a tube: its outer face, the face of its bore, and its two ends rings of its wall with the bore open. Each face has its own normals, so the edges
 * stay sharp. With `gaps`, the stretch they reach is drawn in fine rows and columns: each face sinks where a crater or the broken edge of a hole takes it, and where
 * the two faces meet through the wall the wall is open, the bore showing; the faces meet on the edge, so the broken wall closes itself. `userData.tube` keeps what it
 * was built from. The arrays are game-shapes' `tubeArrays` (the kernel a worker runs as `shapes.tube`); `tubeGeometryOf` makes the same geometry of arrays made elsewhere.
 */
export function tubeGeometry(THREE: Three, tube: TubeShape, gaps?: TubeGaps): THREE_NS.BufferGeometry {
  return tubeGeometryOf(THREE, tubeArrays(tube, gaps), tube, gaps)
}

/** The geometry of a tube from its arrays (`tubeArrays` of `tube` and `gaps`, here or in a worker): the very bytes `tubeGeometry` gives. */
export function tubeGeometryOf(THREE: Three, arrays: TubeArrays, tube: TubeShape, gaps?: TubeGaps): THREE_NS.BufferGeometry {
  const { radiusTop: rt, radiusBottom: rb, height: h, wall } = tube
  const n = Math.max(3, Math.floor(tube.segments))
  const holes = gaps?.holes ?? []
  const craters = gaps?.craters ?? []
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(arrays.positions, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(arrays.normals, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(arrays.uvs, 2))
  geometry.setIndex(new THREE.BufferAttribute(arrays.index, 1))
  const offset = tube.offset ?? 0
  if (offset !== 0) geometry.translate(0, offset, 0)
  const data: TubeData = { radiusTop: rt, radiusBottom: rb, height: h, segments: n, wall, ...(offset !== 0 ? { offset } : {}), ...(holes.length > 0 || craters.length > 0 ? { gaps: { holes: [...holes], craters: [...craters] } } : {}) }
  geometry.userData.tube = data
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}
