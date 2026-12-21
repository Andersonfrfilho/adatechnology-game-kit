import { describe, expect, it } from 'vitest'

import { STREET_KINDS, WALKERS } from '../src'
import { place, walk } from './street-walk'
import type { Walked } from './street-walk'

/**
 * A blow of the player (a punch, a kick, a shove) on a walker of the street: it reacts as a bump does (`PedestrianFlow.strike`), then does what the aftermath says and walks back into the flow.
 */
const run = (walked: Walked, seconds: number, dt = 1 / 60): void => {
  for (let t = 0; t < seconds - 1e-9; t += dt) walked.frame(dt)
}

/** One walker standing at the origin facing +z, the blow thrown at it from the front (the way it is thrown: +z). */
const alone = async (seed = 3): Promise<Walked> => {
  const walked = await walk({ seed, count: 1, kinds: [STREET_KINDS[0]!], street: { length: 14, width: 6 }, behaviour: { ...WALKERS, anticipates: false } })
  place(walked, [[0, 0, 0]])
  Object.assign(walked.flow.agents[0]!, { yaw: 0, vx: 0, vz: 0 })
  return walked
}
const FROM_FRONT: readonly [number, number] = [0, -1]

describe('a blow on a walker', () => {
  it('a body blow takes it in a stumble, a hard one throws it down, and both walk on afterwards', { timeout: 60000 }, async () => {
    const light = await alone()
    expect(light.flow.strike(0, { away: FROM_FRONT, energy: 0.25 })).toBe('stagger')
    expect(light.flow.agents[0]!.state).toBe('stagger')
    expect(light.flow.agents[0]!.reaction?.with).toBe('player')
    run(light, 12)
    expect(light.flow.agents[0]!.state).toBe('walking')

    const hard = await alone()
    expect(hard.flow.strike(0, { away: FROM_FRONT, energy: 0.8 })).toBe('fall')
    expect(hard.flow.agents[0]!.state).toBe('fall')
    expect(hard.flow.stats.falls).toBe(1)
    run(hard, 3)
    expect(hard.flow.agents[0]!.state).toBe('fall')
    run(hard, 12)
    expect(hard.flow.agents[0]!.state).not.toBe('fall')
  })

  it('a sweep or a shove of a firm impulse throws it down whatever the energy', { timeout: 60000 }, async () => {
    const swept = await alone()
    expect(swept.flow.strike(0, { away: FROM_FRONT, energy: 0.05, fell: true })).toBe('fall')
    const shoved = await alone()
    expect(shoved.flow.strike(0, { away: FROM_FRONT, impulse: 90 })).toBe('fall')
  })

  it('a blow too light to feel does nothing, and one on a body already down is not played over it', { timeout: 60000 }, async () => {
    const walked = await alone()
    expect(walked.flow.strike(0, { away: FROM_FRONT, energy: 0.001 })).toBe('none')
    expect(walked.flow.agents[0]!.state).toBe('walking')
    expect(walked.flow.agents[0]!.reaction).toBeNull()
    expect(walked.flow.strike(0, { away: FROM_FRONT, energy: 0.9 })).toBe('fall')
    expect(walked.flow.strike(0, { away: FROM_FRONT, energy: 0.9 })).toBeNull()
    expect(walked.flow.strike(7, { away: FROM_FRONT, energy: 0.9 })).toBeNull()
  })

  it('takes the walker out of the walk while it reacts and is deterministic for a seed', { timeout: 120000 }, async () => {
    const once = async (): Promise<unknown> => {
      const walked = await alone(9)
      walked.flow.strike(0, { away: FROM_FRONT, energy: 0.4 })
      const states: string[] = []
      for (let t = 0; t < 10; t += 1 / 20) {
        run(walked, 1 / 20)
        states.push(walked.flow.agents[0]!.state)
      }
      return { states, stats: { ...walked.flow.stats }, agent: walked.flow.agents[0]!.after?.kind ?? null }
    }
    const first = (await once()) as { states: string[] }
    expect(first.states[0]).not.toBe('walking')
    expect(first.states.at(-1)).toBe('walking')
    expect(await once()).toEqual(first)
  })
})
