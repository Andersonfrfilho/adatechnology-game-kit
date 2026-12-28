import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { scene } from './support/npc-gun-scene'

// A body about that has a gun and whose hand or arm is hurt (owner, 2026-12-27): the gun falls from a hand that does not hold, shakes in an arm that is hurt, and no hand that cannot takes one.
/** The most a gun goes in a frame of its fall, and a wrist as it leaves it, metres. */
const JUMP = 0.1, HAND_JUMP = 0.12
const ON_FLOOR = 0.08
const ON_GRIP = 0.02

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
