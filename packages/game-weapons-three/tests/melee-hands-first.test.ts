import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'

import { createWeaponsTestModule } from '../src'
import { fistOffHaft } from './support/haft'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// Every blade, club and tool in first person, for a right- and a left-handed player, held and through a blow: a hand the tool asks for is closed on its haft (owner, 2026-12-08: a
// left-handed katana showed one fist in the air), and a hand it does not ask for is open or out of the view, never a closed fist hanging in front of the eye (a left-handed hatchet).

const BARE = new Set(['hand', 'kick', 'shove', 'fists'])
/** Worn through their rings, not closed round a haft: the brass knuckles. */
const NO_HAFT = new Set(['brass_knuckles'])
const ids = [...arsenal.weapons.values()].filter((def) => (def.action.kind === 'melee' || def.action.kind === 'tool') && !BARE.has(def.id)).map((def) => def.id)
/** How far (m) the hollow of a drawn fist may be off the haft's axis. */
const PALM_ON_HAFT = 0.02
/** The most a hand that holds nothing may be closed (0 open, 1 a full grip): relaxed fingers curl a little. */
const FREE_HAND_GRIP = 0.5

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** Whether the view draws a side's hand: it and every part it hangs from are visible (the arms are made right then left). */
const handShown = (root: THREE.Object3D, side: 'R' | 'L'): boolean => {
  const found: THREE.Object3D[] = []
  root.traverse((node) => void (node.name === 'first-person-hand' && found.push(node)))
  let node: THREE.Object3D | null = found[side === 'R' ? 0 : 1] ?? null
  if (!node) return false
  for (; node; node = node.parent) if (!node.visible) return false
  return true
}

type Worst = { palm: number; free: number; frame: Record<string, string> }

const measure = (id: string, dominantHand: 'R' | 'L'): Worst => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar))
  room.setCameraMode('first')
  room.look([0, 1.7, 5], [0, 1.6, -11])
  const worst: Worst = { palm: 0, free: 0, frame: {} }
  const keep = (key: 'palm' | 'free', value: number, frame: string): void => {
    if (value <= worst[key]) return
    worst[key] = value
    worst.frame[key] = frame
  }
  const track = (frame: string): void => {
    const targets = room.handState().targets
    const tool = room.scene.getObjectByName('weapon-in-hand')?.getObjectByName(id)
    arms.root.updateMatrixWorld(true)
    for (const side of ['R', 'L'] as const) {
      const pose = arms.handPose(side)
      const shown = handShown(arms.root, side)
      if (targets?.[side]) {
        if (!tool || NO_HAFT.has(id)) continue
        const palm = pose.position.clone().applyMatrix4(arms.root.matrixWorld)
        const turn = arms.root.getWorldQuaternion(new THREE.Quaternion()).multiply(pose.quaternion)
        keep('palm', fistOffHaft(tool, palm, turn), `${side} ${frame}`)
      } else if (shown) keep('free', pose.grip, `${side} ${frame}`)
    }
  }
  room.setTool(id)
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  track('held')
  room.use()
  for (let i = 0; i < 50; i++) {
    room.update(1 / 60)
    track(`blow 1, frame ${i}`)
  }
  return worst
}

for (const dominantHand of ['R', 'L'] as const) {
  const handed = dominantHand === 'R' ? 'right-handed' : 'left-handed'
  describe(`first person, ${handed}: the hands a tool asks for close on its haft, the other is open`, () => {
    it('the catalogue has them', () => expect(ids.length).toBeGreaterThan(25))
    it.each(ids)(`first person, ${handed}, %s`, (id) => {
      const w = measure(id, dominantHand)
      expect(w.palm, `a fist off the haft (${w.frame.palm})`).toBeLessThanOrEqual(PALM_ON_HAFT)
      expect(w.free, `the free hand closed (${w.frame.free})`).toBeLessThanOrEqual(FREE_HAND_GRIP)
    }, 120000)
  })
}
