import type { Quat, Vec3 } from '@adatechnology/game-contracts'
import type { Piece } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import { createCarriedScenery } from '../src/carried-scenery'

const setUp = () => {
  const at = new Map<string, Vec3>([['mine', [0, 1, 0]], ['theirs', [0, 1, 3]]])
  const world = { has: (id: string) => at.has(id), setTransform: (id: string, position: Vec3, _turn: Quat) => void at.set(id, position) }
  const root = (x: number, y: number, z: number) => ({ position: { x, y, z }, quaternion: { x: 0, y: 0, z: 0, w: 1 } })
  const piece = () => ({ held: false, sleeping: true }) as unknown as Piece
  const carried = createCarriedScenery(world), mine = piece(), theirs = piece()
  carried.add('mine', { root: root(0, 1, 0), piece: mine })
  carried.add('theirs', { root: root(0, 1.2, 3), piece: theirs, isOthers: true })
  return { at, carried, mine, theirs }
}

describe('what is carried on a body', () => {
  it('is held, and what the player fires passes his own and meets the one of another, where it is now', () => {
    const { at, carried, mine, theirs } = setUp()
    expect([mine.held, theirs.held]).toEqual([true, true])
    const seen = carried.without(() => [at.get('mine')![1], at.get('theirs')![1]])
    expect(seen[0]).toBeLessThan(-1000)
    expect(seen[1]).toBe(1.2)
    expect(at.get('mine')).toEqual([0, 1, 0])
  })

  it('falls as any piece does once let go, and is solid to the player again', () => {
    const { at, carried, mine } = setUp()
    carried.letGo('mine')
    expect([mine.held, mine.sleeping]).toEqual([false, false])
    expect(carried.without(() => at.get('mine'))).toEqual([0, 1, 0])
  })

  it('is held again, as the piece it is, once a hand takes it up from where it fell', () => {
    const { at, carried, mine } = setUp()
    carried.letGo('mine')
    carried.takeUp('mine')
    expect([mine.held, mine.sleeping]).toEqual([true, false])
    expect(carried.without(() => at.get('mine')![1])).toBeLessThan(-1000)
  })

  it('takes up nothing the world has lost since', () => {
    const { at, carried, mine } = setUp()
    carried.letGo('mine')
    at.delete('mine')
    carried.takeUp('mine')
    expect(mine.held).toBe(false)
  })

  it('does not bring back what the world has lost', () => {
    const { at, carried } = setUp()
    at.delete('mine')
    carried.without(() => undefined)
    expect(at.has('mine')).toBe(false)
  })
})
