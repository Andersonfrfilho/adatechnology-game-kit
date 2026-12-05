/**
 * What the hands hold, measured on the real body in the real room (CLAUDE.md §5, §16, §18; owner's prints of 2026-12-05): the cheese reaches the mouth of the head, it lies in the
 * grip volume of the palm in both views and both hands, and the bar a fist holds a thing by (a bucket's bail, a pan's handle, a glass's stem) lies in the hollow of the curled fingers,
 * across the hand, never through the palm or a finger; a bottle's body clears the forearm. The left hand is the right one's mirror.
 */
import { defaultCharacterClips } from '@adatechnology/game-kit-defaults'
import { CARRY_HANDLE_TAG, HAND_FIST, HAND_PALM, HOLD_PART_TAG } from '@adatechnology/game-contracts'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { buildItem } from '@adatechnology/game-items-three'
import type { DrawableItem } from '@adatechnology/game-items-three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom, TestRoomItem } from '@adatechnology/game-test-room'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createPlayerAvatar, toRoomAvatar } from '../src'
import { roomPhysics } from './support/room-physics'

type Side = 'R' | 'L'

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

const goods = (id: string): DrawableItem & { readonly weight?: number } => GOODS_ITEMS.find((item) => item.id === id) as unknown as DrawableItem & { readonly weight?: number }

const itemOf = (id: string, extra: Partial<TestRoomItem> = {}): TestRoomItem => {
  const def = goods(id)
  const [w, h, d] = def.size
  return {
    id,
    name: id,
    group: 'Test',
    build: (T) => buildItem(T, def).root,
    spec: { name: id, parts: [{ id: 'body', material: 'ceramic', mass: 0.3, shape: { kind: 'box', size: [w, h, d] }, position: [0, h / 2, 0] }], joints: [] },
    movable: true,
    ...extra,
  }
}
const CHEESE = itemOf('cheese', { use: { clip: 'eat_food', consumes: true, effect: { id: 'consume_nutrition', satiety: 8, hydration: 0 } } })

const setup = (items: TestRoomItem[], dominantHand: Side) => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: items, renderer: stubRenderer(), ui: false, scenery: { table: null, shelf: null }, dominantHand })
  const avatar = createPlayerAvatar(THREE)
  const body = toRoomAvatar(avatar, defaultCharacterClips())
  room.setAvatar(body)
  return { room, avatar, body }
}
const frames = (room: TestRoom, n: number): void => {
  for (let i = 0; i < n; i++) room.update(1 / 60)
}
/** The thing picked up from the floor ahead and held (taken in the first-person view, then seen in the one asked). */
const holding = (id: string, dominantHand: Side, mode: 'first' | 'third', extra: TestRoomItem[] = []) => {
  const world = setup([id === 'cheese' ? CHEESE : itemOf(id), ...extra].filter((item, index, all) => all.findIndex((other) => other.id === item.id) === index), dominantHand)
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

const basisOf = (pose: { position: readonly number[]; quaternion: readonly number[] }) => {
  const q = new THREE.Quaternion(pose.quaternion[0], pose.quaternion[1], pose.quaternion[2], pose.quaternion[3])
  return { origin: new THREE.Vector3(pose.position[0], pose.position[1], pose.position[2]), x: new THREE.Vector3(1, 0, 0).applyQuaternion(q), y: new THREE.Vector3(0, 1, 0).applyQuaternion(q), z: new THREE.Vector3(0, 0, 1).applyQuaternion(q) }
}
/** A world point in the frame of a hand (`HandPose`): along the fingers, out of the back of the hand, across. */
const inHand = (hand: ReturnType<typeof basisOf>, point: THREE.Vector3): THREE.Vector3 => {
  const from = point.clone().sub(hand.origin)
  return new THREE.Vector3(from.dot(hand.x), from.dot(hand.y), from.dot(hand.z))
}
const middleOf = (root: THREE.Object3D): THREE.Vector3 => new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3())

const tagged = (root: THREE.Object3D, tag: string): THREE.Mesh | null => {
  let found: THREE.Mesh | null = null
  root.traverse((node) => {
    if (!found && node.userData[tag] === true) found = node as THREE.Mesh
  })
  return found
}
/** The bar: its middle and the way it runs, world space (the longest side of its own box, turned as it is). */
const barOf = (part: THREE.Object3D): { middle: THREE.Vector3; direction: THREE.Vector3 } => {
  part.updateWorldMatrix(true, false)
  const geometry = (part as THREE.Mesh).geometry
  geometry.computeBoundingBox()
  const own = geometry.boundingBox!.getSize(new THREE.Vector3())
  const axis = own.y > own.x && own.y >= own.z ? 1 : own.z > own.x ? 2 : 0
  return { middle: new THREE.Box3().setFromObject(part).getCenter(new THREE.Vector3()), direction: new THREE.Vector3().setFromMatrixColumn(part.matrixWorld, axis).normalize() }
}
const handGroupOf = (avatar: ReturnType<typeof createPlayerAvatar>, side: Side): THREE.Object3D => {
  const arm = avatar.rig.arms[side === 'R' ? 1 : 0]!.el as unknown as THREE.Object3D
  return arm.getObjectByName(side === 'R' ? 'hand_group_R' : 'hand_group_L')!
}
const distanceToSegment = (point: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number => {
  const ab = b.clone().sub(a)
  const k = Math.max(0, Math.min(1, point.clone().sub(a).dot(ab) / (ab.lengthSq() || 1)))
  return point.distanceTo(a.clone().addScaledVector(ab, k))
}
/** The segments of the fingers as drawn now: each cylinder's axis in the world and its radius. */
const fingerSegments = (hand: THREE.Object3D): Array<{ a: THREE.Vector3; b: THREE.Vector3; radius: number }> => {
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
const verticesOf = (root: THREE.Object3D): THREE.Vector3[] => {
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

describe('o queijo na boca e na palma, nas duas mãos e nas duas vistas', () => {
  const bite: Record<string, THREE.Vector3> = {}
  for (const mode of ['first', 'third'] as const) {
    for (const side of ['R', 'L'] as const) {
      it(`${mode}, mão ${side}: a mordida leva o queijo à boca da cabeça e o queijo fica no volume de pegada da palma`, () => {
        const { room, avatar, body } = holding('cheese', side, mode)
        const hold = inHand(basisOf(body.reached(side)!), middleOf(room.spawned()[0]!.root))
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }))
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }))
        let nearest = Infinity
        let offset = new THREE.Vector3()
        let inPalm = new THREE.Vector3()
        for (let i = 0; i < 60; i++) {
          frames(room, 1)
          const cheese = room.spawned()[0]
          if (!cheese) break
          const mouth = avatar.mouth()
          const distance = new THREE.Box3().setFromObject(cheese.root).distanceToPoint(mouth)
          if (distance < nearest) {
            nearest = distance
            offset = middleOf(cheese.root).sub(mouth)
            inPalm = inHand(basisOf(body.reached(side)!), middleOf(cheese.root))
          }
        }
        bite[`${mode}${side}`] = offset
        // the food touches the lips: its box is within two centimetres of the head's mouth point
        expect(nearest).toBeLessThan(0.02)
        // in the grip volume of the palm: ahead of the wrist's end, off the palm by its half thickness at least, not out of the sides
        for (const held of [hold, inPalm]) {
          expect(held.x).toBeGreaterThan(0)
          expect(held.x).toBeLessThan(0.08)
          expect(-held.y).toBeGreaterThan(HAND_PALM.halfThickness * 0.5)
          expect(-held.y).toBeLessThan(0.09)
          expect(Math.abs(held.z)).toBeLessThan(0.05)
        }
      })
    }
  }

  it('a mão esquerda é o espelho da direita: a mordida chega à boca do outro lado, na mesma altura e distância', () => {
    for (const mode of ['first', 'third']) {
      const right = bite[`${mode}R`]
      const left = bite[`${mode}L`]
      expect(right && left).toBeTruthy()
      expect(left!.x).toBeCloseTo(-right!.x, 1)
      expect(left!.y).toBeCloseTo(right!.y, 1)
      expect(left!.z).toBeCloseTo(right!.z, 1)
    }
  })
})

describe('a barra que o punho segura fica no oco dos dedos, atravessada na mão', () => {
  const cases = [
    ['bucket', CARRY_HANDLE_TAG],
    ['cast_iron_skillet', HOLD_PART_TAG],
    ['pan', HOLD_PART_TAG],
    ['wine_glass', HOLD_PART_TAG],
  ] as const
  for (const [id, tag] of cases) {
    for (const side of ['R', 'L'] as const) {
      it(`${id}, mão ${side}: a barra no oco do punho, atravessada, fora da palma e dos dedos`, () => {
        const { avatar, body, root } = holding(id, side, 'third')
        const hand = basisOf(body.reached(side)!)
        const part = tagged(root, tag)!
        expect(part, `${id} marca a barra`).not.toBeNull()
        const bar = barOf(part)
        // across the hand: the fingers curl round it
        expect(Math.abs(bar.direction.dot(hand.z))).toBeGreaterThan(0.85)
        const at = inHand(hand, bar.middle)
        expect(at.x).toBeGreaterThan(HAND_FIST.along - 0.025)
        expect(at.x).toBeLessThan(HAND_FIST.along + 0.025)
        expect(-at.y).toBeGreaterThan(HAND_FIST.depth - 0.02)
        expect(-at.y).toBeLessThan(HAND_FIST.depth + 0.02)
        // out of the palm and of every finger along the whole width of the fist
        const fingers = fingerSegments(handGroupOf(avatar, side))
        for (const step of [-0.04, -0.02, 0, 0.02, 0.04]) {
          const point = bar.middle.clone().addScaledVector(bar.direction, step)
          for (const finger of fingers) expect(distanceToSegment(point, finger.a, finger.b) - finger.radius, `${id} dedo a ${step} m`).toBeGreaterThan(0.001)
        }
      })
    }
  }

  it('o balde: a mão fica acima da borda, nunca dentro dele, e o balde pende em pé', () => {
    const { body, root } = holding('bucket', 'R', 'third')
    const palm = basisOf(body.reached('R')!).origin
    const shell = new THREE.Box3()
    root.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (mesh.isMesh && node.userData[CARRY_HANDLE_TAG] !== true && !(mesh.geometry as THREE.BufferGeometry).boundingBox) mesh.geometry.computeBoundingBox()
    })
    shell.setFromObject(root)
    // the bail rises above the rim: the palm is over the top of the shell, not inside it
    const rim = middleOf(root).y + goods('bucket').size[1] / 2 - 0.04
    expect(palm.y).toBeGreaterThan(rim)
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(root.quaternion)
    expect(up.y).toBeGreaterThan(0.97)
  })
})

describe('o corpo de uma garrafa passa longe da manga', () => {
  for (const side of ['R', 'L'] as const) {
    it(`mão ${side}: a garrafa de vidro fica a mais de 4 cm do eixo do antebraço`, () => {
      const { avatar, root } = holding('glass_bottle', side, 'third')
      const arm = avatar.rig.arms[side === 'R' ? 1 : 0]!.el as unknown as THREE.Object3D
      arm.updateWorldMatrix(true, false)
      const elbow = arm.getWorldPosition(new THREE.Vector3())
      const wrist = handGroupOf(avatar, side).getWorldPosition(new THREE.Vector3())
      let nearest = Infinity
      for (const point of verticesOf(root)) nearest = Math.min(nearest, distanceToSegment(point, elbow, wrist))
      expect(nearest).toBeGreaterThan(0.04)
    })
  }
})
