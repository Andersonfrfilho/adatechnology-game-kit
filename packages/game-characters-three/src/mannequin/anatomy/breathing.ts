import type { THREE_NS } from '../../three'
import type { AnatomyBuilt, AnatomyMeshInfo } from './build'

type MovingMesh = {
  readonly geometry: THREE_NS.BufferGeometry
  readonly position: THREE_NS.BufferAttribute
  readonly indices: Uint32Array
  readonly rest: Float32Array
  readonly weights: Float32Array
}

/** A preview of quiet breathing. The dome descends inside its rim and the lung bases follow farther than their apices. */
export const organBreathing = (anatomy: AnatomyBuilt, chestDepth: number): ((inhale: number) => void) => {
  // Drawing amplitude as a share of chest depth, independent of the selected animation's motion.
  const travel = chestDepth * 0.035
  const moving: MovingMesh[] = []
  for (const mesh of anatomy.meshes) {
    const info = mesh.userData.anatomy as AnatomyMeshInfo
    const geometry = mesh.geometry
    const index = geometry.getIndex()!
    const position = geometry.getAttribute('position') as THREE_NS.BufferAttribute
    const weights = new Float32Array(position.count)
    const lungPieces = info.pieces.filter((piece) => piece.id.startsWith('lung:'))
    let lungBottom = Infinity
    let lungTop = -Infinity
    for (const piece of lungPieces) {
      for (let i = piece.start; i < piece.start + piece.count; i++) {
        const y = position.getY(index.getX(i))
        lungBottom = Math.min(lungBottom, y)
        lungTop = Math.max(lungTop, y)
      }
    }
    for (const piece of info.pieces) {
      if (piece.id.startsWith('lung:')) {
        const height = Math.max(1e-6, lungTop - lungBottom)
        for (let i = piece.start; i < piece.start + piece.count; i++) {
          const vertex = index.getX(i)
          weights[vertex] = 0.75 * (1 - (position.getY(vertex) - lungBottom) / height)
        }
      } else if (piece.id.startsWith('diaphragm:')) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity
        for (let i = piece.start; i < piece.start + piece.count; i++) {
          const vertex = index.getX(i)
          const x = position.getX(vertex), y = position.getY(vertex), z = position.getZ(vertex)
          minX = Math.min(minX, x)
          maxX = Math.max(maxX, x)
          minY = Math.min(minY, y)
          maxY = Math.max(maxY, y)
          minZ = Math.min(minZ, z)
          maxZ = Math.max(maxZ, z)
        }
        const xSpan = Math.max(1e-6, maxX - minX)
        const ySpan = Math.max(1e-6, maxY - minY)
        const zSpan = Math.max(1e-6, maxZ - minZ)
        for (let i = piece.start; i < piece.start + piece.count; i++) {
          const vertex = index.getX(i)
          const x = (2 * position.getX(vertex) - minX - maxX) / xSpan
          const z = (2 * position.getZ(vertex) - minZ - maxZ) / zSpan
          const dome = (position.getY(vertex) - minY) / ySpan
          weights[vertex] = Math.max(0, 1 - x * x - z * z) * dome
        }
      }
    }
    const indices: number[] = []
    const rest: number[] = []
    const activeWeights: number[] = []
    for (let vertex = 0; vertex < weights.length; vertex++) {
      if (weights[vertex]! <= 0) continue
      indices.push(vertex)
      rest.push(position.getY(vertex))
      activeWeights.push(weights[vertex]!)
    }
    if (indices.length === 0) continue
    geometry.boundingSphere!.radius += travel
    moving.push({ geometry, position, indices: Uint32Array.from(indices), rest: Float32Array.from(rest), weights: Float32Array.from(activeWeights) })
  }
  let last = 0
  return (inhale) => {
    if (inhale === last) return
    last = inhale
    for (let i = 0; i < moving.length; i++) {
      const { geometry, position, indices, rest, weights } = moving[i]!
      for (let v = 0; v < indices.length; v++) position.setY(indices[v]!, rest[v]! - travel * inhale * weights[v]!)
      position.needsUpdate = true
      geometry.computeVertexNormals()
    }
  }
}
