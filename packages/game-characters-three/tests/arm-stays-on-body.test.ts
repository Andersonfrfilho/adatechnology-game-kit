import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createFirstPersonArms } from '../src'
import preset from '../src/presets/first-person-arms.json'

// A hand target far out before the body (a thing on a table, on the floor, the hand left where it reached): the first-person arm stops the hand short and keeps its
// shoulder on the body. Before, an elbow laid along a far hand dragged the drawn shoulder up to 1.2 m off the body, in front of the eye, and the sleeve ran from
// there out of the view: an arm much longer than an arm, flat across the screen (owner's print, 2026-12-07, left hand after the honey jar was dropped).
const rig = preset.rig
const bodyShoulder = (side: 'R' | 'L'): THREE.Vector3 =>
  side === 'L' && rig.shoulderLeft ? new THREE.Vector3(...(rig.shoulderLeft as [number, number, number])) : new THREE.Vector3(rig.shoulder[0]! * (side === 'R' ? 1 : -1), rig.shoulder[1]!, rig.shoulder[2]!)
const turns = (): [number, number, number, number][] => {
  const out: [number, number, number, number][] = []
  for (const yaw of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) for (const roll of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) for (const pitch of [0, 0.8, -0.8]) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'))
    out.push([q.x, q.y, q.z, q.w])
  }
  return out
}

describe('a first-person arm never leaves the body for a far hand', () => {
  for (const side of ['L', 'R'] as const) {
    it(`${side} hand: the drawn shoulder stays within two reach shifts of the body's, the bones at their lengths`, () => {
      const camera = new THREE.Object3D()
      camera.updateMatrixWorld(true)
      const home = bodyShoulder(side)
      const sign = side === 'R' ? 1 : -1
      let worst = 0
      for (const x of [0.5, 0.3, 0.1, -0.1, -0.3]) for (const y of [-0.9, -0.6, -0.3]) for (const z of [-0.9, -0.6, -0.35]) for (const quaternion of turns()) {
        const arms = createFirstPersonArms(THREE)
        const pose = { position: [x * sign, y, z] as [number, number, number], quaternion }
        for (let i = 0; i < 20; i++) arms.update(1 / 60, { camera, stance: 'hold', targets: side === 'L' ? { R: null, L: pose, gripL: 0.5 } : { R: pose, L: null, grip: 0.9 } })
        const joints = arms.joints(side)
        worst = Math.max(worst, joints.shoulder.distanceTo(home))
        expect(joints.shoulder.distanceTo(joints.elbow)).toBeCloseTo(rig.upper, 3)
        expect(joints.elbow.distanceTo(joints.wrist)).toBeCloseTo(rig.fore, 3)
      }
      // two reach shifts: a two-handed swing (bat, sledgehammer) already takes it 0.72 m off, and the grip on those is not this test's to change
      expect(worst).toBeLessThanOrEqual(2 * rig.reachShift + 1e-6)
    })
  }
})
