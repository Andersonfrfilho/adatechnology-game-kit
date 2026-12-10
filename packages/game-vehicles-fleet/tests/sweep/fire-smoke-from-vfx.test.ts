/**
 * Varredura do fogo e da fumaça dos veículos (CLAUDE.md §2 e §7; o fogo e a fumaça são do `game-vfx`): todo modelo da frota aceso, explodido, danificado até o fim,
 * queimado e tombado, com o mundo de efeitos do host. O fogo é o fogo 3D do SDK (`volumetric_fire`), a fumaça é a fumaça 3D (`volumetric_smoke`), uma por fonte, que
 * acompanha o veículo; nenhuma nuvem de pontos brilhantes (`particle_glow`) nem de bolinhas (`particle_puff`) faz o papel de fogo ou de fumaça. O que sobra como ponto é
 * poeira e faísca de verdade. A falha lista cada modelo e cada cenário.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createVehicleKit } from '@adatechnology/game-vehicles'
import type { ParticleEffectRequest, VehicleContext, VehicleKit } from '@adatechnology/game-vehicles'
import { fleetVehicleIds, installFleet } from '../../src'
import { fakeDocument } from '../helpers/fake-dom'

/** A poeira da queda do veículo é o único ponto `particle_puff` que sobra com o motor desligado (`DUST_COLOR` do `routed-particles.ts`). */
const DUST_COLOR = 0x6e6658
const FIRE = 'volumetric_fire'
const SMOKE = 'volumetric_smoke'
const FRAME = 1 / 30

type Scenario = { readonly name: string; readonly run: (kit: VehicleKit, vehicle: VehicleContext) => void }

const tick = (kit: VehicleKit, vehicle: VehicleContext, seconds: number): void => {
  for (let frame = 0; frame < seconds * 30; frame++) kit.tick(vehicle, FRAME)
}

const SCENARIOS: readonly Scenario[] = [
  { name: 'pavio aceso e explosão', run: (kit, vehicle) => (kit.explode(vehicle, { delay: 1.5 }), tick(kit, vehicle, 9)) },
  { name: 'explosão na hora e peças em voo', run: (kit, vehicle) => (kit.explode(vehicle, { now: true }), tick(kit, vehicle, 8)) },
  { name: 'tanque em chamas', run: (kit, vehicle) => (kit.blastDamage(vehicle, 250), tick(kit, vehicle, 3)) },
  {
    name: 'todas as zonas destruídas (motor, radiador, bateria, tanque, assoalho)',
    run: (kit, vehicle) => (kit.applyZones(vehicle, { health: Object.fromEntries(vehicle.zones.map((zone: { id: string }) => [zone.id, 0])) }), tick(kit, vehicle, 3)),
  },
  { name: 'casco queimado', run: (kit, vehicle) => (kit.applyZones(vehicle, { health: {}, flags: { burnt: true } }), tick(kit, vehicle, 3)) },
  { name: 'tombado', run: (kit, vehicle) => (kit.roll(vehicle, 1), tick(kit, vehicle, 6)) },
]

function playScenario(key: string, scenario: Scenario): ParticleEffectRequest[] {
  const requests: ParticleEffectRequest[] = []
  const handles = new Set<number>()
  let next = 1
  const sink = {
    play: (request: ParticleEffectRequest) => {
      requests.push(request)
      handles.add(next)
      return next++
    },
    stop: () => undefined,
  }
  const kit = createVehicleKit({ THREE, document: fakeDocument, locale: 'en', effects: () => sink })
  installFleet(kit)
  const vehicle = kit.build(key)
  // um motor parado não solta fumaça de escapamento: o que sai como ponto aqui é só o que não é fogo nem fumaça de fonte
  vehicle.engineRunning = false
  scenario.run(kit, vehicle)
  kit.dispose(vehicle)
  return requests
}

describe('fogo e fumaça de todo veículo da frota são o fogo 3D do game-vfx', () => {
  it('a frota tem os 69 modelos', () => {
    expect(fleetVehicleIds.length).toBeGreaterThanOrEqual(69)
  })

  for (const key of fleetVehicleIds) {
    it(`${key}: aceso, explodido, danificado, queimado e tombado pede fogo e fumaça volumétricos, nunca pontos no lugar deles`, () => {
      const wrong: string[] = []
      let lit = 0
      for (const scenario of SCENARIOS) {
        const requests = playScenario(key, scenario)
        const glow = requests.filter((request) => request.effect === 'particle_glow')
        const puffs = requests.filter((request) => request.effect === 'particle_puff' && request.values.color !== DUST_COLOR)
        if (glow.length > 0) wrong.push(`${scenario.name}: ${glow.length} ponto(s) particle_glow no lugar do fogo`)
        if (puffs.length > 0) wrong.push(`${scenario.name}: ${puffs.length} bolinha(s) particle_puff no lugar da fumaça`)
        lit += requests.filter((request) => request.effect === FIRE || request.effect === SMOKE).length
      }
      expect(lit, `${key}: nenhum fogo ou fumaça volumétricos em nenhum cenário`).toBeGreaterThan(0)
      expect(wrong, `${key}:\n${wrong.join('\n')}`).toEqual([])
    })
  }
})
