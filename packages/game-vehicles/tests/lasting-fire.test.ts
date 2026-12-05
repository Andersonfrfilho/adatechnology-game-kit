import { describe, expect, it } from 'vitest'

import type { ParticleEffectRequest } from '../src'
import { makeKit } from './helpers/kit'

function host() {
  const requests: ParticleEffectRequest[] = []
  const stopped: unknown[] = []
  let next = 1
  const effects = () => ({
    play: (request: ParticleEffectRequest) => {
      requests.push(request)
      return next++
    },
    stop: (handle: unknown) => void stopped.push(handle),
  })
  return { requests, stopped, kit: makeKit({ effects }) }
}

describe('a burning vehicle carries lasting SDK fires, one per source', () => {
  it('lights each source once, however long it burns, and the host follows the vehicle with it', () => {
    const { requests, kit } = host()
    const car = kit.build('proto')
    kit.explode(car, { now: true })
    for (let frame = 0; frame < 60; frame++) kit.tick(car, 1 / 30)
    const lit = requests.filter((request) => request.effect === 'volumetric_fire' || request.effect === 'volumetric_smoke')
    expect(lit.length).toBeGreaterThan(2)
    expect(lit.every((request) => request.track)).toBe(true)
    // the smoke of a part that flew off ends where it lands; every flame still burns and rides on its thing
    const followed = lit.filter((request) => request.effect === 'volumetric_fire')
    const before = followed.map((request) => request.track!()!.point[0])
    car.root.position.x += 25
    car.root.updateMatrixWorld(true)
    kit.tick(car, 1 / 30)
    const after = followed.map((request) => request.track!()!.point[0])
    for (let i = 0; i < followed.length; i++) expect(after[i]! - before[i]!, `the fire ${i} stayed behind`).toBeGreaterThan(20)
    for (let frame = 0; frame < 240; frame++) kit.tick(car, 1 / 30)
    const later = requests.filter((request) => request.effect === 'volumetric_fire' || request.effect === 'volumetric_smoke')
    // the shell's fires burn on without being lit again (the part flung off may be relit where it lands)
    expect(later.length).toBeLessThanOrEqual(lit.length + 2)
  })

  it('puts every fire out when the vehicle is disposed', () => {
    const { requests, stopped, kit } = host()
    const car = kit.build('proto')
    kit.explode(car, { now: true })
    for (let frame = 0; frame < 30; frame++) kit.tick(car, 1 / 30)
    const lit = requests.filter((request) => request.effect === 'volumetric_fire' || request.effect === 'volumetric_smoke').length
    kit.dispose(car)
    expect(stopped.length).toBe(lit)
  })
})
