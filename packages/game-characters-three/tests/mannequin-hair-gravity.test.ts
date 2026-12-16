import { skeleton as pure } from '@adatechnology/game-characters'
import { coincidentFacesOf, describeCoincidentFaces } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { HAIR_STYLES, createMannequin, hairCutOf } from '../src/mannequin'
import type { HairLockReport } from '../src/mannequin/hair'
import type { Ring } from '../src/mannequin/loft'
import { outsideHead } from './helpers/outside-head'

/**
 * Hair that hangs falls with gravity (spec 027): in the toe-touch, with the head down, a long cut and the tails hang towards the floor, not along the head's own axis, and none of it goes
 * through the skull. At rest nothing moves, and a pose draws no coincident faces.
 */
const { bodyMeasuresOf, buildSkeleton, createPosedSkeleton, createPose, poseSkeleton, DEMO_SEQUENCES, compileSequence, sampleSequence } = pure
const BODIES = [
  { name: 'average F', stature: 1.63, sex: 'female', age: 30, build: 1 },
  { name: 'child', stature: 1.15, sex: 'male', age: 6, build: 1 },
] as const
/** The seconds of the toe-touch's fold: the head is down. */
const FOLDED = 3
const HANGING = HAIR_STYLES.filter((style) => style !== 'none' && (hairCutOf(style).shape!.hang !== 0 || hairCutOf(style).shape!.gather?.kind === 'tail'))
const DOWN = new THREE.Vector3(0, -1, 0)

const poseOf = (skeleton: pure.Skeleton, sequence: string, seconds: number): pure.PosedSkeleton => {
  const posed = createPosedSkeleton(skeleton)
  const pose = createPose(skeleton)
  sampleSequence(compileSequence(skeleton, DEMO_SEQUENCES.find((s) => s.id === sequence)!), seconds, pose)
  poseSkeleton(skeleton, pose, posed)
  return posed
}

describe('hanging hair falls with gravity', () => {
  it('has hanging cuts to read', () => {
    expect(HANGING).toEqual(expect.arrayContaining(['long_loose', 'bob', 'ponytail', 'pigtails']))
  })

  it.each(BODIES.map((body) => [body.name, body] as const))('in the toe-touch the tails and the curtain hang down, out of the skull, on "%s"', (_name, body) => {
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build }))
    const m = skeleton.measures
    for (const style of HANGING) {
      const mannequin = createMannequin(skeleton, { THREE, hair: style })
      mannequin.apply(poseOf(skeleton, 'touch_toes', FOLDED))
      mannequin.root.updateMatrixWorld(true)
      const head = mannequin.nodes.get('head')!
      const mesh = head.getObjectByName('hair')!.children[0] as THREE.Mesh
      const position = mesh.geometry.getAttribute('position')
      // the head is down: the way hair would hang along the head's own axis (down in its frame) is not down in the world, so what hangs here is gravity's
      const headTurn = head.getWorldQuaternion(new THREE.Quaternion())
      expect(new THREE.Vector3(0, -1, 0).applyQuaternion(headTurn).dot(DOWN), 'the head is bowed').toBeLessThan(0.7)
      const world = (k: number): THREE.Vector3 => mesh.localToWorld(new THREE.Vector3().fromBufferAttribute(position, k))
      const locks = (mesh.geometry.userData.locks ?? []) as HairLockReport[]
      for (const lock of locks.filter((entry) => entry.kind === 'tail')) {
        const rings = lock.width.length
        const centroid = (ring: number): THREE.Vector3 => {
          const sum = new THREE.Vector3()
          for (let s = 0; s < lock.segments; s++) sum.add(world(lock.first + ring * lock.segments + s))
          return sum.divideScalar(lock.segments)
        }
        const along = centroid(rings - 1).sub(centroid(0)).normalize()
        expect(along.dot(DOWN), `${style}: the tail hangs down in the world`).toBeGreaterThan(0.85)
      }
      if (hairCutOf(style).shape!.hang !== 0) {
        let lowest = Infinity
        for (let k = 0; k < position.count; k++) lowest = Math.min(lowest, world(k).y)
        const joint = head.getWorldPosition(new THREE.Vector3()).y
        expect(joint - lowest, `${style}: the hair hangs below the head`).toBeGreaterThan(0.4 * m.headHeight)
      }
      // nothing goes through the skull: every vertex outside the head as drawn (its rings, the surface itself; the head's nominal ellipsoid is wider than the face between the glabella and the zygion)
      const rings = head.getObjectByName('cranium')!.userData.rings as Ring[]
      const local = new THREE.Vector3()
      for (let k = 0; k < position.count; k++) {
        local.fromBufferAttribute(position, k)
        expect(outsideHead(rings, local), `${style}: vertex ${k} inside the skull`).toBeGreaterThan(1)
      }
      mannequin.dispose()
    }
  })

  it('at rest nothing moves: the hair is as it was drawn', () => {
    const body = BODIES[0]
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build }))
    for (const style of HANGING) {
      const mannequin = createMannequin(skeleton, { THREE, hair: style })
      const mesh = mannequin.nodes.get('head')!.getObjectByName('hair')!.children[0] as THREE.Mesh
      const drawn = Float32Array.from(mesh.geometry.getAttribute('position').array)
      const posed = createPosedSkeleton(skeleton)
      poseSkeleton(skeleton, createPose(skeleton), posed)
      mannequin.apply(posed)
      const now = mesh.geometry.getAttribute('position').array
      let worst = 0
      for (let k = 0; k < drawn.length; k++) worst = Math.max(worst, Math.abs(now[k]! - drawn[k]!))
      expect(worst, `${style}: the largest move of a vertex at rest (m)`).toBeLessThan(1e-6)
      mannequin.dispose()
    }
  })

  it('the pose draws no coincident faces in the hair, and the normals follow', () => {
    const body = BODIES[0]
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build }))
    for (const style of HAIR_STYLES.filter((id) => id !== 'none')) {
      const mannequin = createMannequin(skeleton, { THREE, hair: style })
      for (const [sequence, seconds] of [['touch_toes', FOLDED], ['touch_toes', 2.5], ['walk', 0.4]] as const) {
        mannequin.apply(poseOf(skeleton, sequence, seconds))
        mannequin.root.updateMatrixWorld(true)
        const hair = mannequin.nodes.get('head')!.getObjectByName('hair')!
        const hits = coincidentFacesOf(hair, { maxHits: Number.POSITIVE_INFINITY })
        expect(hits.length, `${style} in ${sequence} at ${seconds}: ${describeCoincidentFaces(hits, 4)}`).toBe(0)
        const mesh = hair.children[0] as THREE.Mesh
        const normal = mesh.geometry.getAttribute('normal')
        for (let k = 0; k < normal.count; k++) expect(Math.abs(Math.hypot(normal.getX(k), normal.getY(k), normal.getZ(k)) - 1) < 1e-3 || Math.hypot(normal.getX(k), normal.getY(k), normal.getZ(k)) === 0, `${style}: normal ${k}`).toBe(true)
      }
      mannequin.dispose()
    }
  })
})
