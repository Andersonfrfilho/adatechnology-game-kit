import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import type { Mannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The jaw's opening in `blink_jaw` on every body of the row (owner: "a animação da boca está muito defeituosa"). The jaw was a rigid half of the head cut along a plane from
 * the hinge to the mouth: opening it split the cheeks open from the ear to the mouth. Here, in every frame of the opening: (1) the cheek stays one skin, every vertex of the
 * jaw's cut edge beside the corners of the mouth stays within a millimetre of its place on the skull; (2) the lips never cross, the lower lip below the upper one and moving
 * away from it and apart by at least 2 cm at the full opening. The chin at the full opening still reaches the neck's front by up to a centimetre (the skin under the chin does
 * not yet follow the jaw): open, in the PR.
 */
const { bodyMeasuresOf, buildSkeleton, createPosedSkeleton, poseSkeleton, DEMO_SEQUENCES, compileSequence, sampleSequence } = pure
const RATE = 24
const EDGE = 0.001
const blinkJaw = DEMO_SEQUENCES.find((sequence) => sequence.id === 'blink_jaw')!
const skeletonOf = (body: (typeof MANNEQUIN_ROW)[number]) => buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
const meshNamed = (mannequin: Mannequin, name: string): THREE.Mesh => {
  let found: THREE.Mesh | undefined
  mannequin.root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh && object.name === name) found = object as THREE.Mesh
  })
  return found!
}

describe('the jaw opens as a jaw', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('on "%s": the cheek stays whole and the lips never cross', (_id, body) => {
    const skeleton = skeletonOf(body)
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    const pose = pure.createPose(skeleton)
    const compiled = compileSequence(skeleton, blinkJaw)
    const head = mannequin.nodes.get('head')!
    const cranium = meshNamed(mannequin, 'cranium')
    const jaw = meshNamed(mannequin, 'jaw')
    const upper = meshNamed(mannequin, 'lip-upper')
    const lower = meshNamed(mannequin, 'lip-lower')
    // the jaw's cut edge: its vertices on the cranium's (both are cut from one surface), beside the corners of the mouth
    const key = (x: number, y: number, z: number): string => `${Math.round(x * 1e5)},${Math.round(y * 1e5)},${Math.round(z * 1e5)}`
    const craniumAt = new Set<string>()
    const cp = cranium.geometry.getAttribute('position')
    for (let v = 0; v < cp.count; v++) craniumAt.add(key(cp.getX(v), cp.getY(v), cp.getZ(v)))
    const jp = jaw.geometry.getAttribute('position')
    const mouthWidth = skeleton.measures.sections.head.face.mouthWidth
    const edge: number[] = []
    for (let v = 0; v < jp.count; v++) {
      const [x, y, z] = [jp.getX(v), jp.getY(v), jp.getZ(v)]
      if (Math.abs(x) >= mouthWidth && craniumAt.has(key(x, y, z))) edge.push(v)
    }
    expect(edge.length).toBeGreaterThan(4)
    const rest = edge.map((v) => new THREE.Vector3(jp.getX(v), jp.getY(v), jp.getZ(v)))
    const failures: string[] = []
    const toHead = new THREE.Matrix4()
    const point = new THREE.Vector3()
    let gap = 0
    for (let f = 0; f <= Math.ceil(blinkJaw.duration * RATE); f++) {
      sampleSequence(compiled, f / RATE, pose)
      poseSkeleton(skeleton, pose, posed)
      mannequin.apply(posed)
      mannequin.root.updateMatrixWorld(true)
      toHead.copy(head.matrixWorld).invert()
      const position = jaw.geometry.getAttribute('position')
      edge.forEach((v, n) => {
        point.fromBufferAttribute(position, v).applyMatrix4(jaw.matrixWorld).applyMatrix4(toHead)
        const away = point.distanceTo(rest[n]!)
        if (away > EDGE) failures.push(`t=${(f / RATE).toFixed(2)} cheek edge ${(away * 1000).toFixed(1)} mm off the skull at x ${(rest[n]!.x * 1000).toFixed(0)} mm`)
      })
      const up = upper.getWorldPosition(new THREE.Vector3()).applyMatrix4(toHead)
      const down = lower.getWorldPosition(new THREE.Vector3()).applyMatrix4(toHead)
      if (down.y >= up.y) failures.push(`t=${(f / RATE).toFixed(2)} lower lip at or above the upper`)
      gap = Math.max(gap, up.y - down.y)
    }
    expect(failures.slice(0, 5)).toEqual([])
    // the lips part at the opening
    expect(gap).toBeGreaterThan(0.02)
    mannequin.dispose()
  })
})
