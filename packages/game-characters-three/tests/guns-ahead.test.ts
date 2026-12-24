import { describe, expect, it, vi } from 'vitest'

import { createGunsAhead } from '../src/test-area/guns-ahead'

type Request = Parameters<ReturnType<typeof createGunsAhead>['create']>[0]
const request = (weapon: string, side: 'R' | 'L' = 'R'): Request => ({ THREE: {} as Request['THREE'], weapon, side, hands: 2, holster: 'waist', pouch: 'waist' })

describe('guns made ahead of the frame the body is dressed in', () => {
  it('makes one a frame, then dresses, and gives back what nobody asked for', () => {
    const dispose = vi.fn()
    const create = vi.fn((asked: Request) => ({ weapon: asked.weapon, dispose }) as never)
    const guns = createGunsAhead({ create, show: () => undefined, finishesOf: () => [], aim: () => 0 })
    const taken: unknown[] = []
    guns.ahead([request('a'), request('a', 'L'), request('b')], () => {
      taken.push(guns.create(request('a')), guns.create({ ...request('a', 'L'), finish: undefined } as Request))
    })
    for (let frame = 1; frame <= 3; frame++) {
      guns.step()
      expect(create).toHaveBeenCalledTimes(frame)
      expect(taken).toHaveLength(0)
    }
    guns.step()
    expect(taken).toHaveLength(2)
    expect(create, 'none made again').toHaveBeenCalledTimes(3)
    expect(dispose, 'the one left over').toHaveBeenCalledTimes(1)
    guns.step()
    expect(create).toHaveBeenCalledTimes(3)
    guns.create(request('a'))
    expect(create, 'each is used once').toHaveBeenCalledTimes(4)
  })

  it('does what else is asked in a frame of its own, before it dresses', () => {
    const done: string[] = []
    const guns = createGunsAhead({ create: () => { done.push('gun'); return null }, show: () => undefined, finishesOf: () => [], aim: () => 0 })
    guns.ahead([request('a')], () => done.push('dressed'), [() => done.push('shield')])
    for (const expected of [['gun'], ['gun', 'shield'], ['gun', 'shield', 'dressed'], ['gun', 'shield', 'dressed']]) {
      guns.step()
      expect(done).toEqual(expected)
    }
  })
})
