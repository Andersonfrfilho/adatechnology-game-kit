/**
 * The test room's log on disk, and the watchdog that sees a frozen tab. The page posts its new log lines and a heartbeat twice a second (`POST /__room-log`,
 * game-test-room's `createLogPersistence`); this sink appends the lines to `<dir>/<session>.ndjson` and, when a visible page's heartbeats stop, writes
 * `main_thread_stalled` lines with how long it has been and the last frame it finished, then `main_thread_resumed` if it comes back. It runs in the server
 * process, outside the page, so it keeps writing while the page's main thread is stuck.
 */
import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

/** One batch as the page sends it (`RoomLogBatch` of game-test-room). */
export interface RoomLogPost {
  readonly session: string
  readonly lines: readonly string[]
  readonly heartbeat: Readonly<Record<string, unknown>>
  readonly visible: boolean
  readonly ended?: boolean
}

export interface RoomLogSinkOptions {
  readonly dir: string
  /** Wall clock in ms (default `Date.now`). */
  readonly now?: () => number
  /** Silence (ms) after which a visible page counts as stalled (default 2000). */
  readonly stallMs?: number
  /** Writes text to the end of a file (default `appendFileSync`, making the folder first); a test lends its own. */
  readonly append?: (file: string, text: string) => void
}

export interface RoomLogSink {
  /** Takes a posted body; false when it is not a batch. */
  take(body: string): boolean
  /** Checks every session's heartbeat; the server calls it every half second. */
  watch(): void
  fileOf(session: string): string
}

interface SessionState {
  lastBeat: number
  heartbeat: Readonly<Record<string, unknown>>
  visible: boolean
  ended: boolean
  stalled: boolean
  nextReport: number
}

const STALL_MS = 2000
const SAFE_SESSION = /^[\w.-]{1,80}$/

const isPost = (value: unknown): value is RoomLogPost => {
  if (typeof value !== 'object' || value === null) return false
  const post = value as Record<string, unknown>
  return typeof post.session === 'string' && SAFE_SESSION.test(post.session) && Array.isArray(post.lines) && post.lines.every((line) => typeof line === 'string')
    && typeof post.heartbeat === 'object' && post.heartbeat !== null && typeof post.visible === 'boolean'
}

export function createRoomLogSink(options: RoomLogSinkOptions): RoomLogSink {
  const now = options.now ?? Date.now
  const stallMs = options.stallMs ?? STALL_MS
  let madeDir = false
  const append = options.append ?? ((file: string, text: string): void => {
    if (!madeDir) mkdirSync(options.dir, { recursive: true })
    madeDir = true
    appendFileSync(file, text)
  })
  const sessions = new Map<string, SessionState>()
  const fileOf = (session: string): string => join(options.dir, `${session}.ndjson`)
  const write = (session: string, lines: readonly string[]): void => {
    if (lines.length) append(fileOf(session), lines.join('\n') + '\n')
  }
  const line = (type: string, data: Record<string, unknown>): string => JSON.stringify({ channel: 'perf', type, source: 'serve-room', at: new Date(now()).toISOString(), ...data })

  return {
    take(body) {
      let parsed: unknown
      try {
        parsed = JSON.parse(body)
      } catch {
        return false
      }
      if (!isPost(parsed)) return false
      const at = now()
      const state = sessions.get(parsed.session)
      const out = [...parsed.lines]
      if (state?.stalled) out.unshift(line('main_thread_resumed', { stalledMs: at - state.lastBeat, heartbeat: parsed.heartbeat }))
      write(parsed.session, out)
      sessions.set(parsed.session, { lastBeat: at, heartbeat: parsed.heartbeat, visible: parsed.visible, ended: parsed.ended === true, stalled: false, nextReport: 0 })
      return true
    },
    watch() {
      const at = now()
      for (const [session, state] of sessions) {
        if (state.ended || !state.visible) continue
        const silent = at - state.lastBeat
        if (silent < stallMs || at < state.nextReport) continue
        state.stalled = true
        write(session, [line('main_thread_stalled', { stalledMs: silent, lastHeartbeat: state.heartbeat })])
        // reported at 2, 4, 8, 16... s of silence: a long freeze leaves a few lines, not one per check
        state.nextReport = state.lastBeat + silent * 2
      }
    },
    fileOf,
  }
}
