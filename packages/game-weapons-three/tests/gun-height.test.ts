import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'

import { createWeaponsTestModule } from '../src'
import { buildWeaponModelById, hasWeaponModel } from '../src/models'
import { VIEW_HOLD, viewKindOf } from '../src/fx/view-hold'
import { BODY_HOLD } from '../src/fx/body-hold'
import { VIEWMODEL_NODE_NAME } from '../src/laser-raycast'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// Where the gun is held against the eye, in both cameras and with two bodies: in third person a gun brought to the eye has its sights on the line of the eye (the shoulder up under
// the stock, the cheek down on it) and one held ready is level with the aim, its stock in the shoulder; in first person the gun and the hand are in the lower half of the view.

type Body = { readonly name: string; readonly heightMetres?: number; readonly arm: number }
const BODIES: readonly Body[] = [
  { name: 'grown body', arm: 1 },
  { name: 'short body', heightMetres: 1.6, arm: 0.92 },
]
const ids = [...arsenal.weapons.values()].filter((def) => def.action.kind === 'firearm' && hasWeaponModel(def.id)).map((def) => def.id)

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const shortenArms = (avatar: ReturnType<typeof createPlayerAvatar>, arm: number): void => {
  for (const [index, side] of [[1, 'R'], [0, 'L']] as const) {
    const elbow = avatar.rig.arms[index]!.el as unknown as THREE.Object3D
    elbow.position.multiplyScalar(arm)
    elbow.getObjectByName(`hand_group_${side}`)?.position.multiplyScalar(arm)
    elbow.getObjectByName(`hand_${side}`)?.position.multiplyScalar(arm)
  }
}

/** The gun's bore line and the top of its sights, world space: the model's x runs along the barrel, its y = 0 is the bore. */
type Bore = { readonly rear: THREE.Vector3; readonly muzzle: THREE.Vector3; readonly sightTop: number }
const boreOf = (room: TestRoom): Bore | null => {
  const hand = room.scene.getObjectByName(VIEWMODEL_NODE_NAME)
  const root = hand?.children[0]?.children[0]
  if (!root) return null
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  const box = new THREE.Box3()
  const point = new THREE.Vector3()
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    const position = mesh.isMesh && mesh.visible ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    for (let i = 0; i < position.count; i++) box.expandByPoint(point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse))
  })
  const scale = root.getWorldScale(new THREE.Vector3()).y
  return { rear: root.localToWorld(new THREE.Vector3(box.min.x, 0, 0)), muzzle: root.localToWorld(new THREE.Vector3(box.max.x, 0, 0)), sightTop: box.max.y * scale }
}

type Hold = { readonly stockOverShoulder: number; readonly stockBelow: number; readonly muzzleBelow: number; readonly pitch: number; readonly sightTop: number; readonly length: number }
/** The class of grip, as the body holds it (body-hold `placeOnBody`): at the hip, a handgun, a short gun held like one, or a long gun in the shoulder. */
type GripClass = 'hip' | 'handgun' | 'short' | 'shoulder'
const classOf = (id: string, length: number): GripClass => {
  const parts = buildWeaponModelById(THREE, id)!.parts
  if (parts.carry === 'hip') return 'hip'
  if (parts.family === 'pistol' || parts.family === 'revolver') return 'handgun'
  return length >= BODY_HOLD.shoulderedFrom ? 'shoulder' : 'short'
}

const makeRoom = (body: Body, camera: 'first' | 'third'): { room: TestRoom; avatar: ReturnType<typeof createPlayerAvatar>; container: HTMLDivElement } => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const avatar = createPlayerAvatar(THREE, { cascade: false, ...(body.heightMetres ? { heightMetres: body.heightMetres } : {}) })
  if (body.arm !== 1) shortenArms(avatar, body.arm)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: createFirstPersonArms(THREE, {}) })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar))
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], [0, 1.7, -11])
  return { room, avatar, container }
}

const measure = (id: string, body: Body, aimed: boolean): Hold | null => {
  const { room, avatar, container } = makeRoom(body, 'third')
  room.setTool(id)
  for (let i = 0; i < 40; i++) room.update(1 / 60)
  // the right button on the room's surface brings the gun to the eye (the weapons area's accessory bench)
  if (aimed) container.appendChild(document.createElement('canvas')).dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  const bore = boreOf(room)
  if (!bore) return null
  avatar.root.updateMatrixWorld(true)
  const eye = avatar.eye!(new THREE.Vector3())
  const length = bore.rear.distanceTo(bore.muzzle)
  // the next room of the same test listens to the right button only once this one is gone
  room.dispose()
  rooms.splice(rooms.indexOf(room), 1)
  const shoulder = (avatar.rig.arms[1]!.g as unknown as THREE.Object3D).getWorldPosition(new THREE.Vector3())
  return { stockOverShoulder: bore.rear.y - shoulder.y, length, stockBelow: eye.y - bore.rear.y, muzzleBelow: eye.y - bore.muzzle.y, pitch: Math.asin((bore.muzzle.y - bore.rear.y) / Math.max(1e-6, length)) * (180 / Math.PI), sightTop: bore.sightTop }
}

/** How far the right hand is below the middle of the first-person view, and to its side, in degrees of the lens the gun is drawn with; and that lens's half angles. */
const handInView = (id: string, body: Body): { readonly down: number; readonly side: number; readonly halfV: number; readonly halfH: number } | null => {
  const { room } = makeRoom(body, 'first')
  room.setTool(id)
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  const target = room.handState().targets?.R
  if (!target) return null
  room.camera.updateMatrixWorld(true)
  const local = room.camera.worldToLocal(new THREE.Vector3(...target.position))
  const fov = VIEW_HOLD[viewKindOf(buildWeaponModelById(THREE, id)!.parts, false)].fov
  const aspect = (room.camera as THREE.PerspectiveCamera).aspect || 16 / 9
  const halfV = fov / 2
  const halfH = (Math.atan(Math.tan((halfV * Math.PI) / 180) * aspect) * 180) / Math.PI
  return { down: (Math.atan2(-local.y, -local.z) * 180) / Math.PI, side: (Math.atan2(local.x, -local.z) * 180) / Math.PI, halfV, halfH }
}

describe('the gun against the eye in third person, by its grip class', () => {
  for (const body of BODIES) {
    it.each(ids)(`${body.name}, %s: aimed, its sights on the eye's line (at the hip, it stays there); held ready, level and one move from the aim`, (id) => {
      const ready = measure(id, body, false)!
      const aimed = measure(id, body, true)!
      const grip = classOf(id, ready.length)
      const line = aimed.sightTop + 0.02
      if (process.env.GUN_HEIGHT_REPORT) console.log(`GUNH ${body.name} ${grip} ${id} ready ${(ready.stockBelow * 100).toFixed(1)}/${(ready.muzzleBelow * 100).toFixed(1)} ${ready.pitch.toFixed(1)}° aimed ${(aimed.stockBelow * 100).toFixed(1)}/${(aimed.muzzleBelow * 100).toFixed(1)} ${aimed.pitch.toFixed(1)}° line ${(line * 100).toFixed(1)} stock over the shoulder joint ${(ready.stockOverShoulder * 100).toFixed(1)} → ${(aimed.stockOverShoulder * 100).toFixed(1)}`)
      if (grip === 'hip') {
        expect(Math.abs(aimed.stockBelow - ready.stockBelow), `${id} at the hip rises to the eye`).toBeLessThan(0.01)
        return
      }
      expect(Math.abs(aimed.stockBelow - line), `${id} aimed: the bore ${(aimed.stockBelow * 100).toFixed(1)} cm under the eye, its sights' line ${(line * 100).toFixed(1)} cm`).toBeLessThan(0.012)
      expect(Math.abs(aimed.pitch), `${id} aimed points off the aim`).toBeLessThan(1)
      expect(Math.abs(ready.pitch), `${id} held ready points off the aim`).toBeLessThan(1)
      if (grip === 'shoulder') expect(ready.stockBelow, `${id} held ready: the bore ${(ready.stockBelow * 100).toFixed(1)} cm under the eye, more than a move under the aim`).toBeLessThan(line + 0.06 + 0.012)
    }, 120000)
    it.each(ids)(`${body.name}, %s: in first person the hand and the gun are in the lower half of the view`, (id) => {
      const view = handInView(id, body)
      expect(view).not.toBeNull()
      if (process.env.GUN_HEIGHT_REPORT) console.log(`GUNV ${body.name} ${id} down ${view!.down.toFixed(1)}° side ${view!.side.toFixed(1)}° of ${view!.halfV.toFixed(0)}/${view!.halfH.toFixed(0)}`)
      expect(view!.down).toBeGreaterThan(0)
      expect(view!.down).toBeLessThan(view!.halfV)
      expect(Math.abs(view!.side)).toBeLessThan(view!.halfH)
    }, 120000)
  }
})
