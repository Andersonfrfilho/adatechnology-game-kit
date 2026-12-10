import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'
import { FIRST_PERSON_LAYER, HAND_FIST } from '@adatechnology/game-contracts'

import { createWeaponsTestModule, projectileModel, splitArrowModel } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** How near the arrow the hollow of the fist that takes it closes (metres). */
const GRAB_REACH = 0.03
/** The face of the room's target wall toward the player: the brick wall at z = -11, its bricks 0.2 m deep (`arena.ts`, `brickWallSpec`). */
const WALL_FACE_Z = -10.9
/** How far off that face an arrow lies at the wall's foot for the wall's own test (metres). */
const AT_THE_FOOT = 0.14

/** How far `at` is from the arrow: from the nearest of its parts, each measured in its own frame (a thin shaft lying aslant: a world box round it is no measure of it). */
const distanceTo = (arrow: THREE.Object3D, at: THREE.Vector3): number => {
  let nearest = Infinity
  const point = new THREE.Vector3()
  arrow.updateMatrixWorld(true)
  arrow.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.geometry.computeBoundingBox()
    mesh.geometry.boundingBox!.clampPoint(mesh.worldToLocal(point.copy(at)), point)
    nearest = Math.min(nearest, mesh.localToWorld(point).distanceTo(at))
  })
  return nearest
}

/**
 * The page's path (`examples/test-room`): a compound bow in the hands, a shot at the floor, and E on the arrow lying there, in the first person (CLAUDE.md §18: the body is seen doing
 * the action in both views). While the arrow still lies where it fell, the palm of the hand that takes it closes within `GRAB_REACH` of it, and that palm is in the view: the body
 * squats to the arrow beside its front foot and the head nods down to it, so the eye sees the hand take it rather than the arrow leaving the floor on its own.
 */
type Take = { readonly room: TestRoom; readonly avatar: ReturnType<typeof createPlayerAvatar>; readonly arrow: THREE.Object3D; readonly lying: THREE.Vector3 }

/** The page's path to an arrow lying on the floor: a compound bow, a shot at the floor, and the view from just behind the arrow, aimed at it (E aims from the eye). */
const arrowOnTheFloor = (atTheWall: boolean): Take => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: createFirstPersonArms(THREE, {}), projectileModel: (quality) => projectileModel(THREE, quality), arrowPieces: (model, at, point) => splitArrowModel(THREE, model, at, point) })
  rooms.push(room)
  room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal }))
  room.setAvatar(toRoomAvatar(avatar))
  room.setTool('bow_compound')
  for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
  room.look([0, 1.5, 0], [0, 0, -6])
  room.use()
  for (let frame = 0; frame < 240; frame++) room.update(1 / 60)
  // the bow reloaded from the quiver: the arrow taken goes into the quiver (an empty bow has it nocked on its string instead, `bow-take-nock.test.ts`)
  room.reload()
  for (let frame = 0; frame < 120; frame++) room.update(1 / 60)
  const arrow = room.scene.children.find((child) => /arrow/.test(child.name))
  if (!arrow) throw new Error('the arrow did not come to lie anywhere')
  if (atTheWall) {
    // the arrow slid on to lie at the very foot of the wall
    const box = new THREE.Box3().setFromObject(arrow)
    arrow.position.z += WALL_FACE_Z + AT_THE_FOOT - box.getCenter(new THREE.Vector3()).z
    arrow.updateMatrixWorld(true)
  }
  const lying = new THREE.Box3().setFromObject(arrow).getCenter(new THREE.Vector3())
  room.setCameraMode('first')
  room.look([lying.x, 1.5, lying.z + 1.2], lying.toArray())
  for (let frame = 0; frame < 30; frame++) room.update(1 / 60)
  return { room, avatar, arrow, lying }
}

const pressE = (): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }))
}

/** The palm of the taking hand nearest the arrow while it still lies where it fell, and where that palm was in the view then. */
const grabOf = (take: Take, palm: () => THREE.Vector3, camera: THREE.Camera): { reach: number; view: THREE.Vector3 } | null => {
  const at = new THREE.Vector3()
  if (!take.arrow.parent || new THREE.Box3().setFromObject(take.arrow).getCenter(at).distanceTo(take.lying) > 0.01) return null
  take.room.scene.updateMatrixWorld(true)
  camera.updateMatrixWorld(true)
  const hand = palm()
  return { reach: distanceTo(take.arrow, hand), view: hand.clone().project(camera) }
}

/** How far forward (toward the wall, -z) the body reaches with all of itself but its arms: the nearest any of its parts comes to the wall's face. */
const bodyFrontOf = (avatar: ReturnType<typeof createPlayerAvatar>): number => {
  const arms = avatar.rig.arms.map((arm) => arm.el as unknown as THREE.Object3D)
  const box = new THREE.Box3()
  let front = Infinity
  avatar.root.updateMatrixWorld(true)
  avatar.root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    for (let up: THREE.Object3D | null = mesh; up; up = up.parent) if (arms.includes(up)) return
    // its own vertices, not its box turned: a leaning head's box would stand far ahead of it
    front = Math.min(front, box.setFromObject(mesh, true).min.z)
  })
  return front
}

describe('an arrow taken off the floor in the first person', () => {
  it('is taken by a palm the eye sees, closed on the arrow', () => {
    const take = arrowOnTheFloor(false)
    const { room } = take
    const palm = room.scene.getObjectByName('first-person-arms')!.getObjectByName('first-person-hand-R')!
    const reserve = room.tool.reserve
    pressE()
    let grab = { reach: Infinity, view: new THREE.Vector3() }
    for (let frame = 0; frame < 240; frame++) {
      room.update(1 / 60)
      // the hollow of the closed fist, where the shaft runs
      const now = grabOf(take, () => palm.localToWorld(new THREE.Vector3(HAND_FIST.along, -HAND_FIST.depth, 0)), room.camera)
      if (now && now.reach < grab.reach) grab = now
    }
    expect(room.tool.reserve).toBe(reserve + 1)
    expect(grab.reach).toBeLessThan(GRAB_REACH)
    // in the view: inside the frustum's sides and before its far plane
    expect(Math.abs(grab.view.x)).toBeLessThan(1)
    expect(Math.abs(grab.view.y)).toBeLessThan(1)
    expect(grab.view.z).toBeLessThan(1)
  })
})

/**
 * From the moment the hand closes on it until it is in the quiver (owner, 2026-12-08: "aqui a flecha sumiu", "aqui ela voltou", "aqui não estou vendo ela"), the arrow is seen in the
 * hand on every frame: still in the scene, drawn on the layer the first-person hand is drawn on (drawn over the world with the depth cleared, the hand covered the arrow it held),
 * within `GRAB_REACH` of the palm, and within the view until it goes past the eye toward the back (the quiver is on the back: the last of the way there is behind the eye, out of
 * any view the head could nod to). One frame without it fails.
 */
describe('an arrow carried from the floor to the quiver in the first person', () => {
  it('is seen in the hand on every frame from the grab to the quiver', () => {
    const take = arrowOnTheFloor(false)
    const { room, arrow } = take
    const palm = room.scene.getObjectByName('first-person-arms')!.getObjectByName('first-person-hand-R')!
    const lens = new THREE.Layers()
    lens.set(FIRST_PERSON_LAYER)
    const reserve = room.tool.reserve
    pressE()
    const missing: string[] = []
    let carried = 0
    let seenFrames = 0
    let behind = false
    let held = false
    for (let frame = 0; frame < 240 && room.tool.reserve === reserve; frame++) {
      room.update(1 / 60)
      room.scene.updateMatrixWorld(true)
      room.camera.updateMatrixWorld(true)
      // the hollow of the closed fist, where the shaft runs (the hand's origin is the middle of its palm, off the shaft by the fist's depth)
      const hand = palm.localToWorld(new THREE.Vector3(HAND_FIST.along, -HAND_FIST.depth, 0))
      held = held || distanceTo(arrow, hand) < GRAB_REACH
      if (!held || room.tool.reserve !== reserve) continue
      carried++
      let shown = arrow.parent === room.scene
      for (let up: THREE.Object3D | null = arrow; up; up = up.parent) shown = shown && up.visible
      let drawn = false
      arrow.traverse((node) => void (drawn = drawn || ((node as THREE.Mesh).isMesh === true && node.layers.test(lens))))
      const middle = new THREE.Box3().setFromObject(arrow).getCenter(new THREE.Vector3())
      const eye = room.camera.getWorldPosition(new THREE.Vector3())
      const facing = room.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize()
      // once past the eye toward the back it is on its way into the quiver there
      behind = behind || middle.clone().sub(eye).setY(0).dot(facing) < 0
      const view = middle.project(room.camera)
      const seen = Math.abs(view.x) < 1 && Math.abs(view.y) < 1 && view.z < 1
      if (seen) seenFrames++
      const inView = behind || seen
      const reach = distanceTo(arrow, hand)
      if (!shown || !drawn || !inView || reach >= GRAB_REACH) missing.push(`frame ${frame}: shown ${shown}, on the hand's layer ${drawn}, view ${view.x.toFixed(2)},${view.y.toFixed(2)}, fist ${reach.toFixed(3)} m`)
    }
    expect(room.tool.reserve, 'it went into the quiver').toBe(reserve + 1)
    expect(carried, 'the hand carried it').toBeGreaterThan(10)
    expect(seenFrames, 'seen in the hand most of the way').toBeGreaterThan(carried / 2)
    expect(missing).toEqual([])
  })
})

/**
 * An arrow at the very foot of the room's wall (owner, 2026-12-08: the squat over it took the head and the chest into the wall): the body takes it without any of itself but its
 * arms going into the wall, at every frame of the take, the deepest squat included, in both views, and the taking hand still closes on the arrow: the hollow of its fist on the shaft.
 */
describe('an arrow taken from the foot of a wall', () => {
  for (const mode of ['first', 'third'] as const) {
    it(`leaves the body clear of the wall all through the take (${mode} person)`, () => {
      const take = arrowOnTheFloor(true)
      const { room, avatar } = take
      const firstPalm = room.scene.getObjectByName('first-person-arms')!.getObjectByName('first-person-hand-R')!
      // the hollow of the closed fist, where the shaft runs: the first-person hand's frame is the hand's pose; the body's hand is where its last reach put it (`reached`, a `HandPose`)
      const fistOf = (): THREE.Vector3 => {
        if (mode === 'first') return firstPalm.localToWorld(new THREE.Vector3(HAND_FIST.along, -HAND_FIST.depth, 0))
        const pose = avatar.reached('R')
        if (!pose) return new THREE.Vector3(Infinity, Infinity, Infinity)
        const turn = new THREE.Quaternion(pose.quaternion[0], pose.quaternion[1], pose.quaternion[2], pose.quaternion[3])
        return new THREE.Vector3(HAND_FIST.along, -HAND_FIST.depth, 0).applyQuaternion(turn).add(new THREE.Vector3(pose.position[0], pose.position[1], pose.position[2]))
      }
      const reserve = room.tool.reserve
      pressE()
      room.setCameraMode(mode)
      let front = Infinity
      let deepest = 0
      let grab = Infinity
      for (let frame = 0; frame < 240; frame++) {
        room.update(1 / 60)
        front = Math.min(front, bodyFrontOf(avatar))
        deepest = Math.max(deepest, room.avatarState().squat ?? 0)
        const now = grabOf(take, fistOf, room.camera)
        if (now) grab = Math.min(grab, now.reach)
      }
      expect(room.tool.reserve).toBe(reserve + 1)
      expect(deepest, 'it squats to the floor').toBeGreaterThan(0.5)
      expect(front, 'nothing of the body but its arms goes into the wall').toBeGreaterThanOrEqual(WALL_FACE_Z)
      expect(grab).toBeLessThan(GRAB_REACH)
    })
  }
})
