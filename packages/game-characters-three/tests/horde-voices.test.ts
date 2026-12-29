import { BALANCE, STATE } from '@adatechnology/game-crowd'
import type { CrowdStore } from '@adatechnology/game-crowd'
import { describe, expect, it } from 'vitest'

import { HORDE_VOICE, createHordeVoices } from '../src'
import type { VoiceMoment } from '../src'

const FRAME = 1 / 60
const HERE = { x: 0, z: 0 }
type Body = { readonly z: number; readonly state: number; readonly crawl?: number }

function rig(bodies: readonly Body[], isEating?: (identity: number) => boolean) {
  const store = {
    n: bodies.length,
    identity: Int32Array.from(bodies, (_, row) => row + 10),
    x: new Float32Array(bodies.length),
    y: new Float32Array(bodies.length),
    z: Float32Array.from(bodies, ({ z }) => z),
    state: Uint8Array.from(bodies, ({ state }) => state),
    balance: new Uint8Array(bodies.length).fill(BALANCE.STANDING),
    crawl: Uint8Array.from(bodies, ({ crawl }) => crawl ?? 0),
  } as unknown as CrowdStore
  const heard: { moment: VoiceMoment; at: number; row: number; height: number; cutAt?: number }[] = []
  let now = 0
  let draw = 0
  const voices = createHordeVoices({
    play: (moment, position, row) => {
      const sound: (typeof heard)[number] = { moment, at: now, row, height: position[1] }
      heard.push(sound)
      return { stop: () => void (sound.cutAt = now) }
    },
    // an even spread, the same on every run
    random: () => (draw = (draw + 0.618034) % 1),
    ...(isEating ? { isEating } : {}),
  })
  const hit = (row: number): void => voices.struck(store, row)
  const run = (seconds: number): void => {
    for (let left = seconds; left > 0; left -= FRAME) {
      now += FRAME
      voices.update(FRAME, store, HERE)
    }
  }
  const of = (moment: VoiceMoment) => heard.filter((sound) => sound.moment === moment)
  return { store, heard, run, of, hit }
}

describe('the voices of a horde', () => {
  it('breathes without a stop while one is near, and never from afar', () => {
    const { run, of } = rig([{ z: 5, state: STATE.WANDER }, { z: HORDE_VOICE.near + 1, state: STATE.WANDER }])
    run(90)
    const breaths = of('breath')
    expect(new Set(breaths.map(({ row }) => row))).toEqual(new Set([0]))
    expect(breaths[0]!.at).toBeLessThan(1)
    // a take lasts 4.2 s: they follow each other with no hole
    breaths.slice(1).forEach(({ at }, n) => {
      expect(at - breaths[n]!.at).toBeGreaterThan(4.1)
      expect(at - breaths[n]!.at).toBeLessThan(4.8)
    })
  })

  it('calls once when it notices someone, and again only after it lost them', () => {
    const { store, run, of } = rig([{ z: 9, state: STATE.WANDER }])
    run(3)
    expect(of('notice')).toHaveLength(0)
    store.state[0] = STATE.CHASE
    run(0.5)
    expect(of('notice')).toHaveLength(1)
    run(20)
    expect(of('notice')).toHaveLength(1)
    store.state[0] = STATE.WANDER
    run(1)
    store.state[0] = STATE.CHASE
    run(1)
    expect(of('notice')).toHaveLength(2)
  })

  it('goes for them from near and snarls with them in its hands', () => {
    const { store, run, of } = rig([{ z: 8, state: STATE.CHASE }])
    run(20)
    expect(of('attack')).toHaveLength(0)
    store.z[0] = 1.2
    run(12)
    expect(of('attack').length).toBeGreaterThan(2)
    store.state[0] = STATE.GRAB
    run(10)
    expect(of('chase').length).toBeGreaterThan(2)
  })

  it('has one that breathes, the nearest, while the others call that they see someone, one after the other', () => {
    const { run, of } = rig(Array.from({ length: 12 }, (_, n) => ({ z: 13 - n, state: STATE.CHASE })))
    run(90)
    expect(new Set(of('breath').map(({ row }) => row))).toEqual(new Set([11]))
    const calls = of('notice')
    // once all twelve have noticed, only the three beside the one that breathes go on
    expect(new Set(calls.filter(({ at }) => at > 50).map(({ row }) => row))).toEqual(new Set([8, 9, 10]))
    calls.slice(1).forEach(({ at }, n) => expect(at - calls[n]!.at).toBeGreaterThan(HORDE_VOICE.between - FRAME))
  })

  it('never goes quiet when the nearest changes: the breath stays with the same body while it is near', () => {
    const { store, run, of } = rig([{ z: 4, state: STATE.WANDER }, { z: 5, state: STATE.WANDER }])
    for (let turn = 0; turn < 20; turn++) {
      store.z[1] = turn % 2 === 0 ? 3 : 5
      run(1)
    }
    const breaths = of('breath')
    expect(new Set(breaths.map(({ row }) => row)).size).toBe(1)
    breaths.slice(1).forEach(({ at }, n) => expect(at - breaths[n]!.at).toBeLessThan(4.8))
  })

  it('has one voice a body: a grunt cuts the breath short', () => {
    const { run, of, hit } = rig([{ z: 6, state: STATE.WANDER }])
    run(1)
    hit(0)
    expect(of('breath')[0]!.cutAt).toBeCloseTo(1, 1)
    expect(of('hurt')).toHaveLength(1)
  })

  it('goes quiet with the body: what it was saying is cut the frame it is gone', () => {
    const { store, run, heard } = rig([{ z: 6, state: STATE.WANDER }])
    run(1)
    ;(store as { n: number }).n = 0
    run(FRAME)
    expect(heard).toHaveLength(1)
    expect(heard[0]!.cutAt).toBeCloseTo(1, 1)
    run(5)
    expect(heard).toHaveLength(1)
  })

  it('chews while it eats, and says nothing else but its breath', () => {
    const { run, heard } = rig([{ z: 2, state: STATE.CHASE }], () => true)
    run(12)
    expect(new Set(heard.slice(1).map(({ moment }) => moment))).toEqual(new Set(['breath', 'feed']))
  })

  it('grunts when it is hit, once for a burst', () => {
    const { run, of, hit } = rig([{ z: 6, state: STATE.CHASE }])
    for (let round = 0; round < 5; round++) {
      hit(0)
      run(0.08)
    }
    expect(of('hurt')).toHaveLength(1)
    run(HORDE_VOICE.hurts)
    hit(0)
    expect(of('hurt')).toHaveLength(2)
  })

  it('is heard from the floor when it crawls', () => {
    const { run, heard } = rig([{ z: 4, state: STATE.CHASE, crawl: 1 }])
    run(8)
    for (const { height } of heard) expect(height).toBeLessThan(0.5)
  })
})
