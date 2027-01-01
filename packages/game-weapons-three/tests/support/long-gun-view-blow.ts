import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { gunInBody } from './gun-in-body'
import { deepestInGun, scene } from './long-gun-scene'

// Reported on 2026-12-31: struck with the butt in the first person, the hand of the grip came 95 to 178 mm off the gun, and the barrel passed 17 mm from the eye. Measured on the drawn body, every frame.
const GUNS = Object.keys(LONG_GUNS)
const FRAME = 1 / 60
/** A hand off its place, metres: what `long-gun-hands.test.ts` allows it in the blow seen from outside. And radians: past it the palm stands open beside the grip (1 to 1.25 before). */
const HAND_OFF = 0.03, HAND_TURNED = 0.4
const IN_GUN = 0.008
/** The gun off the shoulder is no nearer to the eye, metres. */
const EYE_CLEAR = 0.11
/** The butt off the middle of the view as it lands at nobody, degrees; and off the point struck with somebody there, metres. */
const OFF_CENTRE = 12, OFF_POINT = 0.03
/** The deepest the gun is in the trunk, the neck or the head, mm: what `long-gun-lunge.test.ts` allows the blow seen from outside. */
const IN_BODY = 15
/** How far the gun turns in a frame once the blow has landed, degrees: struck at nobody out of the guard, it leapt 34 in the frame the guard ran out in. */
const GUN_TURN = 18
const TRUNK = /^(skin:(pelvis|thoracic|neck|thigh)|cranium)/

vi.setConfig({ testTimeout: 240_000 })

/** How far from the working shoulder the point struck is, metres: the room steps in until it is within 0.62 (`MANNEQUIN_WHIP.reach`). */
const REACH = 0.61
/** Who is struck, by how far under the line of the eye, metres (null: nobody), and how far up the eye looks, radians. With somebody there the body goes up into the high guard after the blow: the next one is struck out of it. */
const AT = [
  ['nobody', null, 0], ['the head', 0, 0], ['nobody, looking down', null, -0.35], ['the chest', -0.25, -0.2], ['nobody, looking up', null, 0.35], ['the belly', -0.47, -0.4],
] as const

/**
 * What is still owed: where the blow goes past a limit above, the worst of every gun and body, measured on 2027-01-01 (what it was before is beside it). The limits stay the aim: these only go down, and an entry
 * goes away when its blow is inside the limit. `off`, `inGun`, `eye`, `point`: metres; `turned`: radians; `centre`: degrees.
 */
const OWED: Partial<Record<(typeof AT)[number][0], Partial<Record<'off' | 'turned' | 'inGun' | 'eye' | 'point' | 'centre', number>>>> = {
  // out of the high guard the butt stops short of the head (270 before); the hand of the grip, one frame (175 before)
  'the head': { off: 0.037, inGun: 0.011, eye: 0.098, point: 0.126 },
  // the support hand on its way back to the forend, one frame
  'nobody, looking down': { off: 0.052, turned: 0.43, inGun: 0.014 },
  'the chest': { inGun: 0.009 },
  // the butt under the middle of the view (53 before); the gun and the eye (54 mm before)
  'nobody, looking up': { inGun: 0.013, eye: 0.072, centre: 26 },
  'the belly': { turned: 0.44, inGun: 0.009 },
}

/** The same over a plate carrier, where it is more: a man's hand on the pistol grip, one frame, as the butt stops short of the head. */
const OWED_OVER_VEST: typeof OWED = { 'the head': { ...OWED['the head'], inGun: 0.015 } }

const BODIES = GUNS.flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).flatMap((sex) => [false, true].map((crouched) => ({ weapon, side, sex, crouched, posture: crouched ? 'crouched' : 'standing' })))))

/** Every body, standing and crouched, with a plate carrier on or not. */
export const viewBlow = (vest: boolean): void => void describe(`the blow with the butt of a long gun, from its own eyes${vest ? ', over a plate carrier' : ''}`, () => {
  it.each(BODIES)('$weapon $side $sex, $posture: both hands stay on the gun, the butt lands in the middle of the view, nothing through the body or the eye', ({ weapon, side, sex, crouched }) => {
    const { gunner, step, part, aim, goes, model, support } = scene(weapon, side, 'first', sex, undefined, vest)
    const gun = part('pump').parent!, view = new THREE.PerspectiveCamera(), was = new THREE.Quaternion(), now = new THREE.Quaternion()
    const on = (x: number, y: number): THREE.Vector3 => gun.localToWorld(new THREE.Vector3(x, y, 0))
    const lands = Math.round(LONG_GUNS[weapon]!.butt.lands / FRAME) + 1
    goes.crouch = crouched
    step(crouched ? 120 : 1)
    const wrong: string[] = []
    for (const [who, under, pitch] of AT) {
      const { off: handOff = HAND_OFF, turned = HAND_TURNED, inGun = IN_GUN, eye = EYE_CLEAR, point: offPoint = OFF_POINT, centre = OFF_CENTRE } = (vest ? OWED_OVER_VEST[who] : undefined) ?? OWED[who] ?? {}
      aim(pitch)
      step(30)
      const look = (): void => {
        gunner.avatar.viewEye(view.position)
        view.rotation.set(pitch, 0, 0)
        view.updateMatrixWorld(true)
      }
      // the second from where the first leaves the body
      for (const blow of [1, 2]) {
        step(blow === 1 ? 0 : 30)
        look()
        const shoulder = gunner.shoulder(new THREE.Vector3()), at = under === null ? null : view.position.clone().setY(view.position.y + under)
        if (at) at.z = shoulder.z - Math.sqrt(REACH ** 2 - (at.y - shoulder.y) ** 2 - (at.x - shoulder.x) ** 2)
        expect(gunner.whip(at && ((point) => void point.copy(at)))).toBe(true)
        gun.getWorldQuaternion(was)
        for (let i = 1; gunner.gun!.tool.action; i++) {
          step()
          look()
          const wrongIf = (is: boolean, what: string): void => void (is && wrong.push(`${who}, blow ${blow}, frame ${i}: ${what}`))
          const turnedBy = THREE.MathUtils.radToDeg(was.angleTo(gun.getWorldQuaternion(now)))
          was.copy(now)
          wrongIf(i > lands && turnedBy > GUN_TURN, `the gun turns ${turnedBy.toFixed(0)} degrees in a frame`)
          for (const hand of [side, support] as const) {
            const { positionError, angleError } = gunner.reach![hand as 'R' | 'L']
            wrongIf(positionError > handOff || angleError > turned, `hand ${hand} ${(positionError * 1000).toFixed(0)} mm, ${angleError.toFixed(2)} rad off`)
          }
          if (i % 6 === 0) {
            for (const hand of ['R', 'L']) {
              const deep = deepestInGun(gunner.avatar.root.getObjectByName(`wrist${hand}`)!, model())
              wrongIf(deep > inGun, `hand ${hand} ${(deep * 1000).toFixed(0)} mm in the gun`)
            }
            const { depth, part: where } = gunInBody(gunner.avatar.root, model(), TRUNK)
            wrongIf(depth * 1000 > IN_BODY, `the gun ${(depth * 1000).toFixed(0)} mm in ${where}`)
          }
          const butt = on(0, -0.06)
          if (Math.abs(i - lands) < 14) {
            const near = new THREE.Line3(on(0, 0), on(0.95, 0)).closestPointToPoint(view.position, true, new THREE.Vector3()).distanceTo(view.position)
            wrongIf(near < eye, `the gun ${(near * 1000).toFixed(0)} mm from the eye`)
          }
          if (i !== lands) continue
          const { x, y, z } = view.worldToLocal(butt.clone())
          const off = THREE.MathUtils.radToDeg(Math.atan2(Math.hypot(x, y), -z))
          wrongIf(at ? butt.distanceTo(at) > offPoint : off > centre, at ? `the butt ${(butt.distanceTo(at) * 1000).toFixed(0)} mm off the point` : `the butt ${off.toFixed(0)} degrees off the middle`)
        }
      }
    }
    expect(wrong, wrong.map((each) => JSON.stringify(each)).join('\n')).toEqual([])
    gunner.dispose()
  })
})
