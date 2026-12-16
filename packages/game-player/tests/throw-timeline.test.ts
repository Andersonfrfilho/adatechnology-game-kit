import { describe, expect, it } from 'vitest'

import { createThrowTimeline } from '../src'
import type { ThrowHand, ThrowRelease, ThrowTimeline, ThrowTimelineClip } from '../src'

/** The overhand clip of the design (Fleisig et al. 1995): prepare 0, arm 0.20, accelerate 0.45 (the charge waits at `hold`), release 0.55, follow-through to 0.90; the pin 0.10. */
const CLIP: ThrowTimelineClip = {
  duration: 0.9,
  events: [
    { t: 0, type: 'phase', data: { name: 'prepare' } },
    { t: 0.1, type: 'pin' },
    { t: 0.2, type: 'phase', data: { name: 'arm' } },
    { t: 0.45, type: 'hold' },
    { t: 0.45, type: 'phase', data: { name: 'accelerate' } },
    { t: 0.55, type: 'release' },
    { t: 0.55, type: 'phase', data: { name: 'release' } },
    { t: 0.6, type: 'phase', data: { name: 'follow' } },
  ],
}
const HAND: ThrowHand = { position: [0.2, 1.7, -0.3], quaternion: [0, 0, 0, 1], velocity: [0, 3, -4] }
/** A charge as `throwSpeedOf` makes it: a flick at once, growing with the time held. */
const speedOf = (held: number): number => 6 + 10 * Math.min(1, held / 0.9)

const run = (timeline: ThrowTimeline, seconds: number, dt: number, lit = true): ThrowRelease | null => {
  let found: ThrowRelease | null = null
  for (let t = 0; t < seconds - 1e-9; t += dt) found = timeline.step(dt, HAND, lit) ?? found
  return found
}

describe('throw timeline (TA.5.0): the clip says when it leaves the hand', () => {
  it.each([1 / 120, 1 / 60, 1 / 30])('released at the declared time whatever the step (dt %f), the held charge waiting at the armed position', (dt) => {
    const timeline = createThrowTimeline()
    timeline.begin({}, CLIP, 10, speedOf)
    expect(run(timeline, 3, dt)).toBeNull()
    expect(timeline.phase).toBe('hold')
    timeline.letGo(13)
    const release = run(timeline, 1, dt)!
    expect(release).not.toBeNull()
    // 3 s of the clock went by (10 to 13) with 0.45 s of them playing the clip: the charge waited from 10.45 to 13
    expect(release.held).toBeCloseTo(13 - 10.45, 6)
    expect(release.at).toBeCloseTo(13 + (0.55 - 0.45), 6)
  })

  it('the speed grows with the time held and goes along the hand’s movement', () => {
    const speeds = [0, 0.3, 0.9].map((hold) => {
      const timeline = createThrowTimeline()
      timeline.begin({}, CLIP, 0, speedOf)
      run(timeline, 0.45 + hold, 1 / 60)
      timeline.letGo(0.45 + hold)
      const release = run(timeline, 1, 1 / 60)!
      const [vx, vy, vz] = release.velocity
      expect(Math.hypot(vx, vy, vz)).toBeCloseTo(speedOf(release.held), 6)
      expect(vy / vz).toBeCloseTo(3 / -4, 6)
      return Math.hypot(vx, vy, vz)
    })
    expect(speeds[1]!).toBeGreaterThan(speeds[0]!)
    expect(speeds[2]!).toBeGreaterThan(speeds[1]!)
  })

  it('a hand that is not moving throws along its own forward', () => {
    const timeline = createThrowTimeline()
    timeline.begin({}, CLIP, 0, speedOf)
    timeline.letGo(0)
    let release: ThrowRelease | null = null
    for (let i = 0; i < 90; i++) release = timeline.step(1 / 60, { ...HAND, velocity: [0, 0, 0] }, true) ?? release
    expect(release!.velocity[2]).toBeCloseTo(-speedOf(0), 6)
  })

  it('the phases follow the clip and the pin is pulled before the release', () => {
    const timeline = createThrowTimeline()
    timeline.begin({ requires: ['pin'] }, CLIP, 0, speedOf)
    timeline.letGo(0)
    expect(timeline.phase).toBe('prepare')
    expect(timeline.pinPulled).toBe(false)
    run(timeline, 0.15, 1 / 60)
    expect(timeline.pinPulled).toBe(true)
    expect(timeline.phase).toBe('prepare')
    run(timeline, 0.1, 1 / 60)
    expect(timeline.phase).toBe('arm')
    run(timeline, 0.3, 1 / 60)
    expect(timeline.phase).toBe('release')
    run(timeline, 0.1, 1 / 60)
    expect(timeline.phase).toBe('follow')
    run(timeline, 1, 1 / 60)
    expect(timeline.phase).toBeNull()
  })

  it('a clip that does not pull the pin before the release is refused when the contract requires it', () => {
    const timeline = createThrowTimeline()
    const without: ThrowTimelineClip = { ...CLIP, events: CLIP.events!.filter((event) => event.type !== 'pin') }
    const late: ThrowTimelineClip = { ...CLIP, events: [...without.events!, { t: 0.7, type: 'pin' }] }
    expect(() => timeline.begin({ requires: ['pin'] }, without, 0, speedOf)).toThrow(/pin/)
    expect(() => timeline.begin({ requires: ['pin'] }, late, 0, speedOf)).toThrow(/pin/)
    expect(() => timeline.begin({}, without, 0, speedOf)).not.toThrow()
    expect(() => timeline.begin({}, { duration: 1 }, 0, speedOf)).toThrow(/release/)
  })

  it('a weapon that must be lit and is not does not leave the hand: the throw is aborted', () => {
    const timeline = createThrowTimeline()
    timeline.begin({ requires: ['lit'] }, CLIP, 0, speedOf)
    timeline.letGo(0)
    expect(run(timeline, 1, 1 / 60, false)).toBeNull()
    expect(timeline.phase).toBeNull()
    timeline.begin({ requires: ['lit'] }, CLIP, 0, speedOf)
    timeline.letGo(0)
    expect(run(timeline, 1, 1 / 60, true)).not.toBeNull()
  })

  it('leaves the hand once', () => {
    const timeline = createThrowTimeline()
    timeline.begin({}, CLIP, 0, speedOf)
    timeline.letGo(0)
    let count = 0
    for (let i = 0; i < 120; i++) if (timeline.step(1 / 60, HAND, true)) count++
    expect(count).toBe(1)
  })
})
