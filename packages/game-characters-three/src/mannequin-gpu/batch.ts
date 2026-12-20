import { discardObject3D } from '@adatechnology/game-shapes-three'

import type { THREE_NS, Three } from '../three'
import type { BakedMannequin } from './bake'
import { BONE_FLOATS, BONE_TEXELS, extendPose, packBones } from './bone-pack'
import type { BodyPlace, BonePose } from './bone-pack'

/**
 * Every body of one kind drawn on the GPU in one call per surface (spec of the hordes, 2026-12-20): the baked mannequin (`bake.ts`) as an instanced geometry, and a float texture with a row
 * per body and three texels per bone (the bones `packBones` writes). The vertex shader reads its body's row (`gl_InstanceID`), sums its four bones by weight and moves the vertex and its
 * normal; the rest is three's own lit material (the same `MeshStandardMaterial` the rich mannequin draws with, its colour per vertex). The CPU only writes the bones: no skinning, no
 * matrices of 113 pieces.
 */

export type SkinnedBatch = {
  readonly mesh: THREE_NS.Mesh
  readonly max: number
  /** Bodies drawn (the first `count` rows). */
  readonly count: number
  /** Draw calls the batch makes when it draws (one per surface; none when empty or hidden). */
  readonly drawCalls: number
  /** Writes body `slot`'s bones: its skeleton posed and its place. */
  set(slot: number, posed: BonePose, place: BodyPlace): void
  /** Draws the first `count` bodies with the bones written since the last commit. */
  commit(count: number): void
  dispose(): void
}

/** The shader text: the bone rows of the body read by instance, the blend of four, applied to the vertex and its normal (three's `skinbase`, `skinnormal` and `skinning` steps). */
export const SKIN_DECLARATIONS = `
attribute vec4 gSkinIndex;
attribute vec4 gSkinWeight;
uniform highp sampler2D gBones;
mat4 gBone(float bone) {
  int x = int(bone) * ${BONE_TEXELS};
  int y = gl_InstanceID;
  return mat4(texelFetch(gBones, ivec2(x, y), 0), texelFetch(gBones, ivec2(x + 1, y), 0), texelFetch(gBones, ivec2(x + 2, y), 0), vec4(0.0, 0.0, 0.0, 1.0));
}
`
export const SKIN_BASE = 'mat4 gSkin = gSkinWeight.x * gBone(gSkinIndex.x) + gSkinWeight.y * gBone(gSkinIndex.y) + gSkinWeight.z * gBone(gSkinIndex.z) + gSkinWeight.w * gBone(gSkinIndex.w);'
// the rows are the matrix's columns here: v * M is (dot(v, row 0), dot(v, row 1), dot(v, row 2), 1)
export const SKIN_NORMAL = 'objectNormal = (vec4(objectNormal, 0.0) * gSkin).xyz;'
export const SKIN_POSITION = 'transformed = (vec4(transformed, 1.0) * gSkin).xyz;'

/** Puts the skinning into one of three's materials (its vertex shader's skinning steps replaced: the material itself has no `skinning`). */
export const skinMaterial = (material: THREE_NS.Material, bones: { value: THREE_NS.Texture }): THREE_NS.Material => {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.gBones = bones
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SKIN_DECLARATIONS}`)
      .replace('#include <skinbase_vertex>', SKIN_BASE)
      .replace('#include <skinnormal_vertex>', SKIN_NORMAL)
      .replace('#include <skinning_vertex>', SKIN_POSITION)
  }
  material.customProgramCacheKey = () => 'mannequin-gpu-skin'
  return material
}

/** A batch of `max` bodies of the baked kind. */
export const createSkinnedBatch = (THREE: Three, baked: BakedMannequin, max: number): SkinnedBatch => {
  const width = baked.bones * BONE_TEXELS
  const rows = Math.max(1, max)
  const data = new Float32Array(width * rows * 4)
  const texture = new THREE.DataTexture(data, width, rows, THREE.RGBAFormat, THREE.FloatType)
  texture.minFilter = THREE.NearestFilter
  texture.magFilter = THREE.NearestFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  const bones = { value: texture as THREE_NS.Texture }
  const geometry = new THREE.InstancedBufferGeometry()
  for (const [name, attribute] of Object.entries(baked.geometry.attributes)) geometry.setAttribute(name, attribute)
  geometry.setIndex(baked.geometry.index)
  for (const group of baked.geometry.groups) geometry.addGroup(group.start, group.count, group.materialIndex)
  geometry.instanceCount = 0
  const materials = baked.signatures.map((signature) => skinMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: signature.roughness, metalness: signature.metalness, side: signature.side as THREE_NS.Side }), bones))
  const mesh = new THREE.Mesh(geometry, materials)
  mesh.frustumCulled = false
  mesh.name = 'mannequin-gpu-batch'
  const extended = { position: new Float64Array(baked.bones * 3), orientation: new Float64Array(baked.bones * 4) }
  const joints = baked.bones - baked.helpers.length
  const rowFloats = baked.bones * BONE_FLOATS
  let count = 0
  return {
    mesh,
    max: rows,
    get count() {
      return count
    },
    get drawCalls() {
      return count > 0 && mesh.visible ? baked.signatures.length : 0
    },
    set(slot, posed, place) {
      if (slot < 0 || slot >= rows) return
      extendPose(posed, joints, baked.helpers, extended)
      // a row is `width` texels of 4 numbers: exactly the 12 numbers of each bone in order
      packBones(baked.bind, extended, place, data, slot * rowFloats)
    },
    commit(next) {
      count = Math.max(0, Math.min(rows, next))
      geometry.instanceCount = count
      if (count > 0) texture.needsUpdate = true
    },
    dispose() {
      // the geometry and the materials go with the mesh (CLAUDE.md §8); the bone texture is a uniform, not a map the walk finds
      discardObject3D(mesh)
      texture.dispose()
    },
  }
}
