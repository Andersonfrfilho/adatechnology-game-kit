import { skeleton as pure } from '@adatechnology/game-characters'
import type { ModuleHost } from '@adatechnology/game-contracts'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { MannequinAvatar } from '../src/test-area/mannequin-avatar'
import { createAimReadout } from '../src/test-area/mannequin-aim-readout'

/** The reading of the region under the aim (`?mira=1`): the dot lies on the body looked at, goes when nobody is in reach and leaves the scene when the mode ends. */
describe('the reading of the aim', () => {
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pure.createPose(skeleton), posed)
  const shoulder = new THREE.Object3D()
  shoulder.position.set(0.18, 1.4, 0)
  const avatar = { mannequin: { nodes: new Map([['shoulderR', shoulder]]) } } as unknown as MannequinAvatar

  it('puts a dot on the body the camera looks at, none with nobody in reach, and takes it away', () => {
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera()
    camera.position.set(0, 1.65, 0)
    camera.lookAt(0, 1.25, -0.8)
    camera.updateMatrixWorld(true)
    const host = { THREE, scene, camera, player: () => ({ yaw: 0 }) } as unknown as ModuleHost
    const readout = createAimReadout('pt-BR', () => host)
    // the player looks along -z; the body stands there, facing it
    const body = { skeleton, posed, place: { x: 0, z: -0.8, yaw: 0 } }
    readout.show(avatar, [body], [])
    const dot = scene.getObjectByName('play-aim-contact')!
    expect(dot.visible).toBe(true)
    expect(dot.position.z).toBeGreaterThan(-0.75)
    expect(dot.position.z).toBeLessThan(-0.6)
    expect(dot.position.y).toBeGreaterThan(1.15)
    expect(dot.position.y).toBeLessThan(1.35)
    // in third person the aim goes from the eye to the point the crosshair is on: here past the body to the right of the one before the eye
    const third = { THREE, scene, camera, player: () => ({ yaw: 0, cameraMode: 'third' }), aimTarget: () => [3, -0.35, -4] } as unknown as ModuleHost
    const beside = createAimReadout('pt-BR', () => third)
    beside.show(avatar, [body, { ...body, place: { x: 0.65, z: -0.8, yaw: 0 } }], [])
    const dots = scene.children.filter((child) => child.name === 'play-aim-contact')
    expect(dots[1]!.position.x).toBeGreaterThan(0.4)
    beside.hide()
    readout.show(avatar, [{ ...body, place: { x: 0, z: -4, yaw: 0 } }], [])
    expect(dot.visible).toBe(false)
    readout.hide()
    expect(scene.getObjectByName('play-aim-contact')).toBeUndefined()
  })
})
