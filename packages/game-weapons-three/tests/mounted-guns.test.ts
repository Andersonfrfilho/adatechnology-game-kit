import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { buildWeaponModelById } from '../src'
import { BODY_HOLD, placeOnBody } from '../src/fx/body-hold'
import { holdOfModel } from '../src/fx/hand-hold'

/** The pocket of the right shoulder of a body 1.7 m tall, looking down -z. */
const POCKET = 1.4

function mounted(id: string): { legs: THREE.Box3[]; grips: THREE.Vector3[]; body: THREE.Box3 } {
  const model = buildWeaponModelById(THREE, id)!
  const hold = holdOfModel(THREE, model, 1)
  const hand = new THREE.Group()
  const holder = new THREE.Group()
  holder.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)
  hand.add(holder)
  holder.add(model.root)
  const rear = new THREE.Box3().setFromObject(model.root).min.x
  placeOnBody({ THREE, hand, holder, frame: { position: [0, POCKET, 0], quaternion: [0, 0, 0, 1] }, rear, lengthMetres: 1.65, handgun: false, mounted: true, right: hold.right, left: hold.left })
  hand.updateMatrixWorld(true)
  const legs: THREE.Box3[] = []
  model.root.traverse((node) => {
    if (!(node as THREE.Mesh).isMesh) return
    const box = new THREE.Box3().setFromObject(node)
    if (box.getSize(new THREE.Vector3()).y > 0.6) legs.push(box)
  })
  const at = (anchor: NonNullable<typeof hold.right>): THREE.Vector3 => anchor.part.localToWorld(anchor.offset.clone())
  // the torso: a box 0.4 m deep behind the shoulder pocket, from the floor to the shoulder
  return { legs, grips: [at(hold.right!), at(hold.left!)], body: new THREE.Box3(new THREE.Vector3(-0.3, 0, 0), new THREE.Vector3(0.1, POCKET, 0.25)) }
}

describe('browning_m2 on its tripod', () => {
  const { legs, grips, body } = mounted('browning_m2')

  it('is mounted: both hands on the spade grips, a hand width apart, ahead of the chest and at the waist', () => {
    expect(buildWeaponModelById(THREE, 'browning_m2')!.parts.carry).toBe('mounted')
    expect(grips[0]!.distanceTo(grips[1]!)).toBeGreaterThan(0.08)
    expect(grips[0]!.distanceTo(grips[1]!)).toBeLessThan(0.2)
    for (const grip of grips) {
      expect(-grip.z).toBeGreaterThan(0.35)
      expect(grip.y).toBeGreaterThan(0.85)
      expect(grip.y).toBeLessThan(1.2)
    }
  })

  it('has three legs that reach the ground from the head and stay clear of the gunner', () => {
    expect(legs.length).toBe(3)
    for (const leg of legs) {
      expect(leg.min.y).toBeLessThan(0.3)
      expect(leg.intersectsBox(body)).toBe(false)
    }
    expect(BODY_HOLD.mountedGrip[2]).toBeLessThan(-0.35)
  })
})
