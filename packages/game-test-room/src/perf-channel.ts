import type { WritableLog } from './log'
import { createLogPersistence } from './log-persist'
import type { LogStore, PreviousSession, RoomLogBatch } from './log-persist'
import { createPerfRecorder } from './perf-log'
import type { PerfCounts } from './perf-log'
import { observePerf } from './perf-observers'

/** Where the room posts its log for the dev server to keep on disk and watch (tools/serve-room, `ROOM_LOG_PATH`). */
export const ROOM_LOG_PATH = '/__room-log'
const FLUSH_MS = 500

export interface PerfChannelOptions {
  readonly log: WritableLog
  readonly t: (key: string, vars?: Record<string, string | number>) => string
  readonly counts: () => PerfCounts
  /** The room's scheduler: its per-phase times and its per-system probe (left alone when a measuring tool already set one). */
  readonly scheduler: {
    systemProbe: { enter(id: string): void; leave(id: string): void } | undefined
    stats(): { readonly phaseMs: Readonly<Record<string, number>> }
    add(system: (ctx: { readonly scripted: boolean }) => void, options: { readonly phase: 'render'; readonly order: number; readonly id: string }): () => void
  }
  /** WebGL programs the renderer holds now (`renderer.info.programs.length`). */
  readonly programs?: () => number
  readonly canvas?: HTMLCanvasElement
}

/** The room's `perf` channel: frame times, slow frames by system, long tasks, errors, the log kept across a freeze, and the session that froze before. */
export interface PerfChannel {
  frameStart(): void
  frameEnd(): void
  /** A line for the host's shader warm-up (the scene's lights changed and every lit material is linked again): when, why, how long. */
  warmUp(event: { readonly phase: 'start'; readonly lights: string; readonly expected: string; readonly strays: readonly string[] } | { readonly phase: 'end'; readonly ms: number; readonly failed: boolean }): void
  /** The earlier session that never ended (the tab froze or was killed), for the panel's download button. */
  readonly previous: PreviousSession | undefined
  dispose(): void
}

/** What the room's counts are read from (the same sources as the bench's metrics, plus the physics world). */
export interface PerfCountSources {
  readonly destruction: { stats(): { fragments: number; particles: number; pieces: number; decals: number } }
  readonly fluids: { stats(): { particles: number; stains: number } }
  readonly effects: { stats(): { puffs: number; sparks: number; glows: number; chunks: number }; fires(): readonly unknown[] }
  readonly gl: unknown
  readonly physics?: { readonly bodyCount: number; readonly activeCount: number }
}

/** The room's counts now, for the `perf` lines. */
export function perfCountsOf(sources: PerfCountSources): PerfCounts {
  const destruction = sources.destruction.stats()
  const fluids = sources.fluids.stats()
  const effects = sources.effects.stats()
  const render = (sources.gl as { info?: { render?: { calls: number; triangles: number } } }).info?.render
  const memory = (globalThis.performance as { memory?: { usedJSHeapSize?: number } } | undefined)?.memory
  return {
    ...(sources.physics ? { bodies: sources.physics.bodyCount, activeBodies: sources.physics.activeCount } : {}),
    pieces: destruction.pieces,
    fragments: destruction.fragments,
    particles: destruction.particles + fluids.particles + effects.puffs + effects.sparks + effects.glows + effects.chunks,
    decals: destruction.decals + fluids.stains,
    fires: sources.effects.fires().length,
    ...(render ? { drawCalls: render.calls, triangles: render.triangles } : {}),
    ...(typeof memory?.usedJSHeapSize === 'number' ? { heapMB: Math.round(memory.usedJSHeapSize / 1048576) } : {}),
  }
}

const browserStorage = (): LogStore | undefined => {
  try {
    return globalThis.localStorage ?? undefined
  } catch {
    return undefined
  }
}

/** A batch past this many characters goes in parts: the server takes 2 MB a post, and a page leaving may send only 64 KB (`keepalive`). */
const MAX_POST_CHARS = 60_000

/** Splits the batch's lines into posts that fit, the heartbeat on each. */
const partsOf = (batch: RoomLogBatch): RoomLogBatch[] => {
  const parts: RoomLogBatch[] = []
  let lines: string[] = []
  let size = 0
  for (const line of batch.lines) {
    if (size + line.length > MAX_POST_CHARS && lines.length) {
      parts.push({ ...batch, lines, ended: false })
      lines = []
      size = 0
    }
    lines.push(line)
    size += line.length + 1
  }
  parts.push({ ...batch, lines })
  return parts
}

/**
 * Posts a batch to the room's server. False only when the server says it keeps no log (404) or the page is not served over http: a post that fails
 * on the way (the network, the server restarting) is lost, never the ones after it. Only the page's last batch asks to outlive the page (`keepalive`).
 */
const postBatch = async (batch: RoomLogBatch): Promise<boolean> => {
  if (typeof fetch !== 'function' || typeof location === 'undefined' || !location.protocol.startsWith('http')) return false
  for (const part of partsOf(batch)) {
    const response = await fetch(ROOM_LOG_PATH, { method: 'POST', body: JSON.stringify(part), keepalive: part.ended === true, headers: { 'Content-Type': 'application/json' } }).catch(() => undefined)
    if (response?.status === 404) return false
  }
  return true
}

export function createPerfChannel(options: PerfChannelOptions): PerfChannel {
  const { log, t } = options
  const recorder = createPerfRecorder({
    log,
    counts: options.counts,
    phases: () => options.scheduler.stats().phaseMs,
    ...(options.programs ? { programs: options.programs } : {}),
    texts: {
      second: (v) => t('perf.second', v),
      slowFrame: (v) => t('perf.slow_frame', v),
    },
  })
  if (!options.scheduler.systemProbe) options.scheduler.systemProbe = recorder.probe
  const stopObservers = observePerf({
    log,
    ...(typeof window === 'undefined' ? {} : { window }),
    ...(options.canvas ? { canvas: options.canvas } : {}),
    ...(typeof PerformanceObserver === 'undefined' ? {} : { PerformanceObserver }),
    texts: {
      longTask: (v) => t(v.where ? 'perf.long_task_where' : 'perf.long_task', v),
      error: (v) => t('perf.page_error', v),
      rejection: (v) => t('perf.unhandled_rejection', v),
      contextLost: () => t('perf.context_lost'),
    },
  })
  const session = `room-${new Date().toISOString().replace(/[:.]/g, '-')}-${Math.floor(Math.random() * 1e6)}`
  const storage = browserStorage()
  const persistence = createLogPersistence({
    log, session, heartbeat: recorder.heartbeat,
    ...(storage ? { storage } : {}),
    post: postBatch,
    visible: () => typeof document === 'undefined' || document.visibilityState === 'visible',
  })
  const previous = persistence.previous()
  // the session's own lines wait for the first frame the page's loop draws: a room stepped by a script (a test, a scenario) keeps the log it always had
  let announced = false
  const announce = (): void => {
    announced = true
    if (previous) {
      const beat = previous.heartbeat
      log.add({
        channel: 'perf', type: 'previous_session',
        text: t('perf.previous_session', { frame: beat?.frame ?? 0, ms: (beat?.workMs ?? 0).toFixed(0) }),
        data: { session: previous.session, heartbeat: beat },
      })
    }
    log.add({ channel: 'perf', type: 'session', text: t('perf.session', { session, path: ROOM_LOG_PATH }), data: { session } })
  }
  const onLeave = (): void => {
    recorder.flushSecond()
    persistence.end()
  }
  if (typeof window !== 'undefined') window.addEventListener('pagehide', onLeave)
  let lastFlush = 0
  // the frame ends after the last system of the render phase, the draw included: its time and the programs it linked are the frame's
  const FRAME_END_ORDER = 1_000_000
  // only the page's own loop opens a frame (`frameStart` from its onFrame): a room stepped by a script never writes these lines
  let frameOpen = false
  const endFrame = (): void => {
    if (!frameOpen) return
    frameOpen = false
    if (!announced) announce()
    recorder.frameEnd()
    const at = recorder.heartbeat().at
    if (at - lastFlush < FLUSH_MS) return
    lastFlush = at
    persistence.flush()
  }
  const removeEnd = options.scheduler.add((ctx) => {
    if (!ctx.scripted) endFrame()
  }, { phase: 'render', order: FRAME_END_ORDER, id: 'room.perf-frame-end' })
  return {
    frameStart() {
      frameOpen = true
      recorder.frameStart()
    },
    frameEnd: endFrame,
    warmUp(event) {
      if (event.phase === 'start') {
        log.add({ channel: 'perf', type: 'shader_warmup', text: t('perf.warmup_start', { lights: event.lights, expected: event.expected }), data: { ...event } })
        return
      }
      log.add({ channel: 'perf', type: 'shader_warmup_end', text: t('perf.warmup_end', { ms: event.ms.toFixed(0) }), data: { ...event, ms: Math.round(event.ms) } })
    },
    previous,
    dispose() {
      stopObservers()
      removeEnd()
      if (options.scheduler.systemProbe === recorder.probe) options.scheduler.systemProbe = undefined
      if (typeof window !== 'undefined') window.removeEventListener('pagehide', onLeave)
      onLeave()
    },
  }
}
