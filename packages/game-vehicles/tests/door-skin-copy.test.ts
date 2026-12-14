import { afterEach, describe, expect, it } from 'vitest'
import { copyForWorker } from '../src/destructible/door-skin-cache'

const SOURCE = Float32Array.of(1, 2, 3, 4)
const isolated = (): boolean | undefined => (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated

describe('the copy a job hands a worker (CLAUDE.md §14)', () => {
  const was = isolated()
  afterEach(() => {
    if (was === undefined) delete (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated
    else (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated = was
  })

  it('is on shared memory where the runtime shares it', () => {
    ;(globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated = true
    const copy = copyForWorker(SOURCE, Float32Array)
    expect(copy.buffer).toBeInstanceOf(SharedArrayBuffer)
    expect([...copy]).toEqual([1, 2, 3, 4])
  })

  it('is an ordinary copy in a page that is not cross-origin isolated, where a SharedArrayBuffer cannot be posted to a worker', () => {
    ;(globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated = false
    const copy = copyForWorker(SOURCE, Float32Array)
    expect(copy.buffer).not.toBeInstanceOf(SharedArrayBuffer)
    expect([...copy]).toEqual([1, 2, 3, 4])
    expect(copy).not.toBe(SOURCE)
  })
})
