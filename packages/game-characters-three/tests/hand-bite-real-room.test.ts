/**
 * The bite as the owner sees it (prints of 2026-12-05): the end of the food away from the fist touches the lips, the hand never covers them and the food points at the mouth,
 * not up along the cheek. Both hands, both views, on the real body in the real room.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import type { Side } from './support/hand-measure'
import { basisOf, distanceToSegment, fingerSegments, frames, handGroupOf, holding, middleOf, nearestSurfacePoint, verticesOf } from './support/hand-measure'

type Bite = { endToMouth: number; handCover: number; handFarther: boolean; pointing: number; vertical: number }

const measureBite = (side: Side, mode: 'first' | 'third'): Bite => {
  const { room, avatar, body, root } = holding('cheese', side, mode)
  // the first bite: each bite shrinks the food, and the fist comes nearer the lips as it is eaten
  const whole = root.scale.x
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }))
  let best: Bite = { endToMouth: Infinity, handCover: 0, handFarther: false, pointing: -1, vertical: 1 }
  for (let i = 0; i < 80; i++) {
    frames(room, 1)
    const cheese = room.spawned()[0]
    if (!cheese || cheese.root.scale.x < whole) break
    const mouth = avatar.mouth()
    const grip = basisOf(body.reached(side)!).origin
    const middle = middleOf(cheese.root)
    // the bite end: the point of the food's drawn surface nearest the lips (a broad end meets them between its vertices); that it is the end away from the fist, with the
    // fist back, says the pointing and the hand's distance below
    const end = nearestSurfacePoint(cheese.root, mouth)!
    const endToMouth = end.distanceTo(mouth)
    if (endToMouth >= best.endToMouth) continue
    let cover = Infinity
    for (const finger of fingerSegments(handGroupOf(avatar, side))) cover = Math.min(cover, distanceToSegment(mouth, finger.a, finger.b) - finger.radius)
    const axis = end.clone().sub(middle).normalize()
    best = { endToMouth, handCover: cover, handFarther: grip.distanceTo(mouth) > endToMouth, pointing: axis.dot(mouth.clone().sub(grip).normalize()), vertical: Math.abs(axis.y) }
  }
  return best
}

describe('a mordida: a ponta do queijo nos lábios, a mão fora da boca, o queijo apontando para ela', () => {
  for (const mode of ['third', 'first'] as const) {
    for (const side of ['R', 'L'] as const) {
      it(`${mode}, mão ${side}`, () => {
        const bite = measureBite(side, mode)
        expect(bite.endToMouth).toBeLessThan(0.02)
        expect(bite.handCover).toBeGreaterThan(0.01)
        expect(bite.handFarther).toBe(true)
        expect(bite.pointing).toBeGreaterThan(0.5)
      })
    }
  }
})

/** How much of the food (share of its points) the first-person view shows at the bite, at least; how much of what it shows the hand may hide; how much of the screen the hand may take. */
const VIEW = { shown: 0.3, hidden: 0.3, screen: 0.25 } as const

/**
 * In first person the lips are 6 cm under the eye and behind its plane: a view that kept the look showed nothing of the bite and the fist took a third of the screen (old play:
 * the cheese end at ndc y -2, the fist 33%). At the bite the eyes look down at the food (game-player `mouthNod`): the food is in the view, the hand does not hide it, and the
 * fist does not take the screen.
 */
describe('a vista da mordida em primeira pessoa: o queijo à vista, a mão sem escondê-lo nem tomar a tela', () => {
  for (const side of ['R', 'L'] as const) {
    it(`mão ${side}`, () => {
      const { room, avatar, arms, root } = holding('cheese', side, 'first', [], true)
      const whole = root.scale.x
      const hand = arms!.root.getObjectByName(`first-person-hand-${side}`)!
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }))
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }))
      const camera = room.camera
      const ray = new THREE.Raycaster()
      const bites: Array<{ shown: number; hidden: number; screen: number }> = []
      for (let i = 0; i < 40; i++) {
        frames(room, 1)
        const cheese = room.spawned()[0]
        if (!cheese || cheese.root.scale.x < whole) break
        camera.updateMatrixWorld(true)
        if (nearestSurfacePoint(cheese.root, avatar.mouth())!.distanceTo(avatar.mouth()) > 0.02) continue
        const points = verticesOf(cheese.root)
        const inView = points.filter((point) => {
          const ndc = point.clone().project(camera)
          // between the near and the far planes: a point nearer the eye than the near plane is clipped, not drawn
          return Math.abs(ndc.x) < 1 && Math.abs(ndc.y) < 1 && Math.abs(ndc.z) < 1
        })
        const eye = camera.getWorldPosition(new THREE.Vector3())
        const hidden = inView.filter((point) => {
          ray.set(eye, point.clone().sub(eye).normalize())
          ray.far = eye.distanceTo(point) - 0.002
          return ray.intersectObject(hand, true).length > 0
        })
        const onScreen = verticesOf(hand).map((point) => point.clone().project(camera)).filter((point) => Math.abs(point.z) < 1)
        const xs = onScreen.map((point) => Math.max(-1, Math.min(1, point.x)))
        const ys = onScreen.map((point) => Math.max(-1, Math.min(1, point.y)))
        const screen = onScreen.length > 0 ? ((Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys))) / 4 : 0
        bites.push({ shown: inView.length / points.length, hidden: inView.length > 0 ? hidden.length / inView.length : 1, screen })
      }
      console.log(`VISTA ${side}: ${bites.map((bite) => `mostra ${(bite.shown * 100).toFixed(0)}% esconde ${(bite.hidden * 100).toFixed(0)}% tela ${(bite.screen * 100).toFixed(0)}%`).join(' | ')}`)
      expect(bites.length).toBeGreaterThan(2)
      for (const bite of bites) {
        expect(bite.shown).toBeGreaterThan(VIEW.shown)
        expect(bite.hidden).toBeLessThan(VIEW.hidden)
        expect(bite.screen).toBeLessThan(VIEW.screen)
      }
    })
  }
})
