import { skeleton as pure, skinning } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { MANNEQUIN_COLORS } from '../src/mannequin/kit'
import { bakedMannequinOf } from '../src/mannequin-gpu'
import { mannequinMeasuresOf } from '../src/testing'
import { GRID_ROW } from './helpers/mannequin-row'

/**
 * The horde's mouth opens (2026-12-26: in the undead bite the lips' two edges, at one place with the mouth shut, were welded as a seam and the skin stretched over the open mouth).
 * At the bite's widest, a look in between the lips meets the dark cavity, the teeth or the tongue, never skin.
 */
describe('the mouth of a body of the horde', () => {
  it('is open and dark in the undead bite', () => {
    const skeleton = pure.buildSkeleton(mannequinMeasuresOf(GRID_ROW.find((body) => body.id === 'average_m')!))
    const { baked } = bakedMannequinOf(THREE, skeleton, {})
    const bite = pure.compileSequence(skeleton, pure.DEMO_SEQUENCES.find((sequence) => sequence.id === 'undead_bite')!)
    const pose = pure.createPose(skeleton), posed = pure.createPosedSkeleton(skeleton), jaw = skeleton.slot[skeleton.index.get('jaw')!]!
    let widest = 0, at = 0
    for (let t = 0; t < bite.sequence.duration; t += 0.05) {
      pure.samplePose(bite, t, pose)
      if (Math.abs(pose[jaw]!) > widest) [widest, at] = [Math.abs(pose[jaw]!), t]
    }
    expect(widest).toBeGreaterThan(15)
    pure.samplePose(bite, at, pose)
    pure.poseSkeleton(skeleton, pose, posed)
    const extended = { position: new Float64Array(baked.bones * 3), orientation: new Float64Array(baked.bones * 4) }
    skinning.extendPose(posed, skeleton.count, baked.helpers, extended)
    const bones = new Float32Array(baked.bones * skinning.BONE_FLOATS)
    skinning.packBones(baked.bind, extended, skinning.ORIGIN, bones)
    const { position, color, gSkinIndex, gSkinWeight } = baked.geometry.attributes as Record<string, THREE.BufferAttribute>
    const placed = new Float32Array(position!.count * 3), out = new Float64Array(3)
    for (let v = 0; v < position!.count; v++) {
      skinning.skinVertex(bones, gSkinIndex!.array, gSkinWeight!.array, v, position!.getX(v), position!.getY(v), position!.getZ(v), out)
      placed.set(out, v * 3)
    }
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(placed, 3)).setIndex(baked.geometry.getIndex())
    const body = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    // the teeth at rest say where the lips meet: the head's frame carries the look
    const isOf = (v: number, hex: number): boolean => new THREE.Color(color!.getX(v), color!.getY(v), color!.getZ(v)).getHex() === hex
    const teeth = new THREE.Box3(), vertex = new THREE.Vector3()
    for (let v = 0; v < position!.count; v++) if (isOf(v, MANNEQUIN_COLORS.tooth)) teeth.expandByPoint(vertex.fromBufferAttribute(position!, v))
    expect(teeth.isEmpty()).toBe(false)
    const head = skeleton.index.get('head')!, line = (teeth.min.y + teeth.max.y) / 2
    const looked = [-0.01, -0.015, -0.02].map((down) => {
      const from = new THREE.Vector3(), to = new THREE.Vector3()
      skinning.transformByBone(bones, head, 0, line + down, teeth.max.z + 0.2, out)
      from.set(out[0]!, out[1]!, out[2]!)
      skinning.transformByBone(bones, head, 0, line + down, teeth.max.z, out)
      const hit = new THREE.Raycaster(from, to.set(out[0]!, out[1]!, out[2]!).sub(from).normalize()).intersectObject(body)[0]!
      return [MANNEQUIN_COLORS.dark, MANNEQUIN_COLORS.tooth, MANNEQUIN_COLORS.gum].some((hex) => isOf(hit.face!.a, hex)) ? 'inside' : 'skin'
    })
    expect(looked).toEqual(['inside', 'inside', 'inside'])
  }, 60000)
})
