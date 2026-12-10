/**
 * Fire, smoke and steam of every piece of furniture of the household catalogue lit with the host's effects world (docs/checklist-ajustes.md, "Fogo e fumaça: testes"):
 *   1. every fire or smoke emitter lights the SDK's 3D fire or smoke (`volumetric_fire`/`volumetric_smoke`) where it stands, and no sprite in its place;
 *   2. the smoke is the colour of its cause (`SMOKE_COLOR_OF_CAUSE` of game-contracts): a fire's smoke dark grey, a kettle's steam white;
 *   3. a burning piece carried 20 m away (a lantern, a camp stove) burns where it now is: its fire is lit there, within 5 cm, and the old one is put out; the
 *      ring of little flames of a burner or a lantern (the cones `effects.meshes.flames` draws) is drawn round the emitter where it now is;
 *   4. turned off, removed (`clear`) or thrown away (`dispose`), it leaves no fire or smoke lit in the host and no flame drawn.
 */
import { SMOKE_COLOR_OF_CAUSE } from '@adatechnology/game-contracts'
import type { ActiveEmitter } from '@adatechnology/game-interactables'
import { createHousehold } from '@adatechnology/game-interactables-household'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createEffects, createMeshApi } from '../../src'
import type { ParticleEffectRequest } from '../../src/routed-particles'

const household = createHousehold({ region: 'br', locale: 'en' })
const LASTING = new Set(['volumetric_fire', 'volumetric_smoke'])
const FRAME = 1 / 30
const lightnessOf = (color: number): number => Math.max((color >> 16) & 255, (color >> 8) & 255, color & 255) / 255

interface Recorder {
  readonly requests: ParticleEffectRequest[]
  readonly handles: Map<number, ParticleEffectRequest>
  readonly live: Set<number>
  readonly sink: { play(request: ParticleEffectRequest): number; stop(handle: unknown): void }
}

function recorder(): Recorder {
  const requests: ParticleEffectRequest[] = []
  const handles = new Map<number, ParticleEffectRequest>()
  const live = new Set<number>()
  let next = 0
  return {
    requests,
    handles,
    live,
    sink: {
      play(request) {
        requests.push(request)
        handles.set(++next, request)
        if (LASTING.has(request.effect)) live.add(next)
        return next
      },
      stop: (handle) => void live.delete(handle as number),
    },
  }
}

/** Every type with an emitter of fire, a flame (a burner, a lantern), smoke or steam, its emitters as the room turns them on. */
const SOURCES = household.types
  .map((type) => {
    const mesh = createMeshApi(THREE, { quality: 'game' })
    const spec = household.build(type.id, { seed: 3 }, mesh.api)
    const emitters: ActiveEmitter[] = (spec.emitters ?? [])
      .filter((emitter) => emitter.kind === 'fire' || emitter.kind === 'flame' || emitter.kind === 'smoke' || emitter.kind === 'steam')
      .map((emitter) => ({ id: emitter.id, object: type.id, kind: emitter.kind, pos: [...emitter.pos] as [number, number, number], dir: emitter.dir ?? [0, 1, 0], size: emitter.size ?? 0.3, intensity: 1 }))
    return { id: type.id, emitters }
  })
  .filter((source) => source.emitters.length > 0)

/** The cones of the rings of flames drawn now that are not round any of the burners (farther than its size and 5 cm), and a burner with none round it. */
function flamesAwayFrom(id: string, effects: ReturnType<typeof createEffects>, burners: readonly ActiveEmitter[]): string[] {
  if (burners.length === 0) return []
  const geometry = effects.meshes.flames.geometry
  const positions = geometry.getAttribute('position')
  const drawn = Math.min(positions.count, ((geometry.drawRange.count / 9) | 0) * 4)
  const near = (x: number, z: number, burner: ActiveEmitter): boolean => Math.hypot(x - burner.pos[0], z - burner.pos[2]) <= burner.size + 0.05
  const wrong: string[] = []
  const served = new Set<ActiveEmitter>()
  for (let vertex = 0; vertex < drawn; vertex++) {
    const x = positions.getX(vertex)
    const z = positions.getZ(vertex)
    const burner = burners.find((one) => near(x, z, one))
    if (burner) served.add(burner)
    else wrong.push(`${id}: um cone de chama em ${x.toFixed(2)}, ${z.toFixed(2)}, longe dos queimadores`)
  }
  for (const burner of burners) if (!served.has(burner)) wrong.push(`${id}: o queimador ${burner.id} sem chama desenhada onde está`)
  return wrong.slice(0, 4)
}

const run = (effects: ReturnType<typeof createEffects>, emitters: readonly ActiveEmitter[], seconds: number): void => {
  for (let frame = 0; frame < seconds * 30; frame++) effects.update(FRAME, emitters)
}

describe('fogo, fumaça e vapor dos móveis: cor pela causa, vão com a peça e apagam', () => {
  it('o catálogo tem fontes de fogo, de fumaça e de vapor', () => {
    const kinds = new Set(SOURCES.flatMap((source) => source.emitters.map((emitter) => emitter.kind)))
    expect([...kinds].sort()).toEqual(['fire', 'flame', 'smoke', 'steam'])
    expect(SOURCES.length).toBeGreaterThan(5)
  })

  it('todo emissor de fogo ou fumaça acende o fogo 3D do SDK onde está, nenhum sprite no lugar', () => {
    const wrong: string[] = []
    for (const source of SOURCES) {
      const lasting = source.emitters.filter((emitter) => emitter.kind === 'fire' || emitter.kind === 'smoke')
      if (lasting.length === 0) continue
      const { requests, handles, live, sink } = recorder()
      const effects = createEffects(THREE, { scene: new THREE.Scene(), camera: null, effects: () => sink })
      run(effects, lasting, 1)
      const sprites = requests.filter((request) => !LASTING.has(request.effect))
      if (sprites.length > 0) wrong.push(`${source.id}: ${sprites.length} sprite(s) ${[...new Set(sprites.map((one) => one.effect))].join(', ')} no lugar do fogo 3D`)
      for (const emitter of lasting) {
        const lit = [...live].some((handle) => Math.hypot(handles.get(handle)!.point[0] - emitter.pos[0], handles.get(handle)!.point[2] - emitter.pos[2]) < 0.05)
        if (!lit) wrong.push(`${source.id}: o emissor ${emitter.id} (${emitter.kind}) não acendeu fogo 3D onde está`)
      }
    }
    expect(wrong, wrong.join('\n')).toEqual([])
  })

  it('toda fumaça de fogo é cinza-escuro (a cor da causa) e todo vapor é branco', () => {
    const wrong: string[] = []
    for (const source of SOURCES) {
      const { requests, sink } = recorder()
      const effects = createEffects(THREE, { scene: new THREE.Scene(), camera: null, effects: () => sink })
      run(effects, source.emitters, 3)
      for (const request of requests.filter((one) => LASTING.has(one.effect))) {
        if (request.values.smokeColor !== SMOKE_COLOR_OF_CAUSE.fire) wrong.push(`${source.id}: ${request.effect} com fumaça 0x${(request.values.smokeColor ?? 0).toString(16)}, não a do fogo`)
      }
      if (source.emitters.some((emitter) => emitter.kind === 'steam')) {
        const steam = requests.filter((one) => one.effect === 'particle_puff')
        if (steam.length === 0) wrong.push(`${source.id}: o vapor não saiu`)
        for (const puff of steam) if (lightnessOf(puff.values.color ?? 0) < 0.8) wrong.push(`${source.id}: vapor 0x${(puff.values.color ?? 0).toString(16)} não é branco`)
      }
    }
    expect(wrong, wrong.join('\n')).toEqual([])
  })

  it('levada 20 m, a peça acesa queima onde está: o fogo novo nasce a menos de 5 cm do emissor e o velho apaga', () => {
    const wrong: string[] = []
    for (const source of SOURCES) {
      const burning = source.emitters.filter((emitter) => emitter.kind !== 'steam')
      if (burning.length === 0) continue
      const { requests, handles, live, sink } = recorder()
      const effects = createEffects(THREE, { scene: new THREE.Scene(), camera: null, effects: () => sink })
      run(effects, burning, 1)
      const lit = live.size
      const moved = burning.map((emitter) => ({ ...emitter, pos: [emitter.pos[0] + 20, emitter.pos[1], emitter.pos[2] + 5] as [number, number, number] }))
      const before = requests.length
      run(effects, moved, 1)
      if (live.size !== lit) wrong.push(`${source.id}: ${lit} fogo(s) antes, ${live.size} depois de levar`)
      for (const handle of live) {
        const request = handles.get(handle)!
        const near = moved.some((emitter) => Math.hypot(request.point[0] - emitter.pos[0], request.point[2] - emitter.pos[2]) < 0.05)
        if (!near) wrong.push(`${source.id}: ${request.effect} aceso em ${request.point.map((value) => value.toFixed(2))}, longe da peça`)
      }
      const lasting = moved.filter((emitter) => emitter.kind !== 'flame')
      if (lasting.length > 0 && !requests.slice(before).some((request) => LASTING.has(request.effect))) wrong.push(`${source.id}: nada se acendeu onde a peça foi`)
      wrong.push(...flamesAwayFrom(source.id, effects, moved.filter((emitter) => emitter.kind === 'flame')))
    }
    expect(wrong, wrong.join('\n')).toEqual([])
  })

  for (const ending of ['apagada', 'clear', 'dispose'] as const) {
    it(`${ending}: nenhum fogo ou fumaça fica aceso no host`, () => {
      const wrong: string[] = []
      for (const source of SOURCES) {
        const { live, sink } = recorder()
        const effects = createEffects(THREE, { scene: new THREE.Scene(), camera: null, effects: () => sink })
        run(effects, source.emitters, 1)
        if (ending === 'apagada') run(effects, source.emitters.map((emitter) => ({ ...emitter, intensity: 0 })), 0.2)
        else if (ending === 'clear') effects.clear()
        else effects.dispose()
        if (live.size > 0) wrong.push(`${source.id}: ${live.size} aceso(s)`)
        if (ending !== 'dispose' && effects.meshes.flames.visible) wrong.push(`${source.id}: chama ainda desenhada`)
      }
      expect(wrong, wrong.join('\n')).toEqual([])
    })
  }
})
