import { afterEach, describe, expect, it } from 'vitest'

import { openRangeRoom } from './support/range-in-room'

// Hurt hands in the range with the real room under it (owner, 2026-12-27): the room keeps the rounds and the aim, so what a hand lets go of or shakes has to be so there too.
let close: (() => void) | null = null
afterEach(() => {
  close?.()
  close = null
})
const opened = async (options: Parameters<typeof openRangeRoom>[0]) => {
  const made = await openRangeRoom(options)
  close = made.close
  return made
}

describe('a reload its hand lets go of', () => {
  it('stops with the gun on the floor: the magazine taken out stays out, and what was picked up is loaded only by a new reload', async () => {
    const { room, bench, run, key, loose, waits } = await opened({ weapon: 'glock_17' })
    const { tool } = room
    for (let i = 0; i < 5; i++) {
      room.use()
      run(0.4)
    }
    const left = tool.ammo
    expect(left).toBeLessThan(tool.capacity)
    key('KeyR')
    run(0.5)
    expect(tool.reloading).toBe(true)
    bench.set('wound_player', 'hand_right_grave')
    run(6)
    expect(loose()).toHaveLength(1)
    expect(tool.reloading).toBe(false)
    expect(tool.ammo, 'the round in the chamber').toBe(1)
    bench.set('wound_player', 'none')
    await waits(() => loose().length === 0, () => key('KeyE'))
    run(3)
    expect(room.tool.ammo).toBe(1)
    key('KeyR')
    run(5)
    expect(room.tool.ammo).toBeGreaterThanOrEqual(tool.capacity)
  }, 120_000)

  it('with a gun in each hand, loads neither: the other one waits for two hands', async () => {
    const { room, bench, run, key, loose } = await opened({ weapon: 'glock_17' })
    bench.set('pair', true)
    run(2)
    const { tool, offTool } = room
    expect(offTool).not.toBeNull()
    for (let i = 0; i < 4; i++) {
      room.use()
      offTool!.trigger([0, 1.4, 0], [0, 0, 1], 1 / 60, false, 'player')
      run(0.4)
    }
    const { ammo } = offTool!
    expect(ammo).toBeLessThan(offTool!.capacity)
    key('KeyR')
    run(1)
    bench.set('wound_player', 'hand_right_grave')
    run(9)
    expect(loose()).toHaveLength(1)
    expect(tool.ammo).toBeLessThan(tool.capacity)
    expect(room.offTool, 'still in the other hand').toBe(offTool)
    expect(offTool!.ammo).toBe(ammo)
    expect(offTool!.reloading).toBe(false)
  }, 120_000)
})
