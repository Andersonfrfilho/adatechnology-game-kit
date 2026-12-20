import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { BONE_FLOATS, ORIGIN, bakedMannequinOf, createMannequinCrowd, extendPose, fitSkinWeights, packBones, skinVertex, transformByBone } from '../src/mannequin-gpu'
import { SKIN_BASE, SKIN_NORMAL, SKIN_POSITION, createSkinnedBatch } from '../src/mannequin-gpu/batch'
import { mannequinMeasuresOf } from '../src/testing'
import { GRID_ROW } from './helpers/mannequin-row'

/**
 * The mannequins drawn on the GPU (spec of the hordes, 2026-12-20): the bones packed for the shader, the weights fitted off the rich mannequin, the bake against the rich mannequin
 * vertex by vertex, and the draw calls of a crowd. The drawing itself (the shader in a browser) is measured by `examples/characters-test-area/hordas-gpu.mjs`, outside the CI (§9).
 */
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
    const bodies = Array.from({ length: 60 }, (_, n) => ({ kind: n % 3, body: crowd.add(kinds[n % 3]!, {}, 20) }))
    for (const [n, { kind, body }] of bodies.entries()) crowd.set(body, posed[kind]!, { x: n, z: 0, yaw: 0 })
    expect(crowd.drawCalls).toBe(0)
    crowd.commit()
    expect(crowd.drawCalls).toBe(6)
    expect(scene.children.filter((child) => child.name === 'mannequin-gpu-batch')).toHaveLength(3)
    expect(() => crowd.add(kinds[0]!, {}, 20)).toThrow(/capacity/)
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
