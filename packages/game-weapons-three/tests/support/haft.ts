import * as THREE from 'three'
import { HAND_FIST } from '@adatechnology/game-contracts'

/**
 * The middle and the half width of what the plane across a tool's length at `x` (in the tool's own space) cuts through, measured on its triangles: the haft, grip or hilt there.
 * Null when the plane cuts nothing.
 */
export function haftAt(tool: THREE.Object3D, x: number): { centre: THREE.Vector2; half: number } | null {
  tool.updateWorldMatrix(true, true)
  const toTool = tool.matrixWorld.clone().invert()
  const low = new THREE.Vector2(Infinity, Infinity)
  const high = new THREE.Vector2(-Infinity, -Infinity)
  const cut = (p: THREE.Vector3, q: THREE.Vector3): void => {
    if (p.x === q.x || (p.x - x) * (q.x - x) > 0) return
    const t = (x - p.x) / (q.x - p.x)
    low.min(new THREE.Vector2(p.y + (q.y - p.y) * t, p.z + (q.z - p.z) * t))
    high.max(new THREE.Vector2(p.y + (q.y - p.y) * t, p.z + (q.z - p.z) * t))
  }
  const corner = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const matrix = new THREE.Matrix4()
  tool.traverse((node) => {
    const mesh = node as THREE.Mesh
    const position = mesh.isMesh && mesh.visible ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    matrix.multiplyMatrices(toTool, mesh.matrixWorld)
    const index = mesh.geometry.getIndex()
    const count = index ? index.count : position.count
    for (let i = 0; i + 2 < count; i += 3) {
      for (let k = 0; k < 3; k++) corner[k]!.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(matrix)
      cut(corner[0]!, corner[1]!)
      cut(corner[1]!, corner[2]!)
      cut(corner[2]!, corner[0]!)
    }
  })
  if (!Number.isFinite(low.x)) return null
  return { centre: low.clone().add(high).multiplyScalar(0.5), half: Math.max(high.x - low.x, high.y - low.y) / 2 }
}

/**
 * How far (m) the hollow of a drawn fist (`HAND_FIST`, from the middle of the palm and the hand's turn in the world) is off the middle of the haft it closes on, across the haft: 0 with the
 * haft through the curled fingers, about a palm's depth with the haft through the palm, a blade's width with the hand beside the haft. Infinity when the plane there cuts nothing of the tool.
 */
export function fistOffHaft(tool: THREE.Object3D, palm: THREE.Vector3, turn: THREE.Quaternion): number {
  const hollow = new THREE.Vector3(HAND_FIST.along, -HAND_FIST.depth, 0).applyQuaternion(turn).add(palm)
  tool.updateWorldMatrix(true, false)
  const scale = new THREE.Vector3().setFromMatrixScale(tool.matrixWorld)
  const local = hollow.applyMatrix4(tool.matrixWorld.clone().invert())
  const haft = haftAt(tool, local.x)
  if (!haft) return Infinity
  return Math.hypot((local.y - haft.centre.x) * scale.y, (local.z - haft.centre.y) * scale.z)
}
