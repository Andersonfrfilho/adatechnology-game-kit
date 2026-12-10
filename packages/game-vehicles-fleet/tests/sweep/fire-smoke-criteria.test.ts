/**
 * Fire and smoke of every vehicle of the fleet against the effects world itself (`createVfx` of game-vfx, as the room's host draws them), docs/checklist-ajustes.md
 * "Fogo e fumaça: testes":
 *   2. the smoke is the colour of its cause (`SMOKE_COLOR_OF_CAUSE` of game-contracts: steam white, oil black, a fire's smoke dark grey), measured on the puffs
 *      the world draws, by the emitter that asked for it;
 *   3. driven 20 m away, every fire and plume of the wreck rides with it: each lasting fire went the whole drive and stays within 5 cm of its source; only the fires of the
 *      emitters laid in the world (`world: true`: the fuel that ran out and burns on the ground) stay where they were;
 *   4. disposed, the vehicle leaves no fire, smoke or fire light in the world.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { SMOKE_COLOR_OF_CAUSE } from '@adatechnology/game-contracts'
import { createVehicleKit } from '@adatechnology/game-vehicles'
import type { ParticleEffectRequest, VehicleContext, VehicleKit } from '@adatechnology/game-vehicles'
import { createVfx, hexToLinearRgb } from '@adatechnology/game-vfx'
import type { VfxWorld } from '@adatechnology/game-vfx'
import { fleetVehicleIds, installFleet } from '../../src'
import { fakeDocument } from '../helpers/fake-dom'

const FRAME = 1 / 30
const DRIVE: readonly [number, number, number] = [20, 0, 6]

/** Lightness (the brightest channel, 0 to 1) a smoke of each cause must have: steam white, oil black, a fire's smoke dark grey. */
const LIGHTNESS: Readonly<Record<keyof typeof SMOKE_COLOR_OF_CAUSE, readonly [number, number]>> = { steam: [0.8, 1], oil: [0, 0.15], fire: [0.2, 0.45] }
const lightnessOf = (color: number): number => Math.max((color >> 16) & 255, (color >> 8) & 255, color & 255) / 255

interface Played {
  readonly request: ParticleEffectRequest
  readonly handle: number | null
}

/** A host's sink over the effects world: an explosion of the catalogue by id, else a recipe or the 3D fire (`createVfxRenderer(...).play` of game-vfx-three). */
function sinkOver(vfx: VfxWorld, played: Played[]) {
  return {
    play(request: ParticleEffectRequest) {
      const handle = vfx.explosion(request.effect, request.point) ?? vfx.play(request.effect, request.point, { values: request.values, ...(request.track ? { track: request.track } : {}) })
      played.push({ request, handle })
      return handle
    },
    stop: (handle: unknown) => vfx.stop(handle as number),
  }
}

const tick = (kit: VehicleKit, vehicle: VehicleContext, vfx: VfxWorld, seconds: number): void => {
  for (let frame = 0; frame < seconds * 30; frame++) {
    kit.tick(vehicle, FRAME)
    vfx.update(FRAME)
  }
}

/** The wreck: every zone destroyed (engine, radiator, battery, tank, floor), the engine stopped so no exhaust puffs. */
function wreck(key: string): { kit: VehicleKit; vehicle: VehicleContext; vfx: VfxWorld; played: Played[] } {
  const vfx = createVfx({ seed: 11 })
  const played: Played[] = []
  const sink = sinkOver(vfx, played)
  const kit = createVehicleKit({ THREE, document: fakeDocument, locale: 'en', effects: () => sink })
  installFleet(kit)
  const vehicle = kit.build(key)
  vehicle.engineRunning = false
  kit.applyZones(vehicle, { health: Object.fromEntries(vehicle.zones.map((zone: { id: string }) => [zone.id, 0])) })
  tick(kit, vehicle, vfx, 2)
  return { kit, vehicle, vfx, played }
}

describe('fogo e fumaça de todo veículo no mundo de efeitos: cor pela causa, acompanham o veículo e apagam ao sair', () => {
  it('a tabela de cores: vapor branco, óleo preto, fumaça de fogo cinza-escuro', () => {
    for (const [cause, [low, high]] of Object.entries(LIGHTNESS)) {
      const lightness = lightnessOf(SMOKE_COLOR_OF_CAUSE[cause as keyof typeof SMOKE_COLOR_OF_CAUSE])
      expect(lightness, cause).toBeGreaterThanOrEqual(low)
      expect(lightness, cause).toBeLessThanOrEqual(high)
    }
  })

  for (const key of fleetVehicleIds) {
    it(`${key}: destruído, cada fumaça na cor da causa; andou 20 m e o fogo foi junto; descartado, nada fica aceso`, () => {
      const { kit, vehicle, vfx, played } = wreck(key)
      const wrong: string[] = []
      const causes = new Set(Object.values(SMOKE_COLOR_OF_CAUSE))
      const lasting = played.filter((entry) => entry.request.effect === 'volumetric_fire' || entry.request.effect === 'volumetric_smoke')
      const burning = vehicle.emitters.filter((emitter: { kind: string }) => emitter.kind !== 'exhaust')
      // a vehicle with nothing to burn (a bicycle) lights nothing
      expect(lasting.length > 0, `${key}: ${burning.length} emissor(es) e ${lasting.length} fogo(s) ou fumaça(s) na carcaça`).toBe(burning.length > 0)
      if (burning.length === 0) return
      for (const { request } of lasting) {
        const color = request.values.smokeColor
        if (color === undefined || !causes.has(color)) wrong.push(`${request.effect}: fumaça 0x${(color ?? 0).toString(16)} fora da tabela de causas`)
      }
      // the puffs the world drew carry the colour that was asked
      const asked = new Set(lasting.map((entry) => entry.request.values.smokeColor).filter((color): color is number => color !== undefined).map((color) => hexToLinearRgb(color).join()))
      for (const puff of vfx.pools().puffs.items) if (!asked.has(puff.color.join())) wrong.push(`uma bolinha desenhada em ${puff.color.join()} que ninguém pediu`)

      const before = new Map(vfx.fires().map((fire) => [fire.handle, [fire.x, fire.y, fire.z] as const]))
      expect(before.size).toBeGreaterThan(0)
      vehicle.vehicle.position.set(vehicle.vehicle.position.x + DRIVE[0], vehicle.vehicle.position.y + DRIVE[1], vehicle.vehicle.position.z + DRIVE[2])
      tick(kit, vehicle, vfx, 1)
      const onTheGround = vehicle.emitters.filter((emitter: { kind: string; world?: boolean }) => emitter.world && emitter.kind !== 'exhaust').length
      const trackOf = new Map(lasting.map((entry) => [entry.handle, entry.request.track]))
      let stayed = 0
      for (const fire of vfx.fires()) {
        const was = before.get(fire.handle)
        if (!was) continue
        if (Math.hypot(fire.x - was[0], fire.z - was[2]) < 0.01) {
          stayed++
          continue
        }
        // the fire is on its source as the vehicle has it now (a boat bobs on the waves as it goes), and the source went the whole drive
        const source = trackOf.get(fire.handle)?.()?.point
        if (!source) {
          wrong.push(`o fogo ${fire.handle} se moveu sem uma fonte que o leve`)
          continue
        }
        const off = Math.hypot(fire.x - source[0], fire.z - source[2])
        const went = Math.hypot(fire.x - was[0], fire.z - was[2])
        if (off > 0.05 || went < Math.hypot(DRIVE[0], DRIVE[2]) - 0.5) wrong.push(`o fogo ${fire.handle} ficou ${off.toFixed(3)} m da fonte e andou ${went.toFixed(2)} m`)
      }
      if (stayed > onTheGround) wrong.push(`${stayed} fogo(s) ficaram para trás, e só ${onTheGround} queimam no chão`)
      if (vfx.fires().filter((fire) => before.has(fire.handle)).length === 0) wrong.push('nenhum fogo durou para andar com o veículo')

      kit.dispose(vehicle)
      vfx.update(FRAME)
      if (vfx.stats().fires > 0) wrong.push(`${vfx.stats().fires} fogo(s) aceso(s) depois do descarte`)
      for (let frame = 0; frame < 30 * 8; frame++) vfx.update(FRAME)
      const stats = vfx.stats()
      if (stats.puffs + stats.fireLights > 0) wrong.push(`${stats.puffs} bolinha(s) e ${stats.fireLights} luz(es) de fogo 8 s depois do descarte`)
      expect(wrong, `${key}:\n${wrong.join('\n')}`).toEqual([])
    })
  }
})
