/**
 * A hand sliding along a shaft (`HandTargets.slideL`: a support hand that takes the nearest point of a haft or a forend its arm reaches) moves on the thing every frame. Keyed by where
 * the thing lies in the hand, each move of more than `FINGER_WRAP.moved` asked for a new search (a Remington's reload searched 12 frames in a row where the hand only slid along its
 * pump, finger-wrap-cost.test.ts). Along the slide the wrap is carried over: the fingers close the same on a uniform shaft wherever along it the hand is.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createFingerWrap, FINGER_WRAP, FINGER_WRAP_WORK, type WrapFinger, type WrapHand } from '../src/player/finger-wrap'

const BONE = 0.035
const FULL = 1.6

/** A hand of four fingers of three bones, hanging down (-y) at rest and closing about z toward +x, side by side along z. */
const handOf = (): WrapHand & { readonly root: THREE.Object3D } => {
  const root = new THREE.Object3D()
  const fingers: WrapFinger[] = []
  for (let f = 0; f < 4; f++) {
    const joints: THREE.Object3D[] = []
    let parent: THREE.Object3D = root
    for (let j = 0; j < 3; j++) {
      const joint = new THREE.Object3D()
      joint.position.set(0, j === 0 ? 0 : -BONE, j === 0 ? (f - 1.5) * 0.02 : 0)
      const bone = new THREE.CylinderGeometry(0.008, 0.008, BONE, 8)
      bone.translate(0, -BONE / 2, 0)
      joint.add(new THREE.Mesh(bone))
      if (j === 2) {
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6))
        tip.position.set(0, -BONE, 0)
        joint.add(tip)
      }
      parent.add(joint)
      joints.push(joint)
      parent = joint
    }
    fingers.push({ joints, full: [FULL, FULL, FULL], rest: [0, 0, 0] })
  }
  return { hand: root, fingers, root }
}

/** A bar along z, 1.2 m long, across the fingers' way as they close. */
const barOf = (): THREE.Object3D => {
  const geometry = new THREE.CylinderGeometry(0.014, 0.014, 1.2, 24)
  geometry.rotateX(Math.PI / 2)
  const bar = new THREE.Mesh(geometry)
  bar.position.set(0.03, -0.045, 0)
  return bar
}

const angles = (hand: WrapHand): number[] => hand.fingers.flatMap((finger) => finger.joints.map((joint) => joint.rotation.z))

/** Slides the hand along the bar 3 mm a frame (past `FINGER_WRAP.moved`, short of `jump`) and answers the work of each frame after the first grip, and the fingers at the end. */
const slideAlong = (withSlide: boolean): { readonly units: number[]; readonly end: number[]; readonly at: number } => {
  const wrap = createFingerWrap(THREE)
  const hand = handOf()
  const bar = barOf()
  const way: [number, number, number] = [0, 0, 1]
  wrap.wrap(hand, bar, 1, withSlide ? way : null)
  const units: number[] = []
  for (let frame = 1; frame <= 40; frame++) {
    hand.root.position.z = frame * 0.003
    hand.root.updateMatrixWorld(true)
    const before = FINGER_WRAP_WORK.units
    wrap.wrap(hand, bar, 1, withSlide ? way : null)
    units.push(FINGER_WRAP_WORK.units - before)
  }
  return { units, end: angles(hand), at: hand.root.position.z }
}

describe('a hand sliding along a shaft keeps its wrap (finger-wrap, slide)', () => {
  it('without the slide a move along the bar is searched again; with it, the wrap is carried over with no work', () => {
    const plain = slideAlong(false)
    const slid = slideAlong(true)
    expect(plain.units.filter((u) => u > 0).length, 'the plain hand searches again as it moves').toBeGreaterThan(0)
    expect(slid.units.reduce((a, b) => a + b, 0), 'the sliding hand does no work along the bar').toBe(0)
  })

  it('the wrap carried along is the wrap solved where the hand is, within a refined step of the closure', () => {
    const slid = slideAlong(true)
    const wrap = createFingerWrap(THREE)
    const hand = handOf()
    hand.root.position.z = slid.at
    hand.root.updateMatrixWorld(true)
    wrap.wrap(hand, barOf(), 1, null)
    const fresh = angles(hand)
    const tolerance = (FINGER_WRAP.step / 2 ** FINGER_WRAP.refine) * FULL * 2
    expect(fresh.some((angle) => angle > 0.05 && angle < FULL - 0.05), 'the fingers stop on the bar, not open nor closed through it').toBe(true)
    slid.end.forEach((angle, i) => expect(Math.abs(angle - fresh[i]!), `joint ${i}`).toBeLessThanOrEqual(tolerance))
  })
})
