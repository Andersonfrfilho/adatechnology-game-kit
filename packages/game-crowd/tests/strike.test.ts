import { describe, expect, it } from 'vitest'

import { STREET_KINDS, WALKERS, knockoutChanceOf } from '../src'
import type { PedestrianKind } from '../src'
import { place, walk } from './street-walk'
import type { Walked } from './street-walk'

/**
 * A blow of the player (a punch, a kick, a shove) on a walker of the street: it reacts as a bump does (`PedestrianFlow.strike`) and goes down limp when it falls, then does what the aftermath says and walks back into the flow.
 */
const run = (walked: Walked, seconds: number, dt = 1 / 60): void => {
  for (let t = 0; t < seconds - 1e-9; t += dt) walked.frame(dt)
}

/** One walker standing at the origin facing +z, the blow thrown at it from the front (the way it is thrown: +z). */
const alone = async (seed = 3, kind: PedestrianKind = STREET_KINDS[0]!): Promise<Walked> => {
  const walked = await walk({ seed, count: 1, kinds: [kind], street: { length: 14, width: 6 }, behaviour: { ...WALKERS, anticipates: false } })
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

  it('a blow reads against the body it lands on: the same cross to the head knocks the light one out and rarely the heavy one', { timeout: 120000 }, async () => {
    const CROSS = { from: [0, -1] as const, impulse: 36, zone: 'head' as const }
    // a dozen bodies of one mass spread along a long street, each struck once: their rolls are the flow's own stream
    const row = async (mass: number, seed: number): Promise<{ falls: number; limp: number; kinds: (string | null)[] }> => {
      const walked = await walk({ seed, count: 12, kinds: [{ ...STREET_KINDS[0]!, mass }], street: { length: 60, width: 6 }, behaviour: { ...WALKERS, anticipates: false } })
      place(walked, walked.flow.agents.map((agent, i) => [agent.id, -27 + i * 5, 0] as const))
      const kinds = walked.flow.agents.map((agent) => walked.flow.strike(agent.id, CROSS))
      return { falls: kinds.filter((kind) => kind === 'fall').length, limp: walked.flow.agents.filter((agent) => agent.reaction?.limp).length, kinds }
    }
    expect(knockoutChanceOf(36 / 110 / 2)).toBeLessThan(0.2)
    expect(knockoutChanceOf(36 / 50 / 2)).toBe(1)
    const light = await row(50, 4)
    expect(light.falls).toBe(12)
    expect(light.limp).toBe(12)
    const heavy = await row(110, 4)
    expect(heavy.falls).toBeLessThan(5)
    // the same seed, the same blows: the same answers
    expect((await row(78, 4)).kinds).toEqual((await row(78, 4)).kinds)
  })

  it('a blow it saw coming finds it braced; one with its back to it or while it is distracted does not', { timeout: 60000 }, async () => {
    // the shove of 90 N s on 78 kg: braced (it faces the one who shoves, walking, attentive) it stumbles, off guard it goes down
    const braced = await alone()
    Object.assign(braced.flow.agents[0]!, { distracted: 0, yaw: Math.PI })
    expect(braced.flow.strike(0, { from: [0, -1], impulse: 90 })).toBe('stagger')
    const off = await alone()
    Object.assign(off.flow.agents[0]!, { distracted: 5, yaw: Math.PI })
    expect(off.flow.strike(0, { from: [0, -1], impulse: 90 })).toBe('fall')
  })

  it('a second blow while it stumbles can throw it down (a jab, then a cross), a light one does not', { timeout: 60000 }, async () => {
    const combo = await alone()
    expect(combo.flow.strike(0, { from: [0, 1], energy: 0.3 })).toBe('stagger')
    run(combo, 0.3)
    expect(combo.flow.agents[0]!.state).toBe('stagger')
    expect(combo.flow.strike(0, { from: [0, 1], impulse: 36, zone: 'head' })).toBe('fall')
    expect(combo.flow.agents[0]!.state).toBe('fall')
    const light = await alone()
    expect(light.flow.strike(0, { from: [0, 1], energy: 0.3 })).toBe('stagger')
    run(light, 0.3)
    // a light second blow leaves the stumble as it is
    expect(light.flow.strike(0, { from: [0, 1], energy: 0.05 })).toBeNull()
    expect(light.flow.agents[0]!.state).toBe('stagger')
  })
})
