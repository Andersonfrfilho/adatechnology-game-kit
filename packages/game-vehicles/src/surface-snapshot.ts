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
import type { IndexedHit, RayReadCounts } from './tri-index'

type Three = typeof THREE_NS

/** Relative and absolute slack of the sphere prefilter, metres: far above the rounding of a world sphere, far below a millimetre. */
const SLACK = 1e-7

/** What the rays of a snapshot read, added up where a caller asks: the rays, the walks of the tree (`refresh`), the meshes whose world sphere a ray tried, and what the triangle index read. */
export type SurfaceReadCounts = RayReadCounts & { rays: number; walks: number; meshes: number }

export interface SurfaceSnapshot {
  /** Brings the world matrices of `root` and everything under it (and its parents) up to date, and lists the meshes `keep` lets through. */
  refresh(): readonly Mesh[]
  /**
   * `raycastMeshesLikeThree(THREE, raycaster, refresh())`, hit for hit, skipping the meshes whose world sphere the ray cannot reach.
   * `pass`: the same number on every ray of a run in which nothing under the root moves (the steps of the smoke of one frame): the first of them brings the matrices up to date and files the
   * meshes in a grid of world space, the rest read the grid, and none walks the tree again. A ray with no `pass`, or another one, or a root that moved since, brings everything up to date as before.
   * `counts`, when given, adds up what the ray read.
   */
  raycast(raycaster: Raycaster, pass?: number, counts?: SurfaceReadCounts): IndexedHit[]
}

/** Edge of a cell of the pass's grid (m): a puff's step reaches one or two cells, a part of the car a handful. */
const CELL = 0.5
/** The most cells a grid may have: a body this large is filed coarser, never in more cells. */
const MAX_CELLS = 4096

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
    gridPass = NaN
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

  // the grid of one pass: the meshes of `meshes` filed by the cells their world spheres reach (compressed rows: `cellStart[c]..cellStart[c + 1]` of `cellMeshes`), read by the rays of that pass
  let gridPass = NaN
  const gridMin = new Float64Array(3)
  const gridSize = new Int32Array(3)
  let gridCell = CELL
  let cellStart = new Int32Array(0)
  let cellMeshes = new Int32Array(0)
  /** the meshes with a raycast of their own: the grid cannot place them, every ray reads them */
  let alwaysMeshes = new Int32Array(0)
  let alwaysCount = 0
  let candidates = new Int32Array(0)
  /** the next free slot of each row while the rows are filled */
  let fillAt = new Int32Array(0)
  let seen = new Uint32Array(0)
  let seenStamp = 0
  /** Whether the root (and what it hangs from) is as `refresh` last read it: the one thing a pass does not take on trust. Reads only; `transformChanged` is the one that records. */
  const rootStill = (): boolean => {
    const parent = root.parent
    if (parent) {
      parent.updateWorldMatrix(true, false)
      const e = parent.matrixWorld.elements
      for (let k = 0; k < 16; k++) if (parentWorld[k] !== e[k]) return false
    } else if (hasParentWorld) return false
    const auto = root.matrixAutoUpdate ? 1 : 0
    if (autoOf[0] !== auto || worldAutoOf[0] !== (root.matrixWorldAutoUpdate ? 1 : 0)) return false
    if (auto) {
      const p = root.position
      const q = root.quaternion
      const sc = root.scale
      return trs[0] === p.x && trs[1] === p.y && trs[2] === p.z && trs[3] === q.x && trs[4] === q.y && trs[5] === q.z && trs[6] === q.w && trs[7] === sc.x && trs[8] === sc.y && trs[9] === sc.z
    }
    const e = root.matrix.elements
    for (let k = 0; k < 16; k++) if (localOf[k] !== e[k]) return false
    return true
  }

  const buildGrid = (list: readonly Mesh[]): void => {
    let lo0 = Infinity
    let lo1 = Infinity
    let lo2 = Infinity
    let hi0 = -Infinity
    let hi1 = -Infinity
    let hi2 = -Infinity
    alwaysCount = 0
    if (alwaysMeshes.length < list.length) alwaysMeshes = new Int32Array(list.length)
    for (let m = 0; m < list.length; m++) {
      const mesh = list[m]!
      if (mesh.raycast !== meshRaycast || !mesh.geometry) {
        alwaysMeshes[alwaysCount++] = m
        continue
      }
      const j = worldSphereOf(meshIndex[m]!, mesh)
      const r = worldSpheres[j + 3]!
      if (r < 0) continue
      // a sphere at NaN or of no end (a body thrown to infinity) has no cell: every ray reads it, as a ray with no grid does
      if (!Number.isFinite(worldSpheres[j]! + worldSpheres[j + 1]! + worldSpheres[j + 2]! + r)) {
        alwaysMeshes[alwaysCount++] = m
        continue
      }
      const reach = r * (1 + SLACK) + SLACK
      lo0 = Math.min(lo0, worldSpheres[j]! - reach)
      lo1 = Math.min(lo1, worldSpheres[j + 1]! - reach)
      lo2 = Math.min(lo2, worldSpheres[j + 2]! - reach)
      hi0 = Math.max(hi0, worldSpheres[j]! + reach)
      hi1 = Math.max(hi1, worldSpheres[j + 1]! + reach)
      hi2 = Math.max(hi2, worldSpheres[j + 2]! + reach)
    }
    if (!(lo0 <= hi0)) {
      gridSize[0] = gridSize[1] = gridSize[2] = 0
      cellStart = new Int32Array(1)
      return
    }
    gridMin[0] = lo0
    gridMin[1] = lo1
    gridMin[2] = lo2
    // the cell grows until the grid fits `MAX_CELLS`
    gridCell = CELL
    for (;;) {
      const nx = Math.max(1, Math.ceil((hi0 - lo0) / gridCell))
      const ny = Math.max(1, Math.ceil((hi1 - lo1) / gridCell))
      const nz = Math.max(1, Math.ceil((hi2 - lo2) / gridCell))
      if (nx * ny * nz <= MAX_CELLS) {
        gridSize[0] = nx
        gridSize[1] = ny
        gridSize[2] = nz
        break
      }
      gridCell *= 1.5
    }
    const cells = gridSize[0]! * gridSize[1]! * gridSize[2]!
    const counts = cellStart.length >= cells + 1 ? cellStart : new Int32Array(cells + 1)
    counts.fill(0, 0, cells + 1)
    // two passes over the same cell ranges: the rows' lengths, then the rows
    for (let pass2 = 0; pass2 < 2; pass2++) {
      if (pass2 === 1) {
        let total = 0
        for (let c = 0; c < cells; c++) {
          const n = counts[c]!
          counts[c] = total
          total += n
        }
        counts[cells] = total
        if (cellMeshes.length < total) cellMeshes = new Int32Array(total + (total >> 1))
        if (fillAt.length < cells) fillAt = new Int32Array(cells)
        for (let c = 0; c < cells; c++) fillAt[c] = counts[c]!
      }
      for (let m = 0; m < list.length; m++) {
        const mesh = list[m]!
        if (mesh.raycast !== meshRaycast || !mesh.geometry) continue
        const j = worldSphereOf(meshIndex[m]!, mesh)
        const r = worldSpheres[j + 3]!
        if (r < 0 || !Number.isFinite(worldSpheres[j]! + worldSpheres[j + 1]! + worldSpheres[j + 2]! + r)) continue
        const reach = r * (1 + SLACK) + SLACK
        const x0 = cellOf(worldSpheres[j]! - reach, 0)
        const x1 = cellOf(worldSpheres[j]! + reach, 0)
        const y0 = cellOf(worldSpheres[j + 1]! - reach, 1)
        const y1 = cellOf(worldSpheres[j + 1]! + reach, 1)
        const z0 = cellOf(worldSpheres[j + 2]! - reach, 2)
        const z1 = cellOf(worldSpheres[j + 2]! + reach, 2)
        for (let z = z0; z <= z1; z++) {
          for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
              const c = (z * gridSize[1]! + y) * gridSize[0]! + x
              if (pass2 === 0) counts[c] = counts[c]! + 1
              else cellMeshes[fillAt[c]!++] = m
            }
          }
        }
      }
    }
    cellStart = counts
    if (candidates.length < list.length) {
      candidates = new Int32Array(list.length)
      seen = new Uint32Array(list.length)
      seenStamp = 0
    }
  }

  /** The cell of a world coordinate on axis `axis`, held inside the grid. */
  const cellOf = (v: number, axis: number): number => {
    const c = Math.floor((v - gridMin[axis]!) / gridCell)
    return c < 0 ? 0 : c >= gridSize[axis]! ? gridSize[axis]! - 1 : c
  }

  /** The meshes the grid files in a cell the stretch from `(x0, y0, z0)` to `(x1, y1, z1)` touches, and the meshes it cannot place, in `candidates` in the order of the list; how many. */
  const gather = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number => {
    if (++seenStamp >= 0xffffffff) {
      seen.fill(0)
      seenStamp = 1
    }
    let n = 0
    if (gridSize[0]! > 0) {
      const cx0 = cellOf(Math.min(x0, x1), 0)
      const cx1 = cellOf(Math.max(x0, x1), 0)
      const cy0 = cellOf(Math.min(y0, y1), 1)
      const cy1 = cellOf(Math.max(y0, y1), 1)
      const cz0 = cellOf(Math.min(z0, z1), 2)
      const cz1 = cellOf(Math.max(z0, z1), 2)
      for (let z = cz0; z <= cz1; z++) {
        for (let y = cy0; y <= cy1; y++) {
          const row = (z * gridSize[1]! + y) * gridSize[0]!
          for (let k = cellStart[row + cx0]!; k < cellStart[row + cx1 + 1]!; k++) {
            const m = cellMeshes[k]!
            if (seen[m] === seenStamp) continue
            seen[m] = seenStamp
            candidates[n++] = m
          }
        }
      }
    }
    for (let k = 0; k < alwaysCount; k++) candidates[n++] = alwaysMeshes[k]!
    // the order of the list: the hits tie the way a ray with no grid ties them
    for (let i = 1; i < n; i++) {
      const v = candidates[i]!
      let j = i - 1
      while (j >= 0 && candidates[j]! > v) {
        candidates[j + 1] = candidates[j]!
        j--
      }
      candidates[j + 1] = v
    }
    return n
  }

  const raycast = (raycaster: Raycaster, rayPass?: number, counts?: SurfaceReadCounts): IndexedHit[] => {
    let list: readonly Mesh[]
    let gridded = false
    if (counts) counts.rays++
    if (rayPass !== undefined && rayPass === gridPass && built && Number.isFinite(raycaster.far) && rootStill()) {
      list = meshes
      gridded = true
    } else {
      if (counts) counts.walks++
      list = refresh()
      if (rayPass !== undefined && Number.isFinite(raycaster.far)) {
        buildGrid(list)
        gridPass = rayPass
        gridded = true
      }
    }
    let reached = 0
    const { origin: o, direction: d } = raycaster.ray
    // the stretch of the ray `Mesh.raycast` reads: near..far along it
    const near = raycaster.near
    const span = raycaster.far - near
    const ox = o.x + d.x * near
    const oy = o.y + d.y * near
    const oz = o.z + d.z * near
    const dd = d.x * d.x + d.y * d.y + d.z * d.z
    // the meshes to test, in the order of the list: all of them, or (in a pass) the ones the grid files in a cell the ray's stretch touches
    const tested = gridded ? gather(ox, oy, oz, ox + d.x * span, oy + d.y * span, oz + d.z * span) : list.length
    if (counts) counts.meshes += tested
    for (let at = 0; at < tested; at++) {
      const m = gridded ? candidates[at]! : at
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
    return raycastMeshesLikeThree(THREE, raycaster, passing, reached, counts)
  }

  return { refresh, raycast }
}
