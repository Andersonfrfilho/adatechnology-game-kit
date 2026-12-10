import { describe, expect, it } from 'vitest'

import { HAND_FIST, HAND_PALM } from '@adatechnology/game-contracts'
import { ITEM_GRIP, composePose, gripOfItem, handPoseOnItem, itemPoseInHand, quaternionOfBasis, rotateVector } from '../src'
import type { Pose } from '../src'

const close = (a: readonly number[], b: readonly number[], digits = 6): void => a.forEach((value, i) => expect(value).toBeCloseTo(b[i] ?? 0, digits))
const HAND: Pose = { position: [0.3, 1.1, -0.4], quaternion: [0, Math.sin(0.35), 0, Math.cos(0.35)] }

describe('a hand closing on a thing', () => {
  it('a bottle stands up the thumb of a right hand, wrapped by the fingers ahead of the palm, never at its middle', () => {
    const bottle = [0.07, 0.25, 0.07]
    const grip = gripOfItem(bottle, 'R')
    // its own up (+y) runs along the thumb (-z of a right hand)
    close(rotateVector(grip.local.quaternion, [0, 1, 0]), [0, 0, -1])
    const wrapped = (grip.grip - ITEM_GRIP.open) / (ITEM_GRIP.closed - ITEM_GRIP.open)
    // its middle is ahead of the palm by the fingers' hollow, so its body clears the wrist and the sleeve behind the palm, and off the palm by the palm's half thickness and its radius
    close(grip.local.position, [HAND_FIST.along * wrapped, -(HAND_PALM.halfThickness + 0.035), 0])
    expect(grip.local.position[0]).toBeGreaterThan(0.015)
    expect(grip.grip).toBeGreaterThan(0.7)
    expect(grip.grip).toBeLessThanOrEqual(ITEM_GRIP.closed)
  })

  it('a left hand holds it the mirror way: up along +z', () => {
    close(rotateVector(gripOfItem([0.07, 0.25, 0.07], 'L').local.quaternion, [0, 1, 0]), [0, 0, 1])
  })

  it('a book lies with its broad face on the palm and its long side along the thumb', () => {
    const grip = gripOfItem([0.15, 0.03, 0.22], 'R')
    close(rotateVector(grip.local.quaternion, [0, 1, 0]), [0, 1, 0])
    close(rotateVector(grip.local.quaternion, [0, 0, 1]), [0, 0, -1])
    close(grip.local.position.slice(1), [-(HAND_PALM.halfThickness + 0.015), 0])
  })

  it('the turn is a rotation (no mirror) for every order of the sides', () => {
    for (const size of [[0.1, 0.2, 0.3], [0.3, 0.2, 0.1], [0.2, 0.3, 0.1], [0.1, 0.3, 0.2], [0.3, 0.1, 0.2], [0.2, 0.1, 0.3]]) {
      for (const hand of ['R', 'L'] as const) {
        const q = gripOfItem(size, hand).local.quaternion
        expect(Math.hypot(...q)).toBeCloseTo(1, 9)
        const x = rotateVector(q, [1, 0, 0])
        const y = rotateVector(q, [0, 1, 0])
        const z = rotateVector(q, [0, 0, 1])
        close([x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], z)
      }
    }
  })

  it('a thick thing opens the hand; it never opens past the least closure', () => {
    expect(gripOfItem([0.3, 0.3, 0.3], 'R').grip).toBe(ITEM_GRIP.open)
    expect(gripOfItem([0.01, 0.2, 0.01], 'R').grip).toBe(ITEM_GRIP.closed)
  })

  it('the hand that reaches the thing where it lies holds it there: reach and hold are one transform', () => {
    const grip = gripOfItem([0.07, 0.25, 0.07], 'R')
    const item = itemPoseInHand(HAND, grip)
    const back = handPoseOnItem(item, grip)
    close(back.position, HAND.position)
    close(composePose(back, grip.local).position, item.position)
    const dot = back.quaternion.reduce((sum, value, i) => sum + value * (HAND.quaternion[i] ?? 0), 0)
    expect(Math.abs(dot)).toBeCloseTo(1, 9)
  })
})

describe('a thing with a carry handle hangs from the hand', () => {
  it('a bucket taken by its bail hangs under the fist, upright, its bail across the hand in the hollow of the fingers', () => {
    const handle = [0, 0.15, 0] as const
    for (const hand of ['R', 'L'] as const) {
      const grip = gripOfItem([0.28, 0.27, 0.28], hand, handle)
      expect(grip.hanging).toBe(true)
      // the bail (the bucket's x) runs along the hand's z, across the fingers they curl round, never along them
      const bail = rotateVector(grip.local.quaternion, [1, 0, 0])
      close(bail.map(Math.abs), [0, 0, 1])
      // the bail's middle is the hollow of the fist
      const middle = composePose({ position: [0, 0, 0], quaternion: grip.local.quaternion }, { position: [0, 0.15, 0], quaternion: [0, 0, 0, 1] }).position
      close([grip.local.position[0] + middle[0], grip.local.position[1] + middle[1], grip.local.position[2] + middle[2]], [HAND_FIST.along, -HAND_FIST.depth, 0])
      // the hand carried at the side, fingers down, back of the hand out, thumb ahead: the bucket's own up is the world's up and it hangs under the fist
      const down: [number, number, number] = [0, -1, 0]
      const out: [number, number, number] = hand === 'R' ? [1, 0, 0] : [-1, 0, 0]
      const z: [number, number, number] = hand === 'R' ? [0, 0, 1] : [0, 0, -1]
      const fist = { position: [0, 0.8, 0] as [number, number, number], quaternion: quaternionOfBasis(down, out, z) }
      const bucket = itemPoseInHand(fist, grip)
      expect(bucket.position[1]).toBeLessThan(0.8 - 0.13)
      const [x, , qz] = bucket.quaternion
      expect(1 - 2 * (x * x + qz * qz)).toBeCloseTo(1, 5)
    }
  })

  it('a thing held by a part (a stem, a pan handle) has the bar in the fist and the rest out from it, the other hand its mirror', () => {
    for (const hand of ['R', 'L'] as const) {
      // a glass: its stem (along y) is 0.06 under its middle, the bowl above
      const glass = gripOfItem([0.07, 0.17, 0.07], hand, { part: { center: [0, -0.06, 0], direction: [0, 1, 0] } })
      const up = rotateVector(glass.local.quaternion, [0, 1, 0])
      close(up, hand === 'R' ? [0, 0, -1] : [0, 0, 1])
      // the glass's middle is up the thumb of the stem's, 0.06 away
      const stem = rotateVector(glass.local.quaternion, [0, -0.06, 0])
      close([glass.local.position[0] + stem[0], glass.local.position[1] + stem[1], glass.local.position[2] + stem[2]], [HAND_FIST.along, -HAND_FIST.depth, 0])
      // a pan: its handle (along x) is 0.2 toward +x of its middle: the body lies to the thumb side of the fist
      const pan = gripOfItem([0.5, 0.05, 0.3], hand, { part: { center: [0.2, 0, 0], direction: [1, 0, 0] } })
      const toBody = rotateVector(pan.local.quaternion, [-1, 0, 0])
      close(toBody, hand === 'R' ? [0, 0, -1] : [0, 0, 1])
      expect(pan.hanging).toBeUndefined()
    }
  })

  it('a thing with no handle is held round its body as before', () => {
    expect(gripOfItem([0.07, 0.2, 0.07], 'R').hanging).toBeUndefined()
  })
})

/** The end on the thumb's side, in the hand's frame: how far it stands from the fist's middle along the thumb's way (z toward the thumb). */
const thumbEndOut = (size: readonly number[], hand: 'R' | 'L', upright: boolean): number => {
  const grip = gripOfItem(size, hand, { upright, intoTheMouth: true })
  const thumb = hand === 'R' ? -1 : 1
  const along = rotateVector(grip.local.quaternion, upright ? [0, 1, 0] : [1, 0, 0])
  const half = (upright ? size[1]! : size[0]!) / 2
  return thumb * (grip.local.position[2] + Math.abs(along[2]) * half * thumb)
}

describe('o que vai à boca: a ponta da boca fora do punho', () => {
  for (const hand of ['R', 'L'] as const) {
    it(`mão ${hand}: um pote curto (iogurte) e uma bala ficam seguros perto da base, a ponta da boca fora do punho pelos lábios`, () => {
      // o iogurte de 9 cm segurado pelo meio deixava a borda a 4,5 cm do meio do punho, dentro do polegar (4,6 cm): o indicador chegava aos lábios
      for (const [size, upright] of [[[0.07, 0.09, 0.07], true], [[0.03, 0.015, 0.02], false]] as const) {
        expect(thumbEndOut(size, hand, upright)).toBeCloseTo(HAND_FIST.thumbSide + ITEM_GRIP.lips, 6)
      }
    })
    it(`mão ${hand}: o que não vai à boca, ou é longo e não é um bloco chato (uma bebida em pé, um frasco redondo), segue pelo meio`, () => {
      expect(gripOfItem([0.07, 0.25, 0.07], hand, { upright: true, intoTheMouth: true }).local.position[2]).toBeCloseTo(0, 9)
      expect(gripOfItem([0.07, 0.25, 0.07], hand, { intoTheMouth: true }).local.position[2]).toBeCloseTo(0, 9)
      expect(gripOfItem([0.07, 0.09, 0.07], hand, { upright: true }).local.position[2]).toBeCloseTo(0, 9)
      expect(gripOfItem([0.15, 0.04, 0.1], hand).local.position[2]).toBeCloseTo(0, 9)
    })
    it(`mão ${hand}: um bloco longo que vai à boca (queijo de 15 cm) fica seguro pela ponta da base, o lado do punho rente a ela`, () => {
      // pelo meio, o punho chegava ao rosto na mordida e, com os dedos fechados por contato, a mão de 1ª pessoa tomava um terço da tela (checklist 10.2)
      expect(thumbEndOut([0.15, 0.04, 0.1], hand, false)).toBeCloseTo(0.15 - HAND_FIST.thumbSide, 6)
    })
  }
})
