import type * as THREE_NS from 'three'

type Triple = readonly [number, number, number]
/** A block of what a mesh draws, in the frame of the mesh: its middle, half sizes and turn (quaternion). */
export type DrawnSolid = { readonly center: Triple; readonly half: Triple; readonly rotation: readonly [number, number, number, number] }

/** The pieces a ring (a round trigger guard) is cut in: its own box would fill the hole the finger goes through. */
const RING_PIECES = 10
const STRAIGHT = [0, 0, 0, 1] as const

/** What a mesh draws as solid blocks: those its builder wrote down (`userData.solids`), a ring in pieces, or else its own box. */
export const drawnSolidsOf = (THREE: typeof THREE_NS, mesh: THREE_NS.Mesh): readonly DrawnSolid[] => {
  const written = mesh.userData.solids as readonly DrawnSolid[] | undefined
  if (written) return written
  if (mesh.geometry.type === 'TorusGeometry') {
    const { arc, radius, tube } = (mesh.geometry as THREE_NS.TorusGeometry).parameters
    const step = arc / RING_PIECES
    return Array.from({ length: RING_PIECES }, (_, i) => {
      const angle = (i + 0.5) * step
      return { center: [Math.cos(angle) * radius, Math.sin(angle) * radius, 0], half: [tube, (radius * step) / 2, tube], rotation: [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)] }
    })
  }
  mesh.geometry.computeBoundingBox()
  const box = mesh.geometry.boundingBox!
  return [{ center: box.getCenter(new THREE.Vector3()).toArray(), half: box.getSize(new THREE.Vector3()).multiplyScalar(0.5).toArray(), rotation: STRAIGHT }]
}

/** The same blocks in the frame `matrix` takes the mesh's own to. */
export const movedSolids = (THREE: typeof THREE_NS, solids: readonly DrawnSolid[], matrix: THREE_NS.Matrix4): DrawnSolid[] => solids.map(({ center, half, rotation }) => {
  const position = new THREE.Vector3(), turn = new THREE.Quaternion(), scale = new THREE.Vector3()
  new THREE.Matrix4().compose(new THREE.Vector3(...center), new THREE.Quaternion(...rotation), new THREE.Vector3(1, 1, 1)).premultiply(matrix).decompose(position, turn, scale)
  return { center: position.toArray(), half: [half[0] * Math.abs(scale.x), half[1] * Math.abs(scale.y), half[2] * Math.abs(scale.z)], rotation: turn.toArray() as unknown as DrawnSolid['rotation'] }
})
