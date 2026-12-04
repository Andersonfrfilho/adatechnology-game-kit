import { describe, expect, it } from 'vitest'

import type { BodyDesc, BodyId, Layer, Material, SeamWorld } from '@adatechnology/game-physics'

import { EngineStatics } from '../src/engine-statics'
import type { StaticSolid } from '../src/engine-statics'

/** A world that only writes down what is asked of it: the layer of each body made, and every other call. */
const fakeWorld = () => {
  const calls: string[] = []
  const layers = new Map<BodyId, Layer | undefined>()
  let next = 1
  const world = {
    createBodies: (descs: readonly BodyDesc[]) =>
      descs.map((desc) => {
        const id = next++ as unknown as BodyId
        layers.set(id, desc.layer)
        calls.push('create')
        return id
      }),
    setShape: () => calls.push('shape'),
    setPose: () => calls.push('pose'),
    setMaterial: () => calls.push('material'),
    removeBody: () => calls.push('remove'),
    wakeInBox: () => undefined,
  } as unknown as SeamWorld
  return { world, calls, layers }
}

const MATERIAL = { frictionStatic: 0.6, frictionDynamic: 0.5, restitution: 0 } as Material
const solid = (key: string, x: number, vehicle?: StaticSolid['vehicle'], half = 0.3): StaticSolid => ({ center: [x, 0.5, 0], half: [half, 0.3, 0.3], rotation: [0, 0, 0, 1], key, ...(vehicle ? { vehicle } : {}) })
/** A parked car as the host lays it each time: a new list of new solids, the same parts. */
const car = (door = 0.3): StaticSolid[] => [solid('body', 0, 'piece'), solid('door', 1, 'piece', door), solid('box:0', 0, 'standIn', 1.2), solid('box:1', 1.5, 'standIn')]

describe("a parked car's bodies in the engine's fixed world", () => {
  it('stand-in boxes alone are not the drawn parts: neither `has` nor `covers` counts them', () => {
    const { world } = fakeWorld()
    const statics = new EngineStatics(world, MATERIAL)
    statics.lay(new Map([['car', [solid('box:0', 0, 'standIn')]]]))
    expect(statics.has('car')).toBe(false)
    expect(statics.covers('car')).toBe(false)
    statics.lay(new Map([['car', car()]]))
    expect(statics.has('car')).toBe(true)
    expect(statics.covers('car')).toBe(true)
  })

  it('laid again as new lists, every piece and box keeps its body; a changed piece takes its shape in place', () => {
    const { world, calls, layers } = fakeWorld()
    const statics = new EngineStatics(world, MATERIAL)
    statics.lay(new Map([['car', car()]]))
    const idsOf = (): Map<string, BodyId> => new Map([...statics.bodies.get('car')!.held].map(([key, h]) => [key, h.id]))
    const first = idsOf()
    expect([...first.values()].map((id) => layers.get(id))).toEqual(['vehiclePiece', 'vehiclePiece', 'vehicleStandIn', 'vehicleStandIn'])
    expect([...statics.standIns]).toEqual([first.get('box:0'), first.get('box:1')])
    calls.length = 0
    for (let i = 0; i < 3; i++) statics.lay(new Map([['car', car()]]))
    expect(calls).toEqual([])
    expect(idsOf()).toEqual(first)
    statics.lay(new Map([['car', car(0.25)]]))
    expect(calls).toEqual(['pose', 'shape'])
    expect(idsOf()).toEqual(first)
  })

  it('a part that went from the list gives its body back, a car piece and a plain part alike', () => {
    const { world, calls } = fakeWorld()
    const statics = new EngineStatics(world, MATERIAL)
    statics.lay(new Map([['wall', [solid('a', 0), solid('b', 1)]], ['car', car()]]))
    calls.length = 0
    statics.lay(new Map([['wall', [solid('a', 0)]], ['car', car().filter((part) => part.key !== 'door')]]))
    expect(calls).toEqual(['remove', 'remove'])
    expect([...statics.bodies.get('wall')!.held.keys()]).toEqual(['a'])
    expect(statics.bodies.get('car')!.held.has('door')).toBe(false)
  })

  it('a piece that stops being a car piece (no stand-in boxes left) is made again on the fixed layer', () => {
    const { world, calls, layers } = fakeWorld()
    const statics = new EngineStatics(world, MATERIAL)
    statics.lay(new Map([['car', car()]]))
    const before = statics.bodies.get('car')!.held.get('body')!.id
    calls.length = 0
    statics.lay(new Map([['car', [solid('body', 0), solid('door', 1, undefined)]]]))
    const after = statics.bodies.get('car')!.held.get('body')!.id
    expect(after).not.toBe(before)
    expect(layers.get(after)).toBe('static')
    expect(calls.filter((call) => call === 'remove')).toHaveLength(4)
    expect(statics.standIns.size).toBe(0)
  })
})
