import { createWoundCapabilities } from '@adatechnology/game-characters'
import { createMannequinGunner, handsUseOf } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'

// A handgun in hurt arms (owner, 2026-12-27): the gun of a hurt arm shakes, the eyes do not; an arm that cannot leaves it to the other hand alone, and healed it is back on it.
const FRAME = 1 / 60
/** How far a hand holding it may be off its grip, metres. */
const ON_GRIP = 0.02
/** The most a wrist goes in a frame, metres, and the gun turns, radians: a hand that is moved, never put. */
const HAND_JUMP = 0.12, GUN_TURNS = 0.06
const CASES = [
  { weapon: 'glock_17', sex: 'male', mode: 'first', side: 'R' },
  { weapon: 'glock_17', sex: 'female', mode: 'third', side: 'L' },
  { weapon: 'colt_python', sex: 'female', mode: 'first', side: 'R' },
  { weapon: 'colt_python', sex: 'male', mode: 'third', side: 'R' },
] as const

const scene = ({ weapon, sex, mode, side }: (typeof CASES)[number]) => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, handguns: guns.handguns, aim: () => 0 },
    player: () => ({ yaw: 0, position: [0, 0, 0], pitch: 0, cameraMode: mode }) as never,
    camera,
    side,
    settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
    solve: (_kind, _input, here, _wanted, apply, settled) => {
      apply(here())
      settled()
    },
  })
  gunner.hold(weapon)
  const wounds = createWoundCapabilities()
  gunner.avatar.setWounds(wounds.capabilities)
  gunner.hands = handsUseOf(wounds.capabilities)
  const { root, mannequin } = gunner.avatar
  root.rotation.y = Math.PI
  const point = new THREE.Vector3(), turn = new THREE.Quaternion(), last = new THREE.Quaternion()
  const wrists = new Map((['L', 'R'] as const).map((id) => [id, new THREE.Vector3()]))
  const other = side === 'R' ? 'L' : 'R'
  /** Runs `frames`: the most a wrist went and the gun turned in one, how far the barrel strayed from straight ahead and the eyes from where they were. */
  const play = (frames: number) => {
    const most = { wrist: 0, turned: 0, strays: 0, eyes: 0 }
    const eyes: THREE.Vector3[] = []
    for (let i = 0; i < frames; i++) {
      wounds.step(FRAME)
      gunner.update(FRAME, false)
      gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
      root.updateMatrixWorld(true)
      gunner.avatar.viewEye(camera.position)
      eyes.push(camera.position.clone())
      const { model } = gunner.gun!.tool
      model.getWorldQuaternion(turn)
      for (const [id, was] of wrists) {
        mannequin.nodes.get(`wrist${id}`)!.getWorldPosition(point)
        if (i > 0) most.wrist = Math.max(most.wrist, point.distanceTo(was))
        was.copy(point)
      }
      if (i > 0) most.turned = Math.max(most.turned, turn.angleTo(last))
      last.copy(turn)
      most.strays = Math.max(most.strays, point.set(1, 0, 0).applyQuaternion(turn).angleTo(new THREE.Vector3(0, 0, -1)))
      most.eyes = Math.max(most.eyes, eyes[0]!.distanceTo(eyes[i]!))
    }
    return most
  }
  play(60)
  const upper = (at: 'L' | 'R') => `upperArm${at}` as const, fore = (at: 'L' | 'R') => `forearm${at}` as const
  return { gunner, wounds, play, side, other, upper, fore } as const
}

describe.each(CASES)('$weapon, $sex, $mode person, in the $side hand', (asked) => {
  it('shakes with a hurt arm, more with a grave one, the eyes still; and is steady again once healed', () => {
    const { gunner, wounds, play, side, upper } = scene(asked)
    const healthy = play(180)
    const shaking = [0.4, 0.9].map((severity) => {
      wounds.reset()
      wounds.wound(upper(side), severity)
      play(60)
      const now = play(180)
      expect(gunner.reach![side].positionError, 'the hand on its grip').toBeLessThan(ON_GRIP)
      expect(now.turned, 'the gun, in a frame').toBeLessThan(GUN_TURNS)
      expect(now.eyes, 'the eyes').toBeLessThanOrEqual(healthy.eyes + 1e-3)
      return now.strays
    })
    expect(shaking[0]).toBeGreaterThan(healthy.strays + 0.01)
    expect(shaking[1]).toBeGreaterThan(shaking[0]!)
    wounds.reset()
    play(120)
    expect(play(120).strays).toBeLessThan(healthy.strays + 1e-3)
    gunner.dispose()
  }, 90_000)

  it('is held weaker by a light wound, and by the firing hand alone while the other arm cannot, which leaves it and comes back with no jump; it is not reloaded meanwhile', () => {
    const { gunner, wounds, play, side, other, fore } = scene(asked)
    expect(gunner.gun!.tool.single).toBeLessThan(0.5)
    expect(gunner.grip).toMatchObject({ hands: 2, strength: 1 })
    // a light wound only weakens the grip
    wounds.wound(fore(side), 0.4)
    play(30)
    expect(gunner.grip.hands).toBe(2)
    expect(gunner.grip.strength).toBeLessThan(1)
    expect(gunner.gun!.tool.lost).toBe(false)
    wounds.reset()
    wounds.wound(fore(other), 0.9)
    expect(play(90).wrist, 'the hand that leaves').toBeLessThan(HAND_JUMP)
    expect(gunner.gun!.tool.single).toBeGreaterThan(0.95)
    expect(gunner.gun!.tool.lost).toBe(false)
    expect(gunner.grip).toMatchObject({ hands: 1, strength: 1 })
    expect(gunner.reach![side].positionError).toBeLessThan(ON_GRIP)
    expect(gunner.act('reload')).toBe(false)
    wounds.reset()
    expect(play(90).wrist, 'the hand that comes back').toBeLessThan(HAND_JUMP)
    expect(gunner.gun!.tool.single).toBeLessThan(0.05)
    expect(gunner.act('reload')).toBe(true)
    play(240)
    // hurt in the middle of it: the hand ends what it is at, then leaves
    expect(gunner.act('reload')).toBe(true)
    play(50)
    wounds.wound(fore(other), 0.9)
    expect(play(300).wrist).toBeLessThan(HAND_JUMP)
    expect(gunner.gun!.tool.action).toBeNull()
    expect(gunner.gun!.tool.single).toBeGreaterThan(0.95)
    gunner.dispose()
  }, 90_000)
})
