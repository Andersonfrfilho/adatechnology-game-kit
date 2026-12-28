import { createMannequinTarget, createShieldBearer } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { createBodyShields } from '../src/fx/body-shields'

const FRAME = 1 / 60

const scene = () => {
  const guns = createBodyGuns()
  const place = new THREE.Scene()
  const target = createMannequinTarget({ THREE, id: 'npc', name: 'npc', body: { sex: 'male' }, at: [1, 0, -3], yaw: 0.4, solve: () => undefined })
  place.add(target.avatar.root)
  const heard: string[] = []
  const root = new THREE.Object3D()
  const asked: unknown[] = []
  const shields = createBodyShields((itemId, { carried }) => {
    asked.push(carried)
    place.add(root)
    return { objectId: itemId, root, letGo: () => void heard.push('let go'), remove: () => void heard.push('removed') }
  })
  // its falls are baked off the frame: here only whether it is down matters
  const fall = { isDown: false }
  const falls = Object.create(target, { down: { get: () => fall.isDown } }) as typeof target
  const bearer = createShieldBearer({
    THREE, target: falls, shields, weapon: 'glock_17', shield: 'ballistic_shield', parent: place, groundAt: () => 0,
    guns: { create: (request: object) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun },
  })
  const step = (): void => {
    target.update(FRAME)
    bearer.update(FRAME)
    bearer.settle()
    place.updateMatrixWorld(true)
  }
  return { target, fall, bearer, root, heard, asked, step }
}

describe('a target behind a shield', () => {
  it('stands with the shield before its chest, where the rounds meet it first, and a handgun beside it', () => {
    const { target, bearer, root, asked, step } = scene()
    for (let i = 0; i < 40; i++) step()
    expect(asked).toEqual(['other'])
    expect(bearer.shield).not.toBeNull()
    const chest = target.avatar.root.getObjectByName('thoracic')!.getWorldPosition(new THREE.Vector3())
    const ahead = new THREE.Vector3(Math.sin(0.4), 0, Math.cos(0.4)), off = root.position.clone().sub(chest)
    expect(off.dot(ahead)).toBeGreaterThan(0.2)
    expect(off.dot(ahead)).toBeLessThan(0.5)
    expect(Math.abs(off.y)).toBeLessThan(0.25)
    // its front the way the body faces
    expect(new THREE.Vector3(1, 0, 0).applyQuaternion(root.quaternion).dot(ahead)).toBeGreaterThan(0.98)
    bearer.dispose()
  })
  it('lets both go when it goes down, has them back once it stands, and takes them along when it leaves', () => {
    const { fall, bearer, heard, asked, step } = scene()
    for (let i = 0; i < 40; i++) step()
    fall.isDown = true
    for (let i = 0; i < 20; i++) step()
    expect(heard).toContain('let go')
    expect(bearer.shield).toBeNull()
    fall.isDown = false
    for (let i = 0; i < 40; i++) step()
    expect(asked).toEqual(['other', 'other'])
    expect(bearer.shield).not.toBeNull()
    bearer.dispose()
    expect(heard.at(-1)).toBe('removed')
  })
  it('lets both go when either arm gives way, and has them back once it is healed and has got up from the floor', () => {
    const { target, fall, bearer, heard, step } = scene()
    const run = (frames: number): void => {
      for (let i = 0; i < frames; i++) step()
    }
    run(40)
    target.wounds.set('hand_left')
    run(20)
    expect(bearer.shield).not.toBeNull()
    target.wounds.set('hand_left_grave')
    run(20)
    expect(heard).toContain('let go')
    target.wounds.set('none')
    fall.isDown = true
    run(5)
    fall.isDown = false
    run(40)
    expect(bearer.shield).not.toBeNull()
    bearer.dispose()
  })
})
