import type { LogEntry, NewLogEntry, TestRoomLog } from './types'

export type NewEntry = NewLogEntry

/** The log the room writes to (a `TestRoomLog` plus the write side). */
export interface WritableLog extends TestRoomLog {
  /** Called before every read, so pending work (the room batches events per frame) is flushed first. */
  setBeforeRead(fn: (() => void) | null): void
  setClock(fn: () => number): void
}

/** The per-frame performance lines: during a slow stretch they come every frame, and only the latest of them are kept. */
const FRAME_LINE_TYPES: ReadonlySet<string> = new Set(['slow_frame', 'long_frame', 'long_task', 'gc_pause'])
const MAX_FRAME_LINES = 5000

const pad = (n: number, w = 2): string => String(n).padStart(w, '0')

/** `00:03.21` style clock for the text export. */
export const formatTime = (t: number): string => {
  const m = Math.floor(t / 60)
  const s = t - m * 60
  return `${pad(m)}:${s.toFixed(2).padStart(5, '0')}`
}

/** Minimal shape of the `downloads` capability a claude.ai Artifact page gets from `claude.use('downloads')`. */
interface DownloadsApi {
  save(request: { filename: string; data: string }): Promise<unknown>
}

/** What the log dropped to stay bounded, ready for a text: how many per-frame performance lines, between which clock times, by type. */
export type LogTrimmed = {
  readonly lines: number
  readonly from: string
  readonly to: string
  readonly types: string
}

export interface LogOptions {
  /** Text of the `action` line written when the viewer declines (or fails) an export from an Artifact page. */
  exportCancelled?: () => string
  /** Text of the `log_trimmed` line at the head of the log, once older per-frame performance lines were dropped. */
  trimmed?: (trimmed: LogTrimmed) => string
}

const trimmedText = (v: LogTrimmed): string => `Log full: ${v.lines} older per-frame performance lines dropped (${v.from}–${v.to}): ${v.types}`

export function createLog(options: LogOptions = {}): WritableLog {
  // In a claude.ai Artifact the page cannot use <a download> / blob links: it asks the host for the `downloads` capability. The promise is
  // created once, never awaited here (`use` may take up to 10 s and resolve null); `download` awaits it when somebody actually exports.
  const host = (globalThis as { claude?: { use?: (name: string) => Promise<unknown> } }).claude
  let downloadsP: Promise<DownloadsApi | null> | null = null
  if (host && typeof host.use === 'function') {
    try {
      downloadsP = Promise.resolve(host.use('downloads')).then((d) => (d as DownloadsApi | null) ?? null, () => null)
    } catch {
      downloadsP = null
    }
  }
  let list: LogEntry[] = []
  let seq = 0
  let clock = (): number => 0
  let beforeRead: (() => void) | null = null
  const listeners = new Set<(entry: LogEntry, updated: boolean) => void>()
  const keyed = new Map<string, { entry: LogEntry; last: number; count: number }>()
  // the session's lines are all kept; only the per-frame performance lines are bounded, and the line at the head says what went
  let frameLines = 0
  let firstFrameLine = 0
  let notice: LogEntry | null = null
  let dropped: { lines: number; from: number; to: number; byType: Record<string, number> } | null = null

  const read = (): LogEntry[] => {
    beforeRead?.()
    return list
  }
  const emit = (e: LogEntry, updated: boolean): void => {
    for (const fn of listeners) {
      try {
        fn(e, updated)
      } catch {
        // a broken listener must not break the room
      }
    }
  }

  const add = (entry: NewEntry): LogEntry => {
    const { t, ...rest } = entry
    const e: LogEntry = { seq: seq++, t: Math.round((t ?? clock()) * 1000) / 1000, ...rest }
    list.push(e)
    emit(e, false)
    if (e.channel === 'perf' && FRAME_LINE_TYPES.has(e.type) && ++frameLines > MAX_FRAME_LINES) dropOldestFrameLine()
    return e
  }

  const dropOldestFrameLine = (): void => {
    for (let e = list[firstFrameLine]; e && !(e.channel === 'perf' && FRAME_LINE_TYPES.has(e.type)); e = list[++firstFrameLine]);
    const [gone] = list.splice(firstFrameLine, 1)
    if (!gone) return
    frameLines--
    if (!dropped) dropped = { lines: 0, from: gone.t, to: gone.t, byType: {} }
    dropped.lines++
    dropped.to = gone.t
    dropped.byType[gone.type] = (dropped.byType[gone.type] ?? 0) + 1
    const types = Object.entries(dropped.byType).map(([type, n]) => `${type} ×${n}`).join(', ')
    const text = (options.trimmed ?? trimmedText)({ lines: dropped.lines, from: formatTime(dropped.from), to: formatTime(dropped.to), types })
    const data = { lines: dropped.lines, from: dropped.from, to: dropped.to, byType: { ...dropped.byType } }
    if (notice) {
      notice.text = text
      notice.data = data
      emit(notice, true)
      return
    }
    // sequence -1: the line sits at the head, before every kept line, and is never "made since" a mark
    notice = { seq: -1, t: dropped.from, channel: 'perf', type: 'log_trimmed', text, data }
    list.unshift(notice)
    firstFrameLine++
    emit(notice, false)
  }

  const log: WritableLog = {
    add,
    coalesce(key, entry, windowS = 1) {
      const now = entry.t ?? clock()
      const k = keyed.get(key)
      if (k && now - k.last <= windowS && list.includes(k.entry)) {
        const { t: _t, ...rest } = entry
        k.count++
        Object.assign(k.entry, rest)
        k.entry.data = { ...(rest.data ?? {}), updates: k.count }
        k.last = now
        emit(k.entry, true)
        return k.entry
      }
      const e = add(entry)
      keyed.set(key, { entry: e, last: now, count: 1 })
      return e
    },
    setBeforeRead(fn) {
      beforeRead = fn
    },
    setClock(fn) {
      clock = fn
    },
    entries(filter) {
      const all = read()
      if (!filter) return all.slice()
      return all.filter(
        (e) =>
          (!filter.channel || e.channel === filter.channel) && (!filter.type || e.type === filter.type) && (!filter.objectId || e.objectId === filter.objectId),
      )
    },
    clear() {
      beforeRead?.()
      list = []
      keyed.clear()
      frameLines = 0
      firstFrameLine = 0
      notice = null
      dropped = null
    },
    toJSON: () => JSON.stringify(read(), null, 2),
    toNDJSON: () => read().map((e) => JSON.stringify(e)).join('\n') + (list.length ? '\n' : ''),
    toText: () => read().map((e) => `[${formatTime(e.t)}] ${e.channel.padEnd(6)} ${e.text}`).join('\n'),
    async download(format = 'ndjson') {
      const body = format === 'json' ? log.toJSON() : format === 'txt' ? log.toText() : log.toNDJSON()
      const downloads = downloadsP ? await downloadsP : null
      if (downloads) {
        // the Artifact allowlist has no `.ndjson`: it goes out as text
        const filename = format === 'ndjson' ? 'test-room-log.ndjson.txt' : `test-room-log.${format}`
        try {
          await downloads.save({ filename, data: body })
        } catch (err) {
          const code = (err as { code?: unknown } | null)?.code
          log.add({ channel: 'action', type: 'export_cancelled', text: options.exportCancelled?.() ?? 'export cancelled', data: { format, ...(typeof code === 'string' ? { code } : {}) } })
        }
        return
      }
      if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return
      const mime = format === 'json' ? 'application/json' : 'text/plain'
      const url = URL.createObjectURL(new Blob([body], { type: mime }))
      const a = document.createElement('a')
      a.href = url
      a.download = `test-room-log.${format}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    },
    summary() {
      const byType: Record<string, number> = {}
      const byMaterial: Record<string, number> = {}
      const objects = new Set<string>()
      let destroyed = 0
      for (const e of read()) {
        byType[e.type] = (byType[e.type] ?? 0) + 1
        if (e.material) byMaterial[e.material] = (byMaterial[e.material] ?? 0) + 1
        if (e.objectId) objects.add(e.objectId)
        if (e.type === 'destroyed') destroyed++
      }
      return { byType, byMaterial, objects: objects.size, destroyed }
    },
    on(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  }
  return log
}
