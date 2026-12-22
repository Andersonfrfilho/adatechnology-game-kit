import { describe, expect, it } from 'vitest'

import { WALKERS } from '../src'
import type { PEDESTRIAN_DEFAULTS, PedestrianFlowOptions } from '../src'
import { walk } from './street-walk'

/**
 * A lane one body wide with walkers going both ways (the brief of 2026-12-22: "pedestres travam frente a frente numa faixa estreita e densa"): a street 2.8 m wide with a player standing in its
 * middle leaves, between the player and each kerb, 0.8 m, axes at most 0.55 m apart: two bodies need 0.5, so two meeting head on there pass only by turning the shoulder or one waiting at the side.
 * Held is read as `pedestrians.test.ts` reads it: a walker that is walking, within 3 m of the player and not at its goal, that the engine has moved less than 0.1 m/s.
 *
 * Measured on the flow before 2026-12-22 (seeds 1 to 24, chain on and off: 48 runs): 555 walkers held over 1.5 s, the longest 20.4 s. The causes, as found:
 * - walkers going both ways passed the player on whichever side their miss fell, so each lane carried both ways and two met head on in it;
 * - two meeting head on stepped to the same side (the kerb turned the dodge of the one at it round, to the player's side), and the separation pushed each back against the other's walk;
 * - the player's separation reached 0.98 m from its centre, the whole lane: it pushed both ways to the kerb, in single file;
 * - a passage chose its side again each step, and two sides of about the same room turned it from one to the other;
 * - a body that stopped to stare in the lane held everyone behind it.
 * With the side kept (head on and at a still thing), a body standing still kept at the clearance, the passage's side chosen once with the shoulder turned and the stop cut short: 4 held over
 * 1.5 s in the 48 runs, the longest 1.93 s; seeds 25 to 40, not looked at while making it, 0 held and 1.28 s. What is left are waits, not jams: a body down across the lane between the
 * player and the kerb (seed 12: the lane is closed until it gets up) and a walker on the wrong side waiting at the kerb for two coming the other way (seed 18). The limits are those numbers.
 */
type Lane = { longest: number; held: number }

const lane = async (seed: number, chain: PedestrianFlowOptions['chain'], numbers: Partial<typeof PEDESTRIAN_DEFAULTS> = {}, limit = 1.5): Promise<Lane> => {
  const { flow, world, frame, release } = await walk({
    seed,
    count: 30,
    chain,
    numbers,
    street: { centre: [0, 0], length: 20, width: 2.8 },
    behaviour: { ...WALKERS, goalOf: (a, street, random) => [street.centre[0] + (a.x > 0 ? -1 : 1) * (street.length / 2 - 0.8), street.centre[1] + (random() - 0.5) * 0.2] },
  })
  const player = world.createCharacter({ position: [0, 0, 0], radius: 0.3, halfHeight: 0.55, mass: 75, strength: 400, shadow: 'character' })
  const feet = new Float64Array(3)
  const lastX = new Float64Array(flow.agents.length).fill(Number.NaN)
  const lastZ = new Float64Array(flow.agents.length)
  const still = new Float64Array(flow.agents.length)
  const held = new Set<number>()
  let longest = 0
  for (let f = 0; f < 60 * 40; f++) {
    world.moveCharacter(player, 0, 0, 1 / 60)
    world.readCharacter(player, feet, 0)
    flow.setExternal({ x: feet[0]!, z: feet[2]!, vx: 0, vz: 0, yaw: 0, mass: 75, radius: 0.3 })
    frame(1 / 60)
    for (const a of flow.agents) {
      const moved = Math.hypot(a.x - lastX[a.id]!, a.z - lastZ[a.id]!) * 60
      lastX[a.id] = a.x
      lastZ[a.id] = a.z
      if (Number.isNaN(moved) || a.state !== 'walking' || Math.hypot(a.x - feet[0]!, a.z - feet[2]!) >= 3 || Math.hypot(a.goal[0] - a.x, a.goal[1] - a.z) < 1.5 || moved >= 0.1) {
        still[a.id] = 0
        continue
      }
      still[a.id] = still[a.id]! + 1 / 60
      longest = Math.max(longest, still[a.id]!)
      if (still[a.id]! > limit) held.add(a.id)
    }
  }
  release()
  return { longest, held: held.size }
}

describe('a narrow lane, walkers both ways', () => {
  it('holds at most 4 walkers over 1.5 s, none over 2 s, in a lane one body wide (axes 0.55 m apart), over 24 seeds, chain on and off (555 and 20.4 s before)', { timeout: 600000 }, async () => {
    const rows: string[] = []
    let worst = 0
    let held = 0
    for (const chain of [undefined, null] as const) {
      for (let seed = 1; seed <= 24; seed++) {
        const r = await lane(seed, chain)
        rows.push(`seed ${seed} chain ${chain === null ? 'off' : 'on'}: held ${r.held}, longest ${r.longest.toFixed(2)} s`)
        worst = Math.max(worst, r.longest)
        held += r.held
      }
    }
    console.log(`narrow lane:\n${rows.join('\n')}`)
    expect(held).toBeLessThanOrEqual(4)
    expect(worst).toBeLessThanOrEqual(2)
  })
})
