import { skeleton as pure } from '@adatechnology/game-characters'
import { WARM_UP_PROBES_KEY } from '@adatechnology/game-contracts'
import type { WarmUpProbesSource } from '@adatechnology/game-contracts'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { MAX_BULLET_HOLES, createMannequin } from '../src/mannequin'
import type { Mannequin, MannequinShotHit } from '../src/mannequin'
import { mannequinMeasuresOf } from '../src/testing'
import { GRID_ROW } from './helpers/mannequin-row'

/** Bullet holes of the skin's shader (src/mannequin/wounds-shader.ts): no GPU here, the patch is read off the material's hook. */
const CALIBRE = 0.00901

const bodyOf = (): Mannequin => {
  const skeleton = pure.buildSkeleton(mannequinMeasuresOf(GRID_ROW.find((entry) => entry.id === 'average_m')!))
  const mannequin = createMannequin(skeleton, { THREE })
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pure.createPose(skeleton), posed)
  mannequin.apply(posed)
  return mannequin
}

const fire = (mannequin: Mannequin): MannequinShotHit => {
  mannequin.root.updateMatrixWorld(true)
  const chest = mannequin.nodes.get('thoracic')!.getWorldPosition(new THREE.Vector3())
  return mannequin.shot.ray({ origin: [chest.x + 0.03, chest.y + 0.08, chest.z + 1], direction: [0, 0, -1], maxDistance: 5 })!
}

const meshesOf = (mannequin: Mannequin): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = []
  mannequin.root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh) meshes.push(object as THREE.Mesh)
  })
  return meshes
}
const wounded = (mannequin: Mannequin): THREE.Mesh[] => meshesOf(mannequin).filter((mesh) => mesh.geometry.getAttribute('woundRest'))
const materialsOf = (mesh: THREE.Mesh): THREE.Material[] => (Array.isArray(mesh.material) ? mesh.material : [mesh.material])

const compile = (material: THREE.Material) => {
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} as Record<string, THREE.IUniform> }
  material.onBeforeCompile(shader as never, undefined as never)
  return shader
}
const uniformsOf = (mannequin: Mannequin) => compile(materialsOf(wounded(mannequin)[0]!)[0]!).uniforms as { uWoundAt: { value: THREE.Vector4[] }; uWoundCount: { value: number } }

describe('mannequin bullet holes', () => {
  it('adds nothing to a body never shot', () => {
    const mannequin = bodyOf()
    fire(mannequin)
    expect(wounded(mannequin)).toHaveLength(0)
    for (const mesh of meshesOf(mannequin)) for (const material of materialsOf(mesh)) expect(material.customProgramCacheKey()).not.toContain('bullet-holes')
    mannequin.dispose()
  })

  it('patches the skin with the rest attributes, one program key for every shot body, over what the material already does', () => {
    const first = bodyOf()
    const second = bodyOf()
    const skin = meshesOf(first).find((mesh) => mesh.name === 'skin:thoracic')!
    const own = materialsOf(skin)[0]!
    own.onBeforeCompile = (shader) => {
      shader.fragmentShader = `// kept\n${shader.fragmentShader}`
    }
    first.holes.addShot({ hit: fire(first), calibre: CALIBRE })
    second.holes.addShot({ hit: fire(second), calibre: CALIBRE })
    const shader = compile(materialsOf(skin)[0]!)
    expect(shader.fragmentShader).toContain('// kept')
    expect(shader.vertexShader).toContain('vWoundRest = woundRest;')
    expect(shader.fragmentShader).toContain('uWoundAt[i]')
    expect(shader.fragmentShader).toContain('roughnessFactor = mix(')
    expect(shader.fragmentShader).toContain('outgoingLight *= 1.0 - woundDeep;')
    const keyOf = (mannequin: Mannequin): string => materialsOf(meshesOf(mannequin).find((mesh) => mesh.name === 'skin:pelvis')!)[0]!.customProgramCacheKey()
    expect(keyOf(first)).toContain('bullet-holes')
    expect(keyOf(first)).toBe(keyOf(second))
    first.dispose()
    second.dispose()
  })

  it('lends the warm-up every program the first hole draws, and nothing more once shot', () => {
    const mannequin = bodyOf()
    const source = mannequin.root.userData[WARM_UP_PROBES_KEY] as WarmUpProbesSource
    const probes = source()!
    const probed = new Map((probes.group as THREE.Group).children.map((child) => [(child as THREE.Mesh).geometry, child as THREE.Mesh]))
    const warmed = new Set([...probed.values()].map((probe) => (probe.material as THREE.Material).customProgramCacheKey()))
    // the body is untouched by the probes
    expect(wounded(mannequin)).toHaveLength(0)
    for (const mesh of meshesOf(mannequin)) for (const material of materialsOf(mesh)) expect(material.customProgramCacheKey()).not.toContain('bullet-holes')
    for (const probe of probed.values()) {
      // the broken bone's own material, which no hole is drawn on
      if (probe.name === 'fracture') continue
      expect(compile(probe.material as THREE.Material).vertexShader).toContain('vWoundRest = woundRest;')
    }
    mannequin.holes.addShot({ hit: fire(mannequin), calibre: CALIBRE })
    const drawn = new Set(meshesOf(mannequin).flatMap(materialsOf).map((material) => material.customProgramCacheKey()).filter((key) => key.includes('bullet-holes')))
    expect(drawn.size).toBeGreaterThan(0)
    expect([...drawn].filter((key) => !warmed.has(key))).toEqual([])
    expect(source()).toBeNull()
    probes.dispose()
    mannequin.dispose()
  })

  it('maps the anchor to the rest attributes of its triangle, on a geometry of its own', () => {
    const mannequin = bodyOf()
    const hit = fire(mannequin)
    mannequin.holes.addShot({ hit, calibre: CALIBRE })
    // (the hidden organ copy of one pelvic piece shares its geometry; it is not skin)
    const geometries = wounded(mannequin).filter((mesh) => !mesh.userData.organ).map((mesh) => mesh.geometry)
    expect(new Set(geometries).size).toBe(geometries.length)
    const name = hit.anchor.mesh.split('@')[0]
    const mesh = meshesOf(mannequin).find((entry) => entry.name === name)!
    const rest = mesh.geometry.getAttribute('woundRest')
    const at = new THREE.Vector3()
    hit.anchor.weights.forEach((weight, k) => {
      const corner = mesh.geometry.index!.getX(hit.anchor.triangle * 3 + k)
      at.addScaledVector(new THREE.Vector3().fromBufferAttribute(rest, corner), weight)
    })
    expect(at.distanceTo(new THREE.Vector3(...hit.anchor.restPosition))).toBeLessThan(1e-5)
    const stored = uniformsOf(mannequin).uWoundAt.value[0]!
    expect(stored.w).toBeCloseTo(CALIBRE / 2, 9)
    expect(uniformsOf(mannequin).uWoundAt.value[1]!.w).toBeGreaterThan(stored.w)
    mannequin.dispose()
  })

  it('draws round an entry only a narrow collar and hardly any smear', () => {
    const mannequin = bodyOf()
    mannequin.holes.addShot({ hit: fire(mannequin), calibre: CALIBRE })
    const { fragmentShader } = compile(materialsOf(wounded(mannequin)[0]!)[0]!)
    expect(fragmentShader).toContain('float reach = isEntry ? radius * 2.00 :')
    expect(fragmentShader).toContain('edge * (isEntry ? 1.50 : 1.75)')
    mannequin.dispose()
  })

  it('gives a hole depth: the normal bends into it, in the skin\'s own shader', () => {
    const mannequin = bodyOf()
    mannequin.holes.addShot({ hit: fire(mannequin), calibre: CALIBRE })
    const { fragmentShader } = compile(materialsOf(wounded(mannequin)[0]!)[0]!)
    expect(fragmentShader.indexOf('woundDent = min(')).toBeGreaterThan(0)
    expect(fragmentShader.indexOf('normal = normalize(abs(area) * normal')).toBeGreaterThan(fragmentShader.indexOf('#include <normal_fragment_maps>'))
    mannequin.dispose()
  })

  it('keeps the cap, the oldest replaced, and clears', () => {
    const mannequin = bodyOf()
    const { anchor } = fire(mannequin)
    for (let i = 0; i <= MAX_BULLET_HOLES; i++) expect(mannequin.holes.add({ anchor, calibre: 0.001 * (i + 1), kind: 'entry' })).toBe(true)
    expect(mannequin.holes.count).toBe(MAX_BULLET_HOLES)
    const at = uniformsOf(mannequin).uWoundAt.value
    expect(at[0]!.w).toBeCloseTo(0.0005 * (MAX_BULLET_HOLES + 1), 9)
    expect(at[1]!.w).toBeCloseTo(0.001, 9)
    expect(mannequin.holes.add({ anchor: { ...anchor, mesh: 'none' }, calibre: CALIBRE, kind: 'entry' })).toBe(false)
    mannequin.holes.clear()
    expect(mannequin.holes.count).toBe(0)
    mannequin.dispose()
  })

  it('keeps the holes of one body off another', () => {
    const shot = bodyOf()
    const whole = bodyOf()
    shot.holes.addShot({ hit: fire(shot), calibre: CALIBRE })
    expect(shot.holes.count).toBe(2)
    expect(whole.holes.count).toBe(0)
    expect(wounded(whole)).toHaveLength(0)
    const materials = new Set(meshesOf(shot).flatMap(materialsOf))
    for (const material of meshesOf(whole).flatMap(materialsOf)) expect(materials.has(material)).toBe(false)
    shot.dispose()
    whole.dispose()
  })

  it('leaves with the body: the geometries and materials it touched are disposed', () => {
    const mannequin = bodyOf()
    mannequin.holes.addShot({ hit: fire(mannequin), calibre: CALIBRE })
    const touched = [...new Set(wounded(mannequin).flatMap((mesh) => [mesh.geometry, ...materialsOf(mesh)]))]
    const left = new Set<unknown>(touched)
    for (const resource of touched) (resource as THREE.BufferGeometry).addEventListener('dispose', () => left.delete(resource))
    mannequin.dispose()
    expect(left.size).toBe(0)
  })
})
