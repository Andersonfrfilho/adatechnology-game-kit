import { skeleton as pure } from '@adatechnology/game-characters'
import { createHeldRig, createMannequin } from '@adatechnology/game-characters-three'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createFirearmInHand } from '../src'

/**
 * A firearm in the hands of the mannequin (`createFirearmInHand` held by `createHeldRig`): a survivor of the battle scene, standing, the gun at the aim. The barrel runs along the way the
 * body looks (+z of the `pure` bodies, once the body turns by its bladed stance), at the height of the shoulders, both hands on their grips within the arm's reach.
 */
const body = mannequinRowOf().find((entry) => entry.id === 'average_m')!
const skeleton = pure.buildSkeleton(mannequinMeasuresOf(body))

const holding = (weapon: string) => {
  const mannequin = createMannequin(skeleton, { THREE })
  const firearm = createFirearmInHand({ THREE, weapon })
  const rig = createHeldRig(skeleton, mannequin, firearm)
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pose, posed, true)
  rig.apply(pose, posed, null, 0)
  mannequin.apply(posed)
  mannequin.root.updateMatrixWorld(true)
  const muzzle = firearm.model.localToWorld(new THREE.Vector3(firearm.muzzle.x, firearm.muzzle.y, firearm.muzzle.z))
  const rear = firearm.model.localToWorld(new THREE.Vector3(firearm.muzzle.x - 0.3, firearm.muzzle.y, firearm.muzzle.z))
  const shoulder = skeleton.index.get('shoulderR')! * 3
  return { rig, firearm, along: muzzle.clone().sub(rear).normalize(), muzzle, shoulderY: posed.position[shoulder + 1]! }
}

describe('createFirearmInHand', () => {
  for (const weapon of ['ak_12', 'glock_17']) {
    it(`${weapon}: held at the aim, the barrel ahead of the body at the shoulders, the hands on the grips`, () => {
      const { rig, firearm, along, muzzle, shoulderY } = holding(weapon)
      // the body stands bladed (turned by minus `blade`): the bore is on its aim
      along.applyAxisAngle(new THREE.Vector3(0, 1, 0), -firearm.blade)
      expect(along.z).toBeGreaterThan(0.9)
      expect(Math.abs(muzzle.y - shoulderY)).toBeLessThan(0.3)
      expect(rig.reach.R.positionError).toBeLessThan(0.05)
      if (firearm.support) expect(rig.reach.L.positionError).toBeLessThan(0.08)
      rig.dispose()
    })
  }
})
