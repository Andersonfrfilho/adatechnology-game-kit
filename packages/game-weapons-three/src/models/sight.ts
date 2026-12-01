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

/** The highest surface of `support` (in the frame of `parent`) under the footprint of a block centred at `x` along the barrel and on the middle of the weapon. */
function surfaceUnder(kit: ModelKit, support: THREE_NS.Object3D, parent: Parent, spec: SightSpec): number {
  const { THREE } = kit
  const root = (() => {
    let top: THREE_NS.Object3D = support
    while (top.parent) top = top.parent
    return top
  })()
  root.updateMatrixWorld(true)
  const everyMesh: THREE_NS.Mesh[] = []
  support.traverse((child) => {
    const mesh = child as THREE_NS.Mesh
    if (mesh.isMesh) everyMesh.push(mesh)
  })
  const meshes = everyMesh.filter((mesh) => mesh.userData['sight'] !== true)
  // the geometries are shared by every model of the kit: measuring must not leave bounds on them that a model built later would carry
  const geometries = [...new Set(everyMesh.map((mesh) => mesh.geometry))].map((geometry) => ({ geometry, hadBox: geometry.boundingBox !== null, hadSphere: geometry.boundingSphere !== null }))
  const start = new THREE.Box3().setFromObject(support).max.y + RAY_CLEARANCE
  const raycaster = new THREE.Raycaster()
  const down = new THREE.Vector3(0, -1, 0)
  const reachX = (spec.length / 2) * (1 - 2 * FOOTPRINT_INSET)
  const reachZ = (spec.width / 2) * (1 - 2 * FOOTPRINT_INSET)
  let highest = -Infinity
  for (const [dx, dz] of [[0, 0], [-reachX, -reachZ], [-reachX, reachZ], [reachX, -reachZ], [reachX, reachZ]] as const) {
    const origin = parent.localToWorld(new THREE.Vector3(spec.x + dx, 0, dz))
    origin.y = start
    raycaster.set(origin, down)
    const hit = raycaster.intersectObjects(meshes, false)[0]
    if (hit) highest = Math.max(highest, parent.worldToLocal(hit.point.clone()).y)
  }
  for (const { geometry, hadBox, hadSphere } of geometries) {
    if (!hadBox) geometry.boundingBox = null
    if (!hadSphere) geometry.boundingSphere = null
  }
  if (highest === -Infinity) throw new Error('a sight with nothing under it')
  return highest
}

/**
 * A sight block standing on `support` (the part whose top surface is under it, measured from its meshes, not assumed from a nominal height).
 * Returns the block and the y of its bottom in `parent`, for the dots and marks drawn on it.
 */
export function placeSight(kit: ModelKit, parent: Parent, support: THREE_NS.Object3D, spec: SightSpec): { mesh: THREE_NS.Mesh; bottom: number } {
  const tilt = spec.tilt ?? 0
  const halfHeight = (spec.height / 2) * Math.cos(tilt) + (spec.length / 2) * Math.abs(Math.sin(tilt))
  const bottom = surfaceUnder(kit, support, parent, spec) - SIGHT_SINK
  const mesh = kit.box(parent, spec.length, spec.height, spec.width, spec.material, spec.x, bottom + halfHeight, 0, tilt)
  mesh.userData['sight'] = true
  return { mesh, bottom }
}
