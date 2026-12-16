/**
 * What the hands hold, measured on the real body in the real room (CLAUDE.md §5, §16, §18; owner's prints of 2026-12-05): the cheese reaches the mouth of the head, it lies in the
 * grip volume of the palm in both views and both hands, and the bar a fist holds a thing by (a bucket's bail, a pan's handle, a glass's stem) lies in the hollow of the curled fingers,
 * across the hand, never through the palm or a finger; a bottle's body clears the forearm. The left hand is the right one's mirror.
 */
import { CARRY_HANDLE_TAG, HAND_FIST, HAND_PALM, HOLD_PART_TAG } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import type { Side } from './support/hand-measure'
import { itemOf, barOf, basisOf, distanceToSegment, fingerSegments, frames, goods, handGroupOf, holding, inHand, middleOf, nearestSurfacePoint, tagged, verticesOf } from './support/hand-measure'

describe('o queijo na boca e na palma, nas duas mãos e nas duas vistas', () => {
  const bite: Record<string, THREE.Vector3> = {}
  for (const mode of ['first', 'third'] as const) {
    for (const side of ['R', 'L'] as const) {
      it(`${mode}, mão ${side}: a mordida leva o queijo à boca da cabeça e o queijo fica no volume de pegada da palma`, () => {
        const { room, avatar, body } = holding('cheese', side, mode)
        const hold = inHand(basisOf(body.reached(side)!), middleOf(room.spawned()[0]!.root))
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }))
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }))
        let nearest = Infinity
        let offset = new THREE.Vector3()
        let inPalm = new THREE.Vector3()
        // the first bite, measured by the drawn surface: the cheese's box touches the mouth well before the bite and from any side, so its first touch says nothing of the bite
        const whole = room.spawned()[0]?.root.scale.x ?? 1
        for (let i = 0; i < 60; i++) {
          frames(room, 1)
          const cheese = room.spawned()[0]
          if (!cheese || cheese.root.scale.x < whole) break
          const mouth = avatar.mouth()
          const distance = nearestSurfacePoint(cheese.root, mouth)!.distanceTo(mouth)
          if (distance < nearest) {
            nearest = distance
            offset = middleOf(cheese.root).sub(mouth)
            inPalm = inHand(basisOf(body.reached(side)!), middleOf(cheese.root))
          }
        }
        bite[`${mode}${side}`] = offset
        // the food touches the lips: its surface is within two centimetres of the head's mouth point
        expect(nearest).toBeLessThan(0.02)
        // in the grip volume of the palm: ahead of the wrist's end, off the palm by its half thickness at least, not out of the sides
        for (const held of [hold, inPalm]) {
          expect(held.x).toBeGreaterThan(0)
          expect(held.x).toBeLessThan(0.08)
          expect(-held.y).toBeGreaterThan(HAND_PALM.halfThickness * 0.5)
          expect(-held.y).toBeLessThan(0.09)
          expect(Math.abs(held.z)).toBeLessThan(0.05)
        }
      })
    }
  }

  it('a mão esquerda é o espelho da direita: a mordida chega à boca do outro lado, na mesma altura e distância', () => {
    for (const mode of ['first', 'third']) {
      const right = bite[`${mode}R`]
      const left = bite[`${mode}L`]
      expect(right && left).toBeTruthy()
      expect(left!.x).toBeCloseTo(-right!.x, 1)
      expect(left!.y).toBeCloseTo(right!.y, 1)
      expect(left!.z).toBeCloseTo(right!.z, 1)
    }
  })
})

describe('a barra que o punho segura fica no oco dos dedos, atravessada na mão', () => {
  const cases = [
    ['bucket', CARRY_HANDLE_TAG],
    ['fuel_jerrycan', CARRY_HANDLE_TAG],
    ['cast_iron_skillet', HOLD_PART_TAG],
    ['pan', HOLD_PART_TAG],
    ['wine_glass', HOLD_PART_TAG],
  ] as const
  for (const [id, tag] of cases) {
    for (const side of ['R', 'L'] as const) {
      it(`${id}, mão ${side}: a barra no oco do punho, atravessada, fora da palma e dos dedos`, () => {
        const { avatar, body, root } = holding(id, side, 'third')
        const hand = basisOf(body.reached(side)!)
        const part = tagged(root, tag)!
        expect(part, `${id} marca a barra`).not.toBeNull()
        const bar = barOf(part)
        // across the hand: the fingers curl round it
        expect(Math.abs(bar.direction.dot(hand.z))).toBeGreaterThan(0.85)
        const at = inHand(hand, bar.middle)
        expect(at.x).toBeGreaterThan(HAND_FIST.along - 0.025)
        expect(at.x).toBeLessThan(HAND_FIST.along + 0.025)
        expect(-at.y).toBeGreaterThan(HAND_FIST.depth - 0.02)
        expect(-at.y).toBeLessThan(HAND_FIST.depth + 0.02)
        // out of the palm and of every finger along the whole width of the fist
        const fingers = fingerSegments(handGroupOf(avatar, side))
        for (const step of [-0.04, -0.02, 0, 0.02, 0.04]) {
          const point = bar.middle.clone().addScaledVector(bar.direction, step)
          for (const finger of fingers) expect(distanceToSegment(point, finger.a, finger.b) - finger.radius, `${id} dedo a ${step} m`).toBeGreaterThan(0.001)
        }
      })
    }
  }

  it('o balde: a mão fica acima da borda, nunca dentro dele, e o balde pende em pé', () => {
    const { body, root } = holding('bucket', 'R', 'third')
    const palm = basisOf(body.reached('R')!).origin
    const shell = new THREE.Box3()
    root.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (mesh.isMesh && node.userData[CARRY_HANDLE_TAG] !== true && !(mesh.geometry as THREE.BufferGeometry).boundingBox) mesh.geometry.computeBoundingBox()
    })
    shell.setFromObject(root)
    // the bail rises above the rim: the palm is over the top of the shell, not inside it
    const rim = middleOf(root).y + goods('bucket').size[1] / 2 - 0.04
    expect(palm.y).toBeGreaterThan(rim)
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(root.quaternion)
    expect(up.y).toBeGreaterThan(0.97)
  })
})

describe('o corpo de uma garrafa passa longe da manga', () => {
  for (const side of ['R', 'L'] as const) {
    it(`mão ${side}: a garrafa de vidro fica a mais de 4 cm do eixo do antebraço`, () => {
      const { avatar, root } = holding('glass_bottle', side, 'third')
      const arm = (side === 'R' ? avatar.rig.armR : avatar.rig.armL).el as unknown as THREE.Object3D
      arm.updateWorldMatrix(true, false)
      const elbow = arm.getWorldPosition(new THREE.Vector3())
      const wrist = handGroupOf(avatar, side).getWorldPosition(new THREE.Vector3())
      let nearest = Infinity
      for (const point of verticesOf(root)) nearest = Math.min(nearest, distanceToSegment(point, elbow, wrist))
      expect(nearest).toBeGreaterThan(0.04)
    })
  }
})

describe('a segunda peça, na outra mão, também é segurada pela barra', () => {
  for (const dominant of ['R', 'L'] as const) {
    it(`mão de trabalho ${dominant}: a haste da taça na outra mão fica no oco do punho, fora dos dedos`, () => {
      const other: Side = dominant === 'R' ? 'L' : 'R'
      const { room, avatar, body } = holding('pan', dominant, 'first', [itemOf('wine_glass')])
      room.spawn('wine_glass', [0.3, 0, -0.5], 0)
      frames(room, 30)
      room.look([0, 1.55, 0.5], [0.3, 0.1, -0.5])
      expect(room.grab()).toBe(true)
      frames(room, 150)
      room.setCameraMode('third')
      frames(room, 5)
      const glass = room.spawned()[1]!.root
      const hand = basisOf(body.reached(other)!)
      const bar = barOf(tagged(glass, HOLD_PART_TAG)!)
      const at = inHand(hand, bar.middle)
      expect(Math.abs(bar.direction.dot(hand.z))).toBeGreaterThan(0.85)
      expect(at.x).toBeGreaterThan(HAND_FIST.along - 0.025)
      expect(at.x).toBeLessThan(HAND_FIST.along + 0.025)
      expect(-at.y).toBeGreaterThan(HAND_FIST.depth - 0.02)
      expect(-at.y).toBeLessThan(HAND_FIST.depth + 0.02)
      for (const finger of fingerSegments(handGroupOf(avatar, other))) expect(distanceToSegment(bar.middle, finger.a, finger.b) - finger.radius).toBeGreaterThan(0.001)
    })
  }
})
