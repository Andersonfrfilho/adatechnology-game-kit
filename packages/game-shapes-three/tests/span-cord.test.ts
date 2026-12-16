import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { polylineLength } from '@adatechnology/game-shapes'
import type { Span, SpanShape, SpanVec3 } from '@adatechnology/game-shapes'

import { createSpanCord } from '../src'

const HEAD: SpanVec3 = [0, 6.3, 0]
const HOUSE: SpanVec3 = [0, 3.2, 8]

const makeSpan = (): Span => ({
  length: polylineLength([HEAD, [0, 4.4, 4], HOUSE]),
  section: 2e-5,
  material: { density: 2700, elasticGPa: 69, ultimateMPa: 170 },
})

const boxOf = (mesh: THREE.Mesh): THREE.Box3 => mesh.geometry.boundingBox!.clone()

describe('createSpanCord', () => {
  it('rewrites pre-allocated position and normal buffers in place and respects MOVED and force', () => {
    const cord = createSpanCord(THREE, {
      span: makeSpan(),
      radius: 0.008,
      material: new THREE.MeshBasicMaterial(),
      segments: 12,
      radialSegments: 5,
      ground: () => 0,
    })

    expect(cord.mesh.name).toBe('span-cord')
    expect(cord.snapped).toBeNull()
    expect(cord.lastShape).toBeNull()

    const geometry = cord.mesh.geometry
    const positionAttr = geometry.getAttribute('position') as THREE.BufferAttribute
    const normalAttr = geometry.getAttribute('normal') as THREE.BufferAttribute
    const positionArray = positionAttr.array
    const normalArray = normalAttr.array

    const first = cord.update(HEAD, HOUSE)
    expect(first).not.toBeNull()
    expect(cord.lastShape).toBe(first)
    expect(cord.mesh.geometry).toBe(geometry)
    expect(geometry.getAttribute('position')).toBe(positionAttr)
    expect(geometry.getAttribute('normal')).toBe(normalAttr)
    expect(positionAttr.array).toBe(positionArray)
    expect(normalAttr.array).toBe(normalArray)

    // Sub-millimetre movement leaves geometry untouched and returns null.
    const skipped = cord.update([HEAD[0], HEAD[1], HEAD[2] + 0.0005], HOUSE)
    expect(skipped).toBeNull()
    expect(cord.lastShape).toBe(first)

    // force = true updates even when ends did not move.
    const forced = cord.update([HEAD[0], HEAD[1], HEAD[2] + 0.0005], HOUSE, true)
    expect(forced).not.toBeNull()
    expect(cord.lastShape).toBe(forced)

    // Larger movement rewrites the exact same buffers in place.
    const moved = cord.update([0, 0.25, 6], HOUSE)
    expect(moved).not.toBeNull()
    expect(cord.mesh.geometry).toBe(geometry)
    expect(positionAttr.array).toBe(positionArray)
    expect(normalAttr.array).toBe(normalArray)
    expect(cord.snapped).toBeNull()

    const box = boxOf(cord.mesh)
    expect(box.min.y).toBeGreaterThanOrEqual(-1e-6)
    expect(box.min.y).toBeLessThan(0.02)
    expect(box.max.y).toBeCloseTo(HOUSE[1], 1)

    cord.dispose()
  })

  it('latches tension snap once, invokes onSnap once, and hangs from the holding anchor onto the ground', () => {
    const snappedEvents: Array<{ end: 'from' | 'to'; shape: SpanShape }> = []
    const cord = createSpanCord(THREE, {
      span: makeSpan(),
      radius: 0.008,
      material: new THREE.MeshBasicMaterial(),
      ground: () => 0,
      name: 'custom-cord',
      onSnap: (end, shape) => snappedEvents.push({ end, shape }),
    })

    expect(cord.mesh.name).toBe('custom-cord')

    cord.update(HEAD, HOUSE)
    const snapShape = cord.update([0, 3.5, -5], HOUSE)
    expect(snapShape).not.toBeNull()
    expect(cord.snapped).toBe('from')
    expect(snappedEvents).toHaveLength(1)
    expect(snappedEvents[0]?.end).toBe('from')
    expect(snappedEvents[0]?.shape).toBe(snapShape)

    // Subsequent moves keep snapped latched and do not re-fire onSnap.
    cord.update([0, 0.3, -6], HOUSE)
    expect(cord.snapped).toBe('from')
    expect(snappedEvents).toHaveLength(1)

    const box = boxOf(cord.mesh)
    expect(box.max.y).toBeCloseTo(HOUSE[1], 1)
    expect(box.min.y).toBeGreaterThanOrEqual(-1e-6)
    expect(box.min.y).toBeLessThan(0.02)
    expect(box.min.z).toBeGreaterThan(-0.1)

    cord.dispose()
  })

  it('supports external snap(end) after an update, immediately redrawing hangTail onto the ground', () => {
    const onSnap = vi.fn()
    const cord = createSpanCord(THREE, {
      span: makeSpan(),
      radius: 0.01,
      material: new THREE.MeshBasicMaterial(),
      ground: () => 0,
      onSnap,
    })

    const initial = cord.update(HEAD, HOUSE)
    expect(initial).not.toBeNull()
    expect(cord.snapped).toBeNull()

    // External break at 'to' (house): hangs from 'from' (HEAD) down to ground toward HOUSE (+z).
    cord.snap('to')
    expect(cord.snapped).toBe('to')
    expect(onSnap).not.toHaveBeenCalled()

    const box = boxOf(cord.mesh)
    expect(box.max.y).toBeCloseTo(HEAD[1], 1)
    expect(box.min.y).toBeGreaterThanOrEqual(-1e-6)
    expect(box.min.y).toBeLessThan(0.025)
    // Tail lies from z=0 toward +z (HOUSE), not past HOUSE in z or negative in z.
    expect(box.min.z).toBeGreaterThan(-0.05)
    expect(box.max.z).toBeGreaterThan(1)

    // Calling snap again is idempotent and keeps the latched end.
    cord.snap('from')
    expect(cord.snapped).toBe('to')

    // Forced update redraws tail and returns solved shape.
    const afterForce = cord.update(HEAD, HOUSE, true)
    expect(afterForce).not.toBeNull()
    expect(cord.snapped).toBe('to')
    expect(onSnap).not.toHaveBeenCalled()

    cord.dispose()
  })

  it('draws hangTail on update when snap(end) is called before any update', () => {
    const cord = createSpanCord(THREE, {
      span: makeSpan(),
      radius: 0.01,
      material: new THREE.MeshBasicMaterial(),
      ground: () => 0,
    })

    cord.snap('from')
    expect(cord.snapped).toBe('from')
    expect(cord.lastShape).toBeNull()

    const shape = cord.update(HEAD, HOUSE, true)
    expect(shape).not.toBeNull()
    expect(cord.lastShape).toBe(shape)

    const box = boxOf(cord.mesh)
    expect(box.max.y).toBeCloseTo(HOUSE[1], 1)
    expect(box.min.y).toBeGreaterThanOrEqual(-1e-6)
    expect(box.min.y).toBeLessThan(0.025)

    cord.dispose()
  })

  it('removes the mesh from its parent and disposes its geometry on dispose()', () => {
    const group = new THREE.Group()
    const cord = createSpanCord(THREE, {
      span: makeSpan(),
      radius: 0.008,
      material: new THREE.MeshBasicMaterial(),
    })

    group.add(cord.mesh)
    expect(group.children).toContain(cord.mesh)

    const disposeSpy = vi.spyOn(cord.mesh.geometry, 'dispose')
    cord.dispose()

    expect(group.children).not.toContain(cord.mesh)
    expect(disposeSpy).toHaveBeenCalledTimes(1)
  })
})
