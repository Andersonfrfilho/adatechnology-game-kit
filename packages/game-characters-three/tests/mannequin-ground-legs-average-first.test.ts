import { skeleton as pure } from '@adatechnology/game-characters'
import { it, vi } from 'vitest'

import { expectLegsOut } from './helpers/ground-legs'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

it('average_f lying, in the first person: the legs of who strikes it stay out of it, and it shows the blow', () => expectLegsOut('average_f', 'first'), 900_000)
