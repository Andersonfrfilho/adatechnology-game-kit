import { HEIGHT_RANGE_METRES, skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * No joint ever goes round or beyond its range (spec 027, owner point: "the head must never turn 360 degrees"): in every frame of every demo sequence, on four bodies, the
 * posed angles are inside `joints.json`, the nodes' own rotations relative to their parents stay inside what their ranges allow (a skin-side flip is caught), the head's turn
 * against the thorax and the trunk's twist stay inside the sum of the joints that make them. `mannequin.apply` only ever receives the output of `poseSkeleton`.
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, DEMO_SEQUENCES, compileSequence, sampleSequence, jointSweeps } = pure
const FOUR = ['average_m', 'average_f', 'full_m', 'child'] as const
const bodyOf = (id: string) => MANNEQUIN_ROW.find((body) => body.id === id)!
const skeletonOf = (id: string) => {
  const body = bodyOf(id)
  return buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
}
const RATE = 20

describe('joint ranges in every frame', () => {
  it.each(FOUR.map((id) => [id] as const))('keeps "%s" inside its ranges in every frame of every demo sequence', (id) => {
    const skeleton = skeletonOf(id)
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    const pose = createPose(skeleton)
    const q = new THREE.Quaternion()
    const p = new THREE.Quaternion()
    const forward = new THREE.Vector3()
    const axisMax = (joint: string, axis: string): number => {
      const i = skeleton.index.get(joint)!
      const k = skeleton.defs[i]!.axes.findIndex((a) => a.name === axis)
      return Math.max(Math.abs(skeleton.min[i * 3 + k]!), Math.abs(skeleton.max[i * 3 + k]!))
    }
    const yawOf = (from: string, to: string): number => {
      mannequin.nodes.get(from)!.getWorldQuaternion(p)
      mannequin.nodes.get(to)!.getWorldQuaternion(q)
      forward.set(0, 0, 1).applyQuaternion(p.invert().multiply(q))
      return Math.abs((Math.atan2(forward.x, forward.z) * 180) / Math.PI)
    }
    const headLimit = axisMax('neck', 'twist') + axisMax('head', 'twist') + 3
    const trunkLimit = axisMax('lumbar', 'twist') + axisMax('thoracic', 'twist') + 3
    const allowed = new Map<string, number>(skeleton.defs.map((def, i) => [def.id, def.axes.reduce((sum, a, k) => sum + Math.max(Math.abs(skeleton.min[i * 3 + k]!), Math.abs(skeleton.max[i * 3 + k]!)), 0)]))
    for (const source of [...DEMO_SEQUENCES, jointSweeps(skeleton)]) {
      const compiled = compileSequence(skeleton, source)
      const frames = Math.ceil(source.duration * RATE)
      for (let f = 0; f <= frames; f++) {
        sampleSequence(compiled, f / RATE, pose)
        const clamped = poseSkeleton(skeleton, pose, posed)
        expect(clamped, `${source.id} frame ${f}: angles outside the ranges`).toBe(0)
        mannequin.apply(posed)
        mannequin.root.updateMatrixWorld(true)
        for (const [i, def] of skeleton.defs.entries()) {
          const parent = skeleton.parent[i]!
          if (parent < 0) continue
          mannequin.nodes.get(skeleton.defs[parent]!.id)!.getWorldQuaternion(p)
          mannequin.nodes.get(def.id)!.getWorldQuaternion(q)
          const turned = (2 * Math.acos(Math.min(1, Math.abs(p.invert().multiply(q).w))) * 180) / Math.PI
          expect(turned, `${source.id} frame ${f}: ${def.id} turned ${turned.toFixed(1)} degrees from its parent`).toBeLessThanOrEqual(allowed.get(def.id)! + 1)
        }
        expect(yawOf('thoracic', 'head'), `${source.id} frame ${f}: head turned against the thorax`).toBeLessThanOrEqual(headLimit)
        expect(yawOf('pelvis', 'thoracic'), `${source.id} frame ${f}: trunk twist`).toBeLessThanOrEqual(trunkLimit)
      }
    }
    mannequin.dispose()
  })

  it('reports the real head turn the skeleton allows, on each axis and side', () => {
    const skeleton = skeletonOf('average_m')
    const range = (joint: string, axis: string): [number, number] => {
      const i = skeleton.index.get(joint)!
      const k = skeleton.defs[i]!.axes.findIndex((a) => a.name === axis)
      return [skeleton.min[i * 3 + k]!, skeleton.max[i * 3 + k]!]
    }
    const sum = (axis: string): [number, number] => [range('neck', axis)[0] + range('head', axis)[0], range('neck', axis)[1] + range('head', axis)[1]]
    // neck + head, each side: twist +-60, flexion +-45, lateral flexion +-45 (the declared estimates of joints.json)
    expect(sum('twist')).toEqual([-60, 60])
    expect(sum('flexion')).toEqual([-45, 45])
    expect(sum('lateralFlexion')).toEqual([-45, 45])
    void HEIGHT_RANGE_METRES
  })

  it('draws the face pieces on the face side at the head limits (turned, up, down, tilted)', () => {
    const skeleton = skeletonOf('average_m')
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    const set = (pose: Float64Array, joint: string, axis: string, value: number): void => {
      const i = skeleton.index.get(joint)!
      pose[skeleton.slot[i]! + skeleton.defs[i]!.axes.findIndex((a) => a.name === axis)] = value
    }
    const head = mannequin.nodes.get('head')!
    const centre = new THREE.Vector3()
    const forward = new THREE.Vector3()
    const piece = new THREE.Vector3()
    for (const [axis, value] of [['twist', 60], ['twist', -60], ['flexion', 45], ['flexion', -45], ['lateralFlexion', 45], ['lateralFlexion', -45]] as const) {
      const pose = createPose(skeleton)
      set(pose, 'neck', axis, Math.sign(value) * (axis === 'twist' ? 40 : 30))
      set(pose, 'head', axis, Math.sign(value) * (axis === 'twist' ? 20 : 15))
      expect(poseSkeleton(skeleton, pose, posed)).toBe(0)
      mannequin.apply(posed)
      mannequin.root.updateMatrixWorld(true)
      head.getWorldPosition(centre)
      forward.set(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()))
      const seen: string[] = []
      mannequin.root.traverse((object) => {
        if (!/^(lip-.*|mouth|brow)$/.test(object.name)) return
        object.getWorldPosition(piece)
        expect(piece.sub(centre).dot(forward), `${axis} ${value}: ${object.name} on the face side`).toBeGreaterThan(-0.02)
        seen.push(object.name)
      })
      // the nose is part of the skin since the anatomy bench port (c1109223c): the pieces are the two brows, the two lips and the mouth
      expect(seen.sort()).toEqual(['brow', 'brow', 'lip-lower', 'lip-upper', 'mouth'])
    }
    // and in the head's own frame the face pieces sit in front, whatever the pose
    mannequin.root.traverse((object) => {
      if (/^(lip-.*|brow)$/.test(object.name)) expect(object.position.z, object.name).toBeGreaterThan(0)
    })
    mannequin.dispose()
  })
})
