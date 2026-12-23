import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'

import { createBodyGuns } from '../src/fx/body-guns'

// The hands stay on a handgun wherever the player looks and however they got there: looking down, the support hand was left up to 18 cm off the gun, and looking up it let go at 10 degrees.
const TURNS = 40
const STEPS = 24
const STEP = 1 / 30
const HAND_OFF = 0.035
const MEAN_OFF = 0.008

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

describe('the hands on a handgun at any pitch, in first person', () => {
  it.each([
    ['beretta_92fs', 'wrap', 'R'],
    ['glock_17', 'wrap', 'L'],
    ['beretta_92fs', 'under', 'R'],
    ['glock_17', 'under', 'L'],
  ] as const)('%s, %s, side %s', (weapon, supportGrip, side) => {
    const guns = createBodyGuns()
    const random = seeded(7)
    let pitch = 0
    let aim = 0
    const camera = new THREE.PerspectiveCamera()
    const eye = new THREE.Vector3()
    const gunner = createMannequinGunner({
      THREE,
      guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => aim },
      player: () => ({ pitch, cameraMode: 'first' }) as never,
      camera,
      side,
      settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip, finishes: {} },
    })
    gunner.hold(weapon)
    let total = 0
    for (let turn = 0; turn < TURNS; turn++) {
      const from = [pitch, aim] as const
      const to = [random() * 1.5 - 0.75, random() < 0.5 ? 0 : 1] as const
      for (let i = 0; i < STEPS; i++) {
        const share = Math.min(1, i / 8)
        pitch = from[0] + (to[0] - from[0]) * share
        aim = from[1] + (to[1] - from[1]) * share
        gunner.update(STEP, false)
        gunner.avatar.update(STEP, { speed: 0, running: false, crouch: false, down: false, pitch })
        gunner.avatar.root.updateMatrixWorld(true)
        camera.position.copy(gunner.avatar.eye(eye))
      }
      for (const hand of ['R', 'L'] as const) {
        const off = gunner.reach![hand].positionError
        total += off
        expect(off, `${hand} at ${Math.round((pitch * 180) / Math.PI)} degrees, aim ${aim}, turn ${turn}`).toBeLessThan(HAND_OFF)
      }
    }
    expect(total / TURNS / 2).toBeLessThan(MEAN_OFF)
    gunner.dispose()
  })
})

// Owner, 2026-12-22: "quando eu mexo a pistola a mão está tremendo e quando miro para baixo dedos da mão esquerda atravessam a direita".
const FRAME = 1 / 60
const SWEEP_FRAMES = 420
const SETTLED = 60
/** The most a joint of the arm may change its speed from one frame to the next, metres a frame, while the view turns smoothly: the elbow jumped up to 29 cm. */
const SHAKE = { wrist: 0.0046, elbow: 0.011 } as const
/** The most the support hand may stay twisted on the grip, radians: past it its fingers go through what they close on. */
const TWIST = 0.14

describe('the arms while the view turns smoothly', () => {
  it.each([
    ['beretta_92fs', 'R', 0],
    ['beretta_92fs', 'R', 1],
    ['glock_17', 'L', 0],
  ] as const)('%s, side %s, aim %s: no shake, and the support hand fits the grip', (weapon, side, aim) => {
    const guns = createBodyGuns()
    let pitch = 0
    const camera = new THREE.PerspectiveCamera()
    const eye = new THREE.Vector3()
    const gunner = createMannequinGunner({
      THREE,
      guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => aim },
      player: () => ({ yaw: 0, position: [0, 0, 0], pitch, cameraMode: 'first' }) as never,
      camera,
      side,
      settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
    })
    gunner.hold(weapon)
    const joints = (['wristR', 'wristL', 'elbowR', 'elbowL'] as const).map((id) => ({ id, node: gunner.avatar.mannequin.nodes.get(id)!, last: [] as THREE.Vector3[] }))
    const support = side === 'R' ? 'L' : 'R'
    for (let frame = 0; frame < SWEEP_FRAMES; frame++) {
      pitch = 0.6 * Math.sin(frame * FRAME * 1.6)
      gunner.update(FRAME, false)
      gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch })
      gunner.avatar.root.updateMatrixWorld(true)
      camera.position.copy(gunner.avatar.eye(eye))
      for (const { id, node, last } of joints) {
        last.push(node.getWorldPosition(new THREE.Vector3()).sub(eye))
        if (last.length > 3) last.shift()
        if (frame < SETTLED) continue
        const change = last[2]!.clone().addScaledVector(last[1]!, -2).add(last[0]!).length()
        expect(change, `${id} at frame ${frame}, ${Math.round((pitch * 180) / Math.PI)} degrees`).toBeLessThan(id.startsWith('wrist') ? SHAKE.wrist : SHAKE.elbow)
      }
      if (frame > SETTLED) expect(gunner.reach![support].angleError, `the support hand's twist at frame ${frame}`).toBeLessThan(TWIST)
    }
    gunner.dispose()
  })
})

/** The support hand under the grip, looking from level to the floor: the most it is off it, metres and radians: the wrist at the end of its range (measured on seven guns: 0.06 to 50 degrees down, 0.24 at the worst, past it). */
const UNDER = { off: 0.006, twist: 0.25 } as const
/** Straight down at the feet a shorter arm no longer folds that far: the hand slips down the grip by this much, metres. */
const UNDER_AT_FEET = 0.0115

describe('the support hand under the grip, looking down', () => {
  it.each([
    ['beretta_92fs', 'R', 'male', 0],
    ['beretta_92fs', 'R', 'female', 0],
    ['glock_17', 'L', 'female', 1],
    ['sw_686', 'R', 'female', 0],
    ['sw_model_29', 'R', 'female', 0],
    ['sig_sauer_p226', 'R', 'female', 0],
  ] as const)('%s, side %s, %s, aim %s', (weapon, side, sex, aim) => {
    const guns = createBodyGuns()
    let pitch = 0
    const camera = new THREE.PerspectiveCamera(), eye = new THREE.Vector3()
    const gunner = createMannequinGunner({
      THREE,
      guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => aim },
      player: () => ({ yaw: 0, position: [0, 0, 0], pitch, cameraMode: 'first' }) as never,
      camera,
      side,
      settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'under', finishes: {} },
    })
    gunner.hold(weapon)
    for (let degrees = 0; degrees >= -80; degrees -= 10) {
      pitch = (degrees * Math.PI) / 180
      for (let i = 0; i < 40; i++) {
        gunner.update(FRAME, false)
        gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch })
        gunner.avatar.root.updateMatrixWorld(true)
        camera.position.copy(gunner.avatar.eye(eye))
      }
      const { positionError, angleError } = gunner.reach![side === 'R' ? 'L' : 'R']
      expect(positionError, `off at ${degrees}`).toBeLessThan(degrees <= -80 ? UNDER_AT_FEET : UNDER.off)
      expect(angleError, `twist at ${degrees}`).toBeLessThan(UNDER.twist)
    }
    gunner.dispose()
  })
})

// Owner, 2026-12-22: "em terceira pessoa a arma está mirando para a frente e a mira para o lado".
describe('the gun in the third person', () => {
  it.each([[[1.5, 1.2, -4]], [[-2, 0.4, -6]], [[0.4, 2.4, -9]]] as const)('points at what the crosshair is on, %s', (at) => {
    const guns = createBodyGuns()
    const gunner = createMannequinGunner({
      THREE,
      guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 1 },
      player: () => ({ yaw: 0, position: [0, 0, 0], pitch: 0, cameraMode: 'third' }) as never,
      camera: new THREE.PerspectiveCamera(),
      target: () => at,
      side: 'R',
      settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
    })
    gunner.hold('beretta_92fs')
    for (let i = 0; i < 90; i++) {
      gunner.update(FRAME, false)
      gunner.avatar.root.rotation.y = gunner.heading!.yaw + Math.PI
      gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
      gunner.avatar.root.updateMatrixWorld(true)
    }
    const model = gunner.gun!.tool.model
    const bore = new THREE.Vector3(1, 0, 0).transformDirection(model.matrixWorld)
    const to = new THREE.Vector3(...at).sub(model.getWorldPosition(new THREE.Vector3())).normalize()
    expect((bore.angleTo(to) * 180) / Math.PI).toBeLessThan(2)
    gunner.dispose()
  })
})
