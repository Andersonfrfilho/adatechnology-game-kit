// A use worked between both palms (washing the hands with the soap, scrubbing and rinsing a dish): at every moment of it, with every thing of the catalogue it is played
// with and with either hand, the two palms face each other across the thing (the other hand's palm on the soap or on the dish, never its back) and the hand that holds the
// thing keeps its fingers ahead, never turned back at the eye (the wrist twisted, the arm round the other way).
import * as THREE from 'three'
import { HAND_USE_MOUTH, HAND_USES, handUseForSide } from '@adatechnology/game-items'
import { gripOfItem, useEndOf } from '@adatechnology/game-player'
import { describe, expect, it } from 'vitest'

import { createEmptyUseHands, createHandItemUse, usedPoseTargets } from '../src/hand-item-use'
import { aimHeldUse } from '../src/held-follow'

/** The things these uses are played with, by their box in the catalogue (metres): a bar of soap, a sponge, a plate, a bowl, a cup. */
const THINGS: Readonly<Record<string, readonly [number, number, number]>> = {
  soap: [0.09, 0.03, 0.05],
  sponge: [0.1, 0.03, 0.07],
  plate: [0.25, 0.03, 0.25],
  bowl: [0.15, 0.07, 0.15],
  cup: [0.08, 0.09, 0.08],
}
/** How far toward the eye the fingers of the holding hand may point (the cosine of the angle from straight back at it): past this the wrist is turned round. */
const FINGERS_TOWARD_EYE = 0.5

const palmsUses = HAND_USES.filter((def) => def.id === 'wash_hands' || def.id === 'use_hygiene' || def.id === 'wash_dishes' || def.id === 'rinse_dish')
const axis = (q: readonly number[], v: readonly [number, number, number]): THREE.Vector3 => new THREE.Vector3(...v).applyQuaternion(new THREE.Quaternion(q[0], q[1], q[2], q[3]))

describe('a use between the palms: the palms face each other across the thing', () => {
  it('the soap and the dishes are worked between the palms', () => {
    expect(palmsUses.map((def) => def.id).sort()).toEqual(['rinse_dish', 'use_hygiene', 'wash_dishes', 'wash_hands'])
  })

  for (const def of palmsUses) {
    for (const [thing, size] of Object.entries(THINGS)) {
      for (const hand of ['R', 'L'] as const) {
        it(`${def.id} with ${thing} in the ${hand} hand`, () => {
          const camera = new THREE.Object3D()
          camera.updateMatrixWorld(true)
          const root = new THREE.Object3D()
          const work = createHandItemUse(handUseForSide(def, hand), root)
          const grips = { R: gripOfItem(size, 'R'), L: gripOfItem(size, 'L') }
          const out = { position: new THREE.Vector3(), target: new THREE.Quaternion(), grip: new THREE.Quaternion() }
          for (let t = 0; t <= def.duration; t += 0.1) {
            work.update(t === 0 ? 0 : 0.1)
            aimHeldUse({ THREE, work, hand, isDrink: false, yaw: 0, turn: { yaw: 0, tilt: 0 }, camera, grips: { ...grips, working: grips[hand] }, size: { x: size[0], y: size[1], z: size[2] }, tips: [] }, out)
            const targets = usedPoseTargets({ position: out.position, turn: out.target, grip: grips[hand], body: def.body, hand, palms: work.palms === true })
            const holding = targets[hand]
            const other = targets[hand === 'R' ? 'L' : 'R']
            expect(holding && other, `${def.id} t=${t.toFixed(1)} both hands`).toBeTruthy()
            const back = axis(holding!.quaternion, [0, 1, 0])
            const otherBack = axis(other!.quaternion, [0, 1, 0])
            expect(back.dot(otherBack), `${def.id} ${thing} t=${t.toFixed(1)}: the palms face each other`).toBeLessThan(-0.99)
            const middle = out.position
            const side = (p: readonly number[]): number => new THREE.Vector3(p[0], p[1], p[2]).sub(middle).dot(back)
            expect(side(holding!.position), `${def.id} ${thing} t=${t.toFixed(1)}: the holding palm on its side of the thing`).toBeGreaterThan(0)
            expect(side(other!.position), `${def.id} ${thing} t=${t.toFixed(1)}: the other palm on the other side`).toBeLessThan(0)
            // the eye's frame here is the world's (camera at the origin, yaw 0): +z is back toward the eye
            expect(axis(holding!.quaternion, [1, 0, 0]).z, `${def.id} ${thing} t=${t.toFixed(1)}: the fingers ahead, not at the eye`).toBeLessThan(FINGERS_TOWARD_EYE)
          }
        })
      }
    }
  }
})

describe('the hands washed with nothing in them: palm to palm, never side by side', () => {
  for (const def of palmsUses.filter((use) => use.body === 'two_hands')) {
    it(`${def.id} with empty hands`, () => {
      const eye = new THREE.Object3D()
      const work = createHandItemUse(def, new THREE.Object3D())
      const hands = createEmptyUseHands(THREE)
      for (let t = 0; t <= def.duration; t += 0.1) {
        work.update(t === 0 ? 0 : 0.1)
        const targets = hands(work, eye, 0)
        const back = axis(targets.R!.quaternion, [0, 1, 0])
        const otherBack = axis(targets.L!.quaternion, [0, 1, 0])
        expect(back.dot(otherBack), `${def.id} t=${t.toFixed(1)}: the palms face each other`).toBeLessThan(-0.99)
        const across = new THREE.Vector3(...targets.R!.position).sub(new THREE.Vector3(...targets.L!.position))
        expect(across.dot(back), `${def.id} t=${t.toFixed(1)}: each palm on its side`).toBeGreaterThan(0)
        expect(axis(targets.R!.quaternion, [1, 0, 0]).z, `${def.id} t=${t.toFixed(1)}: the fingers ahead, not at the eye`).toBeLessThan(FINGERS_TOWARD_EYE)
      }
    })
  }
})

describe('brushing the teeth: the brush end in the mouth, the hand beside it with its back out', () => {
  const def = HAND_USES.find((use) => use.id === 'brush_teeth')!
  const size = [0.02, 0.18, 0.02] as const
  for (const hand of ['R', 'L'] as const) {
    it(`with the ${hand} hand, at every key in the mouth`, () => {
      const camera = new THREE.Object3D()
      camera.updateMatrixWorld(true)
      const work = createHandItemUse(handUseForSide(def, hand), new THREE.Object3D())
      const grips = { R: gripOfItem(size, 'R', { intoTheMouth: true }), L: gripOfItem(size, 'L', { intoTheMouth: true }) }
      const out = { position: new THREE.Vector3(), target: new THREE.Quaternion(), grip: new THREE.Quaternion() }
      let time = 0
      for (const key of def.keys.filter((entry) => entry.surface === 'mouth')) {
        work.update(key.t - time)
        time = key.t
        aimHeldUse({ THREE, work, hand, isDrink: false, yaw: 0, turn: { yaw: 0, tilt: 0 }, camera, grips: { ...grips, working: grips[hand] }, size: { x: size[0], y: size[1], z: size[2] }, tips: [] }, out)
        const end = new THREE.Vector3(...useEndOf(grips[hand], size, hand)).applyQuaternion(out.target).add(out.position)
        expect(end.distanceTo(new THREE.Vector3(...HAND_USE_MOUTH)), `t=${key.t} ${key.action}: the brush end at the mouth`).toBeLessThan(0.005)
        const held = usedPoseTargets({ position: out.position, turn: out.target, grip: grips[hand], body: def.body, hand })[hand]!
        const back = axis(held.quaternion, [0, 1, 0])
        const toEye = new THREE.Vector3(...held.position).negate().normalize()
        expect(back.dot(toEye), `t=${key.t} ${key.action}: the back of the hand is not between the eye and the brush`).toBeLessThan(FINGERS_TOWARD_EYE)
      }
    })
  }
})
