import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * Right-handed and left-handed fighters: the mirror of a clip is the clip as seen in a mirror (the involution; every joint of the mirrored body is where the other side's was, x negated), the
 * southpaw's strikes are thrown with the other hand, and the cast is the same each time with about one in nine left-handed.
 */
const man = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.756, sex: 'male', age: 30 }))
const child = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.15, sex: 'male', age: 6 }))
const BODIES = [['man', man], ['child', child]] as const
const animation = (id: string): pure.BodyAnimation => pure.BODY_ANIMATIONS.find((a) => a.id === id)!
const HANDED = ['fight_guard', 'jab', 'punch_right', 'hook', 'uppercut', 'shove_two_hands', 'front_kick']

const posedOf = (skeleton: pure.Skeleton, clip: pure.BodyAnimation, t: number): Float64Array => {
  const pose = pure.createPose(skeleton)
  pure.samplePose(pure.compileSequence(skeleton, clip), t, pose)
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pose, posed, true)
  return Float64Array.from(posed.position)
}
const otherSide = (name: string): string => (/[LR]$/.test(name) ? `${name.slice(0, -1)}${name.endsWith('L') ? 'R' : 'L'}` : name)

describe('the mirror of a clip', () => {
  it.each(HANDED)('%s: the mirror of the mirror is the clip', (id) => {
    const clip = animation(id)
    const twice = pure.mirrorKeysOf(pure.mirrorKeysOf(clip.keys))
    expect(twice).toEqual(clip.keys.map((k) => ({ ...k, angles: expect.objectContaining(k.angles) })))
    for (const [k, key] of clip.keys.entries()) {
      const back = twice[k]!
      for (const name of new Set([...Object.keys(key.angles), ...Object.keys(back.angles)])) expect(back.angles[name] ?? 0).toBeCloseTo(key.angles[name] ?? 0, 9)
    }
  })

  it.each(HANDED.flatMap((id) => BODIES.map(([who, skeleton]) => [id, who, skeleton] as const)))('%s on the %s: every joint of the mirror is the other side of the original, x negated, pose by pose', (id, _who, skeleton) => {
    const clip = animation(id)
    const mirrored = pure.handedAnimationOf(clip, 'R')
    expect(mirrored.id).toBe(clip.id)
    for (const fraction of [0, 0.2, 0.4, 0.5, 0.6, 0.8, 1]) {
      const t = fraction * clip.duration
      const a = posedOf(skeleton, clip, t)
      const b = posedOf(skeleton, mirrored, t)
      let worst = 0
      for (const [name, i] of skeleton.index) {
        const j = skeleton.index.get(otherSide(name))!
        worst = Math.max(worst, Math.abs(b[i * 3]! + a[j * 3]!), Math.abs(b[i * 3 + 1]! - a[j * 3 + 1]!), Math.abs(b[i * 3 + 2]! - a[j * 3 + 2]!))
      }
      expect(worst).toBeLessThan(2e-3)
    }
  })

  it('an orthodox body, and a clip that is not handed, keep the clip itself', () => {
    expect(pure.handedAnimationOf(animation('jab'), 'L')).toBe(animation('jab'))
    const walk = pure.BODY_ANIMATIONS.find((a) => !pure.isHandedClip(a.id))!
    expect(pure.handedAnimationOf(walk, 'R')).toBe(walk)
  })
})

describe('the southpaw throws with the other hand and stands with the other foot ahead', () => {
  const frontOf = (skeleton: pure.Skeleton, clip: pure.BodyAnimation): 'L' | 'R' => {
    const p = posedOf(skeleton, clip, 0)
    const l = skeleton.index.get('ankleL')! * 3
    const r = skeleton.index.get('ankleR')! * 3
    return p[l + 2]! > p[r + 2]! ? 'L' : 'R'
  }
  const handOf = (skeleton: pure.Skeleton, clip: pure.BodyAnimation): 'L' | 'R' => {
    const contact = clip.keys.find((k) => k.label === 'contact')!.t
    const setup = clip.keys.find((k) => k.label === 'setup')!.t
    const a = posedOf(skeleton, clip, setup)
    const b = posedOf(skeleton, clip, contact)
    const travel = (side: 'L' | 'R'): number => {
      const j = skeleton.index.get(`middleMCP${side}`)! * 3
      return Math.hypot(b[j]! - a[j]!, b[j + 1]! - a[j + 1]!, b[j + 2]! - a[j + 2]!)
    }
    return travel('L') > travel('R') ? 'L' : 'R'
  }
  it('the guard: the left foot ahead orthodox, the right foot ahead southpaw', () => {
    expect(frontOf(man, animation('fight_guard'))).toBe('L')
    expect(frontOf(man, pure.handedAnimationOf(animation('fight_guard'), 'R'))).toBe('R')
  })
  it.each([['jab', 'L', 'R'], ['punch_right', 'R', 'L'], ['hook', 'L', 'R'], ['uppercut', 'R', 'L']] as const)('%s: the %s hand orthodox, the %s hand southpaw', (id, orthodox, southpaw) => {
    expect(handOf(man, animation(id))).toBe(orthodox)
    expect(handOf(man, pure.handedAnimationOf(animation(id), 'R'))).toBe(southpaw)
  })
  it('the southpaw clip starts and ends on its own guard', () => {
    const guard = pure.handedAnimationOf(animation('fight_guard'), 'R')
    const jab = pure.handedAnimationOf(animation('jab'), 'R')
    const a = posedOf(man, guard, 0)
    for (const t of [0, jab.duration]) {
      const b = posedOf(man, jab, t)
      let worst = 0
      for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i]! - b[i]!))
      expect(worst).toBeLessThan(0.02)
    }
  })
})

describe('the cast', () => {
  it('is the same for the same seed and about one in nine left-handed', () => {
    const hands = Array.from({ length: 4000 }, (_, k) => pure.handednessOfSeed(`body_${k}`))
    expect(hands).toEqual(Array.from({ length: 4000 }, (_, k) => pure.handednessOfSeed(`body_${k}`)))
    const share = hands.filter((h) => h === 'left').length / hands.length
    expect(share).toBeGreaterThan(pure.LEFT_HANDED_SHARE - 0.025)
    expect(share).toBeLessThan(pure.LEFT_HANDED_SHARE + 0.025)
  })
  it('the share is configurable, the lead follows the hand', () => {
    expect(pure.handednessOfSeed('x', 0)).toBe('right')
    expect(pure.handednessOfSeed('x', 1)).toBe('left')
    expect(pure.leadOfHandedness('left')).toBe('R')
    expect(pure.leadOfHandedness('right')).toBe('L')
    expect(pure.handednessOfLead('R')).toBe('left')
  })
})
