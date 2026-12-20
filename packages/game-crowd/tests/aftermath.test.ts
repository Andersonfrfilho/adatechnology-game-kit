import { describe, expect, it } from 'vitest'

import { AFTERMATH_RULES, STREET_KINDS, WALKERS, aftermathChancesOf, aftermathOf, createPedestrianFlow, temperOf } from '../src'
import type { PedestrianComplaint } from '../src'

/**
 * What a walker does after a bump (owner, 2026-12-20): stop and complain, complain and walk on, or just follow; chosen per person (a stable temperament) and per bump (its energy); the one who
 * bumped sometimes apologises. Whoever stops is an obstacle the others step round, and walks back to its destination when it goes on.
 */
const run = (flow: ReturnType<typeof createPedestrianFlow>, seconds: number, dt = 1 / 60): void => {
  for (let t = 0; t < seconds - 1e-9; t += dt) flow.step(dt)
}

describe('the decision', () => {
  it('has chances that add to 1 and that a harder bump and an irritable body shift toward stopping', () => {
    for (const [share, temper] of [[0, 0], [0.5, 0.5], [1, 1], [1, 0], [0, 1]] as const) {
      const c = aftermathChancesOf(share, temper)
      expect(c.stop + c.walk + c.follow).toBeCloseTo(1, 12)
      expect(c.follow).toBeGreaterThanOrEqual(0)
    }
    expect(aftermathChancesOf(1, 0.5).stop).toBeGreaterThan(aftermathChancesOf(0.1, 0.5).stop)
    expect(aftermathChancesOf(0.5, 0.9).stop).toBeGreaterThan(aftermathChancesOf(0.5, 0.1).stop)
  })

  it('gives each body a stable temperament in 0 to 1, different between bodies, the same for the same seed', () => {
    const t = Array.from({ length: 50 }, (_, id) => temperOf(4, id))
    expect(t.every((v) => v >= 0 && v < 1)).toBe(true)
    expect(new Set(t.map((v) => v.toFixed(4))).size).toBeGreaterThan(45)
    expect(temperOf(4, 7)).toBe(temperOf(4, 7))
    expect(temperOf(5, 7)).not.toBe(temperOf(4, 7))
    expect(Math.max(...t) - Math.min(...t)).toBeGreaterThan(0.6)
  })

  it('draws the three reactions in the chances for a seeded stream, a stop lasting 1 to 3 s', () => {
    let state = 12345
    const random = (): number => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296)
    const n = 4000
    const counts = { stop: 0, 'complain-walk': 0, follow: 0, apologise: 0 }
    const chances = aftermathChancesOf(0.5, 0.5)
    for (let i = 0; i < n; i++) {
      const plan = aftermathOf(0.5, 0.5, random)
      counts[plan.kind]++
      if (plan.kind === 'stop') {
        expect(plan.seconds).toBeGreaterThanOrEqual(AFTERMATH_RULES.stopSeconds[0])
        expect(plan.seconds).toBeLessThanOrEqual(AFTERMATH_RULES.stopSeconds[1])
        expect(plan.gesture).toBe('complain')
      }
    }
    expect(counts.stop / n).toBeCloseTo(chances.stop, 1)
    expect(counts['complain-walk'] / n).toBeCloseTo(chances.walk, 1)
    expect(counts.follow / n).toBeCloseTo(chances.follow, 1)
  })
})

describe('in the flow', () => {
  it('makes the three reactions in a seed with many bumps, tells the audio of each complaint, and lets the bumper apologise', () => {
    const complaints: PedestrianComplaint[] = []
    const flow = createPedestrianFlow({ seed: 11, count: 40, numbers: { distractedChance: 0.9 }, onComplaint: (c) => complaints.push(c) })
    run(flow, 240)
    const s = flow.stats
    expect(s.bumps).toBeGreaterThan(30)
    expect(s.stops).toBeGreaterThan(3)
    expect(s.glances).toBeGreaterThan(3)
    expect(s.follows).toBeGreaterThan(3)
    expect(s.apologies).toBeGreaterThan(1)
    expect(complaints.length).toBe(s.stops + s.glances)
    expect(complaints.every((c) => c.kind === 'stop' || c.kind === 'complain-walk')).toBe(true)
    // the same seed gives the same
    const again = createPedestrianFlow({ seed: 11, count: 40, numbers: { distractedChance: 0.9 } })
    run(again, 240)
    expect({ ...again.stats }).toEqual({ ...s })
  })

  it('stops the one who stops 1 to 3 s after its steps, turned to the other, then it walks on', () => {
    // two walkers meet head on and bump; whoever stops is followed
    let found: { stood: number; yawError: number; resumed: boolean } | null = null
    for (let seed = 1; seed < 60 && !found; seed++) {
      const flow = createPedestrianFlow({ seed, count: 2, street: { length: 12, width: 6 }, behaviour: { ...WALKERS, anticipates: false } })
      const [a, b] = flow.agents
      a!.x = -1
      a!.z = 0
      a!.goal = [5, 0]
      a!.yaw = Math.PI / 2
      a!.vx = a!.cruise
      b!.x = 1
      b!.z = 0.1
      b!.goal = [-5, 0]
      b!.yaw = -Math.PI / 2
      b!.vx = -b!.cruise
      let standing = 0
      let who = -1
      let yawError = 0
      for (let t = 0; t < 14; t += 1 / 60) {
        flow.step(1 / 60)
        for (const agent of flow.agents) {
          if (agent.state === 'staring' && agent.after?.kind === 'stop') {
            who = agent.id
            standing += 1 / 60
            const other = flow.agents[agent.lookAt as number]!
            const want = Math.atan2(other.x - agent.x, other.z - agent.z)
            yawError = Math.abs(Math.atan2(Math.sin(want - agent.yaw), Math.cos(want - agent.yaw)))
          }
        }
      }
      if (who >= 0) {
        const agent = flow.agents[who]!
        // it goes on: after the stop it is walking again and nearer its goal than where it stopped
        found = { stood: standing, yawError, resumed: agent.state === 'walking' && Math.hypot(agent.goal[0] - agent.x, agent.goal[1] - agent.z) < 9 }
      }
    }
    expect(found).not.toBeNull()
    expect(found!.stood).toBeGreaterThanOrEqual(1)
    expect(found!.stood).toBeLessThanOrEqual(3.2)
    expect(found!.yawError).toBeLessThan(0.3)
    expect(found!.resumed).toBe(true)
  })

  it('steps round a body that stopped in the way (it swerves, passes it) and corrects the route to its goal after', () => {
    const flow = createPedestrianFlow({ seed: 2, count: 2, street: { length: 14, width: 7 }, kinds: [STREET_KINDS[0]!] })
    const [stopped, walker] = flow.agents
    stopped!.x = 0
    stopped!.z = 0
    stopped!.vx = 0
    stopped!.vz = 0
    stopped!.state = 'staring'
    stopped!.hold = 30
    stopped!.after = { kind: 'stop', gesture: 'complain', seconds: 30, side: 1, t: 0 }
    walker!.x = -5
    walker!.z = 0.05
    walker!.goal = [5, 0]
    walker!.yaw = Math.PI / 2
    walker!.vx = walker!.cruise
    walker!.vz = 0
    let nearest = Infinity
    let furthest = -Infinity
    let widest = 0
    for (let t = 0; t < 6; t += 1 / 60) {
      flow.step(1 / 60)
      furthest = Math.max(furthest, walker!.x)
      if (walker!.x < 4) widest = Math.max(widest, Math.abs(walker!.z))
      nearest = Math.min(nearest, Math.hypot(walker!.x - stopped!.x, walker!.z - stopped!.z))
    }
    expect(flow.stats.bumps).toBe(0)
    // it kept the room of two shoulders and went on to its goal
    expect(nearest).toBeGreaterThan(stopped!.kind.radius + walker!.kind.radius)
    expect(furthest).toBeGreaterThan(4)
    expect(widest).toBeGreaterThan(0.3)
    expect(widest).toBeLessThan(1.5)
  })
})
