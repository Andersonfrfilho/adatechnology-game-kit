import { DEFERRED_QUEUE_ID, drainDetached, markKitOrigin } from '@adatechnology/game-contracts'
import { BATCHED_LAYER, createStaticBatchQueue, createStaticBatcher } from '@adatechnology/game-render-three'
import type { StaticBatchQueue, StaticBatcher } from '@adatechnology/game-render-three'
import type { VehicleContext } from '@adatechnology/game-vehicles'
import type * as THREE_NS from 'three'
import type { Group, Material, Mesh, Object3D, Texture } from 'three'

import { fuse, liteMaterials, liteMeshes } from './lite'
import { primaryPaint } from './build'

/** Past this distance (m) an untouched vehicle draws fused: nobody sees a door seam from here, and the full model costs hundreds of draw calls. */
export const VEHICLE_LOD_DISTANCE = 14
/**
 * The most vertices per batch of a hit vehicle: its batches are made in the frames of the blast, and one batch is merged within one update (the
 * sedan, 320k vertices: its largest material merged in one piece took 16 to 22 ms in one frame; in 16k pieces no update passed ~6 ms, for ~6
 * more draws once it settles: 70 + 37 shadow instead of 67 + 34).
 */
const HIT_BATCH_VERTICES = 16384
/**
 * A vehicle hit in play changes part by part (dents, holes, a door torn off). Its still parts are batched at once and only the parts that change
 * leave the batch. The parts it gave back rejoin a new batch, in their new shape, once nothing has changed on it for this long; a batch that
 * emptied (every part changed: a blast threw the whole body) is made again only after this quiet time too. Before 2026-11-03 a hit vehicle never
 * batched again and drew one call per part for good (~950 draws per frame for the sedan, colour and shadow, after the first blast of the horde
 * chain). Until 2026-11-18 a hit one also waited this long before its first batch: a far (fused) car hit by the house blast drew ~620 calls a
 * frame (428 parts and 194 shadows) for up to 1.5 s, in the worst frames of the blast; now ~10 frames as its batches are merged.
 */
export const VEHICLE_REBATCH_AFTER_MS = 1500

/** The one queue of an owner's vehicles (`vehicles.lod-batch`): pass it as `queue` to every `createVehicleLod` and register `queue.deferredQueue()` with the frame budget. */
export const createVehicleLodQueue = (): StaticBatchQueue => createStaticBatchQueue({ id: DEFERRED_QUEUE_ID.VEHICLE_LOD_BATCH })

export type VehicleLodOptions = {
  /** The queue the batches are merged by, within a frame budget (`createVehicleLodQueue`). Not registered with a budget (or not given), each update merges for up to 2 ms, as ever. */
  readonly queue?: StaticBatchQueue
  /** The clock (ms) the quiet time is read from (default `performance.now`). */
  readonly now?: () => number
}

export type VehicleLod = {
  /** `touched`: hit or driven, from now on it draws in full (its damage only exists there) unless the host reports its hits (`hit`); `posed`: a door, hood or lid is open now (fused only while all are shut). */
  update(distance: number, touched: boolean, posed?: boolean): void
  /**
   * Something changed the vehicle now (a blow, a fire, a part come off). A host that reports every one of them lets a hit vehicle draw fused again when far, in the shape and colours
   * its damage left: once nothing changed on it for `VEHICLE_REBATCH_AFTER_MS`, until the next one. One that never calls it draws a hit vehicle in full at any distance.
   */
  hit(): void
  readonly fused: boolean
  dispose(): void
}

/** What the level of detail reads of the vehicle kit: its three.js, the materials nobody sees from outside and the studio environment. */
export type VehicleLodKit = {
  readonly THREE: typeof THREE_NS
  lodHiddenMaterials(): ReadonlySet<Material>
  studioEnvironment(): Texture | null
}

const isShown = (object: Object3D, top: Object3D): boolean => {
  for (let node: Object3D | null = object; node && node !== top; node = node.parent) if (node.visible === false) return false
  return true
}

/** A batch copies triangles the fusion reads from the parts themselves. */
const skipLite = (batch: Mesh): void => void (batch.userData.skipLite = true)

/** Shows `full` near and the kit's fused light mode (one mesh per class of material) far, in `root`'s own space. Hit tests read the full model, visible or not. */
export function createVehicleLod(kit: VehicleLodKit, context: VehicleContext, root: Object3D, full: Object3D, options: VehicleLodOptions = {}): VehicleLod {
  const THREE = kit.THREE
  const now = options.now ?? (() => performance.now())
  const queue = options.queue ?? createVehicleLodQueue()
  // when the vehicle last changed (hit, rebuilt, a batched part given back): a hit one whose batch emptied is batched again only after a quiet time
  let changedAt = Number.NEGATIVE_INFINITY
  // a batch that emptied (every part changed) or a model rebuilt in play: the next batch waits for the quiet time, or it would empty as fast as it is made
  let isRestless = false
  // the full model is drawn whole once, off-camera parts included, before it may hide: its buffers reach the GPU then, not in the frame of a
  // blast. A model rebuilt in place (the destructible's reset) is new geometry, so it is drawn whole again.
  let isUploaded = false
  let modelKey = ''
  const culled = new Map<Mesh, boolean>()
  const keyOf = (): string => full.children.filter((child) => child.name !== 'static-batches').map((child) => child.uuid).join()
  const armUpload = (): void => {
    // a model rebuilt again before its first draw (frames skipped on a slow machine) lets go of the old one's meshes
    for (const [mesh, wasCulled] of culled) mesh.frustumCulled = wasCulled
    culled.clear()
    modelKey = keyOf()
    isUploaded = false
    full.traverse((node) => {
      const object = node as Mesh
      if (!object.isMesh || culled.has(object)) return
      culled.set(object, object.frustumCulled)
      object.frustumCulled = false
    })
    const probe = [...culled.keys()][0]
    if (!probe) {
      isUploaded = true
      return
    }
    const before = probe.onAfterRender
    probe.onAfterRender = function (this: Mesh, ...args: Parameters<Mesh['onAfterRender']>) {
      isUploaded = true
      probe.onAfterRender = before
      before?.apply(this, args)
    }
  }
  armUpload()
  let lite: Group | null = null
  let isFused = false
  let isLocked = false
  // near, the full model draws its still parts in batches by material; a part that moves, dents or falls draws on its own again
  let batcher: StaticBatcher | null = null
  // the parts a hit vehicle gave back, batched again once it is quiet: one more batcher per quiet time, over those parts alone (never the whole
  // vehicle again: dropping its batches to make them anew drew every part on its own, ~590 calls, for the frames of the merge)
  const rejoined: StaticBatcher[] = []
  // parts given back so far, and how many of them were already offered to a batcher of `rejoined`
  let givenBack = 0
  let offered = 0
  let shadow: Mesh | null = null
  const castsShadow = new Set<Mesh>()
  // the hit vehicle fused as its damage left it: asked of the queue once it is quiet and far, a unit per vehicle (a blast settles a whole street at once), and thrown away at the next change
  let isReported = false
  let leaveWreckQueue: (() => void) | null = null
  const cancelWreck = (): void => {
    leaveWreckQueue?.()
    leaveWreckQueue = null
  }
  const runWreck = (): void => {
    cancelWreck()
    lite = build()
    lite.visible = isFused
  }
  const askWreck = (): void => {
    if (!leaveWreckQueue) leaveWreckQueue = queue.join({ pendingUnits: () => 1, runUnit: runWreck, finishAll: runWreck })
    if (!queue.isAttached()) drainDetached(queue.deferredQueue(), 2)
  }
  /** The meshes of `lite` made by the fusion: the copies next to them draw the vehicle's own geometry and materials, which stay. */
  let fusedMeshes: Mesh[] = []
  /** The copies that share a material (the four tyres, the lamps) in one draw. */
  let copyBatcher: StaticBatcher | null = null
  const dropLite = (): void => {
    cancelWreck()
    copyBatcher?.dispose()
    copyBatcher = null
    lite?.removeFromParent()
    lite = null
    for (const mesh of fusedMeshes) {
      mesh.geometry.dispose()
      ;(mesh.material as Material).dispose()
    }
    fusedMeshes = []
  }
  /** One mesh with the shape of the fused body, drawn only into the shadow map. */
  const shadowProxyOf = (fused: Group): Mesh => {
    const positions: number[] = []
    const indices: number[] = []
    for (const child of fused.children) {
      const mesh = child as Mesh
      if (!mesh.isMesh || !mesh.castShadow) continue
      const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrix)
      const offset = positions.length / 3
      const position = geometry.attributes.position
      for (let at = 0; at < position.count; at++) positions.push(position.getX(at), position.getY(at), position.getZ(at))
      const index = geometry.index ? Array.from(geometry.index.array as ArrayLike<number>) : Array.from({ length: position.count }, (_, at) => at)
      for (const vertex of index) indices.push(vertex + offset)
      geometry.dispose()
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setIndex(indices)
    geometry.computeBoundingSphere()
    const proxy = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }))
    proxy.name = 'vehicle-shadow'
    markKitOrigin(proxy, { owner: 'game-vehicles-three', kind: 'vehicle', id: root.name })
    proxy.castShadow = true
    proxy.userData.skipLite = true
    proxy.raycast = () => undefined
    root.add(proxy)
    return proxy
  }
  /** A batcher of the hit vehicle's parts that draw on their own now (`include`): none already in a batch, nor a batch itself. */
  const lockedBatcher = (include?: (mesh: Mesh) => boolean): StaticBatcher => {
    // the parts keep their own shadows (the proxy has the shape of the vehicle before the hit); the batches cast for the still ones
    const made = createStaticBatcher(THREE, full, { queue, budgetMs: 2, maxVertices: HIT_BATCH_VERTICES, onBatch: skipLite, ...(include ? { include } : {}) })
    made.group.traverse((object) => (object.userData.skipLite = true))
    // the batches copy the parts' triangles: a hit test reads the parts (`surfaceRay`), never the copy
    made.group.userData.noSurfaceRay = true
    markKitOrigin(made.group, { owner: 'game-vehicles-three', kind: 'vehicle', id: root.name })
    return made
  }
  const batchLocked = (): void => {
    batcher = lockedBatcher()
  }
  const isOnItsOwn = (mesh: Mesh): boolean => mesh.layers.mask !== 1 << BATCHED_LAYER && mesh.parent?.name !== 'static-batches'
  const disposeRejoined = (): void => {
    for (const made of rejoined) made.dispose()
    rejoined.length = 0
  }
  /** Keeps the batches of the full model; whether a batched part changed since the last call. */
  const drawFull = (): boolean => {
    // a vehicle hit in play: its still parts are batched at once (a hit dents a few parts; the rest would draw one call each, with a shadow
    // each, for the whole quiet time), unless its last batch emptied, which would be given back as fast as it is made
    if (!batcher && isLocked) {
      if (!isRestless || now() - changedAt >= VEHICLE_REBATCH_AFTER_MS) {
        isRestless = false
        batchLocked()
      }
      return false
    }
    if (!batcher) {
      lite ??= build()
      lite.visible = isFused
      shadow ??= shadowProxyOf(lite)
      shadow.visible = !isFused
      // the shadow comes from the one proxy, not from each part: a part's own shadow would be one more pass per draw
      full.traverse((node) => {
        const object = node as Mesh
        if (!object.isMesh || !object.castShadow) return
        castsShadow.add(object)
        object.castShadow = false
      })
      // merged a chunk at a time over the next frames, never in one frame
      batcher = createStaticBatcher(THREE, full, { queue, budgetMs: 2, onBatch: skipLite })
      batcher.group.traverse((object) => (object.userData.skipLite = true))
      batcher.group.userData.noSurfaceRay = true
      markKitOrigin(batcher.group, { owner: 'game-vehicles-three', kind: 'vehicle', id: root.name })
      return false
    }
    let changed = batcher.update()
    for (const made of rejoined) changed += made.update()
    givenBack += changed
    if (changed > 0) changedAt = now()
    // every part changed (the model was rebuilt, or all of it dented): batch what stands now (a hit vehicle, once it is quiet again)
    const { batched, released } = batcher.stats()
    const rejoinedBatched = rejoined.reduce((sum, made) => sum + made.stats().batched, 0)
    if (batched === 0 && released > 0 && rejoinedBatched === 0) {
      batcher.dispose()
      batcher = null
      disposeRejoined()
      givenBack = offered = 0
      isRestless = true
    } else if (isLocked && givenBack - offered >= 2 && now() - changedAt >= VEHICLE_REBATCH_AFTER_MS) {
      // the parts the hit dented or moved settled: batched again, in their new shape (left out, they drew one call each for good)
      offered = givenBack
      rejoined.push(lockedBatcher(isOnItsOwn))
    }
    return changed > 0
  }
  const build = (): Group => {
    root.updateMatrixWorld(true)
    const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert()
    // a painted texture (a livery, a lettering) does not survive the fusion into vertex colours: those meshes stay as they are, drawn from the same geometry
    const textured: Mesh[] = []
    full.traverse((node) => {
      const object = node as Mesh
      if (!object.isMesh || object.userData.skipLite || !isShown(object, full)) return
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      if (materials.some((material) => (material as Material & { map?: Texture | null })?.map && !/plate/i.test(material.name ?? '')) && !/plate/i.test(object.name ?? '')) textured.push(object)
    })
    for (const mesh of textured) mesh.userData.skipLite = true
    const fusion = fuse(THREE, { ...context, vehicle: full }, inverse, null, primaryPaint(context), kit.lodHiddenMaterials())
    for (const mesh of textured) delete mesh.userData.skipLite
    const group = new THREE.Group()
    group.name = 'vehicle-lite'
    markKitOrigin(group, { owner: 'game-vehicles-three', kind: 'vehicle', id: root.name })
    fusedMeshes = liteMeshes(THREE, fusion, liteMaterials(THREE, kit.studioEnvironment()))
    for (const mesh of fusedMeshes) group.add(mesh)
    for (const mesh of textured) {
      const copy = new THREE.Mesh(mesh.geometry, mesh.material)
      copy.matrixAutoUpdate = false
      copy.matrix.multiplyMatrices(inverse, mesh.matrixWorld)
      copy.castShadow = mesh.castShadow
      copy.receiveShadow = mesh.receiveShadow
      group.add(copy)
    }
    root.add(group)
    copyBatcher = createStaticBatcher(THREE, group, { include: (mesh) => !fusedMeshes.includes(mesh) })
    return group
  }
  const show = (shouldFuse: boolean): void => {
    if (shouldFuse === isFused) return
    isFused = shouldFuse
    full.visible = !shouldFuse
    if (lite) lite.visible = shouldFuse
    if (shadow) shadow.visible = !shouldFuse
  }
  /** The hit vehicle changed: what was fused of it is not its shape any more, it draws in full until it is quiet again. */
  const markChanged = (): void => {
    changedAt = now()
    if (!isLocked) return
    show(false)
    dropLite()
  }
  const updateHit = (distance: number, posed: boolean): void => {
    if (drawFull()) markChanged()
    const isQuiet = now() - changedAt >= VEHICLE_REBATCH_AFTER_MS
    const shouldFuse = isReported && isQuiet && !posed && distance > (isFused ? VEHICLE_LOD_DISTANCE * 0.9 : VEHICLE_LOD_DISTANCE)
    if (!shouldFuse) cancelWreck()
    else if (!lite) askWreck()
    show(shouldFuse && lite !== null)
  }
  const api: VehicleLod = {
    hit() {
      isReported = true
      markChanged()
    },
    update(distance, touched, posed = false) {
      if (touched && !isLocked) {
        isLocked = true
        markChanged()
      }
      if (keyOf() !== modelKey) {
        changedAt = now()
        isRestless = true
        // the fused copy and the batches were made from the old model
        api.dispose()
        armUpload()
      }
      if (!isUploaded) return show(false)
      if (culled.size > 0) {
        for (const [mesh, wasCulled] of culled) mesh.frustumCulled = wasCulled
        culled.clear()
      }
      if (isLocked) return updateHit(distance, posed)
      const shouldFuse = !posed && distance > (isFused ? VEHICLE_LOD_DISTANCE * 0.9 : VEHICLE_LOD_DISTANCE)
      if (shouldFuse && !lite) lite = build()
      show(shouldFuse)
      if (!shouldFuse) drawFull()
    },
    get fused() {
      return isFused
    },
    dispose() {
      show(false)
      batcher?.dispose()
      batcher = null
      disposeRejoined()
      givenBack = offered = 0
      for (const mesh of castsShadow) mesh.castShadow = true
      castsShadow.clear()
      shadow?.removeFromParent()
      shadow?.geometry.dispose()
      shadow = null
      dropLite()
    },
  }
  return api
}
