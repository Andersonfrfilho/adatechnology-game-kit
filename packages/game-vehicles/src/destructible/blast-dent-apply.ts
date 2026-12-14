/**
 * Hangs the dent of a blast on a mesh (`BlastDentResult` of `blast-shape.ts`): the dented positions and the normals the kernel smoothed written into the geometry's own
 * arrays, its bounds set. Copies of arrays, no walk over the vertices (the dent was made off the frame); a mesh whose normals the kernel did not make has them computed here.
 */
import type { Mesh } from '../three-types'
import type { Three } from '../types'
import type { BlastDentResult } from './blast-shape'

export function applyBlastDent(THREE: Three, mesh: Mesh, dent: BlastDentResult): void {
  const g = mesh.geometry
  const position = g.attributes.position!
  ;(position.array as Float32Array).set(dent.positions)
  position.needsUpdate = true
  if (dent.p0 && !g.userData.p0) g.userData.p0 = dent.p0
  if (dent.normals) {
    // in place when the mesh has normals of its size: the buffer on the GPU is the same one
    const normal = g.attributes.normal
    if (normal && normal.array.length === dent.normals.length) {
      ;(normal.array as Float32Array).set(dent.normals)
      normal.needsUpdate = true
    } else g.setAttribute('normal', new THREE.BufferAttribute(dent.normals, 3))
    g.userData.crease = true
  } else g.computeVertexNormals()
  const b = dent.bounds
  const box = g.boundingBox ?? (g.boundingBox = new THREE.Box3())
  box.min.set(b[0]!, b[1]!, b[2]!)
  box.max.set(b[3]!, b[4]!, b[5]!)
  const sphere = g.boundingSphere ?? (g.boundingSphere = new THREE.Sphere())
  sphere.center.set(b[6]!, b[7]!, b[8]!)
  sphere.radius = b[9]!
}
