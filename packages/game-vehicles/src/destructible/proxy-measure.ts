import type { ProxyBox } from '@adatechnology/game-contracts'

import type { Matrix4, Object3D } from '../three-types'
import type { Three } from '../types'
import type { PartDef } from './model'
import { vehicleProxy } from './proxy'

/** A drawn mesh as the measure reads it: its vertices. */
type DrawnMesh = Object3D & { isMesh?: boolean; geometry?: { attributes?: { position?: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number } } } }

export interface MeasureProxyOptions {
  readonly THREE: Three
  /** `c.vehicle`: the parts' boxes and the proxy's are in its coordinates. */
  readonly vehicle: Object3D
  readonly parts: readonly Pick<PartDef, 'role' | 'box'>[]
  /** From `vehicle` to the frame `describe()` answers in. */
  readonly toFrame: Matrix4
  /** The meshes that are drawn (not hidden, not a decal or a copy for drawing). */
  readonly drawn: (o: Object3D) => boolean
}

/** The vehicle's proxy (`vehicleProxy`) from every vertex it draws now, in the frame: each box turned and placed by `toFrame`. */
export function measureVehicleProxy(options: MeasureProxyOptions): ProxyBox[] {
  const { THREE, vehicle, toFrame } = options
  const builder = vehicleProxy(options.parts)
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
  const turn = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  toFrame.decompose(new THREE.Vector3(), turn, scale)
  return builder.boxes().map((box) => {
    const centre = new THREE.Vector3(box.center[0], box.center[1], box.center[2]).applyMatrix4(toFrame)
    return {
      center: [centre.x, centre.y, centre.z],
      half: [(box.size[0] / 2) * Math.abs(scale.x), (box.size[1] / 2) * Math.abs(scale.y), (box.size[2] / 2) * Math.abs(scale.z)],
      rotation: [turn.x, turn.y, turn.z, turn.w],
    }
  })
}
