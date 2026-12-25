import type { skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS, Three } from '../three'

/** Sides of a drum, and how far in and how round its ends are (shares of its radius and of its height). */
const SIDES = 10
const RIM = { radius: 0.72, height: 0.12 } as const
/** A limb's drum goes past its joints by this share of its radius, so that a bent elbow or knee leaves no light between two of them. */
const PAST_JOINT = 0.6
const TORSO = ['pelvis', 'lumbar', 'thoracic'] as const
const LIMBS = [
  ['shoulder', 'elbow', 'upperArm'],
  ['elbow', 'wrist', 'forearm'],
  ['hip', 'knee', 'thigh'],
  ['knee', 'ankle', 'shank'],
] as const

export type BodyShadow = { readonly mesh: THREE_NS.InstancedMesh; /** The drums go where the body's joints are now. */ follow(): void }

/**
 * The shadow a body throws: drums of the sizes its skin is lofted through, one per segment, in ONE draw of the shadow map. The skin itself is some fifty pieces, each of which would
 * be drawn once more per light. Nothing of it is in the camera's picture, and a ray or a box finds nothing: it has no instances but while the shadow map is drawn.
 */
export const createBodyShadow = (THREE: Three, skeleton: pure.Skeleton, nodes: ReadonlyMap<string, THREE_NS.Object3D>): BodyShadow => {
  const { measures: m, reference, index } = skeleton
  const drums: { readonly node: THREE_NS.Object3D; readonly local: THREE_NS.Matrix4 }[] = []
  const at = (id: string): THREE_NS.Vector3 => new THREE.Vector3().fromArray(reference as unknown as number[], index.get(id)! * 3)
  const up = new THREE.Vector3(0, 1, 0)
  /** A drum from `from` to `to` (the reference pose), `across` wide and `deep` from front to back. */
  const drum = (joint: string, from: THREE_NS.Vector3, to: THREE_NS.Vector3, across: number, deep: number): void => {
    const axis = to.clone().sub(from)
    const length = axis.length()
    drums.push({
      node: nodes.get(joint)!,
      local: new THREE.Matrix4().compose(from.clone().add(to).multiplyScalar(0.5).sub(at(joint)), new THREE.Quaternion().setFromUnitVectors(up, axis.divideScalar(length)), new THREE.Vector3(across / 2, length, deep / 2)),
    })
  }
  const { torso, neck, head, hand, foot } = m.sections
  const levels = Object.values(torso).sort((a, b) => a.height - b.height)
  for (let i = 0; i + 1 < levels.length; i++) {
    const [low, high] = [levels[i]!, levels[i + 1]!]
    if (high.height - low.height < 0.005) continue
    const middle = (low.height + high.height) / 2
    const carrier = [...TORSO].reverse().find((id) => at(id).y <= middle) ?? 'pelvis'
    // each a little into the next: the spine bends between them
    const lap = (high.height - low.height) * 0.2
    const z = (low.front - low.back + high.front - high.back) / 4
    drum(carrier, new THREE.Vector3(0, low.height - lap, z), new THREE.Vector3(0, high.height + lap, z), (low.breadth + high.breadth) / 2, (low.depth + high.depth) / 2)
  }
  drum('neck', at('neck'), at('head'), neck.breadth, neck.depth)
  const skull = new THREE.Vector3(0, 0, at('head').z + head.length / 2 - head.behindJoint)
  drum('head', skull.clone().setY(m.stature - head.height), skull.clone().setY(m.stature), head.breadth, head.length)
  for (const side of ['L', 'R'] as const) {
    for (const [from, to, part] of LIMBS) {
      const { proximal, mid, distal } = m.sections[part]
      const thick = (proximal.breadth + proximal.depth + 2 * (mid.breadth + mid.depth) + distal.breadth + distal.depth) / 8
      const [start, end] = [at(`${from}${side}`), at(`${to}${side}`)]
      const past = end.clone().sub(start).setLength((PAST_JOINT * thick) / 2)
      drum(`${from}${side}`, start.clone().sub(past), end.clone().add(past), thick, thick)
    }
    const wrist = at(`wrist${side}`)
    // palm and fingers in one, half closed: thicker than the palm, shorter than the hand
    drum(`wrist${side}`, wrist, wrist.clone().add(at(`middleMCP${side}`).sub(wrist).setLength(hand.length * 0.8)), hand.thickness * 1.6, hand.breadth)
    const ankle = at(`ankle${side}`)
    const heel = ankle.z - foot.length * 0.25
    drum(`ankle${side}`, new THREE.Vector3(ankle.x, foot.instepHeight / 2, heel), new THREE.Vector3(ankle.x, foot.instepHeight / 2, heel + foot.length), foot.breadth, foot.instepHeight)
  }
  const { radius, height } = RIM
  const outline = [[0, -0.5], [radius, -0.5], [1, height - 0.5], [1, 0.5 - height], [radius, 0.5], [0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y))
  const mesh = new THREE.InstancedMesh(new THREE.LatheGeometry(outline, SIDES), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), drums.length)
  mesh.name = 'body-shadow'
  mesh.castShadow = true
  mesh.frustumCulled = false
  mesh.count = 0
  mesh.onBeforeShadow = () => {
    mesh.count = drums.length
  }
  mesh.onAfterShadow = () => {
    mesh.count = 0
  }
  const placed = new THREE.Matrix4()
  const one = new THREE.Vector3(1, 1, 1)
  const follow = (): void => {
    for (let i = 0; i < drums.length; i++) {
      const { node, local } = drums[i]!
      placed.compose(node.position, node.quaternion, one).multiply(local).toArray(mesh.instanceMatrix.array, i * 16)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
  follow()
  return { mesh, follow }
}
