import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { LONG_GUN_TIMES } from '../src/fx/long-gun-handling'
import { fingerGaps } from './support/hand-on-gun'
import { scene } from './support/long-gun-scene'

// a case is 18 to 30 s on a runner, and the slow ones take a third longer: past the 30 s of the package
vi.setConfig({ testTimeout: 120_000 })

// Owner, 2026-12-28: looking the gun over and into its chamber, the hand on the grip turned off it and three fingers stood open in the air. The hand held by its wrist's limits is the grip's fault, not the gesture's.
const FRAMES = 60
/** The hand from where the gun asks for it, in every frame, the way out of the shoulder and back in it: metres and degrees. */
const HAND_OFF = { metres: 0.003, degrees: 6 }
/** The drawn skin of the last two bones of each finger round the grip from the wood, metres: a finger's half thickness; the little one, on the wrist's thin end, stood 22 and 16 mm off. */
const FINGER_OFF = 0.0145
/** The four knuckles of the support hand are between the ends of the forend, give or take this, metres: looked over, they were up to 181 mm behind it (reviewer of anatomy, 2026-12-31). */
const OFF_FOREND = 0.001
/** The fingers are measured one frame in this many. */
const LOOKS = 15

/** When all of the hand is on the grip, seconds: a release is worked by the whole hand going round to it (`HandDigit.regrips`). */
const ON_GRIP = {
  inspect: [0, LONG_GUN_TIMES.inspect.seconds],
  check: [LONG_GUN_TIMES.check.open + 0.1, LONG_GUN_TIMES.check.leave],
  rack: [LONG_GUN_TIMES.rack.leave + 0.1, LONG_GUN_TIMES.rack.seconds],
} as const

const cases = Object.keys(LONG_GUNS).flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).flatMap((sex) => (['third', 'first'] as const).flatMap((view) => [false, true].map((vest) => ({ weapon, side, sex, view, vest }))))))

describe('the hand on the grip of a long gun stays closed on it', () => {
  it.each(cases)('$weapon $side $sex, $view person, vest $vest: aimed, looked over, checked and racked', ({ weapon, side, sex, view, vest }) => {
    const { gunner, step, model, part, joint, support } = scene(weapon, side, view, sex, undefined, vest)
    const pump = part('pump'), gun = pump.parent!
    const ends = new THREE.Box3(), spot = new THREE.Vector3(), toPump = pump.matrixWorld.clone().invert()
    pump.traverseVisible((node) => {
      const drawn = (node as THREE.Mesh).geometry?.getAttribute('position')
      for (let i = 0; i < (drawn?.count ?? 0); i++) ends.expandByPoint(spot.fromBufferAttribute(drawn as THREE.BufferAttribute, i).applyMatrix4(node.matrixWorld).applyMatrix4(toPump))
    })
    const onForend = (what: string): void => {
      for (const finger of ['index', 'middle', 'ring', 'little']) {
        const along = gun.worldToLocal(joint(`${finger}MCP${support}`)).x - pump.position.x
        expect(along, `the ${finger} finger of the support hand behind the forend, ${what}`).toBeGreaterThan(ends.min.x - OFF_FOREND)
        expect(along, `the ${finger} finger of the support hand past the forend, ${what}`).toBeLessThan(ends.max.x + OFF_FOREND)
      }
    }
    const closed = (what: string): void => {
      for (const [finger, { PIP, DIP }] of Object.entries(fingerGaps(gunner.avatar.root, model(), side))) expect(Math.max(PIP, DIP), `the ${finger} finger off the grip, ${what}`).toBeLessThan(FINGER_OFF)
    }
    closed('aimed')
    onForend('aimed')
    for (const gesture of ['inspect', 'check', 'rack'] as const) {
      expect(gunner.act(gesture)).toBe(true)
      const [from, to] = ON_GRIP[gesture]
      for (let frame = 1; frame < 400 && gunner.gun!.tool.action; frame++) {
        step()
        const { positionError, angleError } = gunner.reach![side], at = `${gesture} ${frame}`
        expect(positionError, `the hand off the grip, ${at}`).toBeLessThan(HAND_OFF.metres)
        expect((angleError * 180) / Math.PI, `the hand turned off the grip, ${at}`).toBeLessThan(HAND_OFF.degrees)
        onForend(at)
        if (frame % LOOKS === 0 && frame > from * FRAMES && frame < to * FRAMES) closed(at)
      }
      step(20)
    }
    gunner.dispose()
  })
})
