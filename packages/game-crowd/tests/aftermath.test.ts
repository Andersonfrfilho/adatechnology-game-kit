import { describe, expect, it } from 'vitest'

import { AFTERMATH_RULES, STREET_KINDS, WALKERS, aftermathChancesOf, aftermathOf, temperOf } from '../src'
import type { PedestrianComplaint } from '../src'
import { place, walk } from './street-walk'
import type { Walked } from './street-walk'

/**
 * What a walker does after a bump (owner, 2026-12-20): stop and complain, complain and walk on, or just follow; chosen per person (a stable temperament) and per bump (its energy); the one who
 * bumped sometimes apologises. Whoever stops is an obstacle the others step round, and walks back to its destination when it goes on.
 */
const run = (walked: Walked, seconds: number, dt = 1 / 60): void => {
  for (let t = 0; t < seconds - 1e-9; t += dt) walked.frame(dt)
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
  it('makes the three reactions in a seed with many bumps, tells the audio of each complaint, and lets the bumper apologise', { timeout: 120000 }, async () => {
    const complaints: PedestrianComplaint[] = []
    const walked = await walk({ seed: 11, count: 40, numbers: { distractedChance: 0.9 }, onComplaint: (c) => complaints.push(c) })
    run(walked, 240)
    const s = walked.flow.stats
    expect(s.bumps).toBeGreaterThan(30)
    expect(s.stops).toBeGreaterThan(3)
    expect(s.glances).toBeGreaterThan(3)
    expect(s.follows).toBeGreaterThan(3)
    expect(s.apologies).toBeGreaterThan(1)
    expect(complaints.length).toBe(s.stops + s.glances)
    expect(complaints.every((c) => c.kind === 'stop' || c.kind === 'complain-walk')).toBe(true)
  })

  it('is deterministic: seed 11 twice gives the same counts and the same complaints', { timeout: 240000 }, async () => {
    const once = async (): Promise<{ stats: unknown; complaints: PedestrianComplaint[] }> => {
      const complaints: PedestrianComplaint[] = []
      const walked = await walk({ seed: 11, count: 40, numbers: { distractedChance: 0.9 }, onComplaint: (c) => complaints.push(c) })
      run(walked, 120)
      return { stats: { ...walked.flow.stats }, complaints }
    }
    const first = await once()
    const second = await once()
    expect(second.stats).toEqual(first.stats)
    expect(second.complaints.length).toBeGreaterThan(0)
    expect(second.complaints).toEqual(first.complaints)
  })

  it('stops the one who stops 1 to 3 s after its steps, turned to the other, then it walks on', { timeout: 120000 }, async () => {
    // two walkers meet head on and bump; whoever stops is followed
    let found: { stood: number; yawError: number; resumed: boolean; nearer: boolean; stoppedStill: boolean } | null = null
    for (let seed = 1; seed < 40 && !found; seed++) {
      const walked = await walk({ seed, count: 2, street: { length: 14, width: 6 }, behaviour: { ...WALKERS, anticipates: false } })
      // passing shoulder to shoulder (0.36 m between the centres), one at 1.4 m/s, the other at 1.3
      place(walked, [[0, -3, 0.18], [1, 3, -0.18]])
      const { flow } = walked
      const [a, b] = flow.agents
      Object.assign(a!, { goal: [6, 0.18], yaw: Math.PI / 2, cruise: 1.4, vx: 1.4 })
      Object.assign(b!, { goal: [-6, -0.18], yaw: -Math.PI / 2, cruise: 1.3, vx: -1.3 })
      let standing = 0
      let who = -1
      let yawError = 0
      let stoppedStill = true
      let resumedAt = -1
      let goalFrom = 0
      let goalTo = Infinity
      for (let t = 0; t < 14; t += 1 / 60) {
        walked.frame(1 / 60)
        if (who >= 0 && flow.agents[who]!.state === 'walking') {
          const mine = flow.agents[who]!
          const toGoal = Math.hypot(mine.goal[0] - mine.x, mine.goal[1] - mine.z)
          if (resumedAt < 0) {
            resumedAt = t
            goalFrom = toGoal
          } else if (t >= resumedAt + 1.5 && goalTo === Infinity) goalTo = toGoal
        }
        for (const agent of flow.agents) {
          if (agent.state === 'staring' && agent.after?.kind === 'stop') {
            who = agent.id
            // the body that stands is not still walking at its cruise for its neighbours (and its next bump) to read
            if (standing === 0 && Math.hypot(agent.vx, agent.vz) > 0.05) stoppedStill = false
            standing += 1 / 60
            const other = flow.agents[agent.lookAt as number]!
            const want = Math.atan2(other.x - agent.x, other.z - agent.z)
            yawError = Math.abs(Math.atan2(Math.sin(want - agent.yaw), Math.cos(want - agent.yaw)))
          }
        }
      }
      if (who >= 0) {
        const agent = flow.agents[who]!
        // it goes on: after the stop it is walking again
        found = { stood: standing, yawError, resumed: agent.state === 'walking', nearer: goalTo < goalFrom, stoppedStill }
      }
    }
    expect(found).not.toBeNull()
    expect(found!.stood).toBeGreaterThanOrEqual(1)
    expect(found!.stood).toBeLessThanOrEqual(3.2)
    expect(found!.yawError).toBeLessThan(0.3)
    expect(found!.resumed).toBe(true)
    // back on its route: 1.5 s after it went on it is nearer to its goal
    expect(found!.nearer).toBe(true)
    expect(found!.stoppedStill).toBe(true)
  })

  it('steps round a body that stopped in the way (it swerves, passes it) and corrects the route to its goal after', { timeout: 60000 }, async () => {
    const walked = await walk({ seed: 2, count: 2, street: { length: 20, width: 7 }, kinds: [STREET_KINDS[0]!] })
    place(walked, [[0, 0, 0], [1, -9, 0.05]])
    const { flow } = walked
    const [stopped, walker] = flow.agents
    // the standing one: the flow keeps it where it is while it stares
    Object.assign(stopped!, { state: 'staring', hold: 30, after: { kind: 'stop', gesture: 'complain', seconds: 30, side: 1, t: 0 } })
    // (the flow zeroes the velocity of a body that stops, `stops one who stops` proves it on the real path; here the engine's own damping of the way `place` left it takes a moment: the walker is 9 m off)
    // attentive: it looks ahead and steps round (the walkers of `place` are distracted for ever)
    Object.assign(walker!, { goal: [5, 0], yaw: Math.PI / 2, vx: walker!.cruise, vz: 0, distracted: 0 })
    let nearest = Infinity
    let furthest = -Infinity
    let widest = 0
    for (let t = 0; t < 13; t += 1 / 60) {
      walked.frame(1 / 60)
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

  it('keeps a stop its seconds when nobody is held behind it, and cuts it short when a walker that looks ahead is held behind it in a lane (a horde waits on no one)', { timeout: 60000 }, async () => {
    /** A stop of 3 s in a lane 0.4 m wide (no way round it) and a walker 0.75 m behind it walking on (`behind`) or away; answers how long the stop lasted (s). */
    const stop = async (behind: boolean, anticipates: boolean): Promise<number> => {
      const walked = await walk({ seed: 2, count: 2, street: { length: 14, width: 1 }, kinds: [STREET_KINDS[0]!], behaviour: { ...WALKERS, anticipates } })
      place(walked, [[0, 0, 0], [1, behind ? -0.75 : -4, 0]])
      const { flow } = walked
      const [stopped, walker] = flow.agents
      Object.assign(stopped!, { state: 'staring', hold: 3, after: { kind: 'stop', gesture: 'complain', seconds: 3, side: 1, t: 0 }, goal: [6, 0] })
      // slow, so it presses against the stop without a bump to throw it
      Object.assign(walker!, { goal: behind ? [6, 0] : [-6, 0], yaw: behind ? Math.PI / 2 : -Math.PI / 2, cruise: 0.5, vx: 0, vz: 0 })
      let stood = 0
      for (let t = 0; t < 5 && stopped!.state === 'staring'; t += 1 / 60) {
        walked.frame(1 / 60)
        stood += 1 / 60
      }
      expect(flow.stats.bumps).toBe(0)
      walked.release()
      return stood
    }
    // nobody behind it: all its seconds
    expect(await stop(false, true)).toBeGreaterThan(2.95)
    // a walker held behind it: the stop ends once it has been held `stuckAfter` (0.7 s; it reaches the stop first, measured 1.8 s in all)
    const cut = await stop(true, true)
    expect(cut).toBeLessThan(2.4)
    // a body that does not look ahead (a horde) does not ask it
    expect(await stop(true, false)).toBeGreaterThan(2.95)
  })
})
