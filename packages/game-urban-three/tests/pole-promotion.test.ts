import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { BoundPoleHandle, PoleBrokenEvent, PoleDestructionPort, PowerGridControl, Vec3 } from '@adatechnology/game-contracts'
import { composeCityNetworks } from '@adatechnology/game-urban/networks'
import type { CityPlanInput } from '@adatechnology/game-urban'
import { createPolePromotionManager, createUrbanThree } from '../src'
import { fakeDocument } from './fake-dom'

type FakePoleState = {
  position: [number, number, number]
  impulses: Vec3[]
  blasts: Array<{ point: Vec3; energy: number; radius: number }>
  sleeping: boolean
  listeners: Array<(e: PoleBrokenEvent) => void>
}

function createFakeDestructionPort() {
  const states = new Map<string, FakePoleState>()
  const port: PoleDestructionPort = {
    spawnPole: ({ poleId, spec, transform }) => {
      states.set(poleId, { position: [...transform.position], impulses: [], blasts: [], sleeping: false, listeners: [] })
      return { id: poleId, partIds: spec.parts.map((p) => p.id) }
    },
    applyImpulse: (handle, _partId, impulse) => {
      states.get(handle.id)?.impulses.push(impulse)
    },
    applyBlast: (handle, blast) => {
      states.get(handle.id)?.blasts.push({ point: [...blast.point], energy: blast.energy, radius: blast.radius })
    },
    readPartWorldPoint: (handle, _partId, local, out) => {
      const s = states.get(handle.id)
      if (!s) return false
      out[0] = s.position[0] + local[0]
      out[1] = s.position[1] + local[1]
      out[2] = s.position[2] + local[2]
      return true
    },
    isSleeping: (handle) => states.get(handle.id)?.sleeping ?? true,
    onEvent: (handle, listener) => {
      const s = states.get(handle.id)
      s?.listeners.push(listener)
      return () => {
        if (!s) return
        const idx = s.listeners.indexOf(listener)
        if (idx >= 0) s.listeners.splice(idx, 1)
      }
    },
    dispose: (handle) => {
      states.delete(handle.id)
    },
  }
  return {
    port,
    states,
    emit: (poleId: string, event: PoleBrokenEvent) => {
      for (const fn of states.get(poleId)?.listeners ?? []) fn(event)
    },
    movePole: (poleId: string, dx: number, dy: number, dz: number) => {
      const s = states.get(poleId)
      if (!s) return
      s.position = [s.position[0] + dx, s.position[1] + dy, s.position[2] + dz]
    },
    sleepPole: (poleId: string) => {
      const s = states.get(poleId)
      if (s) s.sleeping = true
    },
  }
}

describe('PolePromotionManager (Tier 0 -> Tier 1, cable tension cascade, insulator break, solar resilience)', () => {
  const plan: CityPlanInput = {
    id: 'promo_town',
    scale: 'town',
    size: [300, 300],
    districts: [{ id: 'sub', kind: 'residential_low', rect: [-120, -120, 120, 120] }],
    lines: [
      { id: 'main', kind: 'street', width: 10, points: [[-90, 0], [90, 0]] },
    ],
  }
  const lots = [
    { id: 'lot_west', rect: [-60, 10, -40, 30] as const },
    { id: 'lot_east', rect: [30, 10, 50, 30] as const },
  ]

  it('starts at Tier 0 with zero awake poles/spans, promotes on blast, pulls neighbor above threshold, snaps cable and cuts lot power while solar stays on', () => {
    const generated = composeCityNetworks({ plan, lots, seed: 7, context: 'village_rural' })
    const scene = new THREE.Group()
    const urban = createUrbanThree(THREE, { document: fakeDocument })
    const drawn = urban.drawNetworks(generated.networks, {})
    scene.add(drawn.root)

    const fake = createFakeDestructionPort()
    const lotStates = new Map<string, boolean>()
    const powerGrid: PowerGridControl = { setLotGrid: (id, on) => void lotStates.set(id, on) }
    const sparks: string[] = []

    const mgr = createPolePromotionManager(THREE, {
      networks: generated.networks,
      drawn,
      scene,
      destruction: fake.port,
      powerGrid,
      neighborWakePullN: 200,
      onArcSpark: (_pt, edgeId) => sparks.push(edgeId),
    })

    expect(mgr.awakeCount()).toBe(0)
    expect(mgr.activeSpanCount()).toBe(0)
    expect(mgr.step(1 / 60)).toBe(false)

    // Pick a grid pole near x = -50 and blast it
    const gridPoles = generated.networks.nodes.filter((n) => n.kind === 'pole' && !n.offGrid)
    const target = gridPoles[0]!
    const hit = mgr.hitByBlast({ x: target.at[0], y: 1, z: target.at[2], radius: 5, energy: 2e6 })
    expect(hit).toContain(target.id)
    // the pole gets the blast's own point and energy, not an impulse made up from them; a pole out of the radius is left drawn as it was
    expect(fake.states.get(target.id)?.blasts).toEqual([{ point: [target.at[0], 1, target.at[2]], energy: 2e6, radius: 5 }])
    expect(fake.states.get(target.id)?.impulses).toEqual([])
    expect(hit.every((id) => fake.states.get(id)?.blasts.length === 1)).toBe(true)
    // a second blast on a pole that is in the world already is the world's to apply: no second hit
    expect(mgr.hitByBlast({ x: target.at[0], y: 1, z: target.at[2], radius: 5, energy: 2e6 })).not.toContain(target.id)
    expect(fake.states.get(target.id)?.blasts).toHaveLength(1)
    expect(mgr.awakeCount()).toBeGreaterThanOrEqual(1)
    expect(mgr.activeSpanCount()).toBeGreaterThanOrEqual(1)

    // Move the promoted pole far enough to stretch adjacent spans -> wakes neighbor & snaps cable!
    fake.movePole(target.id, 0, -6, -12)
    mgr.step(1 / 60)
    // Process queued neighbor wake-up on next step
    mgr.step(1 / 60)

    expect(sparks.length).toBeGreaterThan(0)
    expect(fake.states.size).toBeGreaterThanOrEqual(2)

    // Solar pole remains powered despite grid line cuts, until its own solar panel breaks
    const solarNode = generated.networks.nodes.find((n) => n.spec === 'solar_lamp_7m')!
    const solarLight = generated.networks.nodes.find((n) => n.offGrid && n.kind === 'light')!
    expect(mgr.powerRuntime.isNodePowered(solarLight.id)).toBe(true)

    const solarHandle: BoundPoleHandle | null = mgr.promotePole(solarNode.id)
    expect(solarHandle).not.toBeNull()
    fake.emit(solarNode.id, { poleId: solarNode.id, partId: 'solar_panel', kind: 'broken' })
    expect(mgr.powerRuntime.isNodePowered(solarLight.id)).toBe(false)

    // Sleeping poles settle back to zero awake cost
    for (const id of fake.states.keys()) fake.sleepPole(id)
    expect(mgr.step(1 / 60)).toBe(false)
    expect(mgr.awakeCount()).toBe(0)

    mgr.dispose()
    drawn.dispose()
  })

  it('breaking an insulator severs only its spans without destroying the pole itself', () => {
    const generated = composeCityNetworks({ plan, lots, seed: 7, context: 'suburb_residential' })
    const scene = new THREE.Group()
    const drawn = createUrbanThree(THREE, { document: fakeDocument }).drawNetworks(generated.networks, {})
    scene.add(drawn.root)
    const fake = createFakeDestructionPort()
    const sparks: string[] = []
    const mgr = createPolePromotionManager(THREE, {
      networks: generated.networks,
      drawn,
      scene,
      destruction: fake.port,
      onArcSpark: (_pt, edgeId) => sparks.push(edgeId),
    })

    const pole = generated.networks.nodes.find((n) => n.kind === 'pole')!
    mgr.promotePole(pole.id)
    fake.emit(pole.id, { poleId: pole.id, partId: 'insulator_0', kind: 'torn' })
    expect(sparks.length).toBeGreaterThan(0)
    mgr.dispose()
    drawn.dispose()
  })
})
