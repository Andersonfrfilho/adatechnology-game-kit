import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * The shove's threshold and stumble (owner, 2026-12-20): a weak shove makes the body stumble back or to a side in 1 to 3 real steps (the planted foot stays put) with the arms open for balance; a
 * strong one, or a body with no base (turned away, on one leg, tired), falls. The numbers are `SHOVE_RULES`, chosen.
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const BACK: readonly [number, number] = [0, -1]
const LEFT: readonly [number, number] = [1, 0]
const FRESH = { base: 'standing', tiredness: 0 } as const

describe('the shove threshold', () => {
  it('turns energy into a stumble, then a fall, as the push grows past the margin', () => {
    const kinds = [0.1, 0.25, 0.4, 0.6, 0.8].map((energy) => pure.shoveOutcomeOf(energy, BACK, FRESH).kind)
    expect(kinds).toEqual(['stagger', 'stagger', 'stagger', 'fall', 'fall'])
    // the fall starts at the margin itself
    const margin = pure.SHOVE_RULES.margin.standing
    expect(pure.shoveOutcomeOf(margin - 0.01, BACK, FRESH).kind).toBe('stagger')
    expect(pure.shoveOutcomeOf(margin, BACK, FRESH).kind).toBe('fall')
    // the harder the shove, the harder the fall: seated, then flat on the back
    expect(pure.shoveOutcomeOf(margin * 1.2, BACK, FRESH).hard).toBe(false)
    expect(pure.shoveOutcomeOf(margin * pure.SHOVE_RULES.flatFrom, BACK, FRESH).hard).toBe(true)
  })

  it('takes more steps the nearer the push is to the margin: 1, 2, then 3', () => {
    const margin = pure.SHOVE_RULES.margin.standing
    const steps = [0.2, 0.4, 0.6, 0.85, 0.95].map((share) => pure.shoveOutcomeOf(margin * share, BACK, FRESH).steps)
    expect(steps).toEqual([1, 1, 2, 3, 3])
    expect(Math.max(...steps)).toBe(pure.SHOVE_RULES.maxSteps)
    expect(pure.SHOVE_RULES.maxSteps).toBeLessThanOrEqual(3)
  })

  it('gives a braced body more margin than one at ease, and one on a leg or turned away far less', () => {
    const energy = 0.45
    expect(pure.shoveOutcomeOf(energy, BACK, { base: 'guard', tiredness: 0 }).kind).toBe('stagger')
    expect(pure.shoveOutcomeOf(energy, BACK, { base: 'standing', tiredness: 0 }).kind).toBe('stagger')
    expect(pure.shoveOutcomeOf(0.55, BACK, { base: 'guard', tiredness: 0 }).kind).toBe('stagger')
    expect(pure.shoveOutcomeOf(0.55, BACK, { base: 'standing', tiredness: 0 }).kind).toBe('fall')
    expect(pure.shoveOutcomeOf(0.3, BACK, { base: 'one-leg', tiredness: 0 }).kind).toBe('fall')
    expect(pure.shoveOutcomeOf(0.3, BACK, { base: 'turned', tiredness: 0 }).kind).toBe('stagger')
    expect(pure.shoveOutcomeOf(0.35, BACK, { base: 'turned', tiredness: 0 }).kind).toBe('fall')
    expect(pure.shoveOutcomeOf(0.3, BACK, { base: 'standing', tiredness: 0 }).kind).toBe('stagger')
    const margins = pure.SHOVE_RULES.margin
    expect(margins.guard).toBeGreaterThan(margins.standing)
    expect(margins.standing).toBeGreaterThan(margins.turned)
    expect(margins.turned).toBeGreaterThan(margins['one-leg'] - 1e-9)
  })

  it('stands a braced body firm against a weak shove, and no other', () => {
    expect(pure.shoveOutcomeOf(0.15, BACK, { base: 'guard', tiredness: 0 }).kind).toBe('resist')
    expect(pure.shoveOutcomeOf(0.15, BACK, { base: 'standing', tiredness: 0 }).kind).toBe('stagger')
    // too strong for it to hold: it stumbles
    expect(pure.shoveOutcomeOf(0.4, BACK, { base: 'guard', tiredness: 0 }).kind).toBe('stagger')
    // the firm body sways and comes back, its feet stay
    expect(pure.shoveResistAt(0).weight).toBe(0)
    expect(pure.shoveResistAt(pure.SHOVE_RULES.resistSeconds / 2).weight).toBeCloseTo(1, 6)
    expect(pure.shoveResistAt(pure.SHOVE_RULES.resistSeconds).weight).toBe(0)
    expect(pure.staggerOf({ direction: BACK, cause: 'shove', energy: 0.15, balance: { base: 'guard', tiredness: 0 } })).toBeNull()
  })

  it('reads the way of the push from the feet: it falls more easily to the side and most from behind than straight back', () => {
    const energy = 0.45
    const fell = (direction: readonly [number, number]): string => pure.shoveOutcomeOf(energy, direction, FRESH).kind
    expect(fell(BACK)).toBe('stagger')
    expect(fell(LEFT)).toBe('fall')
    expect(fell([-1, 0])).toBe('fall')
    expect(fell([0, 1])).toBe('fall')
    const share = (d: readonly [number, number]): number => pure.shoveDirectionShareOf(d)
    expect(share(BACK)).toBeGreaterThan(share(LEFT))
    expect(share(LEFT)).toBeGreaterThan(share([0, 1]))
    // the margin changes smoothly between the ways (no jump at an oblique push)
    expect(share([0.3, -1])).toBeGreaterThan(share(LEFT))
    expect(share([0.3, -1])).toBeLessThan(share(BACK))
  })

  it('lowers the margin of a tired body, up to the cut at none left', () => {
    const margin = (tiredness: number): number => pure.shoveOutcomeOf(0.3, BACK, { base: 'standing', tiredness }).margin
    expect(margin(0)).toBeGreaterThan(margin(0.5))
    expect(margin(0.5)).toBeGreaterThan(margin(1))
    expect(margin(1) / margin(0)).toBeCloseTo(1 - pure.SHOVE_RULES.tiredCut, 6)
    // a push a fresh body staggers from fells a spent one
    expect(pure.shoveOutcomeOf(0.4, BACK, FRESH).kind).toBe('stagger')
    expect(pure.shoveOutcomeOf(0.4, BACK, { base: 'standing', tiredness: 1 }).kind).toBe('fall')
  })

  it('turns an impulse (N s) into energy by the body\'s mass: the same shove moves a light body more', () => {
    expect(pure.shoveEnergyOf(0, 75)).toBe(0)
    expect(pure.shoveEnergyOf(90, 60)).toBeGreaterThan(pure.shoveEnergyOf(90, 90))
    expect(pure.shoveEnergyOf(1e6, 75)).toBe(1)
    expect(pure.shoveEnergyOf(75 * pure.SHOVE_RULES.fullSpeed, 75)).toBeCloseTo(1, 12)
  })

  it('names the way a body goes: back, to a side, forward from behind', () => {
    expect(pure.shoveSideOf([0, -1])).toBe('back')
    expect(pure.shoveSideOf([0.4, -1])).toBe('back')
    expect(pure.shoveSideOf([1, -0.2])).toBe('left')
    expect(pure.shoveSideOf([-1, -0.2])).toBe('right')
    expect(pure.shoveSideOf([0, 1])).toBe('forward')
  })
})

/** The ankles of the body at `t` of the stepping clip, in the starting frame: the legs as the clip has them (in the pelvis's frame) carried by the plan's pelvis. */
const ankles = (plan: pure.Stepping, compiled: pure.CompiledSequence, t: number): readonly [readonly [number, number], readonly [number, number]] => {
  const pose = pure.createPose(MAN)
  const posed = pure.createPosedSkeleton(MAN)
  pure.samplePose(compiled, Math.min(t, plan.duration - 1e-6), pose)
  pure.poseSkeleton(MAN, pose, posed)
  const frame = pure.steppingFrameAt(plan, t)
  const world = (id: string): [number, number] => {
    const i = MAN.index.get(id)!
    const x = posed.position[i * 3]!
    const z = posed.position[i * 3 + 2]!
    return [frame.x + x * Math.cos(frame.yaw) + z * Math.sin(frame.yaw), frame.z - x * Math.sin(frame.yaw) + z * Math.cos(frame.yaw)]
  }
  return [world('ankleL'), world('ankleR')]
}

describe('the stumble: steps, arms and trunk', () => {
  it('is a plan of real steps of the right count, in the way the body is pushed, the first foot after the reaction', () => {
    for (const [direction, expected] of [[BACK, 'R'], [LEFT, 'L'], [[-1, 0] as const, 'R']] as const) {
      for (const count of [1, 2, 3]) {
        const { plan, first } = pure.shoveStepsOf(direction, count, 0.3)
        expect(first).toBe(expected)
        const stepping = plan.moves.filter((move) => move.to - move.from > 0)
        // `count` steps, and the feet closing after them when one lags
        expect(stepping.length).toBeGreaterThanOrEqual(count)
        expect(stepping.length).toBeLessThanOrEqual(count + 1)
        expect(plan.moves[0]!.from).toBeCloseTo(pure.SHOVE_RULES.stepStart, 9)
        expect(plan.moves[0]!.foot).toBe(first)
        // the feet end level and the pelvis with them, in the way of the push
        const [wx, wz] = pure.shoveWayOf(direction)
        const end: Record<'L' | 'R', [number, number]> = { L: [0, 0], R: [0, 0] }
        for (const move of plan.moves) {
          end[move.foot][0] += move.by[0]
          end[move.foot][1] += move.by[1]
        }
        expect(end.L[0]).toBeCloseTo(end.R[0], 9)
        expect(end.L[1]).toBeCloseTo(end.R[1], 9)
        expect(Math.sign(end.L[0] * wz - end.L[1] * wx)).toBe(0)
        expect(end.L[0] * wx + end.L[1] * wz).toBeGreaterThan(0.15 * count * 0.5)
        expect(plan.pelvis.shift[0]).toBeCloseTo(end.L[0], 9)
        expect(plan.pelvis.shift[1]).toBeCloseTo(end.L[1], 9)
      }
    }
  })

  it('answers the stagger plan of a weak shove, the arms open and the trunk back, and none for a fall', () => {
    const request = { direction: BACK, cause: 'shove' as const, energy: 0.3, balance: FRESH }
    const plan = pure.staggerOf(request)!
    expect(plan.recovery).toBeDefined()
    expect(plan.recovery!.count).toBe(pure.shoveOutcomeOf(0.3, BACK, FRESH).steps)
    // the arms open (abducted at both shoulders) and the trunk goes back
    expect(plan.recovery!.arms['shoulder.abduction']).toBeGreaterThan(30)
    expect(plan.trunk['lumbar.flexion']).toBeLessThan(0)
    // from a push from behind the trunk goes the other way
    expect(pure.staggerOf({ ...request, direction: [0, 1], energy: 0.2 })!.trunk['lumbar.flexion']).toBeGreaterThan(0)
    // the layer comes in, holds until the last step starts and goes out after the feet close
    const r = plan.recovery!
    expect(pure.shoveLayerWeightAt(r, 0)).toBe(0)
    expect(pure.shoveLayerWeightAt(r, r.rise)).toBeCloseTo(1, 9)
    expect(pure.shoveLayerWeightAt(r, r.holdUntil)).toBeCloseTo(1, 9)
    expect(pure.shoveLayerWeightAt(r, r.end)).toBe(0)
    expect(plan.seconds).toBeCloseTo(r.end, 9)
    expect(pure.staggerOf({ ...request, energy: 0.9 })).toBeNull()
    // a bigger shove opens the arms wider and steps farther
    const bigger = pure.staggerOf({ ...request, energy: 0.45 })!.recovery!
    expect(bigger.arms['shoulder.abduction']!).toBeGreaterThanOrEqual(r.arms['shoulder.abduction']!)
    expect(bigger.steps.pelvis.shift[1]).toBeLessThan(r.steps.pelvis.shift[1])
  })

  it.each([
    ['straight back, three steps', BACK, 0.46],
    ['to the left, two steps', LEFT, 0.28],
    ['straight back, one step', BACK, 0.12],
  ] as const)('does not slide the planted foot (under 1 cm) when it stumbles %s, and the feet land where the plan puts them', (_, direction, energy) => {
    const outcome = pure.shoveOutcomeOf(energy, direction, FRESH)
    expect(outcome.kind).toBe('stagger')
    const recovery = pure.shoveRecoveryOf(direction, outcome)!
    const plan = recovery.steps
    const compiled = pure.compileSequence(MAN, { id: 'shove-stumble', name: { en: 'stumble', 'pt-BR': 'tropeço' }, duration: plan.duration, keys: pure.steppingKeysOf(MAN, plan), continuous: true, loop: false })
    const start = ankles(plan, compiled, 0)
    const rate = 60
    let worst = 0
    for (const [index, foot] of (['L', 'R'] as const).entries()) {
      // the planted spans of the foot: before its first move, between moves, after its last
      const moves = plan.moves.filter((move) => move.foot === foot).sort((a, b) => a.from - b.from)
      const spans: [number, number][] = []
      let from = 0
      for (const move of moves) {
        spans.push([from, move.from])
        from = move.to
      }
      spans.push([from, plan.duration])
      for (const [a, b] of spans) {
        if (b - a < 1 / rate) continue
        const hold = ankles(plan, compiled, a)[index]!
        for (let t = a; t <= b; t += 1 / rate) {
          const now = ankles(plan, compiled, t)[index]!
          worst = Math.max(worst, Math.hypot(now[0] - hold[0], now[1] - hold[1]))
        }
      }
      // where it lands: the places the plan has for it, within 2 cm
      const goes = moves.reduce<[number, number]>((sum, move) => [sum[0] + move.by[0], sum[1] + move.by[1]], [0, 0])
      const end = ankles(plan, compiled, plan.duration)[index]!
      expect(Math.hypot(end[0] - start[index]![0] - goes[0], end[1] - start[index]![1] - goes[1]), `foot ${foot} lands`).toBeLessThan(0.02)
    }
    expect(worst).toBeLessThan(0.01)
  }, 40000)
})
