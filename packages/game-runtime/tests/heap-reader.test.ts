import { getHeapStatistics } from 'node:v8'

import { describe, expect, it } from 'vitest'

import { preciseHeapReader } from '../src/heap-reader'

describe('preciseHeapReader', () => {
  it('is undefined where the page gives no heap (Node without a source, Firefox)', () => {
    expect(preciseHeapReader(() => undefined)).toBeUndefined()
  })

  it('is undefined for a bucketed heap that does not move with what is allocated (Chrome without --enable-precise-memory-info)', () => {
    expect(preciseHeapReader(() => ({ usedJSHeapSize: 10_000_000 }))).toBeUndefined()
  })

  it('reads a heap that moves with allocation (V8 heap statistics, as precise as Chrome with the flag) and knows what one read costs', () => {
    const reader = preciseHeapReader(() => ({ usedJSHeapSize: getHeapStatistics().used_heap_size }))
    expect(reader).toBeDefined()
    expect(reader?.readCostBytes).toBeGreaterThanOrEqual(0)
    expect(reader?.readCostBytes).toBeLessThan(4096)
  })
})
