import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { STILL_SPEED, isStillMotion } from '../src/internal'

const NONE = [0, 0, 0]

describe('a piece is still when no corner of it moves (spec 023)', () => {
  it('a table 4.4 m long rocking at 0.19 rad/s about its length is not: its far corners go 10 cm/s and more, its middle hardly', () => {
    expect(isStillMotion([0.02, 0, 0], [0, 0, 0.19], [2.2, 0.4, 0.5])).toBe(false)
    // the same turn on a stool is nothing
    expect(isStillMotion([0.02, 0, 0], [0, 0, 0.19], [0.2, 0.25, 0.2])).toBe(true)
  })

  it('a piece 10 m long is still under the speed of its own ends, not under a turn times a diagonal that no point of it has', () => {
    const half = [5, 0.1, 0.1]
    // about an axis across it: its ends go 5 m x the turn
    expect(isStillMotion(NONE, [0, 0.03, 0], half)).toBe(false)
    expect(isStillMotion(NONE, [0, 0.02, 0], half)).toBe(true)
    // the end that goes with the middle adds to it, the other end takes away: the faster one tells
    expect(isStillMotion([0, 0, 0.05], [0, 0.02, 0], half)).toBe(false)
  })

  it('a beam turning about its own length comes to rest: its corners are a thickness from the axis, however long it is', () => {
    const half = [2.1, 0.05, 0.05]
    // 0.4 rad/s about its length: 0.4 x 0.07 m = 2.8 cm/s at its corners (the turn times its half diagonal said 84 cm/s, and it never slept)
    expect(isStillMotion(NONE, [0.4, 0, 0], half)).toBe(true)
    // the same turn about an axis across it is 84 cm/s at its ends
    expect(isStillMotion(NONE, [0, 0.4, 0], half)).toBe(false)
  })

  it('reads the turn in the frame of the piece as it lies: the beam stood on its end turns about its length when it turns about the vertical', () => {
    const half = [2.1, 0.05, 0.05]
    const upright = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2)
    expect(isStillMotion(NONE, [0, 0.4, 0], half, upright)).toBe(true)
    expect(isStillMotion(NONE, [0.4, 0, 0], half, upright)).toBe(false)
    // leaning 30 degrees and turning about its own length, wherever that points
    const leaning = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 1.1, Math.PI / 6))
    const along = new THREE.Vector3(1, 0, 0).applyQuaternion(leaning).multiplyScalar(0.4)
    expect(isStillMotion(NONE, along.toArray(), half, leaning)).toBe(true)
    const across = new THREE.Vector3(0, 1, 0).applyQuaternion(leaning).multiplyScalar(0.4)
    expect(isStillMotion(NONE, across.toArray(), half, leaning)).toBe(false)
  })

  it('a point (no size) is its middle alone', () => {
    expect(isStillMotion([STILL_SPEED * 0.9, 0, 0], [0, 0.4, 0], NONE)).toBe(true)
    expect(isStillMotion([STILL_SPEED * 1.1, 0, 0], NONE, NONE)).toBe(false)
  })
})
