import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'

// Owner, 2026-12-28, walking with the shotgun: "o pé parece deslizar". The body stands bladed to the aim (54 degrees) and its legs went on stepping where it faced, not where it went.
const FRAME = 1 / 60
type Options = Parameters<typeof createMannequinGunner>[0]

type Body = { readonly side?: 'R' | 'L'; readonly sex?: 'male' | 'female'; readonly mode?: 'first' | 'third'; /** The keys of the knee are solved at once, not over the frames: without it the body squats. */ readonly kneels?: boolean }

const gunnerWith = (weapon: string | null, { side = 'R', sex = 'male', mode = 'third', kneels = false }: Body = {}) => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  const at = { yaw: Math.PI, way: 0, speed: 0, crouch: false }
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request: Parameters<typeof guns.create>[0]) => guns.create(request), show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
    player: () => ({ pitch: 0, yaw: at.yaw - Math.PI, cameraMode: mode, running: false, speed: at.speed, position: gunner.avatar.root.position.toArray() }),
    camera,
    side,
    ...(kneels && {
      solve: (_kind: never, _input: never, here: () => never, _wanted: never, apply: (found: never) => void, settled: () => void) => {
        apply(here())
        settled()
      },
    }),
    settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
  } as unknown as Options)
  if (weapon) gunner.hold(weapon)
  const { root } = gunner.avatar
  const step = (): void => {
    root.position.x += Math.sin(at.yaw + at.way) * at.speed * FRAME
    root.position.z += Math.cos(at.yaw + at.way) * at.speed * FRAME
    gunner.update(FRAME, false)
    root.rotation.y = at.yaw
    gunner.avatar.update(FRAME, { speed: at.speed, running: false, crouch: at.crouch, down: false, pitch: 0 })
    root.updateMatrixWorld(true)
    gunner.avatar.eye(camera.position)
    camera.updateMatrixWorld(true)
  }
  const place = (joint: string): THREE.Vector3 => root.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  return { gunner, at, step, place }
}

/** The mean speed over the floor of the foot that moves less in each frame, metres a second, over some strides: on two legs one of them is always to be planted. */
const slidOf = (weapon: string | null, { way = 0, speed = 0, crouch = false, turn = 0 }): number => {
  const { gunner, at, step, place } = gunnerWith(weapon)
  for (let i = 0; i < 40; i++) step()
  Object.assign(at, { way, speed, crouch })
  for (let i = 0; i < 80; i++) step()
  let was = [place('toesL'), place('toesR')], sum = 0
  const frames = 240
  for (let i = 0; i < frames; i++) {
    at.yaw += turn * FRAME
    step()
    const now = [place('toesL'), place('toesR')]
    sum += Math.min(...now.map((p, k) => Math.hypot(p.x - was[k]!.x, p.z - was[k]!.z))) / FRAME
    was = now
  }
  gunner.dispose()
  return sum / frames
}

describe('the feet of a body that walks with a gun', () => {
  // what is left is the gait clip's own (its foot moves as it pushes off): the gun adds nothing to it, whichever way the body goes from its aim
  it.each([
    ['ahead', { speed: 1.3 }, 0],
    ['back', { speed: 0.94, way: Math.PI }, Math.PI],
    ['to the left', { speed: 0.94, way: Math.PI / 2 }, Math.PI],
    ['to the right', { speed: 0.94, way: -Math.PI / 2 }, 0],
    ['aslant', { speed: 1.2, way: Math.PI / 4 }, 0],
    ['ahead, crouched', { speed: 0.8, crouch: true }, 0],
    ['back, crouched', { speed: 0.58, way: Math.PI, crouch: true }, Math.PI],
    ['to the left, crouched', { speed: 0.7, way: Math.PI / 2, crouch: true }, Math.PI],
    ['to the right, crouched', { speed: 0.7, way: -Math.PI / 2, crouch: true }, 0],
  ] as const)('slide no more with a shotgun at the shoulder than the same gait with nothing in the hands: %s', (_, walk, bareWay) => {
    expect(slidOf('remington_870', walk)).toBeLessThan(slidOf(null, { ...walk, way: bareWay }) * 1.15)
  })

  it('walk with a pistol as with nothing in the hands', () => {
    for (const walk of [{ speed: 1.3 }, { speed: 0.8, crouch: true }]) expect(slidOf('glock_17', walk)).toBeCloseTo(slidOf(null, walk), 6)
  })
})

describe('the feet of a body that turns where it stands', () => {
  it.each([
    [null, false],
    [null, true],
    ['glock_17', true],
    ['remington_870', false],
    ['remington_870', true],
  ] as const)('stay on the floor: %s, crouched %s', (weapon, crouch) => {
    expect(slidOf(weapon, { crouch, turn: 1.5 })).toBeLessThan(0.02)
  })
})

/** What rests on the floor is this near the lowest it was, metres. */
const RESTS = 0.004
const RADIANS = 2
const TURNS = [0.8, -0.8, 1.5, -1.5, 2.5, -2.5, 2.5] as const

describe('a body on one knee that turns', () => {
  // Owner, 2026-12-28: "agachado parado, ao virar a câmera, o corpo desliza". On one knee, as the room crouches with a long gun, the knee went 0.45 m over the floor a radian
  it.each([
    ['remington_870', 'R', 'male', false, 'third'],
    ['remington_870', 'R', 'male', true, 'third'],
    ['remington_870', 'L', 'female', false, 'first'],
    ['remington_870', 'L', 'female', true, 'first'],
    ['glock_17', 'R', 'female', false, 'third'],
  ] as const)('%s %s %s, on the heel %s, %s person: the knee and the feet stay on the floor, the gun on the view and in the shoulder', { timeout: 180_000 }, (weapon, side, sex, onHeel, mode) => {
    const { gunner, at, step, place } = gunnerWith(weapon, { side, sex, mode, kneels: true })
    for (let i = 0; i < 40; i++) step()
    const asideOf = (): number => Math.hypot(place('pelvis').x, place('pelvis').z)
    const stood = asideOf()
    at.crouch = true
    gunner.low = onHeel
    for (let i = 0; i < 160; i++) step()
    expect(gunner.avatar.kneeling).toBe(onHeel ? 'seated' : 'held')
    const hands = (): number => Math.max(gunner.reach!.R.positionError, gunner.reach!.L.positionError)
    const gun = gunner.gun!.tool.model
    const muzzle = (): number => {
      const way = new THREE.Vector3(0, 0, 1).applyQuaternion(gun.getWorldQuaternion(new THREE.Quaternion()))
      return Math.atan2(way.x, way.z) - at.yaw
    }
    const butt = (): number => gun.getWorldPosition(new THREE.Vector3()).distanceTo(place(`shoulder${side}`))
    const before = { hands: hands(), muzzle: muzzle(), butt: butt() }
    const joints = [`knee${side}`, 'toesL', 'toesR'], rests = joints.map((id) => place(id).y)
    for (const turn of TURNS) {
      const seen = { dragged: [0, 0, 0], hands: 0, muzzle: 0, butt: 0, fastest: 0, steps: 0 }
      const up = [false, false, false], turning = Math.round(RADIANS / Math.abs(turn) / FRAME)
      let was = joints.map(place)
      for (let i = 0; i < turning + 40; i++) {
        if (i < turning) at.yaw += turn * FRAME
        step()
        const now = joints.map(place)
        now.forEach((p, k) => {
          const went = Math.hypot(p.x - was[k]!.x, p.z - was[k]!.z), isUp = p.y > rests[k]! + RESTS
          if (!isUp && !up[k]) seen.dragged[k]! += went
          if (isUp && !up[k]) seen.steps++
          seen.fastest = Math.max(seen.fastest, went / FRAME)
          up[k] = isUp
        })
        was = now
        const off = muzzle() - before.muzzle
        seen.hands = Math.max(seen.hands, hands() - before.hands)
        seen.muzzle = Math.max(seen.muzzle, Math.abs(off - 2 * Math.PI * Math.round(off / (2 * Math.PI))))
        seen.butt = Math.max(seen.butt, Math.abs(butt() - before.butt))
      }
      seen.dragged.forEach((metres, k) => expect.soft(metres / RADIANS, `${['the knee', 'the left foot', 'the right foot'][k]} at ${turn} rad/s`).toBeLessThan(0.01))
      expect.soft(seen.steps, `steps at ${turn}`).toBeGreaterThanOrEqual(3)
      // the toes behind are half a metre from the knee they go round
      expect.soft(seen.fastest, `the quickest foot at ${turn}`).toBeLessThan(6)
      expect.soft(seen.hands, `a hand off the gun at ${turn}`).toBeLessThan(0.005)
      expect.soft(seen.muzzle, `the gun off the view at ${turn}`).toBeLessThan(0.02)
      expect.soft(seen.butt, `the butt off the shoulder at ${turn}`).toBeLessThan(0.01)
    }
    // up again: it turned about its knee, not about its place, and steps back to that
    at.crouch = false
    let was = place('pelvis'), fastest = 0
    for (let i = 0; i < 170; i++) {
      step()
      const now = place('pelvis')
      fastest = Math.max(fastest, Math.hypot(now.x - was.x, now.z - was.z) / FRAME)
      was = now
    }
    expect.soft(fastest, 'the hips on the way up').toBeLessThan(2)
    expect.soft(Math.abs(asideOf() - stood), 'back at its place').toBeLessThan(0.01)
    gunner.dispose()
  })
})
