import { describe, expect, it } from 'vitest'

import { tubeArrays } from '../src'
import type { TubeArrays } from '../src'
import { burstGaps, POLES } from './fixtures/tube-gaps'

/** FNV-1a over the bytes of a tube's arrays, in order (positions, normals, uvs, index), a separator after each. */
const hashOf = (a: TubeArrays): string => {
  let h = 0x811c9dc5
  for (const arr of [a.positions, a.normals, a.uvs, a.index]) {
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength)
    for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i]!, 0x01000193) >>> 0
    h = Math.imul(h ^ 0xff, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

/**
 * The bytes of the tube kernel as it was before its broken stretch was split into grid, stretch and side (`tubeArraysNear`), recorded on origin/main (84b94f7d7): pole
 * (`POLES`), burst seed and rounds (`burstGaps`; 0 rounds is the plain tube). A change of any of these is a change of every pole drawn, and of the goldens with it.
 * Pole 1, seed 53 was recorded again when a gap that reaches the tube's end began to take the end with it (6 of its 19 gaps do): the ring of the end stood in the air.
 */
const RECORDED: ReadonlyArray<readonly [number, number, number, string]> = [
  [0, 0, 0, '5e998eec'],
  [1, 0, 0, '31e8c545'],
  [2, 0, 0, 'e14b1c9b'],
  [0, 1, 1, 'c2ebce46'],
  [1, 2, 4, '67fc2012'],
  [2, 3, 12, 'f251f255'],
  [0, 4, 30, '4691e6a8'],
  [1, 5, 60, '8ac28800'],
  [2, 8, 30, '0f98f835'],
  [0, 47, 12, 'def2bf88'],
  [1, 53, 60, 'a5a836ce'],
  [2, 62, 4, 'e286c43f'],
]

describe('the tube kernel (tubeArrays) gives the bytes it gave', () => {
  it('for plain poles and bursts of 1 to 60 rounds, as recorded before the kernel was split', () => {
    for (const [pole, seed, rounds, hash] of RECORDED) {
      const tube = POLES[pole]!
      expect(hashOf(tubeArrays(tube, rounds === 0 ? undefined : burstGaps(seed, tube, rounds))), `pole ${pole}, seed ${seed}, ${rounds} rounds`).toBe(hash)
    }
  }, 120_000)
})
