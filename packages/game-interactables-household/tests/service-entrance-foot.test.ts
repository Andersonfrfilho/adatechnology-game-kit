import { describe, expect, it } from 'vitest'

import { castWithMember } from '@adatechnology/game-interactables'

import { build, localPrims } from './helpers'

/** The upright cylinders the padrão de entrada's builder draws, as boxes [min x, min y, min z, max x, max y, max z]. */
const uprights = (): number[][] =>
  localPrims(build('service_entrance'))
    .filter((p) => p.kind === 'cylinder' && !p.rx && !p.rz)
    .map((p) => {
      const c = p as { x: number; y: number; z: number; r: number; h: number }
      return [c.x - c.r, c.y, c.z - c.r, c.x + c.r, c.y + c.h, c.z + c.r]
    })

describe('the foot of the padrão de entrada, as its builder draws it, is cast with the shaft above it', () => {
  it('the flared base under the shaft is the same casting as the lowest stretch of it (any stretch length a room lays it in), not a block of its own', () => {
    const boxes = uprights()
    const foot = boxes.find((b) => b[1] === 0 && b[4] - b[1] < 0.5)
    const shaft = boxes.filter((b) => b !== foot && b[4] - b[1] > 2).sort((a, b) => a[1] - b[1])[0]
    expect(foot, 'the builder draws a flared base at the ground').toBeDefined()
    expect(shaft, 'and a long shaft standing on it').toBeDefined()
    for (const stretch of [0.5, 0.65, 0.8]) {
      const lowest = [shaft![0]!, shaft![1]!, shaft![2]!, shaft![3]!, shaft![1]! + stretch, shaft![5]!]
      expect(castWithMember(lowest, foot!), `stretch ${stretch} m`).toBe(true)
    }
  })
})
