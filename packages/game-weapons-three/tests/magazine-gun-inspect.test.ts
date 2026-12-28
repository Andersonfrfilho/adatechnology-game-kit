import { AUTOMATIC_GUNS, SUBMACHINE_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { LONG_GUN_TIMES } from '../src/fx/long-gun-handling'
import { worksByMagazine } from '../src/fx/magazine-gun-actions'
import { buildWeaponModelById } from '../src/models'
import { gunInBody } from './support/gun-in-body'
import { gripsGun, handOnGun } from './support/hand-on-gun'
import { scene } from './support/long-gun-scene'

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

// spec 033: a gun fed by magazines is looked over on both sides, in both hands. Every gun the hands work falls in here.
const GUNS = [...Object.keys(SUBMACHINE_GUNS), ...Object.keys(AUTOMATIC_GUNS)].filter((id) => worksByMagazine(buildWeaponModelById(THREE, id, { worn: 'separate' })!))
const cases = GUNS.flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => ([['third', 'male'], ['third', 'female'], ['first', 'male']] as const).map(([view, sex]) => ({ weapon, side, view, sex }))))

/** No hand changes its place in this gesture: it is looked at all the way, every this many frames. */
const EVERY = 10
/** An elbow is never over its shoulder, and a hand is on its place, metres. */
const ELBOW_MOST = 0
const OFF_MOST = 0.012
/** The side shown faces the eyes: the cosine between the way out of it and the way to the eye, so what is on it is seen from 30 degrees over its plane or more; the wrist round a pistol grip turns no farther with its own side up. */
const FACES = 0.5
/** Seen from outside the hands stay under the mouth, metres under the eyes; from its own eyes, clear of the line to what is shown. */
const UNDER_EYES = 0.1
const OFF_THE_LINE = 0.04

describe('looking over a gun fed by magazines', () => {
  it.each(cases)('$weapon $side $view $sex: both hands hold it all the way, each side is shown under the face, and it goes back', ({ weapon, side, view, sex }) => {
    const { gunner, step, joint, model, part } = scene(weapon, side, view, sex)
    step(60)
    const body = gunner.avatar.root, eye = new THREE.Vector3()
    const turned = (): THREE.Quaternion => model().getWorldQuaternion(new THREE.Quaternion())
    const held = turned(), was = model().getWorldPosition(new THREE.Vector3())
    const T = LONG_GUN_TIMES.inspect, frames = Math.ceil(T.seconds * 60)
    /** The right of the gun first, where it ejects, and then the left. */
    const looks = [[Math.round((T.first + T.hold) * 30), 1], [Math.round((T.second + T.leave) * 30), -1]] as const
    expect(gunner.act('inspect')).toBe(true)
    const loose: string[] = [], shown: number[] = [], sight = new THREE.Line3(), near = new THREE.Vector3()
    let covers = Infinity, worst = 0, raised = -Infinity, high = -Infinity, inHead = 0
    for (let i = 1; i <= frames; i++) {
      step(1)
      for (const hand of ['R', 'L'] as const) {
        worst = Math.max(worst, gunner.reach![hand].positionError)
        raised = Math.max(raised, joint(`elbow${hand}`).y - joint(`shoulder${hand}`).y)
        if (process.env.SAY && joint(`elbow${hand}`).y > joint(`shoulder${hand}`).y) console.log(weapon, side, view, sex, 'elbow', i, hand)
      }
      const look = looks.find(([at]) => at === i)
      if (look) {
        gunner.avatar.eye(eye)
        const [, way] = look, at = model().localToWorld(new THREE.Vector3(0.35, 0, way * 0.02))
        shown.push(new THREE.Vector3(0, 0, way).transformDirection(model().matrixWorld).dot(eye.clone().sub(at).normalize()))
        sight.set(eye, at)
        for (const hand of ['R', 'L']) for (const digit of ['elbow', 'wrist', 'indexPIP', 'middlePIP', 'littlePIP', 'thumbIP']) {
          const place = joint(`${digit}${hand}`)
          high = Math.max(high, place.y - eye.y)
          covers = Math.min(covers, sight.closestPointToPoint(place, true, near).distanceTo(place))
        }
      }
      if (i % EVERY) continue
      const found = gunInBody(body, model(), /^(skin:neck|cranium)/)
      inHead = Math.max(inHead, found.depth)
      for (const hand of ['R', 'L'] as const) {
        const grips = gripsGun(handOnGun(body, hand, model(), part('trigger')))
        if (!grips.holds) loose.push(`${(i / 60).toFixed(2)}s ${hand} ${grips.said}`)
      }
    }
    step(20)
    expect(loose, 'a hand not holding it, or in it (mm from the skin to the gun; ! in it)').toEqual([])
    expect(worst, 'metres a hand is off the gun').toBeLessThan(OFF_MOST)
    expect(raised, 'an elbow over its shoulder, metres').toBeLessThan(ELBOW_MOST)
    for (const facing of shown) expect(facing, `each side turned to the eyes: ${shown.map((one) => one.toFixed(2)).join(' ')}`).toBeGreaterThan(FACES)
    if (view === 'third') expect(high, 'a hand before the face, metres over the eyes').toBeLessThan(-UNDER_EYES)
    expect(covers, 'a hand over what is shown, metres from the line of sight').toBeGreaterThan(OFF_THE_LINE)
    expect(inHead, 'metres in the head').toBeLessThan(0.001)
    expect(turned().angleTo(held)).toBeLessThan(0.02)
    expect(model().getWorldPosition(new THREE.Vector3()).distanceTo(was)).toBeLessThan(0.01)
    gunner.dispose()
  })
})
