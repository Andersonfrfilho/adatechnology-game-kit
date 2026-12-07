/** The real body in the real room and the measures of a hand on what it holds (hand-grip-real-room and the grip sweeps). */
import { defaultCharacterClips } from '@adatechnology/game-kit-defaults'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { itemFluid, standsUpright } from '@adatechnology/game-items'
import { buildItem, shapeOf } from '@adatechnology/game-items-three'
import type { DrawableItem } from '@adatechnology/game-items-three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom, TestRoomItem } from '@adatechnology/game-test-room'
import { expect } from 'vitest'
import * as THREE from 'three'

import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '../../src'
import { roomPhysics } from './room-physics'

export type Side = 'R' | 'L'

export const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

export const goods = (id: string): DrawableItem & { readonly weight?: number } => GOODS_ITEMS.find((item) => item.id === id) as unknown as DrawableItem & { readonly weight?: number }

/** How far along the bar the support hand closes, as the item declares it (`ItemDef.supportGrip`). */
const supportGripOf = (def: object): number | undefined => (def as { readonly supportGrip?: { readonly distance: number } }).supportGrip?.distance

export const itemOf = (id: string, extra: Partial<TestRoomItem> = {}): TestRoomItem => {
  const def = goods(id)
  const [w, h, d] = def.size
  // stands on its base as the room's items area says (game-items-three `itemOf`): a bottle is carried upright, a root drawn as a can lies
  const fluid = itemFluid(def as Parameters<typeof itemFluid>[0])
  const upright = standsUpright({ shape: shapeOf(def), size: def.size, ...(fluid ? { fluid } : {}) })
  return {
    id,
    name: id,
    group: 'Test',
    build: (T) => buildItem(T, def).root,
    spec: { name: id, parts: [{ id: 'body', material: 'ceramic', mass: 0.3, shape: { kind: 'box', size: [w, h, d] }, position: [0, h / 2, 0] }], joints: [] },
    movable: true,
    ...(upright ? { upright: true } : {}),
    ...(supportGripOf(def) === undefined ? {} : { supportGripDistance: supportGripOf(def) as number }),
    ...extra,
  }
}
export const CHEESE = itemOf('cheese', { use: { clip: 'eat_food', consumes: true, effect: { id: 'consume_nutrition', satiety: 8, hydration: 0 } } })

export const setup = (items: TestRoomItem[], dominantHand: Side, withArms = false) => {
  const arms = withArms ? createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, hideWhenIdle: true, clips: defaultCharacterClips().firstPersonClips }) : undefined
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: items, renderer: stubRenderer(), ui: false, scenery: { table: null, shelf: null }, dominantHand, ...(arms ? { firstPersonArms: arms } : {}) })
  const avatar = createPlayerAvatar(THREE)
  const body = toRoomAvatar(avatar, defaultCharacterClips())
  room.setAvatar(body)
  return { room, avatar, body, arms }
}
/**
 * Lets the event loop run after a room was disposed: what it still had on the way (the log's last post, the fetch of the recordings) settles and lets
 * the room go. A sweep that makes room after room in one synchronous test never lets it run, and every room it disposed stayed in memory.
 */
export const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
export const frames = (room: TestRoom, n: number): void => {
  for (let i = 0; i < n; i++) room.update(1 / 60)
}
/** The thing picked up from the floor ahead and held (taken in the first-person view, then seen in the one asked). */
export const holding = (id: string, dominantHand: Side, mode: 'first' | 'third', extra: TestRoomItem[] = [], withArms = false) => {
  const world = setup([id === 'cheese' ? CHEESE : itemOf(id), ...extra].filter((item, index, all) => all.findIndex((other) => other.id === item.id) === index), dominantHand, withArms)
  const { room } = world
  room.setCameraMode('first')
  frames(room, 30)
  room.look([0, 1.55, 0.5], [0, 1.55, -5])
  room.spawn(id, [0, 0, -0.5], 0)
  frames(room, 30)
  room.look([0, 1.55, 0.5], [0, goods(id).size[1] / 2, -0.5])
  expect(room.grab()).toBe(true)
  frames(room, 150)
  room.setCameraMode(mode)
  frames(room, 5)
  room.look([0, 1.55, 0.5], [0, 1.55, -5])
  return { ...world, root: room.spawned()[0]!.root }
}

export const basisOf = (pose: { position: readonly number[]; quaternion: readonly number[] }) => {
  const q = new THREE.Quaternion(pose.quaternion[0], pose.quaternion[1], pose.quaternion[2], pose.quaternion[3])
  return { origin: new THREE.Vector3(pose.position[0], pose.position[1], pose.position[2]), x: new THREE.Vector3(1, 0, 0).applyQuaternion(q), y: new THREE.Vector3(0, 1, 0).applyQuaternion(q), z: new THREE.Vector3(0, 0, 1).applyQuaternion(q) }
}
/** A world point in the frame of a hand (`HandPose`): along the fingers, out of the back of the hand, across. */
export const inHand = (hand: ReturnType<typeof basisOf>, point: THREE.Vector3): THREE.Vector3 => {
  const from = point.clone().sub(hand.origin)
  return new THREE.Vector3(from.dot(hand.x), from.dot(hand.y), from.dot(hand.z))
}
export const middleOf = (root: THREE.Object3D): THREE.Vector3 => new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3())

export const tagged = (root: THREE.Object3D, tag: string): THREE.Mesh | null => {
  let found: THREE.Mesh | null = null
  root.traverse((node) => {
    if (!found && node.userData[tag] === true) found = node as THREE.Mesh
  })
  return found
}
/** The bar: its middle and the way it runs, world space (the longest side of its own box, turned as it is). */
export const barOf = (part: THREE.Object3D): { middle: THREE.Vector3; direction: THREE.Vector3 } => {
  part.updateWorldMatrix(true, false)
  const geometry = (part as THREE.Mesh).geometry
  geometry.computeBoundingBox()
  const own = geometry.boundingBox!.getSize(new THREE.Vector3())
  const axis = own.y > own.x && own.y >= own.z ? 1 : own.z > own.x ? 2 : 0
  return { middle: new THREE.Box3().setFromObject(part).getCenter(new THREE.Vector3()), direction: new THREE.Vector3().setFromMatrixColumn(part.matrixWorld, axis).normalize() }
}
export const handGroupOf = (avatar: ReturnType<typeof createPlayerAvatar>, side: Side): THREE.Object3D => {
  const arm = avatar.rig.arms[side === 'R' ? 1 : 0]!.el as unknown as THREE.Object3D
  return arm.getObjectByName(side === 'R' ? 'hand_group_R' : 'hand_group_L')!
}
export const distanceToSegment = (point: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number => {
  const ab = b.clone().sub(a)
  const k = Math.max(0, Math.min(1, point.clone().sub(a).dot(ab) / (ab.lengthSq() || 1)))
  return point.distanceTo(a.clone().addScaledVector(ab, k))
}
/** The segments of the fingers as drawn now: each cylinder's axis in the world and its radius. */
export const fingerSegments = (hand: THREE.Object3D): Array<{ a: THREE.Vector3; b: THREE.Vector3; radius: number }> => {
  hand.updateWorldMatrix(true, true)
  const out: Array<{ a: THREE.Vector3; b: THREE.Vector3; radius: number }> = []
  hand.traverse((node) => {
    const geometry = (node as THREE.Mesh).geometry
    if (!(geometry instanceof THREE.CylinderGeometry)) return
    const { height, radiusTop, radiusBottom } = geometry.parameters
    const scale = new THREE.Vector3().setFromMatrixScale(node.matrixWorld).x
    const a = new THREE.Vector3(0, height / 2, 0).applyMatrix4(node.matrixWorld)
    const b = new THREE.Vector3(0, -height / 2, 0).applyMatrix4(node.matrixWorld)
    out.push({ a, b, radius: Math.min(radiusTop, radiusBottom) * scale })
  })
  return out
}
export const verticesOf = (root: THREE.Object3D): THREE.Vector3[] => {
  root.updateWorldMatrix(true, true)
  const points: THREE.Vector3[] = []
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    const position = mesh.geometry?.getAttribute?.('position')
    if (!position) return
    for (let i = 0; i < position.count; i += 3) points.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld))
  })
  return points
}

/**
 * The smallest gap (m) between the fingers and the drawn surface of `root`, over its triangles, not its corners: a handle drawn as a long cylinder has corners only at its ends, so
 * the corner nearest a finger closed on its middle is a hand's length away. Each finger is sampled along its axis; only triangles near the hand are tried.
 */
export const surfaceGapOf = (root: THREE.Object3D, fingers: ReadonlyArray<{ a: THREE.Vector3; b: THREE.Vector3; radius: number }>): number => {
  root.updateWorldMatrix(true, true)
  const reach = new THREE.Box3()
  for (const finger of fingers) reach.expandByPoint(finger.a).expandByPoint(finger.b)
  reach.expandByScalar(0.25)
  const samples = fingers.flatMap((finger) => [0, 0.25, 0.5, 0.75, 1].map((k) => ({ point: finger.a.clone().lerp(finger.b, k), finger })))
  const triangle = new THREE.Triangle()
  const near = new THREE.Box3()
  const nearest = new THREE.Vector3()
  let gap = Infinity
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    const position = mesh.geometry?.getAttribute?.('position')
    if (!position || !(mesh as { isMesh?: boolean }).isMesh) return
    const index = mesh.geometry.getIndex()
    const count = index ? index.count : position.count
    const corner = (i: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld)
    for (let i = 0; i + 2 < count; i += 3) {
      triangle.set(corner(i), corner(i + 1), corner(i + 2))
      if (!near.setFromPoints([triangle.a, triangle.b, triangle.c]).intersectsBox(reach) || triangle.getArea() < 1e-12) continue
      for (const { point, finger } of samples) {
        triangle.closestPointToPoint(point, nearest)
        gap = Math.min(gap, distanceToSegment(nearest, finger.a, finger.b) - finger.radius)
      }
    }
  })
  return gap
}

/** `holding` for any catalogue item: null when the room cannot take it up (too big or too heavy to lift). */
export const holdingAny = (id: string, dominantHand: Side, mode: 'first' | 'third') => {
  const world = setup([itemOf(id)], dominantHand)
  const { room } = world
  room.setCameraMode('first')
  frames(room, 20)
  room.look([0, 1.55, 0.5], [0, 1.55, -5])
  room.spawn(id, [0, 0, -0.5], 0)
  frames(room, 30)
  room.look([0, 1.55, 0.5], [0, Math.min(0.5, goods(id).size[1] / 2), -0.5])
  if (!room.grab()) {
    room.dispose()
    return null
  }
  frames(room, 150)
  room.setCameraMode(mode)
  frames(room, 5)
  room.look([0, 1.55, 0.5], [0, 1.55, -5])
  return { ...world, root: room.spawned()[0]!.root }
}

/**
 * The point of the drawn surface of `root` nearest `point` (world), over every triangle of its meshes: where a broad end (the face of a box, the cut of a wedge) meets the lips,
 * which no single vertex is at. `keep` leaves out the points that do not count (the half of the thing in the fist).
 */
export const nearestSurfacePoint = (root: THREE.Object3D, point: THREE.Vector3, keep: (candidate: THREE.Vector3) => boolean = () => true): THREE.Vector3 | null => {
  root.updateWorldMatrix(true, true)
  const triangle = new THREE.Triangle()
  const candidate = new THREE.Vector3()
  let best: THREE.Vector3 | null = null
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    const position = mesh.geometry?.getAttribute?.('position')
    if (!position || !(mesh as { isMesh?: boolean }).isMesh) return
    const index = mesh.geometry.getIndex()
    const count = index ? index.count : position.count
    const corner = (i: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld)
    for (let i = 0; i + 2 < count; i += 3) {
      triangle.set(corner(i), corner(i + 1), corner(i + 2))
      // a lathe's pole leaves triangles with two corners on one point: no surface there, and its nearest point comes out NaN
      if (triangle.getArea() < 1e-12) continue
      triangle.closestPointToPoint(point, candidate)
      if (!keep(candidate)) continue
      if (!best || candidate.distanceTo(point) < best.distanceTo(point)) best = candidate.clone()
    }
  })
  return best
}

/** A finger as drawn now: its bones as capsules (axis and radius, world space), from the root of the first bone outward. */
export type FingerBones = Array<{ a: THREE.Vector3; b: THREE.Vector3; radius: number }>
/** The five fingers of a drawn hand (`hand`: the group the fingers hang from, the body's `hand_group_*` or the first-person hand's), the thumb first. */
export const fingersOf = (hand: THREE.Object3D): Record<'thumb' | 'index' | 'middle' | 'ring' | 'little', FingerBones> => {
  hand.updateWorldMatrix(true, true)
  const groups = hand.children.filter((child) => (child as THREE.Group).isGroup)
  const thumb = groups.find((group) => Math.abs(group.position.y + 0.04) < 0.005)!
  const fingers = groups.filter((group) => Math.abs(group.position.y + 0.078) < 0.005).sort((a, b) => b.position.z - a.position.z)
  const bones = (group: THREE.Object3D): FingerBones => {
    const out: FingerBones = []
    group.traverse((node) => {
      const geometry = (node as THREE.Mesh).geometry
      if (!(geometry instanceof THREE.CylinderGeometry)) return
      geometry.computeBoundingBox()
      const box = geometry.boundingBox!
      const scale = new THREE.Vector3().setFromMatrixScale(node.matrixWorld).x
      out.push({ a: new THREE.Vector3(0, box.max.y, 0).applyMatrix4(node.matrixWorld), b: new THREE.Vector3(0, box.min.y, 0).applyMatrix4(node.matrixWorld), radius: Math.min(geometry.parameters.radiusTop, geometry.parameters.radiusBottom) * Math.abs(scale) })
    })
    return out
  }
  return { thumb: bones(thumb), index: bones(fingers[0]!), middle: bones(fingers[1]!), ring: bones(fingers[2]!), little: bones(fingers[3]!) }
}
/** The group the first-person hand of `side` draws its fingers in. */
export const firstPersonHandOf = (arms: { root: THREE.Object3D }, side: Side): THREE.Object3D => arms.root.getObjectByName(`first-person-hand-${side}`)!.getObjectByName('first-person-hand')!.children[0]!

const meshesUnder = (root: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = []
  root.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) out.push(node as THREE.Mesh)
  })
  return out
}
/** Whether `point` (world) is inside the drawn thing: an odd number of its faces crossed on a ray out of it. */
const insideOf = (meshes: readonly THREE.Mesh[], point: THREE.Vector3): boolean => {
  const ray = new THREE.Raycaster(point, new THREE.Vector3(1, 1.3, 0.7).normalize())
  let crossed = 0
  for (const mesh of meshes) {
    const material = mesh.material as THREE.Material
    const side = material.side
    material.side = THREE.DoubleSide
    crossed += ray.intersectObject(mesh, false).length
    material.side = side
  }
  return crossed % 2 === 1
}
/**
 * How a finger lies on the thing held: `gap`, the smallest distance (m) between its skin and the drawn surface outside it (0 or below: on it), and `depth`, how far (m) its skin goes
 * into the thing. The root of the first bone, in the palm that rests on the thing, is left out (a knuckle's breadth, 1.5 radii), as the palm is.
 */
export const fingerOnThing = (bones: FingerBones, root: THREE.Object3D): { gap: number; depth: number } => {
  const meshes = meshesUnder(root)
  let gap = Infinity
  let depth = 0
  bones.forEach((bone, j) => {
    const skip = j === 0 ? Math.min(0.5, (1.5 * bone.radius) / (bone.a.distanceTo(bone.b) || 1)) : 0
    for (let k = 0; k <= 8; k++) {
      const point = bone.a.clone().lerp(bone.b, skip + ((1 - skip) * k) / 8)
      const surface = nearestSurfacePoint(root, point)!.distanceTo(point)
      if (insideOf(meshes, point)) depth = Math.max(depth, surface + bone.radius)
      else {
        gap = Math.min(gap, surface - bone.radius)
        depth = Math.max(depth, bone.radius - surface)
      }
    }
  })
  return { gap, depth }
}
