import { createLightBudget } from '@adatechnology/game-render-three'
import { createPowerNetworkRuntime, DEFAULT_NETWORK_RULES } from '@adatechnology/game-urban/networks'
import type { UtilityNetworks } from '@adatechnology/game-urban/networks'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { createEquipmentController, createUrbanThree } from '../src'
import type { ModularSignalAspect } from '../src'
import { fakeDocument } from './fake-dom'

function countAdHocLights(root: THREE.Object3D): number {
  let count = 0
  root.traverse((obj) => {
    if ((obj as THREE.Light).isLight) count++
  })
  return count
}

function readSignalLensHexes(
  root: THREE.Object3D,
  at: readonly [number, number, number],
): Map<string, number> {
  const result = new Map<string, number>()
  const color = new THREE.Color()
  const pos = new THREE.Vector3()
  const matrix = new THREE.Matrix4()
  root.traverse((node) => {
    const inst = node as THREE.InstancedMesh
    if (!inst.isInstancedMesh || !inst.name.endsWith(':lit') || !inst.instanceColor) return
    for (let i = 0; i < inst.count; i++) {
      inst.getMatrixAt(i, matrix)
      pos.setFromMatrixPosition(matrix)
      if (Math.hypot(pos.x - at[0], pos.z - at[2]) > 1) continue
      inst.getColorAt(i, color)
      result.set(pos.y.toFixed(1), color.getHex())
    }
  })
  return result
}

describe('createEquipmentController and modular luminaire LightBudget integration', () => {
  it('cycles a single signal (green -> amber -> red -> green) and only updates drawn on aspect changes', () => {
    const networks: UtilityNetworks = {
      seed: 1,
      rules: DEFAULT_NETWORK_RULES,
      nodes: [
        { id: 'sig_1', kind: 'signal', at: [0, 0, 0], carries: ['signal'], spec: 'traffic_signal_post' },
      ],
      edges: [],
    }
    const drawn = createUrbanThree(THREE, { document: fakeDocument }).drawNetworks(networks, { isNight: true })
    const aspectSpy = vi.spyOn(drawn, 'setSignalAspect')

    const controller = createEquipmentController({ networks, drawn })
    expect(controller.aspectOf('sig_1')).toBe('green')
    expect(aspectSpy).toHaveBeenCalledTimes(1)
    expect(aspectSpy).toHaveBeenLastCalledWith('sig_1', 'green')

    // Advancing inside green phase must not emit redundant updates
    controller.step(3)
    expect(controller.aspectOf('sig_1')).toBe('green')
    expect(aspectSpy).toHaveBeenCalledTimes(1)

    // 8s -> amber
    controller.step(5)
    expect(controller.aspectOf('sig_1')).toBe('amber')
    expect(aspectSpy).toHaveBeenCalledTimes(2)
    expect(aspectSpy).toHaveBeenLastCalledWith('sig_1', 'amber')

    // 10.5s -> red
    controller.step(2.5)
    expect(controller.aspectOf('sig_1')).toBe('red')
    expect(aspectSpy).toHaveBeenCalledTimes(3)
    expect(aspectSpy).toHaveBeenLastCalledWith('sig_1', 'red')

    // 23s -> wraps back to green
    controller.step(12.5)
    expect(controller.aspectOf('sig_1')).toBe('green')
    expect(aspectSpy).toHaveBeenCalledTimes(4)
    expect(aspectSpy).toHaveBeenLastCalledWith('sig_1', 'green')

    drawn.dispose()
  })

  it('pairs N-S (group 0) vs E-W (group 1) intersection signals with all-red clearance and supports setSignalPowered', () => {
    const networks: UtilityNetworks = {
      seed: 2,
      rules: DEFAULT_NETWORK_RULES,
      nodes: [
        { id: 'sig_ns', kind: 'signal', at: [0, 0, 0], yaw: 0, carries: ['signal'], spec: 'traffic_signal_post' },
        { id: 'sig_ew', kind: 'signal', at: [6, 0, 0], yaw: Math.PI / 2, carries: ['signal'], spec: 'traffic_signal_post' },
      ],
      edges: [],
    }
    const drawn = createUrbanThree(THREE, { document: fakeDocument }).drawNetworks(networks, { isNight: true })
    const aspectSpy = vi.spyOn(drawn, 'setSignalAspect')

    const controller = createEquipmentController({
      networks,
      drawn,
      greenSeconds: 6,
      amberSeconds: 2,
      allRedSeconds: 1,
    })

    const snap = (): readonly [ModularSignalAspect, ModularSignalAspect] => [
      controller.aspectOf('sig_ns'),
      controller.aspectOf('sig_ew'),
    ]

    expect(snap()).toEqual(['green', 'red'])

    controller.step(6)
    expect(snap()).toEqual(['amber', 'red'])

    controller.step(2)
    expect(snap()).toEqual(['red', 'red'])

    controller.step(1)
    expect(snap()).toEqual(['red', 'green'])

    // Cutting power turns sig_ns off immediately while sig_ew keeps cycling
    controller.setSignalPowered('sig_ns', false)
    expect(controller.aspectOf('sig_ns')).toBe('off')

    const offCallsBefore = aspectSpy.mock.calls.filter(([id, a]) => id === 'sig_ns' && a === 'off').length
    controller.step(6)
    expect(snap()).toEqual(['off', 'amber'])
    const offCallsAfter = aspectSpy.mock.calls.filter(([id, a]) => id === 'sig_ns' && a === 'off').length
    expect(offCallsAfter).toBe(offCallsBefore)

    // Restoring power returns sig_ns immediately to its phase aspect ('red' while sig_ew is amber)
    controller.setSignalPowered('sig_ns', true)
    expect(controller.aspectOf('sig_ns')).toBe('red')

    controller.step(2)
    expect(snap()).toEqual(['red', 'red'])
    controller.step(1)
    expect(snap()).toEqual(['green', 'red'])

    drawn.dispose()
  })

  it('registers modular solar_lamp_7m and luminaire_shoebox_led in LightBudget, dims/restores via setLampsPowered, and keeps solar_lamp lit during grid outage', () => {
    const networks: UtilityNetworks = {
      seed: 7,
      rules: DEFAULT_NETWORK_RULES,
      nodes: [
        { id: 'sub_1', kind: 'substation', at: [-40, 0, 0], carries: ['power_hv', 'power_mv'] },
        { id: 'tx_1', kind: 'transformer', at: [-20, 0, 0], carries: ['power_mv', 'power_lv'] },
        { id: 'lum_1', kind: 'pole', at: [0, 0, 0], carries: ['power_lv', 'lighting'], spec: 'luminaire_shoebox_led' },
        { id: 'sig_1', kind: 'signal', at: [4, 0, 0], carries: ['signal'], spec: 'traffic_signal_post' },
        { id: 'cctv_1', kind: 'cctv', at: [8, 0, 0], carries: ['cctv'], spec: 'cctv_pole_6m' },
        { id: 'solar_1', kind: 'pole', at: [16, 0, 0], carries: ['lighting'], spec: 'solar_lamp_7m', offGrid: true },
      ],
      edges: [
        { id: 'mv_1', kind: 'mv_span', from: 'sub_1', to: 'tx_1', sag: 0.2, conductors: 3 },
        { id: 'lv_1', kind: 'lv_span', from: 'tx_1', to: 'lum_1', sag: 0.2, conductors: 4 },
        { id: 'sig_feed', kind: 'signal_feed', from: 'tx_1', to: 'sig_1', sag: 0, conductors: 2 },
        { id: 'cctv_feed', kind: 'cctv_feed', from: 'tx_1', to: 'cctv_1', sag: 0, conductors: 2 },
      ],
    }

    const scene = new THREE.Scene()
    const budget = createLightBudget(THREE, scene, { point: 8, spot: 0, pointShadows: 0, fadeMs: 0 })
    const urban = createUrbanThree(THREE, { document: fakeDocument, lights: budget })
    const drawn = urban.drawNetworks(networks, { isNight: true })
    scene.add(drawn.root)

    // Strict LightBudget compliance: zero ad-hoc Three.js Lights inside drawn.root
    expect(countAdHocLights(drawn.root)).toBe(0)
    expect(drawn.lights.length).toBe(2)
    expect(budget.stats().sources).toBe(2)

    const lumLight = drawn.lights.find((entry) => entry.lamp.pole === 'lum_1')!
    const solarLight = drawn.lights.find((entry) => entry.lamp.pole === 'solar_1')!
    expect(lumLight).toBeDefined()
    expect(solarLight).toBeDefined()

    scene.updateMatrixWorld(true)
    budget.present([0, 0, 0], 1)
    expect(budget.stats().lit).toBe(2)

    // Verify setLampsPowered dims and restores modular luminaire SourceHandle & lens
    const lumMesh = drawn.root.getObjectByName('network:modular:box:0.44:0.02:0.24:lit') as THREE.InstancedMesh
    const lumColorsBefore = Array.from(lumMesh.instanceColor!.array)

    drawn.setLampsPowered(['lum_1'], false)
    budget.present([0, 0, 0], 1)
    expect(budget.stats().lit).toBe(1)
    expect(Array.from(lumMesh.instanceColor!.array)).not.toEqual(lumColorsBefore)

    drawn.setLampsPowered(['lum_1'], true)
    budget.present([0, 0, 0], 1)
    expect(budget.stats().lit).toBe(2)
    expect(Array.from(lumMesh.instanceColor!.array)).toEqual(lumColorsBefore)

    // Wire PowerNetworkRuntime + EquipmentController and sever main MV feed
    const runtime = createPowerNetworkRuntime(networks)
    const cctvSpy = vi.spyOn(drawn, 'setCctvPowered')
    const controller = createEquipmentController({ networks, drawn, powerRuntime: runtime })
    expect(controller.aspectOf('sig_1')).toBe('green')

    runtime.severEdge('mv_1')
    controller.syncFromRuntime(runtime)

    // Signal immediately goes off in both controller and instanced lenses
    expect(controller.aspectOf('sig_1')).toBe('off')
    const sigHexesOff = readSignalLensHexes(drawn.root, [4, 0, 0])
    expect(sigHexesOff.get('4.9')).toBe(0x2a2d32)
    expect(sigHexesOff.get('4.5')).toBe(0x2a2d32)
    expect(sigHexesOff.get('4.1')).toBe(0x2a2d32)

    // CCTV receives outage update
    expect(cctvSpy).toHaveBeenCalledWith(['cctv_1'], false)

    // Grid luminaire goes out, while off-grid solar_lamp_7m remains lit in LightBudget
    budget.present([0, 0, 0], 1)
    expect(budget.stats().lit).toBe(1)
    const activeLight = budget.group.children.find(
      (child) => (child as THREE.PointLight).isPointLight && (child as THREE.PointLight).intensity > 0,
    ) as THREE.PointLight
    expect(activeLight.position.x).toBeCloseTo(16, 1)

    // Restoring grid edge brings signal, CCTV, and luminaire back online
    runtime.mendEdge('mv_1')
    controller.syncFromRuntime(runtime)
    expect(controller.aspectOf('sig_1')).toBe('green')
    expect(cctvSpy).toHaveBeenCalledWith(['cctv_1'], true)
    budget.present([0, 0, 0], 1)
    expect(budget.stats().lit).toBe(2)

    // dispose() removes all SourceHandles cleanly from LightBudget
    drawn.dispose()
    expect(budget.stats().sources).toBe(0)
  })
})
