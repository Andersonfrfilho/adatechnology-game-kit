import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { type DownState, fallReadinessOf, fallRequestFor, handedFallOf, riseAtLastOf } from '../src/test-area/mannequin-fall-rise'

/**
 * A fall is never held back by its rise's clips (review of fix/jogador-nao-cai): with only the fall's own clips there it goes down and plans a firm rise (`fallReadinessOf` `firm`,
 * `fallRequestFor` drops the handedness); with its one-leg rises there it is the handed fall (`handed`); the rise's form is chosen again as the rise begins (`riseAtLastOf`).
 */
const MEASURES = pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' })
/** A body that solves the keys (its own, lazily) and one more of the same measures that only has the ones seeded into it. */
const SOLVER = pure.buildSkeleton(MEASURES)
const bodyWith = (ids: readonly string[]): pure.Skeleton => {
  const body = pure.buildSkeleton(MEASURES)
  seed(body, ids)
  return body
}
const seed = (body: pure.Skeleton, ids: readonly string[]): void => {
  const animations = pure.ground.groundAnimationsOf(SOLVER)
  for (const id of ids) pure.ground.seedGroundKeys(body, id, animations.find((a) => a.id === id)!.keys)
}
const SHOVE: pure.FallRequest = { direction: [0, 1], cause: 'shove', energy: 1, balance: { base: 'standing', tiredness: 1 } }
const SIDE = pure.shoveSideOf(SHOVE.direction)
const FIRM_IDS = pure.fallClipIdsOf('shove', SIDE)
const ALL_IDS = pure.fallClipIdsOf('shove', SIDE, 'right')
const TIRED_IDS = ALL_IDS.filter((id) => !FIRM_IDS.includes(id))

describe('a fall goes down on its firm clips; its one-leg rise when those came', () => {
  it('nothing there: null; only the firm clips: firm, the request without its handedness and a firm rise; all of them: handed, the request as it was', () => {
    expect(TIRED_IDS.length).toBeGreaterThan(0)
    expect(fallReadinessOf(bodyWith([]), 'shove', SIDE, 'right')).toBeNull()
    const handed = handedFallOf(SHOVE, 'right')
    const firmBody = bodyWith(FIRM_IDS)
    expect(fallReadinessOf(firmBody, 'shove', SIDE, 'right')).toBe('firm')
    const firm = fallRequestFor(handed, 'firm')
    expect(firm.handedness).toBeUndefined()
    const plan = pure.fallOf(firmBody, firm, 0.37)!
    expect(plan.rise === undefined || plan.rise === 'firm').toBe(true)
    expect(plan.up).not.toMatch(/_tired_/)
    const allBody = bodyWith(ALL_IDS)
    expect(fallReadinessOf(allBody, 'shove', SIDE, 'right')).toBe('handed')
    expect(fallRequestFor(handed, 'handed')).toBe(handed)
    // tired out, a handed fall always gets up on one leg
    expect(pure.fallOf(allBody, handed, 0.37)!.rise).toBe('one-leg')
  }, 120000)

  it('at the rise: a fall made firm takes its one-leg rise if it came meanwhile (handed), else gets up firm (counted); any other fall is left alone', () => {
    const handed = handedFallOf(SHOVE, 'right')
    const body = bodyWith(FIRM_IDS)
    const downOf = (): DownState => ({ phase: 'rise', t: 0, plan: pure.fallOf(body, fallRequestFor(handed, 'firm'), 0.37)!, seed: 0.37, pending: handed })
    const planOf = (request: pure.FallRequest, seed: number): pure.FallPlan | null => pure.fallOf(body, request, seed)
    const early = downOf()
    const firmUp = early.plan.up
    expect(riseAtLastOf(body, early, planOf)).toBe('firm')
    expect(early.plan.up).toBe(firmUp)
    expect(early.pending).toBeUndefined()
    seed(body, TIRED_IDS)
    const late = downOf()
    const down = late.plan.down
    expect(riseAtLastOf(body, late, planOf)).toBe('handed')
    expect(late.plan.up).toMatch(/_tired_r(_wobble)?$/)
    expect(late.plan.rise).toBe('one-leg')
    expect(late.plan.down).toBe(down)
    expect(riseAtLastOf(body, late, planOf)).toBeNull()
  }, 120000)
})
