import { describe, expect, it } from 'vitest'

import { BODY_ANIMATIONS } from '../src/skeleton/animation-catalogue'
import { compileSequence, samplePose } from '../src/skeleton/demo-sequences'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, createPose, createPosedSkeleton, poseSkeleton } from '../src/skeleton/skeleton'
import { FIGHT_PIVOT_MAX, FIGHT_PIVOT_TIME, fightPivotOf, steppingFrameAt, steppingKeysOf } from '../src/skeleton/stepping'
import type { Stepping } from '../src/skeleton/stepping'

const DEG = Math.PI / 180
const man = buildSkeleton(bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const hip = Math.abs(man.reference[man.index.get('ankleL')! * 3]!)

/**
 * A fighter's pivot (`fightPivotOf`): a turn of the whole body about the ball of the lead foot, the back foot stepping round, the feet in a fighting stance (`FIGHT_BASE`, measured on the
 * guard clip) at the start and at the end. The legs are solved by the same solver as a step turn's (`steppingKeysOf`).
 */
const solved = (plan: Stepping): ReturnType<typeof compileSequence> =>
  compileSequence(man, { id: 'pivot', name: { en: 'pivot', 'pt-BR': 'pivot' }, duration: plan.duration, keys: steppingKeysOf(man, plan), continuous: true, loop: false })

/** The points of both feet (ankle, ball) in the starting frame at `t`: the legs as the clip has them at `t` (in the pelvis's frame) carried by the plan's pelvis. */
const feetAt = (plan: Stepping, compiled: ReturnType<typeof compileSequence>, t: number): { readonly ankle: [number, number, number][]; readonly ball: [number, number, number][]; readonly pelvis: number } => {
  const pose = createPose(man)
  const posed = createPosedSkeleton(man)
  samplePose(compiled, Math.min(t, plan.duration - 1e-6), pose)
  poseSkeleton(man, pose, posed)
  const frame = steppingFrameAt(plan, t)
  const world = (id: string): [number, number, number] => {
    const i = man.index.get(id)!
    const x = posed.position[i * 3]!
    const z = posed.position[i * 3 + 2]!
    return [frame.x + x * Math.cos(frame.yaw) + z * Math.sin(frame.yaw), posed.position[i * 3 + 1]!, frame.z - x * Math.sin(frame.yaw) + z * Math.cos(frame.yaw)]
  }
  return { ankle: [world('ankleL'), world('ankleR')], ball: [world('toesL'), world('toesR')], pelvis: posed.position[1]! }
}
/** A point of the starting frame in the frame the pelvis has at `t` (the body's own: x to its left, z ahead). */
const inBody = (plan: Stepping, t: number, p: readonly number[]): [number, number] => {
  const frame = steppingFrameAt(plan, t)
  const x = p[0]! - frame.x
  const z = p[2]! - frame.z
  return [x * Math.cos(frame.yaw) - z * Math.sin(frame.yaw), x * Math.sin(frame.yaw) + z * Math.cos(frame.yaw)]
}

describe('a fighter\'s pivot', () => {
  it('turns a quarter in 0.3 s (the owner asked for 0.3 to 0.4; declared, no fighting pivot is in the measures), less for less, and by `angle` exactly', () => {
    expect(FIGHT_PIVOT_TIME).toBeGreaterThanOrEqual(0.3)
    expect(FIGHT_PIVOT_TIME).toBeLessThanOrEqual(0.4)
    for (const degrees of [30, 60, 90, FIGHT_PIVOT_MAX, -90]) {
      const plan = fightPivotOf(degrees * DEG, hip)
      expect(plan.pelvis.turn).toBeCloseTo(degrees * DEG, 12)
      expect(steppingFrameAt(plan, plan.duration).yaw).toBeCloseTo(degrees * DEG, 12)
      expect(plan.duration).toBeLessThanOrEqual(FIGHT_PIVOT_TIME + 1e-9)
      // every foot that moves turns by the whole angle
      for (const foot of ['L', 'R'] as const) expect(plan.moves.filter((move) => move.foot === foot && move.to > move.from).reduce((sum, move) => sum + move.turn, 0)).toBeCloseTo(degrees * DEG, 12)
    }
    expect(fightPivotOf(90 * DEG, hip).duration).toBeCloseTo(FIGHT_PIVOT_TIME, 12)
    expect(fightPivotOf(30 * DEG, hip).duration).toBeLessThan(fightPivotOf(90 * DEG, hip).duration)
    expect(fightPivotOf(-90 * DEG, hip).duration).toBeCloseTo(fightPivotOf(90 * DEG, hip).duration, 12)
  })

  it('starts in the guard\'s stance (the feet where `fight_guard` has them, within 2 cm) and ends in it turned, the feet where the stance turned by the angle puts them', () => {
    const guard = BODY_ANIMATIONS.find((animation) => animation.id === 'fight_guard')!
    const pose = createPose(man)
    const posed = createPosedSkeleton(man)
    samplePose(compileSequence(man, guard), 0, pose)
    poseSkeleton(man, pose, posed)
    const guardAnkle = (id: string): [number, number] => [posed.position[man.index.get(id)! * 3]!, posed.position[man.index.get(id)! * 3 + 2]!]
    const plan = fightPivotOf(90 * DEG, hip, 'L')
    const compiled = solved(plan)
    const start = feetAt(plan, compiled, 0)
    expect(Math.hypot(start.ankle[0]![0] - guardAnkle('ankleL')[0], start.ankle[0]![2] - guardAnkle('ankleL')[1])).toBeLessThan(0.02)
    expect(Math.hypot(start.ankle[1]![0] - guardAnkle('ankleR')[0], start.ankle[1]![2] - guardAnkle('ankleR')[1])).toBeLessThan(0.02)
    // the back foot is on its ball (the guard's heel is 5.9 cm up), the lead foot flat
    expect(start.ankle[1]![1] - start.ankle[0]![1]).toBeGreaterThan(0.03)
    // at the end, each foot is where it was in the body's own frame (the stance turned with the body), within 3 cm
    const end = feetAt(plan, compiled, plan.duration)
    for (const foot of [0, 1]) {
      const was = inBody(plan, 0, start.ankle[foot]!)
      const is = inBody(plan, plan.duration, end.ankle[foot]!)
      expect(Math.hypot(is[0] - was[0], is[1] - was[1])).toBeLessThan(0.03)
    }
    // the back foot is still on its ball
    expect(end.ankle[1]![1] - end.ankle[0]![1]).toBeGreaterThan(0.03)
  })

  it('pivots on the ball of the lead foot (it slides under 7 cm at most, the ankle going round it by a straight chord, about 4 cm of that) while the back foot steps round and is lifted', () => {
    for (const lead of ['L', 'R'] as const) {
      const plan = fightPivotOf(90 * DEG, hip, lead)
      const compiled = solved(plan)
      const foot = lead === 'L' ? 0 : 1
      const first = feetAt(plan, compiled, 0).ball[foot]!
      let worst = 0
      let lifted = 0
      let at = 0
      for (let t = 0; t <= plan.duration; t += 1 / 120) {
        const now = feetAt(plan, compiled, t)
        worst = Math.max(worst, Math.hypot(now.ball[foot]![0] - first[0], now.ball[foot]![2] - first[2]))
        lifted = Math.max(lifted, now.ankle[1 - foot]![1])
        at = Math.max(at, now.ankle[foot]![1])
      }
      // the ankle goes round the ball along a chord (a move is a straight, eased step: `FootMove.by`), which leaves the ball up to 0.3 of its distance from the ankle (4 cm) off its place at the middle of a quarter turn, and the legs solved 1 to 2 cm
      expect(worst).toBeLessThan(0.07)
      // the back foot goes clear of the floor for its swing
      expect(lifted).toBeGreaterThan(feetAt(plan, compiled, 0).ankle[1 - foot]![1] + 0.015)
      expect(at).toBeGreaterThan(0)
    }
  })

  it('mirrors for a southpaw: the lead foot is the right, the stance the left\'s mirror', () => {
    const left = fightPivotOf(60 * DEG, hip, 'L')
    const right = fightPivotOf(60 * DEG, hip, 'R')
    expect(right.duration).toBeCloseTo(left.duration, 12)
    const stance = (plan: Stepping, foot: 'L' | 'R') => plan.moves.find((move) => move.foot === foot && move.to === move.from)!
    expect(stance(right, 'R').by[0]).toBeCloseTo(-stance(left, 'L').by[0], 12)
    expect(stance(right, 'R').by[1]).toBeCloseTo(stance(left, 'L').by[1], 12)
    expect(stance(right, 'L').by[0]).toBeCloseTo(-stance(left, 'R').by[0], 12)
    expect(stance(right, 'R').turn).toBeCloseTo(-stance(left, 'L').turn, 12)
    expect(stance(right, 'L').heel).toBeCloseTo(stance(left, 'R').heel!, 12)
    // the back foot of the southpaw is the left
    expect(right.moves.find((move) => move.foot === 'L' && move.lift > 0)).toBeDefined()
    expect(left.moves.find((move) => move.foot === 'R' && move.lift > 0)).toBeDefined()
  })
})
