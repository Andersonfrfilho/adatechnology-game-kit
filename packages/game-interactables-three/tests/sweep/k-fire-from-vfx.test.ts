/**
 * Varredura do grupo K (docs/checklist-ajustes.md §0; CLAUDE.md §2: o fogo e a fumaça são do `game-vfx`): toda fonte de fogo ou de fumaça do catálogo de móveis interativos
 * (lareira, churrasqueira, fogueira, fogão a lenha, fogão a gás, aquecedor, fornalha...) acesa com o mundo de efeitos do host. O fogo e a fumaça são o fogo 3D do SDK de
 * efeitos, uma chama por emissor; nenhuma nuvem de pontos brilhantes (`particle_glow`) nem de bolinhas (`particle_puff`) faz o papel de fogo, fumaça ou brilho de chama.
 * A falha lista cada tipo e o que ele pede ao host.
 */
import { createHousehold } from '@adatechnology/game-interactables-household'
import type { ActiveEmitter } from '@adatechnology/game-interactables'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createEffects, createMeshApi } from '../../src'
import type { ParticleEffectRequest } from '../../src/routed-particles'

const household = createHousehold({ region: 'br', locale: 'en' })
const FIRE_LIKE = new Set(['fire', 'flame', 'smoke'])
const SPRITES = new Set(['particle_glow', 'particle_puff'])

describe('grupo K: o fogo e a fumaça de todo móvel são o fogo 3D do game-vfx', () => {
  it('todo emissor de fogo, chama ou fumaça acende o fogo do SDK e não pede pontos brilhantes', () => {
    const wrong: string[] = []
    let sources = 0
    for (const type of household.types) {
      const mesh = createMeshApi(THREE, { quality: 'game' })
      const spec = household.build(type.id, { seed: 3 }, mesh.api)
      const emitters = (spec.emitters ?? []).filter((emitter) => FIRE_LIKE.has(emitter.kind))
      if (emitters.length === 0) continue
      sources += emitters.length
      const requests: ParticleEffectRequest[] = []
      const sink = { play: (request: ParticleEffectRequest) => requests.push(request), stop: () => undefined }
      const effects = createEffects(THREE, { scene: new THREE.Scene(), camera: null, effects: () => sink })
      const active: ActiveEmitter[] = emitters.map((emitter) => ({ id: emitter.id, object: type.id, kind: emitter.kind, pos: emitter.pos, dir: emitter.dir ?? [0, 1, 0], size: emitter.size ?? 0.3, intensity: 1 }))
      for (let frame = 0; frame < 90; frame++) effects.update(1 / 30, active)
      const sprites = requests.filter((request) => SPRITES.has(request.effect))
      if (sprites.length > 0) wrong.push(`${type.id}: ${sprites.length} ponto(s) ${[...new Set(sprites.map((request) => request.effect))].join(', ')} no lugar do fogo (${emitters.filter((emitter) => emitter.kind === 'flame').length} chama(s), ${emitters.filter((emitter) => emitter.kind !== 'flame').map((emitter) => emitter.kind).join(', ')})`)
      const pooled = effects.stats().byKind
      if (pooled.fire > 0 || pooled.smoke > 0) wrong.push(`${type.id}: ${pooled.fire} de fogo e ${pooled.smoke} de fumaça em pontos do próprio efeito`)
      for (const emitter of emitters.filter((one) => one.kind !== 'flame')) {
        const wanted = emitter.kind === 'smoke' ? 'volumetric_smoke' : 'volumetric_fire'
        if (!requests.some((request) => request.effect === wanted)) wrong.push(`${type.id}: o emissor ${emitter.id} (${emitter.kind}) não acende ${wanted}`)
      }
    }
    expect(sources, 'fontes de fogo ou fumaça do catálogo').toBeGreaterThan(5)
    expect(wrong, `${wrong.length}:\n${wrong.join('\n')}`).toEqual([])
  })
})
