import type { THREE_NS, Three } from '../three'
import type { Mannequin } from './mannequin'
import type { Ring } from './loft'

/** One arm vertex found inside another piece: the two pieces (`piece@node`) and how deep it is, metres. */
export type Penetration = { readonly a: string; readonly b: string; readonly depth: number }

const ARM = /^skin:(upperArm|forearm|palm|(?:thumb|index|middle|ring|little)(?:CMC|MCP|PIP|DIP|IP))$/
type Lofted = { readonly mesh: THREE_NS.Mesh; readonly id: string; readonly rings: readonly Ring[]; readonly box: THREE_NS.Box3; readonly inverse: THREE_NS.Matrix4 }

/**
 * Interpenetration of the arms with the body, from the pieces' own sections (the rings they are lofted through): every vertex of each arm piece (upper arm, forearm, palm,
 * every phalanx and the thumb) is looked up in every other lofted piece that is not part of the same arm, as a point in an elliptic ring stack; its depth is how far inside the
 * ellipse it lies, as a share of the ring's smaller semi-axis (a lower bound of the distance to the surface). Deeper than `tolerance` is reported, the deepest per pair.
 * The upper arm and the thorax meet at the shoulder by construction (the shoulder section is the biacromial breadth): the upper arm is not tested against the thorax above
 * `shoulderLevel`, a height in the thoracic piece's own frame (the chest level, where the skeleton's rest abduction clears the arm from the trunk).
 */
export const penetrationsOf = (THREE: Three, mannequin: Mannequin, shoulderLevel: number, tolerance = 0.002): Penetration[] => {
  mannequin.root.updateMatrixWorld(true)
  const pieces: Lofted[] = []
  mannequin.root.traverse((object) => {
    const mesh = object as THREE_NS.Mesh
    const rings = mesh.userData.rings as readonly Ring[] | undefined
    if (!mesh.isMesh || !rings || !mesh.name || mesh.name === 'jaw') return
    const box = new THREE.Box3().setFromObject(mesh)
    pieces.push({ mesh, id: `${mesh.name}@${mesh.parent?.name ?? ''}`, rings: [...rings].sort((p, q) => p.y - q.y), box, inverse: mesh.matrixWorld.clone().invert() })
    // the lower trunk goes on into both thighs: each is its own ring stack in its hip's frame (the left's rings, mirrored for the right)
    const thighs = mesh.userData.thighRings as readonly Ring[] | undefined
    if (!thighs) return
    for (const [id, sign] of [['hipL', 1], ['hipR', -1]] as const) {
      const hip = mannequin.nodes.get(id)
      if (!hip) continue
      pieces.push({ mesh, id: `skin:thigh@${id}`, rings: thighs.map((ring) => ({ ...ring, cx: sign * (ring.cx ?? 0) })).sort((p, q) => p.y - q.y), box, inverse: hip.matrixWorld.clone().invert() })
    }
  })
  const side = (p: Lofted): string => p.mesh.parent?.name.slice(-1) ?? ''
  const depthIn = (piece: Lofted, point: THREE_NS.Vector3, local: THREE_NS.Vector3): number => {
    local.copy(point).applyMatrix4(piece.inverse)
    const { rings } = piece
    if (local.y < rings[0]!.y || local.y > rings[rings.length - 1]!.y) return 0
    let k = 0
    while (k < rings.length - 2 && local.y > rings[k + 1]!.y) k++
    const a = rings[k]!
    const b = rings[k + 1]!
    const t = b.y > a.y ? (local.y - a.y) / (b.y - a.y) : 0
    const lerp = (p: number, q: number): number => p + (q - p) * t
    const breadth = lerp(a.breadth, b.breadth)
    const depth = lerp(a.depth, b.depth)
    const u = Math.hypot((local.x - lerp(a.cx ?? 0, b.cx ?? 0)) / (breadth / 2), (local.z - lerp(a.cz ?? 0, b.cz ?? 0)) / (depth / 2))
    return u >= 1 ? 0 : (1 - u) * (Math.min(breadth, depth) / 2)
  }
  const worst = new Map<string, Penetration>()
  const point = new THREE.Vector3()
  const local = new THREE.Vector3()
  for (const arm of pieces) {
    if (!ARM.test(arm.mesh.name)) continue
    const position = arm.mesh.geometry.getAttribute('position')
    const upper = arm.mesh.name === 'skin:upperArm'
    for (const other of pieces) {
      if (other === arm || (ARM.test(other.mesh.name) && side(other) === side(arm))) continue
      if (!arm.box.clone().expandByScalar(0.01).intersectsBox(other.box)) continue
      for (let v = 0; v < position.count; v++) {
        point.fromBufferAttribute(position, v).applyMatrix4(arm.mesh.matrixWorld)
        const depth = depthIn(other, point, local)
        if (upper && other.mesh.name === 'skin:thoracic' && local.y > shoulderLevel) continue
        if (depth <= tolerance) continue
        const key = `${arm.id}|${other.id}`
        if (depth > (worst.get(key)?.depth ?? 0)) worst.set(key, { a: arm.id, b: other.id, depth })
      }
    }
  }
  return [...worst.values()].sort((p, q) => q.depth - p.depth)
}
