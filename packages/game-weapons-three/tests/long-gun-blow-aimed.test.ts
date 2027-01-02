import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { gunInBody } from './support/gun-in-body'
import { scene } from './support/long-gun-scene'
import { yieldToRunner } from './support/yield-to-runner'

// a case is 18 to 30 s on a runner, and the slow ones take a third longer: past the 30 s of the package
vi.setConfig({ testTimeout: 120_000 })

// A blow with the butt struck with the aim down, seen from outside: the trunk and the head bowed with the look while the gun, turned with it, put the muzzle that goes back over the shoulder 62 to 74 mm
// into the head of who strikes, and the head turned up to 24 degrees in one frame on its way back.
const DEG = 180 / Math.PI
const FRAME = 1 / 60
/** The most the head turns from one frame to the next, degrees (`long-gun-head-turns.test.ts`). */
const MOST = 11
/** Millimetres: in the head, over what the cheek on the comb has there before the blow; in the trunk, what the toe of the butt sinks in the pocket (`REST` of `long-gun-in-body.test.ts`). */
const HEAD_OVER_REST = 1
const POCKET = 15
const PITCHES = [0, -0.3, -0.6, 0.6]
const STRUCK = { nobody: null, head: [0, 1.6, -0.98] } as const
const HEAD = /^(skin:neck|cranium)/
const TRUNK = /^skin:(pelvis|thoracic|thigh)/

const CASES = ([['R', 'male'], ['L', 'female']] as const).flatMap(([side, sex]) => PITCHES.map((pitch) => ({ side, sex, pitch })))

describe('the butt stroke of a 12 gauge with the aim up or down, seen from outside', () => {
  it.each(CASES)('$side $sex, aimed $pitch: the gun is out of the head and the trunk in every frame, the head turns as a neck does, and the butt lands on who is there', async ({ side, sex, pitch }) => {
    const weapon = 'remington_870', { lands, seconds } = LONG_GUNS[weapon]!.butt
    const wrong: string[] = []
    for (const [who, point] of Object.entries(STRUCK)) {
      const { gunner, step, aim, model, part } = scene(weapon, side, 'third', sex)
      aim(pitch)
      step(40)
      const head = gunner.avatar.root.getObjectByName('head')!
      const before = head.getWorldQuaternion(new THREE.Quaternion()), now = new THREE.Quaternion()
      const depth = (within: RegExp): number => gunInBody(gunner.avatar.root, model(), within).depth * 1000
      const most = { head: depth(HEAD) + HEAD_OVER_REST, trunk: POCKET }
      const deepest = { head: 0, trunk: 0 }
      let turned = 0, off = 0
      expect(gunner.whip(point && ((into) => void into.set(point[0], point[1], point[2])))).toBe(true)
      for (let frame = 1; frame <= Math.ceil(seconds / FRAME); frame++) {
        step()
        turned = Math.max(turned, head.getWorldQuaternion(now).angleTo(before) * DEG)
        before.copy(now)
        deepest.head = Math.max(deepest.head, depth(HEAD))
        deepest.trunk = Math.max(deepest.trunk, depth(TRUNK))
        if (point && frame === Math.round(lands / FRAME)) {
          const gun = part('pump').parent!, at = new THREE.Vector3(...point)
          off = Math.min(...[0, -0.03, -0.06, -0.09, -0.12].map((y) => gun.localToWorld(new THREE.Vector3(0, y, 0)).distanceTo(at)))
        }
      }
      for (const where of ['head', 'trunk'] as const) if (deepest[where] > most[where]) wrong.push(`at ${who}: ${deepest[where].toFixed(0)} mm in the ${where}`)
      if (turned > MOST) wrong.push(`at ${who}: the head turned ${turned.toFixed(1)} degrees in a frame`)
      // the head of who is there, from a standing aim: as far as the arms reach it
      if (off > 0.05) wrong.push(`at ${who}: the butt ${(off * 1000).toFixed(0)} mm off the point`)
      gunner.dispose()
      await yieldToRunner()
    }
    expect(wrong).toEqual([])
  })
})
