import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { ActiveEmitter } from '@adatechnology/game-interactables'

import { createEffects } from '../src'
import type { ParticleEffectRequest } from '../src/routed-particles'

const emitter = (kind: ActiveEmitter['kind'], id: string, pos: [number, number, number] = [0, 0.5, 0]): ActiveEmitter => ({ id, object: 'hearth', kind, pos, dir: [0, 1, 0], size: 0.4, intensity: 1 })

function host() {
  const requests: ParticleEffectRequest[] = []
  const stopped: unknown[] = []
  let next = 1
  const sink = {
    play: (request: ParticleEffectRequest) => {
      requests.push(request)
      return next++
    },
    stop: (handle: unknown) => void stopped.push(handle),
  }
  const effects = createEffects(THREE, { scene: new THREE.Scene(), camera: null, effects: () => sink })
  const tick = (emitters: readonly ActiveEmitter[], seconds = 1) => {
    for (let i = 0; i < seconds * 30; i++) effects.update(1 / 30, emitters)
  }
  return { requests, stopped, effects, tick }
}

describe('a fire and its smoke are the host fire of the SDK (game-vfx), never a cloud of glowing dots', () => {
  it('lights one lasting 3D fire per burning emitter and one smoke plume, and sends no sprite per particle', () => {
    const { requests, tick } = host()
    tick([emitter('fire', 'fire_flame'), emitter('smoke', 'fire_smoke', [0, 2, 0])], 2)
    expect(requests.map((request) => request.effect).sort()).toEqual(['volumetric_fire', 'volumetric_smoke'])
    expect(requests.some((request) => request.effect === 'particle_glow' || request.effect === 'particle_puff')).toBe(false)
  })

  it('a gas flame is its ring of little flames and nothing else: no glow of dots over it', () => {
    const { requests, effects, tick } = host()
    tick([emitter('flame', 'burner')], 2)
    expect(requests).toEqual([])
    expect(effects.stats().byKind).toMatchObject({ fire: 0 })
  })

  it('draws nothing in pools of its own for them', () => {
    const { effects, tick } = host()
    tick([emitter('fire', 'a'), emitter('smoke', 'b')], 2)
    expect(effects.stats().byKind).toMatchObject({ fire: 0, smoke: 0 })
  })

  it('puts the fire out when the emitter stops, and lights it again where an emitter that moved now stands', () => {
    const { requests, stopped, tick } = host()
    tick([emitter('fire', 'a')])
    expect(stopped).toHaveLength(0)
    tick([emitter('fire', 'a', [1, 0.5, 0])])
    expect(requests).toHaveLength(2)
    expect(stopped).toEqual([1])
    tick([])
    expect(stopped).toEqual([1, 2])
  })
})
