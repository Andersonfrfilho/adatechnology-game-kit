import { PerformanceObserver, performance } from 'node:perf_hooks'
import { getHeapStatistics } from 'node:v8'

/** What a run of frames allocated: bytes per frame over the frames no collection touched. */
export interface FrameAllocation {
  readonly meanBytes: number
  readonly p95Bytes: number
  /** The middle frame: what a steady frame allocates, with a frame now and then that does more (a second's summary, a lazy cache) left out. */
  readonly medianBytes: number
  /** Frames measured, and frames left out because a collection ran in them. With no frame measured, the bytes are 0 and say nothing: read `frames` first. */
  readonly frames: number
  readonly cutFrames: number
}

/** The wall clock, as it was when this file loaded: the collections the observer reports are placed on it, whatever a scene does to `performance.now` afterwards. */
const wallNow = performance.now.bind(performance)

const used = (): number => getHeapStatistics().used_heap_size

/** What one read of the heap costs in the heap (the statistics object), taken out of every frame. */
const readCost = (): number => {
  const costs: number[] = []
  for (let round = 0; round < 33; round++) {
    const before = used()
    costs.push(used() - before)
  }
  return costs.sort((a, b) => a - b)[16] ?? 0
}

const settle = (): Promise<void> => new Promise((done) => setImmediate(done))

/**
 * Runs `frame` `count` times and measures the heap each one allocates. A frame a collection ran in (the observer says when one did, or the heap went down) is left out:
 * the rest are exact bytes, so the number does not move with the machine's load, only with the code (and V8's tier, warmed by the frames before).
 */
export async function measureFrames(frame: () => void, count: number): Promise<FrameAllocation> {
  const gcs: Array<[number, number]> = []
  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) gcs.push([entry.startTime, entry.startTime + entry.duration])
  })
  observer.observe({ entryTypes: ['gc'] })
  const cost = readCost()
  const spans: Array<[number, number, number]> = []
  for (let index = 0; index < count; index++) {
    const at = wallNow()
    const before = used()
    frame()
    const bytes = used() - before - cost
    spans.push([at, wallNow(), bytes])
  }
  await settle()
  observer.disconnect()
  const clean = spans.filter(([from, to, bytes]) => bytes >= 0 && !gcs.some(([start, end]) => start <= to && end >= from)).map(([, , bytes]) => bytes)
  const sorted = [...clean].sort((a, b) => a - b)
  return {
    meanBytes: clean.reduce((sum, bytes) => sum + bytes, 0) / Math.max(1, clean.length),
    p95Bytes: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0,
    medianBytes: sorted[Math.floor(sorted.length / 2)] ?? 0,
    frames: clean.length,
    cutFrames: count - clean.length,
  }
}
