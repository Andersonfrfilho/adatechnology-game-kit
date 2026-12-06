// Varredura de lugares onde o jogador fica preso (docs/checklist-ajustes.md 10.18): em cada área da sala o jogador é posto em todo ponto de uma grade onde
// um corpo cabe em pé, e de cada um tem de sair andando, pulando e subindo, ou pela escada. Um ponto de onde não sai é defeito (corrigido na causa, no SDK).
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { furnitureSpec } from '@adatechnology/game-floorplan-three'
import type { DestructibleSpec } from '@adatechnology/game-destruction'
import type { TestableModule } from '@adatechnology/game-contracts'
import type { ScenarioContext } from '../src'
import { makeRoom } from './helpers'
import { fakeDocument } from './support/fake-document'
import { roomPhysics } from './support/room-physics'
import { sweepRegion } from './support/stuck-sweep'
import type { SweepResult } from './support/stuck-sweep'

const STEP = 1 / 60
const report = (results: readonly SweepResult[]): string =>
  results.map((r) => `${r.region}: ${r.spots} pontos (${r.points} na grade), saiu andando ${r.by.walk}, subindo ${r.by.climb}, pela escada ${r.by.ladder}, presos ${r.stuck.length}${r.stuck.length ? ': ' + r.stuck.map((s) => s.at.map((v) => v.toFixed(2)).join(' ') + ' -> [' + s.leadsTo.map((p) => p.map((v) => v.toFixed(2)).join(' ')).join('; ') + ']').join(' | ') : ''}`).join('\n')

const pool = furnitureSpec(THREE, 'pool', { document: fakeDocument, options: { chairs: false } })
const poolModule: TestableModule<ScenarioContext> = {
  id: 'pools',
  name: 'Pools',
  group: 'Pools',
  items: () => [{ id: 'furniture_pool', name: 'Pool', movable: true, build: (T) => pool.build(T as typeof THREE), spec: pool.spec as DestructibleSpec, ...(pool.pits ? { pits: pool.pits } : {}), ...(pool.ladders ? { ladders: pool.ladders } : {}) }],
  scenarios: () => [],
}

describe('varredura: o jogador sempre sai de onde está', () => {
  it('a piscina cavada: de todo ponto da água e do deck', { timeout: 600000 }, () => {
    const physics = roomPhysics()
    const room = makeRoom({ physics, scenery: { table: null, shelf: null, target_wall: null } as never })
    try {
      room.loadModule(poolModule)
      room.spawn('furniture_pool', [0, 0, -8], 0)
      for (let i = 0; i < 60; i++) room.update(STEP, { live: true })
      const [x0, z0, x1, z1] = pool.pits![0]!.rect
      const result = sweepRegion(room, physics.world, { name: 'piscina', minX: x0 - 0.5, maxX: x1 + 0.5, minZ: -8 + z0 - 0.5, maxZ: -8 + z1 + 0.5 }, { spacing: 0.75, ceiling: 3, floor: -3 })
      console.log(report([result]))
      expect(result.spots).toBeGreaterThan(20)
      expect(result.stuck, report([result])).toEqual([])
    } finally {
      room.dispose()
    }
  })
})
