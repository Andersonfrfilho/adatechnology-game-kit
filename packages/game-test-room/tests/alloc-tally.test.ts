import { describe, expect, it } from 'vitest'

import { createLog } from '../src/log'
import { createPerfRecorder } from '../src/perf-log'

const READ_COST = 32

/** A recorder on a hand clock and a hand heap: every read of the heap costs READ_COST bytes, as Chrome's `performance.memory` does. */
function setup() {
  const clock = { ms: 0 }
  const heap = { used: 1_000_000 }
  const log = createLog()
  const recorder = createPerfRecorder({
    log, counts: () => ({ pieces: 0, fragments: 0, particles: 0, decals: 0, fires: 0 }), now: () => clock.ms,
    texts: { second: (v) => `${v.fps} fps`, slowFrame: (v) => `slow ${v.ms}` },
    heap: { read: () => (heap.used += READ_COST), readCostBytes: READ_COST },
  })
  /** One frame of `work` ms in which each system allocates its bytes (a negative number is a collection inside it). */
  const frame = (systems: Record<string, number>, work = 10): void => {
    const start = clock.ms
    recorder.frameStart()
    for (const [id, bytes] of Object.entries(systems)) {
      recorder.probe.enter(id)
      heap.used += bytes
      recorder.probe.leave(id)
    }
    clock.ms = start + work
    recorder.frameEnd()
    clock.ms = start + Math.max(work, 20)
  }
  const seconds = () => log.entries({ channel: 'perf', type: 'perf_second' }).map((entry) => entry.data as Record<string, unknown>)
  return { frame, seconds, heap, log }
}

describe('the perf channel: allocation per frame and per system (heap reader)', () => {
  it('a second line says the KB a frame allocates, without the bytes the reads themselves cost, and the systems that allocate most', () => {
    const { frame, seconds } = setup()
    for (let index = 0; index < 51; index++) frame({ 'room.simulate': 20 * 1024, 'room.render': 4 * 1024, 'room.input': 0 })
    const [second] = seconds()
    expect(second).toMatchObject({ allocKBAvg: 24, allocKBP95: 24, allocFrames: 50, gcs: 0 })
    expect(second?.allocTop).toEqual({ 'room.simulate': 20, 'room.render': 4, 'room.input': 0 })
  })

  it('a collection inside a frame leaves that frame out of the average and is counted', () => {
    const { frame, seconds } = setup()
    for (let index = 0; index < 51; index++) frame(index === 10 ? { 'room.simulate': -500_000 } : { 'room.simulate': 8 * 1024 })
    expect(seconds()[0]).toMatchObject({ allocKBAvg: 8, allocFrames: 49, gcs: 1 })
  })

  it('a collection between frames is counted too', () => {
    const { frame, seconds, heap } = setup()
    for (let index = 0; index < 51; index++) {
      frame({ 'room.simulate': 1024 })
      if (index === 5) heap.used -= 300_000
    }
    expect(seconds()[0]).toMatchObject({ gcs: 1, allocFrames: 50, allocKBAvg: 1 })
  })

  it('a slow frame says what its systems allocated', () => {
    const { frame, log } = setup()
    frame({ 'physics.step': 64 * 1024, 'room.present': 1024 }, 120)
    frame({})
    const slow = log.entries({ channel: 'perf', type: 'slow_frame' })
    expect(slow[0]?.data).toMatchObject({ allocKB: { 'physics.step': 64, 'room.present': 1 } })
  })

  it('without a heap reader the lines are as before', () => {
    const log = createLog()
    const clock = { ms: 0 }
    const recorder = createPerfRecorder({ log, counts: () => ({ pieces: 0, fragments: 0, particles: 0, decals: 0, fires: 0 }), now: () => clock.ms, texts: { second: () => '', slowFrame: () => '' } })
    for (let index = 0; index < 51; index++) {
      recorder.frameStart()
      clock.ms += 20
      recorder.frameEnd()
    }
    expect(log.entries({ channel: 'perf', type: 'perf_second' })[0]?.data).not.toHaveProperty('allocKBAvg')
  })
})

describe('the perf channel: a collection in a slow frame names what filled the heap (gc_pause)', () => {
  it('a slow frame a collection ran in is followed by a gc_pause line with the KB each system allocated since the collection before', () => {
    const { frame, log } = setup()
    for (let index = 0; index < 10; index++) frame({ 'smoke.confine': 300 * 1024, 'room.render': 10 * 1024 })
    // the heap drops in the middle of the frame: a collection ran, and the frame took 80 ms
    frame({ 'smoke.confine': 300 * 1024, 'physics.step': -8 * 1024 * 1024 }, 80)
    frame({ 'room.render': 1024 })
    const pauses = log.entries({ channel: 'perf', type: 'gc_pause' })
    expect(pauses).toHaveLength(1)
    const data = pauses[0]!.data as { allocatedSinceLastKB: Record<string, number>; workMs: number }
    expect(data.workMs).toBe(80)
    expect(Object.keys(data.allocatedSinceLastKB)[0]).toBe('smoke.confine')
    expect(data.allocatedSinceLastKB['smoke.confine']).toBeGreaterThanOrEqual(3000)
    expect(log.entries({ channel: 'perf', type: 'slow_frame' })[0]!.data).toMatchObject({ gc: true })
  })

  it('a quick frame a collection ran in writes no gc_pause line (collections are many; only the ones that cost a frame are named)', () => {
    const { frame, log } = setup()
    for (let index = 0; index < 5; index++) frame({ 'smoke.confine': 300 * 1024 })
    frame({ 'physics.step': -8 * 1024 * 1024 }, 10)
    frame({ 'room.render': 1024 })
    expect(log.entries({ channel: 'perf', type: 'gc_pause' })).toHaveLength(0)
  })
})
