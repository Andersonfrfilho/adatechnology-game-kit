import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { PALMS_ON, createShoveAim, palmOffOf } from '../src/test-area/mannequin-shove-aim'

/** When a shove down counts, by how far the palm is from the skin: here a flat skin before the left palm of a body in the reference pose (its palm looks toward -x). */
const body = pure.buildSkeleton(pure.bodyMeasuresOf({ sex: 'male', stature: 1.75, age: 30, build: 1 } as never))
const palms = pure.createPalmPush(body)
const posed = pure.createPosedSkeleton(body)
pure.poseSkeleton(body, pure.createPose(body), posed)
const middle = new Float64Array(3)
palms.palmAt(posed, 'L', middle)

/** How far the palm is, the skin `over` metres past its middle (negative: the hand that deep through it). */
const offAt = (over: number): number => {
  const plane = middle[0]! - over
  const skin: pure.BodySkin = { ...pure.createBodySkin(), distance: (x) => x - plane }
  return palmOffOf({ palms, posed, side: 'L', at: { x: 0, y: 0, z: 0, yaw: 0 }, skin })
}

describe('a palm that counts', () => {
  it('is one on the skin', () => {
    expect(offAt(0.002)).toBeLessThanOrEqual(PALMS_ON)
  })

  it('is not one hovering just past the limit', () => {
    expect(offAt(PALMS_ON + 0.003)).toBeGreaterThan(PALMS_ON)
  })

  it('is not one sunk far through the body', () => {
    expect(offAt(-0.08)).toBeGreaterThan(PALMS_ON)
  })
})

/** A shove down in a long frame: the palms may be off again by the end of the one the contact was in. The arms stay in the reference pose and the body is put where they are on it, or away. */
describe('a palm on the skin only before the contact is counted', () => {
  const pose = pure.createPose(body)
  const still = { x: 0, y: 0, z: 0, yaw: 0 }
  const FRAME = 1 / 15
  const AWAY = 5
  type Laid = { readonly x: number; readonly toContact: number }
  const gapAfter = (frames: readonly Laid[]): number => {
    const place = { x: 0, z: 0, yaw: 0 }
    const target = { skeleton: body, posed, place }
    const lock = createShoveAim().down({ skeleton: body, contactPose: pose, body: target, place: 'chest', point: () => false, posed: () => posed, next: () => posed })
    for (const { x, toContact } of frames) {
      place.x = x
      lock.lay(pose, true, still, 0, toContact, FRAME)
    }
    return lock.gap
  }
  /** Where the other body stands with a palm on its skin. */
  const on = Array.from({ length: 200 }, (_, n) => n / 200).find((x) => gapAfter([{ x, toContact: 0.05 }]) < PALMS_ON / 2)!

  it('when that frame was just before it', () => {
    expect(gapAfter([{ x: on, toContact: 0.05 }, { x: AWAY, toContact: -0.017 }])).toBeLessThanOrEqual(PALMS_ON)
  })

  it('not when it was long before', () => {
    expect(gapAfter([{ x: on, toContact: 0.15 }, { x: AWAY, toContact: -0.05 }])).toBeGreaterThan(PALMS_ON)
  })

  it('not when the palms never got there', () => {
    expect(gapAfter([{ x: AWAY, toContact: 0.05 }, { x: AWAY, toContact: -0.017 }])).toBeGreaterThan(PALMS_ON)
  })

  it('not when they come onto it only after', () => {
    expect(gapAfter([{ x: AWAY, toContact: 0.05 }, { x: AWAY, toContact: -0.017 }, { x: on, toContact: -0.08 }, { x: AWAY, toContact: -0.15 }])).toBeGreaterThan(PALMS_ON)
  })
})
