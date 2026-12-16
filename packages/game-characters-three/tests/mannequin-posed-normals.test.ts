import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The posed lower trunk recomputes only what the pose changes (mannequin.ts, `posedNormals` and `posedBounds`). Its normals must be the ones a whole recompute gives, bit for bit,
 * in every frame of every demo sequence (the seam's ring is left out: it takes the joined surface's normal, tests/mannequin-seam.test.ts); and its bounds, read off the skeleton,
 * must hold every vertex (a vertex outside them is culled with the piece, or missed by a ray).
 */
const { bodyMeasuresOf, buildSkeleton, createPosedSkeleton, createPose, poseSkeleton, DEMO_SEQUENCES, compileSequence, sampleSequence } = pure
const FRAMES = 8

describe('the posed lower trunk: normals and bounds', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('"%s": normals as a whole recompute, bounds that hold every vertex', (_id, body) => {
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    let lower: THREE.Mesh | undefined
    mannequin.root.traverse((object) => {
      if (object.name === 'skin:pelvis') lower = object as THREE.Mesh
    })
    const seam = (lower!.userData.rings as { outline: unknown[] }[])[0]!.outline.length
    const check = (label: string): void => {
      const geometry = lower!.geometry
      const whole = new THREE.BufferGeometry()
      whole.setAttribute('position', geometry.getAttribute('position').clone())
      whole.setIndex(geometry.getIndex()!.clone())
      whole.computeVertexNormals()
      const ours = geometry.getAttribute('normal').array as Float32Array
      const theirs = whole.getAttribute('normal').array as Float32Array
      let differ = 0
      for (let i = seam * 3; i < ours.length; i++) if (ours[i] !== theirs[i]) differ++
      expect(differ, `${label}: normal components that differ from a whole recompute`).toBe(0)
      const box = geometry.boundingBox!
      const sphere = geometry.boundingSphere!
      const position = geometry.getAttribute('position')
      const p = new THREE.Vector3()
      let outside = 0
      for (let v = 0; v < position.count; v++) {
        p.fromBufferAttribute(position, v)
        if (!box.containsPoint(p) || p.distanceTo(sphere.center) > sphere.radius) outside++
      }
      expect(outside, `${label}: vertices outside the bounds`).toBe(0)
      whole.dispose()
    }
    poseSkeleton(skeleton, createPose(skeleton), posed)
    mannequin.apply(posed)
    check('rest')
    for (const sequence of DEMO_SEQUENCES) {
      const compiled = compileSequence(skeleton, sequence)
      for (let f = 0; f <= FRAMES; f++) {
        const pose = createPose(skeleton)
        sampleSequence(compiled, (f / FRAMES) * compiled.sequence.duration, pose)
        poseSkeleton(skeleton, pose, posed)
        mannequin.apply(posed)
        check(`${sequence.id} frame ${f}`)
      }
    }
    mannequin.dispose()
  })
})
