import type * as THREE_NS from 'three'
import type { ModelKit } from './kit'

/** A side silhouette of (x, y) points, metres, `depth` across the gun, its edges bevelled; `holes` go right through it. */
export const extrudedProfile = (kit: ModelKit, parent: THREE_NS.Object3D, points: readonly (readonly [number, number])[], depth: number, material: THREE_NS.Material, holes: readonly THREE_NS.Path[] = []): THREE_NS.Mesh => {
  const { THREE } = kit
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
  shape.holes.push(...holes)
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1, curveSegments: 24 })
  geometry.translate(0, 0, -depth / 2)
  return kit.torus(parent, geometry as unknown as THREE_NS.TorusGeometry, material, 0, 0, 0)
}
