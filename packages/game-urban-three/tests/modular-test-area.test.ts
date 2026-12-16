// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { defaultPlantSpec, defaultUrbanProviders } from '@adatechnology/game-kit-defaults'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'

import { createUrbanTestModule, URBAN_AREA_ID } from '../src'
import { fakeDocument } from './fake-dom'
import { roomPhysics } from './support/room-physics'

vi.setConfig({ testTimeout: 600_000 })
afterEach(() => new Promise((resolve) => setImmediate(resolve)))

const stubRenderer = (): never => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as never
}

const makeRoom = (locale = 'pt-BR'): TestRoom => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  return createTestRoom({ physics: roomPhysics(), THREE, container, locale, catalog: [], renderer: stubRenderer(), ui: false })
}

describe('urban modular test area', () => {
  it('runs all 11 scenarios (8 base + 3 modular) green when includeModularScenarios is true', async () => {
    const room = makeRoom('en')
    const report = room.loadModule(
      createUrbanTestModule({
        locale: 'en',
        includeModularScenarios: true,
        document: fakeDocument,
        providers: defaultUrbanProviders(),
        plantSpec: defaultPlantSpec,
      }) as never,
    )
    expect(report.ok).toBe(true)
    expect(report.items).toHaveLength(18)
    expect(report.scenarios).toHaveLength(11)

    const scenarios = (room as unknown as { scenarios: { id: string }[] }).scenarios.filter((scenario) => scenario.id.startsWith('urban_'))
    expect(scenarios).toHaveLength(11)
    expect(scenarios.map((s) => s.id)).toEqual(
      expect.arrayContaining(['urban_modular_categories', 'urban_19_luminaires', 'urban_corridors_and_power']),
    )

    const run = await room.runScenarios(scenarios as never)
    const bad = run.results
      .filter((result) => !result.ok)
      .map((result) => `${result.id}: ${result.checks.filter((check) => !check.ok).map((check) => check.label).join('; ')}`)
    expect(bad).toEqual([])
    expect(run.passed).toBe(11)
    expect(run.failed).toBe(0)
  })

  it('spawns the modular showcase on compose_modular bench action and resets bench_objects to 0 on clear', () => {
    const room = makeRoom('en')
    room.loadModule(
      createUrbanTestModule({
        locale: 'en',
        includeModularScenarios: true,
        document: fakeDocument,
      }) as never,
    )
    const bench = room.bench(URBAN_AREA_ID)!
    expect(Number(room.metrics().module.bench_objects)).toBe(0)

    expect(bench.act('compose_modular')).toBe(true)
    const showcaseObjects = Number(room.metrics().module.bench_objects)
    expect(showcaseObjects).toBeGreaterThan(50)

    let modularShowcaseNodes = 0
    room.scene.traverse((node) => {
      if (node.userData.kitOrigin?.kind === 'modular-showcase') modularShowcaseNodes += 1
    })
    expect(modularShowcaseNodes).toBe(1)

    expect(bench.act('clear')).toBe(true)
    expect(Number(room.metrics().module.bench_objects)).toBe(0)

    let remainingShowcaseNodes = 0
    room.scene.traverse((node) => {
      if (node.userData.kitOrigin?.kind === 'modular-showcase') remainingShowcaseNodes += 1
    })
    expect(remainingShowcaseNodes).toBe(0)
  })
})
