import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { scene } from './support/long-gun-scene'

// Owner, 2026-12-29: "ele olha para baixo e não reto"; "olho reto em direção do tiro". With the gun in the shoulder both eyes are on the line of the shot and the head is up, on the belly and crawling too.
const cases = Object.keys(LONG_GUNS).flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).map((sex) => ({ weapon, side, sex }))))

/** How far an eye may look off the line of the shot, degrees. */
const EYES_OFF = 2
/** The same while the elbows carry the body along, its chest rolling from one to the other, and while the gun is loaded, turned aside under the look. */
const EYES_OFF_MOVING = 6
/** How far the face hangs under the line of the shot, degrees: the head a little forward over the comb; on the belly the neck is at the end of its extension (`joints.json`, 45 degrees) and the eyes go the rest. */
const FACE_DOWN = 16
const FACE_DOWN_LYING = 28

vi.setConfig({ testTimeout: 240_000 })

describe('where a body with a long gun looks', () => {
  it.each(cases)('$weapon $side $sex: down the line of the shot in every posture, and back to it after the hands worked the gun', ({ weapon, side, sex }) => {
    const { gunner, step, aim, goes } = scene(weapon, side, 'third', sex)
    const ahead = (id: string): THREE.Vector3 => new THREE.Vector3(0, 0, 1).applyQuaternion(gunner.avatar.root.getObjectByName(id)!.getWorldQuaternion(new THREE.Quaternion()))
    const degrees = (radians: number): number => (radians * 180) / Math.PI
    let pitch = 0
    const eyesOff = (): number => {
      const shot = new THREE.Vector3(0, Math.sin(pitch), -Math.cos(pitch))
      return degrees(Math.max(...['eyeR', 'eyeL'].map((eye) => ahead(eye).angleTo(shot))))
    }
    const looks = (what: string, eyes = EYES_OFF, face = FACE_DOWN): void => {
      expect(eyesOff(), `the eyes off the line of the shot, ${what}`).toBeLessThan(eyes)
      expect(degrees(pitch) - degrees(Math.asin(ahead('head').y)), `the face under it, ${what}`).toBeLessThan(face)
    }
    const aimed = (to: number): void => {
      pitch = to
      aim(to)
      step(60)
    }
    for (const to of [0.35, -0.35, 0]) {
      aimed(to)
      // aimed well down the chin comes to the chest
      looks(`standing, aimed ${to}`, EYES_OFF, to < 0 ? FACE_DOWN_LYING : FACE_DOWN)
    }
    for (const action of ['check', 'rack', 'inspect'] as const) {
      expect(gunner.act(action), action).toBe(true)
      for (let i = 0; i < 600 && gunner.gun!.tool.action; i++) step()
      step(20)
      looks(`after ${action}`)
    }
    gunner.act('reload', 1.5)
    for (let i = 0; i < 6; i++) {
      step(15)
      expect(eyesOff(), 'the eyes off the line of the shot, loading').toBeLessThan(EYES_OFF_MOVING)
    }
    gunner.loaded('round')
    gunner.loaded('done')
    step(60)
    looks('loaded')
    goes.speed = 1.4
    step(40)
    looks('walking')
    Object.assign(goes, { speed: 0, crouch: true })
    step(110)
    looks('on the knee')
    gunner.low = true
    step(90)
    looks('on the heel')
    gunner.low = false
    goes.speed = 0.8
    step(100)
    looks('walking crouched')
    goes.speed = 0
    gunner.lying = true
    step(300)
    looks('on the belly', EYES_OFF, FACE_DOWN_LYING)
    goes.speed = 0.5
    for (let i = 0; i < 8; i++) {
      step(16)
      looks('crawling', EYES_OFF_MOVING, FACE_DOWN_LYING)
    }
    gunner.dispose()
  })
})
