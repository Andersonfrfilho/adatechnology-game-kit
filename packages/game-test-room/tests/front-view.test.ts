import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createDrawnView, createFrontView } from '../src/front-view'

const EYES = 1.6
const ahead = (camera: THREE.Object3D): THREE.Vector3 => new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion)

describe('the body seen from its front', () => {
  it.each([0, 1.2, -2.5])('facing %s: the camera stands ahead of the body and looks back at it', (yaw) => {
    const camera = new THREE.PerspectiveCamera()
    const view = createFrontView(THREE, () => null)
    view.on = true
    view.place(camera, [2, 0.5, -3], EYES, yaw)
    const faces = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))
    expect(camera.position.clone().sub(new THREE.Vector3(2, camera.position.y, -3)).normalize().dot(faces)).toBeGreaterThan(0.85)
    expect(ahead(camera).dot(faces)).toBeLessThan(-0.85)
  })

  it('the mouse turns the camera only while this is the view, and it starts again from the front', () => {
    const camera = new THREE.PerspectiveCamera()
    const view = createFrontView(THREE, () => null)
    expect(view.turn(50, 0)).toBe(false)
    view.on = true
    view.place(camera, [0, 0, 0], EYES, 0)
    const first = camera.position.clone()
    expect(view.turn(400, 0)).toBe(true)
    view.place(camera, [0, 0, 0], EYES, 0)
    expect(camera.position.distanceTo(first)).toBeGreaterThan(0.5)
    view.on = false
    view.on = true
    view.place(camera, [0, 0, 0], EYES, 0)
    expect(camera.position.distanceTo(first)).toBeLessThan(1e-9)
  })

  it('a wall close ahead keeps the camera on this side of it', () => {
    const camera = new THREE.PerspectiveCamera()
    const view = createFrontView(THREE, () => ({ distance: 1 }))
    view.on = true
    view.place(camera, [0, 0, 0], EYES, 0)
    expect(Math.hypot(camera.position.x, camera.position.z)).toBeLessThan(1)
  })

  it('the camera goes back to the eyes after the frame', () => {
    const camera = new THREE.PerspectiveCamera()
    camera.position.set(1, 1.6, 1)
    const front = createFrontView(THREE, () => null)
    const told: (string | null)[] = []
    const draw = createDrawnView<string>({ THREE, camera, player: { drawnX: 1, drawnFeet: 0, drawnZ: 1, yaw: 0 }, front, active: () => true, shoulder: () => [1.4, 1.8, 3], boom: () => null, blocked: () => 'wall', tell: (blocked) => told.push(blocked) })
    for (const on of [false, true]) {
      front.on = on
      const back = draw()
      expect(camera.position.distanceTo(new THREE.Vector3(1, 1.6, 1))).toBeGreaterThan(1)
      back()
      expect(camera.position.toArray()).toEqual([1, 1.6, 1])
    }
    expect(told).toEqual(['wall', null])
  })
})
