import type * as THREE_NS from 'three'
import type { ModelKit, Parent } from './kit'

/** How far the base of a sight sinks into the surface it stands on: it is never left floating and never shares a plane with it. */
const SIGHT_SINK = 0.0005
const FOOTPRINT_INSET = 0.15
const RAY_CLEARANCE = 0.05

export interface SightSpec {
  readonly length: number
  readonly height: number
  readonly width: number
  readonly material: THREE_NS.Material
  readonly x: number
  readonly tilt?: number
}

/** The bounds of a geometry, measured once: the kit shares its geometries between every model, so a sight measures each one the first time any model uses it. */
const measured = new WeakMap<THREE_NS.BufferGeometry, { readonly box: THREE_NS.Box3; readonly sphere: THREE_NS.Sphere }>()
const boundsOf = (THREE: ModelKit['THREE'], geometry: THREE_NS.BufferGeometry): { readonly box: THREE_NS.Box3; readonly sphere: THREE_NS.Sphere } => {
  const known = measured.get(geometry)
  if (known) return known
  const position = geometry.getAttribute('position') as THREE_NS.BufferAttribute
  const box = new THREE.Box3().setFromBufferAttribute(position)
  const bounds = { box, sphere: box.getBoundingSphere(new THREE.Sphere()) }
  measured.set(geometry, bounds)
  return bounds
}

/** Where a ray down hits a geometry, in its own space, per ray (the key is the ray in that space): measured once for every model that shares the geometry. */
const hits = new WeakMap<THREE_NS.BufferGeometry, Map<string, THREE_NS.Vector3 | null>>()
const KEY_DIGITS = 6

/** The first point a ray straight down from `origin` (world) hits on `mesh`, in the world, or null; `toMesh` is the mesh's world matrix inverted. */
function hitOn(THREE: ModelKit['THREE'], mesh: THREE_NS.Mesh, toMesh: THREE_NS.Matrix4, origin: THREE_NS.Vector3): THREE_NS.Vector3 | null {
  const geometry = mesh.geometry
  // the ray in the mesh's own space, as a raycast against the mesh itself puts it there
  const ray = new THREE.Ray(origin.clone(), new THREE.Vector3(0, -1, 0)).applyMatrix4(toMesh)
  const from = ray.origin
  const along = ray.direction
  const key = [...from.toArray(), ...along.toArray()].map((value) => value.toFixed(KEY_DIGITS)).join(',')
  const known = hits.get(geometry) ?? new Map<string, THREE_NS.Vector3 | null>()
  hits.set(geometry, known)
  if (!known.has(key)) {
    // a ray tests the bounds of a geometry first: lend it the measured ones and take them back, so no bounds are left on a geometry the kit shares
    const before = { box: geometry.boundingBox, sphere: geometry.boundingSphere }
    const bounds = boundsOf(THREE, geometry)
    geometry.boundingBox = bounds.box
    geometry.boundingSphere = bounds.sphere
    const probe = new THREE.Mesh(geometry, mesh.material)
    const found = new THREE.Raycaster(from, along).intersectObject(probe, false)[0]
    geometry.boundingBox = before.box
    geometry.boundingSphere = before.sphere
    known.set(key, found ? found.point.clone() : null)
  }
  const local = known.get(key)
  return local ? local.clone().applyMatrix4(mesh.matrixWorld) : null
}

/** The highest surface of `support` (in the frame of `parent`) under the footprint of a block centred at `x` along the barrel and on the middle of the weapon. */
function surfaceUnder(kit: ModelKit, support: THREE_NS.Object3D, parent: Parent, spec: Pick<SightSpec, 'length' | 'width' | 'x'>): number {
  const { THREE } = kit
  let root: THREE_NS.Object3D = support
  while (root.parent) root = root.parent
  root.updateMatrixWorld(true)
  const reachX = (spec.length / 2) * (1 - 2 * FOOTPRINT_INSET)
  const reachZ = (spec.width / 2) * (1 - 2 * FOOTPRINT_INSET)
  const corners = ([[0, 0], [-reachX, -reachZ], [-reachX, reachZ], [reachX, -reachZ], [reachX, reachZ]] as const).map(([dx, dz]) => parent.localToWorld(new THREE.Vector3(spec.x + dx, 0, dz)))
  const footprint = new THREE.Box3().setFromPoints(corners)
  // only the meshes whose box is over the footprint can be under the sight: the rays are cast at those, from above the highest of them
  const under: { readonly mesh: THREE_NS.Mesh; readonly toMesh: THREE_NS.Matrix4 }[] = []
  const world = new THREE.Box3()
  // the rays start above the whole support (its box, as Box3.setFromObject makes it, from the measured bounds)
  const whole = new THREE.Box3()
  support.traverse((child) => {
    const mesh = child as THREE_NS.Mesh
    if (!mesh.isMesh) return
    world.copy(boundsOf(THREE, mesh.geometry).box).applyMatrix4(mesh.matrixWorld)
    whole.union(world)
    if (mesh.userData['sight'] === true) return
    if (world.max.x < footprint.min.x || world.min.x > footprint.max.x || world.max.z < footprint.min.z || world.min.z > footprint.max.z) return
    under.push({ mesh, toMesh: mesh.matrixWorld.clone().invert() })
  })
  const top = whole.max.y
  if (under.length === 0) throw new Error('a sight with nothing under it')
  let highest = -Infinity
  for (const origin of corners) {
    origin.y = top + RAY_CLEARANCE
    for (const { mesh, toMesh } of under) {
      const hit = hitOn(THREE, mesh, toMesh, origin)
      if (hit) highest = Math.max(highest, parent.worldToLocal(hit).y)
    }
  }
  if (highest === -Infinity) throw new Error('a sight with nothing under it')
  return highest
}

/** The y in `parent` of the foot of a sight of `spec` standing on `support`. */
export const sightFoot = (kit: ModelKit, parent: Parent, support: THREE_NS.Object3D, spec: Pick<SightSpec, 'length' | 'width' | 'x'>): number => surfaceUnder(kit, support, parent, spec) - SIGHT_SINK

/**
 * A sight block standing on `support` (the part whose top surface is under it, measured from its meshes, not assumed from a nominal height).
 * Returns the block and the y of its bottom in `parent`, for the dots and marks drawn on it. `bottom`: that y where the caller has already measured it (`sightFoot`).
 */
export function placeSight(kit: ModelKit, parent: Parent, support: THREE_NS.Object3D, spec: SightSpec, bottom = sightFoot(kit, parent, support, spec)): { mesh: THREE_NS.Mesh; bottom: number } {
  const tilt = spec.tilt ?? 0
  const halfHeight = (spec.height / 2) * Math.cos(tilt) + (spec.length / 2) * Math.abs(Math.sin(tilt))
  const mesh = kit.box(parent, spec.length, spec.height, spec.width, spec.material, spec.x, bottom + halfHeight, 0, tilt)
  mesh.userData['sight'] = true
  return { mesh, bottom }
}
