import { DEFERRED_QUEUE_ID, checkDeferredQueue } from '@adatechnology/game-contracts'
import { BATCHED_LAYER } from '@adatechnology/game-render-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { VEHICLE_REBATCH_AFTER_MS, createVehicleLod, createVehicleLodQueue } from '../src/vehicle-lod'
import type { VehicleLodKit } from '../src/vehicle-lod'
import type { VehicleContext } from '@adatechnology/game-vehicles'

/** A vehicle of `parts` panels sharing one material (one batch), placed in a root, the way the area places a built vehicle. */
function vehicle(parts = 12): { root: THREE.Group; full: THREE.Group; meshes: THREE.Mesh[] } {
  const root = new THREE.Group()
  root.name = 'sedan'
  const full = new THREE.Group()
  const material = new THREE.MeshStandardMaterial()
  const meshes = Array.from({ length: parts }, (_, at) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.4), material)
    mesh.position.set(at * 0.5, 0.5, 0)
    mesh.castShadow = true
    full.add(mesh)
    return mesh
  })
  root.add(full)
  return { root, full, meshes }
}

/** The first draw of the full model (its buffers reach the GPU): the renderer calls the probe's onAfterRender. */
function drawOnce(full: THREE.Group): void {
  full.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (mesh.isMesh) mesh.onAfterRender(undefined as never, undefined as never, undefined as never, mesh.geometry, mesh.material as THREE.Material, undefined as never)
  })
}

const batches = (root: THREE.Object3D): THREE.Object3D | undefined => root.getObjectByName('static-batches')
const inBatch = (mesh: THREE.Mesh): boolean => mesh.layers.mask === 1 << BATCHED_LAYER

describe('vehicle-lod: a vehicle hit in play', () => {
  it('batches its still parts right after the hit, and keeps their own shadows', () => {
    const { root, full, meshes } = vehicle()
    // the clock stands still: no quiet time passes
    const lod = createVehicleLod({ THREE } as unknown as VehicleLodKit, {} as VehicleContext, root, full, { now: () => 0 })
    lod.update(30, true)
    drawOnce(full)
    lod.update(30, true)
    // the batcher merges over the next updates, a material at a time: no quiet time first (a far car hit by a blast drew ~620 calls a frame for 1.5 s)
    lod.update(30, true)
    expect(batches(root)?.children.length).toBe(1)
    expect(meshes.every(inBatch), 'every still part draws in the batch').toBe(true)
    expect(meshes.every((mesh) => mesh.castShadow), 'no proxy: the parts keep the shadow of the damaged shape').toBe(true)
    expect(lod.fused).toBe(false)
  })

  it('gives a part that changes its own draw back, and waits for quiet again when every part changed', () => {
    let clock = 0
    const { root, full, meshes } = vehicle(4)
    const lod = createVehicleLod({ THREE } as unknown as VehicleLodKit, {} as VehicleContext, root, full, { now: () => clock })
    lod.update(30, true)
    drawOnce(full)
    lod.update(30, true)
    lod.update(30, true)
    expect(meshes.every(inBatch)).toBe(true)
    // a dent moves two panels
    meshes[0]!.position.y += 0.05
    meshes[1]!.position.y += 0.05
    root.updateMatrixWorld(true)
    lod.update(30, true)
    expect(inBatch(meshes[0]!) || inBatch(meshes[1]!)).toBe(false)
    expect(meshes.slice(2).every(inBatch)).toBe(true)
    const first = batches(root)!.children[0] as THREE.Mesh
    // the dented panels settle: once the vehicle is quiet they rejoin a batch of their own, in their new shape; the first batch stays as it is
    clock += VEHICLE_REBATCH_AFTER_MS
    lod.update(30, true)
    lod.update(30, true)
    expect(meshes.every(inBatch), 'the dented panels are batched again').toBe(true)
    expect(first.parent, 'the batch of the still parts is kept, not made anew').not.toBeNull()
    expect(full.children.filter((child) => child.name === 'static-batches')).toHaveLength(2)
    // the blast moves all of them: the batch empties, and is not made again until the vehicle is quiet
    for (const mesh of meshes) mesh.position.y += 0.05
    root.updateMatrixWorld(true)
    lod.update(30, true)
    lod.update(30, true)
    expect(batches(root)).toBeUndefined()
    clock += VEHICLE_REBATCH_AFTER_MS - 1
    lod.update(30, true)
    expect(batches(root), 'an emptied batch waits for the quiet time').toBeUndefined()
    clock += 1
    lod.update(30, true)
    lod.update(30, true)
    expect(meshes.every(inBatch)).toBe(true)
    lod.dispose()
    expect(meshes.some(inBatch)).toBe(false)
  })
})

describe('vehicle-lod: a hit vehicle far away', () => {
  const kit = { THREE, lodHiddenMaterials: () => new Set(), studioEnvironment: () => null } as unknown as VehicleLodKit
  /** The meshes the camera's pass draws. */
  const drawn = (root: THREE.Object3D): THREE.Mesh[] => {
    const found: THREE.Mesh[] = []
    root.traverseVisible((object) => {
      const mesh = object as THREE.Mesh
      if (mesh.isMesh && mesh.layers.isEnabled(0)) found.push(mesh)
    })
    return found
  }
  /** A vehicle of twelve panels, every panel of a material of its own (no two share a batch), hit at 0 and drawn once. */
  const hitVehicle = () => {
    const clock = { ms: 0 }
    const made = vehicle()
    const tyre = new THREE.MeshStandardMaterial({ map: new THREE.Texture() })
    made.meshes.forEach((mesh, at) => (mesh.material = at < 4 ? tyre : new THREE.MeshStandardMaterial({ metalness: 0 })))
    const lod = createVehicleLod(kit, { vehicle: made.full, paints: new Set() } as unknown as VehicleContext, made.root, made.full, { now: () => clock.ms })
    lod.update(30, true)
    drawOnce(made.full)
    lod.update(30, true)
    return { ...made, lod, clock }
  }

  it('draws fused, in the shape its damage left, once nothing changed on it for the quiet time; the next hit brings the full model back at once', () => {
    const { root, meshes, lod, clock } = hitVehicle()
    lod.hit()
    meshes[5]!.position.y = 3
    lod.update(30, true)
    expect(lod.fused).toBe(false)
    clock.ms = VEHICLE_REBATCH_AFTER_MS - 1
    lod.update(30, true)
    expect(lod.fused, 'not before the quiet time').toBe(false)
    clock.ms = VEHICLE_REBATCH_AFTER_MS * 2
    lod.update(30, true)
    lod.update(30, true)
    expect(lod.fused).toBe(true)
    // the eight plain panels fused in one class, the four that share a painted texture in one batch
    const fused = drawn(root)
    expect(fused).toHaveLength(2)
    expect(new THREE.Box3().setFromObject(fused.find((mesh) => mesh.name === 'trim')!).max.y, 'the panel stands where the hit put it').toBeCloseTo(3.1, 3)
    let freed = 0
    for (const mesh of fused) mesh.geometry.addEventListener('dispose', () => void freed++)
    lod.hit()
    expect(lod.fused).toBe(false)
    expect(freed, 'the fused copy is freed with the shape it had').toBe(2)
    expect(root.children, 'nothing of it stays in the vehicle').toHaveLength(1)
    lod.dispose()
  })

  it('goes back to the full model near, and when a part moves with no hit reported', () => {
    const { root, meshes, lod, clock } = hitVehicle()
    lod.hit()
    clock.ms = VEHICLE_REBATCH_AFTER_MS
    for (let k = 0; k < 3; k++) lod.update(30, true)
    expect(lod.fused).toBe(true)
    lod.update(5, true)
    expect(lod.fused).toBe(false)
    lod.update(30, true)
    expect(lod.fused, 'the copy is kept: nothing changed').toBe(true)
    meshes[0]!.position.y += 1
    root.updateMatrixWorld(true)
    lod.update(30, true)
    expect(lod.fused).toBe(false)
    lod.dispose()
  })

  it('stays in full for a host that reports no hits, and while it is posed (a fire, a door open)', () => {
    const { lod, clock } = hitVehicle()
    clock.ms = VEHICLE_REBATCH_AFTER_MS * 3
    for (let k = 0; k < 3; k++) lod.update(30, true)
    expect(lod.fused).toBe(false)
    lod.hit()
    clock.ms *= 3
    for (let k = 0; k < 3; k++) lod.update(30, true, true)
    expect(lod.fused).toBe(false)
    lod.dispose()
  })
})

describe('vehicle-lod: the owner queue', () => {
  it('merges through the queue once a budget attaches it', () => {
    const queue = createVehicleLodQueue()
    expect(queue.deferredQueue().id).toBe(DEFERRED_QUEUE_ID.VEHICLE_LOD_BATCH)
    const { root, full } = vehicle()
    const lod = createVehicleLod({ THREE } as unknown as VehicleLodKit, {} as VehicleContext, root, full, { now: () => 0, queue })
    lod.update(30, true)
    drawOnce(full)
    lod.update(30, true)
    queue.deferredQueue().attach?.()
    lod.update(30, true)
    expect(batches(root)?.children.length ?? 0, 'attached: update leaves the merge to the budget').toBe(0)
    expect(queue.deferredQueue().pending()).toBeGreaterThan(0)
    queue.deferredQueue().run(Number.POSITIVE_INFINITY, () => 0)
    expect(batches(root)?.children.length).toBe(1)
    lod.dispose()
  })

  it('keeps the DeferredQueue contract', () => {
    const queue = createVehicleLodQueue()
    const { root, full } = vehicle()
    const lod = createVehicleLod({ THREE } as unknown as VehicleLodKit, {} as VehicleContext, root, full, { now: () => 0, queue })
    lod.update(30, true)
    drawOnce(full)
    lod.update(30, true)
    // a second car on the queue: the contract needs two units waiting
    const other = vehicle()
    const otherLod = createVehicleLod({ THREE } as unknown as VehicleLodKit, {} as VehicleContext, other.root, other.full, { now: () => 0, queue })
    const fill = (): void => {
      otherLod.update(30, true)
      drawOnce(other.full)
      otherLod.update(30, true)
    }
    expect(checkDeferredQueue(queue.deferredQueue(), fill)).toEqual({ ok: true, problems: [] })
    otherLod.dispose()
    lod.dispose()
  })
})
