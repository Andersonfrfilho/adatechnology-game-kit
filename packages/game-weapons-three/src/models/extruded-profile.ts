import type * as THREE_NS from 'three'
import { sharedGeometry } from './geometry-cache'
import type { ModelKit } from './kit'

const CURVE_SEGMENTS = 24
const BEVEL = 0.002

/** A side silhouette of (x, y) points, metres, `depth` across the gun, its edges bevelled; `holes` go right through it. Cut once: a shotgun with drilled plates spent half of its build on them. */
export const extrudedProfile = (kit: ModelKit, parent: THREE_NS.Object3D, points: readonly (readonly [number, number])[], depth: number, material: THREE_NS.Material, holes: readonly THREE_NS.Path[] = []): THREE_NS.Mesh => {
  const { THREE } = kit
  const cut = holes.map((hole) => hole.getPoints(CURVE_SEGMENTS).map(({ x, y }) => `${x},${y}`).join(' '))
  const geometry = sharedGeometry(kit, ['profile', depth, points.join(' '), ...cut].join('|'), () => {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
    shape.holes.push(...holes)
    const made = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL, bevelSegments: 1, curveSegments: CURVE_SEGMENTS })
    made.translate(0, 0, -depth / 2)
    return made
  })
  return kit.torus(parent, geometry as unknown as THREE_NS.TorusGeometry, material, 0, 0, 0)
}
