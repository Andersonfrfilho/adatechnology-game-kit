/**
 * A tool held by its handle and left at rest in third person stays where it rests, from the first frame it is drawn in the hands: the rest is a function of the grip and the body. When
 * each frame asked the hand for where it had landed the frame before, the landings fed the asks and the rest crept, over a second or two, to whichever of several balances the path led
 * to: a sledgehammer tipped 14 degrees in six seconds, a crowbar in the left hand ended 25 degrees off the mirror of the right-handed one (2026-12-07).
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { weaponHandsOf } from '@adatechnology/game-weapons'
import { createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'

import { createWeaponsTestModule } from '../src'
import { IN_HAND_NODE_NAME } from '../src/laser-raycast'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

/** Held by a handle: the tools and the melee weapons held in the hands. */
const tools = [...arsenal.weapons.values()]
  .filter((def) => weaponHandsOf(arsenal, def.id).hands > 0 && (def.action.kind === 'tool' || def.action.kind === 'melee'))
  .map((def) => def.id)
  .filter((id) => !process.env.REST_IDS || process.env.REST_IDS.split(',').includes(id))

/** Frames at rest, counted from the first one the tool is drawn in the hands (six seconds). */
const REST = 360
/** How far (radians) the tool's long axis may turn while it rests. */
const STILL = (2 * Math.PI) / 180

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const axisOf = (room: TestRoom): THREE.Vector3 | null => {
  const node = room.scene.getObjectByName(IN_HAND_NODE_NAME)
  const model = node?.children.find((child) => child.children.length > 0 || (child as THREE.Mesh).isMesh)
  if (!model) return null
  model.updateWorldMatrix(true, false)
  return new THREE.Vector3().setFromMatrixColumn(model.matrixWorld, 0).normalize()
}

describe('third person: a tool at rest in the hands stays where it rests', () => {
  it('the arsenal has them', () => expect(tools).toEqual(expect.arrayContaining(['axe', 'katana', 'pickaxe'])))
  for (const side of ['R', 'L'] as const) {
    it(`hand ${side}: each tool's long axis keeps the turn of its first frame in the hands for six seconds at rest`, () => {
      const wrong: string[] = []
      for (const id of tools) {
        const container = document.createElement('div')
        document.body.appendChild(container)
        const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, dominantHand: side })
        rooms.push(room)
        room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal }))
        room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { cascade: false })))
        room.setCameraMode('third')
        room.look([0, 1.7, 5], [0, 1.7, -11])
        room.setTool(id)
        room.update(1 / 60)
        const first = axisOf(room)
        let worst = 0
        let worstAt = 0
        for (let i = 1; i <= REST && first; i++) {
          room.update(1 / 60)
          const now = axisOf(room)
          const turned = now ? first.angleTo(now) : Math.PI
          if (turned > worst) [worst, worstAt] = [turned, i]
        }
        for (const done of rooms.splice(0)) done.dispose()
        if (!first) {
          wrong.push(`${id}: nothing drawn`)
          continue
        }
        if (process.env.REST_REPORT) console.log(`REST ${side} ${id} ${((worst * 180) / Math.PI).toFixed(2)} at frame ${worstAt}`)
        if (worst > STILL) wrong.push(`${id}: turned ${((worst * 180) / Math.PI).toFixed(1)}° from its first frame in the hands, most at frame ${worstAt}`)
      }
      expect(wrong, wrong.join('\n')).toEqual([])
    }, 1_800_000)
  }
})
