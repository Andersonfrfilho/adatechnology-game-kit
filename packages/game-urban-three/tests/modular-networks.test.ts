import { coincidentFacesOf, describeCoincidentFaces } from '@adatechnology/game-shapes-three'
import type { CityPlanInput } from '@adatechnology/game-urban'
import { composeCityNetworks, DEFAULT_NETWORK_RULES } from '@adatechnology/game-urban/networks'
import type { NetworkLot, UtilityNetworks } from '@adatechnology/game-urban/networks'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildModularPoleObject, createUrbanThree, drawModularNodes, worldAnchorOf } from '../src'
import { fakeDocument } from './fake-dom'

const CITY_PLAN: CityPlanInput = {
  id: 'modular_city_test',
  scale: 'town',
  size: [500, 500],
  districts: [{ id: 'center', kind: 'mixed', rect: [-70, -70, 70, 70] }],
  lines: [
    { id: 'main_st', kind: 'street', width: 10, points: [[-60, 0], [60, 0]] },
    { id: 'hwy_1', kind: 'highway', width: 14, points: [[-120, -110], [120, -110]] },
    { id: 'rail_1', kind: 'rail', width: 8, points: [[-120, 110], [120, 110]] },
    { id: 'tx_1', kind: 'transmission', width: 12, points: [[-220, 180], [0, 210], [220, 180]] },
  ],
}

const CITY_LOTS: readonly NetworkLot[] = [
  { id: 'lot_n1', rect: [-36, -28, -24, -7.5] },
  { id: 'lot_s1', rect: [12, 7.5, 24, 28] },
]

function instanceMatricesFor(
  root: THREE.Object3D,
  expectedAt: readonly [number, number, number],
): Array<{ mesh: THREE.InstancedMesh; index: number; matrix: THREE.Matrix4 }> {
  const out: Array<{ mesh: THREE.InstancedMesh; index: number; matrix: THREE.Matrix4 }> = []
  const pos = new THREE.Vector3()
  root.traverse((obj) => {
    const inst = obj as THREE.InstancedMesh
    if (!inst.isInstancedMesh || !inst.name.startsWith('network:modular:')) return
    for (let i = 0; i < inst.count; i++) {
      const m = new THREE.Matrix4()
      inst.getMatrixAt(i, m)
      pos.setFromMatrixPosition(m)
      if (Math.hypot(pos.x - expectedAt[0], pos.z - expectedAt[2]) < 5) {
        out.push({ mesh: inst, index: i, matrix: m })
      }
    }
  })
  return out
}

describe('drawNetworks with modular supports and corridors', () => {
  const three = createUrbanThree(THREE, { document: fakeDocument })
  const composed = composeCityNetworks({
    plan: CITY_PLAN,
    lots: CITY_LOTS,
    context: 'urban_center',
    voltage: '230kV',
    tracks: 1,
    seed: 7,
  })

  it('draws composeCityNetworks (urban_center + highway + rail + transmission) with modular instanced meshes and corridor wire classes', () => {
    const drawn = three.drawNetworks(composed.networks, {
      surfaceAt: composed.surfaceAt,
      isNight: true,
    })

    const names = new Set<string>()
    drawn.root.traverse((node) => {
      if (node.name) names.add(node.name)
    })

    expect([...names].some((name) => name.startsWith('network:modular:'))).toBe(true)
    expect(names.has('network:tx')).toBe(true)
    expect(names.has('network:shield')).toBe(true)
    expect(names.has('network:rail_messenger')).toBe(true)
    expect(names.has('network:rail_contact')).toBe(true)
    expect(names.has('network:guys')).toBe(true)

    const classes = new Set([...drawn.spans.values()].map((span) => span.wireClass))
    expect(classes.has('tx')).toBe(true)
    expect(classes.has('shield')).toBe(true)
    expect(classes.has('rail_messenger')).toBe(true)
    expect(classes.has('rail_contact')).toBe(true)
    expect(classes.has('guys')).toBe(true)

    drawn.dispose()
  })

  it('hidePole / restorePole and setSpanVisible update instance matrices and span index ranges without throwing', () => {
    const drawn = three.drawNetworks(composed.networks, {
      surfaceAt: composed.surfaceAt,
      isNight: true,
    })

    const tower = composed.networks.nodes.find((n) => n.kind === 'transmission_tower')!
    const towerMatches = instanceMatricesFor(drawn.root, tower.at)
    expect(towerMatches.length).toBeGreaterThan(0)

    const pos = new THREE.Vector3()
    const quat = new THREE.Quaternion()
    const scale = new THREE.Vector3()
    const tmp = new THREE.Matrix4()

    drawn.hidePole(tower.id)
    for (const { mesh, index } of towerMatches) {
      mesh.getMatrixAt(index, tmp)
      tmp.decompose(pos, quat, scale)
      expect(scale.x).toBe(0)
      expect(scale.y).toBe(0)
      expect(scale.z).toBe(0)
    }

    drawn.restorePole(tower.id)
    for (const { mesh, index, matrix } of towerMatches) {
      mesh.getMatrixAt(index, tmp)
      expect(tmp.elements).toEqual(matrix.elements)
    }

    const txSpanEntry = [...drawn.spans.entries()].find(([, range]) => range.wireClass === 'tx')!
    const [txSpanId, txRange] = txSpanEntry
    const txMesh = drawn.root.getObjectByName('network:tx') as THREE.Mesh
    const indexArray = txMesh.geometry.index!.array as Uint32Array
    const originalSlice = Array.from(indexArray.subarray(txRange.near[0], txRange.near[0] + txRange.near[1]))
    expect(originalSlice.some((v) => v !== 0)).toBe(true)

    drawn.setSpanVisible(txSpanId, false)
    expect(
      Array.from(indexArray.subarray(txRange.near[0], txRange.near[0] + txRange.near[1])).every((v) => v === 0),
    ).toBe(true)

    // Focus change must keep an explicitly hidden span hidden
    drawn.setFocus(tower.at[0], tower.at[2])
    expect(
      Array.from(indexArray.subarray(txRange.near[0], txRange.near[0] + txRange.near[1])).every((v) => v === 0),
    ).toBe(true)

    drawn.setSpanVisible(txSpanId, true)
    expect(Array.from(indexArray.subarray(txRange.near[0], txRange.near[0] + txRange.near[1]))).toEqual(originalSlice)

    // Unknown ids are safe no-ops
    drawn.hidePole('missing_pole')
    drawn.restorePole('missing_pole')
    drawn.setSpanVisible('missing_span', false)

    drawn.dispose()
  })

  it('setSignalAspect switches R/A/G lens colors and off dims all three, and setCctvPowered/setLampsPowered update lenses', () => {
    const networks: UtilityNetworks = {
      seed: 1,
      rules: DEFAULT_NETWORK_RULES,
      nodes: [
        { id: 'sig_1', kind: 'signal', at: [0, 0, 0], carries: ['signal'], spec: 'traffic_signal_post', yaw: 0.4 },
        { id: 'cctv_1', kind: 'cctv', at: [10, 0, 0], carries: ['cctv'], spec: 'cctv_pole_6m' },
        { id: 'solar_1', kind: 'pole', at: [20, 0, 0], carries: ['lighting'], spec: 'solar_lamp_7m', offGrid: true },
        { id: 'solar_light_1', kind: 'light', at: [20, 6.5, 0], carries: ['lighting'], offGrid: true },
      ],
      edges: [
        { id: 'solar_feed_1', kind: 'light_feed', from: 'solar_1', to: 'solar_light_1', sag: 0, conductors: 2 },
      ],
    }

    const drawn = three.drawNetworks(networks, { isNight: true })
    const modular = drawModularNodes(THREE, { networks, isNight: true })
    const sigLenses = modular.lensSlots.get('sig_1')!
    expect(sigLenses.length).toBe(3)
    modular.dispose()

    const readSignalHexes = (root: THREE.Object3D): Map<string, number> => {
      const result = new Map<string, number>()
      const color = new THREE.Color()
      const pos = new THREE.Vector3()
      const m = new THREE.Matrix4()
      root.traverse((node) => {
        const inst = node as THREE.InstancedMesh
        if (!inst.isInstancedMesh || !inst.name.endsWith(':lit') || !inst.instanceColor) return
        for (let i = 0; i < inst.count; i++) {
          inst.getMatrixAt(i, m)
          pos.setFromMatrixPosition(m)
          if (Math.hypot(pos.x, pos.z) > 1) continue
          inst.getColorAt(i, color)
          result.set(`${pos.y.toFixed(1)}`, color.getHex())
        }
      })
      return result
    }

    const UNLIT = 0x2a2d32
    drawn.setSignalAspect('sig_1', 'red')
    const redState = readSignalHexes(drawn.root)
    expect(redState.get('4.9')).toBe(0xff2222)
    expect(redState.get('4.5')).toBe(UNLIT)
    expect(redState.get('4.1')).toBe(UNLIT)

    drawn.setSignalAspect('sig_1', 'amber')
    const amberState = readSignalHexes(drawn.root)
    expect(amberState.get('4.9')).toBe(UNLIT)
    expect(amberState.get('4.5')).toBe(0xffaa00)
    expect(amberState.get('4.1')).toBe(UNLIT)

    drawn.setSignalAspect('sig_1', 'green')
    const greenState = readSignalHexes(drawn.root)
    expect(greenState.get('4.9')).toBe(UNLIT)
    expect(greenState.get('4.5')).toBe(UNLIT)
    expect(greenState.get('4.1')).toBe(0x22ff44)

    drawn.setSignalAspect('sig_1', 'off')
    const offState = readSignalHexes(drawn.root)
    expect(offState.get('4.9')).toBe(UNLIT)
    expect(offState.get('4.5')).toBe(UNLIT)
    expect(offState.get('4.1')).toBe(UNLIT)

    // Verify setLampsPowered toggles the modular solar lamp lens and setCctvPowered toggles CCTV without throwing
    const solarMeshBefore = drawn.root.getObjectByName('network:modular:box:0.3:0.08:0.2:lit') as THREE.InstancedMesh
    const beforeSolarColor = Array.from(solarMeshBefore.instanceColor!.array)
    drawn.setLampsPowered(['solar_light_1'], false)
    expect(Array.from(solarMeshBefore.instanceColor!.array)).not.toEqual(beforeSolarColor)
    drawn.setLampsPowered(['solar_light_1'], true)
    expect(Array.from(solarMeshBefore.instanceColor!.array)).toEqual(beforeSolarColor)

    drawn.setCctvPowered(['cctv_1'], false)
    drawn.setCctvPowered(['cctv_1'], true)

    drawn.root.updateMatrixWorld(true)
    const hits = coincidentFacesOf(drawn.root as never, { maxHits: Number.POSITIVE_INFINITY })
    expect(hits.length, describeCoincidentFaces(hits, 6)).toBe(0)

    drawn.dispose()
  })

  it('matches buildModularPoleObject world transforms 1:1 and produces zero coincident faces on composeCityNetworks', () => {
    const singleNet: UtilityNetworks = {
      seed: 1,
      rules: DEFAULT_NETWORK_RULES,
      nodes: [
        { id: 'p1', kind: 'pole', at: [12, 1.5, -8], yaw: 0.7, carries: ['lighting'], spec: 'luminaire_v_twin_shoebox' },
      ],
      edges: [],
    }
    const modular = drawModularNodes(THREE, { networks: singleNet, isNight: true })
    const spec = modular.nodes.get('p1')!.spec
    const direct = buildModularPoleObject(THREE, spec, { poleId: 'p1', x: 12, y: 1.5, z: -8, ry: 0.7, lit: true })
    direct.root.updateMatrixWorld(true)

    const slots = modular.nodeSlots.get('p1')!
    expect(slots.length).toBe(spec.parts.length)
    spec.parts.forEach((part, idx) => {
      const mesh = direct.meshes.get(part.id)!
      const expected = mesh.matrixWorld.elements
      const actual = slots[idx]!.baseMatrix.elements
      for (let k = 0; k < 16; k++) {
        expect(actual[k]).toBeCloseTo(expected[k]!, 5)
      }
    })
    expect(worldAnchorOf(modular.nodes.get('p1')!.node, [1, 2, 0])[1]).toBeCloseTo(3.5, 6)
    direct.dispose()
    modular.dispose()

    const drawn = three.drawNetworks(composed.networks, {
      surfaceAt: composed.surfaceAt,
      isNight: true,
    })
    drawn.root.updateMatrixWorld(true)
    const hits = coincidentFacesOf(drawn.root as never, { maxHits: Number.POSITIVE_INFINITY })
    expect(hits.length, describeCoincidentFaces(hits, 6)).toBe(0)
    drawn.dispose()
  })
})
