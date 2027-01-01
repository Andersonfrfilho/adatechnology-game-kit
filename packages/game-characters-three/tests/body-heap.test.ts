import { describe, expect, it } from 'vitest'

import { createBodyHeap } from '../src/runtime/body-heap'

describe('bodies that lie on one another', () => {
  const heap = createBodyHeap(16)
  const frame = (...bodies: readonly (readonly [id: number, x: number, z: number, yaw: number])[]): void => {
    heap.begin()
    for (const body of bodies) heap.lie(...body)
    heap.stack()
  }

  it('lays each on the ones that were down before it, whatever the order they are told in', () => {
    frame([1, 0, 0, 0])
    frame([2, 0.1, 0, 1.5], [1, 0, 0, 0])
    frame([3, 0, 0.1, 0.7], [2, 0.1, 0, 1.5], [1, 0, 0, 0])
    expect(heap.baseOf(1)).toBe(0)
    expect(heap.baseOf(2)).toBeGreaterThan(0.1)
    expect(heap.baseOf(3)).toBeGreaterThan(heap.baseOf(2) + 0.1)
    expect(heap.top(0, 0)).toBeGreaterThan(heap.baseOf(3))
  })

  it('leaves one that lies apart on the floor, and brings the top ones down when the lowest gets up', () => {
    frame([3, 0, 0.1, 0.7], [1, 0, 0, 0], [2, 0.1, 0, 1.5], [4, 3, 0, 0])
    expect(heap.baseOf(4)).toBe(0)
    const before = heap.baseOf(3)
    frame([3, 0, 0.1, 0.7], [2, 0.1, 0, 1.5])
    expect(heap.baseOf(2)).toBe(0)
    expect(heap.baseOf(3)).toBeLessThan(before)
  })

  it('knows one place from the one across the middle of the map', () => {
    frame([11, 2, 2, 0], [12, -2, -2, 0], [13, 2, -2, 0], [14, -2, 2, 0])
    for (const id of [11, 12, 13, 14]) expect(heap.baseOf(id)).toBe(0)
  })

  it('puts one that was up in between on top of the ones who stayed', () => {
    frame([3, 0, 0.1, 0.7], [2, 0.1, 0, 1.5])
    frame([1, 0, 0, 0], [3, 0, 0.1, 0.7], [2, 0.1, 0, 1.5])
    expect(heap.baseOf(1)).toBeGreaterThan(heap.baseOf(3))
  })

  it('goes from the floor up onto a body by degrees, and is nowhere under it over it', () => {
    frame([21, 0, 0, 0], [22, 3, 0, 0])
    let [was, step] = [heap.under(22, -1, 0.05), 0]
    for (let x = -1; x <= 1; x += 0.005) {
      const now = heap.under(22, x, 0.05)
      step = Math.max(step, Math.abs(now - was))
      was = now
    }
    expect(step).toBeLessThan(0.02)
    for (const x of [-0.1, 0, 0.1]) expect(heap.under(22, x, 0)).toBeGreaterThanOrEqual(heap.top(x, 0) - 1e-6)
    expect(heap.under(22, 0, 0)).toBeGreaterThan(0.1)
  })
})
