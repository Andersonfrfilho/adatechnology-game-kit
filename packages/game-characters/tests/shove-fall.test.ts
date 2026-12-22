import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * The shove's fall (owner, 2026-12-20): a body that goes off its balance keeps its tone: it leans away and the hands take the fall, sitting or to a side, unlike the knockout's limp one. One body per
 * test (the ground clips of a body are solved on first read: a second or two each).
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const WOMAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.62, sex: 'female', age: 30, build: 1.2, muscularity: 'medium' }))

/** Where joint `id` of `skeleton` is at time `t` of ground clip `clip`, in the body's own frame (x its left, z its front), metres. */
const at = (skeleton: pure.Skeleton, clip: string, t: number, id: string): [number, number, number] => {
  const animation = pure.ground.groundAnimationsOf(skeleton).find((a) => a.id === clip)!
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  pure.samplePose(pure.compileSequence(skeleton, animation), t, pose)
  pure.poseSkeleton(skeleton, pose, posed, false)
  pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, animation, t, posed)
  const j = skeleton.index.get(id)! * 3
  return [posed.position[j]!, posed.position[j + 1]!, posed.position[j + 2]!]
}
const durationOf = (skeleton: pure.Skeleton, clip: string): number => pure.ground.groundAnimationsOf(skeleton).find((a) => a.id === clip)!.duration
/** The seconds of ground clip `clip` at which key `label` lands. */
const labelAt = (skeleton: pure.Skeleton, clip: string, label: string): number => pure.ground.groundAnimationsOf(skeleton).find((a) => a.id === clip)!.keys.find((k) => k.label === label)!.t

describe('shove fall: the way it goes', () => {
  it('goes the way the push throws the body: back (seated, flat when hard), to a side, forward from behind', () => {
    const fall = { cause: 'shove' as const, energy: 1 }
    expect(pure.fallClipsOf({ ...fall, direction: [0, -1] })).toEqual(pure.SHOVE_CLIPS.flat)
    expect(pure.fallClipsOf({ ...fall, energy: 0.7, direction: [0, -1] })).toEqual(pure.SHOVE_CLIPS.back)
    expect(pure.fallClipsOf({ ...fall, energy: 0.7, direction: [0.4, -1] })).toEqual(pure.SHOVE_CLIPS.back)
    expect(pure.fallClipsOf({ ...fall, energy: 0.7, direction: [1, -0.3] })).toEqual(pure.SHOVE_CLIPS.left)
    expect(pure.fallClipsOf({ ...fall, energy: 0.7, direction: [-1, -0.3] })).toEqual(pure.SHOVE_CLIPS.right)
    expect(pure.fallClipsOf({ ...fall, energy: 0.7, direction: [0.1, 1] })).toEqual(pure.SHOVE_CLIPS.forward)
    // a push the body takes on its feet is no fall
    expect(pure.fallClipsOf({ ...fall, energy: 0.1, direction: [0, -1] })).toBeNull()
    // the clips a way asks off the frame
    expect(pure.fallClipIdsOf('shove', 'left')).toEqual(['shove_fall_left', 'shove_get_up_left'])
    expect(pure.fallClipIdsOf('shove', 'back')).toEqual(['shove_fall_back', 'shove_get_up_back', 'shove_fall_flat', 'knockout_get_up_back'])
    // every way's (a push from behind all the way down to the belly and up from it, `get_up`, and caught on the hands and knees, `PARTIAL_CLIPS`)
    expect(pure.fallClipIdsOf('shove')).toHaveLength(12)
    expect(pure.FALL_CAUSES_MADE).toContain('shove')
  })

  it('answers a plan for a strong shove and none for a weak one, on its own clock and lie', () => {
    const plan = pure.fallOf(MAN, { direction: [0, -1], cause: 'shove', energy: 0.7 })
    expect(plan).toMatchObject({ down: 'shove_fall_back', up: 'shove_get_up_back', lie: pure.SHOVE_LIE })
    expect(pure.SHOVE_LIE).toBeLessThan(pure.KNOCKOUT_LIE)
    expect(pure.fallOf(MAN, { direction: [0, -1], cause: 'shove', energy: 0.1 })).toBeNull()
    // a body with no base falls to a push that a braced one takes standing
    const push = { direction: [0, -1] as const, cause: 'shove' as const, energy: 0.5 }
    expect(pure.fallOf(MAN, { ...push, balance: { base: 'guard', tiredness: 0 } })).toBeNull()
    expect(pure.fallOf(MAN, { ...push, balance: { base: 'turned', tiredness: 0 } })).not.toBeNull()
  }, 30000)
})

describe('shove fall: the hands take it', () => {
  it.each([
    ['man', MAN],
    ['woman', WOMAN],
  ] as const)('sits the %s down with the palms on the floor behind the buttocks, the hands out for it on the way', (_, body) => {
    const clip = 'shove_fall_back'
    const end = durationOf(body, clip) - 1e-3
    const stature = body.measures.stature
    // seated: the pelvis low, the hands on the floor (within a few centimetres) and behind the pelvis
    const pelvis = at(body, clip, end, 'pelvis')
    expect(pelvis[1]).toBeLessThan(0.2 * stature)
    for (const side of ['L', 'R'] as const) {
      const hand = at(body, clip, end, `wrist${side}`)
      // the wrist rests a hand's breadth over the floor (the palm flat, the wrist extended)
      expect(hand[1], `hand ${side} height`).toBeLessThan(0.14)
      expect(hand[2], `hand ${side} behind the pelvis`).toBeLessThan(pelvis[2] - 0.05)
    }
    // on the way the arms reach forward and down to cushion (lean): a hand well off the floor and ahead of its shoulder, where a limp fall has them hanging under it; not opened in a
    // cross (review, 2026-12-21: the arms out to the sides over straight legs)
    const lean = labelAt(body, clip, 'lean')
    const open = at(body, clip, lean, 'wristL')
    const shoulder = at(body, clip, lean, 'shoulderL')
    expect(open[1]).toBeGreaterThan(0.6)
    expect(open[2] - shoulder[2], 'the hand ahead of the shoulder').toBeGreaterThan(0.3)
    expect(Math.abs(open[0]) - Math.abs(shoulder[0]), 'the hand out of the shoulder').toBeLessThan(0.25)
  }, 40000)

  it('puts both palms on the floor in the seat (the posture meets its hands variant), not only near it', () => {
    for (const [body, measures] of [
      [MAN, pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' })],
      [WOMAN, pure.bodyMeasuresOf({ stature: 1.62, sex: 'female', age: 30, build: 1.2, muscularity: 'medium' })],
    ] as const) {
      for (const id of ['shove_seat_hands', 'shove_prop_l', 'shove_prop_r'] as const) {
        const solved = pure.ground.solveGroundPosture(pure.ground.groundOf(body).volume, pure.ground.GROUND_POSTURES[id](measures))
        expect(solved.variant, `${id} reaches the floor with its hands`).toBe(0)
        expect(solved.met).toBe(true)
      }
    }
  })

  it('props a fall to the left on the left hand and hip, the other arm out; the right is its mirror', () => {
    const left = at(MAN, 'shove_fall_left', durationOf(MAN, 'shove_fall_left') - 1e-3, 'wristL')
    const right = at(MAN, 'shove_fall_right', durationOf(MAN, 'shove_fall_right') - 1e-3, 'wristR')
    expect(left[1]).toBeLessThan(0.14)
    expect(right[1]).toBeLessThan(0.14)
    // the left fall's hand is on the left, the right fall's on the right
    expect(left[0]).toBeGreaterThan(0.1)
    expect(right[0]).toBeLessThan(-0.1)
    // the body ends low and to that side of where it stood
    expect(at(MAN, 'shove_fall_left', durationOf(MAN, 'shove_fall_left') - 1e-3, 'pelvis')[1]).toBeLessThan(0.3 * MAN.measures.stature)
  }, 40000)

  it('pitches a push from behind onto the hands and knees: the palms on the floor ahead of the pelvis', () => {
    const clip = 'shove_fall_forward'
    const end = durationOf(MAN, clip) - 1e-3
    const pelvis = at(MAN, clip, end, 'pelvis')
    const hand = at(MAN, clip, end, 'wristL')
    expect(hand[1]).toBeLessThan(0.14)
    expect(hand[2]).toBeGreaterThan(pelvis[2] + 0.2)
  }, 40000)
})

describe('shove fall: the clock', () => {
  it('goes down at the planned pace (the pelvis under 45% of the stature in about 0.45 s), slower than a sweep, the whole fall about a second', () => {
    expect(pure.FALL_MEASURED_SHOVE.within).toBeGreaterThan(pure.FALL_MEASURED.within)
    const plan = pure.fallOf(MAN, { direction: [0, -1], cause: 'shove', energy: 0.7 })!
    const stature = MAN.measures.stature
    const fall = pure.FALL_MEASURED_SHOVE
    expect(pure.fallPelvisHeightAt(MAN, plan, fall.within + 0.01)).toBeLessThan(fall.pelvisBelow * stature)
    expect(pure.fallPelvisHeightAt(MAN, plan, fall.within - 0.08)).toBeGreaterThan(fall.pelvisBelow * stature)
    expect(durationOf(MAN, plan.down) / plan.rate).toBeLessThan(1.25)
  }, 30000)

  // from the seat and the hip up to 5 s (owner, 2026-12-21: he chose "até ~5 s" for the rise, the ceiling was 4 s): the back foot's own step (the knee up, the foot folded, set down beside the other, never dragged) does not fit in 4 s after the
  // roll onto the belly; from the hands and knees there is no roll, so 4 s still holds
  it('gets up in 2 to 5 s from the seat and the hip, in 2 to 4 s from the hands and knees', () => {
    for (const [clip, most] of [['shove_get_up_back', 5], ['shove_get_up_left', 5], ['shove_get_up_forward', 4]] as const) {
      const seconds = durationOf(MAN, clip)
      expect(seconds, clip).toBeGreaterThan(2)
      expect(seconds, clip).toBeLessThan(most)
    }
  }, 40000)
})
