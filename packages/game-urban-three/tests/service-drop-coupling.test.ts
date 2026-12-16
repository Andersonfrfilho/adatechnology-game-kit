import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { PoleBrokenEvent, PoleDestructionPort, PowerGridControl, UtilityConnection, Vec3 } from '@adatechnology/game-contracts'
import { composeCityNetworks } from '@adatechnology/game-urban/networks'
import type { CityPlanInput } from '@adatechnology/game-urban'
import { createPolePromotionManager, createUrbanThree } from '../src'
import type { ExternalConnectionEndpoint } from '../src'
import { fakeDocument } from './fake-dom'

type FakePoleState = {
  position: [number, number, number]
  sleeping: boolean
  listeners: Array<(e: PoleBrokenEvent) => void>
}

function createFakeDestructionPort() {
  const states = new Map<string, FakePoleState>()
  const port: PoleDestructionPort = {
    spawnPole: ({ poleId, spec, transform }) => {
      states.set(poleId, { position: [...transform.position], sleeping: false, listeners: [] })
      return { id: poleId, partIds: spec.parts.map((p) => p.id) }
    },
    applyImpulse: () => {},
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
    movePole: (poleId: string, dx: number, dy: number, dz: number) => {
      const s = states.get(poleId)
      if (!s) return
      s.position = [s.position[0] + dx, s.position[1] + dy, s.position[2] + dz]
    },
  }
}

function buildSingleLotScenario() {
  const plan: CityPlanInput = {
    id: 'drop_coupling_town',
    scale: 'town',
    size: [200, 200],
    districts: [{ id: 'sub', kind: 'residential_low', rect: [-80, -80, 80, 80] }],
    lines: [{ id: 'main', kind: 'street', width: 10, points: [[-60, 0], [60, 0]] }],
  }
  const lots = [{ id: 'lot_a', rect: [-10, -25, 10, -7.5] as const }]
  const generated = composeCityNetworks({ plan, lots, seed: 3 })
  const dropEdge = generated.networks.edges.find((e) => e.kind === 'service_drop')!
  const connNode = generated.networks.nodes.find((n) => n.id === dropEdge.to)!
  const poleNode = generated.networks.nodes.find((n) => n.id === dropEdge.from)!
  const connections: UtilityConnection[] = [
    { lot: 'lot_a', network: 'power', frame: 'world', at: [connNode.at[0], connNode.at[1], connNode.at[2]] },
  ]
  return { generated, dropEdge, connNode, poleNode, connections }
}

describe('PolePromotionManager service_drop coupling with ExternalConnectionEndpoint', () => {
  it.each([
    { label: 'aluminium 2e-5 m²', spanMaterial: 'aluminium' as const, section: 2e-5, stretchPullStep: 2.5, snapMove: [0, -4, 10] as const },
    { label: 'copper 8e-6 m²', spanMaterial: 'copper' as const, section: 8e-6, stretchPullStep: 1.5, snapMove: [0, -3, 8] as const },
  ])('stretches $label service_drop, applies pull impulse toward falling pole, snaps past ultimateMPa, and cuts lot grid power', ({ spanMaterial, section, stretchPullStep, snapMove }) => {
    const { generated, dropEdge, connNode, poleNode, connections } = buildSingleLotScenario()
    const scene = new THREE.Group()
    const drawn = createUrbanThree(THREE, { document: fakeDocument }).drawNetworks(generated.networks, {})
    scene.add(drawn.root)

    const fake = createFakeDestructionPort()
    const gridCalls: Array<{ lotId: string; powered: boolean }> = []
    const powerGrid: PowerGridControl = {
      setLotGrid: (lotId, powered) => gridCalls.push({ lotId, powered }),
    }
    const sparks: string[] = []
    const pullImpulses: Array<{ impulse: Vec3; worldPoint: Vec3 }> = []
    let disposed = false

    const anchorPoint: [number, number, number] = [connNode.at[0], connNode.at[1], connNode.at[2]]
    const endpoint: ExternalConnectionEndpoint = {
      spanMaterial,
      section,
      readWorldPoint: (out) => {
        out[0] = anchorPoint[0]
        out[1] = anchorPoint[1]
        out[2] = anchorPoint[2]
        return true
      },
      applyPullImpulse: (impulse, worldPoint) => {
        pullImpulses.push({ impulse, worldPoint })
      },
      isBroken: () => false,
      dispose: () => {
        disposed = true
      },
    }

    let resolvedConnection: UtilityConnection | undefined
    const mgr = createPolePromotionManager(THREE, {
      networks: generated.networks,
      drawn,
      scene,
      destruction: fake.port,
      powerGrid,
      connections,
      resolveConnectionEndpoint: (node, conn) => {
        if (node.id !== connNode.id) return null
        resolvedConnection = conn
        return endpoint
      },
      onArcSpark: (_pt, edgeId) => sparks.push(edgeId),
    })

    expect(mgr.powerRuntime.isLotPowered('lot_a')).toBe(true)
    expect(mgr.promotePole(poleNode.id)).not.toBeNull()
    expect(resolvedConnection?.lot).toBe('lot_a')
    expect(resolvedConnection?.network).toBe('power')

    // Move the street pole away from the house along +z (opposite to the lot at z < 0) so the span stretches taut without snapping immediately
    const dx = poleNode.at[0] - anchorPoint[0]
    const dz = poleNode.at[2] - anchorPoint[2]
    const horiz = Math.hypot(dx, dz) || 1
    fake.movePole(poleNode.id, (dx / horiz) * stretchPullStep, 0, (dz / horiz) * stretchPullStep)
    mgr.step(1 / 60)

    expect(pullImpulses.length).toBeGreaterThan(0)
    const lastImpulse = pullImpulses[pullImpulses.length - 1]!.impulse
    const impulseMag = Math.hypot(lastImpulse[0], lastImpulse[1], lastImpulse[2])
    expect(impulseMag).toBeGreaterThan(0)

    const poleState = fake.states.get(poleNode.id)!
    const toPole: Vec3 = [poleState.position[0] - anchorPoint[0], poleState.position[1] - anchorPoint[1], poleState.position[2] - anchorPoint[2]]
    const dotTowardPole = lastImpulse[0] * toPole[0] + lastImpulse[1] * toPole[1] + lastImpulse[2] * toPole[2]
    expect(dotTowardPole).toBeGreaterThan(0)

    // Stretch past MaterialTension ultimateMPa -> cable snaps and cuts lot grid power
    fake.movePole(poleNode.id, snapMove[0], snapMove[1], snapMove[2])
    mgr.step(1 / 60)

    expect(sparks).toContain(dropEdge.id)
    expect(mgr.powerRuntime.isLotPowered('lot_a')).toBe(false)
    expect(gridCalls).toContainEqual({ lotId: 'lot_a', powered: false })

    // Once snapped, subsequent steps must not keep pushing the external endpoint
    const impulsesAtSnap = pullImpulses.length
    fake.movePole(poleNode.id, 0, 0, 2)
    mgr.step(1 / 60)
    expect(pullImpulses.length).toBe(impulsesAtSnap)

    mgr.dispose()
    expect(disposed).toBe(true)
    drawn.dispose()
  })

  it('severs service_drop immediately and cuts lot power when external.isBroken() becomes true', () => {
    const { generated, dropEdge, connNode, connections } = buildSingleLotScenario()
    const scene = new THREE.Group()
    const drawn = createUrbanThree(THREE, { document: fakeDocument }).drawNetworks(generated.networks, {})
    scene.add(drawn.root)

    const fake = createFakeDestructionPort()
    const gridCalls: Array<{ lotId: string; powered: boolean }> = []
    const sparks: string[] = []
    let broken = false
    let disposed = false

    const mgr = createPolePromotionManager(THREE, {
      networks: generated.networks,
      drawn,
      scene,
      destruction: fake.port,
      powerGrid: { setLotGrid: (lotId, powered) => gridCalls.push({ lotId, powered }) },
      connections,
      resolveConnectionEndpoint: (node) => {
        if (node.id !== connNode.id) return null
        return {
          readWorldPoint: (out) => {
            out[0] = node.at[0]
            out[1] = node.at[1]
            out[2] = node.at[2]
            return true
          },
          isBroken: () => broken,
          spanMaterial: 'aluminium',
          section: 2e-5,
          dispose: () => {
            disposed = true
          },
        }
      },
      onArcSpark: (_pt, edgeId) => sparks.push(edgeId),
    })

    expect(mgr.activateEdge(dropEdge.id)).toBe(true)
    expect(mgr.activeSpanCount()).toBe(1)
    expect(mgr.powerRuntime.isLotPowered('lot_a')).toBe(true)

    broken = true
    mgr.step(1 / 60)

    expect(sparks).toContain(dropEdge.id)
    expect(mgr.powerRuntime.isLotPowered('lot_a')).toBe(false)
    expect(gridCalls).toContainEqual({ lotId: 'lot_a', powered: false })

    mgr.dispose()
    expect(disposed).toBe(true)
    drawn.dispose()
  })
})
