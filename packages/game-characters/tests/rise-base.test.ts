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
/** The firm rises (through the full squat) and the tired ones, one leg after the other (`riseFormOf`; owner, 2026-12-21). */
const FIRM = RISES.filter((a) => !a.id.includes('_tired_'))
const TIRED = RISES.filter((a) => a.id.includes('_tired_'))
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
  // the rise from the seat goes up from a squat without the half kneel or the hands and knees (owner, 2026-12-21: "o movimento lateral é deitar novamente"): `seat-rise.test.ts`
  it('covers every rise through the half kneel', () => {
    expect(RISES.map((a) => a.id)).toEqual(expect.arrayContaining(['get_up', 'shove_get_up_left', 'shove_get_up_right', 'knockout_get_up_back', 'knockout_get_up_left', 'knockout_get_up_right']))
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

  it.each(FIRM.map((a) => a.id))('%s: goes through a full squat on both flat feet before the last push', (id) => {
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

  it.each(FIRM.map((a) => a.id))('%s: stands up from the squat on a fixed base (the feet do not move)', (id) => {
    const animation = RISES.find((a) => a.id === id)!
    const frames = framesOf(animation).filter((f) => f.t >= lastPushOf(animation))
    for (const joint of ['ankleL', 'toesL', 'ankleR', 'toesR']) {
      const start = flat(frames[0]!, joint)
      for (const f of frames) expect(apart(flat(f, joint), start), `${id} ${joint} at ${f.t.toFixed(2)} s`).toBeLessThan(0.01)
    }
  }, 120000)

  // the seat's tired forms do not go through the half kneel (`seat-rise.test.ts`): among all the clips
  it('every firm rise from the hands and knees has its tired forms, each leg ahead, with and without the wobble', () => {
    const ALL = pure.ground.groundAnimationsOf(MAN).map((a) => a.id)
    for (const base of pure.ground.TIRED_RISE_BASES)
      for (const side of ['l', 'r'] as const) for (const wobble of [false, true]) expect(ALL).toContain(pure.ground.tiredRiseIdOf(base, side, wobble))
  })

  it.each(TIRED.map((a) => a.id))('%s: one leg after the other: never on both flat feet low (no full squat), the leg of its side ahead, the back foot off the floor until it closes the base', (id) => {
    const animation = TIRED.find((a) => a.id === id)!
    const side = /_tired_l/.test(id) ? 'L' : 'R'
    const back = side === 'L' ? 'R' : 'L'
    const standing = ground.posture('stand').posed.position[MAN.index.get('pelvis')! * 3 + 1]!
    const frames = framesOf(animation).filter((f) => f.t >= keyAt(animation, side === 'L' ? 'kneel_push' : 'kneel_push_m'))
    const lunge = keyAt(animation, side === 'L' ? 'rise_lunge' : 'rise_lunge_m')
    const set = keyAt(animation, side === 'L' ? 'rise_set' : 'rise_set_m')
    for (const f of frames) {
      const pelvis = f.posed.position[MAN.index.get('pelvis')! * 3 + 1]!
      const both = (['L', 'R'] as const).every((s) => heightOf(f, `heel${s}`) < ON_FLOOR && heightOf(f, `ball${s}`) < ON_FLOOR)
      expect(both && pelvis < 0.6 * standing, `${id} at ${f.t.toFixed(2)} s: on both flat feet with the pelvis low`).toBe(false)
      // from the lunge to the set the back foot is in the air: the weight goes up over the front leg alone
      if (f.t >= lunge && f.t <= set) for (const part of ['heel', 'ball', 'toes']) expect(heightOf(f, `${part}${back}`), `${id} ${part}${back} at ${f.t.toFixed(2)} s`).toBeGreaterThan(0.005)
    }
    // the leg of its side ahead at the lunge, along the body's front (square to the line of its hips: a body that turned over on the floor gets up facing another way than it fell)
    const at = frames.find((f) => f.t >= lunge)!
    const p = at.posed.position
    const J = (joint: string): number => MAN.index.get(joint)! * 3
    const [rx, rz] = [p[J('hipR')]! - p[J('hipL')]!, p[J('hipR') + 2]! - p[J('hipL') + 2]!]
    const ahead = ((p[J(`ankle${side}`)]! - p[J(`ankle${back}`)]!) * rz - (p[J(`ankle${side}`) + 2]! - p[J(`ankle${back}`) + 2]!) * rx) / Math.hypot(rx, rz)
    expect(ahead, `${id}: the ${side} foot ahead`).toBeGreaterThan(0.2)
  }, 120000)
})
