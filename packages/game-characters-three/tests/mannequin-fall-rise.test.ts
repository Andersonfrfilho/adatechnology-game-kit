import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { createPlayerFallRise, createRiseView, fallRiseClipIdsOf, handedFallOf } from '../src/test-area/mannequin-fall-rise'

/**
 * The rooms' falls carry the body's handedness (owner, 2026-12-21: "uma perna depois a outra"): a knockout in the bout or in the room gets up one leg after the other, the leg of the strong side
 * ahead (the guard's lead: `L` orthodox, right-handed, the right leg ahead; `R` southpaw, left-handed, the left), and its clips are among those asked ahead.
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const ahead = (id: string, posture: string): boolean => pure.ground.groundAnimationsOf(MAN).find((a) => a.id === id)!.keys.some((k) => k.posture === posture)

describe('a knockout of a fighter gets up one leg after the other, its strong side ahead', () => {
  it.each([
    ['L', 'r', 'rise_lunge_m'],
    ['R', 'l', 'rise_lunge'],
  ] as const)('lead %s: the %s leg ahead', (lead, side, lunge) => {
    for (const direction of [[0, -1], [1, -0.2], [-1, -0.2]] as const) {
      const request: pure.FallRequest = { direction, cause: 'knockout', energy: 1 }
      const hand = pure.handednessOfLead(lead)
      const plan = pure.fallOf(MAN, handedFallOf(request, hand, 0.2), 0.37)!
      expect(plan.rise).toBe('one-leg')
      expect(plan.up).toMatch(new RegExp(`_tired_${side}(_wobble)?$`))
      expect(ahead(plan.up, lunge), plan.up).toBe(true)
      expect(fallRiseClipIdsOf(['knockout'], hand)).toContain(plan.up)
    }
  }, 120000)

  it('the player: rested, one leg after the other most times (about 4 in 5 over 200 seeds), tired always; a check can force the form and the wobble', () => {
    let tired = 0
    const rise = createPlayerFallRise({ handedness: () => 'right', tiredness: () => tired })
    const shove: pure.FallRequest = { direction: [0, -1], cause: 'shove', energy: 0.7 }
    const seeds = Array.from({ length: 200 }, (_, i) => pure.fallSeedOf(shove, `player#${i}`))
    const share = (): number => seeds.filter((seed) => rise.planOf(MAN, shove, seed)!.rise === 'one-leg').length / seeds.length
    const rested = share()
    expect(rested).toBeGreaterThan(0.72)
    expect(rested).toBeLessThan(0.88)
    tired = 1
    expect(share()).toBe(1)
    rise.set(null, false, 'firm')
    const firm = rise.planOf(MAN, shove, seeds[0])!
    expect(firm.rise).toBe('firm')
    expect(firm.up).not.toMatch(/_tired_/)
    expect(rise.clipIds()).toContain(firm.up)
    rise.set(1, true)
    const wobbling = rise.planOf(MAN, shove, 0.4)!
    expect(wobbling.up).toMatch(/_tired_r_wobble$/)
    expect(rise.clipIds()).toContain(wobbling.up)
  }, 120000)
})

describe('the view of the player as its body rolls over to get up', () => {
  const animation = pure.ground.groundAnimationsOf(MAN).find((a) => a.id === 'knockout_get_up_back')!
  const heading = pure.ground.endHeadingOf(animation)
  /** Plays the rise: the view's yaw, and the body's (its root set to the view's before each frame, as the room does). */
  const play = (thirdPerson: boolean): { view: number; bodies: number[]; steps: number[]; left: number } => {
    let yaw = 0
    const steps: number[] = []
    const rise = createRiseView(() => ({ thirdPerson, armed: false, turnBy: (_, by) => { yaw += by; steps.push(Math.abs(by)) } }))
    const bodies: number[] = []
    for (let t = 0; t < animation.duration; t += 1 / 60) bodies.push(yaw - rise.step(animation, t))
    return { view: yaw, bodies, steps, left: rise.end(animation) }
  }

  it('from its own eyes the view goes round with the body, with no jump, and ends where the body stands; the body itself stays where it lies', () => {
    expect(Math.abs(heading)).toBeCloseTo(Math.PI, 1)
    const { view, bodies, steps, left } = play(false)
    expect(view).toBeCloseTo(heading, 6)
    expect(left).toBeCloseTo(0, 6)
    expect(Math.max(...bodies.map(Math.abs))).toBeLessThan(1e-9)
    // half a turn in 1.2 s: 4.3 degrees a frame at the fastest
    expect((Math.max(...steps) * 180) / Math.PI).toBeLessThan(5)
  })

  it('from outside the camera stays and the whole turn is the body\'s', () => {
    const { view, left } = play(true)
    expect(view).toBe(0)
    expect(left).toBeCloseTo(heading, 6)
  })
})
