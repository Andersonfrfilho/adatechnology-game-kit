import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'

import { describe, expect, it } from 'vitest'

import { createAudioEngine } from '../src'
import type { AudioEngine } from '../src'
import { fittedIds, registerFittedSounds } from '../src/fitted'

/**
 * Every world makes its own engine and registers the fitted bank on it (game-kit-defaults `createSound`), and a sweep of test rooms makes hundreds
 * of worlds. The recipes are only numbers read from the data, so a new engine must not hold a copy of them: it costs the references, never the
 * envelopes (each engine used to build ~40 MB of identical recipes, and the hand-grip and mouth sweeps of game-characters-three ran out of heap).
 */

/** Engines kept alive at once, as the worlds whose recordings are still loading keep theirs. */
const ENGINES = 8
/** Heap a further engine with the fitted bank may add, bytes: its registry's maps and the bank's arrays of references. */
const HEAP_PER_ENGINE = 4_000_000

setFlagsFromString('--expose-gc')
const collect = runInNewContext('gc') as () => void

const heapAfterCollecting = (): number => {
  collect()
  collect()
  return process.memoryUsage().heapUsed
}

const engineWithFittedSounds = (): AudioEngine => {
  const engine = createAudioEngine({ createContext: () => null })
  registerFittedSounds(engine)
  return engine
}

describe('the fitted bank is made once, whatever the number of engines', () => {
  it('two engines answer each fitted id with the same recipe', () => {
    const first = engineWithFittedSounds()
    const second = engineWithFittedSounds()
    const ids = fittedIds()
    expect(ids.length).toBeGreaterThan(100)
    for (const id of ids) {
      const set = first.registry.set(id)
      const variant = set?.variants[0]
      if (variant) expect(second.registry.sound(variant), variant).toBe(first.registry.sound(variant))
      const loop = first.registry.loop(id)
      if (loop) expect(second.registry.loop(id), id).toBe(loop)
    }
    first.dispose()
    second.dispose()
  })

  it(`${ENGINES} engines kept alive grow the heap by less than ${HEAP_PER_ENGINE / 1e6} MB each`, () => {
    engineWithFittedSounds().dispose()
    const before = heapAfterCollecting()
    const kept = Array.from({ length: ENGINES }, engineWithFittedSounds)
    const perEngine = (heapAfterCollecting() - before) / ENGINES
    for (const engine of kept) engine.dispose()
    expect(perEngine).toBeLessThan(HEAP_PER_ENGINE)
  })
})
