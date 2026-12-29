import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { gunInBody } from './support/gun-in-body'

// Spec 032, T1c: from the knee the blow with the butt was still the old one, the arms alone: the butt 12 to 31 cm off who is struck and the hand 65 to 111 mm off the grip. It is the blow of the whole body,
// with the trunk doing what the legs cannot.
const FRAME = 1 / 60
/** How far from the working shoulder the point struck is (`MANNEQUIN_WHIP.reach`), metres. */
const REACH = 0.62
const LIMIT = { butt: 0.03, hand: 0.03, body: 15, turn: 35 }
/**
 * Still open, only to go down: on the knee and not on the heel the wrist of the grip does not get round to where the blow has the gun (measured up to 70 mm, the worst the woman's; the arm is solved from
 * where it was, and stays on the wrong side of it), and on the heel the butt brushes the chest at the height of the ribs (20 mm).
 */
const OPEN = { hand: 0.072, body: 21 }

const kneeling = (weapon: string, side: 'R' | 'L', sex: 'male' | 'female', onHeel: boolean) => {
  const guns = createBodyGuns(), camera = new THREE.PerspectiveCamera()
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
    player: () => ({ pitch: 0, yaw: 0, cameraMode: 'third', running: false, speed: 0, position: [0, 0, 0] }) as never,
    camera,
    side,
    settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
    // the pose of the knee is found at once, not over the frames
    solve: ((_kernel: never, _input: never, here: () => never, _with: never, apply: (found: never) => void, settled: () => void) => {
      apply(here())
      settled()
    }) as never,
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

const BODIES = Object.keys(LONG_GUNS).flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).flatMap((sex) => [false, true].map((onHeel) => ({ weapon, side, sex, onHeel })))))

describe('the butt stroke of a long gun from the knee', () => {
  it.each(BODIES)('$weapon $side $sex, on the heel $onHeel: the trunk goes round, the butt lands on the point, both hands on the gun, nothing in the body', ({ weapon, side, sex, onHeel }) => {
    const { gunner, step } = kneeling(weapon, side, sex, onHeel)
    const joint = (id: string): THREE.Vector3 => gunner.avatar.root.getObjectByName(id)!.getWorldPosition(new THREE.Vector3())
    const round = (): number => {
      const across = joint(`shoulder${side === 'R' ? 'L' : 'R'}`).sub(joint(`shoulder${side}`))
      return (Math.atan2(across.z, Math.abs(across.x)) * 180) / Math.PI
    }
    const gun = (gunner.gun!.tool as unknown as { parts: Record<string, THREE.Object3D> }).parts.pump!.parent!
    const lands = Math.round(LONG_GUNS[weapon]!.butt.lands / FRAME), ends = Math.ceil(LONG_GUNS[weapon]!.butt.seconds / FRAME)
    // the belly of who stands there, and the ribs over it
    for (const [place, up] of [['belly', -0.15], ['ribs', 0.08]] as const) {
      const shoulder = gunner.shoulder(new THREE.Vector3())
      const at = new THREE.Vector3(0, shoulder.y + up, shoulder.z - Math.sqrt(REACH ** 2 - up ** 2 - shoulder.x ** 2)), knee = joint(`knee${side}`)
      expect(gunner.whip((point) => void point.copy(at))).toBe(true)
      let off = Infinity, hand = 0, deepest = 0, part = '', slid = 0
      const turns: number[] = []
      for (let i = 0; i <= ends + 2; i++) {
        step()
        turns.push(round())
        hand = Math.max(hand, gunner.reach!.R.positionError, gunner.reach!.L.positionError)
        slid = Math.max(slid, joint(`knee${side}`).distanceTo(knee))
        if (i === lands) off = Math.min(...[0, -0.03, -0.06, -0.09, -0.12].map((y) => gun.localToWorld(new THREE.Vector3(0, y, 0)).distanceTo(at)))
        // out of the pocket and back into it the butt passes the arm (`long-gun-in-body.test.ts` holds that)
        if (i % 3 !== 0 || i < 15 || i > ends - 14) continue
        const found = gunInBody(gunner.avatar.root, gunner.gun!.tool.model)
        if (found.depth > deepest) [deepest, part] = [found.depth, `${found.part} at ${i}`]
      }
      expect.soft(off, `${place}: the butt off the point`).toBeLessThan(LIMIT.butt)
      expect.soft(hand, `${place}: a hand off the gun`).toBeLessThan(onHeel ? LIMIT.hand : OPEN.hand)
      expect.soft(deepest * 1000, `${place}: ${part}`).toBeLessThan(onHeel && place === 'ribs' ? OPEN.body : LIMIT.body)
      expect.soft(slid, `${place}: the knee stays`).toBeLessThan(0.1)
      expect.soft(Math.max(...turns) - Math.min(...turns), `${place}: the shoulders go round`).toBeGreaterThan(LIMIT.turn)
      for (let i = 0; i < 30; i++) step()
    }
    gunner.dispose()
  })
})
