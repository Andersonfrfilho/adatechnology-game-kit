import type * as THREE_NS from 'three'

import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import type { VehicleContext, VehicleKit } from '@adatechnology/game-vehicles'
import type { VehicleLod, VehicleLodKit } from '@adatechnology/game-vehicles-three'
import { createVehicleColliders, createVehicleLod, primaryPaint } from '@adatechnology/game-vehicles-three'
import type { KitWorld } from '@adatechnology/game-kit-defaults/world'

type Three = typeof THREE_NS

/** Triangles of collider work per call of the world: a car fills in over about ten of them. */
const COLLIDER_BUDGET = 4000

/** After every system that moves or damages a vehicle, before the draw. */
const LOD_ORDER = 200

/**
 * What a standing vehicle needs of a world: the destruction world (a `KitWorld` or a page's own). With the frame, the view and the batch queue of a `KitWorld`, a vehicle something touched
 * draws through its level of detail; without them it draws part by part.
 */
export type VehicleWorldHost = { readonly destruction: { readonly world: KitWorld['destruction']['world'] } } & Partial<Pick<KitWorld, 'frame' | 'view' | 'staticBatchQueue'>>

/** A fire chars the parts with no event and smoke is drawn by the full model: a vehicle giving off either is not fused. A parked one's exhaust gives off nothing. */
const givesOff = (vehicle: VehicleContext): boolean => {
  for (const emitter of vehicle.emitters) if (emitter.kind !== 'exhaust') return true
  return false
}

export type StandVehicleParams = {
  readonly THREE: Three
  readonly scene: THREE_NS.Object3D
  /** The kit the drawn vehicle was built with. */
  readonly kit: VehicleKit
  /** The model in the fleet. */
  readonly key: string
  /** The object's id in the destruction world. */
  readonly id: string
  /** The drawn vehicle where it stands (`game-vehicles-three`: centred on x and z, wheels on y = 0, front on +z), already placed. */
  readonly drawn: THREE_NS.Object3D
  /** The colour the drawn body was built with. */
  readonly color?: string | null
}

export type StandingVehicle = {
  /** The ground it takes, x0, z0, x1, z1: what a walk grid marks solid. */
  readonly footprint: readonly [number, number, number, number]
  /** How tall it stands. */
  readonly height: number
  dispose(): void
}

/**
 * A vehicle that stands in the world: the same destructible the vehicles area hosts (`createVehicleDestructible` with the colliders of what the model draws), registered in the world's
 * destruction, so shots, blasts and debris stop on it. The light drawing stands until something first touches it; from then on the destructible's own model is drawn, with its damage, batched near
 * and fused far (`createVehicleLod`): part by part it is hundreds of draw calls, and one blast touches a whole street of parked vehicles.
 */
export function standVehicle(world: VehicleWorldHost, { THREE, scene, kit, key, id, drawn, color }: StandVehicleParams): StandingVehicle {
  drawn.updateMatrixWorld(true)
  const measured = new THREE.Box3().setFromObject(drawn)
  const item = buildVehicleItem(kit, key, { lod: true })
  const paint = color ? primaryPaint(item.vehicle) : null
  if (paint && color) paint.color.set(color)
  item.root.updateMatrixWorld(true)
  // the destructible's frame is put where the drawing is: the same turn, the middle of the model over the drawing's and its wheels on the same ground
  const own = new THREE.Box3().setFromObject(item.root)
  const rotation = drawn.getWorldQuaternion(new THREE.Quaternion())
  const middle = new THREE.Vector3((own.min.x + own.max.x) / 2, own.min.y, (own.min.z + own.max.z) / 2).applyQuaternion(rotation)
  item.root.position.copy(drawn.getWorldPosition(new THREE.Vector3())).sub(middle)
  item.root.quaternion.copy(rotation)
  item.root.updateMatrixWorld(true)

  const destructible = createVehicleDestructible(kit, item.vehicle, { id, frame: item.root, puddles: false })
  const colliders = createVehicleColliders(THREE, destructible, item.root, { budget: COLLIDER_BUDGET })
  destructible.colliders = colliders.pieces
  destructible.collidersPending = colliders.isPending
  const { position } = item.root
  world.destruction.world.register(destructible, { id, position: [position.x, position.y, position.z], rotation: [rotation.x, rotation.y, rotation.z, rotation.w] })
  let lod: VehicleLod | undefined
  let stopLod: (() => void) | undefined
  const drawLod = ({ frame, view, staticBatchQueue }: VehicleWorldHost): void => {
    if (!frame || !view) return
    const level = createVehicleLod(kit as VehicleKit & VehicleLodKit, item.vehicle, item.root, item.root.children[0]!, staticBatchQueue ? { queue: staticBatchQueue } : {})
    lod = level
    const system = (): void => level.update(view.camera.position.distanceTo(item.root.position), true, givesOff(item.vehicle))
    stopLod = frame.add(system, { phase: 'lateSimulate', order: LOD_ORDER, id: 'scene.vehicle-lod' })
  }
  let isShown = false
  const stop = world.destruction.world.on('*', (event) => {
    if (event.object !== id) return
    lod?.hit()
    if (isShown) return
    isShown = true
    scene.add(item.root)
    drawn.visible = false
    drawLod(world)
  })
  return {
    footprint: [measured.min.x, measured.min.z, measured.max.x, measured.max.z],
    height: measured.max.y,
    dispose() {
      stop()
      stopLod?.()
      lod?.dispose()
      if (world.destruction.world.has(id)) world.destruction.world.remove(id)
      destructible.dispose?.()
      item.root.removeFromParent()
      kit.dispose(item.vehicle)
      drawn.visible = true
    },
  }
}
