import { describe, expect, it } from 'vitest'

import { createLog } from '../src/log'
import { createPerfRecorder } from '../src/perf-log'
import type { PerfCounts } from '../src/perf-log'

const COUNTS: PerfCounts = { bodies: 120, activeBodies: 30, pieces: 55, fragments: 450, particles: 80, decals: 12, fires: 0, drawCalls: 180, triangles: 44816 }

/** A recorder on a hand clock: `frame(work, systems)` runs one frame of `work` ms in which each system takes its ms, then waits for the next 20 ms (50 fps). */
function setup() {
  const clock = { ms: 0 }
  const gpu = { programs: 40, phases: { fixedSimulate: 3, render: 4 } as Record<string, number> }
  const log = createLog()
  const recorder = createPerfRecorder({
    log, counts: () => COUNTS, now: () => clock.ms, phases: () => gpu.phases, programs: () => gpu.programs,
    texts: { second: (v) => `${v.fps} fps`, slowFrame: (v) => `slow ${v.ms} (${v.top})` },
  })
  const frame = (work: number, systems: Record<string, number> = {}): void => {
    const start = clock.ms
    recorder.frameStart()
    for (const [id, ms] of Object.entries(systems)) {
      recorder.probe.enter(id)
      clock.ms += ms
      recorder.probe.leave(id)
    }
    clock.ms = start + work
    recorder.frameEnd()
    clock.ms = start + Math.max(work, 20)
  }
  const perf = (type: string) => log.entries({ channel: 'perf', type })
  return { recorder, frame, perf, clock, gpu }
}

describe('the perf channel: frame times (createPerfRecorder)', () => {
  it('a smooth second is one summary line with its fps, average, p95, max and the counts, and no slow frame', () => {
    const { frame, perf } = setup()
    for (let i = 0; i < 51; i++) frame(8)
    const seconds = perf('perf_second')
    expect(seconds).toHaveLength(1)
    expect(seconds[0]!.data).toMatchObject({ frames: 50, fps: 50, avgMs: 8, p95Ms: 8, maxMs: 8, fragments: 450, bodies: 120, drawCalls: 180 })
    expect(perf('slow_frame')).toHaveLength(0)
  })

  it('a frozen frame is logged on its own with the systems that took its time, the phases and the counts', () => {
    const { frame, perf, recorder } = setup()
    frame(8)
    frame(4200, { 'physics.step': 3900, 'destruction.update': 250, 'room.present': 2 })
    // written at the start of the next frame, when the scheduler's phase times of the slow one are final
    expect(perf('slow_frame')).toHaveLength(0)
    frame(8)
    const slow = perf('slow_frame')
    expect(slow).toHaveLength(1)
    expect(slow[0]!.data).toMatchObject({ workMs: 4200, systems: { 'physics.step': 3900, 'destruction.update': 250, 'room.present': 2 }, phases: { fixedSimulate: 3, render: 4 }, fragments: 450 })
    expect(slow[0]!.text).toContain('physics.step 3900 ms')
    expect(recorder.heartbeat()).toMatchObject({ frame: 3, workMs: 8, counts: COUNTS })
  })

  it('a long gap between two quick frames (the page was held between them) is a slow frame too', () => {
    const { frame, perf, clock } = setup()
    frame(5)
    clock.ms += 900
    frame(5)
    frame(5)
    const slow = perf('slow_frame')
    expect(slow).toHaveLength(1)
    expect(slow[0]!.data).toMatchObject({ workMs: 5 })
    expect(slow[0]!.data!.gapMs as number).toBeGreaterThan(900)
  })

  it('a nested system is timed in itself and in what ran it; a leave that does not match the open system is ignored', () => {
    const { recorder, perf, clock } = setup()
    recorder.frameStart()
    recorder.probe.enter('outer')
    recorder.probe.enter('inner')
    clock.ms += 60
    recorder.probe.leave('stray')
    recorder.probe.leave('inner')
    clock.ms += 10
    recorder.probe.leave('outer')
    recorder.frameEnd()
    recorder.flushSecond()
    expect(perf('slow_frame')[0]!.data!.systems).toEqual({ outer: 70, inner: 60 })
  })

  it('a slow frame says how many WebGL programs it linked, and carries the phase times of that frame', () => {
    const { frame, perf, gpu, recorder, clock } = setup()
    frame(8)
    // the frame that draws a new weapon links 37 programs in its main pass
    recorder.frameStart()
    recorder.probe.enter('render.main')
    clock.ms += 3690
    gpu.programs = 77
    recorder.probe.leave('render.main')
    clock.ms += 10
    recorder.frameEnd()
    // the scheduler's phase times of that frame are known once it ended, and the next frame writes the line with them
    gpu.phases = { fixedSimulate: 1, render: 3695 }
    clock.ms += 20
    frame(8)
    expect(perf('slow_frame')[0]!.data).toMatchObject({ workMs: 3700, programsCompiled: 37, systems: { 'render.main': 3690 }, phases: { render: 3695 } })
  })
})
