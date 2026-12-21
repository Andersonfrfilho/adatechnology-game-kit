import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructibleSpec, DestructionEvent } from '@adatechnology/game-destruction'
import { WARM_UP_PROBES_KEY, type WarmUpProbesSource } from '@adatechnology/game-contracts'
import { coincidentFacesOf, discardObject3D, tubeGeometry } from '@adatechnology/game-shapes-three'
import { createDestructionRenderer } from '../src/renderer'
import { MASK_OPEN, RING_RECESS, TUBE_MASK_PROBES, type TubeMask } from '../src/tube-mask'
import type { MeshVis } from '../src/internal'
import { physicsOption } from './setup-physics'

/**
 * A round on a spun concrete pole (a tube, game-shapes-three `tubeGeometry`) is drawn on the pole's damage mask (`TubeMask`), not by building the tube again: its crater
 * is a stamp in a small texture the material reads, a round through the wall opens it there (discard, its shadow too, a ring as deep as the wall in the hole), and the
 * next round through that hole passes. The tube is built again only when the world knocks a block out of the wall (`holeTubeMesh`).
 */
const OUTER = 0.2
const WALL = 0.05
const HEIGHT = 1.2
const Y = 0.6

/** The pole of tube-hole.test.ts; with `unit` the blocks the world wears its wall in (the wall's own size knocks one out with a rifle round, a wider one does not). */
const tubeSpec = (unit = WALL): DestructibleSpec => ({
  name: 'pole',
  fixed: true,
  parts: [{
    id: 'stretch', material: 'concrete', anchored: true, structure: { role: 'column' },
    reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 }, units: { size: [unit, unit, unit], bond: 'stack', mortar: 'concrete' },
    shape: { kind: 'cylinder', radius: OUTER, height: HEIGHT }, thickness: WALL, fill: 1 - ((OUTER - WALL) / OUTER) ** 2, position: [0, Y, 0], mass: 120,
  }],
})

type Probe = (...args: unknown[]) => unknown

const build = (unit = WALL) => {
  const world = createDestruction({ seed: 3 })
  world.add(tubeSpec(unit), { id: 'pole' })
  const scene = new THREE.Scene()
  const root = new THREE.Group()
  const mesh = new THREE.Mesh(tubeGeometry(THREE, { radiusTop: OUTER, radiusBottom: OUTER, height: HEIGHT, segments: 24, wall: WALL }), new THREE.MeshStandardMaterial({ color: 0xa9a9a1 }))
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.position.y = Y
  root.add(mesh)
  scene.add(root)
  root.updateMatrixWorld(true)
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, eventBudgetMs: Infinity })
  renderer.bind('pole', root, { parts: { stretch: mesh } })
  const mv = (renderer as unknown as { bounds: Map<string, { parts: Map<string, { meshes: MeshVis[] }> }> }).bounds.get('pole')!.parts.get('stretch')!.meshes[0]!
  const visuals = (renderer as unknown as { visuals: Record<string, Probe> }).visuals
  /** Counts the calls of the drawing's own steps: a read of a tube near a ray, a mark laid over a curved face, a tube asked to be built, and each geometry put on the pole. */
  const counts = { tubeReads: 0, conformed: 0, tubeAsks: 0, builds: 0, marks: 0 }
  for (const [name, key] of [['tubeReaderOf', 'tubeReads'], ['conformed', 'conformed'], ['deferTube', 'tubeAsks'], ['markTube', 'marks']] as const) {
    const own = visuals[name]!.bind(visuals)
    visuals[name] = (...args: unknown[]) => (counts[key]++, own(...args))
  }
  let current = mesh.geometry
  Object.defineProperty(mesh, 'geometry', { configurable: true, get: () => current, set: (g: THREE.BufferGeometry) => { counts.builds++; current = g } })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  const step = (): void => {
    world.update(1 / 60)
    renderer.update(1 / 60)
  }
  return { world, renderer, scene, root, mesh, mv, counts, events, step }
}

/** A burst of `rounds` into the pole, one every 5 updates, spread round the aim as a burst is (the seed fixed), of a round of `energy` J and `caliber` mm. */
const burst = (b: ReturnType<typeof build>, rounds: number, energy: number, caliber: number): void => {
  let s = 7
  const rnd = (): number => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32
  for (let k = 0; k < rounds * 5; k++) {
    if (k % 5 === 0) b.world.shoot([(rnd() - 0.5) * 0.16, Y + (rnd() - 0.5) * 0.3, 6], [0, 0, -1], energy, caliber, 'test')
    b.step()
  }
}

const maskOf = (mv: MeshVis): TubeMask => {
  expect(mv.tubeMask, 'the pole has a damage mask').toBeDefined()
  return mv.tubeMask!
}

describe('a burst into a spun pole, drawn on its damage mask (CLAUDE.md §15: cost by count, no clock)', () => {
  it('30 pistol rounds: no tube read, no tube asked nor built, no mark laid over the curved face; every crater on the mask', () => {
    const b = build()
    burst(b, 30, 500, 9)
    // (origin/main: 30 tubes built, 60 reads of a tube near a ray, 60 marks laid over its face for the same 30 rounds)
    expect(b.counts.tubeReads, 'reads of the tube').toBe(0)
    expect(b.counts.tubeAsks, 'tubes asked').toBe(0)
    expect(b.counts.builds, 'tubes built').toBe(0)
    expect(b.counts.conformed, 'marks laid over the curved face').toBe(0)
    expect(b.mv.decals, 'marks on the pole').toHaveLength(0)
    const mask = maskOf(b.mv)
    expect(mask.craters.length, 'a crater on the mask for each round and each spall').toBeGreaterThanOrEqual(30)
    expect(b.counts.marks).toBe(mask.craters.length)
  })

  it('30 rifle rounds: no tube read and no mark laid over the face; a tube built only for the blocks the world knocked out (`chip`), once per batch', () => {
    const b = build()
    burst(b, 30, 2000, 7.62)
    const chips = b.events.filter((e) => e.type === 'chip').length
    expect(chips, 'the world knocks blocks out of the wall').toBeGreaterThan(0)
    expect(b.counts.tubeReads).toBe(0)
    expect(b.counts.conformed).toBe(0)
    expect(b.mv.decals).toHaveLength(0)
    // (origin/main asked the tube for each crater too: 124 asks for 38 chips of this burst)
    expect(b.counts.tubeAsks, 'tubes asked: the chips only').toBe(chips)
    expect(b.counts.builds).toBeLessThanOrEqual(chips)
  }, 120_000)
})

describe('a round through the wall of a spun pole', () => {
  it('opens the mask where it went through, both walls, with a ring as deep as the wall in each hole; the next round by the same line passes (no event of the pole)', () => {
    // blocks wider than a round wears through: the world knocks none out, so what opens the wall is the mask alone
    const b = build(0.3)
    b.world.shoot([0, Y, 6], [0, 0, -1], 2000, 7.62, 'test')
    for (let k = 0; k < 4; k++) b.step()
    expect(b.events.filter((e) => e.type === 'chip')).toHaveLength(0)
    const holes = b.events.filter((e): e is Extract<DestructionEvent, { type: 'hole' }> => e.type === 'hole')
    expect(holes.length, 'the round went into both walls').toBe(2)
    const mask = maskOf(b.mv)
    expect(mask.openAt(0, 0, OUTER - 0.01), 'the near wall open on the round\'s line').toBe(true)
    expect(mask.openAt(0, 0, -(OUTER - 0.01)), 'the far wall open on the round\'s line').toBe(true)
    expect(mask.openAt(0.05, 0, Math.sqrt(OUTER ** 2 - 0.05 ** 2) - 0.01), '5 cm aside the wall stands').toBe(false)
    expect(mask.ringCount).toBe(2)
    expect(b.counts.builds, 'no tube built').toBe(0)
    // the second round by the same line meets no face of the pole: the world says nothing of it
    const before = b.events.length
    b.world.shoot([0, Y, 6], [0, 0, -1], 2000, 7.62, 'test')
    for (let k = 0; k < 4; k++) b.step()
    expect(b.events.slice(before).filter((e) => 'object' in e && e.object === 'pole').map((e) => e.type), 'the second round passed the hole').toEqual([])
    // a round 6 cm aside still meets the wall
    b.world.shoot([0.06, Y, 6], [0, 0, -1], 2000, 7.62, 'test')
    for (let k = 0; k < 4; k++) b.step()
    expect(b.events.slice(before).some((e) => e.type === 'hole')).toBe(true)
  })

  it('lines the hole with a ring wider than it by the recess, inside the wall and on none of its faces (CLAUDE.md §13)', () => {
    const b = build(0.3)
    b.world.shoot([0, Y, 6], [0, 0, -1], 2000, 7.62, 'test')
    for (let k = 0; k < 4; k++) b.step()
    const ring = b.mesh.children.find((c) => c.name === 'tube-mask-ring') as THREE.InstancedMesh
    expect(ring).toBeDefined()
    expect(ring.count).toBe(2)
    const m = new THREE.Matrix4()
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3()
    const mask = maskOf(b.mv)
    for (let i = 0; i < ring.count; i++) {
      ring.getMatrixAt(i, m)
      m.decompose(p, q, s)
      // its foot on the bore's face, its length under the outer face at its edge
      expect(Math.hypot(p.x, p.z)).toBeCloseTo(OUTER - WALL, 6)
      expect(s.y).toBeLessThan(WALL)
      expect(s.y).toBeGreaterThan(WALL * 0.9)
      // wider than the hole by the recess: the point at its edge (outer face) is wall, a point inside the hole is open
      const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(q)
      const side = new THREE.Vector3(0, 1, 0)
      const atEdge = axis.clone().multiplyScalar(OUTER - 0.005).addScaledVector(side, s.x - 0.0005)
      expect(mask.openAt(atEdge.x, atEdge.y, atEdge.z), 'the ring\'s edge is under the wall').toBe(false)
      expect(s.x).toBeGreaterThanOrEqual(RING_RECESS)
    }
    b.mesh.updateMatrixWorld(true)
    expect(coincidentFacesOf(b.mesh as never, { maxHits: Number.POSITIVE_INFINITY })).toEqual([])
  })
})

describe('the material of a pole with a mask', () => {
  /** The shaders three gives `material`'s kind, run through its `onBeforeCompile`. */
  const compiled = (material: THREE.Material, id: 'physical' | 'depth' | 'distance' = 'physical') => {
    const lib = (THREE.ShaderLib as Record<string, THREE.ShaderLibShader>)[id === 'distance' ? ('distance' in THREE.ShaderLib ? 'distance' : 'distanceRGBA') : id]!
    const sh = { uniforms: THREE.UniformsUtils.clone(lib.uniforms), vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader } as unknown as THREE.WebGLProgramParametersWithUniforms
    material.onBeforeCompile(sh, undefined as never)
    return sh
  }

  it('is cloned at the first round only, one program for every pole (its key), the mask its uniform; it discards where the wall is open, and so does its shadow', () => {
    const one = build()
    const two = build()
    const base = one.mesh.material
    burst(one, 2, 500, 9)
    const first = one.mesh.material as THREE.Material
    expect(first).not.toBe(base)
    burst(one, 3, 500, 9)
    expect(one.mesh.material, 'one clone for the pole').toBe(first)
    burst(two, 1, 500, 9)
    const second = two.mesh.material as THREE.Material
    expect(second.customProgramCacheKey()).toBe(first.customProgramCacheKey())
    const sh = compiled(first)
    expect(sh.fragmentShader).toContain(`>= ${MASK_OPEN.toFixed(2)}) discard;`)
    expect(sh.fragmentShader).toContain('tubeMaskSink')
    expect(sh.vertexShader).toContain('vTubeMaskPos = transformed;')
    expect((sh.uniforms.uTubeMask as { value: THREE.Texture }).value).toBe(maskOf(one.mv).texture)
    expect((compiled(second).uniforms.uTubeMask as { value: THREE.Texture }).value).toBe(maskOf(two.mv).texture)
    for (const [material, id] of [[one.mesh.customDepthMaterial!, 'depth'], [one.mesh.customDistanceMaterial!, 'distance']] as const) {
      expect(material).toBeDefined()
      const depth = compiled(material, id)
      expect(depth.fragmentShader).toContain('discard;')
      expect((depth.uniforms.uTubeMask as { value: THREE.Texture }).value).toBe(maskOf(one.mv).texture)
    }
    expect(one.mesh.customDepthMaterial!.customProgramCacheKey()).toBe(two.mesh.customDepthMaterial!.customProgramCacheKey())
  })

  it('carries its warm-up probes on the pole (`WARM_UP_PROBES_KEY`), one key for poles of a kind, with the masked material and its shadow; gone when unbound', () => {
    const one = build()
    const two = build()
    const source = one.mesh.userData[WARM_UP_PROBES_KEY] as WarmUpProbesSource
    expect(typeof source).toBe('function')
    expect(source.key?.()).toMatch(/^tubeMask:/)
    expect(source.key?.()).toBe((two.mesh.userData[WARM_UP_PROBES_KEY] as WarmUpProbesSource).key?.())
    const probes = source()!
    const group = probes.group as THREE.Group
    const pole = group.children.find((c) => !(c as THREE.InstancedMesh).isInstancedMesh) as THREE.Mesh
    const lining = group.children.find((c) => (c as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh
    burst(one, 1, 500, 9)
    expect((pole.material as THREE.Material).customProgramCacheKey()).toBe((one.mesh.material as THREE.Material).customProgramCacheKey())
    expect(pole.castShadow).toBe(true)
    expect(pole.customDepthMaterial?.customProgramCacheKey()).toBe(one.mesh.customDepthMaterial!.customProgramCacheKey())
    expect(pole.customDistanceMaterial).toBeDefined()
    expect((lining.material as THREE.Material).side).toBe(THREE.BackSide)
    probes.dispose()
    one.renderer.unbind('pole')
    expect(one.mesh.userData[WARM_UP_PROBES_KEY]).toBeUndefined()
  })
})

describe('the renderer\'s own warm-up (the street binds its poles at the first touch, after the load)', () => {
  it('links the masked program of the kit\'s poles (a plain standard material, shadows cast and received) with the same key a pole shot later uses', () => {
    const b = build()
    const group = (b.renderer.warmUpProbes().group as THREE.Group).children.find((c) => c.name === TUBE_MASK_PROBES) as THREE.Group
    expect(group).toBeDefined()
    const pole = group.children.find((c) => !(c as THREE.InstancedMesh).isInstancedMesh) as THREE.Mesh
    burst(b, 1, 500, 9)
    expect((pole.material as THREE.Material).customProgramCacheKey()).toBe((b.mesh.material as THREE.Material).customProgramCacheKey())
    expect(pole.castShadow && pole.receiveShadow).toBe(true)
    expect(pole.customDepthMaterial?.customProgramCacheKey()).toBe(b.mesh.customDepthMaterial!.customProgramCacheKey())
  })
})

describe('what a mask made is freed when the pole goes (CLAUDE.md §8)', () => {
  /** Whether each resource was disposed. */
  const watch = (resources: ReadonlyArray<THREE.EventDispatcher<{ dispose: object }>>): (() => boolean[]) => {
    const flags = resources.map(() => false)
    resources.forEach((r, i) => r.addEventListener('dispose', () => (flags[i] = true)))
    return () => flags
  }

  it('restored (the reset): texture, clone, shadow materials and rings freed, the pole drawn by its own material again', () => {
    const b = build(0.3)
    const base = b.mesh.material
    b.world.shoot([0, Y, 6], [0, 0, -1], 2000, 7.62, 'test')
    for (let k = 0; k < 4; k++) b.step()
    const mask = maskOf(b.mv)
    const ring = b.mesh.children.find((c) => c.name === 'tube-mask-ring') as THREE.InstancedMesh
    const freed = watch([mask.texture, b.mesh.material as THREE.Material, mask.depth, mask.distance, ring])
    b.renderer.restore('pole')
    expect(freed()).toEqual([true, true, true, true, true])
    expect(b.mv.tubeMask).toBeUndefined()
    expect(b.mesh.material).toBe(base)
    expect(b.mesh.customDepthMaterial).toBeUndefined()
    expect(b.mesh.customDistanceMaterial).toBeUndefined()
    expect(b.mesh.children.filter((c) => c.name === 'tube-mask-ring')).toHaveLength(0)
  })

  it('discarded by the host as it is drawn (`discardObject3D`): the mask\'s texture and the shadow materials go with the mesh; the shared ring stays', () => {
    const b = build(0.3)
    b.world.shoot([0, Y, 6], [0, 0, -1], 2000, 7.62, 'test')
    for (let k = 0; k < 4; k++) b.step()
    const mask = maskOf(b.mv)
    const ring = b.mesh.children.find((c) => c.name === 'tube-mask-ring') as THREE.InstancedMesh
    const freed = watch([mask.texture, b.mesh.material as THREE.Material, mask.depth, mask.distance, ring.geometry, ring.material as THREE.Material])
    discardObject3D(b.mesh)
    expect(freed()).toEqual([true, true, true, true, false, false])
  })
})
