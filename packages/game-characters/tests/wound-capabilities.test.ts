import { describe, expect, it } from 'vitest'

import { createCharacters, createWoundCapabilities, woundSeverityOf } from '../src'
import type { DamageCharacter, SegmentSide, WoundRegion } from '../src'

const LIGHT = 0.3, GRAVE = 0.8
const SIDES: readonly { readonly side: SegmentSide; readonly away: SegmentSide }[] = [{ side: 'L', away: 'R' }, { side: 'R', away: 'L' }]
const woundedAt = (...wounds: readonly (readonly [WoundRegion, number])[]) => {
  const body = createWoundCapabilities()
  for (const [region, severity] of wounds) body.wound(region, severity)
  return body
}
const HEALTHY = createWoundCapabilities().capabilities

describe('what a wounded body can still do', () => {
  it('a healthy body does everything', () => {
    expect(HEALTHY).toEqual({
      run: { isAllowed: true, speed: 1 },
      walk: { gait: 'normal', side: null, severity: 0, speed: 1 },
      hands: { L: { canHold: true, dropCount: 0, strength: 1 }, R: { canHold: true, dropCount: 0, strength: 1 } },
      arms: { L: { canRaise: true, aimShake: 0 }, R: { canRaise: true, aimShake: 0 } },
      reload: 'both',
      trunk: { bent: 0, hand: null },
      stagger: 0,
    })
  })

  describe.each(SIDES)('on the side $side', ({ side, away }) => {
    it.each(['thigh', 'shin', 'foot'] as const)('a light wound in the %s limps there and runs slower; a grave one drags the leg and does not run', (kind) => {
      const light = woundedAt([`${kind}${side}`, LIGHT]).capabilities
      expect(light.walk).toMatchObject({ gait: 'limp', side })
      expect(light.walk.severity).toBeCloseTo(0.5, 6)
      expect(light.run.isAllowed).toBe(true)
      expect(light.run.speed).toBeCloseTo(0.75, 6)
      expect(light.walk.speed).toBeCloseTo(0.85, 6)
      const grave = woundedAt([`${kind}${side}`, GRAVE]).capabilities
      expect(grave.walk).toEqual({ gait: 'drag', side, severity: 1, speed: 0.35 })
      expect(grave.run).toEqual({ isAllowed: false, speed: 0 })
    })

    it.each(['forearm', 'hand'] as const)('a light wound in the %s weakens the hold; a grave one drops what it has, once', (kind) => {
      const light = woundedAt([`${kind}${side}`, LIGHT]).capabilities
      expect(light.hands[side]).toMatchObject({ canHold: true, dropCount: 0 })
      expect(light.hands[side].strength).toBeCloseTo(0.75, 6)
      const body = woundedAt([`${kind}${side}`, GRAVE])
      expect(body.capabilities.hands[side]).toEqual({ canHold: false, dropCount: 1, strength: 0 })
      body.wound(`${kind}${side}`, GRAVE)
      expect(body.capabilities.hands[side].dropCount).toBe(1)
      expect(body.capabilities.hands[away]).toEqual(HEALTHY.hands[away])
      expect(body.capabilities.reload).toBe('oneHanded')
    })

    it('a light wound in the upper arm shakes the aim; a grave one leaves the weapon to the other hand', () => {
      const light = woundedAt([`upperArm${side}`, LIGHT]).capabilities
      expect(light.arms[side].canRaise).toBe(true)
      expect(light.arms[side].aimShake).toBeCloseTo(0.3, 6)
      expect(light.reload).toBe('both')
      const grave = woundedAt([`upperArm${side}`, GRAVE]).capabilities
      expect(grave.arms[side]).toEqual({ canRaise: false, aimShake: 1 })
      expect(grave.arms[away]).toEqual(HEALTHY.arms[away])
      expect(grave.reload).toBe('oneHanded')
    })

    it('a wound in the ribs walks bent, slower, the hand of that side on it, or the other when that one cannot', () => {
      const body = woundedAt([`ribs${side}`, LIGHT])
      const { trunk, walk, run } = body.capabilities
      expect(trunk).toEqual({ bent: 0.5, hand: side })
      expect(walk).toMatchObject({ gait: 'normal', side: null })
      expect(walk.speed).toBeCloseTo(0.8, 6)
      expect(run.speed).toBeCloseTo(0.75, 6)
      body.wound(`hand${side}`, GRAVE)
      expect(body.capabilities.trunk.hand).toBe(away)
      body.wound(`upperArm${away}`, GRAVE)
      expect(body.capabilities.trunk.hand).toBeNull()
      expect(body.capabilities.reload).toBe('none')
    })

    it('a lost leg crawls, a lost foot drags, a lost arm holds and raises nothing, and no time or treatment brings them back', () => {
      const lost = (segment: 'thigh' | 'shin' | 'foot' | 'upperArm') => {
        const body = createWoundCapabilities()
        body.lose(`${segment}${side}`)
        const before = structuredClone(body.capabilities)
        body.treat(`${segment}${side}`, 'splint')
        body.wound(`${segment}${side}`, LIGHT)
        body.step(1e6)
        expect(body.capabilities).toEqual(before)
        return before
      }
      expect(lost('thigh').walk).toMatchObject({ gait: 'crawl', side })
      expect(lost('shin').walk).toMatchObject({ gait: 'crawl', side })
      expect(lost('foot').walk).toMatchObject({ gait: 'drag', side })
      const arm = lost('upperArm')
      expect(arm.hands[side]).toEqual({ canHold: false, dropCount: 1, strength: 0 })
      expect(arm.arms[side].canRaise).toBe(false)
    })
  })

  it.each(['stomach', 'pelvis', 'torso'] as const)('a wound in the %s bends it, the right hand on it', (region) => {
    expect(woundedAt([region, GRAVE]).capabilities.trunk).toEqual({ bent: 1, hand: 'R' })
  })

  it('a wound in the chest alone changes nothing', () => {
    expect(woundedAt(['chest', GRAVE]).capabilities).toEqual(HEALTHY)
  })

  it.each(['head', 'jaw', 'neck'] as const)('a blow to the %s staggers for a time, longer the worse', (region) => {
    const light = woundedAt([region, LIGHT]), grave = woundedAt([region, 1])
    expect(grave.capabilities.stagger).toBe(3)
    expect(light.capabilities.stagger).toBeGreaterThan(0.6)
    expect(light.capabilities.stagger).toBeLessThan(3)
    grave.step(2)
    expect(grave.capabilities.stagger).toBeCloseTo(1, 6)
    grave.step(2)
    expect(grave.capabilities.stagger).toBe(0)
  })

  it('wounds combine: both legs grave crawl, a grave and a light drag the grave one slower, light ones add up', () => {
    expect(woundedAt(['thighL', GRAVE], ['footR', GRAVE]).capabilities).toMatchObject({ walk: { gait: 'crawl', speed: 0.2 }, run: { isAllowed: false } })
    const mixed = woundedAt(['thighL', LIGHT], ['shinR', GRAVE]).capabilities.walk
    expect(mixed).toMatchObject({ gait: 'drag', side: 'R' })
    expect(mixed.speed).toBeCloseTo(0.35 * 0.85, 6)
    expect(woundedAt(['thighL', LIGHT], ['thighR', 0.55]).capabilities.walk).toMatchObject({ gait: 'limp', side: 'R' })
    expect(woundedAt(['thighL', LIGHT], ['thighL', LIGHT]).capabilities.walk.gait).toBe('drag')
    const belly = woundedAt(['stomach', GRAVE], ['thighL', LIGHT]).capabilities
    expect(belly.walk.speed).toBeCloseTo(0.6 * 0.85, 6)
  })

  it('heals by steps, from dragging to limping to whole, faster with a splint; a new wound undoes it', () => {
    const secondsTo = (treatment: 'bandage' | 'splint' | null, gait: string): number => {
      const body = woundedAt(['shinL', GRAVE])
      if (treatment) body.treat('shinL', treatment)
      let seconds = 0
      while (body.capabilities.walk.gait !== gait && seconds < 1e5) {
        body.step(1)
        seconds++
      }
      return seconds
    }
    expect(secondsTo('splint', 'limp')).toBeLessThan(secondsTo('bandage', 'limp'))
    expect(secondsTo('bandage', 'limp')).toBeLessThan(secondsTo(null, 'limp'))
    expect(secondsTo(null, 'normal')).toBeLessThan(1e5)
    const body = woundedAt(['shinL', LIGHT])
    body.treat('shinL', 'splint')
    const before = body.capabilities.run.speed
    body.step(10)
    expect(body.capabilities.run.speed).toBeGreaterThan(before)
    body.wound('shinL', 0.05)
    const at = body.severityAt('shinL')
    body.step(10)
    expect(at - body.severityAt('shinL')).toBeCloseTo(body.rules.healing.none.light * 10, 9)
  })

  it('does not flicker at a threshold: a level once reached is left lower than it is entered', () => {
    const body = woundedAt(['handR', 0.6])
    const { grave } = body.rules
    let changes = 0
    let held = body.capabilities.hands.R.canHold
    // it heals a little and is touched again, over and over, right at the threshold
    for (let i = 0; i < 200; i++) {
      if (i % 2) body.wound('handR', 0.01)
      else body.step(0.01 / body.rules.healing.none.grave)
      if (body.capabilities.hands.R.canHold !== held) changes++
      held = body.capabilities.hands.R.canHold
    }
    expect(changes).toBe(0)
    while (body.severityAt('handR') > grave.leave) {
      expect(body.capabilities.hands.R.canHold).toBe(false)
      body.step(10)
    }
    expect(body.capabilities.hands.R.canHold).toBe(true)
  })

  it('keeps the limp and the hand on the trunk where they are until another place is worse by the margin', () => {
    const body = woundedAt(['thighL', 0.3], ['ribsL', 0.3])
    body.wound('thighR', 0.33)
    body.wound('ribsR', 0.35)
    expect(body.capabilities.walk.side).toBe('L')
    expect(body.capabilities.trunk.hand).toBe('L')
    body.wound('thighR', 0.2)
    body.wound('ribsR', 0.2)
    expect(body.capabilities.walk.side).toBe('R')
    expect(body.capabilities.trunk.hand).toBe('R')
  })

  it('is the same for the same wounds, keeps one object, ignores a wound of nothing and resets', () => {
    const play = () => {
      const body = woundedAt(['thighL', 0.5], ['handR', 0.4], ['head', 0.9])
      for (let i = 0; i < 300; i++) body.step(1 / 60)
      return body
    }
    const body = play()
    expect(body.capabilities).toEqual(play().capabilities)
    const same = body.capabilities, hand = same.hands.R
    body.wound('handR', NaN)
    body.wound('handR', 0)
    body.reset()
    expect(body.capabilities).toBe(same)
    expect(same.hands.R).toBe(hand)
    expect(same).toEqual(HEALTHY)
    expect(() => body.wound('tail' as WoundRegion, 1)).toThrow(/tail/)
  })

  it('takes the numbers of the game over its own, and leaves the others and the defaults alone', () => {
    const body = createWoundCapabilities({ rules: { grave: { enter: 0.95, leave: 0.9 }, leg: { limpRun: 0.1 }, sideMargin: 0.3 } })
    body.wound('thighL', GRAVE)
    expect(body.capabilities.walk.gait).toBe('limp')
    expect(body.capabilities.run.speed).toBeCloseTo(1 - 0.9 * (GRAVE / 0.95), 6)
    expect(body.rules.leg.dragWalk).toBe(0.35)
    expect(body.rules.sideMargin).toBe(0.3)
    expect(woundedAt(['thighL', GRAVE]).capabilities.walk.gait).toBe('drag')
  })
})

describe('blows that add up', () => {
  const punch = woundSeverityOf({ region: 'head', cause: 'blunt', energy: 70 })
  it('a punch to the head leaves nothing, the next ones stagger, longer as they add up and never past the longest', () => {
    const body = createWoundCapabilities()
    const { mostSeconds } = body.rules.head
    body.wound('head', punch)
    expect(body.capabilities.stagger).toBe(0)
    let before = 0
    for (let n = 0; n < 9; n++) {
      body.wound('head', punch)
      expect(body.capabilities.stagger).toBeGreaterThan(before === mostSeconds ? 0 : before)
      before = body.capabilities.stagger
    }
    expect(before).toBeLessThanOrEqual(mostSeconds)
  })

  it('a stagger asked for is never past the longest of a wound', () => {
    const body = createWoundCapabilities()
    body.stagger(1e6)
    expect(body.capabilities.stagger).toBe(body.rules.head.mostSeconds)
    body.stagger(Number.NaN)
    expect(body.capabilities.stagger).toBe(body.rules.head.mostSeconds)
  })

  it('a touch leaves the bandage on; a blow takes it off', () => {
    const healedIn = (amount: number): number => {
      const body = woundedAt(['thighL', 0.5])
      body.treat('thighL', 'bandage')
      if (amount > 0) body.wound('thighL', amount)
      const before = body.severityAt('thighL')
      body.step(20)
      return before - body.severityAt('thighL')
    }
    expect(healedIn(0.02)).toBeCloseTo(healedIn(0), 9)
    expect(healedIn(punch)).toBeLessThan(healedIn(0) * 0.5)
  })
})

describe('how bad a wound is', () => {
  const rules = createWoundCapabilities().rules
  it('a broken bone is grave and a chipped one light, whatever the cause', () => {
    for (const cause of ['bullet', 'cut', 'blunt'] as const) {
      expect(woundSeverityOf({ region: 'thighL', cause, energy: 100, bone: 'broken' })).toBeGreaterThanOrEqual(rules.grave.enter)
      expect(woundSeverityOf({ region: 'thighL', cause, energy: 100, bone: 'open' })).toBe(1)
    }
    const chipped = woundSeverityOf({ region: 'thighL', cause: 'bullet', energy: 100, bone: 'chipped' })
    expect(chipped).toBeGreaterThanOrEqual(rules.light.enter)
    expect(chipped).toBeLessThan(rules.grave.enter)
  })
  it('one bullet through flesh is light, through a hand or a foot grave; a light punch is nothing, a hard fall grave', () => {
    expect(woundSeverityOf({ region: 'thighL', cause: 'bullet', energy: 3000 })).toBeLessThan(rules.grave.enter)
    expect(woundSeverityOf({ region: 'handL', cause: 'bullet', energy: 60 })).toBeGreaterThanOrEqual(rules.grave.enter)
    expect(woundSeverityOf({ region: 'footR', cause: 'bullet', energy: 60 })).toBeGreaterThanOrEqual(rules.grave.enter)
    expect(woundSeverityOf({ region: 'handL', cause: 'blunt', energy: 40 })).toBeLessThan(rules.light.enter)
    expect(woundSeverityOf({ region: 'shinL', cause: 'blunt', energy: 500 })).toBe(1)
    expect(woundSeverityOf({ region: 'stomach', cause: 'cut', energy: 40 })).toBeGreaterThanOrEqual(rules.light.enter)
    expect(woundSeverityOf({ region: 'stomach', cause: 'cut', energy: 0 })).toBe(0)
  })
})

describe('the body of the damage model', () => {
  const kit = createCharacters({ damage: { spread: 0 } })
  const person = (spec: { readonly crawling?: boolean; readonly detail?: 'segments' | 'regions' } = {}) => kit.create({ seed: 1, kind: 'person', vitality: 1e4, ...spec })
  const blow = (body: DamageCharacter, part: string, points: number, type: 'blunt' | 'slash' = 'blunt') => body.hit({ type, point: [0, 1, 0], part, points })
  const read = (body: DamageCharacter) => {
    const wounds = createWoundCapabilities()
    wounds.readBody(body)
    return wounds
  }

  it.each(SIDES)('limps where that body limps, and drags a broken leg ($side)', ({ side }) => {
    const body = person()
    blow(body, `thigh${side}`, 40)
    expect(body.limping).toEqual([side])
    expect(read(body).capabilities.walk).toMatchObject({ gait: 'limp', side })
    blow(body, `thigh${side}`, 40)
    expect(body.segments.find(({ id }) => id === `thigh${side}`)!.status).toBe('broken')
    expect(body.state().body!.crawl).toBe(true)
    expect(read(body).capabilities.walk).toMatchObject({ gait: 'drag', side })
  })

  it('a severed arm and a severed leg are missing, both broken legs crawl, a crawler crawls', () => {
    const body = person()
    blow(body, 'forearmR', 500, 'slash')
    expect(read(body).capabilities.hands.R.canHold).toBe(false)
    expect(read(body).capabilities.arms.R.canRaise).toBe(true)
    blow(body, 'shinL', 500, 'slash')
    expect(read(body).capabilities.walk).toMatchObject({ gait: 'crawl', side: 'L' })
    const broken = person()
    for (const part of ['shinL', 'shinR']) {
      blow(broken, part, 40)
      blow(broken, part, 40)
    }
    expect(read(broken).capabilities.walk.gait).toBe('crawl')
    const crawler = person({ crawling: true })
    expect(read(crawler).capabilities.walk.gait).toBe('crawl')
    blow(crawler, 'shinL', 40)
    blow(crawler, 'shinL', 40)
    expect(read(crawler).capabilities.walk.gait).toBe('crawl')
  })

  it('takes its stun as a stagger', () => {
    const body = person()
    blow(body, 'torso', 60)
    expect(body.stunSeconds).toBeGreaterThan(0)
    expect(read(body).capabilities.stagger).toBeGreaterThanOrEqual(body.stunSeconds)
  })

  it('reads the crowd regions too', () => {
    const body = person({ detail: 'regions' })
    blow(body, 'legR', 70)
    expect(body.limping).toEqual(['R'])
    expect(read(body).capabilities.walk).toMatchObject({ gait: 'limp', side: 'R' })
    blow(body, 'armL', 60)
    expect(read(body).capabilities.arms.L.aimShake).toBeGreaterThan(0)
  })

  it('counts only what is new: read again it adds nothing, and what healed stays healed until the next hit', () => {
    const body = person()
    const wounds = createWoundCapabilities()
    blow(body, 'thighL', 60)
    wounds.readBody(body)
    const at = wounds.severityAt('thighL')
    wounds.readBody(body)
    expect(wounds.severityAt('thighL')).toBe(at)
    wounds.step(1e5)
    wounds.readBody(body)
    expect(wounds.capabilities.walk.gait).toBe('normal')
    blow(body, 'thighL', 40)
    wounds.readBody(body)
    expect(wounds.capabilities.walk.gait).toBe('drag')
  })
})
