import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { scene } from './support/npc-gun-scene'

// A body hurt while its hands are on a gun that is not its own, and one with a long gun, which no hurt hand lets go of yet (owner, 2026-12-27).
/** The most a gun goes and turns in a frame once nobody pulls it, metres and radians: not more than it is pulled. */
const JUMP = 0.012, TURN = 0.025
const at = (model: THREE.Object3D) => ({ place: model.getWorldPosition(new THREE.Vector3()), turn: model.getWorldQuaternion(new THREE.Quaternion()) })
const watch = (model: () => THREE.Object3D, run: (frames: number, each: () => void) => void, frames: number) => {
  let last = at(model()), far = 0, turned = 0
  run(frames, () => {
    const now = at(model())
    far = Math.max(far, now.place.distanceTo(last.place))
    turned = Math.max(turned, now.turn.angleTo(last.turn))
    last = now
  })
  return { far, turned }
}

it.each(['both_arms_grave', 'hand_left_grave'])('%s while it pulls at the gun of the player: the gun goes back to its aim, it does not jump there', (wound) => {
  const { gunner, target, disarmer, run } = scene('glock_17', 'male')
  const model = () => gunner.gun!.tool.model
  expect(disarmer.send(target, 'seize')).toBe(true)
  for (let i = 0; i < 60 && disarmer.phase !== 'seize'; i++) run(10)
  run(45)
  expect(disarmer.phase).toBe('seize')
  target.wounds.set(wound)
  const { far, turned } = watch(model, run, 60)
  expect(far).toBeLessThan(JUMP)
  expect(turned).toBeLessThan(TURN)
  expect(['leave', null]).toContain(disarmer.phase)
  expect(gunner.gun!.tool.lost).toBe(false)
}, 60_000)

it('the player hurt as it wrests the gun of someone lets go of it: he still has it, at the player', () => {
  const { gunner, mine, target, disarmer, retaker, run } = scene('glock_17', 'male')
  gunner.act('holster')
  run(150)
  expect(disarmer.arm(target, 'glock_17')).toBe(true)
  run(60)
  expect(retaker.send('seize')).toBe('goes')
  for (let i = 0; i < 60 && retaker.phase !== 'seize'; i++) run(5)
  run(40)
  expect(retaker.phase).toBe('seize')
  mine.wound('forearmL', 0.9)
  run(60)
  expect(retaker.phase).toBeNull()
  expect(retaker.pull()).toBe(false)
  expect(disarmer.phase).toBe('armed')
  expect(disarmer.reach.gun!.R.positionError).toBeLessThan(0.02)
}, 60_000)

describe('a long gun', () => {
  // ak_47: the hands of the kit do not work it (no contract), so no wound lets go of it yet
  it('ak_47 is held, come for and wrested with hurt hands as with whole ones', () => {
    const { gunner, mine, target, disarmer, retaker, run } = scene('glock_17', 'male')
    gunner.act('holster')
    run(150)
    target.wounds.set('both_arms_grave')
    expect(disarmer.arm(target, 'ak_47')).toBe(true)
    run(120)
    expect(disarmer.phase).toBe('armed')
    expect(disarmer.gun!.works).toBeFalsy()
    mine.wound('forearmL', 0.9)
    expect(retaker.send('seize')).toBe('goes')
  }, 60_000)

  // the pumps are worked by the hands (`LONG_GUNS`): a wound counts, as for a pistol (owner: the 12 is not used hurt)
  it('remington_870 is not taken up by hurt arms, nor wrested by a hurt hand', () => {
    const { gunner, mine, target, disarmer, retaker, run } = scene('glock_17', 'male')
    gunner.act('holster')
    run(150)
    target.wounds.set('both_arms_grave')
    expect(disarmer.arm(target, 'remington_870')).toBe(false)
    target.wounds.set('none')
    run(60)
    expect(disarmer.arm(target, 'remington_870')).toBe(true)
    run(120)
    expect(disarmer.gun!.works).toBe(true)
    mine.wound('forearmL', 0.9)
    expect(retaker.send('seize')).toBe('hurt')
  }, 60_000)
})
