// Water drunk from the cupped hands at a basin, in the real room with the real body and the first-person arms: the hands are seen holding water once they caught it
// under the tap, carry it up to the mouth and are empty after each sip, in both views; the water lies on the palms' side of the hands that hold it.
import { defaultCharacterClips } from '@adatechnology/game-kit-defaults'
import type { ItemControls } from '@adatechnology/game-contracts'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { CameraMode, TestRoomItem } from '@adatechnology/game-test-room'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '../src'
import { roomPhysics } from './support/room-physics'

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

const press = (code: string): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code }))
}

/** A basin whose one control plays the drink from the cupped hands, as a sink's controls do. */
const basin: TestRoomItem = {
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
}

/** The water seen, frame after frame: how full, and how far each pool drawn lies on the palm's side of its hand (metres along the palm's normal). */
type Sample = { full: number; onPalm: number[] }

const visibleUnder = (object: THREE.Object3D): boolean => {
  for (let at: THREE.Object3D | null = object; at; at = at.parent) if (!at.visible) return false
  return true
}

/** The palm of a hand as drawn (world, `HandPose`: the back of the hand is +y). */
type Palm = { readonly position: THREE.Vector3; readonly quaternion: THREE.Quaternion }

/** The pools drawn under `root` and how far each is on the palm's side of the palm it rides (`palmOf`), along that palm's normal. */
const poolsOn = (root: THREE.Object3D, palmOf: (side: 'R' | 'L') => Palm | null): number[] => {
  const out: number[] = []
  root.traverse((node) => {
    if (!node.name.startsWith('hand_water_') || !visibleUnder(node)) return
    const palm = palmOf(node.name.endsWith('R') ? 'R' : 'L')
    if (!palm) return
    const normal = new THREE.Vector3(0, -1, 0).applyQuaternion(palm.quaternion)
    out.push(node.getWorldPosition(new THREE.Vector3()).sub(palm.position).dot(normal))
  })
  return out
}

const drink = (mode: CameraMode): Sample[] => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, hideWhenIdle: true, clips: defaultCharacterClips().firstPersonClips })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [basin], renderer: stubRenderer(), ui: false, scenery: { table: null, shelf: null }, firstPersonArms: arms })
  const avatar = createPlayerAvatar(THREE)
  room.setAvatar(toRoomAvatar(avatar, defaultCharacterClips()))
  room.spawn('test_basin', [0, 0, -0.9], 0)
  room.look([0, 1.7, -0.3], [0, 0.85, -0.9])
  for (let i = 0; i < 30; i++) room.update(1 / 60)
  // the menu offers what the eye aims at; the use then plays in the view asked
  press('KeyU')
  press('Digit1')
  room.setCameraMode(mode)
  const samples: Sample[] = []
  for (let i = 0; i < 60 * 6; i++) {
    room.update(1 / 60)
    if (room.avatarState().itemUse?.id !== 'drink_cupped_hands') continue
    const seen = mode === 'first' ? arms.root : (avatar.root as unknown as THREE.Object3D)
    seen.updateMatrixWorld(true)
    const palmOf = (side: 'R' | 'L'): Palm | null => {
      const drawn = mode === 'first' ? arms.root.getObjectByName(`first-person-hand-${side}`) : null
      if (drawn) return { position: drawn.getWorldPosition(new THREE.Vector3()), quaternion: drawn.getWorldQuaternion(new THREE.Quaternion()) }
      const reached = mode === 'third' ? avatar.reached(side) : null
      return reached ? { position: new THREE.Vector3(...reached.position), quaternion: new THREE.Quaternion(...reached.quaternion) } : null
    }
    samples.push({ full: mode === 'first' ? arms.water() : avatar.handWater(), onPalm: poolsOn(seen, palmOf) })
  }
  room.dispose?.()
  return samples
}

describe('water caught in the cupped hands is drawn on the palms, in both views', () => {
  it.each(['first', 'third'] as const)('in %s person', (mode) => {
    const samples = drink(mode)
    expect(samples.length).toBeGreaterThan(200)
    const full = samples.filter((sample) => sample.full > 0.95)
    // a full handful, three times, on both palms, in the hollow on the palm's side
    expect(full.length).toBeGreaterThan(30)
    for (const sample of full) {
      expect(sample.onPalm.length).toBe(2)
      for (const depth of sample.onPalm) expect(depth).toBeGreaterThan(0.005)
    }
    // empty again after each sip: three times the hands go from full to none
    let emptied = 0
    for (let i = 1; i < samples.length; i++) if (samples[i - 1]!.full > 0 && samples[i]!.full === 0) emptied++
    expect(emptied).toBe(3)
    for (const sample of samples.filter((s) => s.full === 0)) expect(sample.onPalm).toEqual([])
  })
})
