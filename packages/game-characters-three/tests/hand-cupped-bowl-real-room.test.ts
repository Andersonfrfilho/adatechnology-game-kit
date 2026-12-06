/**
 * Water drunk from the hands (checklist §7.8, owner's review of 2026-12-06): the palms stood apart, side by side and flat, a hand's breadth of air between them, and
 * held no water. Cupped hands close into one bowl: the edges of the little fingers meet and each palm leans in toward the other, the thumbs high at the sides. Measured
 * on the hands as drawn, in the real room with the real body and the first-person arms, both views, while the hands hold water.
 */
import { defaultCharacterClips } from '@adatechnology/game-kit-defaults'
import type { ItemControls } from '@adatechnology/game-contracts'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { CameraMode, TestRoomItem } from '@adatechnology/game-test-room'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '../src'
import { firstPersonHandOf, handGroupOf } from './support/hand-measure'
import { roomPhysics } from './support/room-physics'

/** The bowl: the hands drawn at most this far apart (m), each palm's normal leaning at least this much toward the other hand (of its length), and still facing up; measured with both hands at most `belowMouth` under the mouth (m). */
const BOWL = { gap: 0.006, lean: 0.25, up: 0.5, belowMouth: 0.15 } as const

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

/** The skin drawn under a hand (the water pool it carries left out), world space. */
const skinOf = (hand: THREE.Object3D): THREE.Vector3[] => {
  hand.updateWorldMatrix(true, true)
  const points: THREE.Vector3[] = []
  hand.traverse((node) => {
    const mesh = node as THREE.Mesh
    for (let at: THREE.Object3D | null = node; at && at !== hand.parent; at = at.parent) if (at.name.startsWith('hand_water_')) return
    const position = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    for (let i = 0; i < position.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld))
  })
  return points
}

const nearest = (a: THREE.Vector3[], b: THREE.Vector3[]): number => {
  let best = Infinity
  for (const p of a) for (const q of b) best = Math.min(best, p.distanceToSquared(q))
  return Math.sqrt(best)
}

type Bowl = { gap: number; lean: number; up: number }

const cupped = (mode: CameraMode): Bowl[] => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, hideWhenIdle: true, clips: defaultCharacterClips().firstPersonClips })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [basin], renderer: stubRenderer(), ui: false, scenery: { table: null, shelf: null }, firstPersonArms: arms })
  const avatar = createPlayerAvatar(THREE)
  room.setAvatar(toRoomAvatar(avatar, defaultCharacterClips()))
  room.spawn('test_basin', [0, 0, -0.9], 0)
  room.look([0, 1.7, -0.3], [0, 0.85, -0.9])
  for (let i = 0; i < 30; i++) room.update(1 / 60)
  press('KeyU')
  press('Digit1')
  room.setCameraMode(mode)
  const bowls: Bowl[] = []
  for (let i = 0; i < 60 * 6; i++) {
    room.update(1 / 60)
    if (room.avatarState().itemUse?.id !== 'drink_cupped_hands') continue
    if ((mode === 'first' ? arms.water() : avatar.handWater()) < 0.95) continue
    // the handful carried up to the mouth: under the tap the use reaches farther than a standing body's arms (the body does not bend over the basin), and the hands stop short
    if (Math.min(...(['R', 'L'] as const).map((side) => avatar.reached(side)?.position[1] ?? -Infinity)) < avatar.mouth().y - BOWL.belowMouth) continue
    const hands = (['R', 'L'] as const).map((side) => (mode === 'first' ? firstPersonHandOf(arms, side) : handGroupOf(avatar, side)))
    const palms = (['R', 'L'] as const).map((side) => {
      const drawn = mode === 'first' ? arms.root.getObjectByName(`first-person-hand-${side}`)! : null
      const reached = avatar.reached(side)
      return drawn
        ? { position: drawn.getWorldPosition(new THREE.Vector3()), quaternion: drawn.getWorldQuaternion(new THREE.Quaternion()) }
        : { position: new THREE.Vector3(...reached!.position), quaternion: new THREE.Quaternion(...reached!.quaternion) }
    })
    const toward = (from: number, to: number): number => {
      const normal = new THREE.Vector3(0, -1, 0).applyQuaternion(palms[from]!.quaternion)
      const across = palms[to]!.position.clone().sub(palms[from]!.position).setY(0).normalize()
      return normal.dot(across)
    }
    const up = Math.min(...palms.map((palm) => new THREE.Vector3(0, -1, 0).applyQuaternion(palm.quaternion).y))
    bowls.push({ gap: nearest(skinOf(hands[0]!), skinOf(hands[1]!)), lean: Math.min(toward(0, 1), toward(1, 0)), up })
  }
  room.dispose?.()
  return bowls
}

describe('as mãos em concha fecham uma tigela só: as bordas dos mindinhos juntas, cada palma inclinada para a outra', () => {
  it.each(['first', 'third'] as const)('em %s pessoa', (mode) => {
    const bowls = cupped(mode)
    const worst = bowls.reduce((a, b) => ({ gap: Math.max(a.gap, b.gap), lean: Math.min(a.lean, b.lean), up: Math.min(a.up, b.up) }), { gap: 0, lean: Infinity, up: Infinity })
    console.log(`CONCHA ${mode}: ${bowls.length} quadros cheios, maior vão ${(worst.gap * 1000).toFixed(1)} mm, menor inclinação ${worst.lean.toFixed(2)}, menor subida ${worst.up.toFixed(2)}`)
    expect(bowls.length).toBeGreaterThan(10)
    expect(worst.gap).toBeLessThan(BOWL.gap)
    expect(worst.lean).toBeGreaterThan(BOWL.lean)
    expect(worst.up).toBeGreaterThan(BOWL.up)
  })
})
