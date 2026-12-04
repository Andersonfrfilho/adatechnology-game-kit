import type { ProxyBox } from '@adatechnology/game-contracts'

import type { Matrix4, Object3D } from '../three-types'
import type { Three } from '../types'
import type { LocalBox, PartDef } from './model'
import { vehicleProxy } from './proxy'

/** A drawn mesh as the measure reads it: its vertices. */
type DrawnMesh = Object3D & { isMesh?: boolean; geometry?: { attributes?: { position?: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number } } } }

export interface VehicleProxyOptions {
  readonly THREE: Three
  /** `c.vehicle` now (it is another one after a reset): the parts' boxes and the measured boxes are in its coordinates. */
  readonly vehicle: () => Object3D
  readonly parts: () => readonly Pick<PartDef, 'role' | 'box'>[]
  /** The frame `describe()` answers in. */
  readonly frame: () => Object3D
  /** The meshes that are drawn (not hidden, not a decal or a copy for drawing). */
  readonly drawn: (o: Object3D) => boolean
}

/** The vehicle's proxy as `DestructibleImpl.proxy` hands it: measured once, placed again when the vehicle moves in its frame. */
export interface VehicleProxy {
  /** The boxes in the frame, the same array while the vehicle stands as before in it; undefined when it draws nothing. */
  boxes(): readonly ProxyBox[] | undefined
  /** Measure again at the next `boxes()` (a vehicle built again). */
  reset(): void
}

/** The boxes (`vehicleProxy`) of every vertex `vehicle` draws, in its own coordinates. */
function measureBoxes(options: VehicleProxyOptions, vehicle: Object3D): LocalBox[] {
  const { THREE } = options
  const builder = vehicleProxy(options.parts())
  vehicle.updateWorldMatrix(true, true)
  const toVehicle = new THREE.Matrix4().copy(vehicle.matrixWorld).invert()
  const meshToVehicle = new THREE.Matrix4()
  const e = meshToVehicle.elements
  vehicle.traverse((o: Object3D) => {
    const mesh = o as DrawnMesh
    const position = mesh.isMesh ? mesh.geometry?.attributes?.position : undefined
    if (!position || !options.drawn(o)) return
    meshToVehicle.multiplyMatrices(toVehicle, o.matrixWorld)
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
      builder.add(e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, e[2]! * x + e[6]! * y + e[10]! * z + e[14]!)
    }
  })
  return builder.boxes()
}

/** `boxes` (vehicle coordinates) turned and placed by `toFrame`. */
function placeBoxes(THREE: Three, boxes: readonly LocalBox[], toFrame: Matrix4): ProxyBox[] {
  const turn = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  toFrame.decompose(new THREE.Vector3(), turn, scale)
  return boxes.map((box) => {
    const centre = new THREE.Vector3(box.center[0], box.center[1], box.center[2]).applyMatrix4(toFrame)
    return {
      center: [centre.x, centre.y, centre.z],
      half: [(box.size[0] / 2) * Math.abs(scale.x), (box.size[1] / 2) * Math.abs(scale.y), (box.size[2] / 2) * Math.abs(scale.z)],
      rotation: [turn.x, turn.y, turn.z, turn.w],
    }
  })
}

/** Writes the pose (position, turn, scale) of `from` and each node above it up to `to` (or the scene's top) into `key` from `at`; answers where it ended. */
function writePose(key: number[], at: number, from: Object3D, to: Object3D | null): number {
  for (let node: Object3D | null = from; node && node !== to; node = node.parent) {
    const { position: p, quaternion: q, scale: s } = node
    key[at] = p.x
    key[at + 1] = p.y
    key[at + 2] = p.z
    key[at + 3] = q.x
    key[at + 4] = q.y
    key[at + 5] = q.z
    key[at + 6] = q.w
    key[at + 7] = s.x
    key[at + 8] = s.y
    key[at + 9] = s.z
    at += 10
  }
  return at
}

/** True when `node` is `ancestor` or below it. */
function isUnder(node: Object3D, ancestor: Object3D): boolean {
  for (let q: Object3D | null = node; q; q = q.parent) if (q === ancestor) return true
  return false
}

/**
 * The vehicle's proxy (`vehicleProxy`) from every vertex it draws as built, measured at the first `boxes()`; the boxes follow the vehicle when it turns or
 * sinks in its frame (a rollover, a lost wheel, a blast's tilt), so they stand where it is drawn.
 */
export function createVehicleProxy(options: VehicleProxyOptions): VehicleProxy {
  const { THREE } = options
  let local: LocalBox[] | undefined
  let placed: readonly ProxyBox[] | undefined
  let key: number[] = []
  const next: number[] = []
  return {
    boxes() {
      const vehicle = options.vehicle()
      const frame = options.frame()
      local ??= measureBoxes(options, vehicle)
      if (local.length === 0) return undefined
      // the pose of every node between the vehicle and the frame (and the frame's own when it is not above the vehicle): the boxes are placed again when one moves
      let length = writePose(next, 0, vehicle, frame)
      if (!isUnder(vehicle, frame)) length = writePose(next, length, frame, null)
      next.length = length
      let same = placed !== undefined && key.length === length
      for (let i = 0; same && i < length; i++) same = key[i] === next[i]
      if (same) return placed
      key = next.slice()
      vehicle.updateWorldMatrix(true, false)
      frame.updateWorldMatrix(true, false)
      placed = placeBoxes(THREE, local, new THREE.Matrix4().copy(frame.matrixWorld).invert().multiply(vehicle.matrixWorld))
      return placed
    },
    reset() {
      local = undefined
      placed = undefined
    },
  }
}
