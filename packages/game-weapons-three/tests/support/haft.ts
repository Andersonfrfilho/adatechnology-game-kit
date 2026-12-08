import * as THREE from 'three'
import { HAND_FIST } from '@adatechnology/game-contracts'

import { fistRound } from '../../src/fx/hand-hold'

/**
 * The middle and the half width of what the plane across a tool's length at `x` (in the tool's own space) cuts through, measured on its triangles: the haft, grip or hilt there.
 * Null when the plane cuts nothing.
 */
export function haftAt(tool: THREE.Object3D, x: number): { centre: THREE.Vector2; half: number; thick: number } | null {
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
  return { centre: low.clone().add(high).multiplyScalar(0.5), half: Math.max(high.x - low.x, high.y - low.y) / 2, thick: (high.x - low.x) / 2 }
}

/**
 * Where the hollow of a fist (from the middle of the palm and the hand's turn in the world) is, in the world: `fistRound` of the haft drawn there, measured on its triangles across the
 * palm (the tool's y), the way the hold places it. A haft thicker than the bar `HAND_FIST` was measured on sits deeper in the palm.
 */
export function fistHollow(tool: THREE.Object3D, palm: THREE.Vector3, turn: THREE.Quaternion): THREE.Vector3 {
  tool.updateWorldMatrix(true, false)
  const scale = new THREE.Vector3().setFromMatrixScale(tool.matrixWorld)
  const toTool = tool.matrixWorld.clone().invert()
  const at = (along: number, depth: number): THREE.Vector3 => new THREE.Vector3(along, -depth, 0).applyQuaternion(turn).add(palm)
  const first = at(HAND_FIST.along, HAND_FIST.depth)
  const haft = haftAt(tool, first.clone().applyMatrix4(toTool).x)
  const round = fistRound(haft ? haft.thick * scale.y : null)
  return at(round.along, round.depth)
}

/**
 * How far (m) the hollow of a drawn fist (`fistHollow`) is off the middle of the haft it closes on, across the haft: 0 with the haft through the curled fingers, about a palm's depth with
 * the haft through the palm, a blade's width with the hand beside the haft. Infinity when the plane there cuts nothing of the tool.
 */
export function fistOffHaft(tool: THREE.Object3D, palm: THREE.Vector3, turn: THREE.Quaternion): number {
  const hollow = fistHollow(tool, palm, turn)
  const scale = new THREE.Vector3().setFromMatrixScale(tool.matrixWorld)
  const local = hollow.applyMatrix4(tool.matrixWorld.clone().invert())
  const haft = haftAt(tool, local.x)
  if (!haft) return Infinity
  return Math.hypot((local.y - haft.centre.x) * scale.y, (local.z - haft.centre.y) * scale.z)
}
