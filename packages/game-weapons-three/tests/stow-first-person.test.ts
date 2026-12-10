import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// The stow key (spec 025 A4, docs/checklist-ajustes.md §1 coldre and §2 armas longas). In first person the gun at the ready sits below the view and went straight to the hip: it
// vanished in a few frames with no hand seen (owner, 2026-12-03). Now the hand carries it through the view and out of it; a long gun with its sling goes across the back, one
// without a sling is dropped; clearing the room frees the place on the body.

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const FRAME = 1 / 60

const roomWith = (camera: 'first' | 'third', id: string, sling: boolean): { room: TestRoom; arms: ReturnType<typeof createFirstPersonArms> } => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, {})
  const renderer = stubRenderer()
  container.appendChild(renderer.domElement)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer, ui: false, arsenal, firstPersonArms: arms })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false })))
  room.setCameraMode(camera)
  room.setTool(id)
  if (sling) fitSling(room)
  for (let frame = 0; frame < 60; frame++) room.update(FRAME)
  return { room, arms }
}

/** Fits the sling on the gun in hand and waits the work out (`FitResult.seconds`). */
const fitSling = (room: TestRoom): void => {
  const fitted = room.tool.fit('sling', { install: 'bench' })
  expect(fitted.ok).toBe(true)
  for (let frame = 0; frame < Math.ceil((fitted.ok ? fitted.seconds : 0) / FRAME) + 10; frame++) room.update(FRAME)
  expect(room.tool.attachments.map((attachment) => attachment.id)).toContain('sling')
}

const stowKey = (): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ' }))
}

/** Whether the eye of the room sees a point (world): inside the view, in front of it. */
const seen = (room: TestRoom, point: THREE.Vector3): boolean => {
  const restore = room.applyCamera()
  const eye = room.camera.clone()
  restore()
  eye.updateMatrixWorld(true)
  const at = point.clone().project(eye)
  return Math.abs(at.x) <= 1 && Math.abs(at.y) <= 1 && at.z < 1
}

const holderOf = (room: TestRoom, id: string): THREE.Object3D | undefined => room.scene.children.find((child) => child.name === `holstered_${id}`)
const middleOf = (object: THREE.Object3D): THREE.Vector3 => new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3())

/** Frame by frame after the stow key: whether the gun on its way and the right hand of the first-person arms are seen. */
const watchStow = (room: TestRoom, arms: ReturnType<typeof createFirstPersonArms>, id: string, frames: number): { gun: boolean[]; hand: boolean[]; moving: boolean[] } => {
  const gun: boolean[] = []
  const hand: boolean[] = []
  const moving: boolean[] = []
  stowKey()
  for (let frame = 0; frame < frames; frame++) {
    room.update(FRAME)
    room.scene.updateMatrixWorld(true)
    const holder = holderOf(room, id)
    gun.push(holder?.visible === true && seen(room, middleOf(holder)))
    const right: THREE.Object3D[] = []
    arms.root.traverse((node) => void (node.name === 'first-person-hand' && right.push(node)))
    hand.push(right[0] !== undefined && seen(room, right[0].getWorldPosition(new THREE.Vector3())))
    // the right hand is on the gun while it goes to the body (`HolsteredWeapons.handTargets`)
    moving.push(room.handState().targets?.R !== undefined && holder?.visible === true)
  }
  return { gun, hand, moving }
}

const count = (frames: readonly boolean[]): number => frames.filter(Boolean).length

describe('the stow key in first person: the hand is seen taking the gun out of the view (spec 025 A4)', () => {
  it.each([
    ['glock_17', false],
    ['colt_m4a1', true],
  ] as const)('%s (sling fitted: %s)', (id, sling) => {
    const { room, arms } = roomWith('first', id, sling)
    const { gun, hand, moving } = watchStow(room, arms, id, 90)
    const moveFrames = moving.lastIndexOf(true) + 1
    expect(moveFrames).toBeGreaterThan(10)
    // a quarter of the move at least, the gun and the hand that carries it are in the view together
    expect(count(gun.slice(0, moveFrames).map((isSeen, frame) => isSeen && hand[frame] === true))).toBeGreaterThanOrEqual(Math.ceil(moveFrames / 4))
    // put away, it is out of the view
    expect(gun.slice(moveFrames + 5)).not.toContain(true)
  })
})

describe('a long gun with its sling goes across the back; without one it is dropped; clearing the room frees the place (spec 025 A4)', () => {
  it('with the sling fitted, the rifle hangs behind the body', () => {
    const { room } = roomWith('third', 'colt_m4a1', true)
    stowKey()
    for (let frame = 0; frame < 90; frame++) room.update(FRAME)
    room.scene.updateMatrixWorld(true)
    const holder = holderOf(room, 'colt_m4a1')
    expect(holder?.visible).toBe(true)
    const body = room.avatar?.root.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3()
    // the simulation's camera is the eye in both views: the back is the other way from where it looks
    const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(room.camera.quaternion).setY(0)
    expect(middleOf(holder!).sub(body).setY(0).dot(ahead)).toBeLessThan(0)
    expect(room.tool.def.id).toBe('hand')
  })

  it('with no sling, the rifle is not put on the body', () => {
    const { room } = roomWith('third', 'colt_m4a1', false)
    stowKey()
    for (let frame = 0; frame < 90; frame++) room.update(FRAME)
    expect(holderOf(room, 'colt_m4a1')?.visible ?? false).toBe(false)
    expect(room.tool.def.id).toBe('hand')
  })

  it('clearing the room takes the slung rifle off the back, and the next rifle hangs there', () => {
    const { room } = roomWith('third', 'colt_m4a1', true)
    stowKey()
    for (let frame = 0; frame < 90; frame++) room.update(FRAME)
    room.clear()
    room.update(FRAME)
    expect(holderOf(room, 'colt_m4a1')?.visible ?? false).toBe(false)
    room.setTool('ak_47')
    fitSling(room)
    stowKey()
    for (let frame = 0; frame < 90; frame++) room.update(FRAME)
    expect(holderOf(room, 'ak_47')?.visible).toBe(true)
  })
})
