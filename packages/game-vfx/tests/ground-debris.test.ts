import { describe, expect, it } from 'vitest'

import { EXPLOSIONS, GROUND_PIECE_MAX_SIDE, createVfx } from '../src'
import type { GroundDebris } from '../src'

const LAWN: GroundDebris = { colors: [[0.09, 0.2, 0.04], [0.2, 0.12, 0.06]] }
/** A bowl 0.8 m wide and 0.3 m deep under the blast, as a host's terrain digs it before the effects go off. */
const bowl = (x: number, z: number): number => {
  const distance = Math.hypot(x, z)
  return distance >= 0.8 ? 0 : -0.3 * (1 - (distance / 0.8) ** 2)
}

const settle = (world: ReturnType<typeof createVfx>): void => {
  for (let frame = 0; frame < 360; frame++) world.update(1 / 60)
}

describe('a blast on a host ground that says what it throws (groundDebrisAt)', () => {
  for (const id of ['m67', 'm79_40mm', 'at4_84mm', 'c4', 'propane_p13']) {
    it(`${id}: small pieces in the ground's colours, landing around the hole, the casing in its own colours`, () => {
      const def = EXPLOSIONS[id]!
      const hole = Math.max(def.mark.crater ?? 0, def.visualRadius)
      for (const seed of [1, 2, 3]) {
        const world = createVfx({ groundAt: bowl, groundDebrisAt: () => LAWN })
        world.explosion(id, [0, 0.05, 0], { seed, direction: [0.6, -0.8, 0] })
        settle(world)
        const chunks = world.pools().chunks.items
        expect(chunks.length).toBeGreaterThan(0)
        for (const chunk of chunks) {
          expect(chunk.rest).toBe(true)
          expect(Math.hypot(chunk.x, chunk.z), `${id} seed ${seed}`).toBeGreaterThan(hole - 1e-6)
          if (def.chunks.casing) continue
          expect(Math.max(chunk.sx, chunk.sy, chunk.sz)).toBeLessThanOrEqual(GROUND_PIECE_MAX_SIDE + 1e-9)
          const layer = LAWN.colors.find((color) => Math.abs(chunk.color[1] / color[1] - chunk.color[0] / color[0]) < 1e-9)
          expect(layer, `${id}: [${chunk.color.join(', ')}]`).toBeDefined()
        }
        const rocks = world.pools().marks.entries.filter((mark) => mark.kind === 'rock')
        if (def.mark.crater && def.mark.dent) expect(rocks.length, id).toBeGreaterThan(0)
        for (const rock of rocks) {
          if (rock.kind !== 'rock') continue
          expect(Math.max(...rock.scale), id).toBeLessThanOrEqual(GROUND_PIECE_MAX_SIDE + 1e-9)
          // the nearest corner of its footprint stays outside the hole
          expect(Math.hypot(rock.x, rock.z) - Math.hypot(rock.scale[0], rock.scale[2]) / 2, `${id} seed ${seed}`).toBeGreaterThan(hole - 1e-6)
          const rgb = rock.rgb ?? [-1, -1, -1]
          expect(LAWN.colors.some((color) => Math.abs(rgb[1] / color[1] - rgb[0] / color[0]) < 1e-9 && rgb[0] > 0), id).toBe(true)
        }
      }
    })
  }

  it('over water, high in the air or with no answer from the host, the pieces are the catalogue\'s as before', () => {
    const looks = (options: Parameters<typeof createVfx>[0], height: number): string => {
      const world = createVfx({ seed: 7, ...options })
      world.explosion('m67', [0, height, 0], { seed: 3 })
      return JSON.stringify([world.pools().chunks.items.map((chunk) => [chunk.x, chunk.y, chunk.z, chunk.vx, chunk.vy, chunk.vz, chunk.sx, chunk.sy, chunk.color]), world.pools().marks.entries])
    }
    expect(looks({ groundDebrisAt: () => undefined }, 0.05)).toBe(looks({}, 0.05))
    expect(looks({ groundDebrisAt: () => LAWN, marklessAt: () => true }, 0.05)).toBe(looks({ marklessAt: () => true }, 0.05))
    expect(looks({ groundDebrisAt: () => LAWN }, 1.4)).toBe(looks({}, 1.4))
  })
})
