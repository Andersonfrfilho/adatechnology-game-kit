import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { gunInBody } from './support/gun-in-body'

// Owner, 2026-12-25 (A19, A20): the sling stays on the gun and goes round the body; J puts it on the back, a pistol leaves it hanging in front.
const FRAME = 1 / 60
const WEAPON = Object.keys(LONG_GUNS)[0]!

const scene = (side: 'R' | 'L', sex: 'male' | 'female') => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  const pitch = 0
  let speed = 0
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0, handguns: guns.handguns },
    player: () => ({ pitch, yaw: 0, cameraMode: 'third', running: speed > 3, speed, position: gunner.avatar.root.position.toArray() }) as never,
    camera,
    side,
    settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
  })
  const { root } = gunner.avatar
  const step = (frames = 1): void => {
    for (let i = 0; i < frames; i++) {
      gunner.update(FRAME, false)
      root.rotation.y = Math.PI
      gunner.avatar.update(FRAME, { speed, running: speed > 3, crouch: false, down: false, pitch })
      root.updateMatrixWorld(true)
    }
  }
  return { gunner, root, step, move: (to: number) => { speed = to } }
}

/** Vertices of the strap inside the drawn trunk, neck, arms or thighs, and the lowest of them over the floor. */
const strapOf = (root: THREE.Object3D): { inside: number; lowest: number; ends: number } => {
  const strap = root.getObjectByName('long-gun-strap') as THREE.Mesh
  const position = strap.geometry.getAttribute('position')
  const body: THREE.Mesh[] = []
  root.traverseVisible((node) => void ((node as THREE.Mesh).isMesh && /^(skin:(pelvis|thoracic|neck|upperArm|thigh)|cranium)/.test(node.name) && body.push(node as THREE.Mesh)))
  const ray = new THREE.Raycaster()
  const at = new THREE.Vector3()
  const ways = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]
  let inside = 0, lowest = Infinity
  for (let i = 0; i < position.count; i++) {
    strap.localToWorld(at.fromBufferAttribute(position, i))
    lowest = Math.min(lowest, at.y - root.position.y)
    const isIn = body.some((mesh) => {
      const material = mesh.material as THREE.Material, was = material.side
      material.side = THREE.DoubleSide
      const odd = ways.filter((way) => {
        ray.set(at, way)
        return ray.intersectObject(mesh, false).filter((hit, k, all) => k === 0 || hit.distance - all[k - 1]!.distance > 1e-6).length % 2 === 1
      }).length
      material.side = was
      return odd >= 2
    })
    if (isIn) inside++
  }
  const swivel = strap.parent!.children.filter((node) => node !== strap)
  const first = strap.localToWorld(at.fromBufferAttribute(position, 0).clone())
  return { inside, lowest, ends: swivel[0]!.getWorldPosition(new THREE.Vector3()).distanceTo(first) }
}

const cases = (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).map((sex) => ({ side, sex })))

describe('the sling of a long gun', () => {
  it.each(cases)('$side $sex: in the hands the strap is on its swivels, off the floor and out of the body', ({ side, sex }) => {
    const { gunner, root, step } = scene(side, sex)
    gunner.hold(WEAPON)
    step(90)
    const strap = strapOf(root)
    console.log('held', side, sex, strap)
    expect(strap.ends).toBeLessThan(0.03)
    expect(strap.lowest).toBeGreaterThan(0.7)
    expect(strap.inside).toBeLessThanOrEqual(2)
    gunner.dispose()
  })

  it.each(cases)('$side $sex: J puts it on the back, the hands free, and brings it back', ({ side, sex }) => {
    const { gunner, root, step, move } = scene(side, sex)
    gunner.hold(WEAPON)
    step(90)
    const gun = gunner.gun!.tool
    const worst = { going: 0, stowed: 0, coming: 0, where: '' }
    const sample = (leg: 'going' | 'stowed' | 'coming', frames: number): void => {
      for (let i = 0; i < frames; i += 4) {
        step(4)
        const found = gunInBody(root, gun.model)
        if (found.depth > worst[leg]) {
          worst[leg] = found.depth
          if (leg === 'stowed') worst.where = `${found.part} ${found.along.toFixed(2)}`
        }
      }
    }
    expect(gunner.toggle('main')).toBe(true)
    sample('going', 64)
    expect(gun.holstered).toBe(true)
    sample('stowed', 30)
    const strap = strapOf(root)
    move(1.4)
    sample('stowed', 60)
    const walking = strapOf(root)
    move(0)
    step(40)
    expect(gunner.toggle('main')).toBe(true)
    sample('coming', 60)
    expect(gun.holstered).toBe(false)
    step(30)
    console.log('stow', side, sex, worst, strap, walking)
    expect(worst.stowed).toBeLessThan(0.02)
    // on the way it still grazes the arm, and ends on the butt as it rests in the shoulder
    expect(worst.going).toBeLessThan(0.065)
    expect(worst.coming).toBeLessThan(0.065)
    expect(strap.inside).toBeLessThanOrEqual(4)
    expect(walking.inside).toBeLessThanOrEqual(4)
    for (const hand of ['R', 'L'] as const) expect(gunner.reach![hand].positionError, hand).toBeLessThan(0.012)
    gunner.dispose()
  })

  it.each(cases)('$side $sex: with a pistol drawn it hangs in front; with another long gun drawn it goes to the back', ({ side, sex }) => {
    for (const other of ['glock_17', WEAPON]) {
      const { gunner, root, step } = scene(side, sex)
      gunner.carry({ main: { weapon: WEAPON, inHand: true }, third: { weapon: other, inHand: false } })
      step(90)
      const first = gunner.gun!.tool
      expect(gunner.toggle('third')).toBe(true)
      step(220)
      expect(first.holstered).toBe(true)
      expect(gunner.gun!.tool.holstered).toBe(false)
      const found = gunInBody(root, first.model)
      root.updateMatrixWorld(true)
      // ahead of and behind are the chest's own ways: with a long gun in the shoulder the trunk leans, and a gun across the back stands over the chest joint, ahead of it on the floor
      const at = root.getObjectByName('thoracic')!.worldToLocal(first.model.getWorldPosition(new THREE.Vector3()))
      console.log('swap', side, sex, other, found, 'ahead of the chest', at.z.toFixed(2))
      expect(Math.sign(at.z)).toBe(other === WEAPON ? -1 : 1)
      expect(found.depth).toBeLessThan(0.05) // the arm holding the pistol grazes it
      gunner.dispose()
    }
  })

  it.each(cases)('$side $sex: the guards, standing and running', ({ side, sex }) => {
    const { gunner, root, step, move } = scene(side, sex)
    gunner.hold(WEAPON)
    step(90)
    const gun = gunner.gun!.tool
    const muzzleUp = (): number => new THREE.Vector3(1, 0, 0).applyQuaternion(gun.model.getWorldQuaternion(new THREE.Quaternion())).y
    for (const speed of [0, 1.4, 4]) for (const guard of ['high', 'low'] as const) {
      move(speed)
      gunner.guard = guard
      step(90)
      let depth = 0, hands = 0, where = ''
      for (let i = 0; i < 40; i += 8) {
        step(8)
        const found = gunInBody(root, gun.model)
        if (found.depth > depth) { depth = found.depth; where = `${found.part} ${found.along.toFixed(2)}` }
        hands = Math.max(hands, gunner.reach!.R.positionError, gunner.reach!.L.positionError)
      }
      console.log('guard', side, sex, speed, guard, muzzleUp().toFixed(2), 'depth', depth.toFixed(3), where, 'hands', hands.toFixed(3))
      expect(Math.sign(muzzleUp()), `${guard} at ${speed}`).toBe(guard === 'high' ? 1 : -1)
      expect(hands, `hands ${guard} at ${speed}`).toBeLessThan(0.015)
      expect(depth, `gun in the body ${guard} at ${speed}`).toBeLessThan(0.02)
    }
    gunner.dispose()
  })
})
