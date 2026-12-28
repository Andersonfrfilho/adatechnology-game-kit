import type * as THREE_NS from 'three'

type Three = typeof THREE_NS

/** A point held to a drawn surface: a triangle of a mesh, the weights of its corners and where the point stands from there (the mesh's frame). A surface whose corners move (a skin) takes the point along. */
export interface SurfaceHold {
  readonly mesh: THREE_NS.Mesh
  readonly corners: readonly [number, number, number]
  readonly weights: readonly [number, number, number]
  readonly over: THREE_NS.Vector3
}

export interface HoldsOnOptions {
  readonly meshes: readonly THREE_NS.Mesh[]
  /** World points to hold, and the way out of the surface at each (unit). */
  readonly points: readonly THREE_NS.Vector3[]
  readonly ways: readonly THREE_NS.Vector3[]
  /** How far out of each point the surface is looked for from, and how far under it, metres. */
  readonly reach?: number
  readonly depth?: number
  /** Only triangles that face the way out: from inside another limb the first surface met is that one's. */
  readonly isFacing?: boolean
}

/** The first surface met against each point's way out, from `reach` over it; null where there is none. */
export const holdsOn = (THREE: Three, { meshes, points, ways, reach = 0.04, depth = 0.1, isFacing = false }: HoldsOnOptions): (SurfaceHold | null)[] => {
  const room = new THREE.Box3().setFromPoints([...points]).expandByScalar(Math.max(reach, depth))
  const triangle = new THREE.Triangle(), normal = new THREE.Vector3(), met = new THREE.Vector3()
  const box = new THREE.Box3()
  // the few triangles about the points: a skin has thousands
  const near = meshes.flatMap((mesh) => {
    mesh.updateWorldMatrix(true, false)
    const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index
    const at = Array.from({ length: position.count }, (_, i) => mesh.localToWorld(new THREE.Vector3().fromBufferAttribute(position, i)))
    const count = index ? index.count : position.count
    return Array.from({ length: count / 3 }, (_, t) => [0, 1, 2].map((k) => (index ? index.getX(t * 3 + k) : t * 3 + k)) as [number, number, number])
      .filter((corners) => box.setFromPoints(corners.map((corner) => at[corner]!)).intersectsBox(room))
      .map((corners) => ({ mesh, corners, at: corners.map((corner) => at[corner]!) as [THREE_NS.Vector3, THREE_NS.Vector3, THREE_NS.Vector3] }))
  })
  const ray = new THREE.Ray()
  return points.map((point, i) => {
    const way = ways[i]!
    ray.origin.copy(point).addScaledVector(way, reach)
    ray.direction.copy(way).negate()
    let least = reach + depth, hold: SurfaceHold | null = null
    for (const { mesh, corners, at } of near) {
      if (!ray.intersectTriangle(at[0], at[1], at[2], false, met)) continue
      const far = met.distanceTo(ray.origin)
      triangle.set(at[0], at[1], at[2])
      if (far >= least || (isFacing && triangle.getNormal(normal).dot(way) <= 0)) continue
      const weights = triangle.getBarycoord(met, new THREE.Vector3())
      if (!weights) continue
      least = far
      hold = { mesh, corners, weights: [weights.x, weights.y, weights.z], over: mesh.worldToLocal(point.clone()).sub(mesh.worldToLocal(met.clone())) }
    }
    return hold
  })
}

/** Where a hold is now, and the way out of its triangle, in the frame of `frame`. No allocation: once a frame for each, after the frame's matrix is up to date. */
export const holdReader = (THREE: Three): ((hold: SurfaceHold, frame: THREE_NS.Object3D, point: THREE_NS.Vector3, normal: THREE_NS.Vector3) => void) => {
  const into = new THREE.Matrix4(), toFrame = new THREE.Matrix4()
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), edge = new THREE.Vector3(), over = new THREE.Vector3(), from = new THREE.Vector3()
  return (hold, frame, point, normal) => {
    hold.mesh.updateWorldMatrix(true, false)
    toFrame.multiplyMatrices(into.copy(frame.matrixWorld).invert(), hold.mesh.matrixWorld)
    const position = hold.mesh.geometry.getAttribute('position')
    a.fromBufferAttribute(position, hold.corners[0]).applyMatrix4(toFrame)
    b.fromBufferAttribute(position, hold.corners[1]).applyMatrix4(toFrame)
    c.fromBufferAttribute(position, hold.corners[2]).applyMatrix4(toFrame)
    normal.subVectors(c, b).cross(edge.subVectors(a, b)).normalize()
    // as far from the surface as it was fitted, turned with the mesh
    over.copy(hold.over).applyMatrix4(toFrame).sub(from.set(0, 0, 0).applyMatrix4(toFrame))
    point.set(0, 0, 0).addScaledVector(a, hold.weights[0]).addScaledVector(b, hold.weights[1]).addScaledVector(c, hold.weights[2]).add(over)
  }
}

/** Runs `follow` each time the matrices of `object` are brought up: what is worn goes with the surface drawn that frame. */
export const followWith = (object: THREE_NS.Object3D, follow: () => void): void => {
  object.updateMatrixWorld = (force) => {
    object.updateWorldMatrix(true, false)
    follow()
    Object.getPrototypeOf(object).updateMatrixWorld.call(object, force)
  }
}
