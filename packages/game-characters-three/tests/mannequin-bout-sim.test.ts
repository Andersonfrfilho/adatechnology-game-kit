import { skeleton as pure } from '@adatechnology/game-characters'
import { createFightVitals } from '@adatechnology/game-player'
import { describe, expect, it } from 'vitest'

/**
 * The bout of the mannequin area without drawing (owner, 2026-12-19: "dois npcs lutando sério até um cair desmaiado"): the bout's choices (`createBout` of game-characters) with the real
 * vitals (`createFightVitals` of game-player), stepped at 60 Hz until one fighter is knocked out, got up and the winner let its guard down. Pure: a whole bout is milliseconds.
 */
type Run = {
  readonly seconds: number
  readonly knockoutAt: number
  readonly cause: 'stun' | 'health'
  readonly moves: ReadonlySet<string>
  readonly outcomes: Readonly<Record<string, number>>
  readonly steps: { pivot: number; in: number; back: number; aside: number }
  readonly lowestStamina: number
  readonly slowest: number
}

const fight = (seed: number, styles: readonly ['dodge' | 'block', 'dodge' | 'block'] = ['block', 'dodge']): Run => {
  const vitals = [createFightVitals(), createFightVitals()] as const
  const bout = pure.createBout({
    seed,
    fighters: [
      { id: 'strong_m', skill: 'trained', style: styles[0] },
      { id: 'average_f', skill: 'trained', style: styles[1] },
    ],
    vitals,
    fallTimes: () => ({ fall: 0.9, lie: pure.KNOCKOUT_LIE, rise: 3.8 }),
  })
  const moves = new Set<string>()
  const outcomes: Record<string, number> = { landed: 0, blocked: 0, slipped: 0, missed: 0 }
  const steps = { pivot: 0, in: 0, back: 0, aside: 0 }
  let lowestStamina = 1
  let slowest = 1
  let cause: 'stun' | 'health' = 'stun'
  while (!bout.over && bout.clock < 600) {
    for (const event of bout.step(1 / 60)) {
      if (event.type === 'strike') moves.add(event.move.id)
      else if (event.type === 'contact') outcomes[event.outcome] = (outcomes[event.outcome] ?? 0) + 1
      else if (event.type === 'knockout') cause = event.cause
      else if (event.type === 'step') {
        const kind = event.id.split(':')[0]
        if (kind === 'pivot') steps.pivot++
        else if (kind === 'aside') steps.aside++
        else if (event.id.startsWith('step:-')) steps.back++
        else steps.in++
      }
    }
    for (const v of vitals) {
      lowestStamina = Math.min(lowestStamina, v.state.stamina / v.maxStamina)
      slowest = Math.min(slowest, v.speed())
    }
  }
  expect(bout.over, `seed ${seed} never ended`).toBe(true)
  return { seconds: bout.clock, knockoutAt: bout.knockoutAt!, cause, moves, outcomes, steps, lowestStamina, slowest }
}

describe('mannequin bout: two people fight seriously until one is knocked out (no drawing)', () => {
  it('ends in a knockout in a reasonable time, every seed, the bout over a few seconds after (the fall, the lie, the rise)', () => {
    const runs = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => fight(seed))
    const mean = runs.reduce((sum, run) => sum + run.knockoutAt, 0) / runs.length
    for (const run of runs) {
      expect(run.knockoutAt).toBeGreaterThan(8)
      expect(run.knockoutAt).toBeLessThan(150)
      expect(run.seconds - run.knockoutAt).toBeGreaterThan(pure.KNOCKOUT_LIE)
      expect(run.seconds - run.knockoutAt).toBeLessThan(pure.KNOCKOUT_LIE + 8)
    }
    expect(mean).toBeGreaterThan(15)
    expect(mean).toBeLessThan(90)
    // both ways of laying a body out happen over the seeds or at least the stun does (blows to the head in a row)
    expect(runs.some((run) => run.cause === 'stun')).toBe(true)
    console.info(`bout: knockout at ${runs.map((run) => run.knockoutAt.toFixed(1)).join(', ')} s (mean ${mean.toFixed(1)} s); causes ${runs.map((run) => run.cause).join(', ')}`)
  })

  it('uses punches to the head and the body, kicks, blocks, slips, steps and pivots, and the fighters tire (their blows slow)', () => {
    const runs = [11, 12, 13].map((seed) => fight(seed, ['dodge', 'block']))
    const moves = new Set(runs.flatMap((run) => [...run.moves]))
    for (const id of ['jab', 'cross', 'hook', 'body_jab', 'body_cross', 'front_kick', 'round_kick']) expect(moves, id).toContain(id)
    const total = (key: string): number => runs.reduce((sum, run) => sum + (run.outcomes[key] ?? 0), 0)
    expect(total('landed')).toBeGreaterThan(10)
    expect(total('blocked')).toBeGreaterThan(3)
    expect(total('slipped')).toBeGreaterThan(1)
    const steps = runs.reduce((sum, run) => ({ pivot: sum.pivot + run.steps.pivot, in: sum.in + run.steps.in, back: sum.back + run.steps.back, aside: sum.aside + run.steps.aside }), { pivot: 0, in: 0, back: 0, aside: 0 })
    expect(steps.pivot).toBeGreaterThan(0)
    expect(steps.in).toBeGreaterThan(0)
    expect(steps.aside).toBeGreaterThan(0)
    // somebody ran low on breath in at least one of them, and its blows went slower
    expect(Math.min(...runs.map((run) => run.lowestStamina))).toBeLessThan(0.3)
    expect(Math.min(...runs.map((run) => run.slowest))).toBeLessThan(0.95)
  })
})
