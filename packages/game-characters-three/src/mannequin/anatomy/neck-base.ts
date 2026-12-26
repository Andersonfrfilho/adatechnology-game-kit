import type { skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS, Three } from '../../three'
import type { RestSkin } from './rest-skin'

/**
 * What the anatomy takes of the skinning of the neck and the trunk's top (mannequin.ts, `joinNeck` and `followHead`): the skin there does not turn at two hinges. From the shoulder line up to the
 * seam the trunk shares with the neck it takes the neck's turn little by little, by its height, and from half way up the throat to the chin plate it goes from the neck's turn to the head's.
 * What lies under it turned whole with one joint instead (T1 to T3 with the thorax, C7 to C2 with the neck), so a neck that reaches back over a leaning trunk brought the skin of the nape 25 mm
 * in over spinous processes that stayed (T1 15 mm out, the trapezius 12). A spine has no hinge there either: the turn is shared by the segments from the upper thorax to the skull. So what lies
 * at a height takes the shares of the neck's and the head's turn the skin takes at that height.
 */
export type NeckShares = {
  /** The share of the thorax's and the neck's turn that is the neck's: 0 at the shoulder line and under it, 1 at the seam and over it. */
  neck(height: number): number
  /** The share that is then the head's: 0 half way down the throat and under it, 1 at the chin plate and over it. */
  head(height: number): number
}

/** The name mannequin.ts gives the trunk's upper skin; its last ring is the seam with the neck's. */
const TRUNK_SKIN = 'skin:thoracic'
/** How far down from the chin plate to the sternal notch the skin follows the head: mannequin.ts's `HEAD_FOLLOW_SHARE` (tests/anatomy-neck-base.test.ts holds the two together). */
const HEAD_FOLLOW_SHARE = 0.5

const ease = (t: number): number => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

export const neckSharesOf = (skeleton: pure.Skeleton, skin: RestSkin | undefined): NeckShares | undefined => {
  const trunk = skin?.positions[skin.names.indexOf(TRUNK_SKIN)]
  if (!trunk) return undefined
  const { measures: m, reference, index } = skeleton
  const { shoulders, neckBase } = m.sections.torso
  const from = shoulders.height
  let seam = -Infinity
  for (let k = 1; k < trunk.length; k += 3) seam = Math.max(seam, trunk[k]!)
  if (seam <= from) return undefined
  const chin = reference[index.get('head')! * 3 + 1]! + m.headAboveJoint - m.headHeight
  const notch = reference[index.get('neck')! * 3 + 1]! - (neckBase.height - (neckBase.frontHeight ?? neckBase.height))
  const free = chin - HEAD_FOLLOW_SHARE * (chin - notch)
  return { neck: (height) => ease((height - from) / (seam - from)), head: (height) => ease((height - free) / (chin - free)) }
}

/** A mesh hanging from the thorax's joint or the neck's: per vertex, its share of the way to where the other of the two joints would take it, and to where the head would. */
export type NeckBaseMesh = { readonly geometry: THREE_NS.BufferGeometry; readonly joint: 'thoracic' | 'neck'; readonly toOther: ArrayLike<number>; readonly toHead: ArrayLike<number> }

/**
 * Bends the bones of the neck and of the thorax's top with the skin (above), in place, in each mesh's own frame: `p + a (A p - p) + h (H p - p)`, with A and H where the other joint and the
 * head take the point. Returns the function to call each frame: it moves nothing while the neck and the head keep their turn, and allocates nothing.
 */
export const createNeckBend = (THREE: Three, skeleton: pure.Skeleton, nodes: ReadonlyMap<string, THREE_NS.Object3D>, meshes: readonly NeckBaseMesh[]): (() => void) => {
  const { reference, index } = skeleton
  const nodeOf = (joint: string): THREE_NS.Object3D => {
    const node = nodes.get(joint)
    if (!node) throw new Error(`anatomy: no node for joint "${joint}"`)
    return node
  }
  /** Takes a point of `from`'s frame at rest to `to`'s: the nodes stand unturned at their reference centres. */
  const atRest = (from: string, to: string): THREE_NS.Matrix4 => {
    const f = index.get(from)! * 3
    const t = index.get(to)! * 3
    return new THREE.Matrix4().makeTranslation(reference[f]! - reference[t]!, reference[f + 1]! - reference[t + 1]!, reference[f + 2]! - reference[t + 2]!)
  }
  const bent = meshes.flatMap(({ geometry, joint, toOther, toHead }) => {
    const moving: number[] = []
    for (let v = 0; v < toOther.length; v++) if (toOther[v]! > 0 || toHead[v]! > 0) moving.push(v)
    if (moving.length === 0) return []
    const position = geometry.getAttribute('position') as THREE_NS.BufferAttribute
    const normal = geometry.getAttribute('normal') as THREE_NS.BufferAttribute
    position.setUsage(THREE.DynamicDrawUsage)
    normal.setUsage(THREE.DynamicDrawUsage)
    const other = joint === 'neck' ? 'thoracic' : 'neck'
    return [{
      position,
      normal,
      rest: Float32Array.from(position.array),
      restNormals: Float32Array.from(normal.array),
      vertices: Uint32Array.from(moving),
      toOther: Float32Array.from(moving, (v) => toOther[v]!),
      toHead: Float32Array.from(moving, (v) => toHead[v]!),
      node: nodeOf(joint),
      other: nodeOf(other),
      otherAtRest: atRest(joint, other),
      headAtRest: atRest(joint, 'head'),
    }]
  })
  const nodesMoved = ['thoracic', 'neck', 'head'].map(nodeOf)
  const last = nodesMoved.map(() => new THREE.Matrix4())
  const inverse = new THREE.Matrix4()
  const byOther = new THREE.Matrix4()
  const byHead = new THREE.Matrix4()
  const thoraxInverse = new THREE.Matrix4()
  const turn = new THREE.Matrix4()
  return () => {
    let changed = false
    for (let k = 0; k < nodesMoved.length; k++) nodesMoved[k]!.updateMatrix()
    thoraxInverse.copy(nodesMoved[0]!.matrix).invert()
    for (let k = 1; k < nodesMoved.length; k++) {
      turn.copy(thoraxInverse).multiply(nodesMoved[k]!.matrix)
      if (turn.equals(last[k]!)) continue
      last[k]!.copy(turn)
      changed = true
    }
    if (!changed) return
    for (let n = 0; n < bent.length; n++) {
      const { position, normal, rest, restNormals, vertices, toOther, toHead, node, other, otherAtRest, headAtRest } = bent[n]!
      inverse.copy(node.matrix).invert()
      const a = byOther.copy(inverse).multiply(other.matrix).multiply(otherAtRest).elements
      const h = byHead.copy(inverse).multiply(nodesMoved[2]!.matrix).multiply(headAtRest).elements
      const out = position.array as Float32Array
      const outNormal = normal.array as Float32Array
      for (let k = 0; k < vertices.length; k++) {
        const i = vertices[k]! * 3
        const s = toOther[k]!
        const t = toHead[k]!
        const r = 1 - s - t
        // the three joints' moves blended (the shares sum to one), then the point and the normal through them
        const m0 = r + a[0]! * s + h[0]! * t
        const m1 = a[1]! * s + h[1]! * t
        const m2 = a[2]! * s + h[2]! * t
        const m4 = a[4]! * s + h[4]! * t
        const m5 = r + a[5]! * s + h[5]! * t
        const m6 = a[6]! * s + h[6]! * t
        const m8 = a[8]! * s + h[8]! * t
        const m9 = a[9]! * s + h[9]! * t
        const m10 = r + a[10]! * s + h[10]! * t
        const x = rest[i]!
        const y = rest[i + 1]!
        const z = rest[i + 2]!
        out[i] = m0 * x + m4 * y + m8 * z + a[12]! * s + h[12]! * t
        out[i + 1] = m1 * x + m5 * y + m9 * z + a[13]! * s + h[13]! * t
        out[i + 2] = m2 * x + m6 * y + m10 * z + a[14]! * s + h[14]! * t
        const nx = restNormals[i]!
        const ny = restNormals[i + 1]!
        const nz = restNormals[i + 2]!
        outNormal[i] = m0 * nx + m4 * ny + m8 * nz
        outNormal[i + 1] = m1 * nx + m5 * ny + m9 * nz
        outNormal[i + 2] = m2 * nx + m6 * ny + m10 * nz
      }
      position.needsUpdate = true
      normal.needsUpdate = true
    }
  }
}
