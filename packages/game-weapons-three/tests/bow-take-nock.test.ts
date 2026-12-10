import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'
import { HAND_FIST } from '@adatechnology/game-contracts'

import { createWeaponsTestModule, projectileModel, splitArrowModel } from '../src'
import { VIEWMODEL_NODE_NAME } from '../src/laser-raycast'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** How near the string the nock of the arrow the hand brings is when the hand lets go of it (metres). */
const NOCK_REACH = 0.01

/**
 * Where the shot is loosed from and at, and where the eye looks at the arrow from (above and behind its middle): `near`, a shot from the room's middle; `far`, the page's own path (the
 * player steps back 3 m and shoots at the floor 9 m ahead: the arrow lies farther and the take starts from farther, the prints' path, bugs-prints/flechas).
 */
const PATHS = {
  near: { from: [0, 1.5, 0], to: [0, 0, -6], eye: [0, 1.5, 1.2] },
  far: { from: [0, 1.5, 3], to: [0, 0, -9], eye: [0.1, 1.65, 1.1] },
} as const

/** The page's path (`examples/test-room`): a compound bow in the hands, a shot at the floor (the bow is empty after it: a bow is not reloaded on its own), the view on the arrow lying there. */
const emptyBowOverArrow = (dominantHand: 'R' | 'L', path: keyof typeof PATHS = 'near'): { room: TestRoom; arrow: THREE.Object3D } => {
  const way = PATHS[path]
  const container = document.createElement('div')
  document.body.appendChild(container)
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, dominantHand, firstPersonArms: createFirstPersonArms(THREE, {}), projectileModel: (quality) => projectileModel(THREE, quality), arrowPieces: (model, at, point) => splitArrowModel(THREE, model, at, point) })
  rooms.push(room)
  room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal }))
  room.setAvatar(toRoomAvatar(avatar))
  room.setTool('bow_compound')
  for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
  room.look([...way.from], [...way.to])
  room.use()
  for (let frame = 0; frame < 240; frame++) room.update(1 / 60)
  const arrow = room.scene.children.find((child) => /arrow/.test(child.name))
  if (!arrow) throw new Error('the arrow did not come to lie anywhere')
  const lying = new THREE.Box3().setFromObject(arrow).getCenter(new THREE.Vector3())
  // E aims from the eye: the view on the arrow is taken in the first person, the camera changed once the take began (as the wall test does)
  room.setCameraMode('first')
  room.look([lying.x + way.eye[0], way.eye[1], lying.z + way.eye[2]], lying.toArray())
  for (let frame = 0; frame < 30; frame++) room.update(1 / 60)
  return { room, arrow }
}

const pressE = (): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }))
}

/** The nock of a whole arrow as the bow looses it (`projectileModel`: its point at the model's origin, the arrow as drawn on the string inside, its own origin on the nock), world. */
const nockOf = (arrow: THREE.Object3D): THREE.Vector3 => {
  arrow.updateMatrixWorld(true)
  return arrow.children[0]!.getWorldPosition(new THREE.Vector3())
}

/** How far the shaft may pass from the middle of the closed fist (the hollow `HAND_FIST`: about the fist's own radius) and how near a finger lies on it to touch it (metres). */
const IN_FIST = 0.015
const ON_SHAFT = 0.004
/** The hand's pieces on the shaft for a closed fist: the palm and most of the bones of the fingers and the thumb (an open hand over it has the palm alone, or one finger). */
const CLOSED_ON = 6

/**
 * The hand closed on the shaft (owner, 2026-12-08, folha-pegar-first frame 6: "the hand looks open, the shaft runs past it"): how far the shaft's line passes from the hollow of the
 * fist, and how many of the hand's pieces (the palm, the bones of the fingers and the thumb) lie on the shaft round there.
 */
const fistOn = (hand: THREE.Object3D, arrow: THREE.Object3D): { off: number; touching: number } => {
  const hollow = hand.localToWorld(new THREE.Vector3(HAND_FIST.along, -HAND_FIST.depth, 0))
  const along = new THREE.Vector3(1, 0, 0).applyQuaternion(arrow.getWorldQuaternion(new THREE.Quaternion())).normalize()
  const origin = arrow.getWorldPosition(new THREE.Vector3())
  const middle = origin.clone().addScaledVector(along, hollow.clone().sub(origin).dot(along))
  const samples = Array.from({ length: 9 }, (_, i) => middle.clone().addScaledVector(along, (i - 4) * 0.01))
  let touching = 0
  const local = new THREE.Vector3()
  hand.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.geometry.computeBoundingBox()
    const box = mesh.geometry.boundingBox!
    const near = samples.some((at) => mesh.localToWorld(box.clampPoint(mesh.worldToLocal(local.copy(at)), new THREE.Vector3())).distanceTo(at) < ON_SHAFT + 0.004)
    if (near) touching++
  })
  return { off: middle.distanceTo(hollow), touching }
}

/**
 * E on an arrow while the bow of its calibre is empty (owner, 2026-12-08: "if the bow is empty, nock it instead"): the hand brings it to the string, not to the quiver, and lets go of it
 * with its nock on the string; the bow's own arrow is on the string from that frame on, with no frame between; the bow ends loaded with that arrow (one round) and the reserve as it
 * was (the arrow did not go into the quiver to come out again). In both views, for a right- and a left-handed archer. From the moment it leaves where it lay until it is on the
 * string, it is in the closed fist (first person): its shaft within `IN_FIST` of the fist's hollow and the fingers on it.
 */
describe('an arrow taken while the bow is empty', () => {
  for (const [camera, path] of [['first', 'near'], ['third', 'near'], ['first', 'far'], ['third', 'far']] as const) {
    for (const hand of ['R', 'L'] as const) {
      it(`is nocked on the string (${camera} person, ${hand === 'R' ? 'right' : 'left'}-handed, ${path})`, () => {
        const { room, arrow } = emptyBowOverArrow(hand, path)
        const lying = arrow.position.clone()
        expect(arrow.name, 'a whole arrow lies there').toMatch(/^arrow:/)
        const reserve = room.tool.reserve
        expect(room.tool.ammo, 'the bow is empty').toBe(0)
        const gun = room.scene.getObjectByName(VIEWMODEL_NODE_NAME)!
        const string = gun.getObjectByName('muzzle')!.parent!
        const onString = string.children.find((child) => child.children.length > 0 && child.type === 'Group')!
        pressE()
        room.setCameraMode(camera)
        let carried = false
        let lastNock = Infinity
        const gaps: number[] = []
        const open: string[] = []
        let frame = 0
        for (; frame < 400; frame++) {
          room.update(1 / 60)
          room.scene.updateMatrixWorld(true)
          if (arrow.parent === room.scene) {
            // carried: the shaft through the fist and the fingers closed on it (the first-person hand, whose frame is the hand's pose)
            if (camera === 'first' && arrow.position.distanceTo(lying) > 1e-3) {
              const fist = fistOn(room.scene.getObjectByName(`first-person-hand-${hand}`)!, arrow)
              if (fist.off >= IN_FIST || fist.touching < CLOSED_ON) open.push(`frame ${frame}: shaft ${fist.off.toFixed(3)} m off the fist, ${fist.touching} pieces of the hand on it`)
            }
            carried = carried || arrow.position.distanceTo(lying) > 0.3
            lastNock = nockOf(arrow).distanceTo(string.getWorldPosition(new THREE.Vector3()))
            continue
          }
          let shown = true
          for (let up: THREE.Object3D | null = onString; up; up = up.parent) shown = shown && up.visible
          if (!shown) gaps.push(frame)
          if (room.tool.ammo === 1 && !room.tool.reloading) break
        }
        expect(carried, 'the hand carried it').toBe(true)
        expect(open, 'in the closed fist on every frame it is carried').toEqual([])
        expect(lastNock, 'its nock on the string as the hand lets go').toBeLessThan(NOCK_REACH)
        expect(gaps, 'the bow\'s arrow on the string on every frame after').toEqual([])
        expect(room.tool.ammo, 'loaded with it').toBe(1)
        expect(room.tool.reserve, 'the reserve as it was').toBe(reserve)
      })
    }
  }
})
