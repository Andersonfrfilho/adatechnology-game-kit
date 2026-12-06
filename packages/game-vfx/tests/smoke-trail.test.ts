import { describe, expect, it } from 'vitest'

import { createVfx } from '../src'

/** A rocket at 120 m/s for 0.5 s: 2 m a frame along +z, 1.5 m up. */
const SPEED = 120
const flight = (frames: number): Array<readonly [number, number, number]> => Array.from({ length: frames + 1 }, (_, frame) => [0, 1.5, (frame * SPEED) / 60] as const)

describe('smoke_trail: the 3D smoke a flying thing lays along its path', () => {
  it('is an emitter the host can play', () => {
    expect(createVfx().effectIds()).toContain('smoke_trail')
  })

  it('lays puffs of the world smoke all along the path, with no gap however far the round goes in a frame', () => {
    const vfx = createVfx({ seed: 3 })
    const path = flight(30)
    let frame = 0
    const handle = vfx.play('smoke_trail', path[0]!, { track: () => ({ point: path[Math.min(frame, path.length - 1)]! }) })
    expect(handle).not.toBeNull()
    for (; frame < path.length; frame++) vfx.update(1 / 60)
    const along = vfx.pools().puffs.items.map((puff) => puff.z).sort((a, b) => a - b)
    // 60 m flown: a puff every 25 cm for the first 160 puffs (40 m), every 50 cm past them
    expect(along.length).toBeGreaterThan(190)
    const gaps = along.slice(1).map((z, at) => z - along[at]!)
    expect(Math.max(...gaps.slice(0, 150))).toBeLessThan(0.45)
    expect(Math.max(...gaps)).toBeLessThan(0.8)
    expect(along[0]!).toBeLessThan(0.5)
    expect(along.at(-1)!).toBeGreaterThan(59)
  })

  it('stops laying smoke when the thing is gone, and the smoke it laid stays', () => {
    const vfx = createVfx({ seed: 3 })
    const path = flight(10)
    let frame = 0
    vfx.play('smoke_trail', path[0]!, { track: () => (frame < path.length ? { point: path[frame]! } : null) })
    for (; frame < path.length; frame++) vfx.update(1 / 60)
    const laid = vfx.pools().puffs.count
    for (let more = 0; more < 10; more++, frame++) vfx.update(1 / 60)
    expect(laid).toBeGreaterThan(60)
    expect(vfx.pools().puffs.count).toBe(laid)
  })

  it('spaces the puffs out down a long flight, so a round flown 900 m stays within the pool', () => {
    const vfx = createVfx({ seed: 3 })
    let z = 0
    vfx.play('smoke_trail', [0, 1, 0], { values: { life: 60 }, track: () => ({ point: [0, 1, z] }) })
    for (let frame = 0; frame < 450; frame++, z += 2) vfx.update(1 / 60)
    expect(vfx.pools().puffs.count).toBeLessThan(900)
  })

  it('stop(handle) ends the trail', () => {
    const vfx = createVfx({ seed: 3 })
    let z = 0
    const handle = vfx.play('smoke_trail', [0, 1, 0], { track: () => ({ point: [0, 1, (z += 1)] }) })
    vfx.update(1 / 60)
    vfx.stop(handle!)
    const laid = vfx.pools().puffs.count
    vfx.update(1 / 60)
    expect(vfx.pools().puffs.count).toBe(laid)
  })
})
