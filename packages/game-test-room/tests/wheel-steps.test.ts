import { describe, expect, it } from 'vitest'
import { createWheelState, wheelDeltaPx, wheelStep } from '../src/wheel-steps'
import { createLog } from '../src/log'

describe('wheelStep', () => {
  it('a Chromium/Linux notch (53 px) is one step at once', () => {
    expect(wheelStep(createWheelState(), wheelDeltaPx(53, 0), 1000)).toBe(1)
    expect(wheelStep(createWheelState(), -53, 1000)).toBe(-1)
  })
  it('a Firefox line notch (3 lines) is one step at once', () => {
    expect(wheelStep(createWheelState(), wheelDeltaPx(3, 1), 1000)).toBe(1)
  })
  it('a smooth touchpad gesture (30 events of 3 px over 300 ms) changes one or two weapons, not thirty', () => {
    const s = createWheelState()
    let steps = 0
    for (let i = 0; i < 30; i++) steps += Math.abs(wheelStep(s, 3, 1000 + i * 10))
    expect(steps).toBeGreaterThanOrEqual(1)
    expect(steps).toBeLessThanOrEqual(2)
  })
  it('never steps twice inside the minimum gap, however large the deltas', () => {
    const s = createWheelState()
    expect(wheelStep(s, 300, 1000)).toBe(1)
    expect(wheelStep(s, 300, 1050)).toBe(0)
    expect(wheelStep(s, 300, 1130)).toBe(1)
  })
  it('a direction change drops what was gathered the other way', () => {
    const s = createWheelState()
    expect(wheelStep(s, 30, 1000)).toBe(0)
    expect(wheelStep(s, -30, 1010)).toBe(0)
    expect(wheelStep(s, -30, 1020)).toBe(-1)
  })
  it('forgets what was gathered after 300 ms without events', () => {
    const s = createWheelState()
    expect(wheelStep(s, 30, 1000)).toBe(0)
    expect(wheelStep(s, 30, 1400)).toBe(0)
  })
  it('normalises lines and pages to pixels', () => {
    expect(wheelDeltaPx(3, 1)).toBe(48)
    expect(wheelDeltaPx(1, 2)).toBe(400)
    expect(wheelDeltaPx(7, 0)).toBe(7)
  })
})

describe('tool log line', () => {
  it('a quick run of weapon changes is one line holding the last one', () => {
    const log = createLog({ exportCancelled: () => '', trimmed: () => '' })
    let now = 0
    log.setClock(() => now)
    for (const w of ['a', 'b', 'c', 'd']) {
      log.coalesce('tool', { channel: 'action', type: 'tool', text: `Equipped ${w}`, data: { weapon: w } }, 1)
      now += 0.12
    }
    const lines = log.entries({ type: 'tool' })
    expect(lines).toHaveLength(1)
    expect(lines[0].text).toBe('Equipped d')
  })
})
