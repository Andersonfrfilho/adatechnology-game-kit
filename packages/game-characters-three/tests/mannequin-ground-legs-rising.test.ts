import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it, vi } from 'vitest'

import { openLyingBench } from './helpers/ground-legs-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/**
 * The body punched gets up on the frame after the contact, as it does on the page, through the legs of who is standing back up over it: they keep out of it until it is on its feet. MEASURED: the deepest they get, metres,
 * with them let go as it starts to rise in brackets.
 */
it.each([
  // the legs out of the body as the key is pressed (2.8 cm)
  { from: 'out of the body', look: 'chest', side: 'left', aways: undefined, deep: 0.02, start: 0 },
  // and among its limbs already (8.6 cm)
  { from: 'with the legs in the body already', look: 'stomach', side: 'crown', aways: [0.45], deep: 0.055, start: 0.02 },
] as const)('a punch $from, at a body that rises: the legs keep out of it all the way up', async ({ look, side, aways, deep, start }) => {
  const { play, strike, frames, avatar } = await openLyingBench('elder_m', 'third')
  const feet = (): THREE.Vector3[] => ['ankleL', 'ankleR'].map((joint) => {
    const { root } = avatar()
    root.updateMatrixWorld(true)
    return root.worldToLocal(root.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3()))
  })
  const thrown = strike('cross', look, side, { aways, rises: true })
  expect(thrown.hit).toBe(true)
  expect(play.npcOf('elder_m')!.kick.down).not.toBe('lie')
  expect(thrown.start.depth).toBeGreaterThanOrEqual(start)
  expect(thrown.deepest.depth).toBeLessThan(deep)
  // and once it is up nothing holds them: taking the layer's body away moves no foot
  frames(900, () => play.npcOf('elder_m')!.kick.down === null && avatar().fight.state === 'off' && avatar().stooped < 1e-3)
  frames(120)
  expect(play.npcOf('elder_m')!.kick.down).toBeNull()
  const held = feet()
  avatar().keepLegsOut(null)
  frames(120)
  expect(Math.max(...feet().map((at, i) => at.distanceTo(held[i]!)))).toBeLessThan(0.02)
}, 600_000)
