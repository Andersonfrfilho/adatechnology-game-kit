import { describe, expect, it, vi } from 'vitest'
import { CONSEQUENCE_SCHEDULE_KEEP_STEPS, CONSEQUENCE_UNITS_PER_STEP, CONSEQUENCE_WEIGHT, createConsequenceQueue } from '../src'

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
    expect(q.push('surface', 'd', 1500, () => {})).toBe(3)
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

  it('runs a step queued from a frame in that frame when it has room, ahead of later ones and behind earlier ones, and queues around the units it holds', () => {
    const q = createConsequenceQueue(1000)
    const ran: Array<[string, number]> = []
    const note = (name: string) => (): void => void ran.push([name, q.now()])
    expect(q.pushFrom('skin', 'late', 4, 400, note('late'))).toBe(4)
    expect(q.pushFrom('skin', 'early', 2, 400, note('early'))).toBe(2)
    // a step that is not after the one being run is the next one
    expect(q.pushFrom('fling', 'now', 0, 150, note('now'))).toBe(1)
    // a regular step goes after what is queued, past the steps pushFrom filled to the budget, never over it
    expect(q.push('edgeScan', 'p', 500, note('p'))).toBe(1)
    expect(q.push('edgeScan', 'q', 500, note('q'))).toBe(2)
    expect(q.push('edgeScan', 'r', 500, note('r'))).toBe(3)
    expect(q.push('edgeScan', 's', 500, note('s'))).toBe(3)
    expect(q.push('edgeScan', 't', 600, note('t'))).toBe(4)
    expect([1, 2, 3, 4].map((s) => q.unitsAt(s))).toEqual([650, 900, 1000, 1000])
    // a step from a frame whose room is taken goes to the next with room
    expect(q.pushFrom('skin', 'full', 3, 400, note('full'))).toBe(5)
    while (q.pending() > 0) q.tick()
    expect(ran).toEqual([['now', 1], ['p', 1], ['early', 2], ['q', 2], ['r', 3], ['s', 3], ['late', 4], ['t', 4], ['full', 5]])
  })

  it('retire takes out every step of one tag and gives its units back, leaving the others and the schedule of what remains', () => {
    const q = createConsequenceQueue(1000)
    const job = {}
    const ran: string[] = []
    q.pushFrom('skin', 'a', 2, 600, () => ran.push('a'), job)
    q.pushFrom('dent', 'b', 2, 300, () => ran.push('b'), job)
    q.pushFrom('skin', 'other', 2, 100, () => ran.push('other'))
    expect(q.unitsAt(2)).toBe(1000)
    q.retire(job)
    expect(q.unitsAt(2)).toBe(100)
    expect(q.pending()).toBe(1)
    expect(q.schedule().map((e) => e.key)).toEqual(['other'])
    while (q.pending() > 0) q.tick()
    expect(ran).toEqual(['other'])
    // a tag nothing was queued with changes nothing
    q.retire({})
    expect(q.pending()).toBe(0)
  })

  it('a later wave takes its place in front of the tail of a door\'s edge detail, which keeps its order behind it', () => {
    const q = createConsequenceQueue(1000)
    const ran: string[] = []
    // the door's tail: ten full steps of edge detail, queued first
    for (let i = 0; i < 10; i++) q.push(i % 2 ? 'strips' : 'edgeSide', `d${i}`, 1000, () => ran.push(`d${i}`))
    expect(q.lastStep()).toBe(10)
    for (let i = 0; i < 5; i++) q.tick()
    // the fire's wave, 5 steps later: two parts and a throw
    expect(q.push('part', 'lamp', 500, () => ran.push('lamp'))).toBe(6)
    expect(q.push('part', 'mirror', 500, () => ran.push('mirror'))).toBe(6)
    expect(q.push('fling', 'mirror_throw', 150, () => ran.push('throw'))).toBe(7)
    // the tail is pushed back by what the wave took, nothing of it lost, none over the budget
    expect(q.lastStep()).toBe(12)
    for (const s of [6, 7, 8, 9, 10, 11, 12]) expect(q.unitsAt(s)).toBeLessThanOrEqual(1000)
    while (q.pending() > 0) q.tick()
    expect(ran.indexOf('throw')).toBeLessThan(ran.indexOf('d5'))
    expect(ran.filter((k) => k.startsWith('d'))).toEqual(['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9'])
    expect(q.schedule().filter((e) => e.kind === 'part').map((e) => e.step)).toEqual([6, 6])
  })

  it('keeps the schedule of the last steps only, so a car that lives for the whole session does not grow it', () => {
    const q = createConsequenceQueue()
    const total = CONSEQUENCE_SCHEDULE_KEEP_STEPS * 3
    for (let i = 0; i < total; i++) {
      q.push('part', `p${i}`, 100, () => {})
      q.tick()
    }
    const kept = q.schedule()
    expect(kept.length).toBeLessThanOrEqual(CONSEQUENCE_SCHEDULE_KEEP_STEPS + 1)
    expect(kept[kept.length - 1]!.key).toBe(`p${total - 1}`)
    // what is recent is all there, in order
    expect(kept.slice(-10).map((e) => e.key)).toEqual(Array.from({ length: 10 }, (_, i) => `p${total - 10 + i}`))
  })

  it('places a step without a scan of the queue for what cannot move nor a new list for the step that spills', () => {
    const q = createConsequenceQueue(1000)
    const reduce = vi.spyOn(Array.prototype, 'reduce')
    const filter = vi.spyOn(Array.prototype, 'filter')
    try {
      // a door's detail first, then steps that cannot give way over it: each one makes the step over budget and spills the detail
      for (let i = 0; i < 6; i++) q.push('edgeSide', `e${i}`, 400, () => {})
      for (let i = 0; i < 6; i++) q.push('part', `p${i}`, 400, () => {})
      expect({ reduce: reduce.mock.calls.length, filter: filter.mock.calls.length }).toEqual({ reduce: 0, filter: 0 })
    } finally {
      reduce.mockRestore()
      filter.mockRestore()
    }
    // and the order it gives is what the units say: none of the steps over the budget, nothing lost
    for (let s = 1; s <= q.lastStep(); s++) expect(q.unitsAt(s)).toBeLessThanOrEqual(1000)
    expect(q.pending()).toBe(12)
  })
})
