// Soaping the body in the shower (game-items `lather_body`), in the real room with the real body, in both views: at every key the palm that holds the soap faces what it
// rubs (the other palm, the other forearm, the chest, the belly), never the air with the back of the hand to the body, and the soap is between that palm and the surface.
// A dressing wound round the other forearm (`apply_dressing`, checklist §10.4 family: before, a two-hand use with nothing between the palms sent the other hand 9 cm beside the
// holding one, turned the same way) is the same use against the body: the other forearm held out under it, the palm and the dressing on it.
import { defaultCharacterClips } from '@adatechnology/game-kit-defaults'
import { HAND_USES } from '@adatechnology/game-items'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { CameraMode, TestRoom, TestRoomItem } from '@adatechnology/game-test-room'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '../src'
import { roomPhysics } from './support/room-physics'

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

/** A bar of soap as the catalogue's (metres), soaping the body. */
const SOAP_SIZE = [0.09, 0.03, 0.05] as const
const soap: TestRoomItem = {
  id: 'test_soap',
  name: 'Soap',
  group: 'Test',
  build: (T) => new T.Mesh(new T.BoxGeometry(...SOAP_SIZE), new T.MeshStandardMaterial()),
  spec: { name: 'soap', parts: [{ id: 'bar', material: 'plastic', mass: 0.1, shape: { kind: 'box', size: [...SOAP_SIZE] }, position: [0, 0, 0] }], joints: [] },
  movable: true,
  use: { clip: 'lather_body', consumes: false },
}
/** A roll of bandage (metres), wound round the other forearm. */
const BANDAGE_SIZE = [0.05, 0.05, 0.05] as const
const bandage: TestRoomItem = {
  ...soap,
  id: 'test_bandage',
  name: 'Bandage',
  build: (T) => new T.Mesh(new T.BoxGeometry(...BANDAGE_SIZE), new T.MeshStandardMaterial()),
  spec: { name: 'bandage', parts: [{ id: 'roll', material: 'fabric', mass: 0.05, shape: { kind: 'box', size: [...BANDAGE_SIZE] }, position: [0, 0, 0] }], joints: [] },
  use: { clip: 'apply_dressing', consumes: false },
}
type Worked = { readonly clip: string; readonly item: TestRoomItem }
const USES: readonly Worked[] = [{ clip: 'lather_body', item: soap }, { clip: 'apply_dressing', item: bandage }]

/** The farthest the surface the palm faces may be from the palm: the bar's thickness and the hand's own, with room for the hand that cannot press all the way. */
const PALM_TO_SURFACE = 0.12

type Measure = { key: number; surface: string; hit: number | null; soapAhead: number; soapBefore: number }

const meshesUnder = (roots: readonly THREE.Object3D[]): THREE.Object3D[] => {
  const out: THREE.Object3D[] = []
  for (const root of roots) root.traverse((node) => (node as THREE.Mesh).isMesh && node.visible && out.push(node))
  return out
}

/** Plays the use in `mode` and, at each key with a surface, measures along the palm's normal from the drawn right hand: how far the surface it faces is, and where the soap is on that line. */
const measure = (mode: CameraMode, fem: boolean, worked: Worked): Measure[] => {
  const def = HAND_USES.find((use) => use.id === worked.clip)!
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, hideWhenIdle: true, clips: defaultCharacterClips().firstPersonClips })
  const room: TestRoom = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [worked.item], renderer: stubRenderer(), ui: false, scenery: { table: null, shelf: null }, firstPersonArms: arms })
  // the page's bodies: the default one and `?body=female`
  const avatar = createPlayerAvatar(THREE, fem ? { spec: { fem: true, hs: 'long' } } : {})
  room.setAvatar(toRoomAvatar(avatar, defaultCharacterClips()))
  room.spawn(worked.item.id, [0, 0, -1.2], 0)
  for (let i = 0; i < 30; i++) room.update(1 / 60)
  room.look([0, 1.7, 0], [0, 0.015, -1.2])
  expect(room.grab()).toBe(true)
  // a step lets the scripted view go: the eye is the body's own, as when playing
  room.walk([0, 0, 0.05], 0.2)
  room.setCameraMode(mode)
  // the body steps up and squats for the bar on the floor (owner, 2026-12-08): it is used once the hand holds it and the body stands again
  for (let i = 0; i < 48 || (i < 300 && (!room.avatarState().holding || (room.avatarState().squat ?? 0) > 0)); i++) room.update(1 / 60)
  expect(room.useItem(worked.clip)).toBe(true)
  const root = avatar.root as unknown as THREE.Object3D
  const otherArm = avatar.rig.arms[0]!.g as unknown as THREE.Object3D
  const bodyArms = avatar.rig.arms.map((arm) => arm.g as unknown as THREE.Object3D)
  const out: Measure[] = []
  const raycaster = new THREE.Raycaster()
  for (const [index, key] of def.keys.entries()) {
    if (!key.surface) continue
    // to the key: the pose passes over it in order
    for (let i = 0; i < 600; i++) {
      room.update(1 / 60)
      const at = room.avatarState().itemUse?.position
      if (at && Math.hypot(at[0] - key.position[0], at[1] - key.position[1], at[2] - key.position[2]) < 0.006) break
    }
    root.updateMatrixWorld(true)
    arms.root.updateMatrixWorld(true)
    const drawn = mode === 'first' ? (arms.root.getObjectByName('first-person-hand-R') as THREE.Object3D) : null
    const palm = drawn ? drawn.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(...avatar.reached('R')!.position)
    const turn = drawn ? drawn.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion(...avatar.reached('R')!.quaternion)
    const normal = new THREE.Vector3(0, -1, 0).applyQuaternion(turn)
    // what the palm works: the other hand and forearm as drawn in this view, or the trunk
    const otherDrawn = mode === 'first' ? [arms.root.getObjectByName('first-person-hand-L') as THREE.Object3D, ...arms.root.children.filter((child) => child.name !== 'first-person-hand-R' && child.name !== 'first-person-leg')] : [otherArm]
    const targets = key.surface === 'torso' ? meshesUnder([root]).filter((mesh) => !bodyArms.some((arm) => arm === mesh || isUnder(mesh, arm))) : meshesUnder(otherDrawn).filter((mesh) => !isUnder(mesh, arms.root.getObjectByName('first-person-hand-R')))
    raycaster.set(palm, normal)
    raycaster.layers.enableAll()
    raycaster.far = PALM_TO_SURFACE
    const hit = raycaster.intersectObjects(targets, false)[0]
    const middle = new THREE.Box3().setFromObject(room.spawned().find((s) => s.itemId === worked.item.id)!.root).getCenter(new THREE.Vector3())
    const along = middle.clone().sub(palm).dot(normal)
    out.push({ key: index, surface: key.surface, hit: hit?.distance ?? null, soapAhead: along, soapBefore: hit ? hit.distance - along : -1 })
  }
  room.dispose?.()
  return out
}

function isUnder(node: THREE.Object3D, ancestor: THREE.Object3D | undefined | null): boolean {
  for (let at: THREE.Object3D | null = node; at; at = at.parent) if (at === ancestor) return true
  return false
}

for (const worked of USES) {
  const def = HAND_USES.find((use) => use.id === worked.clip)!
  describe(`${worked.clip}: the palm faces what it rubs, the thing between them`, () => {
    it('the use is worked against the body, every key between the rests naming its surface', () => {
      expect(def.between).toBe('body')
      expect(def.keys.slice(1, -1).every((key) => key.surface !== undefined)).toBe(true)
    })

    for (const [mode, fem] of [['first', false], ['third', false], ['first', true], ['third', true]] as const) {
      it(`in ${mode} person, ${fem ? 'female' : 'male'} body`, () => {
        const measured = measure(mode, fem, worked)
        expect(measured.length).toBeGreaterThan(worked.clip === 'lather_body' ? 10 : 3)
        for (const m of measured) {
          const label = `${mode} key ${m.key} (${m.surface}): ${JSON.stringify(m)}`
          expect(m.hit, `${label}: the palm faces the surface`).not.toBeNull()
          expect(m.soapAhead, `${label}: the thing on the palm's side`).toBeGreaterThan(0)
          expect(m.soapBefore, `${label}: the thing before the surface`).toBeGreaterThan(0)
        }
      })
    }
  })
}
