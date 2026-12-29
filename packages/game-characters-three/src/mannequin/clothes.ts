import type * as THREE_NS from 'three'

/**
 * Clothes as colour regions of the skin (the mannequin has no garments yet): the skin of the trunk and the upper arms takes `upper` (a short-sleeved shirt), the skin of the pelvis, thighs and
 * shins takes `lower` (trousers), the feet `boots` (bodies drawn piece by piece only), `sleeves: 'long'` takes the shirt down to the wrists and `gloves` colours the hands; `torn` (0..1) is the share of the cloth torn away in patches about `patch` metres wide (default 0.16;
 * baked bodies only), where the skin shows. A design device, not a garment: the cloth is the skin's own surface, so it bends with the body and costs no vertex.
 */
export type MannequinClothes = { readonly upper?: number; readonly lower?: number; readonly boots?: number; readonly sleeves?: 'long'; readonly gloves?: number; readonly torn?: number; readonly patch?: number }

/** The joints whose pieces the clothes cover. */
export const UPPER_JOINTS: readonly string[] = ['lumbar', 'thoracic', 'clavicleL', 'clavicleR', 'shoulderL', 'shoulderR']
export const LOWER_JOINTS: readonly string[] = ['pelvis', 'hipL', 'hipR', 'kneeL', 'kneeR']
const FOREARM_JOINTS: readonly string[] = ['elbowL', 'elbowR', 'forearmL', 'forearmR']
const HAND = /^(wrist|thumb|index|middle|ring|little)/
/** The joints whose pieces the shirt covers. */
export const upperJointsOf = (clothes: MannequinClothes): readonly string[] => (clothes.sleeves === 'long' ? [...UPPER_JOINTS, ...FOREARM_JOINTS] : UPPER_JOINTS)
const FOOT = /^(ankle|subtalar|midfoot|ball|toe|foot)/
const CLOTH_ROUGHNESS = 0.92

type Three = typeof THREE_NS
type Dressed = { readonly root: THREE_NS.Object3D; readonly nodes: ReadonlyMap<string, THREE_NS.Object3D> }

const colorFor = (joint: string, clothes: MannequinClothes): number | undefined => {
  if (upperJointsOf(clothes).includes(joint)) return clothes.upper
  if (LOWER_JOINTS.includes(joint)) return clothes.lower
  if (HAND.test(joint)) return clothes.gloves
  return FOOT.test(joint) ? clothes.boots : undefined
}

/** Dresses a body drawn piece by piece (`createMannequin`): the skin and the joint discs of each covered part take a cloth material of its colour. */
export function dressMannequin(THREE: Three, { root, nodes }: Dressed, clothes: MannequinClothes, plain: readonly THREE_NS.Material[]): void {
  const jointOf = new Map([...nodes].map(([id, node]) => [node, id]))
  const cloths = new Map<number, THREE_NS.Material>()
  const clothOf = (color: number): THREE_NS.Material => {
    const known = cloths.get(color)
    if (known) return known
    const made = new THREE.MeshStandardMaterial({ color, roughness: CLOTH_ROUGHNESS, metalness: 0 })
    cloths.set(color, made)
    return made
  }
  root.traverse((node) => {
    const mesh = node as THREE_NS.Mesh
    if (!mesh.isMesh) return
    let at: THREE_NS.Object3D | null = mesh
    while (at && !jointOf.has(at)) at = at.parent
    const color = at ? colorFor(jointOf.get(at)!, clothes) : undefined
    if (color === undefined) return
    const dressed = (material: THREE_NS.Material): THREE_NS.Material => (plain.includes(material) ? clothOf(color) : material)
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(dressed) : dressed(mesh.material)
  })
}
