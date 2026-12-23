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

  it('ak_12 aimed from the eye (first person): the bore on the eye\'s line, under the eye, both hands on it', () => {
    const mannequin = createMannequin(skeleton, { THREE })
    const firearm = createFirearmInHand({ THREE, weapon: 'ak_12' })
    const rig = createHeldRig(skeleton, mannequin, firearm)
    const pose = pure.createPose(skeleton)
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pose, posed, true)
    const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 100)
    // the eye of the body, looking down +z (the body's ahead)
    camera.position.set(0, 1.62, 0.1)
    camera.lookAt(0, 1.62, 10)
    camera.updateMatrixWorld(true)
    // the body stands bladed under its eye, as the avatar turns it (`HeldTool.blade`)
    mannequin.root.rotation.y = -firearm.blade
    firearm.setView({ camera, root: mannequin.root })
    rig.apply(pose, posed, null, 0)
    mannequin.apply(posed)
    mannequin.root.updateMatrixWorld(true)
    const muzzle = firearm.model.localToWorld(new THREE.Vector3(firearm.muzzle.x, firearm.muzzle.y, firearm.muzzle.z))
    const rear = firearm.model.localToWorld(new THREE.Vector3(firearm.muzzle.x - 0.3, firearm.muzzle.y, firearm.muzzle.z))
    const along = muzzle.clone().sub(rear).normalize()
    expect(along.z).toBeGreaterThan(0.98)
    expect(Math.abs(muzzle.x)).toBeLessThan(0.06)
    // `muzzle` is the middle of the box's height at its front (the magazine and the optic stretch it): under the eye, within a hand's width
    expect(muzzle.y).toBeLessThan(1.62)
    expect(muzzle.y).toBeGreaterThan(1.42)
    expect(rig.reach.R.positionError).toBeLessThan(0.05)
    expect(rig.reach.L.positionError).toBeLessThan(0.08)
    rig.dispose()
  })

  it('ak_12 kicks back and up with the rounds and comes back; a magazine change lowers it and takes the support hand away from the forend', () => {
    const { rig, firearm } = holding('ak_12')
    const frame = { position: [0.18, 1.4, 0] as [number, number, number], quaternion: [0, 0, 0, 1] as [number, number, number, number] }
    const other = { position: [-0.18, 1.4, 0] as [number, number, number], quaternion: [0, 0, 0, 1] as [number, number, number, number] }
    const at = (): THREE.Vector3 => firearm.placed.offset.clone()
    const still = (firearm.place(frame, other, null, 0), at())
    const supportStill = [...firearm.place(frame, other, null, 0).L!.position]
    firearm.update(1 / 60, { fired: 1, reloading: false })
    firearm.place(frame, other, null, 0)
    const kicked = at()
    expect(still.distanceTo(kicked)).toBeGreaterThan(0.015)
    for (let k = 0; k < 30; k++) firearm.update(1 / 60, { fired: 0, reloading: false })
    firearm.place(frame, other, null, 0)
    expect(still.distanceTo(at())).toBeLessThan(0.002)
    for (let k = 0; k < 60; k++) firearm.update(1 / 60, { fired: 0, reloading: true })
    const reloading = firearm.place(frame, other, null, 0)
    expect(at().y).toBeLessThan(still.y - 0.05)
    const moved = Math.hypot(...reloading.L!.position.map((value, axis) => value - supportStill[axis]!))
    expect(moved).toBeGreaterThan(0.1)
    rig.dispose()
  })

  it('draws a gun as a mesh per material, not one per part', () => {
    // the AK-12 is 155 parts of a handful of materials: five guns in the hands were half of the draw calls of the battle's first frame
    for (const [weapon, most] of [['ak_12', 12], ['glock_17', 12]] as const) {
      const firearm = createFirearmInHand({ THREE, weapon })
      const materials = new Set<THREE.Material>()
      let meshes = 0
      firearm.model.traverse((object) => {
        const mesh = object as THREE.Mesh
        if (!mesh.isMesh) return
        meshes++
        expect(mesh.castShadow).toBe(true)
        materials.add(mesh.material as THREE.Material)
      })
      expect(meshes).toBe(materials.size)
      expect(meshes).toBeGreaterThan(0)
      expect(meshes).toBeLessThanOrEqual(most)
      firearm.dispose()
    }
  })
})
