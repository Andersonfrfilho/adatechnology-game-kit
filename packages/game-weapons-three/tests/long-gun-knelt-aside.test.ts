import { createMannequinGunner, sharedSolve } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { gunInBody } from './support/gun-in-body'

// Review of 2027-01-01: from the knee, at somebody off to the working side, how far to the side was taken from between the feet, which are 0.3 to 0.4 m ahead of the shoulders there:
// 0.09 m counted for 35 degrees, the drawn stock went 111 mm into the chest and the support hand came 326 mm off.
vi.setConfig({ testTimeout: 180_000 })

const FRAME = 1 / 60
/** How far from the working shoulder the point struck is (`MANNEQUIN_WHIP.reach`), metres. */
const REACH = 0.62
/** Millimetres: the butt off the point, a hand off the gun, the gun in the body. */
const LIMIT = { butt: 30, hand: 30, body: 15 }

// the pose of the knee is found at once, not over the frames, and once for the bodies of the same measures
const solve = sharedSolve((_kind, _input, here, _wanted, apply, settled) => {
  apply(here())
  settled()
})

const kneeling = (weapon: string, side: 'R' | 'L', sex: 'male' | 'female', onHeel: boolean) => {
  const guns = createBodyGuns(), camera = new THREE.PerspectiveCamera()
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
    player: () => ({ pitch: 0, yaw: 0, cameraMode: 'third', running: false, speed: 0, position: [0, 0, 0] }) as never,
    camera,
    side,
    settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
    solve,
  })
  gunner.hold(weapon)
  gunner.low = onHeel
  const { root } = gunner.avatar
  const step = (): void => {
    gunner.update(FRAME, false)
    root.rotation.y = Math.PI
    gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: true, down: false, pitch: 0 })
    root.updateMatrixWorld(true)
    gunner.avatar.eye(camera.position)
  }
  for (let i = 0; i < 200; i++) step()
  expect(gunner.avatar.kneeling, 'on the knee').not.toBeNull()
  return { gunner, step }
}


/**
 * Past its reach to a side from the heel (`KNELT_ASIDE`) the butt ends short of who is struck, both hands on the gun: the worst of both sexes with a straight stock and with a pistol grip, measured on
 * 2027-01-01, millimetres (412 to 675 before this blow). It only goes down.
 */
const SHORT: { readonly [where in string]?: number } = { 'heel 0.22': 70 }

const BODIES = ['remington_870', 'cbc_pump_military_3_0'].flatMap((weapon) => (['male', 'female'] as const).flatMap((sex) => (['knee', 'heel'] as const).flatMap((on) => [-0.22, -0.15, 0.15, 0.22].map((aside) => ({ weapon, sex, on, aside })))))

describe('the butt stroke of a long gun from the knee, at somebody off to a side', () => {
  it.each(BODIES)('$weapon $sex, on the $on, $aside m to the working side: the butt on the point, both hands on the gun, nothing in the body', ({ weapon, sex, on, aside }) => {
    const ends = Math.ceil(LONG_GUNS[weapon]!.butt.seconds / FRAME), lands = Math.round(LONG_GUNS[weapon]!.butt.lands / FRAME)
    for (const [place, up] of [['belly', -0.15], ['ribs', 0.08]] as const) {
      // each from a body at rest: an arm that ended far off starts the next blow from there
      const { gunner, step } = kneeling(weapon, 'R', sex, on === 'heel')
      const gun = (gunner.gun!.tool as unknown as { parts: Record<string, THREE.Object3D> }).parts.pump!.parent!
      const shoulder = gunner.shoulder(new THREE.Vector3()), at = new THREE.Vector3(aside, shoulder.y + up, shoulder.z - Math.sqrt(REACH ** 2 - up ** 2 - (aside - shoulder.x) ** 2))
      const most = { butt: Infinity, hand: 0, body: 0 }
      expect(gunner.whip((point) => void point.copy(at))).toBe(true)
      for (let i = 0; i <= ends + 2; i++) {
        step()
        most.hand = Math.max(most.hand, gunner.reach!.R.positionError * 1000, gunner.reach!.L.positionError * 1000)
        if (i === lands) most.butt = Math.min(...[0, -0.03, -0.06, -0.09, -0.12].map((y) => gun.localToWorld(new THREE.Vector3(0, y, 0)).distanceTo(at))) * 1000
        if (i % 3 === 0 && i >= 15 && i <= ends - 14) most.body = Math.max(most.body, gunInBody(gunner.avatar.root, gunner.gun!.tool.model).depth * 1000)
      }
      for (const what of ['butt', 'hand', 'body'] as const) expect.soft(most[what], `${place}: ${what}`).toBeLessThan(what === 'butt' ? SHORT[`${on} ${aside}`] ?? LIMIT.butt : LIMIT[what])
      gunner.dispose()
    }
  })
})
