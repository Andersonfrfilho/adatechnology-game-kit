import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { buildWeaponModelById, projectileModel } from '../src'
import { holdOfModel } from '../src/fx/hand-hold'

const world = (object: THREE.Object3D): THREE.Vector3 => object.getWorldPosition(new THREE.Vector3())

describe('slingshot model', () => {
  const model = buildWeaponModelById(THREE, 'slingshot')!
  const { parts } = model

  it('has a fork, two bands, a pouch with a ball and the hooks the hands need', () => {
    expect(parts.family).toBe('bow')
    expect(parts.string && parts.arrow && parts.draw && parts.holdLeft && parts.holdRight && parts.muzzle).toBeTruthy()
    const meshes: THREE.Mesh[] = []
    model.root.traverse((node) => void ((node as THREE.Mesh).isMesh && meshes.push(node as THREE.Mesh)))
    // handle, knob, fork base, two arms with their tips, two bands, pouch, ball
    expect(meshes.length).toBeGreaterThanOrEqual(10)
  })

  it('is the size of its item: 0.13 m across the fork, 0.15 m tall, the frame 0.025 m thick', () => {
    parts.draw!(0)
    model.root.updateMatrixWorld(true)
    const frame = new THREE.Box3()
    model.root.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (mesh.isMesh && mesh.parent === model.inner && mesh.scale.y === 1) frame.union(new THREE.Box3().setFromObject(mesh))
    })
    const size = frame.getSize(new THREE.Vector3())
    expect(size.z).toBeGreaterThan(0.11)
    expect(size.z).toBeLessThan(0.15)
    expect(size.y).toBeGreaterThan(0.13)
    expect(size.y).toBeLessThan(0.17)
    expect(size.x).toBeGreaterThan(0.02)
    expect(size.x).toBeLessThan(0.04)
  })

  it('draws: the pouch goes back by an arm\'s pull while the frame stays, and the bands stay tied to the tips', () => {
    parts.draw!(0)
    model.root.updateMatrixWorld(true)
    const restPouch = world(parts.holdRight!)
    const restFrame = world(parts.holdLeft!)
    parts.draw!(1)
    model.root.updateMatrixWorld(true)
    expect(restPouch.x - world(parts.holdRight!).x).toBeGreaterThan(0.25)
    expect(world(parts.holdLeft!).distanceTo(restFrame)).toBeLessThan(1e-6)
    // the ball goes back with the pouch and its front stays ahead of it, along the shot
    expect(world(parts.muzzle!).x - world(parts.holdRight!).x).toBeGreaterThan(0)
    // each band is a box from a fork tip to the pouch: its far end is at the pouch, its near end at the tip
    const bands = model.inner.children.filter((node) => (node as THREE.Mesh).isMesh && Math.abs(node.scale.y - 1) > 1e-6)
    expect(bands).toHaveLength(2)
    for (const band of bands) {
      const half = band.scale.y / 2
      const direction = new THREE.Vector3(0, 1, 0).applyQuaternion(band.quaternion)
      const near = band.position.clone().addScaledVector(direction, half)
      const far = band.position.clone().addScaledVector(direction, -half)
      const ends = [near, far]
      expect(Math.min(...ends.map((end) => end.distanceTo(parts.string!.position))), 'one end at the pouch').toBeLessThan(1e-4)
      expect(Math.min(...ends.map((end) => Math.abs(end.x))), 'the other at a fork tip').toBeLessThan(1e-4)
    }
    parts.draw!(0)
  })

  it('holds the frame in the left hand and pinches the pouch with the right, at arm length apart when drawn', () => {
    const hold = holdOfModel(THREE, model, 1)
    expect(hold.place).toBe(hold.left)
    expect(hold.right?.part).toBe(parts.holdRight)
    parts.draw!(1)
    model.root.updateMatrixWorld(true)
    const apart = world(parts.holdRight!).distanceTo(world(parts.holdLeft!))
    expect(apart).toBeGreaterThan(0.3)
    expect(apart).toBeLessThan(0.7)
    parts.draw!(0)
  })

  it('looses a steel ball the size of its load: 9.5 mm across, nothing longer than a ball', () => {
    const projectile = projectileModel(THREE, { weapon: 'slingshot', kind: 'arrow' })!
    const size = new THREE.Box3().setFromObject(projectile.model).getSize(new THREE.Vector3())
    expect(size.x).toBeGreaterThan(0.0085)
    expect(size.x).toBeLessThan(0.0105)
    expect(size.y).toBeLessThan(0.0105)
  })
})
