import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it, vi } from 'vitest'

import { openLyingBench } from './helpers/ground-legs-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/** How near the chest of the body the player is put, metres: its own legs are among the body's there. */
const AMONG = 0.3
/** How far a foot may be from the pose's own, metres: the idle breathes. */
const AT_REST = 0.02

it('a kick thrown after a punch, without walking off: from then on the legs no longer keep out of who was punched', async () => {
  const { play, room, frames, avatar, settle, node } = await openLyingBench('average_f', 'third')
  const feet = (): THREE.Vector3[] => ['ankleL', 'ankleR'].map((joint) => {
    const { root } = avatar()
    root.updateMatrixWorld(true)
    return root.worldToLocal(root.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3()))
  })
  const rest = (): void => {
    frames(900, () => avatar().fight.state === 'off' && avatar().stooped < 1e-3 && play.npcOf('average_f')!.kick.groundKicked === null)
    frames(120)
  }
  rest()
  const own = feet()
  const off = (): number => Math.max(...feet().map((at, i) => at.distanceTo(own[i]!)))
  settle('chest', 'feet', [AMONG])
  const [x0, , z0] = room.playerPosition
  const chest = node('thoracic')
  expect(play.act('punch_right')).toBe(true)
  rest()
  // the punch holds them out of the body it was thrown at
  expect(off()).toBeGreaterThan(AT_REST)
  // the punch steps to it: from here they are held out
  const [x, , z] = room.playerPosition
  expect(play.kick('front')).toBe(true)
  rest()
  // back where it punched from, without a step
  room.look([x, 1.6, z], [x + chest.x - x0, 0.6, z + chest.z - z0])
  rest()
  // a blow with nobody at the end of it, which keeps whoever the legs were kept out of
  expect(avatar().fight.press('jab')).not.toBeNull()
  rest()
  expect(off()).toBeLessThan(AT_REST)
}, 600_000)

/** The most the legs get in the body during the two kicks, metres. MEASURED: 4.7 cm with the second one forgotten as the first began. */
const KICKS_IN = 0.02

it('two kicks pressed at once at a body on the floor: the legs keep out of it through the second too', async () => {
  const { play, room, frames, node, settle, legsIn } = await openLyingBench('average_f', 'first')
  settle('chest', 'left', [0.8])
  const [x, , z] = room.playerPosition
  const chest = node('thoracic')
  room.look([x, 1.6, z], [chest.x, 1.6, chest.z])
  frames(2)
  expect(play.kick('front')).toBe(true)
  expect(play.kick('front')).toBe(true)
  let deepest = 0
  for (let i = 0; i < 220; i++) {
    frames(1)
    deepest = Math.max(deepest, legsIn().depth)
  }
  expect(deepest).toBeLessThan(KICKS_IN)
}, 600_000)
