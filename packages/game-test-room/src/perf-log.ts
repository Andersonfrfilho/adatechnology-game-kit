import type { HeapReader } from '@adatechnology/game-runtime'

import { createAllocTally } from './alloc-tally'
import type { WorkTally } from './work-tally'
import type { NewLogEntry } from './types'

/** What the room holds now, logged with every second's summary and every slow frame. Undefined: not measurable here. */
export interface PerfCounts {
  readonly bodies?: number
  readonly activeBodies?: number
  readonly pieces: number
  readonly fragments: number
  readonly particles: number
  readonly decals: number
  readonly fires: number
  readonly drawCalls?: number
  readonly triangles?: number
  readonly heapMB?: number
  /** WebGL programs the renderer holds (`renderer.info.programs`): a jump is a burst of shader compiles. */
  readonly programs?: number
  /** The GPU drawing the page (`GpuInfo.name`), on every line so a freeze says what it ran on. */
  readonly gpu?: string
}

/** The last frame the room finished: what a watchdog reports when the main thread stops answering. */
export interface PerfHeartbeat {
  readonly frame: number
  /** Wall time (`performance.now()`, ms) when the frame ended, and how long its work took. */
  readonly at: number
  readonly workMs: number
  /** The counts of the last summary or slow frame. */
  readonly counts: PerfCounts | undefined
}

export interface PerfTexts {
  second(values: { fps: number; avg: string; p95: string; max: string }): string
  slowFrame(values: { ms: string; gap: string; top: string }): string
  /** A slow frame a garbage collection ran in, and the systems whose allocations filled the heap it collected. */
  gcPause?(values: { ms: string; top: string }): string
}

export interface PerfRecorderOptions {
  readonly log: { add(entry: NewLogEntry): unknown }
  readonly counts: () => PerfCounts
  /** Milliseconds per phase of the last finished frame (the scheduler's `stats().phaseMs`): read at the start of the next one, when it is final. */
  readonly phases?: () => Readonly<Record<string, number>>
  /** WebGL programs held now; a slow frame says how many it compiled. */
  readonly programs?: () => number
  readonly texts: PerfTexts
  readonly now?: () => number
  /** A frame whose work passes this (ms), or whose gap to the last one passes twice it, is logged on its own with its systems. Default 50. */
  readonly slowFrameMs?: number
  /**
   * A precise heap reader (`preciseHeapReader` of `game-runtime`): with it every second's line also says the KB a frame allocates (average and p95), the collections
   * seen and the systems that allocate most, and a slow frame says what its systems allocated. Reading the heap costs time: hosts give it only to measure.
   */
  readonly heap?: HeapReader
  /**
   * The work counted per system (`createWorkTally`, with its counters put on the world, the physics and three.js by `countWork`): with it every second's line
   * says the rays and queries a frame asks for and the systems that ask most, and a slow frame what its systems asked for. Hosts give it only to measure.
   */
  readonly work?: WorkTally
}

/** The frame-time side of the `perf` channel: a summary per second, every slow frame with what took its time, and the heartbeat. */
export interface PerfRecorder {
  /** Start of a frame: the room's loop calls it before anything runs. */
  frameStart(): void
  /** End of a frame, after the render. */
  frameEnd(): void
  /** Times each system of the frame (`Scheduler.systemProbe`); only slow frames log them. */
  readonly probe: { enter(id: string): void; leave(id: string): void }
  heartbeat(): PerfHeartbeat
  /** Logs the open second now (a page leaving, a test). */
  flushSecond(): void
}

const SLOW_FRAME_MS = 50
const SECOND_MS = 1000
const MAX_FRAMES_PER_SECOND = 512
const MAX_DEPTH = 64
const TOP_SYSTEMS = 8
const round1 = (value: number): number => Math.round(value * 10) / 10

/** The p95 of the first `count` values (sorted in place: the buffer is the second's and is refilled after). */
const p95Of = (values: Float64Array, count: number): number => {
  if (count === 0) return 0
  const view = values.subarray(0, count).sort()
  return view[Math.min(count - 1, Math.floor(count * 0.95))] ?? 0
}

export function createPerfRecorder(options: PerfRecorderOptions): PerfRecorder {
  const now = options.now ?? (() => performance.now())
  const slowMs = options.slowFrameMs ?? SLOW_FRAME_MS
  const works = new Float64Array(MAX_FRAMES_PER_SECOND)
  const alloc = options.heap ? createAllocTally(options.heap) : undefined
  const counted = options.work
  const systemMs = new Map<string, number>()
  // the systems open now (a system may run another): ids and start times, kept without allocating per frame
  const openIds: string[] = new Array<string>(MAX_DEPTH).fill('')
  const openAt = new Float64Array(MAX_DEPTH)
  let depth = 0
  let frames = 0
  let secondStart = -1
  let maxWork = 0
  let sumWork = 0
  let frameStartAt = -1
  let lastStartAt = -1
  const beat: { frame: number; at: number; workMs: number; counts: PerfCounts | undefined } = { frame: 0, at: 0, workMs: 0, counts: undefined }

  const flushSecond = (): void => {
    writeSlow()
    if (frames === 0) return
    const span = Math.max(1, now() - secondStart)
    const fps = Math.round((frames * SECOND_MS) / span)
    const avg = sumWork / frames
    const p95 = p95Of(works, Math.min(frames, MAX_FRAMES_PER_SECOND))
    const counts = options.counts()
    const allocSecond = alloc?.takeSecond()
    const workSecond = counted?.takeSecond()
    options.log.add({
      channel: 'perf', type: 'perf_second',
      text: options.texts.second({ fps, avg: avg.toFixed(1), p95: p95.toFixed(1), max: maxWork.toFixed(1) }),
      data: { frames, fps, avgMs: round1(avg), p95Ms: round1(p95), maxMs: round1(maxWork), ...counts, ...allocSecond, ...workSecond },
    })
    beat.counts = counts
    frames = 0
    sumWork = 0
    maxWork = 0
  }

  // a slow frame is written at the start of the next one: only then are the scheduler's phase times of that frame final
  let pendingSlow:
    | {
        work: number
        gap: number
        frame: number
        top: Array<[string, number]>
        programsCompiled: number
        allocKB: Readonly<Record<string, number>> | undefined
        asked: Readonly<Record<string, unknown>> | undefined
        collectedKB: Readonly<Record<string, number>> | undefined
      }
    | undefined
  let programsAtStart = 0
  const writeSlow = (): void => {
    if (!pendingSlow) return
    const { work, gap, frame, top, programsCompiled, allocKB, asked, collectedKB } = pendingSlow
    pendingSlow = undefined
    const counts = options.counts()
    options.log.add({
      channel: 'perf', type: 'slow_frame',
      text: options.texts.slowFrame({ ms: work.toFixed(0), gap: gap.toFixed(0), top: top.slice(0, 3).map(([id, ms]) => `${id} ${ms.toFixed(0)} ms`).join(', ') }),
      data: { frame, workMs: round1(work), gapMs: round1(gap), systems: Object.fromEntries(top.map(([id, ms]) => [id, round1(ms)])), phases: options.phases?.() ?? {}, programsCompiled, ...counts, ...(allocKB ? { allocKB } : {}), ...(asked ? { work: asked } : {}), ...(collectedKB ? { gc: true } : {}) },
    })
    // a collection in a slow frame: the systems that allocated since the one before are what it had to collect
    if (collectedKB) {
      const named = Object.entries(collectedKB).slice(0, 3).map(([id, kb]) => `${id} ${kb} KB`).join(', ')
      options.log.add({
        channel: 'perf', type: 'gc_pause',
        text: options.texts.gcPause?.({ ms: work.toFixed(0), top: named || '-' }) ?? `GC in a slow frame (${work.toFixed(0)} ms): ${named || '-'}`,
        data: { frame, workMs: round1(work), allocatedSinceLastKB: collectedKB },
      })
    }
    beat.counts = counts
  }
  const keepSlow = (work: number, gap: number): void => {
    const top = [...systemMs].filter(([, ms]) => ms >= 0.5).sort((a, b) => b[1] - a[1]).slice(0, TOP_SYSTEMS)
    pendingSlow = { work, gap, frame: beat.frame, top, programsCompiled: Math.max(0, (options.programs?.() ?? 0) - programsAtStart), allocKB: alloc?.frameTop(), asked: counted?.frameTop(), collectedKB: alloc?.collectedTop() }
  }

  return {
    frameStart() {
      writeSlow()
      programsAtStart = options.programs?.() ?? 0
      const at = now()
      if (secondStart < 0) secondStart = at
      if (at - secondStart >= SECOND_MS) {
        flushSecond()
        secondStart = at
      }
      frameStartAt = at
      systemMs.clear()
      depth = 0
      alloc?.frameStart()
      counted?.frameStart()
    },
    frameEnd() {
      if (frameStartAt < 0) return
      alloc?.frameEnd()
      counted?.frameEnd()
      const at = now()
      const work = at - frameStartAt
      const gap = lastStartAt < 0 ? 0 : frameStartAt - lastStartAt
      lastStartAt = frameStartAt
      frameStartAt = -1
      if (frames < MAX_FRAMES_PER_SECOND) works[frames] = work
      frames++
      sumWork += work
      if (work > maxWork) maxWork = work
      beat.frame++
      beat.at = at
      beat.workMs = work
      if (work >= slowMs || gap >= slowMs * 2) keepSlow(work, gap)
    },
    probe: {
      enter(id) {
        if (depth >= MAX_DEPTH) return
        openIds[depth] = id
        alloc?.enter(depth)
        counted?.enter(depth)
        openAt[depth] = now()
        depth++
      },
      leave(id) {
        if (depth === 0 || openIds[depth - 1] !== id) return
        depth--
        systemMs.set(id, (systemMs.get(id) ?? 0) + now() - (openAt[depth] ?? 0))
        alloc?.leave(id, depth)
        counted?.leave(id, depth)
      },
    },
    heartbeat: () => beat,
    flushSecond,
  }
}
