import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { polylineLength } from '@adatechnology/game-interactables'
import type { Span, Vec3 } from '@adatechnology/game-interactables'

import { createSpanWire } from '../src'

const HEAD: Vec3 = [0, 6.3, 0]
const HOUSE: Vec3 = [0, 3.2, 8]
const span = (): Span => ({ length: polylineLength([HEAD, [0, 4.4, 4], HOUSE]), section: 2e-5, material: { density: 2700, elasticGPa: 69, ultimateMPa: 170 } })
const boxOf = (mesh: THREE.Mesh): THREE.Box3 => mesh.geometry.boundingBox!.clone()

describe('createSpanWire: a drop between a pole and a house that hangs as its span and snaps past its material', () => {
  it('draws the tube between the ends, and leaves it as it is while neither end moves', () => {
    const wire = createSpanWire(THREE, { span: span(), radius: 0.008, material: new THREE.MeshBasicMaterial(), ground: () => 0 })
    expect(wire.update(HEAD, HOUSE)).not.toBeNull()
    const box = boxOf(wire.mesh)
    expect(box.max.y).toBeCloseTo(HEAD[1], 1)
    expect(box.max.z).toBeCloseTo(HOUSE[2], 1)
    expect(box.min.y).toBeLessThan(HOUSE[1])
    expect(wire.update([HEAD[0], HEAD[1], HEAD[2] + 0.0005], HOUSE), 'half a millimetre is no move').toBeNull()
    expect(wire.snapped).toBeNull()
    wire.dispose()
  })

  it('the pole falls toward the house: the wire hangs between the fallen head and the house, on the ground in between', () => {
    const wire = createSpanWire(THREE, { span: span(), radius: 0.008, material: new THREE.MeshBasicMaterial(), ground: () => 0 })
    wire.update(HEAD, HOUSE)
    wire.update([0, 0.25, 6], HOUSE)
    expect(wire.snapped).toBeNull()
    const box = boxOf(wire.mesh)
    expect(box.min.y).toBeGreaterThanOrEqual(-1e-6)
    expect(box.min.y).toBeLessThan(0.02)
    expect(box.max.y).toBeCloseTo(HOUSE[1], 1)
  })

  it('the pole falls away from the house: the wire snaps once, at the pole, and hangs from the house down to the ground', () => {
    const snaps: string[] = []
    const wire = createSpanWire(THREE, { span: span(), radius: 0.008, material: new THREE.MeshBasicMaterial(), ground: () => 0, onSnap: (end) => snaps.push(end) })
    wire.update(HEAD, HOUSE)
    wire.update([0, 3.5, -5], HOUSE)
    wire.update([0, 0.3, -6], HOUSE)
    expect(snaps).toEqual(['from'])
    expect(wire.snapped).toBe('from')
    const box = boxOf(wire.mesh)
    expect(box.max.y).toBeCloseTo(HOUSE[1], 1)
    expect(box.min.y).toBeLessThan(0.02)
    // nothing of it is left up toward where the pole's head went
    expect(box.min.z).toBeGreaterThan(-0.1)
  })
})
