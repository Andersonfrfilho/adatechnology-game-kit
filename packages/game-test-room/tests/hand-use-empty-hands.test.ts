import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { HandTargets, ItemControls } from '@adatechnology/game-contracts'

import type { CameraMode, TestRoomItem } from '../src'
import { demoItems } from './fixtures/demo-items'
import { makeRoom } from './helpers'

const press = (code: string): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code }))
}

/** A basin whose one control plays a use with nothing in the hands (water drunk from the cupped hands), as a sink's controls do. */
const basin = (): TestRoomItem => ({
  id: 'test_basin',
  name: 'test_basin',
  group: 'Furniture',
  build: (T) => {
    const root = new T.Group()
    const body = new T.Mesh(new T.BoxGeometry(0.6, 0.9, 0.5), new T.MeshStandardMaterial())
    body.position.set(0, 0.45, 0)
    root.add(body)
    return root
  },
  movable: false,
  controls: (): ItemControls => ({
    list: () => [{ id: 'drink_hands', label: 'Drink from the hands', available: true }],
    run: (_id, host) => ({ ok: host.playUse?.('drink_cupped_hands') === true, text: 'drinking' }),
    update: () => undefined,
    dispose: () => undefined,
  }),
})

/** Runs the cupped-hands use in `mode` and answers where the hands were sent against the use's pose point, at the moment the pose holds the hands up. */
const handsOf = (mode: CameraMode): { right: number; left: number; apart: number; backs: number[]; use: string | undefined } => {
  const room = makeRoom({ catalog: [...demoItems('en'), basin()], scenery: { table: null, shelf: null } })
  const body = new THREE.Group()
  const socket = new THREE.Object3D()
  socket.position.set(-0.3, 1, 0.3)
  body.add(socket)
  let reached: HandTargets | null = null
  room.setAvatar({ root: body, update: () => undefined, hand: () => socket, reach: (targets) => void (reached = targets), setView: () => undefined })
  room.spawn('test_basin', [0, 0, -1.2], 0)
  room.look([0, 1.7, -0.5], [0, 0.85, -1.2])
  for (let i = 0; i < 30; i++) room.update(1 / 60)
  // the menu offers what the eye aims at; the use then plays in the view asked
  press('KeyU')
  press('Digit1')
  room.setCameraMode(mode)
  for (let i = 0; i < 45; i++) room.update(1 / 60)
  const use = room.avatarState().itemUse
  const hands = reached as HandTargets | null
  if (!use || !hands?.R || !hands.L) return { right: Infinity, left: Infinity, apart: 0, backs: [], use: use?.id }
  // the pose is in the eye's frame turned by the view's yaw: the point is the eye plus the pose turned by it
  const eye = room.camera.position
  const yaw = new THREE.Euler().setFromQuaternion(room.camera.quaternion, 'YXZ').y
  const aim = new THREE.Vector3(use.position[0], use.position[1], use.position[2]).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(eye)
  const right = new THREE.Vector3(...hands.R.position)
  const left = new THREE.Vector3(...hands.L.position)
  // the back of each hand (+y of a hand's frame) in the world: down, the palm up holding the water
  const backs = [hands.R, hands.L].map((hand) => new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(...hand.quaternion)).y)
  return { right: right.distanceTo(aim), left: left.distanceTo(aim), apart: right.distanceTo(left), backs, use: use.id }
}

describe('a use with nothing in the hands moves the hands by its pose, in both views', () => {
  it.each(['first', 'third'] as const)('in %s person the cupped hands go where the pose of drinking from them puts them, both of them', (mode) => {
    const hands = handsOf(mode)
    expect(hands.use).toBe('drink_cupped_hands')
    // the palms side by side round the pose's point, a hand's width apart
    expect(hands.right).toBeLessThan(0.06)
    expect(hands.left).toBeLessThan(0.06)
    expect(hands.apart).toBeGreaterThan(0.06)
    expect(hands.apart).toBeLessThan(0.12)
    // both palms up
    for (const back of hands.backs) expect(back).toBeLessThan(-0.6)
  })
})
