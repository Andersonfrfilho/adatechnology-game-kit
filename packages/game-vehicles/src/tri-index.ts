/** Boxes of the triangles of a geometry, grouped in blocks, so a region query visits the few triangles near it instead of every one. */
import type { BufferAttribute, BufferGeometry, Intersection, InterleavedBufferAttribute, Material, Matrix4, Mesh, Object3D, Ray, Raycaster, Sphere, THREE_NS, Vector3 } from './three-types'

type Three = typeof THREE_NS

export const TRI_BLOCK = 32
/** Triangles under a box inside a block: a ray that crosses a block reads its few sub-boxes, then the triangles of the ones it crosses, not the box of every triangle. */
const TRI_SUB = 4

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
  /** the same for each run of `TRI_SUB` triangles, kept with the block that holds it */
  subs: Float64Array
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
function boxBlock(ti: Pick<TriIndex, 'triangles' | 'boxes' | 'blocks' | 'subs'>, block: number): void {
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
  const S = ti.subs
  for (let sub = t0 / TRI_SUB; sub * TRI_SUB < t1; sub++) {
    const q = sub * 6
    for (let k = 0; k < 3; k++) {
      S[q + k] = Infinity
      S[q + 3 + k] = -Infinity
    }
    for (let t = sub * TRI_SUB, end = Math.min(t1, (sub + 1) * TRI_SUB); t < end; t++) {
      const j = t * 6
      for (let k = 0; k < 3; k++) {
        if (B[j + k]! < S[q + k]!) S[q + k] = B[j + k]!
        if (B[j + 3 + k]! > S[q + 3 + k]!) S[q + 3 + k] = B[j + 3 + k]!
      }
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
function start(geo: BufferGeometry, store: WeakMap<object, TriIndex> = cache, built?: BuiltTriIndex): TriIndex {
  const pos = geo.attributes.position
  const triangles = trianglesOf(geo)
  const ti: TriIndex = {
    position: pos,
    positionVersion: (pos as BufferAttribute).version,
    index: geo.index || null,
    indexVersion: geo.index ? geo.index.version : 0,
    triangles,
    boxes: built ? built.boxes : new Float64Array(triangles * 6),
    blocks: built ? built.blocks : new Float64Array(blockCount(triangles) * 6),
    subs: built ? built.subs : new Float64Array(Math.ceil(triangles / TRI_SUB) * 6),
    builtBlocks: built ? blockCount(triangles) : 0,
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

/** The boxes of a geometry's triangles with the blocks and sub-boxes over them: what a cut's result holds when it was made off the main thread. */
export type BuiltTriIndex = { readonly boxes: Float64Array; readonly blocks: Float64Array; readonly subs: Float64Array }

/** The blocks and sub-boxes of the boxes of a geometry's triangles (a pure function of the numbers: the same `storeTriIndex` makes). */
export function triBlocksOf(boxes: Float64Array): BuiltTriIndex {
  const triangles = boxes.length / 6
  const ti = { triangles, boxes, blocks: new Float64Array(blockCount(triangles) * 6), subs: new Float64Array(Math.ceil(triangles / TRI_SUB) * 6) }
  for (let b = 0, total = blockCount(triangles); b < total; b++) boxBlock(ti, b)
  return { boxes, blocks: ti.blocks, subs: ti.subs }
}

/** Keeps the index of the result of a cut: `boxes` are the boxes of its triangles in order; `built`, those boxes with their blocks already made (`triBlocksOf`). */
export function storeTriIndex(geo: BufferGeometry, boxes: Float64Array, built?: BuiltTriIndex): void {
  if (built) {
    start(geo, cache, built)
    return
  }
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

/** The complete, current index of a geometry a ray already has (the shared one or the rays' own), without building one: undefined when there is none. */
export function builtRayIndex(geo: BufferGeometry): TriIndex | undefined {
  for (const store of [cache, rayCache]) {
    const ti = store.get(geo)
    if (ti && isCurrent(geo, ti) && ti.builtBlocks === blockCount(ti.triangles)) return ti
  }
  return undefined
}

/** Children of a node of the block tree: a ray that crosses a node reads this many boxes below it. */
const BLOCK_FANOUT = 8
/** The levels of boxes a ray reads above the blocks of a mesh, the widest first: `levels[0]` holds boxes of `BLOCK_FANOUT` blocks, each level above holds boxes of `BLOCK_FANOUT` of the one below, and the last holds one box. */
type BlockTree = { positionVersion: number; blocks: number; levels: Float64Array[] }
const blockTrees = new WeakMap<TriIndex, BlockTree>()

/**
 * The block tree of a complete index, kept while its positions stay the ones they were measured on (a dent measures its triangles again and moves
 * `positionVersion`); no levels for a mesh of one block. A ray that misses a box misses every block under it, so the shell of a body (a thousand
 * blocks) is read through a few boxes per level instead of a box per group of blocks.
 */
function blockTreeOf(ti: TriIndex): Float64Array[] {
  const blocks = blockCount(ti.triangles)
  const kept = blockTrees.get(ti)
  if (kept && kept.positionVersion === ti.positionVersion && kept.blocks === blocks) return kept.levels
  const levels: Float64Array[] = []
  let below = ti.blocks
  let count = blocks
  while (count > 1) {
    const nodes = Math.ceil(count / BLOCK_FANOUT)
    const boxes = new Float64Array(nodes * 6)
    for (let n = 0; n < nodes; n++) {
      const o = n * 6
      for (let k = 0; k < 3; k++) {
        boxes[o + k] = Infinity
        boxes[o + 3 + k] = -Infinity
      }
      const end = Math.min(count, (n + 1) * BLOCK_FANOUT)
      for (let c = n * BLOCK_FANOUT; c < end; c++) {
        for (let k = 0; k < 3; k++) {
          if (below[c * 6 + k]! < boxes[o + k]!) boxes[o + k] = below[c * 6 + k]!
          if (below[c * 6 + 3 + k]! > boxes[o + 3 + k]!) boxes[o + 3 + k] = below[c * 6 + 3 + k]!
        }
      }
    }
    levels.push(boxes)
    below = boxes
    count = nodes
  }
  blockTrees.set(ti, { positionVersion: ti.positionVersion, blocks, levels })
  return levels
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

/** What the rays read through the index, counted where a caller asks (`raycastMeshesLikeThree`): the boxes tried (a node of the block tree, a block, a run of triangles, a triangle) and the triangles tested. */
export type RayReadCounts = { boxes: number; triangles: number }

type RayScratch = { inverse: Matrix4; local: Ray; a: Vector3; b: Vector3; c: Vector3; point: Vector3; world: Vector3; sphere: Sphere; counts: RayReadCounts | undefined }
const scratch = new WeakMap<object, RayScratch>()
function scratchOf(THREE: Three): RayScratch {
  let s = scratch.get(THREE)
  if (!s) {
    s = {
      inverse: new THREE.Matrix4(),
      local: new THREE.Ray(),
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
export function indexable(THREE: Three, object: Object3D): boolean {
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

/** The ray in mesh space the boxes are read against, in plain numbers: `crossesBox` runs per box, so it reads no `Vector3` and builds no `Box3`. */
const aim = { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 0, invX: 0, invY: 0, invZ: 0, reachSq: Infinity }

function aimRay(ray: Ray, reachSq: number): void {
  aim.ox = ray.origin.x
  aim.oy = ray.origin.y
  aim.oz = ray.origin.z
  aim.dx = ray.direction.x
  aim.dy = ray.direction.y
  aim.dz = ray.direction.z
  aim.invX = 1 / aim.dx
  aim.invY = 1 / aim.dy
  aim.invZ = 1 / aim.dz
  aim.reachSq = reachSq
}

/**
 * Whether the aimed ray reaches the box at `o` of `boxes` grown by `BLOCK_SLACK`: `Box3.containsPoint`, `Ray.intersectBox` and
 * `Vector3.distanceToSquared` of three.js r160 written out on the same numbers in the same order, so every box answers as it did through them.
 */
function crossesBox(boxes: Float64Array, o: number): boolean {
  const minX = boxes[o]! - BLOCK_SLACK
  const minY = boxes[o + 1]! - BLOCK_SLACK
  const minZ = boxes[o + 2]! - BLOCK_SLACK
  const maxX = boxes[o + 3]! + BLOCK_SLACK
  const maxY = boxes[o + 4]! + BLOCK_SLACK
  const maxZ = boxes[o + 5]! + BLOCK_SLACK
  const { ox, oy, oz, invX, invY, invZ, reachSq } = aim
  const hasReach = reachSq !== Infinity
  if (hasReach && !(ox < minX || ox > maxX || oy < minY || oy > maxY || oz < minZ || oz > maxZ)) return true
  let tmin = invX >= 0 ? (minX - ox) * invX : (maxX - ox) * invX
  let tmax = invX >= 0 ? (maxX - ox) * invX : (minX - ox) * invX
  const tymin = invY >= 0 ? (minY - oy) * invY : (maxY - oy) * invY
  const tymax = invY >= 0 ? (maxY - oy) * invY : (minY - oy) * invY
  if (tmin > tymax || tymin > tmax) return false
  if (tymin > tmin || Number.isNaN(tmin)) tmin = tymin
  if (tymax < tmax || Number.isNaN(tmax)) tmax = tymax
  const tzmin = invZ >= 0 ? (minZ - oz) * invZ : (maxZ - oz) * invZ
  const tzmax = invZ >= 0 ? (maxZ - oz) * invZ : (minZ - oz) * invZ
  if (tmin > tzmax || tzmin > tmax) return false
  if (tzmin > tmin || tmin !== tmin) tmin = tzmin
  if (tzmax < tmax || tmax !== tmax) tmax = tzmax
  if (tmax < 0) return false
  if (!hasReach) return true
  const t = tmin >= 0 ? tmin : tmax
  const ex = ox - (ox + aim.dx * t)
  const ey = oy - (oy + aim.dy * t)
  const ez = oz - (oz + aim.dz * t)
  return ex * ex + ey * ey + ez * ez <= reachSq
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
  const S = ti.subs
  // how far along it the ray counts, in mesh space: a hit past `far` is thrown away below, so a box the ray only enters past it holds no hit. A short
  // ray (the step of a puff of smoke, a hand's reach) reads the triangles by its own stretch, not those along the whole line it lies on.
  let reachSq = Infinity
  if (Number.isFinite(raycaster.far)) {
    s.world.copy(raycaster.ray.direction).multiplyScalar(raycaster.far).add(raycaster.ray.origin).applyMatrix4(s.inverse)
    const reach = s.local.origin.distanceTo(s.world) * (1 + REACH_SLACK) + REACH_SLACK
    reachSq = reach * reach
  }
  const counts = s.counts
  aimRay(s.local, reachSq)
  const test = (t: number): void => {
    if (counts) counts.boxes++
    if (!crossesBox(B, t * 6)) return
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
  const levels = blockTreeOf(ti)
  const firstBlock = Math.floor(t0 / TRI_BLOCK)
  const blockEnd = Math.ceil(t1 / TRI_BLOCK)
  const readBlock = (blk: number): void => {
    if (counts) counts.boxes++
    if (!crossesBox(K, blk * 6)) return
    const end = Math.min(t1, (blk + 1) * TRI_BLOCK)
    for (let sub = Math.floor(Math.max(t0, blk * TRI_BLOCK) / TRI_SUB); sub * TRI_SUB < end; sub++) {
      if (counts) counts.boxes++
      if (!crossesBox(S, sub * 6)) continue
      for (let t = Math.max(t0, sub * TRI_SUB), last = Math.min(end, (sub + 1) * TRI_SUB); t < last; t++) test(t)
    }
  }
  // a node no ray reaches holds no block it reaches; its children in the order of the blocks, so the hits come in the order a flat read gives
  const readNode = (level: number, node: number): void => {
    if (counts) counts.boxes++
    if (!crossesBox(levels[level]!, node * 6)) return
    const span = BLOCK_FANOUT ** level
    const end = Math.min((node + 1) * BLOCK_FANOUT, Math.ceil(blockEnd / span))
    for (let child = Math.max(node * BLOCK_FANOUT, Math.floor(firstBlock / span)); child < end; child++) {
      if (level === 0) readBlock(child)
      else readNode(level - 1, child)
    }
  }
  if (!levels.length) {
    for (let blk = firstBlock; blk < blockEnd; blk++) readBlock(blk)
    return
  }
  const top = levels.length - 1
  const topSpan = BLOCK_FANOUT ** (top + 1)
  for (let node = Math.floor(firstBlock / topSpan); node * topSpan < blockEnd; node++) readNode(top, node)
}

function collect(THREE: Three, raycaster: Raycaster, object: Object3D, recursive: boolean, out: IndexedHit[]): void {
  if (object.layers.test(raycaster.layers)) {
    if (indexable(THREE, object)) raycastMesh(THREE, raycaster, object as Mesh, out)
    // three.js adds its own intersections (a sprite's has no face)
    else object.raycast(raycaster, out as unknown as Intersection[])
  }
  if (recursive) for (const child of object.children) collect(THREE, raycaster, child, true, out)
}

/** What `Mesh.raycast` works out per mesh before the triangles, for the matrix and bounding sphere it was worked out from: the world sphere and the inverse. */
type Preamble = { matrix: Float64Array; source: Sphere | null; sourceNums: Float64Array; sphere: Float64Array; inverse: Float64Array }
const preambles = new WeakMap<Mesh, Preamble>()

/**
 * The preamble of `mesh`, worked out again only when its world matrix or its geometry's bounding sphere differs in any number from the one it
 * was worked out from: the rays of a pass read the same still meshes over and over, and the same numbers give the same sphere and inverse.
 */
function preambleOf(THREE: Three, mesh: Mesh, source: Sphere): Preamble {
  const e = mesh.matrixWorld.elements
  let kept = preambles.get(mesh)
  if (kept && kept.source === source && sameNumbers(kept, e, source)) return kept
  if (!kept) {
    kept = { matrix: new Float64Array(16), source: null, sourceNums: new Float64Array(4), sphere: new Float64Array(4), inverse: new Float64Array(16) }
    preambles.set(mesh, kept)
  }
  const s = scratchOf(THREE)
  s.sphere.copy(source).applyMatrix4(mesh.matrixWorld)
  s.inverse.copy(mesh.matrixWorld).invert()
  kept.matrix.set(e)
  kept.source = source
  kept.sourceNums[0] = source.center.x
  kept.sourceNums[1] = source.center.y
  kept.sourceNums[2] = source.center.z
  kept.sourceNums[3] = source.radius
  kept.sphere[0] = s.sphere.center.x
  kept.sphere[1] = s.sphere.center.y
  kept.sphere[2] = s.sphere.center.z
  kept.sphere[3] = s.sphere.radius
  kept.inverse.set(s.inverse.elements)
  return kept
}

// `Object.is`, not `===`: a -0 where a 0 was turns the inverse's signs, and with them the sides a box is read from
function sameNumbers(kept: Preamble, e: ArrayLike<number>, source: Sphere): boolean {
  const n = kept.sourceNums
  if (!Object.is(n[0], source.center.x) || !Object.is(n[1], source.center.y) || !Object.is(n[2], source.center.z) || !Object.is(n[3], source.radius)) return false
  const m = kept.matrix
  for (let k = 0; k < 16; k++) if (!Object.is(m[k], e[k])) return false
  return true
}

/**
 * The early outs of `Mesh.raycast` of three.js r160, the same tests on the same numbers: the bounding sphere (stale or not) within near..far,
 * then the bounding box when the geometry has one. A box left over from before a dent rejects a ray in three.js, so it rejects it here too.
 */
function passesThreePrologue(THREE: Three, raycaster: Raycaster, mesh: Mesh): boolean {
  const geo = mesh.geometry
  const s = scratchOf(THREE)
  if (geo.boundingSphere === null) geo.computeBoundingSphere()
  const kept = preambleOf(THREE, mesh, geo.boundingSphere!)
  s.sphere.center.set(kept.sphere[0]!, kept.sphere[1]!, kept.sphere[2]!)
  s.sphere.radius = kept.sphere[3]!
  s.local.copy(raycaster.ray).recast(raycaster.near)
  if (!s.sphere.containsPoint(s.local.origin)) {
    if (s.local.intersectSphere(s.sphere, s.point) === null) return false
    if (s.local.origin.distanceToSquared(s.point) > (raycaster.far - raycaster.near) ** 2) return false
  }
  s.inverse.fromArray(kept.inverse)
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
