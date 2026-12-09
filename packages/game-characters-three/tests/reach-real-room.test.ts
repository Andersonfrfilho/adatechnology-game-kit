import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { defaultCharacterClips } from '@adatechnology/game-kit-defaults'
import { createTestRoom } from '@adatechnology/game-test-room'
import { HAND_FIST } from '@adatechnology/game-contracts'
import type { DestructibleSpec } from '@adatechnology/game-contracts'
import type { TestRoom } from '@adatechnology/game-test-room'

import { createPlayerAvatar, toRoomAvatar } from '../src'
import { frames, handGroupOf, itemOf, stubRenderer } from './support/hand-measure'
import { roomPhysics } from './support/room-physics'

// The hand gets to what it takes (owner, 2026-12-08): the real body in the real room steps up to the thing, squats as deep as it is low or rises on its toes for a high one,
// and the middle of its palm is on the thing when it closes, a bottle off the floor, a board at the knee, a table and a high board, and the hollow of its fist on an arrow off
// the ground; either view.

afterEach(() => document.body.replaceChildren())

/** A board to set a thing on, its top `height` metres over the floor. */
const board = (height: number): DestructibleSpec => ({
  name: 'board',
  parts: [{ id: 'top', material: 'wood_soft', shape: { kind: 'box', size: [0.8, 0.04, 0.4] }, position: [0, height - 0.02, 0], anchored: true }],
  joints: [],
})

const roomOf = (height: number, extra: Partial<Parameters<typeof createTestRoom>[0]> = {}) => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({
    physics: roomPhysics(),
    THREE,
    container,
    locale: 'en',
    catalog: [itemOf('glass_bottle')],
    renderer: stubRenderer(),
    ui: false,
    scenery: { table: null, shelf: null, ...(height > 0 ? { board: { spec: board(height), position: [0, 0, -1.2] } } : {}) },
    ...extra,
  })
  const avatar = createPlayerAvatar(THREE)
  room.setAvatar(toRoomAvatar(avatar, defaultCharacterClips()))
  room.setCameraMode('first')
  frames(room, 20)
  return { room, avatar }
}

/** The middles of both palms, world space. */
const palmsOf = (avatar: ReturnType<typeof createPlayerAvatar>): THREE.Vector3[] => {
  avatar.root.updateMatrixWorld(true)
  return (['R', 'L'] as const).map((side) => handGroupOf(avatar, side).localToWorld(new THREE.Vector3(0, -0.042, 0)))
}

/** The hollows of the fists the last reach drew (`HAND_FIST`, in the frame of the drawn hand's `HandPose`), world space: where a round shaft runs through a hand closed on it, as the bow-take tests measure it. */
const hollowsOf = (avatar: ReturnType<typeof createPlayerAvatar>): THREE.Vector3[] =>
  (['R', 'L'] as const).flatMap((side) => {
    const pose = avatar.reached(side)
    if (!pose) return []
    return [new THREE.Vector3(HAND_FIST.along, -HAND_FIST.depth, 0).applyQuaternion(new THREE.Quaternion(...pose.quaternion)).add(new THREE.Vector3(...pose.position))]
  })

/** Plays on in `mode` and measures: the nearest a palm (or another point of the hand, `at`) gets to `box`, the deepest squat and the highest rise. */
const watch = (room: TestRoom, avatar: ReturnType<typeof createPlayerAvatar>, box: THREE.Box3, mode: 'first' | 'third', n = 200, at = palmsOf) => {
  room.setCameraMode(mode)
  let nearest = Infinity
  let squat = 0
  let rise = 0
  for (let k = 0; k < n; k++) {
    room.update(1 / 60)
    for (const palm of at(avatar)) nearest = Math.min(nearest, box.distanceToPoint(palm))
    squat = Math.max(squat, room.avatarState().squat ?? 0)
    rise = Math.max(rise, room.avatarState().rise ?? 0)
  }
  return { nearest, squat, rise, end: { squat: room.avatarState().squat ?? 0, rise: room.avatarState().rise ?? 0 } }
}

describe.each(['first', 'third'] as const)('the hand gets to what it takes, in %s person', (mode) => {
  it.each([
    ['off the floor', 0],
    ['off a board at the knee', 0.4],
    ['off a table', 0.78],
    ['off a board 1.75 m up, on tiptoe', 1.75],
  ] as const)('%s: the palm closes on it, the body stands again after', (_name, height) => {
    const { room, avatar } = roomOf(height)
    room.spawn('glass_bottle', [0, height + 0.01, -1.2], 0)
    frames(room, 40)
    const box = new THREE.Box3().setFromObject(room.spawned()[0]!.root)
    room.look([0, 1.6, 0], box.getCenter(new THREE.Vector3()).toArray())
    expect(room.grab()).toBe(true)
    const seen = watch(room, avatar, box, mode)
    expect(seen.nearest, 'the palm is on the bottle').toBeLessThan(0.03)
    if (height === 0) expect(seen.squat, 'squatted down to the floor').toBeGreaterThan(0.6)
    if (height === 0.78) expect(seen.squat, 'no squat for a table').toBe(0)
    if (height > 1.5) expect(seen.rise, 'up on its toes').toBeGreaterThan(0.05)
    expect(seen.end, 'standing again').toEqual({ squat: 0, rise: 0 })
    room.dispose()
  }, 60000)

  it('an arrow lying on the ground: the fist closes on its shaft', () => {
    const ARROW = 'test-arrow'
    const { room, avatar } = roomOf(0, {
      projectileModel: (query: { kind: string }) => {
        if (query.kind !== 'arrow') return null
        const model = new THREE.Group()
        model.name = ARROW
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.008, 0.008), new THREE.MeshBasicMaterial())
        shaft.position.x = -0.35
        model.add(shaft)
        return { model, axis: [1, 0, 0] }
      },
    } as never)
    room.setTool('bow_compound')
    frames(room, 60)
    room.look([0, 1.5, 0], [0, 0, -15])
    room.use()
    frames(room, 240)
    const arrow = room.scene.children.find((child) => child.name === ARROW)!
    const box = new THREE.Box3().setFromObject(arrow)
    const middle = box.getCenter(new THREE.Vector3())
    const before = room.tool.ammo + room.tool.reserve
    room.look([middle.x, 1.5, middle.z + 1.2], middle.toArray())
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }))
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }))
    // the hand closes into a fist round the shaft: the shaft runs through its hollow, the palm a fist's depth off it
    const seen = watch(room, avatar, box, mode, 240, hollowsOf)
    expect(seen.nearest, 'the shaft is in the fist').toBeLessThan(0.03)
    expect(seen.squat).toBeGreaterThan(0.6)
    expect(room.tool.ammo + room.tool.reserve, 'back in the quiver').toBe(before + 1)
    room.dispose()
  }, 60000)
})
