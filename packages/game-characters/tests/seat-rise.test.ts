import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * Up from the seat without turning onto a side (owner, 2026-12-21: "se ele cai sentado de frente, para subir ele deveria dobrar a perna direita mantendo a esquerda reta e apoiar a mão
 * esquerda, daí dobrar a esquerda e apoiar a outra mão e então ir levantando"; "o movimento lateral é deitar novamente"). Every form of the rise after a shove onto the seat (firm and one
 * leg after the other, with and without the wobble), right- and left-handed, as a body plays it (`createRiseMotion`), 60 frames a second: the pelvis never goes under its height on the seat,
 * the trunk never rolls onto a side, the strong knee comes up before the other with the other hand on the floor, and a foot on the floor does not slide.
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const WOMAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.63, sex: 'female', age: 30 }))
const ELDER = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.68, sex: 'female', age: 75 }))
const SEAT = pure.ground.SEAT_RISE
/** Every form of the rise from the seat, by the strong side. */
const FORMS = (['r', 'l'] as const).flatMap((side) => [
  { side, id: pure.ground.seatRiseIdOf(side) },
  { side, id: pure.ground.tiredRiseIdOf(SEAT, side, false) },
  { side, id: pure.ground.tiredRiseIdOf(SEAT, side, true) },
])
/** The most the trunk may roll about its long axis, degrees (the old rise turned onto the hip: 60 and more). */
const ROLL_MAX = 25
/** A part this close to the floor is on it (metres). */
const ON_FLOOR = 0.02
const PARTS = pure.ground.GROUND_PARTS

type Frame = { readonly t: number; readonly at: (joint: string) => readonly [number, number, number]; readonly height: (part: string) => number }
const framesOf = (skeleton: pure.Skeleton, id: string): { animation: pure.ground.GroundAnimation; frames: Frame[] } => {
  const ground = pure.ground.groundOf(skeleton)
  const animation = pure.ground.groundAnimationsOf(skeleton).find((a) => a.id === id)!
  const motion = pure.createRiseMotion(skeleton, pure.compileSequence(skeleton, animation), animation)
  const pose = pure.createPose(skeleton)
  const frames: Frame[] = []
  for (let t = 0; t < motion.duration; t += 1 / 60) {
    const placeAt = motion.sample(t, pose)
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pose, posed, false)
    pure.ground.placeGroundFrame(ground.volume, animation, placeAt, posed)
    const heights = new Float64Array(PARTS.length)
    pure.ground.partHeights(ground.volume, posed, heights)
    frames.push({
      t,
      at: (joint) => {
        const j = skeleton.index.get(joint)! * 3
        return [posed.position[j]!, posed.position[j + 1]!, posed.position[j + 2]!]
      },
      height: (part) => heights[PARTS.indexOf(part as pure.ground.GroundPart)]!,
    })
  }
  return { animation, frames }
}
/** How far the line from joint `a` to joint `b` tips out of the level, degrees. */
const tilt = (f: Frame, a: string, b: string): number => {
  const [ax, ay, az] = f.at(a)
  const [bx, by, bz] = f.at(b)
  return (Math.abs(Math.asin((ay - by) / Math.hypot(ax - bx, ay - by, az - bz))) * 180) / Math.PI
}
/** How far the line between the hips turned about the vertical from where it was at `from`, degrees. */
const turn = (f: Frame, from: Frame): number => {
  const yaw = (g: Frame): number => {
    const [lx, , lz] = g.at('hipL')
    const [rx, , rz] = g.at('hipR')
    return Math.atan2(lz - rz, lx - rx)
  }
  const d = yaw(f) - yaw(from)
  return (Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180) / Math.PI
}
/** The knee's flexion of side `s`, degrees, from the joints' places (0 straight). */
const kneeOf = (f: Frame, s: 'L' | 'R'): number => {
  const [h, k, a] = [f.at(`hip${s}`), f.at(`knee${s}`), f.at(`ankle${s}`)]
  const u = [h[0] - k[0], h[1] - k[1], h[2] - k[2]]
  const v = [a[0] - k[0], a[1] - k[1], a[2] - k[2]]
  const cos = (u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!) / (Math.hypot(...u) * Math.hypot(...v))
  return 180 - (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI
}
const handDown = (f: Frame, s: 'L' | 'R'): boolean => Math.min(f.height(`hand${s}`), f.height(`fingers${s}`)) < ON_FLOOR

describe('up from the seat: no turn onto a side', () => {
  it('a shove onto the seat gets up with it: firm for each hand, one leg after the other with the strong leg ahead, asked ahead with the falls', () => {
    const shove = (handedness: pure.Handedness, tiredness: number): pure.FallRequest => ({ direction: [0, -1], cause: 'shove', energy: 0.7, balance: { base: 'standing', tiredness }, handedness })
    const seeds = Array.from({ length: 60 }, (_, i) => pure.fallSeedOf({ direction: [0, -1], energy: 0.7 }, `body#${i}`))
    for (const [hand, side] of [['right', 'r'], ['left', 'l']] as const) {
      const plans = seeds.map((seed) => pure.fallOf(MAN, shove(hand, 0), seed)!)
      expect(plans.every((plan) => plan.down === 'shove_fall_back')).toBe(true)
      const firm = plans.find((plan) => plan.rise === 'firm')!
      expect(firm.up).toBe(pure.ground.seatRiseIdOf(side))
      for (const plan of plans.filter((p) => p.rise === 'one-leg')) expect(plan.up).toBe(pure.ground.tiredRiseIdOf(SEAT, side, plan.wobble === true))
      for (const plan of plans) expect(pure.fallClipIdsOf('shove', 'back', hand)).toContain(plan.up)
    }
    // without the handedness the right-handed firm one, as before
    expect(pure.fallOf(MAN, { direction: [0, -1], cause: 'shove', energy: 0.7 })!.up).toBe(SEAT)
  }, 60000)

  it.each(FORMS.map((f) => [f.id, f.side] as const))('%s: never onto a hip, a side, the belly or the hands and knees', (id) => {
    const animation = pure.ground.groundAnimationsOf(MAN).find((a) => a.id === id)!
    for (const key of animation.keys) expect(key.posture, `${id} at ${key.t.toFixed(2)} s`).not.toMatch(/^(hip_|prone_|supine_|roll_side|shove_prop|all_fours|kneel_both|ko_side)/)
  })

  it.each(FORMS.map((f) => [f.id, f.side] as const))('%s: the pelvis never under its height on the seat, the trunk never rolled past 25 degrees, the hips never turned past it', (id) => {
    for (const skeleton of [MAN, WOMAN, ELDER]) {
      const { frames } = framesOf(skeleton, id)
      const seat = frames[0]!.at('pelvis')[1]
      let roll = 0
      let yaw = 0
      for (const f of frames) {
        expect(f.at('pelvis')[1], `${id} at ${f.t.toFixed(2)} s: the pelvis under the seat`).toBeGreaterThan(seat - 0.005)
        roll = Math.max(roll, tilt(f, 'shoulderL', 'shoulderR'), tilt(f, 'hipL', 'hipR'))
        yaw = Math.max(yaw, turn(f, frames[0]!))
      }
      expect(roll, `${id}: the trunk's roll`).toBeLessThan(ROLL_MAX)
      expect(yaw, `${id}: the hips' turn`).toBeLessThan(ROLL_MAX)
      // standing at the end
      expect(frames.at(-1)!.at('pelvis')[1]).toBeGreaterThan(0.85 * pure.ground.groundOf(skeleton).posture('stand').posed.position[skeleton.index.get('pelvis')! * 3 + 1]!)
    }
  }, 120000)

  it.each(FORMS.map((f) => [f.id, f.side] as const))('%s: the strong knee comes up first with the other leg long and the other hand on the floor, then the other knee and the strong hand', (id, side) => {
    const strong = side === 'r' ? 'R' : 'L'
    const other = side === 'r' ? 'L' : 'R'
    const { frames } = framesOf(MAN, id)
    const first = frames.find((f) => kneeOf(f, strong) > 60)!
    const second = frames.find((f) => kneeOf(f, other) > 60)!
    expect(second.t - first.t, `${id}: the ${other} knee up ${(second.t - first.t).toFixed(2)} s after the ${strong}`).toBeGreaterThan(0.2)
    // the strong knee up, the other leg still long: the other hand on the floor, the strong one off it
    const bent = frames.filter((f) => kneeOf(f, strong) > 60 && kneeOf(f, other) < 30)
    expect(bent.length, id).toBeGreaterThan(5)
    for (const f of bent.slice(-3)) {
      expect(handDown(f, other), `${id} at ${f.t.toFixed(2)} s: the ${other} hand on the floor`).toBe(true)
      expect(handDown(f, strong), `${id} at ${f.t.toFixed(2)} s: the ${strong} hand off the floor`).toBe(false)
    }
    // the strong heel drawn in along the floor, not lifted through the air (straight from the long leg it went 15 cm up; with the strong hand on the floor, 6 cm; measured 1 mm)
    for (const f of frames.filter((g) => g.t <= first.t)) expect(Math.min(f.height(`heel${strong}`), f.height(`ball${strong}`)), `${id} at ${f.t.toFixed(2)} s: the ${strong} foot off the floor`).toBeLessThan(0.005)
    // then the other knee comes up and the strong hand goes down: both hands on the floor before the buttocks leave it
    const both = frames.find((f) => f.t > second.t && handDown(f, strong) && handDown(f, other))
    expect(both, `${id}: both hands down after the second knee`).toBeDefined()
    expect(Math.min(both!.height('buttockL'), both!.height('buttockR'))).toBeLessThan(ON_FLOOR)
  }, 60000)

  it.each(FORMS.map((f) => [f.id, f.side] as const))('%s: every step stays between its two ends (no pop up, no dip, no hump: the pelvis within 6 cm of them, the head within 15)', (id) => {
    const { animation, frames } = framesOf(MAN, id)
    const nearest = (t: number): Frame => frames.reduce((best, f) => (Math.abs(f.t - t) < Math.abs(best.t - t) ? f : best))
    const stops = animation.keys.filter((k) => !k.between)
    for (let i = 1; i < stops.length; i++) {
      const [a, b] = [nearest(stops[i - 1]!.t), nearest(stops[i]!.t)]
      for (const joint of ['pelvis', 'head'] as const) {
        const ends = [a.at(joint)[1], b.at(joint)[1]]
        const slack = joint === 'pelvis' ? 0.06 : 0.15
        for (const f of frames.filter((x) => x.t > a.t && x.t < b.t)) {
          const y = f.at(joint)[1]
          const what = `${id} ${joint} at ${f.t.toFixed(2)} s (${stops[i - 1]!.posture} to ${stops[i]!.posture})`
          expect(y, what).toBeLessThan(Math.max(...ends) + slack)
          expect(y, what).toBeGreaterThan(Math.min(...ends) - slack)
        }
      }
    }
  }, 60000)

  it.each(FORMS.map((f) => [f.id, f.side] as const))('%s: once both feet are down, a foot on the floor stays where it is (no drag)', (id) => {
    const { animation, frames } = framesOf(MAN, id)
    const from = animation.keys.find((k) => !k.between && /^seat_(knees|tuck)_/.test(k.posture))!.t
    const shown = frames.filter((f) => f.t >= from)
    for (const s of ['L', 'R'] as const)
      for (const [part, joint] of [[`heel${s}`, `ankle${s}`], [`ball${s}`, `toes${s}`]] as const) {
        let since: readonly [number, number, number] | null = null
        for (let i = 1; i < shown.length; i++) {
          const down = shown[i - 1]!.height(part) < ON_FLOOR && shown[i]!.height(part) < ON_FLOOR
          if (!down) {
            since = null
            continue
          }
          since ??= shown[i - 1]!.at(joint)
          const [x, , z] = shown[i]!.at(joint)
          const [px, , pz] = shown[i - 1]!.at(joint)
          const at = `${id} ${part} at ${shown[i]!.t.toFixed(2)} s`
          expect(Math.hypot(x - px, z - pz), `${at}, in a frame`).toBeLessThan(0.01)
          expect(Math.hypot(x - since[0], z - since[2]), `${at}, since it came down`).toBeLessThan(0.015)
        }
      }
  }, 60000)

  it.each(FORMS.map((f) => [f.id, f.side] as const))('%s: the one-leg forms rise over the strong leg ahead with the back foot off the floor before it closes the base; the firm one through the full squat on both feet', (id, side) => {
    const strong = side === 'r' ? 'R' : 'L'
    const other = side === 'r' ? 'L' : 'R'
    const { animation, frames } = framesOf(MAN, id)
    const rise = animation.keys.find((k) => !k.between && k.posture === `seat_rise_${side}`)
    if (!rise) {
      expect(animation.keys.some((k) => k.posture === 'squat_flat'), id).toBe(true)
      return
    }
    // at the lunge the strong foot is ahead (the body's front is +z), the other on its ball behind
    const lunge = animation.keys.find((k) => !k.between && k.posture === `seat_lunge_${side}`)!.t
    const f = frames.find((g) => g.t >= lunge)!
    expect(f.at(`ankle${strong}`)[2], `${id}: the ${strong} foot ahead`).toBeGreaterThan(f.at(`ankle${other}`)[2] + 0.2)
    // from the rise over the front leg to the set the back foot is in the air; no frame after the hands leave the floor is a full squat on both flat feet
    const set = animation.keys.find((k) => !k.between && k.posture.startsWith('rise_set'))!.t
    for (const g of frames.filter((h) => h.t >= rise.t && h.t <= set)) for (const part of ['heel', 'ball', 'toes']) expect(g.height(`${part}${other}`), `${id} ${part}${other} at ${g.t.toFixed(2)} s`).toBeGreaterThan(0.005)
    expect(animation.keys.some((k) => k.posture === 'squat_flat'), id).toBe(false)
  }, 60000)
})
