import { skeleton as pure } from '@adatechnology/game-characters'
import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { REVOLVERS } from './support/revolvers'

// Owner, 2026-12-23, with three photos: "o agachado de quando estamos com arma deve ser diferente": a knee on the floor, the other foot flat ahead.
const FRAME = 1 / 60
/** The hands are no farther from the grip than standing at the same view, plus this, metres. */
const WORSE = 0.009
const VIEWS = [[0, 0], [0, 1], [0.6, 0], [0.6, 1], [-0.6, 0], [-0.6, 1]] as const
/** A joint of the legs moves no farther than this in a frame, metres: 7 m/s. */
const JUMP = 0.115
/** The hand going to the ankle: 5 m/s at most, and on the gun all the way, metres. */
const HAND_JUMP = 5 / 60
const HAND_OFF = 0.012
/** What rests on the floor stays where it is as the body sits, metres. */
const SLID = 0.02
/** Everything touches within this of the floor, and nothing goes under it, metres. */
const FLOOR = 0.012

const rig = (weapon: string, side: 'R' | 'L', sex: 'male' | 'female', second = '', holster: 'waist' | 'ankle' = 'waist') => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  const eye = new THREE.Vector3()
  const view = { pitch: 0, aim: 0 }
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, handguns: guns.handguns, aim: () => view.aim },
    player: () => ({ yaw: 0, position: [0, 0, 0], pitch: view.pitch, cameraMode: 'first' }) as never,
    camera,
    side,
    settings: { sex, holster, pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
    solve: (_kind, _input, here, _wanted, apply, settled) => {
      apply(here())
      settled()
    },
  })
  gunner.hold(weapon)
  if (second) gunner.pair(second)
  const { nodes } = gunner.avatar.mannequin
  const at = (id: string): THREE.Vector3 => nodes.get(id)!.getWorldPosition(new THREE.Vector3())
  const step = (crouch: boolean, speed = 0): void => {
    gunner.update(FRAME, false)
    gunner.avatar.update(FRAME, { speed, running: false, crouch, down: false, pitch: view.pitch })
    gunner.avatar.root.updateMatrixWorld(true)
    camera.position.copy(gunner.avatar.eye(eye))
  }
  const hands = (): number => Math.max(gunner.reach!.R.positionError, gunner.reach!.L.positionError)
  return { gunner, view, at, step, hands }
}
const LEGS = ['pelvis', 'kneeR', 'kneeL', 'ankleR', 'ankleL'] as const

// each test makes a whole body with its gun and walks it through seconds of frames: 13 s here, up to 31 s on the CI
vi.setConfig({ testTimeout: 120_000 })
// vitest's worker answers its host between two bodies: a minute without it is an error of the run
afterEach(() => new Promise<void>((done) => setTimeout(done)))

describe('crouched with a pistol', () => {
  it.each([
    ['glock_17', 'R', 'male', ''],
    ['beretta_92fs', 'L', 'female', ''],
    ['colt_m1911', 'R', 'female', ''],
    ['glock_17', 'R', 'male', 'beretta_92fs'],
    ...REVOLVERS.map((id) => [id, 'R', 'male', ''] as const),
  ] as const)('%s, side %s, %s %s: the knee of the gun on the floor, the other foot ahead, the hands on the gun', (weapon, side, sex, second) => {
    const { gunner, view, at, step, hands } = rig(weapon, side, sex, second)
    const front = side === 'R' ? 'L' : 'R'
    const last = new Map<string, THREE.Vector3>()
    const play = (frames: number, crouch: boolean, what: string, speed = 0): void => {
      for (let i = 0; i < frames; i++) {
        step(crouch, speed)
        for (const id of LEGS) {
          const now = at(id)
          expect(now.toArray().every(Number.isFinite), `${id} ${what} ${i}`).toBe(true)
          if (last.has(id)) expect(now.distanceTo(last.get(id)!), `${id} ${what} ${i}`).toBeLessThan(JUMP)
          last.set(id, now)
        }
      }
    }
    play(40, false, 'standing')
    const stood = at('eyeL').y
    const aimed = (crouch: boolean): readonly number[] => {
      const off = VIEWS.map(([pitch, aim]) => {
        Object.assign(view, { pitch, aim })
        play(40, crouch, `at ${pitch}, aim ${aim}`)
        return hands()
      })
      Object.assign(view, { pitch: 0, aim: 0 })
      play(30, crouch, 'level again')
      return off
    }
    const standing = aimed(false)
    const isAsStanding = (off: readonly number[], what: string): void => off.forEach((one, index) => expect(one, `the hands ${what} at ${VIEWS[index]!.join(', aim ')}`).toBeLessThan(standing[index]! + WORSE))
    play(90, true, 'going down')
    const knee = at(`knee${side}`), other = at(`knee${front}`), foot = at(`ankle${front}`)
    expect(knee.y).toBeLessThan(0.08)
    expect(foot.y).toBeLessThan(0.1)
    const thigh = at(`hip${front}`).sub(other), shank = foot.clone().sub(other)
    expect(THREE.MathUtils.radToDeg(thigh.angleTo(shank))).toBeGreaterThan(75)
    expect(THREE.MathUtils.radToDeg(thigh.angleTo(shank))).toBeLessThan(105)
    const kneeling = at('eyeL').y
    expect(stood - kneeling).toBeGreaterThan(0.35)
    isAsStanding(aimed(true), 'on the knee')
    gunner.low = true
    const planted = at(`ankle${front}`), down = at(`knee${side}`)
    play(90, true, 'sitting')
    expect(at(`ankle${front}`).distanceTo(planted), 'the front foot stays').toBeLessThan(SLID)
    expect(at(`knee${side}`).distanceTo(down), 'the knee stays').toBeLessThan(SLID)
    expect(at('eyeL').y).toBeLessThan(kneeling - 0.02)
    isAsStanding(aimed(true), 'on the heel')
    play(150, false, 'getting up')
    expect(at('eyeL').y).toBeCloseTo(stood, 1)
    gunner.low = false
    play(80, true, 'down again')
    play(40, true, 'walking crouched', 0.8)
    expect(gunner.avatar.kneeling).toBeNull()
    play(60, true, 'stopped')
    expect(gunner.avatar.kneeling).toBe('held')
    gunner.dispose()
  })

  it.each([
    ['makarov_pm', 'R', 'male'],
    ['glock_19', 'L', 'female'],
  ] as const)('%s, side %s, %s: kneels to its ankle for the gun and stands up again', (weapon, side, sex) => {
    const { gunner, at, step } = rig(weapon, side, sex, '', 'ankle')
    expect(gunner.carried[0]!.holster).toBe('ankle')
    for (let i = 0; i < 30; i++) step(false)
    const stood = at('eyeL').y
    for (const isPutAway of [true, false]) {
      expect(gunner.toggle('main')).toBe(true)
      let wasAtAnkle = false
      let last = at(`wrist${side}`)
      for (let i = 0; i < 230; i++) {
        step(false)
        const wrist = at(`wrist${side}`)
        expect(wrist.distanceTo(last), `the hand at ${i}`).toBeLessThan(HAND_JUMP)
        expect(gunner.reach![side].positionError, `the hand off the gun at ${i}`).toBeLessThan(HAND_OFF)
        last = wrist
        if (gunner.avatar.kneeling === 'bowed') wasAtAnkle = true
      }
      expect(wasAtAnkle).toBe(true)
      expect(gunner.rooted).toBe(false)
      expect(gunner.gun!.tool.holstered).toBe(isPutAway)
      expect(at('eyeL').y).toBeCloseTo(stood, 1)
    }
    gunner.dispose()
  })

  it('a full-size gun is not carried on the ankle', () => {
    const { gunner } = rig('beretta_92fs', 'R', 'male', '', 'ankle')
    expect(gunner.carried[0]!.holster).toBe('waist')
    gunner.dispose()
  })

  it('bare hands crouch as before', () => {
    const { gunner, step } = rig('glock_17', 'R', 'male')
    for (let i = 0; i < 40; i++) step(false)
    gunner.toggle('main')
    for (let i = 0; i < 120; i++) step(false)
    for (let i = 0; i < 90; i++) step(true)
    expect(gunner.avatar.kneeling).toBeNull()
    gunner.dispose()
  })

  it('nothing of the kneeling body is under the floor or over it', () => {
    const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ sex: 'female', stature: 1.62, age: 30, build: 1, muscularity: 'medium' }))
    const ground = pure.ground.groundOf(skeleton)
    for (const id of ['aim_kneel', 'aim_kneel_m', 'aim_kneel_seated', 'aim_kneel_seated_m'] as const) {
      const { posed, met } = ground.posture(id)
      expect(met, id).toBe(true)
      expect(Math.abs(pure.ground.lowestOf(ground.volume, posed)), id).toBeLessThan(FLOOR)
    }
  })
})
