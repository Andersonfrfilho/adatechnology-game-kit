import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

const RATE = 60
const bodyOf = (stature: number, sex: 'male' | 'female'): pure.Skeleton => pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age: 30, build: 1 }))
const bodies = [bodyOf(1.76, 'male'), bodyOf(1.58, 'female'), bodyOf(1.92, 'male')]

describe('a dead body that throws itself at its prey', () => {
  it.each(bodies.map((body, n) => [n, body] as const))('body %i: the foot it stands on stays where it is, and none goes into the floor', (_, body) => {
    for (const isMirrored of [false, true]) {
      const { frames } = pure.undeadLungeOf(body, RATE, isMirrored)
      const contact = pure.createFloorContact(body)
      const ankleAt = (side: 'L' | 'R', seconds: number): number => {
        const k = Math.round(seconds * RATE)
        return frames[k]!.position[body.index.get(`ankle${side}`)! * 3 + 2]! + pure.undeadLungeAt(k / RATE)
      }
      const [back, front] = isMirrored ? (['R', 'L'] as const) : (['L', 'R'] as const)
      for (const [side, from, to] of [[back, 0, 0.4], [front, 0, 0.38], [front, 0.7, 1], [back, 1.04, 1.28], [front, 1.4, 2.08]] as const) {
        const places = Array.from({ length: Math.round((to - from) * RATE) }, (_, k) => ankleAt(side, from + k / RATE))
        expect(Math.max(...places) - Math.min(...places), `${side} ${from}`).toBeLessThan(0.03)
      }
      for (const frame of frames) expect(contact(frame, { armL: false, armR: false, legL: false, legR: false })).toBeLessThan(0.004)
    }
  })

  it.each(bodies.map((body, n) => [n, body] as const))('body %i: no knee and no hip snaps: the back foot leaves before the leg is at its end', (_, body) => {
    for (const isMirrored of [false, true]) {
      const { frames } = pure.undeadLungeOf(body, RATE, isMirrored)
      for (const joint of ['hipL', 'hipR', 'kneeL', 'kneeR']) {
        const slot = pure.poseSlot(body, joint, 'flexion')
        for (let k = 1; k < frames.length; k++) expect(Math.abs(frames[k]!.angles[slot]! - frames[k - 1]!.angles[slot]!), `${joint} at ${(k / RATE).toFixed(3)} s`).toBeLessThan(16)
      }
    }
  })

  it('it sinks before it goes, and goes in half a second a fencer’s lunge far', () => {
    const { goes, misses } = pure.UNDEAD_LUNGE
    expect(Math.abs(pure.undeadLungeAt(goes))).toBeLessThan(0.06)
    expect(pure.undeadLungeAt(misses) - pure.undeadLungeAt(goes)).toBeGreaterThan(1)
    expect(misses - goes).toBeLessThan(0.6)
  })
})
