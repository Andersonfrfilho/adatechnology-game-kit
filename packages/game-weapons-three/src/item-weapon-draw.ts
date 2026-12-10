import type * as THREE_NS from 'three'
import { HOLD_PART_TAG, markKitOrigin } from '@adatechnology/game-contracts'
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
  /** Where the blade's edge is (`WeaponItemModel.edge`): the drawn weapon is turned about its length so that edge faces +z. */
  readonly edge?: BladeEdge | undefined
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

/**
 * Where a blade's edge is: a way in the item model's own frame, or the side of a curved blade it is on, read from the model's curve (`curvedSide`): a katana's or a machete's on the
 * outside of its curve (`convex`), a sickle's on the inside (`concave`).
 */
export type BladeEdge = readonly [number, number, number] | 'convex' | 'concave'

/** The slices along the head half of a blade its outline is read in (`curvedSide`). */
const CURVE_SLICES = 10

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
function edgeToPositiveZ(context: Context, edge: BladeEdge | undefined): void {
  if (!edge) return
  const { THREE, group, root } = context
  root.updateMatrix()
  const side = typeof edge === 'string' ? curvedSide(context) * (edge === 'convex' ? 1 : -1) : new THREE.Vector3(...edge).applyQuaternion(root.quaternion).z
  if (side < 0) root.rotateOnWorldAxis(new THREE.Vector3(1, 0, 0), Math.PI)
  // an empty `bladeEdge`: the tool has an edge, toward +z (the hands turn it so the edge faces ahead at rest and leads a blow)
  const marker = new THREE.Object3D()
  marker.name = 'bladeEdge'
  group.add(marker)
}

/**
 * The side across the length (+1 for +z, -1 for -z) the head half of an item laid flat bows out to: its outline is read slice by slice along x, and the side whose outline bulges
 * farther out past the straight line from its first slice to its last is the outside of the curve. A katana bows the whole blade, both outlines with it; a machete's belly bulges
 * where its spine runs nearly straight.
 */
export function curvedSide({ THREE, group, root }: Context): number {
  group.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(root)
  const from = (box.min.x + box.max.x) / 2
  const width = (box.max.x - from) / CURVE_SLICES
  const low = new Array<number>(CURVE_SLICES).fill(Infinity)
  const high = new Array<number>(CURVE_SLICES).fill(-Infinity)
  // along every edge of every triangle, not only at the corners: a blade cut from a few corners leaves most slices with none
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const point = new THREE.Vector3()
  const add = (): void => {
    const slice = Math.min(CURVE_SLICES - 1, Math.floor((point.x - from) / width))
    if (slice < 0) return
    low[slice] = Math.min(low[slice]!, point.z)
    high[slice] = Math.max(high[slice]!, point.z)
  }
  root.traverse((node) => {
    const mesh = node as THREE_NS.Mesh
    const position = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    const index = mesh.geometry.getIndex()
    const corners = index ? index.count : position.count
    const corner = (at: number): number => (index ? index.getX(at) : at)
    for (let face = 0; face + 2 < corners; face += 3) {
      for (let side = 0; side < 3; side++) {
        a.fromBufferAttribute(position, corner(face + side)).applyMatrix4(mesh.matrixWorld)
        b.fromBufferAttribute(position, corner(face + ((side + 1) % 3))).applyMatrix4(mesh.matrixWorld)
        for (let step = 0; step <= CURVE_SLICES; step++) {
          point.lerpVectors(a, b, step / CURVE_SLICES)
          add()
        }
      }
    }
  })
  // how far an outline stands out past its chord, on average through the middle slices (toward +z)
  const bulge = (line: number[]): number => {
    const filled = line.map((z, slice) => [slice, z] as const).filter(([, z]) => Number.isFinite(z))
    if (filled.length < 3) return 0
    const [first, firstZ] = filled[0]!
    const [last, lastZ] = filled[filled.length - 1]!
    const inner = filled.slice(1, -1)
    return inner.reduce((sum, [slice, z]) => sum + z - (firstZ + ((lastZ - firstZ) * (slice - first)) / (last - first)), 0) / inner.length
  }
  return bulge(high) >= -bulge(low) ? 1 : -1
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

/** The axis (0 x, 1 y, 2 z) a box is longest along. */
const longestAxis = (size: THREE_NS.Vector3): 0 | 1 | 2 => (size.x >= size.y && size.x >= size.z ? 0 : size.y >= size.z ? 1 : 2)

/** The part the item model marks as the bar the fist closes on (`HOLD_PART_TAG` of game-contracts, `holdPart` of game-items-three), if it marks one. */
const holdPartOf = (root: THREE_NS.Object3D): THREE_NS.Object3D | undefined => {
  let found: THREE_NS.Object3D | undefined
  root.traverse((node) => {
    if (!found && node.userData[HOLD_PART_TAG] === true) found = node
  })
  return found
}

/**
 * The handle the model marks (`holdPart`) when it stands out of the side of the item's length (a tonfa's, a side-handle baton's) rather than running along it (a pan's, a skillet's):
 * the fist closes round that handle and the length lies along the forearm. Undefined for any other item.
 */
function sideHandleOf({ THREE, group, root }: Context): THREE_NS.Object3D | undefined {
  const part = holdPartOf(root)
  if (!part) return undefined
  group.updateMatrixWorld(true)
  const length = longestAxis(new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()))
  return longestAxis(new THREE.Box3().setFromObject(part).getSize(new THREE.Vector3())) === length ? undefined : part
}

/**
 * A tool held by a handle out of the side of its shaft (a tonfa), laid as every tool of the kit is held: the bar the fist closes on along x, its free end (the knob, by the thumb) at +x,
 * so the hands close on it as on any haft (`holdOfProp`: the knuckles toward +z, the palm on +y); the shaft along z, the way the knuckles and the forearm point, its long arm to -z (back
 * along the forearm to the elbow) and its short end to +z (ahead of the fist). Measured on the model: the shaft's axis from its cut at the far end of the long arm, the long arm the
 * longer side of the shaft from the handle, the handle's way out from that axis to the handle's middle.
 */
function laySideHandle(context: Context, part: THREE_NS.Object3D): void {
  const { THREE, group, root } = context
  group.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(root)
  const partBox = new THREE.Box3().setFromObject(part)
  const along = longestAxis(box.getSize(new THREE.Vector3()))
  const out = longestAxis(partBox.getSize(new THREE.Vector3()))
  const partMiddle = partBox.getCenter(new THREE.Vector3())
  // the long arm: the side of the shaft from the handle that reaches farther
  const toMax = box.max.getComponent(along) - partMiddle.getComponent(along)
  const toMin = partMiddle.getComponent(along) - box.min.getComponent(along)
  const longArm = new THREE.Vector3().setComponent(along, toMax >= toMin ? 1 : -1)
  // the shaft's axis, where the plane across it near the end of the long arm cuts it; the handle goes out from there
  const turnToX = new THREE.Quaternion().setFromUnitVectors(longArm, new THREE.Vector3(1, 0, 0))
  root.quaternion.premultiply(turnToX)
  group.updateMatrixWorld(true)
  const laid = new THREE.Box3().setFromObject(root)
  const shaft = crossSectionCentre(THREE, group, laid.max.x - (laid.max.x - laid.min.x) * 0.1) ?? new THREE.Vector3()
  const middle = new THREE.Box3().setFromObject(part).getCenter(new THREE.Vector3())
  const outward = new THREE.Vector3().setComponent(out, 1).applyQuaternion(turnToX)
  outward.multiplyScalar(Math.sign(outward.dot(middle.sub(shaft))) || 1)
  // the handle's way out to +x, the long arm (now +x) to -z, the third way (out × long arm) to +y
  const third = new THREE.Vector3().crossVectors(outward, new THREE.Vector3(1, 0, 0))
  const toFrame = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(outward, third, new THREE.Vector3(-1, 0, 0))).invert()
  root.quaternion.premultiply(toFrame)
  // an empty `sideHandle`: the fist is on a handle out of the shaft's side, and the shaft lies along the forearm (the view and the body carry it in guard, the length is z)
  const marker = new THREE.Object3D()
  marker.name = 'sideHandle'
  group.add(marker)
}

// origin at the bottom centre, an empty `handle` on the haft at the narrow end where the hand closes (and `support` where the other hand does, on a two-handed tool, and
// `handleRest` where the upper hand is carried at rest when that is elsewhere, and `roundHaft` when the haft turns freely in the fist)
function restOnFloor({ THREE, group, root }: Context, grips: WeaponGrips, handlePart?: THREE_NS.Object3D): void {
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
  // a handle the model marks out of the shaft's side: the fist closes round its middle
  else if (handlePart) {
    group.updateMatrixWorld(true)
    group.worldToLocal(new THREE.Box3().setFromObject(handlePart).getCenter(handle.position))
  } else handle.position.copy(onHaft(length * grips.handle))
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
  const sideHandle = sideHandleOf(context)
  if (sideHandle) {
    laySideHandle(context, sideHandle)
    restOnFloor(context, ONE_HAND_GRIP, sideHandle)
    return group
  }
  layFlat(context, turn, roll)
  headToPositiveX(context, flip)
  edgeToPositiveZ(context, edge)
  restOnFloor(context, grips ?? ONE_HAND_GRIP)
  return group
}
