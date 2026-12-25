import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createPlayerMannequin } from '../src/runtime/player-mannequin'

const play = (sex: 'male' | 'female') => {
  const avatar = createPlayerMannequin({ THREE, body: { sex } })
  for (let i = 0; i < 4; i++) avatar.update(1 / 60, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
  avatar.root.updateMatrixWorld(true)
  const shadow = avatar.root.getObjectByName('body-shadow') as THREE.InstancedMesh
  const drawn = (): THREE.Box3 => {
    shadow.onBeforeShadow(null as never, null as never, null as never, null as never, null as never, null as never)
    shadow.computeBoundingBox()
    const box = shadow.boundingBox!.clone().applyMatrix4(shadow.matrixWorld)
    shadow.onAfterShadow(null as never, null as never, null as never, null as never, null as never, null as never)
    return box
  }
  return { avatar, shadow, drawn }
}

describe('the shadow of a body', () => {
  it.each(['male', 'female'] as const)('%s: is as big as the body and is in no picture but the shadow map', (sex) => {
    const { avatar, shadow, drawn } = play(sex)
    expect(shadow.castShadow).toBe(true)
    expect(shadow.count, 'no instance in the camera’s own pass').toBe(0)
    const box = drawn()
    expect(shadow.count).toBe(0)
    const { stature } = avatar.skeleton.measures
    expect(box.max.y).toBeGreaterThan(stature * 0.96)
    expect(box.max.y).toBeLessThan(stature * 1.02)
    // on the floor, or it is a body in the air again
    expect(Math.abs(box.min.y)).toBeLessThan(0.015)
    expect(box.max.x - box.min.x).toBeGreaterThan(0.4)
    avatar.dispose()
  })
  it('goes with the body', () => {
    const { avatar, drawn } = play('male')
    const stood = drawn().max.y
    for (let i = 0; i < 90; i++) avatar.update(1 / 60, { speed: 0, running: false, crouch: true, down: false, pitch: 0 })
    avatar.root.updateMatrixWorld(true)
    expect(drawn().max.y).toBeLessThan(stood - 0.25)
    avatar.dispose()
  })
})
