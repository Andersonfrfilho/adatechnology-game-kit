import { markKitOrigin } from '@adatechnology/game-contracts'
import type * as THREE_NS from 'three'

/**
 * A broken arrow as the pieces it went into (game-weapons `arrowImpact`, outcome `broken`): the front of the shaft (with its point unless the point came off), the back with the
 * fletching and the nock, and the point alone when it came off. Cut from the arrow the host flew (`projectileModel`, kind `arrow`: its point at the origin, the shaft behind it along
 * -x), each piece drawn by its own copy of the arrow's geometry (nothing shared with the arrow, which the host releases) and laid the same way: its front end at its origin, its
 * length along -x, so the host poses a piece as it poses an arrow.
 */
export interface ArrowPiece {
  readonly model: THREE_NS.Object3D
  /** Metres from its front end (the origin) to its back end. */
  readonly length: number
}

export interface ArrowPieces {
  readonly front: ArrowPiece
  readonly back: ArrowPiece
  /** The point alone, when it came off; null when it stays on the front. */
  readonly point: ArrowPiece | null
}

type Part = { readonly mesh: THREE_NS.Mesh; readonly geometry: THREE_NS.BufferGeometry; readonly min: number; readonly max: number }

/** Each mesh of the arrow with its geometry copied into the arrow's frame and its extent along x. */
const partsOf = (THREE: typeof THREE_NS, arrow: THREE_NS.Object3D): Part[] => {
  arrow.updateMatrixWorld(true)
  const toArrow = new THREE.Matrix4().copy(arrow.matrixWorld).invert()
  const box = new THREE.Box3()
  const parts: Part[] = []
  arrow.traverse((node) => {
    const mesh = node as THREE_NS.Mesh
    if (!mesh.isMesh) return
    const geometry = mesh.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(toArrow, mesh.matrixWorld))
    box.setFromBufferAttribute(geometry.getAttribute('position') as THREE_NS.BufferAttribute)
    parts.push({ mesh, geometry, min: box.min.x, max: box.max.x })
  })
  return parts
}

/** Lays the geometry of a shaft between `from` and `to` along x (it was between `min` and `max`). */
const stretch = (geometry: THREE_NS.BufferGeometry, part: Part, from: number, to: number): THREE_NS.BufferGeometry => {
  const position = geometry.getAttribute('position') as THREE_NS.BufferAttribute
  const span = Math.max(1e-9, part.max - part.min)
  for (let index = 0; index < position.count; index++) position.setX(index, from + ((position.getX(index) - part.min) / span) * (to - from))
  position.needsUpdate = true
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

const pieceOf = (THREE: typeof THREE_NS, name: string, meshes: readonly { geometry: THREE_NS.BufferGeometry; material: THREE_NS.Material | THREE_NS.Material[] }[]): ArrowPiece => {
  const group = markKitOrigin(new THREE.Group(), { owner: 'game-weapons-three', kind: 'arrow-piece', id: name })
  group.name = name
  let front = -Infinity
  let back = Infinity
  for (const { geometry } of meshes) {
    geometry.computeBoundingBox()
    front = Math.max(front, geometry.boundingBox!.max.x)
    back = Math.min(back, geometry.boundingBox!.min.x)
  }
  for (const { geometry, material } of meshes) {
    geometry.translate(-front, 0, 0)
    // its own material too: the arrow it was cut from is released with its own
    group.add(new THREE.Mesh(geometry, Array.isArray(material) ? material.map((one) => one.clone()) : material.clone()))
  }
  return { model: group, length: Math.max(0, front - back) }
}

/**
 * The pieces a broken arrow goes into: the shaft cut `breakAt` (share of its length, from the front) behind its front end, the point apart when `pointOff`. The shaft is the mesh that
 * runs most of the arrow's length, the point what lies ahead of it, the fletching and the nock what lies behind the cut. Null for a model with no shaft to cut.
 */
export function splitArrowModel(THREE: typeof THREE_NS, arrow: THREE_NS.Object3D, breakAt: number, pointOff: boolean): ArrowPieces | null {
  const parts = partsOf(THREE, arrow)
  const shaft = parts.reduce<Part | null>((longest, part) => (!longest || part.max - part.min > longest.max - longest.min ? part : longest), null)
  if (!shaft) return null
  const cut = shaft.max - Math.min(1, Math.max(0, breakAt)) * (shaft.max - shaft.min)
  const front: { geometry: THREE_NS.BufferGeometry; material: THREE_NS.Material | THREE_NS.Material[] }[] = [{ geometry: stretch(shaft.geometry.clone(), shaft, cut, shaft.max), material: shaft.mesh.material }]
  const back: typeof front = [{ geometry: stretch(shaft.geometry, shaft, shaft.min, cut), material: shaft.mesh.material }]
  const point: typeof front = []
  for (const part of parts) {
    if (part === shaft) continue
    const piece = { geometry: part.geometry, material: part.mesh.material }
    if (part.min >= shaft.max - 1e-4) (pointOff ? point : front).push(piece)
    else if ((part.min + part.max) / 2 < cut) back.push(piece)
    else front.push(piece)
  }
  return { front: pieceOf(THREE, 'arrow-front', front), back: pieceOf(THREE, 'arrow-back', back), point: point.length > 0 ? pieceOf(THREE, 'arrow-point', point) : null }
}
