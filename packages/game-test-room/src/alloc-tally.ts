import type { HeapReader } from '@adatechnology/game-runtime'

const MAX_DEPTH = 64
const MAX_FRAMES_PER_SECOND = 512
const TOP_SYSTEMS = 6
const KB = 1024
const round1 = (value: number): number => Math.round(value * 10) / 10

/** What the JS heap says about one second of frames: how much a frame allocates, how many collections ran, and which systems allocate most. */
export interface AllocSecond {
  /** KB allocated per frame, over the frames no collection cut (`gcs` says how many it did): average and p95. */
  readonly allocKBAvg: number
  readonly allocKBP95: number
  /** Frames measured (no collection in them). */
  readonly allocFrames: number
  /** Collections seen: the heap went down between two reads. */
  readonly gcs: number
  /** KB per measured frame of the systems that allocate most (inclusive: a system that runs another counts what that one allocates too). */
  readonly allocTop: Readonly<Record<string, number>>
}

/** Allocation per system and per frame, read from a precise heap reader at the same points the recorder times. */
export interface AllocTally {
  frameStart(): void
  frameEnd(): void
  enter(depth: number): void
  leave(id: string, depth: number): void
  /** KB the systems of the frame now open (or just closed) allocated, the largest first, for a slow frame's line. */
  frameTop(): Readonly<Record<string, number>>
  /** The second's numbers, and a new second. Undefined when no frame ended in it. */
  takeSecond(): AllocSecond | undefined
  /**
   * When a collection ran in the frame now closing: the KB each system allocated since the collection before it (what filled the heap that had to be
   * collected), the most first; undefined when none ran in it.
   */
  collectedTop(): Readonly<Record<string, number>> | undefined
}

const p95Of = (values: Float64Array, count: number): number => {
  if (count === 0) return 0
  const view = values.subarray(0, count).sort()
  return view[Math.min(count - 1, Math.floor(count * 0.95))] ?? 0
}

const topOf = (bytes: Map<string, number>, frames: number): Record<string, number> =>
  Object.fromEntries([...bytes].sort((a, b) => b[1] - a[1]).slice(0, TOP_SYSTEMS).map(([id, total]) => [id, round1(total / Math.max(1, frames) / KB)]))

export function createAllocTally(heap: HeapReader): AllocTally {
  // every read is counted: what the reads between two points allocated themselves is taken out of the span
  let reads = 0
  const read = (): number => {
    reads++
    return heap.read()
  }
  const spanBytes = (from: number, fromReads: number, to: number): number => to - from - (reads - fromReads) * heap.readCostBytes
  const openHeap = new Float64Array(MAX_DEPTH)
  const openReads = new Float64Array(MAX_DEPTH)
  const frameBytes = new Map<string, number>()
  const secondBytes = new Map<string, number>()
  const perFrame = new Float64Array(MAX_FRAMES_PER_SECOND)
  let frames = 0
  let gcs = 0
  let isCut = false
  let frameHeap = 0
  let frameReads = 0
  let lastEnd = -1
  // what each system allocated since the last collection, and that tally as it stood when one ran in this frame
  const sinceGc = new Map<string, number>()
  let collectedInFrame = false
  let collected: Record<string, number> | undefined
  const collect = (): void => {
    if (collectedInFrame) return
    collectedInFrame = true
    collected = topOf(sinceGc, 1)
    sinceGc.clear()
  }

  return {
    frameStart() {
      frameHeap = read()
      frameReads = reads
      collectedInFrame = false
      collected = undefined
      if (lastEnd >= 0 && frameHeap < lastEnd) {
        gcs++
        collect()
      }
      isCut = false
      frameBytes.clear()
    },
    frameEnd() {
      const end = read()
      lastEnd = end
      const bytes = spanBytes(frameHeap, frameReads, end)
      for (const [id, value] of frameBytes) sinceGc.set(id, (sinceGc.get(id) ?? 0) + value)
      if (bytes < 0) {
        gcs++
        collect()
        return
      }
      if (isCut) collect()
      if (isCut || frames >= MAX_FRAMES_PER_SECOND) return
      perFrame[frames++] = bytes
      for (const [id, value] of frameBytes) secondBytes.set(id, (secondBytes.get(id) ?? 0) + value)
    },
    enter(depth) {
      if (depth >= MAX_DEPTH) return
      openHeap[depth] = read()
      openReads[depth] = reads
    },
    leave(id, depth) {
      if (depth >= MAX_DEPTH) return
      const bytes = spanBytes(openHeap[depth] ?? 0, openReads[depth] ?? 0, read())
      if (bytes < 0) {
        isCut = true
        return
      }
      frameBytes.set(id, (frameBytes.get(id) ?? 0) + bytes)
    },
    frameTop: () => topOf(frameBytes, 1),
    collectedTop: () => collected,
    takeSecond() {
      if (frames === 0 && gcs === 0) return undefined
      let sum = 0
      for (let index = 0; index < frames; index++) sum += perFrame[index] ?? 0
      const second: AllocSecond = {
        allocKBAvg: round1(sum / Math.max(1, frames) / KB),
        allocKBP95: round1(p95Of(perFrame, frames) / KB),
        allocFrames: frames,
        gcs,
        allocTop: topOf(secondBytes, frames),
      }
      frames = 0
      gcs = 0
      secondBytes.clear()
      return second
    },
  }
}
