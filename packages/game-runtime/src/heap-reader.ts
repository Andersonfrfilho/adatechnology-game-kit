/** The JS heap in use now, read precisely enough to tell what one system allocated (bytes), and what one read costs in the heap. */
export interface HeapReader {
  /** Bytes in use now. Between two reads with no garbage collection in between, the difference is what ran in between allocated, plus `readCostBytes`. */
  read(): number
  /** What one read itself allocates (Chrome's `performance.memory` is a new object per read): subtract it once per pair of reads. */
  readonly readCostBytes: number
}

/** The part of `performance.memory` (Chrome) the reader needs. */
export interface HeapSource {
  readonly usedJSHeapSize: number
}

const PROBE_OBJECTS = 4096
const PROBE_ROUNDS = 3
const PROBE_ATTEMPTS = 8
const COST_ROUNDS = 33
// what PROBE_OBJECTS small arrays take on the heap at least, and the most a precise reader may add on top of it
const PROBE_MIN_BYTES = PROBE_OBJECTS * 16
const PROBE_MAX_BYTES = PROBE_OBJECTS * 256

const medianOf = (values: number[]): number => values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0

/**
 * True when the source moves by about what was just allocated: Chrome gives a bucketed, rarely updated value unless started with `--enable-precise-memory-info`.
 * A round a collection cut, or a young page opened in, proves nothing: three rounds of eight must show the allocation (a bucketed value never moves by it).
 */
const tracksAllocation = (memory: () => HeapSource): boolean => {
  let proven = 0
  for (let round = 0; round < PROBE_ATTEMPTS && proven < PROBE_ROUNDS; round++) {
    const before = memory().usedJSHeapSize
    const kept: number[][] = new Array<number[]>(PROBE_OBJECTS)
    for (let index = 0; index < PROBE_OBJECTS; index++) kept[index] = [index, index]
    const grown = memory().usedJSHeapSize - before
    if (kept.length === PROBE_OBJECTS && grown >= PROBE_MIN_BYTES && grown <= PROBE_MAX_BYTES) proven++
  }
  return proven === PROBE_ROUNDS
}

/**
 * A reader of the page's JS heap that is precise per call, or undefined when the page cannot give one (Chrome started without `--enable-precise-memory-info`,
 * other browsers, Node). Reading it costs a little time and a few bytes per call: hosts turn it on to measure allocation, never in a normal game frame.
 */
export function preciseHeapReader(memory: () => HeapSource | undefined = () => (globalThis.performance as { memory?: HeapSource } | undefined)?.memory): HeapReader | undefined {
  const first = memory()
  if (typeof first?.usedJSHeapSize !== 'number') return undefined
  const source = memory as () => HeapSource
  if (!tracksAllocation(source)) return undefined
  const costs: number[] = []
  for (let round = 0; round < COST_ROUNDS; round++) {
    const before = source().usedJSHeapSize
    costs.push(source().usedJSHeapSize - before)
  }
  const readCostBytes = Math.max(0, medianOf(costs))
  return { read: () => source().usedJSHeapSize, readCostBytes }
}
