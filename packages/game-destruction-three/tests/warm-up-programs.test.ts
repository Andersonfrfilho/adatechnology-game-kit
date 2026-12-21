import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { MATERIALS } from '@adatechnology/game-destruction'
import { createVfx } from '@adatechnology/game-vfx'
import { createVfxRenderer } from '@adatechnology/game-vfx-three'

import { createFakeWebGl } from '../../../test-support/fake-webgl'
import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, mat, partState } from './fake-world'
import { physicsOption } from './setup-physics'

/**
 * three r160's own WebGLRenderer on a context that draws nothing: the program cache and the program keys run as in a browser, so `linked()` counts the programs
 * a draw makes. The host draws `warmUpProbes()` once at load; whatever a blast draws after that must already be linked (a program made in the blast stalls its frame).
 */
function setup() {
  const fake = createFakeWebGl()
  const gl = new THREE.WebGLRenderer({ canvas: fake.canvas, context: fake.context })
  const scene = new THREE.Scene()
  scene.add(new THREE.DirectionalLight(0xffffff, 1), new THREE.AmbientLight(0xffffff, 0.4))
  const camera = new THREE.PerspectiveCamera()
  camera.position.set(0, 1.6, 4)
  const world = new FakeWorld()
  world.materials.set('fabric', MATERIALS.find((m) => m.id === 'fabric')!)
  world.materials.set('plaster_coat', mat('plaster_coat', { fracture: 'crumble' }))
  // the host's effects, as the kit world makes them: their own probes are drawn at load too
  const vfx = createVfx({ seed: 3 })
  const effects = createVfxRenderer(THREE, { scene, camera, vfx, pointScale: 700 })
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld(), eventBudgetMs: Infinity, vfx })
  world.addObject('pole', [partState('mast', 'concrete')])
  world.coats.set('pole/mast', [{ material: 'fabric', thickness: 0.002, faces: 'all' }])
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.3, 8, 0.3), new THREE.MeshStandardMaterial({ color: 0xb8b4aa }))
  mast.position.set(0, 4, 0)
  mast.castShadow = true
  const root = new THREE.Group()
  root.add(mast)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind('pole', root, { parts: { mast } })
  /** Draws every mesh of the scene whatever the camera sees, as the host's warm-up does (frustum culling off, every shadow caster in the shadow map). */
  const draw = (): void => {
    gl.shadowMap.enabled = true
    scene.traverse((object) => {
      object.frustumCulled = false
    })
    gl.render(scene, camera)
  }
  const warmUp = (): void => {
    const probes = [renderer.warmUpProbes(), effects.warmUpProbes()].map((probe) => probe.group as THREE.Object3D)
    scene.add(...probes)
    draw()
    scene.remove(...probes)
  }
  return { fake, world, renderer, effects, scene, draw, warmUp }
}

describe('what a blast draws is linked by the warm-up probes', () => {
  it('bare rebar of a reinforced mast (instanced, lit, casting shadows) makes no program after the warm-up', () => {
    const { fake, world, renderer, effects, draw, warmUp } = setup()
    warmUp()
    const linked = fake.linked()
    world.emit({ type: 'expose', object: 'pole', part: 'mast', bars: [[[-0.1, 3, 0], [-0.1, 4, 0]], [[0.1, 3, 0], [0.1, 4, 0]]] })
    renderer.update(1 / 60)
    expect(renderer.rebarCount()).toBe(2)
    draw()
    expect(fake.linked()).toBe(linked)
    renderer.dispose()
    effects.dispose()
  })

  it('the tear a round opens in a cloth cover (vertex colours) makes no program after the warm-up', () => {
    const { fake, world, renderer, effects, draw, warmUp } = setup()
    warmUp()
    const linked = fake.linked()
    world.emit({ type: 'spall', object: 'pole', part: 'mast', layer: 0, point: [0.15, 1.2, 0], area: Math.PI * 0.006 ** 2, normal: [1, 0, 0], time: 1 })
    renderer.update(1 / 60)
    draw()
    expect(fake.linked()).toBe(linked)
    renderer.dispose()
    effects.dispose()
  })

  it('a host mesh painted by heat (its own copy of the lit material, vertex colours on) makes no program after the warm-up', () => {
    const { fake, renderer, scene, draw, warmUp } = setup()
    warmUp()
    const linked = fake.linked()
    const geometry = new THREE.BoxGeometry(1, 1, 1)
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3).fill(1), 3))
    const painted = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xb8b4aa, vertexColors: true }))
    painted.castShadow = true
    painted.receiveShadow = true
    scene.add(painted)
    draw()
    expect(fake.linked()).toBe(linked)
    renderer.dispose()
  })

  it('a bound host with a map and DoubleSide, painted by heat, makes no program after the warm-up (one probe per kind of host material)', () => {
    const { fake, world, renderer, scene, draw, warmUp } = setup()
    const texture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
    texture.needsUpdate = true
    const material = () => new THREE.MeshStandardMaterial({ color: 0xcfc8b8, map: texture, side: THREE.DoubleSide })
    world.addObject('gate', [partState('leaf', 'concrete')])
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 0.1), material())
    leaf.castShadow = true
    const root = new THREE.Group()
    root.add(leaf)
    scene.add(root)
    renderer.bind('gate', root, { parts: { leaf } })
    warmUp()
    const linked = fake.linked()
    const geometry = new THREE.BoxGeometry(1, 1, 1)
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3).fill(1), 3))
    const painted = new THREE.Mesh(geometry, Object.assign(material(), { vertexColors: true }))
    painted.castShadow = true
    scene.add(painted)
    draw()
    expect(fake.linked()).toBe(linked)
    renderer.dispose()
  })

  it('two bound hosts that differ only in a roughness map get two painted probes', () => {
    const { renderer, world, scene } = setup()
    const texture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
    texture.needsUpdate = true
    for (const [id, extra] of [['a', {}], ['b', { roughnessMap: texture }]] as const) {
      world.addObject(id, [partState('leaf', 'concrete')])
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 0.1), new THREE.MeshStandardMaterial({ color: 0xcfc8b8, ...extra }))
      leaf.castShadow = true
      const root = new THREE.Group()
      root.add(leaf)
      scene.add(root)
      renderer.bind(id, root, { parts: { leaf } })
    }
    const group = renderer.warmUpProbes().group as THREE.Group
    // the mast of `setup` is a third plain one: the two plain hosts share a probe, the roughness map is its own
    const painted = group.children.filter((child) => (child as THREE.Mesh).geometry?.getAttribute('color') && (child as THREE.Mesh).geometry.getAttribute('normal')) as THREE.Mesh[]
    expect(painted).toHaveLength(2)
    expect(painted.filter((mesh) => (mesh.material as THREE.MeshStandardMaterial).roughnessMap)).toHaveLength(1)
    renderer.dispose()
  })

  it('the warm-up draws what it is for: a scene without it links the programs the probes then keep', () => {
    const cold = setup()
    cold.world.emit({ type: 'expose', object: 'pole', part: 'mast', bars: [[[-0.1, 3, 0], [-0.1, 4, 0]]] })
    cold.renderer.update(1 / 60)
    const before = cold.fake.linked()
    cold.draw()
    expect(cold.fake.linked()).toBeGreaterThan(before)
    cold.renderer.dispose()
  })
})
