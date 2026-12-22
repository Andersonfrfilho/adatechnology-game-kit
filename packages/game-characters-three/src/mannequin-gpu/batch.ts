import { skinning } from '@adatechnology/game-characters'
import { discardObject3D, markShared } from '@adatechnology/game-shapes-three'

import type { SoftTissueMotion } from '../mannequin/soft-tissue'
import type { THREE_NS, Three } from '../three'
import type { BakedMannequin } from './bake'

const { BONE_FLOATS, BONE_TEXELS } = skinning

/**
 * Every body of one kind drawn on the GPU in one call per surface (spec of the hordes, 2026-12-20): the baked mannequin (`bake.ts`) as an instanced geometry, and a float texture with a row
 * per body and three texels per bone (the bones `packBones` writes). The vertex shader reads its body's row (`gl_InstanceID`), sums its four bones by weight and moves the vertex and its
 * normal; a per-instance attribute drives secondary deformation before skinning. The rest is three's own lit material (the same `MeshStandardMaterial` the rich mannequin draws with, its colour per vertex). The CPU writes the bones and motion coefficients: no skinning, no
 * matrices of 113 pieces.
 *
 * The whole texture goes up on each commit with bodies: three r160 has no partial texture upload (`addUpdateRange` is for buffer attributes only), so a batch is made for about the bodies of
 * its kind (the crowd sizes it) and never for many more. The batch is invisible to rays (`raycast` does nothing: its geometry sits at the body's rest at the origin) and is culled by a
 * sphere around the bodies' places, made again on each commit.
 */

/** The radius around a body's place that holds its mesh in any pose (arms up, a fall, a lunge), in metres. */
const BODY_REACH = 1.6

export type SkinnedBatch = {
  readonly mesh: THREE_NS.Mesh
  readonly max: number
  /** Bodies drawn (the first `count` rows). */
  readonly count: number
  /** Draw calls the batch makes when it draws (one per surface; none when empty or hidden). */
  readonly drawCalls: number
  /** Writes body `slot`'s bones: its skeleton posed and its place. */
  set(slot: number, posed: skinning.BonePose, place: skinning.BodyPlace, motion?: SoftTissueMotion): void
  /** Copies body `from`'s bones into `to` (a body removed: the last one takes its row). */
  copy(from: number, to: number): void
  /** Draws the first `count` bodies with the bones written since the last commit. */
  commit(count: number): void
  /** False once a frame drew it on a renderer without WebGL2 (no float texture read by `texelFetch`): the bodies must be drawn some other way. */
  readonly supported: boolean
  /** Frees the bone texture and the materials; the geometry (its attributes shared with every batch of the kind) goes to `releaseGeometry` (default: disposed). */
  dispose(): void
}

export type SkinnedBatchOptions = {
  /** Who frees the batch's geometry: the crowd counts the batches of a kind and frees them when the last one leaves (`crowd.ts`). */
  readonly releaseGeometry?: (geometry: THREE_NS.BufferGeometry) => void
}

/** The shader text: the bone rows of the body read by instance, the blend of four, applied to the vertex and its normal (three's `skinbase`, `skinnormal` and `skinning` steps). */
export const SKIN_DECLARATIONS = `
attribute vec4 gSkinIndex;
attribute vec4 gSkinWeight;
attribute vec3 gBounceDelta;
attribute vec3 gSwayDelta;
attribute vec2 gTissueMotion;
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
export const SKIN_POSITION = `
transformed += gBounceDelta * gTissueMotion.x + gSwayDelta * gTissueMotion.y;
transformed = (vec4(transformed, 1.0) * gSkin).xyz;
`

/** Puts the skinning into one of three's materials (its vertex shader's skinning steps replaced: the material itself has no `skinning`). */
export const skinMaterial = <M extends THREE_NS.Material>(material: M, bones: { value: THREE_NS.Texture }): M => {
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
export const createSkinnedBatch = (THREE: Three, baked: BakedMannequin, max: number, options: SkinnedBatchOptions = {}): SkinnedBatch => {
  const width = baked.bones * BONE_TEXELS
  const rows = Math.max(1, max)
  const data = new Float32Array(width * rows * 4)
  const texture = new THREE.DataTexture(data, width, rows, THREE.RGBAFormat, THREE.FloatType)
  texture.minFilter = THREE.NearestFilter
  texture.magFilter = THREE.NearestFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  const bones: { value: THREE_NS.Texture } = { value: texture }
  const geometry = new THREE.InstancedBufferGeometry()
  for (const [name, attribute] of Object.entries(baked.geometry.attributes)) geometry.setAttribute(name, attribute)
  const tissue = new THREE.InstancedBufferAttribute(new Float32Array(rows * 2), 2)
  tissue.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('gTissueMotion', tissue)
  geometry.setIndex(baked.geometry.index)
  for (const group of baked.geometry.groups) geometry.addGroup(group.start, group.count, group.materialIndex)
  geometry.instanceCount = 0
  geometry.boundingSphere = new THREE.Sphere()
  // the attributes are the kind's, shared with its other batches: the discard of the mesh leaves the geometry to `releaseGeometry`
  markShared(geometry)
  const materials = baked.signatures.map((signature) => skinMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: signature.roughness, metalness: signature.metalness, side: signature.side }), bones))
  const mesh = new THREE.Mesh(geometry, materials)
  mesh.frustumCulled = true
  mesh.name = 'mannequin-gpu-batch'
  mesh.raycast = () => undefined
  let supported = true
  mesh.onBeforeRender = (renderer) => {
    if (!renderer.capabilities.isWebGL2) supported = false
  }
  const extended = { position: new Float64Array(baked.bones * 3), orientation: new Float64Array(baked.bones * 4) }
  const joints = baked.bones - baked.helpers.length
  const rowFloats = baked.bones * BONE_FLOATS
  const places = new Float64Array(rows * 3)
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
    get supported() {
      return supported
    },
    set(slot, posed, place, motion) {
      if (slot < 0 || slot >= rows) return
      skinning.extendPose(posed, joints, baked.helpers, extended)
      // a row is `width` texels of 4 numbers: exactly the 12 numbers of each bone in order
      skinning.packBones(baked.bind, extended, place, data, slot * rowFloats)
      tissue.setXY(slot, motion?.bounce ?? 0, motion?.sway ?? 0)
      places[slot * 3] = place.x
      places[slot * 3 + 1] = place.y ?? 0
      places[slot * 3 + 2] = place.z
    },
    copy(from, to) {
      if (from < 0 || from >= rows || to < 0 || to >= rows || from === to) return
      data.copyWithin(to * rowFloats, from * rowFloats, (from + 1) * rowFloats)
      tissue.setXY(to, tissue.getX(from), tissue.getY(from))
      places.copyWithin(to * 3, from * 3, from * 3 + 3)
    },
    commit(next) {
      count = Math.max(0, Math.min(rows, next))
      geometry.instanceCount = count
      if (count === 0) return
      texture.needsUpdate = true
      tissue.needsUpdate = true
      // the sphere around the places, with a body's reach
      let minX = Infinity
      let minY = Infinity
      let minZ = Infinity
      let maxX = -Infinity
      let maxY = -Infinity
      let maxZ = -Infinity
      for (let i = 0; i < count; i++) {
        const x = places[i * 3]!
        const y = places[i * 3 + 1]!
        const z = places[i * 3 + 2]!
        minX = Math.min(minX, x)
        minY = Math.min(minY, y)
        minZ = Math.min(minZ, z)
        maxX = Math.max(maxX, x)
        maxY = Math.max(maxY, y)
        maxZ = Math.max(maxZ, z)
      }
      const sphere = geometry.boundingSphere
      if (!sphere) return
      sphere.center.set((minX + maxX) / 2, (minY + maxY) / 2 + 0.9, (minZ + maxZ) / 2)
      sphere.radius = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) / 2 + BODY_REACH
    },
    dispose() {
      // the materials go with the mesh (CLAUDE.md §8); the bone texture is a uniform, not a map the walk finds; the geometry is the kind's (see `releaseGeometry`)
      discardObject3D(mesh)
      texture.dispose()
      if (options.releaseGeometry) options.releaseGeometry(geometry)
      else geometry.dispose()
    },
  }
}
