import { describe, expect, it } from 'vitest'
import { createAudioEngine } from '@adatechnology/game-audio'
import { makeRoom } from './helpers'
import { ROCKET_MOTOR } from '../src/explosives'

const run = (seconds: number, step: (dt: number) => void): void => {
  for (let elapsed = 0; elapsed < seconds; elapsed += 1 / 60) step(1 / 60)
}

describe('the motor of a rocket in flight', () => {
  it('roars from the launch for as long as the rocket flies, one loop, and goes quiet once it has burst', () => {
    const engine = createAudioEngine({ createContext: () => null })
    const played: string[] = []
    const levels: number[] = []
    let stopped = 0
    const spy = {
      ...engine,
      register: engine.register,
      play: (id: string) => (played.push(id), null),
      loop: (id: string) => (played.push(id), { set: (state: { volume?: number }) => void levels.push(state.volume ?? 0), stop: () => void stopped++ }),
    } as unknown as typeof engine
    const room = makeRoom({ audio: spy })
    room.setTool('m72_law')
    run(0.5, (dt) => room.update(dt))
    room.look([0, 1.7, 5], [0, 1.2, -60])
    room.use()
    run(0.5, (dt) => room.update(dt))
    expect(played.filter((id) => id === ROCKET_MOTOR.loop)).toHaveLength(1)
    expect(levels.at(-1)).toBeGreaterThan(0.1)
    for (let seconds = 0; seconds < 20 && stopped === 0; seconds += 1 / 60) room.update(1 / 60)
    expect(stopped).toBe(1)
  }, 60000)
})

describe('a 40 mm grenade from a launcher', () => {
  it('has no motor: it flies without the rocket roar', () => {
    const engine = createAudioEngine({ createContext: () => null })
    const played: string[] = []
    const spy = {
      ...engine,
      register: engine.register,
      play: (id: string) => (played.push(id), null),
      loop: (id: string) => (played.push(id), { set: () => undefined, stop: () => undefined }),
    } as unknown as typeof engine
    const room = makeRoom({ audio: spy })
    room.setTool('m79')
    run(0.5, (dt) => room.update(dt))
    room.look([0, 1.7, 5], [0, 1.2, -60])
    room.use()
    run(0.5, (dt) => room.update(dt))
    expect(played).not.toContain(ROCKET_MOTOR.loop)
  }, 60000)
})

// every launcher whose round has a motor (a shaped-charge rocket): the motor lays the world's 3D smoke (`smoke_trail` of game-vfx) along the path, aimed up or level.
// Before the fix the room's round flew bare: 0 puffs in its first 0.1 s of flight
describe('the smoke trail of a rocket', () => {
  const room = makeRoom()
  const rockets = [...room.arsenal.weapons.values()].filter((def) => def.action.kind === 'launcher' && room.arsenal.explosives.get(def.action.projectile)?.kind === 'shaped_charge').map((def) => def.id)
  room.dispose()

  it('is checked on the whole family', () => {
    expect(rockets).toEqual(expect.arrayContaining(['rpg_7', 'm72_law', 'at4']))
  })

  it.each(rockets.flatMap((id) => [[id, 'level', -0.2], [id, 'up', 30]] as const))('%s aimed %s: puffs all down the path', (id, _aim, rise) => {
    const room = makeRoom()
    room.setTool(id)
    run(0.5, (dt) => room.update(dt))
    room.look([0, 1.7, 5], [0, 1.7 + rise, -60])
    room.use()
    // 0.1 s: the round is some 10 m out and has hit nothing yet (the puffs of its blast would count otherwise)
    run(0.1, (dt) => room.update(dt))
    const reach = room.vfx.pools().puffs.items.map((puff) => Math.hypot(puff.x, puff.y - 1.7, puff.z - 5))
    expect(reach.filter((distance) => distance > 3).length).toBeGreaterThan(10)
    expect(Math.max(...reach)).toBeGreaterThan(6)
  }, 60000)
})
