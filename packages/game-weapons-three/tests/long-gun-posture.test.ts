import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { sightLineOf } from '../src/models/sight-line'
import { scene } from './support/long-gun-scene'

// A person drawn whole for some 700 frames a case: 24 to 35 s on the CI machine.
vi.setConfig({ testTimeout: 90_000 })

// Owner, 2026-12-25: the 12 gauge in the new mannequin, the stock in the shoulder, the cheek on it and the support arm bent under it.
const cases = Object.keys(LONG_GUNS).flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).map((sex) => ({ weapon, side, sex }))))

/** How much the support elbow is bent at the least, degrees, 0 a straight arm: a choice of this kit (the sources say "bent, under the gun", with no number), just under what the shorter body reaches. */
const ELBOW_BENT = 35
/** How far the support elbow hangs under the line from its shoulder to its wrist, metres. */
const ELBOW_UNDER = 0.05
/** How far the working eye may be from the line of the sights with the cheek on the comb, metres: it looks over the bead by `LONG_GUN_STANCE.eyeAbove`, and the breath. */
const EYE_ON_LINE = 0.012

describe('a shotgun in the shoulder: the support arm bent under it and the eye at the sights', () => {
  const parts = [{ id: 'weapon_light', mount: 'rail_bottom' }, { id: 'red_dot', mount: 'rail_top' }]
  const bodies = cases.flatMap((body) => (['third', 'first'] as const).flatMap((view) => [false, true].map((worn) => ({ ...body, view, worn }))))
  it.each(bodies)('$weapon $side $sex, $view person, light and dot $worn', ({ weapon, side, sex, view, worn }) => {
    const { gunner, step, joint, part, support, aim } = scene(weapon, side, view, sex)
    if (worn) {
      gunner.fitted(parts as never)
      step(30)
    }
    const root = part('pump').parent!
    const line = sightLineOf(THREE, { root, parts: (gunner.gun!.tool as unknown as { parts: object }).parts } as never)
    for (const pitch of [0, 0.35, -0.35]) {
      aim(pitch)
      step(60)
      const shoulder = joint(`shoulder${support}`), elbow = joint(`elbow${support}`), wrist = joint(`wrist${support}`)
      const bent = 180 - (shoulder.clone().sub(elbow).angleTo(wrist.clone().sub(elbow)) * 180) / Math.PI
      expect(bent, `the support elbow at ${pitch}`).toBeGreaterThan(ELBOW_BENT)
      expect((shoulder.y + wrist.y) / 2 - elbow.y, `the elbow under the arm at ${pitch}`).toBeGreaterThan(ELBOW_UNDER)
      // from its own eyes the head comes to the sights only as they are aimed (`long-gun-in-body.test.ts`)
      if (view === 'first') continue
      const from = root.localToWorld(new THREE.Vector3(0, line.front.y, line.front.z)), way = root.localToWorld(new THREE.Vector3(1, line.front.y, line.front.z)).sub(from).normalize()
      const eye = joint(`eye${side}`).sub(from)
      expect(eye.addScaledVector(way, -eye.dot(way)).length(), `the eye off the sights at ${pitch}`).toBeLessThan(EYE_ON_LINE)
    }
    gunner.dispose()
  })
})

/**
 * The head over the comb, degrees: tipped on its side and turned off the barrel. The sources give no number ("held level, not tipped to the side, and forward": NRA Women, "Fixing Fundamentals: Head
 * Position for Any Firearm Platform"); these are this kit's.
 */
const HEAD_TIPPED = 15
const HEAD_OFF_BARREL = 30
/** The rise of the shoulder the butt is in, degrees of the clavicle: a shoulder up at the ear is the gun held too low for the head. */
const SHOULDER_UP = 17

describe('a shotgun in the shoulder: the gun comes up to the head, the head does not lie down on it', () => {
  it.each(cases)('$weapon $side $sex: standing, walking, on the knee, on the heel and walking crouched', ({ weapon, side, sex }) => {
    const { gunner, step, part, aim, goes } = scene(weapon, side, 'third', sex)
    const turned = (id: string): THREE.Quaternion => gunner.avatar.root.getObjectByName(id)!.getWorldQuaternion(new THREE.Quaternion())
    const degrees = (sine: number): number => (Math.asin(sine) * 180) / Math.PI
    const look = (what: string): void => {
      const head = turned('head')
      const tipped = degrees(new THREE.Vector3(1, 0, 0).applyQuaternion(head).y)
      const way = new THREE.Vector3(1, 0, 0).applyQuaternion(part('pump').parent!.getWorldQuaternion(new THREE.Quaternion()))
      expect(Math.abs(tipped), `the head tipped on its side, ${what}`).toBeLessThan(HEAD_TIPPED)
      expect((new THREE.Vector3(0, 0, 1).applyQuaternion(head).angleTo(way) * 180) / Math.PI, `the face off the barrel, ${what}`).toBeLessThan(HEAD_OFF_BARREL)
      const clavicle = new THREE.Vector3(side === 'R' ? -1 : 1, 0, 0).applyQuaternion(turned('thoracic').invert().multiply(turned(`clavicle${side}`)))
      expect(degrees(clavicle.y), `the shoulder up, ${what}`).toBeLessThan(SHOULDER_UP)
    }
    const lookOn = (what: string): void => {
      for (let i = 0; i < 5; i++) {
        step(9)
        look(what)
      }
    }
    for (const pitch of [0, 0.35, -0.35]) {
      aim(pitch)
      step(60)
      look(`standing, aimed ${pitch}`)
    }
    aim(0)
    goes.speed = 1.4
    step(40)
    lookOn('walking')
    Object.assign(goes, { speed: 0, crouch: true })
    step(110)
    look('on the knee')
    gunner.low = true
    step(90)
    look('on the heel')
    gunner.low = false
    goes.speed = 0.8
    step(100)
    lookOn('walking crouched')
    gunner.dispose()
  })
})
