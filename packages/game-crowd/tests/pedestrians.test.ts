import { describe, expect, it } from 'vitest'

import { PEDESTRIAN_DEFAULTS, STREET_KINDS, WALKERS, createPedestrianFlow } from '../src'
import type { FlowExternal, PedestrianFlow } from '../src'

/**
 * People walking a street (owner, 2026-12-20: "o teste de esbarrões poderia ser feito em um cenário de várias pessoas caminhando"): seeded walkers crossing a street, stepping round each other and
 * now and then failing to, without drawing. The same seed gives the same bumps at any frame rate.
 */
const run = (flow: PedestrianFlow, seconds: number, dt = 1 / 60): PedestrianFlow => {
  for (let t = 0; t < seconds - 1e-9; t += dt) flow.step(dt)
  return flow
}

describe('the pedestrian flow', () => {
  it('gives the same number of bumps for the same seed: 30 walkers, 60 simulated seconds', () => {
    const one = run(createPedestrianFlow({ seed: 1, count: 30 }), 60)
    const two = run(createPedestrianFlow({ seed: 1, count: 30 }), 60)
    expect(one.time).toBeCloseTo(60, 6)
    expect({ ...one.stats }).toEqual({ ...two.stats })
    expect(one.agents.map((a) => [a.x, a.z, a.state])).toEqual(two.agents.map((a) => [a.x, a.z, a.state]))
    // the number this seed makes (recorded: it changes only when the flow or BUMP_RULES change on purpose; 25 -> 16 -> 27 on 2026-12-20: the stop-and-stare draw left the flow's stream for the aftermath's own (`aftermath.ts`), then the bodies' radius grew 3 cm to the width over the hanging arms (the arms of two bodies passing never overlap: `bump-contact.test.ts`))
    expect(one.stats.bumps).toBe(27)
    // each bump is two reactions (the one who bumps feels it too): jolts, stumbles, falls or nothing felt
    const s = one.stats
    expect(s.none + s.twists + s.staggers + s.falls).toBeLessThanOrEqual(s.bumps * 2)
    expect(s.twists).toBeGreaterThan(s.staggers)
    // another seed, other walks
    expect(run(createPedestrianFlow({ seed: 7, count: 30 }), 60).stats.bumps).not.toBe(one.stats.bumps)
  })

  it('walks the same at any frame rate (a fixed step inside)', () => {
    const at60 = run(createPedestrianFlow({ seed: 5, count: 20 }), 20, 1 / 60)
    const at30 = run(createPedestrianFlow({ seed: 5, count: 20 }), 20, 1 / 30)
    expect(at30.time).toBeCloseTo(at60.time, 9)
    expect({ ...at30.stats }).toEqual({ ...at60.stats })
    expect(at30.agents.map((a) => +a.x.toFixed(9))).toEqual(at60.agents.map((a) => +a.x.toFixed(9)))
  })

  it('crosses the street in every way and keeps the walkers on it', () => {
    const flow = createPedestrianFlow({ seed: 3, count: 30 })
    const headings = new Set<number>()
    for (let f = 0; f < 60 * 30; f++) {
      flow.step(1 / 60)
      for (const a of flow.agents) if (Math.hypot(a.vx, a.vz) > 0.5) headings.add(Math.round((Math.atan2(a.vx, a.vz) / Math.PI) * 4))
    }
    // the ways cross: at least six of the eight compass sectors are walked
    expect(headings.size).toBeGreaterThanOrEqual(6)
    const { centre, length, width } = flow.street
    for (const a of flow.agents) {
      expect(Math.abs(a.x - centre[0])).toBeLessThanOrEqual(length / 2)
      expect(Math.abs(a.z - centre[1])).toBeLessThanOrEqual(width / 2)
    }
  })

  it('bumps less when nobody is distracted: the avoidance works and the lapses make it fail', () => {
    // summed over three seeds: one seed's count moves with any change of the flow's order of events
    const total = (make: (seed: number) => PedestrianFlow): number => [2, 3, 4].reduce((sum, seed) => sum + run(make(seed), 60).stats.bumps, 0)
    const lapses = total((seed) => createPedestrianFlow({ seed, count: 30 }))
    const attentive = total((seed) => createPedestrianFlow({ seed, count: 30, numbers: { distractedChance: 0 } }))
    const blind = total((seed) => createPedestrianFlow({ seed, count: 30, behaviour: { ...WALKERS, id: 'blind', anticipates: false } }))
    expect(attentive).toBeLessThan(lapses)
    expect(lapses).toBeLessThan(blind)
    // the separation is the crowd's
    expect(PEDESTRIAN_DEFAULTS.separation).toBeGreaterThan(0)
  })

  it('makes the one bumped look at the other, and the bumps are told with what they did to each', () => {
    let seen = 0
    for (const seed of [1, 2, 3, 4]) {
    const flow = createPedestrianFlow({ seed, count: 30 })
    for (let f = 0; f < 60 * 60; f++) {
      for (const bump of flow.step(1 / 60)) {
        const a = flow.agents[bump.a]!
        // its reaction to this bump (a body down or stumbling keeps the one it is playing)
        const reacted = a.reaction !== null && a.reaction.with === bump.b && a.held === 0
        // (the ones that walk on without looking back, `follow`, do not look)
        if (reacted && a.reaction!.outcome.kind !== 'twist' && a.look > 0) {
          expect(a.lookAt).toBe(bump.b)
          expect(a.look).toBeGreaterThan(0)
          seen++
        }
        expect(bump.bump.a.request.cause).toBe('bump')
      }
    }
    }
    expect(seen).toBeGreaterThan(0)
  })

  it('lets a body from outside run through it: the walker it runs into falls or stumbles, the runner feels less', () => {
    const flow = createPedestrianFlow({ seed: 4, count: 1, numbers: { distractedChance: 1, distracted: [100, 100], attentionEvery: [0.01, 0.01] } })
    const walker = flow.agents[0]!
    flow.step(1 / 30)
    // the runner comes at the walker from its side at 4.5 m/s
    const side = walker.yaw + Math.PI / 2
    let x = walker.x + Math.sin(side) * 1.5
    let z = walker.z + Math.cos(side) * 1.5
    const reactions = []
    for (let f = 0; f < 30; f++) {
      const dx = walker.x - x
      const dz = walker.z - z
      const d = Math.hypot(dx, dz) || 1
      const runner: FlowExternal = { x, z, vx: (dx / d) * 4.5, vz: (dz / d) * 4.5, yaw: Math.atan2(dx, dz), mass: 78, radius: 0.22 }
      flow.setExternal(runner)
      for (const bump of flow.step(1 / 30)) if (bump.b === 'player') reactions.push(bump.bump)
      x += runner.vx / 30
      z += runner.vz / 30
    }
    expect(reactions.length).toBe(1)
    expect(flow.stats.playerBumps).toBe(1)
    const [bump] = reactions
    expect(['fall', 'stagger']).toContain(bump!.a.outcome.kind)
    expect(bump!.b.outcome.ratio).toBeLessThan(bump!.a.outcome.ratio)
    expect(STREET_KINDS.length).toBeGreaterThan(0)
  })
})
