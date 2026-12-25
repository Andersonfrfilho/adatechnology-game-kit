import type * as THREE_NS from 'three'
import { markShared } from '@adatechnology/game-shapes-three'

import type { ModelKit } from './kit'
import type { WeaponModel } from './types'

/**
 * A gun made once and copied after: a handgun is drawn as some ninety pieces that are then joined into a dozen (`joinParts`), and the second gun of a kind needs only those. The copy has its own
 * nodes, transforms and glowing materials (`parts.glow`); the geometry and the kit's materials are the ones every model of the kit already shares.
 */
const made = new WeakMap<ModelKit, Map<string, WeaponModel>>()

const TURN = ['x', 'y', 'z', 'w'] as const
const copyNode = (THREE: ModelKit['THREE'], from: THREE_NS.Object3D, glows: ReadonlySet<THREE_NS.Object3D>, copies: Map<object, THREE_NS.Object3D>): THREE_NS.Object3D => {
  const mesh = from as THREE_NS.Mesh
  const own = mesh.isMesh ? new THREE.Mesh(mesh.geometry, glows.has(from) ? (mesh.material as THREE_NS.Material).clone() : mesh.material) : (from as THREE_NS.Group).isGroup ? new THREE.Group() : new THREE.Object3D()
  own.name = from.name
  own.position.copy(from.position)
  // the angles as they were set, the turn made from them: read back off the turn they could be others for the same place, and a clip adds to them
  own.rotation.copy(from.rotation)
  // a piece turned by its quaternion (a joined one) has its angles read off that: made back from them the turn is another in the last bit
  if (TURN.some((key) => !Object.is(own.quaternion[key], from.quaternion[key]))) own.quaternion.copy(from.quaternion)
  own.scale.copy(from.scale)
  own.matrix.copy(from.matrix)
  own.matrixWorld.copy(from.matrixWorld)
  own.visible = from.visible
  own.castShadow = from.castShadow
  own.receiveShadow = from.receiveShadow
  own.renderOrder = from.renderOrder
  Object.assign(own.userData, from.userData)
  copies.set(from, own)
  for (const child of from.children) own.add(copyNode(THREE, child, glows, copies))
  return own
}

/** The parts with every node changed for its copy. */
const copyValue = (value: unknown, copies: ReadonlyMap<object, THREE_NS.Object3D>): unknown => {
  if (typeof value !== 'object' || value === null) return value
  const copy = copies.get(value)
  if (copy) return copy
  if (Array.isArray(value)) return value.map((each) => copyValue(each, copies))
  const out: Record<string, unknown> = {}
  for (const key in value) out[key] = copyValue((value as Record<string, unknown>)[key], copies)
  return out
}

export const copyModel = (kit: ModelKit, { id, root, inner, parts }: WeaponModel): WeaponModel => {
  const copies = new Map<object, THREE_NS.Object3D>()
  const own = copyNode(kit.THREE, root, new Set(parts.glow), copies) as THREE_NS.Group
  return { id, root: own, inner: copies.get(inner) as THREE_NS.Group, parts: copyValue(parts, copies) as WeaponModel['parts'] }
}

/** The model of `key`, built the first time and copied from it every time, so what is done to one never reaches the next. */
export const copiedModel = (kit: ModelKit, key: string, build: () => WeaponModel): WeaponModel => {
  const models = made.get(kit) ?? new Map<string, WeaponModel>()
  made.set(kit, models)
  let first = models.get(key)
  if (!first) {
    models.set(key, (first = build()))
    // every copy draws the first one's geometry: a gun put away must not free it under the others
    first.root.traverse((object) => void ((object as THREE_NS.Mesh).isMesh && markShared((object as THREE_NS.Mesh).geometry)))
  }
  return copyModel(kit, first)
}
