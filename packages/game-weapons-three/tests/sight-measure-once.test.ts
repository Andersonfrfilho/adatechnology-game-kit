import { afterEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { buildWeaponModelById } from '../src/models'

// A sight stands on the surface measured under it (`models/sight.ts`). The geometries of the kit are shared by every model, so that surface is measured once per geometry: a pistol built
// again does not cast a ray at a mesh triangle by triangle nor take the bounds of its meshes again. Measuring on every build made the pistols and revolvers 2 to 3 times slower to build
// (shapes-bench, 2026-12-01: sig_sauer_p320 0.234 -> 0.378 ms).

const HANDGUNS = ['glock_17', 'fn_five_seven', 'sig_sauer_p320', 'beretta_92fs', 'desert_eagle_mark_xix', 'taurus_82', 'colt_python', 'sw_686'] as const

const original = THREE.Mesh.prototype.raycast
afterEach(() => vi.restoreAllMocks())

describe('the sights measure the surface under them once', () => {
  it.each(HANDGUNS)('%s: built a second time, no ray goes again through the triangles of a geometry the first build measured, and no bounding sphere is computed', (id) => {
    const measured = new Set<THREE.BufferGeometry>()
    const first = vi.spyOn(THREE.Mesh.prototype, 'raycast').mockImplementation(function (this: THREE.Mesh, ...args) {
      measured.add(this.geometry)
      return original.apply(this, args)
    })
    expect(buildWeaponModelById(THREE, id)).toBeTruthy()
    first.mockRestore()
    let again = 0
    const second = vi.spyOn(THREE.Mesh.prototype, 'raycast').mockImplementation(function (this: THREE.Mesh, ...args) {
      if (measured.has(this.geometry)) again++
      return original.apply(this, args)
    })
    const spheres = vi.spyOn(THREE.BufferGeometry.prototype, 'computeBoundingSphere')
    expect(buildWeaponModelById(THREE, id)).toBeTruthy()
    second.mockRestore()
    expect({ again, spheres: spheres.mock.calls.length }).toEqual({ again: 0, spheres: 0 })
  })
})
