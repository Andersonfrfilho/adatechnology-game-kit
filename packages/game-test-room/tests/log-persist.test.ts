import { describe, expect, it } from 'vitest'

import { createLog } from '../src/log'
import { createLogPersistence } from '../src/log-persist'
import type { LogStore, RoomLogBatch } from '../src/log-persist'
import type { PerfHeartbeat } from '../src/perf-log'

/** A localStorage stand-in that can be made full. */
function memoryStore(limit = Infinity) {
  const map = new Map<string, string>()
  const size = (): number => [...map.values()].reduce((sum, v) => sum + v.length, 0)
  const store: LogStore = {
    getItem: (key) => map.get(key) ?? null,
    setItem(key, value) {
      const before = map.get(key)?.length ?? 0
      if (size() - before + value.length > limit) throw new Error('QuotaExceededError')
      map.set(key, value)
    },
    removeItem: (key) => void map.delete(key),
  }
  return { store, map, size }
}

const BEAT: PerfHeartbeat = { frame: 1404, at: 23900, workMs: 12, counts: { pieces: 55, fragments: 450, particles: 3, decals: 40, fires: 0 } }

function session(store: LogStore, id: string, post?: (batch: RoomLogBatch) => Promise<boolean>) {
  const log = createLog()
  const persistence = createLogPersistence({ log, session: id, heartbeat: () => BEAT, storage: store, ...(post ? { post } : {}) })
  return { log, persistence }
}

describe('the room log kept across a frozen tab (createLogPersistence)', () => {
  it('a session that froze (never ended) is offered on the next load with its lines and its last heartbeat', () => {
    const { store } = memoryStore()
    const first = session(store, 'a')
    first.log.add({ channel: 'event', type: 'fracture', text: 'Mesa de testes › wood_4: lascou em 12 pedaços' })
    first.persistence.flush()
    first.log.add({ channel: 'perf', type: 'slow_frame', text: 'Quadro lento: 4200 ms' })
    first.persistence.flush()
    // no end(): the tab froze
    const next = session(store, 'b')
    const previous = next.persistence.previous()
    expect(previous?.session).toBe('a')
    expect(previous?.heartbeat).toEqual(BEAT)
    expect(previous?.ndjson.trim().split('\n').map((line) => JSON.parse(line).type)).toEqual(['fracture', 'slow_frame'])
  })

  it('a session that ended normally is not offered', () => {
    const { store } = memoryStore()
    const first = session(store, 'a')
    first.log.add({ channel: 'action', type: 'shoot', text: 'tiro' })
    first.persistence.end()
    expect(session(store, 'b').persistence.previous()).toBeUndefined()
  })

  it('a full storage drops the oldest chunks of the session, never the newest', () => {
    const { store, size } = memoryStore(4000)
    const { log, persistence } = session(store, 'a')
    for (let i = 0; i < 40; i++) {
      log.add({ channel: 'event', type: `line${i}`, text: 'x'.repeat(200) })
      persistence.flush()
    }
    expect(size()).toBeLessThanOrEqual(4000)
    const kept = session(store, 'b').persistence.previous()?.ndjson.trim().split('\n').map((line) => JSON.parse(line).type) ?? []
    expect(kept.at(-1)).toBe('line39')
    expect(kept.length).toBeLessThan(40)
  })

  it('posts each batch with the heartbeat, and stops posting when the server keeps no log', async () => {
    const { store } = memoryStore()
    const batches: RoomLogBatch[] = []
    let answer = true
    const { log, persistence } = session(store, 'a', async (batch) => (batches.push(batch), answer))
    log.add({ channel: 'action', type: 'shoot', text: 'tiro' })
    persistence.flush()
    await Promise.resolve()
    expect(batches[0]).toMatchObject({ session: 'a', heartbeat: BEAT, visible: true })
    expect(JSON.parse(batches[0]!.lines[0]!).type).toBe('shoot')
    answer = false
    persistence.flush()
    await Promise.resolve()
    persistence.flush()
    expect(batches).toHaveLength(2)
  })
})
