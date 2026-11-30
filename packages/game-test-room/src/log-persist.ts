import type { PerfHeartbeat } from './perf-log'
import type { LogEntry } from './types'

/** The part of `Storage` (localStorage) the persistence uses. */
export type LogStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** What one flush sends to the room's server (`POST /__room-log`, tools/serve-room): new log lines and the heartbeat its watchdog reads. */
export interface RoomLogBatch {
  readonly session: string
  readonly lines: readonly string[]
  readonly heartbeat: PerfHeartbeat
  readonly visible: boolean
  readonly ended?: boolean
}

export interface LogPersistOptions {
  readonly log: { on(fn: (entry: LogEntry, updated: boolean) => void): () => void }
  readonly session: string
  readonly heartbeat: () => PerfHeartbeat
  readonly storage?: LogStore
  /** Sends a batch to the server; resolves false (or rejects) when there is no one to take it, and the persistence stops posting. */
  readonly post?: (batch: RoomLogBatch) => Promise<boolean>
  readonly visible?: () => boolean
  /** Bytes of log the storage keeps per session; the oldest chunks go first (default 3 MB). */
  readonly maxBytes?: number
}

/** A session that ended without saying so (the tab froze, crashed or was killed): its log as NDJSON and its last heartbeat. */
export interface PreviousSession {
  readonly session: string
  readonly ndjson: string
  readonly heartbeat: PerfHeartbeat | undefined
}

export interface LogPersistence {
  /** Writes what the log got since the last flush and the heartbeat; the room calls it from its frame, twice a second. */
  flush(): void
  /** The page is leaving: the last flush, marked ended. */
  end(): void
  /** The latest earlier session that never ended, if any. */
  previous(): PreviousSession | undefined
}

const PREFIX = 'test-room-log'
const SESSIONS_KEY = `${PREFIX}:sessions`
const KEEP_SESSIONS = 3
const MAX_BYTES = 3 * 1024 * 1024
const chunkKey = (session: string, index: number): string => `${PREFIX}:${session}:${index}`
const metaKey = (session: string): string => `${PREFIX}:${session}:meta`
const endKey = (session: string): string => `${PREFIX}:${session}:end`

interface SessionMeta {
  first: number
  next: number
  bytes: number[]
  heartbeat?: PerfHeartbeat
}

const parse = <T>(text: string | null): T | undefined => {
  if (!text) return undefined
  try {
    return JSON.parse(text) as T
  } catch {
    return undefined
  }
}

/**
 * Keeps the room's log where a frozen tab cannot take it away: every flush appends the new lines to the browser storage in small chunks (the oldest drop
 * past `maxBytes`) and posts them, with the heartbeat, to the room's server, which writes them to disk and notices when the heartbeats stop. A session that
 * never called `end` is offered on the next load (`previous`).
 */
export function createLogPersistence(options: LogPersistOptions): LogPersistence {
  const { storage, session } = options
  const maxBytes = options.maxBytes ?? MAX_BYTES
  const pending: string[] = []
  let posting = options.post !== undefined
  const meta: SessionMeta = { first: 0, next: 0, bytes: [] }
  options.log.on((entry) => void pending.push(JSON.stringify(entry)))

  const sessions = (): string[] => parse<string[]>(storage?.getItem(SESSIONS_KEY) ?? null) ?? []
  const forget = (old: string): void => {
    const oldMeta = parse<SessionMeta>(storage?.getItem(metaKey(old)) ?? null)
    if (oldMeta) for (let i = oldMeta.first; i < oldMeta.next; i++) storage?.removeItem(chunkKey(old, i))
    storage?.removeItem(metaKey(old))
    storage?.removeItem(endKey(old))
  }
  const earlier = sessions()
  const previousSessions = earlier.filter((s) => s !== session)
  // keep the last few sessions only: one is enough to read a freeze, the rest would fill the storage
  for (const old of previousSessions.slice(0, Math.max(0, previousSessions.length - KEEP_SESSIONS + 1))) forget(old)
  const kept = [...previousSessions.slice(-(KEEP_SESSIONS - 1)), session]
  safeSet(SESSIONS_KEY, JSON.stringify(kept))

  function safeSet(key: string, value: string): boolean {
    if (!storage) return false
    for (let tries = 0; tries < 3; tries++) {
      try {
        storage.setItem(key, value)
        return true
      } catch {
        // full: the oldest chunk of this session goes, then try again
        if (meta.first >= meta.next) return false
        storage.removeItem(chunkKey(session, meta.first))
        meta.bytes.shift()
        meta.first++
      }
    }
    return false
  }

  const store = (lines: readonly string[], heartbeat: PerfHeartbeat): void => {
    if (!storage) return
    if (lines.length) {
      const text = lines.join('\n') + '\n'
      if (safeSet(chunkKey(session, meta.next), text)) {
        meta.bytes.push(text.length)
        meta.next++
      }
      let total = meta.bytes.reduce((sum, n) => sum + n, 0)
      while (total > maxBytes && meta.first < meta.next - 1) {
        storage.removeItem(chunkKey(session, meta.first))
        total -= meta.bytes.shift() ?? 0
        meta.first++
      }
    }
    meta.heartbeat = heartbeat
    safeSet(metaKey(session), JSON.stringify(meta))
  }

  const send = (ended: boolean): void => {
    const lines = pending.splice(0, pending.length)
    const heartbeat = { ...options.heartbeat() }
    store(lines, heartbeat)
    if (!posting || !options.post) return
    const batch: RoomLogBatch = { session, lines, heartbeat, visible: options.visible?.() ?? true, ...(ended ? { ended } : {}) }
    options.post(batch).then((taken) => {
      if (!taken) posting = false
    }, () => {
      posting = false
    })
  }

  return {
    flush: () => send(false),
    end() {
      send(true)
      safeSet(endKey(session), '1')
    },
    previous() {
      if (!storage) return undefined
      for (const old of [...previousSessions].reverse()) {
        if (storage.getItem(endKey(old))) continue
        const oldMeta = parse<SessionMeta>(storage.getItem(metaKey(old)))
        if (!oldMeta) continue
        let ndjson = ''
        for (let i = oldMeta.first; i < oldMeta.next; i++) ndjson += storage.getItem(chunkKey(old, i)) ?? ''
        return { session: old, ndjson, heartbeat: oldMeta.heartbeat }
      }
      return undefined
    },
  }
}
