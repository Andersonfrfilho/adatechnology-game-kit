/**
 * What is drawn for a garment that brings no model of its own (a body worn with only a colour): plain shapes fitted to the part. An item with a drawn model never uses these.
 */
import type * as THREE_NS from 'three'

import { centreOf, sizeOf } from './outfit-fit'

type Three = typeof THREE_NS

const CLEARANCE = 0.012

export const genericHat = (THREE: Three, head: THREE_NS.Box3, material: THREE_NS.Material): THREE_NS.Mesh[] => {
  const size = sizeOf(THREE, head)
  const radius = size.x / 2 + CLEARANCE
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), material)
  dome.scale.set(1, 0.8, (size.z * 0.5) / radius)
  dome.position.set(centreOf(THREE, head).x, head.max.y - radius * 0.8 + 0.01, centreOf(THREE, head).z - size.z * 0.04)
  return [dome]
}

export const genericGlasses = (THREE: Three, eye: THREE_NS.Vector3, material: THREE_NS.Material): THREE_NS.Mesh[] => {
  const rings = [-1, 1].map((side) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.005, 6, 14), material)
    ring.position.set(eye.x + side * 0.05, eye.y, eye.z + 0.02)
    return ring
  })
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.006), material)
  bridge.position.set(eye.x, eye.y + 0.008, eye.z + 0.02)
  return [...rings, bridge]
}

export const genericGlove = (THREE: Three, box: THREE_NS.Box3, material: THREE_NS.Material): THREE_NS.Mesh => {
  const size = sizeOf(THREE, box)
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), material)
  mesh.position.copy(centreOf(THREE, box))
  mesh.scale.set(size.x / 2 + CLEARANCE, size.y / 2 + CLEARANCE, size.z / 2 + CLEARANCE)
  return mesh
}

export const genericBag = (THREE: Three, torso: THREE_NS.Box3, material: THREE_NS.Material): THREE_NS.Mesh => {
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.15), material)
  bag.position.set(centreOf(THREE, torso).x, torso.max.y - 0.3, torso.min.z - 0.075 - CLEARANCE)
  return bag
}
