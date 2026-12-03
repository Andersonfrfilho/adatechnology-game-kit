/** Boxes of the triangles of a geometry, grouped in blocks, so a region query visits the few triangles near it instead of every one. */
import type { Box3, BufferAttribute, BufferGeometry, Intersection, InterleavedBufferAttribute, Material, Matrix4, Mesh, Object3D, Ray, Raycaster, Sphere, THREE_NS, Vector3 } from './three-types'

type Three = typeof THREE_NS

export const TRI_BLOCK = 32

export type TriIndex = {
  position: BufferAttribute | InterleavedBufferAttribute
  positionVersion: number
  index: BufferAttribute | null
  indexVersion: number
  triangles: number
  /** min x, y, z and max x, y, z of each triangle (exact: the same values the vertices hold) */
  boxes: Float64Array
  /** the same for each block of `TRI_BLOCK` triangles */
  blocks: Float64Array
  builtBlocks: number
}

const cache = new WeakMap<object, TriIndex>()

function trianglesOf(geo: BufferGeometry): number {
  return Math.floor((geo.index ? geo.index.count : geo.attributes.position.count) / 3)
}
function supports(geo: BufferGeometry): boolean {
  const pos = geo.attributes && geo.attributes.position
  return !!pos && !(pos as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute && pos.itemSize === 3
}
function isCurrent(geo: BufferGeometry, ti: TriIndex): boolean {
  const pos = geo.attributes.position
  return (
    ti.position === pos &&
    ti.positionVersion === (pos as BufferAttribute).version &&
    ti.index === (geo.index || null) &&
    ti.indexVersion === (geo.index ? geo.index.version : 0) &&
    ti.triangles === trianglesOf(geo)
  )
}
function blockCount(triangles: number): number {
  return Math.ceil(triangles / TRI_BLOCK)
}
function boxBlock(ti: TriIndex, block: number): void {
  const B = ti.boxes
  const t0 = block * TRI_BLOCK
  const t1 = Math.min(ti.triangles, t0 + TRI_BLOCK)
  const o = block * 6
  for (let k = 0; k < 3; k++) {
    ti.blocks[o + k] = Infinity
    ti.blocks[o + 3 + k] = -Infinity
  }
  for (let t = t0; t < t1; t++) {
    const j = t * 6
    for (let k = 0; k < 3; k++) {
      if (B[j + k]! < ti.blocks[o + k]!) ti.blocks[o + k] = B[j + k]!
      if (B[j + 3 + k]! > ti.blocks[o + 3 + k]!) ti.blocks[o + 3 + k] = B[j + 3 + k]!
    }
  }
}
function boxTriangle(geo: BufferGeometry, ti: TriIndex, t: number): void {
  const P = geo.attributes.position.array
  const ix = geo.index ? geo.index.array : null
  const a = (ix ? ix[t * 3] : t * 3) * 3
  const b = (ix ? ix[t * 3 + 1] : t * 3 + 1) * 3
  const c = (ix ? ix[t * 3 + 2] : t * 3 + 2) * 3
  const j = t * 6
  for (let k = 0; k < 3; k++) {
    ti.boxes[j + k] = Math.min(P[a + k], P[b + k], P[c + k])
    ti.boxes[j + 3 + k] = Math.max(P[a + k], P[b + k], P[c + k])
  }
}
function advance(geo: BufferGeometry, ti: TriIndex, deadline: number, clock: () => number): boolean {
  const total = blockCount(ti.triangles)
  while (ti.builtBlocks < total) {
    const block = ti.builtBlocks
    const t1 = Math.min(ti.triangles, (block + 1) * TRI_BLOCK)
    for (let t = block * TRI_BLOCK; t < t1; t++) boxTriangle(geo, ti, t)
    boxBlock(ti, block)
    ti.builtBlocks++
    if (deadline !== Infinity && clock() >= deadline) break
  }
  return ti.builtBlocks === total
}
function start(geo: BufferGeometry, store: WeakMap<object, TriIndex> = cache): TriIndex {
  const pos = geo.attributes.position
  const triangles = trianglesOf(geo)
  const ti: TriIndex = {
    position: pos,
    positionVersion: (pos as BufferAttribute).version,
    index: geo.index || null,
    indexVersion: geo.index ? geo.index.version : 0,
    triangles,
    boxes: new Float64Array(triangles * 6),
    blocks: new Float64Array(blockCount(triangles) * 6),
    builtBlocks: 0,
  }
  store.set(geo, ti)
  return ti
}

/** The index of a geometry (built now if it is not there or the positions changed), or undefined for a layout it does not cover. */
export function triIndexOf(geo: BufferGeometry): TriIndex | undefined {
  if (!supports(geo)) return undefined
  let ti = cache.get(geo)
  if (!ti || !isCurrent(geo, ti)) ti = start(geo)
  advance(geo, ti, Infinity, performance.now.bind(performance))
  return ti
}

/** Builds the index of a geometry a slice at a time; true once it is complete and current. */
export function warmTriIndex(geo: BufferGeometry, deadline: number, clock: () => number = performance.now.bind(performance)): boolean {
  if (!supports(geo)) return true
  let ti = cache.get(geo)
  if (!ti || !isCurrent(geo, ti)) ti = start(geo)
  return advance(geo, ti, deadline, clock)
}

/** Keeps the index of the result of a cut: `boxes` are the boxes of its triangles in order. */
export function storeTriIndex(geo: BufferGeometry, boxes: Float64Array): void {
  const ti = start(geo)
  ti.boxes = boxes
  const total = blockCount(ti.triangles)
  for (let b = 0; b < total; b++) boxBlock(ti, b)
  ti.builtBlocks = total
}

/** Before moving vertices of a non-indexed geometry: its index when it is complete and current (pass it to `touchTriIndex` after). */
export function liveTriIndex(geo: BufferGeometry): TriIndex | undefined {
  if (geo.index || !supports(geo)) return undefined
  const ti = cache.get(geo)
  return ti && isCurrent(geo, ti) && ti.builtBlocks === blockCount(ti.triangles) ? ti : undefined
}

/** After moving `vertices` of a non-indexed geometry and flagging its positions: only their triangles are measured again. */
export function touchTriIndex(geo: BufferGeometry, ti: TriIndex, vertices: number[]): void {
  if (ti.positionVersion + 1 !== (geo.attributes.position as BufferAttribute).version) return
  const blocks = new Set<number>()
  for (const v of vertices) {
    const t = Math.floor(v / 3)
    if (t >= ti.triangles) continue
    boxTriangle(geo, ti, t)
    blocks.add(Math.floor(t / TRI_BLOCK))
  }
  blocks.forEach((b) => boxBlock(ti, b))
  ti.positionVersion = (geo.attributes.position as BufferAttribute).version
}

/** The box of every vertex of a non-indexed geometry from its complete, current index (one pass over the blocks); undefined when it cannot be taken from there. */
export function boundsFromIndex(geo: BufferGeometry): { box: Float64Array; version: number } | undefined {
  if (geo.index || !supports(geo)) return undefined
  const ti = cache.get(geo)
  if (!ti || !isCurrent(geo, ti) || ti.builtBlocks !== blockCount(ti.triangles) || !ti.triangles || geo.attributes.position.count !== ti.triangles * 3) return undefined
  const box = new Float64Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity])
  for (let b = 0, n = blockCount(ti.triangles); b < n; b++)
    for (let k = 0; k < 3; k++) {
      box[k] = Math.min(box[k]!, ti.blocks[b * 6 + k]!)
      box[3 + k] = Math.max(box[3 + k]!, ti.blocks[b * 6 + 3 + k]!)
    }
  return { box, version: ti.positionVersion }
}

/**
 * The rays keep their own indexes: an index in the shared cache changes the path the cut, the dent and the bounds take (`liveTriIndex`,
 * `boundsFromIndex`), and a ray must not change what the vehicle looks like.
 */
const rayCache = new WeakMap<object, TriIndex>()
function rayIndexOf(geo: BufferGeometry): TriIndex | undefined {
  const shared = cache.get(geo)
  if (shared && isCurrent(geo, shared) && shared.builtBlocks === blockCount(shared.triangles)) return shared
  let ti = rayCache.get(geo)
  if (!ti || !isCurrent(geo, ti)) ti = start(geo, rayCache)
  advance(geo, ti, Infinity, performance.now.bind(performance))
  return ti
}

/** Blocks in a group: the second level a ray reads before the blocks of a mesh of thousands of triangles (a body shell), so a ray that misses it reads a few boxes, not every block. */
const GROUP_BLOCKS = 16
type GroupLevel = { positionVersion: number; blocks: number; boxes: Float64Array }
const groupLevels = new WeakMap<TriIndex, GroupLevel>()

/**
 * The boxes of the groups of `GROUP_BLOCKS` blocks of a complete index, kept while its positions stay the ones they were measured on (a dent measures its triangles again and
 * moves `positionVersion`); undefined for a mesh of a few blocks, which a flat read serves.
 */
function groupBoxesOf(ti: TriIndex): Float64Array | undefined {
  const blocks = blockCount(ti.triangles)
  if (blocks <= GROUP_BLOCKS * 2) return undefined
  const kept = groupLevels.get(ti)
  if (kept && kept.positionVersion === ti.positionVersion && kept.blocks === blocks) return kept.boxes
  const groups = Math.ceil(blocks / GROUP_BLOCKS)
  const boxes = new Float64Array(groups * 6)
  for (let g = 0; g < groups; g++) {
    const o = g * 6
    for (let k = 0; k < 3; k++) {
      boxes[o + k] = Infinity
      boxes[o + 3 + k] = -Infinity
    }
    const end = Math.min(blocks, (g + 1) * GROUP_BLOCKS)
    for (let b = g * GROUP_BLOCKS; b < end; b++) {
      for (let k = 0; k < 3; k++) {
        if (ti.blocks[b * 6 + k]! < boxes[o + k]!) boxes[o + k] = ti.blocks[b * 6 + k]!
        if (ti.blocks[b * 6 + 3 + k]! > boxes[o + 3 + k]!) boxes[o + 3 + k] = ti.blocks[b * 6 + 3 + k]!
      }
    }
  }
  groupLevels.set(ti, { positionVersion: ti.positionVersion, blocks, boxes })
  return boxes
}

/** One hit of `raycastIndexed`: the fields of a three.js intersection the vehicle code reads. */
export type IndexedHit = {
  distance: number
  point: Vector3
  object: Object3D
  face: { a: number; b: number; c: number; normal: Vector3; materialIndex: number }
  faceIndex: number
}

/** Slack on a block's box, metres: a hit on its very edge is not lost to rounding. */
const BLOCK_SLACK = 1e-6
/** Slack on the stretch of a ray that counts (relative, and metres): a hit at `far` itself is not lost to rounding. */
const REACH_SLACK = 1e-6

/** What the rays read through the index, counted where a caller asks (`raycastMeshesLikeThree`): the boxes tried (a group, a block, a triangle) and the triangles tested. */
export type RayReadCounts = { boxes: number; triangles: number }

type RayScratch = { inverse: Matrix4; local: Ray; box: Box3; a: Vector3; b: Vector3; c: Vector3; point: Vector3; world: Vector3; sphere: Sphere; counts: RayReadCounts | undefined }
const scratch = new WeakMap<object, RayScratch>()
function scratchOf(THREE: Three): RayScratch {
  let s = scratch.get(THREE)
  if (!s) {
    s = {
      inverse: new THREE.Matrix4(),
      local: new THREE.Ray(),
      box: new THREE.Box3(),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      c: new THREE.Vector3(),
      point: new THREE.Vector3(),
      world: new THREE.Vector3(),
      sphere: new THREE.Sphere(),
      counts: undefined,
    }
    scratch.set(THREE, s)
  }
  return s
}

/** The meshes `Mesh.raycast` of three.js would answer the same way as the index: its own raycast, one material, positions only, no skin or morph. */
function indexable(THREE: Three, object: Object3D): boolean {
  const mesh = object as Mesh & { isSkinnedMesh?: boolean; isInstancedMesh?: boolean; isBatchedMesh?: boolean }
  const geo = mesh.geometry
  // a mesh with a raycast of its own (a decal that rays pass through) answers for itself
  if (mesh.raycast !== THREE.Mesh.prototype.raycast) return false
  if (!mesh.isMesh || mesh.isSkinnedMesh || mesh.isInstancedMesh || mesh.isBatchedMesh || !geo || !geo.isBufferGeometry) return false
  if (!mesh.material || Array.isArray(mesh.material)) return false
  if (geo.morphAttributes && geo.morphAttributes.position && geo.morphAttributes.position.length) return false
  return supports(geo)
}

function raycastMesh(THREE: Three, raycaster: Raycaster, mesh: Mesh, out: IndexedHit[]): void {
  const geo = mesh.geometry
  const s = scratchOf(THREE)
  if (geo.boundingSphere === null) geo.computeBoundingSphere()
  s.sphere.copy(geo.boundingSphere!).applyMatrix4(mesh.matrixWorld)
  if (!raycaster.ray.intersectsSphere(s.sphere)) return
  s.inverse.copy(mesh.matrixWorld).invert()
  s.local.copy(raycaster.ray).applyMatrix4(s.inverse)
  intersectTriangles(THREE, raycaster, mesh, out)
}

/** The triangles of `mesh` the ray in mesh space (`scratch.local`) crosses, read through the index, in the order and with the test of three.js. */
function intersectTriangles(THREE: Three, raycaster: Raycaster, mesh: Mesh, out: IndexedHit[], only?: Uint32Array): void {
  const geo = mesh.geometry
  const s = scratchOf(THREE)
  const ti = rayIndexOf(geo)
  if (!ti) return
  const material = mesh.material as Material
  const back = material.side === THREE.BackSide
  const cull = material.side === THREE.FrontSide
  const P = geo.attributes.position
  const ix = geo.index
  const count = ix ? ix.count : P.count
  const first = Math.max(0, geo.drawRange.start)
  const last = Math.min(count, geo.drawRange.start + geo.drawRange.count)
  const t0 = Math.ceil(first / 3)
  const t1 = Math.floor(last / 3)
  const B = ti.boxes
  const K = ti.blocks
  // how far along it the ray counts, in mesh space: a hit past `far` is thrown away below, so a box the ray only enters past it holds no hit. A short
  // ray (the step of a puff of smoke, a hand's reach) reads the triangles by its own stretch, not those along the whole line it lies on.
  let reachSq = Infinity
  if (Number.isFinite(raycaster.far)) {
    s.world.copy(raycaster.ray.direction).multiplyScalar(raycaster.far).add(raycaster.ray.origin).applyMatrix4(s.inverse)
    const reach = s.local.origin.distanceTo(s.world) * (1 + REACH_SLACK) + REACH_SLACK
    reachSq = reach * reach
  }
  const counts = s.counts
  const crosses = (): boolean => {
    if (counts) counts.boxes++
    if (reachSq === Infinity) return s.local.intersectsBox(s.box)
    if (s.box.containsPoint(s.local.origin)) return true
    return s.local.intersectBox(s.box, s.point) !== null && s.local.origin.distanceToSquared(s.point) <= reachSq
  }
  const test = (t: number): void => {
    const j = t * 6
    s.box.min.set(B[j]! - BLOCK_SLACK, B[j + 1]! - BLOCK_SLACK, B[j + 2]! - BLOCK_SLACK)
    s.box.max.set(B[j + 3]! + BLOCK_SLACK, B[j + 4]! + BLOCK_SLACK, B[j + 5]! + BLOCK_SLACK)
    if (!crosses()) return
    if (counts) counts.triangles++
    const a = ix ? ix.getX(t * 3) : t * 3
    const b = ix ? ix.getX(t * 3 + 1) : t * 3 + 1
    const c = ix ? ix.getX(t * 3 + 2) : t * 3 + 2
    s.a.fromBufferAttribute(P, a)
    s.b.fromBufferAttribute(P, b)
    s.c.fromBufferAttribute(P, c)
    // the same triangle test and order as Mesh.raycast of three.js
    const hit = back ? s.local.intersectTriangle(s.c, s.b, s.a, true, s.point) : s.local.intersectTriangle(s.a, s.b, s.c, cull, s.point)
    if (hit === null) return
    s.world.copy(s.point).applyMatrix4(mesh.matrixWorld)
    const distance = raycaster.ray.origin.distanceTo(s.world)
    if (distance < raycaster.near || distance > raycaster.far) return
    const normal = new THREE.Vector3()
    THREE.Triangle.getNormal(s.a, s.b, s.c, normal)
    out.push({ distance, point: s.world.clone(), object: mesh, face: { a, b, c, normal, materialIndex: 0 }, faceIndex: Math.floor(t) })
  }
  if (only) {
    for (const t of only) if (t >= t0 && t < t1) test(t)
    return
  }
  const G = groupBoxesOf(ti)
  const firstBlock = Math.floor(t0 / TRI_BLOCK)
  const blockEnd = Math.ceil(t1 / TRI_BLOCK)
  const readBlock = (blk: number): void => {
    const o = blk * 6
    s.box.min.set(K[o]! - BLOCK_SLACK, K[o + 1]! - BLOCK_SLACK, K[o + 2]! - BLOCK_SLACK)
    s.box.max.set(K[o + 3]! + BLOCK_SLACK, K[o + 4]! + BLOCK_SLACK, K[o + 5]! + BLOCK_SLACK)
    if (!crosses()) return
    const end = Math.min(t1, (blk + 1) * TRI_BLOCK)
    for (let t = Math.max(t0, blk * TRI_BLOCK); t < end; t++) test(t)
  }
  if (!G) {
    for (let blk = firstBlock; blk < blockEnd; blk++) readBlock(blk)
    return
  }
  // a group no ray reaches holds no block it reaches: the groups in the order of the blocks, so the hits come in the order the flat read gives
  for (let g = Math.floor(firstBlock / GROUP_BLOCKS); g * GROUP_BLOCKS < blockEnd; g++) {
    const o = g * 6
    s.box.min.set(G[o]! - BLOCK_SLACK, G[o + 1]! - BLOCK_SLACK, G[o + 2]! - BLOCK_SLACK)
    s.box.max.set(G[o + 3]! + BLOCK_SLACK, G[o + 4]! + BLOCK_SLACK, G[o + 5]! + BLOCK_SLACK)
    if (!crosses()) continue
    const last = Math.min(blockEnd, (g + 1) * GROUP_BLOCKS)
    for (let blk = Math.max(firstBlock, g * GROUP_BLOCKS); blk < last; blk++) readBlock(blk)
  }
}

function collect(THREE: Three, raycaster: Raycaster, object: Object3D, recursive: boolean, out: IndexedHit[]): void {
  if (object.layers.test(raycaster.layers)) {
    if (indexable(THREE, object)) raycastMesh(THREE, raycaster, object as Mesh, out)
    // three.js adds its own intersections (a sprite's has no face)
    else object.raycast(raycaster, out as unknown as Intersection[])
  }
  if (recursive) for (const child of object.children) collect(THREE, raycaster, child, true, out)
}

/**
 * The early outs of `Mesh.raycast` of three.js r160, the same tests on the same numbers: the bounding sphere (stale or not) within near..far,
 * then the bounding box when the geometry has one. A box left over from before a dent rejects a ray in three.js, so it rejects it here too.
 */
function passesThreePrologue(THREE: Three, raycaster: Raycaster, mesh: Mesh): boolean {
  const geo = mesh.geometry
  const s = scratchOf(THREE)
  if (geo.boundingSphere === null) geo.computeBoundingSphere()
  s.sphere.copy(geo.boundingSphere!).applyMatrix4(mesh.matrixWorld)
  s.local.copy(raycaster.ray).recast(raycaster.near)
  if (!s.sphere.containsPoint(s.local.origin)) {
    if (s.local.intersectSphere(s.sphere, s.point) === null) return false
    if (s.local.origin.distanceToSquared(s.point) > (raycaster.far - raycaster.near) ** 2) return false
  }
  s.inverse.copy(mesh.matrixWorld).invert()
  s.local.copy(raycaster.ray).applyMatrix4(s.inverse)
  return geo.boundingBox === null || s.local.intersectsBox(geo.boundingBox)
}

/** The draw range walks whole triangles from a triangle boundary (three.js steps by 3 from `start`, the index walks triangles). */
function alignedRange(mesh: Mesh): boolean {
  const geo = mesh.geometry
  const count = geo.index ? geo.index.count : geo.attributes.position.count
  const first = Math.max(0, geo.drawRange.start)
  const last = Math.min(count, geo.drawRange.start + geo.drawRange.count)
  return first % 3 === 0 && (last <= first || (last - first) % 3 === 0)
}

/**
 * `raycaster.intersectObjects(objects, false)` of three.js r160, hit for hit (same point, distance, face, object and order), for a list of
 * meshes: the same early outs as `Mesh.raycast` (`passesThreePrologue`) and then the triangles through the index. What the index does not
 * cover (skinned, morphed, several materials, a raycast of its own, a draw range off a triangle boundary) goes through its own `raycast`.
 * `counts`, when given, adds up what the ray read through the index.
 */
export function raycastMeshesLikeThree(THREE: Three, raycaster: Raycaster, objects: readonly Object3D[], count = objects.length, counts?: RayReadCounts): IndexedHit[] {
  const out: IndexedHit[] = []
  scratchOf(THREE).counts = counts
  // the first `count` of `objects`: a caller that asks ray after ray keeps one list and says how much of it this ray reads
  for (let at = 0; at < count; at++) {
    const object = objects[at]!
    if (!object.layers.test(raycaster.layers)) continue
    if (!indexable(THREE, object) || !alignedRange(object as Mesh)) object.raycast(raycaster, out as unknown as Intersection[])
    else if (passesThreePrologue(THREE, raycaster, object as Mesh)) intersectTriangles(THREE, raycaster, object as Mesh, out)
  }
  scratchOf(THREE).counts = undefined
  out.sort((x, y) => x.distance - y.distance)
  return out
}

/**
 * `raycaster.intersectObjects(objects, recursive)` of three.js, answered through the triangle index of each mesh: the ray visits the blocks and
 * triangles whose box it crosses instead of every triangle of a heavy body, with the same triangle test, so the hits are the same.
 * Meshes the index does not cover (skinned, morphed, several materials) and other objects go through their own `raycast`.
 */
export function raycastIndexed(THREE: Three, raycaster: Raycaster, objects: readonly Object3D[], recursive = false): IndexedHit[] {
  const out: IndexedHit[] = []
  for (const object of objects) collect(THREE, raycaster, object, recursive, out)
  out.sort((x, y) => x.distance - y.distance)
  return out
}

/**
 * The triangles of `mesh` whose box reaches the slab `x0 <= x <= x1` of mesh space, in index order: a set of rays that all stay in that slab
 * (`raycastSlab`) only needs to test these. Undefined when the mesh is not one the index answers for (`raycastSlab` then asks three.js).
 */
export function trianglesInSlab(THREE: Three, mesh: Mesh, x0: number, x1: number): Uint32Array | undefined {
  if (!indexable(THREE, mesh) || !alignedRange(mesh)) return undefined
  const ti = rayIndexOf(mesh.geometry)
  if (!ti) return undefined
  const B = ti.boxes
  const picked: number[] = []
  for (let t = 0; t < ti.triangles; t++) if (B[t * 6]! - BLOCK_SLACK <= x1 && B[t * 6 + 3]! + BLOCK_SLACK >= x0) picked.push(t)
  return Uint32Array.from(picked)
}

/** `raycaster.intersectObject(mesh, false)` of three.js, hit for hit, for a ray that stays in the slab `triangles` came from (`trianglesInSlab`). */
export function raycastSlab(THREE: Three, raycaster: Raycaster, mesh: Mesh, triangles: Uint32Array | undefined): IndexedHit[] {
  if (!triangles) return raycastMeshesLikeThree(THREE, raycaster, [mesh])
  const out: IndexedHit[] = []
  if (mesh.layers.test(raycaster.layers) && passesThreePrologue(THREE, raycaster, mesh)) intersectTriangles(THREE, raycaster, mesh, out, triangles)
  out.sort((x, y) => x.distance - y.distance)
  return out
}
