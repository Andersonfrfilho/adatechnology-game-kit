import * as THREE from 'three'
import type { HandPose } from '@adatechnology/game-contracts'
import { drawnSolidsOf } from '../../src/models/drawn-solids'

/** A palm and the base of the fingers as a box, metres: along the fingers, through the hand (back to palm) and across it. */
export const PALM_BOX = { length: 0.09, thickness: 0.03, width: 0.085 } as const
const GRID = [-0.5, -0.25, 0, 0.25, 0.5] as const

const inverse = new THREE.Matrix4()
const local = new THREE.Vector3()

/** The sample points of a hand's palm volume (world space) for a pose: a grid over the whole box, faces included. */
export function palmPoints(pose: HandPose): THREE.Vector3[] {
  const quaternion = new THREE.Quaternion(...pose.quaternion)
  const origin = new THREE.Vector3(...pose.position)
  const points: THREE.Vector3[] = []
  for (const x of GRID) for (const y of GRID) for (const z of GRID) points.push(new THREE.Vector3(x * PALM_BOX.length, y * PALM_BOX.thickness, z * PALM_BOX.width).applyQuaternion(quaternion).add(origin))
  return points
}

/** Meshes with a box of geometry (the solid volumes of a weapon); the ones under `skip` are left out. */
export function solidMeshes(root: THREE.Object3D, skip: readonly THREE.Object3D[]): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = []
  const inside = (node: THREE.Object3D | null): boolean => (node ? skip.includes(node) || inside(node.parent) : false)
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || !mesh.visible || inside(mesh)) return
    mesh.geometry.computeBoundingBox()
    meshes.push(mesh)
  })
  return meshes
}

/**
 * How deep (m) the palm volume is inside the solid blocks `meshes` draw at its deepest sample, with the mesh that holds it. A gun joined by material is one mesh of many blocks
 * (`drawnSolidsOf`): the box round all of them would fill the air between the stock and the handguard.
 */
export function palmDepth(pose: HandPose, meshes: readonly THREE.Mesh[]): { depth: number; mesh: THREE.Mesh | null } {
  let depth = 0
  let found: THREE.Mesh | null = null
  const points = palmPoints(pose)
  const turn = new THREE.Quaternion()
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false)
    inverse.copy(mesh.matrixWorld).invert()
    const scale = new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld)
    const locals = points.map((point) => point.clone().applyMatrix4(inverse))
    for (const { center, half, rotation } of drawnSolidsOf(THREE, mesh)) {
      turn.set(...rotation).invert()
      for (const point of locals) {
        local.copy(point)
        local.x -= center[0]
        local.y -= center[1]
        local.z -= center[2]
        local.applyQuaternion(turn)
        const into = Math.min((half[0] - Math.abs(local.x)) * scale.x, (half[1] - Math.abs(local.y)) * scale.y, (half[2] - Math.abs(local.z)) * scale.z)
        if (into > depth) {
          depth = into
          found = mesh
        }
      }
    }
  }
  return { depth, mesh: found }
}
