import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it, vi } from 'vitest'

import { openLyingBench } from './helpers/ground-legs-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/** The most the hips of the body go over the floor in one frame as it begins to get up, metres. MEASURED: 11.9 cm with the rise begun where its own clip has it, under 1 mm where it lies. */
const HIPS_STEP = 0.02
/** Frames both kicks and the way back of the second take. */
const BOTH = 110

/** Two kicks pressed at once at the hips of a body that begins to get up as the first is there. MEASURED: the deepest a leg gets, metres, with the body jumping to its rise in brackets. */
it.each([
  // (6.2 cm: the foot that had just kicked it)
  { side: 'right', deep: 0.03 },
  // (3.8 cm)
  { side: 'crown', deep: 0.03 },
  // (2.1 cm; and 4.1 cm rising from where it lies, for the one frame in which the thighs come up over the second foot)
  { side: 'feet', deep: 0.045 },
] as const)('two kicks at the hips of a body that gets up, from its $side: it rises from where it lies and the legs keep out of it', async ({ side, deep }) => {
  const { play, frames, node, settle, legsIn, lieFor } = await openLyingBench('average_f', 'third')
  settle('pelvis', side, [0.8])
  const { contacts, hits } = play.fight
  expect(play.kick('front')).toBe(true)
  expect(play.kick('front')).toBe(true)
  const downOf = (): string | null => play.npcOf('average_f')!.kick.down
  let deepest = 0
  let step = 0
  let hips: THREE.Vector3 | null = null
  let rose = false
  for (let i = 0; i < BOTH; i++) {
    const before = downOf()
    frames(1)
    if (!rose && play.fight.contacts > contacts) lieFor(0)
    deepest = Math.max(deepest, legsIn().depth)
    const now = node('pelvis').setY(0)
    if (before === 'lie' && downOf() === 'rise') {
      rose = true
      step = Math.max(step, now.distanceTo(hips!))
    }
    hips = now
  }
  expect(rose).toBe(true)
  expect(play.fight.hits).toBe(hits + 2)
  expect(step).toBeLessThan(HIPS_STEP)
  expect(deepest).toBeLessThan(deep)
}, 600_000)
