/**
 * Eating from the other hand (Alt+F, the working hand holding a cup) as the owner saw it (checklist §9.2.2, §10.5, §10.6): the cheese's middle went to the lips, so the fist
 * came into the face (in first person a skin blob at the bottom of the view and the cheese behind the eye). The other hand's bite must be the working hand's: the end away from
 * the fist at the lips, the fist back, and in first person the eye looking down at the food with the hand ahead of it. Both dominant hands, both views, the real room.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'

import type { Side } from './support/hand-measure'
import { CHEESE, firstPersonHandOf, frames, handGroupOf, itemOf, middleOf, nearestSurfacePoint, settle, setup, verticesOf } from './support/hand-measure'

/** The bite: the end within this of the lips (m), the food's middle at least this under them (m: a 15 cm wedge held by its base), the drawn hand at least this ahead of the eye (the working hand bites 7 cm ahead). */
const BITE = { end: 0.02, middleUnder: 0.03, handAhead: 0.05, shown: 0.3 } as const

type OtherBite = { endToMouth: number; middleUnder: number; handAhead: number; shown: number }

const otherHandBite = (dominant: Side, mode: 'first' | 'third'): { bite: OtherBite; dispose: () => void } => {
  const { room, avatar, arms } = setup([itemOf('cup'), CHEESE], dominant, true)
  room.setCameraMode('first')
  frames(room, 20)
  room.spawn('cup', [0.25, 0, -0.6], 0)
  room.spawn('cheese', [-0.25, 0, -0.6], 0)
  frames(room, 30)
  room.look([0.25, 1.55, 0.3], [0.25, 0.05, -0.6])
  expect(room.grab()).toBe(true)
  frames(room, 120)
  // the body squatted for the cup keeps that posture a moment for a next take (`REACH_LINGER` of game-player): the cheese is aimed from the standing eye, so from a body stood up
  for (let k = 0; k < 120 && (room.avatarState().squat ?? 0) > 0; k++) frames(room, 1)
  room.look([-0.25, 1.55, 0.3], [-0.25, 0.02, -0.6])
  expect(room.grab()).toBe(true)
  frames(room, 120)
  room.setCameraMode(mode)
  room.look([0, 1.55, 0.3], [0, 1.55, -5])
  frames(room, 10)
  const cheese = room.spawned().find((piece) => String(piece.objectId).startsWith('cheese'))!
  const eating: Side = dominant === 'R' ? 'L' : 'R'
  expect(handGroupOf(avatar, eating).getWorldPosition(new THREE.Vector3()).distanceTo(middleOf(cheese.root))).toBeLessThan(0.15)
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', altKey: true }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF', altKey: true }))
  const whole = cheese.root.scale.x
  const camera = room.camera
  let bite: OtherBite = { endToMouth: Infinity, middleUnder: -Infinity, handAhead: -Infinity, shown: 0 }
  for (let i = 0; i < 60; i++) {
    frames(room, 1)
    if (cheese.root.scale.x < whole) break
    const mouth = avatar.mouth()
    const endToMouth = nearestSurfacePoint(cheese.root, mouth)!.distanceTo(mouth)
    if (endToMouth >= bite.endToMouth) continue
    camera.updateMatrixWorld(true)
    const drawn = mode === 'first' ? firstPersonHandOf(arms!, eating) : handGroupOf(avatar, eating)
    drawn.updateWorldMatrix(true, true)
    const ahead = -drawn.getWorldPosition(new THREE.Vector3()).applyMatrix4(camera.matrixWorldInverse).z
    const points = verticesOf(cheese.root)
    const inView = points.filter((point) => {
      const ndc = point.clone().project(camera)
      return Math.abs(ndc.x) < 1 && Math.abs(ndc.y) < 1 && Math.abs(ndc.z) < 1
    })
    bite = { endToMouth, middleUnder: mouth.y - middleOf(cheese.root).y, handAhead: ahead, shown: inView.length / points.length }
  }
  return { bite, dispose: () => room.dispose() }
}

describe('a mordida com a outra mão é a da mão de trabalho: a ponta nos lábios, o punho atrás, a mão à frente do olho', () => {
  afterEach(settle)
  for (const mode of ['first', 'third'] as const) {
    for (const dominant of ['R', 'L'] as const) {
      it(`${mode}, destra ${dominant}`, () => {
        const { bite, dispose } = otherHandBite(dominant, mode)
        console.log(`OUTRA ${mode} ${dominant}: ponta ${(bite.endToMouth * 100).toFixed(1)} cm, meio ${(bite.middleUnder * 100).toFixed(1)} cm abaixo da boca, mão ${(bite.handAhead * 100).toFixed(1)} cm à frente do olho, queijo à vista ${(bite.shown * 100).toFixed(0)}%`)
        dispose()
        expect(bite.endToMouth).toBeLessThan(BITE.end)
        expect(bite.middleUnder).toBeGreaterThan(BITE.middleUnder)
        if (mode === 'first') {
          expect(bite.handAhead).toBeGreaterThan(BITE.handAhead)
          expect(bite.shown).toBeGreaterThan(BITE.shown)
        }
      })
    }
  }
})
