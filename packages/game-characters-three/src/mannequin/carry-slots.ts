import type { THREE_NS } from '../three'

import { BELT_ABOVE_HIP } from './belt-line'
import { plateHeights } from './carry-wear'
import type { Mannequin } from './mannequin'

/**
 * Where a mannequin carries a sidearm and its magazines. Each place is a socket fixed to a joint: its origin just off the drawn skin (read by the shot's own ray, so it fits every body), z
 * out of the body, y up along the part. The gear laid on a socket is a box of `size` (half breadth, up, down): the origin is moved out until none of that back enters the skin.
 */
export const CARRY_SLOTS = ['waistR', 'waistL', 'thighR', 'thighL', 'thighLowR', 'thighLowL', 'chestR', 'chestL', 'ankleR', 'ankleL', 'pouchWaistR', 'pouchWaistL', 'pouchChestR', 'pouchChestL', 'pouchSideR', 'pouchSideL', 'pouchThighR', 'pouchThighL', 'pouchFrontR', 'pouchFrontL', 'kitR', 'kitL'] as const
export type CarrySlot = (typeof CARRY_SLOTS)[number]

/** How far off the skin the gear's back lies, metres: over the belt, over the plate carrier, or strapped to the limb. */
const OFF_SKIN = { belt: 0.009, vest: 0.034, limb: 0.004 } as const

type Place = {
  readonly joint: string
  /** The point the ray looks at, metres from the joint (x toward the body's left); over the vest, y is from the top of its plate. */
  readonly at: readonly [number, number, number]
  /** The turn about the vertical the ray comes from: 0 the front, +90 the body's left, degrees. */
  readonly from: number
  readonly size: readonly [halfBreadth: number, up: number, down: number]
  readonly off: number
  /** The parts the ray may land on (the arms hang before the hips). */
  readonly on: RegExp
  /** The turn it has once the wearer lies on the belly, degrees: slid round the belt or the vest, out from between the body and the floor. */
  readonly lain?: number
}

const TRUNK = /pelvis|lumbar|thoracic|hip/
const LEG = /hip|knee/

const waist = (from: number, lain: number, size: Place['size']): Place => ({ joint: 'pelvis', at: [0, 0, 0], from, lain, size, off: OFF_SKIN.belt, on: TRUNK })
const PLACES: Readonly<Record<CarrySlot, Place>> = {
  // ahead of the hip's side: further back, the elbow would have to go more than the 60 degrees a shoulder extends behind the trunk
  waistR: waist(-64, -100, [0.03, 0.02, 0.2]),
  waistL: waist(64, 100, [0.03, 0.02, 0.2]),
  thighR: { joint: 'hipR', at: [0, -0.2, 0], from: -90, size: [0.045, 0.07, 0.1], off: OFF_SKIN.limb, on: LEG },
  thighL: { joint: 'hipL', at: [0, -0.2, 0], from: 90, size: [0.045, 0.07, 0.1], off: OFF_SKIN.limb, on: LEG },
  // under a holster on the hip of the same side: lower and further back, clear of its muzzle
  thighLowR: { joint: 'hipR', at: [0, -0.25, 0], from: -100, size: [0.045, 0.07, 0.1], off: OFF_SKIN.limb, on: LEG },
  thighLowL: { joint: 'hipL', at: [0, -0.25, 0], from: 100, size: [0.045, 0.07, 0.1], off: OFF_SKIN.limb, on: LEG },
  chestR: { joint: 'thoracic', at: [-0.035, -0.14, 0], from: 0, lain: -80, size: [0.07, 0.05, 0.05], off: OFF_SKIN.vest, on: TRUNK },
  chestL: { joint: 'thoracic', at: [0.035, -0.14, 0], from: 0, lain: 80, size: [0.07, 0.05, 0.05], off: OFF_SKIN.vest, on: TRUNK },
  // on the inner side of the leg, over the ankle bones
  ankleR: { joint: 'kneeR', at: [0, -0.29, 0], from: 90, size: [0.03, 0.05, 0.05], off: OFF_SKIN.limb, on: /kneeR/ },
  ankleL: { joint: 'kneeL', at: [0, -0.29, 0], from: -90, size: [0.03, 0.05, 0.05], off: OFF_SKIN.limb, on: /kneeL/ },
  pouchWaistR: waist(-48, -82, [0.05, 0.03, 0.07]),
  pouchWaistL: waist(48, 82, [0.05, 0.03, 0.07]),
  // before the belly, side by side: with a holster on each hip there is no room for them at the hips
  pouchFrontR: waist(-26, -56, [0.05, 0.03, 0.07]),
  pouchFrontL: waist(26, 56, [0.05, 0.03, 0.07]),
  // what goes on the gun: at the front of the belt, between the magazines and the buckle
  kitR: waist(-14, -60, [0.035, 0.03, 0.09]),
  kitL: waist(14, 60, [0.035, 0.03, 0.09]),
  pouchThighR: { joint: 'hipR', at: [0, -0.16, 0], from: -80, size: [0.05, 0.03, 0.09], off: OFF_SKIN.limb, on: LEG },
  pouchThighL: { joint: 'hipL', at: [0, -0.16, 0], from: 80, size: [0.05, 0.03, 0.09], off: OFF_SKIN.limb, on: LEG },
  // on the vest's girth: a holster before the chest lies over anything lower on the plate
  pouchSideR: { joint: 'thoracic', at: [0, -0.2, 0], from: -52, lain: -80, size: [0.05, 0.03, 0.07], off: OFF_SKIN.vest, on: TRUNK },
  pouchSideL: { joint: 'thoracic', at: [0, -0.2, 0], from: 52, lain: 80, size: [0.05, 0.03, 0.07], off: OFF_SKIN.vest, on: TRUNK },
  pouchChestR: { joint: 'thoracic', at: [-0.07, -0.2, 0], from: 0, lain: -80, size: [0.05, 0.03, 0.07], off: OFF_SKIN.vest, on: TRUNK },
  pouchChestL: { joint: 'thoracic', at: [0.07, -0.2, 0], from: 0, lain: 80, size: [0.05, 0.03, 0.07], off: OFF_SKIN.vest, on: TRUNK },
}

const RAY_FROM = 0.6

/** Where a socket lies on its joint. */
export type SocketSeat = { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }

export type CarrySockets = Readonly<Record<CarrySlot, THREE_NS.Object3D>>

/** Makes the sockets of a body standing at rest (its joints as built, before any clip). */
export const createCarrySockets = (THREE: typeof THREE_NS, mannequin: Mannequin): CarrySockets => {
  const { root, nodes, shot } = mannequin
  root.updateMatrixWorld(true)
  const hipHeight = root.worldToLocal(nodes.get('hipL')!.getWorldPosition(new THREE.Vector3())).y
  const seat = (name: CarrySlot, from: number, socket: THREE_NS.Object3D): void => {
    const place = PLACES[name]
    const joint = nodes.get(place.joint)!
    const middle = root.worldToLocal(joint.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(...place.at))
    if (place.joint === 'pelvis') middle.setY(hipHeight + BELT_ABOVE_HIP)
    const angle = (from * Math.PI) / 180
    const out = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle))
    const side = new THREE.Vector3(0, 1, 0).cross(out)
    const ignored = (part: string): boolean => !place.on.test(part)
    const [half, up, down] = place.size
    let depth = -Infinity
    // over the vest the whole height of its plate counts: the plate is flat from top to bottom
    const plate = place.off === OFF_SKIN.vest ? plateHeights(root, nodes) : null
    if (plate) middle.setY(plate.top + place.at[1])
    const heights = plate ? Array.from({ length: 9 }, (_, i) => plate.bottom + ((plate.top - plate.bottom) * i) / 8 - middle.y) : [up, 0, -down / 2, -down]
    for (const across of [-half, 0, half]) for (const high of heights) {
      const origin = middle.clone().addScaledVector(side, across).addScaledVector(out, RAY_FROM).setY(middle.y + high)
      const hit = shot.ray({ origin: root.localToWorld(origin).toArray(), direction: out.clone().negate().transformDirection(root.matrixWorld).toArray(), maxDistance: RAY_FROM * 2, ignored })
      if (hit) depth = Math.max(depth, RAY_FROM - hit.distance)
    }
    if (depth === -Infinity) throw new Error(`createCarrySockets: no skin under "${name}"`)
    const world = new THREE.Matrix4().makeBasis(side, new THREE.Vector3(0, 1, 0), out).setPosition(middle.addScaledVector(out, depth + place.off)).premultiply(root.matrixWorld)
    joint.matrixWorld.clone().invert().multiply(world).decompose(socket.position, socket.quaternion, socket.scale)
  }
  const socketOf = (name: CarrySlot): THREE_NS.Object3D => {
    const { joint, from, lain } = PLACES[name]
    const socket = new THREE.Object3D()
    socket.name = `carry:${name}`
    nodes.get(joint)!.add(socket)
    if (lain !== undefined) {
      seat(name, lain, socket)
      socket.userData.lain = { position: socket.position.clone(), quaternion: socket.quaternion.clone() } satisfies SocketSeat
    }
    seat(name, from, socket)
    return socket
  }
  return Object.fromEntries(CARRY_SLOTS.map((name) => [name, socketOf(name)])) as unknown as CarrySockets
}

/** The sockets of the belt before the hips, with how wide and how far down what is on them goes, metres, and where each slides to lying on the belly: what a thigh or the floor comes under. */
export const beltGearOf = (sockets: CarrySockets): readonly { readonly socket: THREE_NS.Object3D; readonly half: number; readonly down: number; readonly lain: SocketSeat }[] =>
  CARRY_SLOTS.filter((name) => PLACES[name].joint === 'pelvis').map((name) => ({ socket: sockets[name], half: PLACES[name].size[0], down: PLACES[name].size[2], lain: sockets[name].userData.lain as SocketSeat }))

/** The sockets on the vest and where each slides to lying on the belly. */
export const chestGearOf = (sockets: CarrySockets): readonly { readonly socket: THREE_NS.Object3D; readonly lain: SocketSeat }[] =>
  CARRY_SLOTS.filter((name) => PLACES[name].joint === 'thoracic').map((name) => ({ socket: sockets[name], lain: sockets[name].userData.lain as SocketSeat }))

/** The block a piece of gear laid on a socket takes in the frame of the joint that carries it, for the arms to go round it (`createHeldRig`'s `worn.gear`). */
export const gearBlock = (THREE: typeof THREE_NS, socket: THREE_NS.Object3D, gear: THREE_NS.Object3D | readonly THREE_NS.Object3D[]): { joint: string; center: [number, number, number]; half: [number, number, number] } => {
  const joint = socket.parent!
  joint.updateWorldMatrix(true, true)
  const inverse = joint.matrixWorld.clone().invert()
  const box = new THREE.Box3(), part = new THREE.Box3()
  for (const piece of 'traverse' in gear ? [gear] : gear) piece.traverse((object) => {
    const mesh = object as THREE_NS.Mesh
    if (!mesh.isMesh) return
    mesh.geometry.computeBoundingBox()
    box.union(part.copy(mesh.geometry.boundingBox!).applyMatrix4(inverse.clone().multiply(mesh.matrixWorld)))
  })
  return { joint: joint.name, center: box.getCenter(new THREE.Vector3()).toArray(), half: box.getSize(new THREE.Vector3()).multiplyScalar(0.5).toArray() }
}

/** How far a piece on the vest (none: the vest alone) stands off the chest, metres. */
export const offChest = (THREE: typeof THREE_NS, socket: THREE_NS.Object3D | null, gear: THREE_NS.Object3D | null): number => {
  if (!socket || !gear) return OFF_SKIN.vest
  socket.updateWorldMatrix(true, true)
  const into = socket.matrixWorld.clone().invert(), box = new THREE.Box3(), part = new THREE.Box3()
  gear.traverse((object) => {
    const mesh = object as THREE_NS.Mesh
    if (!mesh.isMesh) return
    mesh.geometry.computeBoundingBox()
    box.union(part.copy(mesh.geometry.boundingBox!).applyMatrix4(into.clone().multiply(mesh.matrixWorld)))
  })
  return OFF_SKIN.vest + Math.max(0, box.max.z)
}

/** How long a stretch of a piece worn round the trunk is boxed at a time, metres: over it the trunk hardly turns. */
const STRETCH = 0.05

/** The same for a piece that goes round the trunk with it (a row of shells on a vest), a block for each stretch: one box round all of it holds empty corners, and an arm is kept out of the air there. */
export const gearStretches = (THREE: typeof THREE_NS, socket: THREE_NS.Object3D, gear: THREE_NS.Object3D): ReturnType<typeof gearBlock>[] => {
  socket.updateWorldMatrix(true, true)
  const into = socket.matrixWorld.clone().invert(), box = new THREE.Box3(), middle = new THREE.Vector3()
  const stretches = new Map<number, THREE_NS.Object3D[]>()
  for (const part of gear.children) {
    if (box.setFromObject(part).isEmpty()) continue
    const at = Math.round(box.getCenter(middle).applyMatrix4(into).x / STRETCH), own = stretches.get(at)
    if (own) own.push(part)
    else stretches.set(at, [part])
  }
  return [...stretches.values()].map((parts) => gearBlock(THREE, socket, parts))
}
