import type * as THREE_NS from 'three'

import type { ModelParts } from './types'

/** The part of the height of the grip the fingers go round: over it is the collar, under it the rounded foot. */
const FROM = 0.12
const TO = 0.65
const SLICES = 12

/** The lean of each grip drawn, by the geometries in it and where they stand: the same grip of the same gun is measured once. */
const rakes = new Map<string, number | null>()

/** The angle of the line through the middle of what `meshes` draw where the fingers go round it, seen from the side; null when there is no such line. */
const rakeOf = (THREE: typeof THREE_NS, meshes: readonly THREE_NS.Mesh[], toGrip: THREE_NS.Matrix4): number | null => {
  const point = new THREE.Vector3()
  /** The sides of the triangles, seen from the side of the gun: x and y of one end, x and y of the other. */
  const edges: (readonly [number, number, number, number])[] = []
  for (const mesh of meshes) {
    const drawn = mesh.geometry.getAttribute('position'), { index } = mesh.geometry
    const at = (i: number): readonly [number, number] => {
      point.fromBufferAttribute(drawn, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld).applyMatrix4(toGrip)
      return [point.x, point.y]
    }
    for (let i = 0; i + 2 < (index?.count ?? drawn.count); i += 3) {
      const [a, b, c] = [at(i), at(i + 1), at(i + 2)]
      edges.push([...a, ...b], [...b, ...c], [...c, ...a])
    }
  }
  let foot = Infinity, head = -Infinity
  for (const [, y0, , y1] of edges) { foot = Math.min(foot, y0, y1); head = Math.max(head, y0, y1) }
  const middles: (readonly [number, number])[] = []
  for (let i = 0; i <= SLICES; i++) {
    const height = foot + (head - foot) * (FROM + ((TO - FROM) * i) / SLICES)
    let rear = Infinity, front = -Infinity
    for (const [x0, y0, x1, y1] of edges) {
      if (y0 === y1 || height < Math.min(y0, y1) || height > Math.max(y0, y1)) continue
      const x = x0 + ((x1 - x0) * (height - y0)) / (y1 - y0)
      rear = Math.min(rear, x)
      front = Math.max(front, x)
    }
    if (front > rear) middles.push([height, (rear + front) / 2])
  }
  if (middles.length < 2) return null
  const y = middles.reduce((sum, [height]) => sum + height, 0) / middles.length
  const x = middles.reduce((sum, [, middle]) => sum + middle, 0) / middles.length
  return Math.atan2(middles.reduce((sum, [height, middle]) => sum + (height - y) * (middle - x), 0), middles.reduce((sum, [height]) => sum + (height - y) ** 2, 0))
}

/**
 * Leans the pivot of a pistol grip as the grip is drawn, what hangs from it staying where it is. The lean is the line through the middle of what is drawn, where the fingers go round it. The hand reads how it
 * lies on the grip from the turn of that pivot (`holdOfModel`): on one left upright it holds a raked grip as an upright one, and its wrist comes to its end before the gun is turned.
 */
export const rakeGrip = ({ THREE, parts }: { readonly THREE: typeof THREE_NS; readonly parts: ModelParts }): void => {
  const { grip } = parts
  if (!grip) return
  grip.updateMatrixWorld(true)
  const toGrip = grip.matrixWorld.clone().invert()
  const meshes: THREE_NS.Mesh[] = []
  grip.traverse((node) => void ((node as THREE_NS.Mesh).isMesh && meshes.push(node as THREE_NS.Mesh)))
  // a geometry's id is never given again, and the kit shares each one (`sharedGeometry`)
  const key = meshes.map((mesh) => `${mesh.geometry.id}:${toGrip.clone().multiply(mesh.matrixWorld).elements.join(',')}`).join(';')
  let rake = rakes.get(key)
  if (rake === undefined) rakes.set(key, (rake = rakeOf(THREE, meshes, toGrip)))
  if (rake === null) return
  const back = new THREE.Matrix4().makeRotationZ(rake)
  for (const child of grip.children) child.applyMatrix4(back)
  grip.rotation.z = -rake
}
