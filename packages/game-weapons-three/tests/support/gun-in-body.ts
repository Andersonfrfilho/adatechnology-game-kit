import * as THREE from 'three'

/** The drawn parts of a person a gun may not be in: everything but the hands and the forearms that hold it, the hair and what hangs on the body. */
const BODY = /^(skin:(pelvis|thoracic|neck|upperArm|thigh)|cranium)/

/** Points over the drawn surface of the gun no further apart than this, metres. */
const SPACING = 0.015

const surface = new WeakMap<THREE.BufferGeometry, THREE.Vector3[]>()
/** Points of a mesh's surface, its own frame: corners, and over each triangle (a barrel has corners only at its ends). */
const pointsOf = (mesh: THREE.Mesh, scale: number): THREE.Vector3[] => {
  const known = surface.get(mesh.geometry)
  if (known) return known
  const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index
  const seen = new Map<string, THREE.Vector3>()
  const cell = SPACING / scale
  const add = (point: THREE.Vector3): void => {
    const key = `${Math.round(point.x / cell)},${Math.round(point.y / cell)},${Math.round(point.z / cell)}`
    if (!seen.has(key)) seen.set(key, point.clone())
  }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), at = new THREE.Vector3()
  const count = index ? index.count : position.count
  for (let i = 0; i < count; i += 3) {
    a.fromBufferAttribute(position, index ? index.getX(i) : i)
    b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1)
    c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2)
    const steps = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / cell))
    for (let u = 0; u <= steps; u++) for (let v = 0; u + v <= steps; v++) add(at.set(0, 0, 0).addScaledVector(a, u / steps).addScaledVector(b, v / steps).addScaledVector(c, 1 - (u + v) / steps))
  }
  const points = [...seen.values()]
  surface.set(mesh.geometry, points)
  return points
}

/** Cells of each part's own frame already looked into, metres of depth: the parts are rigid, so a cell answers the same in every frame. */
const CELL = 0.007
const looked = new WeakMap<THREE.BufferGeometry, Map<string, number>>()

const WAYS = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]].map((way) => new THREE.Vector3(...(way as [number, number, number])))

export interface GunInBody {
  /** Metres the deepest point of the gun is inside the body. */
  readonly depth: number
  /** The part of the body it is in there. */
  readonly part: string
  /** Where on the gun, metres along it from its own origin. */
  readonly along: number
}

/** How deep the drawn mesh of the gun is inside the drawn body, now; `within`: in these parts of it only (`<mesh>@<joint>`, `skin:forearm@elbowR`). */
export const gunInBody = (body: THREE.Object3D, gun: THREE.Object3D, within: RegExp = BODY): GunInBody => {
  const own = new Set<THREE.Object3D>()
  gun.traverse((node) => void own.add(node))
  const flesh: { mesh: THREE.Mesh; box: THREE.Box3; inverse: THREE.Matrix4 }[] = []
  body.traverseVisible((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || own.has(mesh) || !within.test(`${mesh.name}@${mesh.parent?.name ?? ''}`)) return
    mesh.geometry.computeBoundingBox()
    flesh.push({ mesh, box: mesh.geometry.boundingBox!, inverse: mesh.matrixWorld.clone().invert() })
  })
  if (flesh.length < (within === BODY ? 6 : 1)) throw new Error(`gunInBody: ${flesh.length} parts of the body found`)
  const ray = new THREE.Raycaster()
  const at = new THREE.Vector3(), local = new THREE.Vector3(), scale = new THREE.Vector3()
  let worst: GunInBody = { depth: 0, part: '', along: 0 }
  gun.traverseVisible((node) => {
    const solid = node as THREE.Mesh
    if (!solid.isMesh) return
    for (const point of pointsOf(solid, solid.getWorldScale(scale).x)) {
      solid.localToWorld(at.copy(point))
      for (const { mesh, box, inverse } of flesh) {
        if (!box.containsPoint(local.copy(at).applyMatrix4(inverse))) continue
        let cells = looked.get(mesh.geometry)
        if (!cells) looked.set(mesh.geometry, (cells = new Map()))
        const key = `${Math.round(local.x / CELL)},${Math.round(local.y / CELL)},${Math.round(local.z / CELL)}`
        let depth = cells.get(key)
        if (depth === undefined) {
          const material = mesh.material as THREE.Material, side = material.side
          material.side = THREE.DoubleSide
          const meets = (way: THREE.Vector3): THREE.Intersection[] => {
            ray.set(at, way)
            return ray.intersectObject(mesh, false).filter((hit, k, all) => k === 0 || hit.distance - all[k - 1]!.distance > 1e-6)
          }
          // inside a closed part a ray meets the surface an odd number of times; a point over the open end of one (the chest at the neck) meets it so in one or two ways only
          const first = WAYS.slice(0, 3).map(meets)
          const odd = (hits: THREE.Intersection[]): boolean => hits.length % 2 === 1
          const all = first.filter(odd).length >= 2 ? [...first, ...WAYS.slice(3).map(meets)] : []
          depth = all.filter(odd).length >= 4 ? Math.min(...all.map((hits) => hits[0]?.distance ?? Infinity)) : 0
          material.side = side
          cells.set(key, depth)
        }
        if (depth > worst.depth) worst = { depth, part: mesh.name, along: gun.worldToLocal(at.clone()).x }
      }
    }
  })
  return worst
}
