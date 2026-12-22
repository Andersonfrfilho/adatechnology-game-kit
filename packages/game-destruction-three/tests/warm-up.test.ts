import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createDestructionRenderer } from '../src/renderer'
import { TUBE_MASK_PROBES } from '../src/tube-mask'
import { FakeWorld } from './fake-world'
import { physicsOption } from './setup-physics'

describe('warm-up probes', () => {
  it('gives a mesh for the hole, patch, crack and cloth tear decals, each warm-up with materials of its own', () => {
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene: new THREE.Scene(), world: new FakeWorld().asWorld() })
    const first = renderer.warmUpProbes().group as THREE.Group
    const firstMaterials = first.children.map((child) => (child as THREE.Mesh).material)
    expect(first.children.length).toBeGreaterThanOrEqual(5)
    expect(first.children.every((child) => !child.frustumCulled)).toBe(true)
    const second = renderer.warmUpProbes().group as THREE.Group
    // the decal materials are made again each time; the fragment materials and geometries are shared and stay
    const decalMaterials = (group: THREE.Group): unknown[] => group.children.slice(0, 5).map((child) => (child as THREE.Mesh).material)
    for (const material of decalMaterials(second)) expect(decalMaterials(first)).not.toContain(material)
    expect(firstMaterials.length).toBe(first.children.length)
  })

  it('draws every shared piece of a fragment once: the box, the six shards, the six wood splinters, MDF lumps, plywood veneers, broken board ends, broken masonry, plastic plates, cloth strips and bent metal sheets, the bullet-hole disc, opaque and glass', () => {
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene: new THREE.Scene(), world: new FakeWorld().asWorld() })
    const group = renderer.warmUpProbes().group as THREE.Group
    // (after them the probes of a pole's damage mask, in a group of their own: tube-mask.test.ts)
    const fragmentMeshes = group.children.slice(5).filter((child) => child.name !== TUBE_MASK_PROBES) as THREE.Mesh[]
    const geometries = new Set(fragmentMeshes.map((mesh) => mesh.geometry))
    expect(geometries.size).toBe(8 + 8 * 6)
    expect(fragmentMeshes.filter((mesh) => (mesh.material as THREE.Material).transparent)).toHaveLength(7)
    const again = (renderer.warmUpProbes().group as THREE.Group).children.slice(5).filter((child) => child.name !== TUBE_MASK_PROBES) as THREE.Mesh[]
    expect(new Set(again.map((mesh) => mesh.geometry))).toEqual(geometries)
    for (const geometry of geometries) expect(geometry.getAttribute('position').count).toBeGreaterThan(0)
  })
})
