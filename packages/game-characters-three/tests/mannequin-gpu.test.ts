import { skeleton as pure, skinning } from '@adatechnology/game-characters'
import { MISSING, STREET_KINDS } from '@adatechnology/game-crowd'
import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { bakeOf, bakedMannequinOf, createMannequinCrowd } from '../src/mannequin-gpu'
import { SKIN_BASE, SKIN_NORMAL, SKIN_POSITION, createSkinnedBatch } from '../src/mannequin-gpu/batch'
import { createMannequinStreet } from '../src/test-area/mannequin-street'
import { mannequinMeasuresOf } from '../src/testing'
import { GRID_ROW } from './helpers/mannequin-row'

/**
 * The mannequins drawn on the GPU (spec of the hordes, 2026-12-20): the bones packed for the shader, the weights fitted off the rich mannequin, the bake against the rich mannequin
 * vertex by vertex, and the draw calls of a crowd. The drawing itself (the shader in a browser) is measured by `examples/characters-test-area/hordas-gpu.mjs`, outside the CI (§9).
 */
const { BONE_FLOATS, ORIGIN, extendPose, fitSkinWeights, packBones, skinVertex, transformByBone } = skinning

const skeletonOf = (id: string): pure.Skeleton => pure.buildSkeleton(mannequinMeasuresOf(GRID_ROW.find((body) => body.id === id)!))

describe('packBones', () => {
  it('is the posed joint times the inverse of the baked one, placed by the yaw and the origin, as three composes them', () => {
    const skeleton = skeletonOf('average_m')
    const rest = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pure.createPose(skeleton), rest)
    const bind = { count: skeleton.count, position: Float64Array.from(rest.position), orientation: Float64Array.from(rest.orientation) }
    const posed = pure.createPosedSkeleton(skeleton)
    const pose = pure.createPose(skeleton)
    pure.samplePose(pure.compileSequence(skeleton, pure.DEMO_SEQUENCES.find((s) => s.id === 'run')!), 0.3, pose)
    pure.poseSkeleton(skeleton, pose, posed)
    const place = { x: 3, z: -2, yaw: 0.7 }
    const bones = new Float32Array(skeleton.count * BONE_FLOATS)
    packBones(bind, posed, place, bones)
    const root = new THREE.Matrix4().compose(new THREE.Vector3(place.x, 0, place.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, place.yaw, 0)), new THREE.Vector3(1, 1, 1))
    const out = new Float64Array(3)
    for (const id of ['pelvis', 'head', 'wristL', 'kneeR']) {
      const i = skeleton.index.get(id)!
      const at = (p: Float64Array, q: Float64Array): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3().fromArray(p, i * 3), new THREE.Quaternion().fromArray(q, i * 4), new THREE.Vector3(1, 1, 1))
      const expected = root.clone().multiply(at(posed.position, posed.orientation)).multiply(at(bind.position, bind.orientation).invert())
      const point = new THREE.Vector3(0.1, 1.2, -0.05)
      transformByBone(bones, i, point.x, point.y, point.z, out)
      point.applyMatrix4(expected)
      expect(Math.hypot(out[0]! - point.x, out[1]! - point.y, out[2]! - point.z)).toBeLessThan(1e-5)
    }
  })

  it('a helper bone turns half way between its two joints, at the child joint', () => {
    const position = new Float64Array([0, 0, 0, 0, 1, 0])
    const half = Math.sin(Math.PI / 4)
    const orientation = new Float64Array([0, 0, 0, 1, half, 0, 0, half])
    const out = { position: new Float64Array(9), orientation: new Float64Array(12) }
    extendPose({ position, orientation }, 2, [{ parent: 0, child: 1, share: 0.5 }], out)
    expect([...out.position.subarray(6, 9)]).toEqual([0, 1, 0])
    // 45 degrees about x: half the child's 90
    expect(out.orientation[8]).toBeCloseTo(Math.sin(Math.PI / 8), 6)
    expect(out.orientation[11]).toBeCloseTo(Math.cos(Math.PI / 8), 6)
  })
})

describe('fitSkinWeights', () => {
  it('finds the weights a vertex was skinned with, and a rigid vertex its own joint alone', () => {
    // two bones: the root at the origin and a child at y = 1 that bends about z
    const bind = { count: 2, position: new Float64Array([0, 0, 0, 0, 1, 0]), orientation: new Float64Array([0, 0, 0, 1, 0, 0, 0, 1]) }
    const rest = new Float32Array([0.1, 0.5, 0, 0.1, 1.0, 0.05, 0.1, 1.5, 0])
    const truth = [
      [1, 0],
      [0.3, 0.7],
      [0, 1],
    ]
    const poses = [0, 20, 45, 70, -30].map((deg) => {
      const angle = (deg * Math.PI) / 180
      const posed = { position: new Float64Array([0, 0, 0, 0, 1, 0]), orientation: new Float64Array([0, 0, 0, 1, 0, 0, Math.sin(angle / 2), Math.cos(angle / 2)]) }
      const bones = new Float32Array(2 * BONE_FLOATS)
      packBones(bind, posed, ORIGIN, bones)
      const observed = new Float32Array(9)
      const at = new Float64Array(3)
      truth.forEach(([a, b], v) => {
        for (const [bone, w] of [[0, a!], [1, b!]] as const) {
          transformByBone(bones, bone, rest[v * 3]!, rest[v * 3 + 1]!, rest[v * 3 + 2]!, at)
          for (let k = 0; k < 3; k++) observed[v * 3 + k] = observed[v * 3 + k]! + w * at[k]!
        }
      })
      return { bones, observed }
    })
    const fit = fitSkinWeights({ bones: 2, boneRest: bind.position, parent: new Int32Array([-1, 0]), rest, home: new Int32Array([0, 1, 1]), poses })
    expect(fit.stats.rigid).toBe(2)
    expect(fit.stats.fitted).toBe(1)
    const weightOf = (v: number, bone: number): number => {
      let w = 0
      for (let k = 0; k < 4; k++) if (fit.index[v * 4 + k] === bone) w += fit.weight[v * 4 + k]!
      return w
    }
    expect(weightOf(0, 0)).toBe(1)
    expect(weightOf(1, 0)).toBeCloseTo(0.3, 3)
    expect(weightOf(1, 1)).toBeCloseTo(0.7, 3)
    expect(weightOf(2, 1)).toBe(1)
    // the small pull toward the vertex's own joint (the ridge) leaves some hundredths of a millimetre
    expect(fit.stats.maxError).toBeLessThan(1e-4)
  })
})

describe('the baked mannequin against the rich one', () => {
  const skeleton = skeletonOf('average_f')
  const { baked } = bakedMannequinOf(THREE, skeleton, {})

  it('is one geometry with two surfaces (the matte front and the double-sided dark), every weight summing to 1', () => {
    expect(baked.signatures.map((s) => s.side)).toEqual([THREE.FrontSide, THREE.DoubleSide])
    expect(baked.geometry.groups).toHaveLength(2)
    const weight = baked.geometry.getAttribute('gSkinWeight')
    for (let v = 0; v < weight.count; v++) expect(Math.abs(weight.getX(v) + weight.getY(v) + weight.getZ(v) + weight.getW(v) - 1)).toBeLessThan(1e-4)
    expect(baked.triangles).toBeGreaterThan(50_000)
  })

  it('puts every vertex where the rich mannequin does over clips it was not fitted on (a millimetre or so; the crotch line a few centimetres)', () => {
    const rich = createMannequin(skeleton, { THREE, chestProfile: 'auto', blink: false })
    const meshes: THREE.Mesh[] = []
    rich.root.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh) return
      for (let up: THREE.Object3D | null = mesh; up; up = up.parent) if (!up.visible) return
      meshes.push(mesh)
    })
    const posed = pure.createPosedSkeleton(skeleton)
    const extended = { position: new Float64Array(baked.bones * 3), orientation: new Float64Array(baked.bones * 4) }
    const bones = new Float32Array(baked.bones * BONE_FLOATS)
    const position = baked.geometry.getAttribute('position')
    const index = baked.geometry.getAttribute('gSkinIndex').array as Uint16Array
    const weight = baked.geometry.getAttribute('gSkinWeight').array as Float32Array
    const out = new Float64Array(3)
    const point = new THREE.Vector3()
    for (const id of ['side_step', 'sneak_walk', 'jump_forward']) {
      const clip = pure.compileSequence(skeleton, pure.DEMO_SEQUENCES.find((s) => s.id === id)!)
      const errors: number[] = []
      let rigidPieces = 0
      for (let f = 0; f < 4; f++) {
        const pose = pure.createPose(skeleton)
        pure.samplePose(clip, ((f + 0.37) / 4) * clip.sequence.duration, pose)
        pure.poseSkeleton(skeleton, pose, posed)
        rich.apply(posed)
        rich.root.updateMatrixWorld(true)
        extendPose(posed, skeleton.count, baked.helpers, extended)
        packBones(baked.bind, extended, ORIGIN, bones)
        let v = 0
        for (const mesh of meshes) {
          const source = mesh.geometry.getAttribute('position')
          let worst = 0
          for (let k = 0; k < source.count; k++, v++) {
            point.fromBufferAttribute(source, k).applyMatrix4(mesh.matrixWorld)
            skinVertex(bones, index, weight, v, position.getX(v), position.getY(v), position.getZ(v), out)
            const e = Math.hypot(out[0]! - point.x, out[1]! - point.y, out[2]! - point.z)
            errors.push(e)
            worst = Math.max(worst, e)
          }
          if (mesh.name !== 'skin:pelvis' && worst < 5e-3) rigidPieces++
        }
      }
      errors.sort((a, b) => a - b)
      // the pieces other than the lower trunk land within 5 mm (most exactly: they are rigid on their joint)
      expect(rigidPieces, id).toBeGreaterThan((meshes.length - 1) * 4 * 0.98)
      expect(errors[Math.floor(errors.length * 0.99)]!, id).toBeLessThan(0.008)
      expect(errors[errors.length - 1]!, id).toBeLessThan(0.06)
    }
    rich.dispose()
  })
})

describe('the seams between pieces', () => {
  it('stay closed in a deep crouch: vertices at the same place at rest are skinned to the same place (the waist, the neck)', () => {
    const skeleton = skeletonOf('average_f')
    const { baked } = bakedMannequinOf(THREE, skeleton, {})
    const posed = pure.createPosedSkeleton(skeleton)
    const pose = pure.createPose(skeleton)
    pure.samplePose(pure.compileSequence(skeleton, pure.DEMO_SEQUENCES.find((s) => s.id === 'crouch_idle')!), 0.5, pose)
    pure.poseSkeleton(skeleton, pose, posed)
    const extended = { position: new Float64Array(baked.bones * 3), orientation: new Float64Array(baked.bones * 4) }
    extendPose(posed, skeleton.count, baked.helpers, extended)
    const bones = new Float32Array(baked.bones * BONE_FLOATS)
    packBones(baked.bind, extended, ORIGIN, bones)
    const position = baked.geometry.getAttribute('position')
    const index = baked.geometry.getAttribute('gSkinIndex').array as Uint16Array
    const weight = baked.geometry.getAttribute('gSkinWeight').array as Float32Array
    const first = new Map<string, [number, number, number]>()
    const out = new Float64Array(3)
    let shared = 0
    let worst = 0
    for (let v = 0; v < position.count; v++) {
      const key = `${Math.round(position.getX(v) * 1e4)},${Math.round(position.getY(v) * 1e4)},${Math.round(position.getZ(v) * 1e4)}`
      skinVertex(bones, index, weight, v, position.getX(v), position.getY(v), position.getZ(v), out)
      const seen = first.get(key)
      if (!seen) first.set(key, [out[0]!, out[1]!, out[2]!])
      else {
        shared++
        worst = Math.max(worst, Math.hypot(out[0]! - seen[0], out[1]! - seen[1], out[2]! - seen[2]))
      }
    }
    expect(shared).toBeGreaterThan(0)
    expect(worst).toBeLessThan(1e-4)
  })
})

describe('draw calls', () => {
  it('a crowd draws one call per kind of body and surface, whatever its size: 60 bodies of 3 kinds are 6 calls (the rich mannequins were ~113 each)', () => {
    const scene = new THREE.Scene()
    const crowd = createMannequinCrowd(THREE, () => scene)
    const kinds = ['average_f', 'average_m', 'tall_m'].map(skeletonOf)
    const posed = kinds.map((skeleton) => {
      const out = pure.createPosedSkeleton(skeleton)
      pure.poseSkeleton(skeleton, pure.createPose(skeleton), out)
      return out
    })
    for (const skeleton of kinds) bakedMannequinOf(THREE, skeleton, {})
    const bodies = Array.from({ length: 60 }, (_, n) => ({ kind: n % 3, body: crowd.add(kinds[n % 3]!, {}, 20) }))
    for (const [n, { kind, body }] of bodies.entries()) {
      expect(body).not.toBeNull()
      if (body) crowd.set(body, posed[kind]!, { x: n, z: 0, yaw: 0 })
    }
    expect(crowd.drawCalls).toBe(0)
    crowd.commit()
    expect(crowd.drawCalls).toBe(6)
    expect(scene.children.filter((child) => child.name === 'mannequin-gpu-batch')).toHaveLength(3)
    // past its capacity a kind opens another batch (two calls more)
    expect(crowd.add(kinds[0]!, {}, 20)?.batch).toBe(1)
    crowd.commit()
    expect(crowd.drawCalls).toBe(8)
    crowd.setVisible(false)
    expect(crowd.drawCalls).toBe(0)
    crowd.dispose()
    expect(scene.children).toHaveLength(0)
  })

  it('a batch writes one texture row per body, three texels a bone, and its shader steps are three\'s own skinning steps', () => {
    const { baked } = bakedMannequinOf(THREE, skeletonOf('average_f'), {})
    const batch = createSkinnedBatch(THREE, baked, 4)
    const material = (batch.mesh.material as THREE.Material[])[0]!
    const texture = { value: null as THREE.Texture | null }
    const shader = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }
    material.onBeforeCompile(shader as unknown as Parameters<THREE.Material['onBeforeCompile']>[0], undefined as unknown as THREE.WebGLRenderer)
    for (const step of [SKIN_BASE, SKIN_NORMAL, SKIN_POSITION, 'uniform highp sampler2D gBones']) expect(shader.vertexShader).toContain(step)
    expect(shader.vertexShader).not.toContain('#include <skinning_vertex>')
    texture.value = (shader.uniforms.gBones as { value: THREE.DataTexture }).value
    expect(texture.value.image.width).toBe(baked.bones * 3)
    expect(texture.value.image.height).toBe(4)
    batch.dispose()
  })
})

/** The bone texture of a batch's mesh (its materials' uniform, read the way the renderer reads it). */
const bonesOf = (mesh: THREE.Mesh): THREE.DataTexture => {
  const material = (mesh.material as THREE.Material[])[0]!
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }
  material.onBeforeCompile(shader as unknown as Parameters<THREE.Material['onBeforeCompile']>[0], undefined as unknown as THREE.WebGLRenderer)
  return (shader.uniforms.gBones as { value: THREE.DataTexture }).value
}
/** The secondary motion of a batch's mesh, a texel a row (bounce, sway): the uniform its materials read, as floats. */
const tissueOf = (mesh: THREE.Mesh): Float32Array => {
  const material = (mesh.material as THREE.Material[])[0]!
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }
  material.onBeforeCompile(shader as unknown as Parameters<THREE.Material['onBeforeCompile']>[0], undefined as unknown as THREE.WebGLRenderer)
  return (shader.uniforms.gTissue as { value: THREE.DataTexture }).value.image.data as unknown as Float32Array
}
const restOf = (skeleton: pure.Skeleton): pure.PosedSkeleton => {
  const out = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pure.createPose(skeleton), out)
  return out
}
const batchesIn = (scene: THREE.Object3D): THREE.Mesh[] => scene.children.filter((child): child is THREE.Mesh => child.name === 'mannequin-gpu-batch')

describe('a batch', () => {
  const skeleton = skeletonOf('average_f')
  const { baked } = bakedMannequinOf(THREE, skeleton, {})

  it('frees its bone texture, its materials and (alone) its geometry when it goes', () => {
    const batch = createSkinnedBatch(THREE, baked, 2)
    const freed: string[] = []
    bonesOf(batch.mesh).addEventListener('dispose', () => freed.push('texture'))
    for (const material of batch.mesh.material as THREE.Material[]) material.addEventListener('dispose', () => freed.push('material'))
    batch.mesh.geometry.addEventListener('dispose', () => freed.push('geometry'))
    batch.dispose()
    expect(freed.sort()).toEqual(['geometry', 'material', 'material', 'texture'])
  })

  it('is not hit by rays (its geometry is the rest body at the origin) and is culled by a sphere around the bodies it draws', () => {
    const batch = createSkinnedBatch(THREE, baked, 2)
    const posed = restOf(skeleton)
    batch.set(0, posed, { x: 10, z: 4, yaw: 0 })
    batch.set(1, posed, { x: 14, z: 4, yaw: 1 })
    batch.commit(2)
    const scene = new THREE.Scene()
    scene.add(batch.mesh)
    scene.updateMatrixWorld(true)
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 5, 0), new THREE.Vector3(0, -1, 0))
    expect(ray.intersectObject(batch.mesh)).toHaveLength(0)
    expect(batch.mesh.frustumCulled).toBe(true)
    const sphere = batch.mesh.geometry.boundingSphere!
    for (const x of [10, 14]) expect(sphere.containsPoint(new THREE.Vector3(x, 1.7, 4))).toBe(true)
    expect(sphere.containsPoint(new THREE.Vector3(0, 1, 0))).toBe(false)
    batch.dispose()
  })

  it('knows when the renderer cannot draw it (no WebGL2)', () => {
    const batch = createSkinnedBatch(THREE, baked, 1)
    expect(batch.supported).toBe(true)
    const draw = (isWebGL2: boolean): void =>
      batch.mesh.onBeforeRender({ capabilities: { isWebGL2 } } as unknown as THREE.WebGLRenderer, new THREE.Scene(), new THREE.Camera(), batch.mesh.geometry, (batch.mesh.material as THREE.Material[])[0]!, null as unknown as THREE.Group)
    draw(true)
    expect(batch.supported).toBe(true)
    draw(false)
    expect(batch.supported).toBe(false)
    batch.dispose()
  })
})

describe('the crowd', () => {
  const skeleton = skeletonOf('average_f')
  const posed = restOf(skeleton)
  const { baked } = bakedMannequinOf(THREE, skeleton, {})

  it('splits a kind into batches of at most `maxRows` bodies (the bone texture\'s rows: the renderer\'s maxTextureSize)', () => {
    const scene = new THREE.Scene()
    const crowd = createMannequinCrowd(THREE, () => scene, { maxRows: 4 })
    const bodies = Array.from({ length: 10 }, () => crowd.add(skeleton, {}, 10))
    expect(bodies.map((body) => body?.batch)).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 2, 2])
    const batches = batchesIn(scene)
    expect(batches).toHaveLength(3)
    for (const mesh of batches) expect(bonesOf(mesh).image.height).toBeLessThanOrEqual(4)
    crowd.commit()
    expect(crowd.drawCalls).toBe(6)
    expect(crowd.kinds[0]).toMatchObject({ bodies: 10, batches: 3 })
    crowd.dispose()
  })

  it('keeps a severed limb hidden through slot compaction and clears the mask for a fresh body', () => {
    const scene = new THREE.Scene()
    const crowd = createMannequinCrowd(THREE, () => scene)
    const first = crowd.add(skeleton, {}, 2)!
    const second = crowd.add(skeleton, {}, 2)!
    const mesh = batchesIn(scene)[0]!
    const parts = new Set(mesh.geometry.getAttribute('gPart').array)
    for (const bit of [MISSING.SKULL, MISSING.ARM_L, MISSING.ARM_R, MISSING.LEG_L, MISSING.LEG_R]) expect(parts.has(bit)).toBe(true)
    const tissue = tissueOf(mesh)
    crowd.set(second, posed, ORIGIN, 0, MISSING.ARM_L)
    crowd.remove(first)
    expect(tissue[second.slot * 4 + 2]).toBe(MISSING.ARM_L)
    const fresh = crowd.add(skeleton, {}, 2)!
    crowd.set(fresh, posed, ORIGIN)
    expect(tissue[fresh.slot * 4 + 2]).toBe(0)
    crowd.dispose()
  })

  it('preserves chest and glute motion in the bake and tracks it per adult, including after a slot moves', () => {
    const scene = new THREE.Scene()
    const crowd = createMannequinCrowd(THREE, () => scene)
    const idle = crowd.add(skeleton, {}, 2)!
    const moving = crowd.add(skeleton, {}, 2)!
    const geometry = batchesIn(scene)[0]!.geometry
    const position = geometry.getAttribute('position')
    const delta = geometry.getAttribute('gBounceDelta')
    let chest = 0
    let glutes = 0
    for (let v = 0; v < position.count; v++) {
      const z = position.getZ(v)
      if (z > 0 && position.getY(v) > 1) chest = Math.max(chest, Math.abs(delta.getY(v)))
      if (z < 0 && position.getY(v) < 1) glutes = Math.max(glutes, Math.abs(delta.getY(v)))
    }
    expect(chest).toBeGreaterThan(0.001)
    expect(glutes).toBeGreaterThan(0.001)

    const pose = restOf(skeleton)
    const dt = 1 / 60
    const tissue = tissueOf(batchesIn(scene)[0]!)
    const bounceOf = (slot: number): number => tissue[slot * 4]!
    crowd.set(idle, posed, ORIGIN, dt)
    crowd.set(moving, pose, ORIGIN, dt)
    pose.position[skeleton.index.get('thoracic')! * 3 + 1]! -= 0.06
    crowd.set(idle, posed, ORIGIN, dt)
    crowd.set(moving, pose, ORIGIN, dt)
    expect(bounceOf(idle.slot)).toBe(0)
    const response = bounceOf(moving.slot)
    expect(response).toBeGreaterThan(0)
    crowd.remove(idle)
    expect(bounceOf(moving.slot)).toBe(response)
    for (let frame = 0; frame < 180; frame++) crowd.set(moving, pose, ORIGIN, dt)
    expect(bounceOf(moving.slot)).toBe(0)
    crowd.dispose()
  })

  it('takes a body out by moving the last body of its batch into its row', () => {
    const scene = new THREE.Scene()
    const crowd = createMannequinCrowd(THREE, () => scene)
    const [a, b, c] = [0, 1, 2].map(() => crowd.add(skeleton, {}, 3))
    if (!a || !b || !c) throw new Error('the kind is baked: add gives a body')
    for (const [n, body] of [a, b, c].entries()) crowd.set(body, posed, { x: n * 10, z: 0, yaw: 0 })
    const data: unknown = bonesOf(batchesIn(scene)[0]!).image.data
    if (!(data instanceof Float32Array)) throw new Error('the bone texture is of floats')
    const row = baked.bones * BONE_FLOATS
    const lastRow = data.slice(2 * row, 3 * row)
    crowd.remove(a)
    expect(c.slot).toBe(0)
    expect(a.slot).toBe(-1)
    expect(b.slot).toBe(1)
    expect(data.slice(0, row)).toEqual(lastRow)
    crowd.commit()
    expect(crowd.kinds[0]!.bodies).toBe(2)
    // a body taken out twice, or the last one, is fine
    crowd.remove(a)
    crowd.remove(b)
    expect(c.slot).toBe(0)
    expect(crowd.kinds[0]!.bodies).toBe(1)
    crowd.dispose()
  })

  it('frees the attributes of a kind only when its last batch leaves (two crowds share them)', () => {
    const sceneA = new THREE.Scene()
    const sceneB = new THREE.Scene()
    const first = createMannequinCrowd(THREE, () => sceneA)
    const second = createMannequinCrowd(THREE, () => sceneB)
    first.add(skeleton, {}, 1)
    second.add(skeleton, {}, 1)
    const [meshA] = batchesIn(sceneA)
    const [meshB] = batchesIn(sceneB)
    expect(meshA!.geometry.getAttribute('position')).toBe(meshB!.geometry.getAttribute('position'))
    const freed: string[] = []
    meshA!.geometry.addEventListener('dispose', () => freed.push('a'))
    meshB!.geometry.addEventListener('dispose', () => freed.push('b'))
    first.dispose()
    expect(freed).toEqual([])
    second.dispose()
    expect(freed.sort()).toEqual(['a', 'b'])
  })

  it('bakes a kind off the frame: no body until it is baked, the fit sent as the worker\'s kind, the same bytes as the bake at once', async () => {
    const body = GRID_ROW.find((entry) => entry.id === 'average_m')!
    const offFrame = pure.buildSkeleton(mannequinMeasuresOf(body))
    const kinds: string[] = []
    const crowd = createMannequinCrowd(THREE, () => null, {
      solve: (kind, input, here, wanted, apply, settled) => {
        kinds.push(kind.id)
        setTimeout(() => {
          if (wanted()) apply(here())
          settled()
        }, 0)
      },
    })
    expect(crowd.add(offFrame, {}, 1)).toBeNull()
    await crowd.warm(offFrame, {})
    expect(kinds).toEqual([skinning.skinWeightsKind.id])
    expect(crowd.add(offFrame, {}, 1)).not.toBeNull()
    const sliced = crowd.kinds[0]!
    // the slices of the bake: building the rich mannequin is one; the rest (the training poses, the merge) a few milliseconds each
    expect(sliced.longestSliceMs).toBeGreaterThan(0)
    const atOnce = bakedMannequinOf(THREE, pure.buildSkeleton(mannequinMeasuresOf(body)), {}).baked
    const weights = (b: typeof atOnce): Float32Array => b.geometry.getAttribute('gSkinWeight').array as Float32Array
    const offBaked = bakeOf(THREE, offFrame, {}).baked!
    expect(Buffer.from(weights(offBaked).buffer).equals(Buffer.from(weights(atOnce).buffer))).toBe(true)
    expect(offBaked.unboned).toBe(0)
    crowd.dispose()
  }, 180_000)
})

describe('the street drawn on the GPU', () => {
  it('bakes its kinds at warm, draws its walkers in a batch per kind (two calls), and stop takes every batch away', async () => {
    const skeletons = new Map<string, pure.Skeleton>()
    const skeletonOfBody = (body: (typeof GRID_ROW)[number]): pure.Skeleton => {
      let found = skeletons.get(body.id)
      if (!found) skeletons.set(body.id, (found = pure.buildSkeleton(mannequinMeasuresOf(body))))
      return found
    }
    const scene = new THREE.Scene()
    // the walkers walk in the host's physics: a bare floor of the kit's world, its loop stepped before the street (the room's job)
    const world = (await createJoltEngine()).createWorld(KIT_WORLD)
    world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
    const loop = createPhysicsLoop(world)
    const street = createMannequinStreet({
      THREE: () => THREE,
      scene: () => scene,
      physics: () => loop,
      grid: GRID_ROW,
      skeletonOf: skeletonOfBody,
      animationOf: (skeleton, id) => [...pure.bodyAnimationsOf(skeleton), ...pure.ground.groundAnimationsOf(skeleton)].find((animation) => animation.id === id),
      solve: (_kind, _input, here, wanted, apply, settled) =>
        setTimeout(() => {
          if (wanted()) apply(here())
          settled()
        }, 0),
      player: () => null,
      pushPlayer: () => null,
      kinds: [STREET_KINDS[0]!],
    })
    await street.warm()
    street.start(6, { seed: 3, centre: [0, 0], drawing: 'gpu' })
    const start = street.walker(0)
    for (let f = 0; f < 30; f++) {
      loop.step(1 / 60)
      street.step(1 / 60)
    }
    // they walk (in the physics): a walker moved
    const moved = street.walker(0)
    expect(Math.hypot(moved!.x - start!.x, moved!.z - start!.z)).toBeGreaterThan(0.05)
    const stats = street.stats
    expect(stats.drawing).toBe('gpu')
    expect(stats.built).toBe(6)
    expect(stats.bodyDrawCalls).toBe(2)
    expect(stats.gpu).toHaveLength(1)
    expect(stats.gpu[0]!.bodies).toBe(6)
    const [mesh] = batchesIn(scene)
    expect(mesh).toBeDefined()
    const motion = tissueOf(mesh!)
    // bounce or sway of the six rows
    expect(motion.slice(0, 24).some((value) => Math.abs(value) > 0.01)).toBe(true)
    const freed: string[] = []
    bonesOf(mesh!).addEventListener('dispose', () => freed.push('texture'))
    mesh!.geometry.addEventListener('dispose', () => freed.push('geometry'))
    street.stop()
    expect(batchesIn(scene)).toHaveLength(0)
    expect(scene.children).toHaveLength(0)
    expect(freed.sort()).toEqual(['geometry', 'texture'])
    expect(street.stats.bodyDrawCalls).toBe(0)
    world.dispose()
  }, 180_000)
})

describe('the clothes painted on the skin', () => {
  it('colour the trunk and the upper arms as the shirt and the pelvis and legs as the trousers, the face and hands still skin, the torn patches skin again', () => {
    const skeleton = skeletonOf('average_m')
    const skinHex = 0x8a9078
    const count = (torn: number): { upper: number; lower: number; skin: number; upperY: number; lowerY: number } => {
      const { baked } = bakedMannequinOf(THREE, skeleton, { colors: { body: skinHex }, clothes: { upper: 0x4d5d6b, lower: 0x3e4a5c, torn } })
      const color = baked.geometry.getAttribute('color')
      const position = baked.geometry.getAttribute('position')
      const [upper, lower, skin] = [new THREE.Color(0x4d5d6b), new THREE.Color(0x3e4a5c), new THREE.Color(skinHex)]
      const is = (v: number, c: THREE.Color): boolean => Math.abs(color.getX(v) - c.r) < 1e-4 && Math.abs(color.getY(v) - c.g) < 1e-4 && Math.abs(color.getZ(v) - c.b) < 1e-4
      const out = { upper: 0, lower: 0, skin: 0, upperY: 0, lowerY: 0 }
      for (let v = 0; v < color.count; v++) {
        if (is(v, upper)) {
          out.upper++
          out.upperY += position.getY(v)
        } else if (is(v, lower)) {
          out.lower++
          out.lowerY += position.getY(v)
        } else if (is(v, skin)) out.skin++
      }
      return { ...out, upperY: out.upperY / Math.max(1, out.upper), lowerY: out.lowerY / Math.max(1, out.lower) }
    }
    const whole = count(0)
    expect(whole.upper).toBeGreaterThan(1000)
    expect(whole.lower).toBeGreaterThan(1000)
    expect(whole.skin).toBeGreaterThan(1000)
    expect(whole.upperY).toBeGreaterThan(whole.lowerY + 0.4)
    const torn = count(0.4)
    expect(torn.upper).toBeLessThan(whole.upper * 0.85)
    expect(torn.upper).toBeGreaterThan(whole.upper * 0.35)
    expect(torn.skin).toBeGreaterThan(whole.skin)
  }, 300_000)
})
