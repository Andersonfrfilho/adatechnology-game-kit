import { describe, expect, it } from 'vitest'

import type { VfxCore } from '../src/core'
import { Enclosures } from '../src/enclosures'
import { lehmer } from '../src/random'
import { createChunkPool, spawnChunk } from '../src/pools/chunks'
import { updateChunks } from '../src/pools/chunk-motion'
import { halfHeightOf } from '../src/rest-pose'

type Size3 = readonly [number, number, number]

const TOP = 0.9
const REACH = 3
const STEP = 1 / 60
const SECONDS = 20
const THROWS = 25
/** Up to 1 m: the confiner keeps a middle at most `MAX_PAD` (0.45 m) off a face, so a bigger tumbling box goes into the top and the ground rule takes it. */
const LENGTHS = [0.05, 0.2, 0.6, 1] as const
const SHAPES: ReadonlyArray<(length: number) => Size3> = [
  (length) => [length, length, length],
  (length) => [length, length * 0.04, length * 0.75],
  (length) => [length, length * 0.05, length * 0.15],
]
/** A face is down when one local axis is within ~2.5 degrees of vertical, and the lowest point is within this of the top (m). */
const CONTACT_TOLERANCE = 0.003

/** A flat table top the host declares as a solid: a step that crosses it going down is stopped on it, the normal up. */
const tableTop = (move: Readonly<{ y0: number; y1: number; x0: number; x1: number; z0: number; z1: number }>, hit: { x: number; y: number; z: number; nx: number; ny: number; nz: number }): boolean => {
  if (!(move.y0 >= TOP && move.y1 < TOP)) return false
  const share = (move.y0 - TOP) / (move.y0 - move.y1)
  const x = move.x0 + (move.x1 - move.x0) * share
  const z = move.z0 + (move.z1 - move.z0) * share
  if (Math.abs(x) > REACH || Math.abs(z) > REACH) return false
  hit.x = x
  hit.y = TOP
  hit.z = z
  hit.nx = 0
  hit.ny = 1
  hit.nz = 0
  return true
}

function throwOntoTop(size: Size3, seed: number): { rested: boolean; onFace: boolean; contact: number } {
  const confiner = new Enclosures()
  confiner.solid('table', tableTop)
  const core = { chunks: createChunkPool(1, lehmer(1)), confiner, gravity: 9.8, groundAt: () => 0, layers: { mark: false, smoke: false } } as unknown as VfxCore
  const random = lehmer(seed)
  const speed = random.between(1, 4)
  const height = TOP + Math.hypot(...size) * 0.5 + 0.3
  const chunk = spawnChunk(core.chunks, random, { x: 0, y: height, z: 0, vx: speed * 0.3, vy: 0, vz: 0, sx: size[0], sy: size[1], sz: size[2] })
  for (let frame = 0; frame < SECONDS / STEP && !chunk.rest; frame++) updateChunks(core, STEP)
  const half = halfHeightOf(chunk)
  const onFace = size.some((side) => Math.abs(half - side * 0.5) < 1e-6)
  return { rested: chunk.rest, onFace, contact: chunk.y - half - TOP }
}

describe('effect debris that lands on a solid top', () => {
  it('lies on a face of its own, its lowest point on the top, whatever its size (5 cm to 1 m)', () => {
    const failures: string[] = []
    for (const length of LENGTHS) {
      SHAPES.forEach((make, shape) => {
        for (let seed = 1; seed <= THROWS; seed++) {
          const size = make(length)
          const result = throwOntoTop(size, seed)
          const tolerance = Math.max(CONTACT_TOLERANCE, Math.min(...size) * 0.05)
          if (!result.rested || !result.onFace || Math.abs(result.contact) > tolerance) failures.push(`shape ${shape} ${length} m seed ${seed}: ${JSON.stringify(result)}`)
        }
      })
    }
    expect(failures).toEqual([])
  })
})
