import { skinning } from '@adatechnology/game-characters'
import { discardObject3D, markShared } from '@adatechnology/game-shapes-three'

import type { SoftTissueMotion } from '../mannequin/soft-tissue'
import type { THREE_NS, Three } from '../three'
import type { BakedMannequin } from './bake'

const { BONE_FLOATS, BONE_TEXELS } = skinning

/**
 * Every body of one kind drawn on the GPU in one call per surface and level of detail (spec of the hordes, 2026-12-20): the baked mannequin (`bake.ts`) as an instanced geometry per level
 * (the same attributes, each level its own index: `lod.ts`), and a float texture with a row per body and three texels per bone (the bones `packBones` writes). Each level draws the rows a
 * per-instance attribute lists (`gRow`); the vertex shader reads its body's row, sums its four bones by weight and moves the vertex and its normal; the rest is three's own lit material (the
 * same `MeshStandardMaterial` the rich mannequin draws with, its colour per vertex). A second texture, a texel a row, holds the body's secondary motion (bounce and sway), which moves the skin
 * before the skinning. The CPU writes the bones and the motion coefficients: no skinning, no matrices of 113 pieces.
 *
 * A body's level is chosen at `commit` by its distance to the view (`LEVEL_DISTANCES`), with a band of `LEVEL_HYSTERESIS` around each threshold so a body at the edge does not flip
 * between two levels; a still body (a corpse on the floor: `setStill`) takes one level less, and only the `fullBudget` nearest of the bodies in the full level's range keep it, the
 * others the next level (`budgetFullLevel`: the crowd counts every batch together, a body that has it keeps it while it is among the nearest `budget + band`). Only the rows written since the last upload go up, once per frame, before the first level draws: one `texSubImage2D` over the rows `[first, last]` that changed among
 * the drawn ones (three r160 uploads a `DataTexture` whole: its `addUpdateRange` is for buffer attributes only); nothing when no body moved. The batch is invisible to rays (`raycast`
 * does nothing: its geometry sits at the body's rest at the origin) and each level is culled by a sphere around its bodies' places, made again on each commit.
 */

/** The radius around a body's place that holds its mesh in any pose (arms up, a fall, a lunge), in metres. */
const BODY_REACH = 1.6

/**
 * The distances (metres from the view) past which a body takes the next level: the full mesh up to 8 m (its face and hands seen), the fingers merged up to 20 m, the far mesh up to 50 m,
 * past it the fewest triangles (a few pixels tall).
 */
export const LEVEL_DISTANCES: readonly number[] = [8, 20, 50]
/** The share of a threshold a body goes past it before changing level (both ways): 10 % at 8 m is 7.2 to 8.8 m. */
export const LEVEL_HYSTERESIS = 0.1
/** The bodies drawn at the full level at most (the nearest moving ones in its range): a horde pressed on the player has hundreds within 8 m, and each costs 54 thousand triangles. */
export const FULL_LEVEL_BUDGET = 20

/** Where the bodies are seen from (the camera on the ground plane). */
export type BatchView = { readonly x: number; readonly z: number }

export type SkinnedBatch = {
  /** The full level's mesh; the other levels hang under it (`levels`). Hiding it hides them all. */
  readonly mesh: THREE_NS.Mesh
  /** The mesh of each level, the full one first. */
  readonly levels: readonly THREE_NS.Mesh[]
  readonly max: number
  /** Bodies drawn (the first `count` rows). */
  readonly count: number
  /** Bodies drawn at each level in the last commit. */
  readonly perLevel: readonly number[]
  /** Draw calls the batch makes when it draws (one per surface and level with bodies; none when empty or hidden). */
  readonly drawCalls: number
  /** Triangles the batch draws (its bodies times their level's triangles). */
  readonly triangles: number
  /** Bytes of bones sent to the GPU since the last commit (0 when nothing moved), and since the batch was made. */
  readonly uploadedBytes: number
  readonly uploadedTotal: number
  /** Writes body `slot`'s bones: its skeleton posed and its place. */
  set(slot: number, posed: skinning.BonePose, place: skinning.BodyPlace, motion?: SoftTissueMotion): void
  /** Moves body `slot` to a new place without a new pose: only its root (place and turn, a texel) is written, its bones (in its own frame) stay. A far body skips its pose, never its place. */
  move(slot: number, place: skinning.BodyPlace): void
  /** Copies body `from`'s bones into `to` (a body removed: the last one takes its row). */
  copy(from: number, to: number): void
  /** A body that does not move (a corpse held on the floor): one level less than its distance says. */
  setStill(slot: number, still: boolean): void
  /** Draws the first `count` bodies with the bones written since the last commit, each at the level of its distance to `view` (none: the full mesh), at most `fullBudget` at the full one. */
  commit(count: number, view?: BatchView | null): void
  /** `commit` in steps, for a crowd that budgets the full level over its batches: the levels by distance, then `budgetFullLevel`, then `build`. */
  choose(count: number, view?: BatchView | null): void
  build(): void
  /** After `choose`: the level of row `slot`, its distance to the view, whether it had the full level in the last commit; `demote` gives it the next level. */
  levelOf(slot: number): number
  distanceOf(slot: number): number
  wasFull(slot: number): boolean
  demote(slot: number): void
  /** False once a frame drew it on a renderer without WebGL2 (no float texture read by `texelFetch`): the bodies must be drawn some other way. */
  readonly supported: boolean
  /** Frees the bone texture and the materials; the geometries (their attributes shared with every batch of the kind) go to `releaseGeometry` (default: disposed). */
  dispose(): void
}

export type SkinnedBatchOptions = {
  /** The bodies of the batch at the full level at most (default `FULL_LEVEL_BUDGET`; the crowd budgets its batches together instead). */
  readonly fullBudget?: number
  /** Who frees the batch's geometry: the crowd counts the batches of a kind and frees them when the last one leaves (`crowd.ts`). */
  readonly releaseGeometry?: (geometry: THREE_NS.BufferGeometry) => void
}

/**
 * The shader text: the bone row of the body its instance draws (`gRow`), the blend of four, applied to the vertex and its normal (three's `skinbase`, `skinnormal` and `skinning` steps), then
 * the body's root (`gRoots`, one texel a row: its place and its turn about y) taking it from the body's own frame to the world. The bones are in the body's frame, so a body that only moves
 * sends its root (16 bytes), never its bones.
 */
export const SKIN_DECLARATIONS = `
attribute vec4 gSkinIndex;
attribute vec4 gSkinWeight;
attribute float gRow;
attribute vec3 gBounceDelta;
attribute vec3 gSwayDelta;
uniform highp sampler2D gTissue;
uniform highp sampler2D gBones;
uniform highp sampler2D gRoots;
mat4 gBone(float bone) {
  int x = int(bone) * ${BONE_TEXELS};
  int y = int(gRow);
  return mat4(texelFetch(gBones, ivec2(x, y), 0), texelFetch(gBones, ivec2(x + 1, y), 0), texelFetch(gBones, ivec2(x + 2, y), 0), vec4(0.0, 0.0, 0.0, 1.0));
}
vec3 gPlace(vec3 v, float w) {
  vec4 r = texelFetch(gRoots, ivec2(0, int(gRow)), 0);
  float c = cos(r.w);
  float s = sin(r.w);
  return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z) + w * r.xyz;
}
`
export const SKIN_BASE = 'mat4 gSkin = gSkinWeight.x * gBone(gSkinIndex.x) + gSkinWeight.y * gBone(gSkinIndex.y) + gSkinWeight.z * gBone(gSkinIndex.z) + gSkinWeight.w * gBone(gSkinIndex.w);'
// the rows are the matrix's columns here: v * M is (dot(v, row 0), dot(v, row 1), dot(v, row 2), 1)
export const SKIN_NORMAL = 'objectNormal = gPlace((vec4(objectNormal, 0.0) * gSkin).xyz, 0.0);'
export const SKIN_POSITION = `
vec2 gMotion = texelFetch(gTissue, ivec2(0, int(gRow)), 0).xy;
transformed += gBounceDelta * gMotion.x + gSwayDelta * gMotion.y;
transformed = gPlace((vec4(transformed, 1.0) * gSkin).xyz, 1.0);
`

/** Puts the skinning into one of three's materials (its vertex shader's skinning steps replaced: the material itself has no `skinning`). */
export const skinMaterial = <M extends THREE_NS.Material>(material: M, bones: { value: THREE_NS.Texture }, roots: { value: THREE_NS.Texture }, tissue: { value: THREE_NS.Texture }): M => {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.gBones = bones
    shader.uniforms.gRoots = roots
    shader.uniforms.gTissue = tissue
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SKIN_DECLARATIONS}`)
      .replace('#include <skinbase_vertex>', SKIN_BASE)
      .replace('#include <skinnormal_vertex>', SKIN_NORMAL)
      .replace('#include <skinning_vertex>', SKIN_POSITION)
  }
  material.customProgramCacheKey = () => 'mannequin-gpu-skin'
  return material
}

/** The rows of a budget's ranking (grown when the crowd grows, never per frame). */
export type BudgetScratch = { keys: Float64Array; batch: Int32Array; slot: Int32Array }
export const createBudgetScratch = (): BudgetScratch => ({ keys: new Float64Array(0), batch: new Int32Array(0), slot: new Int32Array(0) })

/** Index bits of a ranking key: the distance in millimetres above them, the candidate below. */
const KEY_SPAN = 2 ** 20

/**
 * Keeps the full level for the `budget` nearest bodies that `choose` put there, over `batches` together; the others take the next level. A body that had the full level keeps it while it
 * is among the nearest `budget + band` (a quarter of the budget, at least 2), so two bodies at about the same distance do not swap levels every frame. No allocation unless the crowd
 * grew past `scratch`.
 */
export const budgetFullLevel = (batches: readonly SkinnedBatch[], budget: number, scratch: BudgetScratch): void => {
  let n = 0
  for (const batch of batches) n += batch.count
  if (scratch.keys.length < n) {
    const size = Math.max(n, scratch.keys.length * 2, 64)
    scratch.keys = new Float64Array(size)
    scratch.batch = new Int32Array(size)
    scratch.slot = new Int32Array(size)
  }
  const { keys } = scratch
  let candidates = 0
  for (let b = 0; b < batches.length; b++) {
    const batch = batches[b]!
    for (let i = 0; i < batch.count; i++) {
      if (batch.levelOf(i) !== 0) continue
      scratch.batch[candidates] = b
      scratch.slot[candidates] = i
      keys[candidates] = Math.min(1e7, Math.round(batch.distanceOf(i) * 1000)) * KEY_SPAN + candidates
      candidates++
    }
  }
  if (candidates <= budget) return
  keys.fill(Infinity, candidates)
  keys.sort()
  const band = budget + Math.max(2, Math.ceil(budget / 4))
  // the ones that had it first, then the nearest new ones while there is room
  let kept = 0
  for (let r = 0; r < candidates; r++) {
    const c = keys[r]! % KEY_SPAN
    const batch = batches[scratch.batch[c]!]!
    if (r < band && batch.wasFull(scratch.slot[c]!)) kept++
    else scratch.batch[c] = -1 - scratch.batch[c]!
  }
  for (let r = 0; r < candidates; r++) {
    const c = keys[r]! % KEY_SPAN
    const b = scratch.batch[c]!
    if (b >= 0) continue
    if (kept < budget) {
      kept++
      continue
    }
    batches[-1 - b]!.demote(scratch.slot[c]!)
  }
}

/** What the upload reads of the renderer (three's `WebGLRenderer`). */
type UploadRenderer = Pick<THREE_NS.WebGLRenderer, 'capabilities' | 'properties' | 'state' | 'getContext'>

/** A batch of `max` bodies of the baked kind. */
export const createSkinnedBatch = (THREE: Three, baked: BakedMannequin, max: number, options: SkinnedBatchOptions = {}): SkinnedBatch => {
  const width = baked.bones * BONE_TEXELS
  const rows = Math.max(1, max)
  const data = new Float32Array(width * rows * 4)
  const texture = new THREE.DataTexture(data, width, rows, THREE.RGBAFormat, THREE.FloatType)
  texture.minFilter = THREE.NearestFilter
  texture.magFilter = THREE.NearestFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  const bones: { value: THREE_NS.Texture } = { value: texture }
  // the root of each body: its place (x, y, z) and its turn about y, a texel a row
  const rootData = new Float32Array(rows * 4)
  const rootTexture = new THREE.DataTexture(rootData, 1, rows, THREE.RGBAFormat, THREE.FloatType)
  rootTexture.minFilter = THREE.NearestFilter
  rootTexture.magFilter = THREE.NearestFilter
  rootTexture.generateMipmaps = false
  rootTexture.needsUpdate = true
  const roots: { value: THREE_NS.Texture } = { value: rootTexture }
  // the secondary motion of each body (bounce, sway), a texel a row
  const tissueData = new Float32Array(rows * 4)
  const tissueTexture = new THREE.DataTexture(tissueData, 1, rows, THREE.RGBAFormat, THREE.FloatType)
  tissueTexture.minFilter = THREE.NearestFilter
  tissueTexture.magFilter = THREE.NearestFilter
  tissueTexture.generateMipmaps = false
  tissueTexture.needsUpdate = true
  const tissue: { value: THREE_NS.Texture } = { value: tissueTexture }
  const materials = baked.signatures.map((signature) => skinMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: signature.roughness, metalness: signature.metalness, side: signature.side }), bones, roots, tissue))
  const levelCount = Math.max(1, baked.levels.length)
  const rowLists: Float32Array[] = []
  const rowAttributes: THREE_NS.InstancedBufferAttribute[] = []
  const levels: THREE_NS.Mesh[] = []
  const levelTriangles: number[] = []
  let supported = true
  // the rows written since the last upload, of the bones, of the roots and of the motion (none: `last < first`)
  const dirty = { first: rows, last: -1, rootFirst: rows, rootLast: -1, tissueFirst: rows, tissueLast: -1 }
  let count = 0
  let uploadedBytes = 0
  let uploadedTotal = 0
  const rowBytes = width * 4 * Float32Array.BYTES_PER_ELEMENT
  const rootBytes = 4 * Float32Array.BYTES_PER_ELEMENT
  /** Sends rows `[first, last]` of a texture `texels` wide; false when three has not sent it yet (it sends it whole on its first draw). */
  const send = (renderer: UploadRenderer, target: THREE_NS.DataTexture, source: Float32Array, texels: number, first: number, last: number): boolean => {
    const own = renderer.properties.get(target) as { __webglTexture?: WebGLTexture }
    if (!own.__webglTexture) return false
    const gl = renderer.getContext() as WebGL2RenderingContext
    renderer.state.bindTexture(gl.TEXTURE_2D, own.__webglTexture)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0)
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0)
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, first, texels, last - first + 1, gl.RGBA, gl.FLOAT, source, first * texels * 4)
    return true
  }
  /** Sends the rows written among the drawn ones, once per frame before the first level draws: the bones of the bodies posed, the roots of the bodies moved, the motion that changed. */
  const upload = (renderer: UploadRenderer): void => {
    if (!renderer.capabilities.isWebGL2) {
      supported = false
      return
    }
    const last = Math.min(dirty.last, count - 1)
    if (last >= dirty.first) {
      const first = dirty.first
      // the rows written past the bodies drawn stay to send when they are drawn
      if (dirty.last > last) dirty.first = last + 1
      else {
        dirty.first = rows
        dirty.last = -1
      }
      if (send(renderer, texture, data, width, first, last)) {
        uploadedBytes += (last - first + 1) * rowBytes
        uploadedTotal += (last - first + 1) * rowBytes
      }
    }
    const rootLast = Math.min(dirty.rootLast, count - 1)
    if (rootLast >= dirty.rootFirst) {
      const first = dirty.rootFirst
      if (dirty.rootLast > rootLast) dirty.rootFirst = rootLast + 1
      else {
        dirty.rootFirst = rows
        dirty.rootLast = -1
      }
      if (send(renderer, rootTexture, rootData, 1, first, rootLast)) {
        uploadedBytes += (rootLast - first + 1) * rootBytes
        uploadedTotal += (rootLast - first + 1) * rootBytes
      }
    }
    const tissueLast = Math.min(dirty.tissueLast, count - 1)
    if (tissueLast >= dirty.tissueFirst) {
      const first = dirty.tissueFirst
      if (dirty.tissueLast > tissueLast) dirty.tissueFirst = tissueLast + 1
      else {
        dirty.tissueFirst = rows
        dirty.tissueLast = -1
      }
      if (send(renderer, tissueTexture, tissueData, 1, first, tissueLast)) {
        uploadedBytes += (tissueLast - first + 1) * rootBytes
        uploadedTotal += (tissueLast - first + 1) * rootBytes
      }
    }
  }
  const sourceAttributes = Object.entries(baked.geometry.attributes)
  for (let n = 0; n < levelCount; n++) {
    const level = baked.levels[n]
    const geometry = new THREE.InstancedBufferGeometry()
    for (const [name, attribute] of sourceAttributes) geometry.setAttribute(name, attribute)
    geometry.setIndex(level ? level.index : baked.geometry.index)
    for (const group of level ? level.groups : baked.geometry.groups) geometry.addGroup(group.start, group.count, group.materialIndex)
    const list = new Float32Array(rows)
    const attribute = new THREE.InstancedBufferAttribute(list, 1)
    attribute.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('gRow', attribute)
    geometry.instanceCount = 0
    geometry.boundingSphere = new THREE.Sphere()
    // the attributes are the kind's, shared with its other batches: the discard of the mesh leaves the geometry to `releaseGeometry`
    markShared(geometry)
    const mesh = new THREE.Mesh(geometry, materials)
    mesh.frustumCulled = true
    mesh.name = n === 0 ? 'mannequin-gpu-batch' : `mannequin-gpu-batch:level-${n}`
    mesh.raycast = () => undefined
    mesh.onBeforeRender = (renderer) => upload(renderer)
    if (n > 0) {
      mesh.visible = false
      levels[0]!.add(mesh)
    }
    levels.push(mesh)
    rowLists.push(list)
    rowAttributes.push(attribute)
    levelTriangles.push(level ? level.triangles : baked.triangles)
  }
  const mesh = levels[0]!
  const extended = { position: new Float64Array(baked.bones * 3), orientation: new Float64Array(baked.bones * 4) }
  const joints = baked.bones - baked.helpers.length
  const rowFloats = baked.bones * BONE_FLOATS
  const places = new Float64Array(rows * 3)
  // each row's level (`fresh`: none yet, chosen without the band), its distance to the view, whether it is still and had the full level; the bodies of each level in the last commit
  const levelOf = new Uint8Array(rows)
  const fresh = new Uint8Array(rows).fill(1)
  const distance = new Float64Array(rows)
  const still = new Uint8Array(rows)
  const hadFull = new Uint8Array(rows)
  const ownBudget = options.fullBudget ?? FULL_LEVEL_BUDGET
  const scratch = createBudgetScratch()
  const self: SkinnedBatch[] = []
  const perLevel: number[] = new Array<number>(levelCount).fill(0)
  const thresholds = LEVEL_DISTANCES.slice(0, levelCount - 1)
  const markDirty = (slot: number): void => {
    if (slot < dirty.first) dirty.first = slot
    if (slot > dirty.last) dirty.last = slot
  }
  const markRoot = (slot: number): void => {
    if (slot < dirty.rootFirst) dirty.rootFirst = slot
    if (slot > dirty.rootLast) dirty.rootLast = slot
  }
  const markTissue = (slot: number): void => {
    if (slot < dirty.tissueFirst) dirty.tissueFirst = slot
    if (slot > dirty.tissueLast) dirty.tissueLast = slot
  }
  /** Writes body `slot`'s secondary motion; a still body keeps it at zero and sends nothing. */
  const writeTissue = (slot: number, bounce: number, sway: number): void => {
    const o = slot * 4
    if (tissueData[o] === Math.fround(bounce) && tissueData[o + 1] === Math.fround(sway)) return
    tissueData[o] = bounce
    tissueData[o + 1] = sway
    markTissue(slot)
  }
  /** Writes body `slot`'s root (its place and turn) and keeps its place for the levels' culling. */
  const writeRoot = (slot: number, place: skinning.BodyPlace): void => {
    const y = place.y ?? 0
    const o = slot * 4
    if (rootData[o] === Math.fround(place.x) && rootData[o + 1] === Math.fround(y) && rootData[o + 2] === Math.fround(place.z) && rootData[o + 3] === Math.fround(place.yaw)) return
    rootData[o] = place.x
    rootData[o + 1] = y
    rootData[o + 2] = place.z
    rootData[o + 3] = place.yaw
    places[slot * 3] = place.x
    places[slot * 3 + 1] = y
    places[slot * 3 + 2] = place.z
    markRoot(slot)
  }
  /** The level by distance (the band around each threshold from the level it had: a still body's is one above), then one more when still. */
  const levelAt = (slot: number, view: BatchView): number => {
    const d = Math.hypot(places[slot * 3]! - view.x, places[slot * 3 + 2]! - view.z)
    distance[slot] = d
    let level = levelOf[slot]!
    if (fresh[slot]) {
      level = 0
      while (level < thresholds.length && d > thresholds[level]!) level++
    } else {
      if (still[slot] && level > 0) level--
      while (level > 0 && d < thresholds[level - 1]! * (1 - LEVEL_HYSTERESIS)) level--
      while (level < thresholds.length && d > thresholds[level]! * (1 + LEVEL_HYSTERESIS)) level++
    }
    return still[slot] ? Math.min(thresholds.length, level + 1) : level
  }
  const batch: SkinnedBatch = {
    mesh,
    levels,
    max: rows,
    get count() {
      return count
    },
    perLevel,
    get drawCalls() {
      return mesh.visible ? perLevel.reduce((calls, n) => calls + (n > 0 ? baked.signatures.length : 0), 0) : 0
    },
    get triangles() {
      return perLevel.reduce((sum, n, level) => sum + n * levelTriangles[level]!, 0)
    },
    get uploadedBytes() {
      return uploadedBytes
    },
    get uploadedTotal() {
      return uploadedTotal
    },
    get supported() {
      return supported
    },
    set(slot, posed, place, motion) {
      if (slot < 0 || slot >= rows) return
      skinning.extendPose(posed, joints, baked.helpers, extended)
      // a row is `width` texels of 4 numbers: exactly the 12 numbers of each bone in order, in the body's own frame (its root takes it to its place)
      skinning.packBones(baked.bind, extended, skinning.ORIGIN, data, slot * rowFloats)
      markDirty(slot)
      writeRoot(slot, place)
      writeTissue(slot, motion?.bounce ?? 0, motion?.sway ?? 0)
    },
    move(slot, place) {
      if (slot < 0 || slot >= rows) return
      writeRoot(slot, place)
    },
    copy(from, to) {
      if (from < 0 || from >= rows || to < 0 || to >= rows || from === to) return
      data.copyWithin(to * rowFloats, from * rowFloats, (from + 1) * rowFloats)
      places.copyWithin(to * 3, from * 3, from * 3 + 3)
      rootData.copyWithin(to * 4, from * 4, from * 4 + 4)
      markRoot(to)
      tissueData.copyWithin(to * 4, from * 4, from * 4 + 4)
      markTissue(to)
      levelOf[to] = levelOf[from]!
      fresh[to] = fresh[from]!
      still[to] = still[from]!
      hadFull[to] = hadFull[from]!
      fresh[from] = 1
      still[from] = 0
      markDirty(to)
    },
    setStill(slot, is) {
      if (slot >= 0 && slot < rows) still[slot] = is ? 1 : 0
    },
    commit(next, view) {
      batch.choose(next, view)
      if (view && Number.isFinite(ownBudget)) budgetFullLevel(self, ownBudget, scratch)
      batch.build()
    },
    choose(next, view) {
      count = Math.max(0, Math.min(rows, next))
      uploadedBytes = 0
      for (let i = 0; i < count; i++) {
        hadFull[i] = !fresh[i] && levelOf[i] === 0 ? 1 : 0
        levelOf[i] = view ? levelAt(i, view) : 0
        fresh[i] = 0
      }
      for (let i = count; i < rows && !fresh[i]; i++) fresh[i] = 1
    },
    levelOf: (slot) => levelOf[slot]!,
    distanceOf: (slot) => distance[slot]!,
    wasFull: (slot) => hadFull[slot] === 1,
    demote(slot) {
      if (levelOf[slot] === 0 && levelCount > 1) levelOf[slot] = 1
    },
    build() {
      perLevel.fill(0)
      for (let i = 0; i < count; i++) {
        const level = levelOf[i]!
        rowLists[level]![perLevel[level]!] = i
        perLevel[level]!++
      }
      for (let n = 0; n < levelCount; n++) {
        const drawn = perLevel[n]!
        const level = levels[n]!
        const geometry = level.geometry as THREE_NS.InstancedBufferGeometry
        geometry.instanceCount = drawn
        if (n > 0) level.visible = drawn > 0
        if (drawn === 0) continue
        const attribute = rowAttributes[n]!
        attribute.clearUpdateRanges()
        attribute.addUpdateRange(0, drawn)
        attribute.needsUpdate = true
        // the sphere around the places of the level's bodies, with a body's reach
        const list = rowLists[n]!
        let minX = Infinity
        let minY = Infinity
        let minZ = Infinity
        let maxX = -Infinity
        let maxY = -Infinity
        let maxZ = -Infinity
        for (let k = 0; k < drawn; k++) {
          const i = list[k]!
          const x = places[i * 3]!
          const y = places[i * 3 + 1]!
          const z = places[i * 3 + 2]!
          minX = Math.min(minX, x)
          minY = Math.min(minY, y)
          minZ = Math.min(minZ, z)
          maxX = Math.max(maxX, x)
          maxY = Math.max(maxY, y)
          maxZ = Math.max(maxZ, z)
        }
        const sphere = geometry.boundingSphere
        if (!sphere) continue
        sphere.center.set((minX + maxX) / 2, (minY + maxY) / 2 + 0.9, (minZ + maxZ) / 2)
        sphere.radius = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) / 2 + BODY_REACH
      }
    },
    dispose() {
      // the materials go with the meshes (CLAUDE.md §8); the bone texture is a uniform, not a map the walk finds; the geometries are the kind's (see `releaseGeometry`)
      discardObject3D(mesh)
      texture.dispose()
      rootTexture.dispose()
      tissueTexture.dispose()
      for (const level of levels) {
        if (options.releaseGeometry) options.releaseGeometry(level.geometry)
        else level.geometry.dispose()
      }
    },
  }
  self.push(batch)
  return batch
}
