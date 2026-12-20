import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * The bump (owner, 2026-12-20: "esbarrões"): two bodies that meet on their feet. A shoulder brushing past walking is a jolt of the trunk the body walks through; a runner into a walker stumbles or
 * fells it; the one who bumps feels it too, less when it is heavier or saw it coming; the heavier body always feels less. The threshold and the steps are the shove's (`SHOVE_RULES`), the numbers
 * of the contact are `BUMP_RULES`, chosen.
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const WALK = 1.4
const RUN = 4.5
/** A body facing `yaw` at `place`, going `speed` m/s where it faces. */
const body = (place: readonly [number, number], yaw: number, speed: number, extra: Partial<pure.BumpBody> = {}): pure.BumpBody => ({ place, yaw, velocity: [Math.sin(yaw) * speed, Math.cos(yaw) * speed], mass: 75, ...extra })
const NORTH = 0
const SOUTH = Math.PI
const WEST = -Math.PI / 2

describe('the bump threshold', () => {
  it('is a jolt of the trunk the body walks through when two walkers brush shoulders, with the trunk turned', () => {
    // walking past each other the other way, shoulder to shoulder (0.42 m apart across the way)
    const bump = pure.bumpOf(body([0, 0], NORTH, WALK), body([0.42, 0.15], SOUTH, WALK))
    for (const side of [bump.a, bump.b]) {
      expect(side.outcome.kind).toBe('twist')
      expect(Math.abs(side.outcome.spin)).toBeGreaterThan(0.2)
      const plan = pure.staggerOf(side.request)!
      expect(plan.twist).toBeDefined()
      expect(plan.recovery).toBeUndefined()
      // the chest turns about the spine (degrees) and the head turns to the other, late (not with the chest: `bump-shoulder.test.ts`)
      expect(Math.abs(plan.trunk['thoracic.twist']!)).toBeGreaterThan(3)
      expect(plan.twist!.late['neck.twist']).toBeDefined()
      // a short jolt: up and back within a second, its weight 0 at both ends and 1 at the top
      expect(plan.seconds).toBeLessThan(1)
      expect(pure.bumpTwistWeightAt(plan.twist!, 0)).toBe(0)
      expect(pure.bumpTwistWeightAt(plan.twist!, plan.twist!.rise)).toBeCloseTo(1, 6)
      expect(pure.bumpTwistWeightAt(plan.twist!, plan.seconds)).toBe(0)
    }
    // the shoulder that is dragged back turns the front toward it: b passing on a's left (world +x, facing +z) going south drags a's left shoulder back and turns a's front to its left (+)
    expect(pure.bumpOf(body([0, 0], NORTH, WALK), body([0.42, 0.15], SOUTH, WALK)).a.outcome.spin).toBeGreaterThan(0)
    expect(pure.bumpOf(body([0, 0], NORTH, WALK), body([-0.42, 0.15], SOUTH, WALK)).a.outcome.spin).toBeLessThan(0)
  })

  it('stumbles two distracted walkers that meet head on (1 or 2 steps), and fells a walker a runner runs into', () => {
    const head = pure.bumpOf(body([0, 0], NORTH, WALK), body([0, 0.5], SOUTH, WALK))
    expect(head.a.outcome.kind).toBe('stagger')
    expect(head.a.outcome.steps).toBeGreaterThanOrEqual(1)
    expect(head.a.outcome.steps).toBeLessThanOrEqual(2)
    // the runner sees where it goes (braced) and runs into a walker crossing its way, from the walker's side
    const run = pure.bumpOf(body([0, 0], NORTH, RUN, { prepared: true }), body([0.15, 0.45], WEST, WALK))
    expect(run.b.outcome.kind).toBe('fall')
    expect(pure.fallOf(MAN, run.b.request)).not.toBeNull()
    expect(pure.staggerOf(run.b.request)).toBeNull()
    // the same walker, walked into at a walk, keeps its feet
    const walk = pure.bumpOf(body([0, 0], NORTH, WALK, { prepared: true }), body([0.15, 0.45], WEST, WALK))
    expect(walk.b.outcome.kind).not.toBe('fall')
    // a runner from behind fells a walker that never saw it (no base: turned away)
    const behind = pure.bumpOf(body([0, 0], NORTH, RUN, { prepared: true }), body([0.1, 0.48], NORTH, WALK))
    expect(behind.b.request.balance.base).toBe('turned')
    expect(behind.b.outcome.kind).toBe('fall')
  })

  it('stumbles 1 to 3 steps by the energy over the margin, the steps being the shove\'s', () => {
    const steps = [0.55, 0.75, 0.95].map((share) => pure.bumpOutcomeOf(pure.SHOVE_RULES.margin.standing * share, [0, -1]))
    expect(steps.map((outcome) => outcome.kind)).toEqual(['stagger', 'stagger', 'stagger'])
    expect(steps.map((outcome) => outcome.steps)).toEqual([1, 2, pure.SHOVE_RULES.maxSteps])
    // under the twist's share of the margin it is a jolt, at the margin the shove's fall
    expect(pure.bumpOutcomeOf(pure.SHOVE_RULES.margin.standing * (pure.BUMP_RULES.twistBelow - 0.01), [0, -1]).kind).toBe('twist')
    expect(pure.bumpOutcomeOf(pure.SHOVE_RULES.margin.standing, [0, -1]).kind).toBe('fall')
    expect(pure.bumpOutcomeOf(pure.SHOVE_RULES.margin.standing * 0.5, [0, -1]).ratio).toBeCloseTo(pure.shoveOutcomeOf(pure.SHOVE_RULES.margin.standing * 0.5, [0, -1]).ratio, 12)
    // a brush under `feltFrom` is not felt
    expect(pure.bumpOutcomeOf(pure.BUMP_RULES.feltFrom / 2, [0, -1]).kind).toBe('none')
    const plan = pure.staggerOf({ direction: [0, -1], cause: 'bump', energy: pure.SHOVE_RULES.margin.standing * 0.75 })!
    expect(plan.recovery!.count).toBe(2)
    expect(plan.recovery!.steps.moves.length).toBeGreaterThanOrEqual(2)
  })

  it('pushes less the more it grazes: a frontal contact throws, a grazing one turns', () => {
    // the same two walkers crossing at right angles, met full on the line of their closing speed and met by the shoulders' edge
    const a = body([0, 0], NORTH, WALK)
    const frontal = pure.bumpOf(a, body([0.35, 0.35], WEST, WALK))
    const grazing = pure.bumpOf(a, body([0.48, -0.08], WEST, WALK))
    expect(frontal.closing).toBeGreaterThan(grazing.closing)
    expect(frontal.b.request.energy).toBeGreaterThan(grazing.b.request.energy)
    expect(frontal.b.outcome.ratio).toBeGreaterThan(grazing.b.outcome.ratio)
    expect(Math.abs(grazing.b.outcome.spin)).toBeGreaterThan(Math.abs(frontal.b.outcome.spin))
    // bodies moving apart do nothing to each other
    const apart = pure.bumpOf(body([0, 0], SOUTH, WALK), body([0, 0.5], NORTH, WALK))
    expect(apart.normalImpulse).toBe(0)
    expect(apart.a.outcome.kind).toBe('none')
    expect(apart.b.outcome.kind).toBe('none')
  })

  it('throws the lighter body more than the heavier one, by the ratio of their masses', () => {
    const light = body([0, 0], NORTH, WALK, { mass: 50 })
    const heavy = body([0, 0.5], SOUTH, WALK, { mass: 100 })
    const bump = pure.bumpOf(light, heavy)
    expect(bump.a.request.energy).toBeCloseTo(bump.b.request.energy * 2, 9)
    expect(bump.a.outcome.ratio).toBeGreaterThan(bump.b.outcome.ratio)
    // the same light body against one of its own weight is thrown less than against the heavy one
    const even = pure.bumpOf(light, body([0, 0.5], SOUTH, WALK, { mass: 50 }))
    expect(bump.a.request.energy).toBeGreaterThan(even.a.request.energy)
    // momentum: the two speed changes are equal and opposite in impulse
    expect(Math.hypot(...bump.a.kick) * light.mass).toBeCloseTo(Math.hypot(...bump.b.kick) * heavy.mass, 9)
  })
})

describe('the one who bumps', () => {
  it('feels the bump too, less when it is heavier, braced for it or walking into it', () => {
    // a walker into one who stands still
    const standing = body([0, 0.5], SOUTH, 0)
    const into = pure.bumpOf(body([0, 0], NORTH, WALK), standing)
    expect(into.a.outcome.kind).not.toBe('none')
    expect(into.a.request.energy).toBeGreaterThan(0)
    // it carries part of it off in its stride: it is thrown less than the one it walks into
    expect(into.a.request.energy).toBeLessThan(into.b.request.energy)
    // braced (it saw it coming) it feels less of the same push than distracted
    const braced = pure.bumpOf(body([0, 0], NORTH, WALK, { prepared: true }), standing)
    expect(braced.a.request.balance.base).toBe(pure.BUMP_RULES.preparedBase)
    expect(braced.a.outcome.ratio).toBeLessThan(into.a.outcome.ratio)
    // heavier, it feels less
    const heavier = pure.bumpOf(body([0, 0], NORTH, WALK, { mass: 110 }), standing)
    expect(heavier.a.request.energy).toBeLessThan(into.a.request.energy)
    // the runner who fells a walker keeps its feet
    const run = pure.bumpOf(body([0, 0], NORTH, RUN, { prepared: true }), body([0.15, 0.45], WEST, WALK))
    expect(run.a.outcome.kind === 'twist' || run.a.outcome.kind === 'stagger').toBe(true)
    expect(run.a.outcome.ratio).toBeLessThan(run.b.outcome.ratio)
  })
})

const ankles = (plan: pure.Stepping, compiled: pure.CompiledSequence, t: number): readonly [readonly [number, number], readonly [number, number]] => {
  const pose = pure.createPose(MAN)
  const posed = pure.createPosedSkeleton(MAN)
  pure.samplePose(compiled, Math.min(t, plan.duration - 1e-6), pose)
  pure.poseSkeleton(MAN, pose, posed)
  const frame = pure.steppingFrameAt(plan, t)
  const world = (id: string): [number, number] => {
    const i = MAN.index.get(id)!
    const x = posed.position[i * 3]!
    const z = posed.position[i * 3 + 2]!
    return [frame.x + x * Math.cos(frame.yaw) + z * Math.sin(frame.yaw), frame.z - x * Math.sin(frame.yaw) + z * Math.cos(frame.yaw)]
  }
  return [world('ankleL'), world('ankleR')]
}

describe('the bump\'s stumble', () => {
  it.each([
    ['a runner from the front, back, three steps', [0, -1] as const, 0.95],
    ['a walker from the side, one step', [1, 0] as const, 0.6],
  ])('does not slide the planted foot (under 1 cm) when it stumbles from %s', (_, direction, share) => {
    // the energy at `share` of the body's margin the way it is pushed
    const margin = pure.shoveOutcomeOf(1, direction).margin
    const plan = pure.staggerOf({ direction, cause: 'bump', energy: margin * share })!
    expect(plan.recovery).toBeDefined()
    const steps = plan.recovery!.steps
    const compiled = pure.compileSequence(MAN, { id: 'bump-stumble', name: { en: 'stumble', 'pt-BR': 'tropeço' }, duration: steps.duration, keys: pure.steppingKeysOf(MAN, steps), continuous: true, loop: false })
    const rate = 60
    let worst = 0
    for (const [index, foot] of (['L', 'R'] as const).entries()) {
      const moves = steps.moves.filter((move) => move.foot === foot).sort((x, y) => x.from - y.from)
      const spans: [number, number][] = []
      let from = 0
      for (const move of moves) {
        spans.push([from, move.from])
        from = move.to
      }
      spans.push([from, steps.duration])
      for (const [a, b] of spans) {
        if (b - a < 1 / rate) continue
        const hold = ankles(steps, compiled, a)[index]!
        for (let t = a; t <= b; t += 1 / rate) {
          const now = ankles(steps, compiled, t)[index]!
          worst = Math.max(worst, Math.hypot(now[0] - hold[0], now[1] - hold[1]))
        }
      }
    }
    expect(worst).toBeLessThan(0.01)
  }, 40000)
})
