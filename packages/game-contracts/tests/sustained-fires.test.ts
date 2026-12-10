import { describe, expect, it } from 'vitest'

import { SustainedFires } from '../src'
import type { SustainedSource } from '../src'

function host() {
  const requests: Array<{ effect: string; values: Readonly<Record<string, number>>; track: unknown }> = []
  const stopped: unknown[] = []
  let next = 1
  const sink = {
    play: (request: { effect: string; values: Readonly<Record<string, number>>; track?: unknown }) => {
      requests.push({ effect: request.effect, values: request.values, track: request.track })
      return next++
    },
    stop: (handle: unknown) => void stopped.push(handle),
  }
  return { requests, stopped, fires: new SustainedFires(() => sink) }
}

const source = (over: Partial<SustainedSource> = {}): SustainedSource => ({ key: 'a', kind: 'fire', pos: [0, 0, 0], size: 0.4, intensity: 1, ...over })
const frame = (fires: SustainedFires, ...sources: SustainedSource[]): void => {
  fires.begin()
  for (const one of sources) fires.burn(one)
  fires.settle()
}

describe('one lasting fire per burning source', () => {
  it('lights a source once however many frames it burns, and puts it out when it stops asking', () => {
    const { requests, stopped, fires } = host()
    for (let i = 0; i < 30; i++) frame(fires, source())
    expect(requests.map((request) => request.effect)).toEqual(['volumetric_fire'])
    frame(fires)
    expect(stopped).toEqual([1])
  })

  it('a smoke source asks for the smoke alone, in its colour, with the intensity as its rate', () => {
    const { requests, fires } = host()
    frame(fires, source({ kind: 'smoke', intensity: 0.5, smokeColor: 0x112233, smokeScale: 2 }))
    expect(requests[0]!.effect).toBe('volumetric_smoke')
    expect(requests[0]!.values).toMatchObject({ smokeColor: 0x112233, smokeHeat: 0 })
    expect(requests[0]!.values.smoke).toBeCloseTo(0.6, 9)
  })

  it('a source that moves is relit where it stands, unless the host follows it with a track', () => {
    const still = host()
    frame(still.fires, source())
    frame(still.fires, source({ pos: [1, 0, 0] }))
    expect(still.requests).toHaveLength(2)
    expect(still.stopped).toEqual([1])
    const followed = host()
    const track = (): null => null
    frame(followed.fires, source({ track }))
    frame(followed.fires, source({ track, pos: [9, 0, 0] }))
    expect(followed.requests).toHaveLength(1)
    expect(followed.requests[0]!.track).toBe(track)
  })

  it('a source that smokes much harder or fainter is relit, a little is not', () => {
    const { requests, fires } = host()
    frame(fires, source({ kind: 'smoke', intensity: 0.5 }))
    frame(fires, source({ kind: 'smoke', intensity: 0.6 }))
    expect(requests).toHaveLength(1)
    frame(fires, source({ kind: 'smoke', intensity: 1 }))
    expect(requests).toHaveLength(2)
  })

  it('a fire with a life and its own smoke asks for both', () => {
    const { requests, fires } = host()
    frame(fires, source({ life: 12, ownSmoke: 0.4 }))
    expect(requests[0]!.values).toMatchObject({ life: 12, smoke: 0.4 })
  })
})
