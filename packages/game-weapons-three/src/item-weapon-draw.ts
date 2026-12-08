import type * as THREE_NS from 'three'
import { markKitOrigin } from '@adatechnology/game-contracts'
import type { WeaponDef } from '@adatechnology/game-weapons'

import { DEFAULT_ITEM_MODELS } from './item-models'
import type { ItemModels } from './item-models'

export type DrawItemWeaponParams = {
  readonly THREE: typeof THREE_NS
  readonly def: Pick<WeaponDef, 'id'>
  readonly items: ItemModels | undefined
  /** The item model id that draws the weapon. */
  readonly itemId: string
  readonly turn: number
  /** Quarter turns about z after `turn`: stands a flat item up on its edge (the brass knuckles worn with the rings facing forward). */
  readonly roll?: number
  readonly flip: boolean
  /** The way the blade's edge faces in the item model's own frame (`WeaponItemModel.edge`): the drawn weapon is turned about its length so that edge faces +z. */
  readonly edge?: readonly [number, number, number] | undefined
  /** Where the hands close, as fractions of the length from its middle (-0.5 the tail, 0.5 the head): the right hand's `handle`, the left hand's `support`. */
  readonly grips?: WeaponGrips | undefined
}

/** The hands on a long tool held in both: the right hand's grip and the left hand's, as fractions of the length from its middle (-0.5 the tail, 0.5 the head). */
export interface WeaponGrips {
  readonly handle: number
  readonly support?: number
  /**
   * Where the right hand closes while the tool is carried at rest, when that is farther up the haft than `handle`: a sledgehammer or a bat is swung with the hands together and carried
   * with them apart (owner, 2026-12-08: two distinct fists, the upper one clearly up the handle). The hand slides down to `handle` as a blow starts. `handle` when absent.
   */
  readonly rest?: number
  /** The haft is round where the hands close, so it turns freely in a closed fist (a bat, a pipe): the support hand takes on it the roll its forearm cannot (`HandTargets.slideL.round`). */
  readonly round?: boolean
  /** Where the right hand closes when a fraction of the length is not enough: metres along the weapon from its centre and above its underside (the brass knuckles gripped through their rings). */
  readonly handleAt?: readonly [number, number]
}

/** The right hand a third of the length from the tail: a one-handed tool held by its handle. */
const ONE_HAND_GRIP: WeaponGrips = { handle: -0.35 }

type Context = { readonly THREE: typeof THREE_NS; readonly group: THREE_NS.Group; readonly root: THREE_NS.Object3D }

const sizeOf = ({ THREE, group, root }: Context): THREE_NS.Vector3 => {
  group.updateMatrixWorld(true)
  return new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3())
}

// the long axis along x, the thinnest along y, then the quarter turns the data asks for
function layFlat(context: Context, turn: number, roll = 0): void {
  const { THREE, root } = context
  let size = sizeOf(context)
  if (size.y > size.x && size.y >= size.z) root.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), -Math.PI / 2)
  else if (size.z > size.x && size.z > size.y) root.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), Math.PI / 2)
  size = sizeOf(context)
  if (size.z < size.y) root.rotateOnWorldAxis(new THREE.Vector3(1, 0, 0), Math.PI / 2)
  if (turn) root.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), (turn * Math.PI) / 2)
  if (roll) root.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), (roll * Math.PI) / 2)
}

// the reach across the floor (z) of each half of the item, split at the middle of its length
function reachOfHalves({ THREE, root }: Context): number[] {
  const box = new THREE.Box3().setFromObject(root)
  const middle = (box.min.x + box.max.x) / 2
  const span = [
    [Infinity, -Infinity],
    [Infinity, -Infinity],
  ]
  const point = new THREE.Vector3()
  root.traverse((node) => {
    const mesh = node as THREE_NS.Mesh
    const position = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
      const half = span[point.x > middle ? 1 : 0]
      half[0] = Math.min(half[0], point.z)
      half[1] = Math.max(half[1], point.z)
    }
  })
  return span.map(([low, high]) => high - low)
}

// the head is the wider end: it goes to +x
function headToPositiveX(context: Context, flip: boolean): void {
  const reach = reachOfHalves(context)
  if (reach[0] > reach[1] !== flip) context.root.rotateOnWorldAxis(new context.THREE.Vector3(0, 1, 0), Math.PI)
}

/**
 * A blade's edge to +z, the way every hold, rest and blow of the kit takes for it (the knuckles toward the edge, `holdOfProp`): laying the item flat and turning its head to +x leave
 * the edge on whichever side of the length the item model drew it, so an axe drawn with its bit to -z was carried and swung with the edge toward the body (owner, 2026-12-08).
 * The edge is given in the item's own frame (`root`'s): a half turn about the length (x) takes it from -z to +z and keeps the head at +x and the flat side across y.
 */
function edgeToPositiveZ(context: Context, edge: readonly [number, number, number] | undefined): void {
  if (!edge) return
  const { THREE, group, root } = context
  root.updateMatrix()
  const way = new THREE.Vector3(...edge).applyQuaternion(root.quaternion)
  if (way.z < 0) root.rotateOnWorldAxis(new THREE.Vector3(1, 0, 0), Math.PI)
  // an empty `bladeEdge`: the tool has an edge, toward +z (the hands turn it so the edge faces ahead at rest and leads a blow)
  const marker = new THREE.Object3D()
  marker.name = 'bladeEdge'
  group.add(marker)
}

/**
 * The middle of what the plane across the length at `x` cuts through (the haft, the grip, the hilt), in the space of `group`: the hand closes round this, not round the middle of the
 * whole item's box (an axe's blade, a cleaver's or a crowbar's hook reach to one side of the haft and pull that middle off it). Null when the plane cuts nothing.
 */
export function crossSectionCentre(THREE: typeof THREE_NS, group: THREE_NS.Object3D, x: number): THREE_NS.Vector3 | null {
  group.updateMatrixWorld(true)
  const low = new THREE.Vector2(Infinity, Infinity)
  const high = new THREE.Vector2(-Infinity, -Infinity)
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const
  const cut = (from: THREE_NS.Vector3, to: THREE_NS.Vector3): void => {
    if (from.x === to.x || (from.x - x) * (to.x - x) > 0) return
    const t = (x - from.x) / (to.x - from.x)
    const y = from.y + (to.y - from.y) * t
    const z = from.z + (to.z - from.z) * t
    low.set(Math.min(low.x, y), Math.min(low.y, z))
    high.set(Math.max(high.x, y), Math.max(high.y, z))
  }
  const toGroup = new THREE.Matrix4()
  const groupInverse = group.matrixWorld.clone().invert()
  group.traverse((node) => {
    const mesh = node as THREE_NS.Mesh
    const position = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    toGroup.multiplyMatrices(groupInverse, mesh.matrixWorld)
    const index = mesh.geometry.getIndex()
    const count = index ? index.count : position.count
    for (let i = 0; i + 2 < count; i += 3) {
      corners.forEach((corner, k) => corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(toGroup))
      cut(corners[0], corners[1])
      cut(corners[1], corners[2])
      cut(corners[2], corners[0])
    }
  })
  return Number.isFinite(low.x) ? new THREE.Vector3(x, (low.x + high.x) / 2, (low.y + high.y) / 2) : null
}

// origin at the bottom centre, an empty `handle` on the haft at the narrow end where the hand closes (and `support` where the other hand does, on a two-handed tool, and
// `handleRest` where the upper hand is carried at rest when that is elsewhere, and `roundHaft` when the haft turns freely in the fist)
function restOnFloor({ THREE, group, root }: Context, grips: WeaponGrips): void {
  group.updateMatrixWorld(true)
  const laid = new THREE.Box3().setFromObject(root)
  const centre = laid.getCenter(new THREE.Vector3())
  root.position.sub(new THREE.Vector3(centre.x, laid.min.y, centre.z))
  const length = laid.max.x - laid.min.x
  const onHaft = (x: number): THREE_NS.Vector3 => crossSectionCentre(THREE, group, x) ?? new THREE.Vector3(x, 0, 0)
  const handle = new THREE.Object3D()
  handle.name = 'handle'
  // the brass knuckles are gripped through their rings, a point the data gives; any other tool round the haft where the hand is
  if (grips.handleAt) handle.position.set(grips.handleAt[0], grips.handleAt[1], 0)
  else handle.position.copy(onHaft(length * grips.handle))
  group.add(handle)
  if (grips.support !== undefined) {
    const support = new THREE.Object3D()
    support.name = 'support'
    support.position.copy(onHaft(length * grips.support))
    group.add(support)
  }
  if (grips.round) {
    const round = new THREE.Object3D()
    round.name = 'roundHaft'
    group.add(round)
  }
  if (grips.rest !== undefined) {
    const rest = new THREE.Object3D()
    rest.name = 'handleRest'
    rest.position.copy(onHaft(length * grips.rest))
    group.add(rest)
  }
  root.traverse((node) => {
    const mesh = node as THREE_NS.Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = true
    mesh.receiveShadow = true
  })
}

export function drawItemWeapon({ THREE, def, items, itemId, turn, roll, flip, edge, grips }: DrawItemWeaponParams): THREE_NS.Group {
  const { root } = (items ?? DEFAULT_ITEM_MODELS).build(THREE, { id: itemId, category: 'weapon', size: [0, 0, 0], model: itemId })
  const group = markKitOrigin(new THREE.Group(), { owner: 'game-weapons-three', kind: 'weapon', id: def.id })
  group.name = def.id
  group.add(root)
  const context: Context = { THREE, group, root }
  layFlat(context, turn, roll)
  headToPositiveX(context, flip)
  edgeToPositiveZ(context, edge)
  restOnFloor(context, grips ?? ONE_HAND_GRIP)
  return group
}
