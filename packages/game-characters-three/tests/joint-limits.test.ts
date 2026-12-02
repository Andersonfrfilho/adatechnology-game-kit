import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { ARM_JOINT_LIMITS, elbowFlexionOf, limitHandToForearm, wristAllowedForearm, wristAnglesOf, wristReachOf } from '../src'
import { createHandMesh, HAND_WRIST } from '../src/first-person/hand'

// A hand palm down with the fingers ahead (-z) in the HandPose frame (x the fingers, y the back, z the little-finger side of a right hand, the thumb's side of a left one): z is +x
// for both, the right hand's little finger and the left hand's thumb being on the right.
const handAhead = (): THREE.Quaternion => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)))
const DEGREE = Math.PI / 180

describe('the wrist: angles, range and the nearest allowed forearm', () => {
  it('reads a straight wrist as zero and each bend with its sign, for both hands', () => {
    for (const side of ['R', 'L'] as const) {
      const hand = handAhead()
      const straight = wristAnglesOf(THREE, { forearm: new THREE.Vector3(0, 0, -1), hand, side })
      expect(straight.flexion).toBeCloseTo(0, 6)
      expect(straight.deviation).toBeCloseTo(0, 6)
      // the hand bent toward the palm (down): seen from the hand, the forearm comes from above its line
      expect(wristAnglesOf(THREE, { forearm: new THREE.Vector3(0, Math.sin(0.5), -Math.cos(0.5)), hand, side }).flexion).toBeCloseTo(0.5, 6)
      // the hand bent toward the little finger: the forearm comes from the thumb's side of its line (the left of a right hand, the right of a left one)
      const thumbSide = side === 'R' ? -1 : 1
      expect(wristAnglesOf(THREE, { forearm: new THREE.Vector3(thumbSide * Math.sin(0.3), 0, -Math.cos(0.3)), hand, side }).deviation).toBeCloseTo(0.3, 6)
    }
  })

  it('is inside its range up to each of the four limits and outside past them', () => {
    const { wristFlexion, wristExtension, wristRadial, wristUlnar } = ARM_JOINT_LIMITS
    expect(wristReachOf({ flexion: wristFlexion, deviation: 0 })).toBeCloseTo(1, 9)
    expect(wristReachOf({ flexion: -wristExtension, deviation: 0 })).toBeCloseTo(1, 9)
    expect(wristReachOf({ flexion: 0, deviation: wristUlnar })).toBeCloseTo(1, 9)
    expect(wristReachOf({ flexion: 0, deviation: -wristRadial })).toBeCloseTo(1, 9)
    expect(wristReachOf({ flexion: 0, deviation: -25 * DEGREE })).toBeGreaterThan(1)
    expect(wristReachOf({ flexion: 0.6 * wristFlexion, deviation: 0.9 * wristUlnar })).toBeGreaterThan(1)
  })

  it('brings a forearm at a right angle to the hand to the edge of the range, the nearest way, and leaves one inside alone', () => {
    const hand = handAhead()
    const inside = new THREE.Vector3(0, Math.sin(0.2), -Math.cos(0.2))
    expect(wristAllowedForearm(THREE, { forearm: inside, hand, side: 'R' }, new THREE.Vector3()).distanceTo(inside)).toBeLessThan(1e-9)
    // the elbow square on the little finger's side of a right hand (the forearm runs toward the thumb's side): the hand bends toward the little finger, as far as a wrist goes
    const allowed = wristAllowedForearm(THREE, { forearm: new THREE.Vector3(-1, 0, 0), hand, side: 'R' }, new THREE.Vector3())
    const angles = wristAnglesOf(THREE, { forearm: allowed, hand, side: 'R' })
    expect(wristReachOf(angles)).toBeCloseTo(1, 2)
    expect(angles.deviation).toBeCloseTo(ARM_JOINT_LIMITS.wristUlnar, 2)
  })

  it('turns a hand the forearm cannot follow back into the range, and leaves one in range alone', () => {
    const hand = handAhead()
    const forearm = new THREE.Vector3(1, 0, -0.2)
    const limited = limitHandToForearm(THREE, { forearm, hand, side: 'R' }, new THREE.Quaternion())
    expect(wristReachOf(wristAnglesOf(THREE, { forearm, hand: limited, side: 'R' }))).toBeLessThanOrEqual(1 + 1e-6)
    expect(limitHandToForearm(THREE, { forearm: new THREE.Vector3(0, 0, -1), hand, side: 'R' }, new THREE.Quaternion()).angleTo(hand)).toBeLessThan(1e-6)
  })

  it('measures an elbow straight as 0 and folded as its angle', () => {
    expect(elbowFlexionOf(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(0, -0.6, 0))).toBeCloseTo(0, 6)
    expect(elbowFlexionOf(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(0, -0.3, -0.3))).toBeCloseTo(Math.PI / 2, 6)
  })
})

describe('the first-person hand turns about its wrist joint', () => {
  it('nothing of the hand reaches past the joint into the sleeve, and a ball sits on the joint', () => {
    const hand = createHandMesh(THREE, new THREE.MeshBasicMaterial(), { wrist: HAND_WRIST })
    hand.root.updateMatrixWorld(true)
    const ball = hand.root.getObjectByName('first-person-wrist-joint')
    expect(ball).toBeDefined()
    expect(ball!.position.x).toBeCloseTo(-HAND_WRIST, 9)
    // every other piece (palm, fingers, the wrist's stub) stops at the joint: a stub through it pokes out of the sleeve as soon as the wrist bends
    const box = new THREE.Box3()
    hand.root.traverse((node) => {
      if (node !== ball && (node as THREE.Mesh).isMesh) box.union(new THREE.Box3().setFromObject(node))
    })
    expect(box.min.x).toBeGreaterThanOrEqual(-HAND_WRIST - 1e-4)
    hand.dispose()
  })
})

describe('the wrist limit is continuous and allocation free', () => {
  it('a small turn of the wanted forearm moves the allowed one a small turn, with no jump, all around the edge of the range', () => {
    const hand = new THREE.Quaternion()
    const step = 0.2 * DEGREE
    for (const side of ['R', 'L'] as const) {
      // sweeps the wanted forearm around the hand's axis at 120° from it, far outside the range, and at 85°, just past the flexion edge
      for (const cone of [120 * DEGREE, 85 * DEGREE]) {
        let previous: THREE.Vector3 | null = null
        let worst = 0
        for (let turn = 0; turn <= 2 * Math.PI; turn += step) {
          const forearm = new THREE.Vector3(Math.cos(cone), Math.sin(cone) * Math.cos(turn), Math.sin(cone) * Math.sin(turn))
          const allowed = wristAllowedForearm(THREE, { forearm, hand, side }, new THREE.Vector3())
          if (previous) worst = Math.max(worst, allowed.angleTo(previous))
          previous = allowed
        }
        // the edge has a perimeter under 2π of turn: a step of the wanted direction moves the allowed one about as much, never a jump of several steps
        expect(worst, `${side} ${cone}`).toBeLessThan(4 * step)
      }
    }
  })

  it('makes no new vectors or quaternions per call', () => {
    const made = { vector: 0, quaternion: 0 }
    const CountingVector = class extends THREE.Vector3 { constructor(...args: ConstructorParameters<typeof THREE.Vector3>) { super(...args); made.vector++ } }
    const CountingQuaternion = class extends THREE.Quaternion { constructor(...args: ConstructorParameters<typeof THREE.Quaternion>) { super(...args); made.quaternion++ } }
    const counting = { ...THREE, Vector3: CountingVector, Quaternion: CountingQuaternion } as unknown as typeof THREE
    const params = { forearm: new THREE.Vector3(1, 0.4, -0.3), hand: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 2), side: 'R' as const }
    const outVector = new THREE.Vector3()
    const outQuaternion = new THREE.Quaternion()
    // the first call may make the module's scratch
    wristAnglesOf(counting, params)
    wristAllowedForearm(counting, params, outVector)
    limitHandToForearm(counting, params, outQuaternion)
    made.vector = 0
    made.quaternion = 0
    for (let i = 0; i < 10; i++) {
      wristAnglesOf(counting, params)
      wristAllowedForearm(counting, params, outVector)
      limitHandToForearm(counting, params, outQuaternion)
    }
    expect(made).toEqual({ vector: 0, quaternion: 0 })
  })
})
