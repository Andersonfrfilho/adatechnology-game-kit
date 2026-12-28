import { createDisarmer, createLooseGun, createMannequinGunner, createMannequinTarget, createRetaker, handsUseOf } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun, LooseGun } from '@adatechnology/game-characters-three/testing'
import { createWoundCapabilities } from '@adatechnology/game-characters'
import { createPhysicsServices } from '@adatechnology/game-physics'
import { createSeizing, knockOutcome } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { roomPhysics } from './support/room-physics'

// A body about that has a gun and whose hand or arm is hurt (owner, 2026-12-27): the gun falls from a hand that does not hold, shakes in an arm that is hurt, and no hand that cannot takes one.
const FRAME = 1 / 60
/** The most a gun goes in a frame of its fall, and a wrist as it leaves it, metres. */
const JUMP = 0.1, HAND_JUMP = 0.12
const ON_FLOOR = 0.08
const ON_GRIP = 0.02

const scene = (weapon: string, sex: 'male' | 'female', far = 1.7) => {
  const loop = roomPhysics()
  loop.world.createBody({ shape: { kind: 'box', half: [20, 0.5, 20] }, motion: 'static', position: [0, -0.5, 0], material: { frictionStatic: 0.6, frictionDynamic: 0.5, restitution: 0.1 }, user: 1 })
  const physics = createPhysicsServices({ loop })
  const bodyGuns = createBodyGuns()
  const guns = { create: (request: object) => bodyGuns.create(request as Parameters<typeof bodyGuns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: bodyGuns.finishesOf, handguns: bodyGuns.handguns, aim: () => 0 }
  const camera = new THREE.PerspectiveCamera()
  camera.rotation.y = -Math.PI
  const gunner = createMannequinGunner({
    THREE, guns, camera, side: 'R',
    player: () => ({ yaw: -Math.PI, position: [0, 0, 0], pitch: 0, speed: 0, cameraMode: 'third' }) as never,
    settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
    solve: () => undefined,
  })
  gunner.hold(weapon)
  const mine = createWoundCapabilities()
  gunner.hands = handsUseOf(mine.capabilities)
  const place = new THREE.Scene()
  const target = createMannequinTarget({ THREE, id: 'npc', name: 'npc', body: { sex }, at: [0, 0, far], yaw: Math.PI, solve: () => undefined })
  place.add(gunner.avatar.root, target.avatar.root)
  let loose: LooseGun | null = null
  const rules = { seizing: createSeizing, knocked: knockOutcome }
  const heard: string[] = []
  const disarmer = createDisarmer({
    THREE, guns, rules, gunner: () => gunner, groundAt: () => 0, chance: () => 0,
    onChange: (what) => heard.push(what),
    onDrop({ weapon: dropped, ...from }) {
      const { tool } = guns.create({ THREE, weapon: dropped, side: 'R', hands: 1, holster: 'waist', pouch: 'waist' })
      loose = createLooseGun({ THREE, model: tool.model, parent: place, physics, groundAt: () => 0, ...from })
    },
  })
  const retaker = createRetaker({ THREE, rules, gunner: () => gunner, disarmer, /* (he backs off: a step gets there) */ step: () => undefined, chance: () => 0, onChange: (what) => heard.push(what) })
  const step = (): void => {
    mine.step(FRAME)
    disarmer.update(FRAME)
    retaker.update(FRAME)
    loose?.update(FRAME)
    loop.step(FRAME)
    target.update(FRAME)
    gunner.update(FRAME, false)
    gunner.avatar.root.rotation.y = 0
    gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
    place.updateMatrixWorld(true)
  }
  const run = (frames: number, each?: (frame: number) => void): void => {
    for (let i = 0; i < frames; i++) {
      step()
      each?.(i)
    }
  }
  const wrists = (): THREE.Vector3[] => ['wristL', 'wristR'].map((id) => target.avatar.mannequin.nodes.get(id)!.getWorldPosition(new THREE.Vector3()))
  run(40)
  return { gunner, mine, target, disarmer, retaker, heard, run, wrists, loose: () => loose }
}
const at = (model: THREE.Object3D): THREE.Vector3 => model.getWorldPosition(new THREE.Vector3())

describe.each([
  { weapon: 'glock_17', sex: 'female' }, { weapon: 'colt_python', sex: 'male' },
] as const)('$weapon in the hands of a body, $sex', ({ weapon, sex }) => {
  const armed = () => {
    const made = scene(weapon, sex)
    made.gunner.act('holster')
    made.run(150)
    expect(made.disarmer.arm(made.target, weapon)).toBe(true)
    made.run(120)
    expect(made.disarmer.phase).toBe('armed')
    return made
  }

  it.each(['hand_right_grave', 'both_arms_grave'])('falls from it to the floor with %s, its arms back with no jump, and it holds none until it is healed', (wound) => {
    const { target, disarmer, run, wrists, loose } = armed()
    let last = at(disarmer.gun!.tool.model), was = wrists(), most = 0, hands = 0
    target.wounds.set(wound)
    run(120, (frame) => {
      const gun = disarmer.gun
      expect(Boolean(gun) !== Boolean(loose()), `one gun, frame ${frame}`).toBe(true)
      const now = gun ? at(gun.tool.model) : at(loose()!.root.children[0]!)
      most = Math.max(most, now.distanceTo(last))
      last = now
      const reached = wrists()
      hands = Math.max(hands, ...reached.map((wrist, i) => wrist.distanceTo(was[i]!)))
      was = reached
    })
    expect(disarmer.gun).toBeNull()
    expect(most, 'the gun, metres in a frame').toBeLessThan(JUMP)
    expect(hands, 'a wrist, metres in a frame').toBeLessThan(HAND_JUMP)
    expect(last.y).toBeLessThan(ON_FLOOR)
    for (let i = 0; i < 60 && disarmer.phase; i++) run(10)
    expect(disarmer.phase).toBeNull()
    expect(disarmer.arm(target, weapon)).toBe(false)
    target.wounds.set('none')
    expect(disarmer.arm(target, weapon)).toBe(true)
    run(60)
    expect(disarmer.reach.gun!.R.positionError).toBeLessThan(ON_GRIP)
  }, 90_000)

  it('shakes in a hurt arm, and is held by the firing hand alone when the other arm cannot', () => {
    const { target, disarmer, run, wrists } = armed()
    const strays = (): number => {
      const way = new THREE.Vector3(), turn = new THREE.Quaternion(), first = new THREE.Vector3()
      let most = 0
      run(150, (frame) => {
        way.set(1, 0, 0).applyQuaternion(disarmer.gun!.tool.model.getWorldQuaternion(turn))
        if (frame === 0) first.copy(way)
        most = Math.max(most, Math.abs(way.x - first.x))
      })
      return most
    }
    run(60)
    const healthy = strays()
    target.wounds.set('arm_right')
    run(60)
    expect(strays()).toBeGreaterThan(healthy + 0.008)
    target.wounds.set('hand_left_grave')
    let was = wrists(), hands = 0
    run(90, () => {
      const now = wrists()
      hands = Math.max(hands, ...now.map((wrist, i) => wrist.distanceTo(was[i]!)))
      was = now
    })
    expect(hands).toBeLessThan(HAND_JUMP)
    expect(disarmer.gun!.tool.single).toBeGreaterThan(0.95)
    expect(disarmer.reach.gun!.R.positionError).toBeLessThan(ON_GRIP)
  }, 90_000)
})

describe('a gun taken from someone', () => {
  it('is seized by no body with an arm that cannot, knocked by one with the other arm, by nobody with neither', () => {
    const { target, disarmer, heard, run } = scene('glock_17', 'male', 2.4)
    target.wounds.set('hand_left_grave')
    expect(disarmer.send(target, 'seize')).toBe(false)
    target.wounds.set('both_arms_grave')
    expect(disarmer.send(target, 'knock')).toBe(false)
    target.wounds.set('arm_right_grave')
    expect(disarmer.send(target, 'knock')).toBe(true)
    let hand: string | undefined
    for (let i = 0; i < 420 && !heard.includes('dropped'); i++) run(1, () => {
      const { strike } = target.avatar.fight
      if (strike) hand = target.avatar.fight.fistOf(strike)?.hand
    })
    expect(heard).toContain('dropped')
    expect(hand).toBe('L')
  }, 60_000)

  it('the player seizes with two arms only, and a hurt one says so', () => {
    const { gunner, mine, target, disarmer, retaker, run } = scene('glock_17', 'male')
    gunner.act('holster')
    run(150)
    expect(disarmer.arm(target, 'glock_17')).toBe(true)
    run(30)
    mine.wound('forearmL', 0.9)
    expect(retaker.send('seize')).toBe('hurt')
    mine.wound('upperArmR', 0.9)
    expect(retaker.send('knock')).toBe('hurt')
    mine.reset()
    expect(retaker.send('seize')).toBe('goes')
  }, 60_000)
})
