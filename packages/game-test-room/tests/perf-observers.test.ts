import { describe, expect, it } from 'vitest'

import { createLog } from '../src/log'
import { observePerf } from '../src/perf-observers'

type Callback = (list: { getEntries(): PerformanceEntry[] }) => void

/** A PerformanceObserver stand-in: every instance is kept so the test can hand it entries. */
function fakeObserver() {
  const made: Array<{ type: string; callback: Callback; connected: boolean }> = []
  class Fake {
    static supportedEntryTypes = ['longtask', 'long-animation-frame']
    private record: { type: string; callback: Callback; connected: boolean } | undefined
    constructor(private readonly callback: Callback) {}
    observe(init: { type: string }): void {
      this.record = { type: init.type, callback: this.callback, connected: true }
      made.push(this.record)
    }
    disconnect(): void {
      if (this.record) this.record.connected = false
    }
  }
  const feed = (type: string, entries: object[]): void => {
    for (const m of made) if (m.type === type && m.connected) m.callback({ getEntries: () => entries as PerformanceEntry[] })
  }
  return { Observer: Fake as unknown as typeof PerformanceObserver, feed, made }
}

function setup() {
  const log = createLog()
  const win = new EventTarget()
  const canvas = new EventTarget()
  const fake = fakeObserver()
  const stop = observePerf({
    log, window: win as unknown as Window, canvas: canvas as unknown as HTMLCanvasElement, PerformanceObserver: fake.Observer,
    texts: { longTask: (v) => `long ${v.ms} ${v.where}`, error: (v) => `error ${v.message}`, rejection: (v) => `rejection ${v.message}`, contextLost: () => 'lost' },
  })
  return { log, win, canvas, fake, stop, perf: () => log.entries({ channel: 'perf' }) }
}

describe('the perf channel: what the browser reports (observePerf)', () => {
  it('logs long tasks and long animation frames with the scripts that ran, longest first', () => {
    const { fake, perf } = setup()
    fake.feed('longtask', [{ duration: 180, startTime: 1000 }])
    fake.feed('long-animation-frame', [{ duration: 4300, startTime: 2000, scripts: [
      { invoker: 'FrameRequestCallback', sourceFunctionName: 'tick', sourceURL: 'test-room.html', sourceCharPosition: 10, duration: 120 },
      { invoker: 'FrameRequestCallback', sourceFunctionName: 'stepWorld', sourceURL: 'test-room.html', sourceCharPosition: 99, duration: 4100 },
    ] }])
    const [task, frame] = perf()
    expect(task).toMatchObject({ type: 'long_task', data: { ms: 180 } })
    expect(frame).toMatchObject({ type: 'long_frame', data: { ms: 4300, scripts: [{ function: 'stepWorld', ms: 4100 }, { function: 'tick', ms: 120 }] } })
    expect(frame!.text).toBe('long 4300 FrameRequestCallback stepWorld')
  })

  it('logs page errors, unhandled rejections and a lost WebGL context', () => {
    const { win, canvas, perf } = setup()
    const error = new Event('error') as Event & { error?: unknown }
    error.error = new RangeError('too many bodies')
    win.dispatchEvent(error)
    const rejection = new Event('unhandledrejection') as Event & { reason?: unknown }
    rejection.reason = 'worker gone'
    win.dispatchEvent(rejection)
    canvas.dispatchEvent(new Event('webglcontextlost'))
    expect(perf().map((e) => e.type)).toEqual(['page_error', 'unhandled_rejection', 'webgl_context_lost'])
    expect(perf()[0]!.data).toMatchObject({ message: 'RangeError: too many bodies' })
    expect(perf()[1]!.text).toBe('rejection worker gone')
  })

  it('stops listening when stopped', () => {
    const { win, fake, stop, perf } = setup()
    stop()
    win.dispatchEvent(new Event('error'))
    fake.feed('longtask', [{ duration: 500, startTime: 0 }])
    expect(perf()).toHaveLength(0)
    expect(fake.made.every((m) => !m.connected)).toBe(true)
  })
})
