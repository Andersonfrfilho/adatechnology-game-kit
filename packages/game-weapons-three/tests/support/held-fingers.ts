import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'

import { createWeaponsTestModule } from '../../src'
import { VIEWMODEL_NODE_NAME } from '../../src/laser-raycast'
import { ids } from './arm-joints'
import type { Camera } from './arm-joints'
import { roomPhysics } from './room-physics'
import { arsenal, stubRenderer } from './reload-room'

// The hand that holds a gun closes on its surface (`createFingerWrap`, as on an item): no finger tip (the thumb's above all) ends inside the gun, at the hip or aimed, in either camera.
// The thumb closed by a fixed angle and went into the frame of the glock and the python (owner, 2026-12-03: "o polegar some ao mirar").

/** The tip balls of the body's hand (`buildHand`): the thumb's and the four fingers'. */
const THUMB_TIP = 0.01
const FINGER_TIP = 0.0095

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

type Tip = { readonly hand: 'R' | 'L'; readonly thumb: boolean; readonly mesh: THREE.Mesh }

/** The tips of a hand as drawn: the balls at the end of the thumb and the fingers, told apart by their size. */
const tipsOf = (hand: THREE.Object3D, side: 'R' | 'L'): Tip[] => {
  const tips: Tip[] = []
  hand.traverse((node) => {
    const mesh = node as THREE.Mesh
    const radius = (mesh.geometry as THREE.SphereGeometry | undefined)?.parameters?.radius
    if (!mesh.isMesh || mesh.geometry.type !== 'SphereGeometry') return
    if (radius === THUMB_TIP || radius === FINGER_TIP) tips.push({ hand: side, thumb: radius === THUMB_TIP, mesh })
  })
  return tips
}

const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]
const a = new THREE.Vector3()
const b = new THREE.Vector3()
const c = new THREE.Vector3()
const hit = new THREE.Vector3()

/** Whether `point` (world) is inside the closed surface of `mesh`: an odd count of crossings along most of the three axes (an open tube is crossed twice across and never along). */
const insideMesh = (mesh: THREE.Mesh, point: THREE.Vector3): boolean => {
  const geometry = mesh.geometry
  geometry.computeBoundingBox()
  const local = mesh.worldToLocal(point.clone())
  if (!geometry.boundingBox!.containsPoint(local)) return false
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const count = index ? index.count : position.count
  let odd = 0
  for (const axis of AXES) {
    const ray = new THREE.Ray(local, axis)
    let crossings = 0
    for (let i = 0; i + 2 < count; i += 3) {
      a.fromBufferAttribute(position, index ? index.getX(i) : i)
      b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1)
      c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2)
      if (ray.intersectTriangle(a, b, c, false, hit)) crossings++
    }
    if (crossings % 2 === 1) odd++
  }
  return odd >= 2
}

export type TipReport = { readonly label: string; readonly inside: boolean; readonly part: string }

/** The first-person arms and the body that holds `id`, in `camera`. */
const holdIn = (camera: Camera, id: string, dominantHand: 'R' | 'L' = 'R'): { room: TestRoom; canvas: HTMLElement; hands: () => Array<{ side: 'R' | 'L'; group: THREE.Object3D }>; eye: () => THREE.Camera } => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, {})
  const avatar = createPlayerAvatar(THREE, { cascade: false })
  const renderer = stubRenderer()
  container.appendChild(renderer.domElement)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer, ui: false, arsenal, firstPersonArms: arms, dominantHand })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar))
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], [0, 1.6, -11])
  room.setTool(id)
  const hands = (): Array<{ side: 'R' | 'L'; group: THREE.Object3D }> => {
    if (camera === 'first') {
      const found: THREE.Object3D[] = []
      arms.root.traverse((node) => void (node.name === 'first-person-hand' && found.push(node)))
      // the arms are made right then left (`createFirstPersonArms`)
      return found.map((group, index) => ({ side: index === 0 ? 'R' : 'L', group }))
    }
    return (['R', 'L'] as const).flatMap((side) => {
      const group = avatar.root.getObjectByName(`hand_group_${side}`)
      return group ? [{ side, group }] : []
    })
  }
  const eye = (): THREE.Camera => {
    const restore = room.applyCamera()
    const view = room.camera.clone()
    restore()
    view.updateMatrixWorld(true)
    return view
  }
  return { room, canvas: renderer.domElement, hands, eye }
}

/** The tips of both hands inside the gun in `camera`, at the hip and aimed. */
export const tipsInsideGun = (camera: Camera, id: string, dominantHand: 'R' | 'L' = 'R'): TipReport[] => {
  const { room, canvas, hands } = holdIn(camera, id, dominantHand)
  const reports: TipReport[] = []
  const measure = (pose: string): void => {
    room.scene.updateMatrixWorld(true)
    const gun: THREE.Mesh[] = []
    room.scene.getObjectByName(VIEWMODEL_NODE_NAME)?.traverseVisible((node) => void ((node as THREE.Mesh).isMesh && gun.push(node as THREE.Mesh)))
    const targets = room.handState().targets
    for (const { side, group } of hands()) {
      // a hand not on the gun (a pistol held in one hand: the other hangs at rest) holds nothing
      if (!targets?.[side]) continue
      for (const tip of tipsOf(group, side)) {
        const at = tip.mesh.getWorldPosition(new THREE.Vector3())
        const into = gun.find((mesh) => insideMesh(mesh, at))
        reports.push({ label: `${pose} ${side} ${tip.thumb ? 'thumb' : 'finger'}`, inside: into !== undefined, part: into ? (into.name || into.parent?.name || 'gun') : '' })
      }
    }
  }
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  measure('hip')
  canvas.dispatchEvent(new MouseEvent('mousedown', { button: 2, cancelable: true, bubbles: true }))
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  measure('aimed')
  return reports
}

/** The tips still inside a gun, by `camera dominantHand gun`: the belt of the MG42 against the fingers of a left-handed player's left hand aimed in first person (checklist 10.19). Only shrinks. */
const OPEN_CASES: Readonly<Record<string, number>> = { 'first L mg42': 2 }

/** The test of one camera and one dominant hand: a file for each of the four, so CI deals them to shards. */
export function describeTipsOutsideGun(camera: Camera, dominantHand: 'R' | 'L'): void {
  const handed = dominantHand === 'R' ? 'right-handed' : 'left-handed'
  describe(`the hands close on the gun's surface, every gun, ${camera} person, ${handed}: no thumb or finger tip inside it, at the hip or aimed`, () => {
    it('the catalogue has them', () => expect(ids.length).toBeGreaterThan(120))
    it.each(ids)(`${camera} person, ${handed}, %s`, (id) => {
      const inside = tipsInsideGun(camera, id, dominantHand).filter((tip) => tip.inside)
      // a case left open counts exactly: it may not grow, and when it shrinks the entry goes
      expect(inside.map((tip) => `${tip.label} in ${tip.part}`)).toHaveLength(OPEN_CASES[`${camera} ${dominantHand} ${id}`] ?? 0)
      if (!(`${camera} ${dominantHand} ${id}` in OPEN_CASES)) expect(inside).toEqual([])
    }, 120000)
  })
}

/** The thumb of the hand on the grip, aimed in first person, as the eye sees it: inside the view, and no face of the gun between the eye and its tip. */
export const thumbSeenAimed = (id: string): { readonly inView: boolean; readonly hiddenBy: string } => {
  const { room, canvas, hands, eye } = holdIn('first', id)
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  canvas.dispatchEvent(new MouseEvent('mousedown', { button: 2, cancelable: true, bubbles: true }))
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  room.scene.updateMatrixWorld(true)
  const view = eye()
  const right = hands().find((hand) => hand.side === 'R')
  const thumb = right ? tipsOf(right.group, 'R').find((tip) => tip.thumb) : undefined
  if (!thumb) return { inView: false, hiddenBy: 'no thumb' }
  const at = thumb.mesh.getWorldPosition(new THREE.Vector3())
  const seen = at.clone().project(view)
  const inView = Math.abs(seen.x) <= 1 && Math.abs(seen.y) <= 1 && seen.z < 1
  const gun: THREE.Object3D[] = []
  room.scene.getObjectByName(VIEWMODEL_NODE_NAME)?.traverseVisible((node) => void ((node as THREE.Mesh).isMesh && gun.push(node)))
  const from = view.getWorldPosition(new THREE.Vector3())
  const toward = at.clone().sub(from)
  const ray = new THREE.Raycaster(from, toward.clone().normalize(), 0, toward.length() - THUMB_TIP)
  const blocking = ray.intersectObjects(gun, false)[0]
  return { inView, hiddenBy: blocking ? (blocking.object.name || blocking.object.parent?.name || 'gun') : '' }
}
