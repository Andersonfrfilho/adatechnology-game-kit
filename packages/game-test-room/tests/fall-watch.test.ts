import { describe, expect, it } from 'vitest'

import { FALL_WATCH_DEPTH, createFallWatch, describeFall } from '../src/fall-watch'
import type { FallReport } from '../src/fall-watch'
import { createInvariantLog } from '../src/invariant-log'
import { locales } from '../src/locale'
import { createLog } from '../src/log'

// the owner, 2026-11-29: after a gas bottle went off the player walked aside and fell under the floor for good, and no run could make it happen again; the watch makes
// the next fall tell its cause in the log the owner downloads
const fell: FallReport = {
  depth: 0.42,
  feet: [-14.2, -0.42, 27.9],
  floor: 0,
  supported: false,
  stance: 'standing',
  knocked: true,
  verticalSpeed: -3.1,
  step: 1 / 120,
  ground: null,
  tile: { kind: 'none', level: null, updatesAgo: null, dirty: false, pending: true },
  substeps: 6,
  droppedSeconds: 0.25,
}

/** The room's own words, `{name}` filled in. */
const translate = (key: string, vars: Record<string, string | number> = {}): string =>
  (locales['pt-BR'].text[key] ?? key).replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`))

describe('the watch on the player\'s feet', () => {
  it('tells once when the feet go past the depth under the floor, not while they are on it or just in a dent', () => {
    const watch = createFallWatch()
    expect(watch.shouldTell(0)).toBe(false)
    expect(watch.shouldTell(0.05)).toBe(false)
    expect(watch.shouldTell(FALL_WATCH_DEPTH)).toBe(false)
    expect(watch.shouldTell(FALL_WATCH_DEPTH + 0.01)).toBe(true)
    // still falling: told already
    expect(watch.shouldTell(3)).toBe(false)
    expect(watch.shouldTell(40)).toBe(false)
  })

  it('tells again after the feet were back near the floor (a respawn, a teleport)', () => {
    const watch = createFallWatch()
    expect(watch.shouldTell(1)).toBe(true)
    expect(watch.shouldTell(0)).toBe(false)
    expect(watch.shouldTell(1)).toBe(true)
  })

  it('the report says where, how deep, the tile under the feet, what they stood on, the stance and the frame', () => {
    expect(describeFall(fell)).toEqual({
      x: '-14.20', y: '-0.42', z: '27.90', depth: '0.42', floor: '0.00', tile: 'none', ground: 'none', stance: 'standing knocked', speed: '-3.10', step: '8.3', substeps: '6', dropped: '0.25',
    })
    expect(describeFall({ ...fell, tile: { kind: 'field', level: null, updatesAgo: 3, dirty: true, pending: true } }).tile).toBe('field 3 dirty pending')
    expect(describeFall({ ...fell, ground: { user: 12, normalY: 0.5, velocityY: -2 } }).ground).toBe('12 n0.50 v-2.00')
  })

  it('goes to the room log as a failed check the owner can download, in pt-BR', () => {
    const log = createLog()
    const invariants = createInvariantLog({ log, t: translate, destruction: { on: () => () => undefined }, subjectOf: () => undefined })
    invariants.playerFell(fell)
    const [entry] = log.entries({ channel: 'check', type: 'fail' })
    expect(entry?.data?.invariant).toBe('player_fell')
    expect(entry?.text).toContain('O jogador caiu 0.42 m abaixo do piso em x -14.20')
    expect(entry?.text).toContain('ladrilho do chão none')
  })
})
