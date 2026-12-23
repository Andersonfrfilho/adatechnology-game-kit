import { describe, expect, it } from 'vitest'

import { skeleton as sk } from '../src/index'

/** The reaction to a blow as plain numbers (`blow-reaction.ts`): the way it comes from, its force, the mass, the guard, the joints' ranges and the planted feet. */

const BODIES = {
  adult: sk.buildSkeleton(sk.bodyMeasuresOf({ sex: 'male', stature: 1.76, age: 30 })),
  strong: sk.buildSkeleton(sk.bodyMeasuresOf({ sex: 'male', stature: 1.85, age: 30, build: 1.4 })),
  elder: sk.buildSkeleton(sk.bodyMeasuresOf({ sex: 'male', stature: 1.7, age: 72 })),
}
const WAYS = { front: [0, -1], back: [0, 1], left: [-1, 0], right: [1, 0] } as const
const posedAt = (skeleton: sk.Skeleton, layer: sk.BlowReactionLayer | null, from: Float64Array): sk.PosedSkeleton => {
  const pose = Float64Array.from(from)
  layer?.lay(pose)
  const posed = sk.createPosedSkeleton(skeleton)
  sk.poseSkeleton(skeleton, pose, posed)
  return posed
}
const turned = (a: sk.PosedSkeleton, b: sk.PosedSkeleton, j: number): number => {
  let dot = 0
  for (let c = 0; c < 4; c++) dot += a.orientation[j * 4 + c]! * b.orientation[j * 4 + c]!
  return (2 * Math.acos(Math.min(1, Math.abs(dot))) * 180) / Math.PI
}
const place = (posed: sk.PosedSkeleton, j: number): [number, number, number] => [posed.position[j * 3]!, posed.position[j * 3 + 1]!, posed.position[j * 3 + 2]!]
const relative = (posed: sk.PosedSkeleton, j: number): [number, number] => [posed.position[j * 3]!, posed.position[j * 3 + 2]!]

describe('the reaction to a blow', () => {
  it('the head goes away from the blow, whatever side it comes from, and the feet stay', () => {
    for (const [name, skeleton] of Object.entries(BODIES))
      for (const [from, away] of Object.entries(WAYS)) {
        const layer = sk.createBlowReactionLayer(skeleton)
        layer.add(sk.blowReactionOf({ region: 'head', force: 0.5, away, mass: skeleton.measures.mass }))
        const head = skeleton.index.get('head')!
        const rest = sk.createPose(skeleton)
        const before = posedAt(skeleton, null, rest)
        let most = 0
        let last = before
        for (let i = 0; i < 18; i++) {
          layer.step(1 / 60)
          const now = posedAt(skeleton, layer, rest)
          most = Math.max(most, turned(before, now, head))
          expect(turned(last, now, head), `${name} ${from}: no jump`).toBeLessThan(10)
          last = now
          const [x, z] = relative(now, skeleton.index.get('eyeL')!)
          const [x0, z0] = relative(before, skeleton.index.get('eyeL')!)
          expect((x - x0) * away[0] + (z - z0) * away[1], `${name} ${from}: with the blow`).toBeGreaterThan(0)
          for (const ankle of ['ankleL', 'ankleR']) {
            const j = skeleton.index.get(ankle)!
            expect(Math.hypot(...place(now, j).map((v, c) => v - place(before, j)[c]!)), `${name} ${from}: ${ankle}`).toBeLessThan(0.01)
          }
        }
        expect(most, `${name} ${from}`).toBeGreaterThanOrEqual(12)
      }
  })
  it('a harder blow turns the head more, a heavier body gives less, a hook turns the face the way it goes', () => {
    const headOf = (force: number, mass: number): number => -sk.blowReactionOf({ region: 'head', force, away: [0, -1], mass }).parts.head['neck.flexion']!
    expect(headOf(1, 75)).toBeGreaterThan(headOf(0.4, 75) + 5)
    expect(headOf(0.5, 110)).toBeLessThan(headOf(0.5, 65))
    // the left hook of who faces the body goes to the body's left: the face turns there
    const hook = sk.blowReactionOf({ region: 'head', force: 1, away: [0, -1], push: sk.strikePushOf('hook', 'L'), mass: 75 })
    expect(hook.parts.head['neck.twist']).toBeGreaterThan(5)
    const other = sk.blowReactionOf({ region: 'head', force: 1, away: [0, -1], push: sk.strikePushOf('hook', 'R'), mass: 75 })
    expect(other.parts.head['neck.twist']).toBeCloseTo(-hook.parts.head['neck.twist']!)
  })
  it('the arm of the guard gives, only the one that took the blow', () => {
    const { parts } = sk.blowReactionOf({ region: 'head', force: 0.5, away: [0, -1], guard: 'L', mass: 75 })
    expect(Object.keys(parts.arm).every((name) => name.includes('L.'))).toBe(true)
    expect(parts.trunk['thoracic.twist']).toBeGreaterThan(0)
    expect(Object.keys(sk.blowReactionOf({ region: 'head', force: 0.5, away: [0, -1], mass: 75 }).parts.arm)).toEqual([])
  })
  it('blows add up with no jump, stay in the ranges and end on the very pose', () => {
    const skeleton = BODIES.adult
    const layer = sk.createBlowReactionLayer(skeleton)
    const rest = sk.createPose(skeleton)
    const head = skeleton.index.get('head')!
    let last = posedAt(skeleton, null, rest)
    for (let i = 0; i < 120; i++) {
      if (i < 40 && i % 8 === 0) layer.add(sk.blowReactionOf({ region: 'head', force: 1, away: [0, -1], push: sk.strikePushOf('hook', i % 16 ? 'L' : 'R'), mass: 60 }))
      layer.step(1 / 60)
      const pose = Float64Array.from(rest)
      layer.lay(pose)
      for (let j = 1; j < skeleton.count; j++)
        for (let k = 0; k < skeleton.slotCount[j]!; k++) {
          const value = pose[skeleton.slot[j]! + k]!
          expect(value).toBeGreaterThanOrEqual(Math.min(0, skeleton.min[j * 3 + k]!) - 1e-9)
          expect(value).toBeLessThanOrEqual(Math.max(0, skeleton.max[j * 3 + k]!) + 1e-9)
        }
      const now = posedAt(skeleton, layer, rest)
      expect(turned(last, now, head)).toBeLessThan(16)
      last = now
    }
    expect(layer.playing).toBe(0)
    const pose = Float64Array.from(rest)
    layer.lay(pose)
    expect([...pose]).toEqual([...rest])
  })
})
