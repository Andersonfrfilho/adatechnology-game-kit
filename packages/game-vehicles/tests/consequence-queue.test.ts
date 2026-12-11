import { describe, expect, it } from 'vitest'
import { CONSEQUENCE_UNITS_PER_STEP, CONSEQUENCE_WEIGHT, createConsequenceQueue } from '../src'

describe('consequence queue', () => {
  it('never runs a step in the step it was queued in, and runs it in the step it answered', () => {
    const q = createConsequenceQueue()
    const ran: Array<[string, number]> = []
    const at = q.push('skin', 'a', CONSEQUENCE_WEIGHT.skin, () => ran.push(['a', q.now()]))
    expect(at).toBe(1)
    q.tick()
    expect(ran).toEqual([])
    q.tick()
    expect(ran).toEqual([['a', 1]])
    expect(q.pending()).toBe(0)
  })

  it('fills a step to the budget, then opens the next; a step heavier than the budget runs alone', () => {
    const q = createConsequenceQueue(1000)
    expect(q.push('skin', 'a', 400, () => {})).toBe(1)
    expect(q.push('skin', 'b', 600, () => {})).toBe(1)
    expect(q.push('skin', 'c', 1, () => {})).toBe(2)
    expect(q.push('strips', 'd', 1500, () => {})).toBe(3)
    expect(q.push('fling', 'e', 10, () => {})).toBe(4)
    expect([1, 2, 3, 4].map((s) => q.unitsAt(s))).toEqual([1000, 1, 1500, 10])
  })

  it('places a step queued by a running step after everything already queued', () => {
    const q = createConsequenceQueue(1000)
    const ran: string[] = []
    q.push('skin', 'a', 900, () => {
      ran.push('a')
      // room left in step 2, behind b
      expect(q.push('edgeSide', 'a2', 50, () => ran.push('a2'))).toBe(2)
      expect(q.push('edgeSide', 'a3', 500, () => ran.push('a3'))).toBe(3)
    })
    q.push('strips', 'b', 900, () => ran.push('b'))
    q.tick()
    q.tick()
    expect(ran).toEqual(['a'])
    q.tick()
    expect(ran).toEqual(['a', 'b', 'a2'])
    q.tick()
    expect(ran).toEqual(['a', 'b', 'a2', 'a3'])
  })

  it('gives the same schedule to the same pushes, whatever the clock', () => {
    const plan = (q: ReturnType<typeof createConsequenceQueue>): void => {
      for (let i = 0; i < 20; i++) q.push(i % 3 === 0 ? 'edgeScan' : 'fling', `p${i}`, (i * 137) % 900, () => {})
    }
    const a = createConsequenceQueue()
    const b = createConsequenceQueue()
    plan(a)
    plan(b)
    expect(a.schedule()).toEqual(b.schedule())
    for (const e of a.schedule()) expect(a.unitsAt(e.step)).toBeLessThanOrEqual(CONSEQUENCE_UNITS_PER_STEP)
  })

  it('flush runs everything in order, also what the steps queue', () => {
    const q = createConsequenceQueue()
    const ran: string[] = []
    q.push('skin', 'a', 900, () => {
      ran.push('a')
      q.push('fling', 'c', 1, () => ran.push('c'))
    })
    q.push('skin', 'b', 900, () => ran.push('b'))
    q.flush()
    expect(ran).toEqual(['a', 'b', 'c'])
    expect(q.pending()).toBe(0)
  })
})
