import { createMannequinGunner, sharedSolve } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../../src/fx/body-guns'

// Review of 2026-12-31: in the blow with the butt the arm of the grip jerked. Passing where the butt is drawn, the gun almost still, the arm came to the end of a turn and the elbow fell into another posture in
// one frame: 88 mm standing, on the way back, and the forearm 26 degrees from the knee. Both arms of the drawn body are followed frame by frame, in blows one after another as they are struck in the room.
const FRAME = 1 / 60
const DEG = 180 / Math.PI
/** Degrees a joint may turn in a frame, and how much more or less than in the frame before outside the blow itself; metres an elbow may go in a frame. */
const LIMIT = { turn: 25, jump: 20, elbow: 0.08 }
const JOINTS = ['shoulder', 'elbow', 'forearm', 'wrist'] as const
/** How far from the working shoulder somebody is from the knee, metres. */
const REACH = 0.62
const STANDING = [null, [0, 1.6, -0.98], [0, 1.3, -0.98], [0, 1.08, -0.95], null] as const
/** How high from the shoulder, from the knee: the belly and the ribs. */
const KNELT = [null, -0.15, 0.08, null] as const

const solve = sharedSolve((_kind, _input, here, _wanted, apply, settled) => {
  apply(here())
  settled()
})

type Posture = 'standing' | 'on the knee' | 'on the heel'
const scene = (weapon: string, side: 'R' | 'L', sex: 'male' | 'female', posture: Posture, vest: boolean) => {
  const guns = createBodyGuns(), camera = new THREE.PerspectiveCamera()
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
    player: () => ({ pitch: 0, yaw: 0, cameraMode: 'third', running: false, speed: 0, position: [0, 0, 0] }) as never,
    camera,
    side,
    settings: { sex, holster: 'waist', pouch: 'waist', vest, supportGrip: 'wrap', finishes: {} },
    solve,
  })
  gunner.hold(weapon)
  gunner.low = posture === 'on the heel'
  const { root } = gunner.avatar
  const step = (frames = 1): void => {
    for (let i = 0; i < frames; i++) {
      gunner.update(FRAME, false)
      root.rotation.y = Math.PI
      gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: posture !== 'standing', down: false, pitch: 0 })
      root.updateMatrixWorld(true)
      gunner.avatar.eye(camera.position)
    }
  }
  root.rotation.y = Math.PI
  step(posture === 'standing' ? 60 : 200)
  return { gunner, step }
}

const BODIES = Object.keys(LONG_GUNS).flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).flatMap((sex) => (['standing', 'on the knee', 'on the heel'] as const).map((posture) => ({ weapon, side, sex, posture })))))

/** Every body, standing and from the knee, with a plate carrier on or not. */
export const blowArms = (vest: boolean): void => void describe(`the arms in the butt stroke of a long gun, seen from outside${vest ? ', over a plate carrier' : ''}`, () => {
  it.each(BODIES)('$weapon $side $sex, $posture: no joint leaps from one frame to the next', ({ weapon, side, sex, posture }) => {
    const { gunner, step } = scene(weapon, side, sex, posture, vest), { raised, lands, seconds } = LONG_GUNS[weapon]!.butt
    const nodes = (['R', 'L'] as const).flatMap((arm) => JOINTS.map((joint) => gunner.avatar.root.getObjectByName(`${joint}${arm}`)!))
    const elbows = (['R', 'L'] as const).map((arm) => gunner.avatar.root.getObjectByName(`elbow${arm}`)!)
    const turns = nodes.map((node) => node.quaternion.clone()), places = elbows.map((elbow) => elbow.getWorldPosition(new THREE.Vector3()))
    const now = new THREE.Vector3(), shoulder = new THREE.Vector3()
    const points: readonly (readonly [number, number, number] | null)[] = posture === 'standing' ? STANDING : KNELT.map((up) => {
      if (up === null) return null
      gunner.shoulder(shoulder)
      return [0, shoulder.y + up, shoulder.z - Math.sqrt(REACH ** 2 - up ** 2 - shoulder.x ** 2)] as const
    })
    points.forEach((point, blow) => {
      const speeds = nodes.map(() => 0)
      const most = { turn: [0, ''] as [number, string], jump: [0, ''] as [number, string], elbow: [0, ''] as [number, string] }
      const note = (of: keyof typeof most, value: number, name: string, frame: number): void => {
        if (value > most[of][0]) most[of] = [value, `blow ${blow}: ${name}, frame ${frame}`]
      }
      nodes.forEach((node, i) => turns[i]!.copy(node.quaternion))
      elbows.forEach((elbow, i) => elbow.getWorldPosition(places[i]!))
      expect(gunner.whip(point && ((into) => void into.set(...point)))).toBe(true)
      for (let frame = 1; frame <= Math.ceil(seconds / FRAME) + 2; frame++) {
        step()
        const isStriking = frame * FRAME > raised && frame * FRAME <= lands + FRAME * 1.5
        nodes.forEach((node, i) => {
          const speed = turns[i]!.angleTo(node.quaternion) * DEG
          note('turn', speed, node.name, frame)
          if (!isStriking) note('jump', Math.abs(speed - speeds[i]!), node.name, frame)
          speeds[i] = speed
          turns[i]!.copy(node.quaternion)
        })
        elbows.forEach((elbow, i) => {
          note('elbow', elbow.getWorldPosition(now).distanceTo(places[i]!), elbow.name, frame)
          places[i]!.copy(now)
        })
      }
      for (const of of ['turn', 'jump', 'elbow'] as const) expect.soft(most[of][0], `${of}, ${most[of][1]}`).toBeLessThan(LIMIT[of])
      step(40)
    })
    gunner.dispose()
  }, 180_000)
})
