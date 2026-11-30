import { mkdtempSync, readFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { ROOM_LOG_PATH, createRoomLogSink, createRoomServer } from '../src/index'

const batch = (extra: Record<string, unknown> = {}): string =>
  JSON.stringify({ session: 'room-1', lines: ['{"type":"shoot"}'], heartbeat: { frame: 1404, workMs: 12 }, visible: true, ...extra })

/** A sink on a hand clock writing to memory. */
function setup() {
  const clock = { ms: 0 }
  const files = new Map<string, string>()
  const sink = createRoomLogSink({ dir: '/logs', now: () => clock.ms, append: (file, text) => void files.set(file, (files.get(file) ?? '') + text) })
  const lines = (): Array<Record<string, unknown>> => (files.get(join('/logs', 'room-1.ndjson')) ?? '').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>)
  return { clock, sink, lines }
}

const listen = async (server: ReturnType<typeof createRoomServer>): Promise<number> => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return (server.address() as AddressInfo).port
}

describe('the room log on disk and the watchdog of a frozen tab (createRoomLogSink)', () => {
  it('appends the posted lines to the session file', () => {
    const { sink, lines } = setup()
    expect(sink.take(batch())).toBe(true)
    expect(sink.take(batch({ lines: ['{"type":"fracture"}'] }))).toBe(true)
    expect(lines().map((l) => l.type)).toEqual(['shoot', 'fracture'])
  })

  it('a visible page whose heartbeats stop gets main_thread_stalled lines with the last frame it finished, at 2, 4 and 8 s, then main_thread_resumed', () => {
    const { clock, sink, lines } = setup()
    sink.take(batch())
    for (clock.ms = 0; clock.ms <= 9000; clock.ms += 500) sink.watch()
    const stalls = lines().filter((l) => l.type === 'main_thread_stalled')
    expect(stalls.map((l) => l.stalledMs)).toEqual([2000, 4000, 8000])
    expect(stalls[0]).toMatchObject({ channel: 'perf', source: 'serve-room', lastHeartbeat: { frame: 1404 } })
    clock.ms = 9200
    sink.take(batch({ heartbeat: { frame: 1405, workMs: 9100 } }))
    expect(lines().at(-2)).toMatchObject({ type: 'main_thread_resumed', stalledMs: 9200, heartbeat: { frame: 1405 } })
  })

  it('a hidden page (the browser slows its timers) or an ended one is not a stall', () => {
    const { clock, sink, lines } = setup()
    sink.take(batch({ visible: false }))
    clock.ms = 10000
    sink.watch()
    sink.take(batch({ ended: true }))
    clock.ms = 20000
    sink.watch()
    expect(lines().some((l) => l.type === 'main_thread_stalled')).toBe(false)
  })

  it('refuses what is not a batch and a session name that could leave the folder', () => {
    const { sink } = setup()
    expect(sink.take('not json')).toBe(false)
    expect(sink.take(batch({ session: '../etc/passwd' }))).toBe(false)
    expect(sink.take(batch({ lines: [1] }))).toBe(false)
  })

  it('the server writes what the page posts on /__room-log to the session file in its folder', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'room-log-'))
    const server = createRoomServer({ root: dir, logSink: createRoomLogSink({ dir }) })
    const port = await listen(server)
    const posted = await fetch(`http://127.0.0.1:${port}${ROOM_LOG_PATH}`, { method: 'POST', body: batch() })
    const bad = await fetch(`http://127.0.0.1:${port}${ROOM_LOG_PATH}`, { method: 'POST', body: '{}' })
    server.close()
    expect(posted.status).toBe(204)
    expect(bad.status).toBe(400)
    expect(readFileSync(join(dir, 'room-1.ndjson'), 'utf8')).toBe('{"type":"shoot"}\n')
  })

  it('without a sink the path answers 404, so the page stops posting', async () => {
    const server = createRoomServer({ root: mkdtempSync(join(tmpdir(), 'room-log-')) })
    const port = await listen(server)
    const posted = await fetch(`http://127.0.0.1:${port}${ROOM_LOG_PATH}`, { method: 'POST', body: batch() })
    server.close()
    expect(posted.status).toBe(404)
  })
})
