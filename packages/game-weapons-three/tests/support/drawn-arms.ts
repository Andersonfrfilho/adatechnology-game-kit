/**
 * The two arms as drawn through every blow of a tool's family, frame by frame and past its end, in either camera: where the shoulder, the elbow and the wrist are, how deep both bones
 * go into the head and the trunk, how far behind the body the upper arm goes, and how far the elbow and the hand move from one frame to the next.
 */
import * as THREE from 'three'
import { expect } from 'vitest'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { firstPersonArmOf } from '@adatechnology/game-characters-three/testing'
import { MELEE_FAMILIES } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../../src'
import { roomPhysics } from './room-physics'
import { arsenal, stubRenderer } from './reload-room'

export type ArmSide = 'R' | 'L'
export type BlowCamera = 'first' | 'third'
export const BLOW_LOOKS = { level: [0, 1.7, -11], high: [0, 9, -11], low: [0, -6, -11] } as const
export type BlowLook = keyof typeof BLOW_LOOKS
export const MELEE_IDS = [...new Set(MELEE_FAMILIES.flatMap((family) => family.weapons))].filter((id) => arsenal.weapons.has(id))
export const TWO_HANDED = MELEE_FAMILIES.filter((family) => family.attacks.some((attack) => attack.stroke.pivot === 'shoulders')).flatMap((family) => family.weapons)

const DEGREE = 180 / Math.PI
/** Frames measured past the blow's end: the arm comes back to its hold there. */
export const FRAMES_AFTER = 20
/** Where the upper arm leaves the shoulder's own corner of the trunk, as a share of its length. */
const UPPER_FROM = 0.6
const PER_BONE = 6

export interface DrawnArm {
  readonly attack: string
  readonly frame: number
  /** Frames past the blow's end (0 and over), negative in it. */
  readonly after: number
  readonly side: ArmSide
  readonly works: boolean
  /** In the third person the chest's frame, in the first the camera's. */
  readonly shoulder: THREE.Vector3
  readonly elbow: THREE.Vector3
  readonly wrist: THREE.Vector3
  /** How deep (m) the middle of each bone goes into the box of the head and of the trunk; 0 out of them, and in the first person. */
  readonly inHead: number
  readonly inTrunk: number
  /** Degrees the upper arm points behind the body's frontal plane (the shoulder's extension); below 0 ahead of it. */
  readonly behind: number
  /** Since the frame before: how far (m) the elbow went, how far round (degrees) the upper arm and the hand turned. NaN on the first frame. */
  readonly elbowStep: number
  readonly upperStep: number
  readonly handStep: number
}

const boxOf = (frame: THREE.Object3D, skip: readonly THREE.Object3D[]): THREE.Box3 => {
  frame.updateWorldMatrix(true, true)
  const inverse = frame.matrixWorld.clone().invert()
  const box = new THREE.Box3()
  const point = new THREE.Vector3()
  const visit = (node: THREE.Object3D): void => {
    if (skip.includes(node)) return
    const mesh = node as THREE.Mesh
    const position = mesh.isMesh && mesh.visible ? mesh.geometry?.getAttribute('position') : undefined
    if (position) {
      const to = inverse.clone().multiply(mesh.matrixWorld)
      for (let i = 0; i < position.count; i++) box.expandByPoint(point.fromBufferAttribute(position, i).applyMatrix4(to))
    }
    node.children.forEach(visit)
  }
  visit(frame)
  return box
}

/** How deep (m) `point` is inside `box`: to its nearest side, or, `upright`, to its nearest upright one. */
const depthIn = (box: THREE.Box3, point: THREE.Vector3, upright: boolean): number => {
  if (!box.containsPoint(point)) return 0
  const { min, max } = box
  const aside = Math.min(point.x - min.x, max.x - point.x, point.z - min.z, max.z - point.z)
  return upright ? aside : Math.min(aside, point.y - min.y, max.y - point.y)
}

export interface BlowRoom {
  readonly room: TestRoom
  readonly avatar: ReturnType<typeof createPlayerAvatar>
  readonly arms: ReturnType<typeof createFirstPersonArms>
}

export const blowRoom = (id: string, hand: ArmSide, camera: BlowCamera, look: BlowLook, rooms: TestRoom[]): BlowRoom => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand: hand })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar, { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], [...BLOW_LOOKS[look]])
  room.setTool(id)
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  return { room, avatar, arms }
}

/** Every frame of both arms through the blows of `id`'s family, one after the other, each `FRAMES_AFTER` past its end. */
export const drawnArmsOf = (id: string, hand: ArmSide, camera: BlowCamera, look: BlowLook, rooms: TestRoom[]): DrawnArm[] => {
  const { room, avatar, arms } = blowRoom(id, hand, camera, look, rooms)
  const family = MELEE_FAMILIES.find((each) => each.weapons.includes(id))!
  const upper = avatar.rig.upper as unknown as THREE.Object3D
  const head = avatar.rig.headG as unknown as THREE.Object3D
  avatar.root.updateMatrixWorld(true)
  const trunkBox = boxOf(upper, [...avatar.rig.arms.map((arm) => arm.g as unknown as THREE.Object3D), head])
  const headBox = boxOf(head, [])
  const out: DrawnArm[] = []
  const before: Partial<Record<ArmSide, { elbow: THREE.Vector3; upper: THREE.Vector3; hand: THREE.Quaternion }>> = {}
  const record = (attack: string, frame: number, after: number): void => {
    avatar.root.updateMatrixWorld(true)
    room.camera.updateMatrixWorld(true)
    for (const side of ['R', 'L'] as const) {
      let [shoulder, elbow, wrist] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
      const turn = new THREE.Quaternion()
      let inHead = 0
      let inTrunk = 0
      if (camera === 'third') {
        const arm = side === 'R' ? avatar.rig.armR : avatar.rig.armL
        const g = arm.g as unknown as THREE.Object3D
        const el = arm.el as unknown as THREE.Object3D
        const fist = el.getObjectByName(`hand_group_${side}`)!
        g.getWorldPosition(shoulder)
        el.getWorldPosition(elbow)
        fist.getWorldPosition(wrist)
        fist.getWorldQuaternion(turn).premultiply(upper.getWorldQuaternion(new THREE.Quaternion()).invert())
        for (const [from, to] of [[shoulder.clone().lerp(elbow, UPPER_FROM), elbow], [elbow, wrist]] as const) {
          for (let i = 0; i <= PER_BONE; i++) {
            const at = from.clone().lerp(to, i / PER_BONE)
            inHead = Math.max(inHead, depthIn(headBox, head.worldToLocal(at.clone()), false))
            inTrunk = Math.max(inTrunk, depthIn(trunkBox, upper.worldToLocal(at), true))
          }
        }
        for (const joint of [shoulder, elbow, wrist]) upper.worldToLocal(joint)
      } else {
        const arm = firstPersonArmOf(arms, room.camera, side)
        shoulder = room.camera.worldToLocal(arm.shoulder.clone())
        elbow = room.camera.worldToLocal(arm.elbow.clone())
        wrist = room.camera.worldToLocal(arm.wrist.clone())
        turn.copy(arm.hand.quaternion).premultiply(room.camera.getWorldQuaternion(new THREE.Quaternion()).invert())
      }
      const way = elbow.clone().sub(shoulder).normalize()
      const last = before[side]
      out.push({
        attack, frame, after, side, works: side === hand, shoulder, elbow, wrist, inHead, inTrunk, behind: camera === 'third' ? Math.asin(Math.max(-1, Math.min(1, -way.z))) * DEGREE : Number.NaN,
        elbowStep: last ? last.elbow.distanceTo(elbow) : Number.NaN, upperStep: last ? last.upper.angleTo(way) * DEGREE : Number.NaN, handStep: last ? last.hand.angleTo(turn) * DEGREE : Number.NaN,
      })
      before[side] = { elbow, upper: way, hand: turn }
    }
  }
  record('rest', -1, 0)
  for (const attack of family.attacks) {
    room.use()
    const seconds = Math.round(attack.seconds * 60)
    for (let frame = 0; frame < seconds + FRAMES_AFTER; frame++) {
      room.update(1 / 60)
      record(attack.id, frame, frame - seconds)
    }
  }
  return out
}
