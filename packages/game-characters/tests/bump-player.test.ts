import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * The bump as the player meets it (owner, 2026-12-20: "quando eu esbarro em alguém ou a pessoa torce para o lado, ou eu, ou os dois; e quando correndo pior ainda, que aí pode cair; e quando tromba de
 * costas ele abre o braço"): of two bodies that meet, the one that turns is decided by the contact (the energy each takes, who walked into whom, who saw it, how loose each one is: `give`), so
 * sometimes one, sometimes the other, sometimes both; running, the bump stumbles and over a closing speed fells, the runner and the one it runs into; and a bump from behind is a jolt in the back,
 * the trunk forward and the arms by the body, never opened in a cross (the shove's open arms were the stumble `staggerOf` gave a bump).
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const WALK = 1.4
const NORTH = 0
const SOUTH = Math.PI
const body = (place: readonly [number, number], yaw: number, speed: number, extra: Partial<pure.BumpBody> = {}): pure.BumpBody => ({ place, yaw, velocity: [Math.sin(yaw) * speed, Math.cos(yaw) * speed], mass: 75, ...extra })
const turned = (reaction: pure.BumpReaction): boolean => reaction.outcome.kind !== 'none'

const posedOf = (angles: Readonly<Record<string, number>>): pure.PosedSkeleton => {
  const posed = pure.createPosedSkeleton(MAN)
  pure.poseSkeleton(MAN, pure.ground.declaredPose(MAN, angles), posed)
  return posed
}
const at = (posed: pure.PosedSkeleton, id: string): readonly [number, number, number] => {
  const i = MAN.index.get(id)!
  return [posed.position[i * 3]!, posed.position[i * 3 + 1]!, posed.position[i * 3 + 2]!]
}
/** The hands of a pose: under the shoulders, within 25 cm of the hip across (not open), and not behind the back (the body's front is +z). */
const expectHandsByTheBody = (angles: Readonly<Record<string, number>>): void => {
  const posed = posedOf(angles)
  for (const id of ['L', 'R']) {
    const hand = at(posed, `wrist${id}`)
    const shoulder = at(posed, `shoulder${id}`)
    expect(hand[1], `wrist${id} under the shoulder`).toBeLessThan(shoulder[1] - 0.2)
    expect(Math.abs(hand[0] - at(posed, `hip${id}`)[0]), `wrist${id} by the hip`).toBeLessThanOrEqual(0.25)
    expect(hand[2], `wrist${id} not behind the back`).toBeGreaterThan(shoulder[2] - 0.05)
  }
  for (const [name, value] of Object.entries(angles)) if (name.includes('abduction')) expect(Math.abs(value), name).toBeLessThanOrEqual(15)
}

describe('who turns when two bodies meet', () => {
  it('is decided by each body\'s give: one, the other or both, for the same contact', () => {
    const graze = (giveA: number, giveB: number): pure.Bump => pure.bumpOf(body([0, 0], NORTH, WALK, { give: giveA }), body([0.42, 0.15], SOUTH, WALK, { give: giveB }))
    const both = graze(1, 1)
    expect([turned(both.a), turned(both.b)]).toEqual([true, true])
    const onlyA = graze(1, 0.35)
    expect([turned(onlyA.a), turned(onlyA.b)]).toEqual([true, false])
    const onlyB = graze(0.35, 1)
    expect([turned(onlyB.a), turned(onlyB.b)]).toEqual([false, true])
    // the energies of the contact are the same: the give only decides what the trunk lets in
    expect(onlyA.b.request.energy).toBeCloseTo(both.b.request.energy, 12)
    // the one that turns turns its chest 25 degrees or more (`bumpTwistOf`), the one that shrugs plays nothing
    expect(pure.staggerOf(onlyA.a.request)?.twist).toBeDefined()
    expect(pure.staggerOf(onlyA.b.request)).toBeNull()
  })

  it('turns less the one that walked into the other and the one that braced for it', () => {
    const into = pure.bumpOf(body([0, 0], NORTH, WALK), body([0.3, 0.45], -Math.PI / 2, 0))
    // the walker carries part of the turn off in its stride: the one standing is spun more
    expect(Math.abs(into.a.outcome.spin)).toBeLessThan(Math.abs(into.b.outcome.spin))
    const braced = pure.bumpOf(body([0, 0], NORTH, WALK, { prepared: true }), body([0.3, 0.45], -Math.PI / 2, 0))
    expect(Math.abs(braced.a.outcome.spin)).toBeLessThan(Math.abs(into.a.outcome.spin) * (1 - pure.BUMP_RULES.braceTurn) + 1e-9)
  })
})

describe('a bump running', () => {
  it('stumbles walking and fells over a closing speed: the runner (on one leg) and the walker it runs into', () => {
    const headOn = (speed: number): pure.Bump => pure.bumpOf(body([0, 0], NORTH, speed), body([0.1, 0.5], SOUTH, WALK))
    const walking = headOn(WALK)
    expect(walking.a.outcome.kind).not.toBe('fall')
    expect(walking.b.outcome.kind).not.toBe('fall')
    const running = headOn(3)
    expect(running.a.request.balance.base).toBe('one-leg')
    expect(running.a.outcome.kind).toBe('fall')
    // the fall is the shove's (its ground clips), not another
    expect(pure.fallOf(MAN, running.a.request)?.down).toBe(pure.fallOf(MAN, { ...running.a.request, cause: 'shove' })?.down)
    const sprint = headOn(4.5)
    expect(sprint.a.outcome.kind).toBe('fall')
    expect(sprint.b.outcome.kind).toBe('fall')
    // under the threshold a stumble in steps, never a fall: the closing speed decides
    const kinds = [1.4, 2, 2.4].map((speed) => headOn(speed).b.outcome.kind)
    expect(kinds.every((kind) => kind === 'stagger' || kind === 'twist')).toBe(true)
  })
})

describe('a bump from behind', () => {
  // the other walks into this body's back: the push throws it forward
  const forward: readonly [number, number] = [0.15, 1]
  const margin = pure.shoveOutcomeOf(1, forward, { base: 'turned', tiredness: 0 }).margin

  it('is a jolt in the back: the trunk goes forward over the shove\'s steps, the hands by the body, never open', () => {
    for (const share of [0.55, 0.75, 0.95]) {
      const request: pure.FallRequest = { direction: forward, cause: 'bump', energy: margin * share, balance: { base: 'turned', tiredness: 0 }, spin: 0.3 }
      const plan = pure.staggerOf(request)
      expect(plan?.recovery, `share ${share}`).toBeDefined()
      const recovery = plan!.recovery!
      expect(recovery.count).toBeGreaterThanOrEqual(1)
      // forward: the flexion of the trunk is positive (the shove's angles turned by the push's depth)
      expect(recovery.trunk['lumbar.flexion']!).toBeGreaterThan(0)
      expect(recovery.trunk['thoracic.flexion']!).toBeGreaterThan(0)
      expectHandsByTheBody({ ...recovery.trunk, ...recovery.arms })
    }
  })

  it('a light one is a jolt with the trunk forward and the hands by the body', () => {
    const twist = pure.bumpTwistOf(forward, { ratio: 0.3, spin: 0.4 })
    expect(twist.angles['thoracic.flexion']!).toBeGreaterThan(0)
    expectHandsByTheBody(twist.angles)
  })

  it('a stumble of a bump from the front keeps the arms by the body too (the shove\'s open arms are a shove\'s)', () => {
    const marginFront = pure.shoveOutcomeOf(1, [0, -1]).margin
    const plan = pure.staggerOf({ direction: [0, -1], cause: 'bump', energy: marginFront * 0.75, spin: 0.3 })!
    for (const [name, value] of Object.entries(plan.recovery!.arms)) if (name.includes('abduction')) expect(Math.abs(value)).toBeLessThan(10)
  })
})

describe('the jolt runs up the body (the overlap of the parts, not a robot that turns all at once)', () => {
  /** Per part (and the head), when its joints move fastest, sampled at 240 Hz; and the largest change of any joint between two frames at 60 Hz (degrees). */
  const measure = (twist: pure.BumpTwist): { readonly peaks: Record<string, number>; readonly jump: number } => {
    const groups: { readonly name: string; readonly angles: Readonly<Record<string, number>>; readonly lateBy: number }[] = [
      ...twist.parts.map((part) => ({ name: part.group, angles: part.angles, lateBy: part.lateBy })),
      { name: 'head', angles: twist.late, lateBy: twist.lateBy },
    ]
    const at = (seconds: number): Record<string, number> => {
      const pose: Record<string, number> = {}
      for (const layer of pure.bumpTwistLayersAt(twist, seconds)) for (const [name, value] of Object.entries(layer.angles)) pose[name] = (pose[name] ?? 0) + value * layer.weight
      return pose
    }
    const peaks: Record<string, number> = {}
    for (const group of groups) {
      let best = 0
      let when = 0
      for (let t = 0; t < twist.seconds; t += 1 / 240) {
        const a = at(t)
        const b = at(t + 1 / 240)
        const speed = Math.max(...Object.keys(group.angles).map((name) => Math.abs((b[name] ?? 0) - (a[name] ?? 0))))
        if (speed > best + 1e-9) {
          best = speed
          when = t
        }
      }
      peaks[group.name] = when
    }
    let jump = 0
    for (let t = 0; t < twist.seconds + 1 / 60; t += 1 / 60) {
      const a = at(t)
      const b = at(t + 1 / 60)
      for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) jump = Math.max(jump, Math.abs((b[name] ?? 0) - (a[name] ?? 0)))
    }
    return { peaks, jump }
  }

  it('the pelvis first, then the lumbar, the thoracic, the arms and the head, each 40 ms or more after the one before, and no joint jumps more than before (3.98 degrees a frame, measured)', () => {
    for (const [direction, outcome] of [
      [[0.9, -0.4], { ratio: 0.3, spin: -0.45 }],
      [[0.2, -1], { ratio: 0.45, spin: 0.8 }],
      [[0.15, 1], { ratio: 0.4, spin: 0.3 }],
    ] as const) {
      const twist = pure.bumpTwistOf(direction, outcome)
      const { peaks, jump } = measure(twist)
      const order = ['legs', 'pelvis', 'lumbar', 'thoracic', 'arms', 'head'].filter((name) => name in peaks)
      console.log(`bump-player: jolt ${JSON.stringify(direction)}: fastest at ${order.map((name) => `${name} ${(peaks[name]! * 1000).toFixed(0)} ms`).join(', ')}; the largest jump ${jump.toFixed(2)} degrees a frame`)
      // pelvis and legs move together (the hips carry the legs); every next part 40 ms or more later
      const chain = order.filter((name) => name !== 'legs')
      for (let i = 1; i < chain.length; i++) expect(peaks[chain[i]!]! - peaks[chain[i - 1]!]!, `${chain[i - 1]} -> ${chain[i]}`).toBeGreaterThanOrEqual(0.04)
      // before the overlap the thoracic took 3.9835 degrees in its fastest frame (`.omc/review/measure-twist.txt`, 3.98 rounded)
      expect(jump).toBeLessThanOrEqual(3.9836)
    }
  })

  it('from behind the chest turns less (behindTurn) and the trunk goes forward with a knee giving instead', () => {
    const front = pure.bumpTwistOf([0.15, -1], { ratio: 0.4, spin: 0.3 }).angles
    const behind = pure.bumpTwistOf([0.15, 1], { ratio: 0.4, spin: 0.3 }).angles
    const turn = (a: Readonly<Record<string, number>>): number => Math.abs((a['pelvis.twist'] ?? 0) + (a['lumbar.twist'] ?? 0) + (a['thoracic.twist'] ?? 0))
    expect(turn(behind)).toBeLessThanOrEqual(turn(front) * pure.BUMP_RULES.behindTurn + 1e-9)
    expect(behind['thoracic.flexion']! + behind['lumbar.flexion']!).toBeGreaterThan(Math.abs(front['thoracic.flexion']! + front['lumbar.flexion']!))
    expect(Math.max(behind['kneeL.flexion'] ?? 0, behind['kneeR.flexion'] ?? 0)).toBeGreaterThan(5)
  })

  it('a body that shrugs a bump off turns nothing but its head, late, toward the other', () => {
    const shrug = pure.bumpShrugOf([0.9, -0.4], -0.1)
    expect(shrug.parts).toHaveLength(0)
    expect(Math.abs(shrug.late['neck.twist']!)).toBeGreaterThan(5)
    expect(pure.bumpTwistLayersAt(shrug, shrug.lateBy * 0.9)).toHaveLength(0)
    expect(pure.bumpTwistLayersAt(shrug, shrug.lateBy + shrug.rise)[0]!.weight).toBeCloseTo(1, 6)
  })
})
