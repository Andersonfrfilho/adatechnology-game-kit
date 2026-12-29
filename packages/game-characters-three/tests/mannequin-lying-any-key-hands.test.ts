import type { skeleton as pure } from '@adatechnology/game-characters'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { openLyingBench, pressCase } from './helpers/lying-bench'
import type { LyingBench, LyingCase } from './helpers/lying-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/** The punches and the shove stoop to who is on the floor, whether it is out cold, fell or is getting up, without looking down at it (owner, 2026-12-27: any attack key hits who is down). */
const ID = 'average_f'
const CASES: readonly LyingCase[] = [
  ['out', 'click', 'level', 'side', 'first'],
  ['lie', '4', 'level', 'side', 'third'],
  ['lie', 'shove', 'level', 'feet', 'first'],
  ['rise', 'click', 'level', 'side', 'third'],
]

describe('the hand keys at who is on the floor', () => {
  let bench: LyingBench
  beforeAll(async () => {
    bench = await openLyingBench(ID)
  }, 300000)

  it.each(CASES)('%s, %s, looking %s, by the %s, %s person', async (...given) => {
    const { row, ok } = await pressCase(bench, ID, given)
    expect(ok, row).toBe(true)
  }, 300000)
})
