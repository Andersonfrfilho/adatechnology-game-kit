import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createPlayerAvatar } from '../src'

type Avatar = ReturnType<typeof createPlayerAvatar>
type Vec3 = readonly [number, number, number]

/** Holds a use pose for a second (the arms ease in) and answers where the hands and the head are, in the avatar's own frame. */
const posed = (avatar: Avatar, use: { id: string; body: 'body' | 'scalp' | 'mouth'; position: Vec3; rotation?: Vec3 }) => {
  for (let i = 0; i < 90; i++) avatar.update(1 / 60, { speed: 0, holding: true, itemUse: { rotation: [0, 0, 0], ...use } })
  const root = avatar.root as unknown as THREE.Object3D
  root.updateMatrixWorld(true)
  const local = (object: THREE.Object3D): THREE.Vector3 => root.worldToLocal(object.getWorldPosition(new THREE.Vector3()))
  return { right: local(avatar.hand('R') as unknown as THREE.Object3D), left: local(avatar.hand('L') as unknown as THREE.Object3D), head: root.worldToLocal(new THREE.Box3().setFromObject(avatar.rig.headG as unknown as THREE.Object3D).getCenter(new THREE.Vector3())) }
}

describe('washing poses', () => {
  for (const fem of [false, true]) {
    describe(fem ? 'female body' : 'male body', () => {
      it('takes both hands up to the top of the head for shampoo, rubbing it', () => {
        const avatar = createPlayerAvatar(THREE, { cascade: false, spec: { seed: 3, fem } })
        avatar.update(1 / 60, { speed: 0 })
        const rest = posed(avatar, { id: 'shampoo_hair', body: 'scalp', position: [0.22, -0.2, -0.4] })
        const up = posed(avatar, { id: 'shampoo_hair', body: 'scalp', position: [0.05, 0.1, -0.06] })
        // each hand on its own side of the head, above its middle
        for (const hand of [up.right, up.left]) {
          expect(hand.y).toBeGreaterThan(up.head.y)
          expect(hand.distanceTo(up.head)).toBeLessThan(0.25)
        }
        expect(Math.sign(up.right.x - up.head.x)).toBe(-Math.sign(up.left.x - up.head.x))
        expect(up.right.y).toBeGreaterThan(rest.right.y + 0.4)
        const other = posed(avatar, { id: 'shampoo_hair', body: 'scalp', position: [-0.05, 0.1, -0.06] })
        expect(other.right.distanceTo(up.right)).toBeGreaterThan(0.01)
      })

      it('takes the soap hand across to the chest and the belly, and holds the other forearm out while it is scrubbed', () => {
        const avatar = createPlayerAvatar(THREE, { cascade: false, spec: { seed: 3, fem } })
        const chest = posed(avatar, { id: 'lather_body', body: 'body', position: [0, -0.32, -0.24] })
        const belly = posed(avatar, { id: 'lather_body', body: 'body', position: [0, -0.5, -0.26] })
        const forearm = posed(avatar, { id: 'lather_body', body: 'body', position: [-0.24, -0.2, -0.26] })
        expect(belly.right.y).toBeLessThan(chest.right.y - 0.15)
        // the soap in front of the middle of the chest, below the chin, and in front of the belly
        expect(Math.abs(chest.right.x)).toBeLessThan(0.08)
        expect(chest.right.y).toBeLessThan(chest.head.y - 0.3)
        expect(chest.right.z).toBeGreaterThan(0.2)
        expect(Math.abs(belly.right.x)).toBeLessThan(0.08)
        // the hand with the soap meets the other forearm in front of the body
        expect(forearm.right.distanceTo(forearm.left)).toBeLessThan(0.12)
        expect(forearm.left.z).toBeGreaterThan(0.25)
      })
    })
  }
})

describe('foam on the body', () => {
  it('shows as many bubbles as the foam each surface has, on its own place of the body, and none once rinsed', () => {
    const avatar = createPlayerAvatar(THREE, { cascade: false, spec: { seed: 3, fem: true } })
    avatar.update(1 / 60, { speed: 0 })
    expect(avatar.foam()).toEqual({ hair: 0, mouth: 0, hands: 0, arms: 0, torso: 0 })
    avatar.update(1 / 60, { speed: 0, foam: { hair: 1, hands: 0.5, torso: 0.25 } })
    expect(avatar.foam()).toEqual({ hair: 12, mouth: 0, hands: 6, arms: 0, torso: 3 })
    const root = avatar.root as unknown as THREE.Object3D
    root.updateMatrixWorld(true)
    const head = new THREE.Box3().setFromObject(avatar.rig.headG as unknown as THREE.Object3D)
    const hair = root.getObjectByName('foam_hair') as THREE.InstancedMesh
    const torso = root.getObjectByName('foam_torso') as THREE.InstancedMesh
    const at = (mesh: THREE.InstancedMesh): THREE.Vector3 => {
      const m = new THREE.Matrix4()
      mesh.getMatrixAt(0, m)
      return new THREE.Vector3().setFromMatrixPosition(m).applyMatrix4(mesh.matrixWorld)
    }
    expect(at(hair).y).toBeGreaterThan(head.max.y - 0.12)
    expect(at(torso).y).toBeLessThan(head.min.y)
    avatar.update(1 / 60, { speed: 0, foam: {} })
    expect(avatar.foam()).toEqual({ hair: 0, mouth: 0, hands: 0, arms: 0, torso: 0 })
  })
})
