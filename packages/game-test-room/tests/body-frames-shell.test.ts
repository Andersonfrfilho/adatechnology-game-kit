/**
 * The first person's arm hangs from the body's own shoulder, which slides by its shoulder blade toward the hand (specs/golpe-na-mira-design.md §13.10): the shell a blow is decided in
 * is its own length past that slide, and never past the body's arm.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createBodyFrames } from '../src/body-frames'

const BONES = { upper: 0.3, fore: 0.3, palm: 0.1, right: [1, 0, 0] as [number, number, number] }
const SLIDE = 0.11
const farWith = (first: number | null): number => {
  const shoulder = new THREE.Object3D()
  const chest = new THREE.Object3D()
  const frames = createBodyFrames({
    THREE, camera: new THREE.Object3D(), view: () => ({ yaw: 0, pitch: 0 }), thirdActive: () => first === null, thirdRay: () => ({ position: [0, 0, 0], direction: [0, 0, -1] }),
    ray: () => null, now: () => 0,
    avatar: () => ({ shoulder: () => shoulder, chest: () => chest, armShell: () => ({ joint: [0, 0, 0], near: 0.2, far: BONES.upper + BONES.fore + BONES.palm + SLIDE, bones: BONES }) }),
    firstShell: () => (first === null ? null : { near: 0.1, far: first }),
  })
  return frames.holdFrame('R')!.shell!.far
}

describe('the shell of the arm a blow is decided in', () => {
  it('the first person reaches its own length past the shoulder blade\'s slide', () => expect(farWith(0.62)).toBeCloseTo(0.62 + SLIDE, 9))
  it('never past the body\'s arm', () => expect(farWith(5)).toBeCloseTo(BONES.upper + BONES.fore + BONES.palm + SLIDE, 9))
  it('in the third person it is the body\'s', () => expect(farWith(null)).toBeCloseTo(BONES.upper + BONES.fore + BONES.palm + SLIDE, 9))
})
