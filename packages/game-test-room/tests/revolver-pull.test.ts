import type { HostEvent } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import type { TestRoom } from '../src'
import { makeRoom } from './helpers'

const run = (room: TestRoom, seconds: number): void => {
  for (let elapsed = 0; elapsed < seconds - 1e-9; elapsed += 1 / 60) room.update(1 / 60)
}

const withRevolver = () => {
  const room = makeRoom()
  const shots: HostEvent[] = []
  room.loadModule({ id: 'spy', name: 'spy', group: 'spy', items: () => [], attach: (host) => host.on((event) => void (event.type === 'shot' && shots.push(event))) })
  room.setTool('taurus_82')
  run(room, 1)
  return { room, shots }
}

describe('a revolver in the room', () => {
  it('fires once the pull is through, not at the click', () => {
    const { room, shots } = withRevolver()
    expect(room.use()).toBe('pulling')
    expect(shots).toHaveLength(0)
    run(room, 0.2)
    expect(shots).toHaveLength(1)
  })

  it('put aside for another tool halfway, does not fire, then or when it is back', () => {
    const { room, shots } = withRevolver()
    room.use()
    run(room, 0.05)
    room.setTool('glock_17')
    run(room, 0.5)
    room.setTool('taurus_82')
    run(room, 0.5)
    expect(shots).toHaveLength(0)
  })

  it('with the button held, the shot the pull ends in still kicks the view', () => {
    const { room, shots } = withRevolver()
    room.use(0.3)
    run(room, 0.2)
    expect(shots).toHaveLength(1)
    expect(shots[0]).toMatchObject({ recoil: [expect.any(Number), expect.any(Number)] })
    expect((shots[0] as Extract<HostEvent, { type: 'shot' }>).recoil![0]).toBeGreaterThan(0)
  })
})
