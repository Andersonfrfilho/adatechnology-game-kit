import type * as THREE_NS from 'three'
import type { HandPose } from '@adatechnology/game-contracts'
import { poseOf } from './hand-hold'
import type { HandAnchor, Hold } from './hand-hold'
import type { WeaponModel } from '../models'

type Three = typeof THREE_NS

/**
 * Where a hand that takes a part of the gun sits outside it, in metres of the model: the palm and the base of the fingers as a box (`palm`), how much of it may touch a solid (`tolerance`)
 * and how far past the surface it is put (`margin`). The part the hand works is not a solid for it: the fingers close on that one.
 */
export const HAND_CLEARANCE = {
  palm: { length: 0.09, thickness: 0.03, width: 0.085 },
  tolerance: 0.002,
  margin: 0.003,
  /** A solid thinner than this (m) is a detail (a pin, a sight blade), not something the hand goes round. */
  thinnest: 0.012,
} as const

/** A box of geometry of the gun the hand keeps out of. */
export interface Solid {
  readonly mesh: THREE_NS.Mesh
  readonly box: THREE_NS.Box3
}

/**
 * The solids of a model: the meshes with volume, except the ones under `exempt` (the part the hand works) and what is of cloth (`userData.isSoft`: the box round a sling's strap is the
 * whole hollow under the gun, and the palm was put out of it, 54 mm off the forend).
 */
export const solidsOf = (root: THREE_NS.Object3D, exempt: readonly THREE_NS.Object3D[]): Solid[] => {
  const solids: Solid[] = []
  const under = (node: THREE_NS.Object3D | null): boolean => (node ? exempt.includes(node) || under(node.parent) : false)
  root.traverse((node) => {
    const mesh = node as THREE_NS.Mesh
    if (!mesh.isMesh || mesh.userData.isSoft === true || under(mesh)) return
    mesh.geometry.computeBoundingBox()
    const box = mesh.geometry.boundingBox
    if (box) solids.push({ mesh, box })
  })
  return solids
}

/** A solid thinner than `HAND_CLEARANCE.thinnest` in the world: a detail the palm may rest on, not something it goes round. */
export const isDetail = (THREE: Three, { mesh, box }: Solid): boolean => {
  mesh.updateWorldMatrix(true, false)
  const scale = new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld)
  return Math.min(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z) * Math.min(scale.x, scale.y, scale.z) < HAND_CLEARANCE.thinnest
}

/** A solid as the palm sees it: its extent along each of the palm's three axes. */
type Extent = { readonly low: readonly number[]; readonly high: readonly number[] }

/** The extents of the solids near the palm along its axes, the details left out. */
const extentsOf = (THREE: Three, solids: readonly Solid[], position: THREE_NS.Vector3, axes: readonly THREE_NS.Vector3[]): Extent[] => {
  const reach = Math.hypot(HAND_CLEARANCE.palm.length, HAND_CLEARANCE.palm.thickness, HAND_CLEARANCE.palm.width) / 2
  const scale = new THREE.Vector3()
  const corner = new THREE.Vector3()
  const centre = new THREE.Vector3()
  return solids.flatMap((solid) => {
    if (isDetail(THREE, solid)) return []
    const { mesh, box } = solid
    scale.setFromMatrixScale(mesh.matrixWorld)
    const sphere = mesh.geometry.boundingSphere ?? (mesh.geometry.computeBoundingSphere(), mesh.geometry.boundingSphere)
    // a solid that cannot reach the palm wherever it is moved along one axis still bounds that move: only the far ones are left out
    if (sphere && centre.copy(sphere.center).applyMatrix4(mesh.matrixWorld).distanceTo(position) > sphere.radius * Math.max(scale.x, scale.y, scale.z) + reach * 4) return []
    const low = [Infinity, Infinity, Infinity]
    const high = [-Infinity, -Infinity, -Infinity]
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      corner.set(x, y, z).applyMatrix4(mesh.matrixWorld)
      axes.forEach((axis, index) => {
        const along = corner.dot(axis)
        low[index] = Math.min(low[index]!, along)
        high[index] = Math.max(high[index]!, along)
      })
    }
    return [{ low, high }]
  })
}

/** The shortest move of `at` along one line out of every interval of `blocked` (each already widened by the palm's half and the margin): 0 when it is in none. */
const shortestFree = (at: number, blocked: ReadonlyArray<readonly [number, number]>): number => {
  const inside = (x: number): boolean => blocked.some(([low, high]) => x > low && x < high)
  if (!inside(at)) return 0
  const exits = blocked.flatMap(([low, high]) => [low, high]).filter((x) => !inside(x))
  return exits.reduce((best, x) => (Math.abs(x - at) < Math.abs(best) ? x - at : best), Infinity)
}

/**
 * The pose with its palm out of every solid, or the pose itself when no solid holds it more than `tolerance`. The palm is a box and a solid a box seen along the palm's own axes (the fingers,
 * the back of the hand, across): along each axis, the solids that overlap the palm across the two others block an interval; the palm goes to the nearest free place along the axis that takes
 * the least move. A palm between two solids leaves both at once, where pushing out of the deepest one only put it into the other.
 */
export function clearOfSolids(THREE: Three, pose: HandPose, solids: readonly Solid[]): HandPose {
  const { palm, tolerance, margin } = HAND_CLEARANCE
  const quaternion = new THREE.Quaternion(...pose.quaternion)
  const position = new THREE.Vector3(...pose.position)
  const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)].map((axis) => axis.applyQuaternion(quaternion))
  const halves = [palm.length / 2, palm.thickness / 2, palm.width / 2]
  const at = axes.map((axis) => position.dot(axis))
  const extents = extentsOf(THREE, solids, position, axes)
  // how far the palm is inside a solid along one axis (0 when apart)
  const overlap = (extent: Extent, index: number): number => Math.max(0, Math.min(extent.high[index]! - (at[index]! - halves[index]!), at[index]! + halves[index]! - extent.low[index]!))
  const holds = extents.some((extent) => [0, 1, 2].every((index) => overlap(extent, index) > tolerance))
  if (!holds) return pose
  let best = { index: -1, move: Infinity }
  for (let index = 0; index < 3; index++) {
    const others = [0, 1, 2].filter((other) => other !== index)
    const blocked = extents.filter((extent) => others.every((other) => overlap(extent, other) > tolerance)).map((extent): [number, number] => [extent.low[index]! - halves[index]! - margin, extent.high[index]! + halves[index]! + margin])
    const move = shortestFree(at[index]!, blocked)
    if (Math.abs(move) < Math.abs(best.move)) best = { index, move }
  }
  if (best.index < 0) return pose
  position.addScaledVector(axes[best.index]!, best.move)
  return { position: [position.x, position.y, position.z], quaternion: pose.quaternion }
}

/** The anchor with its palm on the surface of `solids`, the model at rest: moved out of them once, in the space of the part it follows. */
export function seatAnchor(THREE: Three, anchor: HandAnchor, solids: readonly Solid[], rootQuaternion: THREE_NS.Quaternion): HandAnchor {
  const pose = poseOf(anchor, rootQuaternion)
  const seated = clearOfSolids(THREE, pose, solids)
  return seated === pose ? anchor : { ...anchor, offset: anchor.part.worldToLocal(new THREE.Vector3(...seated.position)) }
}

/**
 * Every place of a hold seated on the surface of the gun (`seatAnchor`): the grips, the magazine, the places the hands work and the place a load is brought to, each against the solids
 * of its own hand. The grips are made from the hand's constants (a palm's thickness off a grip's middle); the model says how wide the gun is around them.
 */
export function seatHold(THREE: Three, hold: Hold, solids: Readonly<Record<'R' | 'L', readonly Solid[]>>, rootQuaternion: THREE_NS.Quaternion): Hold {
  const seat = (anchor: HandAnchor | null | undefined, hand: 'R' | 'L'): HandAnchor | null => (anchor ? seatAnchor(THREE, anchor, solids[hand], rootQuaternion) : null)
  const left = seat(hold.left, 'L')
  const feed = hold.feed ? { source: hold.feed.source, receiver: seat(hold.feed.receiver, hold.feed.source.hand) } : hold.feed
  return {
    ...hold,
    right: seat(hold.right, 'R'),
    left,
    leftMagazine: seat(hold.leftMagazine, 'L'),
    ...(hold.place === undefined ? {} : { place: hold.place === hold.left ? left : seat(hold.place, 'L') }),
    ...(hold.works ? { works: hold.works.map((work) => ({ ...work, anchor: seatAnchor(THREE, work.anchor, solids[work.hand], rootQuaternion) })) } : {}),
    ...(feed === undefined ? {} : { feed }),
  }
}

/**
 * What each hand of `hold` keeps out of on `model` as it is now (accessories included): every solid but what that hand closes its fingers on: the parts it works, the place it brings a load
 * to, and what it holds (the safety lever and the pistol grip for the right hand, the foregrip and the pump for the left). A thumb that reaches a lever rides the grip's anchor on the model
 * root: the root is no part worked.
 */
export function handSolidsOf(model: WeaponModel, hold: Hold): Record<'R' | 'L', Solid[]> {
  const receiver = hold.feed?.receiver?.part ?? null
  const held = (hand: 'R' | 'L'): THREE_NS.Object3D[] => [
    ...(hold.works ?? []).filter((work) => work.hand === hand).map((work) => work.anchor.part),
    ...(hold.feed?.source.hand === hand && receiver ? [receiver] : []),
    ...(hand === 'R' ? [model.parts.safety, model.parts.grip] : [model.parts.foreGrip, model.parts.pump, ...(model.parts.bowGrip ?? [])]).flatMap((part) => (part ? [part] : [])),
  ].filter((part) => part !== model.root)
  model.root.updateWorldMatrix(true, true)
  return { R: solidsOf(model.root, held('R')), L: solidsOf(model.root, held('L')) }
}

/** `hold` seated on `model` as it is now (`seatHold` against `handSolidsOf`). */
export const seatOnModel = (THREE: Three, model: WeaponModel, hold: Hold): Hold => seatHold(THREE, hold, handSolidsOf(model, hold), model.root.getWorldQuaternion(new THREE.Quaternion()))
