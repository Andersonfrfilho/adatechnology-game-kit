import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructionEvent, PartSpec, Vec3 } from '@adatechnology/game-destruction'

import { createDestructionRenderer } from '../src/renderer'
import { physicsOption } from './setup-physics'

/** A square pillar of two stretches cast on each other, as `member-ragged-break` of game-destruction lays it: 30 cm of concrete in 10 cm blocks round a cage. */
const stretch = (id: string, y: number, extra: Partial<PartSpec> = {}): PartSpec => ({
  id,
  material: 'concrete',
  structure: { role: 'column' },
  reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 },
  units: { size: [0.1, 0.1, 0.1], bond: 'stack', mortar: 'concrete' },
  shape: { kind: 'box', size: [0.3, 1.2, 0.3] },
  position: [0, y, 0],
  ...extra,
})

/** A 7.62x51 ball round at the muzzle (`game-weapons`: 9.7 g at 850 m/s, 120 mm into concrete). */
const RIFLE = { energy: 0.5 * 0.0097 * 850 * 850, caliber: 7.62, penetration: { concrete: 120 } }

// the box of what is drawn, vertex by vertex (`precise`): the box of each child's own box turned (a crater's decal on the slant of the broken face) is wider than it
const worldBox = (mesh: THREE.Mesh): THREE.Box3 => {
  mesh.updateWorldMatrix(true, false)
  return new THREE.Box3().setFromObject(mesh, true)
}

describe('a member the world parts at a cut is drawn as two pieces', () => {
  it('the stretch cut through is drawn up to the cut, the piece above it from the cut on, and the reset draws the stretch whole again', () => {
    const world = createDestruction({ seed: 7 })
    const scene = new THREE.Scene()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, eventBudgetMs: Infinity })
    const spec = { name: 'column', fixed: true, parts: [stretch('low', 0.6, { anchored: true }), stretch('high', 1.8)], joints: [{ a: 'high', b: 'low', kind: 'rebar' as const }] }
    world.add(spec, { id: 'c' })
    const root = new THREE.Group()
    const meshes: Record<string, THREE.Mesh> = {}
    for (const part of spec.parts) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.2, 0.3), new THREE.MeshStandardMaterial())
      mesh.position.set(...(part.position as Vec3))
      root.add(mesh)
      meshes[part.id] = mesh
    }
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind('c', root, { parts: meshes })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    for (let round = 0; round < 600 && !events.some((e) => e.type === 'sever'); round++) {
      world.shoot([-0.12 + (0.24 * ((round * 7) % 25)) / 24, 0.65, -3], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
      renderer.update(1 / 60)
    }
    const sever = events.find((e): e is Extract<DestructionEvent, { type: 'sever' }> => e.type === 'sever')
    expect(sever, 'the rounds did not part the stretch').toBeDefined()
    expect(sever!.part).toBe('low')
    const cut = sever!.point[1]
    expect(Math.abs(cut - 0.65)).toBeLessThan(0.1)
    // the stretch is drawn up to the cut, and a mesh of the piece above starts there
    const drawn: THREE.Mesh[] = []
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.userData.destructionPart === sever!.into) drawn.push(o as THREE.Mesh)
    })
    expect(drawn).toHaveLength(1)
    // (it came off as a piece of its own and leans on the bars a hair: a centimetre)
    expect(Math.abs(worldBox(drawn[0]!).min.y - cut)).toBeLessThan(0.01)
    expect(Math.abs(worldBox(drawn[0]!).max.y - 1.2)).toBeLessThan(0.01)
    expect(Math.abs(worldBox(meshes.low!).max.y - cut)).toBeLessThan(0.01)
    expect(worldBox(meshes.low!).min.y).toBeCloseTo(0, 3)
    // the reset: the clone leaves the scene, the stretch is drawn whole
    world.reset('c')
    renderer.restore('c')
    const left: THREE.Object3D[] = []
    scene.traverse((o) => {
      if (o.userData.destructionPart === sever!.into) left.push(o)
    })
    expect(left).toHaveLength(0)
    expect(worldBox(meshes.low!).max.y).toBeCloseTo(1.2, 3)
    // the stretch is built whole again (the piece above went off as an object of its own: the host takes it away, as the room does)
    const low = world.serialize().objects.find((o) => o.id === 'c')!.spec.parts.find((p) => p.id === 'low')!
    expect(low.shape).toEqual({ kind: 'box', size: [0.3, 1.2, 0.3] })
    expect(world.part('c', 'low')?.status).toBe('intact')
    renderer.dispose()
  })

  it('a stretch drawn by a range of a merged mesh is drawn up to the cut too, and the piece above by a mesh of its own: nothing that collides is drawn by nothing', () => {
    const world = createDestruction({ seed: 7 })
    const scene = new THREE.Scene()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, eventBudgetMs: Infinity })
    const spec = { name: 'column', fixed: true, parts: [stretch('low', 0.6, { anchored: true }), stretch('high', 1.8)], joints: [{ a: 'high', b: 'low', kind: 'rebar' as const }] }
    world.add(spec, { id: 'c' })
    // both stretches in one mesh, as a house merges what it draws: a range of vertices each
    const boxes = spec.parts.map((part) => new THREE.BoxGeometry(0.3, 1.2, 0.3).translate(...(part.position as Vec3)).toNonIndexed())
    const count = boxes[0]!.getAttribute('position').count
    const merged = new THREE.BufferGeometry()
    for (const name of ['position', 'normal', 'uv'] as const) {
      const size = boxes[0]!.getAttribute(name).itemSize
      merged.setAttribute(name, new THREE.BufferAttribute(new Float32Array([...boxes[0]!.getAttribute(name).array, ...boxes[1]!.getAttribute(name).array]), size))
    }
    const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial())
    const root = new THREE.Group()
    root.add(mesh)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind('c', root, { parts: { low: { mesh, range: [0, count] }, high: { mesh, range: [count, 2 * count] } } })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    for (let round = 0; round < 600 && !events.some((e) => e.type === 'sever'); round++) {
      world.shoot([-0.12 + (0.24 * ((round * 7) % 25)) / 24, 0.65, -3], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
      renderer.update(1 / 60)
    }
    const sever = events.find((e): e is Extract<DestructionEvent, { type: 'sever' }> => e.type === 'sever')
    expect(sever, 'the rounds did not part the stretch').toBeDefined()
    const cut = sever!.point[1]
    const drawn: THREE.Mesh[] = []
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.userData.destructionPart === sever!.into) drawn.push(o as THREE.Mesh)
    })
    expect(drawn, 'the piece above the cut is drawn').toHaveLength(1)
    expect(Math.abs(worldBox(drawn[0]!).min.y - cut)).toBeLessThan(0.01)
    // the range of the stretch ends at the cut: none of its vertices is drawn over it
    mesh.updateWorldMatrix(true, false)
    const position = mesh.geometry.getAttribute('position')
    let top = -Infinity
    for (let i = 0; i < count; i++) top = Math.max(top, new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).y)
    expect(Math.abs(top - cut)).toBeLessThan(0.01)
    renderer.dispose()
  })
})
