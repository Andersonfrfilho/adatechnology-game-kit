/**
 * The drawn meshes of one body as a ray sees them, kept between rays: the world matrices are recomputed only for the nodes whose transform (or a
 * parent's) changed since the last ray, and each mesh keeps its bounding sphere in world space, so a ray skips the meshes it cannot meet without
 * touching their matrices. The result is the one `root.updateWorldMatrix(true, true)` plus `raycastMeshesLikeThree` over the same meshes gives:
 * the same matrices (the same products of the same numbers) and the same early out of `Mesh.raycast` on the same sphere.
 *
 * The smoke of a fire beside a car asks the car about a hundred short rays a frame; each one used to recompute every matrix of the car (hundreds
 * of nodes) and transform every mesh's sphere before testing a single triangle (2026-12-01: 242 thousand rays, 43 s, in the melt scenario).
 */
import type { Mesh, Object3D, Raycaster, Sphere, THREE_NS } from './three-types'
import { raycastMeshesLikeThree } from './tri-index'
import type { IndexedHit } from './tri-index'

type Three = typeof THREE_NS

/** Relative and absolute slack of the sphere prefilter, metres: far above the rounding of a world sphere, far below a millimetre. */
const SLACK = 1e-7

export interface SurfaceSnapshot {
  /** Brings the world matrices of `root` and everything under it (and its parents) up to date, and lists the meshes `keep` lets through. */
  refresh(): readonly Mesh[]
  /** `raycastMeshesLikeThree(THREE, raycaster, refresh())`, hit for hit, skipping the meshes whose world sphere the ray cannot reach. */
  raycast(raycaster: Raycaster): IndexedHit[]
}

/**
 * `keep(o)` false prunes `o` and everything under it from the list (a hidden node, a decal); the matrices under it are still brought up to date,
 * as `updateWorldMatrix(true, true)` does. The root's own visibility is not read.
 */
export function createSurfaceSnapshot(THREE: Three, root: Object3D, keep: (o: Object3D) => boolean): SurfaceSnapshot {
  // the subtree of `root`, flat in the order `updateWorldMatrix` visits it (parents first); rebuilt when a node is added, removed or moved
  let nodes: Object3D[] = []
  let parentOf = new Int32Array(0)
  let slotOf = new Int32Array(0)
  let childCount = new Int32Array(0)
  let trs = new Float64Array(0)
  let localOf = new Float64Array(0)
  let autoOf = new Uint8Array(0)
  let worldAutoOf = new Uint8Array(0)
  let changedOf = new Uint8Array(0)
  let listedOf = new Uint8Array(0)
  /** the pass that last recomputed each node's world matrix */
  let stampOf = new Uint32Array(0)
  let rootParent: Object3D | null = null
  let built = false
  let pass = 0
  const meshes: Mesh[] = []
  const meshIndex: number[] = []
  const parentWorld = new Float64Array(16)
  let hasParentWorld = false
  // the world sphere of each node that is a mesh, by node index
  let worldSpheres = new Float64Array(0)
  let sphereStamp = new Uint32Array(0)
  let sphereGeo: unknown[] = []
  let sphereSrc: Array<Sphere | null> = []
  let sphereNums = new Float64Array(0)
  const passing: Mesh[] = []
  let passingHeld = 0
  const sphere = new THREE.Sphere()
  const meshRaycast = THREE.Mesh.prototype.raycast

  const build = (): void => {
    const list: Object3D[] = []
    const parents: number[] = []
    const slots: number[] = []
    const walk = (o: Object3D, parent: number, slot: number): void => {
      const i = list.length
      list.push(o)
      parents.push(parent)
      slots.push(slot)
      for (let k = 0; k < o.children.length; k++) walk(o.children[k]!, i, k)
    }
    walk(root, -1, -1)
    const n = list.length
    nodes = list
    parentOf = Int32Array.from(parents)
    slotOf = Int32Array.from(slots)
    childCount = new Int32Array(n)
    for (let i = 0; i < n; i++) childCount[i] = list[i]!.children.length
    trs = new Float64Array(n * 10).fill(NaN)
    localOf = new Float64Array(n * 16).fill(NaN)
    autoOf = new Uint8Array(n)
    worldAutoOf = new Uint8Array(n)
    changedOf = new Uint8Array(n)
    listedOf = new Uint8Array(n)
    stampOf = new Uint32Array(n)
    worldSpheres = new Float64Array(n * 4)
    sphereStamp = new Uint32Array(n)
    sphereGeo = new Array<unknown>(n).fill(null)
    sphereSrc = new Array<Sphere | null>(n).fill(null)
    sphereNums = new Float64Array(n * 4).fill(NaN)
    rootParent = root.parent
    built = true
  }

  /** The tree is the one flattened: every node under the same parent in the same slot, with as many children as then. */
  const sameTree = (): boolean => {
    if (!built || root.parent !== rootParent || root.children.length !== childCount[0]) return false
    for (let i = 1; i < nodes.length; i++) {
      const o = nodes[i]!
      const parent = nodes[parentOf[i]!]!
      if (o.parent !== parent || parent.children[slotOf[i]!] !== o || o.children.length !== childCount[i]) return false
    }
    return true
  }

  /** True when the node's own transform is not the one its world matrix was last computed from (and records the new one). */
  const transformChanged = (i: number, o: Object3D): boolean => {
    const auto = o.matrixAutoUpdate ? 1 : 0
    const worldAuto = o.matrixWorldAutoUpdate ? 1 : 0
    let changed = autoOf[i] !== auto || worldAutoOf[i] !== worldAuto
    autoOf[i] = auto
    worldAutoOf[i] = worldAuto
    if (auto) {
      const j = i * 10
      const p = o.position
      const q = o.quaternion
      const sc = o.scale
      if (
        trs[j] !== p.x ||
        trs[j + 1] !== p.y ||
        trs[j + 2] !== p.z ||
        trs[j + 3] !== q.x ||
        trs[j + 4] !== q.y ||
        trs[j + 5] !== q.z ||
        trs[j + 6] !== q.w ||
        trs[j + 7] !== sc.x ||
        trs[j + 8] !== sc.y ||
        trs[j + 9] !== sc.z
      ) {
        trs[j] = p.x
        trs[j + 1] = p.y
        trs[j + 2] = p.z
        trs[j + 3] = q.x
        trs[j + 4] = q.y
        trs[j + 5] = q.z
        trs[j + 6] = q.w
        trs[j + 7] = sc.x
        trs[j + 8] = sc.y
        trs[j + 9] = sc.z
        changed = true
      }
    } else {
      const e = o.matrix.elements
      const j = i * 16
      for (let k = 0; k < 16; k++) {
        if (localOf[j + k] !== e[k]) {
          localOf[j + k] = e[k]!
          changed = true
        }
      }
    }
    return changed
  }

  const refresh = (): readonly Mesh[] => {
    pass++
    let rebuilt = false
    if (!sameTree()) {
      build()
      rebuilt = true
    }
    const parent = root.parent
    // the parents as `updateWorldMatrix(true, ...)` brings them (a short chain); the root compares their matrix by its numbers
    let parentMoved = false
    if (parent) {
      parent.updateWorldMatrix(true, false)
      const e = parent.matrixWorld.elements
      parentMoved = !hasParentWorld
      for (let k = 0; k < 16; k++) {
        if (parentWorld[k] !== e[k]) {
          parentWorld[k] = e[k]!
          parentMoved = true
        }
      }
      hasParentWorld = true
    }
    // written over in place: a list emptied and filled again for every ray is a new backing store for every ray
    let listedMeshes = 0
    for (let i = 0; i < nodes.length; i++) {
      const o = nodes[i]!
      const pi = parentOf[i]!
      // `o.updateWorldMatrix(false, true)` of three.js, skipping the products whose inputs did not change
      const own = transformChanged(i, o)
      const moved = rebuilt || own || (pi < 0 ? parentMoved : changedOf[pi] === 1)
      changedOf[i] = moved ? 1 : 0
      if (moved) {
        // a node whose own transform did not change keeps the local matrix it was composed into (a parent moved it)
        if (o.matrixAutoUpdate && (own || rebuilt)) o.updateMatrix()
        if (o.matrixWorldAutoUpdate) {
          const up = o.parent
          if (up === null) o.matrixWorld.copy(o.matrix)
          else o.matrixWorld.multiplyMatrices(up.matrixWorld, o.matrix)
        }
        stampOf[i] = pass
      }
      // the root's own visibility is not read (the LOD hides the full model above the parts; hit tests still read them)
      const listed = pi < 0 ? true : listedOf[pi] === 1 && keep(o)
      listedOf[i] = listed ? 1 : 0
      if (listed && pi >= 0 && (o as Mesh).isMesh) {
        meshes[listedMeshes] = o as Mesh
        meshIndex[listedMeshes] = i
        listedMeshes++
      }
    }
    if (meshes.length !== listedMeshes) {
      meshes.length = listedMeshes
      meshIndex.length = listedMeshes
    }
    return meshes
  }

  /** Brings the world sphere of node `i` (a mesh) up to date: the sphere `Mesh.raycast` builds, kept while the matrix and the geometry's sphere stay. */
  const worldSphereOf = (i: number, mesh: Mesh): number => {
    const geo = mesh.geometry
    if (geo.boundingSphere === null) geo.computeBoundingSphere()
    const src = geo.boundingSphere!
    const j = i * 4
    if (
      sphereStamp[i] !== stampOf[i] ||
      sphereGeo[i] !== geo ||
      sphereSrc[i] !== src ||
      sphereNums[j] !== src.center.x ||
      sphereNums[j + 1] !== src.center.y ||
      sphereNums[j + 2] !== src.center.z ||
      sphereNums[j + 3] !== src.radius
    ) {
      sphere.copy(src).applyMatrix4(mesh.matrixWorld)
      worldSpheres[j] = sphere.center.x
      worldSpheres[j + 1] = sphere.center.y
      worldSpheres[j + 2] = sphere.center.z
      worldSpheres[j + 3] = sphere.radius
      sphereStamp[i] = stampOf[i]!
      sphereGeo[i] = geo
      sphereSrc[i] = src
      sphereNums[j] = src.center.x
      sphereNums[j + 1] = src.center.y
      sphereNums[j + 2] = src.center.z
      sphereNums[j + 3] = src.radius
    }
    return j
  }

  const raycast = (raycaster: Raycaster): IndexedHit[] => {
    const list = refresh()
    let reached = 0
    const { origin: o, direction: d } = raycaster.ray
    // the stretch of the ray `Mesh.raycast` reads: near..far along it
    const near = raycaster.near
    const span = raycaster.far - near
    const ox = o.x + d.x * near
    const oy = o.y + d.y * near
    const oz = o.z + d.z * near
    const dd = d.x * d.x + d.y * d.y + d.z * d.z
    for (let m = 0; m < list.length; m++) {
      const mesh = list[m]!
      // a mesh with a raycast of its own (a decal, a sprite) answers for itself: never skipped here
      if (mesh.raycast !== meshRaycast || !mesh.geometry) {
        passing[reached++] = mesh
        continue
      }
      const j = worldSphereOf(meshIndex[m]!, mesh)
      // a mesh whose sphere is farther from that stretch than its radius cannot pass the sphere test of three.js; the slack keeps every mesh the
      // test of three.js (other roundings of the same numbers) could let through, and that test runs again on the ones kept
      const cx = worldSpheres[j]! - ox
      const cy = worldSpheres[j + 1]! - oy
      const cz = worldSpheres[j + 2]! - oz
      const r = worldSpheres[j + 3]!
      if (r < 0) continue
      let t = dd > 0 ? (cx * d.x + cy * d.y + cz * d.z) / dd : 0
      if (t < 0) t = 0
      else if (span < Infinity && t * Math.sqrt(dd) > span) t = span / Math.sqrt(dd)
      const ex = cx - d.x * t
      const ey = cy - d.y * t
      const ez = cz - d.z * t
      const reach = r * (1 + SLACK) + SLACK
      if (ex * ex + ey * ey + ez * ez <= reach * reach) passing[reached++] = mesh
    }
    // the meshes of an earlier ray past `reached` are let go of: the list holds nothing the ray did not reach
    for (let rest = reached; rest < passingHeld; rest++) passing[rest] = undefined as unknown as Mesh
    passingHeld = reached
    return raycastMeshesLikeThree(THREE, raycaster, passing, reached)
  }

  return { refresh, raycast }
}
