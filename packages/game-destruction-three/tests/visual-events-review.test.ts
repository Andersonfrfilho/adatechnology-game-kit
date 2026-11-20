import { describe, expect, it } from 'vitest'

import { DEFERRED_QUEUE_ID, checkDeferredQueue } from '@adatechnology/game-contracts'
import { PARTS, SPACING, bothPaths, chipOf, holeOf, markEveryPart, partId, walls } from './visual-wall'
import type { Walls } from './visual-wall'

const BACKLOG_CAP = 512

/** A tick then a frame on either path; the synchronous one draws everything in the frame. */
const step = (path: Walls): void => path.tickThenFrame()

describe('the marks end where the synchronous path puts them, structural events of any later tick included (spec 017 T2.2)', () => {
  it('a fracture in the next tick, on parts whose marks still wait', () => {
    const { synchronous, hosted } = bothPaths({}, (path) => {
      markEveryPart(path.world, 'wall')
      step(path)
      path.world.emit({ type: 'fracture', object: 'wall', part: partId(5), style: 'crumble', fragments: [], point: [5 * SPACING, 0.1, 0] })
      path.world.emit({ type: 'fracture', object: 'wall', part: partId(60), style: 'crumble', fragments: [], point: [60 * SPACING, 0.1, 0] })
    })
    expect(hosted.visualPending()).toBeGreaterThan(0)
    expect(hosted.finish()).toBe(0)
    synchronous.finish()
    expect(hosted.signature('wall')).toEqual(synchronous.signature('wall'))
    expect(hosted.markCount('wall')).toBeGreaterThan(0)
  })

  it('a detach that lets a real group go: the marks of its parts are drawn before they change owner', () => {
    const half = Array.from({ length: PARTS / 2 }, (_, i) => partId(i))
    const rest = Array.from({ length: PARTS / 2 }, (_, i) => partId(i + PARTS / 2))
    const { synchronous, hosted } = bothPaths({}, (path) => {
      markEveryPart(path.world, 'wall')
      step(path)
      // the operation that opened the joint left two groups
      path.world.objects.get('wall')!.groups = [half, rest]
      path.world.emit({ type: 'detach', object: 'wall', joint: 'j', parts: ['p49', 'p50'], by: 'break', groups: [half, rest] })
    })
    expect(hosted.finish()).toBe(0)
    synchronous.finish()
    expect(hosted.signature('wall')).toEqual(synchronous.signature('wall'))
  })

  it('a collapse of a real group, the same', () => {
    const left = Array.from({ length: 90 }, (_, i) => partId(i))
    const fallen = Array.from({ length: 10 }, (_, i) => partId(i + 90))
    const { synchronous, hosted } = bothPaths({}, (path) => {
      markEveryPart(path.world, 'wall')
      step(path)
      path.world.objects.get('wall')!.groups = [left, fallen]
      path.world.emit({ type: 'collapse', object: 'wall', parts: fallen, mass: 100 })
    })
    expect(hosted.finish()).toBe(0)
    synchronous.finish()
    expect(hosted.signature('wall')).toEqual(synchronous.signature('wall'))
  })

  it.each(['settle', 'destroyed'] as const)('%s takes the whole object: every mark waiting for it is drawn in that tick', (type) => {
    const { synchronous, hosted } = bothPaths({}, (path, isHosted) => {
      markEveryPart(path.world, 'wall')
      step(path)
      path.world.emit({ type, object: 'wall', part: '' })
      if (isHosted) path.renderer.applyStructuralEvents()
    })
    expect(hosted.visualPending()).toBe(0)
    expect(hosted.finish()).toBe(0)
    synchronous.finish()
    expect(hosted.signature('wall')).toEqual(synchronous.signature('wall'))
  })

  it('an explode that loosens the object makes it a piece: its marks are drawn at once, where it stands', () => {
    const { synchronous, hosted } = bothPaths({ isShoveable: true }, (path, isHosted) => {
      markEveryPart(path.world, 'wall')
      step(path)
      path.world.emit({ type: 'explode', object: '', part: '', point: [1, 0.1, 0.2], energy: 1e10, radius: 200 })
      if (isHosted) path.renderer.applyStructuralEvents()
    })
    expect(hosted.renderer.piece('wall')).not.toBeNull()
    expect(hosted.visualPending()).toBe(0)
    expect(hosted.finish()).toBe(0)
    synchronous.finish()
    expect(hosted.signature('wall')).toEqual(synchronous.signature('wall'))
  })

  it('two walls in one blast: a fracture on one leaves the other deferred, and both end as the synchronous path', () => {
    const { synchronous, hosted } = bothPaths({ objects: ['wall', 'wall2'] }, (path) => {
      markEveryPart(path.world, 'wall')
      markEveryPart(path.world, 'wall2', 1)
      path.world.emit({ type: 'fracture', object: 'wall', part: partId(3), style: 'crumble', fragments: [], point: [3 * SPACING, 0.1, 0] })
    })
    hosted.renderer.applyStructuralEvents()
    hosted.frame()
    expect(hosted.visualPending()).toBeGreaterThan(0)
    expect(hosted.finish()).toBe(0)
    synchronous.finish()
    expect(hosted.signature('wall')).toEqual(synchronous.signature('wall'))
    expect(hosted.signature('wall2')).toEqual(synchronous.signature('wall2'))
  })
})

describe('the edge of the box a chip wipes (spec 017 T2.2)', () => {
  it('marks just inside and just outside the box, and just above its top, end as the synchronous path', () => {
    const centre = 10 * SPACING
    const { synchronous, hosted } = bothPaths({}, (path) => {
      // fillers (on another part, so no mesh passes its 48 marks) push the next marks past the blow's own count into the backlog
      for (let i = 0; i < 60; i++) holeOf(path.world, 'wall', 30, [30 * SPACING + (i % 5) * 0.02, 0.2, 0])
      for (const x of [0.2, 0.24, 0.251, 0.26, 0.28, 0.3]) holeOf(path.world, 'wall', 11, [centre + x, 0.2, 0])
      // above the box's top (0.21): the margin of a mark's projection (`DECAL_SNAP`) makes them count as touched, whether or not the face under them pulls them in
      for (const y of [0.215, 0.225]) holeOf(path.world, 'wall', 11, [centre, y, 0])
      step(path)
      chipOf(path.world, 'wall', 10, 0, { centerY: 0.11, sizeY: 0.1 })
    })
    expect(hosted.visualPending()).toBeGreaterThan(0)
    expect(hosted.finish()).toBe(0)
    synchronous.finish()
    expect(hosted.signature('wall')).toEqual(synchronous.signature('wall'))
  })
})

describe('more marks than a mesh keeps (spec 017 T2.2)', () => {
  it('in one blow the same marks are kept as on the synchronous path (across blows which are kept depends on the order: only appearance)', () => {
    const { synchronous, hosted } = bothPaths({}, (path) => {
      for (let i = 0; i < 90; i++) holeOf(path.world, 'wall', 7, [7 * SPACING + (i % 9) * 0.02, 0.2, 0])
    })
    expect(hosted.finish()).toBe(0)
    synchronous.finish()
    expect(hosted.markCount('wall')).toBe(48)
    expect(hosted.signature('wall')).toEqual(synchronous.signature('wall'))
  })
})

describe('the backlog of an object is bounded (spec 017 T2.2)', () => {
  it('past the cap the oldest mark is drawn as the new one comes in: pending never passes the cap, nothing is lost', () => {
    const path = walls({ isHosted: true })
    const events = 3000
    for (let i = 0; i < events; i++) holeOf(path.world, 'wall', i % PARTS, [i * 0.001, 0.2, 0])
    path.tickThenFrame()
    expect(path.visualPending()).toBeLessThanOrEqual(BACKLOG_CAP)
    expect(path.finish()).toBe(0)
    expect(path.shots()).toBe(events)
  })
})

describe('the frame number alone ages the backlog (spec 017 T2.2)', () => {
  it('asking again in the same frame changes nothing, and the contract check passes with a budget-driven fill', () => {
    const path = walls({ isHosted: true })
    markEveryPart(path.world, 'wall')
    path.tickThenFrame()
    const queue = path.renderer.deferredQueues().find((entry) => entry.queue.id === DEFERRED_QUEUE_ID.DESTRUCTION_VISUAL_EVENTS)!.queue
    const waiting = queue.pending(1000)
    for (let i = 0; i < 50; i++) expect(queue.pending(1000)).toBe(waiting)
    const fresh = walls({ isHosted: true })
    const fill = (): void => {
      markEveryPart(fresh.world, 'wall')
      fresh.tickThenFrame()
    }
    const queueOfFresh = fresh.renderer.deferredQueues().find((entry) => entry.queue.id === DEFERRED_QUEUE_ID.DESTRUCTION_VISUAL_EVENTS)!.queue
    expect(checkDeferredQueue(queueOfFresh, fill)).toEqual({ ok: true, problems: [] })
  })
})
