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
  return { target, fall, bearer, root, heard, asked, place, step }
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
  const hurt = (wound: string) => {
    const made = scene()
    const run = (frames: number, each?: () => void): void => {
      for (let i = 0; i < frames; i++) {
        made.step()
        each?.()
      }
    }
    const gunOf = (): THREE.Object3D => made.place.getObjectByName('firearm-in-hand:glock_17')!
    const isLoose = (): boolean => gunOf().parent?.name === 'loose-gun'
    const wrists = (): THREE.Vector3[] => ['L', 'R'].map((side) => made.target.avatar.root.getObjectByName(`wrist${side}`)!.getWorldPosition(new THREE.Vector3()))
    run(40)
    made.target.wounds.set(wound)
    let last = wrists(), jump = 0
    const watched = (frames: number): number => {
      run(frames, () => {
        const now = wrists()
        jump = Math.max(jump, ...now.map((wrist, i) => wrist.distanceTo(last[i]!)))
        last = now
      })
      return jump
    }
    return { ...made, run, gunOf, isLoose, watched }
  }
  it.each([
    { wound: 'hand_left', shield: true, gun: true }, { wound: 'hand_left_grave', shield: false, gun: true }, { wound: 'arm_left_grave', shield: false, gun: true },
    { wound: 'hand_right_grave', shield: true, gun: false }, { wound: 'arm_right_grave', shield: true, gun: true }, { wound: 'both_arms_grave', shield: false, gun: false },
  ])('$wound: each hand keeps or lets go of its own, and has it back once healed, on its feet', ({ wound, shield, gun }) => {
    const { target, bearer, isLoose, watched, run } = hurt(wound)
    expect(watched(60), 'a hand, metres in a frame').toBeLessThan(0.12)
    expect(bearer.shield !== null).toBe(shield)
    expect(!isLoose()).toBe(gun)
    target.wounds.set('none')
    run(40)
    expect(bearer.shield).not.toBeNull()
    expect(isLoose()).toBe(false)
    bearer.dispose()
  })
  it('its gun shakes in a hurt arm', () => {
    const shaken = (wound: string): number => {
      const { bearer, gunOf, run } = hurt(wound)
      const turn = new THREE.Quaternion(), first = new THREE.Quaternion()
      run(60)
      gunOf().getWorldQuaternion(first)
      let most = 0
      run(120, () => void (most = Math.max(most, first.angleTo(gunOf().getWorldQuaternion(turn)))))
      bearer.dispose()
      return most
    }
    expect(shaken('arm_right_grave')).toBeGreaterThan(shaken('none') + 0.01)
  })
})
