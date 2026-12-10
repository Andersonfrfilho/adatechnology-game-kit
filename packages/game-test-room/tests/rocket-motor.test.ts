import { describe, expect, it } from 'vitest'
import { createAudioEngine } from '@adatechnology/game-audio'
import { makeRoom } from './helpers'
import { ROCKET_MOTOR } from '../src/explosives'

const run = (seconds: number, step: (dt: number) => void): void => {
  for (let elapsed = 0; elapsed < seconds; elapsed += 1 / 60) step(1 / 60)
}

// the motor roars only while it burns (`ExplosiveFlight.motor`, game-weapons): the PG-7V's sustainer lights 0.1 s out and burns 1 s; the AT4 and the M72
// burn out in the tube, so their rounds fly silent. Before the fix the loop roared from the launch until the burst (an AT4 shot straight up: 34 s)
describe('the motor of a rocket in flight', () => {
  const spyRoom = (tool: string) => {
    const engine = createAudioEngine({ createContext: () => null })
    type Placed = { at: number; stoppedAt?: number; states: { position?: readonly number[]; velocity?: readonly number[] }[] }
    const loops: Placed[] = []
    let clock = 0
    const spy = {
      ...engine,
      register: engine.register,
      play: () => null,
      loop: (id: string) => {
        if (id !== ROCKET_MOTOR.loop) return { set: () => undefined, stop: () => undefined }
        const loop: Placed = { at: clock, states: [] }
        loops.push(loop)
        return { set: (state: Placed['states'][number]) => void loop.states.push(state), stop: () => void (loop.stoppedAt ??= clock) }
      },
    } as unknown as typeof engine
    const room = makeRoom({ audio: spy })
    room.setTool(tool)
    run(0.5, (dt) => room.update(dt))
    room.look([0, 1.7, 5], [0, 61.7, 4.99])
    room.use()
    run(3, (dt) => {
      clock += dt
      room.update(dt)
    })
    room.dispose()
    return loops
  }

  it('roars from the ignition of the RPG-7 sustainer and goes quiet when it burns out, long before the round comes down', () => {
    const loops = spyRoom('rpg_7')
    expect(loops).toHaveLength(1)
    expect(loops[0]!.at).toBeGreaterThanOrEqual(0.1 - 1e-9)
    expect(loops[0]!.at).toBeLessThan(0.1 + 2 / 60)
    expect(loops[0]!.stoppedAt).toBeGreaterThanOrEqual(1.1 - 1e-9)
    expect(loops[0]!.stoppedAt).toBeLessThan(1.1 + 2 / 60)
    // it rides the round: placed where it is, with its velocity for the Doppler shift (shot straight up, climbing)
    const last = loops[0]!.states.at(-1)
    expect(last?.position?.[1]).toBeGreaterThan(50)
    expect(last?.velocity?.[1]).toBeGreaterThan(100)
  }, 60000)

  it.each(['m72_law', 'at4'])('%s: the motor burnt out in the tube, the round flies without the roar', (tool) => {
    expect(spyRoom(tool)).toHaveLength(0)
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

// every rocket launcher: the round's sustainer motor lays the world's 3D smoke (`smoke_trail` of game-vfx) along its path while it burns, and only then.
// Shot straight up, the new puffs above the launch (> 3 m) come only inside the motor window of its explosive (PG-7V: 0.1 s to 1.1 s), and none for a
// round whose motor burns out in the tube (AT4, M72) or that has none (Carl Gustaf). Before the fix every shaped-charge round smoked from the launch on.
describe('the smoke trail of a rocket', () => {
  const room = makeRoom()
  const rockets = [...room.arsenal.weapons.values()].flatMap((def) => {
    if (def.action.kind !== 'launcher') return []
    const explosive = room.arsenal.explosives.get(def.action.projectile)
    return explosive?.kind === 'shaped_charge' ? [[def.id, explosive.flight?.motor] as const] : []
  })
  room.dispose()

  it('is checked on the whole family', () => {
    expect(rockets.map(([id]) => id)).toEqual(expect.arrayContaining(['rpg_7', 'm72_law', 'at4']))
  })

  it.each(rockets)('%s shot straight up: trail puffs only while its motor burns', (id, motor) => {
    const room = makeRoom()
    room.setTool(id)
    run(0.5, (dt) => room.update(dt))
    room.look([0, 1.7, 5], [0, 61.7, 4.99])
    room.use()
    const times: number[] = []
    let clock = 0
    run(3, (dt) => {
      clock += dt
      room.update(dt)
      const fresh = room.vfx.pools().puffs.items.filter((puff) => puff.t < 1.5 * dt && puff.y > 1.7 + 3)
      for (let index = 0; index < fresh.length; index++) times.push(clock)
    })
    room.dispose()
    if (!motor) {
      expect(times).toHaveLength(0)
      return
    }
    expect(times.length).toBeGreaterThan(10)
    expect(Math.min(...times)).toBeGreaterThanOrEqual(motor.ignition)
    expect(Math.max(...times)).toBeLessThan(motor.ignition + motor.burn + 2 / 60)
  }, 60000)
})

// the AT4 round's tracer (`ExplosiveFlight.tracer`, game-weapons) is a bright point riding on the round (`tracer` of game-vfx) while it burns, 2.3 s from the launch;
// a round without one shows none. Before the fix an AT4 shot straight up had nothing to show for its 34 s of flight: no halo and no light on it
describe('the tracer of a round in flight', () => {
  const lit = (tool: string): { at: number; y: number; light: boolean }[] => {
    const room = makeRoom()
    room.setTool(tool)
    run(0.5, (dt) => room.update(dt))
    room.look([0, 1.7, 5], [0, 61.7, 4.99])
    room.use()
    const seen: { at: number; y: number; light: boolean }[] = []
    let clock = 0
    run(3, (dt) => {
      clock += dt
      room.update(dt)
      const halo = room.vfx.pools().glows.items.find((glow) => glow.minAngle > 0 && glow.outIntensity > 0)
      if (halo) seen.push({ at: clock, y: halo.outY, light: room.vfx.workshop().lights.lights.some((light) => light.intensity > 0 && Math.abs(light.y - halo.outY) < 1e-6) })
    })
    room.dispose()
    return seen
  }

  it('at4: rides on the round, high up its climb, with its light, from the launch until its 2.3 s burn is over', () => {
    const seen = lit('at4')
    expect(seen.length).toBeGreaterThan(100)
    expect(Math.min(...seen.map((entry) => entry.at))).toBeLessThan(2 / 60)
    expect(Math.max(...seen.map((entry) => entry.at))).toBeGreaterThan(2.3 - 2 / 60)
    expect(Math.max(...seen.map((entry) => entry.at))).toBeLessThan(2.3 + 2 / 60)
    expect(Math.max(...seen.map((entry) => entry.y))).toBeGreaterThan(400)
    expect(seen.every((entry) => entry.light)).toBe(true)
  }, 60000)

  it.each(['rpg_7', 'm72_law', 'carl_gustaf_m4'])('%s: its round has no tracer, none rides on it', (tool) => {
    expect(lit(tool)).toHaveLength(0)
  }, 60000)
})
