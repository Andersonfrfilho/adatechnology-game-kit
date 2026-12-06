/**
 * A garment that covers the trunk, the arms or the legs is a copy of the body's own meshes a little wider than they are, so it has the exact shape of the part it covers.
 */
import type * as THREE_NS from 'three'

/** How much wider a worn garment is than the body part it covers; a layer over another (trousers over a shirt's hem) stands one step more out. */
export const SHELL_GROWTH = 1.1
export const OVER_GROWTH = 1.16

/** How much of the upper arm a short sleeve covers. */
const SHORT_SLEEVE = 0.55

export type ShellOptions = { readonly growth?: number; readonly keep?: number }

/** The shell of one body mesh: same geometry, place and turn, wider across; `keep` (0..1) shortens it from its far end, the end near the bone's origin stays. */
export const shellOf = (THREE: typeof THREE_NS, source: THREE_NS.Mesh, material: THREE_NS.Material, options: ShellOptions = {}): THREE_NS.Mesh | null => {
  if (!source.parent || source.scale.lengthSq() === 0) return null
  const growth = options.growth ?? SHELL_GROWTH
  const keep = options.keep ?? 1
  const shell = new THREE.Mesh(source.geometry, material)
  shell.position.copy(source.position)
  shell.quaternion.copy(source.quaternion)
  shell.scale.set(source.scale.x * growth, source.scale.y * keep, source.scale.z * growth)
  if (keep < 1) {
    source.geometry.computeBoundingBox()
    const length = (source.geometry.boundingBox?.getSize(new THREE.Vector3()).y ?? 0) * source.scale.y
    shell.position.add(new THREE.Vector3(0, (length * (1 - keep)) / 2, 0).applyQuaternion(source.quaternion))
  }
  return shell
}

export const shortSleeveKeep = SHORT_SLEEVE
