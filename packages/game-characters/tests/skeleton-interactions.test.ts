import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

const { interaction } = pure
const skeletonOf = (stature: number, sex: 'male' | 'female', age: number, build = 1) => pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age, build, muscularity: 'medium' }))

/**
 * The contract of the interactions between bodies (owner, 2026-12-15): every declared interaction has its sources, its phases in order inside its duration, a role per body and
 * a body animation for each role (CLAUDE.md §18); the staging places the bodies as the interaction declares (proxemic distance, reach, touching) and the parts it is built
 * from (the reach solver, the shell, the ring of places) do what they say. The check of every interaction over the grid of bodies runs in game-characters-three
 * (`interactions-grid.test.ts`), where the grid lives.
 */
describe('interactions between bodies: the contract', () => {
  it('declares every interaction with sources, two roles, phases and contact windows in order', () => {
    expect(interaction.BODY_INTERACTIONS.map((entry) => entry.id)).toEqual(['wave', 'handshake', 'embrace', 'conversation'])
    for (const entry of interaction.BODY_INTERACTIONS) {
      expect(entry.sources.length, entry.id).toBeGreaterThan(0)
      expect(entry.roles).toHaveLength(2)
      expect(entry.kind).toBe('social')
      expect(entry.balance).toBe('standing')
      for (const phase of entry.phases) expect(0 <= phase.from && phase.from < phase.to && phase.to <= entry.duration, `${entry.id} ${phase.id}`).toBe(true)
      for (const contact of entry.contacts) {
        const w = contact.window
        expect(0 <= w.reach && w.reach <= w.hold && w.hold <= w.release && w.release <= w.end && w.end <= entry.duration, entry.id).toBe(true)
      }
    }
  })

  it('declares every duel: an attack of the strike clips answered by a defence, with sources, the contact in the strike phases and the defence after a reaction time', () => {
    expect(interaction.DUEL_INTERACTIONS).toHaveLength(interaction.DUEL_ATTACKS.length * 3)
    for (const entry of interaction.DUEL_INTERACTIONS) {
      expect(entry.kind, entry.id).toBe('physical')
      expect(entry.sources.length, entry.id).toBeGreaterThan(0)
      expect(entry.roles).toHaveLength(2)
      const strike = entry.contacts[0]!
      expect(strike.kind, entry.id).toBe('strike')
      const w = strike.window
      expect(0 < w.reach && w.reach < w.hold && w.hold < w.release && w.release <= w.end && w.end <= entry.duration, entry.id).toBe(true)
    }
    // a trained fighter has time to slip what an untrained one can only take or cover
    const jab = interaction.strikePhasesOf('jab', 'untrained')
    expect(jab.setup < jab.throw && jab.throw < jab.contact && jab.contact < jab.retraction).toBe(true)
    expect(interaction.duelInteraction('jab', 'auto').id).toBe(`duel.jab.${interaction.autoDefenceOf('jab')}`)
    expect(() => interaction.duelInteraction('kick', 'block')).toThrow(/jab/)
  })

  it('stages the duel at striking reach, from the two bodies', () => {
    const a = skeletonOf(1.76, 'male', 30)
    const b = skeletonOf(1.63, 'female', 30)
    const duel = interaction.stageInteraction(interaction.duelInteraction('punch_right', 'receive'), [a, b]).distance
    expect(duel).toBeGreaterThan(0.5)
    expect(duel).toBeLessThan(a.measures.stature * 0.6)
  })

  it('stages the bodies at the declared distance: the wave far, the conversation in the personal zone, the handshake at reach, the embrace touching', () => {
    const a = skeletonOf(1.76, 'male', 30)
    const b = skeletonOf(1.63, 'female', 30)
    const distance = (id: string): number => interaction.stageInteraction(interaction.BODY_INTERACTIONS.find((entry) => entry.id === id)!, [a, b]).distance
    expect(distance('wave')).toBeCloseTo(3, 6)
    expect(distance('conversation')).toBeCloseTo(1, 6)
    // Hall's personal distance (0.45 to 1.2 m): two adults shake hands inside it
    expect(distance('handshake')).toBeGreaterThan(0.45)
    expect(distance('handshake')).toBeLessThan(1.2)
    // intimate distance: the axes closer than the two torsos' depths added, never closer than the profiles touching
    expect(distance('embrace')).toBeLessThan(0.45)
    expect(distance('embrace')).toBeGreaterThan(0.2)
  })

  it('gives each role an animation of its own that moves the body, in the interactions category', () => {
    const a = skeletonOf(1.76, 'male', 30)
    const b = skeletonOf(1.17, 'male', 6)
    for (const entry of interaction.BODY_INTERACTIONS) {
      const staged = interaction.stageInteraction(entry, [a, b])
      expect(staged.animations).toHaveLength(2)
      staged.animations.forEach((animation, i) => {
        expect(animation.category).toBe('interactions')
        expect(animation.duration).toBe(entry.duration)
        const moved = animation.keys.some((key) => Object.values(key.angles).some((angle) => Math.abs(angle) > 5))
        expect(moved, `${entry.id} role ${i}`).toBe(true)
      })
    }
  })

  it('places a ring of bodies facing its centre, two of them face to face at the distance', () => {
    const [first, second] = interaction.ringPlacements(2, 1)
    expect(first).toMatchObject({ x: expect.closeTo(0, 9), z: expect.closeTo(-0.5, 9) })
    expect(second).toMatchObject({ x: expect.closeTo(0, 9), z: expect.closeTo(0.5, 9) })
    const out = new Float64Array(3)
    // each one's forward (+z of its own frame) points at the other
    for (const [self, other] of [
      [first!, second!],
      [second!, first!],
    ] as const) {
      interaction.placeToWorld(self, 0, 0, 1, out)
      expect(Math.hypot(out[0]! - other.x, out[2]! - other.z)).toBeLessThan(Math.hypot(self.x - other.x, self.z - other.z))
    }
    // four on a ring: neighbours the distance apart
    const ring = interaction.ringPlacements(4, 1)
    expect(Math.hypot(ring[0]!.x - ring[1]!.x, ring[0]!.z - ring[1]!.z)).toBeCloseTo(1, 9)
  })

  it('reaches a point with the hand by inverse kinematics inside the joint ranges', () => {
    const skeleton = skeletonOf(1.76, 'male', 30)
    const hand = interaction.handGeometryOf(skeleton, 'right')
    const solver = interaction.createReachSolver(skeleton, ['shoulderR.flexion', 'shoulderR.abduction', 'shoulderR.internalRotation', 'elbowR.flexion', 'forearmR.pronation', 'wristR.flexion', 'wristR.radialDeviation'], [{ joint: 'wristR', at: hand.palm }])
    const pose = pure.createPose(skeleton)
    const rest = pure.createPose(skeleton)
    const target = Float64Array.from([-0.1, 1.2, 0.4])
    const error = solver.solve(pose, target, Float64Array.of(1), rest)
    expect(error).toBeLessThan(0.005)
    const posed = pure.createPosedSkeleton(skeleton)
    expect(pure.poseSkeleton(skeleton, pose, posed)).toBe(0)
  })

  it('says how deep a point is inside a body and where its back is', () => {
    const skeleton = skeletonOf(1.76, 'male', 30)
    const shell = interaction.bodyShellOf(skeleton)
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pure.createPose(skeleton), posed)
    const chest = skeleton.measures.sections.torso.chest
    expect(interaction.depthIn(shell, posed, 0, chest.height, 0)).toBeGreaterThan(0.05)
    expect(interaction.depthIn(shell, posed, 0, chest.height, 0.5)).toBe(0)
    const back = new Float64Array(6)
    interaction.backPoint(shell, posed, chest.height, 0.3, back)
    // on the back surface, the normal pointing backward
    expect(back[2]!).toBeLessThan(0)
    expect(back[5]!).toBeLessThan(-0.5)
    expect(interaction.depthIn(shell, posed, back[0]! + back[3]! * 0.005, back[1]!, back[2]! + back[5]! * 0.005)).toBe(0)
    expect(interaction.depthIn(shell, posed, back[0]! - back[3]! * 0.01, back[1]!, back[2]! - back[5]! * 0.01)).toBeGreaterThan(0)
  })

  it('refuses an interaction for a kind of character that does not take part, before any staging', () => {
    const social = interaction.BODY_INTERACTIONS[0]!
    expect(interaction.refusalOf(social, ['person', 'mannequin'])).toBeNull()
    expect(interaction.refusalOf(social, ['person', 'undead'])).toMatch(/undead/)
    const a = { id: 'a', skeleton: skeletonOf(1.76, 'male', 30), kind: 'person' as const }
    const zombie = { id: 'zombie', skeleton: skeletonOf(1.7, 'male', 40), kind: 'undead' as const }
    // the zombie's pairs are refused (with itself, and with the person both ways); only the person with itself is staged
    const report = interaction.checkInteraction(interaction.CONVERSATION, [a, zombie])
    expect(report.pairs).toBe(4)
    expect(report.refused).toBe(3)
    expect(report.failures).toEqual([])
  })
})
