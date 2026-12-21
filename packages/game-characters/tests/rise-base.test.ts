import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * The end of a rise from the floor on its feet (owner, 2026-12-20: "quando ele sobe de joelhos ele arrasta o pé até subir, e isso não é possível; primeiro ele deveria agachar ajudando com a
 * mão, e depois de agachado, com os dois pés no chão retos, então subir com a base reta"): from the kneel on, a foot on the floor does not slide, the body goes through a full squat on both
 * flat feet, and it stands up from there without moving them. Every rise that goes through the half kneel, as a body plays it (`createRiseMotion`), 60 frames a second; one adult man.
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const ground = pure.ground.groundOf(MAN)
const RISES = pure.ground.groundAnimationsOf(MAN).filter((a) => a.keys.some((k) => k.posture.startsWith('kneel_one_hand')))
const PARTS = pure.ground.GROUND_PARTS
/** A part this close to the floor is on it (metres). */
const ON_FLOOR = 0.02
/** The point of the foot that each part on the floor holds: the heel under the ankle, the ball and the toes at the toe joint. */
const FOOT = (['L', 'R'] as const).flatMap((side) => [
  { part: `heel${side}`, joint: `ankle${side}` },
  { part: `ball${side}`, joint: `toes${side}` },
  { part: `toes${side}`, joint: `toes${side}` },
])

type Frame = { readonly t: number; readonly posed: pure.PosedSkeleton; readonly heights: Float64Array }
const framesOf = (animation: pure.ground.GroundAnimation): Frame[] => {
  const compiled = pure.compileSequence(MAN, animation)
  const motion = pure.createRiseMotion(MAN, compiled, animation)
  const pose = pure.createPose(MAN)
  const frames: Frame[] = []
  for (let t = 0; t < motion.duration; t += 1 / 60) {
    const at = motion.sample(t, pose)
    const posed = pure.createPosedSkeleton(MAN)
    pure.poseSkeleton(MAN, pose, posed, false)
    pure.ground.placeGroundFrame(ground.volume, animation, at, posed)
    const heights = new Float64Array(PARTS.length)
    pure.ground.partHeights(ground.volume, posed, heights)
    frames.push({ t, posed, heights })
  }
  return frames
}
const heightOf = (frame: Frame, part: string): number => frame.heights[PARTS.indexOf(part as pure.ground.GroundPart)]!
const flat = (frame: Frame, joint: string): [number, number] => {
  const j = MAN.index.get(joint)! * 3
  return [frame.posed.position[j]!, frame.posed.position[j + 2]!]
}
const apart = (a: [number, number], b: [number, number]): number => Math.hypot(a[0] - b[0], a[1] - b[1])
/** The time of the first key of `animation` at posture `id` (not an in-between). */
const keyAt = (animation: pure.ground.GroundAnimation, id: string): number => animation.keys.find((k) => !k.between && k.posture === id)!.t
/** The time the last push starts: the stopping key before the first `stand` at the end. */
const lastPushOf = (animation: pure.ground.GroundAnimation): number => {
  const stand = animation.keys.findIndex((k) => k.posture === 'stand' && k.t > 0)
  return animation.keys.slice(0, stand).filter((k) => !k.between).at(-1)!.t
}

describe('a rise ends on its feet without dragging them', () => {
  it('covers every rise through the half kneel', () => {
    expect(RISES.map((a) => a.id)).toEqual(expect.arrayContaining(['get_up', 'shove_get_up_back', 'shove_get_up_left', 'shove_get_up_right', 'knockout_get_up_back', 'knockout_get_up_left', 'knockout_get_up_right']))
  })

  it.each(RISES.map((a) => a.id))('%s: from the kneel on, a foot on the floor stays where it is (no step drags it)', (id) => {
    const animation = RISES.find((a) => a.id === id)!
    const frames = framesOf(animation).filter((f) => f.t >= keyAt(animation, 'kneel_both'))
    for (const { part, joint } of FOOT) {
      // where the part came down, while it stays down
      let since: [number, number] | null = null
      for (let i = 1; i < frames.length; i++) {
        const down = heightOf(frames[i - 1]!, part) < ON_FLOOR && heightOf(frames[i]!, part) < ON_FLOOR
        if (!down) {
          since = null
          continue
        }
        since ??= flat(frames[i - 1]!, joint)
        const at = `${id} ${part} at ${frames[i]!.t.toFixed(2)} s`
        expect(apart(flat(frames[i]!, joint), flat(frames[i - 1]!, joint)), `${at}, in a frame`).toBeLessThan(0.01)
        expect(apart(flat(frames[i]!, joint), since), `${at}, since it came down`).toBeLessThan(0.015)
      }
    }
  }, 120000)

  it.each(RISES.map((a) => a.id))('%s: goes through a full squat on both flat feet before the last push', (id) => {
    const animation = RISES.find((a) => a.id === id)!
    const standing = ground.posture('stand').posed.position[MAN.index.get('pelvis')! * 3 + 1]!
    const push = lastPushOf(animation)
    const squat = framesOf(animation).filter((f) => f.t <= push + 1e-6).some((f) => {
      const pelvis = f.posed.position[MAN.index.get('pelvis')! * 3 + 1]!
      const feet = (['L', 'R'] as const).every((side) => {
        const heel = heightOf(f, `heel${side}`)
        const ball = heightOf(f, `ball${side}`)
        const length = apart(flat(f, `ankle${side}`), flat(f, `toes${side}`))
        return heel < ON_FLOOR && ball < ON_FLOOR && (Math.atan2(Math.abs(heel - ball), length) * 180) / Math.PI < 10
      })
      return feet && pelvis < 0.6 * standing
    })
    expect(squat, `${id}: no frame on both flat feet with the pelvis under 60 % of its height standing`).toBe(true)
  }, 120000)

  it.each(RISES.map((a) => a.id))('%s: stands up from the squat on a fixed base (the feet do not move)', (id) => {
    const animation = RISES.find((a) => a.id === id)!
    const frames = framesOf(animation).filter((f) => f.t >= lastPushOf(animation))
    for (const joint of ['ankleL', 'toesL', 'ankleR', 'toesR']) {
      const start = flat(frames[0]!, joint)
      for (const f of frames) expect(apart(flat(f, joint), start), `${id} ${joint} at ${f.t.toFixed(2)} s`).toBeLessThan(0.01)
    }
  }, 120000)
})
