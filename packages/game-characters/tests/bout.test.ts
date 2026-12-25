import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/** Plain vitals for the bout's port (the real ones are game-player's `createFightVitals`, run against the bout in game-characters-three): health, stamina, stun, no tiring. */
const plainVitals = (health = 100): pure.BoutVitals => {
  const state = { health, stamina: 90, stun: 0, knockedOut: false, cause: null as 'stun' | 'health' | null }
  return {
    state,
    maxHealth: health,
    maxStamina: 90,
    spend: (effort) => (state.knockedOut ? false : ((state.stamina -= effort === 'kick' ? 12 : 4), true)),
    canAfford: () => !state.knockedOut,
    take({ zone, force, blocked }) {
      const damage = (zone === 'head' ? 14 : 10) * force * (blocked ? 0.15 : 1)
      const stun = zone === 'head' && !blocked ? 0.3 * force : 0
      state.health -= damage
      state.stun += stun
      const knockout = state.knockedOut ? null : state.health <= 0 ? 'health' : state.stun >= 1 ? 'stun' : null
      if (knockout) {
        state.knockedOut = true
        state.cause = knockout
      }
      return { damage, stun, knockout }
    },
    step: () => undefined,
    speed: () => 1,
    guard: () => 1,
    wake() {
      state.knockedOut = false
      state.stun = 0
      state.health = Math.max(state.health, 25)
    },
  }
}

const SPECS: readonly [pure.BoutFighterSpec, pure.BoutFighterSpec] = [
  { id: 'a', skill: 'trained', style: 'block' },
  { id: 'b', skill: 'trained', style: 'dodge' },
]

describe('bout: two bodies fight until one is knocked out', () => {
  it('walks both to the middle, faces each other in guard, and keeps them apart', () => {
    const bout = pure.createBout({ seed: 1, fighters: SPECS, vitals: [plainVitals(), plainVitals()] })
    for (let i = 0; i < 4 / 0.02; i++) bout.step(0.02)
    const [a, b] = bout.fighters
    expect(a.phase).not.toBe('walk')
    expect(b.phase).not.toBe('walk')
    expect(Math.hypot(a.place.x - b.place.x, a.place.z - b.place.z)).toBeGreaterThanOrEqual(pure.BOUT_RULES.apart - 1e-6)
    expect(Math.hypot(a.place.x - b.place.x, a.place.z - b.place.z)).toBeLessThan(2)
  })

  it('meets on the line between where the two start, each on its own side: the first starting on the right walks to the right of the middle, never across the other', () => {
    const centre = { x: 1, z: 5 }
    const places = [
      { x: 4, z: 6, yaw: 0 },
      { x: -2, z: 4, yaw: 0 },
    ] as const
    const bout = pure.createBout({ seed: 3, fighters: SPECS, vitals: [plainVitals(), plainVitals()], centre, places })
    let nearest = Infinity
    for (let i = 0; i < 8 / 0.02; i++) {
      bout.step(0.02)
      const [a, b] = bout.fighters
      if (a.phase === 'walk' || b.phase === 'walk') nearest = Math.min(nearest, Math.hypot(a.place.x - b.place.x, a.place.z - b.place.z))
    }
    const [a, b] = bout.fighters
    expect(a.phase).not.toBe('walk')
    expect(b.phase).not.toBe('walk')
    // while walking they close in, but never nearer than where they meet (2 x meet)
    expect(nearest).toBeGreaterThanOrEqual(2 * pure.BOUT_RULES.meet - 1e-3)
    // each stays on its own side of the middle along the line
    const ux = 6 / Math.hypot(6, 2)
    const uz = 2 / Math.hypot(6, 2)
    expect((a.place.x - centre.x) * -ux + (a.place.z - centre.z) * -uz).toBeLessThan(0)
    expect((b.place.x - centre.x) * -ux + (b.place.z - centre.z) * -uz).toBeGreaterThan(0)
  })

  it('throws blows that land at their clip contact, is met by blocks and slips, steps and pivots, and ends in a knockout with the loser up again and the winner out of its guard', () => {
    const bout = pure.createBout({ seed: 7, fighters: SPECS, vitals: [plainVitals(), plainVitals()] })
    const seen = { strike: 0, landed: 0, blocked: 0, slipped: 0, step: 0, pivot: 0, knockout: 0, rise: 0, end: 0 }
    const started = new Map<number, number>()
    let contactLag = 0
    while (!bout.over && bout.clock < 300) {
      for (const event of bout.step(1 / 60)) {
        if (event.type === 'strike') {
          seen.strike++
          started.set(event.by, bout.clock)
        } else if (event.type === 'contact') {
          if (event.outcome === 'landed') seen.landed++
          if (event.outcome === 'blocked') seen.blocked++
          if (event.outcome === 'slipped') seen.slipped++
          // the contact comes at the move's own contact time (the vitals keep the speed at 1 here)
          contactLag = Math.max(contactLag, Math.abs(bout.clock - started.get(event.by)! - event.move.contact))
        } else if (event.type === 'step') {
          seen.step++
          if (event.id.startsWith('pivot:')) seen.pivot++
        } else if (event.type === 'knockout') seen.knockout++
        else if (event.type === 'rise') seen.rise++
        else if (event.type === 'end') seen.end++
      }
    }
    expect(bout.over).toBe(true)
    expect(seen.knockout).toBe(1)
    expect(seen.rise).toBe(1)
    expect(seen.end).toBe(1)
    expect(seen.landed).toBeGreaterThan(3)
    expect(seen.blocked + seen.slipped).toBeGreaterThan(0)
    expect(seen.step).toBeGreaterThan(0)
    expect(contactLag).toBeLessThan(2 / 60)
    const loser = bout.fighters[bout.loser!]
    expect(loser.down).not.toBeNull()
    expect(loser.phase).toBe('done')
    expect(bout.fighters[1 - bout.loser!].phase).toBe('done')
  })

  it('is the same bout for the same seed, and a body that cannot step stays where it is', () => {
    const run = (seed: number): string => {
      const bout = pure.createBout({ seed, fighters: SPECS, vitals: [plainVitals(), plainVitals()] })
      const log: string[] = []
      while (!bout.over && bout.clock < 300) for (const event of bout.step(1 / 60)) log.push(event.type === 'contact' ? `${event.by}${event.move.id}${event.outcome}` : event.type)
      return log.join(',')
    }
    expect(run(3)).toBe(run(3))
    expect(run(3)).not.toBe(run(4))
    const still = pure.createBout({ seed: 5, fighters: SPECS, vitals: [plainVitals(), plainVitals()], canStep: () => false })
    for (let i = 0; i < 600; i++) for (const event of still.step(1 / 60)) expect(event.type).not.toBe('step')
  })

  it('throws a knocked-out body the way the blow pushes it: back for a straight blow, to the side for a hook', () => {
    const cross = pure.BOUT_MOVES.find((m) => m.id === 'cross')!
    const hook = pure.BOUT_MOVES.find((m) => m.id === 'hook')!
    expect(pure.knockoutSideOf(pure.boutPushOf(cross, pure.boutSideOf(cross, 'L')))).toBe('back')
    // a lead (left) hook throws the body to its left; the southpaw's (right) to its right
    expect(pure.knockoutSideOf(pure.boutPushOf(hook, pure.boutSideOf(hook, 'L')))).toBe('left')
    expect(pure.knockoutSideOf(pure.boutPushOf(hook, pure.boutSideOf(hook, 'R')))).toBe('right')
    expect(pure.boutClipOf(pure.BOUT_MOVES.find((m) => m.id === 'front_kick')!, 'L')).toBe('kick_front_R')
    expect(pure.boutClipOf(pure.BOUT_MOVES.find((m) => m.id === 'front_kick')!, 'R')).toBe('kick_front_L_southpaw')
    // the steps are the area's plans: a step in goes ahead, a step back goes back, a pivot turns
    expect(pure.boutStepPlanOf('step:20', 0.09).pelvis.shift[1]).toBeGreaterThan(0.15)
    expect(pure.boutStepPlanOf('step:-25', 0.09).pelvis.shift[1]).toBeLessThan(-0.2)
    expect(pure.boutStepPlanOf('pivot:30:L', 0.09).pelvis.turn).toBeCloseTo(Math.PI / 6, 6)
  })
})

describe('createBout: the hop back', () => {
  const vitals = () => [plainVitals(), plainVitals()] as const
  /** The bout run to the first frame both stand in their guards. */
  const inGuard = () => {
    const bout = pure.createBout({ seed: 3, fighters: [{ id: 'a', skill: 'trained', style: 'block' }, { id: 'b', skill: 'trained', style: 'dodge' }], vitals: vitals() })
    for (let i = 0; i < 60 * 60 && !bout.fighters.every((f) => f.phase === 'guard'); i++) bout.step(1 / 60)
    return bout
  }
  it('a fighter in its guard goes back the way the host says, chooses nothing until it is over, and is in its guard again', () => {
    const bout = inGuard()
    const start = bout.fighters[0].place
    expect(bout.hop(0, { seconds: 1, backAt: (t) => 0.4 * t })).toBe(true)
    expect(bout.hop(0, { seconds: 1, backAt: (t) => t })).toBe(false)
    let strikes = 0
    let frames = 0
    while (bout.fighters[0].phase === 'hop') {
      for (const event of bout.step(1 / 60)) if (event.type === 'strike' && event.by === 0) strikes++
      frames++
    }
    expect(strikes).toBe(0)
    expect(frames / 60).toBeCloseTo(1, 1)
    const end = bout.fighters[0].place
    expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeGreaterThan(0.35)
  })
})
