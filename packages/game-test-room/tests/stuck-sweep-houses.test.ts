// Varredura de lugares onde o jogador fica preso nas salas da casa (docs/checklist-ajustes.md 10.18): as casas do lote (`?area=floorplan_area`, várias plantas e
// sementes, com o quintal em volta), a casa e o quintal em mesas (`?area=house_tables`) e a casa completa (`?area=house_complete`), cada uma montada como a página
// monta (`loadInto` das áreas de exemplo), com o mundo de física da sala. De todo ponto onde um corpo cabe em pé o jogador tem de sair.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { TestRoom } from '../src'
import { makeRoom } from './helpers'
import { fakeDocument } from './support/fake-document'
import { roomPhysics } from './support/room-physics'
import { sweepRegion } from './support/stuck-sweep'
import type { Region, SweepResult } from './support/stuck-sweep'

const STEP = 1 / 60
const FLOORPLAN = '../../../examples/floorplan-test-area/src/entry.js'
const FURNITURE = '../../../examples/interactables-test-area/src/entry.js'
/** Ground floor only: a spot under this (m) over the ground; the upper floors and the roofs are reached by the stairs and the climb from these. */
const CEILING = 2.4
/** The sweep of a house walks the player for minutes: it runs in its own lane (`pnpm --filter @adatechnology/game-test-room test:sweep`), not in every push. */
const SWEEP_LANE = process.env.STUCK_SWEEP === '1'

const run = (room: TestRoom, seconds: number): void => {
  for (let t = 0; t < seconds; t += STEP) room.update(STEP, { live: true })
}
export const report = (results: readonly SweepResult[]): string =>
  results
    .map((r) => `${r.region}: ${r.spots} pontos (${r.points} na grade), saiu andando ${r.by.walk}, subindo ${r.by.climb}, pela escada ${r.by.ladder}, presos ${r.stuck.length}${r.stuck.length ? ': ' + r.stuck.map((s) => s.at.map((v) => v.toFixed(2)).join(' ') + ' -> [' + s.leadsTo.map((p) => p.map((v) => v.toFixed(2)).join(' ')).join('; ') + ']').join(' | ') : ''}`)
    .join('\n')

/** The box of what the room drew for its modules, on the floor plane, grown by `margin`. */
function regionOf(name: string, root: THREE.Object3D, margin: number): Region {
  const box = new THREE.Box3().setFromObject(root)
  return { name, minX: box.min.x - margin, maxX: box.max.x + margin, minZ: box.min.z - margin, maxZ: box.max.z + margin }
}

type FloorplanArea = { readonly houses: ReadonlyArray<{ readonly house: { readonly group: THREE.Object3D } }>; build(): void }
type FloorplanEntry = { createModule(options: Record<string, unknown>): FloorplanArea & Parameters<TestRoom['loadModule']>[0] }

describe.runIf(SWEEP_LANE)('varredura: o jogador sempre sai das casas e do quintal', () => {
  const houses: ReadonlyArray<{ template: string; seed: number }> = [
    { template: 'single_storey_a', seed: 1 },
    { template: 'single_storey_a', seed: 2 },
    { template: 'mid_modern_single_storey', seed: 3 },
    { template: 'townhouse', seed: 1 },
  ]
  for (const { template, seed } of houses)
    it(`a casa ${template} semente ${seed} e o lote em volta`, { timeout: 1200000 }, async () => {
      const physics = roomPhysics()
      const room = makeRoom({ physics, arenaSize: 40, scenery: { table: null, shelf: null, target_wall: null } as never })
      try {
        const { createModule } = (await import(/* @vite-ignore */ FLOORPLAN)) as FloorplanEntry
        const area = createModule({ world: room.world, renderer: room.renderer, arenaSize: 40, locale: 'en', template, seed, house: { document: fakeDocument } })
        room.loadModule(area)
        room.openArea('floorplan_area')
        area.build()
        run(room, 2)
        const root = area.houses[0]?.house.group
        expect(root).toBeTruthy()
        const region = regionOf(`${template}#${seed}`, root!, 1)
        const started = performance.now()
        const result = sweepRegion(room, physics.world, region, { spacing: 1, ceiling: CEILING, floor: -0.5 })
        console.log(report([result]), `${((performance.now() - started) / 1000).toFixed(0)} s`)
        expect(result.spots).toBeGreaterThan(30)
        expect(result.stuck, report([result])).toEqual([])
      } finally {
        room.dispose()
      }
    })
})

describe.runIf(SWEEP_LANE)('varredura: o jogador sempre sai da casa em mesas e da casa completa', () => {
  for (const area of ['house_tables', 'house_complete'] as const)
    it(`a área ${area}`, { timeout: 1800000 }, async () => {
      const physics = roomPhysics()
      const room = makeRoom({ physics, arenaSize: area === 'house_complete' ? 40 : 24, scenery: { table: null, shelf: null, target_wall: null } as never })
      try {
        const { loadInto } = (await import(/* @vite-ignore */ FURNITURE)) as { loadInto(room: TestRoom, options: Record<string, unknown>): unknown }
        loadInto(room, { locale: 'en', vehicles: false, vehicles_proving: false, urban: false, crowd: false, stories: false, audio: false, soundCheck: false, weather: false, houseConnections: false })
        room.openArea(area)
        run(room, 3)
        const box = new THREE.Box3()
        for (const so of room.spawned()) box.expandByObject(so.root)
        const region: Region = { name: area, minX: box.min.x - 1, maxX: box.max.x + 1, minZ: box.min.z - 1, maxZ: box.max.z + 1 }
        const result = sweepRegion(room, physics.world, region, { spacing: 1.5, ceiling: CEILING, floor: -0.5 })
        console.log(report([result]))
        expect(result.spots).toBeGreaterThan(50)
        expect(result.stuck, report([result])).toEqual([])
      } finally {
        room.dispose()
      }
    })
})
