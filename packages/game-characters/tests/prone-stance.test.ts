import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/** The machine of the stance on the floor (owner, 2026-12-20): C once crouches, C twice lies face down, a run into it dives, lying it crawls, C again gets up. */
const TIMES: pure.ProneTimes = { lie: 2, rise: 4, riseToCrouch: 3 }
const FEET = { running: false, crouched: false } as const
const RUN = { running: true, crouched: false } as const

const make = (): pure.ProneStance => pure.createProneStance(() => TIMES)
const run = (stance: pure.ProneStance, seconds: number, moves = false, dt = 0.05): void => {
  for (let t = 0; t < seconds - 1e-9; t += dt) stance.step(dt, moves)
}

describe('the stance on the floor', () => {
  it('leaves one press of C to the room (the crouch) and takes the second within the double-tap time', () => {
    const stance = make()
    expect(stance.press(0, FEET)).toEqual({ swallow: false })
    expect(stance.state).toBe('up')
    expect(stance.press(0.25, FEET)).toEqual({ swallow: true })
    expect(stance.state).toBe('lying')
    expect(stance.diving).toBe(false)
  })

  it('does not take two presses further apart than the double-tap time', () => {
    const stance = make()
    stance.press(0, FEET)
    expect(stance.press(pure.PRONE_RULES.doubleTap + 0.05, FEET)).toEqual({ swallow: false })
    expect(stance.state).toBe('up')
    // and the late one starts a new pair: the third, soon after it, is the double
    expect(stance.press(pure.PRONE_RULES.doubleTap + 0.15, FEET)).toEqual({ swallow: true })
    expect(stance.state).toBe('lying')
  })

  it('lies down over the clip, then rests; the ground speed is zero until it lies', () => {
    const stance = make()
    stance.press(0, FEET)
    stance.press(0.1, FEET)
    expect(stance.speed).toBe(0)
    run(stance, 1.9)
    expect(stance.state).toBe('lying')
    run(stance, 0.2)
    expect(stance.state).toBe('prone')
    expect(stance.crawling).toBe(false)
  })

  it('crawls only lying, at the crawl speed (0.3 to 0.5 m/s), and stops crawling when the keys let go', () => {
    const stance = make()
    stance.press(0, FEET)
    stance.press(0.1, FEET)
    // the keys held while it goes down do not crawl it
    run(stance, 1.9, true)
    expect(stance.crawling).toBe(false)
    run(stance, 0.2, true)
    expect(stance.state).toBe('crawling')
    expect(stance.speed).toBeGreaterThanOrEqual(0.3)
    expect(stance.speed).toBeLessThanOrEqual(0.5)
    run(stance, 0.1, false)
    expect(stance.state).toBe('prone')
    expect(stance.speed).toBe(0)
  })

  it('never crawls on its feet: moving standing is the room\'s walk', () => {
    const stance = make()
    run(stance, 3, true)
    expect(stance.state).toBe('up')
    expect(stance.crawling).toBe(false)
    expect(stance.speed).toBeNull()
    expect(stance.active).toBe(false)
    // one press and moving: still the room's crouch walk
    stance.press(0, FEET)
    run(stance, 1, true)
    expect(stance.crawling).toBe(false)
  })

  it('gets up on C lying or crawling, through its time, and is on its feet after', () => {
    const stance = make()
    stance.press(0, FEET)
    stance.press(0.1, FEET)
    run(stance, 2.5, true)
    expect(stance.state).toBe('crawling')
    expect(stance.press(5, FEET)).toEqual({ swallow: true })
    expect(stance.state).toBe('rising')
    expect(stance.risesToCrouch).toBe(false)
    expect(stance.speed).toBe(0)
    run(stance, 3.9, true)
    expect(stance.state).toBe('rising')
    run(stance, 0.2, true)
    expect(stance.state).toBe('up')
    expect(stance.speed).toBeNull()
  })

  it('rises as far as the half crouch when the room has the body crouched (the first press of the pair latched it)', () => {
    const stance = make()
    stance.press(0, FEET)
    stance.press(0.1, FEET)
    run(stance, 2.1)
    stance.press(4, { running: false, crouched: true })
    expect(stance.risesToCrouch).toBe(true)
    run(stance, 3.1)
    expect(stance.state).toBe('up')
    expect(stance.risesToCrouch).toBe(false)
  })

  it('keeps a press made while going down or getting up from the room, and from the machine too', () => {
    const stance = make()
    stance.press(0, FEET)
    stance.press(0.1, FEET)
    expect(stance.press(0.5, FEET)).toEqual({ swallow: true })
    expect(stance.state).toBe('lying')
    run(stance, 2.1)
    stance.press(3, FEET)
    expect(stance.press(3.5, FEET)).toEqual({ swallow: true })
    expect(stance.state).toBe('rising')
  })

  it('dives when the double press comes running: faster than lying down, carrying the run into the floor', () => {
    const stance = make()
    stance.press(0, RUN)
    stance.press(0.2, RUN)
    expect(stance.diving).toBe(true)
    expect(stance.speed).toBeGreaterThan(2.5)
    const early = stance.speed!
    run(stance, 0.5)
    expect(stance.speed!).toBeLessThan(early)
    // the dive ends in TIMES.lie / diveRate seconds, lying
    run(stance, TIMES.lie / pure.PRONE_RULES.diveRate - 0.5 + 0.1)
    expect(stance.state).toBe('prone')
    expect(stance.diving).toBe(false)
    expect(stance.speed).toBe(0)
  })

  it('dives when either press of the pair came running', () => {
    const stance = make()
    stance.press(0, RUN)
    stance.press(0.2, FEET)
    expect(stance.diving).toBe(true)
  })

  it('takes a fall the caller played as lying, and a reset puts the body back on its feet', () => {
    const stance = make()
    stance.lie()
    expect(stance.state).toBe('prone')
    expect(stance.active).toBe(true)
    stance.step(0.1, true)
    expect(stance.state).toBe('crawling')
    stance.reset()
    expect(stance.state).toBe('up')
  })
})

const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))

describe('the falls that end lying', () => {
  it('are the face-first ones: a shove from behind; a sweep (on the back or a side, owner 2026-12-21), the seat, the back and the sides get up by their own clips', () => {
    const sweep = pure.fallOf(MAN, { direction: [0, 1], cause: 'sweep', energy: 1 }, undefined, 'complete')!
    expect(pure.fallEndsProne(sweep)).toBeNull()
    // a shove from behind all the way down ends on the belly; caught on the hands and knees (partial) it gets straight up
    expect(pure.fallEndsProne({ down: pure.SHOVE_CLIPS.forward.down })).toEqual({ from: null })
    expect(pure.fallEndsProne({ down: pure.PARTIAL_CLIPS.down, partial: true })).toBeNull()
    for (const clips of [pure.SHOVE_CLIPS.back, pure.SHOVE_CLIPS.flat, pure.SHOVE_CLIPS.left, pure.SHOVE_CLIPS.right, pure.KNOCKOUT_CLIPS.back, pure.KNOCKOUT_CLIPS.left]) {
      expect(pure.fallEndsProne(clips)).toBeNull()
    }
  })
})
