import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createGroundField } from '@adatechnology/game-vfx'
import type { MarkEvent, MeshParticle, MeshPool } from '@adatechnology/game-vfx'
import { createMarkLayer } from '../src/marks'
import { createMeshLayer } from '../src/mesh-layer'
import { createFakeCanvas } from './fake-canvas'

function particle(id: number, overrides: Partial<MeshParticle> = {}): MeshParticle {
  return {
    id, shape: 'sphere', radius: 0.2 + (id % 7) * 0.1, height: 1, segments: 10, segments2: 8, color: 0x808080, additive: false, lit: true,
    x: 0, y: 0, z: 0, frame: [0, 0, 0, 1], at: [0, 0, 0], rx: 0, ry: 0, rz: 0, scale: 1, opacity: 0.5, age: 0, life: 1, vx: 0, vy: 0, vz: 0, spin: [0, 0, 0], gravity: 0,
    ...overrides,
  } as MeshParticle
}

const geometriesIn = (group: THREE.Group): Set<THREE.BufferGeometry> => new Set((group.children as THREE.Mesh[]).map((mesh) => mesh.geometry))

describe('the solid particles reuse what they were drawn with', () => {
  it('particles born and dying over many frames add no geometry and few materials', () => {
    const pool = { particles: [] as MeshParticle[], count: 0 }
    const layer = createMeshLayer(THREE, pool as unknown as MeshPool)
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    for (let frame = 0; frame < 120; frame++) {
      pool.particles = Array.from({ length: 12 }, (_, slot) => particle(frame * 12 + slot, { additive: slot % 3 === 0, lit: slot % 3 === 1 }))
      pool.count = pool.particles.length
      layer.sync()
      for (const mesh of layer.group.children as THREE.Mesh[]) {
        geometries.add(mesh.geometry)
        materials.add(mesh.material as THREE.Material)
      }
    }
    expect(layer.group.children.length).toBe(12)
    // one unit sphere for the flat and flash puffs, one soft card for the smoke
    expect(geometries.size).toBe(2)
    expect(materials.size).toBeLessThanOrEqual(24)
    layer.dispose()
  })

  it('draws a particle at its radius although the geometry is one unit shape', () => {
    const pool = { particles: [particle(1, { radius: 0.5, scale: 2, lit: false })], count: 1 }
    const layer = createMeshLayer(THREE, pool as unknown as MeshPool)
    layer.sync()
    const mesh = layer.group.children[0] as THREE.Mesh
    expect(mesh.scale.x).toBeCloseTo(1)
    expect((mesh.geometry as THREE.SphereGeometry).parameters.radius).toBe(1)
  })
})

describe('the marks on the ground are bounded', () => {
  const options = { ground: createGroundField(), createCanvas: createFakeCanvas, rockGeometry: new THREE.DodecahedronGeometry(0.5, 0), plateGeometry: new THREE.BoxGeometry(1, 1, 1) }
  const scorch = (x: number): MarkEvent => ({ type: 'add', mark: { kind: 'scorch', x, z: 0, radius: 1, variant: 0, lift: 0.01, rotation: 0 } })
  const rock = (index: number): MarkEvent => ({ type: 'add', mark: { kind: 'rock', x: index, y: 0, z: 0, scale: [1, 1, 1], rotation: [0, 0, 0], plate: false, color: 0x303030 + index } })

  it('keeps no more ground marks than the cap and builds no new geometry once it is reached', () => {
    const layer = createMarkLayer(THREE, { ...options, maxGroundMarks: 4 })
    const created = new Set<THREE.BufferGeometry>()
    for (let index = 0; index < 40; index++) {
      layer.handle(scorch(index))
      for (const geometry of geometriesIn(layer.group)) created.add(geometry)
    }
    const planes = (layer.group.children as THREE.Mesh[]).filter((child) => child.geometry?.type === 'PlaneGeometry')
    expect(planes.length).toBe(4)
    // the three instanced meshes' own geometries plus the four planes
    expect(created.size).toBeLessThanOrEqual(4 + 3)
    const newest = planes.at(-1)!.geometry.getAttribute('position')
    expect(newest.getX(0)).toBeCloseTo(39 - 1)
  })

  it('draws every rock as an instance, overwrites the oldest past the cap, and clears', () => {
    const layer = createMarkLayer(THREE, { ...options, maxRocks: 8 })
    for (let index = 0; index < 20; index++) layer.handle(rock(index))
    const rocks = (layer.group.children as THREE.InstancedMesh[]).find((child) => child.isInstancedMesh && child.count > 0)!
    expect(rocks.count).toBe(8)
    expect(layer.count()).toBe(1)
    layer.handle({ type: 'clear' })
    expect(layer.count()).toBe(0)
  })
})

describe('the ground marks are warmed with the other programs', () => {
  const options = { ground: createGroundField(), createCanvas: createFakeCanvas, rockGeometry: new THREE.DodecahedronGeometry(0.5, 0), plateGeometry: new THREE.BoxGeometry(1, 1, 1) }

  it('probes draw the very materials a scorch and a dirt mark are made with, as shadow receivers', () => {
    const layer = createMarkLayer(THREE, options)
    layer.handle({ type: 'add', mark: { kind: 'scorch', x: 0, z: 0, radius: 1, variant: 0, lift: 0.01, rotation: 0 } })
    layer.handle({ type: 'add', mark: { kind: 'dirt', x: 3, z: 0, radius: 1, lift: 0.01, rotation: 0 } as never })
    const drawn = (layer.group.children as THREE.Mesh[]).filter((child) => child.geometry?.type === 'PlaneGeometry').map((child) => child.material)
    const probed = layer.probes()
    for (const material of drawn) expect(probed.some((probe) => probe.material === material)).toBe(true)
    expect(probed.every((probe) => probe.receiveShadow)).toBe(true)
    expect(probed.some((probe) => (probe.material as THREE.MeshStandardMaterial).flatShading)).toBe(true)
    layer.dispose()
  })
})

describe('a scorch lines the crater the host dug', () => {
  it('lays every vertex on the host height, so the bowl stays visible under the mark', () => {
    const bowl = (x: number, z: number): number => -Math.max(0, 0.25 * (1 - Math.hypot(x, z) / 0.8))
    const layer = createMarkLayer(THREE, {
      ground: undefined, heightAt: bowl, createCanvas: createFakeCanvas, rockGeometry: new THREE.DodecahedronGeometry(0.5, 0), plateGeometry: new THREE.BoxGeometry(1, 1, 1),
    })
    layer.handle({ type: 'add', mark: { kind: 'scorch', x: 0, z: 0, radius: 1, variant: 0, lift: 0.01, rotation: 0 } })
    const plane = (layer.group.children as THREE.Mesh[]).find((child) => child.geometry?.type === 'PlaneGeometry')!
    const position = plane.geometry.getAttribute('position')
    let deepest = 0
    for (let index = 0; index < position.count; index++) {
      const x = position.getX(index)
      const z = position.getZ(index)
      expect(position.getY(index)).toBeCloseTo(bowl(x, z) + 0.01, 5)
      deepest = Math.min(deepest, position.getY(index))
    }
    // the grid is fine enough to reach near the bottom of a 0.8 m bowl, not a flat disc over it
    expect(deepest).toBeLessThan(-0.2)
    layer.dispose()
  })
})

describe('the smoke of the effects is soft', () => {
  it('a smoke puff (a lit sphere) is a soft card turned to the camera, never a solid faceted ball', () => {
    const pool = { particles: [particle(1, { lit: true, radius: 0.8 })], count: 1 }
    const layer = createMeshLayer(THREE, pool as unknown as MeshPool)
    layer.sync()
    const mesh = layer.group.children[0] as THREE.Mesh
    expect(mesh.geometry).toBeInstanceOf(THREE.PlaneGeometry)
    const material = mesh.material as THREE.ShaderMaterial
    expect(material).toBeInstanceOf(THREE.ShaderMaterial)
    expect(material.transparent).toBe(true)
    expect(material.depthWrite).toBe(false)
    expect(material.uniforms.opacity!.value).toBeCloseTo(0.5)
    const camera = new THREE.PerspectiveCamera()
    camera.quaternion.setFromEuler(new THREE.Euler(0.3, 1.1, 0))
    mesh.onBeforeRender({} as THREE.WebGLRenderer, new THREE.Scene(), camera, mesh.geometry, material, null as unknown as THREE.Group)
    expect(mesh.quaternion.angleTo(camera.quaternion)).toBeLessThan(1e-6)
    pool.particles[0] = { ...pool.particles[0]!, opacity: 0.1 }
    layer.sync()
    expect(material.uniforms.opacity!.value).toBeCloseTo(0.1)
    layer.dispose()
  })
})
