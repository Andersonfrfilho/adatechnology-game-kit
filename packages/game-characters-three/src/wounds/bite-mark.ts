import type { Mannequin } from '../mannequin'

import type { Vec3 } from '@adatechnology/game-contracts'

type Point = readonly [number, number, number]
/** The two rows of a human mouth on the skin (metres): half its width, half its height, and the teeth of each row that go in. Design values within an adult's arch. */
const ARCH = { across: 0.021, up: 0.017, teeth: 6, from: 0.35 } as const
const TOOTH = 0.0024
/** What is torn out of the middle of it. */
const TORN = [[0, 0, 0.013], [0.009, 0.004, 0.009], [-0.008, -0.005, 0.01]] as const
/** How far the blood of it soaks (metres): of the teeth alone, and of a piece torn out. Design values. */
const SOAKS = { bitten: 0.045, torn: 0.085 } as const
const OUTSIDE = 0.12
const REACH = 0.24

/**
 * The mark of a bite on the drawn skin round `at`, `out` the way out of it: two rows of teeth, and with `isTorn` the flesh gone from between them. It moves, bleeds and dries as every wound of the body
 * (`Mannequin.holes`). One call casts a ray a tooth: for the moment of the bite, not for a frame. `size`: of the piece torn, for a place bitten more than once. Answers how many went in.
 */
export const markBite = (mannequin: Pick<Mannequin, 'shot' | 'holes'>, at: Point, out: Point, isTorn = false, size = 1): number => {
  const length = Math.hypot(...out) || 1
  const [nx, ny, nz] = [out[0] / length, out[1] / length, out[2] / length]
  // the mouth's width lies level, or along x on what faces straight up
  const flat = Math.hypot(nx, nz)
  const [ax, az] = flat > 1e-3 ? [nz / flat, -nx / flat] : [1, 0]
  const [bx, by, bz] = [ny * az, nz * ax - nx * az, -ny * ax]
  const spots = isTorn
    ? TORN.map(([across, up, radius]) => ({ across: across * size, up: up * size, radius: radius * size }))
    : [1, -1].flatMap((row) => Array.from({ length: ARCH.teeth }, (_, k) => {
        const angle = Math.PI * (0.5 + (k / (ARCH.teeth - 1) - 0.5) * (1 - ARCH.from / 2))
        return { across: Math.cos(angle) * ARCH.across, up: row * Math.sin(angle) * ARCH.up, radius: TOOTH }
      }))
  let went = 0
  const under = mannequin.shot.ray({ origin: [at[0] + nx * OUTSIDE, at[1] + ny * OUTSIDE, at[2] + nz * OUTSIDE], direction: [-nx, -ny, -nz], maxDistance: REACH })
  if (under) mannequin.holes.addSoak({ anchor: under.anchor, radius: isTorn ? SOAKS.torn * Math.sqrt(size) : SOAKS.bitten })
  for (const { across, up, radius } of spots) {
    const origin: Vec3 = [at[0] + nx * OUTSIDE + ax * across + bx * up, at[1] + ny * OUTSIDE + by * up, at[2] + nz * OUTSIDE + az * across + bz * up]
    const hit = mannequin.shot.ray({ origin, direction: [-nx, -ny, -nz], maxDistance: REACH })
    if (hit && mannequin.holes.add({ anchor: hit.anchor, calibre: radius * 2, kind: isTorn ? 'exit' : 'entry', radius })) went++
  }
  return went
}
